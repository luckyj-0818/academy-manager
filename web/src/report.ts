// 진도현황 및 계획 한글파일 (원장님 보고용, 기존 양식)
// 열: 반 | 학교(학년) | 이름 | 교재 | 진도 | 특이사항 | 계획
import { makeHwpx, type Block, type Cell } from './hwpx/hwpx'
import type { ClassBook, Counsel, Klass, Profile, ProgressLog, School, Student, Textbook } from './types'

export interface ReportData {
  classes: Klass[]; members: { class_id: string; student_id: string }[]; students: Student[]; schools: School[]
  books: Textbook[]; classBooks: ClassBook[]; logs: ProgressLog[]; counsels: Counsel[]; teachers: Profile[]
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

// 학생 특이사항: 보고서에 넣기로 한 최근 상담 2개
export function remarks(sid: string, d: ReportData) {
  return d.counsels.filter(x => x.student_id === sid && x.in_report)
    .sort((a, b) => b.counseled_on.localeCompare(a.counseled_on)).slice(0, 2)
    .map(x => `${md(x.counseled_on)} ${x.content}`)
}

export async function progressReport(d: ReportData, byTeacher: string) {
  const now = new Date()
  const blocks: Block[] = [{ kind: 'title', text: `<${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일 기준 진도 현황 및 계획>`, right: byTeacher }]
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
