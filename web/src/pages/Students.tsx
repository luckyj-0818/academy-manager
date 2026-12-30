import { ok } from '../db'
import { Fragment, useState } from 'react'
import { useTable } from '../useTable'
import type { ClassStudent, Klass, Profile, School, Student } from '../types'

const blank = (): Partial<Student> => ({ name: '', school_id: null, grade: null, phone: '', parent_phone: '', status: '재원', enrolled_on: new Date().toISOString().slice(0, 10), memo: '' })

export default function Students({ me }: { me: Profile }) {
  const { rows, save, del } = useTable<Student>('students')
  const { rows: schools } = useTable<School>('schools')
  const { rows: classes } = useTable<Klass>('classes')
  const { rows: members } = useTable<ClassStudent>('class_students')
  const { rows: teachers } = useTable<Profile>('profiles')
  const [view, setView] = useState('')   // '' 전체, 선생님 id, 'none' 반 미배정
  const [edit, setEdit] = useState<Partial<Student> | null>(null)
  const [q, setQ] = useState(''); const [status, setStatus] = useState('재원')
  const sch = (id: string | null) => schools.find(s => s.id === id)
  const label = (s: Student) => { const x = sch(s.school_id); return x ? `${x.name}${s.grade ?? ''}` : (s.grade ? `${s.grade}학년` : '') }
  const found = rows.filter(s => (!status || s.status === status) && (s.name.includes(q) || label(s).includes(q)))
  // 선생님별 보기: 반 담당 기준. 다른 선생님 반은 원장만 조회되므로 선생님 계정은 '내 학생'만 나옴
  const boss = me.role === 'director'
  const taught = new Map<string, Set<string>>()
  for (const m of members) {
    const t = classes.find(c => c.id === m.class_id)?.teacher_id
    if (t) taught.set(t, (taught.get(t) ?? new Set()).add(m.student_id))
  }
  const inClass = new Set(members.map(m => m.student_id))
  const inView = (v: string, s: Student) => !v || (v === 'none' ? !inClass.has(s.id) : !!taught.get(v)?.has(s.id))
  const views = [{ id: '', name: '전체' },
    ...(boss ? teachers.filter(t => taught.has(t.id)).map(t => ({ id: t.id, name: t.name || t.short_name || '이름 없음' })).sort((a, b) => a.name.localeCompare(b.name, 'ko'))
      : [{ id: me.id, name: '내 학생' }]),
    ...(boss && (view === 'none' || rows.some(s => s.status === '재원' && !inClass.has(s.id))) ? [{ id: 'none', name: '반 미배정' }] : [])]
  const shown = found.filter(s => inView(view, s))
  // 학년별 묶음: 초→중→고, 낮은 학년부터. 학교나 학년이 비어 있으면 맨 뒤
  const ko = (a: string, b: string) => a.localeCompare(b, 'ko')
  const groupOf = (s: Student) => {
    const lv = sch(s.school_id)?.level
    if (!s.grade) return { key: 'none', order: 999, title: '학년 미입력' }
    if (!lv) return { key: 'x' + s.grade, order: 900 + s.grade, title: `${s.grade}학년 (학교 미입력)` }
    return { key: lv + s.grade, order: '초중고'.indexOf(lv) * 10 + s.grade, title: `${lv}${s.grade}` }
  }
  const groups = [...shown.reduce((m, s) => {
    const g = groupOf(s)
    if (!m.has(g.key)) m.set(g.key, { ...g, list: [] })
    m.get(g.key)!.list.push(s)
    return m
  }, new Map<string, ReturnType<typeof groupOf> & { list: Student[] }>()).values()].sort((a, b) => a.order - b.order)
  // 묶음 안에서는 학교 → 이름 가나다순
  groups.forEach(g => g.list.sort((a, b) => ko(sch(a.school_id)?.name ?? '힣', sch(b.school_id)?.name ?? '힣') || ko(a.name, b.name)))
  return (
    <section>
      <h2>학생 <small>{shown.length}명</small></h2>
      <div className="tabs">{views.map(v => <button key={v.id} className={view === v.id ? 'on' : ''} onClick={() => setView(v.id)}>
        {v.name} <small>{found.filter(s => inView(v.id, s)).length}</small></button>)}</div>
      <div className="row">
        <input placeholder="이름·학교 검색" value={q} onChange={e => setQ(e.target.value)} />
        <select value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">전체</option><option>재원</option><option>휴원</option><option>퇴원</option></select>
        <button onClick={() => setEdit(blank())}>+ 신규생 등록</button>
      </div>
      {groups.length > 0 && <div className="row toc">{groups.map(g =>
        <button key={g.key} onClick={() => document.getElementById('grade-' + g.key)?.scrollIntoView({ behavior: 'smooth' })}>{g.title} <small>{g.list.length}</small></button>)}</div>}
      {edit && <form className="card form" onSubmit={async e => { e.preventDefault(); if (await save(edit)) setEdit(null) }}>
        <h3>{edit.id ? '학생 정보 수정' : '신규생 등록'}</h3>
        <label>이름 <input value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} required /></label>
        <label>학교 <select value={edit.school_id ?? ''} onChange={e => setEdit({ ...edit, school_id: e.target.value || null })}>
          <option value="">선택</option>{schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>학년 <input type="number" min={1} max={6} value={edit.grade ?? ''} onChange={e => setEdit({ ...edit, grade: e.target.value ? +e.target.value : null })} /></label>
        <label>학생 연락처 <input value={edit.phone} onChange={e => setEdit({ ...edit, phone: e.target.value })} /></label>
        <label>학부모 연락처 <input value={edit.parent_phone} onChange={e => setEdit({ ...edit, parent_phone: e.target.value })} /></label>
        <label>등록일 <input type="date" value={edit.enrolled_on} onChange={e => setEdit({ ...edit, enrolled_on: e.target.value })} /></label>
        <label>상태 <select value={edit.status} onChange={e => setEdit({ ...edit, status: e.target.value as Student['status'] })}>
          <option>재원</option><option>휴원</option><option>퇴원</option></select></label>
        <label className="wide">메모 <textarea value={edit.memo} onChange={e => setEdit({ ...edit, memo: e.target.value })} /></label>
        <div className="wide"><button>저장</button> <button type="button" className="link" onClick={() => setEdit(null)}>취소</button></div>
      </form>}
      <table><thead><tr><th>이름</th><th>학교(학년)</th><th>학부모 연락처</th><th>등록일</th><th>상태</th><th></th></tr></thead>
        <tbody>{groups.map(g => <Fragment key={g.key}>
          <tr className="grade" id={'grade-' + g.key}><th colSpan={6}>{g.title} <small>{g.list.length}명</small></th></tr>
          {g.list.map(s => <tr key={s.id}>
          <td>{s.name}</td><td>{label(s)}</td><td>{s.parent_phone}</td><td>{s.enrolled_on}</td><td>{s.status}</td>
          <td><button className="link" onClick={() => setEdit(s)}>수정</button>
            <button className="del" onClick={() => ok(s.name + ' 학생을 삭제할까요? (퇴원 처리는 상태를 바꾸세요)') && del({ id: s.id })}>삭제</button></td>
        </tr>)}</Fragment>)}</tbody>
      </table>
    </section>
  )
}
