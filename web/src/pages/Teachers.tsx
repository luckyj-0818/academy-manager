import { useTable } from '../useTable'
import type { Profile } from '../types'

export default function Teachers({ me }: { me: Profile }) {
  const { rows, save } = useTable<Profile>('profiles')
  const boss = me.role === 'director'
  return (
    <section>
      <h2>강사</h2>
      <p className="hint">선생님은 각자 가입하면 여기에 나타납니다. {boss ? '원장님은 역할을 바꿀 수 있습니다.' : '본인 이름만 고칠 수 있습니다.'}</p>
      <table><thead><tr><th>이름</th><th>문서 표기 (예: 정T)</th><th>역할</th></tr></thead>
        <tbody>{rows.map(p => {
          const can = boss || p.id === me.id
          return <tr key={p.id}>
            <td><input defaultValue={p.name} disabled={!can} onBlur={e => e.target.value !== p.name && save({ id: p.id, name: e.target.value })} /></td>
            <td><input defaultValue={p.short_name} disabled={!can} style={{ width: 80 }}
              onBlur={e => e.target.value !== p.short_name && save({ id: p.id, short_name: e.target.value })} /></td>
            <td><select value={p.role} disabled={!boss || p.id === me.id} onChange={e => save({ id: p.id, role: e.target.value as Profile['role'] })}>
              <option value="teacher">선생님</option><option value="director">원장</option></select></td>
          </tr>
        })}</tbody>
      </table>
    </section>
  )
}
