// 진도현황 및 계획 한글파일 (원장님 보고용, 기존 양식)
// 열: 반 | 학교(학년) | 이름 | 교재 | 진도 | 특이사항 | 계획
import { makeHwpx, type Block, type Cell } from './hwpx/hwpx'
import { addDays, today, type ClassBook, type Counsel, type Klass, type Profile, type ProgressLog, type School, type SchoolEvent, type Student, type Textbook } from './types'

export interface ReportData {
  classes: Klass[]; members: { class_id: string; student_id: string }[]; students: Student[]; schools: School[]
  books: Textbook[]; classBooks: ClassBook[]; logs: ProgressLog[]; counsels: Counsel[]; teachers: Profile[]
  events: SchoolEvent[]
}

const md = (d: string) => { const [, m, day] = d.split('-'); return `${+m}/${+day}` }

// 반의 교재별 진도 문장
export function progressLines(c: Klass, d: ReportData) {
  return d.classBooks.filter(cb => cb.class_id === c.id).sort((a, b) => a.sort - b.sort).map(cb => {
    const b = d.books.find(x => x.id === cb.textbook_id)
    if (!b) return { book: '', text: '' }
    const unit = b.units[cb.unit_idx] ?? ''
    const text = cb.done ? '완료' : unit ? `${unit} 진행 중` : '시작 전'
    const memo = d.logs.filter(l => l.class_id === c.id && l.textbook_id === b.id).sort((x, y) => y.logged_on.localeCompare(x.logged_on))[0]
    return { book: b.name, text: text + (memo?.memo ? ` (${memo.memo})` : '') + ` [${md(cb.updated_on)}]` }
  })
}

const range = (e: SchoolEvent) => md(e.start_on) + (e.end_on !== e.start_on ? `~${md(e.end_on)}` : '')

// 반 학생들 학교의 다가오는 일정 (기본 60일 안)
export function classEvents(c: Klass, d: ReportData, days = 60) {
  const sids = new Set(d.members.filter(m => m.class_id === c.id).map(m => d.students.find(s => s.id === m.student_id)?.school_id))
  const t = today(), until = addDays(t, days)
  return d.events.filter(e => sids.has(e.school_id) && e.end_on >= t && e.start_on <= until).sort((a, b) => a.start_on.localeCompare(b.start_on))
}
export const eventText = (e: SchoolEvent, d: { schools: School[] }) => `${d.schools.find(s => s.id === e.school_id)?.name ?? ''} ${e.kind} ${range(e)}`

// 학생 특이사항: 보고서에 넣기로 한 최근 상담 2개
export function remarks(sid: string, d: ReportData) {
  return d.counsels.filter(x => x.student_id === sid && x.in_report)
    .sort((a, b) => b.counseled_on.localeCompare(a.counseled_on)).slice(0, 2)
    .map(x => `${md(x.counseled_on)} ${x.content}`)
}

export async function progressReport(d: ReportData, byTeacher: string) {
  const now = new Date()
  const blocks: Block[] = [{ kind: 'title', text: `<${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일 기준 진도 현황 및 계획>`, right: byTeacher }]
  const tname0 = (id: string | null) => { const t = d.teachers.find(x => x.id === id); return t ? (t.short_name || t.name) : '' }
  const active = [...d.classes].sort((a, b) => a.name.localeCompare(b.name)).filter(c => d.members.some(m => m.class_id === c.id))
  // 1) 반별 요약
  blocks.push({ kind: 'text', text: '■ 반별 요약', bold: true })
  blocks.push({ kind: 'table', widths: [12, 7, 6, 40, 35], rows: [
    ['반', '담당', '인원', '진도', '다가오는 시험'].map(t => ({ text: t, head: true })),
    ...active.map(c => [
      { text: c.name, head: true }, { text: tname0(c.teacher_id) }, { text: String(d.members.filter(m => m.class_id === c.id).length) },
      { text: progressLines(c, d).map(x => `${x.book}: ${x.text}`).join('\n'), align: 'left' as const },
      { text: classEvents(c, d).filter(e => e.kind.includes('고사')).map(e => eventText(e, d)).join('\n'), align: 'left' as const },
    ]),
  ] })
  // 2) 다가오는 학사일정 (보고서에 나오는 학생들의 학교, 60일 안)
  const evs = [...new Map(active.flatMap(c => classEvents(c, d)).map(e => [e.id, e])).values()].sort((a, b) => a.start_on.localeCompare(b.start_on))
  if (evs.length) {
    blocks.push({ kind: 'text', text: '' })
    blocks.push({ kind: 'text', text: '■ 다가오는 학사일정', bold: true })
    blocks.push({ kind: 'table', widths: [15, 15, 15, 55], rows: [
      ['기간', '학교', '종류', '메모'].map(t => ({ text: t, head: true })),
      ...evs.map(e => [{ text: range(e) }, { text: d.schools.find(s => s.id === e.school_id)?.name ?? '' }, { text: e.kind }, { text: e.title, align: 'left' as const }]),
    ] })
  }
  blocks.push({ kind: 'text', text: '' })
  blocks.push({ kind: 'text', text: '■ 반별 진도 현황 및 계획', bold: true })
  const head: Cell[] = ['반', '학교(학년)', '이름', '교재', '진도', '특이사항', '계획'].map(t => ({ text: t, head: true }))
  const rows: (Cell | null)[][] = [head]
  const tname = (id: string | null) => { const t = d.teachers.find(x => x.id === id); return t ? (t.short_name || t.name) : '' }
  const many = new Set(d.classes.map(c => c.teacher_id)).size > 1
  for (const c of [...d.classes].sort((a, b) => a.name.localeCompare(b.name))) {
    const ss = d.members.filter(m => m.class_id === c.id).map(m => d.students.find(s => s.id === m.student_id)).filter(Boolean) as Student[]
    if (!ss.length) continue
    const pl = progressLines(c, d)
    const books = pl.map(x => x.book).join('\n'), prog = pl.map(x => x.text).join('\n')
    ss.sort((a, b) => a.name.localeCompare(b.name)).forEach((s, i) => {
      const sch = d.schools.find(x => x.id === s.school_id)?.name ?? ''
      rows.push([
        i === 0 ? { text: c.name + (c.days?.length ? `\n${c.days.join('')}` : '') + (many ? `\n(${tname(c.teacher_id)})` : ''), head: true, rowSpan: ss.length } : null,
        { text: `${sch}${s.grade ? `(${s.grade})` : ''}` },
        { text: s.name },
        i === 0 ? { text: books, rowSpan: ss.length } : null,
        i === 0 ? { text: prog, rowSpan: ss.length, align: 'left' } : null,
        { text: remarks(s.id, d).join('\n'), align: 'left' },
        i === 0 ? { text: c.plan ?? '', rowSpan: ss.length, align: 'left' } : null,
      ])
    })
  }
  blocks.push({ kind: 'table', rows, widths: [9, 9, 7, 12, 20, 26, 17] })
  return makeHwpx(blocks, { landscape: true })
}
