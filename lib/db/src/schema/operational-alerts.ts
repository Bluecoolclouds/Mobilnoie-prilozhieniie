import { boolean, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const operationalAlertWindows = pgTable("operational_alert_windows", {
  category: text("category").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  failureCount: integer("failure_count").notNull(),
  alerted: boolean("alerted").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});