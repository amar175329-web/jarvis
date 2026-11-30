const blockedHosts = new Set(['localhost', 'localhost.localdomain', 'metadata.google.internal']);
const privateV4 = (host) => {
  const parts = host.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  return a === 0 || a === 10 || a === 127 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168 || a >= 224;
};
const knownDomains = Object.freeze([
  { domain: 'google.com', provider: 'google-workspace' },
  { domain: 'gmail.com', provider: 'gmail' },
  { domain: 'github.com', provider: 'github' },
  { domain: 'notion.so', provider: 'notion' },
  { domain: 'whatsapp.com', provider: 'whatsapp' },
  { domain: 'youtube.com', provider: 'youtube' },
  { domain: 'youtu.be', provider: 'youtube' },
  { domain: 'instagram.com', provider: 'instagram' },
  { domain: 'spotify.com', provider: 'spotify' },
]);
function isPrivateIpv6(host) {
  const value = host.toLowerCase().replace(/^\[/, '').replace(/\]$/, '');
  return value === '::1' || value === '::' || value.startsWith('fc') || value.startsWith('fd') || value.startsWith('fe80:') || value.startsWith('::ffff:');
}
export function inspectUrl(input) {
  if (typeof input !== 'string' || !input.trim() || input.length > 2048) return { ok: false, code: 'invalid_url' };
  let parsed;
  try { parsed = new URL(input.trim()); } catch { return { ok: false, code: 'invalid_url' }; }
  if (!['http:', 'https:'].includes(parsed.protocol)) return { ok: false, code: 'unsafe_scheme' };
  if (parsed.username || parsed.password) return { ok: false, code: 'embedded_credentials' };
  if (parsed.search || parsed.hash) return { ok: false, code: 'query_or_fragment_not_allowed' };
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || blockedHosts.has(host) || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return { ok: false, code: 'private_host' };
  if (privateV4(host) || isPrivateIpv6(host)) return { ok: false, code: 'private_host' };
  if (host.includes(':') && host.startsWith('[') === false) return { ok: false, code: 'invalid_host' };
  const candidate = knownDomains.find((item) => host === item.domain || host.endsWith(`.${item.domain}`));
  parsed.hostname = host;
  return { ok: true, url: parsed.toString().replace(/\/$/, parsed.pathname === '/' ? '' : '/'), host, origin: parsed.origin, provider: candidate?.provider ?? null, fetched: false };
}
