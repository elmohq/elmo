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
ALTER TABLE "prompt_target_attempts" ADD CONSTRAINT "prompt_target_attempts_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Without a starting point every prompt would look like it has never run, and all of them would be paid for at once.
INSERT INTO "prompt_target_attempts" ("prompt_id", "target_key", "last_attempt_at")
SELECT "prompt_id", "model" || '::' || "provider" || '::' || CASE WHEN "web_search_enabled" THEN 'web' ELSE 'base' END, max("created_at")
FROM "prompt_runs"
WHERE "provider" <> ''
GROUP BY "prompt_id", "model", "provider", "web_search_enabled";
