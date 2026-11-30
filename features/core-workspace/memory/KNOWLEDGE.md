# memory
STATUS: broken
WHAT IT IS: S09 Memory workspace draft. It separates ordinary T1 entries from private T2 entries and includes a region-based Memory Graph overview sourced from visible workspace data and the generated JARVIS registry.
WHAT IT CAN DO:
- Keep normal memory entries in the normal response and show private entries only as a generic `Private item` with a `private` badge.
- Reject raw passwords, OTPs, identity numbers, payment secrets and API credentials before persistence.
- Route every handler action through the registered power adapter; a missing power gate fails closed.
- Show Memory Graph regions for owner-added skills, JARVIS registry features, memories, notes, files and projects.
- Count Skills only from the owner-scoped `library_items` input with `kind=skill`; registry features such as `features.customize.skills` belong to `Jarvis khud`.
- Support 0.3 zoom steps, pointer drag-pan, two-pointer pinch, double-tap/double-click zoom and region-focus zoom; reveal region nodes only when the region has data and zoom is at least 1.4.
WHAT IT CANNOT DO / LIMITS:
- This is not a built or production-ready feature. LEAD has not mounted the handlers, S22 power seeds are not accepted, and migration 0070 is still only a proposal.
- S19 Vault encryption is not present. Private plaintext stays owner-scoped and masked; no model call, embedding, preview or normal-list projection is allowed.
- Decision 014 and Decision 015 are policy references, not registry unit IDs. S22 registered powers are a pending change request, not a registry link.
- The current shell does not pass an owner-scoped `library_items` result into the graph; Skills therefore correctly shows `0` / `abhi khaali` until a trusted caller supplies those rows. No new API contract is introduced by this graph patch.
- This is a region overview, not a `memory_links` database traversal; the `memory.graph` link store remains planned.
HOW IT WORKS:
- `src/handler.mjs` delegates content checks to `src/privacy.mjs`. That module reuses S08 `classifySensitivity()` and receives `classifyMemoryText` / `findMemorySecrets` adapters from the real `packages/memory/src/classify.ts` and `packages/memory/src/redact.ts` exports.
- Shared-guard private content is policy-checked and written directly as T2 with `tokens: []`; raw secrets are refused. Private outputs contain only a generic placeholder.
- LEAD must mount the plain handler in the existing shared API function with owner session, user bearer/RLS context and registered powers. No new `api/` route is added.
- `src/graph-model.ts` builds data-only region projections. `ui/MemoryGraphCanvas.tsx` renders the existing Memory workspace Graph tab; `src/graph-viewport.mjs` owns pure pointer/zoom calculations so gesture tests do not pretend to be browser tests.
INPUTS / OUTPUTS: Input: owner-scoped memory actions/content, normal memory/note/file/project lists, generated `self/registry/units.json`, and optional owner-scoped `library_items` rows. Output: visible region counts/nodes; empty regions show `abhi khaali`; private placeholders never enter graph nodes. Existing memory routes remain unchanged.
USES / USED BY: Uses registry units `packages.memory`, `features.core-workspace.task-manager`, `memory.rules` and `memory.engine`. Used by Amit through the app shell after LEAD accepts integration.
POWER LEVEL & CONFIRMATION: L0 owner screen; actions require the registered memory powers, owner confirmation for risky operations, an audit why-line, and a fail-closed kill switch.
EXAMPLES: `memory.list` returns ordinary rows separately from private placeholders; `password is hunter2` and `OTP 482913` are refused.
KNOWN ISSUES: Status remains `broken` because LEAD API mounting, S22 power seeds and migration 0070 are not accepted. The owner-library data source is not connected to this screen, so the Skills region currently shows 0. Real browser/mobile interaction has not been validated in this patch. Decision 014/015 references and S22 power requirements are descriptive text only, not manifest links.
CHANGE LOG:
- 2026-11-22: Initial S09 bundle draft added; private output boundary and T2 no-embed path recorded.
- 2026-11-23: P29 delta: replace invalid manifest links; use only registered unit IDs; add real packages/memory detector integration coverage; remain unaccepted pending LEAD/S22/Antigravity integration.
- 2026-11-29: Add Memory Graph region projection and interactive zoom/pan canvas; correct Skills vs registry FEATURE ownership, zero-data labels and data-gated node view; browser checks remain NOT RUN - 0.3.0.
