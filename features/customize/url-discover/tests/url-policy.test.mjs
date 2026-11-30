import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectUrl } from '../src/url-policy.mjs';

test('URL Discover normalizes safe URLs locally and identifies known domains', () => {
  const result = inspectUrl('https://www.spotify.com/');
  assert.equal(result.ok, true);
  assert.equal(result.provider, 'spotify');
  assert.equal(result.fetched, false);
  assert.equal(result.host, 'www.spotify.com');
});

test('URL Discover rejects unsafe schemes, embedded auth, query strings and fragments', () => {
  for (const url of ['javascript:alert(1)', 'ftp://example.com/file', 'https://user:pass@example.com', 'https://example.com/?token=secret', 'https://example.com/#fragment']) assert.equal(inspectUrl(url).ok, false, url);
});

test('URL Discover rejects local/private network hosts', () => {
  for (const url of ['http://localhost', 'http://service.local', 'http://127.0.0.1', 'http://10.0.0.4', 'http://192.168.1.2', 'http://169.254.169.254', 'http://[::1]']) assert.equal(inspectUrl(url).ok, false, url);
});

test('URL Discover rejects malformed and oversized input', () => {
  assert.equal(inspectUrl('not a url').code, 'invalid_url');
  assert.equal(inspectUrl('x'.repeat(2050)).code, 'invalid_url');
});
