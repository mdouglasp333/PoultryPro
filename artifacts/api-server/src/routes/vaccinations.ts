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
  // ── Fixed schedule (Day 1 – Week 18) ────────────────────────────────────────
  {
    dayOffset: 1,
    ageLabel: "Day 1",
    vaccine: "Marek's Disease (HVT & ND) + Rispense; Newcastle (NCD) + Infectious Bronchitis (IB)",
    method: "S/C Injectable; Spray",
    notes: "Administered at hatchery",
  },
  {
    dayOffset: 7,
    ageLabel: "Day 7",
    vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)",
    method: "Spray / Eye Drop",
    notes: "Done at the farm",
  },
  {
    dayOffset: 11,
    ageLabel: "Day 10–12",
    vaccine: "Gumboro (IBD) — 1st Dose",
    method: "Drinking Water",
    notes: "Done at the farm",
  },
  {
    dayOffset: 18,
    ageLabel: "Day 18",
    vaccine: "Gumboro (IBD) — 2nd Dose",
    method: "Drinking Water",
    notes: "Done at the farm",
  },
  {
    dayOffset: 21,
    ageLabel: "Day 21",
    vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB) + IB Primer/491",
    method: "Spray / Eye Drop / Drinking Water",
    notes: "Done at the farm",
  },
  {
    dayOffset: 35,
    ageLabel: "Week 5",
    vaccine: "Fowl Pox",
    method: "Wing Stab",
    notes: "Done at the farm",
  },
  {
    dayOffset: 56,
    ageLabel: "Week 8",
    vaccine: "Fowl Typhoid — 1st Dose",
    method: "Breast Muscle (Intramuscular)",
    notes: "Done at the farm",
  },
  {
    dayOffset: 84,
    ageLabel: "Week 12",
    vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)",
    method: "Spray / Drinking Water / Eye Drop",
    notes: "Done at the farm",
  },
  {
    dayOffset: 98,
    ageLabel: "Week 14",
    vaccine: "Fowl Typhoid — Booster Dose",
    method: "Breast Muscle (Intramuscular)",
    notes: "Done at the farm",
  },
  {
    dayOffset: 99,
    ageLabel: "Week 14",
    vaccine: "Infectious Coryza",
    method: "Subcutaneous",
    notes: "Done at the farm",
  },
  {
    dayOffset: 100,
    ageLabel: "Week 14",
    vaccine: "Deworming",
    method: "Drinking Water",
    notes: "Done at the farm",
  },
  {
    dayOffset: 119,
    ageLabel: "Week 17",
    vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)",
    method: "Spray / Drinking Water / Eye Drop",
    notes: "Done at the farm",
  },
  {
    dayOffset: 126,
    ageLabel: "Week 18",
    vaccine: "Deworming",
    method: "Drinking Water",
    notes: "Done at the farm",
  },
  // ── NCD + IB every 4 weeks from Week 21 onwards ─────────────────────────────
  { dayOffset: 147, ageLabel: "Week 21", vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)", method: "Spray / Drinking Water / Eye Drop", notes: "Repeat every 4 weeks" },
  { dayOffset: 175, ageLabel: "Week 25", vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)", method: "Spray / Drinking Water / Eye Drop", notes: "Repeat every 4 weeks" },
  { dayOffset: 203, ageLabel: "Week 29", vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)", method: "Spray / Drinking Water / Eye Drop", notes: "Repeat every 4 weeks" },
  { dayOffset: 231, ageLabel: "Week 33", vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)", method: "Spray / Drinking Water / Eye Drop", notes: "Repeat every 4 weeks" },
  { dayOffset: 259, ageLabel: "Week 37", vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)", method: "Spray / Drinking Water / Eye Drop", notes: "Repeat every 4 weeks" },
  { dayOffset: 287, ageLabel: "Week 41", vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)", method: "Spray / Drinking Water / Eye Drop", notes: "Repeat every 4 weeks" },
  { dayOffset: 315, ageLabel: "Week 45", vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)", method: "Spray / Drinking Water / Eye Drop", notes: "Repeat every 4 weeks" },
  { dayOffset: 343, ageLabel: "Week 49", vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)", method: "Spray / Drinking Water / Eye Drop", notes: "Repeat every 4 weeks" },
  { dayOffset: 371, ageLabel: "Week 53", vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)", method: "Spray / Drinking Water / Eye Drop", notes: "Repeat every 4 weeks" },
  { dayOffset: 399, ageLabel: "Week 57", vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)", method: "Spray / Drinking Water / Eye Drop", notes: "Repeat every 4 weeks" },
  { dayOffset: 427, ageLabel: "Week 61", vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)", method: "Spray / Drinking Water / Eye Drop", notes: "Repeat every 4 weeks" },
  { dayOffset: 455, ageLabel: "Week 65", vaccine: "Newcastle (NCD) + Infectious Bronchitis (IB)", method: "Spray / Drinking Water / Eye Drop", notes: "Repeat every 4 weeks" },
  // ── IB Primer/491 every 6 weeks from Week 27 onwards ────────────────────────
  { dayOffset: 189, ageLabel: "Week 27", vaccine: "IB Primer/491", method: "Spray", notes: "Repeat every 6 weeks" },
  { dayOffset: 231, ageLabel: "Week 33", vaccine: "IB Primer/491", method: "Spray", notes: "Repeat every 6 weeks" },
  { dayOffset: 273, ageLabel: "Week 39", vaccine: "IB Primer/491", method: "Spray", notes: "Repeat every 6 weeks" },
  { dayOffset: 315, ageLabel: "Week 45", vaccine: "IB Primer/491", method: "Spray", notes: "Repeat every 6 weeks" },
  { dayOffset: 357, ageLabel: "Week 51", vaccine: "IB Primer/491", method: "Spray", notes: "Repeat every 6 weeks" },
  { dayOffset: 399, ageLabel: "Week 57", vaccine: "IB Primer/491", method: "Spray", notes: "Repeat every 6 weeks" },
  { dayOffset: 441, ageLabel: "Week 63", vaccine: "IB Primer/491", method: "Spray", notes: "Repeat every 6 weeks" },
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
  const cacheKey = String(flockId ?? "none");

  const hit = vaccinationCache.get(cacheKey);
  if (hit) {
    res.json(hit);
    return;
  }

  let startDate = new Date().toISOString().split("T")[0];
  let birdType = "layer";
  if (flockId) {
    const [flock] = await db.select().from(flocksTable).where(eq(flocksTable.id, flockId)).limit(1);
    if (flock) {
      startDate = flock.startDate;
      birdType = (flock as any).birdType ?? "layer";
    }
  }

  const filter = flockId ? eq(vaccinationsTable.flockId, flockId) : undefined;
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
        flockId: flockId ?? null,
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
  const parsed = UpdateVaccinationEntryBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid vaccination body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [row] = await db
    .update(vaccinationsTable)
    .set({ done: parsed.data.done })
    .where(eq(vaccinationsTable.id, parsed.data.id))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Vaccination entry not found" });
    return;
  }

  const flockId = req.activeFlockId;
  vaccinationCache.delete(String(flockId ?? "none"));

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
