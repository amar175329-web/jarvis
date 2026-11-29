# memory
STATUS: broken
WHAT IT IS: Owner-only Memory workspace with an 11-region pastel brain graph, list-first fallback, normal T1 entries and count-only private T2 entries. It uses the existing packages.memory policy, classifier and secret detector.
WHAT IT CAN DO:
- Keep normal memory entries in the normal response and show private entries only as a generic `Private item` with a `private` badge.
- Render the pastel brain as an 11-path Canvas 2D graph, with configuration-driven regions, a two-slot reserve, a 300-node cap, search, region filters, zoom/pan, virtualized list mode and selected-node linked-item sheet.
- Map normal memory, notes, projects, tasks and self-registry units into typed nodes; never copy self-registry content into the memory table.
- Keep private entries out of node models and linked-item projections; only a lock and aggregate count are shown.
- Reject raw passwords, OTPs, identity numbers, payment secrets and API credentials before persistence.
- Route every handler action through the registered power adapter; a missing power gate fails closed.
WHAT IT CANNOT DO / LIMITS:
- The Memory graph UI is built, but the feature is not yet production-ready. LEAD has not mounted the handlers, S22 power seeds are not accepted, migration 0070 is still only a proposal, and the live `entity_links` API CR is pending.
- S19 Vault encryption is not present. Private plaintext stays owner-scoped and masked; no model call, embedding, preview or normal-list projection is allowed.
- Decision 014 and Decision 015 are policy references, not registry unit IDs. S22 registered powers are a pending change request, not a registry link.
HOW IT WORKS:
- `src/handler.mjs` delegates content checks to `src/privacy.mjs`. That module reuses S08 `classifySensitivity()` and receives `classifyMemoryText` / `findMemorySecrets` adapters from the real `packages/memory/src/classify.ts` and `packages/memory/src/redact.ts` exports.
- Shared-guard private content is policy-checked and written directly as T2 with `tokens: []`; raw secrets are refused. Private outputs contain only a generic placeholder.
- LEAD must mount the plain handler in the existing shared API function with owner session, user bearer/RLS context and registered powers. No new `api/` route is added.
- The graph UI adds no `api/` file and does not edit `src/handler.mjs`, `vercel.json`, contracts, registry or migrations. The live link read and complete multi-source keyset APIs are specified only in `CHANGE_REQUEST_GRAPH_API.md`.
INPUTS / OUTPUTS: Input: owner-scoped memory actions and content. Output: normal memory records or metadata-only private placeholders; no private plaintext in list/export output.
USES / USED BY: Uses `packages.memory`, `features.core-workspace.task-manager`, `features.core-workspace.notes-files`, `features.core-workspace.projects`, plus `self/registry/units.json` for Jarvis/system/device nodes. It continues to use `memory.rules` and `memory.engine` policy knowledge. Mounted from the app shell after LEAD accepts integration.
POWER LEVEL & CONFIRMATION: L0 owner screen; actions require the registered memory powers, owner confirmation for risky operations, an audit why-line, and a fail-closed kill switch.
EXAMPLES: `memory.list` returns ordinary rows separately from private placeholders; `password is hunter2` and `OTP 482913` are refused.
KNOWN ISSUES: Status remains `broken` rather than `built` because LEAD API mounting, S22 powers and required migrations are not accepted. The live `entity_links` graph endpoint and complete multi-source keyset node/search endpoint remain CR-only. Current Memory pages use offset paging (maximum 100); Notes/Projects are currently bounded to 200. Region counters are loaded-page counts until LEAD adds the full-source `region_counts` aggregate. Browser first-paint, Canvas render, and 390px physical/browser tests are NOT RUN. Decision 014/015 references and S22 power requirements are descriptive text only, not manifest links.
CHANGE LOG:
- 2026-11-22: Initial S09 bundle draft added; private output boundary and T2 no-embed path recorded.
- 2026-11-23: P29 delta: replace invalid manifest links; use only registered unit IDs; add real packages/memory detector integration coverage; remain unaccepted pending LEAD/S22/Antigravity integration.
- 2026-11-27: D1b Bundle 4b adds the segmented brain graph UI, config-driven regions, Canvas node cap, adapter boundary and graph API CR. Live edges, complete multi-source keyset paging, browser/mobile validation and LEAD/S22 integration remain pending.
