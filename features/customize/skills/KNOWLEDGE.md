# skills
STATUS: built
WHAT IT IS: Skills catalogue and owner-managed metadata screen. This unit stores skill descriptors only; it does not execute prompts or invoke a model.
WHAT IT CAN DO:
- Provide inline edit and owner-confirmed removal controls for saved skill descriptors.
- List curated skill references with clearly marked planned/UNVERIFIED status.
- Create, edit and remove owner-scoped skill metadata after S22 power approval.
- Validate skill identifiers and metadata without storing private text or prompt bodies.
WHAT IT CANNOT DO / LIMITS:
- Cannot run skills, read private prompts, call a model, download third-party code, or install packages.
- Does not claim any third-party licence unless verified in the Team Pack; current external licence status is UNVERIFIED.
HOW IT WORKS: The UI reads metadata from the owner-scoped library registry. Server mutations are exposed only through handle(action, request, context), use the owner bearer token with the Supabase anon key and RLS, write metadata-only intent before executePower, and fail closed on kill-switch ON/unreadable. L0 is observe-only; S22 must approve and raise any mutating power to its capped level before it can run.
INPUTS / OUTPUTS: Actions: skills.list, skills.add, skills.update, skills.remove (LEAD mount pending). Storage: public.library_items(kind=skill); metadata only.
USES / USED BY: Uses: none. Used by: S11 customize flow.
POWER LEVEL & CONFIRMATION: L0 default. Any add/update/remove action requires its S22-registered power at L2 and explicit confirmed=true; max L2. No model call is made.
EXAMPLES:
- “Mere skills ki list dikhao.”
- “Is skill ka short description update karo” (confirmation + approved power required).
KNOWN ISSUES:
- Skill content and model execution remain out of scope.
- No private text, passwords, tokens or API keys are accepted in metadata.
CHANGE LOG:
- (append-only) 2026-11-26: S11 D3 Bundle 1 folder-first specification drafted before code. Version 0.1.0.
- (append-only) 2026-11-26: S11 implemented metadata catalogue, owner-handler contract, responsive page and focused tests. Version 0.1.0; API/shell mount remains LEAD-owned.
