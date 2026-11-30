# CR-D3-B1-REGISTRY-SHELL — deferred shared registration and UI mount

**Owners:** LEAD / S00. This patch intentionally does not modify protected shared files.

1. `scripts/register` currently regenerates `self/registry/*.json`. Once LEAD accepts this bundle, run registration on a separate reviewed change and include the five feature units with their current `manifest.json` dependencies. Do not hand-edit generated registry files in this patch.
2. Mount the five supplied React pages from the existing More Features/Customize shell: `SkillsPage`, `PluginsPage`, `ConnectorsPage`, `UrlDiscoverPage`, `ApiManagementPage`. The shell file is outside S11's allowed folder boundary and is intentionally untouched.
3. Route/API mounts are defined in `CHANGE_REQUEST_LEAD_API.md`; no new `api/` file or Vercel rewrite is required.
4. Add shell navigation and route-level lazy loading in a separate LEAD-owned change. Until that change lands, the pages are source-complete feature modules but are not reachable from the running app shell.
5. Test the final combined build at 390 CSS pixels after the shell mount. This bundle includes responsive CSS rules but does not claim a browser screenshot/overflow PASS.
