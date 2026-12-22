// 데이터 저장소: Supabase가 설정되면 클라우드 DB, 아니면 이 브라우저에 저장(미리보기용)
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Profile, Sched } from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null
export const DEMO = !supabase

type Row = Record<string, any>
const keyCols: Record<string, string[]> = { class_students: ['class_id', 'student_id'] }
const ids = (t: string) => keyCols[t] ?? ['id']

// 브라우저 저장소를 못 쓰는 환경이면 메모리에 보관
const mem: Record<string, string> = {}
const store = {
  get(k: string) { try { return localStorage.getItem(k) } catch { return mem[k] ?? null } },
  set(k: string, v: string) { try { localStorage.setItem(k, v) } catch { mem[k] = v } },
}
function load(t: string): Row[] { return JSON.parse(store.get('demo_' + t) || '[]') }
function save(t: string, rows: Row[]) { store.set('demo_' + t, JSON.stringify(rows)) }
const same = (t: string, a: Row, b: Row) => ids(t).every(k => a[k] === b[k])

export async function list<T>(t: string): Promise<T[]> {
  if (supabase) {
    const { data, error } = await supabase.from(t).select('*')
    if (error) throw error
    return data as T[]
  }
  return load(t) as T[]
}

export async function upsert<T extends Row>(t: string, row: Partial<T>): Promise<void> {
  if (supabase) {
    // id가 있으면 수정, 없으면 새로 추가 (일부 칸만 고칠 때 upsert는 필수 칸 누락 오류가 남)
    const r = ids(t)[0] === 'id' && row.id
      ? await supabase.from(t).update(row as Row).eq('id', row.id)
      : await supabase.from(t).upsert(row as Row)
    if (r.error) throw r.error
    return
  }
  const rows = load(t)
  if (ids(t)[0] === 'id' && !row.id) (row as Row).id = crypto.randomUUID()
  const i = rows.findIndex(r => same(t, r, row))
  if (i >= 0) rows[i] = { ...rows[i], ...row }; else rows.push(row)
  save(t, rows)
}

export async function remove(t: string, match: Row): Promise<void> {
  if (supabase) {
    let q = supabase.from(t).delete()
    for (const [k, v] of Object.entries(match)) q = q.eq(k, v)
    const { error } = await q
    if (error) throw error
    return
  }
  save(t, load(t).filter(r => !Object.entries(match).every(([k, v]) => r[k] === v)))
}

// 미리보기 모드: 원장 계정으로 로그인한 것처럼 동작
export function demoSeed() {
  if (store.get('demo_v2')) return
  const me = { id: 'demo-director', name: '원장님', short_name: '원장', role: 'director' }
  const t1 = { id: 'demo-jung', name: '정다운', short_name: '정T', role: 'teacher' }
  const t2 = { id: 'demo-yang', name: '양선생님', short_name: '양T', role: 'teacher' }
  save('profiles', [me, t1, t2])
  const schools = ['신성초', '영일초', '망포중', '영덕중', '청명중'].map(n => ({
    id: crypto.randomUUID(), name: n, level: n.endsWith('초') ? '초' : '중' }))
  save('schools', schools)
  const rooms = [{ id: crypto.randomUUID(), name: '1강의실', capacity: 8 }, { id: crypto.randomUUID(), name: '2강의실', capacity: 12 }]
  save('rooms', rooms)
  const st = (name: string, s: number, g: number) => ({ id: crypto.randomUUID(), name, school_id: schools[s].id, grade: g,
    phone: '', parent_phone: '', status: '재원', enrolled_on: '2026-03-02', memo: '' })
  const names = ['김민준', '이서연', '박지호', '최하은', '정우진', '한예린', '오세훈', '윤아름', '장도윤', '임서아', '강하준', '신지유']
  const students = names.map((n, i) => st(n, i % 5, i % 5 < 2 ? 6 : 1 + (i % 3)))
  save('students', students)
  const term = { id: crypto.randomUUID(), name: '2027 1학기', kind: '학기중', patterns: ['월수', '화목', '금토', '월금'],
    slots: [{ label: '3-7', start: '15:00', end: '19:00' }, { label: '4-8', start: '16:00', end: '20:00' }, { label: '6-10', start: '18:00', end: '22:00' }] }
  save('terms', [term])
  const mk = (name: string, t: string, idx: number[]) => ({ c: { id: crypto.randomUUID(), name, teacher_id: t, room_id: null, days: [], start_time: null, end_time: null, term_id: term.id, locked: false, note: '' }, idx })
  const cls = [mk('중2-T', t1.id, [2, 3, 7]), mk('중1-P', t1.id, [5, 6, 10]), mk('초등-P', t2.id, [0, 1, 11]), mk('중3-T', t2.id, [4, 8, 9])]
  save('classes', cls.map(x => x.c))
  save('class_students', cls.flatMap(x => x.idx.map(i => ({ class_id: x.c.id, student_id: students[i].id }))))
  // 예시 가능 시간: 일부 학생만 입력
  const av = (i: number, cells: string[]) => cells.map(k => { const [day, slot] = k.split('|'); return { term_id: term.id, student_id: students[i].id, day, slot } })
  save('availability', [...av(2, ['월|6-10', '수|6-10', '화|6-10', '목|6-10']), ...av(3, ['월|6-10', '수|6-10', '금|6-10', '토|6-10']),
    ...av(0, ['화|3-7', '목|3-7', '월|3-7', '수|3-7'])])
  store.set('demo_v2', '1')
}

export async function currentProfile(): Promise<Profile | null> {
  if (!supabase) { demoSeed(); return load('profiles')[0] as Profile }
  const { data } = await supabase.auth.getUser()
  if (!data.user) return null
  const u = data.user
  let { data: p, error } = await supabase.from('profiles').select('*').eq('id', u.id).maybeSingle()
  if (!p && !error) {
    // 가입 때 프로필이 안 만들어졌으면 지금 만든다
    const r = await supabase.from('profiles').insert({ id: u.id, name: u.user_metadata?.name ?? '' }).select().single()
    p = r.data; error = r.error
  }
  if (error || !p) throw new Error('계정 정보를 불러오지 못했습니다. (' + (error?.message ?? '프로필 없음') + ')')
  return p as Profile
}

// 삭제 확인 (미리보기 화면에서는 확인창이 막혀 있어 바로 진행)
export const ok = (msg: string) => DEMO || confirm(msg)

// 시간표: 학기의 모든 반 일정 (다른 선생님 반 포함, 진도·상담 없이 시간 정보만)
export async function termSchedule(termId: string): Promise<Sched[]> {
  if (supabase) {
    const { data, error } = await supabase.rpc('term_schedule', { p_term: termId })
    if (error) throw error
    return (data as Sched[]).map(c => ({ ...c, start_time: c.start_time?.slice(0, 5) ?? null, end_time: c.end_time?.slice(0, 5) ?? null }))
  }
  const cs = load('class_students')
  return load('classes').filter(c => c.term_id === termId).map(c => ({
    id: c.id, name: c.name, teacher_id: c.teacher_id, room_id: c.room_id, days: c.days ?? [], start_time: c.start_time, end_time: c.end_time,
    locked: !!c.locked, note: c.note ?? '', student_ids: cs.filter(m => m.class_id === c.id).map(m => m.student_id) })) as Sched[]
}
