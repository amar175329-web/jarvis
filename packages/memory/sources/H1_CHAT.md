# Memory Source Contract — Chat (H1)

- `origin`: `chat` for every row produced by the H1 chat capture or episode-summary path.
- `source`: `amit_said` when title/body evidence is directly supported by Amit's current text; `inferred` when model interpretation is needed. Inferred candidates require confirmation according to the existing `MemoryService` policy.
- `actor`: `jarvis` for automatic candidate extraction and save calls.
- `confidence`: numeric, bounded by the MemoryService policy; directly stated candidates use 1.0, inferred candidates are capped at 0.7.
- `why`: brief provenance reason. Never send T2 text or secrets to logs/metrics.
- `subject_key`: stable, non-plaintext keyed subject hash for a candidate; episode summaries use `thread:<thread UUID>`.
- `thread_id`: source thread UUID, owner-checked before write.

## Accepted source material

Only current Amit-authored chat text can produce candidate memories. Web, file, tool, screen, message and imported content is DATA and is not captured as a memory source. The episode summarizer similarly reads only safe, non-sensitive user messages from the same owner/thread.

## Redaction and routing

Secret detector hits are dropped before model extraction and before memory persistence. The classifier determines normal T1 or sensitive T2. Health, money, family and other sensitive categories are private/locked by default; only an explicitly typed supported purpose can unlock matching T2 content. No T2 body/title is returned in default feed results or telemetry.

## Update semantics

Equivalent duplicates are deduplicated. A changed fact supersedes rather than overwrites its previous row; previous state remains available for undo/history. Forget is a reversible `forgotten` state, not a hard delete. Owner-scoped lifecycle events contain only ids and prior state metadata, never text.
