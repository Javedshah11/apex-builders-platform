import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  Inject,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import {
  Equals,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import type { Request, Response } from 'express';
import { ForbiddenException } from '@nestjs/common';
import { AuthService, type Principal } from './auth.service.js';
import { csrfForToken, roles, type StaffRole } from './password.js';
import { DatabaseModule } from '../database/database.module.js';
import { RedisModule } from '../redis/redis.module.js';
import { SecurityModule } from '../security/security.module.js';
import {
  CodeDto,
  ProofDto,
  RecoveryRequestDto,
  RecoveryUseDto,
} from '../security/security.dto.js';
import { digest, matchesDigest } from './password.js';

export class LoginDto {
  @IsString()
  @Length(3, 64)
  @Matches(/^[a-zA-Z][a-zA-Z0-9_.-]*$/)
  username!: string;
  @IsString() @MinLength(1) @MaxLength(200) password!: string;
}
export class CreateStaffDto {
  @IsString()
  @Length(3, 64)
  @Matches(/^[a-zA-Z][a-zA-Z0-9_.-]*$/)
  username!: string;
  @IsString() @Length(2, 100) @Matches(/\S/) displayName!: string;
  @IsString() @Length(15, 72) password!: string;
  @IsIn(roles) role!: StaffRole;
}
export class UpdateStaffDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @Length(2, 100)
  @Matches(/\S/)
  displayName?: string;
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(roles)
  role?: StaffRole;
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  active?: boolean;
}
export class SettingsDto {
  @IsBoolean() staffCreationEnabled!: boolean;
}
export class EmptyDto {
  @IsOptional() @Equals(undefined) unused?: never;
}
export type StaffRequest = Request & { principal: Principal };
export const Permission = (permission: string) =>
  SetMetadata('apex:permission', permission);
@Injectable()
export class StaffGuard implements CanActivate {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}
  async canActivate(context: ExecutionContext) {
    context
      .switchToHttp()
      .getResponse<Response>()
      .setHeader('Cache-Control', 'no-store');
    const req = context.switchToHttp().getRequest<StaffRequest>();
    const principal = await this.auth.authenticate(req.headers.cookie);
    const permission = this.reflector.get<string>(
      'apex:permission',
      context.getHandler(),
    );
    if (!permission || !principal.permissions.includes(permission))
      throw new ForbiddenException('Permission denied');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method))
      this.auth.assertCsrf(
        principal,
        req.get('x-csrf-token'),
        req.get('origin'),
      );
    req.principal = principal;
    return true;
  }
}
@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}
  @Post('login')
  async login(
    @Body() body: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'no-store');
    this.auth.assertOrigin(request.get('origin'));
    const result = await this.auth.login(
      body.username,
      body.password,
      request.ip ?? 'unknown',
      request.headers.cookie,
    );
    if ('challengeToken' in result) {
      response.clearCookie(this.auth.cookieName, {
        ...this.auth.cookieOptions,
        maxAge: undefined,
      });
      response.cookie(this.challengeName, result.challengeToken, {
        ...this.auth.cookieOptions,
        maxAge: 300000,
      });
      return {
        mfaRequired: true,
        enrollmentRequired: result.enrollmentRequired,
        csrfToken: result.csrfToken,
      };
    }
    response.cookie(
      this.auth.cookieName,
      result.token,
      this.auth.cookieOptions,
    );
    return { csrfToken: result.csrfToken, expiresAt: result.expiresAt };
  }
  private get challengeName() {
    return this.auth.cookieName.startsWith('__Host-')
      ? '__Host-apex_challenge'
      : 'apex_challenge';
  }
  private challenge(request: Request) {
    this.auth.assertOrigin(request.get('origin'));
    const values = (request.headers.cookie ?? '')
      .split(';')
      .map((x) => x.trim())
      .filter((x) => x.startsWith(this.challengeName + '='));
    const token =
      values.length === 1 ? values[0].slice(this.challengeName.length + 1) : '';
    if (
      !/^[a-f0-9]{64}$/.test(token) ||
      !matchesDigest(
        request.get('x-csrf-token') ?? '',
        digest(csrfForToken(token)),
      )
    )
      throw new ForbiddenException('Invalid challenge request');
    return token;
  }
  @Post('mfa/verify') async mfa(
    @Body() b: CodeDto,
    @Req() r: Request,
    @Res({ passthrough: true }) s: Response,
  ) {
    s.setHeader('Cache-Control', 'no-store');
    const result = await this.auth.completeMfa(this.challenge(r), b.code);
    s.cookie(this.auth.cookieName, result.token, this.auth.cookieOptions);
    s.clearCookie(this.challengeName, {
      ...this.auth.cookieOptions,
      maxAge: undefined,
    });
    return { csrfToken: result.csrfToken, expiresAt: result.expiresAt };
  }
  @Post('mfa/setup') async setup(
    @Body() b: ProofDto,
    @Req() r: Request,
    @Res({ passthrough: true }) s: Response,
  ) {
    s.setHeader('Cache-Control', 'no-store');
    return this.auth.security.challengeSetup(this.challenge(r), b);
  }
  @Post('mfa/confirm') async confirm(
    @Body() b: CodeDto,
    @Req() r: Request,
    @Res({ passthrough: true }) s: Response,
  ) {
    s.setHeader('Cache-Control', 'no-store');
    const result = await this.auth.security.challengeConfirm(
      this.challenge(r),
      b.code,
    );
    s.clearCookie(this.challengeName, {
      ...this.auth.cookieOptions,
      maxAge: undefined,
    });
    return result;
  }
  @Post('recovery/request') async recover(
    @Body() b: RecoveryRequestDto,
    @Req() r: Request,
    @Res({ passthrough: true }) s: Response,
  ) {
    s.setHeader('Cache-Control', 'no-store');
    this.auth.assertOrigin(r.get('origin'));
    return this.auth.security.requestRecovery(b.username, r.ip ?? 'unknown');
  }
  @Post('recovery/complete') async finishRecovery(
    @Body() b: RecoveryUseDto,
    @Req() r: Request,
    @Res({ passthrough: true }) s: Response,
  ) {
    s.setHeader('Cache-Control', 'no-store');
    this.auth.assertOrigin(r.get('origin'));
    return this.auth.security.useRecovery(
      b.token,
      b.purpose,
      b.newPassword,
      b.code,
    );
  }
  @Get('session')
  @UseGuards(StaffGuard)
  @Permission('admin:access')
  async session(
    @Req() request: StaffRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'no-store');
    return {
      ...(await this.auth.summary(request.principal)),
      csrfToken: csrfForToken(this.auth.token(request.headers.cookie)!),
      expiresAt: request.principal.expiresAt,
    };
  }
  @Post('logout')
  @UseGuards(StaffGuard)
  @Permission('admin:access')
  async logout(
    @Body() _body: EmptyDto,
    @Req() request: StaffRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.logout(request.principal);
    response.clearCookie(this.auth.cookieName, {
      ...this.auth.cookieOptions,
      maxAge: undefined,
    });
    response.setHeader('Cache-Control', 'no-store');
    return result;
  }
  @Post('rotate')
  @UseGuards(StaffGuard)
  @Permission('admin:access')
  async rotate(
    @Body() _body: EmptyDto,
    @Req() request: StaffRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.rotate(request.principal);
    response.cookie(this.auth.cookieName, result.token, {
      ...this.auth.cookieOptions,
      maxAge: Math.max(0, result.expiresAt.getTime() - Date.now()),
    });
    response.setHeader('Cache-Control', 'no-store');
    return { csrfToken: result.csrfToken, expiresAt: result.expiresAt };
  }
}
@Controller('admin')
@UseGuards(StaffGuard)
export class AdminController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}
  @Get('summary') @Permission('admin:access') summary(
    @Req() request: StaffRequest,
  ) {
    return this.auth.summary(request.principal);
  }
  @Get('staff') @Permission('staff:read') staff() {
    return this.auth.listStaff();
  }
  @Post('staff') @Permission('staff:create') create(
    @Req() request: StaffRequest,
    @Body() body: CreateStaffDto,
  ) {
    return this.auth.createStaff(request.principal, body);
  }
  @Patch('staff/:id') @Permission('staff:update') update(
    @Req() request: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateStaffDto,
  ) {
    return this.auth.updateStaff(request.principal, id, body);
  }
  @Post('staff/:id/revoke') @Permission('sessions:revoke') revoke(
    @Req() request: StaffRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() _body: EmptyDto,
  ) {
    return this.auth.revoke(request.principal, id);
  }
  @Get('audit') @Permission('audit:read') activity() {
    return this.auth.activity();
  }
  @Get('settings') @Permission('settings:read') settings() {
    return this.auth.settings();
  }
  @Patch('settings') @Permission('settings:write') updateSettings(
    @Req() request: StaffRequest,
    @Body() body: SettingsDto,
  ) {
    return this.auth.updateSettings(
      request.principal,
      body.staffCreationEnabled,
    );
  }
}
@Module({
  imports: [ConfigModule, DatabaseModule, RedisModule, SecurityModule],
  controllers: [AuthController, AdminController],
  providers: [AuthService, StaffGuard],
  exports: [AuthService, StaffGuard],
})
export class AuthModule {}
