import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import brainReferenceUrl from './brain-pastel-reference.png?url';
import { BRAIN_VIEWBOX, BRAIN_REGION_PATHS } from './brain-region-paths';
import {
  MAX_VISIBLE_NODES, NODE_ZOOM_THRESHOLD, REGIONS, aggregateRegionEdges, nodePosition,
} from './graph-model';
import type { GraphEdge, GraphNode, RegionConfig } from './graph-model';
import type { GraphRegionLink, GraphViewport } from './graph-links';

type HitTarget = { kind: 'node' | 'region'; id: string; x: number; y: number; radius: number };
type Viewport = { zoom: number; panX: number; panY: number };

export function MemoryGraphCanvas({
  nodes, edges, clusters = [], privateCount, selectedNodeId, selectedRegionId, pageOffset = 0,
  onNodeSelect, onRegionSelect, onViewportChange,
}: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  clusters?: GraphRegionLink[];
  privateCount: number;
  selectedNodeId: string | null;
  selectedRegionId: string | null;
  pageOffset?: number;
  onNodeSelect: (id: string) => void;
  onRegionSelect: (id: string) => void;
  onViewportChange?: (viewport: GraphViewport) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const hitTargetsRef = useRef<HitTarget[]>([]);
  const pointerRef = useRef<{ id: number; x: number; y: number; lastX: number; lastY: number; moved: boolean } | null>(null);
  const [size, setSize] = useState({ width: 640, height: 460 });
  const [viewport, setViewport] = useState<Viewport>({ zoom: 0.9, panX: 0, panY: 0 });
  const regionNodes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const node of nodes) counts.set(node.regionId, (counts.get(node.regionId) ?? 0) + 1);
    counts.set('private', privateCount);
    return counts;
  }, [nodes, privateCount]);
  const regionEdges = useMemo(() => clusters.length ? clusters : aggregateRegionEdges(edges, nodes), [clusters, edges, nodes]);
  const visibleNodes = useMemo(() => {
    const scoped = selectedRegionId ? nodes.filter((node) => node.regionId === selectedRegionId) : nodes;
    const start = Math.max(0, pageOffset) % Math.max(1, scoped.length);
    const rotated = scoped.length > MAX_VISIBLE_NODES && start > 0
      ? [...scoped.slice(start), ...scoped.slice(0, start)]
      : scoped;
    return rotated.slice(0, MAX_VISIBLE_NODES);
  }, [nodes, pageOffset, selectedRegionId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Observe the stage container, not the canvas itself: draw() sets the canvas's
    // pixel size and must never cause a 640px default width to stick on a 390px phone.
    const target = canvas.parentElement ?? canvas;
    const measure = (width: number, height: number) => setSize({
      width: Math.max(240, width), height: Math.max(260, height),
    });
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) measure(rect.width, rect.height);
    });
    observer.observe(target);
    const rect = target.getBoundingClientRect();
    measure(rect.width, rect.height);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const image = new Image();
    image.onload = () => { imageRef.current = image; draw(); };
    image.src = brainReferenceUrl;
    return () => { imageRef.current = null; };
    // draw is intentionally read from the latest render through the redraw effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, size.width, size.height);

    const fit = Math.min(size.width / BRAIN_VIEWBOX.width, size.height / BRAIN_VIEWBOX.height) * 0.97;
    const scale = fit * viewport.zoom;
    const offsetX = (size.width - BRAIN_VIEWBOX.width * scale) / 2 + viewport.panX;
    const offsetY = (size.height - BRAIN_VIEWBOX.height * scale) / 2 + viewport.panY;
    context.save();
    context.translate(offsetX, offsetY);
    context.scale(scale, scale);

    // The supplied illustration is only a soft watermark. The active hit-shapes below
    // are separate colour-segmented Path2D contours, not an SVG node layer.
    if (imageRef.current?.complete) {
      context.save();
      context.globalAlpha = 0.12;
      context.drawImage(imageRef.current, 0, 0, BRAIN_VIEWBOX.width, BRAIN_VIEWBOX.height);
      context.restore();
    }

    const screenPoint = (point: { x: number; y: number }) => ({ x: offsetX + point.x * scale, y: offsetY + point.y * scale });
    const positions = new Map(visibleNodes.map((node) => [node.id, nodePosition(node)]));
    const regionById = new Map(REGIONS.map((region) => [region.id, region]));
    const hits: HitTarget[] = [];

    // Region-level weighted links are drawn before region fills so the brain remains legible.
    if (viewport.zoom < NODE_ZOOM_THRESHOLD) {
      for (const relation of regionEdges) {
        const source = regionById.get(relation.from);
        const target = regionById.get(relation.to);
        if (!source || !target) continue;
        const confirmedWidth = relation.confirmed ? Math.min(7, 1.35 + Math.log2(relation.confirmed + 1)) : 0;
        if (confirmedWidth > 0) {
          context.save();
          context.strokeStyle = 'rgba(93, 116, 163, .36)';
          context.lineWidth = confirmedWidth / scale;
          context.beginPath(); context.moveTo(source.anchor.x, source.anchor.y); context.lineTo(target.anchor.x, target.anchor.y); context.stroke();
          context.restore();
        }
        if (relation.guesses > 0) {
          context.save();
          context.strokeStyle = 'rgba(135, 150, 185, .48)';
          context.lineWidth = 1.1 / scale;
          context.setLineDash([5 / scale, 6 / scale]);
          context.beginPath(); context.moveTo(source.anchor.x, source.anchor.y); context.lineTo(target.anchor.x, target.anchor.y); context.stroke();
          context.restore();
        }
        // A tiny dot at the mid-point communicates a weighted connection without text clutter.
        context.save();
        context.fillStyle = 'rgba(94, 116, 160, .5)';
        context.beginPath(); context.arc((source.anchor.x + target.anchor.x) / 2, (source.anchor.y + target.anchor.y) / 2, 2.4 / scale, 0, Math.PI * 2); context.fill();
        context.restore();
      }
    }

    for (const region of REGIONS) {
      const pathText = region.pathKey ? BRAIN_REGION_PATHS[region.pathKey] : undefined;
      if (pathText) {
        const path = new Path2D(pathText);
        const selected = selectedRegionId === region.id || (selectedNodeId && nodes.some((node) => node.id === selectedNodeId && node.regionId === region.id));
        context.save();
        context.fillStyle = region.color;
        context.globalAlpha = selected ? 0.33 : 0.2;
        if (selected) { context.shadowColor = region.color; context.shadowBlur = 18 / scale; }
        context.fill(path);
        context.globalAlpha = 0.78;
        context.strokeStyle = '#ffffff';
        context.lineWidth = (selected ? 6 : 4) / scale;
        context.stroke(path);
        context.restore();
      }
      const point = region.anchor;
      const count = region.id === 'private' ? privateCount : (regionNodes.get(region.id) ?? 0);
      const bubbleRadius = region.id === 'private' ? 20 : 15;
      context.save();
      context.globalAlpha = region.id === 'private' ? 0.96 : 0.88;
      context.fillStyle = region.reserved ? 'rgba(177,187,204,.24)' : 'rgba(255,255,255,.82)';
      context.strokeStyle = region.color;
      context.lineWidth = 2.5 / scale;
      context.setLineDash(region.reserved ? [6 / scale, 5 / scale] : []);
      context.beginPath(); context.arc(point.x, point.y, bubbleRadius, 0, Math.PI * 2); context.fill(); context.stroke();
      context.setLineDash([]);
      context.globalAlpha = 1;
      context.fillStyle = '#314365';
      context.textAlign = 'center'; context.textBaseline = 'middle';
      context.font = `700 ${region.id === 'private' ? 13 : 12}px DM Sans, sans-serif`;
      context.fillText(region.id === 'private' ? '🔒' : region.reserved ? '+' : String(count), point.x, point.y + (region.id === 'private' ? -1 : 0));
      if (region.id === 'private') {
        context.font = '700 10px DM Sans, sans-serif';
        context.fillStyle = '#9b5f7f';
        context.fillText(String(privateCount), point.x, point.y + 29);
      }
      context.restore();
      const projected = screenPoint(point);
      if (!region.reserved) hits.push({ kind: 'region', id: region.id, x: projected.x, y: projected.y, radius: Math.max(13, bubbleRadius * scale + 3) });
    }

    // Node-level edges and dots are only drawn at detailed zoom. The 300-node cap is
    // enforced before drawing, independent of how many records exist in storage.
    if (viewport.zoom >= NODE_ZOOM_THRESHOLD) {
      const visibleIds = new Set(visibleNodes.map((node) => node.id));
      for (const edge of edges) {
        const src = `${edge.src_type}:${edge.src_id}`;
        const dst = `${edge.dst_type}:${edge.dst_id}`;
        if (!visibleIds.has(src) || !visibleIds.has(dst)) continue;
        const from = positions.get(src), to = positions.get(dst);
        if (!from || !to) continue;
        context.save();
        const isSelected = selectedNodeId === src || selectedNodeId === dst;
        context.strokeStyle = edge.kind === 'guess'
          ? (isSelected ? 'rgba(124,112,174,.85)' : 'rgba(142,147,183,.35)')
          : (isSelected ? 'rgba(80,126,198,.95)' : 'rgba(91,125,171,.48)');
        context.lineWidth = (edge.kind === 'guess' ? 1 : 2.8) / scale;
        if (edge.kind === 'guess') context.setLineDash([5 / scale, 6 / scale]);
        if (isSelected) { context.shadowColor = '#83b7ff'; context.shadowBlur = 12 / scale; }
        context.beginPath(); context.moveTo(from.x, from.y); context.lineTo(to.x, to.y); context.stroke();
        context.restore();
      }
      for (const node of visibleNodes) {
        const point = positions.get(node.id);
        if (!point) continue;
        const selected = node.id === selectedNodeId;
        const color = regionById.get(node.regionId)?.color ?? '#94a3b8';
        context.save();
        context.fillStyle = color;
        context.strokeStyle = selected ? '#ffffff' : 'rgba(255,255,255,.92)';
        context.lineWidth = (selected ? 3.4 : 2) / scale;
        if (selected) { context.shadowColor = color; context.shadowBlur = 15 / scale; }
        context.beginPath(); context.arc(point.x, point.y, selected ? 10 : 6, 0, Math.PI * 2); context.fill(); context.stroke();
        context.restore();
        const projected = screenPoint(point);
        hits.push({ kind: 'node', id: node.id, x: projected.x, y: projected.y, radius: Math.max(10, 10 * scale) });
      }
    }
    context.restore();
    hitTargetsRef.current = hits;
  }, [clusters, edges, nodes, privateCount, selectedNodeId, selectedRegionId, size.height, size.width, viewport, visibleNodes, regionEdges, regionNodes]);

  useEffect(() => { draw(); }, [draw]);

  useEffect(() => {
    if (!onViewportChange) return;
    const fit = Math.min(size.width / BRAIN_VIEWBOX.width, size.height / BRAIN_VIEWBOX.height) * 0.97;
    const scale = fit * viewport.zoom;
    if (!Number.isFinite(scale) || scale <= 0) return;
    const width = size.width / scale;
    const height = size.height / scale;
    onViewportChange({
      x: (BRAIN_VIEWBOX.width - width) / 2 - viewport.panX / scale,
      y: (BRAIN_VIEWBOX.height - height) / 2 - viewport.panY / scale,
      width, height, zoom: viewport.zoom,
    });
  }, [onViewportChange, size.height, size.width, viewport]);

  const changeZoom = useCallback((delta: number) => {
    setViewport((current) => ({ ...current, zoom: Math.max(0.62, Math.min(2.65, current.zoom + delta)) }));
  }, []);
  const resetView = useCallback(() => setViewport({ zoom: 0.9, panX: 0, panY: 0 }), []);

  const handleWheel = (event: ReactWheelEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const direction = event.deltaY < 0 ? 1 : -1;
    setViewport((current) => ({ ...current, zoom: Math.max(0.62, Math.min(2.65, current.zoom + direction * 0.09)) }));
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, moved: false };
  };
  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const pointer = pointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.lastX, dy = event.clientY - pointer.lastY;
    if (Math.abs(event.clientX - pointer.x) + Math.abs(event.clientY - pointer.y) > 5) pointer.moved = true;
    pointer.lastX = event.clientX; pointer.lastY = event.clientY;
    if (pointer.moved) setViewport((current) => ({ ...current, panX: current.panX + dx, panY: current.panY + dy }));
  };
  const handlePointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const pointer = pointerRef.current;
    pointerRef.current = null;
    if (!pointer || pointer.id !== event.pointerId || pointer.moved) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const hit = [...hitTargetsRef.current].reverse().find((target) => Math.hypot(target.x - x, target.y - y) <= target.radius);
    if (!hit) return;
    if (hit.kind === 'node') onNodeSelect(hit.id);
    else onRegionSelect(hit.id);
  };

  return <div className="mw-brain-stage">
    <div className="mw-canvas-controls" aria-label="Graph zoom controls">
      <button type="button" onClick={() => changeZoom(0.2)} aria-label="Zoom in">+</button>
      <button type="button" onClick={() => changeZoom(-0.2)} aria-label="Zoom out">−</button>
      <button type="button" onClick={resetView} aria-label="Reset zoom">Reset</button>
    </div>
    <canvas
      ref={canvasRef}
      className="mw-brain-canvas"
      aria-label={`Memory graph with ${nodes.length} loaded normal items and ${privateCount} locked private items. Zoom to view nodes.`}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => { pointerRef.current = null; }}
    />
    <div className="mw-graph-mode">{viewport.zoom >= NODE_ZOOM_THRESHOLD ? `${visibleNodes.length} / ${nodes.length} nodes` : 'Region bubbles · loaded normal counts + private total'}</div>
    {nodes.length > MAX_VISIBLE_NODES && <div className="mw-canvas-cap">Canvas cap: 300 nodes · List/search se baaki dekhein</div>}
  </div>;
}

export function regionLegendLabel(region: RegionConfig, count: number): string {
  return `${region.name} · ${count.toLocaleString('en-IN')}`;
}
