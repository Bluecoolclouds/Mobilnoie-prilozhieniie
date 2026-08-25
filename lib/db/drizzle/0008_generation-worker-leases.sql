ALTER TABLE "generation_jobs"
  ADD COLUMN IF NOT EXISTS "claim_token" uuid,
  ADD COLUMN IF NOT EXISTS "claimed_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "attempt_count" text DEFAULT '0' NOT NULL,
  ADD COLUMN IF NOT EXISTS "provider_task_id" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "generation_jobs_queue_claim_idx"
  ON "generation_jobs" USING btree ("status", "created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "credit_ledger_generation_refund_once_idx"
  ON "credit_ledger" ("reason", "reference_id")
  WHERE "reason" = 'generation_refund' AND "reference_id" IS NOT NULL;