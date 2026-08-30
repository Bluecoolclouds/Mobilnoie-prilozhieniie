INSERT INTO "ai_models" (
  "provider",
  "provider_model_id",
  "display_name",
  "description",
  "owned_by",
  "capabilities",
  "enabled",
  "is_default",
  "last_seen_at",
  "updated_at"
)
VALUES (
  'together',
  'ByteDance/Seedance-2.5',
  'Seedance 2.5',
  'Unified text-to-video and image-to-video generation with synchronized audio',
  'ByteDance',
  '["video", "text-to-video", "image-to-video", "audio"]'::jsonb,
  true,
  false,
  now(),
  now()
)
ON CONFLICT ("provider_model_id") DO UPDATE SET
  "provider" = EXCLUDED."provider",
  "display_name" = EXCLUDED."display_name",
  "description" = EXCLUDED."description",
  "owned_by" = EXCLUDED."owned_by",
  "capabilities" = EXCLUDED."capabilities",
  "last_seen_at" = EXCLUDED."last_seen_at",
  "updated_at" = EXCLUDED."updated_at";