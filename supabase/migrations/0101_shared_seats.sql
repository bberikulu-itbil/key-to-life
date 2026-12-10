-- Shared seats: 1–2 people can book a seat in a room others are using; a group or class (seats null) takes the whole room.
alter table bookings add column if not exists seats smallint check (seats between 1 and 2);

-- whole-room bookings still may not overlap each other at DB level
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'bookings_whole_room_excl') then
    alter table bookings add constraint bookings_whole_room_excl exclude using gist
      (resource_id with =, tsrange(on_date + start_time, on_date + end_time) with &&)
      where (status in ('pending', 'approved') and seats is null);
  end if;
end $$;
-- The old bookings_resource_id_tsrange_excl (any overlap) must be dropped by hand for shared seats to work:
--   alter table bookings drop constraint bookings_resource_id_tsrange_excl;

create or replace function create_booking(p_resource uuid, p_date date, p_start time, p_end time, p_purpose text, p_seats smallint)
returns text language plpgsql security definer set search_path = public as $$
declare u profiles := me(); r resources; st booking_status; c text; boss boolean; n int; whole int; used int;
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
  if p_seats is not null and p_seats not between 1 and 2 then raise exception 'Орын саны 1 не 2'; end if;
  if not boss then
    if r.max_minutes is not null and (extract(epoch from p_end - p_start) / 60)::int > r.max_minutes then
      raise exception 'Бұл орынды бір рет % минуттан артық броньдауға болмайды', r.max_minutes; end if;
    if r.max_per_day is not null then
      select count(*) into n from bookings b where b.resource_id = r.id and b.user_id = u.id and b.on_date = p_date and b.status in ('pending', 'approved');
      if n >= r.max_per_day then raise exception 'Бұл орынды бір күнде % рет броньдауға болады', r.max_per_day; end if;
    end if;
  end if;
  -- one booking at a time per room and day, so the seat count below cannot race
  perform pg_advisory_xact_lock(hashtext(r.id::text || p_date::text));
  select count(*) filter (where b.seats is null), coalesce(sum(b.seats), 0) into whole, used
    from bookings b where b.resource_id = r.id and b.on_date = p_date and b.status in ('pending', 'approved')
      and b.start_time < p_end and b.end_time > p_start;
  if whole > 0 or (p_seats is null and used > 0) then raise exception 'Бұл уақыт бос емес — басқа слот таңдаңыз'; end if;
  if p_seats is not null and r.capacity is not null and used + p_seats > r.capacity then raise exception 'Бұл уақытта кабинетте орын қалмады'; end if;
  st := case when boss or r.mode = 'open' then 'approved' else 'pending' end;
  insert into bookings (resource_id, user_id, on_date, start_time, end_time, purpose, status, seats, decided_by, decided_at)
    values (p_resource, u.id, p_date, p_start, p_end, trim(p_purpose), st, p_seats,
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
