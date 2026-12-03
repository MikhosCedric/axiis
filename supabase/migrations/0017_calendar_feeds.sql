-- A private calendar feed. Settings makes a secret link (a token of 32 random bytes,
-- base64url); a calendar app subscribes to /feed/<token>.ics and reads the user's timed and
-- day-only items through calendar_feed_items. Only the token's SHA-256 is stored, as hex, so
-- a copy of this table cannot be turned back into a working link.
--
-- One row per user: making a new link replaces the hash, so the old link stops working;
-- turning the feed off deletes the row. The zone is the one Settings ran in when the link was
-- made, and is used to repeat a series on the user's wall clock.

create table public.calendar_feeds (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  time_zone text not null default 'UTC' check (char_length(time_zone) between 1 and 64),
  created_at timestamptz not null default now()
);

alter table public.calendar_feeds enable row level security;

create policy calendar_feeds_select on public.calendar_feeds
  for select to authenticated using (user_id = (select auth.uid()));
create policy calendar_feeds_insert on public.calendar_feeds
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy calendar_feeds_update on public.calendar_feeds
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy calendar_feeds_delete on public.calendar_feeds
  for delete to authenticated using (user_id = (select auth.uid()));

-- The hash is written, never read back: the owner can see that a link exists and when it was
-- made, not anything that identifies it.
revoke all on public.calendar_feeds from anon, authenticated;
grant select (user_id, time_zone, created_at) on public.calendar_feeds to authenticated;
grant insert (user_id, token_hash, time_zone) on public.calendar_feeds to authenticated;
grant update (token_hash, time_zone) on public.calendar_feeds to authenticated;
grant delete on public.calendar_feeds to authenticated;

-- The database's clock: a new link is dated when it is made, whatever the client sends.
create function public.stamp_calendar_feed()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.created_at := now();
  return new;
end;
$$;

revoke execute on function public.stamp_calendar_feed() from public, anon, authenticated;

create trigger calendar_feeds_stamp before insert or update on public.calendar_feeds
  for each row execute function public.stamp_calendar_feed();

-- What one feed shows, for the route handler, which calls it with the publishable key and no
-- session. Returns null for a malformed, wrong or revoked token, otherwise
--   { "time_zone": text, "items": [ { id, title, status, start_at, end_at, scheduled_on,
--     rrule, series_id, original_on, area } ] }
-- covering a little more than the feed's window (30 days back, 180 ahead), so the app can trim
-- it in the user's zone. Never a note, a body, a tag or anything of another user.
--
-- SECURITY DEFINER, so anon can read through it without any grant on the tables; every query
-- is pinned to the one user the token names. The token is checked for shape before hashing,
-- and found by its hash through the unique index: the comparison is on SHA-256 output the
-- caller cannot steer, so its timing says nothing useful about a valid token.
--
-- Plain items: live, not series, timed in the window or planned on a day in it, open or done.
-- Overrides of a series come in any status (a skipped one is dropped) when their own schedule
-- or the date they replace is in the window. Series: live, starting before the window ends.
create function public.calendar_feed_items(p_token text)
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
