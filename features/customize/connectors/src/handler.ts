import { CONNECTOR_PERMISSIONS, CONNECTOR_PROVIDERS, CONNECTOR_TRANSPORTS, validateConnectorMetadata } from './catalog.mjs';
import { inspectUrl } from '../../url-discover/src/url-policy.mjs';
import { PLUGIN_CATALOG, validatePluginMetadata } from '../../plugins/src/catalog.mjs';
import { SKILL_CATALOG, validateSkillMetadata } from '../../skills/src/catalog.mjs';
import { db, fail, jsonResponse, readJsonObject, readKill, resolveOwner, runGatedMutation, preserveSession, isUuid } from './owner-runtime.ts';

const SAFE_KIND = { skills: 'skill', plugins: 'plugin', connectors: 'connector' } as const;
const LABEL_RE = /^[A-Za-z0-9][A-Za-z0-9 ._:+()/-]{0,79}$/;
function safeConfig(row: any) {
  const config = row?.config && typeof row.config === 'object' && !Array.isArray(row.config) ? row.config : {};
  const permissions = Array.isArray(config.permissions) ? config.permissions.filter((value: unknown) => CONNECTOR_PERMISSIONS.includes(value as any)) : [];
  const checked = typeof config.endpoint === 'string' ? inspectUrl(config.endpoint) : null;
  return {
    transport: CONNECTOR_TRANSPORTS.includes(config.transport) ? config.transport : null,
    endpoint: checked?.ok ? checked.url : null,
    permissions,
  };
}
function safeLibraryRow(row: any, kind: 'skill' | 'plugin' | 'connector') {
  const manifest = row?.manifest && typeof row.manifest === 'object' && !Array.isArray(row.manifest) ? row.manifest : {};
  return {
    id: typeof row?.id === 'string' ? row.id : '',
    key: typeof row?.key === 'string' ? row.key : '',
    name: typeof row?.name === 'string' ? row.name : '',
    kind,
    enabled: row?.enabled === true,
    installed_at: typeof row?.installed_at === 'string' ? row.installed_at : null,
    provider: typeof manifest.provider === 'string' ? manifest.provider : null,
    status: typeof manifest.status === 'string' ? manifest.status : (row?.enabled ? 'enabled' : 'disabled'),
    summary: kind === 'skill' && typeof row?.config?.summary === 'string' ? row.config.summary.slice(0, 160) : undefined,
    config: kind === 'connector' ? safeConfig(row) : {},
  };
}
function badRequest(message = 'Invalid request payload.') { return fail(400, 'bad_request', message); }

async function listKind(owner: any, kind: 'skill' | 'plugin' | 'connector') {
  const rows = await db(owner, 'library_items', {
    select: 'id,key,name,manifest,config,enabled,installed_at',
    owner_id: `eq.${owner.userId}`,
    kind: `eq.${kind}`,
    order: 'installed_at.desc',
    limit: 100,
  });
  return rows.map((row) => safeLibraryRow(row, kind));
}
async function addLibraryItem(owner: any, kind: 'skill' | 'plugin' | 'connector', item: { key: string; name: string; provider?: string | null; config?: Record<string, unknown> }, action: string) {
  const result = await db(owner, 'library_items', {}, { method: 'POST', body: {
    kind,
    key: item.key,
    name: item.name,
    manifest: { source: 'jarvis-owner', provider: item.provider ?? null, status: 'configured-metadata-only', bundle: 'D3-B1' },
    config: item.config ?? {},
    enabled: false,
  }, prefer: 'return=representation' });
  if (!result[0]) throw new Error(`registry ${action} failed`);
  return safeLibraryRow(result[0], kind);
}

export async function handle(action: string, request: Request, context: { env?: Record<string, string | undefined>; fetch?: typeof fetch } = {}): Promise<Response> {
  if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
  const resolved = await resolveOwner(request, context);
  if (!resolved.ok) return resolved.response;
  const owner = resolved.owner;
  const parts = action.split('.');
  const area = parts[0];
  const verb = parts[1];
  if (!['skills', 'plugins', 'connectors'].includes(area) || !verb) return preserveSession(fail(404, 'not_found', 'Unknown customize action.'), owner);

  try {
    if (verb === 'list' && (area === 'skills' || area === 'plugins' || area === 'connectors')) {
      const emptyBody = await readJsonObject(request);
      if (!emptyBody || Object.keys(emptyBody).length !== 0) return preserveSession(badRequest('List requests accept an empty JSON object only.'), owner);
      const kind = SAFE_KIND[area as keyof typeof SAFE_KIND];
      const [items, kill] = await Promise.all([listKind(owner, kind), readKill(owner)]);
      const data: Record<string, unknown> = { items, actionsBlocked: kill !== false, killSwitch: kill === null ? 'unreadable' : kill ? 'on' : 'off' };
      if (area === 'skills') data.catalog = SKILL_CATALOG;
      if (area === 'plugins') data.catalog = PLUGIN_CATALOG;
      if (area === 'connectors') data.providers = CONNECTOR_PROVIDERS;
      return preserveSession(jsonResponse(200, { ok: true, data }), owner);
    }

    const body = await readJsonObject(request);
    if (!body) return preserveSession(badRequest(), owner);
    const confirmed = body.confirmed === true;

    if (area === 'skills' && verb === 'add') {
      const { confirmed: _skillConfirmed, ...skillInput } = body;
      const checked = validateSkillMetadata(skillInput);
      if (!checked.ok) return preserveSession(badRequest('Skill metadata must contain only a safe key, name and short summary.'), owner);
      const result = await runGatedMutation({ owner, powerId: 'skill.add', why: 'Owner requested a skill metadata change.', confirmed, run: async () => addLibraryItem(owner, 'skill', { ...checked.value, config: { summary: checked.value.summary } }, 'skill add') });
      return preserveSession(result.ok ? jsonResponse(200, { ok: true, data: result.result }) : fail(result.status, result.code, result.message), owner);
    }
    if (area === 'skills' && (verb === 'update' || verb === 'remove')) {
      if (verb === 'update' && Object.keys(body).some((key) => !['id', 'key', 'name', 'summary', 'confirmed'].includes(key))) return preserveSession(badRequest('Skill update fields are invalid.'), owner);
      if (verb === 'remove' && Object.keys(body).some((key) => !['id', 'confirmed'].includes(key))) return preserveSession(badRequest('Skill remove accepts id and confirmation only.'), owner);
      if (!isUuid(body.id)) return preserveSession(badRequest('A valid skill id is required.'), owner);
      const powerId = verb === 'update' ? 'skill.update' : 'skill.remove';
      const result = await runGatedMutation({ owner, powerId, why: `Owner requested a skill metadata ${verb}.`, confirmed, run: async () => {
        if (verb === 'remove') {
          await db(owner, 'library_items', { id: `eq.${body.id}`, owner_id: `eq.${owner.userId}`, kind: 'eq.skill' }, { method: 'DELETE', prefer: 'return=minimal' });
          return { id: body.id, removed: true };
        }
        const checked = validateSkillMetadata({ key: body.key, name: body.name, summary: body.summary });
        if (!checked.ok) throw new Error('invalid skill metadata');
        const rows = await db(owner, 'library_items', { id: `eq.${body.id}`, owner_id: `eq.${owner.userId}`, kind: 'eq.skill' }, { method: 'PATCH', body: { key: checked.value.key, name: checked.value.name, config: { summary: checked.value.summary } }, prefer: 'return=representation' });
        if (!rows[0]) throw new Error('skill not found');
        return safeLibraryRow(rows[0], 'skill');
      } });
      return preserveSession(result.ok ? jsonResponse(200, { ok: true, data: result.result }) : fail(result.status, result.code, result.message), owner);
    }

    if (area === 'plugins' && verb === 'add') {
      const { confirmed: _pluginConfirmed, ...pluginInput } = body;
      const checked = validatePluginMetadata(pluginInput);
      if (!checked.ok) return preserveSession(badRequest('Plugin metadata must contain only a safe key, name and reference URL.'), owner);
      const result = await runGatedMutation({ owner, powerId: 'plugin.install', why: 'Owner requested a plugin metadata registration.', confirmed, run: async () => addLibraryItem(owner, 'plugin', { ...checked.value, provider: checked.value.key, config: { reference_url: checked.value.reference_url } }, 'plugin registration') });
      return preserveSession(result.ok ? jsonResponse(200, { ok: true, data: result.result }) : fail(result.status, result.code, result.message), owner);
    }
    if (area === 'plugins' && (verb === 'remove' || verb === 'enable')) {
      if (Object.keys(body).some((key) => !['id', 'enabled', 'confirmed'].includes(key)) || (verb === 'enable' && typeof body.enabled !== 'boolean') || (verb === 'remove' && Object.keys(body).some((key) => !['id', 'confirmed'].includes(key)))) return preserveSession(badRequest('Plugin action fields are invalid.'), owner);
      if (!isUuid(body.id)) return preserveSession(badRequest('A valid plugin id is required.'), owner);
      const result = await runGatedMutation({ owner, powerId: verb === 'remove' ? 'plugin.remove' : 'plugin.install', why: `Owner requested a plugin metadata ${verb}.`, confirmed, run: async () => {
        if (verb === 'remove') {
          await db(owner, 'library_items', { id: `eq.${body.id}`, owner_id: `eq.${owner.userId}`, kind: 'eq.plugin' }, { method: 'DELETE', prefer: 'return=minimal' });
          return { id: body.id, removed: true };
        }
        const rows = await db(owner, 'library_items', { id: `eq.${body.id}`, owner_id: `eq.${owner.userId}`, kind: 'eq.plugin' }, { method: 'PATCH', body: { enabled: body.enabled === true }, prefer: 'return=representation' });
        if (!rows[0]) throw new Error('plugin not found');
        return safeLibraryRow(rows[0], 'plugin');
      } });
      return preserveSession(result.ok ? jsonResponse(200, { ok: true, data: result.result }) : fail(result.status, result.code, result.message), owner);
    }

    if (area === 'connectors' && verb === 'add') {
      const { confirmed: _connectorConfirmed, ...connectorInput } = body;
      const checked = validateConnectorMetadata(connectorInput, inspectUrl);
      if (!checked.ok) return preserveSession(badRequest('Connector metadata is invalid or endpoint is unsafe; credentials are not accepted here.'), owner);
      const result = await runGatedMutation({ owner, powerId: 'connector.add', why: 'Owner requested connector metadata registration.', confirmed, run: async () => addLibraryItem(owner, 'connector', { key: checked.value.key, name: checked.value.name, provider: checked.value.provider, config: { transport: checked.value.transport, endpoint: checked.value.endpoint, permissions: checked.value.permissions } }, 'connector registration') });
      return preserveSession(result.ok ? jsonResponse(200, { ok: true, data: result.result }) : fail(result.status, result.code, result.message), owner);
    }
    if (area === 'connectors' && verb === 'update') {
      if (!isUuid(body.id) || Object.keys(body).some((key) => !['id', 'name', 'endpoint', 'transport', 'confirmed'].includes(key))) return preserveSession(badRequest('Connector update fields are invalid.'), owner);
      const patch: Record<string, unknown> = {};
      if (body.name !== undefined) {
        if (typeof body.name !== 'string' || !LABEL_RE.test(body.name)) return preserveSession(badRequest('Invalid connector name.'), owner);
        patch.name = body.name;
      }
      const result = await runGatedMutation({ owner, powerId: 'connector.update', why: 'Owner requested connector metadata update.', confirmed, run: async () => {
        const existing = await db(owner, 'library_items', { id: `eq.${body.id}`, owner_id: `eq.${owner.userId}`, kind: 'eq.connector', select: 'id,config' });
        if (!existing[0]) throw new Error('connector not found');
        const current = safeConfig(existing[0]);
        if (body.endpoint !== undefined) {
          if (typeof body.endpoint !== 'string') throw new Error('invalid endpoint');
          const checked = inspectUrl(body.endpoint);
          if (!checked.ok) throw new Error('unsafe endpoint');
          current.endpoint = checked.url;
        }
        if (body.transport !== undefined) {
          if (!CONNECTOR_TRANSPORTS.includes(body.transport as any)) throw new Error('invalid transport');
          current.transport = body.transport;
        }
        patch.config = current;
        const rows = await db(owner, 'library_items', { id: `eq.${body.id}`, owner_id: `eq.${owner.userId}`, kind: 'eq.connector' }, { method: 'PATCH', body: patch, prefer: 'return=representation' });
        if (!rows[0]) throw new Error('connector update failed');
        return safeLibraryRow(rows[0], 'connector');
      } });
      return preserveSession(result.ok ? jsonResponse(200, { ok: true, data: result.result }) : fail(result.status, result.code, result.message), owner);
    }
    if (area === 'connectors' && verb === 'permissions') {
      if (Object.keys(body).some((key) => !['id', 'permissions', 'confirmed'].includes(key)) || !isUuid(body.id) || !Array.isArray(body.permissions) || body.permissions.some((permission) => !CONNECTOR_PERMISSIONS.includes(permission as any))) return preserveSession(badRequest('Connector id and permission allow-list are required.'), owner);
      const result = await runGatedMutation({ owner, powerId: 'connector.permissions', why: 'Owner requested connector permission metadata update.', confirmed, run: async () => {
        const existing = await db(owner, 'library_items', { id: `eq.${body.id}`, owner_id: `eq.${owner.userId}`, kind: 'eq.connector', select: 'id,config' });
        if (!existing[0]) throw new Error('connector not found');
        const current = safeConfig(existing[0]);
        current.permissions = [...new Set(body.permissions as string[])];
        const rows = await db(owner, 'library_items', { id: `eq.${body.id}`, owner_id: `eq.${owner.userId}`, kind: 'eq.connector' }, { method: 'PATCH', body: { config: current }, prefer: 'return=representation' });
        if (!rows[0]) throw new Error('connector permission update failed');
        return safeLibraryRow(rows[0], 'connector');
      } });
      return preserveSession(result.ok ? jsonResponse(200, { ok: true, data: result.result }) : fail(result.status, result.code, result.message), owner);
    }
    if (area === 'connectors' && verb === 'remove') {
      if (Object.keys(body).some((key) => !['id', 'confirmed'].includes(key)) || !isUuid(body.id)) return preserveSession(badRequest('A valid connector id is required.'), owner);
      const result = await runGatedMutation({ owner, powerId: 'connector.remove', why: 'Owner requested connector metadata removal.', confirmed, run: async () => {
        await db(owner, 'library_items', { id: `eq.${body.id}`, owner_id: `eq.${owner.userId}`, kind: 'eq.connector' }, { method: 'DELETE', prefer: 'return=minimal' });
        return { id: body.id, removed: true };
      } });
      return preserveSession(result.ok ? jsonResponse(200, { ok: true, data: result.result }) : fail(result.status, result.code, result.message), owner);
    }
    return preserveSession(fail(404, 'not_found', 'Unknown customize action.'), owner);
  } catch {
    return preserveSession(fail(503, 'unavailable', 'Customize registry unavailable; no secret or user content was logged.'), owner);
  }
}
