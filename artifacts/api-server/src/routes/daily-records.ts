import { Router, type IRouter } from "express";
import { eq, asc } from "drizzle-orm";
import { db, dailyRecordsTable } from "@workspace/db";
import {
  GetDailyRecordsResponse,
  CreateDailyRecordBody,
  CreateDailyRecordResponse,
  UpdateDailyRecordParams,
  UpdateDailyRecordBody,
  UpdateDailyRecordResponse,
  DeleteDailyRecordParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/daily-records", async (_req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(dailyRecordsTable)
    .orderBy(asc(dailyRecordsTable.date));
  res.json(GetDailyRecordsResponse.parse(rows));
});

router.post("/daily-records", async (req, res): Promise<void> => {
  const parsed = CreateDailyRecordBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid daily record body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const existing = await db
    .select()
    .from(dailyRecordsTable)
    .where(eq(dailyRecordsTable.date, parsed.data.date));

  let row;
  if (existing.length > 0) {
    [row] = await db
      .update(dailyRecordsTable)
      .set(parsed.data)
      .where(eq(dailyRecordsTable.date, parsed.data.date))
      .returning();
  } else {
    [row] = await db.insert(dailyRecordsTable).values(parsed.data).returning();
  }
  res.json(CreateDailyRecordResponse.parse(row));
});

router.put("/daily-records/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateDailyRecordParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateDailyRecordBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid daily record body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [row] = await db
    .update(dailyRecordsTable)
    .set(parsed.data)
    .where(eq(dailyRecordsTable.id, params.data.id))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Record not found" });
    return;
  }
  res.json(UpdateDailyRecordResponse.parse(row));
});

router.delete("/daily-records/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteDailyRecordParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db
    .delete(dailyRecordsTable)
    .where(eq(dailyRecordsTable.id, params.data.id));

  res.sendStatus(204);
});

export default router;
