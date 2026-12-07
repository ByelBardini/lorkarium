-- Recreated instead of ADD VALUE: a value added by ALTER TYPE cannot be used in the same
-- transaction, and the migrator runs every pending migration in one (docs/context/combat.md).
CREATE TYPE "public"."asset_purpose_v2" AS ENUM('background', 'token', 'cover', 'condition', 'aura', 'library_image', 'document_image', 'library_map', 'sheet_image', 'sheet_template_asset', 'campaign_photo', 'campaign_banner', 'chat_image', 'round_cycle_phase', 'die_face');--> statement-breakpoint
ALTER TABLE "assets" ALTER COLUMN "purpose" SET DATA TYPE "public"."asset_purpose_v2" USING "purpose"::text::"public"."asset_purpose_v2";--> statement-breakpoint
DROP TYPE "public"."asset_purpose";--> statement-breakpoint
ALTER TYPE "public"."asset_purpose_v2" RENAME TO "asset_purpose";--> statement-breakpoint
CREATE TABLE "custom_dice" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"shape" text NOT NULL,
	"faces" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "custom_dice_shape" CHECK ("custom_dice"."shape" IN ('d4', 'd6', 'd8', 'd10', 'd12', 'd20'))
);
--> statement-breakpoint
CREATE TABLE "custom_die_face_assets" (
	"custom_die_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	CONSTRAINT "custom_die_face_assets_custom_die_id_asset_id_pk" PRIMARY KEY("custom_die_id","asset_id")
);
--> statement-breakpoint
CREATE TABLE "custom_die_symbols" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"cancels_symbol_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "custom_die_symbols_color" CHECK ("custom_die_symbols"."color" IN ('gold', 'steel', 'ember', 'moss', 'violet', 'rose', 'teal', 'bone') OR "custom_die_symbols"."color" ~ '^#[0-9a-f]{6}$')
);
--> statement-breakpoint
ALTER TABLE "custom_dice" ADD CONSTRAINT "custom_dice_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_die_face_assets" ADD CONSTRAINT "custom_die_face_assets_custom_die_id_custom_dice_id_fk" FOREIGN KEY ("custom_die_id") REFERENCES "public"."custom_dice"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_die_face_assets" ADD CONSTRAINT "custom_die_face_assets_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_die_symbols" ADD CONSTRAINT "custom_die_symbols_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_die_symbols" ADD CONSTRAINT "custom_die_symbols_cancels_symbol_id_custom_die_symbols_id_fk" FOREIGN KEY ("cancels_symbol_id") REFERENCES "public"."custom_die_symbols"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "custom_dice_campaign_id_idx" ON "custom_dice" USING btree ("campaign_id");--> statement-breakpoint
CREATE UNIQUE INDEX "custom_dice_campaign_code_unique" ON "custom_dice" USING btree ("campaign_id",lower("code"));--> statement-breakpoint
CREATE INDEX "custom_die_face_assets_asset_id_idx" ON "custom_die_face_assets" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "custom_die_symbols_campaign_id_idx" ON "custom_die_symbols" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "custom_die_symbols_cancels_symbol_id_idx" ON "custom_die_symbols" USING btree ("cancels_symbol_id");--> statement-breakpoint
CREATE UNIQUE INDEX "custom_die_symbols_campaign_name_unique" ON "custom_die_symbols" USING btree ("campaign_id",lower("name"));