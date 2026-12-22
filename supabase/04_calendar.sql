-- 4단계: 학교별 학사일정. SQL Editor에 붙여 넣고 Run (여러 번 실행해도 안전)
create table if not exists school_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools on delete cascade,
  kind text not null default '기타',     -- 중간고사 / 기말고사 / 수행평가 / 방학 / 개학 / 기타
  title text not null default '',
  start_on date not null,
  end_on date not null,
  created_at timestamptz default now()
);
alter table school_events enable row level security;
grant select, insert, update, delete on school_events to authenticated;
drop policy if exists "school_events all" on school_events;
create policy "school_events all" on school_events for all to authenticated using (true) with check (true);
