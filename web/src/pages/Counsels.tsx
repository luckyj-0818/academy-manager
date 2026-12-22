import { useState } from 'react'
import { ok } from '../db'
import { useTable } from '../useTable'
import { today, type ClassStudent, type Counsel, type Klass, type Profile, type School, type Student } from '../types'

export default function Counsels({ me }: { me: Profile }) {
  const cs = useTable<Counsel>('counsels')
  const { rows: students } = useTable<Student>('students')
  const { rows: schools } = useTable<School>('schools')
  const { rows: classes } = useTable<Klass>('classes')
  const { rows: members } = useTable<ClassStudent>('class_students')
  const { rows: teachers } = useTable<Profile>('profiles')
  const [classId, setClassId] = useState('')
  const [sid, setSid] = useState('')
  const [form, setForm] = useState({ counseled_on: today(), kind: '학부모', content: '', in_report: true })
  // 내 반 학생만 (원장은 전체)
  const myIds = new Set(members.filter(m => classes.some(c => c.id === m.class_id)).map(m => m.student_id))
  const pool = students.filter(s => (me.role === 'director' || myIds.has(s.id)) && (!classId || members.some(m => m.class_id === classId && m.student_id === s.id)))
    .sort((a, b) => a.name.localeCompare(b.name))
  const slabel = (s: Student) => (schools.find(x => x.id === s.school_id)?.name ?? '') + (s.grade ?? '')
  const list = cs.rows.filter(c => !sid || c.student_id === sid).filter(c => pool.some(s => s.id === c.student_id))
    .sort((a, b) => b.counseled_on.localeCompare(a.counseled_on))
  const name = (id: string) => students.find(s => s.id === id)?.name ?? ''
  return (
    <section>
      <h2>상담 기록</h2>
      <div className="row">
        <select value={classId} onChange={e => { setClassId(e.target.value); setSid('') }}><option value="">모든 반</option>
          {[...classes].sort((a, b) => a.name.localeCompare(b.name)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select value={sid} onChange={e => setSid(e.target.value)}><option value="">학생 선택…</option>
          {pool.map(s => <option key={s.id} value={s.id}>{s.name} ({slabel(s)})</option>)}</select>
      </div>
      {sid && <form className="card form" onSubmit={async e => { e.preventDefault()
        if (await cs.save({ ...form, student_id: sid, author: me.id })) setForm({ ...form, content: '' }) }}>
        <h3>{name(sid)} 상담 추가</h3>
        <label>날짜 <input type="date" value={form.counseled_on} onChange={e => setForm({ ...form, counseled_on: e.target.value })} /></label>
        <label>대상 <select value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value })}><option>학부모</option><option>학생</option><option>기타</option></select></label>
        <label className="wide">내용 <textarea value={form.content} onChange={e => setForm({ ...form, content: e.target.value })} required
          placeholder="예: 어머님 상담. 숙제 완성도 낮아 주 2회 확인하기로 함" /></label>
        <label className="wide chk"><input type="checkbox" checked={form.in_report} onChange={e => setForm({ ...form, in_report: e.target.checked })} /> 진도현황 특이사항에 넣기</label>
        <div className="wide"><button>저장</button></div>
      </form>}
      <table><thead><tr><th>날짜</th><th>학생</th><th>대상</th><th>내용</th><th>보고서</th><th>작성</th><th></th></tr></thead>
        <tbody>{list.map(c => <tr key={c.id}>
          <td>{c.counseled_on}</td><td>{name(c.student_id)}</td><td>{c.kind}</td><td style={{ whiteSpace: 'pre-wrap' }}>{c.content}</td>
          <td><input type="checkbox" checked={c.in_report} onChange={e => cs.save({ id: c.id, in_report: e.target.checked })} /></td>
          <td>{teachers.find(t => t.id === c.author)?.short_name}</td>
          <td><button className="del" onClick={() => ok('이 상담 기록을 삭제할까요?') && cs.del({ id: c.id })}>삭제</button></td>
        </tr>)}</tbody></table>
    </section>
  )
}
