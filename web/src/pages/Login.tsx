import { useState } from 'react'
import { supabase } from '../db'

const ko = (m: string) =>
  /invalid login/i.test(m) ? '이메일 또는 비밀번호가 맞지 않습니다.' :
  /not confirmed/i.test(m) ? '가입 확인 메일의 링크를 먼저 눌러 주세요.' :
  /already registered/i.test(m) ? '이미 가입된 이메일입니다. 로그인해 주세요.' : m

export default function Login() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [name, setName] = useState('')
  const [msg, setMsg] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg('')
    const r = mode === 'in'
      ? await supabase!.auth.signInWithPassword({ email, password: pw })
      : await supabase!.auth.signUp({ email, password: pw, options: { data: { name } } })
    if (r.error) setMsg(ko(r.error.message))
    else if (mode === 'up' && !r.data.session) setMsg('가입 확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인하세요.')
  }
  return (
    <div className="center">
      <form className="card login" onSubmit={submit}>
        <h2>학원 업무 관리</h2>
        {mode === 'up' && <input placeholder="이름 (예: 정다운)" value={name} onChange={e => setName(e.target.value)} required />}
        <input type="email" placeholder="이메일" value={email} onChange={e => setEmail(e.target.value)} required />
        <input type="password" placeholder="비밀번호 (6자 이상)" value={pw} onChange={e => setPw(e.target.value)} required />
        <button>{mode === 'in' ? '로그인' : '가입하기'}</button>
        <button type="button" className="link" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
          {mode === 'in' ? '처음이신가요? 가입하기' : '로그인으로 돌아가기'}</button>
        {msg && <p className="msg">{msg}</p>}
      </form>
    </div>
  )
}
