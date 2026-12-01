-- 0089 · Жарыстар: mandatory class contests and followed directions. cf_contests is shared with ClassFlow; ClassFlow ignores the new column.
--  · cf_contests.per_class: a mandatory school contest — every class of its grades fields this many teams (usually 1).
--  · contest_class_teams: a class's team for such a contest, registered by the class teacher, the tutor or a deputy.
--  · contest_follows: a person follows a direction (field); followed directions come first.
--  · publishing a mandatory contest tells the class teachers of its grades.

alter table cf_contests add column if not exists per_class smallint check (per_class between 1 and 5);

create table if not exists contest_class_teams (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references cf_contests(id) on delete cascade,
  class_id uuid not null references classes(id) on delete cascade,
  school_id uuid not null default my_school() references schools(id),
  name text not null default '' check (length(name) <= 80),
  member_ids uuid[] not null default '{}',
  note text not null default '' check (length(note) <= 300),
  registered_by uuid not null default auth.uid() references profiles(id),
  created_at timestamptz not null default now(),
  unique (contest_id, class_id)
);
alter table contest_class_teams enable row level security;

-- the class teacher, the class tutor or a deputy speaks for a class
create or replace function speaks_for_class(p_class uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_deputy() or exists (select 1 from classes where id = p_class and school_id = my_school() and auth.uid() in (teacher_id, tutor_id)) $$;

create policy cct_read on contest_class_teams for select using (school_id = my_school());
create policy cct_insert on contest_class_teams for insert with check (school_id = my_school() and speaks_for_class(class_id)
  and exists (select 1 from cf_contests c where c.id = contest_id and c.per_class is not null and c.school_id = my_school()));
create policy cct_update on contest_class_teams for update using (school_id = my_school() and speaks_for_class(class_id))
  with check (school_id = my_school() and speaks_for_class(class_id));
create policy cct_remove on contest_class_teams for delete using (school_id = my_school() and speaks_for_class(class_id));

create table if not exists contest_follows (
  user_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  field text not null check (length(field) between 1 and 60),
  created_at timestamptz not null default now(),
  primary key (user_id, field)
);
alter table contest_follows enable row level security;
create policy cf_own on contest_follows for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function contest_mandatory_notify() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.per_class is not null and new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    perform notify(k.teacher_id, 'Міндетті жарыс: сынып командасын тіркеңіз', new.title || ' · ' || k.name, '/contest/' || new.id)
      from classes k
      where k.school_id = new.school_id and k.teacher_id is not null
        and (coalesce(array_length(new.grades, 1), 0) = 0 or k.grade = any(new.grades));
  end if;
  return new;
end $$;
create or replace trigger contest_mandatory_notify after insert or update of status on cf_contests for each row execute function contest_mandatory_notify();

revoke execute on function speaks_for_class from public, anon;
grant execute on function speaks_for_class to authenticated;
