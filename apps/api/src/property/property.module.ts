import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Inject,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  AuthModule,
  Permission,
  StaffGuard,
  type StaffRequest,
} from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { PropertyService } from './property.service.js';
import { ASSET_STORAGE, LocalAssetStorage } from './storage.js';
import { ASSET_INSPECTOR, UnconfiguredAssetInspector } from './inspection.js';
import {
  PanoramaDto,
  VisualizationDto,
  VisualFloorDto,
  VisualUnitsQuery,
} from './visual.dto.js';
import {
  AmenityDto,
  AssignmentDto,
  BuildingDto,
  BulkUnitDto,
  MediaMetaDto,
  PlanDto,
  ProgressDto,
  ProjectDto,
  PropertyQuery,
  PublicationDto,
  UnitDto,
  UploadDto,
} from './property.dto.js';

function deliver(response: Response, file: { bytes: Buffer; mime: string }) {
  response.set({
    'Content-Type': file.mime,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "sandbox; default-src 'none'",
  });
  if (file.mime === 'application/pdf')
    response.setHeader(
      'Content-Disposition',
      'attachment; filename="apex-document.pdf"',
    );
  response.send(file.bytes);
}
@Controller('admin/projects')
@UseGuards(StaffGuard)
export class PropertyController {
  constructor(
    @Inject(PropertyService) private readonly service: PropertyService,
  ) {}
  @Get(':projectId/visualization') @Permission('property:read') visual(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
  ) {
    return this.service.visualAdmin(r.principal, p);
  }
  @Post(':projectId/visualization') @Permission('property:write') saveVisual(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Body() b: VisualizationDto,
  ) {
    return this.service.visualSave(r.principal, p, b);
  }
  @Post(':projectId/visual-floors') @Permission('property:write') addFloor(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Body() b: VisualFloorDto,
  ) {
    return this.service.visualFloor(r.principal, p, null, b);
  }
  @Patch(':projectId/visual-floors/:id')
  @Permission('property:write')
  editFloor(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: VisualFloorDto,
  ) {
    return this.service.visualFloor(r.principal, p, id, b);
  }
  @Post(':projectId/panoramas') @Permission('property:write') addPanorama(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Body() b: PanoramaDto,
  ) {
    return this.service.panorama(r.principal, p, null, b);
  }
  @Patch(':projectId/panoramas/:id') @Permission('property:write') editPanorama(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: PanoramaDto,
  ) {
    return this.service.panorama(r.principal, p, id, b);
  }
  @Get() @Permission('property:read') list(
    @Req() r: StaffRequest,
    @Query() q: PropertyQuery,
  ) {
    return this.service.list(r.principal, q);
  }
  @Post() @Permission('property:publish') create(
    @Req() r: StaffRequest,
    @Body() b: ProjectDto,
  ) {
    return this.service.project(r.principal, null, b);
  }
  @Get(':projectId') @Permission('property:read') detail(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
  ) {
    return this.service.detail(r.principal, p);
  }
  @Patch(':projectId') @Permission('property:write') update(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Body() b: ProjectDto,
  ) {
    return this.service.project(r.principal, p, b);
  }
  @Post(':projectId/publication') @Permission('property:publish') publish(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Body() b: PublicationDto,
  ) {
    return this.service.publish(r.principal, p, b.publication);
  }
  @Post(':projectId/assignments') @Permission('property:assign') assign(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Body() b: AssignmentDto,
  ) {
    return this.service.assign(r.principal, p, b.staffId, b.assigned);
  }
  @Post(':projectId/buildings') @Permission('property:write') building(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Body() b: BuildingDto,
  ) {
    return this.service.building(r.principal, p, null, b);
  }
  @Patch(':projectId/buildings/:id') @Permission('property:write') editBuilding(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: BuildingDto,
  ) {
    return this.service.building(r.principal, p, id, b);
  }
  @Get(':projectId/units') @Permission('property:read') units(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Query() q: PropertyQuery,
  ) {
    return this.service.units(r.principal, p, q);
  }
  @Post(':projectId/units') @Permission('property:write') unit(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Body() b: UnitDto,
  ) {
    return this.service.unit(r.principal, p, null, b);
  }
  @Patch(':projectId/units/:id') @Permission('property:write') editUnit(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: UnitDto,
  ) {
    return this.service.unit(r.principal, p, id, b);
  }
  @Post(':projectId/units/bulk') @Permission('property:write') bulk(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Body() b: BulkUnitDto,
  ) {
    return this.service.bulk(r.principal, p, b);
  }
  @Post(':projectId/amenities') @Permission('property:write') amenity(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Body() b: AmenityDto,
  ) {
    return this.service.amenity(r.principal, p, null, b.name);
  }
  @Patch(':projectId/amenities/:id') @Permission('property:write') editAmenity(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: AmenityDto,
  ) {
    return this.service.amenity(r.principal, p, id, b.name);
  }
  @Post(':projectId/plans') @Permission('property:write') plan(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Body() b: PlanDto,
  ) {
    return this.service.plan(r.principal, p, null, b);
  }
  @Patch(':projectId/plans/:id') @Permission('property:write') editPlan(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: PlanDto,
  ) {
    return this.service.plan(r.principal, p, id, b);
  }
  @Post(':projectId/media/upload') @Permission('property:write') upload(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Body() b: UploadDto,
  ) {
    return this.service.upload(r.principal, p, b);
  }
  @Patch(':projectId/media/:id') @Permission('property:write') media(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: MediaMetaDto,
  ) {
    return this.service.media(r.principal, p, id, b);
  }
  @Get(':projectId/media/:id/file') @Permission('property:read') async file(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() response: Response,
  ) {
    deliver(response, await this.service.file(id, r.principal, p));
  }
  @Post(':projectId/progress') @Permission('property:write') progress(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Body() b: ProgressDto,
  ) {
    return this.service.progress(r.principal, p, null, b);
  }
  @Patch(':projectId/progress/:id') @Permission('property:write') editProgress(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: ProgressDto,
  ) {
    return this.service.progress(r.principal, p, id, b);
  }
  @Get(':projectId/progress/:id/history') @Permission('property:read') history(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.history(r.principal, p, id);
  }
  @Delete(':projectId/:kind/:id') @Permission('property:write') remove(
    @Req() r: StaffRequest,
    @Param('projectId', ParseUUIDPipe) p: string,
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(r.principal, p, kind, id);
  }
}
@Controller('projects')
export class PublicExplorerController {
  constructor(
    @Inject(PropertyService) private readonly service: PropertyService,
  ) {}
  @Get(':slug/explorer') @Header('Cache-Control', 'no-store') explorer(
    @Param('slug') slug: string,
  ) {
    return this.service.explorer(slug);
  }
  @Get(':slug/explorer/units') @Header('Cache-Control', 'no-store') units(
    @Param('slug') slug: string,
    @Query() query: VisualUnitsQuery,
  ) {
    return this.service.explorerUnits(slug, query);
  }
}
@Controller('admin/inventory')
@UseGuards(StaffGuard)
export class SalesInventoryController {
  constructor(
    @Inject(PropertyService) private readonly service: PropertyService,
  ) {}
  @Get() @Permission('inventory:read') list(@Query() q: PropertyQuery) {
    return this.service.inventory(q);
  }
}
@Controller('media')
export class PublicMediaController {
  constructor(
    @Inject(PropertyService) private readonly service: PropertyService,
  ) {}
  @Get(':id') async file(
    @Param('id', ParseUUIDPipe) id: string,
    @Res() response: Response,
  ) {
    deliver(response, await this.service.file(id));
  }
}
@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [
    PropertyController,
    PublicMediaController,
    SalesInventoryController,
    PublicExplorerController,
  ],
  providers: [
    PropertyService,
    { provide: ASSET_STORAGE, useClass: LocalAssetStorage },
    { provide: ASSET_INSPECTOR, useClass: UnconfiguredAssetInspector },
  ],
})
export class PropertyModule {}
