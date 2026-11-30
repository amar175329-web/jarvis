# api-management
STATUS: built
WHAT IT IS: API Management screen for safe credential inventory metadata. Raw API keys are never entered, displayed, returned or logged by this UI.
WHAT IT CAN DO:
- List provider/label/status/fingerprint/created/expiry metadata for vault entries.
- Revoke a credential reference after S22 approval and explicit confirmation.
- Document server-side encryption and rotation requirements for future credential storage.
WHAT IT CANNOT DO / LIMITS:
- Cannot accept or return raw API keys, OAuth access/refresh tokens, passwords, or ciphertext to the browser.
- Cannot create provider credentials or perform OAuth in this bundle.
- Cannot read provider private data or call a model.
HOW IT WORKS: The UI calls a plain handle(action, request, context) module mounted by LEAD. The proposed 0090 schema stores only authenticated ciphertext, nonce/tag, key version and safe metadata; encryption key is server-only. Handler responses use an allow-list that excludes ciphertext. Owner bearer + anon key + RLS are used; no service-role key.
INPUTS / OUTPUTS: Actions: api-keys.list, api-keys.revoke (LEAD mount pending). Storage proposal: public.api_key_vault; not applied. Connector credential storage proposal: public.connector_credentials.
USES / USED BY: Uses: features.customize.connectors, api.auth, packages.brain, packages.harness. Used by: S11 customize flow.
POWER LEVEL & CONFIRMATION: L0 default. Revocation is an irreversible external/security action: S22 must approve at L2, max L2, needs_confirm=true. Kill switch ON/unreadable blocks it.
EXAMPLES:
- “API keys ke provider labels dikhao, values nahi.”
- “Old credential revoke karo” (S22-approved L2 power + confirm required).
KNOWN ISSUES:
- Vault DB schema is proposal-only; no credential write/encrypt/decrypt operation is enabled.
- The browser sees safe metadata only; never expose keys in reports, errors, logs or model context.
CHANGE LOG:
- (append-only) 2026-11-26: S11 D3 Bundle 1 folder-first specification drafted before code. Version 0.1.0.
- (append-only) 2026-11-26: S11 implemented allow-listed vault metadata projection, revoke handler contract, responsive UI and focused tests. Credential tables remain proposal-only; no encryption runtime or credential creation is enabled.
