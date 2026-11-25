CREATE TABLE "apex"."crm_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"actor_id" uuid,
	"kind" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source_key" text,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_activities_source_key_unique" UNIQUE("source_key")
);
--> statement-breakpoint
CREATE TABLE "apex"."crm_appointments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"request_id" uuid,
	"staff_id" uuid,
	"status" text DEFAULT 'REQUESTED' NOT NULL,
	"requested_date" text,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"notes" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_appointments_request_id_unique" UNIQUE("request_id"),
	CONSTRAINT "crm_visit_status" CHECK ("apex"."crm_appointments"."status" in ('REQUESTED','SCHEDULED','CONFIRMED','COMPLETED','CANCELLED','NO_SHOW')),
	CONSTRAINT "crm_visit_interval" CHECK (("apex"."crm_appointments"."starts_at" is null and "apex"."crm_appointments"."ends_at" is null) or ("apex"."crm_appointments"."starts_at" is not null and "apex"."crm_appointments"."ends_at">"apex"."crm_appointments"."starts_at")),
	CONSTRAINT "crm_visit_scheduled_fields" CHECK ("apex"."crm_appointments"."status" in ('REQUESTED','CANCELLED') or ("apex"."crm_appointments"."staff_id" is not null and "apex"."crm_appointments"."starts_at" is not null and "apex"."crm_appointments"."ends_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "apex"."crm_loss_reasons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "crm_loss_reasons_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "apex"."crm_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient_id" uuid NOT NULL,
	"lead_id" uuid NOT NULL,
	"appointment_id" uuid,
	"task_id" uuid,
	"kind" text NOT NULL,
	"event_key" text NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_notifications_event_key_unique" UNIQUE("event_key")
);
--> statement-breakpoint
CREATE TABLE "apex"."crm_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"time_zone" text DEFAULT 'Asia/Karachi' NOT NULL,
	"retention_days" integer,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "crm_settings_singleton" CHECK ("apex"."crm_settings"."key"='company'),
	CONSTRAINT "crm_retention_positive" CHECK ("apex"."crm_settings"."retention_days" is null or "apex"."crm_settings"."retention_days" between 1 and 36500)
);
--> statement-breakpoint
CREATE TABLE "apex"."crm_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"assigned_staff_id" uuid NOT NULL,
	"title" text NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"completed_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_task_status" CHECK ("apex"."crm_tasks"."status" in ('OPEN','COMPLETED','CANCELLED'))
);
--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD COLUMN "phone" text;--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD COLUMN "source" text DEFAULT 'public-website' NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD COLUMN "assigned_staff_id" uuid;--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD COLUMN "lead_status" text DEFAULT 'NEW' NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD COLUMN "priority" text DEFAULT 'NORMAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD COLUMN "requirements" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD COLUMN "loss_reason_id" uuid;--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD COLUMN "consent_provenance" text DEFAULT 'Public website consent checkbox' NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."crm_activities" ADD CONSTRAINT "crm_activities_lead_id_customer_submissions_id_fk" FOREIGN KEY ("lead_id") REFERENCES "apex"."customer_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."crm_activities" ADD CONSTRAINT "crm_activities_actor_id_staff_id_fk" FOREIGN KEY ("actor_id") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."crm_appointments" ADD CONSTRAINT "crm_appointments_lead_id_customer_submissions_id_fk" FOREIGN KEY ("lead_id") REFERENCES "apex"."customer_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."crm_appointments" ADD CONSTRAINT "crm_appointments_request_id_customer_submissions_id_fk" FOREIGN KEY ("request_id") REFERENCES "apex"."customer_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."crm_appointments" ADD CONSTRAINT "crm_appointments_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."crm_notifications" ADD CONSTRAINT "crm_notifications_recipient_id_staff_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."crm_notifications" ADD CONSTRAINT "crm_notifications_lead_id_customer_submissions_id_fk" FOREIGN KEY ("lead_id") REFERENCES "apex"."customer_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."crm_notifications" ADD CONSTRAINT "crm_notifications_appointment_id_crm_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "apex"."crm_appointments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."crm_notifications" ADD CONSTRAINT "crm_notifications_task_id_crm_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "apex"."crm_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."crm_tasks" ADD CONSTRAINT "crm_tasks_lead_id_customer_submissions_id_fk" FOREIGN KEY ("lead_id") REFERENCES "apex"."customer_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."crm_tasks" ADD CONSTRAINT "crm_tasks_assigned_staff_id_staff_id_fk" FOREIGN KEY ("assigned_staff_id") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_activity_lead_time" ON "apex"."crm_activities" USING btree ("lead_id","occurred_at");--> statement-breakpoint
CREATE INDEX "crm_visit_staff_time" ON "apex"."crm_appointments" USING btree ("staff_id","starts_at","ends_at");--> statement-breakpoint
CREATE INDEX "crm_visit_lead_status" ON "apex"."crm_appointments" USING btree ("lead_id","status");--> statement-breakpoint
CREATE INDEX "crm_notification_recipient_available" ON "apex"."crm_notifications" USING btree ("recipient_id","available_at");--> statement-breakpoint
CREATE INDEX "crm_task_owner_due" ON "apex"."crm_tasks" USING btree ("assigned_staff_id","status","due_at");--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD CONSTRAINT "customer_submissions_assigned_staff_id_staff_id_fk" FOREIGN KEY ("assigned_staff_id") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD CONSTRAINT "customer_submissions_loss_reason_id_crm_loss_reasons_id_fk" FOREIGN KEY ("loss_reason_id") REFERENCES "apex"."crm_loss_reasons"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "crm_lead_owner_stage" ON "apex"."customer_submissions" USING btree ("assigned_staff_id","lead_status");--> statement-breakpoint
CREATE INDEX "crm_lead_status_created" ON "apex"."customer_submissions" USING btree ("lead_status","created_at");--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD CONSTRAINT "crm_lead_stage" CHECK ("apex"."customer_submissions"."lead_status" in ('NEW','CONTACTED','QUALIFIED','VISIT_SCHEDULED','NEGOTIATION','WON','LOST'));--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD CONSTRAINT "crm_lead_priority" CHECK ("apex"."customer_submissions"."priority" in ('LOW','NORMAL','HIGH','URGENT'));--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD CONSTRAINT "crm_lead_lost_reason" CHECK ("apex"."customer_submissions"."lead_status" != 'LOST' or "apex"."customer_submissions"."loss_reason_id" is not null);--> statement-breakpoint
INSERT INTO apex.crm_settings(key) VALUES('company') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO apex.crm_loss_reasons(name) VALUES('Requirements changed'),('Not proceeding') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO apex.role_permissions(role,permission)
SELECT role,permission FROM (VALUES ('SUPER_ADMIN'),('ADMIN')) roles(role)
CROSS JOIN (VALUES ('crm:read'),('crm:write'),('crm:assign'),('crm:appointments'),('crm:reports'),('crm:configure')) permissions(permission) ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO apex.role_permissions(role,permission) VALUES ('PROJECT_MANAGER','crm:read'),('PROJECT_MANAGER','crm:appointments'),('SALES_AGENT','crm:read'),('SALES_AGENT','crm:write'),('SALES_AGENT','crm:appointments') ON CONFLICT DO NOTHING;--> statement-breakpoint
-- Existing records become leads in place. Preserve identifiers, original contact data and consent.
UPDATE apex.customer_submissions SET updated_at=created_at;--> statement-breakpoint
INSERT INTO apex.crm_activities(lead_id,kind,source_key,occurred_at,created_at)
SELECT id,CASE WHEN kind='appointment' THEN 'visit.requested' ELSE 'inquiry.received' END,'submission/'||id,created_at,created_at FROM apex.customer_submissions ON CONFLICT(source_key) DO NOTHING;--> statement-breakpoint
INSERT INTO apex.crm_appointments(id,lead_id,request_id,requested_date,created_at,updated_at)
SELECT id,id,id,visit_date,created_at,created_at FROM apex.customer_submissions WHERE kind='appointment' ON CONFLICT(request_id) DO NOTHING;--> statement-breakpoint
CREATE FUNCTION apex.capture_crm_submission() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO apex.crm_activities(lead_id,kind,source_key,occurred_at,created_at)
  VALUES(NEW.id,CASE WHEN NEW.kind='appointment' THEN 'visit.requested' ELSE 'inquiry.received' END,'submission/'||NEW.id,NEW.created_at,NEW.created_at)
  ON CONFLICT(source_key) DO NOTHING;
  IF NEW.kind='appointment' THEN
    INSERT INTO apex.crm_appointments(id,lead_id,request_id,requested_date,created_at,updated_at)
    VALUES(NEW.id,NEW.id,NEW.id,NEW.visit_date,NEW.created_at,NEW.created_at) ON CONFLICT(request_id) DO NOTHING;
  END IF;
  INSERT INTO apex.crm_notifications(recipient_id,lead_id,appointment_id,kind,event_key)
  SELECT s.id,NEW.id,CASE WHEN NEW.kind='appointment' THEN NEW.id ELSE NULL END,
    CASE WHEN NEW.kind='appointment' THEN 'visit.requested' ELSE 'inquiry.received' END,
    'submission/'||NEW.id||'/'||s.id
  FROM apex.staff s WHERE s.active AND s.role IN ('SUPER_ADMIN','ADMIN') ON CONFLICT(event_key) DO NOTHING;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER crm_submission_received AFTER INSERT ON apex.customer_submissions FOR EACH ROW EXECUTE FUNCTION apex.capture_crm_submission();
