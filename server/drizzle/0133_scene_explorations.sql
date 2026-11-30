CREATE TABLE "scene_explorations" (
	"scene_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"bits" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scene_explorations_scene_id_user_id_pk" PRIMARY KEY("scene_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "scenes" ADD COLUMN "remember_explored" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "scene_explorations" ADD CONSTRAINT "scene_explorations_scene_id_scenes_id_fk" FOREIGN KEY ("scene_id") REFERENCES "public"."scenes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scene_explorations" ADD CONSTRAINT "scene_explorations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scene_explorations_user_id_idx" ON "scene_explorations" USING btree ("user_id");