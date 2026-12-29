-- The side panel's open counts leave out events: an event happens and is over, so it is never work left to do.
-- The rest of the app counts tasks and checklists only (`happens` in src/domain/item.ts), and this now agrees.
--
-- Only open_counts_by_area() changes, by one line from 0020: `type <> 'note'` becomes `type in ('task', 'checklist')`.
-- It reads and never writes, so no stored row is touched. `create or replace` with the same signature keeps the
-- owner and the grants (authenticated only). Any app version reads both, so this can be applied before or after a deploy.

create or replace function public.open_counts_by_area(p_from timestamptz, p_to timestamptz, p_date date)
returns table (area_id uuid, open integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select i.area_id, count(*)::integer
  from public.items i
  join public.areas a on a.user_id = i.user_id and a.id = i.area_id
  where i.user_id = (select auth.uid())
    and i.deleted_at is null
    and i.archived_at is null
    and a.archived_at is null
    and i.rrule is null
    and i.status = 'open'
    and i.type in ('task', 'checklist')
    and (
      (i.start_at >= p_from and i.start_at < p_to)
      or i.scheduled_on = p_date
      or (i.start_at is null and i.scheduled_on is null and i.parent_id is null)
    )
  group by i.area_id
$$;
