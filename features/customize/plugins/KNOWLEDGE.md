# plugins
STATUS: built
WHAT IT IS: Plugin catalogue and owner-managed plugin metadata. This unit can describe plugin adapters but does not load executable third-party code.
WHAT IT CAN DO:
- Let the owner enable/disable metadata and remove saved references with explicit confirmation.
- Show curated plugin/MCP references with explicit planned status and UNVERIFIED licence state.
- Save curated reference metadata, mark a saved plugin enabled/disabled, and remove owner-scoped metadata after S22 approval.
- Show adapter capability and connection state as metadata only.
WHAT IT CANNOT DO / LIMITS:
- Cannot execute a plugin, start a process, make outbound API calls, or install external code.
- Cannot enable external actions while the kill switch is ON or unreadable.
HOW IT WORKS: Plugin descriptors are stored as public.library_items(kind=plugin). Mutations are routed through handle(action, request, context), owner bearer + anon key + RLS, metadata-only intent, executePower and a live fail-closed kill-switch read. External side effects are future connector actions, not part of this bundle.
INPUTS / OUTPUTS: Actions: plugins.list, plugins.add, plugins.enable, plugins.remove (LEAD mount pending). Storage: public.library_items(kind=plugin).
USES / USED BY: Uses: features.customize.connectors. Used by: S11 customize flow.
POWER LEVEL & CONFIRMATION: L0 default. Mutations require L2 + explicit confirmation with max L2. All plugin actions are blocked when kill switch ON/unreadable.
EXAMPLES:
- “Kaun se plugin references available hain?”
- “Plugin ko enable karo” (only after S22 approves and L2 confirmation).
KNOWN ISSUES:
- No remote plugin loader or sandbox runtime in this bundle.
- No licence or open-source claims: all references show UNVERIFIED.
CHANGE LOG:
- (append-only) 2026-11-26: S11 D3 Bundle 1 folder-first specification drafted before code. Version 0.1.0.
- (append-only) 2026-11-26: S11 implemented reference catalogue, metadata save/enable/remove contract, responsive page and focused tests. Version 0.1.0; no executable plugin loader.
