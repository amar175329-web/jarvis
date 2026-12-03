import type { Memory, MemoryTier } from './types.ts';

export type LifecycleAction = 'forget' | 'pin' | 'private' | 'supersede';
export type LifecycleStatus = 'active' | 'superseded' | 'forgotten';
export type LifecycleSnapshot = {
  status: LifecycleStatus;
  pinned: boolean;
  tier: MemoryTier;
  private: boolean;
  superseded_by: string | null;
  valid_to: string | null;
};
export type LifecycleResult = {
  ok: true;
  eventId: string | null;
  memoryId: string;
  action: LifecycleAction;
  undoUntil: string | null;
};

/**
 * Metadata-only reversible control plane. It never accepts memory title/body or a T2
 * payload. Production implementation calls owner-scoped RPCs proposed in H1_PROPOSAL.sql.
 */
export interface MemoryLifecyclePort {
  forget(memoryId: string): Promise<LifecycleResult>;
  pin(memoryId: string, pinned: boolean): Promise<LifecycleResult>;
  makePrivate(memoryId: string): Promise<LifecycleResult>;
  undo(eventId: string): Promise<{ ok: true; memoryId: string; restored: boolean }>;
}

export type LifecycleFetch = typeof fetch;
export type SupabaseLifecycleConfig = {
  url: string;
  anonKey: string;
  ownerId: string;
  getBearer: () => string | Promise<string>;
  fetch?: LifecycleFetch;
};

export class SupabaseMemoryLifecycle implements MemoryLifecyclePort {
  private readonly config: SupabaseLifecycleConfig;
  private readonly fetcher: LifecycleFetch;
  constructor(config: SupabaseLifecycleConfig) {
    if (!/^[0-9a-f-]{36}$/i.test(config.ownerId)) throw new Error('ownerId must be a UUID');
    if (!config.url.startsWith('https://') && !config.url.startsWith('http://localhost')) throw new Error('Supabase URL must be HTTPS (localhost allowed for tests)');
    this.config = config;
    this.fetcher = config.fetch ?? fetch;
  }
  private async rpc<T>(body: Record<string, unknown>): Promise<T> {
    const bearer = await this.config.getBearer();
    if (!bearer || !this.config.anonKey) throw new Error('owner session unavailable');
    const response = await this.fetcher(`${this.config.url}/rest/v1/rpc/memory_lifecycle_action_h1`, {
      method: 'POST',
      headers: {
        apikey: this.config.anonKey,
        Authorization: `Bearer ${bearer}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_owner: this.config.ownerId, ...body }),
    });
    if (!response.ok) throw new Error(`memory lifecycle unavailable (${response.status})`);
    return await response.json() as T;
  }
  private async apply(action: LifecycleAction, memoryId: string, payload: Record<string, unknown> = {}): Promise<LifecycleResult> {
    if (!/^[0-9a-f-]{36}$/i.test(memoryId)) throw new Error('memoryId must be a UUID');
    return this.rpc<LifecycleResult>({ p_memory_id: memoryId, p_action: action, p_payload: payload });
  }
  forget(memoryId: string): Promise<LifecycleResult> { return this.apply('forget', memoryId); }
  pin(memoryId: string, pinned: boolean): Promise<LifecycleResult> { return this.apply('pin', memoryId, { pinned }); }
  makePrivate(memoryId: string): Promise<LifecycleResult> { return this.apply('private', memoryId); }
  async undo(eventId: string): Promise<{ ok: true; memoryId: string; restored: boolean }> {
    if (!/^[0-9a-f-]{36}$/i.test(eventId)) throw new Error('eventId must be a UUID');
    const result = await this.rpc<{ ok: true; memory_id: string; restored: boolean }>({ p_memory_id: null, p_action: 'undo', p_payload: { event_id: eventId } });
    return { ok: result.ok, memoryId: result.memory_id, restored: result.restored };
  }
}

/** In-memory implementation used by H1's isolated safety tests. Each instance is owner-bound. */
export class InMemoryMemoryLifecycle implements MemoryLifecyclePort {
  private rows: Map<string, { ownerId: string; row: LifecycleSnapshot }>;
  private events = new Map<string, { ownerId: string; memoryId: string; action: LifecycleAction; before: LifecycleSnapshot; relatedId?: string; expires: number; undone: boolean }>();
  private ownerId: string;
  private seq = 0;
  private now: () => Date;

  constructor(ownerId: string, rows?: Map<string, { ownerId: string; row: LifecycleSnapshot }>, now: () => Date = () => new Date()) {
    this.ownerId = ownerId;
    this.rows = rows ?? new Map();
    this.now = now;
  }
  seed(memoryId: string, snapshot: Partial<LifecycleSnapshot> = {}, ownerId = this.ownerId): void {
    this.rows.set(memoryId, { ownerId, row: {
      status: snapshot.status ?? 'active', pinned: snapshot.pinned ?? false,
      tier: snapshot.tier ?? 'normal', private: snapshot.private ?? false,
      superseded_by: snapshot.superseded_by ?? null, valid_to: snapshot.valid_to ?? null,
    } });
  }
  snapshot(memoryId: string): LifecycleSnapshot | null {
    const current = this.rows.get(memoryId);
    return current?.ownerId === this.ownerId ? { ...current.row } : null;
  }
  private makeEvent(memoryId: string, action: LifecycleAction, prior: LifecycleSnapshot, relatedId?: string): LifecycleResult {
    const eventId = `h1-${this.ownerId}-${++this.seq}`;
    const expires = new Date(this.now().getTime() + 30 * 86_400_000).toISOString();
    this.events.set(eventId, { ownerId: this.ownerId, memoryId, action, before: { ...prior }, relatedId, expires: Date.parse(expires), undone: false });
    return { ok: true, eventId, memoryId, action, undoUntil: expires };
  }
  private async apply(memoryId: string, action: LifecycleAction, update: (row: LifecycleSnapshot) => LifecycleSnapshot): Promise<LifecycleResult> {
    const current = this.rows.get(memoryId);
    if (!current || current.ownerId !== this.ownerId) throw new Error('memory not found');
    const prior = { ...current.row };
    current.row = update({ ...current.row });
    return this.makeEvent(memoryId, action, prior);
  }
  forget(memoryId: string): Promise<LifecycleResult> {
    return this.apply(memoryId, 'forget', (row) => ({ ...row, status: 'forgotten' }));
  }
  pin(memoryId: string, pinned: boolean): Promise<LifecycleResult> {
    return this.apply(memoryId, 'pin', (row) => ({ ...row, pinned }));
  }
  makePrivate(memoryId: string): Promise<LifecycleResult> {
    return this.apply(memoryId, 'private', (row) => ({ ...row, private: true, tier: 'sensitive', pinned: false }));
  }
  async recordSupersede(oldId: string, newId: string): Promise<LifecycleResult> {
    const old = this.rows.get(oldId);
    const next = this.rows.get(newId);
    if (!old || !next || old.ownerId !== this.ownerId || next.ownerId !== this.ownerId) throw new Error('memory not found');
    const prior = { ...old.row };
    old.row = { ...old.row, status: 'superseded', superseded_by: newId, valid_to: this.now().toISOString() };
    return this.makeEvent(oldId, 'supersede', prior, newId);
  }
  async undo(eventId: string): Promise<{ ok: true; memoryId: string; restored: boolean }> {
    const event = this.events.get(eventId);
    if (!event || event.ownerId !== this.ownerId || event.undone || event.expires < this.now().getTime()) throw new Error('undo unavailable');
    const row = this.rows.get(event.memoryId);
    if (!row || row.ownerId !== this.ownerId) throw new Error('memory not found');
    row.row = { ...event.before };
    if (event.action === 'supersede' && event.relatedId) {
      const replacement = this.rows.get(event.relatedId);
      if (replacement?.ownerId === this.ownerId && replacement.row.status === 'active') {
        replacement.row = { ...replacement.row, status: 'superseded', superseded_by: event.memoryId, valid_to: this.now().toISOString() };
      }
    }
    event.undone = true;
    return { ok: true, memoryId: event.memoryId, restored: true };
  }
}

export function lifecycleSnapshotFromMemory(memory: Memory): LifecycleSnapshot {
  return {
    status: memory.status,
    pinned: memory.pinned,
    tier: memory.tier,
    private: memory.private,
    superseded_by: memory.superseded_by,
    valid_to: memory.valid_to,
  };
}
