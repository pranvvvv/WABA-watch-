-- Apps that connect by signing in (OAuth), next to the keys people paste by hand.

-- A connected app is a key that expires and renews itself. Only a hash of its access token is kept.
alter table api_keys
  add column client_id text,
  add column generation int not null default 0,
  add column rotated_at timestamptz,
  add column expires_at timestamptz;

-- Apps that registered themselves. Apps that publish their own details at an address aren't stored.
create table oauth_clients (
  id text primary key,
  name text not null,
  redirect_uris jsonb not null,
  created_at timestamptz not null default now(),
  used_at timestamptz
);

-- One-time codes, valid for some minutes.
create table oauth_codes (
  code_hash text primary key,
  grant_id uuid not null default gen_random_uuid(),
  agency_id uuid not null,
  user_id uuid not null,
  client_id text not null,
  client_name text not null,
  redirect_uri text not null,
  challenge text not null,
  can_write boolean not null,
  used boolean not null default false,
  expires_at timestamptz not null,
  foreign key (agency_id, user_id) references members (agency_id, user_id) on delete cascade
);

-- Server only.
alter table oauth_clients enable row level security;
alter table oauth_codes enable row level security;
revoke all on oauth_clients, oauth_codes from anon, authenticated;
