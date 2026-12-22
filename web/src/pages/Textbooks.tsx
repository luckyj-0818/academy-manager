import { useState } from 'react'
import { downloadFile, ok, removeFile, uploadFile } from '../db'
import { useTable } from '../useTable'
import { download } from '../hwpx/hwpx'
import type { TestFile, Textbook } from '../types'

export default function Textbooks() {
  const books = useTable<Textbook>('textbooks')
  const tests = useTable<TestFile>('tests')
  const [edit, setEdit] = useState<{ id?: string; name: string; units: string } | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  const upload = async (b: Textbook, idx: number, files: FileList | null) => {
    if (!files) return
    for (const f of Array.from(files)) {
      const ext = f.name.split('.').pop() ?? 'hwp'
      const path = `${b.id}/${idx}/${crypto.randomUUID()}.${ext}`
      try {
        await uploadFile('tests', path, f)
        await tests.save({ textbook_id: b.id, unit_idx: idx, title: f.name, file_path: path })
      } catch (e: any) { alert('올리기 실패: ' + e.message) }
    }
  }
  const get = async (t: TestFile) => {
    try { download(await downloadFile('tests', t.file_path), t.title) } catch (e: any) { alert(e.message) }
  }

  return (
    <section>
      <h2>교재·TEST <small>{books.rows.length}권</small></h2>
      <p className="hint">교재마다 단원을 등록하고, 단원별로 TEST 한글파일을 올려 두세요. 반 진도에 맞는 TEST가 진도 화면에 바로 뜹니다.</p>
      <div className="row"><button onClick={() => setEdit({ name: '', units: '' })}>+ 교재 등록</button></div>
      {edit && <form className="card form" onSubmit={async e => {
        e.preventDefault()
        if (await books.save({ ...(edit.id ? { id: edit.id } : {}), name: edit.name, units: edit.units.split('\n').map(x => x.trim()).filter(Boolean) })) setEdit(null) }}>
        <label className="wide">교재 이름 <input placeholder="예: 쎈 중2-1" value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} required /></label>
        <label className="wide">단원 (한 줄에 하나씩, 순서대로)
          <textarea style={{ minHeight: 160 }} placeholder={'1. 유리수와 순환소수\n2. 식의 계산\n3. 일차부등식'} value={edit.units} onChange={e => setEdit({ ...edit, units: e.target.value })} /></label>
        <div className="wide"><button>저장</button> <button type="button" className="link" onClick={() => setEdit(null)}>취소</button></div>
      </form>}
      <div className="classes">{[...books.rows].sort((a, b) => a.name.localeCompare(b.name)).map(b => {
        const n = tests.rows.filter(t => t.textbook_id === b.id).length
        return <div key={b.id} className="card klass">
          <div className="khead" onClick={() => setOpen(open === b.id ? null : b.id)}>
            <b>{b.name}</b><span>단원 {b.units.length}개</span><span>TEST {n}개</span>
          </div>
          {open === b.id && <div className="kbody">
            <table><tbody>{b.units.map((u, i) => <tr key={i}>
              <td style={{ width: '40%' }}>{u}</td>
              <td>{tests.rows.filter(t => t.textbook_id === b.id && t.unit_idx === i).map(t => <div key={t.id}>
                <button className="link" onClick={() => get(t)}>{t.title}</button>
                <button className="del" onClick={async () => { if (ok(t.title + ' 삭제할까요?')) { await removeFile('tests', t.file_path); await tests.del({ id: t.id }) } }}>×</button>
              </div>)}</td>
              <td style={{ width: 110 }}><label className="upl">TEST 올리기<input type="file" multiple accept=".hwp,.hwpx,.pdf" onChange={e => { upload(b, i, e.target.files); e.target.value = '' }} /></label></td>
            </tr>)}</tbody></table>
            <div className="row">
              <button className="link" onClick={() => setEdit({ id: b.id, name: b.name, units: b.units.join('\n') })}>교재 수정</button>
              <button className="del" onClick={() => ok(b.name + ' 교재를 삭제할까요?') && books.del({ id: b.id })}>교재 삭제</button>
            </div>
          </div>}
        </div>
      })}</div>
    </section>
  )
}
