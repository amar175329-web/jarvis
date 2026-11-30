# Antigravity Build Prompt — JARVIS S11 D3 Bundle 1

Use the exact P31 tree plus the supplied merged-9 patch as the baseline. Apply the D3 Bundle 1 patch only after verifying its apply-check against both trees.

## Scope

Only these feature folders belong to S11 D3 Bundle 1:

- `features/customize/skills/`
- `features/customize/plugins/`
- `features/customize/connectors/`
- `features/customize/url-discover/`
- `features/system/api-management/`

Do not implement S12 Automations or S13 model providers/configuration, preferences, themes, usage or costs.

## Protected paths

Do not modify or create files under `api/` other than the separately accepted LEAD mount change; do not create a new `api/` file. Do not edit `vercel.json`, `packages/contracts/`, `self/registry/*.json`, or `packages/db/migrations/`. Do not change package dependencies or seed powers in this squad patch. LEAD must review the CRs before mounting shared routes or pages.

## Required integration

1. Follow `CHANGE_REQUEST_VERCEL.md` and `CHANGE_REQUEST_CONTRACTS.md`: keep `vercel.json` and `packages/contracts/` unchanged. LEAD imports `features/customize/connectors/src/handler.ts` and `features/system/api-management/src/handler.ts` into the existing `api/tasks/index.ts` dispatcher. Dispatch `skills.*`, `plugins.*`, `connectors.*` and `api-keys.*` before that dispatcher consumes the request body. Keep the plain `handle(action, request, context)` module contract. Use existing `/api/tasks/:action` rewrite; do not add a function or Vercel rewrite.
2. Mount the five React pages from existing Customize/More shell in a separate LEAD-owned change. The S11 patch intentionally does not change app shell files.
3. Run the repository registration workflow only in a separate approved change after manifest review. Never hand-edit generated `self/registry/*.json` in this bundle.
4. S22 must approve the exact power list and L0 seed values in `CHANGE_REQUEST_S22_POWERS.md`. Do not auto-elevate any power. L2 actions require the owner's explicit confirmation each time; any remote connector side effect must be L2 + confirmed.
5. Preserve the safety order: owner auth -> load powers -> metadata-only intent row -> `executePower` -> live kill-switch read -> action. Fail closed on missing/unreadable power, audit write failure, kill ON/unreadable, or insufficient level. Never toggle the kill switch in tests.
6. Preserve anon key + owner bearer + RLS. Never introduce a service-role key or owner ID from browser payloads. No secret/token/API key may appear in browser data, reports, logs, telemetry or model context.
7. Keep `public.library_items` as the descriptor registry. Do not create a duplicate registry table. Apply `0090_d3_connector_vault_PROPOSAL.sql` only after DB/LEAD approval and only after verifying additive migration order, `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, owner policy, and no anon/public grants.
8. Any later token lifecycle implementation must encrypt server-side before persistence, use a server-only KMS/env-held versioned key, persist only ciphertext/nonce/tag/key_version/fingerprint, support rotation/revocation, and never decrypt or forward tokens in the browser or model context.
9. No provider integration is implemented by this bundle. Google Calendar/Tasks, habit tracker and notes app remain placeholders; Gmail, Google Drive, GitHub, Notion, WhatsApp, YouTube, Instagram and Spotify are catalogue/planned entries only until Amit approves provider app/repository details and S22 approves each remote action.
10. URL Discover remains a no-fetch preview. Before any future server-side fetch, implement DNS resolution, block private/reserved IPv4/IPv6 results, revalidate redirects at every hop, protect against DNS rebinding, cap redirects/timeouts/body size and add SSRF tests.

## Acceptance test plan

- Run the focused S11 test command in `REPORT.md` and save the actual output.
- Run TypeScript and full app build with repository-supported Node (>=22.18) and installed dependencies.
- Add LEAD dispatcher integration tests for every action, owner isolation, no service-role, anon-key + bearer, audit failure, missing power, L0/L1 denial, L2 confirmation and kill ON/unreadable.
- Run DB tests only after approved migration; verify RLS enabled + forced, owner A cannot access owner B, anon has no grants, ciphertext cannot be selected by API response, and revoke is owner-scoped.
- Run a real browser 390px viewport check after shell mount; assert no horizontal overflow and test every button and failure state. Do not report NOT RUN as PASS.
- Run `git apply --check` for D3 against clean P31 and again after merged-9 patch. Record exact command and result.
