-- 3단계: 교재·진도·상담·TEST·내신점수. SQL Editor에 붙여 넣고 Run (여러 번 실행해도 안전)

-- 반 담당 선생님 또는 원장인지
create or replace function can_class(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_director() or exists (select 1 from classes where id = p_class and teacher_id = auth.uid())
$$;
-- 이 학생을 가르치는 선생님 또는 원장인지
create or replace function can_student(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_director() or exists (select 1 from class_students cs join classes c on c.id = cs.class_id
    where cs.student_id = p_student and c.teacher_id = auth.uid())
$$;
grant execute on function can_class(uuid), can_student(uuid) to authenticated;

alter table classes add column if not exists plan text not null default '';   -- 앞으로의 계획 (예: 3월 인수분해 / 4월 내신대비)

create table if not exists textbooks (
  id uuid primary key default gen_random_uuid(),
  name text not null,                 -- 예: 쎈 중2-1
  units text[] not null default '{}', -- 단원 목록 (순서대로)
  created_at timestamptz default now()
);

create table if not exists class_books (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes on delete cascade,
  textbook_id uuid not null references textbooks on delete cascade,
  unit_idx int not null default 0,    -- 현재 진도 단원 번호 (0부터)
  done boolean not null default false,
  updated_on date not null default current_date,
  sort int not null default 0
);

create table if not exists progress_logs (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes on delete cascade,
  textbook_id uuid references textbooks on delete set null,
  unit_idx int,
  memo text not null default '',
  logged_on date not null default current_date,
  author uuid default auth.uid() references profiles on delete set null,
  created_at timestamptz default now()
);

create table if not exists counsels (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students on delete cascade,
  counseled_on date not null default current_date,
  kind text not null default '학부모',   -- 학부모 / 학생 / 기타
  content text not null,
  in_report boolean not null default true, -- 진도현황 특이사항에 넣기
  author uuid default auth.uid() references profiles on delete set null,
  created_at timestamptz default now()
);

create table if not exists tests (
  id uuid primary key default gen_random_uuid(),
  textbook_id uuid not null references textbooks on delete cascade,
  unit_idx int not null,
  title text not null,
  file_path text not null,            -- Storage 'tests' 안의 경로
  created_at timestamptz default now()
);

create table if not exists scores (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students on delete cascade,
  year int not null,
  semester int not null check (semester in (1,2)),
  exam text not null check (exam in ('중간','기말')),
  score numeric(5,1) not null,
  note text not null default '',
  unique (student_id, year, semester, exam)
);

alter table textbooks enable row level security;
alter table class_books enable row level security;
alter table progress_logs enable row level security;
alter table counsels enable row level security;
alter table tests enable row level security;
alter table scores enable row level security;
grant select, insert, update, delete on textbooks, class_books, progress_logs, counsels, tests, scores to authenticated;

-- 교재·TEST 목록은 같이 쓰는 자료라 모두
drop policy if exists "textbooks all" on textbooks;
create policy "textbooks all" on textbooks for all to authenticated using (true) with check (true);
drop policy if exists "tests all" on tests;
create policy "tests all" on tests for all to authenticated using (true) with check (true);
-- 진도: 반 담당 + 원장
drop policy if exists "class_books" on class_books;
create policy "class_books" on class_books for all to authenticated using (can_class(class_id)) with check (can_class(class_id));
drop policy if exists "progress_logs" on progress_logs;
create policy "progress_logs" on progress_logs for all to authenticated using (can_class(class_id)) with check (can_class(class_id));
-- 상담·점수: 그 학생을 가르치는 선생님 + 원장
drop policy if exists "counsels" on counsels;
create policy "counsels" on counsels for all to authenticated using (can_student(student_id)) with check (can_student(student_id));
drop policy if exists "scores" on scores;
create policy "scores" on scores for all to authenticated using (can_student(student_id)) with check (can_student(student_id));

-- TEST 한글파일 보관함
insert into storage.buckets (id, name, public) values ('tests', 'tests', false) on conflict (id) do nothing;
drop policy if exists "tests files read" on storage.objects;
create policy "tests files read" on storage.objects for select to authenticated using (bucket_id = 'tests');
drop policy if exists "tests files write" on storage.objects;
create policy "tests files write" on storage.objects for insert to authenticated with check (bucket_id = 'tests');
drop policy if exists "tests files delete" on storage.objects;
create policy "tests files delete" on storage.objects for delete to authenticated using (bucket_id = 'tests');
