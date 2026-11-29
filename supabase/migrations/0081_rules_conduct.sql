-- 0081 (1.20.0): school rules and conduct.
--  · leave_settings: deputies set the outside-leave window, how long the class teacher has to answer,
--    a weekly limit per student and the rules text students read before asking.
--  · create_leave_for: a teacher asks for a leave on a student's behalf. The class teacher, tutor, deputy, admin
--    or dorm head gives it at once; any other teacher's request goes the usual way.
--  · resources: the responsible teacher writes the room's rules and limits (bookings a day per person,
--    longest booking). Students and teachers see the rules before booking.
--  · conduct_notes: «Тәртіп ескертпелері» — any teacher records a note about a student; the class teacher,
--    tutor and deputies see it (the dorm head sees dorm notes). Students do not see them.

/* ---------- leave settings ---------- */
create table if not exists leave_settings (
  school_id uuid primary key references schools(id),
  out_from time,
  out_to time,
  ct_minutes int not null default 20 check (ct_minutes between 5 and 240),
  week_limit int check (week_limit between 1 and 21),
  rules text check (length(rules) <= 3000),
  updated_by uuid references profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (out_from is null or out_to is null or out_to > out_from)
);
alter table leave_settings enable row level security;
create policy ls_read on leave_settings for select to authenticated using (school_id = my_school());

create or replace function set_leave_settings(p_from time, p_to time, p_minutes int, p_limit int, p_rules text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_deputy() then raise exception 'Ережені директор орынбасары ғана өзгертеді'; end if;
  insert into leave_settings (school_id, out_from, out_to, ct_minutes, week_limit, rules, updated_by, updated_at)
  values (my_school(), p_from, p_to, coalesce(p_minutes, 20), p_limit, nullif(trim(p_rules), ''), auth.uid(), now())
  on conflict (school_id) do update set out_from = excluded.out_from, out_to = excluded.out_to, ct_minutes = excluded.ct_minutes,
    week_limit = excluded.week_limit, rules = excluded.rules, updated_by = excluded.updated_by, updated_at = now();
end $$;

alter table leave_requests add column if not exists created_by uuid references profiles(id) on delete set null;
create policy lr_creator on leave_requests for select to authenticated using (created_by = auth.uid());

/* the student asks: same flow as before, now with the school's window, weekly limit and answer time */
create or replace function create_leave(p_kind text, p_starts timestamptz, p_ends timestamptz, p_category text, p_reason text, p_teacher uuid default null)
returns text language plpgsql security definer set search_path = public as $$
declare u profiles := me(); ct uuid; l leave_requests; s leave_settings; tz text; n int; mins int;
begin
  if u.role <> 'student' then raise exception 'Рұқсатты оқушы сұрайды'; end if;
  if p_ends <= p_starts then raise exception 'Қайту уақыты шығу уақытынан кейін болуы керек'; end if;
  if p_starts < now() - interval '15 minutes' then raise exception 'Өткен уақытқа рұқсат сұрауға болмайды'; end if;
  select * into s from leave_settings where school_id = u.school_id;
  select coalesce(x.tz, 'Asia/Almaty') into tz from schools x where x.id = u.school_id;
  mins := coalesce(s.ct_minutes, 20);
  if p_kind = 'outside' then
    if s.out_from is not null and (p_starts at time zone tz)::time < s.out_from then
      raise exception 'Сыртқа % бастап шығуға болады', to_char(s.out_from, 'HH24:MI'); end if;
    if s.out_to is not null and (p_ends at time zone tz)::date = (p_starts at time zone tz)::date and (p_ends at time zone tz)::time > s.out_to then
      raise exception 'Сырттан % дейін оралу керек', to_char(s.out_to, 'HH24:MI'); end if;
    if s.week_limit is not null then
      select count(*) into n from leave_requests r where r.student_id = u.id and r.kind = 'outside'
        and r.status not in ('rejected', 'cancelled')
        and date_trunc('week', r.starts_at at time zone tz) = date_trunc('week', p_starts at time zone tz);
      if n >= s.week_limit then raise exception 'Бір аптада % рет сыртқа шығуға болады', s.week_limit; end if;
    end if;
  end if;
  select teacher_id into ct from classes where id = u.class_id;
  if p_kind = 'lesson' and not exists (select 1 from profiles where id = p_teacher and school_id = u.school_id and role <> 'student') then
    raise exception 'Пән мұғалімін таңдаңыз'; end if;

  insert into leave_requests (school_id, student_id, kind, starts_at, ends_at, category, reason, teacher_id, class_teacher_id, status, deadline_at, assigned_deputy, created_by)
  values (u.school_id, u.id, p_kind, p_starts, p_ends, p_category, trim(p_reason),
    case when p_kind = 'lesson' then p_teacher end, ct,
    case when p_kind = 'lesson' then 'pending_teacher' when ct is null then 'pending_deputy' else 'pending_class_teacher' end,
    case when p_kind = 'outside' and ct is not null then now() + make_interval(mins => mins) end,
    case when p_kind = 'outside' and ct is null then duty_deputy(u.school_id) end, u.id)
  returning * into l;

  if l.status = 'pending_teacher' then
    perform notify(p_teacher, 'Сабақтан сұрану', leave_label(l), '/leaves');
    if ct is not null and ct <> p_teacher then perform notify(ct, 'Оқушыңыз сабақтан сұранды (хабарлама)', leave_label(l), '/leaves'); end if;
  elsif l.status = 'pending_class_teacher' then
    perform notify(ct, 'Сыртқа шығуға рұқсат сұрауы · ' || mins || ' минут', leave_label(l), '/leaves');
  else
    perform notify_deputies(u.school_id, l.assigned_deputy, 'Сыртқа шығуға рұқсат сұрауы', leave_label(l), '/leaves');
  end if;
  return l.code;
end $$;

/* a teacher asks on a student's behalf */
create or replace function create_leave_for(p_student uuid, p_kind text, p_starts timestamptz, p_ends timestamptz, p_category text, p_reason text, p_teacher uuid default null)
returns text language plpgsql security definer set search_path = public as $$
declare u profiles := me(); st profiles; k classes; l leave_requests; boss boolean; mins int;
begin
  if u.id is null or u.role = 'student' then raise exception 'Оқушы атынан мұғалім ғана сұрай алады'; end if;
  select * into st from profiles where id = p_student and school_id = u.school_id and role = 'student' and removed_at is null;
  if st.id is null then raise exception 'Оқушы табылмады'; end if;
  if p_kind not in ('outside', 'lesson') then raise exception 'Түрі қате'; end if;
  if p_ends <= p_starts then raise exception 'Қайту уақыты шығу уақытынан кейін болуы керек'; end if;
  if p_starts < now() - interval '15 minutes' then raise exception 'Өткен уақытқа рұқсат сұрауға болмайды'; end if;
  if p_kind = 'lesson' and not exists (select 1 from profiles where id = p_teacher and school_id = u.school_id and role <> 'student') then
    raise exception 'Пән мұғалімін таңдаңыз'; end if;
  select * into k from classes where id = st.class_id;
  boss := u.role in ('deputy', 'admin') or u.id in (k.teacher_id, k.tutor_id) or coalesce(u.staff_kind = 'dorm_head', false)
    or (p_kind = 'lesson' and u.id = p_teacher);
  select coalesce(ct_minutes, 20) into mins from leave_settings where school_id = u.school_id;
  mins := coalesce(mins, 20);

  insert into leave_requests (school_id, student_id, kind, starts_at, ends_at, category, reason, teacher_id, class_teacher_id,
    status, deadline_at, assigned_deputy, decided_by, decided_at, decision_note, created_by)
  values (u.school_id, st.id, p_kind, p_starts, p_ends, p_category, trim(p_reason),
    case when p_kind = 'lesson' then p_teacher end, k.teacher_id,
    case when boss then 'approved' when p_kind = 'lesson' then 'pending_teacher' when k.teacher_id is null then 'pending_deputy' else 'pending_class_teacher' end,
    case when not boss and p_kind = 'outside' and k.teacher_id is not null then now() + make_interval(mins => mins) end,
    case when not boss and p_kind = 'outside' and k.teacher_id is null then duty_deputy(u.school_id) end,
    case when boss then u.id end, case when boss then now() end,
    case when boss then 'Мұғалім оқушы атынан берді' end, u.id)
  returning * into l;

  if boss then
    perform notify(st.id, 'Сізге рұқсат берілді', leave_label(l) || ' · ' || u.full_name, '/leaves');
    if k.teacher_id is not null and k.teacher_id <> u.id then
      perform notify(k.teacher_id, 'Оқушыңызға рұқсат берілді (хабарлама)', st.full_name || ' · ' || leave_label(l) || ' · ' || u.full_name, '/leaves'); end if;
  elsif l.status = 'pending_teacher' then
    perform notify(p_teacher, 'Сабақтан сұрану', st.full_name || ' · ' || leave_label(l), '/leaves');
  elsif l.status = 'pending_class_teacher' then
    perform notify(k.teacher_id, 'Сыртқа шығуға рұқсат сұрауы · ' || mins || ' минут', st.full_name || ' · ' || leave_label(l) || ' · ' || u.full_name, '/leaves');
  else
    perform notify_deputies(u.school_id, l.assigned_deputy, 'Сыртқа шығуға рұқсат сұрауы', st.full_name || ' · ' || leave_label(l), '/leaves');
  end if;
  return l.code;
end $$;

create or replace function escalate_leaves() returns integer language plpgsql security definer set search_path = public as $$
declare l leave_requests; e leave_requests; n int := 0;
begin
  for l in select * from leave_requests where status = 'pending_class_teacher' and deadline_at <= now() for update skip locked loop
    update leave_requests set status = 'pending_deputy', escalated = true, deadline_at = null, assigned_deputy = duty_deputy(l.school_id)
      where id = l.id returning * into e;
    perform notify_deputies(e.school_id, e.assigned_deputy, 'Рұқсат сұрауы · сынып жетекшісі уақытында жауап бермеді', leave_label(e), '/leaves');
    perform notify(e.class_teacher_id, 'Уақыт өтті — өтініш орынбасарға жіберілді', leave_label(e), '/leaves');
    n := n + 1;
  end loop;
  return n;
end $$;

revoke execute on function set_leave_settings, create_leave_for from public, anon;
grant execute on function set_leave_settings, create_leave_for to authenticated;

/* ---------- room rules and limits ---------- */
alter table resources
  add column if not exists rules text check (length(rules) <= 2000),
  add column if not exists max_per_day int check (max_per_day between 1 and 20),
  add column if not exists max_minutes int check (max_minutes between 10 and 720);

create or replace function update_room(p_id uuid, p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare r resources; mgr uuid[] := array(select jsonb_array_elements_text(p->'managers')::uuid);
  vw uuid[] := array(select jsonb_array_elements_text(coalesce(p->'viewers', '[]'))::uuid);
begin
  select * into r from resources where id = p_id;
  if r.id is null or r.school_id <> my_school() then raise exception 'Орын табылмады'; end if;
  if not manages_resource(r.id) then raise exception 'Тек жауапты кісі баптай алады'; end if;
  if coalesce(array_length(mgr, 1), 0) = 0 then raise exception 'Кемінде бір жауапты керек'; end if;
  if exists (select 1 from unnest(mgr) x where not exists (select 1 from profiles where id = x and school_id = r.school_id and role <> 'student')) then
    raise exception 'Жауапты тек мұғалім бола алады'; end if;
  update resources set title = nullif(trim(p->>'title'), ''), capacity = nullif(p->>'capacity', '')::int,
    slot_minutes = (p->>'slot')::int, open_from = (p->>'from')::time, open_to = (p->>'to')::time, active = (p->>'active')::boolean,
    mode = p->>'mode', audience = p->>'audience', hide_slots = (p->>'hide_slots')::boolean, manager_id = mgr[1], managers = mgr,
    viewers = array(select x from unnest(vw) x join profiles pr on pr.id = x and pr.school_id = r.school_id),
    rules = case when p ? 'rules' then nullif(trim(p->>'rules'), '') else rules end,
    max_per_day = case when p ? 'max_per_day' then nullif(p->>'max_per_day', '')::int else max_per_day end,
    max_minutes = case when p ? 'max_minutes' then nullif(p->>'max_minutes', '')::int else max_minutes end
    where id = p_id;
end $$;

create or replace function create_booking(p_resource uuid, p_date date, p_start time, p_end time, p_purpose text)
returns text language plpgsql security definer set search_path = public as $$
declare u profiles := me(); r resources; st booking_status; c text; boss boolean; n int;
begin
  select * into r from resources where id = p_resource;
  if r.id is null or not sees_resource(r) then raise exception 'Орын табылмады'; end if;
  boss := manages_resource(r.id);
  if r.mode = 'closed' and not boss then raise exception 'Бұл бөлме броньдалмайды'; end if;
  if p_date < school_today(r.school_id) then raise exception 'Өткен күнді броньдауға болмайды'; end if;
  if p_start < r.open_from or p_end > r.open_to or p_end <= p_start then raise exception 'Уақыт орынның ашық сағатынан тыс'; end if;
  if (extract(epoch from p_start - r.open_from) / 60)::int % r.slot_minutes <> 0
     or (extract(epoch from p_end - p_start) / 60)::int % r.slot_minutes <> 0 then raise exception 'Уақытты слоттар бойынша таңдаңыз'; end if;
  if coalesce(length(trim(p_purpose)), 0) < 3 then raise exception 'Мақсатын жазыңыз'; end if;
  if not boss then
    if r.max_minutes is not null and (extract(epoch from p_end - p_start) / 60)::int > r.max_minutes then
      raise exception 'Бұл орынды бір рет % минуттан артық броньдауға болмайды', r.max_minutes; end if;
    if r.max_per_day is not null then
      select count(*) into n from bookings b where b.resource_id = r.id and b.user_id = u.id and b.on_date = p_date and b.status in ('pending', 'approved');
      if n >= r.max_per_day then raise exception 'Бұл орынды бір күнде % рет броньдауға болады', r.max_per_day; end if;
    end if;
  end if;
  st := case when boss or r.mode = 'open' then 'approved' else 'pending' end;
  insert into bookings (resource_id, user_id, on_date, start_time, end_time, purpose, status, decided_by, decided_at)
    values (p_resource, u.id, p_date, p_start, p_end, trim(p_purpose), st,
            case when st = 'approved' then u.id end, case when st = 'approved' then now() end)
    returning code into c;
  if st = 'pending' then
    perform notify(m.user_id, 'Бронь сұрауы', u.full_name || ' · ' || r.name || ' · ' || to_char(p_date, 'DD.MM') || ' ' || to_char(p_start, 'HH24:MI'),
      '/bookings/review?r=' || r.id)
      from (select r.manager_id user_id union select unnest(r.managers)) m;
  end if;
  return c;
exception when exclusion_violation then raise exception 'Бұл уақыт бос емес — басқа слот таңдаңыз';
end $$;

/* ---------- conduct notes ---------- */
create table if not exists conduct_notes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) default my_school(),
  student_id uuid not null references profiles(id) on delete cascade,
  author_id uuid not null references profiles(id) default auth.uid(),
  category text not null check (category in ('late', 'skip', 'phone', 'uniform', 'behavior', 'dorm', 'damage', 'other')),
  severity smallint not null default 1 check (severity between 1 and 3),
  place text check (length(place) <= 100),
  note text not null check (length(note) between 3 and 1000),
  happened_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references profiles(id) on delete set null,
  resolve_note text check (length(resolve_note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists conduct_notes_student on conduct_notes (student_id, happened_at desc);
create index if not exists conduct_notes_school on conduct_notes (school_id, happened_at desc);
alter table conduct_notes enable row level security;

create or replace function sees_conduct(p_student uuid, p_category text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_deputy()
    or (p_category = 'dorm' and is_dorm_head())
    or exists (select 1 from profiles s join classes k on k.id = s.class_id
               where s.id = p_student and s.school_id = my_school() and auth.uid() in (k.teacher_id, k.tutor_id))
$$;

create policy cn_read on conduct_notes for select to authenticated
  using (school_id = my_school() and (author_id = auth.uid() or sees_conduct(student_id, category)));
create policy cn_insert on conduct_notes for insert to authenticated
  with check (school_id = my_school() and author_id = auth.uid() and is_staff()
    and exists (select 1 from profiles s where s.id = student_id and s.school_id = my_school() and s.role = 'student'));
create policy cn_resolve on conduct_notes for update to authenticated
  using (school_id = my_school() and sees_conduct(student_id, category))
  with check (school_id = my_school() and sees_conduct(student_id, category));
create policy cn_remove on conduct_notes for delete to authenticated
  using (school_id = my_school() and ((author_id = auth.uid() and created_at > now() - interval '1 day') or is_deputy()));

create or replace function conduct_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare s profiles; k classes; a text;
begin
  select * into s from profiles where id = new.student_id;
  select * into k from classes where id = s.class_id;
  select full_name into a from profiles where id = new.author_id;
  perform notify(x, 'Тәртіп ескертпесі', s.full_name || ' · ' || left(new.note, 120) || ' · ' || coalesce(a, ''), '/conduct')
    from unnest(array[k.teacher_id, k.tutor_id]) x where x is not null and x <> new.author_id;
  if new.severity = 3 then
    perform notify(d.id, 'Тәртіп ескертпесі · маңызды', s.full_name || ' · ' || left(new.note, 120), '/conduct')
      from profiles d where d.school_id = new.school_id and d.role = 'deputy' and d.id <> new.author_id;
  end if;
  return new;
end $$;
create or replace trigger conduct_notify after insert on conduct_notes for each row execute function conduct_notify();
revoke execute on function sees_conduct from public, anon;
grant execute on function sees_conduct to authenticated;
