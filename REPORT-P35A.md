# JARVIS P35a Verification Report

**Date:** 2026-11-29  
**Base Ref:** `origin/p34c-mount` (`b275a59c97718a6ed4dc7b6e7d21576f2df5b26d`)  
**Backup Tag:** `p35a-base` (`b275a59c97718a6ed4dc7b6e7d21576f2df5b26d`, pushed to `origin`)  
**Mount Branch:** `p35a-mount` (`e42a0664bc776840bc790d3a8ca9cdb1901ac21c`, pushed to `origin`)  
**Report Branch:** `reports/p35a`  
**Preview URL:** `https://jarvis-git-p35a-mount-shehamar70-9192s-projects.vercel.app`  
**Vercel Inspect URL:** `https://vercel.com/shehamar70-9192s-projects/jarvis/3NvA2Xo31imnJozjFcxpUDiYJ2fE`

### Patch SHA256 Checksums
- `JARVIS-D1B-BUNDLE4B-P31-MERGED9.patch`: `547474e46138cd6487b0b9e7b95b65f2b6d65e5e419ebd26ea2862ef89ea66c5`
- `JARVIS-D4-BUNDLE1-on-P31-MERGED9.patch`: `f7c76accc6a740cd0056ca07e4b67b69672bf6b5002971570dce2d5e6822be71`

---

## Summary Checklist

| # | Item | Status | Notes |
|---|---|---|---|
| 0 | Guardrails (Preview only, no `main`/`jarvis-v2`/prod touch, no force push, no key/token print, no new `api/` file, kill switch untouched, `packages/db/tests-real` NEVER run, no DB write/migration, no bypass / no credential files opened) | ✅ PASS | Strictly followed |
| 1 | Backup tag `p35a-base` on `origin/p34c-mount` (`b275a59`) + branch `p35a-mount` | ✅ PASS | Created and pushed to `origin` |
| 2 | D1b Bundle 4b (`JARVIS-D1B-BUNDLE4B-P31-MERGED9.patch`, 13 files inside `features/core-workspace/memory/`): `--check` + apply with 0 rejects | ✅ PASS | Applied cleanly (0 `.rej` files) |
| 3 | D4 Bundle 1 (`JARVIS-D4-BUNDLE1-on-P31-MERGED9.patch`): applied non-`app/src` files cleanly, manually applied `app/src` hunks (`types.ts`, `App.tsx` lazy imports, `Sidebar.tsx`, `Topbar.tsx`, `KillSwitch.tsx` `readOnly` prop only); preserved Insights/Boards/History wiring & lazy imports; 0 `.rej` files | ✅ PASS | `app/src` diff: 5 files, +13/-5 lines; KillSwitch toggle & 8s timeout untouched |
| 4a | Mount 6 D4 actions (`safety-center.status`, `safety-center.powers.list`, `safety-center.power-level.set`, `safety-center.audit.list`, `approvals.list`, `approvals.revoke`) in `api/tasks/index.ts` (after owner session verify + JSON parse, fresh `Request`, user JWT + anon key, no service-role, no client owner ID, fresh `decisions` intent + `executePower` + `confirmed:true`) | ✅ PASS | Zero new `api/` files; updated `vercel.json` `includeFiles` to include `features/system/**/src/**` and `command-center/**/src/**` (rewrites unchanged) |
| 4b | `packages/contracts/src/routes.ts` + regenerated `routes.json` & `JarvisContracts.kt` + contract tests for all 6 D4 actions | ✅ PASS | `packages/contracts`: **20 passed, 0 failed** |
| 5 | Proposal-only S22 powers seed file `packages/db/migrations/0076_p35a_powers_seed.sql` (NOT applied to DB) + local in-memory PGlite + `gate()` verification | ✅ PASS | 5 powers (`A=2, C=3`), verified on PGlite + `gate()` (table below); no `system.power-off` |
| 6 | Tests: D1b graph-ui + D4 safety-center feature tests, P35a level-cap / isolation / kill-ON-unreadable / `confirmed:true` mount tests, `npm ci` (root, app, `packages/db`, `worker/jobs`), `npm run register`, `npm run check`, `npm run test:all`, app build | ✅ PASS | `register`: 170 units; `check`: 170 units / 40 containers; `test:all`: **544 passed, 0 failed** (19 packages); `tests/p34b`+`p34c`+`p35a`: **10 passed, 0 failed**; D1b+D4 feature tests: **24 passed, 0 failed**; app build: 82 modules (`2.29s`) |
| 7 | Deferred items untouched (no D3/C1 patches, no `0091`/`0093`/`0076` DB apply, no `system.power-off`) | ✅ PASS | **Expected Preview note:** Approvals tab queries `automation_approvals` (migration `0091`/`0093`, not yet in DB), so Approvals tab will return an expected DB error on Preview until DB migration is approved & applied |
| 8 | Preview deploy (`p35a-mount`) + live UI/SSO check | ✅ DEPLOYED / ❌ UI CHECK NOT RUN (BLOCKED) | Vercel Preview `state: success` (`3NvA2Xo31imnJozjFcxpUDiYJ2fE`). Protected by Vercel Authentication SSO (`HTTP 302`) — not bypassed. |
| 9 | Push `REPORT-P35A.md` to `reports/p35a`, paste in chat, secret scan, "Amit ka agla kaam" | ✅ PASS | Secret scan: **0 matches** |

---

## 1. New S22 Powers Seed Proposal (`0076_p35a_powers_seed.sql` — FILE ONLY)

Verified in local in-memory PGlite (`0001` → `0020` → `0021` → `0076`) + `packages/brain/src/gate.ts` (real DB untouched):

| Power ID | Squad | Class | Level / Max | Reversible | Tags | `gate(off)` Mode | `gate(on)` Mode |
|---|---|---|---:|---|---|---|---|
| `safety-center.read` | S22 | **A** (own-data read) | L4 / max 4 | `true` | `[]` | `act_silent` (L4) | `deny` |
| `approvals.read` | S22 | **A** (own-data read) | L4 / max 4 | `true` | `[]` | `act_silent` (L4) | `deny` |
| `approvals.create` | S22 | **C** (policy/approval write) | L2 / max 2 | `true` | `["personal"]` | `ask_confirm` (L2) | `deny` |
| `safety-center.power-level.update` | S22 | **C** (policy mutation) | L2 / max 2 | `false` | `["personal"]` | `ask_confirm` (L2) | `deny` |
| `approvals.revoke` | S22 | **C** (approval revoke) | L2 / max 2 | `false` | `["personal"]` | `ask_confirm` (L2) | `deny` |

- **Class counts:** `A = 2`, `C = 3` (**Total = 5**). `system.power-off` NOT included.

---

## 2. Exact Build & Test Counts (Step 6)

- **`npm ci`** (root, `app`, `packages/db`, `worker/jobs`): ✅ All 4 exited 0
- **`npm run register`**: `REGISTER OK: 170 units, 0 agent office(s) created, 5 registry file(s) rewritten.`
- **`npm run check`**: `CHECK PASSED: 170 units, 40 containers (diff rule skipped: pass --base <ref> in CI).`
- **`npm run build --prefix app`**: ✅ `tsc --noEmit && vite build` — 82 modules transformed, built in `2.29s`. Lazy chunks confirmed:
  - `SafetyCenterPage-CM9yyC4R.js` (`7.84 kB`)
  - `ApprovalsPage-CxmUSz9j.js` (`5.45 kB`)
  - `InsightsPage-Bqw_plnP.js` (`4.95 kB`)
  - `BoardsPage-L7ZlvZPT.js` (`7.67 kB`)
  - `HistoryPage-0XSs_19x.js` (`9.30 kB`)
  - `MemoryWorkspacePage-PkLjjlhW.js` (`38.84 kB`, includes D1b brain graph)

### `npm run test:all` (19 packages — 544 passed, 0 failed)

| Package | Status | Passed | Failed |
|---|---|---:|---:|
| `api/auth` | ✅ PASS | 15 | 0 |
| `api/chat` | ✅ PASS | 33 | 0 |
| `api/system` | ✅ PASS | 17 | 0 |
| `app` | ✅ PASS | 13 | 0 |
| `packages/brain` | ✅ PASS | 65 | 0 |
| `packages/chat` | ✅ PASS | 52 | 0 |
| `packages/contracts` | ✅ PASS | 20 | 0 |
| `packages/db` | ✅ PASS | 13 | 0 |
| `packages/events` | ✅ PASS | 24 | 0 |
| `packages/harness` | ✅ PASS | 16 | 0 |
| `packages/locale` | ✅ PASS | 10 | 0 |
| `packages/logging` | ✅ PASS | 12 | 0 |
| `packages/memory` | ✅ PASS | 97 | 0 |
| `packages/model-gateway` | ✅ PASS | 37 | 0 |
| `packages/models` | ✅ PASS | 46 | 0 |
| `packages/safety` | ✅ PASS | 6 | 0 |
| `packages/shared` | ✅ PASS | 6 | 0 |
| `packages/voice` | ✅ PASS | 39 | 0 |
| `worker/jobs` | ✅ PASS | 23 | 0 |
| **TOTAL (`test:all`)** | **✅ ALL PASSED** | **544** | **0** |

### Targeted Feature, Isolation & Safety Tests
- **`node --test features/core-workspace/memory/tests/graph-ui.test.mjs features/system/safety-center/tests/*`**: ✅ **24 passed, 0 failed** (8 D1b brain-graph UI/perf tests including 100k memories / 300k links in `426.6ms` + 16 D4 fail-closed/policy/cap/keyset tests).
- **`node --test tests/p34b-mount.test.ts tests/p34c-mount.test.ts tests/p35a-mount.test.ts`**: ✅ **10 passed, 0 failed** (includes P35a tests for Class A=4 / B=3 / C=2 + DB `max_level` clamp + personal/irreversible L2 hard cap, Owner A vs B isolation, kill ON/unreadable blocking mutations, and `confirmed:true` enforcement).
- **`packages/db/tests-real`**: ❌ **NOT RUN (FORBIDDEN BY GUARDRAIL)** — never touched.

---

## 3. Secret Scan (Step 9)

- **Repo scan + `REPORT-P35A.md` scan:** ✅ **PASS — 0 matches**.
- **Files under `api/`:** Only `M api/tasks/index.ts` (zero new `api/` files; Vercel Hobby 12/12 preserved).
- **`.rej` files:** 0.

---

## 4. Amit ka agla kaam (Step-by-Step)

1. **Preview kholkar UI verify karo:**
   - Browser (Vercel login ke saath) mein kholo: `https://jarvis-git-p35a-mount-shehamar70-9192s-projects.vercel.app`
   - Owner key se unlock karo aur check karo:
     - **Memory → Graph (Dimaag Graph):** naya D1b Bundle 4b brain canvas + 11 regions + virtual list check karo.
     - **Safety Center:** Topbar ka KillSwitch read-only dikhna chahiye; kill status / powers list / audit tab (DB mein `0076_p35a_powers_seed.sql` apply hone ke baad live data dikhega).
     - **Approvals:** Abhi expected error dega kyunki `automation_approvals` table (`0091`/`0093`) abhi DB mein nahi hai.
     - **Insights, Boards, History:** Teeno purane buttons aur lazy pages abhi bhi waise hi kaam karte milenge.
2. **DB migrations apply karne ke liye alag "haan" do (review ke baad):**
   - Pending migrations: `0070`, `0072`, `0073`, `0074_v2`, `0075`, `0076`, aur D4 SQL (`docs/d4-bundle1/0093_d4_safety_approvals_proposal.sql` — `automation_approvals` table + `s22_set_power_level_with_audit` + `s22_revoke_automation_approval` RPCs).
3. **Agle job (P35b / D3 / C1) ke liye decide karo:**
   - D3 patches, C1 patches, `system.power-off`, Insights News tab, aur S09 cursor pagination CR.
