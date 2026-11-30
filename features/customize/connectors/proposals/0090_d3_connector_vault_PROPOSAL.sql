-- PROPOSAL ONLY — D3 Bundle 1. Do not apply until LEAD + S22 + database owner accept CRs.
-- Additive migration proposal in the reserved 0090s range. This file is NOT in packages/db/migrations/.
-- No existing migration/table is edited. No service-role execution or SECURITY DEFINER function is introduced.
-- Secret values are encrypted by server-only code before insert; plaintext is never stored.

create table if not exists public.connector_credentials (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  library_item_id uuid not null references public.library_items(id) on delete cascade,
  provider text not null check (provider ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  secret_ciphertext bytea not null,
  nonce bytea not null,
  auth_tag bytea not null,
  key_version text not null check (length(key_version) between 1 and 64),
  fingerprint text not null check (length(fingerprint) between 8 and 128),
  status text not null default 'active' check (status in ('active','expired','revoked')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  rotated_at timestamptz,
  revoked_at timestamptz,
  unique (owner_id, library_item_id)
);

create index if not exists connector_credentials_owner_status_idx
  on public.connector_credentials(owner_id, status, created_at desc);

create table if not exists public.api_key_vault (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  provider text not null check (provider ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  label text not null check (length(label) between 1 and 80),
  secret_ciphertext bytea not null,
  nonce bytea not null,
  auth_tag bytea not null,
  key_version text not null check (length(key_version) between 1 and 64),
  fingerprint text not null check (length(fingerprint) between 8 and 128),
  status text not null default 'active' check (status in ('pending','active','expired','revoked')),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz
);

create index if not exists api_key_vault_owner_status_idx
  on public.api_key_vault(owner_id, status, created_at desc);

-- Owner isolation is mandatory on both tables, including table-owner execution.
alter table public.connector_credentials enable row level security;
alter table public.connector_credentials force row level security;
drop policy if exists owner_all on public.connector_credentials;
create policy owner_all on public.connector_credentials
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

alter table public.api_key_vault enable row level security;
alter table public.api_key_vault force row level security;
drop policy if exists owner_all on public.api_key_vault;
create policy owner_all on public.api_key_vault
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Authenticated requests use anon key + the owner's bearer JWT; RLS owns row filtering.
-- Ciphertext is never selected by the browser handler. No anon/public grant and no service-role requirement.
revoke all on table public.connector_credentials from public, anon;
revoke all on table public.api_key_vault from public, anon;
grant select, insert, update, delete on table public.connector_credentials to authenticated;
grant select, insert, update, delete on table public.api_key_vault to authenticated;

comment on table public.connector_credentials is
  'D3 proposal: AES-256-GCM encrypted connector credential envelope; encryption key remains server-only. Never return ciphertext to browser.';
comment on table public.api_key_vault is
  'D3 proposal: server-encrypted API credential envelope; browser API returns allow-listed metadata only.';

-- Expected server-side envelope contract (not implemented by this SQL):
-- 1. AES-256-GCM encrypt a JSON credential bundle in server memory only.
-- 2. Persist ciphertext + 96-bit nonce + 128-bit auth_tag + key_version; never persist plaintext.
-- 3. Use a KMS/env-held key; support key rotation by version; clear plaintext buffers after use.
-- 4. Never decrypt in browser, model context, app logs, telemetry, decision/audit rows or reports.
-- 5. Provider OAuth callbacks and credential lifecycle are out of D3 Bundle 1 scope.
