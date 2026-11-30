export const MIN_GRAPH_ZOOM = 0.7;
export const MAX_GRAPH_ZOOM = 3.1;
export const GRAPH_ZOOM_STEP = 0.3;
const TAP_SLOP = 8;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const validPoint = (point) => point && Number.isFinite(point.x) && Number.isFinite(point.y);

export function detectDoubleTap(previous, current, maxDelayMs = 330, maxDistance = 30) {
  if (!previous || !current || !Number.isFinite(previous.at) || !Number.isFinite(current.at)
    || !validPoint(previous.point) || !validPoint(current.point)) {
    return { doubleTap: false, nextTap: current ?? null };
  }
  const elapsed = current.at - previous.at;
  const closeEnough = distance(previous.point, current.point) <= maxDistance;
  if (elapsed >= 0 && elapsed <= maxDelayMs && closeEnough) {
    return { doubleTap: true, nextTap: null };
  }
  return { doubleTap: false, nextTap: current };
}

export function createGraphViewportController(initial = {}) {
  let state = {
    zoom: clamp(Number.isFinite(initial.zoom) ? initial.zoom : 1, MIN_GRAPH_ZOOM, MAX_GRAPH_ZOOM),
    x: Number.isFinite(initial.x) ? initial.x : 0,
    y: Number.isFinite(initial.y) ? initial.y : 0,
  };
  const pointers = new Map();
  let gesture = null;
  let suppressNextTap = false;

  const snapshot = () => ({ ...state });
  const setState = (next) => {
    state = {
      zoom: clamp(next.zoom, MIN_GRAPH_ZOOM, MAX_GRAPH_ZOOM),
      x: next.x,
      y: next.y,
    };
    return snapshot();
  };

  function beginCurrentGesture() {
    const entries = [...pointers.entries()];
    if (entries.length === 0) {
      gesture = null;
      return;
    }
    if (entries.length === 1) {
      const [pointerId, point] = entries[0];
      gesture = { type: 'pan', pointerId, startPoint: { ...point }, startState: snapshot() };
      return;
    }
    const [first, second] = entries.slice(0, 2).map((entry) => entry[1]);
    const center = midpoint(first, second);
    const span = Math.max(1, distance(first, second));
    gesture = {
      type: 'pinch',
      pointerIds: entries.slice(0, 2).map((entry) => entry[0]),
      startCenter: center,
      startDistance: span,
      startState: snapshot(),
      anchorWorld: {
        x: (center.x - state.x) / state.zoom,
        y: (center.y - state.y) / state.zoom,
      },
    };
  }

  function pointerDown(pointer) {
    if (!Number.isInteger(pointer?.pointerId) || !validPoint(pointer)) return snapshot();
    pointers.set(pointer.pointerId, { x: pointer.x, y: pointer.y });
    if (pointers.size > 1) suppressNextTap = true;
    beginCurrentGesture();
    return snapshot();
  }

  function pointerMove(pointer) {
    if (!Number.isInteger(pointer?.pointerId) || !validPoint(pointer) || !pointers.has(pointer.pointerId)) return snapshot();
    pointers.set(pointer.pointerId, { x: pointer.x, y: pointer.y });

    if (gesture?.type === 'pan' && gesture.pointerId === pointer.pointerId) {
      return setState({
        ...gesture.startState,
        x: gesture.startState.x + pointer.x - gesture.startPoint.x,
        y: gesture.startState.y + pointer.y - gesture.startPoint.y,
      });
    }

    if (gesture?.type === 'pinch') {
      const first = pointers.get(gesture.pointerIds[0]);
      const second = pointers.get(gesture.pointerIds[1]);
      if (!first || !second) return snapshot();
      const center = midpoint(first, second);
      const ratio = distance(first, second) / gesture.startDistance;
      const zoom = clamp(gesture.startState.zoom * ratio, MIN_GRAPH_ZOOM, MAX_GRAPH_ZOOM);
      return setState({
        zoom,
        x: center.x - gesture.anchorWorld.x * zoom,
        y: center.y - gesture.anchorWorld.y * zoom,
      });
    }

    return snapshot();
  }

  function pointerUp(pointerId) {
    if (!pointers.has(pointerId)) return { state: snapshot(), wasTap: false, point: null };
    const point = pointers.get(pointerId);
    const wasTap = !suppressNextTap && gesture?.type === 'pan'
      && gesture.pointerId === pointerId
      && distance(gesture.startPoint, point) <= TAP_SLOP;
    pointers.delete(pointerId);
    if (pointers.size === 0) suppressNextTap = false;
    beginCurrentGesture();
    return { state: snapshot(), wasTap, point: { ...point } };
  }

  function zoomAt(point, requestedZoom) {
    if (!validPoint(point) || !Number.isFinite(requestedZoom)) return snapshot();
    const zoom = clamp(requestedZoom, MIN_GRAPH_ZOOM, MAX_GRAPH_ZOOM);
    const worldX = (point.x - state.x) / state.zoom;
    const worldY = (point.y - state.y) / state.zoom;
    return setState({ zoom, x: point.x - worldX * zoom, y: point.y - worldY * zoom });
  }

  function zoomBy(delta, point) {
    if (!Number.isFinite(delta)) return snapshot();
    return zoomAt(point ?? { x: 0, y: 0 }, state.zoom + delta);
  }

  function focusRegion(regionCenter, viewportSize, targetZoom = Math.max(state.zoom, 1.7)) {
    if (!validPoint(regionCenter) || !validPoint(viewportSize)) return snapshot();
    const zoom = clamp(targetZoom, MIN_GRAPH_ZOOM, MAX_GRAPH_ZOOM);
    return setState({
      zoom,
      x: viewportSize.x / 2 - regionCenter.x * zoom,
      y: viewportSize.y / 2 - regionCenter.y * zoom,
    });
  }

  function reset() {
    pointers.clear();
    gesture = null;
    suppressNextTap = false;
    return setState({ zoom: 1, x: 0, y: 0 });
  }

  return {
    getState: snapshot,
    pointerDown,
    pointerMove,
    pointerUp,
    zoomAt,
    zoomBy,
    focusRegion,
    reset,
    hasPointer: (pointerId) => pointers.has(pointerId),
  };
}
