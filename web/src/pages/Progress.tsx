import { useEffect, useState } from 'react'
import { downloadFile, ok, upsert } from '../db'
import { useTable } from '../useTable'
import { download } from '../hwpx/hwpx'
import { classEvents, eventText, progressLines, progressReport, remarks, type ReportData } from '../report'
import { today, type ClassBook, type ClassStudent, type Counsel, type Klass, type Profile, type ProgressLog, type SchoolEvent, type School, type Student, type Term, type TestFile, type Textbook } from '../types'

export default function Progress({ me }: { me: Profile }) {
  const classes = useTable<Klass>('classes')
  const members = useTable<ClassStudent>('class_students')
  const { rows: students } = useTable<Student>('students')
  const { rows: schools } = useTable<School>('schools')
  const { rows: books } = useTable<Textbook>('textbooks')
  const cbs = useTable<ClassBook>('class_books')
  const logs = useTable<ProgressLog>('progress_logs')
  const { rows: counsels } = useTable<Counsel>('counsels')
  const { rows: tests } = useTable<TestFile>('tests')
  const { rows: teachers } = useTable<Profile>('profiles')
  const { rows: terms } = useTable<Term>('terms')
  const { rows: events } = useTable<SchoolEvent>('school_events')
  const [termId, setTermId] = useState<string>('?')
  const [open, setOpen] = useState<string | null>(null)
  const [addBook, setAddBook] = useState('')
  const [memo, setMemo] = useState<Record<string, string>>({})
  useEffect(() => { if (termId === '?' && terms.length) setTermId(terms[terms.length - 1].id) }, [terms, termId])

  const shown = classes.rows.filter(c => termId === '' || termId === '?' || c.term_id === termId).sort((a, b) => a.name.localeCompare(b.name))
  const data: ReportData = { classes: shown, members: members.rows, students, schools, books, classBooks: cbs.rows, logs: logs.rows, counsels, teachers, events }
  const slabel = (s: Student) => (schools.find(x => x.id === s.school_id)?.name ?? '') + (s.grade ?? '')

  const setUnit = async (cb: ClassBook, unit_idx: number, done = false) => {
    await cbs.save({ id: cb.id, unit_idx, done, updated_on: today() })
    await logs.save({ class_id: cb.class_id, textbook_id: cb.textbook_id, unit_idx, memo: memo[cb.id] ?? '', logged_on: today(), author: me.id })
    setMemo({ ...memo, [cb.id]: '' })
  }
  const report = async () => {
    const mine = new Set(shown.map(c => c.teacher_id))
    const who = mine.size === 1 ? (teachers.find(t => t.id === [...mine][0])?.short_name ?? '') : (me.short_name || me.name)
    download(await progressReport(data, who), `진도현황_${today()}.hwpx`)
  }

  return (
    <section>
      <h2>진도 <small>{me.role === 'director' ? '전체 반' : '내 반'}</small></h2>
      <div className="row">
        <select value={termId === '?' ? '' : termId} onChange={e => setTermId(e.target.value)}>
          <option value="">모든 반</option>{terms.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <button onClick={report}>진도현황 한글파일 다운로드</button>
      </div>
      <p className="hint">교재 단원을 고르면 그날 날짜로 진도가 기록됩니다. 특이사항은 상담 기록에서 자동으로 들어가요.</p>
      <div className="classes">{shown.map(c => {
        const pl = progressLines(c, data)
        const mine = cbs.rows.filter(x => x.class_id === c.id).sort((a, b) => a.sort - b.sort)
        const ss = members.rows.filter(m => m.class_id === c.id).map(m => students.find(s => s.id === m.student_id)).filter(Boolean) as Student[]
        const todayTests = mine.flatMap(cb => tests.filter(t => t.textbook_id === cb.textbook_id && t.unit_idx === cb.unit_idx && !cb.done))
        return <div key={c.id} className="card klass">
          <div className="khead" onClick={() => setOpen(open === c.id ? null : c.id)}>
            <b>{c.name}</b>
            <span>{pl.map(x => `${x.book}: ${x.text}`).join(' / ') || '교재 없음'}</span>
            {(() => { const ex = classEvents(c, data, 45).filter(e => e.kind.includes('고사')); return ex.length ? <span className="warn">📅 {ex.map(e => eventText(e, data)).join(', ')}</span> : null })()}
            <span>{todayTests.length ? `TEST ${todayTests.length}` : ''}</span>
          </div>
          {open === c.id && <div className="kbody">
            {mine.map(cb => { const b = books.find(x => x.id === cb.textbook_id); if (!b) return null
              return <div key={cb.id} className="row">
                <b style={{ minWidth: 120 }}>{b.name}</b>
                <select value={cb.done ? -1 : cb.unit_idx} onChange={e => +e.target.value < 0 ? setUnit(cb, cb.unit_idx, true) : setUnit(cb, +e.target.value)}>
                  {b.units.map((u, i) => <option key={i} value={i}>{u}</option>)}<option value={-1}>✔ 교재 끝</option></select>
                <input placeholder="메모 (예: 유형 3까지)" value={memo[cb.id] ?? ''} onChange={e => setMemo({ ...memo, [cb.id]: e.target.value })} />
                <button className="link" onClick={() => setUnit(cb, cb.unit_idx, cb.done)}>오늘 체크</button>
                <span className="hint">{cb.updated_on}</span>
                <button className="del" onClick={() => ok(b.name + ' 교재를 이 반에서 뺄까요?') && cbs.del({ id: cb.id })}>빼기</button>
              </div> })}
            <div className="row">
              <select value={addBook} onChange={e => setAddBook(e.target.value)}><option value="">교재 추가…</option>
                {books.filter(b => !mine.some(x => x.textbook_id === b.id)).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
              <button disabled={!addBook} onClick={async () => { await cbs.save({ class_id: c.id, textbook_id: addBook, unit_idx: 0, sort: mine.length, updated_on: today() }); setAddBook('') }}>추가</button>
            </div>
            {todayTests.length > 0 && <div className="row"><b>오늘 TEST</b>{todayTests.map(t =>
              <button key={t.id} className="link" onClick={async () => { try { download(await downloadFile('tests', t.file_path), t.title) } catch (e: any) { alert(e.message) } }}>⬇ {t.title}</button>)}</div>}
            <label className="col">앞으로의 계획 <textarea defaultValue={c.plan ?? ''} placeholder={'예: 2월까지 2-1 마무리\n3월 인수분해 / 4월 내신대비'}
              onBlur={async e => { if (e.target.value !== (c.plan ?? '')) { await upsert('classes', { id: c.id, plan: e.target.value }); classes.reload() } }} /></label>
            <table><thead><tr><th>학생</th><th>특이사항 (상담에서 자동)</th></tr></thead>
              <tbody>{ss.map(s => <tr key={s.id}><td>{s.name} <small>{slabel(s)}</small></td><td>{remarks(s.id, data).join(' / ') || <span className="hint">-</span>}</td></tr>)}</tbody></table>
          </div>}
        </div>
      })}</div>
    </section>
  )
}
