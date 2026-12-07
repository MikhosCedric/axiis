-- Timetable: the term a student's classes run in, the breaks to skip, and the list of
-- the account's class series. Classes are ordinary repeating events in items (a weekly
-- series that ends on the term's last day, with each break day skipped), so this table
-- holds only what an event cannot: the term's dates, the breaks and which series are classes.
--
-- One row per user (user_id is the key). The app's own shapes, read back through zod
-- (src/features/timetable/model.ts):
--   breaks  [ { "from": date, "to": date, "name": text } ]       at most 30
--   classes [ { "id": uuid, "room": text } ]                     at most 60
-- A class id is read only against the user's own items, which row level security scopes,
-- so a stale or foreign id names nothing.
--
-- Caps: term at most 400 days; breaks 4 KB as text; classes 16 KB as text.
-- Rate (enforce_write_rate from 0014): 30 inserts and 120 updates a minute.

create table public.timetables (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  term_start date not null,
  term_end date not null,
  breaks jsonb not null default '[]'::jsonb,
  classes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint timetables_term_order check (term_end >= term_start),
  constraint timetables_term_length check (term_end - term_start <= 400),
  constraint timetables_breaks_array check (jsonb_typeof(breaks) = 'array' and jsonb_array_length(breaks) <= 30),
  constraint timetables_breaks_size check (octet_length(breaks::text) <= 4096),
  constraint timetables_classes_array check (jsonb_typeof(classes) = 'array' and jsonb_array_length(classes) <= 60),
  constraint timetables_classes_size check (octet_length(classes::text) <= 16384)
);

create trigger timetables_set_updated_at before update on public.timetables
  for each row execute function public.set_updated_at();
create trigger timetables_pin_created_at before insert or update on public.timetables
  for each row execute function public.pin_created_at();

alter table public.timetables enable row level security;

create policy timetables_select on public.timetables for select to authenticated using (user_id = (select auth.uid()));
create policy timetables_insert on public.timetables for insert to authenticated with check (user_id = (select auth.uid()));
create policy timetables_update on public.timetables for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy timetables_delete on public.timetables for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.timetables from anon, authenticated;
grant select, insert, update, delete on public.timetables to authenticated;

create trigger timetables_insert_rate after insert on public.timetables
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('30');
create trigger timetables_update_rate after update on public.timetables
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('120');
