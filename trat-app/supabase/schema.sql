-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- One row per person holds their saved businesses, chat and drafts. Row-level security means a person can only ever read or write their own row.
create table if not exists public.app_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.app_state enable row level security;

drop policy if exists "own row read" on public.app_state;
drop policy if exists "own row insert" on public.app_state;
drop policy if exists "own row update" on public.app_state;
drop policy if exists "own row delete" on public.app_state;

create policy "own row read" on public.app_state for select using (auth.uid() = user_id);
create policy "own row insert" on public.app_state for insert with check (auth.uid() = user_id);
create policy "own row update" on public.app_state for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own row delete" on public.app_state for delete using (auth.uid() = user_id);

-- Stop one row from growing without limit (about 1 MB).
alter table public.app_state drop constraint if exists app_state_size;
alter table public.app_state add constraint app_state_size check (pg_column_size(state) < 1000000);

-- ===========================================================================================
-- Added Dec 16, 2026 (WS2): profiles and a daily usage counter that survives serverless.
-- Safe to run again. Nothing here is readable or writable with the public anon key except
-- your own profile row (read) and its "paused" switch (update).
-- ===========================================================================================

-- The plan comes from here, keyed by the verified user id. The browser never decides it.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'go', 'plus', 'pro')),
  -- The person's own kill switch. When true the server refuses their AI calls and actions.
  paused boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "own profile read" on public.profiles;
drop policy if exists "own profile pause" on public.profiles;
create policy "own profile read" on public.profiles for select using (auth.uid() = user_id);
create policy "own profile pause" on public.profiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- People may change only their own pause switch. Plan changes come from billing (service role) later.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (paused, updated_at) on public.profiles to authenticated;

-- Create a free profile for every new sign-up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
-- Profiles for people who signed up before this table existed.
insert into public.profiles (user_id) select id from auth.users on conflict (user_id) do nothing;

-- One row per person per UTC day. No policies: only the server (service role) can touch it.
create table if not exists public.usage_daily (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  calls integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  primary key (user_id, day)
);
alter table public.usage_daily enable row level security;
revoke all on public.usage_daily from anon, authenticated;

-- Atomic counter. With p_cap set: counts one call if today's count is below p_cap and returns true,
-- otherwise changes nothing and returns false. With p_cap null: only adds tokens (used after the call).
-- The server calls it twice per AI call: before (p_in = p_out = 0, p_cap = allowance) and after (tokens, p_cap null).
create or replace function public.increment_usage(p_user uuid, p_in bigint, p_out bigint, p_cap integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_day date := (now() at time zone 'utc')::date;
  v_calls integer;
begin
  if p_cap is null then
    insert into public.usage_daily (user_id, day, calls, input_tokens, output_tokens)
    values (p_user, v_day, 0, greatest(p_in, 0), greatest(p_out, 0))
    on conflict (user_id, day) do update
      set input_tokens = usage_daily.input_tokens + excluded.input_tokens,
          output_tokens = usage_daily.output_tokens + excluded.output_tokens;
    return true;
  end if;
  if p_cap < 1 then
    return false;
  end if;
  insert into public.usage_daily (user_id, day, calls, input_tokens, output_tokens)
  values (p_user, v_day, 1, greatest(p_in, 0), greatest(p_out, 0))
  on conflict (user_id, day) do update
    set calls = usage_daily.calls + 1,
        input_tokens = usage_daily.input_tokens + excluded.input_tokens,
        output_tokens = usage_daily.output_tokens + excluded.output_tokens
    where usage_daily.calls < p_cap
  returning calls into v_calls;
  return v_calls is not null;
end $$;
revoke all on function public.increment_usage(uuid, bigint, bigint, integer) from public, anon, authenticated;
grant execute on function public.increment_usage(uuid, bigint, bigint, integer) to service_role;

-- ===========================================================================================
-- Added Dec 16, 2026 (WS3): at most 3 running businesses per person. The app enforces this too;
-- this is the server-side backstop for a tampered save. Keep the number in step with
-- MAX_BUSINESSES in src/lib/instances.ts.
-- ===========================================================================================
create or replace function public.app_state_max_businesses() returns trigger
language plpgsql as $$
begin
  if jsonb_typeof(new.state -> 'started') = 'object'
     and (select count(*) from jsonb_object_keys(new.state -> 'started')) > 25 then
    raise exception 'too_many_businesses' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists app_state_max_businesses on public.app_state;
create trigger app_state_max_businesses before insert or update on public.app_state
  for each row execute function public.app_state_max_businesses();

-- Added Dec 16, 2026 (WS5): connections, actions waiting for approval, and an append-only audit log.
-- Only the server (service role) writes these. People can read their own pending actions and audit rows,
-- and nobody can read a stored secret through the API: the connections table has no grants for anon/authenticated.
create extension if not exists pgcrypto;

create table if not exists public.connections (
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('mailerlite')),
  secret_ct text,            -- AES-256-GCM ciphertext (base64); null once revoked
  secret_iv text,            -- per-record random IV (base64)
  key_version integer not null default 1,
  scopes text[] not null default '{}',
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (user_id, provider)
);
alter table public.connections enable row level security;
revoke all on public.connections from anon, authenticated;

create table if not exists public.pending_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  instance_id text not null,
  provider text not null,
  action text not null,
  input jsonb not null default '{}'::jsonb,
  summary text not null default '',
  customer_facing boolean not null default true,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'executed', 'failed', 'cancelled')),
  result jsonb,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  constraint pending_input_size check (octet_length(input::text) <= 200000)
);
create index if not exists pending_actions_user_status on public.pending_actions (user_id, status);
alter table public.pending_actions enable row level security;
drop policy if exists "own pending read" on public.pending_actions;
create policy "own pending read" on public.pending_actions for select using (auth.uid() = user_id);
revoke all on public.pending_actions from anon, authenticated;
grant select on public.pending_actions to authenticated;

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  instance_id text not null,
  provider text not null,
  action text not null,
  approver uuid not null,
  payload_hash text not null,
  result text not null,
  created_at timestamptz not null default now()
);
alter table public.audit_log enable row level security;
drop policy if exists "own audit read" on public.audit_log;
create policy "own audit read" on public.audit_log for select using (auth.uid() = user_id);
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;

-- Append-only: no edits ever, and deletes only when the person's account itself is gone (account deletion cascades).
create or replace function public.audit_log_append_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'audit_log is append-only';
  end if;
  if exists (select 1 from auth.users where id = old.user_id) then
    raise exception 'audit_log is append-only';
  end if;
  return old;
end;
$$;
drop trigger if exists audit_log_append_only on public.audit_log;
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function public.audit_log_append_only();

-- ============================================================================================================
-- Missed-call recovery (Dec 17, 2026)
-- ============================================================================================================

-- Lead supply: shops that asked for missed-call help on the public "For shops" page.
-- Written only by the server (service key). $TRAT assigns each one to an operator by setting assigned_to;
-- the operator can read only the requests assigned to them.
create table if not exists public.shop_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  business_name text not null check (char_length(business_name) <= 120),
  contact_name text not null check (char_length(contact_name) <= 80),
  phone text not null default '' check (char_length(phone) <= 30),
  email text not null default '' check (char_length(email) <= 200),
  trade text not null default '' check (char_length(trade) <= 60),
  area text not null default '' check (char_length(area) <= 120),
  message text not null default '' check (char_length(message) <= 1000),
  consent_at timestamptz not null,
  ip_hash text not null default '',
  status text not null default 'new' check (status in ('new', 'assigned', 'contacted', 'closed')),
  assigned_to uuid references auth.users on delete set null,
  assigned_at timestamptz
);
alter table public.shop_requests enable row level security;
drop policy if exists "assigned read" on public.shop_requests;
create policy "assigned read" on public.shop_requests for select using (auth.uid() = assigned_to);
create index if not exists shop_requests_assigned on public.shop_requests (assigned_to, created_at desc);

-- Recovery lines: one Twilio number per shop, bought and added by $TRAT, assigned to the operator who runs the shop.
-- The operator may change only the shop setup and the alert phone. Turning a line on is $TRAT's step.
create table if not exists public.recovery_lines (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users on delete cascade,
  number text not null unique check (number ~ '^\+[1-9][0-9]{7,14}$'),
  shop jsonb not null default '{}'::jsonb,
  alert_phone text not null default '' check (char_length(alert_phone) <= 20),
  enabled boolean not null default false
);
alter table public.recovery_lines enable row level security;
drop policy if exists "own lines read" on public.recovery_lines;
drop policy if exists "own lines update" on public.recovery_lines;
create policy "own lines read" on public.recovery_lines for select using (auth.uid() = user_id);
create policy "own lines update" on public.recovery_lines for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke insert, update, delete on public.recovery_lines from anon, authenticated;
grant update (shop, alert_phone) on public.recovery_lines to authenticated;

-- People who texted STOP to a line. Server only.
create table if not exists public.recovery_optouts (
  line_id uuid not null references public.recovery_lines on delete cascade,
  caller text not null,
  created_at timestamptz not null default now(),
  primary key (line_id, caller)
);
alter table public.recovery_optouts enable row level security;

-- Every text in and out of a line. Server writes; the line's operator can read.
create table if not exists public.recovery_messages (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  line_id uuid not null references public.recovery_lines on delete cascade,
  caller text not null,
  dir text not null check (dir in ('in', 'out', 'alert')),
  body text not null check (char_length(body) <= 1500)
);
alter table public.recovery_messages enable row level security;
drop policy if exists "own line messages read" on public.recovery_messages;
create policy "own line messages read" on public.recovery_messages for select using (exists (select 1 from public.recovery_lines l where l.id = line_id and l.user_id = auth.uid()));
create index if not exists recovery_messages_thread on public.recovery_messages (line_id, caller, created_at desc);

-- Cold email to shops. The server writes one row per email it sends; the address is kept only as a one-way hash.
create table if not exists public.outreach_messages (
  id uuid primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users on delete cascade,
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  step smallint not null check (step between 0 and 3),
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  provider_id text not null default ''
);
alter table public.outreach_messages enable row level security;
create unique index if not exists outreach_one_per_step on public.outreach_messages (user_id, email_hash, step) where status <> 'failed' and step < 3;
create index if not exists outreach_by_user on public.outreach_messages (user_id, created_at desc);

-- Addresses that unsubscribed, as one-way hashes. Applies to every sender on $TRAT. Server only.
create table if not exists public.outreach_optouts (
  email_hash text primary key check (email_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
alter table public.outreach_optouts enable row level security;

-- Booking the 15-minute call. One page per operator; shop owners book on hellostrat.com/#/book/<slug>.
-- The server reads and writes these with its own key; operators read their own rows.
create table if not exists public.booking_pages (
  user_id uuid primary key references auth.users on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  name text not null check (char_length(name) <= 80),
  tz text not null check (char_length(tz) <= 60),
  days smallint[] not null default '{1,2,3,4,5}',
  start_min smallint not null check (start_min between 0 and 1440),
  end_min smallint not null check (end_min between 0 and 1440 and end_min > start_min),
  notice_hours smallint not null default 12 check (notice_hours between 1 and 72),
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.booking_pages enable row level security;
drop policy if exists "own booking page read" on public.booking_pages;
create policy "own booking page read" on public.booking_pages for select using (auth.uid() = user_id);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  page_user uuid not null references auth.users on delete cascade,
  start_at timestamptz not null,
  name text not null check (char_length(name) <= 80),
  email text not null check (char_length(email) <= 200),
  phone text not null default '' check (char_length(phone) <= 30),
  business text not null default '' check (char_length(business) <= 120),
  note text not null default '' check (char_length(note) <= 500),
  ip_hash text not null default '',
  status text not null default 'booked' check (status in ('booked', 'cancelled'))
);
alter table public.bookings enable row level security;
drop policy if exists "own bookings read" on public.bookings;
create policy "own bookings read" on public.bookings for select using (auth.uid() = page_user);
create unique index if not exists bookings_one_per_slot on public.bookings (page_user, start_at) where status = 'booked';

-- Billing (Stripe). Written only by the server from Stripe's signed webhook. Safe to run again.
alter table public.profiles add column if not exists stripe_customer text;
alter table public.profiles add column if not exists stripe_subscription text;
alter table public.profiles add column if not exists billing_status text;
alter table public.profiles add column if not exists billing_event_at timestamptz;
create unique index if not exists profiles_stripe_customer on public.profiles (stripe_customer) where stripe_customer is not null;

-- ===========================================================================================
-- Added Dec 23, 2026: price per business, the AI desk, scheduled cold email, prospect claims.
-- Run this whole file again in the Supabase SQL editor; every statement is safe to repeat.
-- Only the server (service role) reads and writes these tables. None has grants for browsers.
-- ===========================================================================================
alter table public.profiles add column if not exists paid_businesses integer not null default 0;
-- Paid copies of each business, written only by Stripe's webhook: {"commercial-roofing": 2, ...}.
alter table public.profiles add column if not exists paid_by_business jsonb not null default '{}'::jsonb;
-- Older copies of this file allowed step 0-2 only and kept one row per step; answers to replies use step 3.
alter table public.outreach_messages drop constraint if exists outreach_messages_step_check;
alter table public.outreach_messages add constraint outreach_messages_step_check check (step between 0 and 3);
drop index if exists public.outreach_one_per_step;
create unique index if not exists outreach_one_per_step on public.outreach_messages (user_id, email_hash, step) where status <> 'failed' and step < 3;

-- Counted uses with a monthly cap: desk AI messages and Google Maps searches.
create table if not exists public.usage_events (
  id bigserial primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('desk_ai', 'search')),
  created_at timestamptz not null default now()
);
alter table public.usage_events enable row level security;
create index if not exists usage_events_by_user on public.usage_events (user_id, kind, created_at desc);

-- A client of an operator: one local business whose leads the desk answers.
create table if not exists public.desk_clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  business_id text not null,
  instance_id text not null,
  status text not null default 'draft' check (status in ('draft', 'ready', 'live', 'paused')),
  facts jsonb not null default '{}'::jsonb check (pg_column_size(facts) < 20000),
  lead_token text not null unique,
  intake_token text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.desk_clients enable row level security;
create index if not exists desk_clients_by_user on public.desk_clients (user_id);

create table if not exists public.desk_leads (
  id uuid primary key,
  client_id uuid not null references public.desk_clients on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  status text not null default 'open' check (status in ('open', 'booked', 'won', 'lost', 'stopped', 'opted_out')),
  name text not null default '',
  email text not null default '',
  phone text not null default '',
  message text not null default '',
  source text not null default '',
  unsub text not null unique,
  first_reply_at timestamptz,
  followups smallint not null default 0,
  next_at timestamptz,
  urgent boolean not null default false,
  summary text not null default '',
  created_at timestamptz not null default now()
);
alter table public.desk_leads enable row level security;
create index if not exists desk_leads_due on public.desk_leads (next_at) where status = 'open' and next_at is not null;
create index if not exists desk_leads_by_client on public.desk_leads (client_id, created_at desc);

create table if not exists public.desk_messages (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.desk_leads on delete cascade,
  client_id uuid not null references public.desk_clients on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('reply', 'followup', 'draft')),
  subject text not null default '',
  body text not null default '',
  created_at timestamptz not null default now()
);
alter table public.desk_messages enable row level security;
create index if not exists desk_messages_by_user on public.desk_messages (user_id, created_at desc);

-- People who asked one client's assistant to stop, as one-way hashes.
create table if not exists public.desk_optouts (
  client_id uuid not null references public.desk_clients on delete cascade,
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  primary key (client_id, email_hash)
);
alter table public.desk_optouts enable row level security;

-- One public sign-up link per business copy, for new clients to enter their details.
create table if not exists public.desk_signups (
  token text primary key,
  user_id uuid not null references auth.users on delete cascade,
  business_id text not null,
  instance_id text not null,
  created_at timestamptz not null default now(),
  unique (user_id, instance_id)
);
alter table public.desk_signups enable row level security;

-- Approved cold email sequences waiting for their next email. The address is kept only while emails are left.
create table if not exists public.outreach_queue (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  business_id text not null,
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  to_email text not null default '',
  subject text not null,
  bodies jsonb not null,
  sender jsonb not null,
  step smallint not null default 0,
  status text not null default 'queued' check (status in ('queued', 'done', 'stopped')),
  next_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.outreach_queue enable row level security;
create index if not exists outreach_queue_due on public.outreach_queue (next_at) where status = 'queued';

-- Replies from prospects to cold email, sorted by the AI, with a suggested answer for the operator.
create table if not exists public.outreach_replies (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  business_id text not null default '',
  from_email text not null,
  subject text not null default '',
  text text not null default '',
  kind text not null default 'other',
  summary text not null default '',
  draft text not null default '',
  status text not null default 'new' check (status in ('new', 'sent', 'closed')),
  created_at timestamptz not null default now()
);
alter table public.outreach_replies enable row level security;
create index if not exists outreach_replies_by_user on public.outreach_replies (user_id, created_at desc);

-- One operator per company per business: whoever emails it first holds it for 60 days.
create table if not exists public.prospect_claims (
  business_id text not null,
  prospect_key text not null,
  user_id uuid not null references auth.users on delete cascade,
  claimed_at timestamptz not null default now(),
  primary key (business_id, prospect_key)
);
alter table public.prospect_claims enable row level security;
