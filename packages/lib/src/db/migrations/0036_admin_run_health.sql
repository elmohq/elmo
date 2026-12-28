CREATE TABLE "brand_run_days" (
	"brand_id" text NOT NULL,
	"day" date NOT NULL,
	"runs" integer NOT NULL,
	"last_run_at" timestamp with time zone NOT NULL,
	CONSTRAINT "brand_run_days_pk" PRIMARY KEY("brand_id","day")
);
--> statement-breakpoint
ALTER TABLE "brand_run_days" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "brand_run_health" (
	"brand_id" text PRIMARY KEY NOT NULL,
	"tracked_prompts" integer NOT NULL,
	"late_prompts" integer NOT NULL,
	"failing_prompts" integer NOT NULL,
	"late_since" timestamp with time zone,
	"checked_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "brand_run_health" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
INSERT INTO "brand_run_days" ("brand_id", "day", "runs", "last_run_at")
SELECT r."brand_id", (r."bucket" AT TIME ZONE 'UTC')::date, sum(r."runs")::int, max(r."last_run_at")
FROM "rollup_prompt_runs" r
JOIN "brands" b ON b."id" = r."brand_id"
GROUP BY 1, 2;
--> statement-breakpoint
ALTER TABLE "brand_run_days" ADD CONSTRAINT "brand_run_days_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_run_health" ADD CONSTRAINT "brand_run_health_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "brand_run_days_day_idx" ON "brand_run_days" USING btree ("day");--> statement-breakpoint
CREATE INDEX "usage_events_created_at_idx" ON "usage_events" USING brin ("created_at");
