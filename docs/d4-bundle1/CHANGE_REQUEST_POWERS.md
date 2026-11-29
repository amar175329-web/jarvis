# CR-D4-B1-S22 — Safety Center and Approvals powers

**Decision owner:** S22 / LEAD. **No power registry or seed file is changed by this patch.** Register only through the accepted S22 power-management path.

| Power ID | Owner | Class | autonomy_default | autonomy_current | max_level | needs_confirm | reversible | tags |
|---|---|---:|---:|---:|---:|---|---|---|
| `safety-center.read` | S22 | A | 4 | 4 | 4 | false | true | `[]` |
| `approvals.read` | S22 | A | 4 | 4 | 4 | false | true | `[]` |
| `approvals.create` | S22 | C | 2 | 2 | 2 | true | true | `[personal]` |
| `safety-center.power-level.update` | S22 | C | 2 | 2 | 2 | true | false | `[personal]` |
| `approvals.revoke` | S22 | C | 2 | 2 | 2 | true | false | `[personal]` |

Notes:

- Read projections are owner-only and metadata-limited. The read powers are reversible, untagged and capped at L4.
- `safety-center.power-level.update`, `approvals.create` and `approvals.revoke` are Class C and must remain at current/max L2. A fresh owner intent audit is required before `executePower`; explicit `confirmed:true` is required.
- Any personal-tagged or irreversible power has a hard ceiling L2 even if a malformed registry row attempts a higher cap. The UI additionally clamps Class A/B/C to L4/L3/L2 and never exceeds DB `max_level`.
- Existing `device.pair` is already registered at max L2 with confirmation in the current P31 seed; this bundle does not change it. Pairing or device-permission mutation remains Class C.
- Existing export/share/backup powers are not reseeded here. Export, external sharing and irreversible backup/restore operations are Class C/L2.
- Do not update `self/registry/*.json`, `packages/brain/data/powers.seed.json`, contracts or migrations in this squad patch.
