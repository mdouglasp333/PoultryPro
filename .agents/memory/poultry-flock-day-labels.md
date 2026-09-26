---
name: PoultryPro flock day labels
description: Distinguishes inclusive flock day labels from elapsed-day calculation offsets.
---

The calendar date when birds join a flock is displayed as Day 1, not Day 0. Keep elapsed days zero-based for feed, lighting, vaccination, and production calculations; only convert when formatting a user-facing age label.

**Why:** The live LOHMANN Sandy flock was correctly dated on its placement day, but the dashboard displayed Day 0 because it formatted elapsed days without converting to the farm's inclusive day numbering.

**How to apply:** When adding flock age labels to a new screen or report, convert zero elapsed days to Day 1 and advance one day per calendar date. Do not shift underlying offsets or stored dates to fix a label.