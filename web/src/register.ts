// 학생 정보에 적은 학교·반·선생님을 각 메뉴에 자동 등록하고 연결
import { DEMO, insert, rpc, upsert } from './db'
import type { ClassStudent, Klass, Profile, School, Student } from './types'

export interface StudentForm extends Partial<Student> { school: string; level: '' | School['level']; klass: string; teacher: string }
interface Data { me: Profile; schools: School[]; classes: Klass[]; teachers: Profile[]; members: ClassStudent[] }

const squash = (s: string) => s.replace(/\s/g, '')
// 망포중학교 = 망포중, 신성초등학교 = 신성초
export const schoolName = (s: string) => squash(s).replace(/초등학교$/, '초').replace(/중학교$/, '중').replace(/고등학교$/, '고')
export const schoolLevel = (s: string) => (schoolName(s).match(/[초중고]$/)?.[0] ?? '') as '' | School['level']
const person = (s: string) => squash(s).replace(/(선생님|쌤|T|t)$/, '')

export const findSchool = (d: Data, s: string) => d.schools.find(x => schoolName(x.name) === schoolName(s))
export const findTeacher = (d: Data, s: string) => {
  if (!s.trim()) return d.me
  const real = [...d.teachers].sort((a, b) => +!!a.pending - +!!b.pending)   // 가입한 선생님 우선
  return real.find(t => t.name && squash(t.name) === squash(s))
    ?? real.find(t => t.short_name && squash(t.short_name) === squash(s))
    ?? real.find(t => person(t.name) && person(t.name) === person(s))
}
// 같은 이름의 반이 여러 시간표에 있으면 가장 최근에 만든 반
export const findClass = (d: Data, name: string, teacherId?: string) => d.classes
  .filter(c => c.teacher_id === teacherId && squash(c.name) === squash(name))
  .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0]
const canSee = (d: Data, teacherId: string) => DEMO || d.me.role === 'director' || teacherId === d.me.id

// 저장하면 새로 생기는 항목 (오타 확인용)
export function willCreate(d: Data, f: StudentForm): string[] {
  const out: string[] = []
  if (f.school.trim() && !findSchool(d, f.school)) out.push(`학교 '${schoolName(f.school)}'`)
  if (!f.klass.trim()) return out
  const t = findTeacher(d, f.teacher)
  if (!t) out.push(`강사 '${f.teacher.trim()}'`)
  if (!t || (canSee(d, t.id) && !findClass(d, f.klass, t.id))) out.push(`반 '${f.klass.trim()}'`)
  return out
}

// 학생이 저장된 뒤 반 배정만 실패하면 studentId가 담긴 오류를 던짐 (다시 저장해도 학생이 두 번 생기지 않게)
export class EnrollError extends Error {
  studentId: string
  constructor(message: string, studentId: string) { super(message); this.studentId = studentId }
}

// 아직 가입하지 않은 선생님을 이름만 등록
export const addTeacher = (name: string) => DEMO
  ? insert('profiles', { name: name.trim(), short_name: '', role: 'teacher', pending: true })
  : rpc<string>('add_teacher', { p_name: name })

export async function registerStudent(d: Data, f: StudentForm): Promise<void> {
  const { school, level, klass, teacher, ...student } = f
  let school_id: string | null = null
  if (school.trim()) {
    const lv = schoolLevel(school) || level
    const found = findSchool(d, school)
    if (!found && !lv) throw new Error('학교 구분(초·중·고)을 골라 주세요')
    school_id = found?.id ?? await insert('schools', { name: schoolName(school), level: lv })
  }
  let teacherId = ''
  if (klass.trim()) {
    teacherId = findTeacher(d, teacher)?.id
      ?? await addTeacher(teacher)
  }
  const row = { ...student, school_id }
  let id = student.id
  if (id) await upsert('students', row); else id = await insert('students', row)
  if (!klass.trim()) return
  try {
    if (canSee(d, teacherId)) {
      const class_id = findClass(d, klass, teacherId)?.id
        ?? await insert('classes', { name: klass.trim(), teacher_id: teacherId, room_id: null, days: [], start_time: null, end_time: null })
      await upsert('class_students', { class_id, student_id: id })
    } else await rpc('enroll_student', { p_student: id, p_teacher: teacherId, p_class: klass })
  } catch (e: any) { throw new EnrollError(e.message, id) }
}
