-- The areas a new account starts with each wear a colour, so its first blocks are told apart.
--
-- Only handle_new_user() changes, and only the rows it inserts from now on: no stored area is touched, so an
-- account that already exists keeps its colours, None included. The names are in areas_color_palette (0011).
--
-- `create or replace` keeps the function's owner, its revoked grants (0001) and the trigger on auth.users.
-- Any app version reads both, so this can be applied before or after a deploy.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.areas (user_id, name, position, color)
  values (new.id, 'Work', 1, 'slate'), (new.id, 'Home', 2, 'ochre'), (new.id, 'Health', 3, 'moss');
  return new;
end;
$$;
