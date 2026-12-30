import { ok } from '../db'
import { Fragment, useState } from 'react'
import { EnrollError, findSchool, registerStudent, schoolLevel, willCreate, type StudentForm } from '../register'
import { useTable } from '../useTable'
import type { ClassStudent, Klass, Profile, School, Student } from '../types'

const blank = (): StudentForm => ({ school: '', level: '', klass: '', teacher: '', name: '', school_id: null, grade: null, phone: '', parent_phone: '', status: '재원', enrolled_on: new Date().toISOString().slice(0, 10), memo: '' })

export default function Students({ me }: { me: Profile }) {
  const { rows, reload, del } = useTable<Student>('students')
  const { rows: schools, reload: reloadSchools } = useTable<School>('schools')
  const { rows: classes, reload: reloadClasses } = useTable<Klass>('classes')
  const { rows: members, reload: reloadMembers } = useTable<ClassStudent>('class_students')
  const { rows: teachers, reload: reloadTeachers } = useTable<Profile>('profiles')
  const [view, setView] = useState('')   // '' 전체, 선생님 id, 'none' 반 미배정
  const [edit, setEdit] = useState<StudentForm | null>(null)
  const [busy, setBusy] = useState(false)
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
  const data = { me, schools, classes, teachers, members }
  const tname = (id: string | null) => { const t = teachers.find(x => x.id === id); return t?.name || t?.short_name || '' }
  const mine = edit?.id ? members.filter(m => m.student_id === edit.id).map(m => classes.find(c => c.id === m.class_id)).filter(c => !!c) : []
  const fresh = edit ? willCreate(data, edit) : []
  const needLevel = !!edit?.school.trim() && !findSchool(data, edit.school) && !schoolLevel(edit.school)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!edit || busy) return
    setBusy(true)
    try { await registerStudent(data, edit); setEdit(null) }
    catch (er: any) {
      if (er instanceof EnrollError) { setEdit({ ...edit, id: er.studentId }); alert('학생은 저장했지만 반에 넣지 못했습니다: ' + er.message) }
      else alert('저장 실패: ' + er.message)
    }
    await Promise.all([reload(), reloadSchools(), reloadClasses(), reloadMembers(), reloadTeachers()])
    setBusy(false)
  }
  // 이미 있는 반을 고르면 담당 선생님도 채움
  const pickClass = (klass: string) => {
    const same = classes.filter(c => c.name === klass)
    const one = new Set(same.map(c => c.teacher_id)).size === 1 ? tname(same[0].teacher_id) : ''
    setEdit({ ...edit!, klass, teacher: edit!.teacher || one })
  }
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
      {edit && <form className="card form" onSubmit={submit}>
        <h3>{edit.id ? '학생 정보 수정' : '신규생 등록'}</h3>
        <label>이름 <input value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} required /></label>
        <label>학교 <input list="school-list" placeholder="예: 망포중" value={edit.school} onChange={e => setEdit({ ...edit, school: e.target.value })} /></label>
        <datalist id="school-list">{schools.map(s => <option key={s.id} value={s.name} />)}</datalist>
        {needLevel && <label>학교 구분 <select required value={edit.level} onChange={e => setEdit({ ...edit, level: e.target.value as StudentForm['level'] })}>
          <option value="">선택</option><option>초</option><option>중</option><option>고</option></select></label>}
        <label>학년 <input type="number" min={1} max={6} value={edit.grade ?? ''} onChange={e => setEdit({ ...edit, grade: e.target.value ? +e.target.value : null })} /></label>
        <label>{edit.id ? '반 추가' : '반'} <input list="class-list" placeholder="예: 중2-T 월수" value={edit.klass} required={!!edit.teacher.trim()} onChange={e => pickClass(e.target.value)} />
          {mine.length > 0 && <small>지금 반: {mine.map(c => c.name + (tname(c.teacher_id) && ` (${tname(c.teacher_id)})`)).join(', ')}. 빼는 것은 반 메뉴에서 합니다.</small>}</label>
        <datalist id="class-list">{[...new Set(classes.map(c => c.name))].map(n => <option key={n} value={n} />)}</datalist>
        <label>선생님 <input list="teacher-list" placeholder={`비워 두면 ${me.name || '본인'}`} value={edit.teacher} onChange={e => setEdit({ ...edit, teacher: e.target.value })} /></label>
        <datalist id="teacher-list">{teachers.filter(t => t.name || t.short_name).map(t => <option key={t.id} value={t.name || t.short_name} />)}</datalist>
        <label>학생 연락처 <input value={edit.phone} onChange={e => setEdit({ ...edit, phone: e.target.value })} /></label>
        <label>학부모 연락처 <input value={edit.parent_phone} onChange={e => setEdit({ ...edit, parent_phone: e.target.value })} /></label>
        <label>등록일 <input type="date" value={edit.enrolled_on} onChange={e => setEdit({ ...edit, enrolled_on: e.target.value })} /></label>
        <label>상태 <select value={edit.status} onChange={e => setEdit({ ...edit, status: e.target.value as Student['status'] })}>
          <option>재원</option><option>휴원</option><option>퇴원</option></select></label>
        <label className="wide">메모 <textarea value={edit.memo} onChange={e => setEdit({ ...edit, memo: e.target.value })} /></label>
        {fresh.length > 0 && <p className="wide newinfo">저장하면 새로 등록됩니다: {fresh.join(', ')}</p>}
        <div className="wide"><button disabled={busy}>저장</button> <button type="button" className="link" onClick={() => setEdit(null)}>취소</button></div>
      </form>}
      <table><thead><tr><th>이름</th><th>학교(학년)</th><th>학부모 연락처</th><th>등록일</th><th>상태</th><th></th></tr></thead>
        <tbody>{groups.map(g => <Fragment key={g.key}>
          <tr className="grade" id={'grade-' + g.key}><th colSpan={6}>{g.title} <small>{g.list.length}명</small></th></tr>
          {g.list.map(s => <tr key={s.id}>
          <td>{s.name}</td><td>{label(s)}</td><td>{s.parent_phone}</td><td>{s.enrolled_on}</td><td>{s.status}</td>
          <td><button className="link" onClick={() => setEdit({ ...blank(), ...s, school: sch(s.school_id)?.name ?? '' })}>수정</button>
            <button className="del" onClick={() => ok(s.name + ' 학생을 삭제할까요? (퇴원 처리는 상태를 바꾸세요)') && del({ id: s.id })}>삭제</button></td>
        </tr>)}</Fragment>)}</tbody>
      </table>
    </section>
  )
}
