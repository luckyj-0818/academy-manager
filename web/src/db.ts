// 데이터 저장소: Supabase가 설정되면 클라우드 DB, 아니면 이 브라우저에 저장(미리보기용)
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Profile } from './types'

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
    const { error } = await supabase.from(t).upsert(row as Row)
    if (error) throw error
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
  if (store.get('demo_seeded')) return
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
  const students = [st('김민준', 2, 2), st('이서연', 3, 2), st('박지호', 4, 2), st('최하은', 0, 6)]
  save('students', students)
  const c = { id: crypto.randomUUID(), name: '중2-T 월수', teacher_id: t1.id, room_id: rooms[0].id, days: ['월', '수'], start_time: '18:00', end_time: '22:00' }
  save('classes', [c])
  save('class_students', students.slice(0, 3).map(s => ({ class_id: c.id, student_id: s.id })))
  store.set('demo_seeded', '1')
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
