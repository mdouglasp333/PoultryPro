import { Router, type IRouter } from "express";
import { and, eq, desc } from "drizzle-orm";
import { db, inventoryEntriesTable } from "@workspace/db";
import {
  GetInventoryResponse,
  CreateInventoryBody,
  DeleteInventoryParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/inventory", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const filter = eq(inventoryEntriesTable.flockId, flockId);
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
