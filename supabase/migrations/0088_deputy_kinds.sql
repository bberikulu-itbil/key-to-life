-- 0088 · Two kinds of deputy, given by the admin.
--  · profiles.deputy_kind: 'academic' (оқу ісі жөніндегі) or 'upbringing' (тәрбие ісі жөніндегі); set only with role = 'deputy'.
--    Both keep every deputy right (is_deputy() is unchanged); the kind is a label for now.
--  · set_staff_role(p_user, p_role): the admin makes a teacher a deputy of either kind, or a teacher again.

alter table profiles add column if not exists deputy_kind text check (deputy_kind in ('academic', 'upbringing'));

create or replace function set_staff_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare u profiles := me(); t profiles;
begin
  if u.role <> 'admin' then raise exception 'Рөлді тек әкімші береді'; end if;
  if p_role not in ('teacher', 'deputy_academic', 'deputy_upbringing') then raise exception 'Рөл қате'; end if;
  select * into t from profiles where id = p_user and school_id = u.school_id and removed_at is null for update;
  if t.id is null or t.role = 'student' then raise exception 'Мұғалім табылмады'; end if;
  if t.role = 'admin' then raise exception 'Әкімшінің рөлін өзгертуге болмайды'; end if;
  update profiles set
    role = case when p_role = 'teacher' then 'teacher' else 'deputy' end,
    deputy_kind = case p_role when 'deputy_academic' then 'academic' when 'deputy_upbringing' then 'upbringing' end
  where id = p_user;
  perform notify(p_user, 'Рөліңіз өзгерді',
    case p_role when 'deputy_academic' then 'Оқу ісі жөніндегі орынбасар' when 'deputy_upbringing' then 'Тәрбие ісі жөніндегі орынбасар' else 'Мұғалім' end, '/me');
end $$;

revoke execute on function set_staff_role from public, anon;
grant execute on function set_staff_role to authenticated;
