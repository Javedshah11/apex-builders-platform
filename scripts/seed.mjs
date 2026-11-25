import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
const require = createRequire(
  new URL('../apps/api/package.json', import.meta.url),
);
try {
  loadEnvFile(new URL('../apps/api/.env', import.meta.url));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  await client.query('BEGIN');
  for (const project of JSON.parse(
    readFileSync(
      new URL('../infra/demo-projects.json', import.meta.url),
      'utf8',
    ),
  )) {
    const inserted = await client.query(
      `INSERT INTO apex.developments(slug,name,category,status,demo,content,publication) VALUES($1,$2,$3,'Concept',true,$4,'published') ON CONFLICT(slug) DO NOTHING RETURNING id`,
      [project.slug, project.name, project.category, JSON.stringify(project)],
    );
    if (!inserted.rowCount) continue; // Never overwrite existing editorial or customer records.
    const id = inserted.rows[0].id;
    const building = await client.query(
      'INSERT INTO apex.buildings(project_id,name) VALUES($1,$2) RETURNING id',
      [id, 'Demonstration building'],
    );
    for (const name of project.amenities)
      await client.query(
        'INSERT INTO apex.project_amenities(project_id,name) VALUES($1,$2)',
        [id, name],
      );
    for (const [position, image] of project.gallery.entries())
      await client.query(
        'INSERT INTO apex.project_media(project_id,src,alt,caption,position) VALUES($1,$2,$3,$4,$5)',
        [id, image.src, image.alt, image.caption, position],
      );
    const types = project.slug.includes('villas')
      ? ['Villa']
      : project.category === 'Residential'
        ? ['1-bedroom apartment', '2-bedroom apartment', '3-bedroom apartment']
        : project.slug.includes('mall')
          ? ['Retail shop', 'Commercial space']
          : ['Office', 'Commercial floor'];
    for (const [index, type] of types.entries())
      await client.query(
        `INSERT INTO apex.property_units(project_id,building_id,identifier,type,floor,area,status) VALUES($1,$2,$3,$4,$5,$6,'Demo')`,
        [
          id,
          building.rows[0].id,
          `DEMO-${index + 1}`,
          type,
          index + 1,
          650 + index * 450,
        ],
      );
  }
  await client.query('COMMIT');
  console.log('Demo seed complete; existing records preserved.');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
