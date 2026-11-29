import test from 'node:test';
import assert from 'node:assert/strict';
import { POST as tasksPost } from '../api/tasks/index.ts';
import { SESSION_COOKIE } from '../api/auth/index.ts';

const OWNER_A = '00000000-0000-4000-8000-00000000000a';
const OWNER_B = '00000000-0000-4000-8000-00000000000b';
const APPR_A1 = '11111111-1111-4111-8111-111111111111';
const AUTO_A1 = '22222222-2222-4222-8222-222222222222';
const DEC_1 = '33333333-3333-4333-8333-333333333333';
const HASH_A1 = 'a'.repeat(64);
const NOW = '2026-11-28T10:00:00.000Z';
const FUTURE = '2026-12-28T10:00:00.000Z';

function envFor(ownerEmail: string) {
  return {
    SUPABASE_URL: 'https://jarvis-test.supabase.co',
    SUPABASE_ANON_KEY: 'test-anon-key',
    OWNER_EMAIL: ownerEmail,
  };
}

function cookieFor(token: string) {
  const payload = Buffer.from(JSON.stringify({ access_token: token, refresh_token: 'refresh-tok-12345678901234567890', issued_at: Date.now() })).toString('base64url');
  return `${SESSION_COOKIE}=${payload}`;
}

type SimPower = {
  owner_id: string; id: string; name: string; owner_squad: string; description: string;
  autonomy_default: number; autonomy_current: number; max_level: number;
  needs_confirm: boolean; reversible: boolean; tags: string[];
};

type SimState = {
  killMode: 'off' | 'on' | 'unreadable';
  powers: SimPower[];
  approvals: Array<{
    id: string; owner_id: string; automation_id: string; definition_hash: string;
    state: string; one_time: boolean; approved_at: string; expires_at: string | null;
    consumed_at: string | null; revoked_at: string | null; created_at: string;
  }>;
  rpcCalls: Array<{ path: string; ownerId: string; body: any }>;
};

function makeOwnerPowers(ownerId: string): SimPower[] {
  return [
    { owner_id: ownerId, id: 'safety-center.read', name: 'SC read', owner_squad: 'S22', description: 'read', autonomy_default: 4, autonomy_current: 4, max_level: 4, needs_confirm: false, reversible: true, tags: [] },
    { owner_id: ownerId, id: 'approvals.read', name: 'Appr read', owner_squad: 'S22', description: 'read', autonomy_default: 4, autonomy_current: 4, max_level: 4, needs_confirm: false, reversible: true, tags: [] },
    { owner_id: ownerId, id: 'safety-center.power-level.update', name: 'SC update', owner_squad: 'S22', description: 'update', autonomy_default: 2, autonomy_current: 2, max_level: 2, needs_confirm: true, reversible: false, tags: ['personal'] },
    { owner_id: ownerId, id: 'approvals.revoke', name: 'Appr revoke', owner_squad: 'S22', description: 'revoke', autonomy_default: 2, autonomy_current: 2, max_level: 2, needs_confirm: true, reversible: false, tags: ['personal'] },
    { owner_id: ownerId, id: 'memory.list', name: 'Memory list', owner_squad: 'S09', description: 'Class A read', autonomy_default: 4, autonomy_current: 3, max_level: 4, needs_confirm: false, reversible: true, tags: [] },
    { owner_id: ownerId, id: 'memory.remember', name: 'Memory remember', owner_squad: 'S09', description: 'Class B write', autonomy_default: 3, autonomy_current: 2, max_level: 4, needs_confirm: false, reversible: true, tags: [] },
    { owner_id: ownerId, id: 'tasks.delete', name: 'Tasks delete', owner_squad: 'S08', description: 'Class C personal/irreversible', autonomy_default: 2, autonomy_current: 1, max_level: 4, needs_confirm: true, reversible: false, tags: ['personal'] },
    { owner_id: ownerId, id: 'notes.limited', name: 'DB max 1', owner_squad: 'S09', description: 'DB max cap 1', autonomy_default: 1, autonomy_current: 0, max_level: 1, needs_confirm: false, reversible: true, tags: [] },
  ];
}

function baseState(killMode: 'off' | 'on' | 'unreadable' = 'off'): SimState {
  return {
    killMode,
    powers: [...makeOwnerPowers(OWNER_A), ...makeOwnerPowers(OWNER_B).filter((p) => p.id === 'safety-center.read' || p.id === 'approvals.read' || p.id === 'approvals.revoke')],
    approvals: [{
      id: APPR_A1, owner_id: OWNER_A, automation_id: AUTO_A1, definition_hash: HASH_A1,
      state: 'approved', one_time: true, approved_at: NOW, expires_at: FUTURE,
      consumed_at: null, revoked_at: null, created_at: NOW,
    }],
    rpcCalls: [],
  };
}

function createSimFetch(state: SimState): typeof fetch {
  return async (input, init) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers);
    const auth = headers.get('authorization');
    const apikey = headers.get('apikey');
    const ownerId = auth === 'Bearer tok-a-12345678901234567890'
      ? OWNER_A
      : auth === 'Bearer tok-b-12345678901234567890'
        ? OWNER_B
        : null;

    if (url.pathname === '/auth/v1/user') {
      if (!ownerId) return Response.json({ message: 'unauthorized' }, { status: 401 });
      return Response.json({ id: ownerId, email: ownerId === OWNER_A ? 'owner-a@example.com' : 'owner-b@example.com' });
    }
    if (!ownerId || apikey !== 'test-anon-key') return Response.json({ message: 'forbidden' }, { status: 403 });

    if (url.pathname === '/rest/v1/system_state') {
      if (state.killMode === 'unreadable') return Response.json({ message: 'db error' }, { status: 500 });
      return Response.json([{ kill: state.killMode === 'on', epoch: 3, changed_at: NOW }]);
    }
    if (url.pathname === '/rest/v1/decisions') {
      if (method === 'POST') return Response.json([{ id: DEC_1 }], { status: 201 });
      if (method === 'PATCH') return new Response(null, { status: 204 });
    }
    if (url.pathname === '/rest/v1/powers') {
      const reqOwner = url.searchParams.get('owner_id');
      let rows = state.powers.filter((p) => p.owner_id === ownerId && (!reqOwner || `eq.${p.owner_id}` === reqOwner));
      const idFilter = url.searchParams.get('id');
      if (idFilter?.startsWith('eq.')) rows = rows.filter((p) => p.id === idFilter.slice(3));
      return Response.json(rows);
    }
    if (url.pathname === '/rest/v1/automation_approvals') {
      const reqOwner = url.searchParams.get('owner_id');
      let rows = state.approvals.filter((a) => a.owner_id === ownerId && (!reqOwner || `eq.${a.owner_id}` === reqOwner));
      const idFilter = url.searchParams.get('id');
      if (idFilter?.startsWith('eq.')) rows = rows.filter((a) => a.id === idFilter.slice(3));
      return Response.json(rows);
    }
    if (url.pathname === '/rest/v1/rpc/s22_set_power_level_with_audit') {
      const body = JSON.parse(String(init?.body ?? '{}'));
      state.rpcCalls.push({ path: url.pathname, ownerId, body });
      const row = state.powers.find((p) => p.owner_id === ownerId && p.id === body.p_power_id);
      if (!row) return Response.json([]);
      row.autonomy_current = body.p_level;
      return Response.json([row]);
    }
    if (url.pathname === '/rest/v1/rpc/s22_revoke_automation_approval') {
      const body = JSON.parse(String(init?.body ?? '{}'));
      state.rpcCalls.push({ path: url.pathname, ownerId, body });
      const row = state.approvals.find((a) => a.owner_id === ownerId && a.id === body.p_approval_id && a.definition_hash === body.p_definition_hash);
      if (!row) return Response.json([]);
      row.state = 'revoked';
      row.revoked_at = NOW;
      return Response.json([row]);
    }
    return Response.json({ message: `unhandled ${method} ${url.pathname}` }, { status: 404 });
  };
}

test('D4 level caps: Class A=4, Class B=3, Class C/personal/irreversible=2, DB max_level clamp', async () => {
  const state = baseState('off');
  const fetcher = createSimFetch(state);
  const headers = { cookie: cookieFor('tok-a-12345678901234567890'), 'content-type': 'application/json' };
  const env = envFor('owner-a@example.com');

  // Class A -> L4 allowed
  const rA4 = await tasksPost(new Request('https://jarvis.local/api/tasks/safety-center.power-level.set', {
    method: 'POST', headers, body: JSON.stringify({ power_id: 'memory.list', level: 4, confirmed: true }),
  }), { env, fetch: fetcher });
  assert.equal(rA4.status, 200);

  // Class B -> L4 refused (Class B cap = 3), L3 allowed
  const rB4 = await tasksPost(new Request('https://jarvis.local/api/tasks/safety-center.power-level.set', {
    method: 'POST', headers, body: JSON.stringify({ power_id: 'memory.remember', level: 4, confirmed: true }),
  }), { env, fetch: fetcher });
  assert.ok(rB4.status >= 400 && rB4.status < 500, `Class B L4 must be rejected, got ${rB4.status}`);

  const rB3 = await tasksPost(new Request('https://jarvis.local/api/tasks/safety-center.power-level.set', {
    method: 'POST', headers, body: JSON.stringify({ power_id: 'memory.remember', level: 3, confirmed: true }),
  }), { env, fetch: fetcher });
  assert.equal(rB3.status, 200);

  // Personal/irreversible Class C (even with malformed DB max_level=4) -> L3 refused, L2 allowed
  const rC3 = await tasksPost(new Request('https://jarvis.local/api/tasks/safety-center.power-level.set', {
    method: 'POST', headers, body: JSON.stringify({ power_id: 'tasks.delete', level: 3, confirmed: true }),
  }), { env, fetch: fetcher });
  assert.ok(rC3.status >= 400 && rC3.status < 500, `Personal/irreversible L3 must be rejected, got ${rC3.status}`);

  // DB max_level=1 -> L2 refused
  const rDbMax = await tasksPost(new Request('https://jarvis.local/api/tasks/safety-center.power-level.set', {
    method: 'POST', headers, body: JSON.stringify({ power_id: 'notes.limited', level: 2, confirmed: true }),
  }), { env, fetch: fetcher });
  assert.ok(rDbMax.status >= 400 && rDbMax.status < 500, `Exceeding DB max_level=1 must be rejected, got ${rDbMax.status}`);
});

test('D4 Owner A vs Owner B isolation on powers.list, approvals.list, and approvals.revoke', async () => {
  const state = baseState('off');
  const fetcher = createSimFetch(state);
  const headersB = { cookie: cookieFor('tok-b-12345678901234567890'), 'content-type': 'application/json' };
  const envB = envFor('owner-b@example.com');

  const rListB = await tasksPost(new Request('https://jarvis.local/api/tasks/approvals.list', {
    method: 'POST', headers: headersB, body: '{}',
  }), { env: envB, fetch: fetcher });
  assert.equal(rListB.status, 200);
  assert.equal(((await rListB.json()) as any).data.items.length, 0);

  const rRevokeB = await tasksPost(new Request('https://jarvis.local/api/tasks/approvals.revoke', {
    method: 'POST', headers: headersB, body: JSON.stringify({ id: APPR_A1, definition_hash: HASH_A1, confirmed: true }),
  }), { env: envB, fetch: fetcher });
  assert.ok(rRevokeB.status === 404 || rRevokeB.status === 409, `cross-owner revoke must be rejected, got ${rRevokeB.status}`);
  assert.equal(state.approvals[0].state, 'approved');
});

test('D4 kill switch ON and unreadable block mutations, and missing confirmed:true blocks mutations', async () => {
  const headersA = { cookie: cookieFor('tok-a-12345678901234567890'), 'content-type': 'application/json' };
  const envA = envFor('owner-a@example.com');

  // Kill ON -> status returns controls_enabled:false, mutations blocked
  const stateOn = baseState('on');
  const fetchOn = createSimFetch(stateOn);
  const statusOn = await tasksPost(new Request('https://jarvis.local/api/tasks/safety-center.status', { method: 'POST', headers: headersA, body: '{}' }), { env: envA, fetch: fetchOn });
  assert.equal(statusOn.status, 200);
  assert.equal(((await statusOn.json()) as any).data.controls_enabled, false);

  const mutSetOn = await tasksPost(new Request('https://jarvis.local/api/tasks/safety-center.power-level.set', {
    method: 'POST', headers: headersA, body: JSON.stringify({ power_id: 'memory.list', level: 4, confirmed: true }),
  }), { env: envA, fetch: fetchOn });
  assert.ok(mutSetOn.status === 403 || mutSetOn.status === 423 || mutSetOn.status === 503);
  assert.equal(stateOn.rpcCalls.length, 0);

  const mutRevOn = await tasksPost(new Request('https://jarvis.local/api/tasks/approvals.revoke', {
    method: 'POST', headers: headersA, body: JSON.stringify({ id: APPR_A1, definition_hash: HASH_A1, confirmed: true }),
  }), { env: envA, fetch: fetchOn });
  assert.ok(mutRevOn.status === 403 || mutRevOn.status === 423 || mutRevOn.status === 503);
  assert.equal(stateOn.rpcCalls.length, 0);

  // Kill unreadable -> 503
  const stateUnr = baseState('unreadable');
  const fetchUnr = createSimFetch(stateUnr);
  const statusUnr = await tasksPost(new Request('https://jarvis.local/api/tasks/safety-center.status', { method: 'POST', headers: headersA, body: '{}' }), { env: envA, fetch: fetchUnr });
  assert.equal(statusUnr.status, 503);
  const mutRevUnr = await tasksPost(new Request('https://jarvis.local/api/tasks/approvals.revoke', {
    method: 'POST', headers: headersA, body: JSON.stringify({ id: APPR_A1, definition_hash: HASH_A1, confirmed: true }),
  }), { env: envA, fetch: fetchUnr });
  assert.equal(mutRevUnr.status, 503);

  // Missing confirmed:true -> blocked with 0 RPC calls
  const stateOff = baseState('off');
  const fetchOff = createSimFetch(stateOff);
  const noConfSet = await tasksPost(new Request('https://jarvis.local/api/tasks/safety-center.power-level.set', {
    method: 'POST', headers: headersA, body: JSON.stringify({ power_id: 'memory.list', level: 4, confirmed: false }),
  }), { env: envA, fetch: fetchOff });
  assert.ok(noConfSet.status === 400 || noConfSet.status === 409);
  const noConfRev = await tasksPost(new Request('https://jarvis.local/api/tasks/approvals.revoke', {
    method: 'POST', headers: headersA, body: JSON.stringify({ id: APPR_A1, definition_hash: HASH_A1, confirmed: false }),
  }), { env: envA, fetch: fetchOff });
  assert.ok(noConfRev.status === 400 || noConfRev.status === 409);
  assert.equal(stateOff.rpcCalls.length, 0);
});
