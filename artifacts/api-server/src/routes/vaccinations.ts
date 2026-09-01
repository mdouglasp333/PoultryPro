import { Router, type IRouter } from "express";
import { and, eq, asc } from "drizzle-orm";
import { db, vaccinationsTable, flocksTable } from "@workspace/db";
import {
  GetVaccinationScheduleResponse,
  UpdateVaccinationEntryBody,
  UpdateVaccinationEntryResponse,
} from "@workspace/api-zod";
import { TtlCache } from "../lib/cache";

const router: IRouter = Router();

/** Cache vaccination schedule per flockId for 5 minutes (changes rarely). */
export const vaccinationCache = new TtlCache<unknown>(5 * 60_000);

const LAYER_DEFAULT_VACCINATIONS = [
  // ── Fixed schedule (Day 1 – Week 24) ────────────────────────────────────────
  { dayOffset: 1,   ageLabel: "Day 1",    vaccine: "Mareks",                          method: "S/C Injection",                        notes: "Administered at hatchery" },
  { dayOffset: 7,   ageLabel: "Day 7",    vaccine: "Newcastle + IB",                  method: "Drinking Water / Eye Drop / Spray",     notes: "Done at the farm" },
  { dayOffset: 10,  ageLabel: "Day 10",   vaccine: "Gumboro Intermediate Plus — 1st Dose", method: "Drinking Water",                  notes: "Done at the farm" },
  { dayOffset: 17,  ageLabel: "Day 17",   vaccine: "Gumboro Intermediate Plus — 2nd Dose", method: "Drinking Water",                  notes: "Done at the farm" },
  { dayOffset: 21,  ageLabel: "Day 21",   vaccine: "Infectious Bronchitis",            method: "Coarse Spray",                         notes: "Done at the farm" },
  { dayOffset: 27,  ageLabel: "Day 27",   vaccine: "Newcastle",                        method: "Drinking Water / Eye Drop / Spray",    notes: "Done at the farm" },
  { dayOffset: 42,  ageLabel: "Week 6",   vaccine: "Fowl Pox",                         method: "Wing Web Stab",                        notes: "Done at the farm" },
  { dayOffset: 43,  ageLabel: "Week 6",   vaccine: "Dewormer",                         method: "Drinking Water",                       notes: "Done at the farm" },
  { dayOffset: 49,  ageLabel: "Week 7",   vaccine: "Newcastle + IB",                   method: "Eye Drop / Spray",                     notes: "Done at the farm" },
  { dayOffset: 50,  ageLabel: "Week 7",   vaccine: "Infectious Coryza — 1st Dose",     method: "S/C Injection",                        notes: "Done at the farm" },
  { dayOffset: 56,  ageLabel: "Week 8",   vaccine: "Anti-Coccidial",                   method: "Drinking Water",                       notes: "Done at the farm" },
  { dayOffset: 63,  ageLabel: "Week 9",   vaccine: "Fowl Typhoid",                     method: "S/C Injection / Intramuscular",         notes: "Done at the farm" },
  { dayOffset: 70,  ageLabel: "Week 10",  vaccine: "Dewormer",                         method: "Drinking Water",                       notes: "Done at the farm" },
  { dayOffset: 71,  ageLabel: "Week 10",  vaccine: "De-beak",                          method: "De-beak",                              notes: "Done at the farm" },
  { dayOffset: 77,  ageLabel: "Week 11",  vaccine: "Newcastle",                        method: "Eye Drop / Spray / Drinking Water",     notes: "Done at the farm" },
  { dayOffset: 84,  ageLabel: "Week 12",  vaccine: "Infectious Coryza — 2nd Dose",     method: "S/C Injection",                        notes: "Done at the farm" },
  { dayOffset: 98,  ageLabel: "Week 14",  vaccine: "Mycoplasma",                       method: "S/C Injection / Intramuscular",         notes: "Done at the farm" },
  { dayOffset: 105, ageLabel: "Week 15",  vaccine: "Newcastle",                        method: "Eye Drop / Spray / Drinking Water",     notes: "Done at the farm" },
  { dayOffset: 112, ageLabel: "Week 16",  vaccine: "Dewormer",                         method: "Drinking Water",                       notes: "Done at the farm" },
  { dayOffset: 113, ageLabel: "Week 16",  vaccine: "Infectious Bronchitis",            method: "Fine Spray",                           notes: "Done at the farm" },
  { dayOffset: 126, ageLabel: "Week 18",  vaccine: "Anti-Coccidial",                   method: "Drinking Water",                       notes: "Done at the farm" },
  { dayOffset: 140, ageLabel: "Week 20",  vaccine: "Newcastle + IB",                   method: "Eye Drop / Spray / Drinking Water",     notes: "Done at the farm" },
  { dayOffset: 168, ageLabel: "Week 24",  vaccine: "Newcastle + IB",                   method: "Eye Drop / Spray / Drinking Water",     notes: "Done at the farm" },
  // ── NCD + IB + Dewormer every 5 weeks from Week 29 onwards ──────────────────
  { dayOffset: 203, ageLabel: "Week 29",  vaccine: "Newcastle + IB",  method: "Eye Drop / Spray / Drinking Water", notes: "Repeat every 5–6 weeks" },
  { dayOffset: 204, ageLabel: "Week 29",  vaccine: "Dewormer",        method: "Drinking Water",                   notes: "Repeat every 5–6 weeks" },
  { dayOffset: 238, ageLabel: "Week 34",  vaccine: "Newcastle + IB",  method: "Eye Drop / Spray / Drinking Water", notes: "Repeat every 5–6 weeks" },
  { dayOffset: 239, ageLabel: "Week 34",  vaccine: "Dewormer",        method: "Drinking Water",                   notes: "Repeat every 5–6 weeks" },
  { dayOffset: 273, ageLabel: "Week 39",  vaccine: "Newcastle + IB",  method: "Eye Drop / Spray / Drinking Water", notes: "Repeat every 5–6 weeks" },
  { dayOffset: 274, ageLabel: "Week 39",  vaccine: "Dewormer",        method: "Drinking Water",                   notes: "Repeat every 5–6 weeks" },
  { dayOffset: 308, ageLabel: "Week 44",  vaccine: "Newcastle + IB",  method: "Eye Drop / Spray / Drinking Water", notes: "Repeat every 5–6 weeks" },
  { dayOffset: 309, ageLabel: "Week 44",  vaccine: "Dewormer",        method: "Drinking Water",                   notes: "Repeat every 5–6 weeks" },
  { dayOffset: 343, ageLabel: "Week 49",  vaccine: "Newcastle + IB",  method: "Eye Drop / Spray / Drinking Water", notes: "Repeat every 5–6 weeks" },
  { dayOffset: 344, ageLabel: "Week 49",  vaccine: "Dewormer",        method: "Drinking Water",                   notes: "Repeat every 5–6 weeks" },
  { dayOffset: 378, ageLabel: "Week 54",  vaccine: "Newcastle + IB",  method: "Eye Drop / Spray / Drinking Water", notes: "Repeat every 5–6 weeks" },
  { dayOffset: 379, ageLabel: "Week 54",  vaccine: "Dewormer",        method: "Drinking Water",                   notes: "Repeat every 5–6 weeks" },
  { dayOffset: 413, ageLabel: "Week 59",  vaccine: "Newcastle + IB",  method: "Eye Drop / Spray / Drinking Water", notes: "Repeat every 5–6 weeks" },
  { dayOffset: 414, ageLabel: "Week 59",  vaccine: "Dewormer",        method: "Drinking Water",                   notes: "Repeat every 5–6 weeks" },
  { dayOffset: 448, ageLabel: "Week 64",  vaccine: "Newcastle + IB",  method: "Eye Drop / Spray / Drinking Water", notes: "Repeat every 5–6 weeks" },
  { dayOffset: 449, ageLabel: "Week 64",  vaccine: "Dewormer",        method: "Drinking Water",                   notes: "Repeat every 5–6 weeks" },
];

const BROILER_DEFAULT_VACCINATIONS = [
  {
    dayOffset: 1,
    ageLabel: "Day 1",
    vaccine: "Newcastle Disease (ND) + Infectious Bronchitis (IB) + Gumboro (IBD)",
    method: "SC / Coarse Spray",
    notes: "Administered at hatchery; Use INNOVAX ND-IBD, MA5+CLONE 30, IB 4-91 or Gallivac IBD",
  },
  {
    dayOffset: 7,
    ageLabel: "Day 7",
    vaccine: "Newcastle Disease + Infectious Bronchitis (LaSota + H120)",
    method: "Eye Drop",
    notes: "Done at the farm; Withhold water 1hr before; Use LaSota ND + IB H120",
  },
  {
    dayOffset: 10,
    ageLabel: "Day 10",
    vaccine: "Gumboro (IBD) — First Dose",
    method: "Drinking Water",
    notes: "Done at the farm; Withhold water 1–2 hr before; Use IBD S706 or Bursavac",
  },
  {
    dayOffset: 14,
    ageLabel: "Day 14",
    vaccine: "Newcastle Disease + Infectious Bronchitis Booster",
    method: "Drinking Water",
    notes: "Done at the farm; Use LaSota ND + IB 4-91; Ensure clean drinkers",
  },
  {
    dayOffset: 18,
    ageLabel: "Day 18",
    vaccine: "Gumboro (IBD) — Booster",
    method: "Drinking Water",
    notes: "Done at the farm; Second IBD dose for solid immunity; Use IBD S706",
  },
  {
    dayOffset: 28,
    ageLabel: "Day 28",
    vaccine: "Newcastle Disease (Clone 30)",
    method: "Eye Drop / Drinking Water",
    notes: "Done at the farm; Use ND Clone 30; Critical for pre-harvest immunity",
  },
  {
    dayOffset: 35,
    ageLabel: "Day 35",
    vaccine: "Newcastle Disease — Final Boost (LaSota)",
    method: "Drinking Water",
    notes: "Done at the farm; Final ND boost before harvest; Ensure clean drinkers",
  },
];

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

router.get("/vaccination-schedule", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const cacheKey = String(flockId);

  const hit = vaccinationCache.get(cacheKey);
  if (hit) {
    res.json(hit);
    return;
  }

  let startDate = new Date().toISOString().split("T")[0];
  let birdType = "layer";
  {
    const [flock] = await db.select().from(flocksTable).where(eq(flocksTable.id, flockId)).limit(1);
    if (flock) {
      startDate = flock.startDate;
      birdType = (flock as any).birdType ?? "layer";
    }
  }

  const filter = eq(vaccinationsTable.flockId, flockId);
  const dbRows = await db
    .select()
    .from(vaccinationsTable)
    .where(filter)
    .orderBy(asc(vaccinationsTable.dayOffset));

  const defaults = birdType === "broiler" ? BROILER_DEFAULT_VACCINATIONS : LAYER_DEFAULT_VACCINATIONS;

  let payload;
  if (dbRows.length === 0) {
    const today = new Date();
    const start = new Date(startDate);
    const toInsert = defaults.map((v) => {
      const dueDate = new Date(start);
      dueDate.setDate(dueDate.getDate() + v.dayOffset - 1);
      const alreadyPast = dueDate <= today;
      return {
        ...v,
        flockId,
        done: alreadyPast,
      };
    });
    const inserted = await db.insert(vaccinationsTable).values(toInsert).returning();
    const result = inserted.map((row) => ({
      ...row,
      dueDate: addDays(startDate, row.dayOffset - 1),
    }));
    payload = GetVaccinationScheduleResponse.parse(result);
  } else {
    const result = dbRows.map((row) => ({
      ...row,
      dueDate: addDays(startDate, row.dayOffset - 1),
    }));
    payload = GetVaccinationScheduleResponse.parse(result);
  }

  vaccinationCache.set(cacheKey, payload);
  res.json(payload);
});

router.put("/vaccination-schedule", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const parsed = UpdateVaccinationEntryBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid vaccination body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [row] = await db
    .update(vaccinationsTable)
    .set({ done: parsed.data.done })
    .where(and(eq(vaccinationsTable.id, parsed.data.id), eq(vaccinationsTable.flockId, flockId)))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Vaccination entry not found" });
    return;
  }

  vaccinationCache.delete(String(flockId));

  let startDate = new Date().toISOString().split("T")[0];
  if (flockId) {
    const [flock] = await db.select().from(flocksTable).where(eq(flocksTable.id, flockId)).limit(1);
    if (flock) startDate = flock.startDate;
  }

  res.json(
    UpdateVaccinationEntryResponse.parse({
      ...row,
      dueDate: addDays(startDate, row.dayOffset - 1),
    })
  );
});

export default router;
