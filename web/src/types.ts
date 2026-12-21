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
}
export interface ClassStudent { class_id: string; student_id: string }
export const DAYS = ['월', '화', '수', '목', '금', '토', '일']
