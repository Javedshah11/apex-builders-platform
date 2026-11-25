import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { loadEnvFile } from 'node:process';
try {
  loadEnvFile(new URL('../apps/api/.env', import.meta.url));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const require = createRequire(
  new URL('../apps/api/package.json', import.meta.url),
);
const { Pool } = require('pg'),
  bcrypt = require('bcryptjs'),
  sharp = require('sharp');
const base = 'http://127.0.0.1:4000/api';
test('property lifecycle, assigned-project RBAC, inventory transactions, uploads, progress and public visibility', async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const suffix = randomUUID().replaceAll('-', ''),
    staffIds = [],
    projectIds = [];
  const password = randomUUID() + ' test passphrase!';
  const call = async (path, session = {}, method = 'GET', body) => {
    const response = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        origin: 'http://localhost:3000',
        ...(session.cookie ? { cookie: session.cookie } : {}),
        ...(session.csrf ? { 'x-csrf-token': session.csrf } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const type = response.headers.get('content-type') ?? '';
    return {
      status: response.status,
      body: type.includes('application/json')
        ? await response.json()
        : await response.arrayBuffer(),
      cookie: response.headers.get('set-cookie'),
      headers: response.headers,
    };
  };
  const ok = async (path, session, method, body, status = 201) => {
    const result = await call(path, session, method, body);
    assert.equal(result.status, status, JSON.stringify(result.body));
    return result.body;
  };
  const projectBody = {
    name: 'Property Test ' + suffix,
    slug: 'property-test-' + suffix,
    category: 'Mixed-use',
    status: 'Planning',
    demo: true,
    type: 'Mixed use',
    tagline: 'A controlled test presentation',
    description: 'A fictional project for automated management verification.',
    highlights: ['Demonstration only'],
    location: 'Unverified private location',
    locationVerified: false,
    internalNotes: 'PRIVATE-NOTE-' + suffix,
  };
  try {
    const sessions = {};
    for (const role of [
      'SUPER_ADMIN',
      'ADMIN',
      'PROJECT_MANAGER',
      'SALES_AGENT',
    ]) {
      const username = role.toLowerCase() + '_' + suffix;
      const staff = (
        await pool.query(
          'INSERT INTO apex.staff(username,display_name,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id',
          [username, 'Property ' + role, await bcrypt.hash(password, 12), role],
        )
      ).rows[0];
      staffIds.push(staff.id);
      const login = await call('/auth/login', {}, 'POST', {
        username,
        password,
      });
      assert.equal(login.status, 201);
      sessions[role] = {
        cookie: login.cookie.split(';')[0],
        csrf: login.body.csrfToken,
        id: staff.id,
      };
    }
    const admin = sessions.ADMIN,
      manager = sessions.PROJECT_MANAGER,
      sales = sessions.SALES_AGENT;
    assert.equal((await call('/admin/projects')).status, 401);
    assert.equal((await call('/admin/projects', sales)).status, 403);
    assert.equal((await call('/admin/inventory', sales)).status, 200);
    const project = await ok('/admin/projects', admin, 'POST', projectBody);
    projectIds.push(project.id);
    const path = '/admin/projects/' + project.id;
    assert.equal(project.publication, 'draft');
    assert.equal((await call('/projects/' + project.slug)).status, 404);
    assert.equal((await call(path, manager)).status, 403);
    assert.equal(
      (
        await call(path + '/publication', manager, 'POST', {
          publication: 'published',
        })
      ).status,
      403,
    );
    await ok(path + '/assignments', admin, 'POST', {
      staffId: manager.id,
      assigned: true,
    });
    assert.equal((await call(path, manager)).status, 200);
    const second = await ok('/admin/projects', admin, 'POST', {
      ...projectBody,
      name: 'Second project ' + suffix,
      slug: 'second-' + suffix,
      demo: false,
    });
    projectIds.push(second.id);
    const path2 = '/admin/projects/' + second.id;
    assert.equal((await call(path2, manager)).status, 403);
    assert.equal(
      (await call(path, manager, 'PATCH', { ...projectBody, demo: false }))
        .status,
      403,
    );
    const listing = await ok('/admin/projects', manager, 'GET', undefined, 200);
    assert.equal(listing.total, 1);
    assert.equal(listing.items[0].id, project.id);
    const buildingBody = {
      name: 'Tower A',
      identifier: 'A',
      type: 'Tower',
      designation: 'Block A',
      floors: 12,
      description: 'Demonstration tower',
      status: 'Planning',
      position: 0,
      visible: true,
    };
    const building = await ok(
      path + '/buildings',
      manager,
      'POST',
      buildingBody,
    );
    const building2 = await ok(path + '/buildings', manager, 'POST', {
      ...buildingBody,
      name: 'Tower B',
      identifier: 'B',
    });
    await ok(
      path + '/buildings/' + building2.id,
      manager,
      'PATCH',
      { ...buildingBody, name: 'Tower B', identifier: 'B', floors: 14 },
      200,
    );
    assert.equal(
      (await call(path2 + '/buildings', manager, 'POST', buildingBody)).status,
      403,
    );
    const foreignBuilding = await ok(
      path2 + '/buildings',
      admin,
      'POST',
      buildingBody,
    );
    const unitBody = {
      identifier: 'A-101',
      buildingId: building.id,
      floorPlanId: null,
      floor: 1,
      type: 'Apartment',
      bedrooms: 2,
      area: 1200,
      measurement: 'sq ft',
      price: null,
      currency: null,
      status: 'Demo',
      description: 'Illustrative unit',
      amenities: ['Study'],
      specifications: 'Sample finishes',
      visible: true,
    };
    const unit = await ok(path + '/units', manager, 'POST', unitBody);
    assert.equal(
      (
        await call(path + '/units', manager, 'POST', {
          ...unitBody,
          identifier: 'a-101',
        })
      ).status,
      409,
    );
    const unitB = await ok(path + '/units', manager, 'POST', {
      ...unitBody,
      buildingId: building2.id,
    });
    assert.equal(
      (
        await call(path + '/units', manager, 'POST', {
          ...unitBody,
          identifier: 'foreign',
          buildingId: foreignBuilding.id,
        })
      ).status,
      400,
    );
    assert.equal(
      (await call(path + '/units/' + unit.id, sales, 'PATCH', unitBody)).status,
      403,
    );
    assert.equal(
      (
        await call(path + '/units/' + unit.id, manager, 'PATCH', {
          ...unitBody,
          status: 'Available',
        })
      ).status,
      409,
    );
    assert.equal(
      (await call(path + '/buildings/' + building.id, manager, 'DELETE', {}))
        .status,
      409,
    );
    const ordered = await ok(
      path + '/units?sort=area&direction=desc&limit=1',
      manager,
      'GET',
      undefined,
      200,
    );
    assert.equal(ordered.items.length, 1);
    assert.equal(ordered.total, 2);
    const liveBody = {
      ...unitBody,
      buildingId: foreignBuilding.id,
      status: 'Available',
    };
    const live1 = await ok(path2 + '/units', admin, 'POST', liveBody);
    const live2 = await ok(path2 + '/units', admin, 'POST', {
      ...liveBody,
      identifier: 'A-102',
    });
    await ok(
      path2 + '/units/' + live1.id,
      admin,
      'PATCH',
      { ...liveBody, status: 'Reserved' },
      200,
    );
    assert.equal(
      (
        await call(path2 + '/units/bulk', admin, 'POST', {
          ids: [live1.id, live2.id],
          status: 'Sold',
          visible: false,
        })
      ).status,
      409,
    );
    const unchanged = (await call(path2 + '/units', admin)).body.items;
    assert.equal(unchanged.find((u) => u.id === live1.id).status, 'Reserved');
    assert.equal(unchanged.find((u) => u.id === live2.id).status, 'Available');
    assert.ok(unchanged.every((u) => u.visible));
    await ok(path2 + '/units/bulk', admin, 'POST', {
      ids: [live1.id, live2.id],
      status: 'Withdrawn',
      visible: false,
    });
    const amenity = await ok(path + '/amenities', manager, 'POST', {
      name: 'Sample courtyard',
    });
    await ok(
      path + '/amenities/' + amenity.id,
      manager,
      'PATCH',
      { name: 'Updated courtyard' },
      200,
    );
    const meta = {
      filename: '../../unsafe.pdf',
      mime: 'application/pdf',
      data: Buffer.from('not a PDF').toString('base64'),
      alt: 'Sample plan',
      caption: 'Fictional fixture',
      license: 'Created for automated tests',
      kind: 'floor-plan',
      position: 0,
      visible: false,
    };
    assert.equal(
      (await call(path + '/media/upload', manager, 'POST', meta)).status,
      400,
    );
    assert.equal(
      (
        await call(path + '/media/upload', manager, 'POST', {
          ...meta,
          mime: 'image/png',
          data: Buffer.from('<svg/>').toString('base64'),
        })
      ).status,
      400,
    );
    const pdf = await ok(path + '/media/upload', manager, 'POST', {
      ...meta,
      data: Buffer.from(
        '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n',
      ).toString('base64'),
    });
    assert.equal((await call('/media/' + pdf.id)).status, 404);
    assert.equal(
      (await call(path + '/media/' + pdf.id + '/file', manager)).status,
      200,
    );
    const mediaMeta = {
      alt: meta.alt,
      caption: meta.caption,
      license: meta.license,
      kind: meta.kind,
      position: 0,
      visible: true,
    };
    await ok(path + '/media/' + pdf.id, manager, 'PATCH', mediaMeta, 200);
    assert.equal((await call('/media/' + pdf.id)).status, 404);
    const plan = await ok(path + '/plans', manager, 'POST', {
      name: 'Sample layout',
      assetId: pdf.id,
      visible: true,
    });
    assert.equal(
      (
        await call(path2 + '/plans', admin, 'POST', {
          name: 'Cross project',
          assetId: pdf.id,
          visible: true,
        })
      ).status,
      400,
    );
    const png = await sharp({
      create: { width: 4, height: 4, channels: 3, background: '#101d2f' },
    })
      .png()
      .toBuffer();
    const image = await ok(path + '/media/upload', manager, 'POST', {
      ...meta,
      filename: 'test.png',
      mime: 'image/png',
      data: png.toString('base64'),
      kind: 'gallery',
      visible: true,
    });
    await ok(
      path,
      manager,
      'PATCH',
      { ...projectBody, coverAssetId: image.id },
      200,
    );
    const progressBody = {
      title: 'Foundation milestone',
      description: 'An explicitly supplied test record',
      date: '2026-01-01',
      percent: null,
      status: 'Planned',
      visible: false,
      assetId: null,
    };
    const progress = await ok(
      path + '/progress',
      manager,
      'POST',
      progressBody,
    );
    await ok(
      path + '/progress/' + progress.id,
      manager,
      'PATCH',
      {
        ...progressBody,
        description: 'Revised construction record',
        percent: 25,
        status: 'In progress',
        visible: true,
        assetId: image.id,
      },
      200,
    );
    const history = await ok(
      path + '/progress/' + progress.id + '/history',
      manager,
      'GET',
      undefined,
      200,
    );
    assert.equal(history.length, 2);
    assert.equal(history[1].snapshot.percent, null);
    await ok(path + '/publication', admin, 'POST', {
      publication: 'published',
    });
    const publicProject = await ok(
      '/projects/' + project.slug,
      {},
      'GET',
      undefined,
      200,
    );
    assert.equal(publicProject.description, projectBody.description);
    assert.equal(publicProject.progress, 25);
    assert.equal(publicProject.floorPlans[0].id, plan.id);
    assert.equal(publicProject.gallery[0].src, '/api/media/' + image.id);
    assert.ok(
      !JSON.stringify(publicProject).includes(projectBody.internalNotes),
    );
    assert.ok(!JSON.stringify(publicProject).includes(projectBody.location));
    const publicFile = await call('/media/' + pdf.id);
    assert.equal(publicFile.status, 200);
    assert.match(publicFile.headers.get('content-disposition'), /attachment/);
    const publicImage = await call('/media/' + image.id);
    assert.equal(publicImage.status, 200);
    assert.match(publicImage.headers.get('content-type'), /image\/webp/);
    await ok(
      path + '/media/' + image.id,
      manager,
      'PATCH',
      { ...mediaMeta, kind: 'gallery', alt: 'Updated cover text' },
      200,
    );
    assert.equal(
      (await call('/projects/' + project.slug)).body.image.alt,
      'Updated cover text',
    );
    assert.equal(
      (await call(path + '/media/' + pdf.id, manager, 'DELETE', {})).status,
      409,
    );
    await ok(
      path + '/units/' + unitB.id,
      manager,
      'PATCH',
      { ...unitBody, buildingId: building2.id, visible: false },
      200,
    );
    assert.equal(
      (await call('/projects/' + project.slug + '/units')).body.items.length,
      1,
    );
    const requestKey = randomUUID();
    await pool.query(
      "INSERT INTO apex.customer_submissions(request_key,kind,project_id,unit_id,name,email,interest,consent) VALUES($1,'inquiry',$2,$3,'Property test',$4,'Test',true)",
      [requestKey, project.id, unit.id, 'property-' + suffix + '@example.com'],
    );
    assert.equal(
      (await call(path + '/units/' + unit.id, admin, 'DELETE', {})).status,
      409,
    );
    await ok(path + '/publication', admin, 'POST', { publication: 'archived' });
    assert.equal((await call('/projects/' + project.slug)).status, 404);
    assert.equal((await call('/media/' + pdf.id)).status, 404);
    assert.equal(
      (
        await pool.query(
          'SELECT 1 FROM apex.customer_submissions WHERE request_key=$1',
          [requestKey],
        )
      ).rowCount,
      1,
    );
    const removableBuilding = await ok(path + '/buildings', manager, 'POST', {
      ...buildingBody,
      name: 'Temporary block',
      identifier: 'TEMP',
    });
    await ok(
      path + '/buildings/' + removableBuilding.id,
      manager,
      'DELETE',
      {},
      200,
    );
    const removableUnit = await ok(path + '/units', manager, 'POST', {
      ...unitBody,
      identifier: 'TEMP-UNIT',
      buildingId: null,
    });
    await ok(path + '/units/' + removableUnit.id, manager, 'DELETE', {}, 200);
    await ok(path + '/amenities/' + amenity.id, manager, 'DELETE', {}, 200);
    await ok(path + '/plans/' + plan.id, manager, 'DELETE', {}, 200);
    await ok(path + '/media/' + pdf.id, manager, 'DELETE', {}, 200);
    await ok(
      path,
      manager,
      'PATCH',
      { ...projectBody, coverAssetId: null, hideReferenceGallery: true },
      200,
    );
    assert.equal(
      (await call(path, manager)).body.project.content.coverAssetId,
      null,
    );
    await ok(path + '/assignments', admin, 'POST', {
      staffId: manager.id,
      assigned: false,
    });
    assert.equal((await call(path, manager)).status, 403);
    const events = await pool.query(
      "SELECT event FROM apex.security_audit WHERE metadata->>'projectId'=$1",
      [project.id],
    );
    for (const event of [
      'project.created',
      'project.updated',
      'project.published',
      'project.archived',
      'building.created',
      'unit.created',
      'media.uploaded',
      'progress.saved',
    ])
      assert.ok(
        events.rows.some((row) => row.event === event),
        event,
      );
  } finally {
    const files = (
      await pool.query(
        'SELECT storage_key FROM apex.media_assets WHERE project_id=ANY($1::uuid[])',
        [projectIds],
      )
    ).rows;
    await pool.query(
      'DELETE FROM apex.customer_submissions WHERE project_id=ANY($1::uuid[]) AND email=$2',
      [projectIds, 'property-' + suffix + '@example.com'],
    );
    await pool.query(
      'DELETE FROM apex.progress_history WHERE progress_id IN (SELECT id FROM apex.construction_updates WHERE project_id=ANY($1::uuid[]))',
      [projectIds],
    );
    for (const table of [
      'construction_updates',
      'property_units',
      'floor_plans',
      'project_media',
      'media_assets',
      'project_amenities',
      'buildings',
      'project_assignments',
    ])
      await pool.query(
        `DELETE FROM apex.${table} WHERE project_id=ANY($1::uuid[])`,
        [projectIds],
      );
    await pool.query('DELETE FROM apex.developments WHERE id=ANY($1::uuid[])', [
      projectIds,
    ]);
    await pool.query(
      'DELETE FROM apex.staff_sessions WHERE staff_id=ANY($1::uuid[])',
      [staffIds],
    );
    await pool.query(
      'DELETE FROM apex.security_audit WHERE actor_id=ANY($1::uuid[]) OR subject_id=ANY($1::uuid[])',
      [staffIds],
    );
    await pool.query('DELETE FROM apex.staff WHERE id=ANY($1::uuid[])', [
      staffIds,
    ]);
    const { unlink } = await import('node:fs/promises');
    for (const file of files) {
      assert.match(file.storage_key, /^[a-f0-9-]{36}\.(pdf|webp)$/);
      await unlink(
        new URL('../.local/media/' + file.storage_key, import.meta.url),
      ).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
      });
    }
    await pool.end();
  }
});
