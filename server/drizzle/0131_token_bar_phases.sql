CREATE TABLE "token_bar_phases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_id" uuid,
	"character_id" uuid,
	"form_id" uuid,
	"up_to" smallint NOT NULL,
	"image_asset_id" uuid,
	CONSTRAINT "token_bar_phases_token_id_up_to_unique" UNIQUE("token_id","up_to"),
	CONSTRAINT "token_bar_phases_character_id_up_to_unique" UNIQUE("character_id","up_to"),
	CONSTRAINT "token_bar_phases_form_id_up_to_unique" UNIQUE("form_id","up_to"),
	CONSTRAINT "token_bar_phases_one_holder" CHECK (num_nonnulls("token_bar_phases"."token_id", "token_bar_phases"."character_id", "token_bar_phases"."form_id") = 1),
	CONSTRAINT "token_bar_phases_up_to_percent" CHECK ("token_bar_phases"."up_to" BETWEEN 0 AND 100)
);
--> statement-breakpoint
ALTER TABLE "token_bar_phases" ADD CONSTRAINT "token_bar_phases_token_id_tokens_id_fk" FOREIGN KEY ("token_id") REFERENCES "public"."tokens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_bar_phases" ADD CONSTRAINT "token_bar_phases_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_bar_phases" ADD CONSTRAINT "token_bar_phases_form_id_token_forms_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."token_forms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_bar_phases" ADD CONSTRAINT "token_bar_phases_image_asset_id_assets_id_fk" FOREIGN KEY ("image_asset_id") REFERENCES "public"."assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "token_bar_phases_image_idx" ON "token_bar_phases" USING btree ("image_asset_id") WHERE "token_bar_phases"."image_asset_id" IS NOT NULL;