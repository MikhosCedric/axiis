-- A tag's open count holds tasks and checklists only: an event happens and is over, and a note is kept, so neither
-- is work left to do. The rest of the app counts this way, and open_counts_by_area() does since 0028.
--
-- Only tag_open_counts() changes, by one added line from 0008: `type in ('task', 'checklist')`. It reads and never
-- writes, so no stored row is touched. `create or replace` with the same signature keeps the owner and the grants
-- (authenticated only). Any app version reads both, so this can be applied before or after a deploy.

create or replace function public.tag_open_counts()
returns table (tag_id uuid, open integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select t.tag_id, count(*)::integer
  from public.item_tags t
  join public.items i on i.id = t.item_id
  where t.user_id = (select auth.uid())
    and i.user_id = (select auth.uid())
    and i.status = 'open'
    and i.type in ('task', 'checklist')
    and i.deleted_at is null
  group by t.tag_id
$$;
