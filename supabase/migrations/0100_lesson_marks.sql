-- 0100 Roll call for timetable lessons: one row per lesson, day and student. Staff of the school mark and read; students never.
create table if not exists lesson_marks (
  school_id uuid not null references schools(id) default my_school(),
  on_date date not null,
  lesson_id uuid not null references timetable(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  status text not null check (status in ('present', 'absent', 'excused', 'late')),
  late_min int check (late_min between 1 and 120),
  reason text check (length(reason) <= 200),
  marked_by uuid references profiles(id) on delete set null default auth.uid(),
  marked_at timestamptz not null default now(),
  primary key (on_date, lesson_id, student_id)
);
create index if not exists lesson_marks_student on lesson_marks (student_id, on_date);
alter table lesson_marks enable row level security;
create policy lm_staff on lesson_marks for all to authenticated
  using (school_id = my_school() and is_staff()) with check (school_id = my_school() and is_staff());
