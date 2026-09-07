ALTER TABLE "video_templates" ADD COLUMN IF NOT EXISTS "poster" jsonb;
UPDATE "video_templates"
SET "poster" = "source_images"->0
WHERE "poster" IS NULL AND jsonb_array_length("source_images") > 0;
ALTER TABLE "video_templates" ALTER COLUMN "poster" SET NOT NULL;