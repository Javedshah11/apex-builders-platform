import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import type { Principal } from '../auth/auth.service.js';
import {
  csrfForToken,
  hashPassword,
  opaqueToken,
  staffLock,
  verifyPassword,
} from '../auth/password.js';
import {
  checkTotp,
  generateSecret,
  generateURI,
  recoveryCodes,
  safeHashMatch,
  seal,
  tokenHash,
  unseal,
} from './crypto.js';
import { RateService } from './rate.js';
import { MAIL_TRANSPORT, type MailTransport } from './transport.js';

export type Proof = { password: string; code?: string };
type SecurityRow = {
  mfa_secret: string | null;
  pending_secret: string | null;
  pending_expires: Date | null;
  last_step: number | null;
  recovery_hashes: string[];
  email: string | null;
  email_verified: boolean;
};
@Injectable()
export class SecurityService {
  constructor(
    @Inject(DatabaseService) readonly database: DatabaseService,
    @Inject(ConfigService) readonly config: ConfigService,
    @Inject(RateService) readonly rate: RateService,
    @Inject(MAIL_TRANSPORT) readonly mail: MailTransport,
  ) {}
  private key() {
    const key = this.config.get<string>('APEX_SECURITY_KEY') ?? '';
    if (!/^[a-f0-9]{64}$/i.test(key))
      throw new ServiceUnavailableException(
        'Account security is not configured',
      );
    return key;
  }
  required(role: string) {
    return (
      this.config.get('NODE_ENV') === 'production' &&
      ['SUPER_ADMIN', 'ADMIN'].includes(role)
    );
  }
  async tx<T>(work: (c: PoolClient) => Promise<T>): Promise<T> {
    const c = await this.database.pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT pg_advisory_xact_lock($1)', [staffLock]);
      const result = await work(c);
      await c.query('COMMIT');
      return result;
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }
  async audit(
    c: Pick<PoolClient, 'query'>,
    event: string,
    actor: string | null,
    subject: string | null,
    metadata: Record<string, unknown> = {},
  ) {
    await c.query(
      'INSERT INTO apex.security_audit(event,actor_id,subject_id,metadata) VALUES($1,$2,$3,$4)',
      [event, actor, subject, JSON.stringify(metadata)],
    );
  }
  async row(c: Pick<PoolClient, 'query'>, id: string) {
    await c.query(
      'INSERT INTO apex.staff_security(staff_id) VALUES($1) ON CONFLICT DO NOTHING',
      [id],
    );
    return (
      await c.query('SELECT * FROM apex.staff_security WHERE staff_id=$1', [id])
    ).rows[0] as SecurityRow;
  }
  async factor(c: PoolClient, id: string, code: string | undefined) {
    const row = await this.row(c, id);
    if (!row.mfa_secret) return false;
    if (!code)
      throw new UnauthorizedException(
        'A current authenticator or unused recovery code is required',
      );
    if (/^\d{6}$/.test(code)) {
      const result = await checkTotp(
        unseal(row.mfa_secret, this.key(), id + ':totp'),
        code,
        row.last_step,
      );
      if (result.valid && 'timeStep' in result) {
        await c.query(
          'UPDATE apex.staff_security SET last_step=$2 WHERE staff_id=$1',
          [id, result.timeStep],
        );
        return true;
      }
    } else {
      const hashes = row.recovery_hashes ?? [],
        index = hashes.findIndex((h) => safeHashMatch(code, h));
      if (index >= 0) {
        hashes.splice(index, 1);
        await c.query(
          'UPDATE apex.staff_security SET recovery_hashes=$2 WHERE staff_id=$1',
          [id, JSON.stringify(hashes)],
        );
        await this.audit(c, 'mfa.recovery_code_used', id, id);
        return true;
      }
    }
    throw new UnauthorizedException('Invalid or previously used security code');
  }
  async verifyProof(
    c: PoolClient,
    p: Principal,
    proof: Proof,
    requireMfa = false,
  ) {
    const actor = (
      await c.query(
        'SELECT s.* FROM apex.staff s JOIN apex.staff_sessions x ON s.id=x.staff_id WHERE s.id=$1 AND s.active AND x.id=$2 AND x.expires_at>now() AND x.idle_expires_at>now()',
        [p.id, p.sessionId],
      )
    ).rows[0];
    if (!actor || !(await verifyPassword(proof.password, actor.password_hash)))
      throw new UnauthorizedException('Identity verification failed');
    const verified = await this.factor(c, p.id, proof.code);
    if (requireMfa && !verified)
      throw new ForbiddenException(
        'Enroll MFA before this sensitive operation',
      );
    return actor;
  }
  async revoke(c: PoolClient, id: string) {
    await c.query('DELETE FROM apex.staff_sessions WHERE staff_id=$1', [id]);
    await c.query('DELETE FROM apex.security_challenges WHERE staff_id=$1', [
      id,
    ]);
    await c.query(
      'UPDATE apex.recovery_tokens SET consumed_at=now() WHERE staff_id=$1 AND consumed_at IS NULL',
      [id],
    );
  }
  async status(p: Principal) {
    const r = await this.row(this.database.pool, p.id);
    return {
      mfaEnabled: !!r.mfa_secret,
      recoveryCodesRemaining: r.recovery_hashes.length,
      email: r.email,
      emailVerified: r.email_verified,
      required: this.required(p.role),
      mailDelivery: 'UNCONFIGURED',
    };
  }
  private async setup(c: PoolClient, id: string, username: string) {
    const row = await this.row(c, id);
    if (row.mfa_secret) throw new ConflictException('MFA is already enabled');
    const secret = generateSecret();
    await c.query(
      "UPDATE apex.staff_security SET pending_secret=$2,pending_expires=now()+interval '10 minutes',updated_at=now() WHERE staff_id=$1",
      [id, seal(secret, this.key(), id + ':pending')],
    );
    await this.audit(c, 'mfa.enrollment_started', id, id);
    return {
      secret,
      uri: generateURI({ issuer: 'APEX Builders', label: username, secret }),
      expiresInSeconds: 600,
    };
  }
  async beginEnrollment(p: Principal, proof: Proof) {
    await this.rate.hit('mfa-enroll', p.id, 5, 300000);
    return this.tx(async (c) => {
      const actor = await this.verifyProof(c, p, proof);
      return this.setup(c, p.id, actor.username);
    });
  }
  private async confirm(c: PoolClient, id: string, code: string) {
    const row = await this.row(c, id);
    if (
      row.mfa_secret ||
      !row.pending_secret ||
      !row.pending_expires ||
      row.pending_expires.getTime() < Date.now()
    )
      throw new BadRequestException('Enrollment expired or already completed');
    const secret = unseal(row.pending_secret, this.key(), id + ':pending'),
      result = await checkTotp(secret, code, null);
    if (!result.valid || !('timeStep' in result))
      throw new UnauthorizedException('Invalid authenticator code');
    const codes = recoveryCodes();
    await c.query(
      'UPDATE apex.staff_security SET mfa_secret=$2,pending_secret=NULL,pending_expires=NULL,last_step=$3,recovery_hashes=$4,updated_at=now() WHERE staff_id=$1',
      [
        id,
        seal(secret, this.key(), id + ':totp'),
        result.timeStep,
        JSON.stringify(codes.map(tokenHash)),
      ],
    );
    await this.revoke(c, id);
    await this.audit(c, 'mfa.enrolled', id, id);
    return { recoveryCodes: codes, sessionsRevoked: true };
  }
  async confirmEnrollment(p: Principal, code: string) {
    await this.rate.hit('mfa-confirm', p.id, 8, 300000);
    return this.tx(async (c) => {
      const s = await c.query(
        'SELECT 1 FROM apex.staff_sessions WHERE id=$1 AND staff_id=$2 AND expires_at>now() AND idle_expires_at>now()',
        [p.sessionId, p.id],
      );
      if (!s.rowCount) throw new UnauthorizedException();
      return this.confirm(c, p.id, code);
    });
  }
  private async passwordHash(password: string) {
    try {
      return await hashPassword(password);
    } catch {
      throw new BadRequestException(
        'Use a unique password of at least 15 characters and at most 72 UTF-8 bytes',
      );
    }
  }
  async changePassword(p: Principal, proof: Proof, newPassword: string) {
    await this.rate.hit('security-change', p.id, 5, 300000);
    const hash = await this.passwordHash(newPassword);
    return this.tx(async (c) => {
      await this.verifyProof(c, p, proof);
      await c.query(
        'UPDATE apex.staff SET password_hash=$2,updated_at=now() WHERE id=$1',
        [p.id, hash],
      );
      await this.revoke(c, p.id);
      await this.audit(c, 'password.changed', p.id, p.id);
      return { sessionsRevoked: true };
    });
  }
  async regenerateCodes(p: Principal, proof: Proof) {
    await this.rate.hit('security-change', p.id, 5, 300000);
    return this.tx(async (c) => {
      await this.verifyProof(c, p, proof, true);
      const codes = recoveryCodes();
      await c.query(
        'UPDATE apex.staff_security SET recovery_hashes=$2 WHERE staff_id=$1',
        [p.id, JSON.stringify(codes.map(tokenHash))],
      );
      await this.revoke(c, p.id);
      await this.audit(c, 'mfa.codes_rotated', p.id, p.id);
      return { recoveryCodes: codes, sessionsRevoked: true };
    });
  }
  async loginRequirement(
    c: PoolClient,
    id: string,
    role: string,
    passwordHash: string,
  ) {
    const r = await this.row(c, id);
    if (!r.mfa_secret && !this.required(role)) return null;
    const token = opaqueToken();
    await c.query(
      "INSERT INTO apex.security_challenges(staff_id,token_hash,purpose,password_version,expires_at) VALUES($1,$2,$3,$4,now()+interval '5 minutes')",
      [
        id,
        tokenHash(token),
        r.mfa_secret ? 'mfa-login' : 'mfa-enroll',
        tokenHash(passwordHash),
      ],
    );
    await this.audit(c, 'login.factor_required', id, id);
    return {
      challengeToken: token,
      mfaRequired: true,
      enrollmentRequired: !r.mfa_secret,
      csrfToken: csrfForToken(token),
    };
  }
  private async challenge(c: PoolClient, token: string, purpose: string) {
    if (!/^[a-f0-9]{64}$/.test(token))
      throw new UnauthorizedException('Challenge unavailable');
    const r = (
      await c.query(
        'SELECT x.*,s.username,s.password_hash,s.active FROM apex.security_challenges x JOIN apex.staff s ON x.staff_id=s.id WHERE token_hash=$1 AND purpose=$2 AND consumed_at IS NULL AND expires_at>now()',
        [tokenHash(token), purpose],
      )
    ).rows[0];
    if (!r?.active || r.password_version !== tokenHash(r.password_hash))
      throw new UnauthorizedException('Challenge expired or invalid');
    return r;
  }
  async challengeSetup(token: string, proof: Proof) {
    await this.rate.hit('mfa-challenge', tokenHash(token), 8, 300000);
    return this.tx(async (c) => {
      const row = await this.challenge(c, token, 'mfa-enroll');
      if (!(await verifyPassword(proof.password, row.password_hash)))
        throw new UnauthorizedException('Identity verification failed');
      return this.setup(c, row.staff_id, row.username);
    });
  }
  async challengeConfirm(token: string, code: string) {
    await this.rate.hit('mfa-challenge', tokenHash(token), 8, 300000);
    return this.tx(async (c) => {
      const r = await this.challenge(c, token, 'mfa-enroll');
      return this.confirm(c, r.staff_id, code);
    });
  }
  async completeLogin<T>(
    token: string,
    code: string,
    work: (c: PoolClient, id: string) => Promise<T>,
  ) {
    await this.rate.hit('mfa-challenge', tokenHash(token), 8, 300000);
    return this.tx(async (c) => {
      const r = await this.challenge(c, token, 'mfa-login');
      await this.rate.hit('mfa-account', r.staff_id, 8, 300000);
      if (!(await this.factor(c, r.staff_id, code)))
        throw new UnauthorizedException('MFA required');
      await c.query(
        'UPDATE apex.security_challenges SET consumed_at=now() WHERE id=$1',
        [r.id],
      );
      await this.audit(c, 'login.succeeded_mfa', r.staff_id, r.staff_id);
      return work(c, r.staff_id);
    });
  }
  private async issue(
    c: PoolClient,
    staff: { id: string; password_hash: string },
    purpose: string,
    email: string,
  ) {
    const token = opaqueToken(),
      expires = new Date(Date.now() + 15 * 60000);
    await c.query(
      'UPDATE apex.recovery_tokens SET consumed_at=now() WHERE staff_id=$1 AND purpose=$2 AND consumed_at IS NULL',
      [staff.id, purpose],
    );
    await c.query(
      'INSERT INTO apex.recovery_tokens(staff_id,token_hash,purpose,email,password_version,expires_at) VALUES($1,$2,$3,$4,$5,$6)',
      [
        staff.id,
        tokenHash(token),
        purpose,
        email,
        tokenHash(staff.password_hash),
        expires,
      ],
    );
    const origin =
        this.config.get<string>('ADMIN_ORIGIN') ?? 'http://localhost:3000',
      id = randomUUID(),
      message = {
        to: email,
        subject:
          purpose === 'verify-email'
            ? 'Verify APEX recovery address'
            : 'APEX password recovery',
        link:
          origin + '/admin/recovery#' + new URLSearchParams({ token, purpose }),
        expiresAt: expires,
      };
    const status = await this.mail.submit(message);
    await c.query(
      'INSERT INTO apex.security_mail(id,staff_id,payload,status,expires_at) VALUES($1,$2,$3,$4,$5)',
      [
        id,
        staff.id,
        seal(JSON.stringify(message), this.key(), 'mail:' + id),
        status,
        expires,
      ],
    );
    return status;
  }
  async recoveryAddress(p: Principal, proof: Proof, email: string) {
    await this.rate.hit('recovery-email', p.id, 3, 3600000);
    return this.tx(async (c) => {
      const actor = await this.verifyProof(c, p, proof);
      await this.issue(c, actor, 'verify-email', email.toLowerCase().trim());
      await this.audit(
        c,
        'recovery.address_verification_requested',
        p.id,
        p.id,
      );
      return {
        message:
          'Verification requested. Email delivery requires a configured provider.',
        delivery: 'UNCONFIGURED',
      };
    });
  }
  async requestRecovery(username: string, ip: string) {
    const start = Date.now();
    await this.rate.hit('recovery-address', ip, 20, 3600000);
    await this.rate.hit('recovery-account', username.toLowerCase(), 3, 3600000);
    await this.tx(async (c) => {
      const r = (
        await c.query(
          'SELECT s.id,s.password_hash,x.email FROM apex.staff s JOIN apex.staff_security x ON s.id=x.staff_id WHERE s.username=$1 AND s.active AND x.email_verified',
          [username.toLowerCase()],
        )
      ).rows[0];
      if (r) {
        await this.issue(c, r, 'reset-password', r.email);
        await this.audit(c, 'recovery.requested', null, r.id);
      }
    });
    await new Promise((r) =>
      setTimeout(r, Math.max(0, 250 - (Date.now() - start))),
    );
    return {
      message: 'If account recovery is available, instructions will be sent.',
    };
  }
  async useRecovery(
    token: string,
    purpose: string,
    password: string | undefined,
    code: string | undefined,
  ) {
    await this.rate.hit('recovery-token', tokenHash(token), 8, 300000);
    const newHash =
      purpose === 'reset-password'
        ? await this.passwordHash(password ?? '')
        : null;
    return this.tx(async (c) => {
      const r = (
        await c.query(
          'SELECT t.*,s.password_hash,s.active FROM apex.recovery_tokens t JOIN apex.staff s ON t.staff_id=s.id WHERE t.token_hash=$1 AND t.purpose=$2 AND t.consumed_at IS NULL AND t.expires_at>now()',
          [tokenHash(token), purpose],
        )
      ).rows[0];
      if (!r?.active || r.password_version !== tokenHash(r.password_hash))
        throw new UnauthorizedException('Recovery token expired or invalid');
      if (purpose === 'verify-email') {
        await this.row(c, r.staff_id);
        await c.query(
          'UPDATE apex.staff_security SET email=$2,email_verified=true WHERE staff_id=$1',
          [r.staff_id, r.email],
        );
        await this.revoke(c, r.staff_id);
        await this.audit(
          c,
          'recovery.address_verified',
          r.staff_id,
          r.staff_id,
        );
      } else {
        await this.factor(c, r.staff_id, code);
        await c.query(
          'UPDATE apex.staff SET password_hash=$2,updated_at=now() WHERE id=$1',
          [r.staff_id, newHash],
        );
        await this.revoke(c, r.staff_id);
        await this.audit(c, 'password.recovered', null, r.staff_id);
      }
      await c.query(
        'UPDATE apex.recovery_tokens SET consumed_at=now() WHERE id=$1',
        [r.id],
      );
      await c.query(
        'UPDATE apex.security_mail SET payload=$2,status=$3 WHERE staff_id=$1 AND expires_at>now()',
        [r.staff_id, '[consumed]', 'CONSUMED'],
      );
      return { completed: true, sessionsRevoked: true };
    });
  }
  async assistedRequest(
    p: Principal,
    proof: Proof,
    targetId: string,
    kind: string,
    verification: string,
    reason: string,
  ) {
    await this.rate.hit('security-assisted', p.id, 5, 3600000);
    return this.tx(async (c) => {
      const actor = await this.verifyProof(c, p, proof, true);
      if (actor.role !== 'SUPER_ADMIN' || targetId === p.id)
        throw new ForbiddenException(
          'A different Super Admin must review account recovery',
        );
      if (
        !(
          await c.query('SELECT 1 FROM apex.staff WHERE id=$1 AND active', [
            targetId,
          ])
        ).rowCount
      )
        throw new BadRequestException('Active target account required');
      const r = (
        await c.query(
          "INSERT INTO apex.security_requests(kind,target_staff_id,requested_by,verification,reason,expires_at) VALUES($1,$2,$3,$4,$5,now()+interval '24 hours') RETURNING id",
          [kind, targetId, p.id, verification, reason],
        )
      ).rows[0];
      await this.audit(c, 'security.assistance_requested', p.id, targetId, {
        requestId: r.id,
        kind,
      });
      return r;
    });
  }
  async assistedApprove(
    p: Principal,
    proof: Proof,
    id: string,
    approve: boolean,
  ) {
    await this.rate.hit('security-assisted', p.id, 5, 3600000);
    return this.tx(async (c) => {
      const actor = await this.verifyProof(c, p, proof, true),
        r = (
          await c.query(
            "SELECT * FROM apex.security_requests WHERE id=$1 AND status='REQUESTED' AND expires_at>now()",
            [id],
          )
        ).rows[0];
      if (
        actor.role !== 'SUPER_ADMIN' ||
        !r ||
        r.requested_by === p.id ||
        r.target_staff_id === p.id
      )
        throw new ForbiddenException(
          'Independent Super Admin approval required',
        );
      if (approve) {
        if (r.kind === 'MFA_RESET') {
          await c.query(
            'UPDATE apex.staff_security SET mfa_secret=NULL,pending_secret=NULL,pending_expires=NULL,last_step=NULL,recovery_hashes=$2 WHERE staff_id=$1',
            [r.target_staff_id, '[]'],
          );
          await this.revoke(c, r.target_staff_id);
        } else {
          const target = (
            await c.query(
              'SELECT s.*,x.email,x.email_verified FROM apex.staff s LEFT JOIN apex.staff_security x ON s.id=x.staff_id WHERE s.id=$1 AND s.active',
              [r.target_staff_id],
            )
          ).rows[0];
          if (!target?.email_verified)
            throw new ConflictException(
              'A verified recovery address is required',
            );
          await this.revoke(c, r.target_staff_id);
          await this.issue(c, target, 'reset-password', target.email);
        }
      }
      await c.query(
        'UPDATE apex.security_requests SET status=$2,approved_by=$3 WHERE id=$1',
        [id, approve ? 'COMPLETED' : 'REJECTED', p.id],
      );
      await this.audit(
        c,
        'security.assistance_reviewed',
        p.id,
        r.target_staff_id,
        { requestId: id, kind: r.kind, approved: approve },
      );
      return { completed: true };
    });
  }
}
