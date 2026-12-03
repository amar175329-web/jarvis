import type { MemoryStore } from './store.ts';
import { MEMORY_PURPOSES, type Memory, type MemoryPurpose } from './types.ts';
import { safeKillState } from './chat-feed-internal.ts';

export type ChatFeedStatus = 'connected' | 'khaali' | 'error' | 'disabled';
export type ChatFeedItem = {
  id: string;
  kind: string;
  title?: string;
  body?: string;
  source: 'amit_said' | 'observed' | 'inferred';
  confidence: number;
  why?: string;
  origin: 'chat';
  tier: 'normal' | 'sensitive';
  private: boolean;
  pinned: boolean;
  created_at: string;
  thread_id?: string | null;
};
export type ChatFeedResult = { status: ChatFeedStatus; rows: ChatFeedItem[] };
export type ChatFeedConfig = {
  store: MemoryStore;
  ownerId: string;
  url: string;
  anonKey: string;
  getBearer: () => string | Promise<string>;
  getKillState: () => 'off' | 'on' | 'unreadable' | Promise<'off' | 'on' | 'unreadable'>;
  fetch?: typeof fetch;
};
type PrivateMeta = Pick<ChatFeedItem, 'id' | 'kind' | 'source' | 'confidence' | 'tier' | 'private' | 'pinned' | 'created_at'> & { thread_id?: string | null };

/**
 * Chat-only Memory-page feed. T1 rows come from the owner-bound MemoryStore. T2 list
 * metadata is fetched from an RPC that does not return title/body/why; T2 content is
 * fetched only after a typed MemoryPurpose is supplied by the caller.
 */
export class SupabaseChatMemoryFeed {
  private readonly config: ChatFeedConfig;
  private readonly fetcher: typeof fetch;
  constructor(config: ChatFeedConfig) {
    if (config.store.ownerId !== config.ownerId) throw new Error('chat feed owner mismatch');
    if (!/^[0-9a-f-]{36}$/i.test(config.ownerId)) throw new Error('ownerId must be a UUID');
    if (!config.url.startsWith('https://') && !config.url.startsWith('http://localhost')) throw new Error('Supabase URL must be HTTPS (localhost allowed for tests)');
    this.config = config;
    this.fetcher = config.fetch ?? fetch;
  }
  private async rpc<T>(name: string, body: Record<string, unknown>): Promise<T> {
    const bearer = await this.config.getBearer();
    if (!bearer || !this.config.anonKey) throw new Error('owner session unavailable');
    const response = await this.fetcher(`${this.config.url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        apikey: this.config.anonKey,
        Authorization: `Bearer ${bearer}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_owner: this.config.ownerId, ...body }),
    });
    if (!response.ok) throw new Error(`chat feed unavailable (${response.status})`);
    return await response.json() as T;
  }
  async list(input: { purpose?: MemoryPurpose; limit?: number } = {}): Promise<ChatFeedResult> {
    let kill: 'off' | 'on' | 'unreadable';
    kill = await safeKillState(this.config.getKillState);
    if (kill !== 'off') return { status: 'disabled', rows: [] };
    if (input.purpose && !(MEMORY_PURPOSES as readonly string[]).includes(input.purpose)) return { status: 'error', rows: [] };
    const limit = Math.max(1, Math.min(50, input.limit ?? 50));
    try {
      const [normalPage, lockedMeta] = await Promise.all([
        this.config.store.list({ includePrivate: false, includeSuperseded: false, tag: 'origin-chat', limit, order: 'recent' }),
        this.rpc<PrivateMeta[]>('memory_chat_feed_meta_h1', { p_limit: limit }),
      ]);
      const normalRows: ChatFeedItem[] = normalPage.items
        .filter((row) => row.tags.includes('origin-chat') && row.tier === 'normal' && !row.private)
        .map((row: Memory) => ({
          id: row.id, kind: row.kind, title: row.title, body: row.body, source: row.source,
          confidence: row.confidence, why: row.why, origin: 'chat', tier: 'normal', private: false,
          pinned: row.pinned, created_at: row.created_at,
          thread_id: (row as Memory & { thread_id?: string | null }).thread_id ?? null,
        }));
      const unlocked = input.purpose
        ? await this.rpc<Memory[]>('memory_chat_feed_unlock_h1', { p_purpose: input.purpose, p_limit: limit })
        : [];
      const unlockedById = new Map(unlocked.map((row) => [row.id, row]));
      const privateRows: ChatFeedItem[] = lockedMeta.map((meta) => {
        const opened = unlockedById.get(meta.id);
        return opened ? {
          id: opened.id, kind: opened.kind, title: opened.title, body: opened.body,
          source: opened.source, confidence: opened.confidence, why: opened.why,
          origin: 'chat', tier: 'sensitive', private: true, pinned: false,
          created_at: opened.created_at,
          thread_id: (opened as Memory & { thread_id?: string | null }).thread_id ?? null,
        } : {
          id: meta.id, kind: meta.kind, source: meta.source, confidence: meta.confidence,
          origin: 'chat', tier: 'sensitive', private: true, pinned: false,
          created_at: meta.created_at, thread_id: meta.thread_id ?? null,
        };
      });
      const rows = [...normalRows, ...privateRows].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit * 2);
      return { status: rows.length ? 'connected' : 'khaali', rows };
    } catch {
      return { status: 'error', rows: [] };
    }
  }
}
