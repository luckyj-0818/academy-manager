import { ok } from '../db'
import { useState } from 'react'
import { useTable } from '../useTable'
import type { Room } from '../types'

export default function Rooms() {
  const { rows, save, del } = useTable<Room>('rooms')
  const [name, setName] = useState(''); const [cap, setCap] = useState(8)
  return (
    <section>
      <h2>강의실</h2>
      <form className="row" onSubmit={async e => { e.preventDefault(); if (await save({ name, capacity: cap })) setName('') }}>
        <input placeholder="강의실 이름" value={name} onChange={e => setName(e.target.value)} required />
        <label>수용 인원 <input type="number" min={1} value={cap} onChange={e => setCap(+e.target.value)} style={{ width: 70 }} /></label>
        <button>추가</button>
      </form>
      <table><thead><tr><th>강의실</th><th>수용 인원</th><th></th></tr></thead>
        <tbody>{[...rows].sort((a, b) => a.name.localeCompare(b.name)).map(r => <tr key={r.id}><td>{r.name}</td>
          <td><input type="number" min={1} defaultValue={r.capacity} style={{ width: 70 }}
            onBlur={e => +e.target.value !== r.capacity && save({ id: r.id, capacity: +e.target.value })} /> 명</td>
          <td><button className="del" onClick={() => ok(r.name + ' 삭제할까요?') && del({ id: r.id })}>삭제</button></td></tr>)}</tbody>
      </table>
    </section>
  )
}
