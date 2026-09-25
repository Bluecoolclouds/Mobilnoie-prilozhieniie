import { index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";
import { projects } from "./projects";
import { mediaAssets } from "./media";

export type GenerationSettings = {
  quality?: "standard" | "hd" | "low" | "medium" | "high" | "auto";
  modelId?: string;
  size?: string;
  background?: "transparent" | "opaque" | "auto";
  outputFormat?: "png" | "jpeg" | "webp";
  outputCompression?: number;
  moderation?: "low" | "auto";
  durationSeconds?: number;
  resolution?: "480p" | "720p";
  frameImageAssetIds?: string[];
  referenceImageAssetIds?: string[];
  referenceVideoAssetIds?: string[];
  referenceAudioAssetIds?: string[];
  genre?: "cinematic-pop" | "electronic" | "lo-fi";
  instrumental?: boolean;
};

export const generationJobs = pgTable(
  "generation_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    sourceAssetId: uuid("source_asset_id").references(() => mediaAssets.id, { onDelete: "set null" }),
    kind: text("kind").notNull(),
    prompt: text("prompt").notNull(),
    settings: jsonb("settings").$type<GenerationSettings>().notNull().default({}),
    status: text("status").notNull().default("queued"),
    creditsCost: text("credits_cost").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    resultAssetId: uuid("result_asset_id").references(() => mediaAssets.id, { onDelete: "set null" }),
    secondResultAssetId: uuid("second_result_asset_id").references(() => mediaAssets.id, { onDelete: "set null" }),
    failureCode: text("failure_code"),
    claimToken: uuid("claim_token"),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    attemptCount: text("attempt_count").notNull().default("0"),
    providerTaskId: text("provider_task_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("generation_jobs_owner_created_idx").on(table.ownerId, table.createdAt),
    index("generation_jobs_queue_claim_idx").on(table.status, table.createdAt),
    uniqueIndex("generation_jobs_owner_idempotency_idx").on(table.ownerId, table.idempotencyKey),
  ],
);