ALTER TABLE "characters" ADD COLUMN "framing_x" numeric(5, 4);--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "framing_y" numeric(5, 4);--> statement-breakpoint
ALTER TABLE "characters" ADD COLUMN "framing_zoom" numeric(3, 2);--> statement-breakpoint
ALTER TABLE "saved_token_forms" ADD COLUMN "framing_x" numeric(5, 4);--> statement-breakpoint
ALTER TABLE "saved_token_forms" ADD COLUMN "framing_y" numeric(5, 4);--> statement-breakpoint
ALTER TABLE "saved_token_forms" ADD COLUMN "framing_zoom" numeric(3, 2);--> statement-breakpoint
ALTER TABLE "token_forms" ADD COLUMN "framing_x" numeric(5, 4);--> statement-breakpoint
ALTER TABLE "token_forms" ADD COLUMN "framing_y" numeric(5, 4);--> statement-breakpoint
ALTER TABLE "token_forms" ADD COLUMN "framing_zoom" numeric(3, 2);--> statement-breakpoint
ALTER TABLE "tokens" ADD COLUMN "framing_x" numeric(5, 4);--> statement-breakpoint
ALTER TABLE "tokens" ADD COLUMN "framing_y" numeric(5, 4);--> statement-breakpoint
ALTER TABLE "tokens" ADD COLUMN "framing_zoom" numeric(3, 2);--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_framing" CHECK (("characters"."framing_x" IS NULL AND "characters"."framing_y" IS NULL AND "characters"."framing_zoom" IS NULL) OR ("characters"."framing_x" IS NOT NULL AND "characters"."framing_y" IS NOT NULL AND "characters"."framing_zoom" IS NOT NULL AND "characters"."framing_x" BETWEEN 0 AND 1 AND "characters"."framing_y" BETWEEN 0 AND 1 AND "characters"."framing_zoom" BETWEEN 0.84 AND 3));--> statement-breakpoint
ALTER TABLE "saved_token_forms" ADD CONSTRAINT "saved_token_forms_framing" CHECK (("saved_token_forms"."framing_x" IS NULL AND "saved_token_forms"."framing_y" IS NULL AND "saved_token_forms"."framing_zoom" IS NULL) OR ("saved_token_forms"."framing_x" IS NOT NULL AND "saved_token_forms"."framing_y" IS NOT NULL AND "saved_token_forms"."framing_zoom" IS NOT NULL AND "saved_token_forms"."framing_x" BETWEEN 0 AND 1 AND "saved_token_forms"."framing_y" BETWEEN 0 AND 1 AND "saved_token_forms"."framing_zoom" BETWEEN 0.84 AND 3));--> statement-breakpoint
ALTER TABLE "token_forms" ADD CONSTRAINT "token_forms_framing" CHECK (("token_forms"."framing_x" IS NULL AND "token_forms"."framing_y" IS NULL AND "token_forms"."framing_zoom" IS NULL) OR ("token_forms"."framing_x" IS NOT NULL AND "token_forms"."framing_y" IS NOT NULL AND "token_forms"."framing_zoom" IS NOT NULL AND "token_forms"."framing_x" BETWEEN 0 AND 1 AND "token_forms"."framing_y" BETWEEN 0 AND 1 AND "token_forms"."framing_zoom" BETWEEN 0.84 AND 3));--> statement-breakpoint
ALTER TABLE "tokens" ADD CONSTRAINT "tokens_framing" CHECK (("tokens"."framing_x" IS NULL AND "tokens"."framing_y" IS NULL AND "tokens"."framing_zoom" IS NULL) OR ("tokens"."framing_x" IS NOT NULL AND "tokens"."framing_y" IS NOT NULL AND "tokens"."framing_zoom" IS NOT NULL AND "tokens"."framing_x" BETWEEN 0 AND 1 AND "tokens"."framing_y" BETWEEN 0 AND 1 AND "tokens"."framing_zoom" BETWEEN 0.84 AND 3));