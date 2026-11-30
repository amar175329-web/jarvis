import test from 'node:test';
import assert from 'node:assert/strict';
import { PLUGIN_CATALOG, getPluginReference, validatePluginMetadata } from '../src/catalog.mjs';

test('plugin references are catalogue-only and licence claims stay unverified', () => {
  assert.ok(PLUGIN_CATALOG.length >= 6);
  assert.ok(PLUGIN_CATALOG.every((item) => item.licence === 'UNVERIFIED'));
  assert.equal(getPluginReference('strix').status, 'reference-only');
});

test('plugin metadata is allow-listed and URL constrained', () => {
  assert.equal(validatePluginMetadata({ key: 'context7', name: 'Context7', reference_url: 'https://github.com/upstash/context7' }).ok, true);
  assert.equal(validatePluginMetadata({ key: 'context7', name: 'Context7', token: 'never-accept' }).code, 'unknown_field');
  assert.equal(validatePluginMetadata({ key: '../x', name: 'Plugin' }).ok, false);
  assert.equal(validatePluginMetadata({ key: 'x', name: 'X', reference_url: 'javascript:alert(1)' }).ok, false);
});
