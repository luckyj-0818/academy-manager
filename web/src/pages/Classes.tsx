import { ok } from '../db'
import { useState } from 'react'
import { useTable } from '../useTable'
import { differs, sessionFields, sessionsOf } from '../schedule'
import { DAYS, type ClassStudent, type Klass, type Profile, type Room, type School, type Student } from '../types'

const blank = (me: Profile): Partial<Klass> => ({ name: '', teacher_id: me.id, room_id: null, days: [], start_time: '18:00', end_time: '22:00' })

export default function Classes({ me }: { me: Profile }) {
  const { rows, save, del } = useTable<Klass>('classes')
  const members = useTable<ClassStudent>('class_students')
  const { rows: teachers } = useTable<Profile>('profiles')
  const { rows: rooms } = useTable<Room>('rooms')
  const { rows: students } = useTable<Student>('students')
  const { rows: schools } = useTable<School>('schools')
  const [edit, setEdit] = useState<Partial<Klass> | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [add, setAdd] = useState('')
  const boss = me.role === 'director'
  const multi = !!edit && differs(sessionsOf(edit))
  const tname = (id: string | null) => teachers.find(t => t.id === id)?.short_name || teachers.find(t => t.id === id)?.name || '-'
  const label = (s: Student) => (schools.find(x => x.id === s.school_id)?.name ?? '') + (s.grade ?? '')
  const dayOrder = (d: string[]) => [...d].sort((a, b) => DAYS.indexOf(a) - DAYS.indexOf(b))

  return (
    <section>
      <h2>반 <small>{boss ? '전체 반' : '내 반'} {rows.length}개</small></h2>
      <div className="row"><button onClick={() => setEdit(blank(me))}>+ 반 만들기</button></div>
      {edit && <form className="card form" onSubmit={async e => {
        e.preventDefault()
        const { sessions: _s, days: _d, start_time: _a, end_time: _b, ...rest } = edit
        // 요일별 시간이 다른 반은 여기서 시간을 바꾸지 않음 (시간표 > 반 배치에서)
        const time = multi ? {} : sessionFields(dayOrder(edit.days ?? []).map(day => ({ day, start: edit.start_time ?? '', end: edit.end_time ?? '' })).filter(x => x.start && x.end))
        const days = multi ? {} : { days: dayOrder(edit.days ?? []) }
        if (await save({ ...rest, ...days, ...time })) setEdit(null) }}>
        <h3>{edit.id ? '반 수정' : '새 반'}</h3>
        <label>반 이름 <input placeholder="예: 중2-T 월수" value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} required /></label>
        <label>담당 <select value={edit.teacher_id ?? ''} disabled={!boss} onChange={e => setEdit({ ...edit, teacher_id: e.target.value })}>
          {teachers.map(t => <option key={t.id} value={t.id}>{t.short_name || t.name}</option>)}</select></label>
        <label>강의실 <select value={edit.room_id ?? ''} onChange={e => setEdit({ ...edit, room_id: e.target.value || null })}>
          <option value="">미정 (시간표에서 자동 배정)</option>
          {rooms.map(r => <option key={r.id} value={r.id}>{r.name} ({r.capacity}명)</option>)}</select></label>
        {multi ? <label className="wide">요일·시간 <span>{sessionsOf(edit).map(x => `${x.day} ${x.start}-${x.end}`).join(' · ')} (요일마다 시간이 달라 <b>시간표 → 반 배치</b>에서 고칩니다)</span></label> : <>
        <label>요일 <span className="days">{DAYS.map(d => <label key={d}><input type="checkbox" checked={edit.days?.includes(d)}
          onChange={e => setEdit({ ...edit, days: e.target.checked ? [...(edit.days ?? []), d] : edit.days!.filter(x => x !== d) })} />{d}</label>)}</span></label>
        <label>시간 <span><input type="time" value={edit.start_time ?? ''} onChange={e => setEdit({ ...edit, start_time: e.target.value })} /> ~ <input type="time" value={edit.end_time ?? ''} onChange={e => setEdit({ ...edit, end_time: e.target.value })} /></span></label></>}
        <div className="wide"><button>저장</button> <button type="button" className="link" onClick={() => setEdit(null)}>취소</button></div>
      </form>}
      <div className="classes">{[...rows].sort((a, b) => a.name.localeCompare(b.name)).map(c => {
        const mine = members.rows.filter(m => m.class_id === c.id).map(m => students.find(s => s.id === m.student_id)).filter(Boolean) as Student[]
        const room = rooms.find(r => r.id === c.room_id)
        const over = room && mine.length > room.capacity
        const others = students.filter(s => s.status === '재원' && !mine.includes(s))
        return <div key={c.id} className="card klass">
          <div className="khead" onClick={() => setOpen(open === c.id ? null : c.id)}>
            <b>{c.name}</b>
            <span>{tname(c.teacher_id)} · {differs(sessionsOf(c)) ? sessionsOf(c).map(x => `${x.day} ${x.start}~${x.end}`).join(' · ') : `${c.days.join('')} ${c.start_time?.slice(0, 5) ?? ''}~${c.end_time?.slice(0, 5) ?? ''}`} · {room?.name ?? '강의실 미정'}</span>
            <span className={over ? 'warn' : ''}>{mine.length}명{room ? ` / ${room.capacity}` : ''}{over ? ' 정원 초과' : ''}</span>
          </div>
          {open === c.id && <div className="kbody">
            <ul>{mine.map(s => <li key={s.id}>{s.name} <small>{label(s)}</small>
              <button className="del" onClick={() => members.del({ class_id: c.id, student_id: s.id })}>빼기</button></li>)}</ul>
            <div className="row">
              <select value={add} onChange={e => setAdd(e.target.value)}><option value="">학생 추가…</option>
                {others.map(s => <option key={s.id} value={s.id}>{s.name} ({label(s)})</option>)}</select>
              <button disabled={!add} onClick={async () => { await members.save({ class_id: c.id, student_id: add }); setAdd('') }}>추가</button>
              <span className="grow" />
              <button className="link" onClick={() => setEdit(c)}>반 정보 수정</button>
              <button className="del" onClick={() => ok(c.name + ' 반을 삭제할까요?') && del({ id: c.id })}>반 삭제</button>
            </div>
          </div>}
        </div>
      })}</div>
    </section>
  )
}
