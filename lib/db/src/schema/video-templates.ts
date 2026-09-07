import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export type VideoTemplateAsset = {
  objectPath: string;
  originalName: string;
  contentType: string;
  sizeBytes: string;
};

export const videoTemplates = pgTable(
  "video_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: text("title").notNull(),
    description: text("description"),
    prompt: text("prompt").notNull(),
    status: text("status").notNull().default("draft"),
    video: jsonb("video").$type<VideoTemplateAsset>().notNull(),
    poster: jsonb("poster").$type<VideoTemplateAsset>().notNull(),
    sourceImages: jsonb("source_images").$type<VideoTemplateAsset[]>().notNull().default([]),
    createdBy: text("created_by").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (table) => [
    index("video_templates_status_created_idx").on(table.status, table.createdAt),
  ],
);

export const insertVideoTemplateSchema = createInsertSchema(videoTemplates).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertVideoTemplate = z.infer<typeof insertVideoTemplateSchema>;
export type VideoTemplate = typeof videoTemplates.$inferSelect;