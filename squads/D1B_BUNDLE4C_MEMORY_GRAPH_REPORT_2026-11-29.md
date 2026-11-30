# D1b Bundle 4c — Memory Graph fix report

**Base:** exact `jarvis-repo-P31.zip` plus `LEAD_MERGED_9_PATCHES_on_P31.patch`
**Patch scope:** this fix only; diff is generated against P31 + merged-9. It does not contain the 4b patch or a cumulative 4b+4c replacement.
**Status:** PARTIAL — implementation and focused checks pass; real browser / Android interaction remains NOT RUN.

## Memory updated (7 points)

1. Zoom `+` / `−` now changes the graph zoom by exactly `0.3` per press, with bounded minimum and maximum values.
2. Pointer drag pans the graph; two active pointers pinch-zoom around their moving midpoint.
3. Double-tap on touch and double-click on mouse zoom at the interaction point.
4. Tapping a region bubble zooms and centres that region in the canvas.
5. Skills count only owner-scoped `library_items` rows whose `kind` is `skill` (and which are not explicitly marked non-owner or from a different source). Registry `FEATURE` entries—including `features.customize.skills`—are counted in `Jarvis khud`, not Skills.
6. A region with no rows displays the literal `0` and `abhi khaali`; no sample or fallback count is generated. Private/masked/quarantined rows are not turned into graph nodes.
7. Region node lists appear only when zoom is at least `1.4` **and** that region has actual items. Empty regions never reveal a node-view panel.

## RULES compliance

1. **FOLDER-FIRST:** reused the existing Memory feature folder; updated its `KNOWLEDGE.md` and bumped `manifest.json` to `0.3.0` in the same patch.
2. **ONE HOME:** graph model / gesture helpers and their tests stay under `features/core-workspace/memory`; UI stays under that feature's `ui/` folder. No executable code was added under `memory/`.
3. **AUTONOMY:** graph is a read-only L0 view; no new action or elevated power was introduced.
4. **KILL SWITCH / audit:** no mutation path was added; existing handler gates are unchanged.
5. **SECRETS / personal data:** no private content is added to graph nodes; no credentials, owner memory data, or secrets were added to the patch. `memory/` remains documentation/manifest only.
6. **TRUTH:** Memory workspace manifest status remains `broken`; this patch does not claim the feature is live or production-ready.
7. **CONTRACTS:** no API route, event, table, schema, migration, or shared contract was changed. Owner-library rows are an optional owner-scoped component input; this patch does not invent a new endpoint.
8. **Approved UI:** graph is mounted as a fifth Memory workspace tab and uses the existing card, color tokens and typography style; no shell redesign was made.
9. **Merge checks:** `npm run register` and `npm run check -- --base a9172c2` both passed.

## Changed paths

- `features/core-workspace/memory/src/graph-model.ts`
- `features/core-workspace/memory/src/graph-viewport.mjs`
- `features/core-workspace/memory/src/graph-viewport.d.mts`
- `features/core-workspace/memory/ui/MemoryGraphCanvas.tsx`
- `features/core-workspace/memory/ui/memory-graph.css`
- `features/core-workspace/memory/ui/MemoryWorkspacePage.tsx`
- `features/core-workspace/memory/tests/graph-model.test.mjs`
- `features/core-workspace/memory/tests/graph-viewport.test.mjs`
- `features/core-workspace/memory/KNOWLEDGE.md`
- `features/core-workspace/memory/manifest.json`
- generated registry projections: `self/registry/features.json`, `self/registry/knowledge-index.json`, `self/registry/units.json`

## Commands run and evidence

- `git apply --check /mnt/data/LEAD_MERGED_9_PATCHES_on_P31.patch` on a fresh P31 extraction — **PASS**.
- `NODE_OPTIONS=--experimental-strip-types node --test features/core-workspace/memory/tests/*.test.mjs` — **19 passed, 0 failed, 0 skipped**. This includes simulated pointer events against the viewport controller; it is a Node unit test, not a browser test.
- `tsc --noEmit --jsx react-jsx --target ES2022 --module ESNext --moduleResolution Bundler --skipLibCheck --allowJs --checkJs false /tmp/memory-react-shim.d.ts features/core-workspace/memory/ui/MemoryWorkspacePage.tsx features/core-workspace/memory/ui/MemoryGraphCanvas.tsx features/core-workspace/memory/src/graph-model.ts features/core-workspace/memory/src/graph-viewport.d.mts` — **PASS, no diagnostics**. The temporary React declaration shim was required because this P31 tree has no installed `node_modules` / React type dependency.
- `NODE_OPTIONS=--experimental-strip-types npm run register` — **REGISTER OK: 170 units, 0 agent offices created, 0 registry files rewritten** (final repeat).
- `NODE_OPTIONS=--experimental-strip-types npm run check -- --base a9172c2` — **CHECK PASSED: 170 units, 40 containers; diff rule checked**.
- `git diff --check` — **PASS**.
- Current-fix `git apply --check` against a separately re-extracted P31 tree after applying merged-9 — **PASS** (see final patch validation).

## Browser / device test report

- Real browser DOM test (Chrome / Firefox / Safari): **NOT RUN**.
- Browser pinch / touch double-tap / pointer-capture interaction: **NOT RUN**.
- Actual Android phone preview (including Amit's phone): **NOT RUN**.
- 390px browser visual / overflow / screenshot test: **NOT RUN**.
- Node pointer-event simulation: **RUN**, 12 graph model / viewport tests passed as part of the 19-test Memory suite. This is not represented as a real-browser PASS.
- Vite production build / `npm ci`: **NOT RUN**; dependencies are not installed in the supplied tree.

The runtime reports Node `v22.16.0`; repository `package.json` requires `>=22.18`, so Node tests and repo scripts used `--experimental-strip-types`. No real browser validation is claimed.

## Known integration boundary

The current app call does not yet pass an owner-scoped `library_items` result into `MemoryWorkspacePage`; the graph therefore shows Skills as `0 / abhi khaali` now, as requested. The model accepts only the owner-scoped `ownerLibraryItems` projection for future skills data. Registry features are sourced from generated `self/registry/units.json`. The separate `memory_links` graph store remains planned; this patch is a region overview and does not pretend to traverse database links.

## Final patch contract

The deliverable patch is a unified Git diff from the exact `P31 + merged-9` baseline commit (`a9172c2` in the validation copy). Only this 4c fix is included; the merged-9 patch is a prerequisite, not embedded in the deliverable.
