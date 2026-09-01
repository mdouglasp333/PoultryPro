import { Router, type IRouter } from "express";
import { and, eq, asc, inArray, sql } from "drizzle-orm";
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
import { debitFundInTx, creditFundInTx } from "./transactions";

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
  const activeFlockId = req.activeFlockId;
  if (!activeFlockId) { res.status(400).json({ error: "No active flock" }); return; }
  const farmId = req.user?.farmId;
  let filter;
  if (req.query.scope === "farm" && farmId) {
    const fls = await db.select({ id: flocksTable.id }).from(flocksTable).where(eq(flocksTable.farmId, farmId));
    if (fls.length === 0) { res.json([]); return; }
    filter = inArray(expensesTable.flockId, fls.map(f => f.id));
  } else if (req.query.flockId) {
    const id = parseInt(String(req.query.flockId));
    filter = !isNaN(id) ? eq(expensesTable.flockId, id) : eq(expensesTable.flockId, activeFlockId);
  } else {
    filter = eq(expensesTable.flockId, activeFlockId);
  }
  const rows = await db.select().from(expensesTable).where(filter).orderBy(asc(expensesTable.date));
  res.json(GetExpensesResponse.parse(rows));
});

router.post("/expenses", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  const farmId = req.user?.farmId;
  if (!flockId || !farmId) { res.status(400).json({ error: "No active flock" }); return; }
  const rawBody = unwrapLegacy(req.body) as Record<string, unknown>;
  const fund: "cash_at_hand" | "donation_fund" =
    rawBody.fundSource === "donation_fund" ? "donation_fund" : "cash_at_hand";

  const parsed = CreateExpenseBody.safeParse(rawBody);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid expense body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let row: typeof expensesTable.$inferSelect;
  let overdraft = false;
  let balanceBefore = 0;

  try {
    await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(expensesTable)
        .values({ ...parsed.data, flockId })
        .returning();
      row = inserted;

      const result = await debitFundInTx(tx, {
        farmId, flockId,
        fund,
        amountUgx: parsed.data.amountUgx,
        date: parsed.data.date,
        category: parsed.data.category,
        notes: parsed.data.notes ?? undefined,
        referenceType: "expense",
        referenceId: row!.id,
      });

      balanceBefore = result.balanceBefore;
      overdraft = parsed.data.amountUgx > balanceBefore;
    });
  } catch (err) {
    req.log.error({ err }, "Failed to save expense");
    res.status(500).json({ error: "Failed to save expense." });
    return;
  }

  const fundLabel = fund === "donation_fund" ? "Donation Fund" : "Cash at Hand";
  const responseBody: Record<string, unknown> = { ...CreateExpenseResponse.parse(row!) };
  if (overdraft) {
    responseBody.warning = `${fundLabel} balance was ${balanceBefore.toLocaleString()} UGX — insufficient to cover this expense of ${Math.round(parsed.data.amountUgx).toLocaleString()} UGX. Balance is now negative.`;
    responseBody.overdraft = true;
    responseBody.cashBalanceBefore = balanceBefore;
  }
  res.json(responseBody);
});

router.put("/expenses/:id", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  const farmId = req.user?.farmId;
  if (!flockId || !farmId) { res.status(400).json({ error: "No active flock" }); return; }
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateExpenseParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const rawBody = unwrapLegacy(req.body) as Record<string, unknown>;
  const fund: "cash_at_hand" | "donation_fund" =
    rawBody.fundSource === "donation_fund" ? "donation_fund" : "cash_at_hand";

  const parsed = UpdateExpenseBody.safeParse(rawBody);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid expense body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let updatedRow: typeof expensesTable.$inferSelect | undefined;

  try {
    await db.transaction(async (tx) => {
      const [oldRow] = await tx
        .select()
        .from(expensesTable)
        .where(and(eq(expensesTable.id, params.data.id), eq(expensesTable.flockId, flockId)));

      if (!oldRow) {
        throw Object.assign(new Error("NOT_FOUND"), {});
      }

      const [row] = await tx
        .update(expensesTable)
        .set(parsed.data)
        .where(and(eq(expensesTable.id, params.data.id), eq(expensesTable.flockId, flockId)))
        .returning();

      updatedRow = row;

      if (parsed.data.amountUgx !== undefined) {
        const oldAmount = Math.round(Number(oldRow.amountUgx));
        const newAmount = Math.round(parsed.data.amountUgx);
        const delta = newAmount - oldAmount;

        if (delta !== 0) {
          const effectiveDate = parsed.data.date ?? oldRow.date;
          const effectiveCategory = parsed.data.category ?? oldRow.category;

          if (delta > 0) {
            await debitFundInTx(tx, {
              farmId, flockId,
              fund,
              amountUgx: delta,
              date: effectiveDate,
              category: effectiveCategory,
              notes: `Expense #${params.data.id} amount adjustment (+${delta.toLocaleString()} UGX)`,
            });
          } else {
            await creditFundInTx(tx, {
              farmId, flockId,
              fund,
              amountUgx: Math.abs(delta),
              date: effectiveDate,
              category: effectiveCategory,
              notes: `Expense #${params.data.id} amount adjustment (${delta.toLocaleString()} UGX)`,
              referenceType: "expense_adjustment",
              referenceId: params.data.id,
            });
          }
        }
      }
    });
  } catch (err: any) {
    if (err.message === "NOT_FOUND") {
      res.status(404).json({ error: "Expense not found" });
    } else {
      req.log.error({ err }, "Failed to update expense");
      res.status(500).json({ error: "Failed to update expense." });
    }
    return;
  }

  res.json(UpdateExpenseResponse.parse(updatedRow!));
});

router.delete("/expenses/:id", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  const flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteExpenseParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  try {
    await db.transaction(async (tx) => {
      const txRows = await tx.execute(sql`
        SELECT id, source_or_destination, amount_ugx
        FROM transactions
        WHERE reference_type = 'expense'
          AND reference_id = ${params.data.id}
           AND farm_id = ${farmId} AND flock_id = ${flockId}
        LIMIT 1
      `);
      const linked = ((txRows as any).rows ?? txRows as any[])[0];

      if (linked) {
        await tx.execute(sql`
          UPDATE balances
          SET balance_ugx = balance_ugx + ${Number(linked.amount_ugx)},
              updated_at = NOW()
           WHERE farm_id = ${farmId} AND flock_id = ${flockId}
            AND fund_source = ${linked.source_or_destination}
        `);
        await tx.execute(sql`
          DELETE FROM transactions WHERE id = ${Number(linked.id)} AND farm_id = ${farmId} AND flock_id = ${flockId}
        `);
      }

      await tx.delete(expensesTable).where(and(eq(expensesTable.id, params.data.id), eq(expensesTable.flockId, flockId)));
    });
  } catch (err) {
    req.log.error({ err }, "Failed to delete expense");
    res.status(500).json({ error: "Failed to delete expense." });
    return;
  }

  res.sendStatus(204);
});

export default router;
