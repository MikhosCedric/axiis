-- Search hits ordered by relevance. Until now the app asked PostgREST for the
-- 30 newest edits that match, so a close match edited long ago could fall off
-- the list. This ranks with ts_rank over the stored `search` tsvector (0003),
-- newest edit first among equal ranks, and keeps the 30-hit limit.
--
-- p_type keeps to one item type (the link picker); null means every type.
-- p_tags keeps to items carrying every named tag, compared ignoring case as the
-- tags' unique index does; an override counts as carrying its series' tags.
-- The tag filter is part of the query, so an older tagged match is found even
-- when 30 newer untagged items match the words. A name with no tag matches
-- nothing. Null or empty means no tag filter.
--
-- SECURITY INVOKER: Row Level Security limits items and tags to the caller's
-- rows. The user_id filter is there so the planner can use the user's indexes.
create function public.search_items(p_query text, p_type public.item_type default null, p_tags text[] default null)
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
  limit 30
$$;

revoke execute on function public.search_items(text, public.item_type, text[]) from public, anon;
grant execute on function public.search_items(text, public.item_type, text[]) to authenticated;
