-- Calendar feed hardening, from the security review of the December features.
--
-- 1. Archive (0020) came after the feed (0017), so calendar_feed_items still
--    returned archived things: an archived checklist, the lines under it, and
--    every item in an archived area. Archiving is how a person puts something
--    out of sight, and a subscribed calendar is often on a shared screen or
--    another device, so the feed now leaves out what the planning views leave
--    out: an archived item, an item whose parent or series is archived, and an
--    item in an archived area. Same signature, so the grants from 0017 stand.
--
-- 2. calendar_feeds had no write rate. Rows inserted or updated a minute per
--    account (enforce_write_rate from 0014): 10 inserts, 30 updates. Settings
--    makes one write per new link; a client looping on rotate is refused with
--    the usual 54R01.

create or replace function public.calendar_feed_items(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  feed public.calendar_feeds%rowtype;
  v_from timestamptz := now() - interval '32 days';
  v_to timestamptz := now() + interval '182 days';
  v_from_date date := (now() - interval '32 days')::date;
  v_to_date date := (now() + interval '182 days')::date;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    return null;
  end if;

  select * into feed from public.calendar_feeds
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'time_zone', feed.time_zone,
    'items', coalesce((
      select jsonb_agg(row_to_json(r)::jsonb)
      from (
        (
          select i.id, i.title, i.status, i.start_at, i.end_at, i.scheduled_on,
                 i.rrule, i.series_id, i.original_on, a.name as area
          from public.items i
          left join public.areas a on a.user_id = i.user_id and a.id = i.area_id and a.deleted_at is null
          where i.user_id = feed.user_id
            and i.deleted_at is null
            and i.archived_at is null
            and a.archived_at is null
            and not exists (
              select 1 from public.items h
              where h.user_id = i.user_id
                and h.id in (i.parent_id, i.series_id)
                and h.archived_at is not null
            )
            and i.type <> 'note'
            and i.rrule is null
            and (i.series_id is not null or i.status in ('open', 'done'))
            and (
              (i.start_at < v_to and i.end_at > v_from)
              or (i.scheduled_on >= v_from_date and i.scheduled_on < v_to_date)
              or (i.series_id is not null and i.original_on >= v_from_date and i.original_on < v_to_date)
            )
          order by coalesce(i.start_at, i.scheduled_on::timestamptz), i.id
          limit 3000
        )
        union all
        (
          select i.id, i.title, i.status, i.start_at, i.end_at, i.scheduled_on,
                 i.rrule, i.series_id, i.original_on, a.name as area
          from public.items i
          left join public.areas a on a.user_id = i.user_id and a.id = i.area_id and a.deleted_at is null
          where i.user_id = feed.user_id
            and i.deleted_at is null
            and i.archived_at is null
            and a.archived_at is null
            and not exists (
              select 1 from public.items h
              where h.user_id = i.user_id
                and h.id = i.parent_id
                and h.archived_at is not null
            )
            and i.rrule is not null
            and i.status <> 'dropped'
            and (i.start_at < v_to or i.scheduled_on < v_to_date)
          order by i.id
          limit 200
        )
      ) r
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.calendar_feed_items(text) from public;
grant execute on function public.calendar_feed_items(text) to anon, authenticated;

create trigger calendar_feeds_insert_rate after insert on public.calendar_feeds
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('10');
create trigger calendar_feeds_update_rate after update on public.calendar_feeds
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('30');
