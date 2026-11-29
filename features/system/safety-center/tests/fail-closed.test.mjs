import test from 'node:test';
import assert from 'node:assert/strict';
import { handle as safetyHandle } from '../src/handler.ts';
import { handle as approvalsHandle } from '../../../../command-center/approvals/src/handler.ts';

const ownerId = '11111111-1111-4111-8111-111111111111';
const readPower = {
  id: 'safety-center.read', name: 'Safety Center read', owner_squad: 'S22',
  autonomy_default: 4, autonomy_current: 4, max_level: 4, needs_confirm: false,
  reversible: true, tags: [],
};
const approvalsPower = {
  id: 'approvals.read', name: 'Approvals read', owner_squad: 'S22',
  autonomy_default: 4, autonomy_current: 4, max_level: 4, needs_confirm: false,
  reversible: true, tags: [],
};

function context({ kill = true, unreadable = false, extraPowers = [], approvalRows = [] } = {}) {
  const calls = [];
  let killRead = 0;
  const fetcher = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    calls.push({ path: url.pathname, method, query: url.searchParams, body: init.body ? JSON.parse(String(init.body)) : null, headers: new Headers(init.headers) });
    if (url.pathname.endsWith('/rest/v1/powers')) {
      const id = url.searchParams.get('id')?.replace(/^eq\./, '');
      const rows = [readPower, approvalsPower, ...extraPowers].filter((item) => !id || item.id === id);
      return Response.json(rows);
    }
    if (url.pathname.endsWith('/rest/v1/system_state')) {
      if (unreadable) return new Response('not available', { status: 503 });
      const currentKill = Array.isArray(kill) ? kill[Math.min(killRead++, kill.length - 1)] : kill;
      return Response.json([{ kill: currentKill, epoch: 9 + killRead, changed_at: '2026-11-27T10:00:00.000Z' }]);
    }
    if (url.pathname.endsWith('/rest/v1/decisions')) {
      if (method === 'POST') return Response.json([{ id: '22222222-2222-4222-8222-222222222222' }]);
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith('/rest/v1/automation_approvals')) return Response.json(approvalRows);
    if (url.pathname.endsWith('/rest/v1/rpc/s22_revoke_automation_approval')) {
      const body = init.body ? JSON.parse(String(init.body)) : {};
      return Response.json([{
        id: body.p_approval_id, automation_id: '44444444-4444-4444-8444-444444444444',
        definition_hash: body.p_definition_hash, state: 'revoked', one_time: true,
        approved_at: '2026-11-27T10:00:00.000Z', expires_at: null, consumed_at: null,
        revoked_at: '2026-11-27T10:05:00.000Z', created_at: '2026-11-27T10:00:00.000Z',
      }]);
    }
    if (url.pathname.endsWith('/rest/v1/rpc/s22_set_power_level_with_audit')) {
      const body = init.body ? JSON.parse(String(init.body)) : {};
      return Response.json([{
        id: body.p_power_id, name: body.p_power_id, owner_squad: 'S08',
        autonomy_current: body.p_level, max_level: 3, needs_confirm: false,
        reversible: true, tags: [],
      }]);
    }
    return Response.json([]);
  };
  return {
    calls,
    value: {
      env: { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'public-anon-test-key' },
      fetch: fetcher,
      resolveOwner: async () => ({ ok: true, user: { id: ownerId }, accessToken: 'owner-bearer-test' }),
    },
  };
}

function post(action, body = {}) {
  return new Request(`https://jarvis.local/api/tasks/${action}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
}

test('Safety Center reports kill ON while keeping controls disabled', async () => {
  const mock = context({ kill: true });
  const response = await safetyHandle('safety-center.status', post('safety-center.status'), mock.value);
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.data.kill.state, 'on');
  assert.equal(payload.data.controls_enabled, false);
});

test('Safety Center fails closed when kill switch is unreadable', async () => {
  const mock = context({ unreadable: true });
  const response = await safetyHandle('safety-center.status', post('safety-center.status'), mock.value);
  const payload = await response.json();
  assert.equal(response.status, 503);
  assert.equal(payload.error.code, 'safety_unavailable');
});

test('Safety Center does not write intent or call mutation RPC while kill is ON', async () => {
  const mock = context({ kill: true, extraPowers: [{
    id: 'tasks.create', name: 'Create task', owner_squad: 'S08',
    autonomy_default: 2, autonomy_current: 2, max_level: 2, needs_confirm: true,
    reversible: true, tags: [],
  }] });
  const response = await safetyHandle('safety-center.power-level.set', post('safety-center.power-level.set', {
    power_id: 'tasks.create', level: 2, confirmed: true,
  }), mock.value);
  assert.equal(response.status, 423);
  assert.equal(mock.calls.some((call) => call.path.endsWith('/rest/v1/decisions')), false);
  assert.equal(mock.calls.some((call) => call.path.includes('/rpc/s22_set_power_level_with_audit')), false);
});

test('Approvals list remains read-only with controls disabled when kill is ON', async () => {
  const mock = context({ kill: true });
  const response = await approvalsHandle('approvals.list', post('approvals.list'), mock.value);
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.data.kill.state, 'on');
  assert.equal(payload.data.controls_enabled, false);
});

test('Approvals revoke cannot write an intent while kill is ON', async () => {
  const mock = context({ kill: true });
  const response = await approvalsHandle('approvals.revoke', post('approvals.revoke', {
    id: '33333333-3333-4333-8333-333333333333', definition_hash: 'a'.repeat(64), confirmed: true,
  }), mock.value);
  assert.equal(response.status, 423);
  assert.equal(mock.calls.some((call) => call.path.endsWith('/rest/v1/decisions')), false);
  assert.equal(mock.calls.some((call) => call.path.includes('/rpc/s22_revoke_automation_approval')), false);
});


test('Approvals pagination uses owner-scoped created_at/id keyset cursor', async () => {
  const approvalRows = [
    { id: '55555555-5555-4555-8555-555555555555', automation_id: '44444444-4444-4444-8444-444444444444', definition_hash: 'a'.repeat(64), state: 'approved', one_time: true, approved_at: '2026-11-27T10:00:00.000Z', expires_at: null, consumed_at: null, revoked_at: null, created_at: '2026-11-27T10:00:00.000Z' },
    { id: '66666666-6666-4666-8666-666666666666', automation_id: '44444444-4444-4444-8444-444444444444', definition_hash: 'b'.repeat(64), state: 'approved', one_time: true, approved_at: '2026-11-27T09:00:00.000Z', expires_at: null, consumed_at: null, revoked_at: null, created_at: '2026-11-27T09:00:00.000Z' },
  ];
  const mock = context({ kill: false, approvalRows });
  const first = await approvalsHandle('approvals.list', post('approvals.list', { limit: 1 }), mock.value);
  const payload = await first.json();
  assert.equal(first.status, 200);
  assert.equal(payload.data.items.length, 1);
  assert.deepEqual(payload.data.next_cursor, { created_at: approvalRows[0].created_at, id: approvalRows[0].id });
  const listCall = mock.calls.find((call) => call.path.endsWith('/rest/v1/automation_approvals'));
  assert.equal(listCall.query.get('owner_id'), `eq.${ownerId}`);
  assert.equal(listCall.query.get('order'), 'created_at.desc,id.desc');

  await approvalsHandle('approvals.list', post('approvals.list', { limit: 1, before: payload.data.next_cursor }), mock.value);
  const listCalls = mock.calls.filter((call) => call.path.endsWith('/rest/v1/automation_approvals'));
  assert.match(listCalls[1].query.get('or'), /created_at\.lt\./);
  assert.match(listCalls[1].query.get('or'), /id\.lt\./);
  assert.equal(listCalls[1].headers.get('apikey'), 'public-anon-test-key');
  assert.equal(listCalls[1].headers.get('authorization'), 'Bearer owner-bearer-test');
});

test('Approvals revoke passes the exact hash to the owner-invoker RPC after confirmation', async () => {
  const approvalId = '77777777-7777-4777-8777-777777777777';
  const hash = 'c'.repeat(64);
  const mock = context({ kill: false, extraPowers: [{
    id: 'approvals.revoke', name: 'Revoke approval', owner_squad: 'S22',
    autonomy_default: 2, autonomy_current: 2, max_level: 2, needs_confirm: true,
    reversible: false, tags: ['personal'],
  }] });
  const response = await approvalsHandle('approvals.revoke', post('approvals.revoke', {
    id: approvalId, definition_hash: hash, confirmed: true,
  }), mock.value);
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.data.approval.state, 'revoked');
  const rpc = mock.calls.find((call) => call.path.endsWith('/rest/v1/rpc/s22_revoke_automation_approval'));
  assert.equal(rpc.body.p_approval_id, approvalId);
  assert.equal(rpc.body.p_definition_hash, hash);
  assert.equal(rpc.headers.get('apikey'), 'public-anon-test-key');
  assert.equal(rpc.headers.get('authorization'), 'Bearer owner-bearer-test');
});

test('Approvals revoke requires an explicit confirmed action', async () => {
  const mock = context({ kill: false });
  const response = await approvalsHandle('approvals.revoke', post('approvals.revoke', {
    id: '77777777-7777-4777-8777-777777777777', definition_hash: 'd'.repeat(64), confirmed: false,
  }), mock.value);
  assert.equal(response.status, 400);
  assert.equal(mock.calls.some((call) => call.path.endsWith('/rest/v1/decisions')), false);
  assert.equal(mock.calls.some((call) => call.path.includes('/rpc/s22_revoke_automation_approval')), false);
});


test('Safety Center powers list uses id keyset pagination', async () => {
  const mock = context({ kill: false, extraPowers: [{
    id: 'tasks.create', name: 'Create task', owner_squad: 'S08',
    autonomy_default: 2, autonomy_current: 2, max_level: 3, needs_confirm: true,
    reversible: true, tags: [],
  }] });
  const first = await safetyHandle('safety-center.powers.list', post('safety-center.powers.list', { limit: 1 }), mock.value);
  const payload = await first.json();
  assert.equal(first.status, 200);
  assert.equal(payload.data.items.length, 1);
  assert.equal(payload.data.next_cursor, 'safety-center.read');
  await safetyHandle('safety-center.powers.list', post('safety-center.powers.list', { limit: 1, after: payload.data.next_cursor }), mock.value);
  const listCalls = mock.calls.filter((call) => call.path.endsWith('/rest/v1/powers') && call.query.get('order') === 'id.asc');
  assert.equal(listCalls[1].query.get('id'), 'gt.safety-center.read');
  assert.equal(listCalls[1].query.get('owner_id'), `eq.${ownerId}`);
});

test('Power level mutation succeeds only after intent and a fresh OFF kill read', async () => {
  const mock = context({ kill: false, extraPowers: [
    {
      id: 'tasks.create', name: 'Create task', owner_squad: 'S08',
      autonomy_default: 2, autonomy_current: 2, max_level: 3, needs_confirm: true,
      reversible: true, tags: [],
    },
    {
      id: 'safety-center.power-level.update', name: 'Update power level', owner_squad: 'S22',
      autonomy_default: 2, autonomy_current: 2, max_level: 2, needs_confirm: true,
      reversible: false, tags: ['personal'],
    },
  ] });
  const response = await safetyHandle('safety-center.power-level.set', post('safety-center.power-level.set', {
    power_id: 'tasks.create', level: 3, confirmed: true,
  }), mock.value);
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.data.power.autonomy_current, 3);
  const decisionIndex = mock.calls.findIndex((call) => call.path.endsWith('/rest/v1/decisions') && call.method === 'POST');
  const rpcIndex = mock.calls.findIndex((call) => call.path.endsWith('/rest/v1/rpc/s22_set_power_level_with_audit'));
  assert.ok(decisionIndex >= 0 && rpcIndex > decisionIndex);
  const killReads = mock.calls.filter((call) => call.path.endsWith('/rest/v1/system_state'));
  assert.equal(killReads.length, 2);
});

test('Safety Center rechecks kill after the intent row; a late ON denies the mutation', async () => {
  const mock = context({ kill: [false, true], extraPowers: [
    {
      id: 'tasks.create', name: 'Create task', owner_squad: 'S08',
      autonomy_default: 2, autonomy_current: 2, max_level: 3, needs_confirm: true,
      reversible: true, tags: [],
    },
    {
      id: 'safety-center.power-level.update', name: 'Update power level', owner_squad: 'S22',
      autonomy_default: 2, autonomy_current: 2, max_level: 2, needs_confirm: true,
      reversible: false, tags: ['personal'],
    },
  ] });
  const response = await safetyHandle('safety-center.power-level.set', post('safety-center.power-level.set', {
    power_id: 'tasks.create', level: 3, confirmed: true,
  }), mock.value);
  assert.equal(response.status, 423);
  const decisionIndex = mock.calls.findIndex((call) => call.path.endsWith('/rest/v1/decisions') && call.method === 'POST');
  assert.ok(decisionIndex >= 0);
  assert.equal(mock.calls.some((call) => call.path.endsWith('/rest/v1/rpc/s22_set_power_level_with_audit')), false);
});
