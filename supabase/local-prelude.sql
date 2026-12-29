-- Local only. Gives the embedded Postgres the few Supabase objects the app
-- relies on, so the same migration runs in both places. Never run on Supabase.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

create schema if not exists auth;
grant usage on schema auth to authenticated, anon;
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claims', true)::json ->> 'sub', '')::uuid $$;

-- Same function names as Supabase Vault, but NOT encrypted. Local mode only
-- ever talks to the fake Meta server, so only made-up tokens land here.
create schema if not exists vault;
create table if not exists vault.secrets (
  id uuid primary key default gen_random_uuid(), name text, secret text not null
);
create or replace view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
create or replace function vault.create_secret(new_secret text, new_name text default null) returns uuid
  language sql as $$ insert into vault.secrets (secret, name) values (new_secret, new_name) returning id $$;

-- State of the fake Meta server.
create table if not exists public.dev_meta (waba_id text primary key, state jsonb not null);
