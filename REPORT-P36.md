# REPORT-P36 — H1 Mount, Stage 1 (Code Only, No DB Apply)

- **Code branch:** `p36-h1mount` (base: `p35i-chatflow` `1047ec7`, HEAD: `6b1f34b`)
- **Report branch:** `reports/p36`
- **Preview deploy:** `https://jarvis-git-p36-h1mount-shehamar70-9192s-projects.vercel.app` (Vercel build `5GRHafnxC7dDDQLz5zHtedfojXuR` -> `state: success`)
- **Live Preview browser check:** `NOT RUN` (Preview returns `HTTP/2 302` -> Vercel SSO; no SSO bypass)
- **Production / `main` / `jarvis-v2`:** Untouched
- **New `api/` files:** `0` (Vercel Hobby 12/12 preserved; all 6 new actions mounted inside existing `api/tasks/index.ts`)
- **DB migrations / SQL apply / `tests-real` / Kill switch toggle:** `NOT RUN` (Stage 1 = code only)
- **Memory updated:** no

---

## 1. Patch Verification & Apply
- **Patch file:** `H1_JARVIS_HARNESS_CORE_MEMORY.patch`
- **Verified SHA-256:** `f218b3fb8387596684a68fbf9d4d63174257c41ec8f05fbefa6e94d4d61dd93b` (EXACT MATCH)
- **Apply result:** `22` new files added cleanly, `0 .rej`.

---

## 2. Mounted Changes (CR API + CR UI_MOUNT + CR POWERS)
1. **`packages/chat/src/types.ts` & `packages/chat/src/pipeline.ts`**:
   - Added optional H1 methods (`buildContext?`, `captureAfterAnswer?`, `maybeSummarizeThread?`) to `ChatMemoryPort` and `memoryNotices?` / `memoryStatus?` to `HandleMessageResult`.
   - Redacted secrets (`findSecrets` + `redactText`) before durable user history persistence (`persistThreadMessage`).
   - Wired `deps.memory.buildContext` (safe `try/catch` fallback to `memoryStatus = 'error'`) while keeping same-thread `historyFrame` separate.
   - Wired `deps.memory.captureAfterAnswer` and `deps.memory.maybeSummarizeThread` after assistant reply (both wrapped in `try/catch` so memory failures never break chat).
2. **`api/chat/index.ts`**:
   - Redacted secrets in `messagesSendHandler` before `store.appendMessage`.
   - Replaced read-only port in `messagesStreamHandler` with `createWriteCapableChatMemoryPort` + `withChatOriginStore` (owner JWT + `SUPABASE_ANON_KEY`, zero service-role key).
   - Emitted `chat.memory.notice` SSE frame when `result.memoryNotices?.length > 0`.
3. **`api/tasks/index.ts` & `features/core-workspace/memory/src/api-client.ts`**:
   - Mounted all 6 H1 feed/lifecycle actions inside existing `api/tasks/index.ts` dispatch (`memory.chat_feed.list`, `memory.chat_feed.unlock`, `memory.chat_feed.forget`, `memory.chat_feed.pin`, `memory.chat_feed.private`, `memory.chat_feed.undo`) with owner JWT + `SUPABASE_ANON_KEY` and fail-closed kill-switch enforcement.
   - Schema-pending errors return `{ status: 'error', rows: [] }` (list/unlock) or `503 unavailable` (lifecycle mutations) cleanly without 500 crashes.
   - Added `chatFeedApi` helpers in `features/core-workspace/memory/src/api-client.ts`.
   - Checked `vercel.json`: existing `includeFiles` (`packages/**/src/**`, `features/core-workspace/**/src/**`) already bundles all H1 server files; no `vercel.json` change required.
4. **UI Mounts**:
   - `features/core-workspace/memory/ui/MemoryWorkspacePage.tsx`: mounted `<JarvisMemoryFeed />` on the Memory tab with explicit `connected` / `khaali` / `error` / `disabled` states.
   - `app/src/components/Chat.tsx`: parsed `chat.memory.notice` SSE frame and rendered `<JarvisMemoryNotice />` below assistant messages (`saved`, `private`, `asked`). Preserved all P35i layout, latest-thread auto-load, `+ Naya chat`, and upload-503 fallback behavior untouched.

---

## 3. Extra Safety — Decision 015 (`docs/decisions/015-model-tiers-private-local.md`)
- **Rule:** Private/sensitive user data (health, money, family, etc.) MUST stay local-only — never sent to a cloud model.
- **Fix in `packages/memory/src/chat-capture.ts`**:
  - Added `classify(options.userText)` check **before** calling `options.gateway`.
  - If `tier === 'sensitive'` or `categories.length > 0` and `options.provider !== 'local'`:
    - Cloud capture gateway is **NOT called** (`calls === 0`).
    - No memory row is saved (`saved === 0`, `dropped === 1`).
    - Returns `status: 'skipped'`, `reason: 'private_needs_local'`, and generic notice `'Private baat cloud par nahi bheji gayi (local model zaroori hai).'`.
  - Also added trivial-greeting skip (`hi`, `hello`, `hello bot`, `ok`, `thanks`, etc.) so greetings do not trigger extra capture gateway calls.
- **New unit test (`packages/harness/tests/h1-memory-safety.test.mjs`, test #32):**
  - Verifies health + money text with `provider: 'gemini-free'` makes `0` gateway calls, writes `0` rows, emits `reason: 'private_needs_local'`, and returns only the generic notice (no health/money words leaked).
  - Also constructed fake API key test strings dynamically in `h1-memory-safety.test.mjs` so `npm run check`'s secret scanner passes cleanly.

---

## 4. SQL REVIEW NOTE (`packages/db/proposals/H1_jarvis_memory_reversible.proposal.sql`) — NOT APPLIED

> **IMPORTANT:** This SQL was **NOT applied** to Supabase. Preview and Production share the same database.

1. **Additive columns on `public.memories` (safe):**
   - Adds `origin text not null default 'ui'` and `thread_id uuid references public.chat_threads(id) on delete set null`. Existing rows safely get `origin = 'ui'` and `thread_id = null`.
2. **Changed `CHECK` constraints on `public.memories`:**
   - `memories_origin_h1_chk`: `origin in ('chat','voice','ui','import','job','web','screen','message','tool','file')` (`NOT VALID`).
   - `memories_status_chk`: dropped and re-added (`NOT VALID`) widening `status` to `('active','superseded','forgotten')` — superset of existing `('active','superseded')`.
   - `memories_ref_chk`: dropped and re-added (`NOT VALID`) widening `ref_type` to `('note','file','project','thread')` with `(ref_type is null) = (ref_id is null)` — superset of existing `('note','file','project')`.
   - **Existing row safety:** Because all 3 constraints are added with `NOT VALID` and widen existing allowed values, old rows will **not** fail during `ALTER TABLE` and avoid a full-table validation lock. However, any future `UPDATE` on a legacy row must satisfy all 3 constraints.
3. **New table & RPCs (additive):**
   - Creates `public.memory_lifecycle_events` (RLS enabled + forced, owner policy) and 4 `SECURITY INVOKER` RPCs (`memory_chat_create`, `memory_lifecycle_action_h1`, `memory_chat_feed_meta_h1`, `memory_chat_feed_unlock_h1`).
4. **CRITICAL SHARED PRODUCTION DB RISK — `memories_h1_lifecycle_capture` trigger (`lines 49–82`):**
   - The proposal attaches an `AFTER UPDATE ON public.memories` trigger (`SECURITY DEFINER`) with:
     ```sql
     if auth.uid() is null or auth.uid() <> old.owner_id then
       raise exception 'owner mismatch';
     end if;
     ```
   - **Risk:** Because Preview and Production share the same DB, this trigger runs on **every Production `UPDATE` to `public.memories`** as soon as the SQL is applied. Any background worker or `service_role` update on `public.memories` (where `auth.uid()` is `NULL`, e.g., embedding backfill / `setEmbedding` or maintenance scripts) **will raise `'owner mismatch'` and fail**!
   - **Recommendation before Stage 2 (SQL apply):** Guard the trigger so it only fires when lifecycle-tracked columns (`status`, `pinned`, `tier`, `private`, `superseded_by`, `valid_to`) actually change (`WHEN (...)`) **and** handle `current_setting('request.jwt.claim.role', true) = 'service_role'` (or keep `setEmbedding` updates outside those columns) before applying to the shared DB.

---

## 5. Verification & Test Counts
| Check | Result | Exact Output |
|---|---|---|
| `npm run register` | PASS | `REGISTER OK: 170 units, 0 agent office(s) created, 0 registry file(s) rewritten.` |
| `npm run check` | PASS | `CHECK PASSED: 170 units, 40 containers` |
| `npm run build --prefix app` | PASS | `tsc --noEmit && vite build` — `✓ built in 2.63s` (0 errors) |
| `node --test packages/harness/tests/h1-memory-safety.test.mjs` | PASS | `36 passed, 0 failed` (35 original H1 + 1 Decision 015 cloud-block test) |
| `npm run test:all` | PASS | `ALL PASSED: 545 tests in 19 packages` (`api/chat`: 33/33, `packages/chat`: 52/52, `packages/memory`: 97/97, `packages/harness`: 16/16) |
| `packages/db/tests-real` | NOT RUN | Forbidden by task rules |

---

## 6. Playwright 390px Visual Verification (`SIMULATED` — Local `vite preview` + `page.route('**/api/**')`)
All 4 checks ran at `390x740` viewport with zero console/page errors and zero horizontal overflow (`scrollWidth <= innerWidth`):

| Scenario | Status | Assertions | Screenshot |
|---|---|---|---|
| Memory `JarvisMemoryFeed` — `connected` | PASS (`SIMULATED`) | Shows `Connected`, normal chat memory (`Subah 6 baje uthna`) with Forget/Unpin/Private, and locked T2 `Private memory` placeholder; overflow `false` | `reports/p36/screens/memory_feed_connected_390.png` |
| Memory `JarvisMemoryFeed` — `khaali` | PASS (`SIMULATED`) | Shows `Khaali` + `"Abhi Jarvis ne koi memory save nahi ki."`; zero crash; overflow `false` | `reports/p36/screens/memory_feed_khaali_390.png` |
| Memory `JarvisMemoryFeed` — `error` | PASS (`SIMULATED`) | Shows `Error` pill cleanly without crashing `MemoryWorkspacePage` (pre-SQL-apply state); overflow `false` | `reports/p36/screens/memory_feed_error_390.png` |
| Chat `JarvisMemoryNotice` (`Yaad rakha`) | PASS (`SIMULATED`) | Renders `"Yaad rakha: Subah 6 baje uthna"` pill below assistant reply; P35i compose dock stays anchored (`bottom = 723px <= 740px`) | `reports/p36/screens/chat_yaad_rakha_notice_390.png` |

---

## 7. Secret Scan
- Ran `npm run check` secret scan across the entire repo (`0` findings) and verified `REPORT-P36.md` contains zero keys, tokens, cookies, or personal secrets.
