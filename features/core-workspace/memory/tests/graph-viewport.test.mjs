import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGraphViewportController,
  detectDoubleTap,
  GRAPH_ZOOM_STEP,
  MAX_GRAPH_ZOOM,
  MIN_GRAPH_ZOOM,
} from '../src/graph-viewport.mjs';

const pointer = (pointerId, x, y) => ({ pointerId, x, y });

test('plus/minus zoom controls use exact 0.3 steps and clamp at the limits', () => {
  const viewport = createGraphViewportController();
  assert.equal(GRAPH_ZOOM_STEP, 0.3);
  assert.equal(viewport.zoomBy(GRAPH_ZOOM_STEP, { x: 100, y: 100 }).zoom, 1.3);
  assert.equal(viewport.zoomBy(GRAPH_ZOOM_STEP, { x: 100, y: 100 }).zoom, 1.6);
  assert.equal(viewport.zoomBy(-GRAPH_ZOOM_STEP, { x: 100, y: 100 }).zoom, 1.3);
  assert.equal(viewport.zoomBy(100, { x: 100, y: 100 }).zoom, MAX_GRAPH_ZOOM);
  assert.equal(viewport.zoomBy(-100, { x: 100, y: 100 }).zoom, MIN_GRAPH_ZOOM);
});

test('simulated pointerdown/pointermove/pointerup pans by the pointer delta', () => {
  const viewport = createGraphViewportController();
  viewport.pointerDown(pointer(11, 10, 20));
  const moved = viewport.pointerMove(pointer(11, 35, 65));
  assert.deepEqual({ x: moved.x, y: moved.y, zoom: moved.zoom }, { x: 25, y: 45, zoom: 1 });
  const released = viewport.pointerUp(11);
  assert.equal(released.wasTap, false);
  assert.deepEqual(released.state, moved);
});

test('simulated two-pointer pinch zooms around the moving midpoint', () => {
  const viewport = createGraphViewportController();
  viewport.pointerDown(pointer(1, 40, 50));
  viewport.pointerDown(pointer(2, 100, 50));
  const pinched = viewport.pointerMove(pointer(2, 160, 50));
  assert.equal(pinched.zoom, 2);
  // The world coordinate initially under (70, 50) remains under the new midpoint (100, 50).
  assert.equal((70 - 0) / 1, (100 - pinched.x) / pinched.zoom);
  assert.equal((50 - 0) / 1, (50 - pinched.y) / pinched.zoom);
  assert.equal(viewport.pointerUp(2).wasTap, false);
  assert.equal(viewport.pointerUp(1).wasTap, false, 'pinch completion must not be mistaken for a double-tap');
});

test('zoomAt keeps the point under the anchor stationary', () => {
  const viewport = createGraphViewportController({ zoom: 1, x: 15, y: -5 });
  const anchor = { x: 120, y: 80 };
  const before = { x: (anchor.x - 15) / 1, y: (anchor.y + 5) / 1 };
  const after = viewport.zoomAt(anchor, 1.6);
  assert.ok(Math.abs((anchor.x - after.x) / after.zoom - before.x) < 1e-9);
  assert.ok(Math.abs((anchor.y - after.y) / after.zoom - before.y) < 1e-9);
});

test('region tap focus zooms and centres that region in the viewport', () => {
  const viewport = createGraphViewportController();
  const focused = viewport.focusRegion({ x: 60, y: 70 }, { x: 400, y: 300 });
  assert.equal(focused.zoom, 1.7);
  assert.equal(focused.x + 60 * focused.zoom, 200);
  assert.equal(focused.y + 70 * focused.zoom, 150);
});

test('pointer cancel/up clears active pointers and reset restores the default view', () => {
  const viewport = createGraphViewportController();
  viewport.pointerDown(pointer(9, 5, 5));
  viewport.pointerMove(pointer(9, 20, 20));
  viewport.pointerUp(9);
  assert.equal(viewport.hasPointer(9), false);
  assert.deepEqual(viewport.reset(), { zoom: 1, x: 0, y: 0 });
});


test('double tap detection accepts nearby taps in the time window and rejects drags/late taps', () => {
  const first = { at: 1000, point: { x: 40, y: 50 } };
  assert.deepEqual(detectDoubleTap(first, { at: 1250, point: { x: 44, y: 52 } }), {
    doubleTap: true,
    nextTap: null,
  });
  assert.equal(detectDoubleTap(first, { at: 1400, point: { x: 42, y: 52 } }).doubleTap, false);
  assert.equal(detectDoubleTap(first, { at: 1200, point: { x: 100, y: 120 } }).doubleTap, false);
});
