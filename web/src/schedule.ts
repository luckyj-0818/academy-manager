// 시간표 자동 배치: 반마다 학생 전원이 올 수 있는 요일·시간을 찾고
// 선생님·학생·강의실이 겹치지 않게, 인원에 맞는 가장 작은 강의실을 배정한다.
// 요일마다 시간이 달라도 되며, 모든 요일 같은 시간을 먼저 찾는다.
import { DAYS, type Room, type Sched, type Session, type Slot } from './types'

export interface Placement { id: string; sessions: Session[]; days: string[]; start_time: string; end_time: string; room_id: string | null }
export interface Problem { id: string; reason: string }
export interface Result { placed: Placement[]; problems: Problem[]; warnings: string[] }

const min = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0) }
const overlap = (a1: string, a2: string, b1: string, b2: string) => min(a1) < min(b2) && min(b1) < min(a2)
export const patternDays = (p: string) => [...p].filter(ch => '월화수목금토일'.includes(ch))
export const slotOf = (slots: Slot[], s: { start: string; end: string }) => slots.find(x => x.start === s.start && x.end === s.end)

// 반의 수업 목록 (요일별 시간). 예전 방식(요일들 + 한 가지 시간)도 읽는다
export function sessionsOf(c: { sessions?: Session[] | null; days?: string[]; start_time?: string | null; end_time?: string | null }): Session[] {
  const s = c.sessions?.length ? c.sessions : (c.days ?? []).map(day => ({ day, start: c.start_time ?? '', end: c.end_time ?? '' }))
  return s.filter(x => x.start && x.end).map(x => ({ day: x.day, start: x.start.slice(0, 5), end: x.end.slice(0, 5) }))
    .sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day))
}
// 저장용: sessions와 함께 예전 칸(days, start_time, end_time)도 채운다
export function sessionFields(sessions: Session[]) {
  const s = [...sessions].sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day))
  return { sessions: s, days: s.map(x => x.day), start_time: s[0]?.start ?? null, end_time: s[0]?.end ?? null }
}
export const timeLabel = (slots: Slot[], s: { start: string; end: string }) => slotOf(slots, s)?.label ?? `${s.start}-${s.end}`
// "월수 6-10" 또는 요일별로 다르면 "월 6-10 · 수 4-8"
export function sessionText(slots: Slot[], ss: Session[]) {
  if (!ss.length) return ''
  const labels = ss.map(s => timeLabel(slots, s))
  return labels.every(l => l === labels[0]) ? `${ss.map(s => s.day).join('')} ${labels[0]}` : ss.map((s, i) => `${s.day} ${labels[i]}`).join(' · ')
}
export const differs = (ss: Session[]) => ss.some(s => s.start !== ss[0].start || s.end !== ss[0].end)

interface Busy { day: string; start: string; end: string; teacher: string | null; room: string | null; students: string[] }

export function autoSchedule(opts: {
  all: Sched[]                      // 학기의 모든 반
  editable: Set<string>             // 내가 바꿀 수 있는 반
  slots: Slot[]; patterns: string[]; rooms: Room[]
  avail: Map<string, Set<string>>   // 학생 → "월|3-7" 모음 (없으면 미입력)
  names: Map<string, string>        // 학생 이름 (안내용)
}): Result {
  const { all, editable, slots, patterns, rooms, avail, names } = opts
  const warnings: string[] = []
  const todo = all.filter(c => editable.has(c.id) && !c.locked)
  const fixedBusy = (): Busy[] => all.filter(c => !(editable.has(c.id) && !c.locked)).flatMap(c =>
    sessionsOf(c).map(s => ({ ...s, teacher: c.teacher_id, room: c.room_id, students: c.student_ids })))
  const noAvail = new Set<string>()
  const ok = (sid: string, day: string, slot: string) => {
    const a = avail.get(sid)
    if (!a || a.size === 0) { noAvail.add(sid); return true }
    return a.has(day + '|' + slot)
  }

  // 반별 후보: 요일 묶음마다, 요일별로 학생 전원이 되는 시간대를 골라 조합 (같은 시간 조합을 먼저)
  const blockers = new Map<string, Map<string, number>>()
  const cands = new Map<string, Session[][]>()
  for (const c of todo) {
    const list: Session[][] = []
    const bl = new Map<string, number>()
    for (const p of patterns) {
      const days = patternDays(p)
      const perDay = days.map(d => slots.filter(s => {
        const bad = c.student_ids.filter(sid => !ok(sid, d, s.label))
        bad.forEach(b => bl.set(b, (bl.get(b) ?? 0) + 1))
        return bad.length === 0
      }))
      if (perDay.some(x => !x.length)) continue
      const combos: Session[][] = [[]]
      perDay.forEach((opts, i) => {
        const next: Session[][] = []
        for (const base of combos) for (const s of opts) next.push([...base, { day: days[i], start: s.start, end: s.end }])
        combos.splice(0, combos.length, ...next.slice(0, 200))
      })
      list.push(...combos)
    }
    const cur = JSON.stringify(sessionsOf(c))
    list.sort((a, b) => rank(a) - rank(b))
    function rank(x: Session[]) { return (JSON.stringify(x) === cur ? -10 : 0) + (differs(x) ? 1 : 0) }
    cands.set(c.id, list)
    blockers.set(c.id, bl)
  }
  const order = [...todo].sort((a, b) => cands.get(a.id)!.length - cands.get(b.id)!.length || b.student_ids.length - a.student_ids.length)
  const roomsBySize = [...rooms].sort((a, b) => a.capacity - b.capacity)
  const roomList = (c: Sched): (string | null)[] => {
    if (!rooms.length) return [null]
    const r = roomsBySize.filter(x => x.capacity >= c.student_ids.length).map(x => x.id)
    if (c.room_id && r.includes(c.room_id)) { r.splice(r.indexOf(c.room_id), 1); r.unshift(c.room_id) }
    return r
  }
  const fits = (busy: Busy[], c: Sched, x: Session[], room: string | null) => x.every(s => busy.every(b =>
    b.day !== s.day || !overlap(s.start, s.end, b.start, b.end) ||
    ((!c.teacher_id || b.teacher !== c.teacher_id) && (!room || b.room !== room) && !c.student_ids.some(id => b.students.includes(id)))))
  const take = (busy: Busy[], c: Sched, x: Session[], room: string | null) =>
    x.forEach(s => busy.push({ ...s, teacher: c.teacher_id, room, students: c.student_ids }))
  const placement = (c: Sched, x: Session[], room: string | null): Placement => ({ id: c.id, room_id: room, ...sessionFields(x) } as Placement)

  // 시간을 직접 정한(고정) 반 중 강의실이 비어 있으면 먼저 강의실만 배정
  const roomOnly = new Map<string, Placement>()
  const base = fixedBusy().filter(b => !all.some(c => editable.has(c.id) && c.locked && !c.room_id && b.teacher === c.teacher_id && b.students === c.student_ids))
  for (const c of all.filter(c => editable.has(c.id) && c.locked && !c.room_id && sessionsOf(c).length)) {
    const ss = sessionsOf(c)
    const room = roomList(c).find(r => fits(base, c, ss, r)) ?? null
    take(base, c, ss, room)
    if (room) roomOnly.set(c.id, placement(c, ss, room))
  }
  const fixed = () => base.map(b => ({ ...b }))
  const chosen = new Map<string, Placement>()
  let busy = fixed()
  let steps = 0
  function solve(i: number): boolean {
    if (i === order.length) return true
    if (++steps > 50000) return false
    const c = order[i]
    for (const x of cands.get(c.id)!) for (const room of roomList(c)) {
      if (!fits(busy, c, x, room)) continue
      const n = busy.length
      take(busy, c, x, room); chosen.set(c.id, placement(c, x, room))
      if (solve(i + 1)) return true
      busy.length = n; chosen.delete(c.id)
    }
    return false
  }

  const problems: Problem[] = []
  if (!solve(0)) {
    // 전부는 안 되면: 넣을 수 있는 반만 넣고 나머지는 이유 표시
    chosen.clear(); busy = fixed()
    for (const c of order) {
      const list = cands.get(c.id)!
      let done = false
      for (const x of list) { for (const room of roomList(c)) if (!done && fits(busy, c, x, room)) { take(busy, c, x, room); chosen.set(c.id, placement(c, x, room)); done = true } if (done) break }
      if (done) continue
      if (rooms.length && !rooms.some(r => r.capacity >= c.student_ids.length))
        problems.push({ id: c.id, reason: `${c.student_ids.length}명이 들어갈 강의실이 없음` })
      else if (list.length === 0) {
        const top = [...blockers.get(c.id)!.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s]) => names.get(s) ?? '?')
        problems.push({ id: c.id, reason: `학생 전원이 되는 시간이 없음 (시간이 안 맞는 학생: ${top.join(', ')})` })
      } else problems.push({ id: c.id, reason: '가능한 시간이 모두 다른 반과 겹침 (선생님·강의실·학생)' })
    }
  }
  if (noAvail.size) warnings.push(`가능 시간 미입력 학생 ${noAvail.size}명은 아무 때나 된다고 보고 배치했어요: ` +
    [...noAvail].map(s => names.get(s) ?? '?').slice(0, 10).join(', ') + (noAvail.size > 10 ? ' 외' : ''))
  const diff = [...chosen.values()].filter(p => differs(p.sessions)).length
  if (diff) warnings.push(`${diff}개 반은 같은 시간이 안 돼서 요일마다 다른 시간으로 배치했어요.`)
  return { placed: [...chosen.values(), ...roomOnly.values()], problems, warnings }
}
