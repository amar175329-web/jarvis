# approvals
STATUS: built (list/revoke client and feature handler; LEAD mount, S12 producer/consumer integration, SQL/power acceptance pending)
OWNER: S22 BRAIN (approval safety policy). S12 owns automation definitions and execution; harness/safety enforce the gate.
WHAT IT IS: Owner-only list of one-time automation approvals, each bound to one automation ID and the exact SHA-256 definition hash that Amit approved.
WHAT IT CAN DO:
- List approval records with status, automation ID, complete definition hash, one-time flag, timestamps and status filter.
- Revoke only an active one-time approval after Amit explicitly confirms; the request includes both approval ID and exact definition hash.
- Require S12's producer to create approval rows only after its `approvals.create` L2 gate and metadata intent; the proposed DB trigger audits every owner-created row.
- Paginate by `(created_at,id)` keyset; no offset pagination or unbounded list.
- Keep an append-only metadata audit for approval revokes and (when S12 integrates the consume RPC) one-time consumption.
WHAT IT CANNOT DO / LIMITS:
- Cannot create or approve an automation from this page, execute an automation, or change its definition.
- No recurring/standing approval is issued by this bundle. A changed definition hash never inherits the old approval.
- No revoke, approval, or execution control is enabled while kill switch is ON or unreadable. The list may remain visible read-only while kill is ON; unreadable fails closed.
- No raw automation name, trigger text, action payload, user-entered content, secrets or personal details are written to audit metadata.
HOW IT WORKS: `src/handler.ts` exports plain `handle(action, request, context)` for LEAD. `approvals.list` reads the owner-scoped proposed `automation_approvals` table. `approvals.revoke` writes a generic decision intent, runs the registered L2 power through `executePower` (fresh kill read), then invokes `s22_revoke_automation_approval`, which atomically changes approval state and inserts `activity_log`. `src/api-client.ts` uses the existing shared `/api/tasks/:action` rewrite; `ui/ApprovalsPage.tsx` displays one-time records and a two-step revoke action.
INPUTS / OUTPUTS: `approvals.list({before?,limit?,state?})`; `approvals.revoke({id,definition_hash,confirmed:true})`. No-store `{ok,data}` envelopes; list pages include a keyset cursor and kill state.
USES / USED BY: Uses `features.system.safety-center`, `packages.brain`, `packages.harness`, `packages.safety`, and `api.auth`. S12 must call `s22_consume_automation_approval` immediately before a single execution and must provide the exact definition hash; a changed hash or consumed/revoked/expired approval is rejected.
POWER LEVEL & CONFIRMATION: `approvals.read` requested L4/max4, reversible/no personal tags. `approvals.revoke` requested L2/max2, `needs_confirm=true`, personal-tagged and irreversible. S12 remains responsible for its own registered automation execution gate.
EXAMPLES: One-time approval for automation UUID X and hash H authorizes only one run whose current canonical definition hashes to H. If the automation is edited to hash H2, H does not authorize H2. Amit can revoke H only while it remains approved and unexpired.
KNOWN ISSUES: P31 does not have an automation-approval table or canonical-definition hash contract. The SQL is proposal-only under `docs/d4-bundle1/0093_d4_safety_approvals_proposal.sql`; S12 must confirm the canonical JSON/hash definition and mount creation/consumption in its existing server route. LEAD must mount the two read/revoke actions. Browser and 390px visual tests are NOT RUN.
CHANGE LOG:
- 2026-11-27: D4 Bundle 1 one-time hash-bound approvals list/revoke added; no automation engine changes. Owner: S22.
