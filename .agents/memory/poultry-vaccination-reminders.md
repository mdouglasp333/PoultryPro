---
name: PoultryPro vaccination reminders
description: Dashboard "next due" vaccine/dewormer reminders must derive from the vaccinations table, not a separate hardcoded cycle.
---

The dashboard's Newcastle+IB and Dewormer "next due" reminder banners must be computed by querying the `vaccinations` table for the flock (ordered by `dayOffset`) and picking the first row where `vaccine` matches, `done` is false, and the computed due date is >= today. Do not reintroduce a separately hardcoded interval (e.g. "every 8 weeks", "every 3 months") — the real schedule's cadence varies (e.g. 35-day/5-week cycles after Week 20) and a hardcoded formula will silently drift out of sync with the Vaccination Calendar, causing the reminder to show a different date than the calendar.

**Why:** A hardcoded independent cycle (56-day from day 160 for NCD+IB, 91-day from day 48 for deworming) was found computing a different date than the actual schedule table, causing a user-visible discrepancy between the dashboard reminder and the Vaccination Calendar.

**How to apply:** When touching `summary.ts` reminder logic, always skip overdue (past-due, not-done) rows — those belong to the separate "missed" list — and only surface the next upcoming (today-or-future) undone row as the "next due" reminder.
