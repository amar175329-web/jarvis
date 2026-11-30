import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/handler.ts';

const OWNER_ID = '123e4567-e89b-42d3-a456-426614174000';
const ACCESS_TOKEN = 'owner-access-token-for-tests-1234567890';
const ENV = { SUPABASE_URL: 'https://supabase.test', SUPABASE_ANON_KEY: 'public-anon-test-key', OWNER_EMAIL: 'owner@example.test' };

function response(data, status = 200) { return new Response(data === null ? null : JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } }); }
function fakeFetch({ kill = false, powerLevel = 2 } = {}) {
  const calls = [];
  const fetcher = async (input, init = {}) => {
    const url = new URL(String(input));
    const headers = new Headers(init.headers);
    calls.push({ url, method: init.method ?? 'GET', headers, body: init.body ? JSON.parse(String(init.body)) : null });
    if (url.pathname === '/auth/v1/user') return response({ id: OWNER_ID, email: 'owner@example.test' });
    assert.equal(headers.get('apikey'), ENV.SUPABASE_ANON_KEY);
    assert.equal(headers.get('authorization'), `Bearer ${ACCESS_TOKEN}`);
    assert.equal(headers.has('x-service-role'), false);
    if (url.pathname === '/rest/v1/powers') return response([{ id: 'connector.add', name: 'Connector add', owner_squad: 'S11', autonomy_default: 0, autonomy_current: powerLevel, max_level: 2, needs_confirm: true, reversible: true, tags: ['personal'] }]);
    if (url.pathname === '/rest/v1/decisions' && init.method === 'POST') return response([{ id: '223e4567-e89b-42d3-a456-426614174000' }]);
    if (url.pathname === '/rest/v1/decisions' && init.method === 'PATCH') return response(null, 204);
    if (url.pathname === '/rest/v1/system_state') return response([{ kill, epoch: 1, changed_at: '2026-11-26T00:00:00Z' }]);
    if (url.pathname === '/rest/v1/library_items' && init.method === 'POST') return response([{ id: '323e4567-e89b-42d3-a456-426614174000', ...JSON.parse(String(init.body)), installed_at: '2026-11-26T00:00:00Z' }]);
    return response([], 200);
  };
  return { fetcher, calls };
}
function request(body) {
  return new Request('https://jarvis.test/api/tasks/connectors.add', { method: 'POST', headers: { authorization: `Bearer ${ACCESS_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

test('connector config write is owner-authenticated, anon-key only, and audit precedes kill read then mutation', async () => {
  const { fetcher, calls } = fakeFetch({ kill: false, powerLevel: 2 });
  const result = await handle('connectors.add', request({ key: 'my-mcp', name: 'My MCP', provider: 'custom-mcp-api', transport: 'mcp-streamable-http', endpoint: 'https://mcp.example.com/server', permissions: ['read'], confirmed: true }), { env: ENV, fetch: fetcher });
  assert.equal(result.status, 200);
  const decisionIndex = calls.findIndex((call) => call.url.pathname === '/rest/v1/decisions' && call.method === 'POST');
  const killIndex = calls.findIndex((call) => call.url.pathname === '/rest/v1/system_state');
  const mutationIndex = calls.findIndex((call) => call.url.pathname === '/rest/v1/library_items' && call.method === 'POST');
  assert.ok(decisionIndex >= 0 && decisionIndex < killIndex && killIndex < mutationIndex);
  assert.ok(calls.every((call) => !String(call.headers.get('authorization')).includes(['service', 'role'].join('_'))));
});

test('connector write is denied while kill switch is ON and no registry mutation happens', async () => {
  const { fetcher, calls } = fakeFetch({ kill: true, powerLevel: 2 });
  const result = await handle('connectors.add', request({ key: 'my-mcp', name: 'My MCP', provider: 'custom-mcp-api', transport: 'rest', endpoint: 'https://mcp.example.com', permissions: ['read'], confirmed: true }), { env: ENV, fetch: fetcher });
  assert.equal(result.status, 403);
  assert.equal(calls.some((call) => call.url.pathname === '/rest/v1/library_items' && call.method === 'POST'), false);
});

test('connector handler rejects secret-bearing fields before any database request', async () => {
  const { fetcher, calls } = fakeFetch({ kill: false, powerLevel: 2 });
  const result = await handle('connectors.add', request({ key: 'my-mcp', name: 'My MCP', provider: 'custom-mcp-api', transport: 'rest', endpoint: 'https://mcp.example.com', permissions: ['read'], api_key: 'do-not-accept', confirmed: true }), { env: ENV, fetch: fetcher });
  assert.equal(result.status, 400);
  assert.equal(calls.some((call) => call.url.pathname.startsWith('/rest/v1/')), false);
  assert.equal((await result.text()).includes('do-not-accept'), false);
});

test('L0/L1 power seed is blocked even when kill switch is OFF', async () => {
  const { fetcher, calls } = fakeFetch({ kill: false, powerLevel: 0 });
  const result = await handle('connectors.add', request({ key: 'my-mcp', name: 'My MCP', provider: 'custom-mcp-api', transport: 'rest', endpoint: 'https://mcp.example.com', permissions: ['read'], confirmed: true }), { env: ENV, fetch: fetcher });
  assert.equal(result.status, 403);
  assert.equal(calls.some((call) => call.url.pathname === '/rest/v1/library_items' && call.method === 'POST'), false);
});
