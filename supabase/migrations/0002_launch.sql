-- Launch: plans and billing, team, quiet hours, maintenance, webhooks out, reports, outage grouping, self-checks.

alter table agencies
  add column quiet_from smallint check (quiet_from between 0 and 23),
  add column quiet_to smallint check (quiet_to between 0 and 23),
  add column accent text check (accent ~ '^#[0-9a-f]{6}$'),
  add column logo text check (length(logo) <= 300000),
  add column last_report_month date,
  -- The founder's own agency. It is never billed, and its test number hints at Meta outages.
  add column internal boolean not null default false;

-- ---------------------------------------------------------------- billing
-- The only source of truth for plan limits. Signed billing webhooks write here.
create table subscriptions (
  agency_id uuid primary key references agencies on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'solo', 'agency')),
  status text not null default 'none' check (status in ('none', 'active', 'past_due', 'cancelled')),
  trial_ends_at timestamptz not null,
  period text check (period in ('month', 'year')),
  currency text,
  extra_numbers int not null default 0 check (extra_numbers >= 0),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  -- First failed payment. Full service continues for 7 days after it.
  past_due_since timestamptz,
  customer_id text,
  subscription_id text unique,
  last_event_at timestamptz,
  -- The limits last enforced, so a change is noticed exactly once.
  applied text,
  updated_at timestamptz not null default now()
);

-- Every agency starts with 14 days of the Agency plan and no card.
create function start_trial() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.subscriptions (agency_id, trial_ends_at) values (new.id, new.created_at + interval '14 days');
  return new;
end $$;
revoke all on function start_trial() from public;
create trigger start_trial after insert on agencies for each row execute function start_trial();
insert into subscriptions (agency_id, trial_ends_at) select id, now() + interval '14 days' from agencies;

create table billing_events (
  id text primary key,
  agency_id uuid references agencies on delete cascade,
  type text not null,
  event_time timestamptz not null,
  applied boolean not null default false,
  received_at timestamptz not null default now()
);

alter table numbers add column paused_at timestamptz, add column chosen_at timestamptz;
alter table connections add column paused_at timestamptz;
create index on numbers (agency_id);

-- ------------------------------------------------------------------- team
create table invites (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  email text not null,
  role text not null check (role in ('owner', 'technician', 'viewer')),
  invited_by text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (agency_id, email)
);
create index on invites (email);

-- Keys for AI tools (MCP). Only a hash is kept, and a key can do no more than its person.
create table api_keys (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  user_id uuid not null,
  name text not null,
  key_hash text not null unique,
  hint text not null,
  can_write boolean not null default false,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (agency_id, user_id) references members (agency_id, user_id) on delete cascade
);

-- ----------------------------------------------------------------- alerts
alter table clients add column muted_until timestamptz, add column muted_by text,
  -- How much worse than usual delivery must get before rule 13 fires, in points.
  add column delivery_drop smallint not null default 20 check (delivery_drop between 5 and 80),
  -- Silence is normal for some clients.
  add column watch_silence boolean not null default true;

alter table channels drop constraint channels_kind_check;
alter table channels add constraint channels_kind_check check (kind in ('telegram', 'email', 'webhook'));
alter table channels add column secret_id uuid;

create table outages (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  rule int not null,
  lead_id uuid not null references incidents on delete cascade,
  started_at timestamptz not null,
  last_joined_at timestamptz not null,
  updates int not null default 0
);
create index on outages (agency_id, rule, last_joined_at);
alter table incidents add column outage_id uuid references outages on delete set null;
create index on incidents (outage_id) where outage_id is not null;

-- Alerts can wait for quiet hours to end, so the hour of retries starts at the first try.
alter table notifications add column first_try_at timestamptz;

-- Mail that isn't an alert: billing, invitations, security notices, reports.
create table mails (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  key text not null,
  recipient text not null,
  message jsonb not null,
  state text not null default 'queued' check (state in ('queued', 'sending', 'accepted', 'failed')),
  simulated boolean not null default false,
  attempts int not null default 0,
  next_attempt_at timestamptz not null,
  last_error text,
  created_at timestamptz not null,
  unique (agency_id, key, recipient)
);
create index on mails (next_attempt_at) where state in ('queued', 'sending');

-- ---------------------------------------------------------------- reports
create table reports (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references agencies on delete cascade,
  client_id uuid not null references clients on delete cascade,
  month date not null,
  state text not null check (state in ('draft', 'approved', 'sent', 'not_enough_data')),
  data jsonb not null,
  note text not null default '',
  token text not null unique,
  approved_by text,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (client_id, month)
);
create index on reports (agency_id, month);

-- ------------------------------------------------------------- operations
create table rate_limits (key text not null, slot bigint not null, n int not null, primary key (key, slot));
create table heartbeat (
  id int primary key default 1 check (id = 1),
  last_ok_at timestamptz,
  selftest_at timestamptz,
  selftest_connection uuid references connections on delete set null,
  selftest_ok_at timestamptz,
  pings bigint not null default 0,
  warned jsonb not null default '{}'
);
insert into heartbeat (id) values (1);

-- --------------------------------------------------------------- security
do $$
declare t text;
begin
  foreach t in array array['subscriptions', 'invites', 'outages', 'reports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy agency_reads on public.%I for select to authenticated using (public.is_member(agency_id))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  -- Server only.
  foreach t in array array['billing_events', 'mails', 'rate_limits', 'heartbeat', 'api_keys'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Viewers may know whether an account is healthy, but not see its connection.
create function can_manage(a uuid) returns boolean
  language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.members m where m.agency_id = a and m.user_id = auth.uid() and m.role <> 'viewer') $$;
revoke all on function can_manage(uuid) from public;
grant execute on function can_manage(uuid) to authenticated;
-- Supabase also grants new functions to visitors who aren't signed in.
revoke all on function is_member(uuid), can_manage(uuid), start_trial() from anon;
revoke all on function start_trial() from authenticated;
drop policy agency_reads on connections;
create policy managers_read on connections for select to authenticated using (can_manage(agency_id));
grant select (paused_at) on connections to authenticated;

create view connection_health with (security_barrier = true) as
  select id, agency_id, client_id, state, paused_at, last_check_ok_at, last_webhook_at, test_alert_at, created_at
  from connections where is_member(agency_id);
revoke all on connection_health from anon, authenticated;
grant select on connection_health to authenticated;

-- Agreement links, contact addresses and signing-secret references stay on the server.
revoke select on channels from authenticated;
grant select (id, agency_id, kind, role, label, address, last_test_at, last_test_ok, created_at) on channels to authenticated;
revoke select on clients from authenticated;
grant select (id, agency_id, name, contact_name, contact_email, agreement_version, agreement_accepted_by, agreement_accepted_at, muted_until, muted_by, delivery_drop, watch_silence, created_at) on clients to authenticated;
revoke select on reports from authenticated;
grant select (id, agency_id, client_id, month, state, data, note, approved_by, approved_at, created_at) on reports to authenticated;
