CREATE TABLE "apex"."admin_bootstrap" (
	"key" text PRIMARY KEY NOT NULL,
	"staff_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bootstrap_singleton" CHECK ("apex"."admin_bootstrap"."key" = 'initial-super-admin')
);
--> statement-breakpoint
CREATE TABLE "apex"."role_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role" text NOT NULL,
	"permission" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apex"."security_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"subject_id" uuid,
	"event" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apex"."security_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" boolean NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apex"."staff" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" text NOT NULL,
	"display_name" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_username_unique" UNIQUE("username"),
	CONSTRAINT "staff_username_normalized" CHECK ("apex"."staff"."username" ~ '^[a-z][a-z0-9_.-]{2,63}$')
);
--> statement-breakpoint
CREATE TABLE "apex"."staff_roles" (
	"key" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apex"."staff_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"csrf_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"idle_expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "staff_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "apex"."admin_bootstrap" ADD CONSTRAINT "admin_bootstrap_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."role_permissions" ADD CONSTRAINT "role_permissions_role_staff_roles_key_fk" FOREIGN KEY ("role") REFERENCES "apex"."staff_roles"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."security_audit" ADD CONSTRAINT "security_audit_actor_id_staff_id_fk" FOREIGN KEY ("actor_id") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."security_audit" ADD CONSTRAINT "security_audit_subject_id_staff_id_fk" FOREIGN KEY ("subject_id") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."staff" ADD CONSTRAINT "staff_role_staff_roles_key_fk" FOREIGN KEY ("role") REFERENCES "apex"."staff_roles"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."staff_sessions" ADD CONSTRAINT "staff_sessions_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "role_permission_unique" ON "apex"."role_permissions" USING btree ("role","permission");--> statement-breakpoint
CREATE INDEX "security_audit_actor_created" ON "apex"."security_audit" USING btree ("actor_id","created_at");--> statement-breakpoint
CREATE INDEX "staff_session_staff" ON "apex"."staff_sessions" USING btree ("staff_id");--> statement-breakpoint
CREATE INDEX "staff_session_expiry" ON "apex"."staff_sessions" USING btree ("expires_at");
--> statement-breakpoint
INSERT INTO apex.staff_roles(key,label) VALUES ('SUPER_ADMIN','SUPER ADMIN'),('ADMIN','ADMIN'),('PROJECT_MANAGER','PROJECT MANAGER'),('SALES_AGENT','SALES AGENT') ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO apex.role_permissions(role,permission) VALUES ('SUPER_ADMIN','admin:access'),('SUPER_ADMIN','staff:read'),('SUPER_ADMIN','staff:create'),('SUPER_ADMIN','staff:update'),('SUPER_ADMIN','staff:disable'),('SUPER_ADMIN','staff:roles'),('SUPER_ADMIN','sessions:revoke'),('SUPER_ADMIN','audit:read'),('SUPER_ADMIN','settings:read'),('SUPER_ADMIN','settings:write'),('ADMIN','admin:access'),('ADMIN','staff:read'),('ADMIN','staff:create'),('ADMIN','staff:update'),('ADMIN','staff:disable'),('ADMIN','sessions:revoke'),('ADMIN','audit:read'),('ADMIN','settings:read'),('PROJECT_MANAGER','admin:access'),('SALES_AGENT','admin:access') ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO apex.security_settings(key,value) VALUES ('staff_creation_enabled',true) ON CONFLICT DO NOTHING;
