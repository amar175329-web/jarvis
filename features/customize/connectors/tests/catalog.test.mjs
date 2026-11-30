import test from 'node:test';
import assert from 'node:assert/strict';
import { CONNECTOR_PROVIDERS, validateConnectorMetadata } from '../src/catalog.mjs';
import { inspectUrl } from '../../url-discover/src/url-policy.mjs';

test('all requested integrations are present but explicitly non-live placeholders', () => {
  const ids = CONNECTOR_PROVIDERS.map((item) => item.id);
  for (const id of ['google-calendar', 'google-tasks', 'habit-tracker', 'notes-app', 'gmail', 'whatsapp', 'youtube', 'instagram', 'spotify']) assert.ok(ids.includes(id), id);
  assert.ok(CONNECTOR_PROVIDERS.every((item) => item.state !== 'live'));
  assert.equal(CONNECTOR_PROVIDERS.find((item) => item.id === 'google-calendar').state, 'placeholder');
});

test('MCP/API connector metadata validates endpoint without accepting credentials', () => {
  const valid = validateConnectorMetadata({ key: 'my-mcp', name: 'My MCP', provider: 'custom-mcp-api', transport: 'mcp-streamable-http', endpoint: 'https://mcp.example.com/server', permissions: ['read'] }, inspectUrl);
  assert.equal(valid.ok, true);
  assert.equal(validateConnectorMetadata({ key: 'my-mcp', name: 'My MCP', provider: 'custom-mcp-api', transport: 'rest', endpoint: 'https://mcp.example.com/?token=abc', permissions: [] }, inspectUrl).ok, false);
  assert.equal(validateConnectorMetadata({ key: 'my-mcp', name: 'My MCP', provider: 'custom-mcp-api', transport: 'rest', endpoint: 'https://mcp.example.com', permissions: [], api_key: 'do-not-accept' }, inspectUrl).code, 'unknown_field');
});
