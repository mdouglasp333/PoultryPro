import { Router, type IRouter } from "express";
import { and, eq, desc, inArray } from "drizzle-orm";
import { db, inventoryEntriesTable, flocksTable } from "@workspace/db";
import {
  GetInventoryResponse,
  CreateInventoryBody,
  DeleteInventoryParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/inventory", async (req, res): Promise<void> => {
  const activeFlockId = req.activeFlockId;
  if (!activeFlockId) { res.status(400).json({ error: "No active flock" }); return; }
  const farmId = req.user?.farmId;

  let filter;
  if (req.query.scope === "farm" && farmId) {
    const fls = await db.select({ id: flocksTable.id }).from(flocksTable).where(eq(flocksTable.farmId, farmId));
    if (fls.length === 0) { res.json([]); return; }
    filter = inArray(inventoryEntriesTable.flockId, fls.map(f => f.id));
  } else if (req.query.flockId) {
    const id = parseInt(String(req.query.flockId));
    const [flock] = !isNaN(id) && farmId
      ? await db.select({ id: flocksTable.id }).from(flocksTable).where(and(eq(flocksTable.id, id), eq(flocksTable.farmId, farmId))).limit(1)
      : [];
    filter = flock ? eq(inventoryEntriesTable.flockId, flock.id) : eq(inventoryEntriesTable.flockId, activeFlockId);
  } else {
    filter = eq(inventoryEntriesTable.flockId, activeFlockId);
  }

  const rows = await db
    .select()
    .from(inventoryEntriesTable)
    .where(filter)
    .orderBy(desc(inventoryEntriesTable.date), desc(inventoryEntriesTable.createdAt));
  const serialized = rows.map(r => ({
    ...r,
    date: typeof r.date === "string" ? r.date : (r.date as Date).toISOString().split("T")[0],
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
  }));
  res.json(GetInventoryResponse.parse(serialized));
});

router.post("/inventory", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const parsed = CreateInventoryBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid inventory body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [row] = await db
    .insert(inventoryEntriesTable)
    .values({ ...parsed.data, flockId })
    .returning();
  res.json(row);
});

router.delete("/inventory/:id", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteInventoryParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await db.delete(inventoryEntriesTable).where(and(eq(inventoryEntriesTable.id, params.data.id), eq(inventoryEntriesTable.flockId, flockId)));
  res.sendStatus(204);
});

export default router;
