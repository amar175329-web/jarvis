# CR-D4-B1-API — Safety Center + Approvals action mount

**Owner:** LEAD mounts; S22 owns policy and feature handlers. **Base:** P31 + LEAD merged-9.
**Status:** Contract request only. No file under `api/` is changed in this bundle.

## 1. Mount constraint

Mount the exported plain functions `handle(action, request, context)` from:

- `features/system/safety-center/src/handler.ts`
- `command-center/approvals/src/handler.ts`

inside the existing shared API action dispatcher, preferably `api/tasks/index.ts` where the current `/api/tasks/:action` rewrite already lands. Do not create a new `api/` file, modify `vercel.json`, add another serverless function, or change `packages/contracts/`. Route dispatch remains LEAD-owned. The UI clients use POST `/api/tasks/<action>` and depend on the existing rewrite.

Actions:

- `safety-center.status`
- `safety-center.powers.list`
- `safety-center.power-level.set`
- `safety-center.audit.list`
- `approvals.list`
- `approvals.revoke`

## 2. Authentication and kill sequence

- Resolve owner using existing `readOwnerSession` and the owner session cookie/bearer.
- All PostgREST calls use only `SUPABASE_ANON_KEY` as `apikey` and the resolved owner's bearer JWT in `Authorization`. Never use `service_role`, a secret or an elevated API key.
- Never accept a client-supplied owner ID. Filter rows with `owner_id = auth.uid()`; RLS remains enabled and forced.
- Read kill status from the owner-scoped `system_state` row. Missing, malformed or unreadable state is UNREADABLE and fails closed.
- Status/list operations may return a safe read-only projection while kill is ON; they must return `controls_enabled:false`. If kill is unreadable, return 503 and keep every UI control disabled.
- Every mutation requires a fresh metadata-only intent row in `decisions`, then calls `executePower` with the registered mutation power. `executePower` reads the live kill switch at the final pre-mutation gate. Do not cache kill state. ON/unreadable denies.
- Both UI and server require `confirmed:true` after Amit explicitly acts. No implicit confirmation, silent retries, voice silence or background approval.

## 3. Request/response shapes

All routes are POST, JSON, no-store. Standard envelope is `{ "ok": true, "data": ... }` or `{ "ok": false, "error": { "code": "...", "message": "..." } }`.

### `safety-center.status`

Request `{}`. Response `{ kill: { state: "off"|"on"|"unreadable", epoch: number|null, changed_at: string|null }, controls_enabled: boolean }`.

### `safety-center.powers.list`

Request `{ "limit": 40, "after": "power.id" }` (`after` optional, limit 1..80). Query owner-visible powers ordered by `id.asc`, next page uses `id=gt.<last id>`. Return `{ items, next_cursor, kill, controls_enabled }`. Each item contains only `id`, `name`, `owner_squad`, `power_class` (`A|B|C`), `autonomy_current`, effective `max_level`, `registry_max_level`, `reversible`, `personal_or_irreversible`, and `needs_confirm`.

### `safety-center.power-level.set`

Request `{ "power_id": "tasks.create", "level": 2, "confirmed": true }`. Validate L0..L4, target ownership, effective class cap and database `max_level`. The cap is Class A=4, B=3, C=2, further capped by DB max; personal-tagged or irreversible powers can never exceed L2. Only `autonomy_current` changes; never `max_level` or registry. Record intent `{power_id:"safety-center.power-level.update",request:"safety-center.power-level.update",why:"Owner requested a power autonomy level change."}` with no user text. Run `safety-center.power-level.update` via `executePower`, then call `rpc/s22_set_power_level_with_audit` with `p_power_id`, `p_level`, `p_decision_id`. RPC rechecks kill, caps, owner and intent and inserts the activity row in the same transaction. Return `{ power, kill, controls_enabled:true }`.

### `safety-center.audit.list`

Request `{ "limit": 30, "before": { "ts": "ISO timestamp", "id": "bigint id" } }`. Owner filter, `order=ts.desc,id.desc`; keyset predicate `(ts < cursor.ts) OR (ts = cursor.ts AND id < cursor.id)`. Return sanitized metadata only, `next_cursor`, and kill status. Never select raw requests or why fields from `decisions`.

### `approvals.list`

Request `{ "limit": 30, "before": { "created_at": "ISO timestamp", "id": "uuid" }, "state": "approved" }` (cursor/state optional). Query owner-visible `automation_approvals`, order `(created_at desc,id desc)`, use matching tuple keyset predicate. Return `{ items, next_cursor, kill, controls_enabled }`. Item fields: `id`, `automation_id`, `definition_hash`, `state`, `one_time`, `approved_at`, `expires_at`, `consumed_at`, `revoked_at`, `created_at`. The exact full SHA-256 hash must remain bound to the approval; do not match by automation ID alone.

### `approvals.revoke`

Request `{ "id": "approval UUID", "definition_hash": "64 lowercase hex", "confirmed": true }`. Require kill OFF, existing registered `approvals.revoke` at L2/max2 with `needs_confirm=true`, exact owner row/hash, `one_time=true`, `state=approved`, and unexpired approval. Write metadata-only decision intent; call `executePower`; then `rpc/s22_revoke_automation_approval` with `p_approval_id`, exact `p_definition_hash`, and `p_decision_id`. RPC locks row, rechecks kill/hash/state/expiry/owner, updates state and inserts activity log atomically. A mismatch, reused, expired, consumed or revoked approval is denied.

## 4. One-time approval contract for S12

The proposed `s22_consume_automation_approval` RPC is not mounted by this bundle. S12 must call it immediately before a single automation run, using the exact canonical current-definition SHA-256 hash. For approval creation, S12 must pass through its registered `approvals.create` L2 power gate, write an `approvals.create` intent at level 2, then insert an `automation_approvals` row with `state='approved'`, `one_time=true`, and the current canonical hash. The proposed DB trigger rejects missing intent/kill-OFF failures and writes `approvals.create` to `activity_log` atomically. It atomically transitions only matching `approved` + `one_time` rows to `consumed`, rejects hash drift/replay/expiry/revoke, rechecks kill and writes a metadata audit row. S12 must define canonical serialization and hashing in its own CR; a changed definition cannot inherit an approval.

## 5. Audit/privacy requirements

- Every successful power-level mutation and approval revoke is written to existing `activity_log` inside the same SQL transaction as its state mutation.
- Every mutation first writes a generic metadata-only `decisions` intent. Audit failure blocks the mutation.
- Audit detail allow-list: power ID, from/to numeric level, status, automation UUID and SHA-256 definition hash only. No automation title/steps, prompts, payloads, trigger text, personal values, credentials, phone, health, finance or raw body.
- `approvals.consume` audit is written by the proposed RPC when S12 uses it.
- Do not send any new data to telemetry or logs outside these allow-lists.

## 6. Database and registry dependencies

- SQL is proposal-only at `0093_d4_safety_approvals_proposal.sql`; do not put it in `packages/db/migrations/` or apply it until S00/LEAD/S12/S22 acceptance.
- Power seed changes are a separate `CHANGE_REQUEST_POWERS.md`; do not edit `self/registry/*.json`, `packages/brain/data/powers.seed.json`, or any registry export in this patch.
- Existing `activity_log`, `decisions`, `powers`, `system_state` policies stay untouched. New `automation_approvals` proposal explicitly enables and forces RLS and defines owner-only policy.

## 7. Acceptance tests required after LEAD mount/SQL

Owner isolation; missing/malformed kill row; kill ON/unreadable; final kill read after intent; audit intent failure; RPC atomic rollback; Class A/B/C caps; personal/irreversible L2 hard cap; max_level clamp; unknown power deny; exact definition hash; definition drift; one-time consume replay; revoke consumed/expired/revoked; cursor ties; no secret/service key; UI controls disabled on ON/unreadable; 390px viewport. Until performed, mark all backend/browser/DB acceptance checks NOT RUN.
