import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyPower, canSetPowerLevel } from '../src/policy.ts';

const power = (overrides = {}) => ({
  id: 'calendar.read-items', name: 'Read calendar', reversible: true, tags: [], max_level: 4, ...overrides,
});

test('Class A read powers cap at the lower of L4 and database max', () => {
  assert.deepEqual(classifyPower(power()), {
    power_class: 'A', class_max_level: 4, max_level: 4, personal_or_irreversible: false,
  });
  assert.equal(classifyPower(power({ max_level: 2 })).max_level, 2);
});

test('Class B reversible changes cap at L3', () => {
  const result = classifyPower(power({ id: 'calendar.update-colour' }));
  assert.equal(result.power_class, 'B');
  assert.equal(result.max_level, 3);
});

test('Class C export, personal and irreversible powers never exceed L2', () => {
  const exportPower = classifyPower(power({ id: 'memory.export-data' }));
  const personal = classifyPower(power({ tags: ['personal'], max_level: 4 }));
  const irreversible = classifyPower(power({ id: 'files.purge', reversible: false, max_level: 4 }));
  assert.equal(exportPower.power_class, 'C');
  assert.equal(exportPower.max_level, 2);
  assert.equal(personal.power_class, 'C');
  assert.equal(personal.max_level, 2);
  assert.equal(personal.personal_or_irreversible, true);
  assert.equal(irreversible.max_level, 2);
});

test('level changes respect the effective cap and reject invalid levels', () => {
  const classB = power({ id: 'calendar.reorder-items' });
  assert.equal(canSetPowerLevel(classB, 3), true);
  assert.equal(canSetPowerLevel(classB, 4), false);
  assert.equal(canSetPowerLevel(power({ tags: ['personal'] }), 3), false);
  assert.equal(canSetPowerLevel(power(), -1), false);
  assert.equal(canSetPowerLevel(power(), 2.5), false);
});


test('safe audit projection keeps only allow-listed numeric/hash metadata', async () => {
  const { safeAuditRow } = await import('../src/runtime.ts');
  const row = safeAuditRow({
    id: 12, ts: '2026-11-27T10:00:00.000Z', actor: 'owner',
    action: 'safety-center.power-level.set', target: 'power', ok: true,
    decision_id: '22222222-2222-4222-8222-222222222222',
    detail: {
      power_id: 'tasks.create', from_level: 2, to_level: 3, status: 'updated',
      title: 'private automation title', raw_text: 'never show this', definition_hash: 'e'.repeat(64),
    },
  });
  assert.equal(row.action, 'safety-center.power-level.set');
  assert.deepEqual(row.detail, {
    power_id: 'tasks.create', from_level: 2, to_level: 3, status: 'updated', definition_hash: 'e'.repeat(64),
  });
});
