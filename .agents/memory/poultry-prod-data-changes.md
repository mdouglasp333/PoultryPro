---
name: PoultryPro prod data changes
description: Dev DB writes via executeSql don't carry over to the production database; data corrections need a startup migration.
---

The Replit-managed production database is separate from the dev database. Direct SQL writes made via `executeSql` (default/development environment) only affect dev — they do not get copied to production on publish. `executeSql` with `environment: "production"` is read-only.

**Why:** Confirmed this while fixing a stale `customer_credits` row and later while marking confirmed vaccination doses as done — both times a direct dev-only UPDATE would not have taken effect in the live app after publishing.

**How to apply:** For any one-off production data correction, write an idempotent function in `data-migration.ts` (checks current state, no-ops if already correct) and call it from the app's startup sequence in `index.ts`. This runs automatically once the app is republished. Apply the same fix directly via `executeSql` to dev DB for immediate local verification.
