# D4 Bundle 1 — Changed files

Incremental patch is based on **P31 + LEAD merged-9**. This inventory excludes generated registry changes; none were made.

## App shell

- `app/src/App.tsx`
- `app/src/components/KillSwitch.tsx`
- `app/src/components/Sidebar.tsx`
- `app/src/components/Topbar.tsx`
- `app/src/types.ts`

## Safety Center — `features/system/safety-center/`

- `features/system/safety-center/KNOWLEDGE.md`
- `features/system/safety-center/manifest.json`
- `features/system/safety-center/src/api-client.ts`
- `features/system/safety-center/src/handler.ts`
- `features/system/safety-center/src/policy.ts`
- `features/system/safety-center/src/runtime.ts`
- `features/system/safety-center/tests/fail-closed.test.mjs`
- `features/system/safety-center/tests/policy.test.mjs`
- `features/system/safety-center/ui/SafetyCenterPage.tsx`
- `features/system/safety-center/ui/safety-center.css`

## Approvals — `command-center/approvals/`

- `command-center/approvals/KNOWLEDGE.md`
- `command-center/approvals/manifest.json`
- `command-center/approvals/src/api-client.ts`
- `command-center/approvals/src/handler.ts`
- `command-center/approvals/ui/ApprovalsPage.tsx`
- `command-center/approvals/ui/approvals.css`

## CR / proposal / report

- `docs/d4-bundle1/0093_d4_safety_approvals_proposal.sql` — proposal only; not in migrations.
- `docs/d4-bundle1/ANTIGRAVITY_BUILD_PROMPT.md`
- `docs/d4-bundle1/CHANGE_REQUEST_API.md`
- `docs/d4-bundle1/CHANGE_REQUEST_POWERS.md`
- `docs/d4-bundle1/REPORT.md`
- `docs/d4-bundle1/CHANGED_FILES.md`
- `docs/d4-bundle1/STATE_SNAPSHOT.md`

## Explicitly untouched

- `api/` — no new or edited API file.
- `vercel.json`
- `packages/contracts/`
- `self/registry/*.json`
- `packages/brain/data/powers.seed.json`
- `packages/db/migrations/`
- Existing kill-switch state — no write/toggle performed.

The full incremental patch contains these changes only and is intended to apply after the exact merged-9 patch.
