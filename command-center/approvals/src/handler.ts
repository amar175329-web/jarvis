import { makeRegistry, type Power } from '../../../packages/brain/src/power-registry.ts';
import { gate } from '../../../packages/brain/src/gate.ts';
import {
  runtimeConfig, resolveOwner, readBody, dbRows, readKillView,
  recordIntent, runConfirmedPower, fail, success, withCookie,
  type HandlerContext, type Owner, type Config,
} from '../../../features/system/safety-center/src/runtime.ts';

export const actions = ['approvals.list', 'approvals.revoke'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HASH = /^[0-9a-f]{64}$/i;
const MAX_PAGE = 80;

type Cursor = { created_at: string; id: string };
function isCursor(value: unknown): value is Cursor {
  if (!value || typeof value !== 'object') return false;
  const c = value as Record<string, unknown>;
  return typeof c.created_at === 'string' && Number.isFinite(Date.parse(c.created_at))
    && typeof c.id === 'string' && UUID.test(c.id);
}
function safeApproval(row: Record<string, any>) {
  return {
    id: String(row.id),
    automation_id: String(row.automation_id),
    definition_hash: String(row.definition_hash).toLowerCase(),
    state: row.state === 'approved' && typeof row.expires_at === 'string' && Date.parse(row.expires_at) <= Date.now()
      ? 'expired'
      : (['approved', 'revoked', 'consumed', 'expired'].includes(String(row.state)) ? row.state : 'unknown'),
    one_time: row.one_time === true,
    approved_at: String(row.approved_at),
    expires_at: typeof row.expires_at === 'string' ? row.expires_at : null,
    consumed_at: typeof row.consumed_at === 'string' ? row.consumed_at : null,
    revoked_at: typeof row.revoked_at === 'string' ? row.revoked_at : null,
    created_at: String(row.created_at),
  };
}
async function readApprovalPower(config: Config, owner: Owner) {
  const rows = await dbRows(config, owner, 'powers', {
    select: 'id,name,owner_squad,autonomy_default,autonomy_current,max_level,needs_confirm,reversible,tags',
    owner_id: `eq.${owner.user.id}`, id: 'eq.approvals.read', limit: '1',
  });
  if (!rows[0]) return null;
  const registry = makeRegistry(rows as Power[]);
  return gate(registry, 'approvals.read', 'off').mode === 'deny' ? null : rows[0];
}

export async function handle(action: string, request: Request, context: HandlerContext = {}): Promise<Response> {
  if (!(actions as readonly string[]).includes(action)) return fail(404, 'not_found', 'Unknown approvals action.');
  if (request.method !== 'POST') return fail(405, 'bad_request', 'Use POST.');
  const config = runtimeConfig(context);
  if (!config) return fail(503, 'unavailable', 'Approvals API unavailable; controls remain disabled.');
  const auth = await resolveOwner(request, context, config);
  if (!auth.ok) return withCookie(auth.response, auth.clearCookie);
  const owner = auth.owner;
  const body = await readBody(request);
  if (!body) return withCookie(fail(400, 'bad_request', 'Invalid request body.'), owner.setCookie);

  const kill = await readKillView(config, owner);
  if (kill.state === 'unreadable') {
    return withCookie(fail(503, 'safety_unavailable', 'Kill switch read nahi ho paayi; controls disabled hain.'), owner.setCookie);
  }
  try {
    const readPower = await readApprovalPower(config, owner);
    if (!readPower) return withCookie(fail(403, 'forbidden', 'approvals.read power registered nahi hai.'), owner.setCookie);

    switch (action) {
      case 'approvals.list': {
        const limit = body.limit === undefined ? 30 : Number(body.limit);
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE) {
          return withCookie(fail(400, 'bad_request', `limit 1..${MAX_PAGE} hona chahiye.`), owner.setCookie);
        }
        if (body.before !== undefined && !isCursor(body.before)) {
          return withCookie(fail(400, 'bad_request', 'before cursor invalid hai.'), owner.setCookie);
        }
        const query: Record<string, string> = {
          select: 'id,automation_id,definition_hash,state,one_time,approved_at,expires_at,consumed_at,revoked_at,created_at',
          owner_id: `eq.${owner.user.id}`,
          order: 'created_at.desc,id.desc',
          limit: String(limit + 1),
        };
        if (isCursor(body.before)) {
          query.or = `(created_at.lt.${body.before.created_at},and(created_at.eq.${body.before.created_at},id.lt.${body.before.id}))`;
        }
        if (typeof body.state === 'string') {
          if (!['approved', 'revoked', 'consumed', 'expired'].includes(body.state)) {
            return withCookie(fail(400, 'bad_request', 'state filter invalid hai.'), owner.setCookie);
          }
          query.state = `eq.${body.state}`;
        }
        const rows = await dbRows(config, owner, 'automation_approvals', query);
        const page = rows.slice(0, limit);
        const last = page[page.length - 1];
        const next_cursor = rows.length > limit && last
          ? { created_at: String(last.created_at), id: String(last.id) }
          : null;
        return withCookie(success({ items: page.map(safeApproval), next_cursor, kill, controls_enabled: kill.state === 'off' }), owner.setCookie);
      }

      case 'approvals.revoke': {
        const approvalId = body.id;
        const definitionHash = body.definition_hash;
        if (typeof approvalId !== 'string' || !UUID.test(approvalId)
          || typeof definitionHash !== 'string' || !HASH.test(definitionHash)
          || body.confirmed !== true) {
          return withCookie(fail(400, 'bad_request', 'id, exact definition_hash aur confirmed:true required hain.'), owner.setCookie);
        }
        if (kill.state !== 'off') {
          return withCookie(fail(kill.state === 'on' ? 423 : 503, kill.state === 'on' ? 'kill_switch_on' : 'safety_unavailable', 'Kill switch ON/unreadable hai; revoke disabled hai.'), owner.setCookie);
        }
        const decisionId = await recordIntent(config, owner, 'approvals.revoke', 'Owner explicitly revoked a one-time automation approval.');
        const result = await runConfirmedPower({
          config, owner, powerId: 'approvals.revoke', decisionId,
          run: async () => {
            const rows = await dbRows(config, owner, 'rpc/s22_revoke_automation_approval', {}, {
              method: 'POST',
              body: { p_approval_id: approvalId, p_definition_hash: definitionHash.toLowerCase(), p_decision_id: decisionId },
              prefer: 'return=representation',
            });
            if (!rows[0]) throw new Error('approval revoke returned no row');
            return safeApproval(rows[0]);
          },
        });
        if (!('ok' in result)) return withCookie(fail(result.status, result.code, result.message), owner.setCookie);
        return withCookie(success({ approval: result.result, kill, controls_enabled: true }), owner.setCookie);
      }
      default:
        return withCookie(fail(404, 'not_found', 'Approvals action nahi mila.'), owner.setCookie);
    }
  } catch {
    return withCookie(fail(503, 'unavailable', 'Approvals request complete nahi hui.'), owner.setCookie);
  }
}
