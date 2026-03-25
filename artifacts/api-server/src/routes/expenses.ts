import { Router, type IRouter } from "express";
import { and, eq, asc } from "drizzle-orm";
import { db, expensesTable } from "@workspace/db";
import {
  GetExpensesResponse,
  CreateExpenseBody,
  CreateExpenseResponse,
  UpdateExpenseParams,
  UpdateExpenseBody,
  UpdateExpenseResponse,
  DeleteExpenseParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

// Handles legacy offline-queue format where body was wrapped as { data: {...} }
function unwrapLegacy(body: unknown): unknown {
  if (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    "data" in (body as object) &&
    !("date" in (body as object))
  ) {
    return (body as { data: unknown }).data;
  }
  return body;
}

router.get("/expenses", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  const filter = flockId ? eq(expensesTable.flockId, flockId) : undefined;
  const rows = await db
    .select()
    .from(expensesTable)
    .where(filter)
    .orderBy(asc(expensesTable.date));
  res.json(GetExpensesResponse.parse(rows));
});

router.post("/expenses", async (req, res): Promise<void> => {
  const parsed = CreateExpenseBody.safeParse(unwrapLegacy(req.body));
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid expense body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [row] = await db
    .insert(expensesTable)
    .values({ ...parsed.data, flockId: req.activeFlockId ?? null })
    .returning();
  res.json(CreateExpenseResponse.parse(row));
});

router.put("/expenses/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateExpenseParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateExpenseBody.safeParse(unwrapLegacy(req.body));
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid expense body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [row] = await db
    .update(expensesTable)
    .set(parsed.data)
    .where(eq(expensesTable.id, params.data.id))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Expense not found" });
    return;
  }
  res.json(UpdateExpenseResponse.parse(row));
});

router.delete("/expenses/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteExpenseParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db.delete(expensesTable).where(eq(expensesTable.id, params.data.id));
  res.sendStatus(204);
});

export default router;
