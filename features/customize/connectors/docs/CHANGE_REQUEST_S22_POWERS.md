# CR-D3-B1-S22 — S11 skill, plugin, connector and vault powers

**Decision owner:** S22 / LEAD. **No power row, registry JSON, migration or seed is changed by this bundle patch.** All new powers begin at L0; no automatic autonomy upgrade is allowed.

## New power IDs (all seed at L0)

Every row below uses `autonomy_default=0`, `autonomy_current=0`, `max_level=2`, `needs_confirm=true`, `owner_squad='S11'`. Keep tags where shown. Do not register actions as enabled merely because metadata exists.

| Power ID | Purpose | reversible | tags | Allowed execution level |
|---|---|---:|---|---|
| `skill.update` | Update skill descriptor metadata | true | `personal` | L2 + confirm |
| `skill.remove` | Remove owner skill descriptor | true | `personal` | L2 + confirm |
| `plugin.remove` | Remove plugin metadata entry | true | `personal` | L2 + confirm |
| `connector.add` | Save MCP/REST endpoint metadata | true | `personal` | L2 + confirm |
| `connector.update` | Update endpoint/transport metadata | true | `personal` | L2 + confirm |
| `connector.permissions` | Change connector permission metadata | true | `personal` | L2 + confirm |
| `connector.remove` | Remove connector metadata | true | `personal` | L2 + confirm |
| `connector.external-action` | Future provider action that contacts an external service | false | `personal,message,secret` | **L2 + confirm only** |
| `api-key.revoke` | Revoke a stored credential reference | false | `secret,personal` | **L2 + confirm only** |

## Existing seeded rows to normalize through the S22-approved path

- `skill.add` currently appears in `0020_powers_seed.sql` at default/current L1, max L2. Reset default/current to L0, retain max L2 and `needs_confirm=true`.
- `mcp.connect-server` currently appears at default/current L1, max L2. Reset default/current to L0, retain max L2 and `needs_confirm=true`.
- `plugin.install` already seeds at default/current L0, max L2, `needs_confirm=true`; retain that policy.

Do not edit or replay `0020_powers_seed.sql` in this bundle. S22 owns the approved owner-row seed/update procedure.

## Fixed behaviour

- Unknown/missing power, current level L0/L1, current > max, owner mismatch, unreadable/ON kill switch or intent-audit failure means deny.
- L2 means explicit confirmation every time. Client sends `confirmed: true` only after the owner presses the final confirm button.
- Any connector action that sends, publishes, writes, deletes, modifies a remote account, starts playback, sends mail/messages, or changes remote calendar/tasks is an external side effect and must use L2 + confirmation. Do not create a generic background/automatic bypass.
- Kill switch ON or unreadable blocks plugin, connector and vault mutations. Do not toggle the kill switch in tests.
- S11 code must not read/write service-role key, log secrets, or send private text to a model.
