-- 2단계: 시간표. SQL Editor에 붙여 넣고 Run (여러 번 실행해도 안전)

create table if not exists terms (
  id uuid primary key default gen_random_uuid(),
  name text not null,                               -- 예: 2027 1학기, 2027 겨울특강
  kind text not null default '학기중',              -- 학기중 / 내신대비 / 직전보강 / 특강
  slots jsonb not null default '[{"label":"3-7","start":"15:00","end":"19:00"},{"label":"4-8","start":"16:00","end":"20:00"},{"label":"6-10","start":"18:00","end":"22:00"}]',
  patterns text[] not null default '{월수,화목,금토,월금}',
  created_at timestamptz default now()
);

alter table classes add column if not exists term_id uuid references terms on delete cascade;
alter table classes add column if not exists locked boolean not null default false;   -- 직접 정한 시간 고정
alter table classes add column if not exists note text not null default '';           -- 예: 안지후(7시)

create table if not exists availability (
  term_id uuid references terms on delete cascade,
  student_id uuid references students on delete cascade,
  day text not null,
  slot text not null,
  primary key (term_id, student_id, day, slot)
);

alter table terms enable row level security;
alter table availability enable row level security;
grant select, insert, update, delete on terms, availability to authenticated;

drop policy if exists "terms all" on terms;
create policy "terms all" on terms for all to authenticated using (true) with check (true);
drop policy if exists "availability all" on availability;
create policy "availability all" on availability for all to authenticated using (true) with check (true);

-- 시간표(반 이름·요일·시간·강의실·학생 이름)는 선생님 모두 볼 수 있게. 진도·상담은 여전히 담당+원장만.
create or replace function term_schedule(p_term uuid)
returns table (id uuid, name text, teacher_id uuid, room_id uuid, days text[], start_time time, end_time time, locked boolean, note text, student_ids uuid[])
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.teacher_id, c.room_id, c.days, c.start_time, c.end_time, c.locked, c.note,
         coalesce(array_agg(cs.student_id) filter (where cs.student_id is not null), '{}')
  from classes c left join class_students cs on cs.class_id = c.id
  where c.term_id = p_term and auth.uid() is not null
  group by c.id
$$;
grant execute on function term_schedule(uuid) to authenticated;
