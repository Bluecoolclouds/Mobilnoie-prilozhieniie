import { boolean, index, integer, jsonb, numeric, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";

export const aiModels = pgTable(
  "ai_models",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: text("provider").notNull().default("apinet"),
    providerModelId: text("provider_model_id").notNull().unique(),
    displayName: text("display_name").notNull(),
    description: text("description"),
    ownedBy: text("owned_by"),
    capabilities: jsonb("capabilities").$type<string[]>().notNull().default([]),
    enabled: boolean("enabled").notNull().default(true),
    isDefault: boolean("is_default").notNull().default(false),
    inputPricePerMillion: numeric("input_price_per_million", { precision: 14, scale: 8 }),
    outputPricePerMillion: numeric("output_price_per_million", { precision: 14, scale: 8 }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ai_models_provider_enabled_idx").on(table.provider, table.enabled),
    index("ai_models_last_seen_idx").on(table.lastSeenAt),
  ],
);

export const aiUsageEvents = pgTable(
  "ai_usage_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().default("apinet"),
    modelId: text("model_id").notNull(),
    scenario: text("scenario").notNull().default("ai_chat"),
    providerRequestId: text("provider_request_id"),
    promptTokens: integer("prompt_tokens"),
    completionTokens: integer("completion_tokens"),
    totalTokens: integer("total_tokens"),
    latencyMs: integer("latency_ms"),
    status: text("status").notNull(),
    errorCode: text("error_code"),
    estimatedCostUsd: numeric("estimated_cost_usd", { precision: 18, scale: 8 }),
    providerCostUsd: numeric("provider_cost_usd", { precision: 18, scale: 8 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("ai_usage_events_created_idx").on(table.createdAt),
    index("ai_usage_events_model_created_idx").on(table.modelId, table.createdAt),
    index("ai_usage_events_status_idx").on(table.status),
  ],
);