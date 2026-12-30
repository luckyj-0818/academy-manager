-- 학생 입력 때 반·강사 자동 등록. SQL Editor에 붙여 넣고 Run (여러 번 실행해도 안전)

-- 아직 가입하지 않은 선생님도 이름만 먼저 등록할 수 있게 (pending = 계정 없음)
alter table profiles add column if not exists pending boolean not null default false;
alter table profiles alter column id set default gen_random_uuid();
alter table profiles drop constraint if exists profiles_id_fkey;

-- 위 연결을 풀었으므로, 계정을 지우면 프로필도 지워지는 동작은 트리거로 유지
create or replace function handle_deleted_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from profiles where id = old.id;
  return old;
end $$;
drop trigger if exists on_auth_user_deleted on auth.users;
create trigger on_auth_user_deleted after delete on auth.users
  for each row execute function handle_deleted_user();

-- 잘못 등록한 미가입 선생님은 원장만 삭제
drop policy if exists "profiles delete pending" on profiles;
create policy "profiles delete pending" on profiles for delete to authenticated using (pending and is_director());

-- 미가입 선생님 이름 등록 (같은 이름이 있으면 그 선생님을 돌려줌)
create or replace function add_teacher(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid; n text := btrim(coalesce(p_name, ''));
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if n = '' then raise exception '선생님 이름이 비어 있습니다'; end if;
  select id into v from profiles where replace(name, ' ', '') = replace(n, ' ', '') order by pending, created_at limit 1;
  if v is null then
    insert into profiles (name, role, pending) values (n, 'teacher', true) returning id into v;
  end if;
  return v;
end $$;

-- 학생을 선생님의 반에 넣기 (반이 없으면 만듦). 다른 선생님 반의 내용은 보여 주지 않고 배정만 함
create or replace function enroll_student(p_student uuid, p_teacher uuid, p_class text) returns void
language plpgsql security definer set search_path = public as $$
declare v uuid; n text := btrim(coalesce(p_class, ''));
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if n = '' or p_teacher is null then raise exception '반 이름과 선생님이 필요합니다'; end if;
  select id into v from classes where teacher_id = p_teacher and replace(name, ' ', '') = replace(n, ' ', '')
    order by created_at desc limit 1;
  if v is null then
    insert into classes (name, teacher_id) values (n, p_teacher) returning id into v;
  end if;
  insert into class_students (class_id, student_id) values (v, p_student) on conflict do nothing;
end $$;

-- 선생님이 나중에 가입하면 원장이 이름만 있던 항목을 그 계정과 합침 (반이 그대로 옮겨짐)
create or replace function link_teacher(p_pending uuid, p_account uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_director() then raise exception '원장님만 연결할 수 있습니다'; end if;
  if not exists (select 1 from profiles where id = p_pending and pending)
    or not exists (select 1 from profiles where id = p_account and not pending) then
    raise exception '연결할 수 없는 선생님입니다';
  end if;
  update classes set teacher_id = p_account where teacher_id = p_pending;
  update profiles a set name = case when a.name = '' then p.name else a.name end,
    short_name = case when a.short_name = '' then p.short_name else a.short_name end
    from profiles p where a.id = p_account and p.id = p_pending;
  delete from profiles where id = p_pending;
end $$;

revoke execute on function add_teacher(text), enroll_student(uuid, uuid, text), link_teacher(uuid, uuid) from public, anon;
grant execute on function add_teacher(text), enroll_student(uuid, uuid, text), link_teacher(uuid, uuid) to authenticated;
notify pgrst, 'reload schema';
