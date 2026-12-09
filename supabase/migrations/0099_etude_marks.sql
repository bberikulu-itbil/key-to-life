-- 0099 Evening etude roll call per student: Этюд-1, Этюд-2 and who stays in the dorm tonight,
-- plus whether the class's evening tutor was there. Any staff member of the school marks and corrects; students never see it.
create table if not exists etude_marks (
  school_id uuid not null references schools(id) default my_school(),
  on_date date not null,
  session text not null check (session in ('e1', 'e2', 'dorm')),
  student_id uuid not null references profiles(id) on delete cascade,
  status text not null check (status in ('present', 'absent', 'excused', 'late', 'stays', 'leaves')),
  late_min int check (late_min between 1 and 120),
  reason text check (length(reason) <= 200),
  marked_by uuid references profiles(id) on delete set null default auth.uid(),
  marked_at timestamptz not null default now(),
  primary key (on_date, session, student_id),
  check ((session = 'dorm') = (status in ('stays', 'leaves')))
);
create index if not exists etude_marks_day on etude_marks (school_id, on_date);

create table if not exists etude_tutor (
  school_id uuid not null references schools(id) default my_school(),
  on_date date not null,
  class_id uuid not null references classes(id) on delete cascade,
  status text not null check (status in ('present', 'absent', 'other')),
  substitute text check (length(substitute) <= 120),
  marked_by uuid references profiles(id) on delete set null default auth.uid(),
  marked_at timestamptz not null default now(),
  primary key (on_date, class_id)
);

alter table etude_marks enable row level security;
alter table etude_tutor enable row level security;
create policy em_staff on etude_marks for all to authenticated
  using (school_id = my_school() and is_staff()) with check (school_id = my_school() and is_staff());
create policy et_staff on etude_tutor for all to authenticated
  using (school_id = my_school() and is_staff()) with check (school_id = my_school() and is_staff());
