CREATE TABLE IF NOT EXISTS "operational_alert_windows" (
	"category" text PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"failure_count" integer NOT NULL,
	"alerted" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);