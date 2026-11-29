-- 0086 · A teacher asks for leave themselves.
--  · staff_absences becomes the teacher's own leave request: optional hours (from_time / to_time; empty = whole day),
--    a status, and the deputy's answer. «Мен болмаймын» on the duty page writes to the same table.
--  · decide_staff_absence: a deputy (not the requester) approves or declines; the teacher is notified.

alter table staff_absences add column if not exists from_time time;
alter table staff_absences add column if not exists to_time time;
alter table staff_absences add column if not exists status text not null default 'pending' check (status in ('pending', 'approved', 'declined'));
alter table staff_absences add column if not exists decided_by uuid references profiles(id) on delete set null;
alter table staff_absences add column if not exists decided_at timestamptz;
alter table staff_absences add column if not exists decision_note text check (length(decision_note) <= 300);
alter table staff_absences add constraint staff_absences_hours
  check ((from_time is null) = (to_time is null) and (from_time is null or from_date < to_date or to_time > from_time));
-- rows written before this change were notices, not requests
update staff_absences set status = 'approved' where created_at < now() and decided_at is null and status = 'pending';

create or replace function absence_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare n int; who text;
begin
  select full_name into who from profiles where id = new.user_id;
  select count(*) into n from teacher_duty d, generate_series(new.from_date, new.to_date, interval '1 day') g(day)
    where d.school_id = new.school_id and d.user_id = new.user_id and duty_falls_on(d, g.day::date);
  perform notify_deputies(new.school_id, null,
    'Мұғалім рұқсат сұрайды' || case when n > 0 then ' · ' || n || ' кезекшілік' else '' end,
    who || ' · ' || to_char(new.from_date, 'DD.MM')
      || case when new.from_time is not null then ' ' || to_char(new.from_time, 'HH24:MI') else '' end
      || case when new.to_date <> new.from_date then '–' || to_char(new.to_date, 'DD.MM') else '' end
      || case when new.to_time is not null then case when new.to_date <> new.from_date then ' ' else '–' end || to_char(new.to_time, 'HH24:MI') else '' end
      || coalesce(' · ' || new.reason, ''), '/leaves');
  return new;
end $$;

create or replace function decide_staff_absence(p_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare a staff_absences;
begin
  if not is_deputy() then raise exception 'Орынбасар ғана шешеді'; end if;
  select * into a from staff_absences where id = p_id and school_id = my_school() for update;
  if a.id is null then raise exception 'Өтініш табылмады'; end if;
  if a.user_id = auth.uid() then raise exception 'Өз өтінішіңізді өзіңіз шеше алмайсыз'; end if;
  update staff_absences set status = case when p_approve then 'approved' else 'declined' end,
    decided_by = auth.uid(), decided_at = now(), decision_note = nullif(trim(p_note), '') where id = p_id;
  perform notify(a.user_id, case when p_approve then 'Рұқсатыңыз берілді' else 'Рұқсат берілмеді' end,
    to_char(a.from_date, 'DD.MM') || case when a.to_date <> a.from_date then '–' || to_char(a.to_date, 'DD.MM') else '' end
      || coalesce(' · ' || nullif(trim(p_note), ''), ''), '/leaves');
end $$;

revoke execute on function decide_staff_absence from public, anon;
grant execute on function decide_staff_absence to authenticated;
