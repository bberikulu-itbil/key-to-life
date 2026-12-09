-- 0097 Regular room use that is not a class lesson (olympiad prep, clubs): shown in booking and the timetable editor.
create table if not exists room_blocks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) default my_school(),
  room text not null check (length(trim(room)) between 1 and 40),
  weekday int not null check (weekday between 1 and 7),
  start_time time not null,
  end_time time not null check (end_time > start_time),
  title text not null check (length(trim(title)) between 2 and 120),
  valid_from date,
  valid_to date
);
create index if not exists room_blocks_room on room_blocks (school_id, room, weekday);
alter table room_blocks enable row level security;
create policy rb_read on room_blocks for select to authenticated using (school_id = my_school());
create policy rb_write on room_blocks for all to authenticated using (school_id = my_school() and is_deputy()) with check (school_id = my_school() and is_deputy());
