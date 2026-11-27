import { sql } from 'drizzle-orm';
import {
  check,
  pgSchema,
  text,
  timestamp,
  uuid,
  jsonb,
  integer,
  boolean,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// A dedicated namespace avoids colliding with existing public tables.
export const apexSchema = pgSchema('apex');
// Security records augment existing identities; no credential or account backfill.
export const staffSecurity = apexSchema.table('staff_security', {
  staffId: uuid('staff_id')
    .primaryKey()
    .references(() => staff.id, { onDelete: 'cascade' }),
  mfaSecret: text('mfa_secret'),
  pendingSecret: text('pending_secret'),
  pendingExpires: timestamp('pending_expires', { withTimezone: true }),
  lastStep: integer('last_step'),
  recoveryHashes: jsonb('recovery_hashes').notNull().default([]),
  email: text('email'),
  emailVerified: boolean('email_verified').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export const securityChallenges = apexSchema.table('security_challenges', {
  id: uuid('id').defaultRandom().primaryKey(),
  staffId: uuid('staff_id')
    .notNull()
    .references(() => staff.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  purpose: text('purpose').notNull(),
  passwordVersion: text('password_version').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
});
export const recoveryTokens = apexSchema.table('recovery_tokens', {
  id: uuid('id').defaultRandom().primaryKey(),
  staffId: uuid('staff_id')
    .notNull()
    .references(() => staff.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  purpose: text('purpose').notNull(),
  email: text('email'),
  passwordVersion: text('password_version').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
});
export const securityMail = apexSchema.table('security_mail', {
  id: uuid('id').defaultRandom().primaryKey(),
  staffId: uuid('staff_id')
    .notNull()
    .references(() => staff.id, { onDelete: 'cascade' }),
  payload: text('payload').notNull(),
  status: text('status').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
export const securityRequests = apexSchema.table(
  'security_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    kind: text('kind').notNull(),
    targetStaffId: uuid('target_staff_id').references(() => staff.id),
    requestedBy: uuid('requested_by')
      .notNull()
      .references(() => staff.id),
    approvedBy: uuid('approved_by').references(() => staff.id),
    verification: text('verification').notNull(),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('REQUESTED'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    check(
      'security_request_status',
      sql`${t.status} in ('REQUESTED','REJECTED','COMPLETED')`,
    ),
    check(
      'security_request_kind',
      sql`${t.kind} in ('MFA_RESET','PASSWORD_RECOVERY')`,
    ),
  ],
);
export const privacyPolicy = apexSchema.table(
  'privacy_policy',
  {
    key: text('key').primaryKey(),
    retentionDays: integer('retention_days'),
    reference: text('reference').notNull().default(''),
    approvedBy: uuid('approved_by').references(() => staff.id),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    check(
      'privacy_retention_days',
      sql`${t.retentionDays} is null or ${t.retentionDays} between 1 and 36500`,
    ),
  ],
);
export const privacyRequests = apexSchema.table(
  'privacy_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    kind: text('kind').notNull(),
    subjectEmail: text('subject_email').notNull(),
    requestedBy: uuid('requested_by')
      .notNull()
      .references(() => staff.id),
    approvedBy: uuid('approved_by').references(() => staff.id),
    verification: text('verification').notNull(),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('REQUESTED'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [
    check('privacy_request_kind', sql`${t.kind} in ('EXPORT','ANONYMIZE')`),
    check(
      'privacy_request_status',
      sql`${t.status} in ('REQUESTED','APPROVED','REJECTED','COMPLETED')`,
    ),
  ],
);
export const privacyHolds = apexSchema.table('privacy_holds', {
  leadId: uuid('lead_id')
    .primaryKey()
    .references(() => submissions.id, { onDelete: 'cascade' }),
  active: boolean('active').notNull(),
  reason: text('reason').notNull(),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => staff.id),
});
export const companies = apexSchema.table(
  'companies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check('companies_name_not_empty', sql`length(trim(${table.name})) > 0`),
  ],
);

export const developments = apexSchema.table(
  'developments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    status: text('status').notNull().default('Concept'),
    demo: boolean('demo').notNull().default(true),
    content: jsonb('content').notNull(),
    publication: text('publication').notNull().default('draft'),
    internalNotes: text('internal_notes').notNull().default(''),
    locationVerified: boolean('location_verified').notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    check(
      'development_category',
      sql`${t.category} in ('Residential','Commercial','Mixed-use','Construction')`,
    ),
    check(
      'development_status',
      sql`${t.status} in ('Concept','Planning','Construction','Completed')`,
    ),
    index('development_category_status').on(t.category, t.status),
    check(
      'development_publication',
      sql`${t.publication} in ('draft','published','archived')`,
    ),
    index('development_publication_index').on(t.publication),
  ],
);
export const buildings = apexSchema.table(
  'buildings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => developments.id),
    name: text('name').notNull(),
    identifier: text('identifier'),
    type: text('type').notNull().default('Building'),
    designation: text('designation').notNull().default(''),
    floors: integer('floors'),
    description: text('description').notNull().default(''),
    status: text('status').notNull().default('Planning'),
    position: integer('position').notNull().default(0),
    visible: boolean('visible').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex('building_project_name').on(t.projectId, t.name),
    uniqueIndex('building_project_identifier').on(t.projectId, t.identifier),
    check(
      'building_floors',
      sql`${t.floors} is null or ${t.floors} between 0 and 300`,
    ),
  ],
);
export const floorPlans = apexSchema.table(
  'floor_plans',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => developments.id),
    name: text('name').notNull(),
    url: text('url'),
    assetId: uuid('asset_id').references(() => mediaAssets.id),
    visible: boolean('visible').notNull().default(false),
  },
  (t) => [uniqueIndex('floor_plan_project_name').on(t.projectId, t.name)],
);
export const units = apexSchema.table(
  'property_units',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => developments.id),
    buildingId: uuid('building_id').references(() => buildings.id),
    floorPlanId: uuid('floor_plan_id').references(() => floorPlans.id),
    identifier: text('identifier').notNull(),
    type: text('type').notNull(),
    floor: integer('floor'),
    area: integer('area').notNull(),
    measurement: text('measurement').notNull().default('sq ft'),
    status: text('status').notNull().default('Demo'),
    price: integer('price'),
    currency: text('currency'),
    bedrooms: integer('bedrooms'),
    description: text('description').notNull().default(''),
    amenities: jsonb('amenities').notNull().default([]),
    specifications: text('specifications').notNull().default(''),
    visible: boolean('visible').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex('unit_scope_identifier').on(
      t.projectId,
      sql`COALESCE(${t.buildingId},'00000000-0000-0000-0000-000000000000'::uuid)`,
      sql`lower(${t.identifier})`,
    ),
    index('unit_project_type').on(t.projectId, t.type),
    check('unit_area_positive', sql`${t.area}>0`),
    check(
      'unit_price_valid',
      sql`${t.price} is null or (${t.price}>=0 and ${t.currency} is not null)`,
    ),
    check(
      'unit_status_valid',
      sql`${t.status} in ('Demo','Available','Reserved','Sold','Withdrawn')`,
    ),
  ],
);
export const projectAmenities = apexSchema.table(
  'project_amenities',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => developments.id),
    name: text('name').notNull(),
  },
  (t) => [uniqueIndex('amenity_project_name').on(t.projectId, t.name)],
);
export const projectMedia = apexSchema.table(
  'project_media',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => developments.id),
    src: text('src').notNull(),
    alt: text('alt').notNull(),
    caption: text('caption').notNull(),
    position: integer('position').notNull(),
    assetId: uuid('asset_id').references(() => mediaAssets.id),
  },
  (t) => [uniqueIndex('media_project_position').on(t.projectId, t.position)],
);

export const projectAssignments = apexSchema.table(
  'project_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => developments.id),
    staffId: uuid('staff_id')
      .notNull()
      .references(() => staff.id),
  },
  (t) => [uniqueIndex('project_staff_assignment').on(t.projectId, t.staffId)],
);

export const mediaAssets = apexSchema.table(
  'media_assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => developments.id),
    storageKey: text('storage_key').notNull().unique(),
    filename: text('filename').notNull(),
    mime: text('mime').notNull(),
    bytes: integer('bytes').notNull(),
    kind: text('kind').notNull(),
    alt: text('alt').notNull(),
    caption: text('caption').notNull().default(''),
    license: text('license').notNull(),
    metadata: jsonb('metadata').notNull().default({}),
    position: integer('position').notNull().default(0),
    visible: boolean('visible').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('asset_project').on(t.projectId),
    check(
      'asset_kind',
      sql`${t.kind} in ('gallery','construction','floor-plan','brochure','model','panorama')`,
    ),
  ],
);

export const visualFloors = apexSchema.table(
  'visual_floors',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => developments.id),
    buildingId: uuid('building_id')
      .notNull()
      .references(() => buildings.id, { onDelete: 'cascade' }),
    level: integer('level').notNull(),
    label: text('label').notNull(),
    planId: uuid('plan_id').references(() => floorPlans.id),
    visible: boolean('visible').notNull().default(false),
  },
  (t) => [
    uniqueIndex('visual_floor_level').on(t.buildingId, t.level),
    check('visual_floor_range', sql`${t.level} between -20 and 300`),
  ],
);
export const visualizations = apexSchema.table('visualizations', {
  id: uuid('id').defaultRandom().primaryKey(),
  projectId: uuid('project_id')
    .notNull()
    .unique()
    .references(() => developments.id),
  modelAssetId: uuid('model_asset_id').references(() => mediaAssets.id),
  mappings: jsonb('mappings').notNull().default([]),
  description: text('description').notNull().default(''),
  visible: boolean('visible').notNull().default(false),
  version: integer('version').notNull().default(1),
});
export const panoramaScenes = apexSchema.table('panorama_scenes', {
  id: uuid('id').defaultRandom().primaryKey(),
  projectId: uuid('project_id')
    .notNull()
    .references(() => developments.id),
  assetId: uuid('asset_id')
    .notNull()
    .references(() => mediaAssets.id),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  position: integer('position').notNull().default(0),
  visible: boolean('visible').notNull().default(false),
});

export const constructionUpdates = apexSchema.table(
  'construction_updates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => developments.id),
    title: text('title').notNull(),
    description: text('description').notNull(),
    date: text('date').notNull(),
    percent: integer('percent'),
    status: text('status').notNull(),
    visible: boolean('visible').notNull().default(false),
    assetId: uuid('asset_id').references(() => mediaAssets.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('progress_project_date').on(t.projectId, t.date),
    check(
      'progress_percent',
      sql`${t.percent} is null or ${t.percent} between 0 and 100`,
    ),
  ],
);

export const progressHistory = apexSchema.table('progress_history', {
  id: uuid('id').defaultRandom().primaryKey(),
  progressId: uuid('progress_id')
    .notNull()
    .references(() => constructionUpdates.id),
  actorId: uuid('actor_id')
    .notNull()
    .references(() => staff.id),
  snapshot: jsonb('snapshot').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});
export const submissions = apexSchema.table(
  'customer_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requestKey: uuid('request_key').notNull().unique(),
    kind: text('kind').notNull(),
    projectId: uuid('project_id').references(() => developments.id),
    unitId: uuid('unit_id').references(() => units.id),
    name: text('name').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    originalSubmission: jsonb('original_submission').notNull().default({}),
    source: text('source').notNull().default('public-website'),
    assignedStaffId: uuid('assigned_staff_id').references(() => staff.id),
    leadStatus: text('lead_status').notNull().default('NEW'),
    priority: text('priority').notNull().default('NORMAL'),
    requirements: text('requirements').notNull().default(''),
    lossReasonId: uuid('loss_reason_id').references(() => crmLossReasons.id),
    consentProvenance: text('consent_provenance')
      .notNull()
      .default('Public website consent checkbox'),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    interest: text('interest').notNull(),
    message: text('message').notNull().default(''),
    visitDate: text('visit_date'),
    consent: boolean('consent').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    check('submission_kind', sql`${t.kind} in ('inquiry','appointment')`),
    check('submission_consent', sql`${t.consent}=true`),
    check(
      'appointment_date_required',
      sql`${t.kind} != 'appointment' or ${t.visitDate} is not null`,
    ),
    index('submission_project_created').on(t.projectId, t.createdAt),
    index('crm_lead_owner_stage').on(t.assignedStaffId, t.leadStatus),
    index('crm_lead_status_created').on(t.leadStatus, t.createdAt),
    check(
      'crm_lead_stage',
      sql`${t.leadStatus} in ('NEW','CONTACTED','QUALIFIED','VISIT_SCHEDULED','NEGOTIATION','WON','LOST')`,
    ),
    check(
      'crm_lead_priority',
      sql`${t.priority} in ('LOW','NORMAL','HIGH','URGENT')`,
    ),
    check(
      'crm_lead_lost_reason',
      sql`${t.leadStatus} != 'LOST' or ${t.lossReasonId} is not null`,
    ),
  ],
);

export const staffRoles = apexSchema.table('staff_roles', {
  key: text('key').primaryKey(),
  label: text('label').notNull(),
});
export const rolePermissions = apexSchema.table(
  'role_permissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    role: text('role')
      .notNull()
      .references(() => staffRoles.key),
    permission: text('permission').notNull(),
  },
  (t) => [uniqueIndex('role_permission_unique').on(t.role, t.permission)],
);
export const staff = apexSchema.table(
  'staff',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    username: text('username').notNull().unique(),
    displayName: text('display_name').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: text('role')
      .notNull()
      .references(() => staffRoles.key),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    check(
      'staff_username_normalized',
      sql`${t.username} ~ '^[a-z][a-z0-9_.-]{2,63}$'`,
    ),
  ],
);
export const staffSessions = apexSchema.table(
  'staff_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    staffId: uuid('staff_id')
      .notNull()
      .references(() => staff.id),
    tokenHash: text('token_hash').notNull().unique(),
    csrfHash: text('csrf_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    idleExpiresAt: timestamp('idle_expires_at', {
      withTimezone: true,
    }).notNull(),
  },
  (t) => [
    index('staff_session_staff').on(t.staffId),
    index('staff_session_expiry').on(t.expiresAt),
  ],
);
export const securityAudit = apexSchema.table(
  'security_audit',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorId: uuid('actor_id').references(() => staff.id),
    subjectId: uuid('subject_id').references(() => staff.id),
    event: text('event').notNull(),
    metadata: jsonb('metadata').notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('security_audit_actor_created').on(t.actorId, t.createdAt)],
);
export const bootstrapState = apexSchema.table(
  'admin_bootstrap',
  {
    key: text('key').primaryKey(),
    staffId: uuid('staff_id')
      .notNull()
      .references(() => staff.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [check('bootstrap_singleton', sql`${t.key} = 'initial-super-admin'`)],
);
export const securitySettings = apexSchema.table('security_settings', {
  key: text('key').primaryKey(),
  value: boolean('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const crmLossReasons = apexSchema.table('crm_loss_reasons', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  active: boolean('active').notNull().default(true),
});
export const crmSettings = apexSchema.table(
  'crm_settings',
  {
    key: text('key').primaryKey(),
    timeZone: text('time_zone').notNull().default('Asia/Karachi'),
    retentionDays: integer('retention_days'),
    version: integer('version').notNull().default(1),
  },
  (t) => [
    check('crm_settings_singleton', sql`${t.key}='company'`),
    check(
      'crm_retention_positive',
      sql`${t.retentionDays} is null or ${t.retentionDays} between 1 and 36500`,
    ),
  ],
);
export const crmActivities = apexSchema.table(
  'crm_activities',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => submissions.id, { onDelete: 'cascade' }),
    actorId: uuid('actor_id').references(() => staff.id),
    kind: text('kind').notNull(),
    body: text('body').notNull().default(''),
    metadata: jsonb('metadata').notNull().default({}),
    sourceKey: text('source_key').unique(),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('crm_activity_lead_time').on(t.leadId, t.occurredAt)],
);
export const crmTasks = apexSchema.table(
  'crm_tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => submissions.id, { onDelete: 'cascade' }),
    assignedStaffId: uuid('assigned_staff_id')
      .notNull()
      .references(() => staff.id),
    title: text('title').notNull(),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    status: text('status').notNull().default('OPEN'),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('crm_task_owner_due').on(t.assignedStaffId, t.status, t.dueAt),
    index('crm_task_lead_due').on(t.leadId, t.status, t.dueAt),
    check(
      'crm_task_status',
      sql`${t.status} in ('OPEN','COMPLETED','CANCELLED')`,
    ),
  ],
);
export const crmAppointments = apexSchema.table(
  'crm_appointments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => submissions.id, { onDelete: 'cascade' }),
    requestId: uuid('request_id')
      .unique()
      .references(() => submissions.id, { onDelete: 'cascade' }),
    staffId: uuid('staff_id').references(() => staff.id),
    status: text('status').notNull().default('REQUESTED'),
    requestedDate: text('requested_date'),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    notes: text('notes').notNull().default(''),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('crm_visit_staff_time').on(t.staffId, t.startsAt, t.endsAt),
    index('crm_visit_lead_status').on(t.leadId, t.status),
    check(
      'crm_visit_status',
      sql`${t.status} in ('REQUESTED','SCHEDULED','CONFIRMED','COMPLETED','CANCELLED','NO_SHOW')`,
    ),
    check(
      'crm_visit_interval',
      sql`(${t.startsAt} is null and ${t.endsAt} is null) or (${t.startsAt} is not null and ${t.endsAt} is not null and ${t.endsAt}>${t.startsAt})`,
    ),
    check(
      'crm_visit_scheduled_fields',
      sql`${t.status} in ('REQUESTED','CANCELLED') or (${t.staffId} is not null and ${t.startsAt} is not null and ${t.endsAt} is not null)`,
    ),
  ],
);
export const crmNotifications = apexSchema.table(
  'crm_notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    recipientId: uuid('recipient_id')
      .notNull()
      .references(() => staff.id),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => submissions.id, { onDelete: 'cascade' }),
    appointmentId: uuid('appointment_id').references(() => crmAppointments.id, {
      onDelete: 'cascade',
    }),
    taskId: uuid('task_id').references(() => crmTasks.id, {
      onDelete: 'cascade',
    }),
    kind: text('kind').notNull(),
    eventKey: text('event_key').notNull().unique(),
    availableAt: timestamp('available_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    readAt: timestamp('read_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('crm_notification_recipient_available').on(
      t.recipientId,
      t.availableAt,
    ),
  ],
);
