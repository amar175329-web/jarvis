# CR-D3-B1-VERCEL — Preserve existing Hobby function routing

**Owner:** LEAD / S00. **Decision requested:** approve a no-op for `vercel.json` in D3 Bundle 1.

## Exact file decision

- File: `vercel.json`
- Change requested: **none**. Keep the file byte-for-byte unchanged.
- Existing P31 rewrite already maps `/api/tasks/:action` to `/api/tasks?action=:action` and `/api/reminders/:action` to the same existing function. D3 clients call `/api/tasks/<action>`, so the current rewrite is sufficient.
- Existing `functions` configuration stays as-is. Do not add a function pattern, route, rewrite or include-file glob.

## Why

Vercel Hobby's 12/12 function budget must not be increased. The D3 server units are plain `handle(action, request, context)` modules mounted by LEAD in the existing `api/tasks/index.ts`; they are not serverless entrypoints.

## Acceptance

1. `git diff --name-only` for the D3 patch contains no `vercel.json` path.
2. All D3 action paths are dispatched by the existing `/api/tasks/:action` rewrite and one existing function.
3. No new `api/` path or Vercel function is introduced.
