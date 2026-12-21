import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import './style.css'
import { supabase } from './db'

// 가입 확인 메일 링크로 들어오면 주소의 로그인 정보를 먼저 처리한 뒤 화면을 띄운다
async function start() {
  if (supabase && /access_token|error_description/.test(location.hash)) {
    await supabase.auth.getSession()
    history.replaceState(null, '', location.pathname + '#/')
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode><HashRouter><App /></HashRouter></StrictMode>)
}
start()
