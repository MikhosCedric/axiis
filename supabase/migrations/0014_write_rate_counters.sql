-- Write rate counters: 0007 throttled inserts by counting an account's rows
-- made in the last 60 seconds. Rows can be hard-deleted (the delete policies
-- allow it), so a script could insert 120, delete them, and insert 120 more:
-- the window counted only rows still there. Updates were not throttled at all.
--
-- This keeps a counter per account, table and operation instead. Deleting rows
-- does not lower it, and updates count too. It replaces 0007's insert triggers;
-- 0007's created_at pinning and indexes stay.
--
-- Rows an account may insert or update in a 60-second window:
--            insert  update
--   items      120    1200  Updates: drag, done, reorder of a long list, note
--                           autosave, and purge_deleted_items (at most 500 rows).
--   links      120     120  The app never updates links.
--   tags        60     120  Rename and colour.
--   areas       30     120  Rename, colour, reorder (12 live), delete and restore.
-- item_tags stays out, as in 0007: 0006 caps it at 20 per item.
--
-- The window is fixed: it starts at an account's first counted write and
-- resets once 60 seconds have passed, so a burst across a reset can reach
-- twice the limit. That is fine for an abuse limit. Rows are counted, not
-- statements, so one bulk update of thousands of rows is refused. A refused
-- statement rolls back with its count, so refusals never pile up.
--
-- The counters table has RLS on and no policies, and no client role has any
-- grant on it, so only this trigger function writes it. The function is
-- SECURITY DEFINER for that reason alone; it takes the account from the rows
-- the statement wrote, which RLS already limited to the caller's own. Two
-- concurrent statements by one account serialise on the counter row.
--
-- Only the client roles (authenticated, anon) are counted. 0007 limited every
-- role; support scripts, the signup trigger and service-role jobs are now free
-- of it, so maintenance needs no session_replication_role trick for this limit.
--
-- The error stays SQLSTATE 54R01, which the app maps to "You're going a little
-- fast" (src/lib/quota.ts).

create table public.write_counters (
  user_id uuid not null references auth.users (id) on delete cascade,
  table_name text not null,
  op text not null,
  window_start timestamptz not null,
  n integer not null,
  primary key (user_id, table_name, op)
);

alter table public.write_counters enable row level security;
revoke all on table public.write_counters from public, anon, authenticated;

create function public.enforce_write_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  per_minute int := tg_argv[0]::int;
  r record;
begin
  -- Only client sessions are limited. The function runs as its owner, but the
  -- role setting still names the role PostgREST (or a test) switched to.
  if coalesce(current_setting('role', true), '') not in ('authenticated', 'anon') then
    return null;
  end if;
  for r in execute
    'select user_id, count(*)::int as k from changed where user_id is not null group by user_id'
  loop
    insert into public.write_counters as w (user_id, table_name, op, window_start, n)
    values (r.user_id, tg_table_name, tg_op, now(), r.k)
    on conflict (user_id, table_name, op) do update
      set window_start = case when w.window_start <= now() - interval '60 seconds' then now() else w.window_start end,
          n = case when w.window_start <= now() - interval '60 seconds' then excluded.n else w.n + excluded.n end;

    if (select n from public.write_counters
        where user_id = r.user_id and table_name = tg_table_name and op = tg_op) > per_minute then
      raise exception 'rate limited: at most % % % a minute per account', per_minute, tg_table_name, lower(tg_op)
        using errcode = '54R01', detail = tg_table_name;
    end if;
  end loop;
  return null;
end;
$$;

revoke execute on function public.enforce_write_rate() from public, anon, authenticated;

drop trigger items_rate on public.items;
drop trigger links_rate on public.links;
drop trigger tags_rate on public.tags;
drop trigger areas_rate on public.areas;
drop function public.enforce_insert_rate();

create trigger items_insert_rate after insert on public.items
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('120');
create trigger items_update_rate after update on public.items
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('1200');

create trigger links_insert_rate after insert on public.links
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('120');
create trigger links_update_rate after update on public.links
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('120');

create trigger tags_insert_rate after insert on public.tags
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('60');
create trigger tags_update_rate after update on public.tags
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('120');

create trigger areas_insert_rate after insert on public.areas
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('30');
create trigger areas_update_rate after update on public.areas
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('120');
