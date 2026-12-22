export type Role = 'director' | 'teacher'
export interface Profile { id: string; name: string; short_name: string; role: Role }
export interface School { id: string; name: string; level: '초' | '중' | '고' }
export interface Room { id: string; name: string; capacity: number }
export interface Student {
  id: string; name: string; school_id: string | null; grade: number | null
  phone: string; parent_phone: string; status: '재원' | '휴원' | '퇴원'
  enrolled_on: string; memo: string
}
export interface Klass {
  id: string; name: string; teacher_id: string | null; room_id: string | null
  days: string[]; start_time: string | null; end_time: string | null
  term_id?: string | null; locked?: boolean; note?: string
}
export interface ClassStudent { class_id: string; student_id: string }
export const DAYS = ['월', '화', '수', '목', '금', '토', '일']
export interface Slot { label: string; start: string; end: string }
export interface Term { id: string; name: string; kind: string; slots: Slot[]; patterns: string[] }
export interface Avail { term_id: string; student_id: string; day: string; slot: string }
export interface Sched {
  id: string; name: string; teacher_id: string | null; room_id: string | null; days: string[]
  start_time: string | null; end_time: string | null; locked: boolean; note: string; student_ids: string[]
}
export const TERM_KINDS = ['학기중', '내신대비', '직전보강', '특강']
export const DEFAULT_SLOTS: Record<string, Slot[]> = {
  학기중: [{ label: '3-7', start: '15:00', end: '19:00' }, { label: '4-8', start: '16:00', end: '20:00' }, { label: '6-10', start: '18:00', end: '22:00' }],
  특강: [{ label: '9-1', start: '09:00', end: '13:00' }, { label: '1-5', start: '13:00', end: '17:00' }, { label: '6-10', start: '18:00', end: '22:00' }],
}
