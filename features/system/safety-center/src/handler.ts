import { makeRegistry, type Power } from '../../../../packages/brain/src/power-registry.ts';
import { gate } from '../../../../packages/brain/src/gate.ts';
import {
  runtimeConfig, resolveOwner, readBody, dbRows, readKillView, safePowerRow, safeAuditRow,
  recordIntent, runConfirmedPower, fail, success, withCookie,
  type HandlerContext, type Owner, type Config,
} from './runtime.ts';

export const actions = [
  'safety-center.status',
  'safety-center.powers.list',
  'safety-center.power-level.set',
  'safety-center.audit.list',
] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LEVEL = (n: unknown): n is number => Number.isInteger(n) && Number(n) >= 0 && Number(n) <= 4;
const MAX_PAGE = 80;

function validCursor(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 160 && /^[a-z0-9.-]+$/i.test(value);
}
function validAuditCursor(value: unknown): value is { ts: string; id: string } {
  if (!value || typeof value !== 'object') return false;
  const cursor = value as Record<string, unknown>;
  return typeof cursor.ts === 'string' && Number.isFinite(Date.parse(cursor.ts))
    && typeof cursor.id === 'string' && /^\d{1,20}$/.test(cursor.id);
}
async function readPowerRegistry(config: Config, owner: Owner, powerId: string) {
  const rows = await dbRows(config, owner, 'powers', {
    select: 'id,name,owner_squad,description,autonomy_default,autonomy_current,max_level,needs_confirm,reversible,tags',
    owner_id: `eq.${owner.user.id}`, id: `eq.${powerId}`, limit: '1',
  });
  if (!rows[0]) return null;
  const registry = makeRegistry(rows as Power[]);
  const decision = gate(registry, powerId, 'off');
  return decision.mode === 'deny' ? null : registry;
}
async function readGate(config: Config, owner: Owner) {
  try {
    const registry = await readPowerRegistry(config, owner, 'safety-center.read');
    return registry ? null : { status: 403, code: 'forbidden', message: 'safety-center.read power registered nahi hai.' };
  } catch {
    return { status: 503, code: 'unavailable', message: 'Power registry unavailable; read blocked.' };
  }
}

export async function handle(action: string, request: Request, context: HandlerContext = {}): Promise<Response> {
  if (!(actions as readonly string[]).includes(action)) return fail(404, 'not_found', 'Unknown Safety Center action.');
  if (request.method !== 'POST') return fail(405, 'bad_request', 'Use POST.');
  const config = runtimeConfig(context);
  if (!config) return fail(503, 'unavailable', 'Safety Center API unavailable; controls remain disabled.');
  const auth = await resolveOwner(request, context, config);
  if (!auth.ok) return withCookie(auth.response, auth.clearCookie);
  const owner = auth.owner;
  const body = await readBody(request);
  if (!body) return withCookie(fail(400, 'bad_request', 'Invalid request body.'), owner.setCookie);

  const readError = await readGate(config, owner);
  if (readError) return withCookie(fail(readError.status, readError.code, readError.message), owner.setCookie);
  const kill = await readKillView(config, owner);
  if (kill.state === 'unreadable') {
    return withCookie(fail(503, 'safety_unavailable', 'Kill switch read nahi ho paayi; controls disabled hain.'), owner.setCookie);
  }

  try {
    switch (action) {
      case 'safety-center.status':
        return withCookie(success({ kill, controls_enabled: kill.state === 'off' }), owner.setCookie);

      case 'safety-center.powers.list': {
        const limit = body.limit === undefined ? 40 : Number(body.limit);
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE) {
          return withCookie(fail(400, 'bad_request', `limit 1..${MAX_PAGE} hona chahiye.`), owner.setCookie);
        }
        if (body.after !== undefined && !validCursor(body.after)) {
          return withCookie(fail(400, 'bad_request', 'after cursor invalid hai.'), owner.setCookie);
        }
        const query: Record<string, string> = {
          select: 'id,name,owner_squad,description,autonomy_current,max_level,needs_confirm,reversible,tags',
          owner_id: `eq.${owner.user.id}`,
          order: 'id.asc',
          limit: String(limit + 1),
        };
        if (typeof body.after === 'string') query.id = `gt.${body.after}`;
        const rows = await dbRows(config, owner, 'powers', query);
        const page = rows.slice(0, limit);
        const next_cursor = rows.length > limit ? String(page[page.length - 1]?.id) : null;
        return withCookie(success({
          items: page.map(safePowerRow), next_cursor,
          kill, controls_enabled: kill.state === 'off',
        }), owner.setCookie);
      }

      case 'safety-center.power-level.set': {
        if (kill.state !== 'off') {
          return withCookie(fail(423, 'kill_switch_on', 'Kill switch ON hai; power controls disabled hain.'), owner.setCookie);
        }
        const powerId = body.power_id;
        const newLevel = body.level;
        if (typeof powerId !== 'string' || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(powerId) || !LEVEL(newLevel) || body.confirmed !== true) {
          return withCookie(fail(400, 'bad_request', 'power_id, L0-L4 level aur confirmed:true required hain.'), owner.setCookie);
        }
        const targetRows = await dbRows(config, owner, 'powers', {
          select: 'id,name,owner_squad,description,autonomy_current,max_level,needs_confirm,reversible,tags',
          owner_id: `eq.${owner.user.id}`, id: `eq.${powerId}`, limit: '1',
        });
        const target = targetRows[0];
        if (!target) return withCookie(fail(404, 'not_found', 'Power nahi mila.'), owner.setCookie);
        const projection = safePowerRow(target);
        if (newLevel > projection.max_level || (projection.personal_or_irreversible && newLevel > 2)) {
          return withCookie(fail(403, 'level_cap', 'Yeh level is power ki safety cap se upar hai.'), owner.setCookie);
        }
        const decisionId = await recordIntent(config, owner, 'safety-center.power-level.update', 'Owner requested a power autonomy level change.');
        const result = await runConfirmedPower({
          config, owner, powerId: 'safety-center.power-level.update', decisionId,
          run: async () => {
            const rows = await dbRows(config, owner, 'rpc/s22_set_power_level_with_audit', {}, {
              method: 'POST',
              body: { p_power_id: powerId, p_level: newLevel, p_decision_id: decisionId },
              prefer: 'return=representation',
            });
            if (!rows[0]) throw new Error('power level update returned no row');
            return safePowerRow(rows[0]);
          },
        });
        if (!('ok' in result)) return withCookie(fail(result.status, result.code, result.message), owner.setCookie);
        return withCookie(success({ power: result.result, kill, controls_enabled: kill.state === 'off' }), owner.setCookie);
      }

      case 'safety-center.audit.list': {
        const limit = body.limit === undefined ? 30 : Number(body.limit);
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE) {
          return withCookie(fail(400, 'bad_request', `limit 1..${MAX_PAGE} hona chahiye.`), owner.setCookie);
        }
        if (body.before !== undefined && !validAuditCursor(body.before)) {
          return withCookie(fail(400, 'bad_request', 'before cursor invalid hai.'), owner.setCookie);
        }
        const query: Record<string, string> = {
          select: 'id,ts,actor,action,target,detail,decision_id,ok',
          owner_id: `eq.${owner.user.id}`,
          action: 'in.(safety-center.power-level.set,approvals.create,approvals.revoke,approvals.consume)',
          order: 'ts.desc,id.desc',
          limit: String(limit + 1),
        };
        if (validAuditCursor(body.before)) {
          query.or = `(ts.lt.${body.before.ts},and(ts.eq.${body.before.ts},id.lt.${body.before.id}))`;
        }
        const rows = await dbRows(config, owner, 'activity_log', query);
        const page = rows.slice(0, limit);
        const last = page[page.length - 1];
        const next_cursor = rows.length > limit && last ? { ts: String(last.ts), id: String(last.id) } : null;
        return withCookie(success({ items: page.map(safeAuditRow), next_cursor, kill }), owner.setCookie);
      }
      default:
        return withCookie(fail(404, 'not_found', 'Safety Center action nahi mila.'), owner.setCookie);
    }
  } catch {
    return withCookie(fail(503, 'unavailable', 'Safety Center request complete nahi hui; controls disabled hain.'), owner.setCookie);
  }
}
