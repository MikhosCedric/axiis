-- Templates: a checklist with its lines, or a task with its subtasks, kept to
-- copy again. Inserting one makes ordinary items (new ids), so a template is
-- never linked to what was made from it.
--
-- payload is the app's own shape, read back through zod (src/domain/template.ts):
--   { "title": text, "type": "task" | "checklist", "areaId": uuid | null,
--     "tags": [text], "lines": [{ "title": text }] }
-- kind repeats payload.type so a list read never opens the payload.
--
-- Caps, with the app's own limit in brackets:
--   templates   100 per account [100]  enforce_user_quota from 0006.
--   payload     16 KB as text   [50 lines of up to 500 characters is about
--               26 KB at worst, so the app also caps a template at 50 lines
--               and refuses one over the size before it is sent].
--   name        1 to 80 characters.
-- Rate (enforce_write_rate from 0014): 30 inserts and 120 updates a minute.
--
-- Inserting a template writes items through the items table, so the items
-- quota (20000) and rate limit (120 inserts a minute) apply to the copy as to
-- any other write: a template of 50 lines is 51 item inserts.

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  kind text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint templates_name_length check (char_length(name) between 1 and 80),
  constraint templates_kind check (kind in ('task', 'checklist')),
  constraint templates_payload_object check (jsonb_typeof(payload) = 'object'),
  constraint templates_payload_size check (octet_length(payload::text) <= 16384)
);

-- The quota counts through this index, and the list reads by name within it.
create index templates_user on public.templates (user_id, name);

create trigger templates_set_updated_at before update on public.templates
  for each row execute function public.set_updated_at();
create trigger templates_pin_created_at before insert or update on public.templates
  for each row execute function public.pin_created_at();

alter table public.templates enable row level security;

create policy templates_select on public.templates for select to authenticated using (user_id = (select auth.uid()));
create policy templates_insert on public.templates for insert to authenticated with check (user_id = (select auth.uid()));
create policy templates_update on public.templates for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy templates_delete on public.templates for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.templates from anon, authenticated;
grant select, insert, update, delete on public.templates to authenticated;

create trigger templates_quota after insert on public.templates
  referencing new table as inserted
  for each statement execute function public.enforce_user_quota('100');

create trigger templates_insert_rate after insert on public.templates
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('30');
create trigger templates_update_rate after update on public.templates
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('120');
