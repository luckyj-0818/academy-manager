// 시간표 자동 배치: 반마다 학생 전원이 올 수 있는 요일 묶음·시간대를 찾고
// 선생님·학생·강의실이 겹치지 않게, 인원에 맞는 가장 작은 강의실을 배정한다.
import type { Room, Sched, Slot } from './types'

export interface Placement { id: string; days: string[]; start_time: string; end_time: string; room_id: string | null }
export interface Problem { id: string; reason: string }
export interface Result { placed: Placement[]; problems: Problem[]; warnings: string[] }

const min = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0) }
const overlap = (a1: string, a2: string, b1: string, b2: string) => min(a1) < min(b2) && min(b1) < min(a2)
export const patternDays = (p: string) => [...p].filter(ch => '월화수목금토일'.includes(ch))
export const slotOf = (slots: Slot[], s: { start_time: string | null; end_time: string | null }) =>
  slots.find(x => x.start === s.start_time && x.end === s.end_time)

interface Busy { days: string[]; start: string; end: string; teacher: string | null; room: string | null; students: string[] }

export function autoSchedule(opts: {
  all: Sched[]                      // 학기의 모든 반
  editable: Set<string>             // 내가 바꿀 수 있는 반
  slots: Slot[]; patterns: string[]; rooms: Room[]
  avail: Map<string, Set<string>>   // 학생 → "월|3-7" 모음 (없으면 미입력)
  names: Map<string, string>        // 학생 이름 (안내용)
}): Result {
  const { all, editable, slots, patterns, rooms, avail, names } = opts
  const warnings: string[] = []
  const busy: Busy[] = []
  const todo: Sched[] = []
  for (const c of all) {
    if (editable.has(c.id) && !c.locked) todo.push(c)
    else if (c.days.length && c.start_time && c.end_time)
      busy.push({ days: c.days, start: c.start_time, end: c.end_time, teacher: c.teacher_id, room: c.room_id, students: c.student_ids })
  }
  const noAvail = new Set<string>()
  const ok = (sid: string, day: string, slot: string) => {
    const a = avail.get(sid)
    if (!a || a.size === 0) { noAvail.add(sid); return true }
    return a.has(day + '|' + slot)
  }

  // 반별 후보: (요일 묶음, 시간대) 중 학생 전원 가능한 것
  type Cand = { days: string[]; slot: Slot }
  const blockers = new Map<string, Map<string, number>>()
  const cands = new Map<string, Cand[]>()
  for (const c of todo) {
    const list: Cand[] = []
    const bl = new Map<string, number>()
    for (const p of patterns) for (const s of slots) {
      const days = patternDays(p)
      const bad = c.student_ids.filter(sid => !days.every(d => ok(sid, d, s.label)))
      if (bad.length === 0) list.push({ days, slot: s })
      else bad.forEach(b => bl.set(b, (bl.get(b) ?? 0) + 1))
    }
    // 지금 시간이 후보에 있으면 맨 앞에 (바뀌는 반 최소화)
    const cur = slotOf(slots, c)
    list.sort((a, b) => score(b) - score(a))
    function score(x: Cand) { return cur && x.slot.label === cur.label && x.days.join('') === c.days.join('') ? 1 : 0 }
    cands.set(c.id, list)
    blockers.set(c.id, bl)
  }
  const order = [...todo].sort((a, b) => cands.get(a.id)!.length - cands.get(b.id)!.length || b.student_ids.length - a.student_ids.length)
  const roomsBySize = [...rooms].sort((a, b) => a.capacity - b.capacity)

  const fits = (c: Sched, x: Cand, room: string | null) => busy.every(b =>
    !b.days.some(d => x.days.includes(d)) || !overlap(x.slot.start, x.slot.end, b.start, b.end) ||
    ((!c.teacher_id || b.teacher !== c.teacher_id) && (!room || b.room !== room) && !c.student_ids.some(s => b.students.includes(s))))

  const chosen = new Map<string, Placement>()
  let steps = 0
  function solve(i: number): boolean {
    if (i === order.length) return true
    if (++steps > 50000) return false
    const c = order[i]
    for (const x of cands.get(c.id)!) {
      const roomList: (string | null)[] = rooms.length
        ? roomsBySize.filter(r => r.capacity >= c.student_ids.length).map(r => r.id)
        : [null]
      if (c.room_id && roomList.includes(c.room_id)) { roomList.splice(roomList.indexOf(c.room_id), 1); roomList.unshift(c.room_id) }
      for (const room of roomList) {
        if (!fits(c, x, room)) continue
        busy.push({ days: x.days, start: x.slot.start, end: x.slot.end, teacher: c.teacher_id, room, students: c.student_ids })
        chosen.set(c.id, { id: c.id, days: x.days, start_time: x.slot.start, end_time: x.slot.end, room_id: room })
        if (solve(i + 1)) return true
        busy.pop(); chosen.delete(c.id)
      }
    }
    return false
  }

  const problems: Problem[] = []
  if (!solve(0)) {
    // 전부는 안 되면: 하나씩 넣을 수 있는 것만 넣고 나머지는 이유 표시
    chosen.clear(); busy.length = 0
    for (const c of all) if (!(editable.has(c.id) && !c.locked) && c.days.length && c.start_time && c.end_time)
      busy.push({ days: c.days, start: c.start_time, end: c.end_time!, teacher: c.teacher_id, room: c.room_id, students: c.student_ids })
    for (const c of order) {
      const list = cands.get(c.id)!
      let done = false
      for (const x of list) {
        const roomList: (string | null)[] = rooms.length ? roomsBySize.filter(r => r.capacity >= c.student_ids.length).map(r => r.id) : [null]
        for (const room of roomList) if (!done && fits(c, x, room)) {
          busy.push({ days: x.days, start: x.slot.start, end: x.slot.end, teacher: c.teacher_id, room, students: c.student_ids })
          chosen.set(c.id, { id: c.id, days: x.days, start_time: x.slot.start, end_time: x.slot.end, room_id: room })
          done = true
        }
        if (done) break
      }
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
  return { placed: [...chosen.values()], problems, warnings }
}
