import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import {
  MAX_VISIBLE_NODES, REGIONS, aggregateRegionEdges, capVisibleNodes,
  filterGraphNodes, linkedNormalItems, nodePosition, registryRegion, virtualListWindow,
} from '../ui/graph-model.ts';
import { BRAIN_REGION_PATHS } from '../ui/brain-region-paths.ts';
import { createMockGraphLinksAdapter } from '../ui/graph-links.ts';

const makeNode = (id, regionId = 'knowledge', title = `Memory ${id}`) => ({
  id: `memory:${id}`, recordId: String(id), recordType: 'memory', regionId,
  title, detail: 'fixture body', sourceLabel: 'Memory · fact', searchText: `${title} fixture body`.toLowerCase(),
});

test('brain uses 11 traced regions plus exactly 2 dim reserved slots', () => {
  assert.equal(REGIONS.length, 13);
  assert.equal(REGIONS.filter((region) => !region.reserved).length, 11);
  assert.equal(REGIONS.filter((region) => region.reserved).length, 2);
  assert.equal(Object.keys(BRAIN_REGION_PATHS).length, 11);
  for (const region of REGIONS.filter((item) => !item.reserved)) {
    assert.ok(BRAIN_REGION_PATHS[region.pathKey], `missing traced contour for ${region.id}`);
  }
});

test('canvas cap and virtual list bound rendered work', () => {
  const nodes = Array.from({ length: 10_000 }, (_, index) => makeNode(index));
  assert.equal(capVisibleNodes(nodes).length, MAX_VISIBLE_NODES);
  assert.equal(capVisibleNodes(nodes, 300).length, MAX_VISIBLE_NODES);
  const range = virtualListWindow(68_000, 340, 68, 100_000, 5);
  assert.ok(range.end - range.start <= 16);
  assert.equal(range.totalHeight, 6_800_000);
});

test('search and stable node positions remain deterministic', () => {
  const nodes = [makeNode(1, 'knowledge', 'Jarvis notes'), makeNode(2, 'people', 'Asha')];
  assert.deepEqual(filterGraphNodes(nodes, 'jarvis').map((node) => node.recordId), ['1']);
  assert.deepEqual(nodePosition(nodes[0]), nodePosition(nodes[0]));
  assert.notDeepEqual(nodePosition(nodes[0]), nodePosition(nodes[1]));
});

test('confirmed and guess links aggregate by region, without private endpoints', () => {
  const nodes = [makeNode(1, 'about'), makeNode(2, 'knowledge'), makeNode(3, 'private')];
  const edges = [
    { src_type: 'memory', src_id: '1', dst_type: 'memory', dst_id: '2', kind: 'confirmed' },
    { src_type: 'memory', src_id: '1', dst_type: 'memory', dst_id: '2', kind: 'guess' },
    { src_type: 'memory', src_id: '1', dst_type: 'memory', dst_id: '3', kind: 'confirmed' },
  ];
  assert.deepEqual(aggregateRegionEdges(edges, nodes), [{ from: 'about', to: 'knowledge', confirmed: 1, guesses: 1 }]);
});

test('mock links adapter paginates with a forward cursor and no dropped rows', async () => {
  const fixtures = Array.from({ length: 7 }, (_, index) => ({
    src_type: 'memory', src_id: String(index), dst_type: 'note', dst_id: String(index + 1), kind: index % 2 ? 'guess' : 'confirmed',
  }));
  const adapter = createMockGraphLinksAdapter(fixtures);
  const query = { viewport: { x: 0, y: 0, width: 1254, height: 1254, zoom: 0.8 }, nodeIds: [], regionIds: [], clusterBy: 'region', limit: 3 };
  const first = await adapter.load(query);
  const second = await adapter.load({ ...query, cursor: first.nextCursor });
  const third = await adapter.load({ ...query, cursor: second.nextCursor });
  assert.equal(first.edges.length + second.edges.length + third.edges.length, 7);
  assert.equal(third.nextCursor, null);
  assert.equal(first.source, 'mock');
});


test('region tap actions are config-driven and Jarvis nodes come from the registry', () => {
  assert.equal(REGIONS.find((region) => region.id === 'private')?.tapAction, 'show-private-count');
  assert.ok(REGIONS.filter((region) => region.reserved).every((region) => region.tapAction === 'reserved'));
  assert.equal(registryRegion({ id: 'self.identity', name: 'Jarvis' }), 'jarvis');
  assert.equal(registryRegion({ id: 'features.devices.presence', name: 'Presence' }), 'senses');
});

test('linked-item projection fails closed for unresolved/private endpoints', () => {
  const nodes = [makeNode(1, 'about'), makeNode(2, 'knowledge'), makeNode(3, 'private')];
  const edges = [
    { src_type: 'memory', src_id: '1', dst_type: 'memory', dst_id: '2', kind: 'confirmed' },
    { src_type: 'memory', src_id: '1', dst_type: 'memory', dst_id: '3', kind: 'confirmed' },
    { src_type: 'memory', src_id: '1', dst_type: 'file', dst_id: 'secret', kind: 'guess' },
  ];
  const linked = linkedNormalItems('memory:1', edges, nodes);
  assert.equal(linked.length, 1);
  assert.equal(linked[0].title, 'Memory 2');
  assert.equal(JSON.stringify(linked).includes('secret'), false);
});

test('100k memories and 300k links meet the local graph preparation budget', async () => {
  const started = performance.now();
  const regionIds = REGIONS.filter((region) => !region.reserved && region.id !== 'private').map((region) => region.id);
  const nodes = Array.from({ length: 100_000 }, (_, index) => makeNode(index, regionIds[index % regionIds.length], index % 100 === 0 ? `Needle ${index}` : `Memory ${index}`));
  const fixtures = Array.from({ length: 300_000 }, (_, index) => ({
    src_type: 'memory', src_id: String(index % 100_000),
    dst_type: 'memory', dst_id: String((index * 37 + 19) % 100_000),
    kind: index % 13 === 0 ? 'guess' : 'confirmed',
    src_region_id: regionIds[index % regionIds.length],
    dst_region_id: regionIds[(index * 7 + 1) % regionIds.length],
  }));
  const visible = capVisibleNodes(nodes, 0, 300);
  const searchHits = filterGraphNodes(nodes, 'needle');
  const adapter = createMockGraphLinksAdapter(fixtures);
  const page = await adapter.load({
    viewport: { x: 0, y: 0, width: 1254, height: 1254, zoom: 0.82 },
    nodeIds: visible.map((node) => node.id), regionIds, clusterBy: 'region', limit: 300,
  });
  const aggregates = aggregateRegionEdges(page.edges, nodes);
  const zoomPositions = visible.map((node) => nodePosition(node));
  const elapsedMs = performance.now() - started;

  assert.equal(nodes.length, 100_000);
  assert.equal(fixtures.length, 300_000);
  assert.equal(visible.length, 300);
  assert.equal(page.edges.length, 300);
  assert.ok(searchHits.length > 0);
  assert.ok(aggregates.length > 0);
  assert.equal(zoomPositions.length, 300);
  assert.ok(elapsedMs < 2_000, `graph preparation exceeded 2s (${elapsedMs.toFixed(1)}ms)`);
  process.stdout.write(`GRAPH_BENCH rows=100000 links=300000 visible_nodes=300 search_hits=${searchHits.length} cluster_edges=${page.edges.length} elapsed_ms=${elapsedMs.toFixed(1)}\n`);
});
