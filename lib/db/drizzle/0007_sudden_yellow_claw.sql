CREATE TABLE IF NOT EXISTS "admin_bootstrap" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"clerk_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_bootstrap_clerk_user_id_unique" UNIQUE("clerk_user_id")
);
