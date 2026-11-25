import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  AuthModule,
  Permission,
  StaffGuard,
  type StaffRequest,
} from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { CrmService } from './crm.service.js';
import {
  ActivityDto,
  AppointmentCreateDto,
  AppointmentStateDto,
  AssignDto,
  BulkLeadDto,
  CrmQuery,
  CrmSettingsDto,
  FollowUpDto,
  LeadCreateDto,
  LeadEditDto,
  LossReasonDto,
  ScheduleDto,
  StageDto,
  TaskStateDto,
  TaskRescheduleDto,
} from './crm.dto.js';
@Controller('admin/crm')
@UseGuards(StaffGuard)
export class CrmController {
  constructor(@Inject(CrmService) private readonly service: CrmService) {}
  private query(r: StaffRequest, q: CrmQuery) {
    const header = r.get('x-crm-search');
    if (header) {
      try {
        if (header.length > 1200) throw new Error();
        const search = decodeURIComponent(header);
        if (search.length > 100) throw new Error();
        q.search = search;
      } catch {
        throw new BadRequestException('Invalid CRM search');
      }
    }
    return q;
  }
  @Get('summary') @Permission('crm:read') summary(
    @Req() r: StaffRequest,
    @Query() q: CrmQuery,
  ) {
    return this.service.report(r.principal, this.query(r, q));
  }
  @Get('options') @Permission('crm:read') options(@Req() r: StaffRequest) {
    return this.service.options(r.principal);
  }
  @Get('leads') @Permission('crm:read') leads(
    @Req() r: StaffRequest,
    @Query() q: CrmQuery,
  ) {
    return this.service.list(r.principal, this.query(r, q));
  }
  @Post('leads') @Permission('crm:write') create(
    @Req() r: StaffRequest,
    @Body() b: LeadCreateDto,
  ) {
    return this.service.create(r.principal, b);
  }
  @Post('leads/bulk') @Permission('crm:write') bulk(
    @Req() r: StaffRequest,
    @Body() b: BulkLeadDto,
  ) {
    return this.service.bulk(r.principal, b);
  }
  @Get('leads/:id') @Permission('crm:read') lead(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(r.principal, id);
  }
  @Patch('leads/:id') @Permission('crm:write') edit(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: LeadEditDto,
  ) {
    return this.service.edit(r.principal, id, b);
  }
  @Post('leads/:id/stage') @Permission('crm:write') stage(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: StageDto,
  ) {
    return this.service.changeStage(r.principal, id, b);
  }
  @Post('leads/:id/assignment') @Permission('crm:assign') assign(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: AssignDto,
  ) {
    return this.service.assign(r.principal, id, b);
  }
  @Post('leads/:id/activities') @Permission('crm:write') activity(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: ActivityDto,
  ) {
    return this.service.addActivity(r.principal, id, b);
  }
  @Post('leads/:id/followups') @Permission('crm:write') task(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: FollowUpDto,
  ) {
    return this.service.addTask(r.principal, id, b);
  }
  @Get('activities') @Permission('crm:read') activities(
    @Req() r: StaffRequest,
    @Query() q: CrmQuery,
  ) {
    return this.service.activities(r.principal, this.query(r, q));
  }
  @Get('followups') @Permission('crm:read') tasks(
    @Req() r: StaffRequest,
    @Query() q: CrmQuery,
  ) {
    return this.service.tasks(r.principal, this.query(r, q));
  }
  @Post('followups/:id/reschedule') @Permission('crm:write') rescheduleTask(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: TaskRescheduleDto,
  ) {
    return this.service.rescheduleTask(r.principal, id, b);
  }
  @Post('followups/:id/state') @Permission('crm:write') taskState(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: TaskStateDto,
  ) {
    return this.service.finishTask(r.principal, id, b);
  }
  @Get('appointments') @Permission('crm:read') appointments(
    @Req() r: StaffRequest,
    @Query() q: CrmQuery,
  ) {
    return this.service.appointments(r.principal, this.query(r, q));
  }
  @Post('appointments') @Permission('crm:appointments') requestVisit(
    @Req() r: StaffRequest,
    @Body() b: AppointmentCreateDto,
  ) {
    return this.service.createAppointment(r.principal, b.leadId, b.notes);
  }
  @Post('appointments/:id/schedule') @Permission('crm:appointments') schedule(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: ScheduleDto,
  ) {
    return this.service.schedule(r.principal, id, b);
  }
  @Post('appointments/:id/state')
  @Permission('crm:appointments')
  appointmentState(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: AppointmentStateDto,
  ) {
    return this.service.appointmentState(r.principal, id, b);
  }
  @Get('reports') @Permission('crm:reports') reports(
    @Req() r: StaffRequest,
    @Query() q: CrmQuery,
  ) {
    return this.service.report(r.principal, this.query(r, q));
  }
  @Patch('settings') @Permission('crm:configure') settings(
    @Req() r: StaffRequest,
    @Body() b: CrmSettingsDto,
  ) {
    return this.service.settings(r.principal, b);
  }
  @Post('loss-reasons') @Permission('crm:configure') reason(
    @Req() r: StaffRequest,
    @Body() b: LossReasonDto,
  ) {
    return this.service.lossReason(r.principal, null, b);
  }
  @Patch('loss-reasons/:id') @Permission('crm:configure') editReason(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: LossReasonDto,
  ) {
    return this.service.lossReason(r.principal, id, b);
  }
  @Get('notifications') @Permission('crm:read') notices(
    @Req() r: StaffRequest,
  ) {
    return this.service.notifications(r.principal);
  }
  @Post('notifications/:id/read') @Permission('crm:read') read(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.readNotice(r.principal, id);
  }
}
@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [CrmController],
  providers: [CrmService],
})
export class CrmModule {}
