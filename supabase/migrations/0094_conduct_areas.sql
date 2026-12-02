-- 0094 (1.32.0): conduct notes become an observation system — 8 areas, an action (`kind`) and optional
-- recording parameters (`details`). Good notes (achievement, help, interest…) are teacher-only like the rest
-- and are born closed. The old `category` stays filled for old app versions; `area` and `positive` are derived.
-- Also class_interests(p_class): clubs, contests, certificates and test answers of a class, for RoadMap.

create or replace function conduct_area(k text) returns text language sql immutable as $$
  select case
    when k in ('late', 'skip', 'missed_event') then 'duty'
    when k in ('uniform', 'damage', 'forgot_kit') then 'care'
    when k in ('hw_missing', 'hw_partial', 'copied', 'gave_copy', 'unprepared', 'did_well', 'achievement') then 'study'
    when k = 'phone' then 'digital'
    when k in ('noise', 'duty_break', 'dorm_regime') then 'order'
    when k in ('conflict', 'fight', 'disrespect', 'insult', 'bullying', 'rude', 'friendship', 'help', 'mediation', 'inclusion') then 'social'
    when k = 'interest_seen' then 'interest'
    else 'other' end
$$;
create or replace function conduct_positive(k text) returns boolean language sql immutable as $$
  select k in ('did_well', 'achievement', 'friendship', 'help', 'mediation', 'inclusion', 'interest_seen')
$$;

alter table conduct_notes add column if not exists kind text;
alter table conduct_notes add column if not exists details jsonb not null default '{}';
alter table conduct_notes add column if not exists area text generated always as (conduct_area(kind)) stored;
alter table conduct_notes add column if not exists positive boolean generated always as (coalesce(conduct_positive(kind), false)) stored;
create index if not exists conduct_notes_area on conduct_notes (school_id, area, happened_at desc);

-- one trigger fills everything a note derives from its kind (it was the 0092 relation filler)
create or replace function conduct_relation_fill() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind is null then   -- an older app sends only category (and relation)
    new.kind := case when new.relation = 'conflict' then 'conflict' when new.relation = 'friendship' then 'friendship'
      when new.category = 'behavior' then 'noise' when new.category = 'dorm' then 'dorm_regime' else new.category end;
  end if;
  if new.kind not in ('late', 'skip', 'missed_event', 'uniform', 'damage', 'forgot_kit', 'hw_missing', 'hw_partial', 'copied', 'gave_copy',
      'unprepared', 'did_well', 'achievement', 'phone', 'noise', 'duty_break', 'dorm_regime', 'conflict', 'fight', 'disrespect', 'insult',
      'bullying', 'rude', 'friendship', 'help', 'mediation', 'inclusion', 'interest_seen', 'other') then
    raise exception 'Санатты тізімнен таңдаңыз'; end if;
  if jsonb_typeof(coalesce(new.details, '{}')) <> 'object' or length(coalesce(new.details, '{}')::text) > 2000 then raise exception 'Параметрлер қате'; end if;
  new.details := coalesce(new.details, '{}');
  new.with_ids := coalesce(array(select distinct x from unnest(new.with_ids) x where x is not null and x <> new.student_id), '{}');
  if cardinality(new.with_ids) > 10 then raise exception 'Ең көбі 10 оқушы'; end if;
  if exists (select 1 from unnest(new.with_ids) x left join profiles p on p.id = x
             where p.id is null or p.school_id <> new.school_id or p.role <> 'student') then
    raise exception 'Оқушыны тізімнен таңдаңыз';
  end if;
  -- the relation graph: students named in a social note
  new.relation := case when conduct_area(new.kind) = 'social' and cardinality(new.with_ids) > 0
    then case when conduct_positive(new.kind) then 'friendship' else 'conflict' end end;
  new.category := case
    when new.kind in ('late', 'skip', 'phone', 'uniform', 'damage') then new.kind
    when new.kind = 'missed_event' then 'skip'
    when new.kind = 'dorm_regime' then 'dorm'
    when new.kind in ('noise', 'duty_break', 'conflict', 'fight', 'disrespect', 'insult', 'bullying', 'rude') then 'behavior'
    else 'other' end;
  if conduct_positive(new.kind) then
    new.severity := 1;
    if tg_op = 'INSERT' then new.resolved_at := coalesce(new.resolved_at, new.happened_at); end if;
  end if;
  return new;
end $$;
create or replace trigger conduct_relation_fill before insert or update of relation, with_ids, kind, details on conduct_notes
  for each row execute function conduct_relation_fill();

update conduct_notes set kind = case when relation = 'conflict' then 'conflict' when relation = 'friendship' then 'friendship'
  when category = 'behavior' then 'noise' when category = 'dorm' then 'dorm_regime' else category end
  where kind is null;
alter table conduct_notes alter column kind set not null;

create or replace function conduct_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare s profiles; a text; t text; names text;
begin
  select * into s from profiles where id = new.student_id;
  select full_name into a from profiles where id = new.author_id;
  t := case when new.positive then 'Жақсы жазба' when new.area = 'social' then 'Қарым-қатынас' else 'Тәртіп ескертпесі' end;
  select string_agg(p.full_name, ', ') into names from profiles p where p.id = any(new.with_ids);
  perform notify(x, t, s.full_name || coalesce(' · ' || names, '') || ' · ' || left(new.note, 120) || ' · ' || coalesce(a, ''), '/conduct')
    from (select distinct unnest(array[k.teacher_id, k.tutor_id]) x
          from profiles p join classes k on k.id = p.class_id
          where p.id = new.student_id or p.id = any(new.with_ids)) r
    where x is not null and x <> new.author_id;
  if new.severity = 3 then
    perform notify(d.id, t || ' · маңызды', s.full_name || ' · ' || left(new.note, 120), '/conduct')
      from profiles d where d.school_id = new.school_id and d.role = 'deputy' and d.id <> new.author_id;
  end if;
  return new;
end $$;

-- RoadMap «Тәртіп → Академия / Қызығушылық»: what a class's students take part in and their test answers
create or replace function class_interests(p_class uuid)
returns table(student_id uuid, source text, key text, label text, data jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from classes k where k.id = p_class and (auth.uid() in (k.teacher_id, k.tutor_id) or (is_deputy() and k.school_id = my_school()))) then
    raise exception 'Сынып жетекшісі мен тәрбиеші ғана көреді'; end if;
  return query
    select e.student_id, 'activity'::text, a.id::text, a.title, jsonb_build_object('type', a.type)
      from enrollments e join activities a on a.id = e.activity_id join profiles p on p.id = e.student_id
      where p.class_id = p_class and not e.waitlisted and a.status = 'approved'
    union all
    select m, 'contest', c.id::text, c.title, jsonb_build_object('field', c.field, 'level', c.level)
      from contest_class_teams t join cf_contests c on c.id = t.contest_id, unnest(t.member_ids) m
      where t.class_id = p_class
    union all
    select ap.student_id, 'contest', c.id::text, c.title, jsonb_build_object('field', c.field, 'level', c.level)
      from cf_contest_apps ap join cf_contests c on c.id = ap.contest_id join profiles p on p.id = ap.student_id
      where p.class_id = p_class and ap.status = 'approved'
    union all
    select ce.student_id, 'cert', ce.id::text, ce.title, jsonb_build_object('at', ce.issued_at)
      from certificates ce join profiles p on p.id = ce.student_id where p.class_id = p_class
    union all
    select * from (select distinct on (r.user_id, q.v->>'type') r.user_id, 'test'::text, q.v->>'type', s.title, r.answers->(q.i::int - 1)
      from survey_responses r join surveys s on s.id = r.survey_id join profiles p on p.id = r.user_id,
        jsonb_array_elements(s.questions) with ordinality q(v, i)
      where p.class_id = p_class and q.v->>'type' in ('holland', 'mi')
      order by r.user_id, q.v->>'type', r.created_at desc) latest;   -- the newest answer of each test
end $$;
revoke execute on function class_interests(uuid) from public, anon;
grant execute on function class_interests(uuid) to authenticated;
