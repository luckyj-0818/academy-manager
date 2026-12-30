import { useState } from 'react'
import { ok, rpc } from '../db'
import { addTeacher } from '../register'
import { useTable } from '../useTable'
import type { Profile } from '../types'

export default function Teachers({ me }: { me: Profile }) {
  const { rows, save, del, reload } = useTable<Profile>('profiles')
  const boss = me.role === 'director'
  const [name, setName] = useState(''); const [busy, setBusy] = useState(false)
  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const key = name.replace(/\s/g, '')
    if (!key || busy) return
    if (rows.some(t => t.name.replace(/\s/g, '') === key)) return alert(`'${name.trim()}' 선생님은 이미 있습니다.`)
    setBusy(true)
    try { await addTeacher(name); setName(''); await reload() } catch (er: any) { alert('추가 실패: ' + er.message) }
    setBusy(false)
  }
  const link = async (p: Profile, id: string) => {
    const a = rows.find(x => x.id === id)
    if (!a || !ok(`'${p.name}' 선생님의 반을 '${a.name || a.short_name}' 계정으로 옮길까요? 그 계정으로 반과 학생 상담 내용을 볼 수 있게 됩니다.`)) return
    try { await rpc('link_teacher', { p_pending: p.id, p_account: id }); await reload() } catch (e: any) { alert('연결 실패: ' + e.message) }
  }
  return (
    <section>
      <h2>강사</h2>
      <p className="hint">선생님은 각자 가입하면 여기에 나타납니다. 아직 가입하지 않은 선생님은 이름을 적어 추가하세요. {boss ? '원장님은 역할을 바꿀 수 있습니다.' : '본인 이름만 고칠 수 있습니다.'}</p>
      <form className="row" onSubmit={add}>
        <input placeholder="선생님 이름 (예: 김새봄)" value={name} onChange={e => setName(e.target.value)} required />
        <button disabled={busy}>+ 강사 추가</button>
      </form>
      <table><thead><tr><th>이름</th><th>문서 표기 (예: 정T)</th><th>역할</th><th></th></tr></thead>
        <tbody>{rows.map(p => {
          const can = boss || p.id === me.id
          return <tr key={p.id}>
            <td><input defaultValue={p.name} disabled={!can} onBlur={e => e.target.value !== p.name && save({ id: p.id, name: e.target.value })} /></td>
            <td><input defaultValue={p.short_name} disabled={!can} style={{ width: 80 }}
              onBlur={e => e.target.value !== p.short_name && save({ id: p.id, short_name: e.target.value })} /></td>
            <td><select value={p.role} disabled={!boss || p.id === me.id || p.pending} onChange={e => save({ id: p.id, role: e.target.value as Profile['role'] })}>
              <option value="teacher">선생님</option><option value="director">원장</option></select></td>
            <td>{p.pending && <><small>아직 가입 안 함 </small>{boss && <>
              <select value="" onChange={e => link(p, e.target.value)}><option value="">가입한 계정과 연결…</option>
                {rows.filter(x => !x.pending).map(x => <option key={x.id} value={x.id}>{x.name || x.short_name || '이름 없음'}</option>)}</select>
              <button className="del" onClick={() => ok(`${p.name} 선생님을 삭제할까요? 맡은 반은 담당이 비게 됩니다.`) && del({ id: p.id })}>삭제</button></>}</>}</td>
          </tr>
        })}</tbody>
      </table>
    </section>
  )
}
