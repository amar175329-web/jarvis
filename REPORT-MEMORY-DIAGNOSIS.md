# REPORT — Memory Diagnosis (Read-Only Audit on `p35e-chatui`)

- **Date:** 2026-12-02
- **Audited branch / commit:** `p35e-chatui` -> `b5d3f1bd169c2dbe4ce3793d135ff2a829e27225` (`b5d3f1b`)
- **Report branch:** `reports/memory-diagnosis`
- **Guardrails honored:** Read-only audit (zero code/migration/DB changes on `p35e-chatui`) ✅ | Production/`main`/`jarvis-v2` untouched ✅ | No force push ✅ | No secrets printed / no credential files opened ✅ | No `tests-real` / no kill-switch toggle ✅

---

## 1. Chat (`Chat.tsx` -> `api/chat/index.ts` -> `packages/chat/src/pipeline.ts`)

| Check | Status / Finding | Exact Code Location |
|---|---|---|
| `ChatMemoryPort` wired? | **YES — READ-ONLY (`recall` only)** | `api/chat/index.ts:190-265` (`createReadOnlyChatMemoryPort`), passed at `api/chat/index.ts:771-776` into `handleMessage(..., { memory: chatMemory })`. |
| `recall()` hota hai? | **YES — T1-only (normal memories only), keyword/pinned only (no embedder)** | `packages/chat/src/pipeline.ts:207-208` calls `deps.memory.recall({ text: safeText, ... })` on every chat turn when kill switch is OFF, and injects `memoryRecall?.block` into `buildSystemPrompt(...)` (`pipeline.ts:234`). `createReadOnlyChatMemoryPort` runs `MemoryService.recall({ text })` against `public.memories` via `SupabaseMemoryStore` (user JWT + `SUPABASE_ANON_KEY`, `embedder: null`, `embedMode: () => 'off'`), intentionally omits `purpose`, and strips any private/sensitive/secret item. If `public.memories` is empty or `rpc/memory_search` fails, `recall()` silently returns `emptyRecall('no_embedder')` with `block: ''`. |
| `remember()` hota hai? | **NO — NEVER from Chat** | Blocked at 3 separate layers: (1) `app/src/components/Chat.tsx:134-138` only sends `{ thread_id, text }` to `/api/chat/messages.send` (never sends `remember`); (2) `api/chat/index.ts` never sets `chatInput.remember`; (3) even if `pipeline.ts:346` called `deps.memory.remember(...)`, `createReadOnlyChatMemoryPort.remember()` (`api/chat/index.ts:258-263`) is a read-only stub that always returns `{ verdict: { verdict: 'skip', reason: 'read_only_chat_memory' } }` and writes nothing. |

---

## 2. Memory Page (`features/core-workspace/memory`): `"Normal memories 0 items"` kyon?

- **API & Table path:**
  1. UI calls `POST /api/memory/memory.list` (`features/core-workspace/memory/src/api-client.ts:39`).
  2. `vercel.json` rewrites `/api/memory/:action` -> `api/tasks/index.ts` (`dispatchS09`).
  3. `features/core-workspace/memory/src/handler.mjs:28-40` calls `context.memoryStore.list({ includePrivate: true, limit: 50, offset: 0, order: 'recent' })`.
  4. `packages/memory/src/supabase-store.ts:41-47` queries PostgREST table **`public.memories`** (`GET /rest/v1/memories?owner_id=eq.<owner>&or=(expires_at.is.null,expires_at.gt.<now>)&status=eq.active&select=...&order=created_at.desc,id.asc&limit=50&offset=0`).
  5. Table schema & RPCs come from `0001_core.sql`, `0030_memory_core.sql`, `0032_memory_functions.sql`, and `0033_memory_tiers_and_purpose.sql`.
- **Why `"Normal memories 0 items"` appears:**
  - **Primary cause (by design):** Chat messages are saved only to `public.chat_threads` / `public.chat_messages`, **never** to `public.memories`. Because Chat's `ChatMemoryPort` is read-only, talking in Chat never creates any row in `public.memories`. Rows only enter `public.memories` when Amit explicitly adds them on the Memory page (`memory.remember`, gated by power policy).
  - **Secondary cause (if rows exist):** Any row in `public.memories` with `private=true`, `tier='sensitive'`, or sensitive/secret text detected by `classifyWorkspaceContent` (`handler.mjs:35-37`) is placed in the `private` list rather than `normal`, leaving `counts.normal === 0`.
- **Live DB row count check (`public.memories`):**
  - **NOT RUN (BLOCKED — `SUPABASE_URL` / DB credentials are not present in this VM; per rules, no credential files opened and no access control bypassed).**

---

## 3. Kya ek chat ki baat doosre naye chat mein pahunchti hai?

- **Ek hi thread ke andar (same `thread_id`, e.g. History -> "Isi chat ko jaari rakho"):** **YES** — `packages/chat/src/pipeline.ts:212-222` loads up to 40 recent messages of that same `threadId` from `chat_messages` (within 1000-token history budget) and frames them as conversation history for the model.
- **Ek chat (Thread A) se doosre naye chat (Thread B) mein:** **NO (automatic transfer nahi hota).**
  - `pipeline.ts` sirf current `input.threadId` ke `chat_messages` padhta hai, kisi doosre thread ke messages nahi.
  - Do alag chats ke beech sirf ek bridge hai: `public.memories` (jise `ChatMemoryPort.recall()` har turn par padhta hai).
  - Kyunki Chat se `public.memories` mein kuch bhi write (`remember`) nahi hota, Thread A ki koi bhi baat Thread B mein **nahi** pahunchti — jab tak Amit khud Memory page par manually koi normal (T1) memory save na kare (aur tab wo T1 memory `recall()` ke zariye naye chat mein aa sakti hai).

---

## 4. What Was NOT Run

- **Live Supabase `public.memories` row count query:** `NOT RUN (BLOCKED — no DB credentials in VM)`
- **Live Preview `/api/memory/memory.list` HTTP call:** `NOT RUN (BLOCKED — Vercel Authentication SSO + owner session required; not bypassed)`

---

## 5. Secret Scan

- `REPORT-MEMORY-DIAGNOSIS.md`: **0 matches** (verified before push).
