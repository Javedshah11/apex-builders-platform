import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { ConfigService } from '@nestjs/config';
import { ASSET_INSPECTOR, type AssetInspector } from './inspection.js';
import type { QueryResult } from 'pg';
import type {
  PanoramaDto,
  VisualizationDto,
  VisualFloorDto,
  VisualUnitsQuery,
} from './visual.dto.js';
import { validateMappings, validateMappingHierarchy } from './visual.rules.js';
import type {
  PublicExplorerResponse,
  PublicVisualUnitPage,
} from './visual.types.js';
import { DatabaseService } from '../database/database.service.js';
import { type Principal } from '../auth/auth.service.js';
import { rolePolicy, staffLock, type StaffRole } from '../auth/password.js';
import { ASSET_STORAGE, prepareUpload, type AssetStorage } from './storage.js';
import type {
  ProjectDto,
  PropertyQuery,
  BuildingDto,
  UnitDto,
  BulkUnitDto,
  MediaMetaDto,
  UploadDto,
  PlanDto,
  ProgressDto,
} from './property.dto.js';

type Query = (statement: string, values?: unknown[]) => Promise<QueryResult>;
export const transitions: Record<string, readonly string[]> = {
  Demo: ['Demo'],
  Available: ['Available', 'Reserved', 'Withdrawn'],
  Reserved: ['Reserved', 'Available', 'Sold', 'Withdrawn'],
  Sold: ['Sold', 'Withdrawn'],
  Withdrawn: ['Withdrawn', 'Available'],
};
@Injectable()
export class PropertyService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(ASSET_STORAGE) private readonly storage: AssetStorage,
    @Inject(ASSET_INSPECTOR) private readonly inspector: AssetInspector,
    @Inject(ConfigService) private readonly config: ConfigService,
  ) {}
  private get scanRequired() {
    return (
      this.config.get('NODE_ENV') === 'production' ||
      this.config.get('MEDIA_SCANNING_REQUIRED') === 'true'
    );
  }
  private query: Query = (statement, values) =>
    this.database.pool.query(statement, values);
  private async audit(
    q: Query,
    p: Principal,
    event: string,
    projectId: string,
    recordId?: string,
  ) {
    await q(
      'INSERT INTO apex.security_audit(actor_id,event,metadata) VALUES($1,$2,$3)',
      [p.id, event, JSON.stringify({ projectId, recordId })],
    );
  }
  private async scope(q: Query, p: Principal, id: string) {
    const row = (await q('SELECT * FROM apex.developments WHERE id=$1', [id]))
      .rows[0];
    if (!row) throw new NotFoundException('Project not found');
    if (
      p.role === 'PROJECT_MANAGER' &&
      !(
        await q(
          'SELECT 1 FROM apex.project_assignments WHERE project_id=$1 AND staff_id=$2',
          [id, p.id],
        )
      ).rowCount
    )
      throw new ForbiddenException('Project is not assigned to you');
    if (!['SUPER_ADMIN', 'ADMIN', 'PROJECT_MANAGER'].includes(p.role))
      throw new ForbiddenException('Permission denied');
    return row;
  }
  private async write<T>(
    p: Principal,
    permission: string,
    projectId: string | null,
    work: (q: Query, actor: Principal) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.database.db.transaction(async (tx) => {
        const q: Query = async (statement, values = []) => {
          const parts = statement.split(/\$(\d+)/);
          const command = sql.join(
            parts.map((part, index) =>
              index % 2
                ? sql`${sql.param(values[Number(part) - 1])}`
                : sql.raw(part),
            ),
            sql.raw(''),
          );
          return (await tx.execute(command)) as QueryResult;
        };
        await q('SELECT pg_advisory_xact_lock($1)', [staffLock]);
        const current = (
          await q(
            'SELECT s.role FROM apex.staff s JOIN apex.staff_sessions x ON s.id=x.staff_id WHERE s.id=$1 AND s.active AND x.id=$2 AND x.expires_at>now() AND x.idle_expires_at>now()',
            [p.id, p.sessionId],
          )
        ).rows[0];
        if (!current)
          throw new UnauthorizedException('Authentication required');
        const role = current.role as StaffRole;
        const granted = await q(
          'SELECT 1 FROM apex.role_permissions WHERE role=$1 AND permission=$2',
          [role, permission],
        );
        if (!rolePolicy[role]?.includes(permission) || !granted.rowCount)
          throw new ForbiddenException('Permission denied');
        const actor = { ...p, role };
        if (projectId) await this.scope(q, actor, projectId);
        return work(q, actor);
      });
    } catch (error) {
      const code =
        (error as { cause?: { code?: string }; code?: string }).cause?.code ??
        (error as { code?: string }).code;
      if (code === '23505')
        throw new ConflictException(
          'This identifier or name already exists in its scope',
        );
      if (code === '23503')
        throw new ConflictException(
          'This record is referenced by another record',
        );
      if (code === '23514')
        throw new BadRequestException(
          'Record violates an inventory constraint',
        );
      throw error;
    }
  }
  private async save(
    q: Query,
    table: string,
    projectId: string,
    id: string | null,
    fields: Record<string, unknown>,
  ) {
    const keys = Object.keys(fields),
      values = Object.values(fields);
    // Table and column names are internal constants; all data values are bound.
    if (id) {
      const result = await q(
        `UPDATE apex.${table} SET ${keys.map((key, i) => `${key}=$${i + 1}`).join(',')} WHERE project_id=$${keys.length + 1} AND id=$${keys.length + 2} RETURNING *`,
        [...values, projectId, id],
      );
      if (!result.rowCount)
        throw new NotFoundException('Record not found in this project');
      return result.rows[0];
    }
    return (
      await q(
        `INSERT INTO apex.${table}(project_id,${keys.join(',')}) VALUES($1,${keys.map((_k, i) => `$${i + 2}`).join(',')}) RETURNING *`,
        [projectId, ...values],
      )
    ).rows[0];
  }
  async list(p: Principal, query: PropertyQuery) {
    const values = [
      p.role === 'PROJECT_MANAGER' ? p.id : null,
      query.search ?? '',
      query.category ?? null,
      query.publication ?? null,
    ];
    const where =
      "WHERE ($1::uuid IS NULL OR EXISTS(SELECT 1 FROM apex.project_assignments a WHERE a.project_id=d.id AND a.staff_id=$1)) AND (d.name ILIKE '%'||$2||'%' OR d.slug ILIKE '%'||$2||'%') AND ($3::text IS NULL OR d.category=$3) AND ($4::text IS NULL OR d.publication=$4)";
    const items = await this.query(
      `SELECT d.id,d.name,d.slug,d.category,d.status,d.demo,d.publication,d.updated_at FROM apex.developments d ${where} ORDER BY d.updated_at DESC,d.id LIMIT $5 OFFSET $6`,
      [...values, query.limit, (query.page - 1) * query.limit],
    );
    const total = (
      await this.query(
        `SELECT count(*)::int AS total FROM apex.developments d ${where}`,
        values,
      )
    ).rows[0].total;
    return { items: items.rows, total, page: query.page, limit: query.limit };
  }
  async detail(p: Principal, id: string) {
    const project = await this.scope(this.query, p, id);
    const [buildings, amenities, media, plans, progress, assignments] =
      await Promise.all([
        this.query(
          'SELECT * FROM apex.buildings WHERE project_id=$1 ORDER BY position,name',
          [id],
        ),
        this.query(
          'SELECT * FROM apex.project_amenities WHERE project_id=$1 ORDER BY name',
          [id],
        ),
        this.query(
          'SELECT id,filename,mime,bytes,kind,alt,caption,license,position,visible,metadata FROM apex.media_assets WHERE project_id=$1 ORDER BY position,created_at',
          [id],
        ),
        this.query(
          'SELECT * FROM apex.floor_plans WHERE project_id=$1 ORDER BY name',
          [id],
        ),
        this.query(
          'SELECT * FROM apex.construction_updates WHERE project_id=$1 ORDER BY date DESC,created_at DESC',
          [id],
        ),
        this.query(
          'SELECT a.id,a.staff_id,s.display_name FROM apex.project_assignments a JOIN apex.staff s ON a.staff_id=s.id WHERE a.project_id=$1',
          [id],
        ),
      ]);
    return {
      project,
      buildings: buildings.rows,
      amenities: amenities.rows,
      media: media.rows,
      plans: plans.rows,
      progress: progress.rows,
      assignments: assignments.rows,
    };
  }
  async project(p: Principal, id: string | null, input: ProjectDto) {
    return this.write(
      p,
      id ? 'property:write' : 'property:publish',
      id,
      async (q, actor) => {
        const previous = id ? await this.scope(q, actor, id) : null;
        if (actor.role === 'PROJECT_MANAGER' && previous?.demo !== input.demo)
          throw new ForbiddenException(
            'Only administrators can change demo classification',
          );
        let image = (input.coverAssetId === null
          ? null
          : previous?.content?.image) ?? {
          src: '/images/architecture.jpg',
          alt: 'Placeholder architectural reference',
          caption: 'Placeholder imagery, not project photography',
        };
        if (input.coverAssetId) {
          const asset = (
            await q(
              "SELECT * FROM apex.media_assets WHERE id=$1 AND project_id=$2 AND mime LIKE 'image/%' AND visible",
              [input.coverAssetId, id],
            )
          ).rows[0];
          if (!asset)
            throw new BadRequestException(
              'Choose a public image from this project',
            );
          image = {
            src: '/api/media/' + asset.id,
            alt: asset.alt,
            caption: asset.caption,
          };
        }
        const content = {
          slug: input.slug,
          name: input.name,
          category: input.category,
          type: input.type,
          district: input.locationVerified
            ? input.location
            : 'Location to be confirmed',
          tagline: input.tagline,
          description: input.description,
          image,
          gallery: [],
          facts: input.highlights.map((value) => ({
            label: 'Highlight',
            value,
          })),
          amenities: [],
          progress: previous?.content?.progress ?? null,
          phase: previous?.content?.phase ?? 'No published progress update',
          highlights: input.highlights,
          location: input.location,
          coverAssetId:
            input.coverAssetId === undefined
              ? (previous?.content?.coverAssetId ?? null)
              : input.coverAssetId,
          hideReferenceGallery:
            input.hideReferenceGallery ??
            previous?.content?.hideReferenceGallery ??
            false,
        };
        const row = id
          ? (
              await q(
                'UPDATE apex.developments SET name=$2,slug=$3,category=$4,status=$5,demo=$6,content=$7,internal_notes=$8,location_verified=$9,updated_at=now() WHERE id=$1 RETURNING *',
                [
                  id,
                  input.name.trim(),
                  input.slug,
                  input.category,
                  input.status,
                  input.demo,
                  JSON.stringify(content),
                  input.internalNotes,
                  input.locationVerified,
                ],
              )
            ).rows[0]
          : (
              await q(
                'INSERT INTO apex.developments(name,slug,category,status,demo,content,internal_notes,location_verified) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
                [
                  input.name.trim(),
                  input.slug,
                  input.category,
                  input.status,
                  input.demo,
                  JSON.stringify(content),
                  input.internalNotes,
                  input.locationVerified,
                ],
              )
            ).rows[0];
        await this.audit(
          q,
          actor,
          id ? 'project.updated' : 'project.created',
          row.id,
        );
        return row;
      },
    );
  }
  async publish(p: Principal, id: string, publication: string) {
    return this.write(p, 'property:publish', id, async (q, actor) => {
      const project = await this.scope(q, actor, id);
      if (publication === 'published')
        await this.validateVisualPublication(q, id);
      if (
        publication === 'published' &&
        (!project.content.description || !project.content.image)
      )
        throw new ConflictException(
          'Complete the project presentation before publishing',
        );
      const row = (
        await q(
          'UPDATE apex.developments SET publication=$2,updated_at=now() WHERE id=$1 RETURNING id,slug,publication',
          [id, publication],
        )
      ).rows[0];
      await this.audit(q, actor, 'project.' + publication, id);
      return row;
    });
  }
  async assign(p: Principal, id: string, staffId: string, assigned: boolean) {
    return this.write(p, 'property:assign', id, async (q, actor) => {
      if (
        !(
          await q(
            "SELECT 1 FROM apex.staff WHERE id=$1 AND active AND role='PROJECT_MANAGER'",
            [staffId],
          )
        ).rowCount
      )
        throw new BadRequestException('Choose an active Project Manager');
      if (assigned)
        await q(
          'INSERT INTO apex.project_assignments(project_id,staff_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
          [id, staffId],
        );
      else
        await q(
          'DELETE FROM apex.project_assignments WHERE project_id=$1 AND staff_id=$2',
          [id, staffId],
        );
      await this.audit(
        q,
        actor,
        assigned ? 'project.assigned' : 'project.unassigned',
        id,
        staffId,
      );
      return { ok: true };
    });
  }
  async building(
    p: Principal,
    projectId: string,
    id: string | null,
    input: BuildingDto,
  ) {
    return this.write(p, 'property:write', projectId, async (q, actor) => {
      const row = await this.save(q, 'buildings', projectId, id, {
        name: input.name.trim(),
        identifier: input.identifier,
        type: input.type,
        designation: input.designation,
        floors: input.floors,
        description: input.description,
        status: input.status,
        position: input.position,
        visible: input.visible,
        updated_at: new Date(),
      });
      await this.audit(
        q,
        actor,
        id ? 'building.updated' : 'building.created',
        projectId,
        row.id,
      );
      return row;
    });
  }
  async units(p: Principal, projectId: string, query: PropertyQuery) {
    await this.scope(this.query, p, projectId);
    const values = [
      projectId,
      query.search ?? '',
      query.type ?? null,
      query.status ?? null,
    ];
    const where =
      "WHERE project_id=$1 AND identifier ILIKE '%'||$2||'%' AND ($3::text IS NULL OR type=$3) AND ($4::text IS NULL OR status=$4)";
    const sort = ['identifier', 'area', 'status', 'created_at'].includes(
      query.sort,
    )
      ? query.sort
      : 'identifier';
    const items = await this.query(
      `SELECT * FROM apex.property_units ${where} ORDER BY ${sort} ${query.direction === 'desc' ? 'DESC' : 'ASC'},id LIMIT $5 OFFSET $6`,
      [...values, query.limit, (query.page - 1) * query.limit],
    );
    const total = (
      await this.query(
        `SELECT count(*)::int AS total FROM apex.property_units ${where}`,
        values,
      )
    ).rows[0].total;
    return { items: items.rows, total, page: query.page, limit: query.limit };
  }
  private async related(
    q: Query,
    projectId: string,
    table: string,
    id: string | null,
  ) {
    if (
      id &&
      !(
        await q(`SELECT 1 FROM apex.${table} WHERE project_id=$1 AND id=$2`, [
          projectId,
          id,
        ])
      ).rowCount
    )
      throw new BadRequestException(
        'Related record belongs to another project or does not exist',
      );
  }
  private transition(demo: boolean, from: string | undefined, to: string) {
    if (demo && to !== 'Demo')
      throw new ConflictException(
        'Demo inventory must retain Demo availability',
      );
    if (!demo && to === 'Demo')
      throw new ConflictException(
        'Operational inventory cannot use Demo status',
      );
    if (
      from
        ? !transitions[from]?.includes(to)
        : !['Demo', 'Available', 'Withdrawn'].includes(to)
    )
      throw new ConflictException('Invalid availability transition');
  }
  async unit(
    p: Principal,
    projectId: string,
    id: string | null,
    input: UnitDto,
  ) {
    return this.write(p, 'property:write', projectId, async (q, actor) => {
      const project = await this.scope(q, actor, projectId);
      await this.related(q, projectId, 'buildings', input.buildingId);
      await this.related(q, projectId, 'floor_plans', input.floorPlanId);
      const previous = id
        ? (
            await q(
              'SELECT status FROM apex.property_units WHERE id=$1 AND project_id=$2',
              [id, projectId],
            )
          ).rows[0]
        : null;
      if (id && !previous) throw new NotFoundException('Unit not found');
      this.transition(project.demo, previous?.status, input.status);
      if (input.price !== null && !input.currency)
        throw new BadRequestException('Currency is required with a price');
      const row = await this.save(q, 'property_units', projectId, id, {
        identifier: input.identifier.trim(),
        building_id: input.buildingId,
        floor_plan_id: input.floorPlanId,
        floor: input.floor,
        type: input.type.trim(),
        bedrooms: input.bedrooms,
        area: input.area,
        measurement: input.measurement,
        price: input.price,
        currency: input.currency,
        status: input.status,
        description: input.description,
        amenities: JSON.stringify(input.amenities),
        specifications: input.specifications,
        visible: input.visible,
        updated_at: new Date(),
      });
      if (input.buildingId && input.floor !== null)
        await q(
          'INSERT INTO apex.visual_floors(project_id,building_id,level,label,visible) VALUES($1,$2,$3,$4,true) ON CONFLICT(building_id,level) DO NOTHING',
          [projectId, input.buildingId, input.floor, 'Floor ' + input.floor],
        );
      await this.audit(
        q,
        actor,
        id ? 'unit.updated' : 'unit.created',
        projectId,
        row.id,
      );
      return row;
    });
  }
  async bulk(p: Principal, projectId: string, input: BulkUnitDto) {
    return this.write(p, 'property:write', projectId, async (q, actor) => {
      const project = await this.scope(q, actor, projectId);
      const units = (
        await q(
          'SELECT id,status FROM apex.property_units WHERE project_id=$1 AND id=ANY($2::uuid[])',
          [projectId, input.ids],
        )
      ).rows;
      if (!input.ids.length || units.length !== input.ids.length)
        throw new BadRequestException('Select 1–100 units from this project');
      for (const unit of units)
        this.transition(project.demo, unit.status, input.status);
      await q(
        'UPDATE apex.property_units SET status=$3,visible=$4,updated_at=now() WHERE project_id=$1 AND id=ANY($2::uuid[])',
        [projectId, input.ids, input.status, input.visible],
      );
      await this.audit(q, actor, 'units.bulk_updated', projectId);
      return { updated: units.length };
    });
  }
  async amenity(
    p: Principal,
    projectId: string,
    id: string | null,
    name: string,
  ) {
    return this.write(p, 'property:write', projectId, async (q, actor) => {
      const row = await this.save(q, 'project_amenities', projectId, id, {
        name: name.trim(),
      });
      await this.audit(q, actor, 'amenity.saved', projectId, row.id);
      return row;
    });
  }
  async plan(
    p: Principal,
    projectId: string,
    id: string | null,
    input: PlanDto,
  ) {
    return this.write(p, 'property:write', projectId, async (q, actor) => {
      const asset = (
        await q(
          'SELECT * FROM apex.media_assets WHERE project_id=$1 AND id=$2',
          [projectId, input.assetId],
        )
      ).rows[0];
      if (
        !asset ||
        !['floor-plan', 'brochure'].includes(asset.kind) ||
        (input.visible && !asset.visible)
      )
        throw new BadRequestException(
          'Choose an appropriate public document for a visible plan',
        );
      const row = await this.save(q, 'floor_plans', projectId, id, {
        name: input.name,
        asset_id: input.assetId,
        url: '/api/media/' + input.assetId,
        visible: input.visible,
      });
      await this.audit(q, actor, 'plan.saved', projectId, row.id);
      return row;
    });
  }
  async upload(p: Principal, projectId: string, input: UploadDto) {
    await this.scope(this.query, p, projectId);
    const file = await prepareUpload(input.data, input.mime, input.kind);
    const inspection = await this.inspector.inspect(file.bytes, file.mime);
    if (input.visible && this.scanRequired && inspection.status !== 'CLEAN')
      throw new ConflictException(
        'A verified malware-scanning provider is required before publication',
      );
    if (
      file.mime === 'application/pdf' &&
      !['floor-plan', 'brochure'].includes(input.kind)
    )
      throw new BadRequestException('PDFs must be floor plans or brochures');
    await this.storage.put(file.key, file.bytes);
    try {
      return await this.write(
        p,
        'property:write',
        projectId,
        async (q, actor) => {
          const row = await this.save(q, 'media_assets', projectId, null, {
            storage_key: file.key,
            filename: input.filename
              .replace(/[^a-zA-Z0-9_. -]/g, '_')
              .slice(0, 150),
            mime: file.mime,
            bytes: file.bytes.length,
            kind: input.kind,
            alt: input.alt,
            caption: input.caption,
            license: input.license,
            position: input.position,
            visible: input.visible,
            metadata: JSON.stringify({
              ...file.metadata,
              scanStatus: inspection.status,
            }),
          });
          await this.audit(q, actor, 'media.uploaded', projectId, row.id);
          return { id: row.id };
        },
      );
    } catch (error) {
      await this.storage.remove(file.key);
      throw error;
    }
  }
  async media(
    p: Principal,
    projectId: string,
    id: string,
    input: MediaMetaDto,
  ) {
    return this.write(p, 'property:write', projectId, async (q, actor) => {
      const current = (
        await q(
          'SELECT * FROM apex.media_assets WHERE project_id=$1 AND id=$2',
          [projectId, id],
        )
      ).rows[0];
      if (!current) throw new NotFoundException('Media not found');
      if (
        input.visible &&
        this.scanRequired &&
        current.metadata?.scanStatus !== 'CLEAN'
      )
        throw new ConflictException(
          'This asset requires verified malware scanning before publication',
        );
      if (
        (current.kind === 'model' ||
          current.kind === 'panorama' ||
          input.kind === 'model' ||
          input.kind === 'panorama') &&
        input.kind !== current.kind
      )
        throw new BadRequestException(
          'Re-upload visual assets to change their purpose',
        );
      if (
        current.mime === 'application/pdf' &&
        !['floor-plan', 'brochure'].includes(input.kind)
      )
        throw new BadRequestException('PDFs must remain documents');
      if (
        !input.visible &&
        (
          await q(
            "SELECT 1 FROM apex.floor_plans WHERE asset_id=$1 AND visible UNION ALL SELECT 1 FROM apex.developments WHERE content->>'coverAssetId'=$1::text",
            [id],
          )
        ).rowCount
      )
        throw new ConflictException(
          'Remove the public cover or plan reference first',
        );
      await this.save(q, 'media_assets', projectId, id, {
        alt: input.alt,
        caption: input.caption,
        license: input.license,
        kind: input.kind,
        position: input.position,
        visible: input.visible,
      });
      await q(
        "UPDATE apex.developments SET content=jsonb_set(content,'{image}', $3::jsonb),updated_at=now() WHERE id=$1 AND content->>'coverAssetId'=$2",
        [
          projectId,
          id,
          JSON.stringify({
            src: '/api/media/' + id,
            alt: input.alt,
            caption: input.caption,
          }),
        ],
      );
      await this.audit(q, actor, 'media.updated', projectId, id);
      return { id };
    });
  }
  async remove(p: Principal, projectId: string, kind: string, id: string) {
    let key: string | undefined;
    const result = await this.write(
      p,
      'property:write',
      projectId,
      async (q, actor) => {
        const table = (
          {
            buildings: 'buildings',
            units: 'property_units',
            amenities: 'project_amenities',
            plans: 'floor_plans',
            media: 'media_assets',
          } as Record<string, string>
        )[kind];
        if (!table) throw new BadRequestException('Invalid record type');
        if (kind === 'media') {
          if (
            (
              await q(
                "SELECT 1 FROM apex.floor_plans WHERE asset_id=$1 UNION ALL SELECT 1 FROM apex.construction_updates WHERE asset_id=$1 UNION ALL SELECT 1 FROM apex.developments WHERE content->>'coverAssetId'=$1::text",
                [id],
              )
            ).rowCount
          )
            throw new ConflictException('Media is still referenced');
        }
        const row = (
          await q(
            `DELETE FROM apex.${table} WHERE project_id=$1 AND id=$2 RETURNING *`,
            [projectId, id],
          )
        ).rows[0];
        if (!row) throw new NotFoundException('Record not found');
        key = kind === 'media' ? row.storage_key : undefined;
        await this.audit(q, actor, kind + '.removed', projectId, id);
        return { ok: true };
      },
    );
    if (key) await this.storage.remove(key);
    return result;
  }
  async progress(
    p: Principal,
    projectId: string,
    id: string | null,
    input: ProgressDto,
  ) {
    return this.write(p, 'property:write', projectId, async (q, actor) => {
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(input.date) ||
        new Date(input.date).toISOString().slice(0, 10) !== input.date
      )
        throw new BadRequestException('Use a valid calendar date');
      await this.related(q, projectId, 'media_assets', input.assetId);
      if (input.assetId) {
        const asset = (
          await q('SELECT * FROM apex.media_assets WHERE id=$1', [
            input.assetId,
          ])
        ).rows[0];
        if (
          !asset.mime.startsWith('image/') ||
          (input.visible && !asset.visible)
        )
          throw new BadRequestException(
            'Progress requires an appropriate visible photograph',
          );
      }
      const row = await this.save(q, 'construction_updates', projectId, id, {
        title: input.title,
        description: input.description,
        date: input.date,
        percent: input.percent,
        status: input.status,
        visible: input.visible,
        asset_id: input.assetId,
        updated_at: new Date(),
      });
      await q(
        'INSERT INTO apex.progress_history(progress_id,actor_id,snapshot) VALUES($1,$2,$3)',
        [row.id, actor.id, JSON.stringify(row)],
      );
      await this.audit(q, actor, 'progress.saved', projectId, row.id);
      return row;
    });
  }
  async history(p: Principal, projectId: string, id: string) {
    await this.scope(this.query, p, projectId);
    return (
      await this.query(
        'SELECT h.* FROM apex.progress_history h JOIN apex.construction_updates c ON c.id=h.progress_id WHERE c.project_id=$1 AND c.id=$2 ORDER BY h.created_at DESC',
        [projectId, id],
      )
    ).rows;
  }
  async file(id: string, p?: Principal, projectId?: string) {
    if (p && projectId) await this.scope(this.query, p, projectId);
    const row = (
      await this.query(
        p
          ? 'SELECT * FROM apex.media_assets WHERE id=$1 AND project_id=$2'
          : "SELECT a.* FROM apex.media_assets a JOIN apex.developments d ON a.project_id=d.id WHERE a.id=$1 AND a.visible AND d.publication='published'",
        p ? [id, projectId] : [id],
      )
    ).rows[0];
    if (!row) throw new NotFoundException('Media not found');
    if (!p && this.scanRequired && row.metadata?.scanStatus !== 'CLEAN')
      throw new NotFoundException('Media not cleared for public delivery');
    if (!p && row.kind === 'model') {
      if (
        !(
          await this.query(
            'SELECT 1 FROM apex.visualizations WHERE project_id=$1 AND model_asset_id=$2 AND visible',
            [row.project_id, id],
          )
        ).rowCount
      )
        throw new NotFoundException('Model not published');
      try {
        await this.validateVisualPublication(this.query, row.project_id);
      } catch {
        throw new NotFoundException('Model not published');
      }
    }
    if (
      !p &&
      row.kind === 'panorama' &&
      !(
        await this.query(
          'SELECT 1 FROM apex.panorama_scenes WHERE project_id=$1 AND asset_id=$2 AND visible',
          [row.project_id, id],
        )
      ).rowCount
    )
      throw new NotFoundException('Tour not published');
    try {
      return {
        bytes: await this.storage.read(row.storage_key),
        mime: row.mime as string,
      };
    } catch {
      throw new NotFoundException('Media file unavailable');
    }
  }
  async visualAdmin(p: Principal, projectId: string) {
    await this.scope(this.query, p, projectId);
    const [config, floors, scenes, units] = await Promise.all([
      this.query('SELECT * FROM apex.visualizations WHERE project_id=$1', [
        projectId,
      ]),
      this.query(
        'SELECT * FROM apex.visual_floors WHERE project_id=$1 ORDER BY building_id,level',
        [projectId],
      ),
      this.query(
        'SELECT * FROM apex.panorama_scenes WHERE project_id=$1 ORDER BY position,id',
        [projectId],
      ),
      this.query(
        'SELECT id,identifier,building_id,floor,visible FROM apex.property_units WHERE project_id=$1 ORDER BY identifier LIMIT 1000',
        [projectId],
      ),
    ]);
    return {
      config: config.rows[0] ?? null,
      floors: floors.rows,
      scenes: scenes.rows,
      units: units.rows,
    };
  }
  private async validateVisualPublication(
    q: Query,
    projectId: string,
    input?: VisualizationDto,
  ) {
    const config =
      input ??
      (
        await q(
          'SELECT model_asset_id AS "modelAssetId",mappings,visible FROM apex.visualizations WHERE project_id=$1',
          [projectId],
        )
      ).rows[0];
    if (!config?.visible) return;
    if (!config.modelAssetId) {
      if (config.mappings.length)
        throw new BadRequestException('Mappings require a model');
      return;
    }
    const asset = (
      await q(
        "SELECT metadata FROM apex.media_assets WHERE id=$1 AND project_id=$2 AND kind='model' AND mime='model/gltf-binary' AND visible",
        [config.modelAssetId, projectId],
      )
    ).rows[0];
    if (!asset?.metadata?.nodes)
      throw new BadRequestException(
        'Choose a validated public GLB from this project',
      );
    const [buildings, floors, units] = await Promise.all([
      q('SELECT id FROM apex.buildings WHERE project_id=$1 AND visible', [
        projectId,
      ]),
      q(
        'SELECT f.id,f.building_id,f.level FROM apex.visual_floors f JOIN apex.buildings b ON b.id=f.building_id WHERE f.project_id=$1 AND f.visible AND b.visible',
        [projectId],
      ),
      q(
        'SELECT u.id,u.building_id,u.floor FROM apex.property_units u LEFT JOIN apex.buildings b ON b.id=u.building_id WHERE u.project_id=$1 AND u.visible AND (u.building_id IS NULL OR b.visible)',
        [projectId],
      ),
    ]);
    validateMappings(config.mappings, asset.metadata.nodes, {
      building: new Set(buildings.rows.map((r) => r.id)),
      floor: new Set(floors.rows.map((r) => r.id)),
      unit: new Set(units.rows.map((r) => r.id)),
    });
    validateMappingHierarchy(
      config.mappings,
      asset.metadata.nodeParents ?? {},
      floors.rows,
      units.rows,
    );
    if (!config.mappings.some((m: { kind: string }) => m.kind === 'building'))
      throw new BadRequestException(
        'Map at least one building before publication',
      );
  }
  async visualSave(p: Principal, projectId: string, input: VisualizationDto) {
    return this.write(p, 'property:write', projectId, async (q, actor) => {
      await this.related(q, projectId, 'media_assets', input.modelAssetId);
      const current = (
        await q('SELECT version FROM apex.visualizations WHERE project_id=$1', [
          projectId,
        ])
      ).rows[0];
      if ((current?.version ?? 0) !== input.version)
        throw new ConflictException(
          'Visualization changed; reload before saving',
        );
      // Validate draft mappings too, using public-ready references. Incomplete drafts can leave mappings empty.
      if (input.modelAssetId)
        await this.validateVisualPublication(q, projectId, {
          modelAssetId: input.modelAssetId,
          mappings: input.mappings,
          description: input.description,
          version: input.version,
          visible: true,
        });
      else if (input.mappings.length)
        throw new BadRequestException('Mappings require a model');
      const row = (
        await q(
          'INSERT INTO apex.visualizations(project_id,model_asset_id,mappings,description,visible,version) VALUES($1,$2,$3,$4,$5,1) ON CONFLICT(project_id) DO UPDATE SET model_asset_id=$2,mappings=$3,description=$4,visible=$5,version=apex.visualizations.version+1 RETURNING id,version',
          [
            projectId,
            input.modelAssetId,
            JSON.stringify(input.mappings),
            input.description,
            input.visible,
          ],
        )
      ).rows[0];
      await this.audit(q, actor, 'visualization.saved', projectId, row.id);
      return row;
    });
  }
  async visualFloor(
    p: Principal,
    projectId: string,
    id: string | null,
    input: VisualFloorDto,
  ) {
    return this.write(p, 'property:write', projectId, async (q, actor) => {
      await this.related(q, projectId, 'buildings', input.buildingId);
      await this.related(q, projectId, 'floor_plans', input.planId);
      if (
        input.planId &&
        input.visible &&
        !(
          await q(
            "SELECT 1 FROM apex.floor_plans p JOIN apex.media_assets a ON p.asset_id=a.id WHERE p.id=$1 AND p.visible AND a.visible AND a.kind='floor-plan'",
            [input.planId],
          )
        ).rowCount
      )
        throw new BadRequestException('Choose a public managed floor plan');
      const previous = id
        ? (
            await q(
              'SELECT * FROM apex.visual_floors WHERE id=$1 AND project_id=$2',
              [id, projectId],
            )
          ).rows[0]
        : null;
      if (
        previous &&
        (previous.building_id !== input.buildingId ||
          previous.level !== input.level)
      )
        throw new ConflictException(
          'Floor identity is stable; create a separate floor instead',
        );
      const row = await this.save(q, 'visual_floors', projectId, id, {
        building_id: input.buildingId,
        level: input.level,
        label: input.label,
        plan_id: input.planId,
        visible: input.visible,
      });
      await this.audit(q, actor, 'visual-floor.saved', projectId, row.id);
      return row;
    });
  }
  async panorama(
    p: Principal,
    projectId: string,
    id: string | null,
    input: PanoramaDto,
  ) {
    return this.write(p, 'property:write', projectId, async (q, actor) => {
      const asset = (
        await q(
          "SELECT * FROM apex.media_assets WHERE id=$1 AND project_id=$2 AND kind='panorama'",
          [input.assetId, projectId],
        )
      ).rows[0];
      if (
        !asset ||
        asset.metadata?.projection !== 'equirectangular' ||
        (input.visible && !asset.visible)
      )
        throw new BadRequestException(
          'Choose a validated equirectangular panorama from this project',
        );
      const row = await this.save(q, 'panorama_scenes', projectId, id, {
        asset_id: input.assetId,
        title: input.title,
        description: input.description,
        position: input.position,
        visible: input.visible,
      });
      await this.audit(q, actor, 'panorama.saved', projectId, row.id);
      return row;
    });
  }
  async explorer(slug: string): Promise<PublicExplorerResponse> {
    const project = (
      await this.query(
        "SELECT id,demo FROM apex.developments WHERE slug=$1 AND publication='published'",
        [slug],
      )
    ).rows[0];
    if (!project) throw new NotFoundException('Development not found');
    const id = project.id;
    const [buildings, floors, config, scenes, types] = await Promise.all([
      this.query(
        'SELECT id,name FROM apex.buildings WHERE project_id=$1 AND visible ORDER BY position,name',
        [id],
      ),
      this.query(
        "SELECT f.id,f.building_id AS \"buildingId\",f.level,f.label,CASE WHEN p.visible AND a.visible AND a.kind='floor-plan' THEN json_build_object('id',p.id,'name',p.name,'url','/api/media/'||a.id,'mime',a.mime,'caption',a.caption) ELSE NULL END AS plan FROM apex.visual_floors f JOIN apex.buildings b ON b.id=f.building_id LEFT JOIN apex.floor_plans p ON p.id=f.plan_id LEFT JOIN apex.media_assets a ON a.id=p.asset_id WHERE f.project_id=$1 AND f.visible AND b.visible ORDER BY f.level",
        [id],
      ),
      this.query(
        "SELECT v.mappings,v.description,'/api/media/'||a.id AS url,a.metadata,a.caption FROM apex.visualizations v JOIN apex.media_assets a ON a.id=v.model_asset_id WHERE v.project_id=$1 AND v.visible AND a.visible AND a.kind='model'",
        [id],
      ),
      this.query(
        "SELECT s.id,s.title,s.description,'/api/media/'||a.id AS url,a.caption FROM apex.panorama_scenes s JOIN apex.media_assets a ON a.id=s.asset_id WHERE s.project_id=$1 AND s.visible AND a.visible AND a.kind='panorama' ORDER BY s.position,s.id LIMIT 30",
        [id],
      ),
      this.query(
        'SELECT DISTINCT u.type FROM apex.property_units u LEFT JOIN apex.buildings b ON b.id=u.building_id WHERE u.project_id=$1 AND u.visible AND (u.building_id IS NULL OR b.visible) ORDER BY u.type',
        [id],
      ),
    ]);
    let model = config.rows[0] ?? null;
    if (model) {
      try {
        await this.validateVisualPublication(this.query, id);
      } catch {
        model = null;
      }
    }
    return {
      demo: project.demo,
      buildings: buildings.rows,
      floors: floors.rows,
      model,
      scenes: scenes.rows,
      types: types.rows.map((r) => r.type),
    };
  }
  async explorerUnits(
    slug: string,
    query: VisualUnitsQuery,
  ): Promise<PublicVisualUnitPage> {
    const project = (
      await this.query(
        "SELECT id FROM apex.developments WHERE slug=$1 AND publication='published'",
        [slug],
      )
    ).rows[0];
    if (!project) throw new NotFoundException('Development not found');
    const where = `u.project_id=$1 AND u.visible AND (u.building_id IS NULL OR b.visible) AND ($2::uuid IS NULL OR u.building_id=$2) AND ($3::uuid IS NULL OR EXISTS(SELECT 1 FROM apex.visual_floors f WHERE f.id=$3 AND f.project_id=u.project_id AND f.building_id=u.building_id AND f.level=u.floor AND f.visible)) AND ($4::uuid IS NULL OR u.id=$4) AND ($5::text IS NULL OR u.type=$5)`;
    const values = [
      project.id,
      query.buildingId ?? null,
      query.floorId ?? null,
      query.unitId ?? null,
      query.type ?? null,
    ];
    const [rows, total] = await Promise.all([
      this.query(
        `SELECT u.id,u.identifier,u.type,u.building_id AS "buildingId",u.floor,u.area,u.measurement,u.status,u.price,u.currency,u.description,CASE WHEN p.visible AND a.visible AND a.kind='floor-plan' THEN json_build_object('id',p.id,'name',p.name,'url','/api/media/'||a.id,'mime',a.mime,'caption',a.caption) ELSE NULL END AS plan FROM apex.property_units u LEFT JOIN apex.buildings b ON b.id=u.building_id LEFT JOIN apex.floor_plans p ON p.id=u.floor_plan_id LEFT JOIN apex.media_assets a ON a.id=p.asset_id WHERE ${where} ORDER BY u.identifier,u.id LIMIT $6 OFFSET $7`,
        [...values, query.limit, (query.page - 1) * query.limit],
      ),
      this.query(
        `SELECT count(*)::int AS total FROM apex.property_units u LEFT JOIN apex.buildings b ON b.id=u.building_id WHERE ${where}`,
        values,
      ),
    ]);
    return {
      items: rows.rows,
      total: total.rows[0].total,
      page: query.page,
      limit: query.limit,
    };
  }
  async inventory(query: PropertyQuery) {
    const result = await this.query(
      "SELECT u.id,u.identifier,u.type,u.area,u.measurement,u.status,u.price,u.currency,d.name AS project,d.demo FROM apex.property_units u JOIN apex.developments d ON u.project_id=d.id LEFT JOIN apex.buildings b ON b.id=u.building_id WHERE d.publication='published' AND u.visible AND (u.building_id IS NULL OR b.visible) AND u.identifier ILIKE '%'||$1||'%' ORDER BY d.name,u.identifier LIMIT $2 OFFSET $3",
      [query.search ?? '', query.limit, (query.page - 1) * query.limit],
    );
    return { items: result.rows, page: query.page, limit: query.limit };
  }
}
