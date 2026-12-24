import { useCallback, useEffect, useMemo, useState } from 'react'
import { list, ok, remove, termSchedule, upsert } from '../db'
import { useTable } from '../useTable'
import { autoSchedule, differs, patternDays, sessionFields, sessionText, sessionsOf, slotOf, timeLabel, type Result } from '../schedule'
import { download, makeHwpx, type Cell } from '../hwpx/hwpx'
import { DAYS, DEFAULT_SLOTS, TERM_KINDS, type Avail, type Profile, type Room, type Sched, type School, type Session, type Slot, type Student, type Term } from '../types'

type Tab = 'grid' | 'classes' | 'avail' | 'setup'

export default function Timetable({ me }: { me: Profile }) {
  const terms = useTable<Term>('terms')
  const { rows: teachers } = useTable<Profile>('profiles')
  const { rows: rooms } = useTable<Room>('rooms')
  const { rows: students } = useTable<Student>('students')
  const { rows: schools } = useTable<School>('schools')
  const [termId, setTermId] = useState('')
  const [tab, setTab] = useState<Tab>('grid')
  const [sched, setSched] = useState<Sched[]>([])
  const [avail, setAvail] = useState<Avail[]>([])
  const [result, setResult] = useState<Result | null>(null)
  const term = terms.rows.find(t => t.id === termId)
  const boss = me.role === 'director'

  useEffect(() => { if (!termId && terms.rows.length) setTermId(terms.rows[terms.rows.length - 1].id) }, [terms.rows, termId])
  const reload = useCallback(async () => {
    if (!termId) return
    try {
      setSched(await termSchedule(termId))
      setAvail((await list<Avail>('availability')).filter(a => a.term_id === termId))
    } catch (e: any) { alert('불러오기 실패: ' + e.message) }
  }, [termId])
  useEffect(() => { reload(); setResult(null) }, [reload])

  const sname = useMemo(() => new Map(students.map(s => [s.id, s.name])), [students])
  const slabel = (s: Student) => (schools.find(x => x.id === s.school_id)?.name ?? '') + (s.grade ?? '')
  const tname = (id: string | null) => { const t = teachers.find(x => x.id === id); return t ? (t.short_name || t.name) : '-' }
  const rname = (id: string | null) => rooms.find(r => r.id === id)?.name ?? ''
  const canEdit = (c: Sched) => boss || c.teacher_id === me.id

  const [newName, setNewName] = useState<string | null>(null)
  const newTerm = async () => {
    const name = (newName ?? '').trim(); setNewName(null)
    if (!name) return
    const kind = name.includes('특강') ? '특강' : name.includes('내신') ? '내신대비' : '학기중'
    const id = crypto.randomUUID()
    await terms.save({ id, name, kind, slots: DEFAULT_SLOTS[kind] ?? DEFAULT_SLOTS['학기중'], patterns: kind === '특강' ? ['월수금', '화목'] : ['월수', '화목', '금토', '월금'] } as any)
    setTermId(id); setTab('setup')
  }

  const runAuto = async () => {
    if (!term) return
    const a = new Map<string, Set<string>>()
    avail.forEach(x => { if (!a.has(x.student_id)) a.set(x.student_id, new Set()); a.get(x.student_id)!.add(x.day + '|' + x.slot) })
    const r = autoSchedule({ all: sched, editable: new Set(sched.filter(canEdit).map(c => c.id)), slots: term.slots, patterns: term.patterns, rooms, avail: a, names: sname })
    setResult(r)
    for (const p of r.placed) await upsert('classes', p)
    await reload(); setTab('grid')
  }

  const exportHwpx = async () => {
    if (!term) return
    const { header, rows } = gridData(term, sched, teachers, sname, rname)
    const head: Cell[] = [{ text: '시간', head: true, rowSpan: 2 }, ...header.days.map(d => ({ text: d, head: true, colSpan: header.tcols.length }))]
    const pad = (cells: Cell[]) => cells.flatMap(c => [c, ...Array((c.colSpan ?? 1) - 1).fill(null)])
    const sub: (Cell | null)[] = [null, ...header.days.flatMap(() => header.tcols.map(t => ({ text: tname(t), head: true })))]
    const body = rows.map(r => [{ text: r.label, head: true } as Cell, ...r.cells.map(t => ({ text: t } as Cell))])
    const byClass = classRows(term, sched)
    const blob = await makeHwpx([
      { kind: 'title', text: `<${term.name} 시간표>`, right: new Date().toLocaleDateString('ko-KR') + ' 기준' },
      { kind: 'table', rows: [pad(head), sub, ...body], widths: [5, ...Array(header.days.length * header.tcols.length).fill(10)] },
      { kind: 'text', text: '' },
      { kind: 'text', text: '■ 반별 요일·시간 (※ 요일마다 시간이 다른 반)', bold: true },
      { kind: 'table', widths: [14, 6, 8, ...byClass.days.map(() => 9)], rows: [
        ['반', '담당', '강의실', ...byClass.days].map(t => ({ text: t, head: true })),
        ...byClass.rows.map(r => [{ text: (r.diff ? '※ ' : '') + r.c.name, head: true }, { text: tname(r.c.teacher_id) }, { text: rname(r.c.room_id) }, ...r.cells.map(t => ({ text: t }))]),
      ] },
    ], { landscape: true })
    download(blob, `${term.name} 시간표.hwpx`)
  }

  return (
    <section>
      <h2>시간표</h2>
      <div className="row">
        <select value={termId} onChange={e => setTermId(e.target.value)}>
          {!terms.rows.length && <option value="">시간표 없음</option>}
          {terms.rows.map(t => <option key={t.id} value={t.id}>{t.name} ({t.kind})</option>)}</select>
        {newName === null ? <button className="link" onClick={() => setNewName('')}>+ 새 시간표</button> : <>
          <input autoFocus placeholder="예: 2027 1학기, 2027 겨울특강" value={newName} onChange={e => setNewName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && newTerm()} />
          <button onClick={newTerm}>만들기</button><button className="link" onClick={() => setNewName(null)}>취소</button></>}
      </div>
      {!term ? <p className="hint">새 학기·내신대비·특강마다 시간표를 하나씩 만드세요. "+ 새 시간표"를 눌러 시작합니다.</p> : <>
        <div className="tabs">
          {([['grid', '시간표 보기'], ['classes', '반 배치'], ['avail', '학생 가능 시간'], ['setup', '설정']] as [Tab, string][]).map(([k, l]) =>
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        </div>

        {result && <div className="card">
          <b>자동 배치 결과:</b> {result.placed.length}개 반 배치{result.problems.length ? `, ${result.problems.length}개 반 실패` : ''}
          {result.problems.map(p => <div key={p.id} className="warn">• {sched.find(c => c.id === p.id)?.name}: {p.reason}</div>)}
          {result.warnings.map((w, i) => <div key={i} className="hint">• {w}</div>)}
        </div>}

        {tab === 'grid' && <Grid term={term} sched={sched} teachers={teachers} sname={sname} rname={rname} tname={tname} rooms={rooms}
          onAuto={runAuto} onExport={exportHwpx} />}
        {tab === 'classes' && <ClassList term={term} sched={sched} me={me} teachers={teachers} rooms={rooms} students={students}
          slabel={slabel} canEdit={canEdit} reload={reload} onAuto={runAuto} terms={terms.rows} />}
        {tab === 'avail' && <AvailGrid term={term} students={students} avail={avail} slabel={slabel} sched={sched} reload={reload} />}
        {tab === 'setup' && <Setup term={term} save={terms.save} del={async () => {
          if (ok(term.name + ' 시간표를 삭제할까요? (이 시간표의 반도 같이 지워집니다)')) { await terms.del({ id: term.id }); setTermId('') } }} />}
      </>}
    </section>
  )
}

// 표 데이터: 열 = 요일 × 선생님, 행 = 시간대 (반은 요일마다 그 요일 시간 칸에 들어감)
function gridData(term: Term, sched: Sched[], teachers: Profile[], sname: Map<string, string>, rname: (id: string | null) => string) {
  const all = sched.map(c => ({ c, ss: sessionsOf(c) }))
  const days = DAYS.filter(d => term.patterns.some(p => patternDays(p).includes(d)) || all.some(x => x.ss.some(s => s.day === d)))
  const tcols = teachers.filter(t => sched.some(c => c.teacher_id === t.id)).map(t => t.id)
  if (!tcols.length) tcols.push('')
  const labels: Slot[] = [...term.slots]
  all.forEach(x => x.ss.forEach(s => { if (!slotOf(labels, s)) labels.push({ label: `${s.start}-${s.end}`, start: s.start, end: s.end }) }))
  labels.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))
  const rows = labels.map(sl => ({
    label: sl.label,
    cells: days.flatMap(d => tcols.map(t => all.filter(x => (!t || x.c.teacher_id === t) && x.ss.some(s => s.day === d && s.start === sl.start && s.end === sl.end))
      .map(({ c, ss }) => [`${c.name}${rname(c.room_id) ? ` [${rname(c.room_id)}]` : ''}`, c.student_ids.map(id => sname.get(id) ?? '').join(', '),
        differs(ss) ? `※ ${sessionText(term.slots, ss)}` : '', c.note].filter(Boolean).join('\n')).join('\n\n'))),
  }))
  return { header: { days, tcols }, rows }
}

// 반별 표: 행 = 반, 열 = 요일, 칸 = 그 요일 시간
function classRows(term: Term, sched: Sched[]) {
  const all = [...sched].sort((a, b) => a.name.localeCompare(b.name)).map(c => ({ c, ss: sessionsOf(c) }))
  const days = DAYS.filter(d => term.patterns.some(p => patternDays(p).includes(d)) || all.some(x => x.ss.some(s => s.day === d)))
  return { days, rows: all.map(({ c, ss }) => ({ c, diff: differs(ss), cells: days.map(d => { const s = ss.find(x => x.day === d); return s ? timeLabel(term.slots, s) : '' }) })) }
}

const COLORS = ['#e3eeff', '#e6f6e9', '#fff1db', '#f3e8ff', '#ffe5e5', '#e0f7f7', '#fdf2c4', '#ece9e4']
const colorOf = (id: string) => COLORS[[...id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % COLORS.length]

function Grid(p: { term: Term; sched: Sched[]; teachers: Profile[]; rooms: Room[]; sname: Map<string, string>; rname: (id: string | null) => string; tname: (id: string | null) => string; onAuto: () => void; onExport: () => void }) {
  const [view, setView] = useState<'time' | 'class'>('time')
  const { header, rows } = gridData(p.term, p.sched, p.teachers, p.sname, p.rname)
  const byClass = classRows(p.term, p.sched)
  const unplaced = p.sched.filter(c => !sessionsOf(c).length)
  const byName = new Map(p.sched.map(c => [c.name, c.id]))
  return <>
    <div className="row">
      <button onClick={p.onAuto}>자동 배치</button>
      <button className="link" onClick={p.onExport}>한글파일 다운로드</button>
      <span className="grow" />
      <div className="seg"><button className={view === 'time' ? 'on' : ''} onClick={() => setView('time')}>시간대별</button>
        <button className={view === 'class' ? 'on' : ''} onClick={() => setView('class')}>반별</button></div>
    </div>
    {unplaced.length > 0 && <p className="warn">시간 미정 반: {unplaced.map(c => c.name).join(', ')}</p>}
    {view === 'time' ? <>
      <p className="hint">같은 반은 같은 색이에요. ※ 표시는 요일마다 시간이 다른 반입니다.</p>
      <div className="scroll"><table className="tt">
        <thead>
          <tr><th rowSpan={2}>시간</th>{header.days.map(d => <th key={d} colSpan={header.tcols.length}>{d}</th>)}</tr>
          <tr>{header.days.flatMap(d => header.tcols.map(t => <th key={d + t}>{p.tname(t)}</th>))}</tr>
        </thead>
        <tbody>{rows.map(r => <tr key={r.label}><th>{r.label}</th>{r.cells.map((c, i) => <td key={i}>{c.split('\n\n').filter(Boolean).map((blk, k) => {
          const [first, ...rest] = blk.split('\n'); const id = byName.get(first.replace(/ \[.*\]$/, ''))
          return <div key={k} className="blk" style={{ background: id ? colorOf(id) : undefined }}><b>{first}</b>{rest.map((l, j) => <div key={j} className={l.startsWith('※') ? 'diff' : ''}>{l}</div>)}</div>
        })}</td>)}</tr>)}</tbody>
      </table></div>
    </> : <div className="scroll"><table className="tt byclass">
      <thead><tr><th>반</th><th>담당</th><th>강의실</th>{byClass.days.map(d => <th key={d}>{d}</th>)}</tr></thead>
      <tbody>{byClass.rows.map(r => <tr key={r.c.id} className={r.diff ? 'diffrow' : ''}>
        <th style={{ background: colorOf(r.c.id) }}>{r.c.name}{r.diff && <span className="diff"> ※</span>}</th><td>{p.tname(r.c.teacher_id)}</td><td>{p.rname(r.c.room_id)}</td>
        {r.cells.map((t, i) => <td key={i}><b>{t}</b></td>)}</tr>)}</tbody>
    </table></div>}
  </>
}

// 요일별 시간 고르기: 요일을 누르고, 시간대를 고르면 끝. "모두 같게"로 한 번에 바꾸기
function TimeEditor({ term, value, onSave }: { term: Term; value: Session[]; onSave: (s: Session[] | null) => void }) {
  const days = DAYS.filter(d => d !== '일' || value.some(s => s.day === d))
  const def = value[value.length - 1] ?? { start: term.slots[0]?.start ?? '18:00', end: term.slots[0]?.end ?? '22:00' }
  const [custom, setCustom] = useState<Record<string, boolean>>({})
  const toggle = (d: string) => onSave(value.some(s => s.day === d) ? value.filter(s => s.day !== d) : [...value, { day: d, start: def.start, end: def.end }])
  const setSlot = (d: string, label: string) => {
    if (label === '*') { setCustom({ ...custom, [d]: true }); return }
    const sl = term.slots.find(x => x.label === label)!
    setCustom({ ...custom, [d]: false })
    onSave(value.map(s => s.day === d ? { ...s, start: sl.start, end: sl.end } : s))
  }
  const sorted = sessionsOf({ sessions: value })
  return <div className="te">
    <div className="row">
      {days.map(d => <button key={d} type="button" className={'chip' + (value.some(s => s.day === d) ? ' on' : '')} onClick={() => toggle(d)}>{d}</button>)}
      {value.length > 1 && <select value="" onChange={e => { const sl = term.slots.find(x => x.label === e.target.value); if (sl) onSave(value.map(s => ({ ...s, start: sl.start, end: sl.end }))) }}>
        <option value="">모두 같은 시간으로…</option>{term.slots.map(x => <option key={x.label}>{x.label}</option>)}</select>}
      <button type="button" className="link" onClick={() => onSave(null)}>자동 배치에 맡기기</button>
    </div>
    {sorted.length > 0 && <div className="row">{sorted.map(s => {
      const sl = slotOf(term.slots, s); const isCustom = custom[s.day] || !sl
      return <span key={s.day} className="tday"><b>{s.day}</b>
        <select value={isCustom ? '*' : sl!.label} onChange={e => setSlot(s.day, e.target.value)}>
          {term.slots.map(x => <option key={x.label}>{x.label}</option>)}<option value="*">직접 입력</option></select>
        {isCustom && <><input type="time" value={s.start} onChange={e => onSave(value.map(x => x.day === s.day ? { ...x, start: e.target.value } : x))} />~
          <input type="time" value={s.end} onChange={e => onSave(value.map(x => x.day === s.day ? { ...x, end: e.target.value } : x))} /></>}
      </span>
    })}</div>}
  </div>
}

function ClassList(p: { term: Term; sched: Sched[]; me: Profile; teachers: Profile[]; rooms: Room[]; students: Student[]; terms: Term[]
  slabel: (s: Student) => string; canEdit: (c: Sched) => boolean; reload: () => Promise<void>; onAuto: () => void }) {
  const [name, setName] = useState(''); const [teacher, setTeacher] = useState(p.me.id)
  const [open, setOpen] = useState<string | null>(null); const [add, setAdd] = useState('')
  const [timeOf, setTimeOf] = useState<string | null>(null)
  const [from, setFrom] = useState('')
  const boss = p.me.role === 'director'
  const empty = { days: [], sessions: [], start_time: null, end_time: null, room_id: null }
  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    try { await upsert('classes', { name, teacher_id: teacher, term_id: p.term.id, ...empty }); setName(''); await p.reload() }
    catch (er: any) { alert('저장 실패: ' + er.message) }
  }
  const copyFrom = async () => {
    const src = await termSchedule(from)
    for (const c of src.filter(p.canEdit)) {
      const id = crypto.randomUUID()
      await upsert('classes', { id, name: c.name, teacher_id: c.teacher_id, term_id: p.term.id, ...empty })
      for (const s of c.student_ids) await upsert('class_students', { class_id: id, student_id: s })
    }
    setFrom(''); await p.reload()
  }
  const saveTime = async (c: Sched, ss: Session[] | null) => {
    try {
      await upsert('classes', { id: c.id, ...sessionFields(ss ?? []), locked: !!ss?.length })
      await p.reload()
    } catch (er: any) { alert('저장 실패: ' + er.message) }
  }
  return <>
    <form className="row" onSubmit={create}>
      <input placeholder="반 이름 (예: 중2-T)" value={name} onChange={e => setName(e.target.value)} required />
      <select value={teacher} disabled={!boss} onChange={e => setTeacher(e.target.value)}>
        {p.teachers.map(t => <option key={t.id} value={t.id}>{t.short_name || t.name}</option>)}</select>
      <button>반 추가</button>
      <span className="grow" />
      <select value={from} onChange={e => setFrom(e.target.value)}><option value="">다른 시간표에서 반 가져오기…</option>
        {p.terms.filter(t => t.id !== p.term.id).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      {from && <button type="button" onClick={copyFrom}>가져오기</button>}
    </form>
    <p className="hint">시간을 누르면 요일마다 시간을 따로 고를 수 있어요. 직접 정한 반은 고정(🔒)되어 자동 배치가 건드리지 않아요.</p>
    <div className="classes">{p.sched.map(c => {
      const edit = p.canEdit(c)
      const ss = sessionsOf(c)
      const room = p.rooms.find(r => r.id === c.room_id)
      const others = p.students.filter(s => s.status === '재원' && !c.student_ids.includes(s.id))
      return <div key={c.id} className="card klass">
        <div className="khead">
          <b onClick={() => setOpen(open === c.id ? null : c.id)} style={{ cursor: 'pointer' }}>{c.name} ▾</b>
          <span>{p.teachers.find(t => t.id === c.teacher_id)?.short_name}</span>
          <button type="button" className={'timebtn' + (differs(ss) ? ' diff' : '')} disabled={!edit} onClick={() => setTimeOf(timeOf === c.id ? null : c.id)}>
            {ss.length ? sessionText(p.term.slots, ss) : '시간 정하기'} {c.locked ? '🔒' : ss.length ? '(자동)' : ''}</button>
          {edit ? <select value={c.room_id ?? ''} onChange={async e => { await upsert('classes', { id: c.id, room_id: e.target.value || null }); await p.reload() }}>
            <option value="">강의실 자동</option>{p.rooms.map(r => <option key={r.id} value={r.id}>{r.name} ({r.capacity})</option>)}</select>
            : <span>{room?.name}</span>}
          <span className={room && c.student_ids.length > room.capacity ? 'warn' : ''}>{c.student_ids.length}명</span>
        </div>
        {timeOf === c.id && edit && <div className="kbody"><TimeEditor term={p.term} value={ss} onSave={v => saveTime(c, v)} /></div>}
        {open === c.id && <div className="kbody">
          <ul>{c.student_ids.map(id => { const s = p.students.find(x => x.id === id); return <li key={id}>{s?.name} <small>{s && p.slabel(s)}</small>
            {edit && <button className="del" onClick={async () => { await remove('class_students', { class_id: c.id, student_id: id }); await p.reload() }}>빼기</button>}</li> })}</ul>
          {edit && <div className="row">
            <select value={add} onChange={e => setAdd(e.target.value)}><option value="">학생 추가…</option>
              {others.map(s => <option key={s.id} value={s.id}>{s.name} ({p.slabel(s)})</option>)}</select>
            <button disabled={!add} onClick={async () => { await upsert('class_students', { class_id: c.id, student_id: add }); setAdd(''); await p.reload() }}>추가</button>
            <input placeholder="메모 (예: 안지후(7시))" defaultValue={c.note} onBlur={async e => { if (e.target.value !== c.note) { await upsert('classes', { id: c.id, note: e.target.value }); await p.reload() } }} />
            <span className="grow" />
            <button className="del" onClick={async () => { if (ok(c.name + ' 반을 삭제할까요?')) { await remove('classes', { id: c.id }); await p.reload() } }}>반 삭제</button>
          </div>}
        </div>}
      </div>
    })}</div>
    {p.sched.length > 0 && <div className="row"><button onClick={p.onAuto}>자동 배치</button></div>}
  </>
}

function AvailGrid(p: { term: Term; students: Student[]; avail: Avail[]; sched: Sched[]; slabel: (s: Student) => string; reload: () => Promise<void> }) {
  const days = DAYS.filter(d => p.term.patterns.some(x => patternDays(x).includes(d)))
  const [onlyClass, setOnlyClass] = useState(true)
  const [q, setQ] = useState('')
  const inClass = new Set(p.sched.flatMap(c => c.student_ids))
  const list = p.students.filter(s => s.status === '재원' && (!onlyClass || inClass.has(s.id)) && s.name.includes(q))
    .sort((a, b) => p.slabel(a).localeCompare(p.slabel(b)) || a.name.localeCompare(b.name))
  const has = (sid: string, d: string, sl: string) => p.avail.some(a => a.student_id === sid && a.day === d && a.slot === sl)
  const toggle = async (sid: string, d: string, sl: string) => {
    const row = { term_id: p.term.id, student_id: sid, day: d, slot: sl }
    if (has(sid, d, sl)) await remove('availability', row); else await upsert('availability', row)
    await p.reload()
  }
  const setAll = async (sid: string, on: boolean) => {
    for (const d of days) for (const s of p.term.slots) {
      const row = { term_id: p.term.id, student_id: sid, day: d, slot: s.label }
      if (on && !has(sid, d, s.label)) await upsert('availability', row)
      if (!on && has(sid, d, s.label)) await remove('availability', row)
    }
    await p.reload()
  }
  return <>
    <div className="row">
      <input placeholder="이름 검색" value={q} onChange={e => setQ(e.target.value)} />
      <label><input type="checkbox" checked={onlyClass} onChange={e => setOnlyClass(e.target.checked)} /> 이 시간표 반에 있는 학생만</label>
    </div>
    <p className="hint">학생이 <b>올 수 있는</b> 칸을 눌러 표시하세요. 아무것도 표시 안 한 학생은 언제든 된다고 봅니다.</p>
    <div className="scroll"><table className="av">
      <thead><tr><th rowSpan={2}>학생</th>{days.map(d => <th key={d} colSpan={p.term.slots.length}>{d}</th>)}<th rowSpan={2}></th></tr>
        <tr>{days.flatMap(d => p.term.slots.map(s => <th key={d + s.label} className="sl">{s.label}</th>))}</tr></thead>
      <tbody>{list.map(s => <tr key={s.id}>
        <td className="nm">{s.name} <small>{p.slabel(s)}</small></td>
        {days.flatMap(d => p.term.slots.map(sl => { const on = has(s.id, d, sl.label)
          return <td key={d + sl.label} className={'ck' + (on ? ' on' : '')} onClick={() => toggle(s.id, d, sl.label)}>{on ? '○' : ''}</td> }))}
        <td><button className="link" onClick={() => setAll(s.id, true)}>전체</button><button className="del" onClick={() => setAll(s.id, false)}>비우기</button></td>
      </tr>)}</tbody>
    </table></div>
  </>
}

function Setup(p: { term: Term; save: (t: Partial<Term>) => Promise<boolean>; del: () => void }) {
  const [name, setName] = useState(p.term.name); const [kind, setKind] = useState(p.term.kind)
  const [slots, setSlots] = useState<Slot[]>(p.term.slots); const [pats, setPats] = useState(p.term.patterns.join(', '))
  useEffect(() => { setName(p.term.name); setKind(p.term.kind); setSlots(p.term.slots); setPats(p.term.patterns.join(', ')) }, [p.term])
  return <form className="card form" onSubmit={async e => { e.preventDefault()
    await p.save({ id: p.term.id, name, kind, slots: slots.filter(s => s.label && s.start && s.end), patterns: pats.split(/[,\s]+/).filter(Boolean) }) }}>
    <label>이름 <input value={name} onChange={e => setName(e.target.value)} /></label>
    <label>종류 <select value={kind} onChange={e => setKind(e.target.value)}>{TERM_KINDS.map(k => <option key={k}>{k}</option>)}</select></label>
    <label className="wide">요일 묶음 (쉼표로 구분, 예: 월수, 화목, 금토, 월수금)<input value={pats} onChange={e => setPats(e.target.value)} /></label>
    <div className="wide"><b style={{ fontSize: 13, color: '#555' }}>시간대</b>
      {slots.map((s, i) => <div key={i} className="row">
        <input style={{ width: 80 }} placeholder="이름" value={s.label} onChange={e => setSlots(slots.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
        <input type="time" value={s.start} onChange={e => setSlots(slots.map((x, j) => j === i ? { ...x, start: e.target.value } : x))} /> ~
        <input type="time" value={s.end} onChange={e => setSlots(slots.map((x, j) => j === i ? { ...x, end: e.target.value } : x))} />
        <button type="button" className="del" onClick={() => setSlots(slots.filter((_, j) => j !== i))}>빼기</button>
      </div>)}
      <button type="button" className="link" onClick={() => setSlots([...slots, { label: '', start: '', end: '' }])}>+ 시간대 추가</button>
    </div>
    <div className="wide"><button>저장</button> <span className="grow" /> <button type="button" className="del" onClick={p.del}>이 시간표 삭제</button></div>
  </form>
}
