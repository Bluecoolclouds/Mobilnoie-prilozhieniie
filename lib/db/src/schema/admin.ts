import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Stores the administrator selected from the earliest Clerk registration.
 * A fixed primary key makes assignment stable across processes.
 */
export const adminBootstrap = pgTable("admin_bootstrap", {
  id: integer("id").primaryKey().default(1),
  clerkUserId: text("clerk_user_id").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});