import {
  Module,
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  Inject,
  NotFoundException,
  BadRequestException,
  UseGuards,
  Injectable,
  ConflictException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ThrottlerModule, ThrottlerGuard, Throttle } from '@nestjs/throttler';
import {
  IsString,
  IsEmail,
  IsUUID,
  IsOptional,
  IsIn,
  MaxLength,
  MinLength,
  Equals,
  IsDateString,
  Max,
  Min,
  IsInt,
} from 'class-validator';
import { Type } from 'class-transformer';
import { createHash } from 'node:crypto';
import { DatabaseModule } from '../database/database.module.js';
import { DatabaseService } from '../database/database.service.js';

export class ListingQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
  @IsOptional()
  @IsIn(['Residential', 'Commercial', 'Mixed-use', 'Construction'])
  category?: string;
  @IsOptional()
  @IsIn(['Concept', 'Planning', 'Construction', 'Completed'])
  status?: string;
  @IsOptional() @IsString() @MaxLength(80) type?: string;
}
export class InquiryDto {
  @IsUUID() requestKey!: string;
  @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @IsEmail() @MaxLength(254) email!: string;
  @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @IsString() @MinLength(1) @MaxLength(160) interest!: string;
  @IsOptional() @IsString() @MaxLength(2000) message = '';
  @IsOptional() @IsString() @MaxLength(100) projectSlug?: string;
  @IsOptional() @IsUUID() unitId?: string;
  @Equals(true) consent!: boolean;
  @IsOptional() @Equals('') website?: string;
}
export class AppointmentDto extends InquiryDto {
  @IsDateString({ strict: true }) visitDate!: string;
}

@Injectable()
export class PortfolioService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}
  private presentation(row: Record<string, unknown>) {
    const c = row.content as Record<string, unknown>;
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      category: row.category,
      status: row.status,
      demo: row.demo,
      type: c.type,
      district: c.district,
      tagline: c.tagline,
      description: c.description,
      image: c.image,
      gallery: c.gallery ?? [],
      facts: c.facts ?? [],
      amenities: c.amenities ?? [],
      progress: c.progress ?? null,
      phase: c.phase ?? 'No published progress update',
    };
  }
  async list(query: ListingQuery) {
    const result = await this.database.pool.query(
      `SELECT id,slug,name,category,status,demo,content FROM apex.developments WHERE publication='published' AND ($1::text IS NULL OR category=$1) AND ($2::text IS NULL OR status=$2) ORDER BY slug LIMIT $3 OFFSET $4`,
      [
        query.category ?? null,
        query.status ?? null,
        query.limit,
        (query.page - 1) * query.limit,
      ],
    );
    const total = await this.database.pool.query(
      `SELECT count(*)::int AS count FROM apex.developments WHERE publication='published' AND ($1::text IS NULL OR category=$1) AND ($2::text IS NULL OR status=$2)`,
      [query.category ?? null, query.status ?? null],
    );
    return {
      items: result.rows.map((row) => this.presentation(row)),
      total: total.rows[0].count,
      page: query.page,
      limit: query.limit,
    };
  }
  async detail(slug: string) {
    const result = await this.database.pool.query(
      "SELECT * FROM apex.developments WHERE slug=$1 AND publication='published'",
      [slug],
    );
    if (!result.rowCount) throw new NotFoundException('Development not found');
    const row = result.rows[0];
    const [media, amenities, buildings, plans, assets, progress] =
      await Promise.all([
        this.database.pool.query(
          'SELECT src,alt,caption FROM apex.project_media WHERE project_id=$1 ORDER BY position',
          [row.id],
        ),
        this.database.pool.query(
          'SELECT name FROM apex.project_amenities WHERE project_id=$1 ORDER BY name',
          [row.id],
        ),
        this.database.pool.query(
          'SELECT id,name,type,designation,floors,status FROM apex.buildings WHERE project_id=$1 AND visible ORDER BY position,name',
          [row.id],
        ),
        this.database.pool.query(
          'SELECT p.id,p.name,p.url FROM apex.floor_plans p LEFT JOIN apex.media_assets a ON a.id=p.asset_id WHERE p.project_id=$1 AND p.visible AND (p.asset_id IS NULL OR a.visible)',
          [row.id],
        ),
        this.database.pool.query(
          "SELECT '/api/media/'||id AS src,alt,caption FROM apex.media_assets WHERE project_id=$1 AND visible AND kind='gallery' AND mime LIKE 'image/%' ORDER BY position,created_at",
          [row.id],
        ),
        this.database.pool.query(
          "SELECT c.id,c.title,c.description,c.date,c.percent,c.status,CASE WHEN a.visible THEN '/api/media/'||a.id ELSE NULL END AS photo FROM apex.construction_updates c LEFT JOIN apex.media_assets a ON a.id=c.asset_id WHERE c.project_id=$1 AND c.visible ORDER BY c.date DESC,c.created_at DESC",
          [row.id],
        ),
      ]);
    return {
      ...this.presentation(row),
      gallery: assets.rows.length
        ? assets.rows
        : row.content.hideReferenceGallery
          ? []
          : media.rows,
      amenities: amenities.rows.map((item) => item.name),
      buildings: buildings.rows,
      floorPlans: plans.rows,
      progressUpdates: progress.rows,
      ...(progress.rows.length
        ? { progress: progress.rows[0].percent, phase: progress.rows[0].title }
        : {}),
    };
  }
  async units(slug: string, query: ListingQuery) {
    const project = await this.detail(slug);
    const result = await this.database.pool.query(
      `SELECT u.id,u.identifier,u.type,u.floor,u.area,u.measurement,u.status,u.price,u.currency,u.bedrooms,u.description,u.amenities,u.specifications,CASE WHEN p.visible AND (p.asset_id IS NULL OR a.visible) THEN p.url ELSE NULL END AS "floorPlanUrl" FROM apex.property_units u LEFT JOIN apex.floor_plans p ON p.id=u.floor_plan_id LEFT JOIN apex.media_assets a ON a.id=p.asset_id LEFT JOIN apex.buildings b ON b.id=u.building_id WHERE u.project_id=$1 AND u.visible AND (u.building_id IS NULL OR b.visible) AND ($2::text IS NULL OR u.type=$2) ORDER BY u.identifier LIMIT $3 OFFSET $4`,
      [
        project.id,
        query.type ?? null,
        query.limit,
        (query.page - 1) * query.limit,
      ],
    );
    return {
      items: result.rows,
      page: query.page,
      limit: query.limit,
      demo: project.demo,
    };
  }
  async submit(
    kind: 'inquiry' | 'appointment',
    dto: InquiryDto | AppointmentDto,
  ) {
    try {
      if (!dto.name.trim() || dto.website)
        throw new BadRequestException('Invalid submission');
      if (kind === 'appointment') {
        const date = (dto as AppointmentDto).visitDate;
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          date <= new Date().toISOString().slice(0, 10)
        )
          throw new BadRequestException('Choose a future visit date');
      }
      const project = dto.projectSlug
        ? await this.detail(dto.projectSlug)
        : null;
      if (dto.unitId) {
        const unit = await this.database.pool.query(
          'SELECT u.project_id FROM apex.property_units u LEFT JOIN apex.buildings b ON b.id=u.building_id WHERE u.id=$1 AND u.visible AND (u.building_id IS NULL OR b.visible)',
          [dto.unitId],
        );
        if (
          !unit.rowCount ||
          !project ||
          unit.rows[0].project_id !== project.id
        )
          throw new BadRequestException('Unit does not belong to this project');
      }
      const values = [
        dto.requestKey,
        kind,
        project?.id ?? null,
        dto.unitId ?? null,
        dto.name.trim(),
        dto.email.toLowerCase(),
        dto.interest,
        dto.message ?? '',
        kind === 'appointment' ? (dto as AppointmentDto).visitDate : null,
        true,
        dto.phone?.trim() || null,
      ];
      const result = await this.database.pool.query(
        `INSERT INTO apex.customer_submissions(request_key,kind,project_id,unit_id,name,email,interest,message,visit_date,consent,phone) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(request_key) DO NOTHING RETURNING id`,
        values,
      );
      if (result.rowCount)
        return { reference: result.rows[0].id, status: 'received' };
      const previous = await this.database.pool.query(
        'SELECT * FROM apex.customer_submissions WHERE request_key=$1',
        [dto.requestKey],
      );
      const row = previous.rows[0];
      const original = row.original_submission ?? row;
      const prior = [
        row.request_key,
        original.kind,
        original.project_id,
        original.unit_id,
        original.name,
        original.email,
        original.interest,
        original.message,
        original.visit_date,
        original.consent,
        original.phone || null,
      ];
      const hash = (value: unknown) =>
        createHash('sha256').update(JSON.stringify(value)).digest('hex');
      if (hash(prior) !== hash(values))
        throw new ConflictException(
          'Request key already used; start a new request',
        );
      return { reference: row.id, status: 'received' };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new ServiceUnavailableException(
        'Submission temporarily unavailable. Please retry.',
      );
    }
  }
}

@Controller('projects')
export class ProjectsController {
  constructor(
    @Inject(PortfolioService) private readonly service: PortfolioService,
  ) {}
  @Get() list(@Query() query: ListingQuery) {
    return this.service.list(query);
  }
  @Get(':slug') detail(@Param('slug') slug: string) {
    return this.service.detail(slug);
  }
  @Get(':slug/units') units(
    @Param('slug') slug: string,
    @Query() query: ListingQuery,
  ) {
    return this.service.units(slug, query);
  }
}
@Controller()
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: 30, ttl: 60000 } })
export class SubmissionsController {
  constructor(
    @Inject(PortfolioService) private readonly service: PortfolioService,
  ) {}
  @Post('inquiries') inquiry(@Body() dto: InquiryDto) {
    return this.service.submit('inquiry', dto);
  }
  @Post('appointments') appointment(@Body() dto: AppointmentDto) {
    return this.service.submit('appointment', dto);
  }
}
@Module({
  imports: [
    DatabaseModule,
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 30 }]),
  ],
  controllers: [ProjectsController, SubmissionsController],
  providers: [PortfolioService],
})
export class PortfolioModule {}
