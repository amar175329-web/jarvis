export type KillView = { state: 'off' | 'on' | 'unreadable'; epoch: number | null; changed_at: string | null };
export type PowerClass = 'A' | 'B' | 'C';
export type SafetyPower = {
  id: string;
  name: string;
  owner_squad: string;
  power_class: PowerClass;
  autonomy_current: number;
  max_level: number;
  registry_max_level: number;
  reversible: boolean;
  personal_or_irreversible: boolean;
  needs_confirm: boolean;
};
export type SafeAuditItem = {
  id: string;
  ts: string;
  actor: string;
  action: string;
  target: string | null;
  detail: Record<string, string | number | boolean>;
  ok: boolean;
  decision_id: string | null;
};
export type Keyset<T> = { items: T[]; next_cursor: string | { ts: string; id: string } | null; kill: KillView; controls_enabled?: boolean };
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
    throw new Error(message ?? `Safety Center request failed (${response.status}).`);
  }
  return payload.data;
}

export const safetyCenterApi = {
  status: () => post<{ kill: KillView; controls_enabled: boolean }>('safety-center.status'),
  powers: (after?: string | null) => post<Keyset<SafetyPower>>('safety-center.powers.list', { limit: 40, ...(after ? { after } : {}) }),
  audit: (before?: { ts: string; id: string } | null) => post<Keyset<SafeAuditItem>>('safety-center.audit.list', { limit: 30, ...(before ? { before } : {}) }),
  setPowerLevel: (power_id: string, level: number) => post<{ power: SafetyPower; kill: KillView; controls_enabled: boolean }>('safety-center.power-level.set', { power_id, level, confirmed: true }),
};
