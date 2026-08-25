ALTER TABLE "generation_jobs" ADD COLUMN IF NOT EXISTS "settings" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
UPDATE "generation_jobs"
SET "settings" = CASE "kind"
  WHEN 'image' THEN '{"quality":"standard"}'::jsonb
  WHEN 'video' THEN '{"durationSeconds":5}'::jsonb
  WHEN 'music' THEN '{"genre":"cinematic-pop"}'::jsonb
  ELSE "settings"
END
WHERE "settings" = '{}'::jsonb;