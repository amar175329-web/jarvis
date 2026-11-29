import type { GraphEdge } from './graph-model';

export type GraphViewport = { x: number; y: number; width: number; height: number; zoom: number };
export type GraphLinksQuery = {
  viewport: GraphViewport;
  nodeIds: string[];
  regionIds: string[];
  clusterBy: 'region' | 'none';
  limit: number;
  cursor?: string | null;
};
export type GraphRegionLink = { from: string; to: string; confirmed: number; guesses: number };
export type GraphLinksPage = { edges: GraphEdge[]; clusters?: GraphRegionLink[]; nextCursor: string | null; source: 'mock' | 'api' };

/**
 * Adapter boundary for the LEAD-owned entity_links API. The current implementation is
 * deliberately empty: no relationship is invented or inferred from proximity in the UI.
 * Tests can inject fixture edges through createMockGraphLinksAdapter().
 */
export interface GraphLinksAdapter {
  load(query: GraphLinksQuery, signal?: AbortSignal): Promise<GraphLinksPage>;
}

export function createMockGraphLinksAdapter(fixtures: GraphEdge[] = []): GraphLinksAdapter {
  const immutable = fixtures.slice();
  return {
    async load(query, signal) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const limit = Math.max(1, Math.min(300, Math.floor(query.limit || 100)));
      const cursor = query.cursor ? Number.parseInt(query.cursor, 10) : 0;
      const offset = Number.isFinite(cursor) && cursor > 0 ? cursor : 0;
      const allowed = new Set(query.nodeIds);
      const matching: GraphEdge[] = [];
      let scanned = offset;
      const regions = new Set(query.regionIds);
      for (let i = offset; i < immutable.length && matching.length < limit; i += 1) {
        scanned = i + 1;
        const edge = immutable[i];
        const src = `${edge.src_type}:${edge.src_id}`;
        const dst = `${edge.dst_type}:${edge.dst_id}`;
        const inRegion = query.clusterBy === 'region' && (
          (!edge.src_region_id && !edge.dst_region_id) || regions.has(edge.src_region_id ?? '') || regions.has(edge.dst_region_id ?? '')
        );
        if (inRegion || (query.clusterBy === 'none' && (allowed.size === 0 || allowed.has(src) || allowed.has(dst)))) matching.push(edge);
      }
      return {
        edges: matching,
        nextCursor: scanned < immutable.length ? String(scanned) : null,
        source: 'mock',
      };
    },
  };
}

export const graphLinksAdapter = createMockGraphLinksAdapter();
