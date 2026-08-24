import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";
import { projects } from "./projects";

export const mediaAssets = pgTable(
  "media_assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    objectPath: text("object_path").notNull().unique(),
    contentType: text("content_type").notNull(),
    originalName: text("original_name").notNull(),
    sizeBytes: text("size_bytes").notNull(),
    kind: text("kind").notNull(),
    status: text("status").notNull().default("uploading"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("media_assets_owner_created_idx").on(table.ownerId, table.createdAt)],
);