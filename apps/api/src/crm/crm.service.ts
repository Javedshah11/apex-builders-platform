import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { QueryResult } from 'pg';
import { DatabaseService } from '../database/database.service.js';
import type { Principal } from '../auth/auth.service.js';
import { rolePolicy, staffLock, type StaffRole } from '../auth/password.js';
import {
  appointmentTransitions,
  leadStages,
  instant,
  leadTransitions,
  validTimeZone,
} from './crm.rules.js';
import type {
  ActivityDto,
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

type Query = (statement: string, values?: unknown[]) => Promise<QueryResult>;
const manager = (p: Principal) => ['ADMIN', 'SUPER_ADMIN'].includes(p.role);
const joins =
  'LEFT JOIN apex.developments d ON d.id=l.project_id LEFT JOIN apex.property_units u ON u.id=l.unit_id LEFT JOIN apex.staff s ON s.id=l.assigned_staff_id LEFT JOIN apex.crm_loss_reasons r ON r.id=l.loss_reason_id';
const columns =
  "l.id,l.name,NULLIF(l.email,'') AS email,l.phone,l.project_id,l.unit_id,l.source,l.assigned_staff_id,l.lead_status,l.priority,l.requirements,l.message,l.interest,l.kind,l.consent,l.consent_provenance,l.loss_reason_id,l.version,l.created_at,l.updated_at,d.name AS project_name,u.identifier AS unit_identifier,s.display_name AS assigned_name,r.name AS loss_reason,(SELECT min(t.due_at) FROM apex.crm_tasks t WHERE t.lead_id=l.id AND t.status='OPEN') AS next_follow_up";
@Injectable()
export class CrmService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}
  private query: Query = async (text, values) => {
    try {
      return await this.database.pool.query(text, values);
    } catch {
      throw new ServiceUnavailableException(
        'CRM records temporarily unavailable',
      );
    }
  };
  // This SQL predicate is used in every lead, activity, task and aggregate read.
  private predicate(p: Principal, start = 1) {
    return {
      text: manager(p)
        ? 'true'
        : p.role === 'SALES_AGENT'
          ? `l.assigned_staff_id=$${start}`
          : p.role === 'PROJECT_MANAGER'
            ? `EXISTS(SELECT 1 FROM apex.project_assignments pa WHERE pa.project_id=l.project_id AND pa.staff_id=$${start})`
            : 'false',
      values: manager(p) ? [] : [p.id],
    };
  }
  private async lead(q: Query, p: Principal, id: string, version?: number) {
    const scope = this.predicate(p, 2);
    const row = (
      await q(
        `SELECT l.* FROM apex.customer_submissions l WHERE l.id=$1 AND (${scope.text})`,
        [id, ...scope.values],
      )
    ).rows[0];
    if (!row) throw new NotFoundException('Lead not found or access denied');
    if (version !== undefined && row.version !== version)
      throw new ConflictException(
        'Record changed. Reload before trying again.',
      );
    return row;
  }
  private async audit(
    q: Query,
    p: Principal,
    event: string,
    leadId?: string,
    recordId?: string,
  ) {
    await q(
      'INSERT INTO apex.security_audit(actor_id,event,metadata) VALUES($1,$2,$3)',
      [p.id, event, JSON.stringify({ leadId, recordId })],
    );
  }
  private async activity(
    q: Query,
    p: Principal,
    leadId: string,
    kind: string,
    body = '',
    metadata: Record<string, unknown> = {},
  ) {
    await q(
      'INSERT INTO apex.crm_activities(lead_id,actor_id,kind,body,metadata) VALUES($1,$2,$3,$4,$5)',
      [leadId, p.id, kind, body, JSON.stringify(metadata)],
    );
  }
  private async write<T>(
    p: Principal,
    permission: string,
    work: (q: Query, actor: Principal) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.database.db.transaction(async (tx) => {
        const q: Query = async (text, values = []) =>
          tx.execute(
            sql.join(
              text
                .split(/\$(\d+)/)
                .map((part, index) =>
                  index % 2
                    ? sql`${sql.param(values[Number(part) - 1])}`
                    : sql.raw(part),
                ),
              sql.raw(''),
            ),
          ) as Promise<QueryResult>;
        await q('SELECT pg_advisory_xact_lock($1)', [staffLock]);
        const row = (
          await q(
            'SELECT s.role FROM apex.staff s JOIN apex.staff_sessions x ON x.staff_id=s.id WHERE s.id=$1 AND s.active AND x.id=$2 AND x.expires_at>now() AND x.idle_expires_at>now()',
            [p.id, p.sessionId],
          )
        ).rows[0];
        if (!row) throw new UnauthorizedException('Authentication required');
        const role = row.role as StaffRole;
        if (
          !rolePolicy[role]?.includes(permission) ||
          !(
            await q(
              'SELECT 1 FROM apex.role_permissions WHERE role=$1 AND permission=$2',
              [role, permission],
            )
          ).rowCount
        )
          throw new ForbiddenException('Permission denied');
        return work(q, { ...p, role });
      });
    } catch (error) {
      if (error instanceof HttpException) throw error;
      const code =
        (error as { cause?: { code?: string }; code?: string }).cause?.code ??
        (error as { code?: string }).code;
      if (code === '23505')
        throw new ConflictException('This record already exists');
      if (code === '23503' || code === '23514')
        throw new BadRequestException('Invalid CRM reference or state');
      // Never allow a Drizzle/pg error to log customer contact details or notes.
      throw new ServiceUnavailableException(
        'CRM update temporarily unavailable',
      );
    }
  }
  private filters(p: Principal, query: CrmQuery, cohort = true) {
    const scope = this.predicate(p);
    const values: unknown[] = [...scope.values];
    const clauses = [`(${scope.text})`];
    const add = (expression: string, value: unknown) => {
      values.push(value);
      clauses.push(expression.replace('?', `$${values.length}`));
    };
    if (query.search)
      add(
        "(l.name ILIKE '%'||?||'%' OR COALESCE(l.email,'') ILIKE '%'||$SEARCH||'%' OR COALESCE(l.phone,'') ILIKE '%'||$SEARCH||'%')",
        query.search,
      );
    if (query.search)
      clauses[clauses.length - 1] = clauses[clauses.length - 1].replaceAll(
        '$SEARCH',
        `$${values.length}`,
      );
    if (query.status) add('l.lead_status=?', query.status);
    if (query.priority) add('l.priority=?', query.priority);
    if (query.projectId) add('l.project_id=?', query.projectId);
    if (query.assignedStaffId)
      add('l.assigned_staff_id=?', query.assignedStaffId);
    if (query.unassigned === 'true')
      clauses.push('l.assigned_staff_id IS NULL');
    if (query.unassigned === 'false')
      clauses.push('l.assigned_staff_id IS NOT NULL');
    if (cohort && query.from)
      add('l.created_at>=?::timestamptz', this.time(query.from));
    if (cohort && query.to)
      add('l.created_at<?::timestamptz', this.time(query.to));
    if (query.from && query.to && this.time(query.from) >= this.time(query.to))
      throw new BadRequestException('Date range end must follow start');
    return { where: clauses.join(' AND '), values };
  }
  private time(value: string) {
    try {
      return instant(value);
    } catch {
      throw new BadRequestException(
        'Use a valid timestamp with an explicit UTC offset',
      );
    }
  }
  async list(p: Principal, query: CrmQuery) {
    const f = this.filters(p, query);
    const sort = [
      'created_at',
      'updated_at',
      'name',
      'lead_status',
      'priority',
    ].includes(query.sort)
      ? query.sort
      : 'created_at';
    const result = await this.query(
      `SELECT ${columns} FROM apex.customer_submissions l ${joins} WHERE ${f.where} ORDER BY l.${sort} ${query.direction === 'asc' ? 'ASC' : 'DESC'},l.id LIMIT $${f.values.length + 1} OFFSET $${f.values.length + 2}`,
      [...f.values, query.limit, (query.page - 1) * query.limit],
    );
    const total = (
      await this.query(
        `SELECT count(*)::int AS total FROM apex.customer_submissions l WHERE ${f.where}`,
        f.values,
      )
    ).rows[0].total;
    return { items: result.rows, total, page: query.page, limit: query.limit };
  }
  async detail(p: Principal, id: string) {
    return this.write(p, 'crm:read', async (q, actor) => {
      await this.lead(q, actor, id);
      const lead = (
        await q(
          `SELECT ${columns},l.original_submission FROM apex.customer_submissions l ${joins} WHERE l.id=$1`,
          [id],
        )
      ).rows[0];
      const [activities, tasks, appointments] = await Promise.all([
        q(
          'SELECT a.id,a.kind,a.body,a.metadata,a.occurred_at,s.display_name AS actor_name FROM apex.crm_activities a LEFT JOIN apex.staff s ON s.id=a.actor_id WHERE a.lead_id=$1 ORDER BY a.occurred_at DESC,a.id LIMIT 200',
          [id],
        ),
        q(
          'SELECT t.*,s.display_name AS assigned_name FROM apex.crm_tasks t JOIN apex.staff s ON s.id=t.assigned_staff_id WHERE t.lead_id=$1 ORDER BY t.due_at DESC LIMIT 100',
          [id],
        ),
        q(
          'SELECT a.*,s.display_name AS staff_name FROM apex.crm_appointments a LEFT JOIN apex.staff s ON s.id=a.staff_id WHERE a.lead_id=$1 ORDER BY a.created_at DESC LIMIT 100',
          [id],
        ),
      ]);
      return {
        lead,
        activities: activities.rows,
        tasks: tasks.rows,
        appointments: appointments.rows,
      };
    });
  }
  private async references(
    q: Query,
    projectId: string | null,
    unitId: string | null,
  ) {
    if (
      projectId &&
      !(await q('SELECT 1 FROM apex.developments WHERE id=$1', [projectId]))
        .rowCount
    )
      throw new BadRequestException('Project not found');
    if (
      unitId &&
      (!projectId ||
        !(
          await q(
            'SELECT 1 FROM apex.property_units WHERE id=$1 AND project_id=$2',
            [unitId, projectId],
          )
        ).rowCount)
    )
      throw new BadRequestException('Unit must belong to the selected project');
  }
  private contact(input: { email: string | null; phone: string | null }) {
    if (!input.email?.trim() && !input.phone?.trim())
      throw new BadRequestException('Supply an email address or phone number');
  }
  async create(p: Principal, input: LeadCreateDto) {
    this.contact(input);
    return this.write(p, 'crm:write', async (q, actor) => {
      await this.references(q, input.projectId, input.unitId);
      const prior = (
        await q(
          'SELECT * FROM apex.customer_submissions WHERE request_key=$1',
          [input.requestKey],
        )
      ).rows[0];
      if (prior) {
        await this.lead(q, actor, prior.id);
        const original = prior.original_submission;
        if (
          original.name === input.name.trim() &&
          original.email === (input.email?.trim().toLowerCase() ?? '') &&
          original.phone === (input.phone?.trim() || null) &&
          original.project_id === input.projectId &&
          original.unit_id === input.unitId &&
          original.source === input.source &&
          original.priority === input.priority &&
          original.requirements === input.requirements &&
          original.consent_provenance === input.consentProvenance
        )
          return { id: prior.id, version: prior.version };
        throw new ConflictException(
          'Request key already used with different data',
        );
      }
      const row = (
        await q(
          "INSERT INTO apex.customer_submissions(request_key,kind,project_id,unit_id,name,email,phone,interest,message,consent,source,priority,requirements,consent_provenance,assigned_staff_id) VALUES($1,'inquiry',$2,$3,$4,$5,$6,'Staff-recorded inquiry','',true,$7,$8,$9,$10,$11) RETURNING id,version",
          [
            input.requestKey,
            input.projectId,
            input.unitId,
            input.name.trim(),
            input.email?.trim().toLowerCase() ?? '',
            input.phone?.trim() || null,
            input.source,
            input.priority,
            input.requirements,
            input.consentProvenance,
            actor.role === 'SALES_AGENT' ? actor.id : null,
          ],
        )
      ).rows[0];
      await this.audit(q, actor, 'crm.lead_created', row.id);
      return row;
    });
  }
  async edit(p: Principal, id: string, input: LeadEditDto) {
    this.contact(input);
    return this.write(p, 'crm:write', async (q, actor) => {
      const lead = await this.lead(q, actor, id, input.version);
      await this.references(q, input.projectId, input.unitId);
      if (
        !manager(actor) &&
        (lead.project_id !== input.projectId || lead.unit_id !== input.unitId)
      )
        throw new ForbiddenException(
          'Only CRM administrators can change project links',
        );
      const row = (
        await q(
          'UPDATE apex.customer_submissions SET name=$2,email=$3,phone=$4,project_id=$5,unit_id=$6,source=$7,priority=$8,requirements=$9,version=version+1,updated_at=now() WHERE id=$1 RETURNING id,version',
          [
            id,
            input.name.trim(),
            input.email?.trim().toLowerCase() ?? '',
            input.phone?.trim() || null,
            input.projectId,
            input.unitId,
            input.source,
            input.priority,
            input.requirements,
          ],
        )
      ).rows[0];
      await this.activity(q, actor, id, 'lead.updated');
      await this.audit(q, actor, 'crm.lead_updated', id);
      return row;
    });
  }
  private async stage(
    q: Query,
    p: Principal,
    lead: Record<string, unknown>,
    status: string,
    lossReasonId: string | null,
    note: string,
  ) {
    const previous = String(lead.lead_status);
    if (status !== previous && !leadTransitions[previous]?.includes(status))
      throw new ConflictException('Unsupported lead stage transition');
    if (
      status === 'LOST' &&
      (!lossReasonId ||
        !(
          await q(
            'SELECT 1 FROM apex.crm_loss_reasons WHERE id=$1 AND active',
            [lossReasonId],
          )
        ).rowCount)
    )
      throw new BadRequestException('Choose an active loss reason');
    if (previous === 'LOST' && status !== previous && !note.trim())
      throw new BadRequestException(
        'Record a reason when reopening a lost lead',
      );
    const row = (
      await q(
        'UPDATE apex.customer_submissions SET lead_status=$2,loss_reason_id=$3,version=version+1,updated_at=now() WHERE id=$1 RETURNING id,version',
        [lead.id, status, status === 'LOST' ? lossReasonId : null],
      )
    ).rows[0];
    await this.activity(q, p, String(lead.id), 'lead.stage_changed', note, {
      from: previous,
      to: status,
      lossReasonId: status === 'LOST' ? lossReasonId : null,
    });
    await this.audit(q, p, 'crm.lead_stage_changed', String(lead.id));
    return row;
  }
  async changeStage(p: Principal, id: string, input: StageDto) {
    return this.write(p, 'crm:write', async (q, actor) =>
      this.stage(
        q,
        actor,
        await this.lead(q, actor, id, input.version),
        input.status,
        input.lossReasonId,
        input.note,
      ),
    );
  }
  private async notify(
    q: Query,
    leadId: string,
    recipient: string | null,
    kind: string,
    key: string,
    at: Date = new Date(),
    appointmentId: string | null = null,
    taskId: string | null = null,
  ) {
    if (!recipient) return;
    await q(
      'INSERT INTO apex.crm_notifications(recipient_id,lead_id,kind,event_key,available_at,appointment_id,task_id) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(event_key) DO NOTHING',
      [
        recipient,
        leadId,
        kind,
        key + '/' + recipient,
        at,
        appointmentId,
        taskId,
      ],
    );
  }
  private async taskNotices(q: Query, task: Record<string, unknown>) {
    const due = new Date(String(task.due_at));
    await this.notify(
      q,
      String(task.lead_id),
      String(task.assigned_staff_id),
      'followup.upcoming',
      `task/${String(task.id)}/${String(task.version)}/upcoming`,
      new Date(due.getTime() - 30 * 60000),
      null,
      String(task.id),
    );
    await this.notify(
      q,
      String(task.lead_id),
      String(task.assigned_staff_id),
      'followup.overdue',
      `task/${String(task.id)}/${String(task.version)}/overdue`,
      due,
      null,
      String(task.id),
    );
  }
  async assign(p: Principal, id: string, input: AssignDto) {
    return this.write(p, 'crm:assign', async (q, actor) => {
      const lead = await this.lead(q, actor, id, input.version);
      if (
        input.staffId &&
        !(
          await q(
            "SELECT 1 FROM apex.staff WHERE id=$1 AND active AND role IN ('SUPER_ADMIN','ADMIN','SALES_AGENT')",
            [input.staffId],
          )
        ).rowCount
      )
        throw new BadRequestException(
          'Choose an active sales-capable staff member',
        );
      const row = (
        await q(
          'UPDATE apex.customer_submissions SET assigned_staff_id=$2,version=version+1,updated_at=now() WHERE id=$1 RETURNING id,version',
          [id, input.staffId],
        )
      ).rows[0];
      if (lead.assigned_staff_id !== input.staffId) {
        await q(
          "UPDATE apex.crm_notifications SET cancelled_at=now() WHERE lead_id=$1 AND kind='lead.assigned' AND read_at IS NULL",
          [id],
        );
        await this.notify(
          q,
          id,
          input.staffId,
          'lead.assigned',
          `assigned/${id}/${row.version}`,
        );
        if (input.staffId) {
          const tasks = (
            await q(
              "UPDATE apex.crm_tasks SET assigned_staff_id=$2,version=version+1 WHERE lead_id=$1 AND status='OPEN' RETURNING *",
              [id, input.staffId],
            )
          ).rows;
          await q(
            "UPDATE apex.crm_notifications SET cancelled_at=now() WHERE task_id IN (SELECT id FROM apex.crm_tasks WHERE lead_id=$1 AND status='OPEN')",
            [id],
          );
          for (const task of tasks) await this.taskNotices(q, task);
        }
      }
      await this.activity(q, actor, id, 'staff.assigned', '', {
        from: lead.assigned_staff_id,
        to: input.staffId,
      });
      await this.audit(q, actor, 'crm.lead_assigned', id);
      return row;
    });
  }
  async bulk(p: Principal, input: BulkLeadDto) {
    return this.write(p, 'crm:write', async (q, actor) => {
      if (
        new Set(input.items.map((item) => item.id)).size !==
          input.items.length ||
        (!input.status && !input.priority)
      )
        throw new BadRequestException(
          'Select distinct leads and at least one update',
        );
      for (const item of input.items) {
        const lead = await this.lead(q, actor, item.id, item.version);
        if (input.status)
          await this.stage(
            q,
            actor,
            lead,
            input.status,
            input.lossReasonId,
            'Bulk stage update',
          );
        if (input.priority) {
          await q(
            'UPDATE apex.customer_submissions SET priority=$2,version=version+1,updated_at=now() WHERE id=$1',
            [item.id, input.priority],
          );
          await this.activity(q, actor, item.id, 'lead.priority_changed', '', {
            priority: input.priority,
          });
          await this.audit(q, actor, 'crm.lead_priority_changed', item.id);
        }
      }
      return { updated: input.items.length };
    });
  }
  async addActivity(p: Principal, id: string, input: ActivityDto) {
    return this.write(p, 'crm:write', async (q, actor) => {
      await this.lead(q, actor, id);
      await this.activity(q, actor, id, input.kind, input.body);
      await this.audit(q, actor, 'crm.interaction_recorded', id);
      return { ok: true };
    });
  }
  async addTask(p: Principal, id: string, input: FollowUpDto) {
    return this.write(p, 'crm:write', async (q, actor) => {
      const lead = await this.lead(q, actor, id);
      const due = this.time(input.dueAt);
      if (due <= new Date())
        throw new BadRequestException('Follow-up must be in the future');
      const owner = lead.assigned_staff_id ?? actor.id;
      const task = (
        await q(
          'INSERT INTO apex.crm_tasks(lead_id,assigned_staff_id,title,due_at) VALUES($1,$2,$3,$4) RETURNING *',
          [id, owner, input.title, due],
        )
      ).rows[0];
      await this.taskNotices(q, task);
      await this.activity(q, actor, id, 'followup.scheduled', '', {
        taskId: task.id,
        dueAt: due.toISOString(),
      });
      await this.audit(q, actor, 'crm.followup_created', id, task.id);
      return task;
    });
  }
  async finishTask(p: Principal, id: string, input: TaskStateDto) {
    return this.write(p, 'crm:write', async (q, actor) => {
      const task = (await q('SELECT * FROM apex.crm_tasks WHERE id=$1', [id]))
        .rows[0];
      if (!task) throw new NotFoundException('Task not found');
      await this.lead(q, actor, task.lead_id);
      if (task.version !== input.version || task.status !== 'OPEN')
        throw new ConflictException('Task changed or is already closed');
      const result = (
        await q(
          "UPDATE apex.crm_tasks SET status=$2,completed_at=CASE WHEN $2='COMPLETED' THEN now() ELSE NULL END,version=version+1 WHERE id=$1 RETURNING *",
          [id, input.status],
        )
      ).rows[0];
      await q(
        'UPDATE apex.crm_notifications SET cancelled_at=now() WHERE task_id=$1',
        [id],
      );
      await this.activity(
        q,
        actor,
        task.lead_id,
        'followup.' + input.status.toLowerCase(),
        input.note,
        { taskId: id },
      );
      await this.audit(q, actor, 'crm.followup_closed', task.lead_id, id);
      return result;
    });
  }
  async tasks(p: Principal, query: CrmQuery) {
    const f = this.filters(p, query, false);
    const values = [...f.values];
    let status = '';
    if (query.taskStatus === 'OVERDUE')
      status = "AND t.status='OPEN' AND t.due_at<now()";
    else if (query.taskStatus) {
      values.push(query.taskStatus);
      status = `AND t.status=$${values.length}`;
    }
    if (query.from) {
      values.push(this.time(query.from));
      status += ` AND t.due_at>=$${values.length}::timestamptz`;
    }
    if (query.to) {
      values.push(this.time(query.to));
      status += ` AND t.due_at<$${values.length}::timestamptz`;
    }
    return this.page(
      `SELECT t.*,l.name AS lead_name,s.display_name AS assigned_name FROM apex.crm_tasks t JOIN apex.customer_submissions l ON l.id=t.lead_id LEFT JOIN apex.staff s ON s.id=t.assigned_staff_id WHERE ${f.where} ${status}`,
      values,
      query,
      't.due_at ASC,t.id',
    );
  }
  async rescheduleTask(p: Principal, id: string, input: TaskRescheduleDto) {
    return this.write(p, 'crm:write', async (q, actor) => {
      const task = (await q('SELECT * FROM apex.crm_tasks WHERE id=$1', [id]))
        .rows[0];
      if (!task) throw new NotFoundException('Task not found');
      await this.lead(q, actor, task.lead_id);
      if (task.version !== input.version || task.status !== 'OPEN')
        throw new ConflictException('Task changed or is already closed');
      const due = this.time(input.dueAt);
      if (due <= new Date())
        throw new BadRequestException('Follow-up must be in the future');
      const updated = (
        await q(
          'UPDATE apex.crm_tasks SET title=$2,due_at=$3,version=version+1 WHERE id=$1 RETURNING *',
          [id, input.title, due],
        )
      ).rows[0];
      await q(
        'UPDATE apex.crm_notifications SET cancelled_at=now() WHERE task_id=$1',
        [id],
      );
      await this.taskNotices(q, updated);
      await this.activity(q, actor, task.lead_id, 'followup.rescheduled', '', {
        taskId: id,
        dueAt: due.toISOString(),
      });
      await this.audit(q, actor, 'crm.followup_rescheduled', task.lead_id, id);
      return updated;
    });
  }
  private async page(
    statement: string,
    values: unknown[],
    query: CrmQuery,
    order: string,
  ) {
    const total = (
      await this.query(
        `SELECT count(*)::int AS total FROM (${statement}) records`,
        values,
      )
    ).rows[0].total;
    const items = (
      await this.query(
        `${statement} ORDER BY ${order} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, query.limit, (query.page - 1) * query.limit],
      )
    ).rows;
    return { items, total, page: query.page, limit: query.limit };
  }
  async activities(p: Principal, query: CrmQuery) {
    const f = this.filters(p, query, false);
    if (query.from) {
      f.values.push(this.time(query.from));
      f.where += ` AND a.occurred_at>=$${f.values.length}::timestamptz`;
    }
    if (query.to) {
      f.values.push(this.time(query.to));
      f.where += ` AND a.occurred_at<$${f.values.length}::timestamptz`;
    }
    return this.page(
      `SELECT a.id,a.lead_id,a.kind,a.body,a.metadata,a.occurred_at,l.name AS lead_name,s.display_name AS actor_name FROM apex.crm_activities a JOIN apex.customer_submissions l ON a.lead_id=l.id LEFT JOIN apex.staff s ON s.id=a.actor_id WHERE ${f.where}`,
      f.values,
      query,
      'a.occurred_at DESC,a.id',
    );
  }
  private appointmentScope(p: Principal, start = 1) {
    if (manager(p)) return { text: 'true', values: [] };
    if (p.role === 'PROJECT_MANAGER') return this.predicate(p, start);
    return {
      text: `(a.staff_id=$${start} OR (a.staff_id IS NULL AND l.assigned_staff_id=$${start}))`,
      values: [p.id],
    };
  }
  private async appointment(
    q: Query,
    p: Principal,
    id: string,
    version?: number,
  ) {
    const scope = this.appointmentScope(p, 2);
    const row = (
      await q(
        `SELECT a.*,l.project_id FROM apex.crm_appointments a JOIN apex.customer_submissions l ON l.id=a.lead_id WHERE a.id=$1 AND ${scope.text}`,
        [id, ...scope.values],
      )
    ).rows[0];
    if (!row)
      throw new NotFoundException('Appointment not found or access denied');
    if (version !== undefined && row.version !== version)
      throw new ConflictException(
        'Appointment changed. Reload before trying again.',
      );
    return row;
  }
  async appointments(p: Principal, query: CrmQuery) {
    if (query.from && query.to && this.time(query.from) >= this.time(query.to))
      throw new BadRequestException('Date range end must follow start');
    const scope = this.appointmentScope(p);
    const values: unknown[] = [...scope.values],
      clauses = [scope.text];
    const add = (expression: string, value: unknown) => {
      values.push(value);
      clauses.push(expression.replace('?', `$${values.length}`));
    };
    if (query.projectId) add('l.project_id=?', query.projectId);
    if (query.search) {
      values.push('%' + query.search + '%');
      const search = '$' + values.length;
      clauses.push(
        `(l.name ILIKE ${search} OR COALESCE(l.email,'') ILIKE ${search} OR COALESCE(l.phone,'') ILIKE ${search})`,
      );
    }
    if (query.assignedStaffId) add('a.staff_id=?', query.assignedStaffId);
    if (query.appointmentStatus) add('a.status=?', query.appointmentStatus);
    if (query.from)
      add(
        'COALESCE(a.starts_at,a.created_at)>=?::timestamptz',
        this.time(query.from),
      );
    if (query.to)
      add(
        'COALESCE(a.starts_at,a.created_at)<?::timestamptz',
        this.time(query.to),
      );
    return this.page(
      `SELECT a.*,l.name AS lead_name,NULLIF(l.email,'') AS email,l.phone,d.name AS project_name,s.display_name AS staff_name FROM apex.crm_appointments a JOIN apex.customer_submissions l ON a.lead_id=l.id LEFT JOIN apex.developments d ON d.id=l.project_id LEFT JOIN apex.staff s ON s.id=a.staff_id WHERE ${clauses.join(' AND ')}`,
      values,
      query,
      'COALESCE(a.starts_at,a.created_at) DESC,a.id',
    );
  }
  async createAppointment(p: Principal, leadId: string, notes: string) {
    return this.write(p, 'crm:appointments', async (q, actor) => {
      await this.lead(q, actor, leadId);
      const row = (
        await q(
          'INSERT INTO apex.crm_appointments(lead_id,notes,staff_id) VALUES($1,$2,$3) RETURNING *',
          [leadId, notes, manager(actor) ? null : actor.id],
        )
      ).rows[0];
      await this.activity(q, actor, leadId, 'visit.requested', '', {
        appointmentId: row.id,
      });
      await this.audit(q, actor, 'crm.appointment_requested', leadId, row.id);
      return row;
    });
  }
  async schedule(p: Principal, id: string, input: ScheduleDto) {
    return this.write(p, 'crm:appointments', async (q, actor) => {
      const visit = await this.appointment(q, actor, id, input.version);
      if (!['REQUESTED', 'SCHEDULED', 'CONFIRMED'].includes(visit.status))
        throw new ConflictException(
          'Closed appointments cannot be rescheduled',
        );
      if (!manager(actor) && input.staffId !== actor.id)
        throw new ForbiddenException(
          'Only administrators can schedule other staff',
        );
      const target = (
        await q('SELECT role FROM apex.staff WHERE id=$1 AND active', [
          input.staffId,
        ])
      ).rows[0];
      if (
        !target ||
        !rolePolicy[target.role as StaffRole]?.includes('crm:appointments')
      )
        throw new BadRequestException(
          'Choose an active appointment-capable staff member',
        );
      if (
        target.role === 'PROJECT_MANAGER' &&
        (!visit.project_id ||
          !(
            await q(
              'SELECT 1 FROM apex.project_assignments WHERE project_id=$1 AND staff_id=$2',
              [visit.project_id, input.staffId],
            )
          ).rowCount)
      )
        throw new BadRequestException(
          'Project Manager must be assigned to this development',
        );
      const starts = this.time(input.startsAt),
        ends = this.time(input.endsAt);
      if (
        starts <= new Date() ||
        ends <= starts ||
        ends.getTime() - starts.getTime() > 8 * 3600000
      )
        throw new BadRequestException(
          'Choose a future visit lasting at most eight hours',
        );
      if (
        (
          await q(
            "SELECT 1 FROM apex.crm_appointments WHERE staff_id=$1 AND id<>$2 AND status IN ('SCHEDULED','CONFIRMED') AND starts_at<$4 AND ends_at>$3",
            [input.staffId, id, starts, ends],
          )
        ).rowCount
      )
        throw new ConflictException(
          'Staff member already has an overlapping visit',
        );
      const row = (
        await q(
          "UPDATE apex.crm_appointments SET staff_id=$2,starts_at=$3,ends_at=$4,status='SCHEDULED',notes=$5,version=version+1,updated_at=now() WHERE id=$1 RETURNING *",
          [id, input.staffId, starts, ends, input.notes],
        )
      ).rows[0];
      await q(
        "UPDATE apex.crm_notifications SET cancelled_at=now() WHERE appointment_id=$1 AND kind='appointment.upcoming'",
        [id],
      );
      await this.notify(
        q,
        visit.lead_id,
        input.staffId,
        'appointment.scheduled',
        `visit/${id}/${row.version}`,
        new Date(),
        id,
      );
      await this.notify(
        q,
        visit.lead_id,
        input.staffId,
        'appointment.upcoming',
        `visit/${id}/${row.version}/upcoming`,
        new Date(starts.getTime() - 30 * 60000),
        id,
      );
      await this.activity(
        q,
        actor,
        visit.lead_id,
        visit.status === 'REQUESTED'
          ? 'appointment.scheduled'
          : 'appointment.rescheduled',
        '',
        {
          appointmentId: id,
          startsAt: starts.toISOString(),
          endsAt: ends.toISOString(),
        },
      );
      await this.audit(
        q,
        actor,
        'crm.appointment_scheduled',
        visit.lead_id,
        id,
      );
      return row;
    });
  }
  async appointmentState(p: Principal, id: string, input: AppointmentStateDto) {
    return this.write(p, 'crm:appointments', async (q, actor) => {
      const visit = await this.appointment(q, actor, id, input.version);
      if (
        !appointmentTransitions[visit.status]?.includes(input.status) ||
        input.status === 'SCHEDULED'
      )
        throw new ConflictException(
          'Unsupported appointment transition; use scheduling to set a time',
        );
      if (
        ['COMPLETED', 'NO_SHOW'].includes(input.status) &&
        (!visit.starts_at || new Date(visit.starts_at) > new Date())
      )
        throw new ConflictException(
          'A future visit cannot be completed or marked no-show',
        );
      const row = (
        await q(
          'UPDATE apex.crm_appointments SET status=$2,notes=$3,version=version+1,updated_at=now() WHERE id=$1 RETURNING *',
          [id, input.status, input.notes],
        )
      ).rows[0];
      if (['CANCELLED', 'COMPLETED', 'NO_SHOW'].includes(input.status))
        await q(
          "UPDATE apex.crm_notifications SET cancelled_at=now() WHERE appointment_id=$1 AND kind='appointment.upcoming'",
          [id],
        );
      await this.notify(
        q,
        visit.lead_id,
        visit.staff_id,
        'appointment.' + input.status.toLowerCase(),
        `visit/${id}/${row.version}`,
        new Date(),
        id,
      );
      await this.activity(
        q,
        actor,
        visit.lead_id,
        'appointment.' + input.status.toLowerCase(),
        '',
        { appointmentId: id },
      );
      await this.audit(
        q,
        actor,
        'crm.appointment_state_changed',
        visit.lead_id,
        id,
      );
      return row;
    });
  }
  async options(p: Principal) {
    const projects = manager(p)
      ? await this.query('SELECT id,name FROM apex.developments ORDER BY name')
      : p.role === 'PROJECT_MANAGER'
        ? await this.query(
            'SELECT d.id,d.name FROM apex.developments d JOIN apex.project_assignments a ON a.project_id=d.id WHERE a.staff_id=$1 ORDER BY d.name',
            [p.id],
          )
        : await this.query(
            "SELECT d.id,d.name FROM apex.developments d WHERE d.publication='published' OR EXISTS(SELECT 1 FROM apex.customer_submissions l WHERE l.project_id=d.id AND l.assigned_staff_id=$1) ORDER BY d.name",
            [p.id],
          );
    const staff = manager(p)
      ? await this.query(
          'SELECT id,display_name,role FROM apex.staff WHERE active ORDER BY display_name',
        )
      : await this.query(
          'SELECT id,display_name,role FROM apex.staff WHERE id=$1 AND active',
          [p.id],
        );
    return {
      projects: projects.rows,
      units: (
        await this.query(
          `SELECT u.id,u.identifier,u.project_id,d.name AS project_name FROM apex.property_units u JOIN apex.developments d ON d.id=u.project_id LEFT JOIN apex.buildings b ON b.id=u.building_id WHERE ${manager(p) ? 'true' : p.role === 'PROJECT_MANAGER' ? 'EXISTS(SELECT 1 FROM apex.project_assignments a WHERE a.project_id=d.id AND a.staff_id=$1)' : "(d.publication='published' AND u.visible AND (u.building_id IS NULL OR b.visible)) OR EXISTS(SELECT 1 FROM apex.customer_submissions l WHERE l.unit_id=u.id AND l.assigned_staff_id=$1)"} ORDER BY d.name,u.identifier LIMIT 1000`,
          manager(p) ? [] : [p.id],
        )
      ).rows,
      leadStages,
      leadTransitions,
      appointmentTransitions,
      staff: staff.rows,
      lossReasons: (
        await this.query('SELECT * FROM apex.crm_loss_reasons ORDER BY name')
      ).rows,
      settings: (
        await this.query(
          "SELECT time_zone,retention_days,version FROM apex.crm_settings WHERE key='company'",
        )
      ).rows[0],
    };
  }
  async settings(p: Principal, input: CrmSettingsDto) {
    if (!validTimeZone(input.timeZone))
      throw new BadRequestException('Choose a valid IANA business timezone');
    return this.write(p, 'crm:configure', async (q, actor) => {
      const row = (
        await q(
          "UPDATE apex.crm_settings SET time_zone=$1,retention_days=$2,version=version+1 WHERE key='company' AND version=$3 RETURNING *",
          [input.timeZone, input.retentionDays, input.version],
        )
      ).rows[0];
      if (!row)
        throw new ConflictException('Settings changed. Reload before saving.');
      await this.audit(q, actor, 'crm.settings_updated');
      return row;
    });
  }
  async lossReason(p: Principal, id: string | null, input: LossReasonDto) {
    return this.write(p, 'crm:configure', async (q, actor) => {
      const row = id
        ? (
            await q(
              'UPDATE apex.crm_loss_reasons SET name=$2,active=$3 WHERE id=$1 RETURNING *',
              [id, input.name.trim(), input.active],
            )
          ).rows[0]
        : (
            await q(
              'INSERT INTO apex.crm_loss_reasons(name,active) VALUES($1,$2) RETURNING *',
              [input.name.trim(), input.active],
            )
          ).rows[0];
      if (!row) throw new NotFoundException('Loss reason not found');
      await this.audit(q, actor, 'crm.loss_reason_updated', undefined, row.id);
      return row;
    });
  }
  async notifications(p: Principal) {
    const scope = this.predicate(p, 2);
    return (
      await this.query(
        `SELECT n.id,n.kind,n.lead_id,n.appointment_id,n.task_id,n.available_at,n.read_at FROM apex.crm_notifications n JOIN apex.customer_submissions l ON l.id=n.lead_id WHERE n.recipient_id=$1 AND n.available_at<=now() AND n.cancelled_at IS NULL AND ((${scope.text}) OR (n.appointment_id IS NOT NULL AND EXISTS(SELECT 1 FROM apex.crm_appointments a WHERE a.id=n.appointment_id AND a.staff_id=$1))) ORDER BY n.available_at DESC LIMIT 100`,
        [p.id, ...scope.values],
      )
    ).rows;
  }
  async readNotice(p: Principal, id: string) {
    return this.write(p, 'crm:read', async (q, actor) => {
      const notice = (
        await q(
          'SELECT * FROM apex.crm_notifications WHERE id=$1 AND recipient_id=$2',
          [id, actor.id],
        )
      ).rows[0];
      if (!notice) throw new NotFoundException('Notification not found');
      if (notice.appointment_id)
        await this.appointment(q, actor, notice.appointment_id);
      else await this.lead(q, actor, notice.lead_id);
      await q(
        'UPDATE apex.crm_notifications SET read_at=COALESCE(read_at,now()) WHERE id=$1',
        [id],
      );
      return { ok: true };
    });
  }
  async report(p: Principal, query: CrmQuery) {
    const f = this.filters(p, query),
      scope = this.filters(p, query, false),
      tz = (
        await this.query(
          "SELECT time_zone FROM apex.crm_settings WHERE key='company'",
        )
      ).rows[0].time_zone as string;
    const totals = (
      await this.query(
        `SELECT count(*)::int AS total,count(*) FILTER(WHERE l.lead_status='NEW')::int AS new,count(*) FILTER(WHERE l.assigned_staff_id IS NULL)::int AS unassigned,count(*) FILTER(WHERE l.lead_status='QUALIFIED')::int AS qualified,count(*) FILTER(WHERE l.lead_status='WON')::int AS won,count(*) FILTER(WHERE l.lead_status='LOST')::int AS lost,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM apex.crm_tasks t WHERE t.lead_id=l.id AND t.status='OPEN' AND t.due_at>=now()))::int AS awaiting_follow_up,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM apex.crm_tasks t WHERE t.lead_id=l.id AND t.status='OPEN' AND t.due_at<now()))::int AS overdue_follow_up FROM apex.customer_submissions l WHERE ${f.where}`,
        f.values,
      )
    ).rows[0];
    const stages = (
      await this.query(
        `SELECT l.lead_status AS label,count(*)::int AS value FROM apex.customer_submissions l WHERE ${f.where} GROUP BY l.lead_status ORDER BY l.lead_status`,
        f.values,
      )
    ).rows;
    const visitCounts = (
      await this.query(
        `SELECT count(*) FILTER(WHERE a.status IN ('SCHEDULED','CONFIRMED') AND a.starts_at>=now())::int AS scheduled,count(*) FILTER(WHERE a.status='COMPLETED')::int AS completed FROM apex.crm_appointments a JOIN apex.customer_submissions l ON l.id=a.lead_id WHERE ${f.where}`,
        f.values,
      )
    ).rows[0];
    const result = {
      totals: {
        ...totals,
        scheduled_visits: visitCounts.scheduled,
        completed_visits: visitCounts.completed,
        won_outcome_percent: totals.total
          ? Math.round((totals.won / totals.total) * 10000) / 100
          : 0,
      },
      stages,
      timeZone: tz,
    };
    // Scoped dashboard metrics are allowed; company-style reports require a separate permission.
    if (!p.permissions.includes('crm:reports')) return result;
    const [projects, workloads, inquiryTrend, requests, completions, tasks] =
      await Promise.all([
        this.query(
          `SELECT COALESCE(d.name,'General inquiry') AS label,count(*)::int AS value FROM apex.customer_submissions l LEFT JOIN apex.developments d ON d.id=l.project_id WHERE ${f.where} GROUP BY d.id,d.name ORDER BY value DESC`,
          f.values,
        ),
        this.query(
          `SELECT COALESCE(s.display_name,'Unassigned') AS label,count(*)::int AS value FROM apex.customer_submissions l LEFT JOIN apex.staff s ON s.id=l.assigned_staff_id WHERE ${f.where} GROUP BY s.id,s.display_name ORDER BY value DESC`,
          f.values,
        ),
        this.query(
          `SELECT (l.created_at AT TIME ZONE $${f.values.length + 1})::date::text AS label,count(*)::int AS value FROM apex.customer_submissions l WHERE ${f.where} GROUP BY label ORDER BY label`,
          [...f.values, tz],
        ),
        this.trend(
          scope,
          'a.created_at',
          query,
          tz,
          'apex.crm_appointments a JOIN apex.customer_submissions l ON l.id=a.lead_id',
          '',
        ),
        this.trend(
          scope,
          'a.updated_at',
          query,
          tz,
          'apex.crm_appointments a JOIN apex.customer_submissions l ON l.id=a.lead_id',
          "AND a.status='COMPLETED'",
        ),
        this.query(
          `SELECT t.status AS label,count(*)::int AS value FROM apex.crm_tasks t JOIN apex.customer_submissions l ON l.id=t.lead_id WHERE ${f.where} GROUP BY t.status ORDER BY t.status`,
          f.values,
        ),
      ]);
    return {
      ...result,
      projects: projects.rows,
      workloads: workloads.rows,
      inquiryTrend: inquiryTrend.rows,
      appointmentRequests: requests.rows,
      appointmentCompletions: completions.rows,
      followUps: tasks.rows,
    };
  }
  private trend(
    f: { where: string; values: unknown[] },
    date: string,
    query: CrmQuery,
    tz: string,
    from: string,
    extra: string,
  ) {
    const values = [...f.values],
      clauses = [f.where];
    if (query.from) {
      values.push(this.time(query.from));
      clauses.push(`${date}>=$${values.length}::timestamptz`);
    }
    if (query.to) {
      values.push(this.time(query.to));
      clauses.push(`${date}<$${values.length}::timestamptz`);
    }
    values.push(tz);
    return this.query(
      `SELECT (${date} AT TIME ZONE $${values.length})::date::text AS label,count(*)::int AS value FROM ${from} WHERE ${clauses.join(' AND ')} ${extra} GROUP BY label ORDER BY label`,
      values,
    );
  }
}
