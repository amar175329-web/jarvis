# REPORT — P35c (D1b 4c Memory Graph + D3 Bundle 1 Customize & API Management)

- **Date:** 2026-11-30
- **Base commit / backup tag:** `p35c-base` -> `c6449157ea3efc854ffa7c66d86dd5fb76964eaa` (`origin/p35b-ui`)
- **Preview branch / commit:** `p35c` -> `42737046561a98f0da135c23ed06fc3f35ad5652` (`4273704`)
- **Report branch:** `reports/p35c`
- **Patch SHA-256 checksums (verified):**
  - `D3B1_JARVIS-D3-BUNDLE1-P31.patch`: `1fc4d303c97785abeef7cffcf97b899167f0d0a4f28da854df9bfad3ec76b79f` ✅
  - `D1B_BUNDLE4C_MEMORY_GRAPH_FIX_P31_MERGED9.patch`: `3138a2074d222a72268b26e5df56b127a65c3b36e0cb7f44b7a1a4d072652026` ✅
- **Guardrails honored:**
  - Production, `main`, `jarvis-v2` untouched: ✅
  - No force push: ✅
  - No keys/tokens printed, no credential files opened: ✅
  - Zero new `api/` files (Vercel Hobby 12/12 unchanged): ✅
  - Kill switch never toggled: ✅
  - Zero DB writes / migrations applied / `packages/db/tests-real` never run: ✅
  - Out-of-scope items (D3 Bundle 2.1/3, C1, voice patch) untouched: ✅

---

## 1. Checklist Summary

| # | Item | Status |
|---|---|---|
| 1 | SHA-256 verification of both attached patches | ✅ PASS |
| 2 | Tag `p35c-base` on `c644915` & branch `p35c` from `origin/p35b-ui` | ✅ DONE |
| 3 | D1b 4c cumulative apply cleanly on `p34c-base` memory state (0 `.rej`, only `features/core-workspace/memory/` + `squads/` report) | ✅ DONE |
| 4 | D3 Bundle 1 apply cleanly (0 `.rej`) | ✅ DONE |
| 5 | Mount 15 S11 actions in `api/tasks/index.ts` before `bodyJson()` + `packages/contracts` routes/generated/tests + `vercel.json` `includeFiles` only (no rewrites) | ✅ DONE |
| 6 | `packages/db/migrations/0077_p35c_powers_seed.sql` (FILE ONLY: 9 new L0/max2 + 2 normalized L0/max2) + PGlite & `gate()` verification | ✅ PASS (11/11) |
| 7 | Shell mount: `Customize` sidebar entry + `CustomizePage` with 5 lazy tabs (`Skills`, `Plugins`, `Connectors`, `URL Discover`, `API Management`) + CSS isolation | ✅ DONE |
| 8 | DB requirements audit (existing vs proposal-only tables/columns) | ✅ DONE |
| 9 | `npm ci` (root, `app`, `packages/db`, `worker/jobs`) | ✅ PASS |
| 10 | `npm run register` & `npm run check` | ✅ PASS (170 units, 40 containers) |
| 11 | `npm run test:all` (local suites only) | ✅ PASS (545/545 across 19 packages) |
| 12 | Feature tests (D1b 4c + D3 B1) | ✅ PASS (40/40) |
| 13 | `npm run build --prefix app` (`tsc --noEmit && vite build`) | ✅ PASS (96 modules, 2.23s) |
| 14 | Simulated S11 mount security tests (Owner A vs B, kill ON/unreadable, `confirmed:true`, L0 block, order, secret reject) | ✅ PASS (8/8) |
| 15 | Vercel Preview deploy (`p35c`) | ✅ DEPLOYED (`state: success`) |
| 16 | Live Preview UI check / 390px mobile screenshots | ⛔ NOT RUN (BLOCKED — Vercel Authentication SSO `HTTP 302`) |
| 17 | Secret scan (diff + new files + report) | ✅ PASS (0 matches) |

---

## 2. Mount & Shell Summary

### API Mount (`api/tasks/index.ts`, `packages/contracts`, `vercel.json`)
- Mounted 15 S11 actions inside `dispatch()` of `api/tasks/index.ts` **before** `bodyJson()` and shared owner resolution (per `D3B1_CR_LEAD_API.md`):
  - `skills.list`, `skills.add`, `skills.update`, `skills.remove`
  - `plugins.list`, `plugins.add`, `plugins.enable`, `plugins.remove`
  - `connectors.list`, `connectors.add`, `connectors.update`, `connectors.permissions`, `connectors.remove`
  - `api-keys.list`, `api-keys.revoke`
- Handlers (`features/customize/connectors/src/handler.ts`, `features/system/api-management/src/handler.ts`, `owner-runtime.ts`) use `SUPABASE_ANON_KEY` + verified owner bearer only (no service-role key, client `owner_id` rejected).
- Fixed mutation order verified: `powers load -> metadata-only intent decision (POST decisions) -> executePower -> live kill-switch read inside executor -> mutate -> audit update (PATCH decisions)`.
- Added all 15 strict Zod route contracts in `packages/contracts/src/routes.ts` (matching `catalog.mjs` exact enums: `rest | mcp-streamable-http | mcp-sse` and `read | write | send | delete`), regenerated `contracts/generated/routes.json` and `kotlin/JarvisContracts.kt`, and added strict contract tests (`21/21` PASS).
- `vercel.json`: added `features/customize/**/src/**` to `includeFiles` (`features/system/**/src/**` was already present). Zero rewrites added.

### Shell Mount (`app/src`)
- Added `'customize'` to `app/src/types.ts`, a `Customize` nav entry in `app/src/components/Sidebar.tsx`, page metadata in `app/src/components/Topbar.tsx`, and lazy `CustomizePage` in `app/src/App.tsx`.
- `app/src/components/CustomizePage.tsx` renders 5 lazy tabs (`Skills`, `Plugins`, `Connectors`, `URL Discover`, `API Management`) using globally loaded `.s08-page` / `.s08-tabs` and directly imports `features/customize/skills/ui/skills.css` so shared `.d3-*` base classes (`d3-heading`, `d3-eyebrow`, `d3-panel`, `d3-muted`, `d3-confirm`) are always loaded for every tab regardless of which tab is opened first.
- Insights, Boards, History, Safety Center, Approvals wiring and `KillSwitch` (`readOnly={page === 'safety' || page === 'approvals'}`) are completely unchanged.

---

## 3. Powers Proposal (`0077_p35c_powers_seed.sql` — FILE ONLY) + PGlite & `gate()` Verification

Applied `0001_core.sql`, `0020_powers_seed.sql`, `0021_powers_tags_memory.sql`, `0077_p35c_powers_seed.sql` in local in-memory PGlite (0 errors) and evaluated `packages/brain/src/gate.ts`:

> **Important:** All 11 powers (9 new + 2 normalized) are seeded at **L0 (`allow=false`, mode `observe`)** and remain **BLOCKED** for mutations until Amit explicitly raises them to **L2** in Safety Center. At L2, `gate()` returns `ask_confirm` and mutations require explicit `confirmed: true`.

| Power ID | Type | Level / Cap | Reversible | Tags | `gate()` at L0 (kill=off) | `gate()` at L2 (kill=off) | `gate()` (kill=on) |
|---|---|---|---:|---|---|---|---|
| `skill.update` | New | L0 / max 2 | true | `personal` | `observe` (`allow=false`) | `ask_confirm` (`allow=true`) | `deny` |
| `skill.remove` | New | L0 / max 2 | true | `personal` | `observe` (`allow=false`) | `ask_confirm` (`allow=true`) | `deny` |
| `plugin.remove` | New | L0 / max 2 | true | `personal` | `observe` (`allow=false`) | `ask_confirm` (`allow=true`) | `deny` |
| `connector.add` | New | L0 / max 2 | true | `personal` | `observe` (`allow=false`) | `ask_confirm` (`allow=true`) | `deny` |
| `connector.update` | New | L0 / max 2 | true | `personal` | `observe` (`allow=false`) | `ask_confirm` (`allow=true`) | `deny` |
| `connector.permissions` | New | L0 / max 2 | true | `personal` | `observe` (`allow=false`) | `ask_confirm` (`allow=true`) | `deny` |
| `connector.remove` | New | L0 / max 2 | true | `personal` | `observe` (`allow=false`) | `ask_confirm` (`allow=true`) | `deny` |
| `connector.external-action` | New | L0 / max 2 | false | `personal,message,secret` | `observe` (`allow=false`) | `ask_confirm` (`allow=true`) | `deny` |
| `api-key.revoke` | New | L0 / max 2 | false | `secret,personal` | `observe` (`allow=false`) | `ask_confirm` (`allow=true`) | `deny` |
| `skill.add` | Normalized | L0 / max 2 | false | *(empty)* | `observe` (`allow=false`) | `ask_confirm` (`allow=true`) | `deny` |
| `mcp.connect-server` | Normalized | L0 / max 2 | false | *(empty)* | `observe` (`allow=false`) | `ask_confirm` (`allow=true`) | `deny` |

---

## 4. DB Requirements Audit (Read-Only)

| Table | Columns Read / Written by D3-B1 | Status in Repo | Notes |
|---|---|---|---|
| `public.library_items` | `id, owner_id, kind, key, name, manifest, config, enabled, installed_at` | **Exists in `packages/db/migrations/0001_core.sql`** (RLS ON+FORCED) | Used by `skills.*`, `plugins.*`, `connectors.*`. |
| `public.powers` | `owner_id, id, name, owner_squad, description, autonomy_default, autonomy_current, max_level, needs_confirm, reversible, tags` | **Exists in `0001_core.sql` + `0021_powers_tags_memory.sql`** (RLS ON+FORCED) | 9 new + 2 normalized S11 rows are in proposal file `0077_p35c_powers_seed.sql` (not yet applied to DB). |
| `public.decisions` | `id, owner_id, power_id, level, request, why, result` | **Exists in `0001_core.sql`** (RLS ON+FORCED) | Written/patched by `owner-runtime.ts` intent audit. |
| `public.system_state` | `owner_id, id, kill, epoch, changed_at` | **Exists in `0001_core.sql`** (RLS ON+FORCED) | Read-only live kill switch check in `owner-runtime.ts`. |
| `public.api_key_vault` | `id, owner_id, provider, label, fingerprint, status, created_at, expires_at, revoked_at` (ciphertext/nonce/auth_tag/key_version never selected) | **PROPOSAL ONLY** (`features/customize/connectors/proposals/0090_d3_connector_vault_PROPOSAL.sql`, additive, RLS ON+FORCED) | Not in `packages/db/migrations/` or live DB yet; `api-keys.list`/`revoke` safely return `503 unavailable` until reviewed & applied. |
| `public.connector_credentials` | *(not yet queried by D3-B1 handlers)* | **PROPOSAL ONLY** (`0090_d3_connector_vault_PROPOSAL.sql`, additive, RLS ON+FORCED) | Reserved for future server-side encrypted connector credentials. |

---

## 5. Exact Test & Build Counts

- **`npm ci` (root, `app`, `packages/db`, `worker/jobs`):** ALL PASS
- **`npm run register`:** PASS — `REGISTER OK: 170 units, 0 agent office(s) created, 5 registry file(s) rewritten.`
- **`npm run check`:** PASS — `CHECK PASSED: 170 units, 40 containers (diff rule skipped: pass --base <ref> in CI).`
- **`npm run build --prefix app` (`tsc --noEmit && vite build`):** PASS — `96 modules transformed`, built in `2.23s` (`CustomizePage-CcgEcgvP.css` `3.64 kB`, `index-CKnRhdqe.css` `47.79 kB`).
- **`npm run test:all`** (local suites only — `packages/db/tests-real` NOT run): **ALL PASSED: 545 passed, 0 failed across 19 packages:**
  - `api/auth`: 15 passed, 0 failed
  - `api/chat`: 33 passed, 0 failed
  - `api/system`: 17 passed, 0 failed
  - `app`: 13 passed, 0 failed
  - `packages/brain`: 65 passed, 0 failed
  - `packages/chat`: 52 passed, 0 failed
  - `packages/contracts`: 21 passed, 0 failed
  - `packages/db`: 13 passed, 0 failed
  - `packages/events`: 24 passed, 0 failed
  - `packages/harness`: 16 passed, 0 failed
  - `packages/locale`: 10 passed, 0 failed
  - `packages/logging`: 12 passed, 0 failed
  - `packages/memory`: 97 passed, 0 failed
  - `packages/model-gateway`: 37 passed, 0 failed
  - `packages/models`: 46 passed, 0 failed
  - `packages/safety`: 6 passed, 0 failed
  - `packages/shared`: 6 passed, 0 failed
  - `packages/voice`: 39 passed, 0 failed
  - `worker/jobs`: 23 passed, 0 failed
- **D1b 4c + D3 B1 feature tests (`features/core-workspace/memory/tests/*.mjs`, `features/customize/*/tests/*`, `features/system/api-management/tests/*`):** **40 passed, 0 failed.**
- **Simulated S11 mount security tests via `api/tasks/index.ts`:** **8 passed, 0 failed:**
  1. Owner A vs B isolation on `skills.list` & `api-keys.list` ✅
  2. Owner A cross-owner mutation blocked by `owner_id` filter ✅
  3. Kill switch ON blocks `connectors.add` (`403`, zero mutation) ✅
  4. Kill switch UNREADABLE blocks `api-keys.revoke` (`403`, zero mutation) ✅
  5. L2 mutation without `confirmed: true` returns `409 confirmation_required` (zero mutation) ✅
  6. L0 seeded power blocks mutation (`403`, zero mutation) ✅
  7. L2 confirmed mutation succeeds with exact order: `powers -> intent -> kill -> mutate -> audit` (anon key + owner bearer only) ✅
  8. Secret-bearing (`api_key`) & client `owner_id` fields rejected (`400`, zero DB calls) ✅

---

## 6. Preview Deploy & Live Check Status

- **Vercel GitHub Check (`4273704`):** `state: success` (`Deployment has completed`)
- **Vercel Inspect URL:** https://vercel.com/shehamar70-9192s-projects/jarvis/4Q63RxmqL7WhXWYmUcWpex9pmvoj
- **Preview Branch URL:** https://jarvis-git-p35c-shehamar70-9192s-projects.vercel.app
- **Read-only HTTP probe:** `HTTP 302` (`location: https://vercel.com/sso-api?...`, `time_total=1.177s`)
- **Live Preview UI / Playwright 390px mobile check:** **NOT RUN (BLOCKED — Vercel Authentication SSO `HTTP 302`; SSO not bypassed per rules).**

---

## 7. Secret Scan

- Diff `p35c-base..p35c` + all new D1b 4c / D3 B1 / shell / proposal files + `REPORT-P35C.md`: **0 real secrets matched**.

---

## 8. Amit ka agla kaam

1. **Phone browser mein Preview URL kholo** (apne Vercel SSO se login karke):
   - https://jarvis-git-p35c-shehamar70-9192s-projects.vercel.app
2. **Memory -> Graph tab check karo (D1b 4c):**
   - Pinch-to-zoom, pan, `+`/`-` buttons, double-tap/region tap focus, aur `abhi khaali` state check karo ki clean aur smooth hai.
3. **Sidebar mein `Customize` kholo (D3 B1):**
   - Paanchon tabs check karo: **Skills**, **Plugins**, **Connectors**, **URL Discover**, **API Management** (390px mobile par overflow nahi hona chahiye aur styling sahi dikhni chahiye).
   - **URL Discover** tab local-only hai — kisi bhi `https://...` URL aur ek `http://localhost` URL par test karo (safe vs unsafe badge).
   - **Skills / Plugins / Connectors** par list khulega; abhi koi bhi write action **block** hoga kyunki `0077_p35c_powers_seed.sql` abhi DB mein apply nahi hua hai (aur apply hone ke baad bhi sab L0 par block rahenge jab tak aap **Safety Center** se L2 na karo).
   - **API Management** tab par `unavailable` message aana **expected** hai kyunki `api_key_vault` table abhi sirf proposal (`0090_d3_connector_vault_PROPOSAL.sql`) mein hai.
4. **Purane tabs bhi ek baar verify karo:** Today, Tasks, Insights, Boards, History, Safety Center, Approvals — kuch bhi toota nahi hona chahiye.
5. **Jab DB migrations apply karni hon (baad mein, alag approval ke saath):**
   - Pehle `0077_p35c_powers_seed.sql` review karke apply karo, phir Safety Center se jin S11 powers ko chalana hai unhe L0 se L2 karo.
   - API key vault ke liye `features/customize/connectors/proposals/0090_d3_connector_vault_PROPOSAL.sql` ko review karke alag migration mein promote karo.
