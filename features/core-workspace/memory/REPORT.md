# D1b Bundle 4b — Memory Dimaag Graph

**Base:** P31 + merged-9 patch + D1b Bundle 4a list-first Memory workspace.
**Scope:** `features/core-workspace/memory/` only.
**Delivery state:** Graph UI and client adapter delivered; live `entity_links` and full multi-source keyset APIs remain LEAD CR items.

## Memory updated — 7 points

1. **Memory updated — 11 brain regions.** The supplied pastel brain image was colour-segmented into 11 actual `Path2D` contours. The source illustration is retained only as a faint 12%-opacity watermark; canvas draws the editable interaction layer.
2. **Memory updated — region configuration.** `REGIONS` now supplies IDs, Hinglish names, source labels, tap actions, colours and layout anchors. Two reserved slots render as dim, non-interactive plus bubbles. Region counts are labelled as loaded counts until the all-source `region_counts` aggregate is returned by the future keyset API.
3. **Memory updated — canvas graph.** A single Canvas 2D layer draws region counts/weighted cluster lines at overview zoom and node dots/edges at detail zoom. Confirmed edges are thicker; `kind: "guess"` edges are thin and dashed. No SVG node-per-record layer is created.
4. **Memory updated — actual source records.** Normal memory, note, project, task and registry entries are mapped to typed graph nodes. “Jarvis khud”, system/safety and device regions read the existing self registry JSON; they are not copied into memory records.
5. **Memory updated — interactions.** Pointer pan, wheel and +/- zoom, region drill-down, selected-node edge highlighting, linked-item bottom sheet with cursor-based “Aur linked items”, search, region filters, 300-node paging and virtualized list mode are present. A node-specific viewport request is passed to the links adapter when a node is selected.
6. **Memory updated — private vault.** Private content is never mapped into graph nodes or list text. The pink region and private sheet display only a lock and aggregate count. Unknown link endpoints are suppressed in the detail sheet, so an unresolved endpoint cannot leak a possible private record.
7. **Memory updated — scale and boundaries.** The Canvas layer is capped at 300 nodes, the graph list is virtualized, and `graph-links.ts` provides a cursor-capable mock adapter interface. Existing Notes/Files/Projects forms and the List-first toggle remain available. Server handlers, `api/`, `vercel.json`, contracts, registry and migration paths were not edited by this bundle.

## Architecture and known integration boundary

- `ui/brain-region-paths.ts` contains the colour-segmented path contours; `ui/brain-pastel-reference.png` is the faint visual watermark.
- `ui/graph-model.ts` owns the `REGIONS` configuration, source-to-node mapping, stable positioning, local filtering, canvas cap and virtual-list windowing.
- `ui/graph-links.ts` defines `GraphLinksAdapter`, viewport/node/region/cluster/limit/cursor request data and the empty mock. The default mock intentionally contains **zero fabricated edges**.
- `CHANGE_REQUEST_GRAPH_API.md` defines the future `memory.graph-links` read action, viewport/cluster aggregation, limit+cursor keyset contract, owner/RLS and private-endpoint restrictions. It also specifies the companion all-source keyset search/paging required for complete coverage.
- The current repository does not contain the accepted D3 Bundle 2.1 0091 `entity_links` implementation. Until LEAD accepts and mounts the CR, the real UI correctly shows “adapter mock” and no links. Proximity is never treated as a relationship.
- Existing Memory rows are fetched through the existing offset API (maximum 100 per request). Notes/Projects lists are bounded (currently maximum 200); tasks use the existing list endpoint. Local search sees loaded normal entries only, and brain/strip counters are explicitly labelled loaded counts rather than complete totals. `Aur memory dikhao` advances memory rows; complete cross-source keyset paging is pending the CR. No records are deleted or silently filtered from the server.
- Private note/project placeholders are used only for counts. Files are private by design and are displayed as a locked aggregate count.

## Commands run and results

1. `node --experimental-strip-types --test features/core-workspace/memory/tests/*.test.mjs` — **15 passed, 0 failed, 0 skipped** (8 graph-specific tests plus 7 existing memory privacy/handler tests).
2. Synthetic graph preparation: **100,000 memory nodes + 300,000 links**, maximum **300 visible nodes**, **1,000 search hits**, **300 link rows** in the bounded mock page. Latest clean-packaged-tree run: **324.5 ms** (`GRAPH_BENCH rows=100000 links=300000 visible_nodes=300 search_hits=1000 cluster_edges=300 elapsed_ms=324.5`).
3. The stress number is the measured local TypeScript graph-model/search/mock-page/position preparation time. It is **not** a browser first-paint, full Canvas draw, API/DB latency, or phone measurement.
4. Temporary-shim TypeScript check for `MemoryWorkspacePage.tsx` and `MemoryGraphCanvas.tsx` — **exit 0, no diagnostics**. The shim was stored under `/tmp` and is not part of the patch.
5. `git diff --check` — **PASS** on the packaged feature diff.

## NOT RUN (do not report as PASS)

- Real browser first-screen timing / complete screen-open target of approximately 2 seconds: **NOT RUN**.
- Actual Canvas rendering benchmark at 100k/300k in a browser: **NOT RUN**.
- 390px browser screenshot, touch/pan/zoom overflow validation, and physical Android phone test: **NOT RUN**.
- Full Vite/React production build: **NOT RUN**. Dependency installation could not be completed in the supplied environment (`npm ci --offline` lacked cached packages; online install did not complete), and `tsc` consequently reported missing `vite/client` types.
- Live `entity_links` API, database/RLS/privacy acceptance, multi-source keyset paging, and backend integration: **NOT RUN**; CR only.

## Acceptance gates

1. LEAD accepts and mounts the existing-route `memory.graph-links` API contract after D3 Bundle 2.1 0091 is accepted.
2. LEAD adds and verifies the unified graph-node keyset/search endpoint before advertising “all data discoverable” across memories, notes, projects and tasks.
3. Run API owner-isolation, cursor, private-endpoint suppression, confirmed/guess and cluster aggregation tests.
4. Complete actual browser first-paint/Canvas benchmarks and the 390px mobile test; record the device/browser and measured numbers.
