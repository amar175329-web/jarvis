# H1 — JARVIS Harness Core + Memory

**Base:** `jarvis-repo-P31.zip` (P31 snapshot).
**p35e reference:** `REPORT-MEMORY-DIAGNOSIS.md` dated 2026-12-02; this is an integration diagnosis, not the repo baseline.
**Result:** additive H1 bundle prepared. Existing p35e code was not edited.

## Kya bana

1. **Context builder** — `packages/harness/src/jarvis-context.ts` ek hi jagah system prompt, existing Jarvis persona/system blocks, memory block, profile facts, recent thread episodes, selected skills aur external context assemble karta hai. Current Amit text user-order channel hai; memory/profile/summary/skills/web/file/tool/screen/message text `DATA` frame mein rehta hai. Saved memory block ko bhi `DATA` frame kiya gaya hai.
2. **Write-capable chat memory port** — `packages/harness/src/chat-memory-port.ts` owner-bound `ChatMemoryPort`, `connected / khaali / error / disabled` status, profile + latest N thread summaries + relevant recall, capture-after-answer aur thread episode summary flow deta hai. Kill ON/unreadable par recall/capture disabled hai.
3. **Automatic capture** — `packages/memory/src/chat-capture.ts` Gateway JSON-only extraction, strict schema, current Amit text se evidence check, `origin='chat'`, `amit_said`/`inferred`, confidence/why, local privacy tagging, secret drop, max 3 candidates/turn aur existing `MemoryService` dedupe/supersede policy use karta hai. Inferred candidate existing service policy ke mutabik pehle confirmation maangta hai. Secret-bearing source text par extraction gateway call hi nahi hoti.
4. **Storage/feed/lifecycle adapters** — `chat-store.ts`, `chat-feed.ts` aur `lifecycle.ts` authenticated owner bearer + anon key contract use karte hain; service-role key ka code path nahi. T2 default feed mein metadata-only hai; typed purpose unlock path alag RPC hai. Forget/Pin/Private/Undo lifecycle reversible hai.
5. **UI components** — `JarvisMemoryFeed.tsx` responsive “Jarvis ne yaad kiya” feed, private lock/purpose UI, Forget/Pin/Private/Undo controls; `JarvisMemoryNotice.tsx` compact chat notice. Ye P31 mein additive components hain, p35e routes mein abhi mounted nahi.
6. **Proposal/registries** — SQL proposal-only file, proposed powers, brain region/source contracts, feature-status manifest aur teen change requests diye.

## Scope / safety

- P31 repo snapshot mein sirf naye files add kiye. P35e ke existing `api/chat/index.ts`, `packages/chat/src/pipeline.ts`, `Chat.tsx`, `App.tsx`, memory handler aur `vercel.json` ko patch mein touch nahi kiya.
- `Production`, `main`, `jarvis-v2` untouched. Koi force push nahi.
- Kill switch ko read-only contract ke roop mein use kiya; ON/OFF toggle nahi kiya.
- Supabase DB par query/write/migration nahi chalayi. SQL sirf proposal hai.
- `packages/db/tests-real` nahi chalaya.
- Patch mein key/token/password/OTP/card value nahi daali. Test inputs synthetic placeholders hain.

## Test aur verification counts

| Check | Result |
|---|---:|
| H1 in-memory safety tests | **35 PASS / 0 FAIL** (31 top-level tests; 4 nested secret variants included) |
| H1 server-module import smoke test | **PASS** (`index.h1.ts` import under Node type stripping) |
| New-file-only patch audit | **PASS** — all patch entries must be `A` (verified at packaging) |
| Patch apply check on clean P31 baseline | **PASS** (verified at packaging) |

### Safety scenarios covered by the in-memory suite

- Do owners: recall, list/feed, forget/undo isolation.
- Password, OTP, API key, credit-card test patterns: not sent to capture gateway, not stored, not used as recall query.
- Kill ON/unreadable: no capture gateway/database recall/write request.
- Web/file/tool payload excluded from capture; memory-injected fake order remains `DATA`.
- T2 health/money/family classification locked by default; purpose required; no T2 text in metric/log payload, chat notice, or capture-result metadata.
- Supersede, Forget, Undo, Pin and Private are reversible; old fact retained.
- Duplicate flood collapses to stable subject; max three candidates per turn.
- Model/gateway timeout skips memory without throwing to caller.
- Wrong inferred candidate requires confirmation and can later be forgotten/undone.
- Search/RPC failure reports `error`; truly empty store reports `khaali`.
- Thread summaries require same owner/thread, fire at configured message threshold, and re-check kill-state after gateway completion before saving.

## NOT RUN (PASS nahi maana gaya)

| Check | Status / reason |
|---|---|
| PGlite test run | **NOT RUN** — `@electric-sql/pglite` is not installed in this environment. The executed suite is in-memory only. |
| Live Supabase row/RPC test | **NOT RUN** — no DB query or credential access was attempted. |
| p35e Preview API/UI integration | **NOT RUN** — p35e files/branch are not this P31 ZIP; Antigravity must mount via the three change requests. |
| PostgreSQL SQL parse/migration validation | **NOT RUN** — `psql` is not installed; SQL remains proposal-only. |
| Targeted TypeScript typecheck | **NOT PASS (blocked)** — the H1 `node:crypto` import has no declaration because `@types/node` is not installed here; the check also reports untouched baseline diagnostics in `packages/memory/src/embed.ts` and `packages/memory/src/policy.ts`. The initial H1 shape diagnostics were fixed, but this is not a passing typecheck. |
| Full app typecheck / build | **NOT RUN** — project dependencies are not installed and environment Node is `v22.16.0`, below repo engine requirement `>=22.18`. Server import smoke test is not a typecheck. |
| `packages/db/tests-real` | **NOT RUN** — explicitly prohibited by handoff. |
| Kill-switch ON/OFF test | **NOT RUN** — explicitly prohibited; tested only through fake/in-memory kill-state readers. |
| Production/main/jarvis-v2 | **NOT RUN / NOT TOUCHED**. |

## Required p35e integration docs

- `docs/CHANGE_REQUEST_API.md`
- `docs/CHANGE_REQUEST_UI_MOUNT.md`
- `docs/CHANGE_REQUEST_POWERS.md`

These specify p35e file locations, exact replacement/mount intent, owner-session + anon-key auth, status handling, secret-safe persistence, T2 unlock and the new no-new-API-route rule.

## Memory status

**Memory updated: YES** — repo-level memory source/brain contract, H1 feature-status manifest and proposed powers were added to this patch.
**ChatGPT persistent Memory: NO.**
**Live Supabase memory rows/schema: NO** — no DB changes were applied.
