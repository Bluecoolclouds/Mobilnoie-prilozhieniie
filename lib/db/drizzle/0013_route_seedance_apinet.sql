-- Keep administrator enablement and prices while switching the existing
-- globally unique Seedance model row to its verified APInet provider route.
UPDATE "ai_models"
SET "provider" = 'apinet',
    "capabilities" = '["video", "text-to-video"]'::jsonb,
    "description" = 'Verified text-to-video generation via APInet',
    "updated_at" = now()
WHERE "provider_model_id" = 'ByteDance/Seedance-2.5'
  AND "provider" = 'together';

INSERT INTO "ai_models" (
  "provider", "provider_model_id", "display_name", "description",
  "owned_by", "capabilities", "enabled", "is_default", "last_seen_at", "updated_at"
)
VALUES (
  'apinet', 'ByteDance/Seedance-2.5', 'Seedance 2.5',
  'Verified text-to-video generation via APInet',
  'ByteDance', '["video", "text-to-video"]'::jsonb,
  true, false, now(), now()
)
ON CONFLICT ("provider_model_id") DO NOTHING;