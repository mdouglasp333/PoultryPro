import { Router, type IRouter } from "express";
import { and, eq, asc, inArray } from "drizzle-orm";
import { db, expensesTable, flocksTable } from "@workspace/db";
import {
  GetExpensesResponse,
  CreateExpenseBody,
  CreateExpenseResponse,
  UpdateExpenseParams,
  UpdateExpenseBody,
  UpdateExpenseResponse,
  DeleteExpenseParams,
} from "@workspace/api-zod";
import { debitFundInTx } from "./transactions";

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
  const farmId = req.user?.farmId;
  let filter;
  if (req.query.scope === "farm" && farmId) {
    const fls = await db.select({ id: flocksTable.id }).from(flocksTable).where(eq(flocksTable.farmId, farmId));
    if (fls.length === 0) { res.json([]); return; }
    filter = inArray(expensesTable.flockId, fls.map(f => f.id));
  } else if (req.query.flockId) {
    const id = parseInt(String(req.query.flockId));
    filter = !isNaN(id) ? eq(expensesTable.flockId, id) : undefined;
  } else {
    const flockId = req.activeFlockId;
    filter = flockId ? eq(expensesTable.flockId, flockId) : undefined;
  }
  const rows = await db.select().from(expensesTable).where(filter).orderBy(asc(expensesTable.date));
  res.json(GetExpensesResponse.parse(rows));
});

router.post("/expenses", async (req, res): Promise<void> => {
  const parsed = CreateExpenseBody.safeParse(unwrapLegacy(req.body));
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid expense body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let row: typeof expensesTable.$inferSelect;
  let overdraft = false;
  let cashBalanceBefore = 0;

  try {
    await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(expensesTable)
        .values({ ...parsed.data, flockId: req.activeFlockId ?? null })
        .returning();
      row = inserted;

      const { balanceBefore } = await debitFundInTx(tx, {
        fund: "cash_at_hand",
        amountUgx: parsed.data.amountUgx,
        date: parsed.data.date,
        category: parsed.data.category,
        notes: parsed.data.notes ?? undefined,
      });

      cashBalanceBefore = balanceBefore;
      overdraft = parsed.data.amountUgx > balanceBefore;
    });
  } catch (err) {
    req.log.error({ err }, "Failed to save expense");
    res.status(500).json({ error: "Failed to save expense." });
    return;
  }

  const responseBody: Record<string, unknown> = { ...CreateExpenseResponse.parse(row!) };
  if (overdraft) {
    responseBody.warning = `Cash at Hand balance was ${cashBalanceBefore.toLocaleString()} UGX — insufficient to cover this expense of ${Math.round(parsed.data.amountUgx).toLocaleString()} UGX. Balance is now negative.`;
    responseBody.overdraft = true;
    responseBody.cashBalanceBefore = cashBalanceBefore;
  }
  res.json(responseBody);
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
