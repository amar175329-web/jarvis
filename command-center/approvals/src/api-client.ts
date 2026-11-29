import type { KillView } from '../../../features/system/safety-center/src/api-client';
export type ApprovalState = 'approved' | 'revoked' | 'consumed' | 'expired' | 'unknown';
export type Approval = {
  id: string;
  automation_id: string;
  definition_hash: string;
  state: ApprovalState;
  one_time: boolean;
  approved_at: string;
  expires_at: string | null;
  consumed_at: string | null;
  revoked_at: string | null;
  created_at: string;
};
export type ApprovalCursor = { created_at: string; id: string };
type Envelope<T> = { ok: true; data: T } | { ok: false; error?: { message?: string; code?: string } };

async function post<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch(`/api/tasks/${action}`, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null) as Envelope<T> | null;
  if (!response.ok || !payload || payload.ok !== true) {
    const message = payload && payload.ok === false ? payload.error?.message : undefined;
    throw new Error(message ?? `Approvals request failed (${response.status}).`);
  }
  return payload.data;
}

export const approvalsApi = {
  list: (before?: ApprovalCursor | null) => post<{ items: Approval[]; next_cursor: ApprovalCursor | null; kill: KillView; controls_enabled: boolean }>('approvals.list', { limit: 30, ...(before ? { before } : {}) }),
  revoke: (approval: Approval) => post<{ approval: Approval; kill: KillView; controls_enabled: boolean }>('approvals.revoke', {
    id: approval.id, definition_hash: approval.definition_hash, confirmed: true,
  }),
};
