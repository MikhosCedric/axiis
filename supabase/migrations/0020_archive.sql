-- Archive: put finished things away without deleting them.
--
-- An archived area leaves the side panel, the pickers and the filters, and its
-- items leave the planning views (Today, Week, Month, Inbox, Due). An archived
-- item is a top-level checklist that leaves Lists and the planning views. Both
-- still show in Search and under Archived, and unarchiving puts them back.
--
-- Neither touches deleted_at: an archived row is live, so the quotas, the purge
-- and the live-name index (areas_user_name_live) treat it as before. An
-- archived area keeps its name, so no new area can take it.
--
-- No policy or grant changes: the policies are per row and the table grants
-- cover every column, so a user archives only their own rows. Updates count
-- under the 0014 write counters like any other.
alter table public.areas add column archived_at timestamptz;
alter table public.items add column archived_at timestamptz;

-- Only a top-level item is archived; its subtasks go with it.
alter table public.items
  add constraint items_archived_top_level check (archived_at is null or parent_id is null);

-- The live reads add `archived_at is null`, which the existing partial indexes
-- (on deleted_at is null) still serve: archived rows are few, so the filter
-- costs a recheck, not a scan. These two find the archived rows themselves,
-- for the Archived lists, without touching the live ones.
create index items_user_archived on public.items (user_id, archived_at)
  where archived_at is not null and deleted_at is null;
create index areas_user_archived on public.areas (user_id)
  where archived_at is not null and deleted_at is null;

-- The side panel's open counts leave out archived items and items in an
-- archived area, as the views now do. Same signature, so the grants stand.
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
    and i.type <> 'note'
    and (
      (i.start_at >= p_from and i.start_at < p_to)
      or i.scheduled_on = p_date
      or (i.start_at is null and i.scheduled_on is null and i.parent_id is null)
    )
  group by i.area_id
$$;

revoke execute on function public.open_counts_by_area(timestamptz, timestamptz, date) from public, anon;
grant execute on function public.open_counts_by_area(timestamptz, timestamptz, date) to authenticated;
