// Original synthetic geometry and diagnostic panoramas for automated tests only.
// These fixtures represent no APEX building, unit dimensions or property photography.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { loadEnvFile } from 'node:process';
import { unlink } from 'node:fs/promises';
const root = existsSync(resolve(process.cwd(), 'scripts/visual-fixture.mjs'))
  ? process.cwd()
  : resolve(process.cwd(), '../..');
const apiRequire = createRequire(resolve(root, 'apps/api/package.json'));
const { Pool } = apiRequire('pg'),
  { hash } = apiRequire('bcryptjs'),
  sharp = apiRequire('sharp');
try {
  loadEnvFile(resolve(root, 'apps/api/.env'));
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}
export function makeGlb(modify = () => {}) {
  const points = [-1, -1, 0, 1, -1, 0, 0, 1, 0];
  const bin = Buffer.alloc(points.length * 4);
  points.forEach((v, i) => bin.writeFloatLE(v, i * 4));
  const doc = {
    asset: { version: '2.0', generator: 'APEX original test fixture' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      { name: 'Building_A', children: [1] },
      { name: 'Floor_1', children: [2] },
      { name: 'Unit_101', mesh: 0 },
    ],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: bin.length }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [-1, -1, 0],
        max: [1, 1, 0],
      },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [
      {
        pbrMetallicRoughness: {
          baseColorFactor: [0.7, 0.55, 0.3, 1],
          roughnessFactor: 0.8,
        },
      },
    ],
  };
  modify(doc);
  const raw = Buffer.from(JSON.stringify(doc)),
    json = Buffer.alloc(Math.ceil(raw.length / 4) * 4, 32);
  raw.copy(json);
  const bytes = Buffer.alloc(28 + json.length + bin.length);
  bytes.writeUInt32LE(0x46546c67, 0);
  bytes.writeUInt32LE(2, 4);
  bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(json.length, 12);
  bytes.writeUInt32LE(0x4e4f534a, 16);
  json.copy(bytes, 20);
  bytes.writeUInt32LE(bin.length, 20 + json.length);
  bytes.writeUInt32LE(0x004e4942, 24 + json.length);
  bin.copy(bytes, 28 + json.length);
  return bytes;
}
export function makePdf() {
  const stream =
    'BT /F1 24 Tf 40 120 Td (Synthetic floor plan - not architectural artwork) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 640 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let file = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((o, i) => {
    offsets.push(file.length);
    file += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = file.length;
  file += `xref\n0 6\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((n) => String(n).padStart(10, '0') + ' 00000 n ')
    .join(
      '\n',
    )}\ntrailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(file);
}
export async function visualFixture(webOrigin = '') {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL }),
    suffix = randomUUID().replaceAll('-', ''),
    username = 'visual_' + suffix,
    password = randomUUID() + '!LocalFixture';
  const staff = (
    await pool.query(
      "INSERT INTO apex.staff(username,display_name,password_hash,role) VALUES($1,'Visualization fixture',$2,'SUPER_ADMIN') RETURNING id",
      [username, await hash(password, 12)],
    )
  ).rows[0];
  let project;
  const keys = [];
  const cleanup = async () => {
    if (project) {
      // Exercise the same publication/cache invalidation path as the dashboard before exact SQL cleanup.
      if (webOrigin) {
        const withdrawn = await fetch(
          webOrigin +
            '/api/staff/admin/projects/' +
            project.id +
            '/publication',
          {
            method: 'POST',
            headers: {
              cookie,
              origin: webOrigin,
              'Content-Type': 'application/json',
              'x-csrf-token': body.csrfToken,
            },
            body: JSON.stringify({ publication: 'archived' }),
          },
        );
        if (!withdrawn.ok)
          throw new Error('Fixture withdrawal/cache invalidation failed');
      }
      const p = [project.id];
      await pool.query(
        'DELETE FROM apex.crm_activities WHERE lead_id IN(SELECT id FROM apex.customer_submissions WHERE project_id=$1)',
        p,
      );
      await pool.query(
        'DELETE FROM apex.customer_submissions WHERE project_id=$1',
        p,
      );
      for (const table of [
        'project_assignments',
        'panorama_scenes',
        'visualizations',
        'visual_floors',
        'property_units',
        'floor_plans',
        'media_assets',
        'buildings',
      ])
        await pool.query(`DELETE FROM apex.${table} WHERE project_id=$1`, p);
      await pool.query('DELETE FROM apex.developments WHERE id=$1', p);
    }
    await pool.query(
      'DELETE FROM apex.security_audit WHERE actor_id=$1 OR subject_id=$1',
      [staff.id],
    );
    await pool.query('DELETE FROM apex.staff_sessions WHERE staff_id=$1', [
      staff.id,
    ]);
    await pool.query(
      'DELETE FROM apex.crm_notifications WHERE recipient_id=$1',
      [staff.id],
    );
    await pool.query('DELETE FROM apex.staff WHERE id=$1', [staff.id]);
    await pool.end();
    for (const key of keys)
      await unlink(resolve(root, '.local/media', key)).catch(() => {});
  };
  const login = await fetch('http://localhost:4000/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      origin: 'http://localhost:3000',
    },
    body: JSON.stringify({ username, password }),
  });
  const body = await login.json();
  if (!login.ok) throw Error('Fixture login failed');
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const call = async (path, method = 'GET', value, anonymous = false) => {
    const r = await fetch('http://localhost:4000/api/' + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(!anonymous
          ? {
              cookie,
              origin: 'http://localhost:3000',
              'x-csrf-token': body.csrfToken,
            }
          : {}),
      },
      body: value === undefined ? undefined : JSON.stringify(value),
    });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  const content = {
    type: 'Residential towers',
    tagline: 'Original visualization test fixture',
    description:
      'A fictional temporary project used exclusively for visualization tests.',
    district: 'Test location',
    image: {
      src: '/images/architecture.jpg',
      alt: 'Illustrative test reference',
      caption: 'Not project photography',
    },
    gallery: [],
    facts: [],
    amenities: [],
  };
  project = (
    await pool.query(
      "INSERT INTO apex.developments(slug,name,category,status,demo,content,publication) VALUES($1,'Visualization fixture','Residential','Planning',false,$2,'published') RETURNING id,slug",
      ['visual-' + suffix, JSON.stringify(content)],
    )
  ).rows[0];
  const building = (
    await pool.query(
      "INSERT INTO apex.buildings(project_id,name,identifier,visible) VALUES($1,'Test Tower','TEST',true) RETURNING id",
      [project.id],
    )
  ).rows[0];
  const floor = (
    await pool.query(
      "INSERT INTO apex.visual_floors(project_id,building_id,level,label,visible) VALUES($1,$2,1,'First floor',true) RETURNING id",
      [project.id, building.id],
    )
  ).rows[0];
  const upload = async (bytes, mime, kind, visible = true) => {
    const r = await call(`admin/projects/${project.id}/media/upload`, 'POST', {
      filename: 'fixture.' + (kind === 'model' ? 'glb' : 'png'),
      mime,
      kind,
      data: bytes.toString('base64'),
      alt: 'Original synthetic test asset',
      caption:
        'Synthetic test fixture. No actual architecture or property photography.',
      license: 'Original APEX test fixture, CC0-1.0',
      visible,
      position: 0,
    });
    if (r.status !== 201)
      throw Error('Fixture upload failed ' + JSON.stringify(r));
    const row = (
      await pool.query(
        'SELECT storage_key FROM apex.media_assets WHERE id=$1',
        [r.body.id],
      )
    ).rows[0];
    keys.push(row.storage_key);
    return r.body.id;
  };
  const image = await sharp({
    create: { width: 800, height: 600, channels: 3, background: '#c7a46a' },
  })
    .png()
    .toBuffer();
  const planAsset = await upload(image, 'image/png', 'floor-plan');
  const plan = (
    await pool.query(
      "INSERT INTO apex.floor_plans(project_id,name,url,asset_id,visible) VALUES($1,'Synthetic floor plan',$2,$3,true) RETURNING id",
      [project.id, '/api/media/' + planAsset, planAsset],
    )
  ).rows[0];
  await pool.query('UPDATE apex.visual_floors SET plan_id=$2 WHERE id=$1', [
    floor.id,
    plan.id,
  ]);
  const unit = (
    await pool.query(
      "INSERT INTO apex.property_units(project_id,building_id,floor_plan_id,identifier,type,floor,area,measurement,status,visible) VALUES($1,$2,$3,'TEST-101','Apartment',1,900,'sq ft','Available',true) RETURNING id",
      [project.id, building.id, plan.id],
    )
  ).rows[0];
  const model = await upload(makeGlb(), 'model/gltf-binary', 'model');
  const mappings = [
    { kind: 'building', id: building.id, node: 'Building_A' },
    { kind: 'floor', id: floor.id, node: 'Floor_1' },
    { kind: 'unit', id: unit.id, node: 'Unit_101' },
  ];
  const saved = await call(
    `admin/projects/${project.id}/visualization`,
    'POST',
    {
      version: 0,
      modelAssetId: model,
      mappings,
      description:
        'Synthetic diagnostic triangle only, not architectural geometry.',
      visible: true,
    },
  );
  if (saved.status !== 201) throw Error(JSON.stringify(saved));
  const pano = await sharp({
    create: { width: 1024, height: 512, channels: 3, background: '#36516b' },
  })
    .composite([
      {
        input: await sharp({
          create: {
            width: 512,
            height: 512,
            channels: 3,
            background: '#c7a46a',
          },
        })
          .png()
          .toBuffer(),
        left: 0,
        top: 0,
      },
    ])
    .png()
    .toBuffer();
  const panorama = await upload(pano, 'image/png', 'panorama');
  for (const title of ['Diagnostic panorama A', 'Diagnostic panorama B']) {
    const r = await call(`admin/projects/${project.id}/panoramas`, 'POST', {
      assetId: panorama,
      title,
      description:
        'Synthetic color projection for viewer testing, not property photography.',
      visible: true,
      position: 0,
    });
    if (r.status !== 201) throw Error(JSON.stringify(r));
  }
  return {
    pool,
    staffId: staff.id,
    planImage: image,
    username,
    password,
    project,
    building,
    floor,
    unit,
    plan,
    model,
    panorama,
    mappings,
    call,
    upload,
    cleanup,
  };
}
