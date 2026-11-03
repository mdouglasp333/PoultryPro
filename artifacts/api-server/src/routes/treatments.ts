import { Router, type IRouter } from "express";
import { and, desc, eq, gte } from "drizzle-orm";
import { db, treatmentsTable } from "@workspace/db";

const router: IRouter = Router();

function today(): string {
  return new Date().toISOString().split("T")[0];
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

router.get("/treatments", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) {
    res.status(400).json({ error: "No active flock" });
    return;
  }
  const rows = await db
    .select()
    .from(treatmentsTable)
    .where(eq(treatmentsTable.flockId, flockId))
    .orderBy(desc(treatmentsTable.treatmentDate), desc(treatmentsTable.id));
  res.json(rows);
});

router.get("/treatments/active-status", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) {
    res.status(400).json({ error: "No active flock" });
    return;
  }
  const [row] = await db
    .select()
    .from(treatmentsTable)
    .where(
      and(
        eq(treatmentsTable.flockId, flockId),
        gte(treatmentsTable.withdrawalEndDate, today()),
      ),
    )
    .orderBy(desc(treatmentsTable.withdrawalEndDate))
    .limit(1);

  if (!row) {
    res.json({ active: false });
    return;
  }

  const msLeft = new Date(row.withdrawalEndDate + "T00:00:00Z").getTime()
    - new Date(today() + "T00:00:00Z").getTime();
  const daysRemaining = Math.max(0, Math.ceil(msLeft / 86400000));

  res.json({
    active: true,
    medicine: row.medicine,
    withdrawalEndDate: row.withdrawalEndDate,
    daysRemaining,
  });
});

router.post("/treatments", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) {
    res.status(400).json({ error: "No active flock" });
    return;
  }

  const {
    treatmentDate,
    medicine,
    reason,
    birdsTreated,
    dose,
    route,
    withdrawalDays,
    costUgx,
    notes,
  } = req.body ?? {};

  if (
    typeof treatmentDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(treatmentDate) ||
    typeof medicine !== "string" ||
    medicine.trim().length === 0 ||
    typeof withdrawalDays !== "number" ||
    withdrawalDays < 0
  ) {
    res.status(400).json({
      error: "Provide treatmentDate, medicine and a withdrawal period of 0 or more days.",
    });
    return;
  }

  const withdrawalEndDate = addDays(treatmentDate, withdrawalDays);

  const [row] = await db
    .insert(treatmentsTable)
    .values({
      flockId,
      treatmentDate,
      medicine: medicine.trim(),
      reason: typeof reason === "string" && reason.trim() ? reason.trim() : null,
      birdsTreated: typeof birdsTreated === "number" && birdsTreated > 0 ? birdsTreated : null,
      dose: typeof dose === "string" && dose.trim() ? dose.trim() : null,
      route: typeof route === "string" && route.trim() ? route.trim() : null,
      withdrawalDays,
      withdrawalEndDate,
      costUgx: typeof costUgx === "number" && costUgx >= 0 ? costUgx : null,
      notes: typeof notes === "string" && notes.trim() ? notes.trim() : null,
    })
    .returning();

  res.status(201).json(row);
});

router.put("/treatments/:id", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) {
    res.status(400).json({ error: "No active flock" });
    return;
  }

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const {
    treatmentDate,
    medicine,
    reason,
    birdsTreated,
    dose,
    route,
    withdrawalDays,
    costUgx,
    notes,
  } = req.body ?? {};

  if (
    typeof treatmentDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(treatmentDate) ||
    typeof medicine !== "string" ||
    medicine.trim().length === 0 ||
    typeof withdrawalDays !== "number" ||
    withdrawalDays < 0
  ) {
    res.status(400).json({
      error: "Provide treatmentDate, medicine and a withdrawal period of 0 or more days.",
    });
    return;
  }

  const withdrawalEndDate = addDays(treatmentDate, withdrawalDays);

  const [row] = await db
    .update(treatmentsTable)
    .set({
      treatmentDate,
      medicine: medicine.trim(),
      reason: typeof reason === "string" && reason.trim() ? reason.trim() : null,
      birdsTreated: typeof birdsTreated === "number" && birdsTreated > 0 ? birdsTreated : null,
      dose: typeof dose === "string" && dose.trim() ? dose.trim() : null,
      route: typeof route === "string" && route.trim() ? route.trim() : null,
      withdrawalDays,
      withdrawalEndDate,
      costUgx: typeof costUgx === "number" && costUgx >= 0 ? costUgx : null,
      notes: typeof notes === "string" && notes.trim() ? notes.trim() : null,
    })
    .where(and(eq(treatmentsTable.id, id), eq(treatmentsTable.flockId, flockId)))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Treatment not found" });
    return;
  }

  res.json(row);
});

router.delete("/treatments/:id", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) {
    res.status(400).json({ error: "No active flock" });
    return;
  }

  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const [row] = await db
    .delete(treatmentsTable)
    .where(and(eq(treatmentsTable.id, id), eq(treatmentsTable.flockId, flockId)))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Treatment not found" });
    return;
  }

  res.json({ ok: true });
});

export default router;
