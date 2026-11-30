# url-discover
STATUS: built
WHAT IT IS: URL Discover safely parses a user-supplied URL and suggests only local provider-catalogue matches.
WHAT IT CAN DO:
- Normalize HTTP/HTTPS URLs, extract host/origin and match known provider labels.
- Reject unsafe schemes, embedded credentials, localhost/private-network hostnames and malformed URLs.
- Show a preview without making any network request.
WHAT IT CANNOT DO / LIMITS:
- Cannot fetch the URL, scrape pages, follow redirects, probe endpoints or infer OAuth scopes.
- Cannot create a connector or send the URL to a model.
HOW IT WORKS: The pure url-policy helper parses the input locally; it never invokes fetch. Matching is against a fixed, reviewed catalogue and returns only provider labels plus the supplied host. Unsafe inputs fail closed.
INPUTS / OUTPUTS: Input: one URL string. Output: normalized URL, host, provider candidate or a generic unknown result. No DB writes or API route required.
USES / USED BY: Uses: features.customize.connectors. Used by: S11 customize flow.
POWER LEVEL & CONFIRMATION: L0 local parsing only; no confirmation required because no external action or network request occurs.
EXAMPLES:
- “https://www.spotify.com se connector candidate identify karo.”
- “Is URL ka preview karo; page open mat karna.”
KNOWN ISSUES:
- No arbitrary remote network access. Private IP and local names are blocked.
- Provider matching is a hint, not proof of ownership or API compatibility.
CHANGE LOG:
- (append-only) 2026-11-26: S11 D3 Bundle 1 folder-first specification drafted before code. Version 0.1.0.
- (append-only) 2026-11-26: S11 implemented a no-fetch URL policy parser, provider matching preview UI and focused tests. Remote fetching is intentionally absent.
