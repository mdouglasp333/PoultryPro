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

const DEFAULT_VACCINATIONS = [
  {
    dayOffset: 1,
    ageLabel: "Day 1",
    vaccine: "Marek's Disease (MD), Newcastle Disease (NCD), Gumboro (IBD), Infectious Bronchitis (IB)",
    method: "SC, SC, Coarse Spray, Coarse Spray",
    notes: "Administered at hatchery; Use RISMAVAC (HVT+RISPENS), INNOVAX ND-IBD, UNIVAX BD, MA5+CLONE 30 & IB 4-91",
  },
  {
    dayOffset: 14,
    ageLabel: "Week 2",
    vaccine: "Gumboro (IBD)",
    method: "Drinking Water",
    notes: "Done at the farm; Use IBD Vaccine",
  },
  {
    dayOffset: 28,
    ageLabel: "Week 4",
    vaccine: "Newcastle + Infectious Bronchitis",
    method: "Coarse Spray/Eye Drop Spray/Drinking Water",
    notes: "Done at the farm; Use MA5+ND CLONE 30 & IB 4-91",
  },
  {
    dayOffset: 42,
    ageLabel: "Week 6",
    vaccine: "Fowl Pox",
    method: "Wing Web",
    notes: "Done at the farm; Use Fowl Pox Vaccine",
  },
  {
    dayOffset: 56,
    ageLabel: "Week 8",
    vaccine: "Fowl Typhoid",
    method: "Intramuscular Injection",
    notes: "Done at the farm; Use Inactivated Salmonella Vaccine (SE+ST+SG Strains)",
  },
  {
    dayOffset: 63,
    ageLabel: "Week 9",
    vaccine: "Newcastle + Infectious Bronchitis + Dewormers",
    method: "Coarse Spray/Eye Drop Spray/Drinking Water",
    notes: "Done at the farm; Use MA5+ND CLONE 30 & IB 4-91",
  },
  {
    dayOffset: 98,
    ageLabel: "Week 14",
    vaccine: "Fowl Typhoid 2",
    method: "Intramuscular Injection",
    notes: "Done at the farm; Use Inactivated Salmonella Vaccine (SE+ST+SG)",
  },
  {
    dayOffset: 105,
    ageLabel: "Week 15",
    vaccine: "Newcastle Disease, Infectious Bronchitis + Dewormers",
    method: "Coarse Spray/Eye Drop Spray/Drinking Water Oral/Eye Drop",
    notes: "Done at the farm; Use ND CLONE 30+ MA5. NCD+IB repeats every 8 weeks after this. Deworming repeats every 3 months after week 7.",
  },
];

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

router.get("/vaccination-schedule", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  const cacheKey = String(flockId ?? "none");

  const hit = vaccinationCache.get(cacheKey);
  if (hit) {
    res.json(hit);
    return;
  }

  let startDate = new Date().toISOString().split("T")[0];
  if (flockId) {
    const [flock] = await db.select().from(flocksTable).where(eq(flocksTable.id, flockId)).limit(1);
    if (flock) startDate = flock.startDate;
  }

  const filter = flockId ? eq(vaccinationsTable.flockId, flockId) : undefined;
  const dbRows = await db
    .select()
    .from(vaccinationsTable)
    .where(filter)
    .orderBy(asc(vaccinationsTable.dayOffset));

  let payload;
  if (dbRows.length === 0) {
    const toInsert = DEFAULT_VACCINATIONS.map((v) => ({
      ...v,
      flockId: flockId ?? null,
      done: v.dayOffset <= 28,
    }));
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
