import type { MemoryStore } from './store.ts';
import type { Memory, NewMemory } from './types.ts';

export type ChatOriginStoreConfig = {
  url: string;
  anonKey: string;
  ownerId: string;
  threadId?: string;
  getBearer: () => string | Promise<string>;
  fetch?: typeof fetch;
};

/**
 * Adds the H1 `origin='chat'` and thread reference to writes while delegating all
 * reads/searches/owner isolation to the existing MemoryStore. Requires the additive
 * `memory_chat_create` RPC from H1_PROPOSAL.sql. No service-role key is accepted.
 */
export function withChatOriginStore(base: MemoryStore, config: ChatOriginStoreConfig): MemoryStore {
  if (base.ownerId !== config.ownerId) throw new Error('chat memory owner mismatch');
  if (!/^[0-9a-f-]{36}$/i.test(config.ownerId)) throw new Error('ownerId must be a UUID');
  if (config.threadId && !/^[0-9a-f-]{36}$/i.test(config.threadId)) throw new Error('threadId must be a UUID');
  const fetcher = config.fetch ?? fetch;

  return new Proxy(base, {
    get(target, property) {
      if (property === 'create') {
        return async (input: NewMemory, opts: { supersedes?: string } = {}): Promise<Memory> => {
          const bearer = await config.getBearer();
          if (!bearer || !config.anonKey) throw new Error('owner session unavailable');
          const response = await fetcher(`${config.url}/rest/v1/rpc/memory_chat_create`, {
            method: 'POST',
            headers: {
              apikey: config.anonKey,
              Authorization: `Bearer ${bearer}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              p_owner: config.ownerId,
              p_row: input,
              p_supersedes: opts.supersedes ?? null,
              p_origin: 'chat',
              p_thread_id: config.threadId ?? null,
            }),
          });
          if (!response.ok) throw new Error(`chat memory write unavailable (${response.status})`);
          return await response.json() as Memory;
        };
      }
      const value = Reflect.get(target, property, target) as unknown;
      return typeof value === 'function' ? value.bind(target) : value;
    },
  }) as MemoryStore;
}
