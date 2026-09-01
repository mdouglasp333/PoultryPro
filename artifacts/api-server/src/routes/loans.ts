import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { creditFundInTx, debitFundInTx } from "./transactions";

const router = Router();

// ── GET /loans ────────────────────────────────────────────────────────────────
router.get("/loans", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const rows = await db.execute<{
    id: number; lender_name: string; principal_ugx: number;
    interest_rate_pct: number; disbursed_date: string; due_date: string | null;
    notes: string | null; status: string; created_at: string;
    total_repaid_principal: number; total_repaid_interest: number;
  }>(sql`
    SELECT
      l.id, l.lender_name, l.principal_ugx, l.interest_rate_pct,
      l.disbursed_date, l.due_date, l.notes, l.status, l.created_at,
      COALESCE(SUM(r.principal_ugx), 0) AS total_repaid_principal,
      COALESCE(SUM(r.interest_ugx),  0) AS total_repaid_interest
    FROM loans l
    LEFT JOIN loan_repayments r ON r.loan_id = l.id
    WHERE l.farm_id = ${farmId} AND l.flock_id = ${flockId}
    GROUP BY l.id
    ORDER BY l.disbursed_date DESC, l.id DESC
  `);
  res.json((rows as any).rows ?? rows);
});

// ── POST /loans ───────────────────────────────────────────────────────────────
router.post("/loans", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const { lenderName, principalUgx, interestRatePct, disbursedDate, dueDate, notes } = req.body ?? {};

  if (
    typeof lenderName !== "string" || lenderName.trim().length === 0 ||
    typeof principalUgx !== "number" || principalUgx <= 0 ||
    typeof disbursedDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(disbursedDate)
  ) {
    res.status(400).json({ error: "lenderName, principalUgx (>0), and disbursedDate (YYYY-MM-DD) are required." });
    return;
  }

  const rate = typeof interestRatePct === "number" && interestRatePct >= 0 ? interestRatePct : 0;
  const due = typeof dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : null;

  try {
    const loan = await db.transaction(async (tx) => {
      const result = await tx.execute<{ id: number }>(sql`
        INSERT INTO loans (farm_id, flock_id, lender_name, principal_ugx, interest_rate_pct, disbursed_date, due_date, notes, status)
        VALUES (
          ${farmId}, ${flockId}, ${lenderName.trim()}, ${Math.round(principalUgx)},
          ${rate}, ${disbursedDate}, ${due}, ${notes ?? null}, 'active'
        )
        RETURNING id
      `);
      const loanId = ((result as any).rows ?? [])[0]?.id;

      await creditFundInTx(tx, {
        farmId, flockId,
        fund: "cash_at_hand",
        amountUgx: Math.round(principalUgx),
        date: disbursedDate,
        category: "Loan received",
        notes: `Loan from ${lenderName.trim()}${notes ? ` — ${notes}` : ""}`,
        referenceType: "loan",
        referenceId: loanId,
      });

      return { id: loanId };
    });

    res.status(201).json(loan);
  } catch (e) {
    console.error("[loans] POST failed:", e);
    res.status(500).json({ error: "Failed to record loan." });
  }
});

// ── PUT /loans/:id ───────────────────────────────────────────────────────────
router.put("/loans/:id", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { lenderName, principalUgx, interestRatePct, disbursedDate, dueDate, notes, status } = req.body ?? {};

  if (
    typeof lenderName !== "string" || lenderName.trim().length === 0 ||
    typeof principalUgx !== "number" || principalUgx <= 0 ||
    typeof disbursedDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(disbursedDate)
  ) {
    res.status(400).json({ error: "lenderName, principalUgx (>0), and disbursedDate are required." });
    return;
  }

  const rate = typeof interestRatePct === "number" && interestRatePct >= 0 ? interestRatePct : 0;
  const due = typeof dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : null;
  const newPrincipal = Math.round(principalUgx);
  const newStatus = typeof status === "string" && ["active", "repaid", "written_off"].includes(status) ? status : undefined;

  try {
    await db.transaction(async (tx) => {
      // Fetch current loan to compute principal delta
      const cur = await tx.execute<{ principal_ugx: number }>(sql`
        SELECT principal_ugx FROM loans WHERE id = ${id} AND farm_id = ${farmId} AND flock_id = ${flockId}
      `);
      const current = ((cur as any).rows ?? [])[0];
      if (!current) throw Object.assign(new Error("Not found"), { status: 404 });

      const delta = newPrincipal - Number(current.principal_ugx);

      // Update the loan row
      await tx.execute(sql`
        UPDATE loans SET
          lender_name       = ${lenderName.trim()},
          principal_ugx     = ${newPrincipal},
          interest_rate_pct = ${rate},
          disbursed_date    = ${disbursedDate},
          due_date          = ${due},
          notes             = ${notes ?? null}
          ${newStatus ? sql`, status = ${newStatus}` : sql``}
        WHERE id = ${id} AND farm_id = ${farmId} AND flock_id = ${flockId}
      `);

      // Adjust the linked income transaction and balance if principal changed
      if (delta !== 0) {
        const txRow = await tx.execute<{ id: number; amount_ugx: number }>(sql`
          SELECT id, amount_ugx FROM transactions
          WHERE reference_type = 'loan' AND reference_id = ${id} AND farm_id = ${farmId} AND flock_id = ${flockId}
          LIMIT 1
        `);
        const t = ((txRow as any).rows ?? [])[0];
        if (t) {
          await tx.execute(sql`
            UPDATE transactions SET amount_ugx = ${Number(t.amount_ugx) + delta} WHERE id = ${t.id}
          `);
          await tx.execute(sql`
            UPDATE balances SET balance_ugx = balance_ugx + ${delta}, updated_at = NOW()
            WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND fund_source = 'cash_at_hand'
          `);
        }
      }
    });

    res.json({ ok: true });
  } catch (e: any) {
    if (e?.status === 404) { res.status(404).json({ error: "Loan not found." }); return; }
    console.error("[loans] PUT failed:", e);
    res.status(500).json({ error: "Failed to update loan." });
  }
});

// ── DELETE /loans/:id ─────────────────────────────────────────────────────────
router.delete("/loans/:id", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  try {
    await db.transaction(async (tx) => {
      // Reverse all repayment transactions first
      const repayments = await tx.execute<{ id: number }>(sql`
        SELECT id FROM loan_repayments WHERE loan_id = ${id} AND farm_id = ${farmId} AND flock_id = ${flockId}
      `);
      for (const rep of ((repayments as any).rows ?? [])) {
        const txRow = await tx.execute<{ id: number; amount_ugx: number }>(sql`
          SELECT id, amount_ugx FROM transactions
          WHERE reference_type = 'loan_repayment' AND reference_id = ${rep.id}
            AND farm_id = ${farmId} AND flock_id = ${flockId}
          LIMIT 1
        `);
        const t = ((txRow as any).rows ?? [])[0];
        if (t) {
          await tx.execute(sql`
            UPDATE balances SET balance_ugx = balance_ugx + ${t.amount_ugx}, updated_at = NOW()
            WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND fund_source = 'cash_at_hand'
          `);
          await tx.execute(sql`DELETE FROM transactions WHERE id = ${t.id}`);
        }
      }

      // Reverse the original loan income transaction
      const txRow = await tx.execute<{ id: number; amount_ugx: number }>(sql`
        SELECT id, amount_ugx FROM transactions
        WHERE reference_type = 'loan' AND reference_id = ${id} AND farm_id = ${farmId} AND flock_id = ${flockId}
        LIMIT 1
      `);
      const t = ((txRow as any).rows ?? [])[0];
      if (t) {
        await tx.execute(sql`
          UPDATE balances SET balance_ugx = balance_ugx - ${t.amount_ugx}, updated_at = NOW()
          WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND fund_source = 'cash_at_hand'
        `);
        await tx.execute(sql`DELETE FROM transactions WHERE id = ${t.id}`);
      }

      await tx.execute(sql`DELETE FROM loans WHERE id = ${id} AND farm_id = ${farmId} AND flock_id = ${flockId}`);
    });

    res.json({ ok: true });
  } catch (e) {
    console.error("[loans] DELETE failed:", e);
    res.status(500).json({ error: "Failed to delete loan." });
  }
});

// ── GET /loans/:id/repayments ─────────────────────────────────────────────────
router.get("/loans/:id/repayments", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const rows = await db.execute(sql`
    SELECT id, loan_id, date, principal_ugx, interest_ugx, notes, created_at
    FROM loan_repayments
    WHERE loan_id = ${id} AND farm_id = ${farmId} AND flock_id = ${flockId}
    ORDER BY date DESC, id DESC
  `);
  res.json((rows as any).rows ?? rows);
});

// ── POST /loans/:id/repayments ────────────────────────────────────────────────
router.post("/loans/:id/repayments", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const loanId = Number(req.params.id);
  if (!Number.isFinite(loanId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { date, principalUgx, interestUgx, notes } = req.body ?? {};

  if (
    typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    (typeof principalUgx !== "number" && typeof interestUgx !== "number")
  ) {
    res.status(400).json({ error: "date (YYYY-MM-DD) and at least one of principalUgx / interestUgx are required." });
    return;
  }

  const principal = typeof principalUgx === "number" && principalUgx >= 0 ? Math.round(principalUgx) : 0;
  const interest = typeof interestUgx === "number" && interestUgx >= 0 ? Math.round(interestUgx) : 0;
  const totalUgx = principal + interest;

  if (totalUgx <= 0) {
    res.status(400).json({ error: "Total repayment amount must be greater than zero." });
    return;
  }

  // Verify loan exists
  const loanRow = await db.execute<{ id: number; lender_name: string }>(sql`
    SELECT id, lender_name FROM loans WHERE id = ${loanId} AND farm_id = ${farmId} AND flock_id = ${flockId}
  `);
  const loan = ((loanRow as any).rows ?? [])[0];
  if (!loan) { res.status(404).json({ error: "Loan not found." }); return; }

  try {
    const repayment = await db.transaction(async (tx) => {
      const result = await tx.execute<{ id: number }>(sql`
        INSERT INTO loan_repayments (loan_id, farm_id, flock_id, date, principal_ugx, interest_ugx, notes)
        VALUES (${loanId}, ${farmId}, ${flockId}, ${date}, ${principal}, ${interest}, ${notes ?? null})
        RETURNING id
      `);
      const repaymentId = ((result as any).rows ?? [])[0]?.id;

      await debitFundInTx(tx, {
        farmId, flockId,
        fund: "cash_at_hand",
        amountUgx: totalUgx,
        date,
        category: "Loan repayment",
        notes: `Repayment to ${loan.lender_name}${notes ? ` — ${notes}` : ""}`,
        referenceType: "loan_repayment",
        referenceId: repaymentId,
      });

      // Auto-mark loan repaid if principal fully paid
      await tx.execute(sql`
        UPDATE loans SET status = CASE
          WHEN (
            SELECT COALESCE(SUM(r.principal_ugx), 0)
            FROM loan_repayments r WHERE r.loan_id = ${loanId}
          ) >= principal_ugx THEN 'repaid'
          ELSE 'active'
        END
        WHERE id = ${loanId} AND farm_id = ${farmId} AND flock_id = ${flockId}
      `);

      return { id: repaymentId };
    });

    res.status(201).json(repayment);
  } catch (e) {
    console.error("[loans] POST repayment failed:", e);
    res.status(500).json({ error: "Failed to record repayment." });
  }
});

// ── DELETE /loans/:id/repayments/:repaymentId ─────────────────────────────────
router.delete("/loans/:id/repayments/:repaymentId", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId, flockId = req.activeFlockId;
  if (!farmId || !flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const loanId = Number(req.params.id);
  const repaymentId = Number(req.params.repaymentId);
  if (!Number.isFinite(loanId) || !Number.isFinite(repaymentId)) {
    res.status(400).json({ error: "Invalid id" }); return;
  }

  try {
    await db.transaction(async (tx) => {
      // Reverse the debit transaction
      const txRow = await tx.execute<{ id: number; amount_ugx: number }>(sql`
        SELECT id, amount_ugx FROM transactions
        WHERE reference_type = 'loan_repayment' AND reference_id = ${repaymentId} AND farm_id = ${farmId} AND flock_id = ${flockId}
        LIMIT 1
      `);
      const t = ((txRow as any).rows ?? [])[0];
      if (t) {
        await tx.execute(sql`
          UPDATE balances SET balance_ugx = balance_ugx + ${t.amount_ugx}, updated_at = NOW()
          WHERE farm_id = ${farmId} AND flock_id = ${flockId} AND fund_source = 'cash_at_hand'
        `);
        await tx.execute(sql`DELETE FROM transactions WHERE id = ${t.id}`);
      }

      await tx.execute(sql`
        DELETE FROM loan_repayments WHERE id = ${repaymentId} AND loan_id = ${loanId} AND farm_id = ${farmId} AND flock_id = ${flockId}
      `);

      // Re-evaluate loan status
      await tx.execute(sql`
        UPDATE loans SET status = CASE
          WHEN (
            SELECT COALESCE(SUM(r.principal_ugx), 0)
            FROM loan_repayments r WHERE r.loan_id = ${loanId}
          ) >= principal_ugx THEN 'repaid'
          ELSE 'active'
        END
        WHERE id = ${loanId} AND farm_id = ${farmId} AND flock_id = ${flockId}
      `);
    });

    res.json({ ok: true });
  } catch (e) {
    console.error("[loans] DELETE repayment failed:", e);
    res.status(500).json({ error: "Failed to delete repayment." });
  }
});

export default router;
