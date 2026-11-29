-- 0082 (1.20.0): a teacher asks for one leave for several students at once — a team going to a competition,
-- a group leaving a lesson for olympiad prep. Every student gets their own request (and QR), made by
-- create_leave_for; all or none: if one cannot be made, nothing is saved and the error names that student.

create or replace function create_leaves_for(p_students uuid[], p_kind text, p_starts timestamptz, p_ends timestamptz, p_category text, p_reason text, p_teacher uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare s uuid; n int := 0; nm text;
begin
  if coalesce(array_length(p_students, 1), 0) = 0 then raise exception 'Оқушыны таңдаңыз'; end if;
  if array_length(p_students, 1) > 60 then raise exception 'Бір өтініште 60 оқушыдан артық болмайды'; end if;
  foreach s in array (select array_agg(distinct x) from unnest(p_students) x) loop
    begin
      perform create_leave_for(s, p_kind, p_starts, p_ends, p_category, p_reason, p_teacher);
    exception when others then
      select full_name into nm from profiles where id = s;
      raise exception '%: %', coalesce(nm, '?'), sqlerrm;
    end;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke execute on function create_leaves_for from public, anon;
grant execute on function create_leaves_for to authenticated;
