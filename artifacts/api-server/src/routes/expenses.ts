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
import {
  TRANSFER_CATEGORY, validReceiver, createTransferInTx, getTransferForExpense,
  removeTransferInTx, updateTransferInTx, type TransferResult,
} from "../lib/flock-transfers";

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

/** Past expenses that were moved out of "Other"/"Utilities" when categories were grouped. */
router.get("/expenses-regrouped", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.json([]); return; }
  try {
    const r = await db.execute<{ id: number; date: string; amount_ugx: number; notes: string | null; category: string; was: string; flock: string }>(sql`
      SELECT e.id, e.date::text AS date, e.amount_ugx, e.notes, e.category, e.category_before_regroup AS was, f.name AS flock
      FROM expenses e JOIN flocks f ON f.id = e.flock_id
      WHERE f.farm_id = ${farmId} AND e.category_before_regroup IS NOT NULL
      ORDER BY e.date DESC, e.id DESC
    `);
    res.json(r.rows.map((x) => ({ id: Number(x.id), date: x.date, amountUgx: Number(x.amount_ugx), notes: x.notes, category: x.category, was: x.was, flock: x.flock })));
  } catch {
    res.json([]); // column not created yet
  }
});

router.get("/expenses", async (req, res): Promise<void> => {
  const activeFlockId = req.activeFlockId;
  if (!activeFlockId) { res.status(400).json({ error: "No active flock" }); return; }
  const farmId = req.user?.farmId;
  let filter;
  if (req.query.scope === "farm" && farmId) {
    const fls = await db.select({ id: flocksTable.id }).from(flocksTable).where(eq(flocksTable.farmId, farmId));
    if (fls.length === 0) { res.json([]); return; }
    // Donations between flocks are internal moves of money — leave them out
    // of farm-wide totals so the same money isn't counted twice.
    filter = and(
      inArray(expensesTable.flockId, fls.map(f => f.id)),
      sql`${expensesTable.category} <> ${TRANSFER_CATEGORY}`,
    );
  } else if (req.query.flockId) {
    // Only flocks that belong to this farm may be viewed.
    const id = parseInt(String(req.query.flockId));
    const [flock] = !isNaN(id) && farmId
      ? await db.select({ id: flocksTable.id }).from(flocksTable).where(and(eq(flocksTable.id, id), eq(flocksTable.farmId, farmId))).limit(1)
      : [];
    filter = flock ? eq(expensesTable.flockId, flock.id) : eq(expensesTable.flockId, activeFlockId);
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
  let transfer: TransferResult | null = null;
  const isTransfer = parsed.data.category === TRANSFER_CATEGORY;

  try {
    await db.transaction(async (tx) => {
      const receiver = isTransfer
        ? await validReceiver(tx, farmId, flockId, rawBody.transferToFlockId)
        : null;
      if (isTransfer && !receiver) throw Object.assign(new Error("BAD_RECEIVER"), {});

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

      if (receiver) {
        transfer = await createTransferInTx(tx, {
          farmId, fromFlockId: flockId, toFlock: receiver,
          expenseId: row!.id, amountUgx: parsed.data.amountUgx, date: parsed.data.date,
        });
      }
    });
  } catch (err: any) {
    if (err?.message === "BAD_RECEIVER") {
      res.status(400).json({ error: "Choose the flock that receives this donation (a different flock on this farm)." });
      return;
    }
    req.log.error({ err }, "Failed to save expense");
    res.status(500).json({ error: "Failed to save expense." });
    return;
  }

  const fundLabel = fund === "donation_fund" ? "Donation Fund" : "Cash at Hand";
  const responseBody: Record<string, unknown> = { ...CreateExpenseResponse.parse(row!) };
  if (transfer) responseBody.transfer = transfer;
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
  let fund: "cash_at_hand" | "donation_fund" =
    rawBody.fundSource === "donation_fund" ? "donation_fund" : "cash_at_hand";

  const parsed = UpdateExpenseBody.safeParse(rawBody);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid expense body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  let updatedRow: typeof expensesTable.$inferSelect | undefined;
  let transfer: TransferResult | null = null;
  let transferRemoved = false;

  try {
    await db.transaction(async (tx) => {
      const [oldRow] = await tx
        .select()
        .from(expensesTable)
        .where(and(eq(expensesTable.id, params.data.id), eq(expensesTable.flockId, flockId)));

      if (!oldRow) {
        throw Object.assign(new Error("NOT_FOUND"), {});
      }

      // Use the fund the expense was actually paid from (not whatever the
      // form toggle shows), so amount changes adjust the right balance.
      const paidFrom = (await tx.execute(sql`
        SELECT source_or_destination FROM transactions
        WHERE reference_type = 'expense' AND reference_id = ${params.data.id}
          AND farm_id = ${farmId} AND flock_id = ${flockId}
        LIMIT 1
      `) as any).rows?.[0]?.source_or_destination;
      if (paidFrom === "cash_at_hand" || paidFrom === "donation_fund") fund = paidFrom;

      // ── Flock-to-flock donation bookkeeping ────────────────────────────
      const newCategory = parsed.data.category ?? oldRow.category;
      const newAmount = parsed.data.amountUgx ?? Number(oldRow.amountUgx);
      const newDate = parsed.data.date ?? oldRow.date;
      const existing = await getTransferForExpense(tx, params.data.id);
      if (newCategory === TRANSFER_CATEGORY) {
        const wanted = rawBody.transferToFlockId ?? existing?.to_flock_id;
        const receiver = await validReceiver(tx, farmId, flockId, wanted);
        if (!receiver) throw Object.assign(new Error("BAD_RECEIVER"), {});
        if (existing && existing.to_flock_id === receiver.id) {
          await updateTransferInTx(tx, farmId, existing, { amountUgx: newAmount, date: newDate });
        } else {
          if (existing) await removeTransferInTx(tx, farmId, params.data.id);
          // Converting an older expense: reuse a donation typed in by hand on
          // the receiver's side if there is one, so it isn't counted twice.
          transfer = await createTransferInTx(tx, {
            farmId, fromFlockId: flockId, toFlock: receiver, expenseId: params.data.id,
            amountUgx: newAmount, date: newDate, linkExisting: !existing,
          });
        }
      } else if (existing) {
        await removeTransferInTx(tx, farmId, params.data.id);
        transferRemoved = true;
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
    } else if (err.message === "BAD_RECEIVER") {
      res.status(400).json({ error: "Choose the flock that receives this donation (a different flock on this farm)." });
    } else {
      req.log.error({ err }, "Failed to update expense");
      res.status(500).json({ error: "Failed to update expense." });
    }
    return;
  }

  const body: Record<string, unknown> = { ...UpdateExpenseResponse.parse(updatedRow!) };
  if (transfer) body.transfer = transfer;
  if (transferRemoved) body.transferRemoved = true;
  res.json(body);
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

      // A donation to another flock disappears from the receiver too
      // (only for an expense that really belongs to this flock).
      const [own] = await tx.select({ id: expensesTable.id }).from(expensesTable)
        .where(and(eq(expensesTable.id, params.data.id), eq(expensesTable.flockId, flockId)));
      if (own) await removeTransferInTx(tx, farmId, params.data.id);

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
