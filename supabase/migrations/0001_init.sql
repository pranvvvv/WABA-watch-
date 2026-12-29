-- WABA Watch schema. Every table carries agency_id so one security rule fits all.

create table agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'UTC',
  last_digest_on date,
  created_at timestamptz not null default now()
);

create table members (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  user_id uuid not null,
  role text not null default 'owner' check (role in ('owner', 'technician', 'viewer')),
  name text not null,
  email text not null,
  created_at timestamptz not null default now(),
  unique (agency_id, user_id)
);
create index on members (user_id);

create table clients (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  name text not null,
  contact_name text not null,
  contact_email text not null,
  agreement_token text not null unique,
  agreement_version text,
  agreement_accepted_by text,
  agreement_accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index on clients (agency_id);

create table connections (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  client_id uuid not null references clients on delete cascade,
  meta_app_id text not null,
  waba_id text not null,
  business_id text,
  token_secret_id uuid not null,
  app_secret_id uuid not null,
  verify_token_hash text not null,
  -- "blind" means we cannot see the account right now, so nothing may look healthy.
  state text not null default 'ok' check (state in ('ok', 'blind')),
  blind_reason text,
  token_ok boolean not null default false,
  token_expires_at timestamptz,
  subscribed boolean not null default false,
  callback_set boolean not null default false,
  limit_reference text,
  last_webhook_at timestamptz,
  last_check_ok_at timestamptz,
  test_alert_at timestamptz,
  backoff_until timestamptz,
  next_token_check_at timestamptz not null default now(),
  next_daily_at timestamptz not null default now(),
  next_templates_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (agency_id, waba_id)
);
create index on connections (client_id);

create table numbers (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  connection_id uuid not null references connections on delete cascade,
  phone_number_id text not null,
  display_number text not null,
  verified_name text,
  health text check (health in ('AVAILABLE', 'LIMITED', 'BLOCKED')),
  quality text,
  messaging_limit text,
  last_check_ok_at timestamptz,
  next_check_at timestamptz not null default now(),
  next_traffic_at timestamptz not null default now(),
  traffic_backfilled boolean not null default false,
  created_at timestamptz not null default now(),
  unique (connection_id, phone_number_id)
);
create index on numbers (next_check_at);
create index on numbers (next_traffic_at);

create table webhook_events (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  connection_id uuid not null references connections on delete cascade,
  fingerprint text not null,
  field text not null,
  waba_id text not null,
  event_time timestamptz not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  -- The row is also its own queue job, so event and job can never be split.
  processed_at timestamptz,
  parked_at timestamptz,
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text
);
-- The same webhook can arrive many times. Store it once.
create unique index on webhook_events (connection_id, fingerprint);
create index on webhook_events (next_attempt_at) where processed_at is null and parked_at is null;

-- Newest event time applied per subject, so late events can't undo newer ones.
create table event_clock (
  agency_id uuid not null references agencies on delete cascade,
  connection_id uuid not null references connections on delete cascade,
  subject text not null,
  last_event_time timestamptz not null,
  primary key (connection_id, subject)
);

create table checks (
  id bigint generated always as identity primary key,
  agency_id uuid not null references agencies on delete cascade,
  connection_id uuid not null references connections on delete cascade,
  number_id uuid references numbers on delete cascade,
  kind text not null,
  ok boolean not null,
  result jsonb,
  meta_error_code int,
  checked_at timestamptz not null
);
create index on checks (checked_at);
create index on checks (number_id, checked_at desc);

create table traffic (
  agency_id uuid not null references agencies on delete cascade,
  number_id uuid not null references numbers on delete cascade,
  bucket timestamptz not null,
  sent int not null,
  delivered int not null,
  primary key (number_id, bucket)
);

create table usage_daily (
  agency_id uuid not null references agencies on delete cascade,
  number_id uuid not null references numbers on delete cascade,
  day date not null,
  category text not null,
  pricing_type text not null,
  volume int not null,
  primary key (number_id, day, category, pricing_type)
);

create table templates (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  connection_id uuid not null references connections on delete cascade,
  meta_template_id text not null,
  name text not null,
  language text not null,
  category text,
  status text not null,
  important boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (connection_id, meta_template_id)
);

create table channels (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  kind text not null check (kind in ('telegram', 'email')),
  role text not null default 'primary' check (role in ('primary', 'backup')),
  label text not null,
  address text not null,
  last_test_at timestamptz,
  last_test_ok boolean,
  created_at timestamptz not null default now(),
  unique (agency_id, kind, address)
);

create table telegram_codes (
  code_hash text primary key,
  agency_id uuid not null references agencies on delete cascade,
  role text not null,
  expires_at timestamptz not null
);

create table incidents (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  client_id uuid not null references clients on delete cascade,
  connection_id uuid not null references connections on delete cascade,
  number_id uuid references numbers on delete cascade,
  template_id uuid references templates on delete cascade,
  dedupe_key text not null,
  rule int not null check (rule between 1 and 16),
  severity text not null check (severity in ('critical', 'warning', 'info')),
  state text not null check (state in ('suspected', 'dropped', 'open', 'escalated', 'acknowledged', 'resolved')),
  source text not null check (source in ('webhook', 'poll')),
  data jsonb not null default '{}',
  summary text not null,
  effect text not null,
  next_step text not null,
  meta_url text not null,
  deadline_at timestamptz,
  first_seen_at timestamptz not null,
  last_signal_at timestamptz not null,
  opened_at timestamptz,
  recovering_since timestamptz,
  acknowledged_by text,
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  merged_into uuid references incidents on delete set null,
  next_alert_at timestamptz,
  alert_count int not null default 0,
  cycle int not null default 1,
  known_first boolean,
  not_real boolean not null default false,
  digested_at timestamptz
);
-- Only one live incident per problem.
create unique index on incidents (dedupe_key) where state in ('open', 'escalated', 'acknowledged');
create unique index on incidents (dedupe_key) where state = 'suspected';
create index on incidents (agency_id, state);
create index on incidents (connection_id, state);
create index on incidents (next_alert_at) where next_alert_at is not null;

create table incident_events (
  id bigint generated always as identity primary key,
  agency_id uuid not null references agencies on delete cascade,
  incident_id uuid not null references incidents on delete cascade,
  type text not null,
  message text not null,
  actor text,
  at timestamptz not null
);
create index on incident_events (incident_id, at);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  incident_id uuid references incidents on delete cascade,
  channel_id uuid not null references channels on delete cascade,
  step text not null,
  message jsonb not null,
  state text not null default 'queued' check (state in ('queued', 'sending', 'accepted', 'failed')),
  simulated boolean not null default false,
  provider_id text,
  attempts int not null default 0,
  next_attempt_at timestamptz not null,
  accepted_at timestamptz,
  last_error text,
  created_at timestamptz not null
);
-- Never send the same alert step twice on one channel.
create unique index on notifications (incident_id, channel_id, step);
create index on notifications (next_attempt_at) where state in ('queued', 'sending');

create table audit_log (
  id bigint generated always as identity primary key,
  agency_id uuid not null references agencies on delete cascade,
  actor text not null,
  action text not null,
  target text not null,
  at timestamptz not null default now()
);

-- ---------------------------------------------------------------- security
-- Runs as owner so that reading members inside a policy doesn't recurse.
create function is_member(a uuid) returns boolean
  language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.members m where m.agency_id = a and m.user_id = auth.uid()) $$;
revoke all on function is_member(uuid) from public;
grant execute on function is_member(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['members','clients','connections','numbers','webhook_events','event_clock',
    'checks','traffic','usage_daily','templates','channels','telegram_codes','incidents',
    'incident_events','notifications','audit_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy agency_reads on public.%I for select to authenticated using (public.is_member(agency_id))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
alter table agencies enable row level security;
create policy agency_reads on agencies for select to authenticated using (is_member(id));
revoke all on agencies from anon, authenticated;
grant select on agencies to authenticated;

-- Browsers and signed-in roles never write directly; the server does, after checks.
-- They also never see secret references, raw events or link codes.
revoke select on telegram_codes, webhook_events, event_clock, connections from authenticated;
grant select (id, agency_id, client_id, meta_app_id, waba_id, business_id, state, blind_reason, token_ok,
  token_expires_at, subscribed, callback_set, limit_reference, last_webhook_at, last_check_ok_at,
  test_alert_at, created_at) on connections to authenticated;
