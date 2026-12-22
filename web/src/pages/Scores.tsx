import { useState } from 'react'
import { useTable } from '../useTable'
import { download, makeHwpx, type Cell } from '../hwpx/hwpx'
import { today, type ClassStudent, type Klass, type Profile, type School, type Score, type Student } from '../types'

type Exam = { year: number; semester: number; exam: '중간' | '기말' }
const key = (e: Exam) => `${e.year}-${e.semester}-${e.exam}`
const label = (e: Exam) => `${String(e.year).slice(2)}년 ${e.semester}학기 ${e.exam}`
const ord = (e: Exam) => e.year * 10 + e.semester * 2 + (e.exam === '기말' ? 1 : 0)
export const scoreColor = (v: number) => v >= 80 && v < 90 ? '#1F5FBF' : v >= 70 && v < 80 ? '#D9480F' : undefined

export default function Scores({ me }: { me: Profile }) {
  const sc = useTable<Score>('scores')
  const { rows: students } = useTable<Student>('students')
  const { rows: schools } = useTable<School>('schools')
  const { rows: classes } = useTable<Klass>('classes')
  const { rows: members } = useTable<ClassStudent>('class_students')
  const [classId, setClassId] = useState('')
  const y = new Date().getFullYear()
  const [extra, setExtra] = useState<Exam[]>([])
  const [ne, setNe] = useState<Exam>({ year: y, semester: 1, exam: '중간' })

  const myIds = new Set(members.filter(m => classes.some(c => c.id === m.class_id)).map(m => m.student_id))
  const list = students.filter(s => s.status === '재원' && (me.role === 'director' || myIds.has(s.id)) && (!classId || members.some(m => m.class_id === classId && m.student_id === s.id)))
    .sort((a, b) => a.name.localeCompare(b.name))
  const exams: Exam[] = [...new Map([...sc.rows.map(r => ({ year: r.year, semester: r.semester, exam: r.exam })), ...extra].map(e => [key(e), e])).values()].sort((a, b) => ord(a) - ord(b)).slice(-6)
  const slabel = (s: Student) => (schools.find(x => x.id === s.school_id)?.name ?? '') + (s.grade ?? '')
  const get = (sid: string, e: Exam) => sc.rows.find(r => r.student_id === sid && key(r) === key(e))
  // 표시: 점수, 직전 시험보다 오르면 (+n), 첫 시험이면 *
  const view = (sid: string, e: Exam) => {
    const r = get(sid, e); if (!r) return { text: '', color: undefined as string | undefined }
    const mine = sc.rows.filter(x => x.student_id === sid).sort((a, b) => ord(a) - ord(b))
    const i = mine.findIndex(x => x.id === r.id)
    const prev = i > 0 ? mine[i - 1].score : null
    const up = prev !== null && r.score > prev ? ` (+${+(r.score - prev).toFixed(1)})` : ''
    return { text: `${r.score}${i === 0 ? '*' : ''}${up}`, color: scoreColor(r.score) }
  }
  const setScore = async (sid: string, e: Exam, v: string) => {
    const r = get(sid, e)
    if (v.trim() === '') { if (r) await sc.del({ id: r.id }); return }
    if (r) await sc.save({ id: r.id, score: +v }); else await sc.save({ student_id: sid, ...e, score: +v, note: '' })
  }
  const exportHwpx = async () => {
    const cname = classes.find(c => c.id === classId)?.name ?? '전체'
    const head: Cell[] = ['이름', '학교(학년)', ...exams.map(label)].map(t => ({ text: t, head: true }))
    const rows = list.map(s => [{ text: s.name }, { text: slabel(s) }, ...exams.map(e => { const v = view(s.id, e); return { text: v.text, color: v.color } as Cell })])
    download(await makeHwpx([
      { kind: 'title', text: `<${cname} 내신 점수>`, right: today() + ' 기준' },
      { kind: 'table', rows: [head, ...rows], widths: [10, 12, ...exams.map(() => 12)] },
      { kind: 'text', text: '* 입학 후 첫 시험   ( ) 직전 시험 대비 상승   파랑 80점대 · 주황 70점대' },
    ]), `내신점수_${cname}.hwpx`)
  }
  return (
    <section>
      <h2>내신 점수</h2>
      <div className="row">
        <select value={classId} onChange={e => setClassId(e.target.value)}><option value="">{me.role === 'director' ? '전체 학생' : '내 학생 전체'}</option>
          {[...classes].sort((a, b) => a.name.localeCompare(b.name)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <button className="link" onClick={exportHwpx}>한글파일 다운로드</button>
        <span className="grow" />
        <input type="number" style={{ width: 80 }} value={ne.year} onChange={e => setNe({ ...ne, year: +e.target.value })} />
        <select value={ne.semester} onChange={e => setNe({ ...ne, semester: +e.target.value })}><option value={1}>1학기</option><option value={2}>2학기</option></select>
        <select value={ne.exam} onChange={e => setNe({ ...ne, exam: e.target.value as Exam['exam'] })}><option>중간</option><option>기말</option></select>
        <button onClick={() => setExtra([...extra, ne])}>+ 시험 칸 추가</button>
      </div>
      <p className="hint">* 입학 후 첫 시험 · (+n) 직전 시험보다 오른 점수 · <span style={{ color: '#1F5FBF' }}>80점대</span> · <span style={{ color: '#D9480F' }}>70점대</span></p>
      <div className="scroll"><table>
        <thead><tr><th>이름</th><th>학교</th>{exams.map(e => <th key={key(e)}>{label(e)}</th>)}</tr></thead>
        <tbody>{list.map(s => <tr key={s.id}><td>{s.name}</td><td>{slabel(s)}</td>
          {exams.map(e => { const v = view(s.id, e), r = get(s.id, e)
            return <td key={key(e)}>
              <input className="score" type="number" step="0.1" min={0} max={100} defaultValue={r?.score ?? ''} key={r?.id ?? 'n'}
                style={{ color: v.color, fontWeight: v.color ? 700 : 400 }} onBlur={ev => String(r?.score ?? '') !== ev.target.value && setScore(s.id, e, ev.target.value)} />
              <small>{v.text.replace(/^[\d.]+/, '')}</small></td> })}
        </tr>)}</tbody></table></div>
    </section>
  )
}
