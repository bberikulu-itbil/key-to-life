-- 0087 · Who gives an outside leave is a school rule (leave_settings.approval), set by deputies:
--   class_teacher — the class teacher's answer is final;
--   both          — the class teacher answers, then the duty deputy confirms (as before);
--   deputy        — the duty deputy gives it; the class teacher is only told.
-- A deputy or admin may still decide at any step. A teacher writing a leave on a student's behalf only registers it:
-- from the class teacher (tutor, dorm head) it is granted at once when the class teacher's word is enough,
-- otherwise it waits for the duty deputy with the class teacher's «yes» already on it.

alter table leave_settings add column if not exists approval text not null default 'both'
  check (approval in ('class_teacher', 'both', 'deputy'));

create or replace function leave_approval(p_school uuid) returns text language sql stable security definer set search_path = public as
$$ select coalesce((select approval from leave_settings where school_id = p_school), 'both') $$;

create or replace function set_leave_approval(p_mode text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_deputy() then raise exception 'Ережені директор орынбасары ғана өзгертеді'; end if;
  if p_mode not in ('class_teacher', 'both', 'deputy') then raise exception 'Түрі қате'; end if;
  insert into leave_settings (school_id, approval, updated_by, updated_at) values (my_school(), p_mode, auth.uid(), now())
  on conflict (school_id) do update set approval = excluded.approval, updated_by = excluded.updated_by, updated_at = now();
end $$;

/* the student asks */
create or replace function create_leave(p_kind text, p_starts timestamptz, p_ends timestamptz, p_category text, p_reason text, p_teacher uuid default null)
returns text language plpgsql security definer set search_path = public as $$
declare u profiles := me(); ct uuid; l leave_requests; s leave_settings; tz text; n int; mins int; mode text; to_dep boolean;
begin
  if u.role <> 'student' then raise exception 'Рұқсатты оқушы сұрайды'; end if;
  if p_ends <= p_starts then raise exception 'Қайту уақыты шығу уақытынан кейін болуы керек'; end if;
  if p_starts < now() - interval '15 minutes' then raise exception 'Өткен уақытқа рұқсат сұрауға болмайды'; end if;
  select * into s from leave_settings where school_id = u.school_id;
  select coalesce(x.tz, 'Asia/Almaty') into tz from schools x where x.id = u.school_id;
  mins := coalesce(s.ct_minutes, 20);
  mode := coalesce(s.approval, 'both');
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
  to_dep := p_kind = 'outside' and (ct is null or mode = 'deputy');

  insert into leave_requests (school_id, student_id, kind, starts_at, ends_at, category, reason, teacher_id, class_teacher_id, status, deadline_at, assigned_deputy, created_by)
  values (u.school_id, u.id, p_kind, p_starts, p_ends, p_category, trim(p_reason),
    case when p_kind = 'lesson' then p_teacher end, ct,
    case when p_kind = 'lesson' then 'pending_teacher' when to_dep then 'pending_deputy' else 'pending_class_teacher' end,
    case when p_kind = 'outside' and not to_dep then now() + make_interval(mins => mins) end,
    case when to_dep then duty_deputy(u.school_id) end, u.id)
  returning * into l;

  if l.status = 'pending_teacher' then
    perform notify(p_teacher, 'Сабақтан сұрану', leave_label(l), '/leaves');
    if ct is not null and ct <> p_teacher then perform notify(ct, 'Оқушыңыз сабақтан сұранды (хабарлама)', leave_label(l), '/leaves'); end if;
  elsif l.status = 'pending_class_teacher' then
    perform notify(ct, 'Сыртқа шығуға рұқсат сұрауы · ' || mins || ' минут', leave_label(l), '/leaves');
  else
    perform notify_deputies(u.school_id, l.assigned_deputy, 'Сыртқа шығуға рұқсат сұрауы', leave_label(l), '/leaves');
    if ct is not null then perform notify(ct, 'Оқушыңыз сыртқа шығуға сұранды (хабарлама)', leave_label(l), '/leaves'); end if;
  end if;
  return l.code;
end $$;

/* a teacher writes a leave on a student's behalf: it registers the leave, the school's rule says who confirms it */
create or replace function create_leave_for(p_student uuid, p_kind text, p_starts timestamptz, p_ends timestamptz, p_category text, p_reason text, p_teacher uuid default null)
returns text language plpgsql security definer set search_path = public as $$
declare u profiles := me(); st profiles; k classes; l leave_requests; boss boolean; ctlevel boolean; to_dep boolean; mins int; mode text;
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
  mode := leave_approval(u.school_id);
  select coalesce(ct_minutes, 20) into mins from leave_settings where school_id = u.school_id;
  mins := coalesce(mins, 20);
  ctlevel := u.id in (k.teacher_id, k.tutor_id) or coalesce(u.staff_kind = 'dorm_head', false);
  boss := u.role in ('deputy', 'admin')
    or (p_kind = 'lesson' and (ctlevel or u.id = p_teacher))
    or (p_kind = 'outside' and ctlevel and mode = 'class_teacher');
  to_dep := not boss and p_kind = 'outside' and (ctlevel or mode = 'deputy' or k.teacher_id is null);

  insert into leave_requests (school_id, student_id, kind, starts_at, ends_at, category, reason, teacher_id, class_teacher_id,
    status, deadline_at, assigned_deputy, ct_opinion, ct_note, decided_by, decided_at, decision_note, created_by)
  values (u.school_id, st.id, p_kind, p_starts, p_ends, p_category, trim(p_reason),
    case when p_kind = 'lesson' then p_teacher end, k.teacher_id,
    case when boss then 'approved' when p_kind = 'lesson' then 'pending_teacher' when to_dep then 'pending_deputy' else 'pending_class_teacher' end,
    case when not boss and not to_dep and p_kind = 'outside' then now() + make_interval(mins => mins) end,
    case when to_dep then duty_deputy(u.school_id) end,
    case when to_dep and ctlevel then true end,
    case when to_dep and ctlevel then u.full_name || ' өзі жазды' end,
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
    perform notify_deputies(u.school_id, l.assigned_deputy, 'Сыртқа шығуға рұқсат · растау керек', st.full_name || ' · ' || leave_label(l) || ' · ' || u.full_name, '/leaves');
    perform notify(st.id, 'Рұқсат тіркелді · орынбасар растайды', leave_label(l) || ' · ' || u.full_name, '/leaves');
    if k.teacher_id is not null and k.teacher_id <> u.id then
      perform notify(k.teacher_id, 'Оқушыңызға рұқсат сұралды (хабарлама)', st.full_name || ' · ' || leave_label(l) || ' · ' || u.full_name, '/leaves'); end if;
  end if;
  return l.code;
end $$;

/* deciding: with approval = class_teacher the class teacher's answer is final */
create or replace function decide_leave(p_id uuid, p_approve boolean, p_note text default null) returns text
language plpgsql security definer set search_path = public as $$
declare u profiles := me(); l leave_requests; final boolean := false;
begin
  select * into l from leave_requests where id = p_id for update;
  if l.id is null or l.school_id <> u.school_id then raise exception 'Өтініш табылмады'; end if;
  if l.status not like 'pending%' then raise exception 'Өтініш шешіліп қойған'; end if;

  if u.role in ('deputy','admin') then
    final := true;                                     -- a deputy may decide at any step
  elsif l.status = 'pending_class_teacher' and u.id = l.class_teacher_id and leave_approval(l.school_id) = 'class_teacher' then
    final := true;
  elsif l.status = 'pending_class_teacher' and u.id = l.class_teacher_id then
    update leave_requests set ct_opinion = p_approve, ct_note = nullif(trim(p_note), ''), status = 'pending_deputy',
      assigned_deputy = duty_deputy(l.school_id), deadline_at = null where id = p_id returning * into l;
    perform notify_deputies(l.school_id, l.assigned_deputy, 'Рұқсат сұрауы · сынып жетекшісі ' || case when p_approve then 'келіседі' else 'келіспейді' end,
      leave_label(l) || coalesce(' · «' || l.ct_note || '»', ''), '/leaves');
    perform notify(l.student_id, 'Сынып жетекшісі жауап берді', 'Өтінішіңіз орынбасарға жіберілді', '/leaves');
    return l.status;
  elsif l.status = 'pending_teacher' and u.id = l.teacher_id then
    final := true;
  else
    raise exception 'Бұл өтінішті шешуге құқығыңыз жоқ';
  end if;

  if not p_approve and coalesce(length(trim(p_note)), 0) < 3 then raise exception 'Бас тарту себебін жазыңыз'; end if;
  update leave_requests set status = case when p_approve then 'approved' else 'rejected' end,
    decided_by = u.id, decided_at = now(), decision_note = nullif(trim(p_note), ''), deadline_at = null
  where id = p_id returning * into l;
  perform notify(l.student_id, case when p_approve then 'Рұқсат берілді · ' || l.code else 'Рұқсат берілмеді' end,
    leave_label(l) || coalesce(' · ' || l.decision_note, ''), '/leaves');
  if l.kind = 'lesson' and l.class_teacher_id is not null and l.class_teacher_id <> u.id then
    perform notify(l.class_teacher_id, 'Сабақтан сұрану ' || case when p_approve then 'мақұлданды' else 'мақұлданбады' end, leave_label(l), '/leaves');
  end if;
  return l.status;
end $$;

revoke execute on function leave_approval, set_leave_approval from public, anon;
grant execute on function leave_approval, set_leave_approval to authenticated;
