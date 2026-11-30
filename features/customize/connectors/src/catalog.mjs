export const CONNECTOR_PROVIDERS = Object.freeze([
  { id: 'google-calendar', name: 'Google Calendar', state: 'placeholder', category: 'Productivity', note: 'Design placeholder only; no OAuth or calendar access.' },
  { id: 'google-tasks', name: 'Google Tasks', state: 'placeholder', category: 'Productivity', note: 'Design placeholder only; no task sync.' },
  { id: 'gmail', name: 'Gmail / Email', state: 'planned', category: 'Communication', note: 'Provider adapter not supplied.' },
  { id: 'google-drive', name: 'Google Drive', state: 'planned', category: 'Files', note: 'Provider adapter not supplied.' },
  { id: 'github', name: 'GitHub', state: 'planned', category: 'Developer', note: 'Provider adapter not supplied.' },
  { id: 'notion', name: 'Notion', state: 'planned', category: 'Notes', note: 'Provider adapter not supplied.' },
  { id: 'whatsapp', name: 'WhatsApp', state: 'planned', category: 'Messaging', note: 'Future connector request; no send/read action.' },
  { id: 'youtube', name: 'YouTube', state: 'planned', category: 'Media', note: 'Future connector request; no account access.' },
  { id: 'instagram', name: 'Instagram', state: 'planned', category: 'Social', note: 'Future connector request; no account access.' },
  { id: 'spotify', name: 'Spotify', state: 'planned', category: 'Media', note: 'Future connector request; no playback action.' },
  { id: 'habit-tracker', name: 'Habit tracker', state: 'placeholder', category: 'Personal', note: 'Design placeholder only; no provider selected.' },
  { id: 'notes-app', name: 'Notes app', state: 'placeholder', category: 'Notes', note: 'Design placeholder only; no provider selected.' },
]);

export const CONNECTOR_TRANSPORTS = Object.freeze(['rest', 'mcp-streamable-http', 'mcp-sse']);
export const CONNECTOR_PERMISSIONS = Object.freeze(['read', 'write', 'send', 'delete']);
export const getConnectorProvider = (id) => CONNECTOR_PROVIDERS.find((provider) => provider.id === id) ?? null;

export function validateConnectorMetadata(input, urlPolicy) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, code: 'invalid_input' };
  const allowed = new Set(['key', 'name', 'provider', 'transport', 'endpoint', 'permissions']);
  if (Object.keys(input).some((key) => !allowed.has(key))) return { ok: false, code: 'unknown_field' };
  if (typeof input.key !== 'string' || !/^[a-z0-9]+(?:[a-z0-9-]{0,62})$/.test(input.key)) return { ok: false, code: 'invalid_key' };
  if (typeof input.name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 ._:+()/-]{0,79}$/.test(input.name)) return { ok: false, code: 'invalid_name' };
  if (input.provider !== 'custom-mcp-api' && !getConnectorProvider(input.provider)) return { ok: false, code: 'unknown_provider' };
  if (!CONNECTOR_TRANSPORTS.includes(input.transport)) return { ok: false, code: 'invalid_transport' };
  if (typeof input.endpoint !== 'string') return { ok: false, code: 'endpoint_required' };
  const inspected = urlPolicy(input.endpoint);
  if (!inspected.ok || !inspected.url.startsWith('https://')) return { ok: false, code: 'unsafe_endpoint' };
  if (!Array.isArray(input.permissions) || input.permissions.some((permission) => !CONNECTOR_PERMISSIONS.includes(permission))) return { ok: false, code: 'invalid_permissions' };
  return { ok: true, value: { key: input.key, name: input.name, provider: input.provider, transport: input.transport, endpoint: inspected.url, permissions: [...new Set(input.permissions)] } };
}
