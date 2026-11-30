export type MemoryGraphInputItem = {
  id?: string | number;
  kind?: string;
  name?: string;
  title?: string;
  label?: string;
  body?: string;
  body_md?: string;
  status?: string;
  source?: string;
  owner_added?: boolean;
  private?: boolean;
  badge?: string;
  tier?: string;
  does?: string;
};

export type MemoryGraphRegistryUnit = {
  id?: string;
  kind?: string;
  name?: string;
  does?: string;
  path?: string;
};

export type MemoryGraphNode = {
  id: string;
  label: string;
  kind: string;
};

export type MemoryGraphRegion = {
  id: 'skills' | 'jarvis' | 'memories' | 'notes' | 'files' | 'projects';
  label: string;
  description: string;
  position: { x: number; y: number };
  items: MemoryGraphNode[];
  count: number;
  emptyLabel: 'abhi khaali' | null;
};

export type MemoryGraphModel = {
  regions: MemoryGraphRegion[];
  totalNodes: number;
};

export type BuildMemoryGraphInput = {
  registryUnits?: MemoryGraphRegistryUnit[];
  /** Rows returned by an authenticated, owner-scoped `library_items` read. */
  ownerLibraryItems?: MemoryGraphInputItem[];
  memories?: MemoryGraphInputItem[];
  notes?: MemoryGraphInputItem[];
  files?: MemoryGraphInputItem[];
  projects?: MemoryGraphInputItem[];
};

const REGION_LAYOUT: Record<MemoryGraphRegion['id'], { x: number; y: number }> = {
  skills: { x: 19, y: 25 },
  jarvis: { x: 72, y: 25 },
  memories: { x: 31, y: 66 },
  notes: { x: 68, y: 64 },
  files: { x: 17, y: 83 },
  projects: { x: 84, y: 82 },
};

function isVisibleOwnerItem(item: MemoryGraphInputItem): boolean {
  return item.private !== true && item.badge !== 'private' && item.tier !== 'sensitive' && item.status !== 'quarantined';
}

function toNode(item: MemoryGraphInputItem | MemoryGraphRegistryUnit, kind: string, index: number, fallbackLabel?: string): MemoryGraphNode | null {
  const value = item as MemoryGraphInputItem;
  if (!isVisibleOwnerItem(value)) return null;
  const id = item.id === undefined || item.id === null ? `${kind}-${index}` : String(item.id);
  const label = [value.name, value.title, value.label, value.does, fallbackLabel].find((part) => typeof part === 'string' && part.trim());
  if (typeof label !== 'string') return null;
  return { id, label: label.trim(), kind };
}

function nodesFrom(items: MemoryGraphInputItem[] | undefined, kind: string, fallbackLabel?: string): MemoryGraphNode[] {
  if (!Array.isArray(items)) return [];
  return items.flatMap((item, index) => {
    const node = toNode(item, kind, index, fallbackLabel);
    return node ? [node] : [];
  });
}

function ownerSkillNodes(items: MemoryGraphInputItem[] | undefined): MemoryGraphNode[] {
  if (!Array.isArray(items)) return [];
  return items.flatMap((item, index) => {
    // This argument is deliberately the owner-scoped library_items projection.
    // Registry FEATURE units are never consulted for the Skills region.
    if (item.kind !== 'skill' || item.owner_added === false) return [];
    if (item.source !== undefined && item.source !== 'library_items') return [];
    const node = toNode(item, 'skill', index);
    return node ? [node] : [];
  });
}

function registryFeatureNodes(units: MemoryGraphRegistryUnit[] | undefined): MemoryGraphNode[] {
  if (!Array.isArray(units)) return [];
  return units.flatMap((unit, index) => {
    if (unit.kind !== 'feature' || typeof unit.id !== 'string' || !unit.id.startsWith('features.')) return [];
    const node = toNode(unit, 'feature', index);
    return node ? [node] : [];
  });
}

function region(
  id: MemoryGraphRegion['id'],
  label: string,
  description: string,
  items: MemoryGraphNode[],
): MemoryGraphRegion {
  return {
    id,
    label,
    description,
    position: REGION_LAYOUT[id],
    items,
    count: items.length,
    emptyLabel: items.length === 0 ? 'abhi khaali' : null,
  };
}

export function buildMemoryGraphModel(input: BuildMemoryGraphInput = {}): MemoryGraphModel {
  const regions = [
    region('skills', 'Skills', 'Owner ki jodi hui skills', ownerSkillNodes(input.ownerLibraryItems)),
    region('jarvis', 'Jarvis khud', 'JARVIS ke registered features', registryFeatureNodes(input.registryUnits)),
    region('memories', 'Memories', 'Normal, visible memories', nodesFrom(input.memories, 'memory')),
    region('notes', 'Notes', 'Normal, visible notes', nodesFrom(input.notes, 'note')),
    region('files', 'Files', 'Visible file records only', nodesFrom(input.files, 'file', 'File')),
    region('projects', 'Projects', 'Normal, visible projects', nodesFrom(input.projects, 'project')),
  ];

  return {
    regions,
    totalNodes: regions.reduce((total, item) => total + item.count, 0),
  };
}

export const NODE_VIEW_ZOOM = 1.4;

export function shouldShowNodeView(regionValue: Pick<MemoryGraphRegion, 'items' | 'count'>, zoom: number): boolean {
  return Number.isFinite(zoom) && zoom >= NODE_VIEW_ZOOM && regionValue.count > 0 && regionValue.items.length > 0;
}
