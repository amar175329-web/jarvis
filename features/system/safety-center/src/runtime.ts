import { readOwnerSession, clearSessionCookie } from '../../../../api/auth/index.ts';
import { makeRegistry, type Power } from '../../../../packages/brain/src/power-registry.ts';
import { executePower } from '../../../../packages/harness/src/executor.ts';
import { readKillSwitch, type KillSwitchStore } from '../../../../packages/safety/src/index.ts';
import { logActivity } from '../../../core-workspace/activity-logs/src/log-activity.ts';
import { safeActivityTarget, PRIVATE_ACTIVITY_LABEL } from '../../../core-workspace/activity-logs/src/privacy.ts';
import { classifyPower, type PowerPolicyInput } from './policy.ts';

export type Owner = { user: { id: string; email?: string }; accessToken: string; setCookie?: string };
export type RuntimeOptions = {
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
  resolveOwner?: typeof readOwnerSession;
  insertActivity?: (row: Record<string, unknown>) => Promise<{ id?: string | number } | void>;
};
export type Config = { url: string; anonKey: string; env: Record<string, string | undefined>; fetcher: typeof fetch };
export type KillView = { state: 'off' | 'on' | 'unreadable'; epoch: number | null; changed_at: string | null };
export type HandlerContext = RuntimeOptions & { now?: () => Date };
export type ApiError = { status: number; code: string; message: string };

export function runtimeConfig(options: RuntimeOptions = {}): Config | null {
  const env = options.env ?? process.env;
  const url = env.SUPABASE_URL?.replace(/\/$/, '');
  const anonKey = env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return { url, anonKey, env, fetcher: options.fetch ?? fetch };
}

export function json(status: number, body: unknown, headers: HeadersInit = {}) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store', ...Object.fromEntries(new Headers(headers).entries()) } });
}
export function fail(status: number, code: string, message: string) {
  return json(status, { ok: false, error: { code, message } });
}
export function success(data: unknown, status = 200) { return json(status, { ok: true, data }); }
export function withCookie(response: Response, cookie?: string) {
  if (!cookie) return response;
  const headers = new Headers(response.headers);
  headers.set('set-cookie', cookie);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function resolveOwner(request: Request, options: RuntimeOptions, config: Config) {
  const resolve = options.resolveOwner ?? readOwnerSession;
  const owner = await resolve(request, { env: config.env, fetch: config.fetcher });
  if (!owner.ok) {
    const status = owner.status;
    return {
      ok: false as const,
      response: fail(status, status === 401 ? 'unauthorized' : status === 403 ? 'forbidden' : 'unavailable', owner.message),
      clearCookie: owner.clearCookie ? clearSessionCookie() : undefined,
    };
  }
  return { ok: true as const, owner: owner as Owner };
}

export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const length = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(length) && length > 12000) return null;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 12000) return null;
    const body = raw.trim() ? JSON.parse(raw) : {};
    return body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : null;
  } catch { return null; }
}

/** Every PostgREST request uses only the public anon key and verified owner's bearer. */
export async function dbRows(
  config: Config,
  owner: Owner,
  table: string,
  query: Record<string, string> = {},
  options: { method?: string; body?: unknown; prefer?: string } = {},
): Promise<Record<string, any>[]> {
  const url = new URL(`${config.url}/rest/v1/${table}`);
  url.search = new URLSearchParams(query).toString();
  const headers: Record<string, string> = {
    apikey: config.anonKey,
    Authorization: `Bearer ${owner.accessToken}`,
    Accept: 'application/json',
  };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.prefer) headers.Prefer = options.prefer;
  const response = await config.fetcher(url, {
    method: options.method ?? 'GET',
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  if (!response.ok) throw new Error(`owner database request failed (${response.status})`);
  if (response.status === 204) return [];
  const raw = await response.text();
  if (!raw.trim()) return [];
  const rows = JSON.parse(raw);
  if (!Array.isArray(rows)) throw new Error('database result is not a row list');
  return rows;
}

export async function readKillView(config: Config, owner: Owner): Promise<KillView> {
  try {
    const store: KillSwitchStore = {
      async read(ownerId) {
        if (ownerId !== owner.user.id) return null;
        const rows = await dbRows(config, owner, 'system_state', {
          select: 'kill,epoch,changed_at', owner_id: `eq.${owner.user.id}`, id: 'eq.1', limit: '1',
        });
        const row = rows[0];
        if (!row || typeof row.kill !== 'boolean' || !Number.isInteger(row.epoch) || row.epoch < 0) return null;
        return { kill: row.kill, epoch: row.epoch, changed_at: typeof row.changed_at === 'string' ? row.changed_at : undefined };
      },
      async write() { throw new Error('Safety Center cannot change the kill switch'); },
    };
    const result = await readKillSwitch(store, owner.user.id);
    if (!result.ok) return { state: 'unreadable', epoch: null, changed_at: null };
    return {
      state: result.state.kill ? 'on' : 'off',
      epoch: result.state.epoch,
      changed_at: result.state.changed_at ?? null,
    };
  } catch {
    return { state: 'unreadable', epoch: null, changed_at: null };
  }
}

export function createKillStore(config: Config, owner: Owner): KillSwitchStore {
  return {
    async read(ownerId) {
      if (ownerId !== owner.user.id) return null;
      const rows = await dbRows(config, owner, 'system_state', {
        select: 'kill,epoch,changed_at', owner_id: `eq.${owner.user.id}`, id: 'eq.1', limit: '1',
      });
      const row = rows[0];
      if (!row || typeof row.kill !== 'boolean' || !Number.isInteger(row.epoch) || row.epoch < 0) return null;
      return { kill: row.kill, epoch: row.epoch, changed_at: row.changed_at };
    },
    async write() { throw new Error('Safety Center cannot change the kill switch'); },
  };
}

export async function requireReadPower(config: Config, owner: Owner, powerId: string): Promise<ApiError | null> {
  try {
    const [powerRows, kill] = await Promise.all([
      dbRows(config, owner, 'powers', {
        select: 'id,name,owner_squad,description,autonomy_default,autonomy_current,max_level,needs_confirm,reversible,tags',
        owner_id: `eq.${owner.user.id}`, id: `eq.${powerId}`, limit: '1',
      }),
      readKillView(config, owner),
    ]);
    if (kill.state !== 'off') {
      return { status: kill.state === 'on' ? 423 : 503, code: kill.state === 'on' ? 'kill_switch_on' : 'safety_unavailable', message: kill.state === 'on' ? 'Kill switch ON hai; controls disabled hain.' : 'Kill switch read nahi ho paayi; safety ke liye controls disabled hain.' };
    }
    const registry = makeRegistry(powerRows as Power[]);
    const power = registry.get(powerId);
    if (!power) return { status: 403, code: 'forbidden', message: 'Required read power registered nahi hai.' };
    return null;
  } catch {
    return { status: 503, code: 'unavailable', message: 'Power registry ya kill switch unavailable; read blocked.' };
  }
}

export function safePowerRow(row: Record<string, any>) {
  const policy = classifyPower(row as PowerPolicyInput);
  return {
    id: String(row.id),
    name: String(row.name ?? row.id),
    owner_squad: String(row.owner_squad ?? 'unknown'),
    power_class: policy.power_class,
    autonomy_current: Number(row.autonomy_current),
    max_level: policy.max_level,
    registry_max_level: Number(row.max_level),
    reversible: row.reversible === true,
    personal_or_irreversible: policy.personal_or_irreversible,
    needs_confirm: row.needs_confirm === true || policy.power_class === 'C',
  };
}

export async function recordIntent(config: Config, owner: Owner, powerId: string, why: string) {
  const rows = await dbRows(config, owner, 'decisions', {}, {
    method: 'POST',
    body: { power_id: powerId, level: 2, request: powerId, why: why.slice(0, 200), result: 'intent_recorded' },
    prefer: 'return=representation',
  });
  if (!rows[0]?.id) throw new Error('intent audit write failed');
  return String(rows[0].id);
}

export async function runConfirmedPower<T>(args: {
  config: Config;
  owner: Owner;
  powerId: string;
  decisionId: string;
  run: () => Promise<T>;
}): Promise<{ ok: true; result: T } | ApiError> {
  const { config, owner, powerId, decisionId, run } = args;
  try {
    const rows = await dbRows(config, owner, 'powers', {
      select: 'id,name,owner_squad,description,autonomy_default,autonomy_current,max_level,needs_confirm,reversible,tags',
      owner_id: `eq.${owner.user.id}`, id: `eq.${powerId}`, limit: '1',
    });
    if (!rows[0]) return { status: 403, code: 'forbidden', message: 'Required mutation power registered nahi hai.' };
    const registry = makeRegistry(rows as Power[]);
    const outcome = await executePower({
      reg: registry,
      powerId,
      store: createKillStore(config, owner),
      ownerId: owner.user.id,
      confirmed: true,
      run,
      onDecisionLog: async (entry) => {
        await dbRows(config, owner, 'decisions', { id: `eq.${decisionId}`, owner_id: `eq.${owner.user.id}` }, {
          method: 'PATCH',
          body: {
            result: entry.executed ? 'executed' : 'blocked',
            why: entry.executed ? 'Owner-approved safety setting changed.' : `Safety gate blocked: ${entry.gateResult.reason}`.slice(0, 200),
          },
          prefer: 'return=minimal',
        });
      },
    });
    if (!outcome.executed) {
      if (outcome.gate.reason.includes('kill switch')) {
        return { status: 423, code: 'kill_switch_on', message: 'Kill switch ON ya unreadable hai; action block hai.' };
      }
      if (outcome.error) return { status: 409, code: 'confirmation_required', message: 'Is change ke liye Amit ki explicit confirmation zaroori hai.' };
      return { status: 403, code: 'forbidden', message: `Safety gate ne action roka: ${outcome.gate.reason}` };
    }
    return { ok: true, result: outcome.result as T };
  } catch {
    return { status: 503, code: 'unavailable', message: 'Safety action complete nahi hui; result verify karo.' };
  }
}

export async function writeActivityAudit(
  config: Config,
  owner: Owner,
  options: RuntimeOptions,
  input: { action: string; target: string; decisionId: string; why: string; detail: Record<string, unknown> },
) {
  return logActivity({
    actor: 'owner', action: input.action, target: input.target,
    decision_id: input.decisionId, why: input.why, ok: true,
    detail: input.detail,
  }, {
    insert: options.insertActivity ?? (async (row) => {
      const rows = await dbRows(config, owner, 'activity_log', {}, { method: 'POST', body: row, prefer: 'return=representation' });
      return rows[0] ?? {};
    }),
  });
}

export function safeAuditRow(row: Record<string, any>) {
  const detailRaw = row.detail && typeof row.detail === 'object' && !Array.isArray(row.detail) ? row.detail : {};
  const detail: Record<string, string | number | boolean> = {};
  for (const key of ['power_id', 'status', 'from_level', 'to_level', 'automation_id', 'definition_hash']) {
    const value = detailRaw[key];
    if ((key === 'from_level' || key === 'to_level') && Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 4) {
      detail[key] = Number(value);
    } else if (key === 'power_id' && typeof value === 'string' && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(value)) {
      detail[key] = value;
    } else if (key === 'status' && typeof value === 'string' && ['updated', 'approved', 'revoked', 'consumed'].includes(value)) {
      detail[key] = value;
    } else if (key === 'automation_id' && typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
      detail[key] = value.toLowerCase();
    } else if (key === 'definition_hash' && typeof value === 'string' && /^[0-9a-f]{64}$/i.test(value)) {
      detail[key] = value.toLowerCase();
    }
  }
  return {
    id: String(row.id),
    ts: String(row.ts),
    actor: row.actor === 'owner' || row.actor === 'worker' ? row.actor : 'system',
    action: typeof row.action === 'string' && /^(safety-center|approvals)\.[a-z-]+(?:\.[a-z-]+)*$/.test(row.action) ? row.action : 'safety.redacted',
    target: safeActivityTarget(row.target) ?? PRIVATE_ACTIVITY_LABEL,
    detail,
    ok: row.ok === true,
    decision_id: typeof row.decision_id === 'string' ? row.decision_id : null,
  };
}
