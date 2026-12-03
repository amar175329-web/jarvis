import type { KillState } from './types.ts';

/** Converts any kill-reader failure into `unreadable`; callers must fail closed. */
export async function safeKillState(read: () => KillState | Promise<KillState>): Promise<KillState> {
  try { return await read(); } catch { return 'unreadable'; }
}
