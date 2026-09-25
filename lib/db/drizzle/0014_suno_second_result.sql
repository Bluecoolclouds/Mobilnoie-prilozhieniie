ALTER TABLE "generation_jobs"
  ADD COLUMN IF NOT EXISTS "second_result_asset_id" uuid REFERENCES "media_assets"("id") ON DELETE SET NULL;