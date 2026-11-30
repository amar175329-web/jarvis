import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMemoryGraphModel, shouldShowNodeView } from '../src/graph-model.ts';

const findRegion = (model, id) => model.regions.find((region) => region.id === id);

test('registry FEATURE units belong to Jarvis khud, never the owner Skills region', () => {
  const model = buildMemoryGraphModel({
    registryUnits: [
      { id: 'features.customize.skills', kind: 'feature', name: 'Skills screen' },
      { id: 'features.core-workspace.memory', kind: 'feature', name: 'Memory workspace' },
      { id: 'memory.graph', kind: 'memory-category', name: 'Graph category' },
    ],
  });

  assert.equal(findRegion(model, 'skills').count, 0);
  assert.equal(findRegion(model, 'skills').emptyLabel, 'abhi khaali');
  assert.equal(findRegion(model, 'jarvis').count, 2);
  assert.deepEqual(findRegion(model, 'jarvis').items.map((item) => item.id), [
    'features.customize.skills',
    'features.core-workspace.memory',
  ]);
});

test('Skills counts only owner-added kind=skill rows from the owner library_items source', () => {
  const model = buildMemoryGraphModel({
    registryUnits: [{ id: 'features.customize.skills', kind: 'feature', name: 'Skills screen' }],
    ownerLibraryItems: [
      { id: 'owned-1', kind: 'skill', name: 'Owner-added skill', source: 'library_items', owner_added: true },
      { id: 'not-owner', kind: 'skill', name: 'Not owner-added', source: 'library_items', owner_added: false },
      { id: 'other-source', kind: 'skill', name: 'Foreign source skill', source: 'registry' },
      { id: 'plugin-1', kind: 'plugin', name: 'Owner plugin', source: 'library_items', owner_added: true },
    ],
  });

  assert.equal(findRegion(model, 'skills').count, 1);
  assert.deepEqual(findRegion(model, 'skills').items.map((item) => item.id), ['owned-1']);
  assert.equal(findRegion(model, 'jarvis').count, 1);
});

test('empty graph regions report zero and the explicit abhi khaali state', () => {
  const model = buildMemoryGraphModel();
  assert.equal(model.totalNodes, 0);
  for (const region of model.regions) {
    assert.equal(region.count, 0, `${region.id} must not get a synthetic count`);
    assert.equal(region.items.length, 0);
    assert.equal(region.emptyLabel, 'abhi khaali');
  }
});

test('private entries are excluded from graph counts and node labels', () => {
  const model = buildMemoryGraphModel({
    memories: [
      { id: 'normal', kind: 'fact', title: 'Normal memory' },
      { id: 'private', kind: 'fact', title: 'Sensitive memory', private: true },
      { id: 'masked', kind: 'fact', title: 'Private item', badge: 'private' },
    ],
  });
  const memories = findRegion(model, 'memories');
  assert.equal(memories.count, 1);
  assert.deepEqual(memories.items.map((item) => item.label), ['Normal memory']);
  assert.equal(JSON.stringify(model).includes('Sensitive memory'), false);
});

test('zoomed node view requires both sufficient zoom and actual region data', () => {
  const model = buildMemoryGraphModel({
    ownerLibraryItems: [{ id: 's1', kind: 'skill', name: 'Owner skill', source: 'library_items' }],
  });
  const populated = findRegion(model, 'skills');
  const empty = findRegion(model, 'jarvis');
  assert.equal(shouldShowNodeView(populated, 1.39), false);
  assert.equal(shouldShowNodeView(populated, 1.4), true);
  assert.equal(shouldShowNodeView(empty, 2.2), false);
});
