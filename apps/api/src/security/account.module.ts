import {
  Body,
  Controller,
  Get,
  Inject,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { IsBoolean, IsString, IsUUID, Length } from 'class-validator';
import {
  AuthModule,
  StaffGuard,
  Permission,
  type StaffRequest,
} from '../auth/auth.module.js';
import { SecurityModule } from './security.module.js';
import { SecurityService } from './security.service.js';
import { PrivacyService } from './privacy.service.js';
import {
  AssistedRequestDto,
  ApprovalDto,
  CodeDto,
  PasswordChangeDto,
  PolicyDto,
  PrivacyRequestDto,
  ProofDto,
  RecoveryAddressDto,
} from './security.dto.js';
class HoldDto extends ProofDto {
  @IsUUID() leadId!: string;
  @IsBoolean() active!: boolean;
  @IsString() @Length(10, 1000) reason!: string;
}
@Controller('admin/security')
@UseGuards(StaffGuard)
export class AccountController {
  constructor(
    @Inject(SecurityService) private readonly security: SecurityService,
    @Inject(PrivacyService) private readonly privacy: PrivacyService,
  ) {}
  @Get() @Permission('admin:access') status(@Req() r: StaffRequest) {
    return this.security.status(r.principal);
  }
  @Post('enroll') @Permission('admin:access') setup(
    @Req() r: StaffRequest,
    @Body() b: ProofDto,
  ) {
    return this.security.beginEnrollment(r.principal, b);
  }
  @Post('confirm') @Permission('admin:access') confirm(
    @Req() r: StaffRequest,
    @Body() b: CodeDto,
  ) {
    return this.security.confirmEnrollment(r.principal, b.code);
  }
  @Post('codes') @Permission('admin:access') codes(
    @Req() r: StaffRequest,
    @Body() b: ProofDto,
  ) {
    return this.security.regenerateCodes(r.principal, b);
  }
  @Post('password') @Permission('admin:access') password(
    @Req() r: StaffRequest,
    @Body() b: PasswordChangeDto,
  ) {
    return this.security.changePassword(r.principal, b, b.newPassword);
  }
  @Post('email') @Permission('admin:access') email(
    @Req() r: StaffRequest,
    @Body() b: RecoveryAddressDto,
  ) {
    return this.security.recoveryAddress(r.principal, b, b.email);
  }
  @Get('privacy') @Permission('crm:configure') list(@Req() r: StaffRequest) {
    return this.privacy.list(r.principal);
  }
  @Post('privacy') @Permission('crm:configure') request(
    @Req() r: StaffRequest,
    @Body() b: PrivacyRequestDto,
  ) {
    return this.privacy.request(r.principal, b, b);
  }
  @Post('privacy/policy') @Permission('crm:configure') policy(
    @Req() r: StaffRequest,
    @Body() b: PolicyDto,
  ) {
    return this.privacy.policy(r.principal, b, b);
  }
  @Post('privacy/holds') @Permission('crm:configure') hold(
    @Req() r: StaffRequest,
    @Body() b: HoldDto,
  ) {
    return this.privacy.hold(r.principal, b, b.leadId, b.active, b.reason);
  }
  @Post('privacy/:id/review') @Permission('crm:configure') review(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: ApprovalDto,
  ) {
    return this.privacy.review(r.principal, b, id, b.approve);
  }
  @Post('privacy/:id/execute') @Permission('crm:configure') async execute(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: ProofDto,
    @Res({ passthrough: true }) s: Response,
  ) {
    s.setHeader(
      'Content-Disposition',
      'attachment; filename="apex-privacy-result.json"',
    );
    return this.privacy.execute(r.principal, b, id);
  }
  @Post('assistance') @Permission('staff:roles') assistance(
    @Req() r: StaffRequest,
    @Body() b: AssistedRequestDto,
  ) {
    return this.security.assistedRequest(
      r.principal,
      b,
      b.targetId,
      b.kind,
      b.verification,
      b.reason,
    );
  }
  @Post('assistance/:id/review') @Permission('staff:roles') assisted(
    @Req() r: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: ApprovalDto,
  ) {
    return this.security.assistedApprove(r.principal, b, id, b.approve);
  }
}
@Module({
  imports: [AuthModule, SecurityModule],
  providers: [PrivacyService],
  controllers: [AccountController],
})
export class AccountModule {}
