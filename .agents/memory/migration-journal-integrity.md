---
name: Migration journal integrity
description: Preventing schema drift caused by SQL migration files that are absent from the Drizzle journal.
---

Treat Drizzle's migration journal as the source of truth for which SQL changes execute. A migration file that is duplicated, unjournaled, or out of sequence does not reliably update databases.

**Why:** A valid-looking SQL file can remain in the repository while the journal selects a different migration at the same sequence. Application code then expects a schema column that never reached the database.

**How to apply:** When a column is missing despite successful migration logs, compare migration filenames with `meta/_journal.json` before changing application code. Recover with one new, ordered migration; make it safe for databases that may already contain the change when reconciliation is needed.