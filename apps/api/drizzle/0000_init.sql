CREATE TABLE "automation_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"trigger" text NOT NULL,
	"target_url" text NOT NULL,
	"funnel_variant" text NOT NULL,
	"worker_version" text NOT NULL,
	"status" text NOT NULL,
	"duration_ms" integer NOT NULL,
	"retries" integer NOT NULL,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "automation_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"screen" text NOT NULL,
	"detected_by" text NOT NULL,
	"action" text NOT NULL,
	"selector" text,
	"attempts" integer NOT NULL,
	"duration_ms" integer NOT NULL,
	"ok" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eval_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"case_id" text NOT NULL,
	"variant" text NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"schema_valid" boolean NOT NULL,
	"repaired" boolean NOT NULL,
	"checks_passed" integer NOT NULL,
	"checks_total" integer NOT NULL,
	"failed_checks" jsonb NOT NULL,
	"judge_score" double precision,
	"judge_reason" text,
	"latency_ms" integer NOT NULL,
	"cost_usd" double precision NOT NULL,
	"plan" jsonb
);
--> statement-breakpoint
CREATE TABLE "eval_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"mode" text NOT NULL,
	"dataset_version" text NOT NULL,
	"git_sha" text,
	"winner" text,
	"summary" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "llm_calls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"feature" text NOT NULL,
	"variant" text,
	"model" text NOT NULL,
	"prompt_version" text,
	"status" text NOT NULL,
	"attempts" integer NOT NULL,
	"latency_ms" integer NOT NULL,
	"input_tokens" integer NOT NULL,
	"output_tokens" integer NOT NULL,
	"cost_usd" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "onboarding_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"variant" text NOT NULL,
	"source" text NOT NULL,
	"model" text,
	"answers" jsonb NOT NULL,
	"plan" jsonb NOT NULL,
	"latency_ms" integer NOT NULL,
	"cost_usd" double precision NOT NULL
);
--> statement-breakpoint
ALTER TABLE "automation_steps" ADD CONSTRAINT "automation_steps_run_id_automation_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."automation_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eval_results" ADD CONSTRAINT "eval_results_run_id_eval_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."eval_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "automation_runs_created_at_idx" ON "automation_runs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "automation_steps_run_id_idx" ON "automation_steps" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "eval_results_run_id_idx" ON "eval_results" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "llm_calls_created_at_idx" ON "llm_calls" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "onboarding_sessions_created_at_idx" ON "onboarding_sessions" USING btree ("created_at");