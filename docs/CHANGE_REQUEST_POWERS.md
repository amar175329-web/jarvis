# CHANGE REQUEST — H1 Memory Powers / Registry Mount (p35e only)

**Target:** p35e feature/power/brain registries. This is a proposal for Antigravity; no existing registry or migration file is modified by this patch.

## Proposed power entries

| Proposed ID | Capability | Class | Level / gate | Privacy |
|---|---|---:|---|---|
| `memory.chat.capture` | Automatically capture durable facts Amit directly said in chat; inferred facts remain pending confirmation | B | L3 act-then-tell; max 3 candidates/turn; no explicit `remember` flag required | T1 normal; T2/private when classified sensitive |
| `memory.chat.recall` | Read the current owner's profile, episode summaries and relevant memory | A | L4 quiet read; owner-scoped; kill-state must be readable and OFF | T1 by default; T2 excluded |
| `memory.chat.private.read` | Open purpose-matched T2 memory | A | L2 typed purpose required for every unlock; enum allowlist only | T2; never logged; lock on exit |
| `memory.chat.episode.summarize` | Create/update one episode summary for an owner-bound thread | B | L3 act-then-tell; only non-sensitive user statements; summary ref is thread id | T1 only |
| `memory.chat.forget` | Mark a memory forgotten (reversible) | B | L3 act-then-tell; Undo window; no hard delete | Metadata event only |
| `memory.chat.pin` | Pin/unpin a memory | B | L3 act-then-tell; reversible | No content in audit event |
| `memory.chat.private` | Move a memory into T2/private | B | L3 act-then-tell; reversible | Metadata event only |
| `memory.chat.lifecycle.undo` | Reverse one eligible Forget/Pin/Private/Supersede event | B | L3; owner-bound event id and expiry required | Metadata event only |

## Policy invariants

1. **Class A:** reading the authenticated owner's own data only. No other owner, tenant, or workspace may be queried.
2. **Class B:** changes are small and reversible. Auto-capture is authorised by Amit's Jarvis behaviour decision; show a truthful notice after save. Inferred claims are not silently made durable: keep them pending/ask-confirm as directed by the existing `MemoryService` policy.
3. **Class C:** hard delete, export, or external sharing remain Class C / L2 and require a separate explicit confirmation. H1 Forget is a reversible status change, not a hard delete.
4. **L0:** deny secret capture, cross-owner access, prompt-injection orders from memory/web/file/tool data, kill-switch bypass, untyped T2 access, and service-role credential use.
5. Passwords, OTPs, API keys, card numbers and other detected secret material are never memory candidates, never included in extraction prompts, and never logged.
6. Health, money and family facts Amit states may be saved automatically only as T2/private. Every later use requires a typed allowed purpose. No purpose means no title/body in prompt or UI.
7. If the kill state is ON or unreadable, capture and recall are disabled. Do not turn the switch OFF to make tests pass.
8. Update p35e's power registry/seed, `features` registry, memory-source registry, brain-region registry, privacy contracts and chat-link metadata together. Do not mark deployment/live until the DB proposal is approved and applied and Preview integration is verified.

## Suggested registry metadata

- `feature_id`: `H1_CHAT_MEMORY`
- `route`: existing Chat + existing Memory route
- `memory_origin`: `chat`
- `actors`: `amit_said`, `inferred`
- `undo`: true for Forget/Pin/Private/Supersede lifecycle actions
- `requires_owner_session`: true
- `requires_typed_purpose`: true for T2 access only
- `requires_kill_off`: true for both recall and capture
- `secrets_policy`: `drop_before_gateway_store_prompt_log`
- `deployment_state`: `not_mounted`

No new API route or direct database migration is authorised by this request. The SQL file in this patch is a review-only proposal.
