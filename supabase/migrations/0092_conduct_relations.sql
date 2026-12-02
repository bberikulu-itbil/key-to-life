-- 0092 (1.29.0): conduct notes also record relations between students — «Конфликт» and «Жақсы қарым-қатынас».
-- RoadMap draws the class's «Араласу картасы» from them.
--  · relation: null for an ordinary note; 'conflict' is stored as category 'behavior', 'friendship' as 'other'
--    (the category check stays as it is). A good-relations note is not a problem to deal with: it is born closed.
--  · with_ids: the other students in the conflict or the friendship.
--  · their class teachers and tutors read the note too (an extra permissive policy).

alter table conduct_notes add column if not exists relation text check (relation in ('conflict', 'friendship'));
alter table conduct_notes add column if not exists with_ids uuid[] not null default '{}';
create index if not exists conduct_notes_with on conduct_notes using gin (with_ids);
create index if not exists conduct_notes_relation on conduct_notes (school_id, happened_at desc) where relation is not null;

create or replace function conduct_relation_fill() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.with_ids := coalesce(array(select distinct x from unnest(new.with_ids) x where x is not null and x <> new.student_id), '{}');
  if new.relation is null then
    if cardinality(new.with_ids) > 0 then raise exception 'Басқа оқушыларды тек конфликт пен жақсы қарым-қатынасқа қосуға болады'; end if;
    return new;
  end if;
  if cardinality(new.with_ids) = 0 then raise exception 'Кіммен екенін таңдаңыз'; end if;
  if cardinality(new.with_ids) > 10 then raise exception 'Ең көбі 10 оқушы'; end if;
  if exists (select 1 from unnest(new.with_ids) x left join profiles p on p.id = x
             where p.id is null or p.school_id <> new.school_id or p.role <> 'student') then
    raise exception 'Оқушыны тізімнен таңдаңыз';
  end if;
  if new.relation = 'friendship' then
    new.category := 'other'; new.severity := 1;
    if tg_op = 'INSERT' then new.resolved_at := coalesce(new.resolved_at, new.happened_at); end if;
  else
    new.category := 'behavior';
  end if;
  return new;
end $$;
create or replace trigger conduct_relation_fill before insert or update of relation, with_ids on conduct_notes
  for each row execute function conduct_relation_fill();

-- the class teachers and tutors of every student in the note hear of it, with a title that says what it is
create or replace function conduct_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare s profiles; a text; t text; names text;
begin
  select * into s from profiles where id = new.student_id;
  select full_name into a from profiles where id = new.author_id;
  t := case new.relation when 'conflict' then 'Конфликт' when 'friendship' then 'Жақсы қарым-қатынас' else 'Тәртіп ескертпесі' end;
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

create policy cn_read_with on conduct_notes for select to authenticated
  using (school_id = my_school() and relation is not null and exists (select 1 from unnest(with_ids) x where sees_conduct(x, category)));

revoke execute on function conduct_relation_fill from public, anon;
