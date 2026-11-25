CREATE TABLE "apex"."buildings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apex"."developments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"status" text DEFAULT 'Concept' NOT NULL,
	"demo" boolean DEFAULT true NOT NULL,
	"content" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "developments_slug_unique" UNIQUE("slug"),
	CONSTRAINT "development_category" CHECK ("apex"."developments"."category" in ('Residential','Commercial')),
	CONSTRAINT "development_status" CHECK ("apex"."developments"."status" in ('Concept','Planning','Construction','Completed'))
);
--> statement-breakpoint
CREATE TABLE "apex"."floor_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"name" text NOT NULL,
	"url" text
);
--> statement-breakpoint
CREATE TABLE "apex"."project_amenities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apex"."project_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"src" text NOT NULL,
	"alt" text NOT NULL,
	"caption" text NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apex"."customer_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_key" uuid NOT NULL,
	"kind" text NOT NULL,
	"project_id" uuid,
	"unit_id" uuid,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"interest" text NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"visit_date" text,
	"consent" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_submissions_request_key_unique" UNIQUE("request_key"),
	CONSTRAINT "submission_kind" CHECK ("apex"."customer_submissions"."kind" in ('inquiry','appointment')),
	CONSTRAINT "submission_consent" CHECK ("apex"."customer_submissions"."consent"=true),
	CONSTRAINT "appointment_date_required" CHECK ("apex"."customer_submissions"."kind" != 'appointment' or "apex"."customer_submissions"."visit_date" is not null)
);
--> statement-breakpoint
CREATE TABLE "apex"."property_units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"building_id" uuid,
	"floor_plan_id" uuid,
	"identifier" text NOT NULL,
	"type" text NOT NULL,
	"floor" integer,
	"area" integer NOT NULL,
	"measurement" text DEFAULT 'sq ft' NOT NULL,
	"status" text DEFAULT 'Demo' NOT NULL,
	"price" integer,
	"currency" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "unit_area_positive" CHECK ("apex"."property_units"."area">0),
	CONSTRAINT "unit_price_valid" CHECK ("apex"."property_units"."price" is null or ("apex"."property_units"."price">=0 and "apex"."property_units"."currency" is not null)),
	CONSTRAINT "unit_status_valid" CHECK ("apex"."property_units"."status" in ('Demo','Available','Reserved','Sold'))
);
--> statement-breakpoint
ALTER TABLE "apex"."buildings" ADD CONSTRAINT "buildings_project_id_developments_id_fk" FOREIGN KEY ("project_id") REFERENCES "apex"."developments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."floor_plans" ADD CONSTRAINT "floor_plans_project_id_developments_id_fk" FOREIGN KEY ("project_id") REFERENCES "apex"."developments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."project_amenities" ADD CONSTRAINT "project_amenities_project_id_developments_id_fk" FOREIGN KEY ("project_id") REFERENCES "apex"."developments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."project_media" ADD CONSTRAINT "project_media_project_id_developments_id_fk" FOREIGN KEY ("project_id") REFERENCES "apex"."developments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD CONSTRAINT "customer_submissions_project_id_developments_id_fk" FOREIGN KEY ("project_id") REFERENCES "apex"."developments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."customer_submissions" ADD CONSTRAINT "customer_submissions_unit_id_property_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "apex"."property_units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."property_units" ADD CONSTRAINT "property_units_project_id_developments_id_fk" FOREIGN KEY ("project_id") REFERENCES "apex"."developments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."property_units" ADD CONSTRAINT "property_units_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "apex"."buildings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."property_units" ADD CONSTRAINT "property_units_floor_plan_id_floor_plans_id_fk" FOREIGN KEY ("floor_plan_id") REFERENCES "apex"."floor_plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "building_project_name" ON "apex"."buildings" USING btree ("project_id","name");--> statement-breakpoint
CREATE INDEX "development_category_status" ON "apex"."developments" USING btree ("category","status");--> statement-breakpoint
CREATE UNIQUE INDEX "floor_plan_project_name" ON "apex"."floor_plans" USING btree ("project_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "amenity_project_name" ON "apex"."project_amenities" USING btree ("project_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "media_project_position" ON "apex"."project_media" USING btree ("project_id","position");--> statement-breakpoint
CREATE INDEX "submission_project_created" ON "apex"."customer_submissions" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "unit_project_identifier" ON "apex"."property_units" USING btree ("project_id","identifier");--> statement-breakpoint
CREATE INDEX "unit_project_type" ON "apex"."property_units" USING btree ("project_id","type");