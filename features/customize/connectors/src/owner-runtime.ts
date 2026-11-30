import { readOwnerSession } from '../../../../api/auth/index.ts';
import { executePower } from '../../../../packages/harness/src/executor.ts';
import { makeRegistry, type Power } from '../../../../packages/brain/src/power-registry.ts';

type RuntimeContext = { env?: Record<string, string | undefined>; fetch?: typeof fetch };
type OwnerRuntime = {
  url: string;
  anonKey: string;
  userId: string;
  accessToken: string;
  fetcher: typeof fetch;
  setCookie?: string;
};
type DbQuery = Record<string, string | number | boolean | undefined>;
type DbOptions = { method?: string; body?: unknown; prefer?: string };

export function jsonResponse(status: number, body: unknown, extra: HeadersInit = {}): Response {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store', ...Object.fromEntries(new Headers(extra).entries()) } });
}
export function fail(status: number, code: string, message: string): Response {
  return jsonResponse(status, { ok: false, error: { code, message } });
}
export function preserveSession(response: Response, owner: OwnerRuntime): Response {
  if (!owner.setCookie) return response;
  const headers = new Headers(response.headers);
  headers.set('set-cookie', owner.setCookie);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function resolveOwner(request: Request, context: RuntimeContext): Promise<{ ok: true; owner: OwnerRuntime } | { ok: false; response: Response }> {
  const env = context.env ?? process.env;
  const url = env.SUPABASE_URL?.replace(/\/$/, '');
  const anonKey = env.SUPABASE_ANON_KEY;
  const fetcher = context.fetch ?? fetch;
  if (!url || !anonKey) return { ok: false, response: fail(503, 'unavailable', 'Owner API is not configured.') };
  const session = await readOwnerSession(request, { env, fetch: fetcher });
  if (!session.ok) return { ok: false, response: fail(session.status, session.status === 401 ? 'unauthorized' : session.status === 403 ? 'forbidden' : 'unavailable', session.message) };
  return { ok: true, owner: { url, anonKey, userId: session.user.id, accessToken: session.accessToken, fetcher, setCookie: session.setCookie } };
}

export async function db(owner: OwnerRuntime, table: string, query: DbQuery = {}, options: DbOptions = {}): Promise<any[]> {
  const url = new URL(`${owner.url}/rest/v1/${table}`);
  for (const [key, value] of Object.entries(query)) if (value !== undefined) url.searchParams.set(key, String(value));
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    apikey: owner.anonKey,
    Authorization: `Bearer ${owner.accessToken}`,
    Accept: 'application/json',
  };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.prefer) headers.Prefer = options.prefer;
  const response = await owner.fetcher(url, { method, headers, ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }) });
  if (!response.ok) throw new Error(`owner database request failed (${response.status})`);
  if (response.status === 204) return [];
  const payload = await response.json().catch(() => null);
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') return [payload];
  return [];
}

export async function readKill(owner: OwnerRuntime): Promise<boolean | null> {
  try {
    const rows = await db(owner, 'system_state', { select: 'kill,epoch', owner_id: `eq.${owner.userId}`, id: 'eq.1', limit: 1 });
    if (!rows[0] || typeof rows[0].kill !== 'boolean' || !Number.isInteger(rows[0].epoch)) return null;
    return rows[0].kill;
  } catch { return null; }
}

export async function runGatedMutation<T>(args: {
  owner: OwnerRuntime;
  powerId: string;
  why: string;
  confirmed: boolean;
  run: () => Promise<T>;
}): Promise<{ ok: true; result: T } | { ok: false; status: number; code: string; message: string }> {
  let registry;
  try {
    const powers = await db(args.owner, 'powers', {
      select: 'id,name,owner_squad,description,autonomy_default,autonomy_current,max_level,needs_confirm,reversible,tags',
    });
    registry = makeRegistry(powers as Power[]);
  } catch {
    return { ok: false, status: 503, code: 'unavailable', message: 'Power registry unreadable; action blocked.' };
  }
  const current = registry.get(args.powerId);
  let auditId = '';
  try {
    const intent = await db(args.owner, 'decisions', {}, { method: 'POST', body: {
      power_id: args.powerId,
      level: current?.autonomy_current ?? 0,
      request: args.powerId,
      why: args.why,
      result: 'intent_recorded',
    }, prefer: 'return=representation' });
    if (typeof intent[0]?.id !== 'string') throw new Error('intent missing');
    auditId = intent[0].id;
  } catch {
    return { ok: false, status: 503, code: 'audit_unavailable', message: 'Safety intent could not be recorded; action blocked.' };
  }
  const outcome = await executePower<T>({
    reg: registry,
    powerId: args.powerId,
    ownerId: args.owner.userId,
    confirmed: args.confirmed,
    store: {
      async read(ownerId) {
        if (ownerId !== args.owner.userId) return null;
        const rows = await db(args.owner, 'system_state', { select: 'kill,epoch,changed_at', owner_id: `eq.${ownerId}`, id: 'eq.1', limit: 1 });
        const row = rows[0];
        if (!row || typeof row.kill !== 'boolean' || !Number.isInteger(row.epoch) || row.epoch < 0) return null;
        return { kill: row.kill, epoch: row.epoch, changed_at: typeof row.changed_at === 'string' ? row.changed_at : '' };
      },
      async write() { throw new Error('connector runtime cannot change kill switch'); },
    },
    run: args.run,
    onDecisionLog: async (entry) => {
      await db(args.owner, 'decisions', { id: `eq.${auditId}` }, { method: 'PATCH', body: {
        result: entry.executed ? 'executed' : 'blocked',
        why: args.why,
      }, prefer: 'return=minimal' });
    },
  });
  if (!outcome.executed) {
    if (outcome.gate.mode === 'ask_confirm' && !args.confirmed) return { ok: false, status: 409, code: 'confirmation_required', message: 'Explicit confirmation is required for this L2 action.' };
    if (outcome.error) return { ok: false, status: 503, code: 'unavailable', message: 'Action failed safely; refresh status before retrying.' };
    return { ok: false, status: 403, code: 'forbidden', message: `Safety gate blocked the action: ${outcome.gate.reason}` };
  }
  return { ok: true, result: outcome.result as T };
}

export async function readJsonObject(request: Request, maxBytes = 12_000): Promise<Record<string, unknown> | null> {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > maxBytes) return null;
  try {
    const value = JSON.parse(raw);
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch { return null; }
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
