CREATE TABLE "apex"."construction_updates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"date" text NOT NULL,
	"percent" integer,
	"status" text NOT NULL,
	"visible" boolean DEFAULT false NOT NULL,
	"asset_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "progress_percent" CHECK ("apex"."construction_updates"."percent" is null or "apex"."construction_updates"."percent" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "apex"."media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"storage_key" text NOT NULL,
	"filename" text NOT NULL,
	"mime" text NOT NULL,
	"bytes" integer NOT NULL,
	"kind" text NOT NULL,
	"alt" text NOT NULL,
	"caption" text DEFAULT '' NOT NULL,
	"license" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"visible" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "asset_kind" CHECK ("apex"."media_assets"."kind" in ('gallery','construction','floor-plan','brochure'))
);
--> statement-breakpoint
CREATE TABLE "apex"."progress_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"progress_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apex"."project_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"staff_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "apex"."developments" DROP CONSTRAINT "development_category";--> statement-breakpoint
ALTER TABLE "apex"."property_units" DROP CONSTRAINT "unit_status_valid";--> statement-breakpoint
DROP INDEX "apex"."unit_project_identifier";--> statement-breakpoint
ALTER TABLE "apex"."buildings" ADD COLUMN "identifier" text;--> statement-breakpoint
ALTER TABLE "apex"."buildings" ADD COLUMN "type" text DEFAULT 'Building' NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."buildings" ADD COLUMN "designation" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."buildings" ADD COLUMN "floors" integer;--> statement-breakpoint
ALTER TABLE "apex"."buildings" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."buildings" ADD COLUMN "status" text DEFAULT 'Planning' NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."buildings" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."buildings" ADD COLUMN "visible" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."buildings" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."developments" ADD COLUMN "publication" text DEFAULT 'draft' NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."developments" ADD COLUMN "internal_notes" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."developments" ADD COLUMN "location_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."developments" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."floor_plans" ADD COLUMN "asset_id" uuid;--> statement-breakpoint
ALTER TABLE "apex"."floor_plans" ADD COLUMN "visible" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."project_media" ADD COLUMN "asset_id" uuid;--> statement-breakpoint
ALTER TABLE "apex"."property_units" ADD COLUMN "bedrooms" integer;--> statement-breakpoint
ALTER TABLE "apex"."property_units" ADD COLUMN "description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."property_units" ADD COLUMN "amenities" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."property_units" ADD COLUMN "specifications" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."property_units" ADD COLUMN "visible" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."property_units" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."construction_updates" ADD CONSTRAINT "construction_updates_project_id_developments_id_fk" FOREIGN KEY ("project_id") REFERENCES "apex"."developments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."construction_updates" ADD CONSTRAINT "construction_updates_asset_id_media_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "apex"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."media_assets" ADD CONSTRAINT "media_assets_project_id_developments_id_fk" FOREIGN KEY ("project_id") REFERENCES "apex"."developments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."progress_history" ADD CONSTRAINT "progress_history_progress_id_construction_updates_id_fk" FOREIGN KEY ("progress_id") REFERENCES "apex"."construction_updates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."progress_history" ADD CONSTRAINT "progress_history_actor_id_staff_id_fk" FOREIGN KEY ("actor_id") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."project_assignments" ADD CONSTRAINT "project_assignments_project_id_developments_id_fk" FOREIGN KEY ("project_id") REFERENCES "apex"."developments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."project_assignments" ADD CONSTRAINT "project_assignments_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "apex"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "progress_project_date" ON "apex"."construction_updates" USING btree ("project_id","date");--> statement-breakpoint
CREATE INDEX "asset_project" ON "apex"."media_assets" USING btree ("project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_staff_assignment" ON "apex"."project_assignments" USING btree ("project_id","staff_id");--> statement-breakpoint
CREATE UNIQUE INDEX "building_project_identifier" ON "apex"."buildings" USING btree ("project_id","identifier");--> statement-breakpoint
CREATE INDEX "development_publication_index" ON "apex"."developments" USING btree ("publication");--> statement-breakpoint
CREATE UNIQUE INDEX "unit_scope_identifier" ON "apex"."property_units" USING btree ("project_id",COALESCE("building_id",'00000000-0000-0000-0000-000000000000'::uuid),lower("identifier"));--> statement-breakpoint
ALTER TABLE "apex"."buildings" ADD CONSTRAINT "building_floors" CHECK ("apex"."buildings"."floors" is null or "apex"."buildings"."floors" between 0 and 300);--> statement-breakpoint
ALTER TABLE "apex"."developments" ADD CONSTRAINT "development_publication" CHECK ("apex"."developments"."publication" in ('draft','published','archived'));--> statement-breakpoint
ALTER TABLE "apex"."developments" ADD CONSTRAINT "development_category" CHECK ("apex"."developments"."category" in ('Residential','Commercial','Mixed-use','Construction'));--> statement-breakpoint
ALTER TABLE "apex"."property_units" ADD CONSTRAINT "unit_status_valid" CHECK ("apex"."property_units"."status" in ('Demo','Available','Reserved','Sold','Withdrawn'));--> statement-breakpoint
-- Preserve the visibility of the existing Phase 2 portfolio. New records default to draft.
UPDATE apex.developments SET publication='published';--> statement-breakpoint
UPDATE apex.floor_plans SET visible=true WHERE url IS NOT NULL;--> statement-breakpoint
INSERT INTO apex.role_permissions(role,permission)
SELECT role,permission FROM (VALUES ('SUPER_ADMIN'),('ADMIN')) AS roles(role)
CROSS JOIN (VALUES ('property:read'),('property:write'),('property:publish'),('property:assign')) AS permissions(permission)
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO apex.role_permissions(role,permission) VALUES ('PROJECT_MANAGER','property:read'),('PROJECT_MANAGER','property:write'),('SALES_AGENT','inventory:read') ON CONFLICT DO NOTHING;
