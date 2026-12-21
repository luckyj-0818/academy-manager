# 학원 업무 관리 프로그램

학원 선생님들이 함께 쓰는 웹 프로그램입니다. (시간표·진도·상담·TEST·내신점수·학사일정)

## 현재 단계
1단계: 로그인, 학생·반·강사·학교·강의실 등록

## 구성
- `web/` 화면 (React)
- `supabase/schema.sql` 데이터베이스 설계와 권한 (반 정보는 담당 선생님과 원장님만 열람)

## 실행 (개발용)
```
cd web
npm install
cp .env.example .env   # Supabase 주소와 키 입력. 비워 두면 미리보기 모드
npm run dev
```
