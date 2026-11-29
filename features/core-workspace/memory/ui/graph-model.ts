import type { MemoryItem, WorkspaceNote, WorkspaceProject } from '../src/api-client';
import type { Task } from '../../task-manager/src/api-client';

export const MAX_VISIBLE_NODES = 300;
export const NODE_ZOOM_THRESHOLD = 1.24;
export const MEMORY_PAGE_SIZE = 100;

export type GraphNodeKind = 'memory' | 'note' | 'project' | 'task' | 'registry';
export type GraphNode = {
  id: string;
  recordId: string;
  recordType: GraphNodeKind;
  regionId: string;
  title: string;
  detail: string;
  sourceLabel: string;
  updatedAt?: string;
  searchText: string;
};

export type RegionTapAction = 'filter-region' | 'show-private-count' | 'reserved';

export type RegionConfig = {
  id: string;
  name: string;
  source: string;
  tapAction: RegionTapAction;
  pathKey: string | null;
  color: string;
  anchor: { x: number; y: number };
  spread: { x: number; y: number };
  description: string;
  reserved?: boolean;
};

// Order and labels are product configuration, not a collection of hard-coded view branches.
export const REGIONS: RegionConfig[] = [
  { id: 'about', name: 'Mere baare mein', source: 'memory.profile', tapAction: 'filter-region', pathKey: 'about', color: '#79d7fa', anchor: { x: 258, y: 452 }, spread: { x: 170, y: 150 }, description: 'Profile aur personal context' },
  { id: 'knowledge', name: 'Jaankari', source: 'memory.knowledge', tapAction: 'filter-region', pathKey: 'information', color: '#c2a0f4', anchor: { x: 688, y: 300 }, spread: { x: 190, y: 120 }, description: 'Facts aur knowledge' },
  { id: 'episodes', name: 'Ghatnayein', source: 'memory.episodes + notes', tapAction: 'filter-region', pathKey: 'episodes', color: '#f7a78f', anchor: { x: 580, y: 685 }, spread: { x: 300, y: 82 }, description: 'Events, episodes aur notes' },
  { id: 'patterns', name: 'Aadatein aur pattern', source: 'memory.routines', tapAction: 'filter-region', pathKey: 'patterns', color: '#8ce8b1', anchor: { x: 1062, y: 514 }, spread: { x: 120, y: 178 }, description: 'Routines aur repeated preferences' },
  { id: 'skills', name: 'Skills', source: 'self/registry + memory.tags', tapAction: 'filter-region', pathKey: 'skills', color: '#aa83ed', anchor: { x: 970, y: 873 }, spread: { x: 150, y: 108 }, description: 'Skills aur capabilities' },
  { id: 'jarvis', name: 'Jarvis khud', source: 'self/registry', tapAction: 'filter-region', pathKey: 'jarvis', color: '#78dcd0', anchor: { x: 790, y: 532 }, spread: { x: 168, y: 86 }, description: 'Self, identity aur registry' },
  { id: 'people', name: 'Log', source: 'memory.people', tapAction: 'filter-region', pathKey: 'people', color: '#b6e77c', anchor: { x: 532, y: 810 }, spread: { x: 210, y: 55 }, description: 'People aur relationships' },
  { id: 'system', name: 'System aur Safety', source: 'self/registry + system', tapAction: 'filter-region', pathKey: 'system', color: '#8dbaf3', anchor: { x: 846, y: 1090 }, spread: { x: 48, y: 60 }, description: 'System controls aur safety units' },
  { id: 'now', name: 'Abhi (kaam)', source: 'tasks + projects', tapAction: 'filter-region', pathKey: 'now', color: '#ffd27f', anchor: { x: 520, y: 520 }, spread: { x: 112, y: 52 }, description: 'Current tasks aur projects' },
  { id: 'senses', name: 'Indriyan', source: 'self/registry devices', tapAction: 'filter-region', pathKey: 'senses', color: '#70d7ee', anchor: { x: 670, y: 890 }, spread: { x: 83, y: 45 }, description: 'Devices aur connected surfaces' },
  { id: 'private', name: 'Private tijori', source: 'private counts only', tapAction: 'show-private-count', pathKey: 'private', color: '#f4a9c3', anchor: { x: 979, y: 603 }, spread: { x: 0, y: 0 }, description: 'Private entries ka count only' },
  { id: 'reserved-1', name: 'Naya type', source: 'reserved', tapAction: 'reserved', pathKey: null, color: '#aeb8c9', anchor: { x: 155, y: 1070 }, spread: { x: 0, y: 0 }, description: 'Future region slot', reserved: true },
  { id: 'reserved-2', name: 'Naya type', source: 'reserved', tapAction: 'reserved', pathKey: null, color: '#aeb8c9', anchor: { x: 1090, y: 1165 }, spread: { x: 0, y: 0 }, description: 'Future region slot', reserved: true },
];

function tagsContain(tags: string[] | undefined, values: string[]): boolean {
  const normalized = (tags ?? []).map((tag) => tag.toLocaleLowerCase());
  return values.some((value) => normalized.includes(value));
}

export function regionForMemory(item: MemoryItem): string {
  if (item.kind === 'profile' || tagsContain(item.tags, ['about-me', 'profile', 'personal'])) return 'about';
  if (item.kind === 'episode' || tagsContain(item.tags, ['event', 'episode', 'milestone'])) return 'episodes';
  if (item.kind === 'routine' || item.kind === 'preference') return 'patterns';
  if (item.kind === 'person') return 'people';
  if (item.kind === 'project') return 'now';
  if (item.kind === 'knowledge' || tagsContain(item.tags, ['skill', 'skills', 'capability'])) return tagsContain(item.tags, ['skill', 'skills', 'capability']) ? 'skills' : 'knowledge';
  return 'knowledge';
}

export function toMemoryNode(item: MemoryItem): GraphNode {
  return {
    id: `memory:${item.id}`, recordId: item.id, recordType: 'memory', regionId: regionForMemory(item),
    title: item.title || 'Untitled memory', detail: item.body, sourceLabel: `Memory · ${item.kind}`,
    updatedAt: item.updated_at, searchText: `${item.title} ${item.body} ${item.kind} ${item.tags.join(' ')}`.toLocaleLowerCase(),
  };
}

export function toNoteNode(item: WorkspaceNote): GraphNode {
  const event = tagsContain(item.tags, ['event', 'episode', 'milestone']);
  return {
    id: `note:${item.id}`, recordId: item.id, recordType: 'note', regionId: event ? 'episodes' : 'knowledge',
    title: item.title, detail: item.body_md, sourceLabel: 'Note', updatedAt: item.updated_at,
    searchText: `${item.title} ${item.body_md} ${item.tags.join(' ')}`.toLocaleLowerCase(),
  };
}

export function toProjectNode(item: WorkspaceProject): GraphNode {
  return {
    id: `project:${item.id}`, recordId: item.id, recordType: 'project', regionId: 'now',
    title: item.name, detail: item.goal || item.next_step || 'Project', sourceLabel: `Project · ${item.status}`,
    updatedAt: item.updated_at, searchText: `${item.name} ${item.goal} ${item.next_step} ${item.tags.join(' ')}`.toLocaleLowerCase(),
  };
}

export function toTaskNode(item: Task): GraphNode {
  return {
    id: `task:${item.id}`, recordId: item.id, recordType: 'task', regionId: 'now',
    title: item.title, detail: item.notes || item.status, sourceLabel: `Task · ${item.status}`,
    updatedAt: item.due_at ?? undefined, searchText: `${item.title} ${item.notes ?? ''} ${item.status}`.toLocaleLowerCase(),
  };
}

export type RegistryItem = {
  id?: string; name?: string; kind?: string; group?: string; owner_squad?: string;
  status?: string; does?: string; version?: string; path?: string;
};

export function registryRegion(item: RegistryItem): string | null {
  const id = item.id ?? '';
  if (id.startsWith('self.')) return 'jarvis';
  if (id === 'features.customize.skills' || /skill|capabilit/i.test(`${id} ${item.name ?? ''}`)) return 'skills';
  if (id === 'api.system' || id === 'packages.safety' || /safety|security/i.test(`${id} ${item.name ?? ''}`)) return 'system';
  if (id.startsWith('features.devices.') || /connect|sensor|presence/i.test(`${id} ${item.name ?? ''}`)) return 'senses';
  return null;
}

export function toRegistryNode(item: RegistryItem): GraphNode | null {
  const regionId = registryRegion(item);
  if (!regionId || !item.id) return null;
  const title = item.name || item.id;
  const detail = item.does || `${item.status ?? 'registered'} · ${item.path ?? ''}`;
  return {
    id: `registry:${item.id}`, recordId: item.id, recordType: 'registry', regionId,
    title, detail, sourceLabel: `Registry · ${item.status ?? 'registered'}`,
    searchText: `${item.id} ${title} ${detail} ${item.owner_squad ?? ''}`.toLocaleLowerCase(),
  };
}

export function filterGraphNodes(nodes: GraphNode[], query: string, regionId = 'all'): GraphNode[] {
  const term = query.trim().toLocaleLowerCase();
  return nodes.filter((node) => (regionId === 'all' || node.regionId === regionId) && (!term || node.searchText.includes(term)));
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) hash = Math.imul(hash ^ input.charCodeAt(i), 16777619);
  return hash >>> 0;
}

export function nodePosition(node: GraphNode, region = REGIONS.find((item) => item.id === node.regionId)): { x: number; y: number } {
  if (!region) return { x: 627, y: 627 };
  const seed = stableHash(node.id);
  const angle = (seed / 0xffffffff) * Math.PI * 2;
  const radius = Math.sqrt(((seed >>> 8) % 10_000) / 10_000);
  return {
    x: region.anchor.x + Math.cos(angle) * region.spread.x * radius,
    y: region.anchor.y + Math.sin(angle) * region.spread.y * radius,
  };
}

export function capVisibleNodes(nodes: GraphNode[], offset = 0, limit = MAX_VISIBLE_NODES): GraphNode[] {
  const safeLimit = Math.max(0, Math.min(MAX_VISIBLE_NODES, Math.floor(limit)));
  if (!nodes.length || safeLimit === 0) return [];
  const start = Math.max(0, Math.floor(offset)) % nodes.length;
  const window = nodes.slice(start, start + safeLimit);
  return window.length === safeLimit || start === 0 ? window : [...window, ...nodes.slice(0, safeLimit - window.length)];
}

export function virtualListWindow(scrollTop: number, viewportHeight: number, itemHeight: number, itemCount: number, overscan = 5) {
  const height = Math.max(1, itemHeight);
  const firstVisible = Math.floor(Math.max(0, scrollTop) / height);
  const start = Math.max(0, firstVisible - overscan);
  const end = Math.min(itemCount, Math.ceil((Math.max(0, scrollTop) + viewportHeight) / height) + overscan);
  return { start, end, offsetTop: start * height, totalHeight: itemCount * height };
}

export type GraphEdge = {
  src_type: string;
  src_id: string;
  dst_type: string;
  dst_id: string;
  kind: string;
  src_region_id?: string;
  dst_region_id?: string;
};


export type LinkedGraphItem = { id: string; title: string; detail: string; kind: string };

/** Only resolve links to nodes already present in the normal owner-visible projection. */
export function linkedNormalItems(selectedNodeId: string, edges: GraphEdge[], nodes: GraphNode[]): LinkedGraphItem[] {
  const normalNodes = new Map(nodes.filter((node) => node.regionId !== 'private').map((node) => [node.id, node]));
  return edges.flatMap((edge) => {
    const sourceId = `${edge.src_type}:${edge.src_id}`;
    const targetId = `${edge.dst_type}:${edge.dst_id}`;
    if (sourceId !== selectedNodeId && targetId !== selectedNodeId) return [];
    const otherId = sourceId === selectedNodeId ? targetId : sourceId;
    const other = normalNodes.get(otherId);
    if (!other) return [];
    return [{
      id: `${sourceId}->${targetId}`,
      title: other.title,
      detail: edge.kind === 'guess' ? 'Possible link' : 'Confirmed link',
      kind: edge.kind,
    }];
  });
}

export function aggregateRegionEdges(edges: GraphEdge[], nodes: GraphNode[]) {
  const nodeRegions = new Map(nodes.map((node) => [node.id, node.regionId]));
  const grouped = new Map<string, { from: string; to: string; confirmed: number; guesses: number }>();
  for (const edge of edges) {
    const src = `${edge.src_type}:${edge.src_id}`;
    const dst = `${edge.dst_type}:${edge.dst_id}`;
    const from = edge.src_region_id ?? nodeRegions.get(src);
    const to = edge.dst_region_id ?? nodeRegions.get(dst);
    if (!from || !to || from === 'private' || to === 'private' || from === to) continue;
    const key = from < to ? `${from}|${to}` : `${to}|${from}`;
    const item = grouped.get(key) ?? { from: from < to ? from : to, to: from < to ? to : from, confirmed: 0, guesses: 0 };
    if (edge.kind === 'guess') item.guesses += 1;
    else item.confirmed += 1;
    grouped.set(key, item);
  }
  return [...grouped.values()];
}
