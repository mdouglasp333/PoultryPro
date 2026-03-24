import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, flockTable } from "@workspace/db";
import {
  GetFlockResponse,
  UpdateFlockBody,
  UpdateFlockResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/flock", async (req, res): Promise<void> => {
  const rows = await db.select().from(flockTable).limit(1);
  if (rows.length === 0) {
    res.status(404).json({ error: "No flock configured" });
    return;
  }
  res.json(GetFlockResponse.parse(rows[0]));
});

router.put("/flock", async (req, res): Promise<void> => {
  const parsed = UpdateFlockBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid flock body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const existing = await db.select().from(flockTable).limit(1);
  if (existing.length === 0) {
    const [row] = await db.insert(flockTable).values(parsed.data).returning();
    res.json(UpdateFlockResponse.parse(row));
    return;
  }
  const [row] = await db
    .update(flockTable)
    .set(parsed.data)
    .where(eq(flockTable.id, existing[0].id))
    .returning();
  res.json(UpdateFlockResponse.parse(row));
});

export default router;
