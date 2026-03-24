import { Router, type IRouter } from "express";
import { eq, asc } from "drizzle-orm";
import { db, vaccinationsTable, flockTable } from "@workspace/db";
import {
  GetVaccinationScheduleResponse,
  UpdateVaccinationEntryBody,
  UpdateVaccinationEntryResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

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
    dayOffset: 49,
    ageLabel: "Week 7",
    vaccine: "Dewormers",
    method: "Oral/Drinking Water",
    notes: "First deworming dose; repeat every 8 weeks",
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
    notes: "Done at the farm; Use ND CLONE 30+ MA5",
  },
  // Recurring every 8 weeks from week 23: NCD+IB (after week 15 dose) + Deworming (after week 7 dose)
  ...[23, 31, 39, 47, 55, 63, 71, 79].map((week) => ({
    dayOffset: week * 7,
    ageLabel: `Week ${week}`,
    vaccine: "Newcastle + Infectious Bronchitis + Dewormers",
    method: "Coarse Spray/Eye Drop Spray/Drinking Water",
    notes: `Recurring every 8 weeks — NCD+IB (after week 15 dose) and Deworming (after week 7 dose)`,
  })),
];

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

router.get("/vaccination-schedule", async (req, res): Promise<void> => {
  const flockRows = await db.select().from(flockTable).limit(1);
  const startDate = flockRows[0]?.startDate ?? new Date().toISOString().split("T")[0];

  const dbRows = await db.select().from(vaccinationsTable).orderBy(asc(vaccinationsTable.dayOffset));

  if (dbRows.length === 0) {
    const toInsert = DEFAULT_VACCINATIONS.map((v) => ({
      ...v,
      done: v.dayOffset <= 28,
    }));
    const inserted = await db.insert(vaccinationsTable).values(toInsert).returning();
    const result = inserted.map((row) => ({
      ...row,
      dueDate: addDays(startDate, row.dayOffset - 1),
    }));
    res.json(GetVaccinationScheduleResponse.parse(result));
    return;
  }

  const result = dbRows.map((row) => ({
    ...row,
    dueDate: addDays(startDate, row.dayOffset - 1),
  }));
  res.json(GetVaccinationScheduleResponse.parse(result));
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

  const flockRows = await db.select().from(flockTable).limit(1);
  const startDate = flockRows[0]?.startDate ?? new Date().toISOString().split("T")[0];

  res.json(
    UpdateVaccinationEntryResponse.parse({
      ...row,
      dueDate: addDays(startDate, row.dayOffset - 1),
    })
  );
});

export default router;
