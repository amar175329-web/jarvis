import { useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import {
  createGraphViewportController,
  detectDoubleTap,
  GRAPH_ZOOM_STEP,
} from '../src/graph-viewport.mjs';
import type { GraphViewportState } from '../src/graph-viewport.mjs';
import { shouldShowNodeView } from '../src/graph-model';
import type { MemoryGraphModel, MemoryGraphRegion } from '../src/graph-model';
import './memory-graph.css';

type Point = { x: number; y: number };
type LastTap = { at: number; point: Point } | null;

export function MemoryGraphCanvas({ model }: { model: MemoryGraphModel }) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<ReturnType<typeof createGraphViewportController> | null>(null);
  if (!controllerRef.current) controllerRef.current = createGraphViewportController();
  const [viewport, setViewport] = useState<GraphViewportState>(() => controllerRef.current!.getState());
  const [focusedRegion, setFocusedRegion] = useState<MemoryGraphRegion['id'] | null>(null);
  const lastTapRef = useRef<LastTap>(null);
  const lastPointerTypeRef = useRef<string>('mouse');

  const pointFor = (event: Pick<ReactPointerEvent<HTMLDivElement>, 'clientX' | 'clientY'>): Point => {
    const bounds = canvasRef.current?.getBoundingClientRect();
    return bounds ? { x: event.clientX - bounds.left, y: event.clientY - bounds.top } : { x: 0, y: 0 };
  };

  const syncViewport = () => setViewport(controllerRef.current!.getState());

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    // Keep native button clicks working (especially region focus taps); only the canvas background pans.
    if ((event.target as HTMLElement).closest('button')) return;
    if (event.button !== 0 && event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
    lastPointerTypeRef.current = event.pointerType;
    const point = pointFor(event);
    event.currentTarget.setPointerCapture?.(event.pointerId);
    controllerRef.current!.pointerDown({ pointerId: event.pointerId, ...point });
    syncViewport();
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!controllerRef.current!.hasPointer(event.pointerId)) return;
    lastTapRef.current = null;
    event.preventDefault();
    controllerRef.current!.pointerMove({ pointerId: event.pointerId, ...pointFor(event) });
    syncViewport();
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>, canceled = false) => {
    const result = controllerRef.current!.pointerUp(event.pointerId);
    if (!canceled && event.pointerType === 'touch' && result.wasTap && result.point) {
      const now = Date.now();
      const tap = { at: now, point: result.point };
      const detection = detectDoubleTap(lastTapRef.current, tap);
      if (detection.doubleTap) controllerRef.current!.zoomBy(GRAPH_ZOOM_STEP, result.point);
      lastTapRef.current = detection.nextTap;
    }
    if (!canceled && event.pointerType === 'mouse' && result.wasTap) {
      // A click is handled by the browser; double-click zoom is handled below.
      lastTapRef.current = null;
    }
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
    syncViewport();
  };

  const zoomBy = (delta: number) => {
    const bounds = canvasRef.current?.getBoundingClientRect();
    const anchor = bounds ? { x: bounds.width / 2, y: bounds.height / 2 } : { x: 0, y: 0 };
    controllerRef.current!.zoomBy(delta, anchor);
    syncViewport();
  };

  const onDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (lastPointerTypeRef.current !== 'mouse') return;
    const bounds = canvasRef.current?.getBoundingClientRect();
    if (!bounds) return;
    controllerRef.current!.zoomBy(GRAPH_ZOOM_STEP, { x: event.clientX - bounds.left, y: event.clientY - bounds.top });
    syncViewport();
  };

  const focus = (region: MemoryGraphRegion) => {
    const bounds = canvasRef.current?.getBoundingClientRect();
    if (!bounds) return;
    controllerRef.current!.focusRegion(
      { x: (bounds.width * region.position.x) / 100, y: (bounds.height * region.position.y) / 100 },
      { x: bounds.width, y: bounds.height },
    );
    setFocusedRegion(region.id);
    syncViewport();
  };

  const reset = () => {
    controllerRef.current!.reset();
    setFocusedRegion(null);
    lastTapRef.current = null;
    syncViewport();
  };

  return (
    <section className="card mgraph-card" aria-label="Memory graph">
      <div className="mgraph-heading">
        <div>
          <div className="card-title">Memory Graph</div>
          <p>Yaadon aur JARVIS ke areas ko explore karo.</p>
        </div>
        <div className="mgraph-controls" aria-label="Graph zoom controls">
          <button type="button" aria-label="Zoom out" onClick={() => zoomBy(-GRAPH_ZOOM_STEP)} disabled={viewport.zoom <= 0.7}>−</button>
          <output aria-live="polite">{Math.round(viewport.zoom * 100)}%</output>
          <button type="button" aria-label="Zoom in" onClick={() => zoomBy(GRAPH_ZOOM_STEP)} disabled={viewport.zoom >= 3.1}>+</button>
          <button type="button" aria-label="Reset graph view" onClick={reset}>Reset</button>
        </div>
      </div>
      <div
        ref={canvasRef}
        className="mgraph-canvas"
        data-testid="memory-graph-canvas"
        aria-label="Interactive memory graph. Drag to pan, pinch or double tap to zoom."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => onPointerUp(event)}
        onPointerCancel={(event) => onPointerUp(event, true)}
        onDoubleClick={onDoubleClick}
      >
        <div
          className="mgraph-world"
          style={{ transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})` }}
        >
          <div className="mgraph-links" aria-hidden="true">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d="M19 25 L72 25 L68 64 L31 66 L17 83 M72 25 L84 82 M31 66 L84 82" />
            </svg>
          </div>
          {model.regions.map((region) => {
            const expanded = shouldShowNodeView(region, viewport.zoom);
            return (
              <div
                className={`mgraph-region mgraph-region--${region.id}${focusedRegion === region.id ? ' is-focused' : ''}`}
                key={region.id}
                style={{ left: `${region.position.x}%`, top: `${region.position.y}%` }}
                data-region={region.id}
              >
                <button
                  type="button"
                  className="mgraph-bubble"
                  aria-label={`${region.label}, ${region.count} items${region.count === 0 ? ', abhi khaali' : ''}`}
                  aria-pressed={focusedRegion === region.id}
                  onClick={() => focus(region)}
                >
                  <span className="mgraph-bubble-label">{region.label}</span>
                  <strong className="mgraph-count">{region.count}</strong>
                  <small>{region.count === 0 ? 'abhi khaali' : `${region.count} items`}</small>
                </button>
                {expanded && (
                  <ul className="mgraph-nodes" aria-label={`${region.label} nodes`}>
                    {region.items.map((item) => <li key={`${item.kind}:${item.id}`}>{item.label}</li>)}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="mgraph-footer">
        <span>{model.totalNodes} visible nodes</span>
        <span>Drag · pinch · double tap · region par tap</span>
      </div>
    </section>
  );
}
