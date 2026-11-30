# CR-D3-B1-CONTRACTS — Keep shared contracts unchanged

**Owner:** LEAD / S00. **Decision requested:** approve a no-op for `packages/contracts/` in D3 Bundle 1.

## Exact file decision

- Path: `packages/contracts/`
- Change requested: **none**. Keep all files, exports, generated schemas and package metadata byte-for-byte unchanged.
- D3 action payload validation is local to the two feature-owned handlers and uses strict allow-lists. The handlers expose the existing generic HTTP `Request` / `Response` shape and do not require a shared event, chat or power contract extension.
- Action strings mounted by LEAD are listed in `CHANGE_REQUEST_LEAD_API.md`; they do not add a new global power schema. S22 owns the power rows through its accepted pathway.

## Exact implementation boundary

Do not add `Skill*`, `Plugin*`, `Connector*` or `ApiKey*` exports to `packages/contracts/` in this bundle. Do not edit the contracts manifest, package exports, schema files or generated artifacts. LEAD mounts the local handlers without changing a shared schema package.

## Acceptance

1. D3 patch path audit contains no `packages/contracts/` path.
2. The existing contracts package remains unchanged and existing package tests remain LEAD's responsibility.
3. Any later shared contract requirement is submitted as a new, separately reviewed CR with the exact schema and consumer list; it is not silently added during the D3 integration.
