-- How long a task or checklist is expected to take, in minutes: the detail
-- panel's Estimate row, or "~30m" typed at capture. Null is no estimate, so
-- every existing item reads as it did before this migration.
--
-- The Day and Week add the estimates of untimed open items to the time their
-- timed items take, to say how full a day is. An event has real times and a
-- note sits in no day, so the app offers an estimate on tasks and checklists
-- only; the column itself takes any type, so changing a task to an event never
-- fails on a value the event simply does not use.
--
-- At most a day (1440 minutes), at least one.
--
-- No policy or grant changes: the items policies are per row
-- (user_id = (select auth.uid())) and the table grants to authenticated cover
-- every column, so a user sets the estimate of their own items only. Quotas and
-- rate limits count rows, not columns, so they are unaffected.
alter table public.items add column estimate_minutes integer;

alter table public.items add constraint items_estimate_range
  check (estimate_minutes is null or estimate_minutes between 1 and 1440);
