-- 0096 Class projects: goal, team, stages, result. Stages with a date appear in the class calendar;
-- students see their class's projects and mark their own part of a stage.

create table if not exists class_projects (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes(id) on delete cascade,
  title text not null check (length(trim(title)) between 2 and 120),
  goal text check (length(goal) <= 1000),
  description text check (length(description) <= 4000),
  starts_on date,
  ends_on date,
  status text not null default 'active' check (status in ('active', 'done', 'archived')),
  result text check (length(result) <= 4000),
  created_by uuid default auth.uid() references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists class_projects_class on class_projects (class_id);

create table if not exists class_project_members (
  project_id uuid not null references class_projects(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  role text check (length(role) <= 80),
  primary key (project_id, student_id)
);

create table if not exists class_project_stages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references class_projects(id) on delete cascade,
  pos int not null default 0,
  title text not null check (length(trim(title)) between 2 and 160),
  due_on date,
  responsible uuid[] not null default '{}',
  event_id uuid references class_events(id) on delete set null,
  done_at timestamptz
);
create index if not exists class_project_stages_project on class_project_stages (project_id, pos);

create table if not exists class_project_marks (
  stage_id uuid not null references class_project_stages(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  note text check (length(note) <= 500),
  done boolean not null default true,
  done_at timestamptz not null default now(),
  primary key (stage_id, student_id)
);

create or replace function project_class(p_project uuid) returns uuid language sql stable security definer set search_path = public as $$
  select class_id from class_projects where id = p_project
$$;

alter table class_projects enable row level security;
alter table class_project_members enable row level security;
alter table class_project_stages enable row level security;
alter table class_project_marks enable row level security;

create policy cp_council on class_projects for all using (class_council(class_id)) with check (class_council(class_id));
create policy cp_students on class_projects for select using (status <> 'archived' and class_member(class_id));
create policy cpm_council on class_project_members for all using (class_council(project_class(project_id))) with check (class_council(project_class(project_id)));
create policy cpm_students on class_project_members for select using (class_member(project_class(project_id)));
create policy cps_council on class_project_stages for all using (class_council(project_class(project_id))) with check (class_council(project_class(project_id)));
create policy cps_students on class_project_stages for select using (class_member(project_class(project_id)));
create policy cpk_council on class_project_marks for all
  using (class_council(project_class((select project_id from class_project_stages s where s.id = stage_id))))
  with check (class_council(project_class((select project_id from class_project_stages s where s.id = stage_id))));
create policy cpk_students on class_project_marks for select
  using (class_member(project_class((select project_id from class_project_stages s where s.id = stage_id))));

-- A stage with a date is a class-calendar event («Жоба: …»); clearing the date archives the event
-- (the app clears it before removing a stage).
create or replace function project_stage_event() returns trigger language plpgsql security definer set search_path = public as $$
declare p class_projects;
begin
  -- the link to the event is kept by the database alone
  new.event_id := case when tg_op = 'UPDATE' then old.event_id end;
  select * into p from class_projects where id = new.project_id;
  if new.due_on is null or p.status = 'archived' then
    update class_events set status = 'archived', archived_at = now() where id = new.event_id and linked_kind = 'project' and linked_id = p.id;
    new.event_id := null;
  elsif new.event_id is null then
    insert into class_events (class_id, on_date, kind, title, visible, linked_kind, linked_id, created_by)
      values (p.class_id, new.due_on, 'school', left('Жоба: ' || p.title || ' — ' || new.title, 200), true, 'project', p.id, auth.uid())
      returning id into new.event_id;
  else
    update class_events set on_date = new.due_on, title = left('Жоба: ' || p.title || ' — ' || new.title, 200),
      status = case when new.done_at is not null then 'passed' else 'planned' end, archived_at = null
      where id = new.event_id and linked_kind = 'project' and linked_id = p.id;
  end if;
  return new;
end $$;
create trigger class_project_stage_event before insert or update of title, due_on, done_at, event_id, project_id on class_project_stages
  for each row execute function project_stage_event();

-- Archiving a project archives its calendar events.
create or replace function project_archive_events() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'archived' and old.status <> 'archived' then
    update class_events set status = 'archived', archived_at = now() where linked_kind = 'project' and linked_id = new.id;
  end if;
  return new;
end $$;
create trigger class_project_archive after update of status on class_projects for each row execute function project_archive_events();

-- A student marks their own part of a stage: only a team member or someone responsible for the stage.
create or replace function project_mark(p_stage uuid, p_done boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare s class_project_stages;
begin
  select * into s from class_project_stages where id = p_stage;
  if s.id is null or not class_member(project_class(s.project_id)) then raise exception 'Кезең табылмады'; end if;
  if not (auth.uid() = any (s.responsible) or exists (select 1 from class_project_members m where m.project_id = s.project_id and m.student_id = auth.uid())) then
    raise exception 'Сіз бұл жобаның командасында емессіз';
  end if;
  insert into class_project_marks (stage_id, student_id, note, done) values (p_stage, auth.uid(), nullif(trim(left(p_note, 500)), ''), p_done)
    on conflict (stage_id, student_id) do update set note = excluded.note, done = excluded.done, done_at = now();
end $$;

revoke execute on function project_mark, project_stage_event, project_archive_events, project_class from public, anon;
grant execute on function project_mark, project_class to authenticated;
