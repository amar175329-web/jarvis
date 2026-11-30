import { db, fail, jsonResponse, readJsonObject, resolveOwner, runGatedMutation, preserveSession, isUuid } from '../../../customize/connectors/src/owner-runtime.ts';
import { safeVaultRecord, VAULT_PUBLIC_COLUMNS } from './safe-fields.mjs';

/** Plain handler only. LEAD mounts this into the existing shared API function. */
export async function handle(action: string, request: Request, context: { env?: Record<string, string | undefined>; fetch?: typeof fetch } = {}): Promise<Response> {
  if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');
  const resolved = await resolveOwner(request, context);
  if (!resolved.ok) return resolved.response;
  const owner = resolved.owner;
  try {
    if (action === 'api-keys.list') {
      const listBody = await readJsonObject(request);
      if (!listBody || Object.keys(listBody).length !== 0) return preserveSession(fail(400, 'bad_request', 'List requests accept an empty JSON object only.'), owner);
      const rows = await db(owner, 'api_key_vault', {
        select: VAULT_PUBLIC_COLUMNS,
        owner_id: `eq.${owner.userId}`,
        order: 'created_at.desc',
        limit: 100,
      });
      return preserveSession(jsonResponse(200, { ok: true, data: { items: rows.map(safeVaultRecord).filter(Boolean), actionsBlocked: false } }), owner);
    }
    if (action === 'api-keys.revoke') {
      const body = await readJsonObject(request);
      if (!body || Object.keys(body).some((key) => !['id', 'confirmed'].includes(key)) || !isUuid(body.id)) {
        return preserveSession(fail(400, 'bad_request', 'Only a credential record id and confirmed flag are accepted.'), owner);
      }
      const result = await runGatedMutation({
        owner,
        powerId: 'api-key.revoke',
        why: 'Owner requested API credential revocation.',
        confirmed: body.confirmed === true,
        run: async () => {
          const rows = await db(owner, 'api_key_vault', {
            id: `eq.${body.id}`,
            owner_id: `eq.${owner.userId}`,
          }, { method: 'PATCH', body: { revoked_at: new Date().toISOString(), status: 'revoked' }, prefer: 'return=representation' });
          if (!rows[0]) throw new Error('credential record not found');
          return safeVaultRecord(rows[0]);
        },
      });
      return preserveSession(result.ok ? jsonResponse(200, { ok: true, data: result.result }) : fail(result.status, result.code, result.message), owner);
    }
    return preserveSession(fail(404, 'not_found', 'Unknown API Management action.'), owner);
  } catch {
    return preserveSession(fail(503, 'unavailable', 'API credential metadata is unavailable. The vault proposal must be reviewed/applied first.'), owner);
  }
}
