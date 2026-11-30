import test from 'node:test';
import assert from 'node:assert/strict';
import { safeVaultRecord, VAULT_PUBLIC_COLUMNS, VAULT_FORBIDDEN_FIELDS } from '../src/safe-fields.mjs';

test('vault projection returns only safe metadata fields', () => {
  const result = safeVaultRecord({ id: 'id-1', provider: 'gmail', label: 'Work email', fingerprint: 'sha256:1234', status: 'active', created_at: '2026-11-01T00:00:00Z', ciphertext: 'NEVER_RETURN', nonce: 'x', api_key: 'SECRET' });
  assert.deepEqual(Object.keys(result).sort(), ['created_at', 'expires_at', 'fingerprint', 'id', 'label', 'provider', 'status'].sort());
  assert.equal(JSON.stringify(result).includes('NEVER_RETURN'), false);
  assert.equal(JSON.stringify(result).includes('SECRET'), false);
  assert.equal(VAULT_PUBLIC_COLUMNS.includes('ciphertext'), false);
  assert.ok(VAULT_FORBIDDEN_FIELDS.includes('access_token'));
});

test('revocation state is visible without exposing credential content', () => {
  assert.equal(safeVaultRecord({ id: 'x', revoked_at: '2026-11-01T00:00:00Z' }).status, 'revoked');
  assert.equal(safeVaultRecord(null), null);
});
