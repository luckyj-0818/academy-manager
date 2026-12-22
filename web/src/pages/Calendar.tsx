import { useState } from 'react'
import { ok } from '../db'
import { useTable } from '../useTable'
import { EVENT_KINDS, today, type School, type SchoolEvent } from '../types'

export const KIND_COLOR: Record<string, string> = { 중간고사: '#D9480F', 기말고사: '#C92A2A', 수행평가: '#E67700', 방학: '#2B8A3E', 개학: '#1F5FBF', 기타: '#555' }
const DOW = ['일', '월', '화', '수', '목', '금', '토']
const ymd = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`

export default function Calendar() {
  const ev = useTable<SchoolEvent>('school_events')
  const { rows: schools } = useTable<School>('schools')
  const now = new Date()
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const [school, setSchool] = useState('')
  const [form, setForm] = useState<Partial<SchoolEvent> | null>(null)
  const sname = (id: string) => schools.find(s => s.id === id)?.name ?? ''
  const list = ev.rows.filter(e => !school || e.school_id === school)
  const first = new Date(ym.y, ym.m, 1).getDay(), days = new Date(ym.y, ym.m + 1, 0).getDate()
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  const move = (n: number) => { const d = new Date(ym.y, ym.m + n, 1); setYm({ y: d.getFullYear(), m: d.getMonth() }) }
  const upcoming = list.filter(e => e.end_on >= today()).sort((a, b) => a.start_on.localeCompare(b.start_on)).slice(0, 15)
  const sorted = [...schools].sort((a, b) => a.level.localeCompare(b.level) || a.name.localeCompare(b.name))

  return (
    <section>
      <h2>학사일정</h2>
      <div className="row">
        <select value={school} onChange={e => setSchool(e.target.value)}><option value="">모든 학교</option>
          {sorted.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <button onClick={() => setForm({ school_id: school || sorted[0]?.id, kind: '중간고사', title: '', start_on: today(), end_on: today() })}>+ 일정 추가</button>
      </div>
      {form && <form className="card form" onSubmit={async e => { e.preventDefault()
        if (await ev.save({ ...form, end_on: form.end_on! < form.start_on! ? form.start_on : form.end_on })) setForm(null) }}>
        <label>학교 <select value={form.school_id} onChange={e => setForm({ ...form, school_id: e.target.value })} required>
          {sorted.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>종류 <select value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value })}>{EVENT_KINDS.map(k => <option key={k}>{k}</option>)}</select></label>
        <label>시작 <input type="date" value={form.start_on} onChange={e => setForm({ ...form, start_on: e.target.value, end_on: form.end_on! < e.target.value ? e.target.value : form.end_on })} /></label>
        <label>끝 <input type="date" value={form.end_on} onChange={e => setForm({ ...form, end_on: e.target.value })} /></label>
        <label className="wide">메모 <input placeholder="예: 2학년 수학 둘째 날 1교시" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <div className="wide"><button>저장</button> <button type="button" className="link" onClick={() => setForm(null)}>취소</button>
          {form.id && <button type="button" className="del" onClick={async () => { if (ok('이 일정을 삭제할까요?')) { await ev.del({ id: form.id }); setForm(null) } }}>삭제</button>}</div>
      </form>}

      <div className="row"><button className="link" onClick={() => move(-1)}>◀</button><b>{ym.y}년 {ym.m + 1}월</b><button className="link" onClick={() => move(1)}>▶</button></div>
      <div className="cal">
        {DOW.map(d => <div key={d} className="dow">{d}</div>)}
        {cells.map((d, i) => { if (!d) return <div key={i} />
          const day = ymd(ym.y, ym.m, d)
          const es = list.filter(e => e.start_on <= day && day <= e.end_on)
          return <div key={i} className={'day' + (day === today() ? ' today' : '')}>
            <span>{d}</span>
            {es.map(e => <div key={e.id} className="ev" style={{ background: KIND_COLOR[e.kind] ?? '#555' }} onClick={() => setForm(e)} title={e.title}>
              {sname(e.school_id)} {e.kind}</div>)}
          </div> })}
      </div>

      <h3>다가오는 일정</h3>
      <table><thead><tr><th>기간</th><th>학교</th><th>종류</th><th>메모</th></tr></thead>
        <tbody>{upcoming.map(e => <tr key={e.id} onClick={() => setForm(e)} style={{ cursor: 'pointer' }}>
          <td>{e.start_on.slice(5)}{e.end_on !== e.start_on ? ` ~ ${e.end_on.slice(5)}` : ''}</td><td>{sname(e.school_id)}</td>
          <td style={{ color: KIND_COLOR[e.kind] }}>{e.kind}</td><td>{e.title}</td></tr>)}</tbody></table>
    </section>
  )
}
