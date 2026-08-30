---
name: Seedance credit economics
description: The durable boundary between private provider costs and public Meduha credits.
---

Seedance jobs must be quoted and reserved using server-owned Meduha credit rates by duration and resolution. Provider USD reference costs remain private server configuration and must never appear in client contracts, logs, or API responses.

**Why:** Meduha sells its own credit economy; exposing Together pricing couples the product to a supplier and leaks private margin inputs. The generation job's reserved credit cost is the immutable billing snapshot used for refunds.

**How to apply:** Return only internal credit options from public model/quote APIs, calculate the authoritative charge again on the server before reservation, and refund the exact persisted job cost on terminal failure.