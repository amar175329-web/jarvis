# S11 — D3 Bundle 1 Report

**SQUAD:** S11 — Extend
**BUNDLE:** D3 Bundle 1 (skills, plugins, connectors, URL Discover, API Management)
**BASE:** `jarvis-repo-P31.zip` plus `LEAD_MERGED_9_PATCHES_on_P31.patch` (supplied SHA-256 verified)
**STATUS:** Feature modules built; shared API/shell/registry mounts and credential schema remain LEAD/S22/DB acceptance items. Not an end-to-end live integration release.

## WHAT IS READY

- Skills: local reference catalogue, metadata validation, owner-scoped list/add/update/remove handler contract, responsive page.
- Plugins: local reference catalogue, metadata validation, owner-scoped list/add/enable/remove handler contract, responsive page. No remote loader or executable plugin code.
- Connectors: metadata-only connector catalogue, add/update/remove, permission allow-list, status projection, REST/MCP transport metadata and responsive page.
- Provider catalogue includes Gmail/Email, Google Drive, GitHub, Notion, WhatsApp, YouTube, Instagram and Spotify as planned entries. Google Calendar, Google Tasks, habit tracker and generic notes app are design placeholders only. No real provider adapter is assumed or called.
- URL Discover: local HTTP(S) parsing and provider matching only; it does not fetch, scrape, redirect-follow, probe or contact the supplied URL.
- API Management: safe metadata projection and credential-reference revocation handler/UI. Raw secrets and ciphertext are excluded from browser responses. Credential table and server-side encryption envelope are proposal-only.
- All five feature folders had their manifest and KNOWLEDGE file updated before implementation code. Manifest status is `built`; release remains gated on LEAD acceptance and integration testing.

## CONTRACTS I DEFINE

- Server handlers are plain `handle(action, request, context)` modules. They do not create a Vercel function.
- LEAD mounts `features/customize/connectors/src/handler.ts` for `skills.*`, `plugins.*`, `connectors.*` and `features/system/api-management/src/handler.ts` for `api-keys.*` in the existing `api/tasks/index.ts` dispatcher.
- Identity is verified through `readOwnerSession`; PostgREST uses the Supabase anon key plus the owner's bearer JWT. Queries are owner-scoped and remain subject to RLS. No service-role key is used.
- Mutations load the power registry, write a metadata-only intent decision, then call `executePower`; its live kill-switch read is immediately before the mutation. Missing power, L0/L1, audit failure, kill ON or unreadable state fail closed. External connector side effects have their own L2 + confirmation power requirement.
- Credential tables are described only in `proposals/0090_d3_connector_vault_PROPOSAL.sql`. They use additive tables, RLS enabled and forced, owner-only policy, no anon/public grants, and a server-encrypted envelope design. SQL is not in `packages/db/migrations/` and was not applied.
- `UNVERIFIED` is used for all third-party licence fields. No AGPL or other external implementation code was copied.

## NEEDS FROM OTHER SQUADS

- **LEAD/S00:** accept `CHANGE_REQUEST_LEAD_API.md`, mount both handlers in the existing dispatcher, mount five pages in the existing Customize shell, and arrange registry generation in a separate approved change.
- **S22:** accept `CHANGE_REQUEST_S22_POWERS.md` and register the listed powers at L0; retain max level 2 and `needs_confirm=true`. No power seed/registry JSON was changed by this bundle.
- **DB/LEAD:** review and accept the 0090s SQL proposal before placing it in the migration path. Do not apply it from this bundle.
- **Amit:** provide the actual approved provider repository/adapter links and OAuth/API ownership choices before real Gmail/WhatsApp/YouTube/Instagram/Spotify/Calendar/Tasks/Notes integrations are designed beyond placeholders.

## DECISIONS TAKEN

- Reuse existing `public.library_items` for skill/plugin/connector descriptors; do not create another general registry.
- No new `api/` file, `vercel.json` edit, `packages/contracts/` edit, `self/registry/*.json` edit, or app shell edit.
- Connector UI can save endpoint/transport/permission metadata only. It cannot connect, send, publish, play, read private service data or modify a remote account.
- No credential input fields are provided. Any future connector/API tokens stay server-side, encrypted with a versioned key envelope, and are never sent to a model, browser, log, telemetry or report.
- URL Discover is deliberately a no-network preview. Before any later server-side fetch, LEAD must add DNS/IP/redirect SSRF controls and run security tests.
- Private text is not routed to a model; no model call is implemented in this bundle.

## OPEN QUESTIONS

- Which exact official/approved OAuth app registrations and provider repos should be used for Gmail, WhatsApp, YouTube, Instagram, Spotify and GitHub/Notion? No real repo links for Calendar/Tasks, habit tracker or notes app were supplied; those remain placeholders.
- Which server-only KMS/key-management provider and rotation owner will be approved for the encrypted credential envelope?
- Which approved user-facing confirmation screen should the LEAD shell mount use for L2 actions? This bundle sends `confirmed` only after the local explicit confirm UI.

## TESTS — EXACT RESULTS

- Focused S11 tests: **PASS — 21 passed, 0 failed, 0 skipped**. Command: `node --experimental-strip-types --test features/customize/skills/tests/*.test.mjs features/customize/plugins/tests/*.test.mjs features/customize/connectors/tests/*.test.mjs features/customize/url-discover/tests/*.test.mjs features/system/api-management/tests/*.test.mjs`.
- TypeScript check: **PASS — exit 0, no diagnostics**. TypeScript 5.8.3 command:
  ```sh
  tsc --noEmit --jsx react-jsx --target ES2022 --module ESNext --moduleResolution Bundler --skipLibCheck --allowJs --checkJs false --noImplicitAny false --strictNullChecks --allowImportingTsExtensions /mnt/data/d3-react-shim.d.ts features/customize/skills/ui/SkillsPage.tsx features/customize/plugins/ui/PluginsPage.tsx features/customize/connectors/ui/ConnectorsPage.tsx features/customize/url-discover/ui/UrlDiscoverPage.tsx features/system/api-management/ui/ApiManagementPage.tsx features/customize/connectors/src/handler.ts features/customize/connectors/src/owner-runtime.ts features/system/api-management/src/handler.ts
  ```
  `/mnt/data/d3-react-shim.d.ts` was a temporary declaration shim outside the repo; it is not part of the patch.
- `npm run check`: **FAIL / NOT EXECUTABLE IN PROVIDED RUNTIME** — root package requires Node `>=22.18`; active runtime was Node `v22.16.0` and the npm script invokes a `.ts` file without type-stripping flags (`ERR_UNKNOWN_FILE_EXTENSION`).
- Workaround `node --experimental-strip-types scripts/check.ts`: **FAIL — 5 findings**, all generated registries stale (`self/registry/units.json`, `features.json`, `status.json`, `graph.json`, `knowledge-index.json`). These protected generated files are intentionally not changed; registry refresh is in the LEAD CR.
- `git apply --check /mnt/data/JARVIS-D3-BUNDLE1-P31.patch` on clean P31: **PASS**.
- After verifying and applying the supplied merged-9 patch to a fresh P31 tree, `git apply --check /mnt/data/JARVIS-D3-BUNDLE1-P31.patch`: **PASS**.
- Actual application of D3 after merged-9, followed by the focused test command: **PASS — 21 passed, 0 failed, 0 skipped**.
- 53 changed paths.
- `git diff --check` after actually applying D3 on each baseline: **PASS** (both baselines).
- Protected-path audit on the **D3 patch delta**: **PASS** — zero D3 paths under `api/`, `vercel.json`, `packages/contracts/`, `packages/db/migrations/`, `self/registry/` or `app/src/`. Existing `app/src/` and `self/registry/` edits from the separately supplied merged-9 patch remain part of that earlier patch and are not attributed to D3.
- 390px browser viewport / visual overflow test: **NOT RUN** (no browser automation/screenshot run in this bundle). CSS includes wrapping and responsive breakpoints, but no visual PASS is claimed.
- Full app build, `npm ci`, full repository tests, real Supabase/API integration, database migration/RLS integration, OAuth/provider tests, and Android tests: **NOT RUN**.
- Real kill switch was **never toggled**. Unit test uses a simulated read-only ON fixture and verifies a connector mutation is blocked (1 test PASS).
- The generated TAP output from the focused run is retained as `TEST_RESULTS.tap` alongside this report.

## ANTIGRAVITY BUILD PROMPT

See `ANTIGRAVITY_BUILD_PROMPT.md`.

## NEXT STEP I RECOMMEND

Separate no-op CRs preserve `vercel.json` and `packages/contracts/`; `CHANGE_REQUEST_LEAD_API.md` describes mounting into the existing API function and `CHANGE_REQUEST_REGISTRY_SHELL.md` handles protected registry/shell follow-up. See `AMIT_NEXT_STEPS.md` for Amit's ordered follow-up. LEAD accepts all five CRs, mounts the handlers and pages without changing the protected files, and then runs the full combined P31 + merged-9 + D3 integration checks. Only after that should the DB owner review 0090 and Amit supply approved provider OAuth/repository details.
