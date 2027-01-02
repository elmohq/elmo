SET lock_timeout = '5s';
--> statement-breakpoint
SET statement_timeout = '60min';
--> statement-breakpoint
CREATE TABLE "prompt_target_attempts" (
	"prompt_id" uuid NOT NULL,
	"target_key" text NOT NULL,
	"last_attempt_at" timestamp (3) with time zone NOT NULL,
	"attempts_since_success" integer DEFAULT 0 NOT NULL,
	"run_requested_at" timestamp with time zone,
	CONSTRAINT "prompt_target_attempts_pk" PRIMARY KEY("prompt_id","target_key")
);
--> statement-breakpoint
ALTER TABLE "prompt_target_attempts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Without a starting point every prompt would look like it has never run, and all of them would be paid for at once.
-- Filled before the foreign key is added, because adding it blocks writes to prompts until the migration commits.
INSERT INTO "prompt_target_attempts" ("prompt_id", "target_key", "last_attempt_at")
SELECT "prompt_id", "model" || '::' || "provider" || '::' || CASE WHEN "web_search_enabled" THEN 'web' ELSE 'base' END, max("created_at")
FROM "prompt_runs"
WHERE "provider" <> ''
GROUP BY "prompt_id", "model", "provider", "web_search_enabled";
--> statement-breakpoint
LOCK TABLE "prompts" IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
DELETE FROM "prompt_target_attempts" WHERE NOT EXISTS (SELECT 1 FROM "prompts" WHERE "prompts"."id" = "prompt_id");
--> statement-breakpoint
ALTER TABLE "prompt_target_attempts" ADD CONSTRAINT "prompt_target_attempts_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
SET lock_timeout = DEFAULT;
--> statement-breakpoint
SET statement_timeout = DEFAULT;
