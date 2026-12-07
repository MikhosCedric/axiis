-- Goals: something bigger than a task, that items roll up into.
--
-- Two tables, and no change to items:
--   goals       the goal itself: a title, an optional target date, an optional area, and when it was
--               completed or archived. Completed and archived are separate (a goal can be both).
--   goal_items  which items belong to which goal. item_id is the primary key, so an item is in at most
--               one goal; linking it to another goal moves it.
--
-- A goal page and a progress line are queries over goal_items joined to items, never stored counts.
-- Items keep no goal column, so an app deployed before this migration reads and writes items exactly as
-- before, and the goals code treats a missing table as "goals are not there yet".
--
-- Cascades. Deleting an item for good (hard delete, account deletion) removes its link. A soft-deleted
-- item keeps its link and is left out of the progress count, so restoring it puts it back. Goals are
-- never deleted by the app; deleting a goal row would remove its links and leave the items alone.
-- An area stays referenced by `on delete no action`, as items do (areas are soft-deleted).
--
-- Caps, with the app's own limit in brackets:
--   goals        100 per account  [100]   enforce_user_quota from 0006.
--   goal_items   1000 per account [1000]  enforce_user_quota from 0006.
--   title        1 to 120 characters.
-- Rate (enforce_write_rate from 0014): goals 30 inserts and 120 updates a minute; goal_items 120 inserts
-- and 240 updates a minute.

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  target_on date,
  area_id uuid,
  completed_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  constraint goals_title_length check (char_length(title) between 1 and 120),
  constraint goals_area_fk foreign key (user_id, area_id) references public.areas (user_id, id) on delete no action
);

create index goals_user on public.goals (user_id, created_at);

create table public.goal_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null,
  item_id uuid primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint goal_items_goal_fk foreign key (user_id, goal_id) references public.goals (user_id, id) on delete cascade,
  constraint goal_items_item_fk foreign key (user_id, item_id) references public.items (user_id, id) on delete cascade
);

-- A goal page and the progress counts read links by goal.
create index goal_items_user_goal on public.goal_items (user_id, goal_id);

create trigger goals_set_updated_at before update on public.goals
  for each row execute function public.set_updated_at();
create trigger goals_pin_created_at before insert or update on public.goals
  for each row execute function public.pin_created_at();
create trigger goal_items_set_updated_at before update on public.goal_items
  for each row execute function public.set_updated_at();
create trigger goal_items_pin_created_at before insert or update on public.goal_items
  for each row execute function public.pin_created_at();

alter table public.goals enable row level security;
alter table public.goal_items enable row level security;

create policy goals_select on public.goals for select to authenticated using (user_id = (select auth.uid()));
create policy goals_insert on public.goals for insert to authenticated with check (user_id = (select auth.uid()));
create policy goals_update on public.goals for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy goals_delete on public.goals for delete to authenticated using (user_id = (select auth.uid()));

create policy goal_items_select on public.goal_items for select to authenticated using (user_id = (select auth.uid()));
create policy goal_items_insert on public.goal_items for insert to authenticated with check (user_id = (select auth.uid()));
create policy goal_items_update on public.goal_items for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy goal_items_delete on public.goal_items for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.goals, public.goal_items from anon, authenticated;
grant select, insert, update, delete on public.goals, public.goal_items to authenticated;

create trigger goals_quota after insert on public.goals
  referencing new table as inserted
  for each statement execute function public.enforce_user_quota('100');
create trigger goal_items_quota after insert on public.goal_items
  referencing new table as inserted
  for each statement execute function public.enforce_user_quota('1000');

create trigger goals_insert_rate after insert on public.goals
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('30');
create trigger goals_update_rate after update on public.goals
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('120');
create trigger goal_items_insert_rate after insert on public.goal_items
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('120');
create trigger goal_items_update_rate after update on public.goal_items
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('240');
