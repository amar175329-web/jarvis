# Antigravity Build Prompt — D4 Bundle 1 (Safety Center + Approvals)

Use exact `jarvis-repo-P31.zip` baseline with `LEAD_MERGED_9_PATCHES_on_P31.patch` already applied. Keep all existing D3/merged-9 rules. Folder-First is mandatory: read/update the existing feature `KNOWLEDGE.md` and `manifest.json` before implementation. Do not redesign the approved app shell or existing tokens.

1. Keep Safety Center under `features/system/safety-center/` and Approvals under `command-center/approvals/`. Keep the plain server interface `handle(action, request, context)` in each feature folder.
2. Add the UI routes in the existing app shell. The page must remain usable at 390px with no horizontal overflow.
3. Safety Center lists the live kill state and all owner-visible powers. Show power name/ID, Class A/B/C, current L0-L4, effective max and registry max. Level choices are bounded by min(database `max_level`, class cap); personal-tagged or irreversible is always <=L2.
4. Approvals lists one-time automation approvals with `automation_id`, exact SHA-256 definition hash, state and timestamps; revoke is two-step explicit owner action and sends both row ID and exact hash.
5. All list endpoints use keyset pagination. Do not add offset pagination or unbounded lists.
6. ON or unreadable kill state disables all interactive controls in both pages. Keep polling status; do not offer a kill-switch toggle on these pages. Server mutations independently re-read kill through `executePower` immediately before the RPC.
7. All mutations write generic metadata-only decision intent first, then call `executePower`. The SQL RPC atomically mutates state and writes a safe `activity_log` row. Never log automation text, raw request, private content or secrets.
8. Use only Supabase anon key and the authenticated owner's bearer JWT, with RLS. Never use service-role/elevated secrets in feature/app code.
9. Do not add any `api/` file. LEAD mounts the handler actions into the existing shared API dispatcher. Do not modify `vercel.json`, `packages/contracts/`, `self/registry/*.json`, `packages/brain/data/powers.seed.json`, or `packages/db/migrations/`.
10. Review `CHANGE_REQUEST_API.md`, `CHANGE_REQUEST_POWERS.md` and `0093_d4_safety_approvals_proposal.sql` as CR/proposal only. Do not seed powers or apply SQL in this patch.
11. Device pairing, voice and backup are included only as safety-policy touchpoints: existing device pairing remains L2 confirmation; Hindi affirmative words only count as voice yes and silence never does; export/share/backup operations are Class C L2. Do not build device pairing, STT/TTS or backup/restore engines.
12. Run policy/handler tests, type/build checks, and browser tests at 390px when dependencies exist. Record exact command results. Anything not actually run must say NOT RUN; do not claim end-to-end readiness before LEAD mount, accepted powers, accepted SQL and S12 integration.
