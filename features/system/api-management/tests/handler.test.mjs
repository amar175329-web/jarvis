import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/handler.ts';

const OWNER_ID = '123e4567-e89b-42d3-a456-426614174000';
const ACCESS_TOKEN = 'owner-access-token-for-tests-1234567890';
const ENV = { SUPABASE_URL: 'https://supabase.test', SUPABASE_ANON_KEY: 'public-anon-test-key', OWNER_EMAIL: 'owner@example.test' };

test('API Management list returns safe metadata only and never ciphertext', async () => {
  const fetcher = async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.pathname === '/auth/v1/user') return Response.json({ id: OWNER_ID, email: 'owner@example.test' });
    assert.equal(new Headers(init.headers).get('apikey'), ENV.SUPABASE_ANON_KEY);
    assert.equal(new Headers(init.headers).get('authorization'), `Bearer ${ACCESS_TOKEN}`);
    return Response.json([{ id: '423e4567-e89b-42d3-a456-426614174000', provider: 'gmail', label: 'Work email', fingerprint: 'sha256:abcd1234', status: 'active', created_at: '2026-11-01T00:00:00Z', ciphertext: 'hidden-ciphertext', nonce: 'hidden-nonce', api_key: 'hidden-api-key' }]);
  };
  const request = new Request('https://jarvis.test/api/tasks/api-keys.list', { method: 'POST', headers: { authorization: `Bearer ${ACCESS_TOKEN}`, 'content-type': 'application/json' }, body: '{}' });
  const result = await handle('api-keys.list', request, { env: ENV, fetch: fetcher });
  assert.equal(result.status, 200);
  const content = await result.text();
  assert.equal(content.includes('hidden-ciphertext'), false);
  assert.equal(content.includes('hidden-nonce'), false);
  assert.equal(content.includes('hidden-api-key'), false);
});

test('API Management revoke rejects any credential value in the browser payload', async () => {
  let databaseCalls = 0;
  const fetcher = async (input) => {
    const url = new URL(String(input));
    if (url.pathname === '/auth/v1/user') return Response.json({ id: OWNER_ID, email: 'owner@example.test' });
    databaseCalls++;
    return Response.json([]);
  };
  const request = new Request('https://jarvis.test/api/tasks/api-keys.revoke', { method: 'POST', headers: { authorization: `Bearer ${ACCESS_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ id: '423e4567-e89b-42d3-a456-426614174000', api_key: 'should-not-enter', confirmed: true }) });
  const result = await handle('api-keys.revoke', request, { env: ENV, fetch: fetcher });
  assert.equal(result.status, 400);
  assert.equal(databaseCalls, 0);
  assert.equal((await result.text()).includes('should-not-enter'), false);
});
