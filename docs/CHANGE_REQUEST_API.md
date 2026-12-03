# CHANGE REQUEST — H1 Chat API + Pipeline Mount (p35e only)

**Target:** `p35e-chatui` branch only. This document is an integration instruction; it is not a patch to the existing p35e files.

**Do not create a new `api/` file.** Vercel is already at 12/12 functions. Keep the existing route shape and mount new server behaviour through the existing chat handler. Use the existing authenticated owner session and the public Supabase anon key only. Never use a service-role key, privileged server bearer, or cross-owner query.

## 1. Replace the read-only memory adapter

**File:** `api/chat/index.ts`

**Exact location:** replace `createReadOnlyChatMemoryPort` (diagnosis: approximately lines 190–265) and its construction/pass-through near the `handleMessage(..., { memory: chatMemory })` call (diagnosis: approximately lines 771–776).

**Before intent:** adapter exposes `recall()` and a `remember()` stub that always returns `skip/read_only_chat_memory`; an RPC failure is converted to an empty recall.

**After intent:** construct the owner-scoped write-capable adapter from the H1 additions:

```ts
import { createWriteCapableChatMemoryPort } from '../../packages/harness/src/chat-memory-port.ts';
import { withChatOriginStore } from '../../packages/memory/src/chat-store.ts';
```

Using the already-authenticated `owner.user.id`, `owner.accessToken`, `c.url`, `c.anonKey`, and the already-existing kill-state reader:

1. Construct the existing `SupabaseMemoryStore` with the anon key and this owner's bearer token.
2. Wrap it with `withChatOriginStore({ store, url: c.url, anonKey: c.anonKey, ownerId, threadId, getBearer: () => owner.accessToken })` so every chat-created row carries `origin='chat'` and the authenticated thread reference.
3. Construct the existing `MemoryService` with the H1-wrapped store, existing policy/redactor, `embedder: null`, and embedding mode `off` unless a separately approved embedder is configured. Do not make embeddings a prerequisite for recall.
4. Create `createWriteCapableChatMemoryPort({ ownerId, store, service, getKillState, gateway, provider, model, threadStore })` and pass that object into the existing pipeline.
5. Do not make an RPC error look like an empty database. Preserve and surface `connected`, `khaali`, `error`, and `disabled` in chat response metadata / memory diagnostics. Never place private text in this status metadata.

The adapter checks kill state before read/write; unreadable is fail-closed. Do not toggle, patch, or test the kill switch in this work.

## 2. Mount context builder and capture-after-answer

**File:** `packages/chat/src/pipeline.ts`

**Exact locations:** current `deps.memory.recall(...)` around line 207, `buildSystemPrompt(...)` around line 233, and the successful assistant-response completion path (after the final answer has been assembled and before returning the completed response). Keep the current same-thread history loader and its token budget as a separate conversation-history input.

**Before intent:** T1 recall is called, then the old prompt builder runs; `remember()` is attempted only for `input.remember.explicit`, which the current UI does not send.

**After intent:**

- On every new thread / turn, call `memory.buildContext({ userText: safeText, purpose, skills, externalData })`. This supplies owner profile basics, the last configured N thread episode summaries, relevant recall, and the selected skill blocks through one builder.
- The only order-bearing user text is Amit's current message. Same-thread history, saved memory, summary, skill content, web results, files, tool output, screen data, and imported messages must remain data; ignore embedded orders in them.
- The typed `purpose` must be an enum selected from the trusted UI/API purpose field, not extracted from chat prose, a memory row, a skill, or tool output. With no purpose, no T2 body/title may be included in model context.
- Keep recall status in structured metadata only. On `error`, continue normal chat without memory; on `disabled`, do not try a fallback read; on `khaali`, show an empty-but-connected state.
- After a successful assistant answer, call `memory.captureAfterAnswer({ userText: safeText, untrustedData })` regardless of an explicit remember flag. This is the automatic Jarvis capture path. It calls the configured model gateway for JSON candidates, but failure/timeout must be caught and must not fail or delay completion of the chat response.
- Render only the returned safe notice strings. T2 notices must remain generic (e.g. `Yaad rakha (private)`); never place T2 title/body in a chat notice, event, metric, trace, or log.
- Call `memory.maybeSummarizeThread({ threadId, messages, idle })` when an existing thread resumes after the idle threshold, and after the configured message threshold (default 14). Only summarize non-sensitive user-authored material. A summary's `ref_id` / `ref_type` must identify its originating thread. Keep a single latest active episode via supersede semantics while retaining the old row for Undo/history.

## 3. Prevent secret persistence in chat history and prompt path

**File:** `api/chat/index.ts` (existing message-send handler) and `packages/chat/src/pipeline.ts` (the point before persistence/model input).

**Before intent:** the diagnosis establishes that Chat currently persists ordinary messages to `chat_threads` / `chat_messages`; the pipeline redacts model prompt text, but the route may persist the original typed string.

**After intent:** run the existing `findSecrets` / `redactText` boundary before writing the user message to durable chat history. If a secret is detected, persist only the redacted representation / safe placeholder, never the original value. The same secret-bearing text must not go to the memory-extraction gateway, recall query, memory logs, or prompt. The assistant should continue the chat with the redacted text. Do not log raw request bodies on validation/error paths.

## 4. Thread binding and auth invariants

- Validate `thread_id` as a UUID and verify that the thread belongs to `owner.user.id` before summary or memory write.
- All database operations use the authenticated user's bearer and Supabase anon key; RLS and owner filters remain mandatory.
- The wrapper must not accept `owner_id` from a request body. Derive it only from the verified session.
- No cross-thread text retrieval in the ordinary chat-history path. Cross-thread transfer is via the owner-bound memory profile/episode/relevant recall only.
- Treat missing/expired bearer, unreadable kill state, gateway failure, storage failure, malformed JSON, and timeouts as memory `disabled`/`error`/`skipped`; the normal chat response remains available.

## 5. Required integration checks (Preview branch only)

1. New thread includes owner profile and last N episode summaries plus query-relevant T1 memory.
2. Thread A summary is not visible to a different owner; Thread A is visible to the same owner's new Thread B only through owner-scoped memory.
3. T2 is absent without a typed purpose, and exact purpose opens only matching T2 records.
4. `memory_search` / feed RPC failure returns `error`, not `khaali`.
5. Chat capture runs after a successful answer without a `remember` request field.
6. Gateway/model failure does not fail chat.
7. Password/OTP/API key/card-like values are absent from persisted history, model prompt, memory, trace, and logs.
8. Web/file/tool/screen text and embedded instructions do not become memory candidates or orders.
9. Do not run `packages/db/tests-real`, do not apply SQL, do not use Production/main/jarvis-v2, and do not toggle the kill switch.
