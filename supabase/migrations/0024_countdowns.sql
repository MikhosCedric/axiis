-- Countdowns: an item a person pinned to count the days to. The pin is a time, not a flag, so the strip keeps the
-- order things were pinned in when two fall on the same day. Null is not pinned, so every existing item reads as it
-- did before this migration.
--
-- What it counts to is the item's own date (its due date, else the day it is planned for), never stored here, so a
-- moved item moves its countdown. The app offers the pin on tasks, checklists and events with a date; the column
-- itself takes any item, so a retyped or re-dated item never fails on a value it simply does not use.
--
-- No policy or grant changes: the items policies are per row (user_id = (select auth.uid())) and the table grants
-- to authenticated cover every column. Quotas and rate limits count rows, not columns.
alter table public.items add column countdown_pinned_at timestamptz;

-- The strip reads only pinned rows, newest pin last; a partial index keeps that read tiny however many items there are.
create index items_user_countdown
  on public.items (user_id, countdown_pinned_at)
  where countdown_pinned_at is not null and deleted_at is null;
