# CHANGE REQUEST — H1 Memory Feed + Chat Notice Mount (p35e only)

**Target:** `p35e-chatui` branch only. The React components in this patch are additive; this document tells Antigravity where to mount them in p35e. Do not modify the p35e files from this deliverable directly.

## 1. Memory page: real rows + Jarvis feed

**Existing UI route:** the p35e Memory page (the P31 snapshot does not contain the p35e page implementation; the diagnosis identifies `features/core-workspace/memory` as the feature and its handler path as `features/core-workspace/memory/src/handler.mjs`).

**Existing API path:** `POST /api/memory/memory.list` -> `vercel.json` rewrite `/api/memory/:action` -> `api/tasks/index.ts` -> `dispatchS09` -> `features/core-workspace/memory/src/handler.mjs` -> `SupabaseMemoryStore` (`public.memories`, owner-scoped).

**Before intent:** the page renders normal/private memory lists; chat-created rows do not exist and there is no `Jarvis ne yaad kiya` feed.

**After intent:**

- Mount `features/core-workspace/memory/ui/JarvisMemoryFeed.tsx` inside the p35e Memory page below the existing memory counts / graph, using the existing page container and authenticated owner session.
- Supply rows from the new owner-scoped `SupabaseChatMemoryFeed`; do not create a separate API file. Add actions to the existing `api/tasks/index.ts` dispatch and memory feature handler: `memory.chat_feed.list`, `memory.chat_feed.unlock`, `memory.chat_feed.forget`, `memory.chat_feed.pin`, `memory.chat_feed.private`, `memory.chat_feed.undo`.
- Build the server-side adapters with the authenticated owner's bearer plus Supabase anon key only. Derive owner id from the session; never accept an owner id from the body.
- T1 feed rows may include their title/body. T2 list response must include metadata only (id, lock-state, created date, allowed action metadata); it must not return T2 title/body/why. Call the unlock RPC only after the UI submits a typed purpose from the approved enum (`plan_workout`, `day_status`, `medicine_reminder`, `budget`, `ask`). Do not log the typed purpose alongside returned T2 data, and do not log T2 data at all.
- Wire Forget/Pin/Private/Undo to `SupabaseMemoryLifecycle`. These are reversible actions; show an Undo action while the server-provided undo window is valid. Forget means status `forgotten`, not a hard delete. Keep old/superseded records for history and reversal.
- Keep the existing manual memory UI and routes working. The new feed is an additional tab/section, not a destructive replacement.

**Schema/types alignment:** the P31 `Memory` type and `SupabaseMemoryStore` selected `COLS` do not currently include `origin` or `thread_id`; the p35e server adapter should extend those shapes to include the proposal-backed fields. The deployed database must not be assumed to have them until Amit approves and applies the proposal SQL.

## 2. Chat: compact save notice

**File:** `app/src/components/Chat.tsx` (p35e existing file; do not edit in this additive patch).

**Before intent:** Chat sends `{ thread_id, text }`; there is no automatic capture notice.

**After intent:** render `app/src/components/JarvisMemoryNotice.tsx` immediately below the assistant response that completed the turn. Only show the safe `notices` returned from the API. Normal T1 can show `Yaad rakha: ...`; private T2 must show generic `Yaad rakha (private)` only. Do not reconstruct titles from local message text, do not expose model-generated T2 text, and do not show a success notice before the server confirms a saved row.

## 3. App mount and mobile layout

**File:** `App.tsx` (p35e existing file; do not edit in this additive patch).

**Before intent:** p35e owns the Memory and Chat route composition.

**After intent:** mount the feed on the existing Memory screen and the notice in Chat's assistant-message renderer; preserve the existing navigation, feature guards, and loading/error states. The page must fit a 390px viewport: one-column feed, wrapping actions, no fixed-width table, no horizontal page scroll. The provided `jarvis-memory-feed.css` uses a 480px breakpoint; keep it or improve it without enlarging the page beyond the viewport.

## 4. Failure and privacy states

- Render explicit `connected`, `khaali`, `error`, and `disabled` states; never render a connection failure as an empty list.
- T2 is locked by default, remains locked after refresh, and is cleared from component state when the user taps “Lock private details” or leaves the page.
- If purpose validation, auth, kill-state read, or RPC fails, leave private details locked.
- One-tap actions must have loading/disabled feedback and a user-readable error. Do not locally pretend that a failed Forget/Undo succeeded.
- No T2 text in browser console, analytics, URL, query string, local storage, or error boundary metadata.
- Do not create `api/memory/*` or another `api/` file. Keep the existing rewrite and mount the new actions through `api/tasks/index.ts`.
