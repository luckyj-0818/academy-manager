export type Role = 'director' | 'teacher'
export interface Profile { id: string; name: string; short_name: string; role: Role; pending?: boolean }   // pending: 이름만 등록된 미가입 선생님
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
  term_id?: string | null; locked?: boolean; note?: string; plan?: string; sessions?: Session[]; created_at?: string
}
export interface ClassStudent { class_id: string; student_id: string }
export const DAYS = ['월', '화', '수', '목', '금', '토', '일']
export interface Session { day: string; start: string; end: string }   // 요일별 수업 시간
export interface Slot { label: string; start: string; end: string }
export interface Term { id: string; name: string; kind: string; slots: Slot[]; patterns: string[] }
export interface Avail { term_id: string; student_id: string; day: string; slot: string }
export interface Sched {
  id: string; name: string; teacher_id: string | null; room_id: string | null; days: string[]
  start_time: string | null; end_time: string | null; locked: boolean; note: string; student_ids: string[]; sessions: Session[]
}
export const TERM_KINDS = ['학기중', '내신대비', '직전보강', '특강']
export const DEFAULT_SLOTS: Record<string, Slot[]> = {
  학기중: [{ label: '3-7', start: '15:00', end: '19:00' }, { label: '4-8', start: '16:00', end: '20:00' }, { label: '6-10', start: '18:00', end: '22:00' }],
  특강: [{ label: '9-1', start: '09:00', end: '13:00' }, { label: '1-5', start: '13:00', end: '17:00' }, { label: '6-10', start: '18:00', end: '22:00' }],
}
export interface Textbook { id: string; name: string; units: string[] }
export interface ClassBook { id: string; class_id: string; textbook_id: string; unit_idx: number; done: boolean; updated_on: string; sort: number }
export interface ProgressLog { id: string; class_id: string; textbook_id: string | null; unit_idx: number | null; memo: string; logged_on: string; author: string | null }
export interface Counsel { id: string; student_id: string; counseled_on: string; kind: string; content: string; in_report: boolean; author: string | null }
export interface TestFile { id: string; textbook_id: string; unit_idx: number; title: string; file_path: string }
export interface Score { id: string; student_id: string; year: number; semester: number; exam: '중간' | '기말'; score: number; note: string }
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export interface SchoolEvent { id: string; school_id: string; kind: string; title: string; start_on: string; end_on: string }
export const EVENT_KINDS = ['중간고사', '기말고사', '수행평가', '방학', '개학', '기타']
export const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
