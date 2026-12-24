-- 요일마다 다른 수업 시간. SQL Editor에 붙여 넣고 Run (여러 번 실행해도 안전)
alter table classes add column if not exists sessions jsonb not null default '[]';   -- [{"day":"월","start":"18:00","end":"22:00"}, ...]

-- 이미 있는 반은 지금 요일·시간으로 채우기
update classes set sessions = (
  select coalesce(jsonb_agg(jsonb_build_object('day', d, 'start', to_char(start_time, 'HH24:MI'), 'end', to_char(end_time, 'HH24:MI'))), '[]')
  from unnest(days) as d)
where sessions = '[]'::jsonb and start_time is not null and end_time is not null and coalesce(array_length(days, 1), 0) > 0;

drop function if exists term_schedule(uuid);
create function term_schedule(p_term uuid)
returns table (id uuid, name text, teacher_id uuid, room_id uuid, days text[], start_time time, end_time time, locked boolean, note text, sessions jsonb, student_ids uuid[])
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.teacher_id, c.room_id, c.days, c.start_time, c.end_time, c.locked, c.note, c.sessions,
         coalesce(array_agg(cs.student_id) filter (where cs.student_id is not null), '{}')
  from classes c left join class_students cs on cs.class_id = c.id
  where c.term_id = p_term and auth.uid() is not null
  group by c.id
$$;
grant execute on function term_schedule(uuid) to authenticated;
