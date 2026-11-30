-- Open counts per area for one day, for the side panel. Until now the app read
-- the area id of every matching row and counted them itself, a page of rows at a
-- time; this counts in the database and answers one row per area.
--
-- The same items `listForDay` shows open: open, not notes, not series, with an
-- area, and timed in [p_from, p_to), day-only on p_date, or top-level with no
-- schedule. Areas with none are absent. Occurrences of a series not yet touched
-- that day have no row; the app adds them.
--
-- SECURITY INVOKER: Row Level Security limits items to the caller's rows. The
-- user_id filter is there so the planner can use the user's indexes.
create function public.open_counts_by_area(p_from timestamptz, p_to timestamptz, p_date date)
returns table (area_id uuid, open integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select i.area_id, count(*)::integer
  from public.items i
  where i.user_id = (select auth.uid())
    and i.deleted_at is null
    and i.rrule is null
    and i.status = 'open'
    and i.type <> 'note'
    and i.area_id is not null
    and (
      (i.start_at >= p_from and i.start_at < p_to)
      or i.scheduled_on = p_date
      or (i.start_at is null and i.scheduled_on is null and i.parent_id is null)
    )
  group by i.area_id
$$;

revoke execute on function public.open_counts_by_area(timestamptz, timestamptz, date) from public, anon;
grant execute on function public.open_counts_by_area(timestamptz, timestamptz, date) to authenticated;
