# D4 Bundle 1 — Safety Center + Approvals

**Status: PARTIAL — feature code and UI delivered; production integration gates remain open.**

**Base:** `jarvis-repo-P31.zip` with `LEAD_MERGED_9_PATCHES_on_P31.patch` applied first. The incremental D4 patch is generated against that combined tree.

## Scope selected from Team Pack

The Team Pack does not contain a separately labelled D4 specification. Bundle 1 scope was resolved from `PENDING_PROMPTS.md` / S22 policy, `MASTER_CONTEXT.md`, `command-center/policies/S22_POLICY.md`, and the requested D4 description.

- **Safety Center:** live kill-switch status; paginated owner-visible power list with name, ID, Class A/B/C, current level, effective maximum and registry maximum; Amit's owner-session level control; metadata-only Safety/Approvals audit view.
- **Approvals:** paginated one-time automation approvals bound to an exact 64-character SHA-256 definition hash; two-step revoke; server verifies approval ID and exact hash.
- **Device pairing:** safety boundary only. Existing `device.pair` remains irreversible/Class C and max L2 with confirmation. No pairing implementation.
- **Voice:** S22 Hindi confirmation boundary only: `हाँ`, `हां`, `कर दो`, `करदो`, `भेज दो`, `भेजदो` may count as yes; `नहीं`, `ना`, `मत करो`, `रुको` are no; silence/anything else is not yes. No STT/TTS implementation.
- **Backup:** export/share/backup or restore operations are Class C and at most L2. No backup/restore engine implementation.

## Delivered

1. Folder-First updates were made in `features/system/safety-center/` and `command-center/approvals/`: existing `KNOWLEDGE.md` and `manifest.json` updated before adding feature code.
2. `features/system/safety-center/src/handler.ts` exports `handle(action, request, context)` for `safety-center.status`, `safety-center.powers.list`, `safety-center.power-level.set`, and `safety-center.audit.list`.
3. `command-center/approvals/src/handler.ts` exports the same plain interface for `approvals.list` and `approvals.revoke`.
4. Power classification enforces Class A L4, Class B L3, Class C L2, always clamped to DB `max_level`; personal-tagged and irreversible powers never exceed L2. The page displays both effective and registry maxima.
5. Approvals show the full definition hash and only permit a confirmed revoke when the owner row, approval ID, one-time state, expiry and exact hash match.
6. Mutation handlers use owner authentication, anon key + owner bearer, metadata-only decision intent, `executePower` and a fresh fail-closed kill read. SQL proposal RPCs recheck kill and write activity audit in the same transaction as the data change.
7. Both pages poll kill status. ON keeps safe read-only projections visible but disables all interactive page controls; UNREADABLE fails closed and leaves controls disabled. The global kill switch is read-only on these pages; no kill-switch toggle was performed.
8. App navigation includes Safety Center and Approvals. Styles include 390px-safe wrapping/min-width/overflow constraints; no browser visual PASS is claimed.

## API / DB / power change requests

- `CHANGE_REQUEST_API.md` gives LEAD the exact existing-dispatcher mount actions. No new `api/` file is added.
- `CHANGE_REQUEST_POWERS.md` requests S22 registration of the required read/mutation powers. No seed, registry or generated registry file is edited.
- `0093_d4_safety_approvals_proposal.sql` proposes `automation_approvals`, owner-only RLS with ENABLE + FORCE, keyset indexes, guarded one-time state transitions, owner-invoker RPCs and metadata audit. It is outside `packages/db/migrations/` and was not applied.
- S12 must define canonical automation serialization/hash semantics and mount approval creation/consumption in its own accepted route. The consume RPC is proposal-only and not mounted by this bundle.

## Safety boundaries retained

- API code uses only `SUPABASE_ANON_KEY` and the resolved owner's bearer JWT. No service-role/elevated key, secret or client-supplied owner ID is used.
- No file under `api/` is changed. `vercel.json`, `packages/contracts/`, `self/registry/*.json`, `packages/brain/data/powers.seed.json`, and `packages/db/migrations/` are untouched.
- No kill-switch state was toggled or written by this work.
- No migration, power seed or API route was applied/mounted.

## Checks actually run

| Check | Result |
|---|---|
| `git apply --check LEAD_MERGED_9_PATCHES_on_P31.patch` against freshly extracted P31 | **PASS** |
| Apply merged-9 patch to clean P31 tree | **PASS** |
| `node --experimental-strip-types --test features/system/safety-center/tests/*.test.mjs` | **PASS — 16 passed, 0 failed, 0 skipped** |
| Strict TypeScript check for the two feature UI pages, using temporary `/tmp/d4-react-shim.d.ts` | **PASS — exit 0, no diagnostics** |
| Strict TypeScript check for the two feature handlers, using temporary `/tmp/d4-react-shim.d.ts` | **PASS — exit 0, no diagnostics** |
| App baseline tests using `node --experimental-strip-types --test tests/kill-switch-policy.test.mjs tests/chat.test.mjs tests/owner-lock.test.mjs` from `app/` | **PASS — 13 passed, 0 failed, 0 skipped** |
| Folder/manifest registry validation in a disposable copy (`register.ts`, then `check.ts`) | **PASS — 170 units, 40 containers; only the disposable copy's generated registry files were rewritten** |
| D4 incremental patch `git apply --check` after merged-9 is applied to fresh P31 | **PASS — verified on a fresh P31 extract after applying merged-9 first** |

The default app test command was also attempted earlier and hit Node 22.16's `.ts` loader limitation (2 tests did not load). The type-stripping invocation above passed. Root `npm run check` was blocked by Node 22.16.0; the repository package engine requires Node >=22.18. A direct checker invocation with type stripping also reported five stale generated registry outputs; the protected registry files were not changed. A disposable copy regenerated them and passed its check.

## NOT RUN — do not treat as PASS

- LEAD mount into existing `api/tasks/index.ts`: **NOT RUN**.
- S22 acceptance and registration of the five requested powers: **NOT RUN**.
- SQL proposal 0093 applied or parsed/executed against PostgreSQL; RLS, grants, triggers and transaction rollback integration: **NOT RUN**.
- S12 canonical hash contract, creation, exact-hash consume and replay integration: **NOT RUN**.
- Live Supabase owner-isolation/API tests, audit failure injection, and kill-switch ON/unreadable against a real database: **NOT RUN**.
- Browser/component tests, 390px screenshot/overflow verification and mobile device test: **NOT RUN**.
- `npm ci`, full Vite production build and full repository test suite: **NOT RUN**.

## Memory updated (7 points)

*Project knowledge files and this report were updated; no account/private memory was changed.*

1. D4 Bundle 1 scope is Safety Center + Approvals, with limited device-pairing, voice-confirmation and backup safety touchpoints only.
2. Class A is read-own-data, capped at L4; Class B is small reversible change, capped at L3; Class C is delete/export/external sharing/sensitive or irreversible work, capped at L2.
3. Database `max_level` is always respected; personal-tagged and irreversible powers have a hard L2 ceiling.
4. Kill switch ON locks every interactive control; missing, malformed or unreadable kill state fails closed. Safety Center does not toggle kill.
5. Automation approvals are one-time and tied to both automation ID and the exact canonical definition SHA-256 hash; definition drift cannot inherit approval.
6. Audit records contain only allow-listed metadata and no automation content, raw user text, secrets or private values.
7. Device pairing remains confirmation-gated at L2; voice silence is never yes; export/share/backup are Class C/L2. Full pairing, voice and backup engines remain out of scope.

## Acceptance gates

1. LEAD reviews and mounts both handlers in the existing shared API function.
2. S22 accepts and registers the proposed read/mutation powers through the approved power-management path.
3. S00/LEAD/S12/S22 review proposal 0093 and the canonical automation-hash/producer/consumer contract before migration/application.
4. Run backend, RLS, transaction, S12, browser and 390px acceptance tests. Until then this bundle is **not end-to-end production-ready**.
