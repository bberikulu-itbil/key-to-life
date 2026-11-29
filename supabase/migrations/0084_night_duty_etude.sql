-- 0084 (1.21.0): two kinds of duty, and the night duty's etude check.
--  · teacher_duty.kind: 'day' (posts during lessons: floors, canteen, lunch shifts) or 'night' (18:00 to 08:00 the next day).
--  · Most teachers have no account yet, so a duty can hold just a name (person_name). When a staff account with the
--    same name appears (word order and the patronymic don't matter), the duty is linked to it automatically.
--  · etude_checks: during evening etude the night duty teacher records, per class, how many students sit there and
--    whether the tutor is present. Staff read them; the class teacher sees their class's evening at a glance.

alter table teacher_duty add column if not exists kind text not null default 'day' check (kind in ('day', 'night'));
alter table teacher_duty add column if not exists person_name text check (length(person_name) between 2 and 80);
alter table teacher_duty alter column user_id drop not null;
alter table teacher_duty add constraint teacher_duty_who check (user_id is not null or person_name is not null);

-- every word of the written name is a word of the account's full name: «Бағдәулет Әбдікәрім» ~ «Әбдікәрім Бағдәулет Берікұлы»
create or replace function duty_name_match(p_written text, p_full text) returns boolean language sql immutable as $$
  select coalesce(array_length(w, 1), 0) > 0 and w <@ f
  from (select regexp_split_to_array(lower(trim(p_written)), '\s+') w, regexp_split_to_array(lower(trim(p_full)), '\s+') f) x
$$;

create policy td_write_named on teacher_duty for all to authenticated
  using (school_id = my_school() and is_deputy())
  with check (school_id = my_school() and is_deputy() and user_id is null and person_name is not null);

create or replace function link_duty_names() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role <> 'student' and new.removed_at is null then
    update teacher_duty set user_id = new.id
      where user_id is null and school_id = new.school_id and duty_name_match(person_name, new.full_name);
  end if;
  return new;
end $$;
create or replace trigger link_duty_names after insert or update of full_name, role on profiles for each row execute function link_duty_names();

/* ---------- etude checks ---------- */
create table if not exists etude_checks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) default my_school(),
  class_id uuid not null references classes(id) on delete cascade,
  checked_by uuid not null references profiles(id) default auth.uid(),
  checked_at timestamptz not null default now(),
  present int not null check (present between 0 and 60),
  tutor_present boolean not null,
  note text check (length(note) <= 500)
);
create index if not exists etude_checks_day on etude_checks (school_id, checked_at desc);
alter table etude_checks enable row level security;
create policy ec_read on etude_checks for select to authenticated using (school_id = my_school() and is_staff());
create policy ec_insert on etude_checks for insert to authenticated
  with check (school_id = my_school() and is_staff() and checked_by = auth.uid()
    and exists (select 1 from classes k where k.id = class_id and k.school_id = my_school()));
create policy ec_remove on etude_checks for delete to authenticated
  using (school_id = my_school() and (is_deputy() or (checked_by = auth.uid() and checked_at > now() - interval '12 hours')));

-- the class teacher and tutor hear when their tutor was missing at etude
create or replace function etude_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare k classes;
begin
  select * into k from classes where id = new.class_id;
  if not new.tutor_present then
    perform notify(x, 'Этюд: тәрбиеші жоқ', k.name || ' · ' || new.present || ' оқушы' || coalesce(' · ' || new.note, ''), '/duty')
      from unnest(array[k.teacher_id]) x where x is not null and x <> new.checked_by;
  end if;
  return new;
end $$;
create or replace trigger etude_notify after insert on etude_checks for each row execute function etude_notify();
