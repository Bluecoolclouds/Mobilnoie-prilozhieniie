CREATE TABLE IF NOT EXISTS "ai_models" (
"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
"provider" text DEFAULT 'apinet' NOT NULL,
"provider_model_id" text NOT NULL,
"display_name" text NOT NULL,
"description" text,
"owned_by" text,
"capabilities" jsonb DEFAULT '[]'::jsonb NOT NULL,
"enabled" boolean DEFAULT true NOT NULL,
"is_default" boolean DEFAULT false NOT NULL,
"input_price_per_million" numeric(14, 8),
"output_price_per_million" numeric(14, 8),
"last_seen_at" timestamp with time zone,
"created_at" timestamp with time zone DEFAULT now() NOT NULL,
"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
CONSTRAINT "ai_models_provider_model_id_unique" UNIQUE("provider_model_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_usage_events" (
"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
"user_id" uuid NOT NULL,
"provider" text DEFAULT 'apinet' NOT NULL,
"model_id" text NOT NULL,
"scenario" text DEFAULT 'ai_chat' NOT NULL,
"provider_request_id" text,
"prompt_tokens" integer,
"completion_tokens" integer,
"total_tokens" integer,
"latency_ms" integer,
"status" text NOT NULL,
"error_code" text,
"estimated_cost_usd" numeric(18, 8),
"provider_cost_usd" numeric(18, 8),
"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_usage_events_user_id_users_id_fk') THEN
   ALTER TABLE "ai_usage_events" ADD CONSTRAINT "ai_usage_events_user_id_users_id_fk"
   FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade;
 END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_models_provider_enabled_idx" ON "ai_models" USING btree ("provider","enabled");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_models_last_seen_idx" ON "ai_models" USING btree ("last_seen_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_usage_events_created_idx" ON "ai_usage_events" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_usage_events_model_created_idx" ON "ai_usage_events" USING btree ("model_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_usage_events_status_idx" ON "ai_usage_events" USING btree ("status");