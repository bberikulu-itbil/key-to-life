-- 0098 Staff phone numbers: seen by staff of the same school only (students never), set by the person or an admin.
create table if not exists staff_phones (
  user_id uuid primary key references profiles(id) on delete cascade,
  phone text not null check (phone ~ '^\+?[0-9 ()-]{7,20}$'),
  updated_at timestamptz not null default now()
);
alter table staff_phones enable row level security;
create policy sp_read on staff_phones for select to authenticated
  using (is_staff() and exists (select 1 from profiles p where p.id = user_id and p.school_id = my_school()));
create policy sp_write on staff_phones for all to authenticated
  using (user_id = auth.uid() or (is_deputy() and exists (select 1 from profiles p where p.id = user_id and p.school_id = my_school())))
  with check (user_id = auth.uid() or (is_deputy() and exists (select 1 from profiles p where p.id = user_id and p.school_id = my_school())));
