import test from 'node:test';
import assert from 'node:assert/strict';
import { SKILL_CATALOG, validateSkillMetadata } from '../src/catalog.mjs';

test('skill references remain reference-only and do not assert licences', () => {
  assert.ok(SKILL_CATALOG.length >= 3);
  assert.ok(SKILL_CATALOG.every((item) => item.licence === 'UNVERIFIED'));
  assert.ok(SKILL_CATALOG.every((item) => item.status !== 'live'));
});

test('skill metadata accepts only a constrained descriptor', () => {
  assert.deepEqual(validateSkillMetadata({ key: 'daily-review', name: 'Daily review', summary: 'Review checklist' }), {
    ok: true, value: { key: 'daily-review', name: 'Daily review', summary: 'Review checklist' },
  });
  assert.equal(validateSkillMetadata({ key: 'bad key', name: 'Skill' }).ok, false);
  assert.equal(validateSkillMetadata({ key: 'skill', name: 'Skill', prompt: 'private text' }).code, 'unknown_field');
  assert.equal(validateSkillMetadata({ key: 'skill', name: 'Skill', summary: 'x'.repeat(161) }).code, 'invalid_summary');
});
