# D4 Bundle 1 — State snapshot

| Area | Delivered here | Still requires acceptance/integration |
|---|---|---|
| Safety Center UI | Kill state, owner-visible powers, A/B/C class, current/effective max/registry max, owner level control, keyset audit list | Browser/390px visual QA and live API mount |
| Power policy | Class A L4, B L3, C L2; DB cap; personal/irreversible L2 | S22 power registration and review |
| Approvals UI | One-time approval list, full definition hash, status, two-step revoke, keyset pagination | S12 producer/consumer integration and live approval rows |
| Server handlers | Plain `handle(action, request, context)`, owner auth, anon key + owner bearer, executePower, fresh fail-closed kill check | LEAD mount in existing dispatcher |
| Audit | Metadata-only decision intent and transactional activity-log design | PostgreSQL/RLS integration and audit failure tests |
| SQL | Proposed approval table, ENABLE + FORCE RLS, owner policy, guarded transitions, owner-invoker RPCs | Review and apply through accepted migration process only |
| Device/voice/backup | Class C / L2, device pairing existing cap, voice silence never yes | Device, voice and backup engines remain out of scope |

## Release gate

Status remains **PARTIAL** until LEAD API mounting, S22 power acceptance, SQL 0093 review/application, S12 exact-hash producer/consumer work and live owner-isolation tests are complete. The D4 pages do not toggle the global kill switch.
