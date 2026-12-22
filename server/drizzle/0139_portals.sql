-- Recreated instead of ADD VALUE: a value added by ALTER TYPE cannot be used in the same
-- transaction, and the migrator runs every pending migration in one (docs/context/combat.md).
CREATE TYPE "public"."asset_purpose_v2" AS ENUM('background', 'token', 'cover', 'condition', 'aura', 'library_image', 'document_image', 'library_map', 'sheet_image', 'sheet_template_asset', 'campaign_photo', 'campaign_banner', 'chat_image', 'round_cycle_phase', 'die_face', 'portal');--> statement-breakpoint
ALTER TABLE "assets" ALTER COLUMN "purpose" SET DATA TYPE "public"."asset_purpose_v2" USING "purpose"::text::"public"."asset_purpose_v2";--> statement-breakpoint
DROP TYPE "public"."asset_purpose";--> statement-breakpoint
ALTER TYPE "public"."asset_purpose_v2" RENAME TO "asset_purpose";--> statement-breakpoint
CREATE TABLE "portals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scene_id" uuid NOT NULL,
	"name" text,
	"color" text NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"a_col" smallint NOT NULL,
	"a_row" smallint NOT NULL,
	"a_width" smallint NOT NULL,
	"a_height" smallint NOT NULL,
	"a_image_asset_id" uuid,
	"b_col" smallint NOT NULL,
	"b_row" smallint NOT NULL,
	"b_width" smallint NOT NULL,
	"b_height" smallint NOT NULL,
	"b_image_asset_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portals_sides" CHECK ("portals"."a_width" BETWEEN 1 AND 10 AND "portals"."a_height" BETWEEN 1 AND 10 AND "portals"."b_width" BETWEEN 1 AND 10 AND "portals"."b_height" BETWEEN 1 AND 10),
	CONSTRAINT "portals_color_value" CHECK ("portals"."color" IN ('gold', 'steel', 'ember', 'moss', 'ash', 'ink', 'bone', 'violet') OR "portals"."color" ~ '^#[0-9a-f]{6}$')
);
--> statement-breakpoint
ALTER TABLE "portals" ADD CONSTRAINT "portals_scene_id_scenes_id_fk" FOREIGN KEY ("scene_id") REFERENCES "public"."scenes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portals" ADD CONSTRAINT "portals_a_image_asset_id_assets_id_fk" FOREIGN KEY ("a_image_asset_id") REFERENCES "public"."assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portals" ADD CONSTRAINT "portals_b_image_asset_id_assets_id_fk" FOREIGN KEY ("b_image_asset_id") REFERENCES "public"."assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "portals_scene_id_idx" ON "portals" USING btree ("scene_id");