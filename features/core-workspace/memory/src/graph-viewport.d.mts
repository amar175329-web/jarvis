export type GraphPoint = { x: number; y: number };
export type GraphViewportState = { zoom: number; x: number; y: number };
export type GraphPointerSample = GraphPoint & { pointerId: number };
export const MIN_GRAPH_ZOOM: number;
export const MAX_GRAPH_ZOOM: number;
export const GRAPH_ZOOM_STEP: number;
export function detectDoubleTap(previous: { at: number; point: GraphPoint } | null, current: { at: number; point: GraphPoint }, maxDelayMs?: number, maxDistance?: number): { doubleTap: boolean; nextTap: { at: number; point: GraphPoint } | null };
export function createGraphViewportController(initial?: Partial<GraphViewportState>): {
  getState(): GraphViewportState;
  pointerDown(pointer: GraphPointerSample): GraphViewportState;
  pointerMove(pointer: GraphPointerSample): GraphViewportState;
  pointerUp(pointerId: number): { state: GraphViewportState; wasTap: boolean; point: GraphPoint | null };
  zoomAt(point: GraphPoint, requestedZoom: number): GraphViewportState;
  zoomBy(delta: number, point?: GraphPoint): GraphViewportState;
  focusRegion(regionCenter: GraphPoint, viewportSize: GraphPoint, targetZoom?: number): GraphViewportState;
  reset(): GraphViewportState;
  hasPointer(pointerId: number): boolean;
};
