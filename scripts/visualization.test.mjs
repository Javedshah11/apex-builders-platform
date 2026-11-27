import test from 'node:test';
import assert from 'node:assert/strict';
import { visualFixture, makeGlb } from './visual-fixture.mjs';
test('published visual mappings, live inventory, protected media, plans, tours and inquiry continuity', async () => {
  const f = await visualFixture(),
    base = `admin/projects/${f.project.id}`;
  try {
    const explorer = await f.call(
      `projects/${f.project.slug}/explorer`,
      'GET',
      undefined,
      true,
    );
    assert.equal(explorer.status, 200);
    assert.equal(explorer.body.model.mappings.length, 3);
    assert.equal(explorer.body.scenes.length, 2);
    assert.equal(explorer.body.floors[0].id, f.floor.id);
    const units = await f.call(
      `projects/${f.project.slug}/explorer/units?floorId=${f.floor.id}`,
      'GET',
      undefined,
      true,
    );
    assert.equal(units.body.items[0].id, f.unit.id);
    assert.equal(units.body.items[0].status, 'Available');
    assert.equal(units.body.items[0].plan.mime, 'image/webp');
    assert.equal(
      (await f.call(`projects/${f.project.slug}/explorer/units?type=Apartment`))
        .body.total,
      1,
    );
    assert.equal(
      (
        await f.call(
          `projects/${f.project.slug}/explorer/units?type=Not-a-configured-type`,
        )
      ).body.total,
      0,
    );
    await f.pool.query(
      "UPDATE apex.property_units SET status='Reserved' WHERE id=$1",
      [f.unit.id],
    );
    assert.equal(
      (
        await f.call(
          `projects/${f.project.slug}/explorer/units?unitId=${f.unit.id}`,
        )
      ).body.items[0].status,
      'Reserved',
    );
    const response = await fetch('http://localhost:4000/api/media/' + f.model);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /model\/gltf-binary/);
    assert.equal(
      (
        await f.call(base + '/visualization', 'POST', {
          version: 1,
          modelAssetId: f.model,
          mappings: [{ kind: 'building', id: f.unit.id, node: 'Building_A' }],
          description: 'Invalid',
          visible: true,
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await f.call(base + '/visualization', 'POST', {
          version: 0,
          modelAssetId: f.model,
          mappings: f.mappings,
          description: 'Stale',
          visible: true,
        })
      ).status,
      409,
    );
    const invalid = await f.call(base + '/media/upload', 'POST', {
      filename: 'unsafe.glb',
      mime: 'model/gltf-binary',
      kind: 'model',
      data: makeGlb((d) => {
        d.buffers[0].uri = 'https://invalid.example/resource';
      }).toString('base64'),
      alt: 'Unsafe fixture',
      caption: '',
      license: 'Original test fixture',
      visible: false,
      position: 0,
    });
    assert.equal(invalid.status, 400);
    const invalidPanorama = await f.call(base + '/media/upload', 'POST', {
      filename: 'ordinary.png',
      mime: 'image/png',
      kind: 'panorama',
      data: f.planImage.toString('base64'),
      alt: 'Ordinary test image',
      caption: 'Not a panorama',
      license: 'Original test fixture',
      visible: false,
      position: 0,
    });
    assert.equal(invalidPanorama.status, 400);
    const privateModel = await f.upload(
      makeGlb(),
      'model/gltf-binary',
      'model',
      false,
    );
    assert.equal(
      (await fetch('http://localhost:4000/api/media/' + privateModel)).status,
      404,
    );
    assert.equal(
      (
        await fetch(
          'http://localhost:4000/api/' +
            base +
            '/media/' +
            privateModel +
            '/file',
          {},
        )
      ).status,
      401,
    );
    await f.pool.query("UPDATE apex.staff SET role='SALES_AGENT' WHERE id=$1", [
      f.staffId,
    ]);
    assert.equal((await f.call(base + '/visualization')).status, 403);
    await f.pool.query(
      "UPDATE apex.staff SET role='PROJECT_MANAGER' WHERE id=$1",
      [f.staffId],
    );
    assert.equal((await f.call(base + '/visualization')).status, 403);
    await f.pool.query(
      'INSERT INTO apex.project_assignments(project_id,staff_id) VALUES($1,$2)',
      [f.project.id, f.staffId],
    );
    assert.equal((await f.call(base + '/visualization')).status, 200);
    assert.equal(
      (
        await f.call(base + '/visualization', 'POST', {
          version: 1,
          modelAssetId: f.model,
          mappings: f.mappings,
          description: 'Scoped project manager configuration',
          visible: true,
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await f.call(base + '/publication', 'POST', {
          publication: 'published',
        })
      ).status,
      403,
    );
    await f.pool.query("UPDATE apex.staff SET role='SUPER_ADMIN' WHERE id=$1", [
      f.staffId,
    ]);
    assert.equal(
      (await f.call(base + '/visualization', 'GET', undefined, true)).status,
      401,
    );
    await f.pool.query(
      'UPDATE apex.visualizations SET visible=false WHERE project_id=$1',
      [f.project.id],
    );
    assert.equal(
      (await fetch('http://localhost:4000/api/media/' + f.model)).status,
      404,
    );
    assert.equal(
      (await f.call(`projects/${f.project.slug}/explorer`)).body.model,
      null,
    );
    await f.pool.query(
      'UPDATE apex.panorama_scenes SET visible=false WHERE project_id=$1',
      [f.project.id],
    );
    assert.equal(
      (await fetch('http://localhost:4000/api/media/' + f.panorama)).status,
      404,
    );
    await f.pool.query(
      "UPDATE apex.developments SET publication='draft' WHERE id=$1",
      [f.project.id],
    );
    assert.equal(
      (await f.call(`projects/${f.project.slug}/explorer`)).status,
      404,
    );
    assert.equal(
      (await fetch('http://localhost:4000/api/media/' + f.model)).status,
      404,
    );
  } finally {
    await f.cleanup();
  }
});
