---
name: Migration journal integrity
description: Preventing schema drift caused by SQL migration files that are absent from the Drizzle journal.
---

Treat Drizzle's migration journal as the source of truth for which SQL changes execute. A migration file that is duplicated, unjournaled, or out of sequence does not reliably update databases.

**Why:** A valid-looking SQL file can remain in the repository while the journal selects a different migration at the same sequence. Application code then expects a schema column or table that never reached the database. Snapshot metadata describes the intended schema but does not execute DDL.

**How to apply:** When a schema object is missing despite successful migration logs, compare migration filenames with `meta/_journal.json`, the SQL they contain, and the live database before changing application code. Recover with one new, ordered migration; make it safe for databases that may already contain the change when reconciliation is needed. If equivalent branch migrations have already been applied under different timestamps, first verify the live schema and `drizzle.__drizzle_migrations`; only then align the journal timestamp and use an idempotent follow-on migration. Post-merge setup must run the journaled `migrate` command, never schema `push`, because push can apply DDL without recording the migration and make the next workflow start fail.
