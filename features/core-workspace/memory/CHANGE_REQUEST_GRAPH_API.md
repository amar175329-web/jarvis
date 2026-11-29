# CR-D1B-B4B — Memory graph links + complete graph paging

**Owner:** LEAD / S00 for the shared API contract; S09 supplies the UI adapter.
**Base:** P31 + merged-9 + D1b Bundle 4a (list-first).
**Status:** Proposal only. No server handler, route, contract, registry, migration, or `entity_links` table is changed by D1b Bundle 4b.

## 1. Scope and dependencies

The UI adapter is implemented in `ui/graph-links.ts` and currently uses an empty mock. It accepts a viewport, node IDs, region IDs, cluster mode, limit, and opaque cursor. It does not create edges from proximity or semantic guesses.

The live adapter depends on the D3 Bundle 2.1 `0091` proposal for `entity_links` with the fields:

- `src_type`
- `src_id`
- `dst_type`
- `dst_id`
- `kind`

LEAD must confirm that proposal/table and its owner/RLS policy before mounting the read action. The exact table ownership columns and foreign-key joins remain whatever the accepted 0091 contract defines; this CR does not invent or migrate them.

## 2. Link query action — existing shared memory route only

Add `memory.graph-links` to the existing memory action dispatcher after LEAD acceptance. Reuse the existing `/api/memory/:action` shared function and its current owner-session, bearer-JWT, anon-key, no-store and RLS flow. **Do not add an `api/` file, a Vercel rewrite, or a new serverless function.** This bundle intentionally does not edit `src/handler.mjs`.

### Request

```json
{
  "viewport": { "x": 0, "y": 0, "width": 1254, "height": 1254, "zoom": 0.9 },
  "node_ids": ["memory:00000000-0000-4000-8000-000000000001"],
  "region_ids": ["about", "knowledge", "episodes"],
  "cluster_by": "none",
  "limit": 300,
  "cursor": null
}
```

Validation:

- `viewport.x/y/width/height/zoom` must be finite; width and height must be positive. Clamp zoom to the accepted graph range.
- `node_ids` is optional and contains at most 300 typed keys (`<type>:<id>`). Reject oversized input rather than silently truncating it.
- `region_ids` is optional and must contain known, non-private region IDs only. The two reserved region slots are never queryable.
- `cluster_by` is `region` or `none`.
- `limit` is an integer from 1 through 300; default 100.
- `cursor` is an opaque nullable keyset cursor. Never accept a client-provided SQL fragment or raw offset.

### Response

```json
{
  "edges": [
    {
      "src_type": "memory",
      "src_id": "00000000-0000-4000-8000-000000000001",
      "dst_type": "note",
      "dst_id": "00000000-0000-4000-8000-000000000002",
      "kind": "confirmed",
      "src_region_id": "about",
      "dst_region_id": "knowledge"
    }
  ],
  "clusters": [
    { "from": "about", "to": "knowledge", "confirmed": 12, "guesses": 3 }
  ],
  "next_cursor": null
}
```

`cluster_by: "region"` returns weighted `clusters` aggregated server-side from all qualifying links in the requested viewport/regions; it must not return thousands of raw edge rows. `cluster_by: "none"` returns typed entity edges for the supplied `node_ids` (or viewport when no IDs are supplied). A record with `kind === "guess"` is tentative; all other accepted link kinds are rendered as confirmed unless the accepted 0091 contract defines a stricter allow-list.

### Pagination

Use keyset pagination in a stable composite order over the exact `entity_links` fields:

`(src_type, src_id, dst_type, dst_id, kind)`

The opaque cursor encodes the last complete tuple. Use a strict tuple comparison for the next page and deterministic ascending order. `next_cursor` is null only when no later row exists. Do not paginate links with offset/limit offsets. Region aggregate output is bounded by the number of non-private region pairs; `limit` still bounds returned clusters.

## 3. Privacy and ownership requirements

- Resolve every endpoint under the authenticated owner and the existing RLS policy. Do not trust a client-supplied owner ID.
- Exclude a link unless **both** endpoints resolve to owner-visible, normal/non-private records. Do not expose private IDs, endpoint types, link existence, titles, tags, counts by linked-private entity, or any joined content through either `edges` or `clusters`.
- The private region is never included in `region_ids` and never appears in a cluster response. Private counts continue to come only from existing aggregate/count endpoints.
- The UI also fails closed: it only displays the other endpoint when that endpoint is already in the normal graph projection. An unresolved endpoint is not rendered as a placeholder.
- Return only the edge metadata listed above and aggregate counts. No text/body/title fields are needed in this endpoint.
- Fail closed on missing owner context, unavailable RLS, unknown endpoint type, or classifier uncertainty. Do not use service-role credentials.

## 4. Complete graph-node search and keyset paging — required companion work

The current Memory handler supports `limit` + `offset` with a maximum page of 100. Existing Notes/Projects endpoints return bounded lists (currently up to 200), while the task endpoint returns its existing list. The Bundle 4b UI therefore exposes all currently loaded records through local search, filters, virtual list, `Aur memory dikhao`, and the 300-node canvas window, but it cannot yet guarantee discovery of every source record across a very large account.

Before claiming full data coverage, LEAD must add a keyset-backed graph-node read action to the same existing shared route (no new `api/` file):

```json
{
  "query": "meeting",
  "region_id": "episodes",
  "sources": ["memory", "note", "project", "task"],
  "limit": 100,
  "cursor": null
}
```

Return only normal owner-visible records in a unified typed projection, plus `next_cursor`, a total/estimated count and `region_counts` for all eleven non-private regions. These region counts must describe the full owner-visible source set, not just the current page. Use a stable opaque keyset over the unified sort tuple `(updated_at DESC, source_type ASC, source_id DESC)`; source adapters must map to that tuple without offset pagination. Private records must not enter the result and must not influence query snippets or facets. The UI's `Aur dikhao` action should use that cursor for every source, not just memory rows. Keep registry/self data sourced from `self/registry` and not copied into memory storage.

## 5. Acceptance tests

- Owner A cannot read Owner B's links or graph nodes; all row joins remain under owner RLS.
- Any edge with a private, missing, unknown, or classifier-uncertain endpoint is absent from both detail and region-cluster results.
- Confirmed and `guess` links preserve their distinct counts and line styles.
- Cluster query aggregates all qualifying links into weighted region pairs; entity query returns no more than 300 rows and paginates without gaps/duplicates using the opaque cursor.
- Search/filter is case-insensitive according to the accepted product contract and scans all source pages without dropping records.
- Cursor tampering, stale cursors, invalid viewport, reserved/private region IDs, and limits above 300 fail safely.
- The client continues to render no more than 300 canvas nodes and uses a virtualized list for the full node result set.
- Private record contents, IDs, titles, link endpoints and text never appear in browser payloads, logs, audit rows, or telemetry.
