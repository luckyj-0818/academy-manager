import { ok } from '../db'
import { useState } from 'react'
import { useTable } from '../useTable'
import type { School } from '../types'

export default function Schools() {
  const { rows, save, del } = useTable<School>('schools')
  const [name, setName] = useState(''); const [level, setLevel] = useState<School['level']>('중')
  const sorted = [...rows].sort((a, b) => a.level.localeCompare(b.level) || a.name.localeCompare(b.name))
  return (
    <section>
      <h2>학교</h2>
      <form className="row" onSubmit={async e => { e.preventDefault(); if (await save({ name, level })) setName('') }}>
        <input placeholder="학교 이름 (예: 망포중)" value={name} onChange={e => setName(e.target.value)} required />
        <select value={level} onChange={e => setLevel(e.target.value as School['level'])}>
          <option>초</option><option>중</option><option>고</option></select>
        <button>추가</button>
      </form>
      <table><thead><tr><th>구분</th><th>학교</th><th></th></tr></thead>
        <tbody>{sorted.map(s => <tr key={s.id}><td>{s.level}</td><td>{s.name}</td>
          <td><button className="del" onClick={() => ok(s.name + ' 삭제할까요?') && del({ id: s.id })}>삭제</button></td></tr>)}</tbody>
      </table>
    </section>
  )
}
