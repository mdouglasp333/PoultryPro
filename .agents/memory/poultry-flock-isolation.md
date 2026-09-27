---
name: PoultryPro flock isolation
description: Selected-flock ownership rules for operational, financial, cached, and offline data.
---

All operational and financial data must be owned by and filtered to the selected flock. Farm and flock administration plus reusable customer contact identities may remain farm-level, but customer balances and histories are flock-specific.

**Why:** A newly opened flock displayed production and financial data from the original flock because some APIs, ledgers, caches, and egg-stock totals were farm-wide or failed open.

**How to apply:** Require a validated active flock for every operational read and mutation, scope ID-based writes by flock, key or clear client state on flock switches, and bind offline writes to their captured flock. New flock-owned tables need a `flock_id`. When migrating legacy farm-level rows, assign only null ownership to the oldest flock in the row's farm and never copy legacy values into a new flock.

Each flock must have its own fund balance before a ledger deposit or withdrawal can succeed. A missing balance may be reconstructed from that flock's transaction history, but an existing balance must not be overwritten during repair.

**Why:** Deposits for a newer flock were saved in the ledger while balance updates silently affected zero rows; rebuilding an existing balance would risk erasing independent adjustments.

**How to apply:** Initialize funds when a flock is created, reconcile only genuinely absent fund rows from flock-scoped transactions, and fail an accounting write if the balance row is unexpectedly missing.