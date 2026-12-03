-- Ranked search, a page at a time. search_items (0016) stopped at 30 inside the
-- function, so a range on the call could never reach past the first 30 hits and
-- "Show more" had to fall back to newest edit. This replaces it with a version
-- that takes p_limit and p_offset, ranked and filtered exactly as before.
--
-- p_limit is clamped to 1..60 (null means 30). p_offset is clamped to 0..300
-- (null means 0), so one call never walks an unbounded result.
--
-- The old three-argument signature is dropped first: a second overload would make
-- a call with only the named p_query, p_type and p_tags ambiguous to PostgREST.
-- Callers that pass only those still work, through the defaults.
--
-- SECURITY INVOKER: Row Level Security limits items and tags to the caller's
-- rows. The user_id filter is there so the planner can use the user's indexes.
drop function if exists public.search_items(text, public.item_type, text[]);

create function public.search_items(
  p_query text,
  p_type public.item_type default null,
  p_tags text[] default null,
  p_limit int default 30,
  p_offset int default 0
)
returns setof public.items
language sql
stable
security invoker
set search_path = ''
as $$
  select i.*
  from public.items i
  cross join lateral (select websearch_to_tsquery('simple', p_query) as q) w
  where i.user_id = (select auth.uid())
    and i.deleted_at is null
    and i.search @@ w.q
    and (p_type is null or i.type = p_type)
    and not exists (
      select 1
      from unnest(coalesce(p_tags, '{}'::text[])) as wanted(name)
      where not exists (
        select 1
        from public.item_tags it
        join public.tags t on t.user_id = it.user_id and t.id = it.tag_id
        where it.user_id = i.user_id
          and lower(t.name) = lower(wanted.name)
          and (it.item_id = i.id or it.item_id = i.series_id)
      )
    )
  order by ts_rank(i.search, w.q) desc, i.updated_at desc, i.id
  limit least(greatest(coalesce(p_limit, 30), 1), 60)
  offset least(greatest(coalesce(p_offset, 0), 0), 300)
$$;

revoke execute on function public.search_items(text, public.item_type, text[], int, int) from public, anon;
grant execute on function public.search_items(text, public.item_type, text[], int, int) to authenticated;
