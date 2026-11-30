# connectors
STATUS: built
WHAT IT IS: Connector framework and UI for describing external services and configuring metadata safely. It is not an OAuth/provider integration runtime.
WHAT IT CAN DO:
- Expose edit, permission-review and remove controls for saved endpoint metadata.
- List, add, update, set permissions for, and remove connector registry metadata.
- Display status and configured transport metadata for MCP/API adapters.
- Display provider placeholders for Google Calendar/Tasks, habit tracker, notes, Gmail, Drive, GitHub, Notion, WhatsApp, YouTube, Instagram and Spotify.
- Keep credentials out of browser-visible data and expose only safe status/fingerprint metadata.
WHAT IT CANNOT DO / LIMITS:
- No actual provider OAuth, API requests, message sending, calendar writes, media control, or third-party actions are implemented.
- No provider repository URLs or external library licences are assumed; those details remain UNVERIFIED until Amit supplies/approves them.
- Google Calendar/Tasks, habit tracker and notes-app entries are design placeholders only.
HOW IT WORKS: Connector metadata uses existing public.library_items(kind=connector); no duplicate general registry is created. Owner mutations use handle(action, request, context), readOwnerSession, owner bearer + anon key + RLS, metadata-only decisions intent, executePower and a live kill-switch check immediately before the mutation. Any future tokens must be encrypted server-side; browser receives only status and non-secret metadata.
INPUTS / OUTPUTS: Actions: connectors.list, connectors.add, connectors.update, connectors.permissions, connectors.remove (LEAD mount pending). Storage: public.library_items(kind=connector); future encrypted credential store is proposal 0090 only.
USES / USED BY: Uses: api.auth, packages.brain, packages.harness, features.customize.skills, features.customize.plugins, features.customize.url-discover. Used by: S11 customize flow.
POWER LEVEL & CONFIRMATION: L0 defaults for all new powers. External connector actions must be S22-approved at L2 with confirmed=true and max_level=2. No provider action exists yet.
EXAMPLES:
- “Spotify aur WhatsApp connector cards dikhao.”
- “MCP endpoint ka config save karo” (metadata only; S22 approval + L2 confirmation required).
KNOWN ISSUES:
- No outbound provider call is made.
- MCP/API endpoint metadata is validated but not fetched or probed.
- Kill switch ON/unreadable blocks all connector/plugin mutations and any future external action.
CHANGE LOG:
- (append-only) 2026-11-26: S11 D3 Bundle 1 folder-first specification drafted before code. Version 0.1.0.
- (append-only) 2026-11-26: S11 implemented owner-scoped metadata handler, connector placeholders, endpoint validation, permission/status UI and focused tests. API/shell mount and encrypted-vault proposal await LEAD/DB acceptance.
