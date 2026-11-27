import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
  HttpException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import { RedisService } from '../redis/redis.service.js';
import { SecurityService } from '../security/security.service.js';
import {
  digest,
  hashPassword,
  matchesDigest,
  opaqueToken,
  csrfForToken,
  rolePolicy,
  roles,
  staffLock,
  verifyPassword,
  type StaffRole,
} from './password.js';

export type Principal = {
  id: string;
  username: string;
  displayName: string;
  role: StaffRole;
  permissions: string[];
  sessionId: string;
  csrfHash: string;
  expiresAt: Date;
};
export type StaffView = {
  id: string;
  username: string;
  displayName: string;
  role: StaffRole;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};
const safeColumns =
  'id,username,display_name AS "displayName",role,active,created_at AS "createdAt",updated_at AS "updatedAt"';
const dummyHash = hashPassword(opaqueToken());

@Injectable()
export class AuthService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(SecurityService) readonly security: SecurityService,
  ) {}
  get cookieName() {
    return this.config.get('NODE_ENV') === 'production'
      ? '__Host-apex_staff'
      : 'apex_staff';
  }
  get cookieOptions() {
    return {
      httpOnly: true,
      secure: this.config.get('NODE_ENV') === 'production',
      sameSite: 'strict' as const,
      path: '/',
      maxAge: 8 * 60 * 60 * 1000,
    };
  }
  assertOrigin(origin: string | undefined) {
    const configured = this.config.get<string>('ADMIN_ORIGIN');
    const local = [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://127.0.0.1:3100',
    ];
    const allowed = configured
      ? [configured]
      : this.config.get('NODE_ENV') === 'production'
        ? []
        : local;
    if (!origin || !allowed.includes(origin))
      throw new ForbiddenException('Invalid request origin');
  }
  token(cookie: string | undefined): string | undefined {
    const values = (cookie ?? '')
      .split(';')
      .map((item) => item.trim())
      .filter((item) => item.startsWith(this.cookieName + '='));
    if (values.length !== 1) return undefined;
    const token = values[0].slice(this.cookieName.length + 1);
    return /^[a-f0-9]{64}$/.test(token) ? token : undefined;
  }
  private async audit(
    client: Pick<PoolClient, 'query'>,
    event: string,
    actor: string | null,
    subject: string | null,
    metadata: Record<string, unknown> = {},
  ) {
    await client.query(
      'INSERT INTO apex.security_audit(event,actor_id,subject_id,metadata) VALUES($1,$2,$3,$4)',
      [event, actor, subject, JSON.stringify(metadata)],
    );
  }
  private async permissions(
    client: Pick<PoolClient, 'query'>,
    role: StaffRole,
  ) {
    const result = await client.query(
      'SELECT permission FROM apex.role_permissions WHERE role=$1',
      [role],
    );
    return result.rows
      .map((row) => row.permission as string)
      .filter((permission) => rolePolicy[role]?.includes(permission));
  }
  private async transaction<T>(
    work: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.database.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [staffLock]);
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as { code?: string }).code === '23505')
        throw new ConflictException('Username is unavailable');
      throw error;
    } finally {
      client.release();
    }
  }
  private async actor(
    client: PoolClient,
    principal: Principal,
    permission: string,
  ) {
    // Recheck account, session and permission under the same lock as mutations.
    const result = await client.query(
      'SELECT s.role FROM apex.staff s JOIN apex.staff_sessions x ON x.staff_id=s.id WHERE s.id=$1 AND s.active AND x.id=$2 AND x.expires_at>now() AND x.idle_expires_at>now()',
      [principal.id, principal.sessionId],
    );
    if (!result.rowCount)
      throw new UnauthorizedException('Authentication required');
    const role = result.rows[0].role as StaffRole;
    if (!(await this.permissions(client, role)).includes(permission))
      throw new ForbiddenException('Permission denied');
    return role;
  }
  async authenticate(cookie: string | undefined): Promise<Principal> {
    const token = this.token(cookie);
    if (!token) throw new UnauthorizedException('Authentication required');
    const result = await this.database.pool.query(
      `UPDATE apex.staff_sessions x SET idle_expires_at=LEAST(x.expires_at,now()+interval '30 minutes') FROM apex.staff s WHERE x.staff_id=s.id AND x.token_hash=$1 AND s.active AND x.expires_at>now() AND x.idle_expires_at>now() RETURNING s.id,s.username,s.display_name,s.role,x.id AS session_id,x.csrf_hash,x.expires_at`,
      [digest(token)],
    );
    if (!result.rowCount)
      throw new UnauthorizedException('Authentication required');
    const row = result.rows[0];
    const role = row.role as StaffRole;
    if (
      this.security.required(role) &&
      !(await this.security.row(this.database.pool, row.id)).mfa_secret
    )
      throw new UnauthorizedException('MFA enrollment required');
    const permissions = await this.permissions(this.database.pool, role);
    if (!permissions.includes('admin:access'))
      throw new ForbiddenException('Permission denied');
    return {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      role,
      permissions,
      sessionId: row.session_id,
      csrfHash: row.csrf_hash,
      expiresAt: row.expires_at,
    };
  }
  assertCsrf(
    principal: Principal,
    token: string | undefined,
    origin: string | undefined,
  ) {
    this.assertOrigin(origin);
    if (
      !token ||
      token.length !== 64 ||
      !matchesDigest(token, principal.csrfHash)
    )
      throw new ForbiddenException('Invalid request token');
  }
  private async limit(username: string, ip: string) {
    try {
      await this.redis.ensureConnected();
      const script =
        "local n=redis.call('INCR',KEYS[1]);if n==1 then redis.call('EXPIRE',KEYS[1],300) end;return n";
      const [account, address] = await Promise.all([
        this.redis.client.eval(
          script,
          1,
          'apex:auth:account:' + digest(username),
        ),
        this.redis.client.eval(script, 1, 'apex:auth:address:' + digest(ip)),
      ]);
      if (Number(account) > 8 || Number(address) > 60) {
        await this.audit(this.database.pool, 'login.failed', null, null, {
          reason: 'rate_limit',
          accountHash: digest(username),
        });
        throw new HttpException(
          'Too many login attempts. Try again later.',
          429,
        );
      }
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new ServiceUnavailableException(
        'Authentication temporarily unavailable',
      );
    }
  }
  async login(
    username: string,
    password: string,
    ip: string,
    oldCookie?: string,
  ) {
    const normalized = username.toLowerCase().trim();
    await this.limit(normalized, ip);
    const row = (
      await this.database.pool.query(
        'SELECT id,password_hash,active FROM apex.staff WHERE username=$1',
        [normalized],
      )
    ).rows[0];
    const valid = await verifyPassword(
      password,
      row?.password_hash ?? (await dummyHash),
    );
    if (!row || !valid || !row.active) {
      await this.audit(this.database.pool, 'login.failed', null, null, {
        reason: 'invalid_credentials',
        accountHash: digest(normalized),
      });
      throw new UnauthorizedException('Invalid username or password');
    }
    return this.transaction(async (client) => {
      const current = (
        await client.query(
          'SELECT active,password_hash,role FROM apex.staff WHERE id=$1',
          [row.id],
        )
      ).rows[0];
      if (!current?.active || current.password_hash !== row.password_hash)
        throw new UnauthorizedException('Invalid username or password');
      const previous = this.token(oldCookie);
      if (previous)
        await client.query(
          'DELETE FROM apex.staff_sessions WHERE token_hash=$1',
          [digest(previous)],
        );
      const challenge = await this.security.loginRequirement(
        client,
        row.id,
        current.role,
        current.password_hash,
      );
      if (challenge) return challenge;
      const session = await this.createSession(client, row.id);
      await this.audit(client, 'login.succeeded', row.id, row.id);
      return session;
    });
  }
  private async createSession(
    client: PoolClient,
    id: string,
    expiresAt?: Date,
  ) {
    const token = opaqueToken(),
      csrfToken = csrfForToken(token);
    const result = await client.query(
      `INSERT INTO apex.staff_sessions(staff_id,token_hash,csrf_hash,expires_at,idle_expires_at) VALUES($1,$2,$3,COALESCE($4,now()+interval '8 hours'),LEAST(COALESCE($4,now()+interval '8 hours'),now()+interval '30 minutes')) RETURNING expires_at`,
      [id, digest(token), digest(csrfToken), expiresAt ?? null],
    );
    // Return raw tokens only to the controller for the cookie and CSRF response.
    return { token, csrfToken, expiresAt: result.rows[0].expires_at as Date };
  }
  async completeMfa(token: string, code: string) {
    return this.security.completeLogin(token, code, (c, id) =>
      this.createSession(c, id),
    );
  }
  async rotate(principal: Principal) {
    return this.transaction(async (client) => {
      await this.actor(client, principal, 'admin:access');
      await client.query('DELETE FROM apex.staff_sessions WHERE id=$1', [
        principal.sessionId,
      ]);
      const session = await this.createSession(
        client,
        principal.id,
        principal.expiresAt,
      );
      await this.audit(client, 'session.rotated', principal.id, principal.id);
      return session;
    });
  }
  async logout(principal: Principal) {
    await this.transaction(async (client) => {
      await client.query('DELETE FROM apex.staff_sessions WHERE id=$1', [
        principal.sessionId,
      ]);
      await this.audit(
        client,
        'session.logged_out',
        principal.id,
        principal.id,
      );
    });
    return { ok: true };
  }
  async listStaff() {
    return (
      await this.database.pool.query(
        `SELECT ${safeColumns} FROM apex.staff ORDER BY created_at,id LIMIT 200`,
      )
    ).rows as StaffView[];
  }
  async createStaff(
    principal: Principal,
    input: {
      username: string;
      displayName: string;
      password: string;
      role: StaffRole;
    },
  ) {
    if (!roles.includes(input.role))
      throw new BadRequestException('Invalid role');
    let hash: string;
    try {
      hash = await hashPassword(input.password);
    } catch {
      throw new BadRequestException(
        'Use a unique password of 15 characters or more, at most 72 UTF-8 bytes',
      );
    }
    return this.transaction(async (client) => {
      const actorRole = await this.actor(client, principal, 'staff:create');
      const setting = await client.query(
        "SELECT value FROM apex.security_settings WHERE key='staff_creation_enabled'",
      );
      if (setting.rows[0]?.value === false)
        throw new ForbiddenException(
          'Staff creation is disabled in security settings',
        );
      if (
        actorRole !== 'SUPER_ADMIN' &&
        !['PROJECT_MANAGER', 'SALES_AGENT'].includes(input.role)
      )
        throw new ForbiddenException('Permission denied');
      const result = await client.query(
        `INSERT INTO apex.staff(username,display_name,password_hash,role) VALUES($1,$2,$3,$4) RETURNING ${safeColumns}`,
        [
          input.username.toLowerCase(),
          input.displayName.trim(),
          hash,
          input.role,
        ],
      );
      await this.audit(
        client,
        'staff.created',
        principal.id,
        result.rows[0].id,
        { role: input.role },
      );
      return result.rows[0] as StaffView;
    });
  }
  async updateStaff(
    principal: Principal,
    id: string,
    input: { displayName?: string; role?: StaffRole; active?: boolean },
  ) {
    return this.transaction(async (client) => {
      const actorRole = await this.actor(client, principal, 'staff:update');
      const target = (
        await client.query(
          'SELECT id,role,active FROM apex.staff WHERE id=$1 FOR UPDATE',
          [id],
        )
      ).rows[0];
      if (!target) throw new BadRequestException('Staff member not found');
      if (
        actorRole !== 'SUPER_ADMIN' &&
        (!['PROJECT_MANAGER', 'SALES_AGENT'].includes(target.role) ||
          input.role !== undefined)
      )
        throw new ForbiddenException('Permission denied');
      if (input.role !== undefined) {
        await this.actor(client, principal, 'staff:roles');
        if (!roles.includes(input.role))
          throw new BadRequestException('Invalid role');
      }
      if (input.active !== undefined)
        await this.actor(client, principal, 'staff:disable');
      if (
        target.role === 'SUPER_ADMIN' &&
        target.active &&
        (input.active === false || (input.role && input.role !== 'SUPER_ADMIN'))
      ) {
        const active = await client.query(
          "SELECT count(*)::int AS total FROM apex.staff WHERE active AND role='SUPER_ADMIN'",
        );
        if (active.rows[0].total <= 1)
          throw new ConflictException(
            'The last active Super Admin cannot be disabled or demoted',
          );
      }
      const result = await client.query(
        `UPDATE apex.staff SET display_name=COALESCE($2,display_name),role=COALESCE($3,role),active=COALESCE($4,active),updated_at=now() WHERE id=$1 RETURNING ${safeColumns}`,
        [
          id,
          input.displayName?.trim() ?? null,
          input.role ?? null,
          input.active ?? null,
        ],
      );
      if (input.role !== undefined || input.active !== undefined) {
        await client.query(
          'DELETE FROM apex.staff_sessions WHERE staff_id=$1',
          [id],
        );
        await this.audit(client, 'sessions.revoked', principal.id, id);
      }
      if (input.role !== undefined && input.role !== target.role)
        await this.audit(client, 'staff.role_changed', principal.id, id, {
          from: target.role,
          to: input.role,
        });
      if (input.active !== undefined && input.active !== target.active)
        await this.audit(
          client,
          input.active ? 'staff.enabled' : 'staff.disabled',
          principal.id,
          id,
        );
      if (input.displayName !== undefined)
        await this.audit(client, 'staff.updated', principal.id, id);
      return result.rows[0] as StaffView;
    });
  }
  async revoke(principal: Principal, id: string) {
    return this.transaction(async (client) => {
      const role = await this.actor(client, principal, 'sessions:revoke');
      const target = (
        await client.query('SELECT role FROM apex.staff WHERE id=$1', [id])
      ).rows[0];
      if (!target) throw new BadRequestException('Staff member not found');
      if (
        role !== 'SUPER_ADMIN' &&
        !['PROJECT_MANAGER', 'SALES_AGENT'].includes(target.role)
      )
        throw new ForbiddenException('Permission denied');
      await client.query('DELETE FROM apex.staff_sessions WHERE staff_id=$1', [
        id,
      ]);
      await this.audit(client, 'sessions.revoked', principal.id, id);
      return { ok: true };
    });
  }
  async activity() {
    return (
      await this.database.pool.query(
        'SELECT id,event,actor_id AS "actorId",subject_id AS "subjectId",metadata,created_at AS "createdAt" FROM apex.security_audit ORDER BY created_at DESC LIMIT 100',
      )
    ).rows;
  }
  async settings() {
    const result = await this.database.pool.query(
      "SELECT value FROM apex.security_settings WHERE key='staff_creation_enabled'",
    );
    return {
      staffCreationEnabled: result.rows[0]?.value ?? true,
      sessionAbsoluteHours: 8,
      sessionIdleMinutes: 30,
    };
  }
  async updateSettings(principal: Principal, enabled: boolean) {
    return this.transaction(async (client) => {
      await this.actor(client, principal, 'settings:write');
      await client.query(
        "INSERT INTO apex.security_settings(key,value) VALUES('staff_creation_enabled',$1) ON CONFLICT(key) DO UPDATE SET value=$1,updated_at=now()",
        [enabled],
      );
      await this.audit(client, 'settings.changed', principal.id, null, {
        staffCreationEnabled: enabled,
      });
      return { staffCreationEnabled: enabled };
    });
  }
  async summary(principal: Principal) {
    return {
      staff: {
        id: principal.id,
        username: principal.username,
        displayName: principal.displayName,
        role: principal.role,
      },
      permissions: principal.permissions,
      activeSessions: Number(
        (
          await this.database.pool.query(
            'SELECT count(*)::int AS total FROM apex.staff_sessions WHERE staff_id=$1 AND expires_at>now() AND idle_expires_at>now()',
            [principal.id],
          )
        ).rows[0].total,
      ),
    };
  }
}
