# safety-center
STATUS: built (client + feature handler; LEAD mount and SQL/power acceptance pending)
OWNER: S22 BRAIN (policy). Enforcement = packages/harness; kill switch = packages/safety.
WHAT IT IS: Safety Center: owner-scoped kill-switch status, complete paginated power registry, capped autonomy level controls, and metadata-only Safety/Approvals audit history.
WHAT IT CAN DO:
- Show kill-switch state as OFF, ON, or UNREADABLE. ON/unreadable never exposes a mutation path; the page keeps its status and read-only view while all interactive controls are disabled.
- List every owner-visible registered power with name, ID, owner squad, Class A/B/C, current L0-L4, effective max level and reversible/personal cap metadata.
- Change only `autonomy_current`, never `max_level`, through `safety-center.power-level.set`, with explicit owner confirmation, a metadata-only decision intent, `executePower`, a fresh fail-closed kill read, and the owner-invoker `s22_set_power_level_with_audit` RPC.
- Read paginated safety/approval activity using `(ts,id)` keyset pagination. Power listing uses `id` keyset pagination.
WHAT IT CANNOT DO / LIMITS:
- Never turns the kill switch ON or OFF; Safety Center is not a kill-switch control surface.
- Never raises a power above the database `max_level`, Class A=4, Class B=3, Class C=2, or the hard L2 ceiling for any personal-tagged or irreversible power.
- Does not register/seed powers, mutate the shared registry, alter contracts, mount an API route, or apply SQL.
- Device pairing, voice and backup engines are not implemented here. Existing `device.pair` remains confirmation-gated with max L2; export/share/backup operations are Class C. Voice silence is never confirmation.
HOW IT WORKS: `src/policy.ts` applies the A/B/C class rules and effective cap. `src/runtime.ts` resolves the owner session, uses only `SUPABASE_ANON_KEY` plus the owner bearer, reads the kill switch fail-closed, writes generic intent metadata, and calls `executePower`. `src/handler.ts` exports the plain `handle(action, request, context)` interface for LEAD to mount in the existing shared API route. `src/api-client.ts` calls existing `/api/tasks/:action` routing. `ui/SafetyCenterPage.tsx` renders the 390px-safe page and polls status; it never toggles kill. `docs/d4-bundle1/0093_d4_safety_approvals_proposal.sql` is proposal-only and not in the migration directory.
INPUTS / OUTPUTS: `safety-center.status`; `safety-center.powers.list({after?,limit?})`; `safety-center.audit.list({before?,limit?})`; `safety-center.power-level.set({power_id,level,confirmed:true})`. Responses are no-store `{ok,data}` envelopes. Lists return `items` plus opaque keyset cursor and kill state.
USES / USED BY: Uses `api.auth`, `packages.brain`, `packages.harness`, `packages.safety`, and the metadata allow-list approach from `features.core-workspace.activity-logs`. LEAD mounts the handler; S22 accepts power seed changes; S00/LEAD reviews the SQL proposal.
POWER LEVEL & CONFIRMATION: Read uses `safety-center.read` (requested L4/max4, reversible, no personal tags). Level changes use `safety-center.power-level.update` (requested L2/max2, confirmation required, personal-tagged/irreversible). Unknown/missing powers, audit-intent failure, kill ON, or kill unreadable fail closed.
EXAMPLES: Amit changes `tasks.create` from L2 to L3 only when its registered max is at least L3 and it is Class B; a personal or irreversible power can never be raised above L2 even if a malformed row claims a higher cap.
KNOWN ISSUES: LEAD must mount actions in the existing shared `api/tasks/index.ts` dispatcher; S22 must accept the power CR; SQL proposal `0093` must be reviewed and applied by the owning migration process; browser and 390px visual tests remain explicitly NOT RUN until dependencies/browser are available.
CHANGE LOG:
- 2026-11-27: D4 Bundle 1 implementation added on P31 + merged-9; Folder-First docs reviewed before code. Owner: S22.
