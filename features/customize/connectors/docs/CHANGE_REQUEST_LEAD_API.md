# CR-D3-B1-LEAD-API — Mount S11 handlers without new Vercel functions

**Owner:** LEAD / S00. **Squad:** S11. **Base:** exact `jarvis-repo-P31.zip` plus supplied merged-9 patch. **Status:** proposal only; no `api/`, `vercel.json` or contracts changes are included.

## Existing route/function constraint

P31 already rewrites `/api/tasks/:action` to the existing `api/tasks/index.ts` function. Reuse that one function; do not add any `api/` file and do not edit `vercel.json`. The current path is therefore `/api/tasks/<action>` and the rewrite passes `<action>` in the `action` query parameter.

## Required action routing

Import the following plain modules:

- `features/customize/connectors/src/handler.ts` — `handle(action, request, context)` for `skills.*`, `plugins.*`, and `connectors.*`.
- `features/system/api-management/src/handler.ts` — `handle(action, request, context)` for `api-keys.*`.

At the top of `dispatch()` in `api/tasks/index.ts`, after resolving `action` and checking method, but **before** calling `bodyJson()` or consuming the request body, route matching actions to the relevant handler. Pass `{ env: options.env ?? process.env, fetch: options.fetch ?? fetch }`. The feature handler performs `readOwnerSession` itself; do not pre-consume body or add a second auth flow. Preserve its returned response and rotated session cookie as-is.

Client action paths in these feature files:

- `POST /api/tasks/skills.list`, `.add`, `.update`, `.remove`
- `POST /api/tasks/plugins.list`, `.add`, `.enable`, `.remove`
- `POST /api/tasks/connectors.list`, `.add`, `.update`, `.permissions`, `.remove`
- `POST /api/tasks/api-keys.list`, `.revoke`

## Security contract

- `owner-runtime.ts` is plain module code; it does not become a Vercel function.
- All PostgREST requests use `SUPABASE_ANON_KEY` as `apikey` and the verified owner's bearer as `Authorization`. No service-role key is read or used.
- Owner-scoped queries include `owner_id=eq.<verified owner>` and remain subject to RLS. Client-supplied owner IDs are rejected/ignored.
- Mutation order is fixed: load registered powers -> write metadata-only intent decision -> call `executePower()` -> live kill-switch read inside executor -> mutate. Missing/unreadable powers, audit failure, kill ON/unreadable and L0/L1 levels fail closed.
- A write must supply `confirmed: true` only after an explicit user confirmation. Do not set it automatically.
- Connector/plugin write operations remain unavailable until S22 has approved the CR and the relevant power is explicitly elevated to L2. Future provider actions that contact a third party must use dedicated L2 + confirm powers.
- Never accept token, secret, password, API-key, prompt-body or free-form private text fields. No external URL is fetched by this bundle.
- `api-keys.list` selects only `id,provider,label,fingerprint,status,created_at,expires_at,revoked_at`. Never select ciphertext, nonce, auth tag or key material for the browser response.

## Required LEAD tests after mount

1. Verify all paths hit existing `api/tasks/index.ts`; `vercel.json` and API file count remain unchanged.
2. Verify owner A cannot read or mutate owner B records.
3. Verify requests use anon key + owner bearer only; no service-role variable or credential appears in client/network response.
4. Verify intent decision precedes kill read and mutation; audit write failure blocks; kill ON/unreadable blocks all plugin/connector writes.
5. Verify missing power and L0/L1 deny; L2 without confirmation returns 409; L2 with explicit confirm proceeds.
6. Verify secret-bearing/unknown request fields are rejected and never echoed/logged.
7. Test migration only after separate LEAD/DB approval. This CR does not authorize applying SQL.
