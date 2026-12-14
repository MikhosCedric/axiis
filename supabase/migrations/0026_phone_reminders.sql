-- Phone reminders (web push). A phone or browser that turned reminders on is one row in
-- push_subscriptions: the address its push service gave it and the keys messages to it are
-- encrypted with. Once a minute pg_cron asks the site (POST /api/reminders) to send what is
-- due; the site reads it with due_reminders and takes each message with claim_reminders, so
-- no message goes out twice. See docs/phone-reminders.md.
--
-- The site holds no service-role key. It proves itself with a job secret of 32 random bytes,
-- of which only the SHA-256 is stored (reminder_job, one row, set by the owner). Until that
-- row exists the three job functions answer nothing.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Only the push services browsers use: the site posts to this address, so it must never be
  -- one a user can point elsewhere. src/features/reminders/subscription.ts holds the same list.
  endpoint text not null unique check (
    char_length(endpoint) <= 1024
    and endpoint ~ '^https://(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)/'
  ),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  time_zone text not null check (char_length(time_zone) between 1 and 64),
  clock text not null check (clock in ('12', '24')),
  created_at timestamptz not null default now()
);

create index push_subscriptions_user on public.push_subscriptions (user_id, created_at);

alter table public.push_subscriptions enable row level security;

create policy push_subscriptions_select on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy push_subscriptions_delete on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));

-- Rows are added only through save_push_subscription.
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;

create trigger push_subscriptions_insert_rate after insert on public.push_subscriptions
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('20');
create trigger push_subscriptions_update_rate after update on public.push_subscriptions
  referencing new table as changed
  for each statement execute function public.enforce_write_rate('60');

-- What was sent, so a message goes once. Kept three days.
create table public.reminders_sent (
  subscription_id uuid not null references public.push_subscriptions (id) on delete cascade,
  key text not null check (char_length(key) between 1 and 200),
  sent_at timestamptz not null default now(),
  primary key (subscription_id, key)
);
create index reminders_sent_at on public.reminders_sent (sent_at);
alter table public.reminders_sent enable row level security;
revoke all on public.reminders_sent from anon, authenticated;

create table public.reminder_job (
  only_row boolean primary key default true check (only_row),
  secret_hash text not null check (secret_hash ~ '^[0-9a-f]{64}$')
);
alter table public.reminder_job enable row level security;
revoke all on public.reminder_job from anon, authenticated;

-- Saves this device for the signed-in user. SECURITY DEFINER because a shared phone may still
-- hold the last person's row for the same address, which row level security hides: that row
-- goes, so their titles stop arriving here. Only a caller who also holds that address's keys,
-- which is to say the browser itself, can take it over.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_time_zone text, p_clock text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  delete from public.push_subscriptions s
  where s.endpoint = p_endpoint and s.user_id <> v_user and s.p256dh = p_p256dh and s.auth = p_auth;

  insert into public.push_subscriptions as s (user_id, endpoint, p256dh, auth, time_zone, clock)
  values (v_user, p_endpoint, p_p256dh, p_auth, p_time_zone, p_clock)
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, time_zone = excluded.time_zone, clock = excluded.clock
    where s.user_id = v_user;
  if not found then
    raise exception 'this address belongs to another account' using errcode = '42501';
  end if;

  -- At most ten devices: the oldest go.
  delete from public.push_subscriptions s
  where s.user_id = v_user
    and s.endpoint <> p_endpoint
    and s.id not in (
      select k.id from public.push_subscriptions k
      where k.user_id = v_user and k.endpoint <> p_endpoint
      order by k.created_at desc, k.id
      limit 9
    );
end;
$$;

revoke execute on function public.save_push_subscription(text, text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text, text) to authenticated;

-- True for the job's secret. Compared as SHA-256 output, which a caller cannot steer.
create function public.is_reminder_job(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_secret ~ '^[A-Za-z0-9_-]{43}$'
    and exists (
      select 1 from public.reminder_job j
      where j.secret_hash = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex')
    );
$$;

revoke execute on function public.is_reminder_job(text) from public, anon, authenticated;

-- What may be due in the next few minutes, for the site to work out exactly in each device's
-- zone. Null without the job's secret, otherwise an array with one entry for each person with
-- a device:
--   { "devices": [ { id, endpoint, p256dh, auth, time_zone, clock } ],
--     "items": [ the shape calendar_feed_items gives, area always null ],
--     "due": [ { title, due_on } ] }
-- items: open timed items starting soon, live series with a time, and every change to a series
-- near today, in any status, so a skipped or moved day is not announced at its old time.
-- due: open items due from yesterday to three days ahead by the UTC date, which covers today
-- and tomorrow in any zone. Never a note, a body, a tag or an archived thing.
create function public.due_reminders(p_secret text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_to timestamptz := now() + interval '15 minutes';
  v_today date := (now() at time zone 'UTC')::date;
begin
  if p_secret is null or not public.is_reminder_job(p_secret) then
    return null;
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object('devices', p.devices, 'items', p.items, 'due', p.due))
    from (
      select
        (
          select jsonb_agg(jsonb_build_object(
            'id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
            'time_zone', s.time_zone, 'clock', s.clock))
          from public.push_subscriptions s where s.user_id = u.user_id
        ) as devices,
        (
          select coalesce(jsonb_agg(row_to_json(r)::jsonb), '[]'::jsonb)
          from (
            select i.id, i.title, i.status, i.start_at, i.end_at, i.scheduled_on,
                   i.rrule, i.series_id, i.original_on, null::text as area
            from public.items i
            left join public.areas a on a.user_id = i.user_id and a.id = i.area_id and a.deleted_at is null
            where i.user_id = u.user_id
              and i.deleted_at is null
              and i.archived_at is null
              and a.archived_at is null
              and i.type <> 'note'
              and not exists (
                select 1 from public.items h
                where h.user_id = i.user_id and h.id in (i.parent_id, i.series_id) and h.archived_at is not null
              )
              and (
                (i.rrule is null and i.status = 'open' and i.start_at > now() and i.start_at < v_to)
                or (i.series_id is not null and i.original_on between v_today - 2 and v_today + 2)
                or (i.rrule is not null and i.status <> 'dropped' and i.start_at < v_to)
              )
            order by i.id
            limit 1000
          ) r
        ) as items,
        (
          select coalesce(jsonb_agg(jsonb_build_object('title', d.title, 'due_on', d.due_on)), '[]'::jsonb)
          from (
            select i.title, i.due_on
            from public.items i
            left join public.areas a on a.user_id = i.user_id and a.id = i.area_id and a.deleted_at is null
            where i.user_id = u.user_id
              and i.deleted_at is null
              and i.archived_at is null
              and a.archived_at is null
              and i.type <> 'note'
              and i.status = 'open'
              and i.rrule is null
              and i.due_on between v_today - 1 and v_today + 3
              and not exists (
                select 1 from public.items h
                where h.user_id = i.user_id and h.id in (i.parent_id, i.series_id) and h.archived_at is not null
              )
            order by i.due_on, i.created_at, i.id
            limit 200
          ) d
        ) as due
      from (select distinct s.user_id from public.push_subscriptions s) u
    ) p
  ), '[]'::jsonb);
end;
$$;

revoke execute on function public.due_reminders(text) from public;
grant execute on function public.due_reminders(text) to anon, authenticated;

-- Takes messages to send: [ { "device": uuid, "key": text } ]. Answers the ones nobody took
-- before, so two runs at once, or a run repeated, send each message once. A device that has
-- just been removed is left out. Null without the secret.
create function public.claim_reminders(p_secret text, p_claims jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_taken jsonb;
begin
  if p_secret is null or not public.is_reminder_job(p_secret) then
    return null;
  end if;

  delete from public.reminders_sent where sent_at < now() - interval '3 days';

  with taken as (
    insert into public.reminders_sent (subscription_id, key)
    select distinct s.id, c.key
    from jsonb_to_recordset(p_claims) as c (device uuid, key text)
    join public.push_subscriptions s on s.id = c.device
    on conflict do nothing
    returning subscription_id, key
  )
  select jsonb_agg(jsonb_build_object('device', t.subscription_id, 'key', t.key)) into v_taken from taken t;
  return coalesce(v_taken, '[]'::jsonb);
end;
$$;

revoke execute on function public.claim_reminders(text, jsonb) from public;
grant execute on function public.claim_reminders(text, jsonb) to anon, authenticated;

-- Removes devices whose push service says the address is gone (the app was removed, or
-- reminders were turned off in the phone's settings). Answers how many went, null without the secret.
create function public.forget_push_devices(p_secret text, p_devices uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gone integer;
begin
  if p_secret is null or not public.is_reminder_job(p_secret) then
    return null;
  end if;
  delete from public.push_subscriptions where id = any (p_devices);
  get diagnostics v_gone = row_count;
  return v_gone;
end;
$$;

revoke execute on function public.forget_push_devices(text, uuid[]) from public;
grant execute on function public.forget_push_devices(text, uuid[]) to anon, authenticated;
