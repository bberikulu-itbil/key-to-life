-- 0085 (1.21.0): night duty is one person a night, on a 3-week rotation; teachers hand a duty over to each other;
-- a teacher away for some days tells the deputy, who puts someone else on those duties.
--  · teacher_duty.rotation: 1, 2 or 3 = the week of the 3-week cycle it falls on; null = every week (day posts).
--  · duty_settings.rotation_start: a Monday that starts week 1 (set by a deputy).
--  · duty_overrides: one date of one duty done by someone else — a 'swap' the colleague accepts, or a 'cover' the
--    deputy sets.
--  · staff_absences: «Мен болмаймын» — the deputies are told how many duties fall on those days.

alter table teacher_duty add column if not exists rotation smallint check (rotation between 1 and 3);

create table if not exists duty_settings (
  school_id uuid primary key references schools(id),
  rotation_start date not null default date '2026-11-23'
);
alter table duty_settings enable row level security;
create policy dset_read on duty_settings for select to authenticated using (school_id = my_school());

create or replace function set_duty_rotation(p_week_now int) returns void language plpgsql security definer set search_path = public as $$
declare monday date := date_trunc('week', school_today(my_school()))::date;
begin
  if not is_deputy() then raise exception 'Кезекшілікті орынбасар ғана баптайды'; end if;
  if p_week_now not between 1 and 3 then raise exception 'Апта 1, 2 не 3 болады'; end if;
  insert into duty_settings (school_id, rotation_start) values (my_school(), monday - 7 * (p_week_now - 1))
  on conflict (school_id) do update set rotation_start = excluded.rotation_start;
end $$;

-- which week of the cycle a date falls in (1..3)
create or replace function duty_week(p_school uuid, p_date date) returns int language sql stable security definer set search_path = public as $$
  select ((((date_trunc('week', p_date)::date - date_trunc('week', coalesce((select rotation_start from duty_settings where school_id = p_school), date '2026-11-23'))::date) / 7) % 3 + 3) % 3) + 1
$$;
create or replace function duty_falls_on(d teacher_duty, p_date date) returns boolean language sql stable security definer set search_path = public as $$
  select extract(isodow from p_date)::int = d.weekday and (d.rotation is null or d.rotation = duty_week(d.school_id, p_date))
$$;

create table if not exists duty_overrides (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) default my_school(),
  duty_id uuid not null references teacher_duty(id) on delete cascade,
  on_date date not null,
  sub_user_id uuid references profiles(id) on delete cascade,
  sub_name text check (length(sub_name) between 2 and 80),
  kind text not null check (kind in ('swap', 'cover')),
  status text not null check (status in ('pending', 'active', 'declined')),
  requested_by uuid not null references profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  check (sub_user_id is not null or sub_name is not null)
);
create unique index if not exists duty_overrides_one on duty_overrides (duty_id, on_date) where status <> 'declined';
alter table duty_overrides enable row level security;
create policy dov_read on duty_overrides for select to authenticated using (school_id = my_school() and is_staff());
create policy dov_cancel on duty_overrides for delete to authenticated
  using (school_id = my_school() and (is_deputy() or requested_by = auth.uid()));

-- a teacher hands one night (or day post) over to a colleague; it is theirs once the colleague accepts
create or replace function propose_duty_swap(p_duty uuid, p_date date, p_to uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare d teacher_duty; me profiles := me(); r uuid;
begin
  select * into d from teacher_duty where id = p_duty and school_id = me.school_id;
  if d.id is null then raise exception 'Кезекшілік табылмады'; end if;
  if not (d.user_id = me.id or is_deputy()) then raise exception 'Тек өз кезекшілігіңізді бере аласыз'; end if;
  if p_date < school_today(me.school_id) or not duty_falls_on(d, p_date) then raise exception 'Бұл күні бұл кезекшілік жоқ'; end if;
  if not exists (select 1 from profiles where id = p_to and school_id = me.school_id and role <> 'student' and removed_at is null) or p_to = d.user_id then
    raise exception 'Әріптесті таңдаңыз'; end if;
  insert into duty_overrides (school_id, duty_id, on_date, sub_user_id, kind, status, requested_by)
    values (me.school_id, d.id, p_date, p_to, 'swap', 'pending', me.id) returning id into r;
  perform notify(p_to, 'Кезекшілікті ауыстыру ұсынысы', me.full_name || ' · ' || to_char(p_date, 'DD.MM') || ' · ' || d.post, '/duty');
  return r;
exception when unique_violation then raise exception 'Бұл күнге ауыстыру бар';
end $$;

create or replace function answer_duty_swap(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare o duty_overrides; d teacher_duty; me profiles := me();
begin
  select * into o from duty_overrides where id = p_id for update;
  if o.id is null or o.sub_user_id <> me.id or o.status <> 'pending' then raise exception 'Ұсыныс табылмады'; end if;
  select * into d from teacher_duty where id = o.duty_id;
  update duty_overrides set status = case when p_accept then 'active' else 'declined' end where id = p_id;
  perform notify(o.requested_by, case when p_accept then 'Кезекшілік ауысты' else 'Кезекшілікті ауыстырудан бас тартты' end,
    me.full_name || ' · ' || to_char(o.on_date, 'DD.MM') || ' · ' || d.post, '/duty');
end $$;

-- the deputy puts someone else on a duty for one date (an account or just a name)
create or replace function cover_duty(p_duty uuid, p_date date, p_sub uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare d teacher_duty; me profiles := me();
begin
  if not is_deputy() then raise exception 'Орынбасар ғана тағайындайды'; end if;
  select * into d from teacher_duty where id = p_duty and school_id = me.school_id;
  if d.id is null or not duty_falls_on(d, p_date) then raise exception 'Бұл күні бұл кезекшілік жоқ'; end if;
  if p_sub is null and coalesce(length(trim(p_name)), 0) < 2 then raise exception 'Кімді қоятыныңызды таңдаңыз'; end if;
  update duty_overrides set status = 'declined' where duty_id = d.id and on_date = p_date and status <> 'declined';
  insert into duty_overrides (school_id, duty_id, on_date, sub_user_id, sub_name, kind, status, requested_by)
    values (me.school_id, d.id, p_date, p_sub, case when p_sub is null then trim(p_name) end, 'cover', 'active', me.id);
  if p_sub is not null then
    perform notify(p_sub, 'Сізге кезекшілік берілді', to_char(p_date, 'DD.MM') || ' · ' || d.post || ' · ' || me.full_name, '/duty');
  end if;
end $$;

/* ---------- staff absences ---------- */
create table if not exists staff_absences (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) default my_school(),
  user_id uuid not null references profiles(id) on delete cascade default auth.uid(),
  from_date date not null,
  to_date date not null,
  reason text check (length(reason) <= 300),
  created_at timestamptz not null default now(),
  check (to_date >= from_date and to_date - from_date <= 60)
);
alter table staff_absences enable row level security;
create policy sa_read on staff_absences for select to authenticated using (school_id = my_school() and is_staff());
create policy sa_insert on staff_absences for insert to authenticated
  with check (school_id = my_school() and is_staff() and user_id = auth.uid());
create policy sa_remove on staff_absences for delete to authenticated
  using (school_id = my_school() and (user_id = auth.uid() or is_deputy()));

create or replace function absence_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare n int; who text;
begin
  select full_name into who from profiles where id = new.user_id;
  select count(*) into n from teacher_duty d, generate_series(new.from_date, new.to_date, interval '1 day') g(day)
    where d.school_id = new.school_id and d.user_id = new.user_id and duty_falls_on(d, g.day::date);
  perform notify_deputies(new.school_id, null, 'Мұғалім болмайды · ' || n || ' кезекшілік',
    who || ' · ' || to_char(new.from_date, 'DD.MM') || '–' || to_char(new.to_date, 'DD.MM') || coalesce(' · ' || new.reason, ''), '/duty');
  return new;
end $$;
create or replace trigger absence_notify after insert on staff_absences for each row execute function absence_notify();

revoke execute on function set_duty_rotation, propose_duty_swap, answer_duty_swap, cover_duty, duty_week, duty_falls_on from public, anon;
grant execute on function set_duty_rotation, propose_duty_swap, answer_duty_swap, cover_duty, duty_week, duty_falls_on to authenticated;
