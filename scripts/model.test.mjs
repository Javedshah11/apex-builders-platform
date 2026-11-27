import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectGlb } from '../apps/api/src/property/model.ts';
import { makeGlb } from './visual-fixture.mjs';
test('self-contained GLB node metadata and bounded geometry', () => {
  const m = inspectGlb(makeGlb());
  assert.deepEqual(m.nodes, ['Building_A', 'Floor_1', 'Unit_101']);
  assert.equal(m.triangles, 1);
  assert.equal(m.vertices, 3);
});
test('GLB rejects malformed containers, external URIs and decoder extensions', () => {
  for (const data of [
    Buffer.from('not a model'),
    makeGlb((d) => {
      d.buffers[0].uri = 'file:///private';
    }),
    makeGlb((d) => {
      d.extensionsUsed = ['KHR_draco_mesh_compression'];
    }),
    makeGlb((d) => {
      d.images = [{ uri: 'https://invalid.example/texture' }];
    }),
  ])
    assert.throws(() => inspectGlb(data));
});
test('GLB rejects duplicate nodes, graph cycles and invalid geometry ranges', () => {
  for (const modify of [
    (d) => {
      d.nodes[1].name = 'Building_A';
    },
    (d) => {
      d.nodes[2].children = [0];
    },
    (d) => {
      d.accessors[0].count = 300000;
    },
    (d) => {
      d.bufferViews[0].byteLength = 99999999;
    },
    (d) => {
      d.meshes[0].primitives[0].attributes.POSITION = 99;
    },
  ])
    assert.throws(() => inspectGlb(makeGlb(modify)));
});
test('GLB rejects non-finite geometry and oversized node hierarchies', () => {
  const bytes = makeGlb();
  bytes.writeFloatLE(Infinity, bytes.length - 4);
  assert.throws(() => inspectGlb(bytes));
  assert.throws(() =>
    inspectGlb(
      makeGlb((d) => {
        d.nodes = Array.from({ length: 401 }, (_, i) => ({
          name: 'node_' + i,
        }));
      }),
    ),
  );
});
