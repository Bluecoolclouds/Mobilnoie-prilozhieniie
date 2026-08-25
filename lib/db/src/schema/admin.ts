import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Stores the administrator that supplied the one-time protected bootstrap code.
 * A fixed primary key makes the first successful insert win across processes.
 */
export const adminBootstrap = pgTable("admin_bootstrap", {
  id: integer("id").primaryKey().default(1),
  clerkUserId: text("clerk_user_id").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});