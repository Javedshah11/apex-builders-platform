CREATE TABLE "apex"."panorama_scenes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"visible" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apex"."visual_floors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"building_id" uuid NOT NULL,
	"level" integer NOT NULL,
	"label" text NOT NULL,
	"plan_id" uuid,
	"visible" boolean DEFAULT false NOT NULL,
	CONSTRAINT "visual_floor_range" CHECK ("apex"."visual_floors"."level" between -20 and 300)
);
--> statement-breakpoint
CREATE TABLE "apex"."visualizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"model_asset_id" uuid,
	"mappings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"visible" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "visualizations_project_id_unique" UNIQUE("project_id")
);
--> statement-breakpoint
ALTER TABLE "apex"."media_assets" DROP CONSTRAINT "asset_kind";--> statement-breakpoint
ALTER TABLE "apex"."media_assets" ADD COLUMN "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "apex"."panorama_scenes" ADD CONSTRAINT "panorama_scenes_project_id_developments_id_fk" FOREIGN KEY ("project_id") REFERENCES "apex"."developments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."panorama_scenes" ADD CONSTRAINT "panorama_scenes_asset_id_media_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "apex"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."visual_floors" ADD CONSTRAINT "visual_floors_project_id_developments_id_fk" FOREIGN KEY ("project_id") REFERENCES "apex"."developments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."visual_floors" ADD CONSTRAINT "visual_floors_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "apex"."buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."visual_floors" ADD CONSTRAINT "visual_floors_plan_id_floor_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "apex"."floor_plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."visualizations" ADD CONSTRAINT "visualizations_project_id_developments_id_fk" FOREIGN KEY ("project_id") REFERENCES "apex"."developments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apex"."visualizations" ADD CONSTRAINT "visualizations_model_asset_id_media_assets_id_fk" FOREIGN KEY ("model_asset_id") REFERENCES "apex"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "visual_floor_level" ON "apex"."visual_floors" USING btree ("building_id","level");--> statement-breakpoint
ALTER TABLE "apex"."media_assets" ADD CONSTRAINT "asset_kind" CHECK ("apex"."media_assets"."kind" in ('gallery','construction','floor-plan','brochure','model','panorama'));
--> statement-breakpoint
INSERT INTO apex.visual_floors(project_id,building_id,level,label,visible)
SELECT DISTINCT project_id,building_id,floor,'Floor '||floor,true FROM apex.property_units
WHERE building_id IS NOT NULL AND floor IS NOT NULL ON CONFLICT DO NOTHING;
