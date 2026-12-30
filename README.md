# 학원 업무 관리 프로그램

학원 선생님들이 함께 쓰는 웹 프로그램입니다. (시간표·진도·상담·TEST·내신점수·학사일정)

## 현재 단계
1단계: 로그인, 학생·반·강사·학교·강의실 등록
2단계: 시간표 자동 배치, 학생 가능 시간, 한글(.hwpx) 다운로드
3단계: 교재·단원 진도, 상담 기록, 단원별 TEST 파일, 내신 점수, 진도현황 한글파일
4단계: 학교별 학사일정 달력, 진도 화면·진도현황 문서에 다가오는 시험 표시

## 구성
- `web/` 화면 (React)
- `supabase/schema.sql` 1단계 데이터베이스와 권한 (반 정보는 담당 선생님과 원장님만 열람)
- `supabase/02_timetable.sql` 2단계 시간표
- `supabase/03_progress.sql` 3단계 진도·상담·TEST·내신
- `supabase/04_calendar.sql` 4단계 학사일정
- `supabase/05_sessions.sql` 요일마다 다른 수업 시간
- `supabase/06_teachers.sql` 학생 입력 때 반·강사 자동 등록, 미가입 선생님

## 실행 (개발용)
```
cd web
npm install
cp .env.example .env   # Supabase 주소와 키 입력. 비워 두면 미리보기 모드
npm run dev
```
