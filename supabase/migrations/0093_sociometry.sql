-- 0093 (1.31.0): «Социометрия» — a survey question where a student picks classmates.
-- question: {"q": text, "type": "peers", "max": 1..5, "sign": "pos"|"neg", "scale": bool, "optional": bool}
-- answer:   [{"id": classmate uuid, "w": 1..5}, …]  (w is 1 when the question has no scale)
-- Only the class teacher or tutor of the class sends it (never anonymous), and only they read it:
-- deputies do not see who chose whom. RoadMap reads the answers through sociometry(p_class).

create or replace function create_survey(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare u profiles := me(); sid uuid; aud text := p->>'audience';
  peers boolean := exists (select 1 from jsonb_array_elements(p->'questions') q where q->>'type' = 'peers');
begin
  if u.role = 'student' and not u.parliament then raise exception 'Сауалнаманы мұғалім немесе парламент мүшесі жасайды'; end if;
  if aud = 'class' and not (is_deputy() or exists (select 1 from classes k where k.id = (p->>'class_id')::uuid and u.id in (k.teacher_id, k.tutor_id))
      or exists (select 1 from timetable t where t.class_id = (p->>'class_id')::uuid and t.teacher_id = u.id)) then
    raise exception 'Бұл сыныпқа сауалнама жібере алмайсыз'; end if;
  if aud = 'activity' and not (is_deputy() or exists (select 1 from activities a where a.id = (p->>'activity_id')::uuid and u.id in (a.supervisor_id, a.curator_id))) then
    raise exception 'Бұл іс-шараға сауалнама жібере алмайсыз'; end if;
  if aud in ('all','staff') and not is_deputy() and u.role = 'student' then raise exception 'Бүкіл мектепке сауалнаманы мұғалім жібереді'; end if;
  if exists (select 1 from jsonb_array_elements(p->'questions') q where length(coalesce(q->>'q', '')) < 2
      or q->>'type' not in ('single','multi','text','mbti','mi','holland','peers')
      or (q->>'type' in ('single','multi') and coalesce(jsonb_array_length(q->'options'), 0) < 2)
      or (q->>'type' = 'peers' and (coalesce((q->>'max')::int, 0) not between 1 and 5 or coalesce(q->>'sign', '') not in ('pos', 'neg')))) then
    raise exception 'Әр сұрақты және жауап нұсқаларын (кемінде 2) толтырыңыз'; end if;
  if peers and not (aud = 'class' and not coalesce((p->>'anonymous')::boolean, false)
      and exists (select 1 from classes k where k.id = (p->>'class_id')::uuid and u.id in (k.teacher_id, k.tutor_id))) then
    raise exception 'Социометрияны өз сыныбына сынып жетекшісі не тәрбиеші ғана жібереді (анонимді емес)'; end if;
  insert into surveys(school_id, author_id, title, description, questions, audience, class_id, activity_id, anonymous, closes_at)
    values (u.school_id, u.id, trim(p->>'title'), nullif(trim(p->>'description'), ''), p->'questions', aud,
      case when aud = 'class' then (p->>'class_id')::uuid end, case when aud = 'activity' then (p->>'activity_id')::uuid end,
      coalesce((p->>'anonymous')::boolean, false), nullif(p->>'closes_at', '')::timestamptz)
    returning id into sid;
  perform notify(x.uid, 'Жаңа сауалнама', trim(p->>'title'), '/surveys/' || sid) from (
    select p2.id as uid from profiles p2 where aud = 'class' and p2.class_id = (p->>'class_id')::uuid
    union select e.student_id from enrollments e where aud = 'activity' and e.activity_id = (p->>'activity_id')::uuid and not e.waitlisted) x
  where x.uid <> u.id;
  return sid;
end $$;

create or replace function answer_survey(p_id uuid, p_answers jsonb) returns void language plpgsql security definer set search_path = public as $$
declare s surveys; mine uuid := (select class_id from profiles where id = auth.uid());
begin
  select * into s from surveys where id = p_id;
  if s.id is null or not survey_for_me(p_id) then raise exception 'Сауалнама табылмады'; end if;
  if s.kind = 'weekend' and (select role from profiles where id = auth.uid()) <> 'student' then raise exception 'Бұл белгі оқушыларға арналған'; end if;
  if s.closed or (s.closes_at is not null and s.closes_at < now()) then raise exception 'Сауалнама жабылған'; end if;
  if jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) <> jsonb_array_length(s.questions) then raise exception 'Барлық сұраққа жауап беріңіз'; end if;
  if exists (select 1 from jsonb_array_elements(s.questions) with ordinality q(v, i) where q.v->>'type' in ('mbti', 'mi', 'holland') and (
      jsonb_typeof(p_answers->(q.i::int - 1)) <> 'array'
      or jsonb_array_length(p_answers->(q.i::int - 1)) <> case q.v->>'type' when 'mbti' then 70 when 'mi' then 90 else 42 end
      or exists (select 1 from jsonb_array_elements(p_answers->(q.i::int - 1)) a where jsonb_typeof(a) <> 'number' or a::numeric not in (-3, -2, -1, 0, 1, 2, 3) or (q.v->>'type' = 'holland' and a::numeric not in (-1, 1))))) then
    raise exception 'Тесттің барлық сұрағына жауап беріңіз'; end if;
  -- classmates: students of the survey's class, not yourself, each once, a weight 1–5, at most `max`
  if exists (select 1 from jsonb_array_elements(s.questions) with ordinality q(v, i) where q.v->>'type' = 'peers' and (
      mine is distinct from s.class_id
      or jsonb_typeof(p_answers->(q.i::int - 1)) <> 'array'
      or jsonb_array_length(p_answers->(q.i::int - 1)) > (q.v->>'max')::int
      or (jsonb_array_length(p_answers->(q.i::int - 1)) = 0 and not coalesce((q.v->>'optional')::boolean, false))
      or exists (select 1 from jsonb_array_elements(p_answers->(q.i::int - 1)) a
                 left join profiles c on c.id::text = a->>'id' and c.class_id = s.class_id and c.role = 'student' and c.removed_at is null
                 where jsonb_typeof(a) <> 'object' or c.id is null or c.id = auth.uid()
                    or jsonb_typeof(a->'w') <> 'number' or (a->>'w')::numeric not in (1, 2, 3, 4, 5))
      or (select count(distinct a->>'id') from jsonb_array_elements(p_answers->(q.i::int - 1)) a) <> jsonb_array_length(p_answers->(q.i::int - 1)))) then
    raise exception 'Сыныптастарды тізімнен таңдаңыз'; end if;
  insert into survey_responses(survey_id, user_id, answers) values (p_id, auth.uid(), p_answers)
    on conflict (survey_id, user_id) do update set answers = excluded.answers, created_at = now();
end $$;

-- who chose whom stays with the class teacher and the tutor: deputies do not read a sociometry survey
create or replace function survey_results(p_id uuid) returns table(respondent text, class_name text, answers jsonb, answered_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare s surveys;
begin
  select * into s from surveys where id = p_id;
  if s.id is not null and exists (select 1 from jsonb_array_elements(s.questions) q where q->>'type' = 'peers')
     and not exists (select 1 from classes k where k.id = s.class_id and auth.uid() in (k.teacher_id, k.tutor_id)) then
    raise exception 'Социометрия нәтижесін сынып жетекшісі мен тәрбиеші ғана көреді'; end if;
  if s.id is null or not (s.author_id = auth.uid() or (is_deputy() and s.school_id = my_school())
      or (s.kind = 'weekend' and s.school_id = my_school() and exists (select 1 from classes k where auth.uid() in (k.teacher_id, k.tutor_id)))
      or exists (select 1 from classes k where k.id = s.class_id and auth.uid() in (k.teacher_id, k.tutor_id) and s.questions @> '[{"type":"peers"}]')) then
    raise exception 'Нәтижені сауалнама авторы көреді'; end if;
  return query select case when s.anonymous then null else p.full_name end, case when s.anonymous then null else k.name end, r.answers, r.created_at
    from survey_responses r join profiles p on p.id = r.user_id left join classes k on k.id = p.class_id
    where r.survey_id = p_id order by k.name, p.full_name;
end $$;

-- RoadMap «Анализдер → Социометрия»: every sociometry survey of a class with its answers, by respondent id
create or replace function sociometry(p_class uuid)
returns table(survey_id uuid, title text, created_at timestamptz, questions jsonb, respondent uuid, answers jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from classes k where k.id = p_class and auth.uid() in (k.teacher_id, k.tutor_id)) then
    raise exception 'Социометрия нәтижесін сынып жетекшісі мен тәрбиеші ғана көреді'; end if;
  return query select s.id, s.title, s.created_at, s.questions, r.user_id, r.answers
    from surveys s left join survey_responses r on r.survey_id = s.id
    where s.class_id = p_class and s.questions @> '[{"type":"peers"}]'
    order by s.created_at desc;
end $$;
revoke execute on function sociometry(uuid) from public, anon;
grant execute on function sociometry(uuid) to authenticated;
