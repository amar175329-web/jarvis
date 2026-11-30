# D3 Bundle 1 — Changed Files

## Feature manifests and knowledge (folder-first)

- `features/customize/skills/manifest.json`
- `features/customize/skills/KNOWLEDGE.md`
- `features/customize/plugins/manifest.json`
- `features/customize/plugins/KNOWLEDGE.md`
- `features/customize/connectors/manifest.json`
- `features/customize/connectors/KNOWLEDGE.md`
- `features/customize/url-discover/manifest.json`
- `features/customize/url-discover/KNOWLEDGE.md`
- `features/system/api-management/manifest.json`
- `features/system/api-management/KNOWLEDGE.md`

## Skills

- `features/customize/skills/src/catalog.mjs`
- `features/customize/skills/src/catalog.d.mts`
- `features/customize/skills/ui/SkillsPage.tsx`
- `features/customize/skills/ui/skills.css`
- `features/customize/skills/tests/catalog.test.mjs`

## Plugins

- `features/customize/plugins/src/catalog.mjs`
- `features/customize/plugins/src/catalog.d.mts`
- `features/customize/plugins/ui/PluginsPage.tsx`
- `features/customize/plugins/ui/plugins.css`
- `features/customize/plugins/tests/catalog.test.mjs`

## Connectors and shared owner runtime

- `features/customize/connectors/src/catalog.mjs`
- `features/customize/connectors/src/catalog.d.mts`
- `features/customize/connectors/src/owner-runtime.ts`
- `features/customize/connectors/src/handler.ts`
- `features/customize/connectors/ui/ConnectorsPage.tsx`
- `features/customize/connectors/ui/connectors.css`
- `features/customize/connectors/tests/catalog.test.mjs`
- `features/customize/connectors/tests/handler.test.mjs`
- `features/customize/connectors/tests/migration-proposal.test.mjs`

## URL Discover

- `features/customize/url-discover/src/url-policy.mjs`
- `features/customize/url-discover/src/url-policy.d.mts`
- `features/customize/url-discover/ui/UrlDiscoverPage.tsx`
- `features/customize/url-discover/ui/url-discover.css`
- `features/customize/url-discover/tests/url-policy.test.mjs`

## API Management

- `features/system/api-management/src/handler.ts`
- `features/system/api-management/src/safe-fields.mjs`
- `features/system/api-management/src/safe-fields.d.mts`
- `features/system/api-management/ui/ApiManagementPage.tsx`
- `features/system/api-management/ui/api-management.css`
- `features/system/api-management/tests/handler.test.mjs`
- `features/system/api-management/tests/safe-fields.test.mjs`

## CRs, proposal and delivery docs

- `features/customize/connectors/proposals/0090_d3_connector_vault_PROPOSAL.sql`
- `features/customize/connectors/docs/CHANGE_REQUEST_LEAD_API.md`
- `features/customize/connectors/docs/CHANGE_REQUEST_VERCEL.md`
- `features/customize/connectors/docs/CHANGE_REQUEST_CONTRACTS.md`
- `features/customize/connectors/docs/CHANGE_REQUEST_S22_POWERS.md`
- `features/customize/connectors/docs/CHANGE_REQUEST_REGISTRY_SHELL.md`
- `features/customize/connectors/docs/REPORT.md`
- `features/customize/connectors/docs/ANTIGRAVITY_BUILD_PROMPT.md`
- `features/customize/connectors/docs/CHANGED_FILES.md`
- `features/customize/connectors/docs/TEST_RESULTS.tap`
- `features/customize/connectors/docs/STATE_SNAPSHOT.md`
- `features/customize/connectors/docs/AMIT_NEXT_STEPS.md`

## Explicitly untouched

`api/`, `vercel.json`, `packages/contracts/`, `packages/db/migrations/`, `self/registry/*.json`, `app/src/`, S12 automations, S13 model-provider/configuration/preferences/themes/usage, and any real provider OAuth/API implementation.
