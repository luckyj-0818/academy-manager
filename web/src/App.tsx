import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { DEMO, currentProfile, supabase } from './db'
import type { Profile } from './types'
import Login from './pages/Login'
import Students from './pages/Students'
import Classes from './pages/Classes'
import Teachers from './pages/Teachers'
import Schools from './pages/Schools'
import Rooms from './pages/Rooms'
import Timetable from './pages/Timetable'
import Progress from './pages/Progress'
import Counsels from './pages/Counsels'
import Scores from './pages/Scores'
import Textbooks from './pages/Textbooks'
import Calendar from './pages/Calendar'

export default function App() {
  const [me, setMe] = useState<Profile | null | undefined>(undefined)
  const [err, setErr] = useState('')
  useEffect(() => {
    const load = () => currentProfile().then(p => { setErr(''); setMe(p) }).catch(e => { setErr(e.message); setMe(null) })
    load()
    const sub = supabase?.auth.onAuthStateChange(ev => { if (ev !== 'TOKEN_REFRESHED') load() })
    return () => sub?.data.subscription.unsubscribe()
  }, [])
  if (err) return <div className="center"><div className="card login"><h2>로그인 문제</h2><p className="msg">{err}</p>
    <button onClick={() => supabase!.auth.signOut().then(() => location.reload())}>처음으로</button></div></div>
  if (me === undefined) return <div className="center">불러오는 중…</div>
  if (!me) return <Login />
  return (
    <div className="app">
      <aside className="side">
        <b className="brand">학원 업무 관리</b>
        <nav>
          <small>수업</small>
          <NavLink to="/timetable">시간표</NavLink>
          <NavLink to="/progress">진도</NavLink>
          <NavLink to="/counsels">상담</NavLink>
          <NavLink to="/scores">내신</NavLink>
          <NavLink to="/textbooks">교재·TEST</NavLink>
          <NavLink to="/calendar">학사일정</NavLink>
          <small>기본 정보</small>
          <NavLink to="/students">학생</NavLink>
          <NavLink to="/classes">반</NavLink>
          <NavLink to="/teachers">강사</NavLink>
          <NavLink to="/schools">학교</NavLink>
          <NavLink to="/rooms">강의실</NavLink>
        </nav>
        <div className="me">{me.name || '이름 없음'} ({me.role === 'director' ? '원장' : '선생님'})
          {!DEMO && <button className="link" onClick={() => supabase!.auth.signOut()}>로그아웃</button>}</div>
      </aside>
      <div className="content">
      {DEMO && <div className="demo">미리보기 모드입니다. 입력한 내용은 이 브라우저에만 저장됩니다.</div>}
      <main>
        <Routes>
          <Route path="/timetable" element={<Timetable me={me} />} />
          <Route path="/progress" element={<Progress me={me} />} />
          <Route path="/counsels" element={<Counsels me={me} />} />
          <Route path="/scores" element={<Scores me={me} />} />
          <Route path="/textbooks" element={<Textbooks />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/students" element={<Students me={me} />} />
          <Route path="/classes" element={<Classes me={me} />} />
          <Route path="/teachers" element={<Teachers me={me} />} />
          <Route path="/schools" element={<Schools />} />
          <Route path="/rooms" element={<Rooms />} />
          <Route path="*" element={<Navigate to="/timetable" />} />
        </Routes>
      </main>
      </div>
    </div>
  )
}
