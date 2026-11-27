import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Principal } from '../auth/auth.service.js';
import { SecurityService, type Proof } from './security.service.js';
import { tokenHash } from './crypto.js';
import type { PoolClient } from 'pg';
@Injectable()
export class PrivacyService {
  constructor(
    @Inject(SecurityService) private readonly security: SecurityService,
  ) {}
  private async admin(c: PoolClient, p: Principal, proof: Proof) {
    const actor = await this.security.verifyProof(c, p, proof, true);
    if (!['SUPER_ADMIN', 'ADMIN'].includes(actor.role))
      throw new ForbiddenException('Company privacy administrators only');
    return actor;
  }
  async list(p: Principal) {
    if (!['SUPER_ADMIN', 'ADMIN'].includes(p.role))
      throw new ForbiddenException();
    const db = this.security.database.pool;
    return {
      policy:
        (
          await db.query(
            "SELECT * FROM apex.privacy_policy WHERE key='company'",
          )
        ).rows[0] ?? null,
      requests: (
        await db.query(
          'SELECT * FROM apex.privacy_requests ORDER BY created_at DESC LIMIT 100',
        )
      ).rows,
      assisted:
        p.role === 'SUPER_ADMIN'
          ? (
              await db.query(
                'SELECT * FROM apex.security_requests ORDER BY created_at DESC LIMIT 100',
              )
            ).rows
          : [],
      executionEnabled:
        this.security.config.get('PRIVACY_EXECUTION_ENABLED') === 'true',
    };
  }
  async policy(
    p: Principal,
    proof: Proof,
    input: { version: number; retentionDays: number | null; reference: string },
  ) {
    return this.security.tx(async (c) => {
      const actor = await this.admin(c, p, proof);
      if (actor.role !== 'SUPER_ADMIN')
        throw new ForbiddenException('Super Admin approval required');
      const r = await c.query(
        "UPDATE apex.privacy_policy SET retention_days=$2,reference=$3,approved_by=$4,approved_at=now(),version=version+1 WHERE key='company' AND version=$1 RETURNING version",
        [input.version, input.retentionDays, input.reference, p.id],
      );
      if (!r.rowCount)
        throw new ConflictException('Policy changed; reload first');
      await this.security.audit(c, 'privacy.policy_approved', p.id, null, {
        referenceHash: tokenHash(input.reference),
        retentionDays: input.retentionDays,
      });
      return r.rows[0];
    });
  }
  async request(
    p: Principal,
    proof: Proof,
    input: {
      kind: string;
      email: string;
      verification: string;
      reason: string;
    },
  ) {
    await this.security.rate.hit('privacy-action', p.id, 10, 3600000);
    return this.security.tx(async (c) => {
      await this.admin(c, p, proof);
      const r = (
        await c.query(
          "INSERT INTO apex.privacy_requests(kind,subject_email,requested_by,verification,reason,expires_at) VALUES($1,$2,$3,$4,$5,now()+interval '24 hours') RETURNING id",
          [
            input.kind,
            input.email.toLowerCase().trim(),
            p.id,
            input.verification,
            input.reason,
          ],
        )
      ).rows[0];
      await this.security.audit(c, 'privacy.requested', p.id, null, {
        requestId: r.id,
        kind: input.kind,
      });
      return r;
    });
  }
  async review(p: Principal, proof: Proof, id: string, approve: boolean) {
    await this.security.rate.hit('privacy-action', p.id, 10, 3600000);
    return this.security.tx(async (c) => {
      await this.admin(c, p, proof);
      const r = (
        await c.query(
          "SELECT * FROM apex.privacy_requests WHERE id=$1 AND status='REQUESTED' AND expires_at>now()",
          [id],
        )
      ).rows[0];
      if (!r) throw new NotFoundException('Pending request not found');
      if (r.requested_by === p.id)
        throw new ForbiddenException(
          'An independent administrator must approve',
        );
      await c.query(
        'UPDATE apex.privacy_requests SET status=$2,approved_by=$3 WHERE id=$1',
        [id, approve ? 'APPROVED' : 'REJECTED', p.id],
      );
      await this.security.audit(c, 'privacy.reviewed', p.id, null, {
        requestId: id,
        approved: approve,
      });
      return { reviewed: true };
    });
  }
  async execute(p: Principal, proof: Proof, id: string) {
    await this.security.rate.hit('privacy-action', p.id, 10, 3600000);
    return this.security.tx(async (c) => {
      await this.admin(c, p, proof);
      const r = (
        await c.query(
          "SELECT * FROM apex.privacy_requests WHERE id=$1 AND status='APPROVED' AND expires_at>now()",
          [id],
        )
      ).rows[0];
      if (
        !r ||
        ![r.requested_by, r.approved_by].includes(p.id) ||
        r.requested_by === r.approved_by
      )
        throw new ForbiddenException(
          'Approved, verified request participation required',
        );
      const leads = (
        await c.query(
          "SELECT * FROM apex.customer_submissions WHERE lower(email)=$1 OR lower(original_submission->>'email')=$1 ORDER BY id",
          [r.subject_email],
        )
      ).rows;
      const ids = leads.map((x) => x.id);
      if (!ids.length)
        throw new ConflictException(
          'No matching records; review identity and scope',
        );
      const activities = (
          await c.query(
            'SELECT * FROM apex.crm_activities WHERE lead_id=ANY($1::uuid[]) ORDER BY occurred_at',
            [ids],
          )
        ).rows,
        tasks = (
          await c.query(
            'SELECT * FROM apex.crm_tasks WHERE lead_id=ANY($1::uuid[])',
            [ids],
          )
        ).rows,
        appointments = (
          await c.query(
            'SELECT * FROM apex.crm_appointments WHERE lead_id=ANY($1::uuid[])',
            [ids],
          )
        ).rows;
      if (r.kind === 'EXPORT') {
        await c.query(
          "UPDATE apex.privacy_requests SET status='COMPLETED',completed_at=now() WHERE id=$1",
          [id],
        );
        await this.security.audit(c, 'privacy.exported', p.id, null, {
          requestId: id,
          records: ids.length,
        });
        return {
          kind: 'EXPORT',
          requestId: id,
          generatedAt: new Date().toISOString(),
          leads,
          activities,
          tasks,
          appointments,
        };
      }
      const policy = (
        await c.query(
          "SELECT * FROM apex.privacy_policy WHERE key='company' AND approved_by IS NOT NULL AND approved_at IS NOT NULL AND retention_days IS NOT NULL",
        )
      ).rows[0];
      if (
        this.security.config.get('PRIVACY_EXECUTION_ENABLED') !== 'true' ||
        !policy
      )
        throw new ForbiddenException(
          'Anonymization is disabled until an approved retention policy and explicit operator configuration exist',
        );
      if (
        leads.some(
          (l) =>
            Date.now() - new Date(l.created_at).getTime() <
            policy.retention_days * 86400000,
        )
      )
        throw new ConflictException(
          'Records remain inside the approved retention period',
        );
      if (
        (
          await c.query(
            'SELECT 1 FROM apex.privacy_holds WHERE lead_id=ANY($1::uuid[]) AND active',
            [ids],
          )
        ).rowCount
      )
        throw new ConflictException(
          'A legal/business hold prevents anonymization',
        );
      await c.query(
        "UPDATE apex.customer_submissions SET name='Anonymized customer',email='erased-'||id||'@erased.invalid',phone=NULL,message='',requirements='',interest='Anonymized request',source='privacy-anonymized',consent_provenance='Subject anonymized after approved review',original_submission=jsonb_build_object('anonymized',true,'privacyRequestId',$2::text,'consent',consent,'created_at',created_at),version=version+1,updated_at=now() WHERE id=ANY($1::uuid[])",
        [ids, id],
      );
      await c.query(
        "UPDATE apex.crm_activities SET body='[Anonymized after approved privacy review]',metadata='{}'::jsonb WHERE lead_id=ANY($1::uuid[])",
        [ids],
      );
      await c.query(
        "UPDATE apex.crm_tasks SET title='Anonymized follow-up',version=version+1 WHERE lead_id=ANY($1::uuid[])",
        [ids],
      );
      await c.query(
        "UPDATE apex.crm_appointments SET notes='',version=version+1 WHERE lead_id=ANY($1::uuid[])",
        [ids],
      );
      await c.query(
        "UPDATE apex.privacy_requests SET status='COMPLETED',completed_at=now(),subject_email='erased-'||id||'@erased.invalid',verification='[Identity verification reviewed]',reason='[Approved anonymization completed]' WHERE id=$1",
        [id],
      );
      await this.security.audit(c, 'privacy.anonymized', p.id, null, {
        requestId: id,
        records: ids.length,
        policyVersion: policy.version,
      });
      return { kind: 'ANONYMIZE', completed: true, records: ids.length };
    });
  }
  async hold(
    p: Principal,
    proof: Proof,
    leadId: string,
    active: boolean,
    reason: string,
  ) {
    return this.security.tx(async (c) => {
      await this.admin(c, p, proof);
      if (
        !(
          await c.query('SELECT 1 FROM apex.customer_submissions WHERE id=$1', [
            leadId,
          ])
        ).rowCount
      )
        throw new NotFoundException('Lead not found');
      await c.query(
        'INSERT INTO apex.privacy_holds(lead_id,active,reason,created_by) VALUES($1,$2,$3,$4) ON CONFLICT(lead_id) DO UPDATE SET active=$2,reason=$3,created_by=$4',
        [leadId, active, reason, p.id],
      );
      await this.security.audit(c, 'privacy.hold_changed', p.id, null, {
        leadId,
        active,
      });
      return { updated: true };
    });
  }
}
