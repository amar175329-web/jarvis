import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const sql = readFileSync(resolve(import.meta.dirname, '../proposals/0090_d3_connector_vault_PROPOSAL.sql'), 'utf8').toLowerCase();

test('0090 D3 migration is additive and proposal-only', () => {
  assert.match(sql, /proposal only/);
  assert.match(sql, /create table if not exists public\.connector_credentials/);
  assert.match(sql, /create table if not exists public\.api_key_vault/);
  assert.doesNotMatch(sql, /alter table public\.(tasks|reminders|library_items)\s+(drop|rename)/);
});

test('both credential tables enable and force RLS with owner auth.uid policies', () => {
  for (const table of ['connector_credentials', 'api_key_vault']) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
    assert.match(sql, new RegExp(`alter table public\\.${table} force row level security`));
    assert.match(sql, new RegExp(`create policy owner_all on public\\.${table}[\\s\\S]*?owner_id = auth\\.uid\\(\\)`));
  }
});

test('anon receives no grant and no plaintext secret column is proposed', () => {
  assert.match(sql, /revoke all on table public\.connector_credentials from public, anon/);
  assert.match(sql, /revoke all on table public\.api_key_vault from public, anon/);
  assert.match(sql, /grant select, insert, update, delete on table public\.connector_credentials to authenticated/);
  assert.match(sql, /grant select, insert, update, delete on table public\.api_key_vault to authenticated/);
  assert.match(sql, /secret_ciphertext bytea not null/);
  assert.doesNotMatch(sql, /\b(access_token|refresh_token|api_key)\s+text\b/);
  assert.doesNotMatch(sql, new RegExp(['service', 'role'].join('_')));
});
