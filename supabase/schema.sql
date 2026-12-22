-- 학원 업무 관리 프로그램: 1단계 기본 정보
-- Supabase SQL Editor에 그대로 붙여 넣고 실행하세요. 여러 번 실행해도 안전합니다.

create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  short_name text not null default '',          -- 예: 정T
  role text not null default 'teacher' check (role in ('director','teacher')),
  created_at timestamptz default now()
);

create table if not exists schools (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  level text not null check (level in ('초','중','고')),
  created_at timestamptz default now()
);

create table if not exists rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  capacity int not null default 8,
  created_at timestamptz default now()
);

create table if not exists students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  school_id uuid references schools on delete set null,
  grade int,                                    -- 학년 (중2 → 2)
  phone text default '',
  parent_phone text default '',
  status text not null default '재원' check (status in ('재원','휴원','퇴원')),
  enrolled_on date default current_date,
  memo text default '',
  created_at timestamptz default now()
);

create table if not exists classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,                           -- 예: 중2-T 월수
  teacher_id uuid references profiles on delete set null,
  room_id uuid references rooms on delete set null,
  days text[] not null default '{}',            -- {'월','수'}
  start_time time,
  end_time time,
  created_at timestamptz default now()
);

create table if not exists class_students (
  class_id uuid references classes on delete cascade,
  student_id uuid references students on delete cascade,
  primary key (class_id, student_id)
);

-- 새 가입자는 자동으로 선생님 프로필 생성
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, name) values (new.id, coalesce(new.raw_user_meta_data->>'name', ''));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

create or replace function is_director() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'director')
$$;

alter table profiles enable row level security;
alter table schools enable row level security;
alter table rooms enable row level security;
alter table students enable row level security;
alter table classes enable row level security;
alter table class_students enable row level security;

-- 로그인한 사용자에게 테이블 사용 권한 (실제 열람 범위는 아래 RLS 정책이 제한)
grant usage on schema public to authenticated;
grant select, insert, update, delete on profiles, schools, rooms, students, classes, class_students to authenticated;
grant execute on function is_director() to authenticated;

-- 프로필: 모두 보기, 본인 이름만 수정, 원장은 전체 수정(역할 지정)
drop policy if exists "profiles read" on profiles;
create policy "profiles read" on profiles for select to authenticated using (true);
drop policy if exists "profiles self update" on profiles;
create policy "profiles self update" on profiles for update to authenticated
  using (id = auth.uid() or is_director())
  with check (is_director() or role = (select role from profiles where id = auth.uid()));

-- 학교·강의실·학생 명단: 선생님 모두 보기·입력 (신규생 등록용)
drop policy if exists "schools all" on schools;
create policy "schools all" on schools for all to authenticated using (true) with check (true);
drop policy if exists "rooms all" on rooms;
create policy "rooms all" on rooms for all to authenticated using (true) with check (true);
drop policy if exists "students all" on students;
create policy "students all" on students for all to authenticated using (true) with check (true);

-- 반: 담당 선생님 + 원장만
drop policy if exists "classes read" on classes;
create policy "classes read" on classes for select to authenticated
  using (teacher_id = auth.uid() or is_director());
drop policy if exists "classes write" on classes;
create policy "classes write" on classes for all to authenticated
  using (teacher_id = auth.uid() or is_director())
  with check (teacher_id = auth.uid() or is_director());

drop policy if exists "class_students" on class_students;
create policy "class_students" on class_students for all to authenticated
  using (exists (select 1 from classes c where c.id = class_id and (c.teacher_id = auth.uid() or is_director())))
  with check (exists (select 1 from classes c where c.id = class_id and (c.teacher_id = auth.uid() or is_director())));

-- 본인 프로필 생성 허용 (가입 시 트리거가 실패한 경우 대비)
drop policy if exists "profiles self insert" on profiles;
create policy "profiles self insert" on profiles for insert to authenticated
  with check (id = auth.uid() and role = 'teacher');

-- 이미 가입했는데 프로필이 없는 계정 채우기
insert into profiles (id, name)
select id, coalesce(raw_user_meta_data->>'name', '') from auth.users
on conflict (id) do nothing;

-- 처음 가입한 원장님 계정을 원장으로 지정하려면 (이메일만 바꿔 실행):
-- update profiles set role = 'director' where id = (select id from auth.users where email = '원장님이메일');
