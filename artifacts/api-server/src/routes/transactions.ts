import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

const router: IRouter = Router();

const FARM_ID = 1;
const VALID_FUNDS = ["cash_at_hand", "donation_fund"] as const;
const VALID_TYPES = ["credit", "debit"] as const;

function getRows(result: unknown): any[] {
  return (result as any).rows ?? (Array.isArray(result) ? result : []);
}

async function getFundBalance(fund: string): Promise<number> {
  const result = await db.execute(sql`
    SELECT COALESCE(
      SUM(CASE WHEN type = 'credit' THEN amount_ugx ELSE -amount_ugx END), 0
    ) AS balance
    FROM fund_transactions
    WHERE farm_id = ${FARM_ID} AND fund = ${fund}
  `);
  const row = getRows(result)[0];
  return Number(row?.balance ?? 0);
}

// ── GET /api/fund-balances ────────────────────────────────────────────────────
router.get("/fund-balances", async (_req, res): Promise<void> => {
  const cashResult = await db.execute(sql`
    SELECT COALESCE(
      SUM(CASE WHEN type = 'credit' THEN amount_ugx ELSE -amount_ugx END), 0
    ) AS balance
    FROM fund_transactions
    WHERE farm_id = ${FARM_ID} AND fund = 'cash_at_hand'
  `);
  const donationResult = await db.execute(sql`
    SELECT COALESCE(
      SUM(CASE WHEN type = 'credit' THEN amount_ugx ELSE -amount_ugx END), 0
    ) AS balance
    FROM fund_transactions
    WHERE farm_id = ${FARM_ID} AND fund = 'donation_fund'
  `);
  const cashRow = getRows(cashResult)[0];
  const donationRow = getRows(donationResult)[0];
  res.json({
    cashAtHand: Number(cashRow?.balance ?? 0),
    donationFund: Number(donationRow?.balance ?? 0),
  });
});

// ── GET /api/fund-transactions ────────────────────────────────────────────────
router.get("/fund-transactions", async (req, res): Promise<void> => {
  const fund = typeof req.query.fund === "string" ? req.query.fund : null;
  const limitParam = typeof req.query.limit === "string" ? parseInt(req.query.limit) : 100;
  const limit = isNaN(limitParam) || limitParam < 1 ? 100 : Math.min(limitParam, 500);

  const result = (fund && VALID_FUNDS.includes(fund as any))
    ? await db.execute(sql`
        SELECT * FROM fund_transactions
        WHERE farm_id = ${FARM_ID} AND fund = ${fund}
        ORDER BY date DESC, id DESC
        LIMIT ${limit}
      `)
    : await db.execute(sql`
        SELECT * FROM fund_transactions
        WHERE farm_id = ${FARM_ID}
        ORDER BY date DESC, id DESC
        LIMIT ${limit}
      `);
  res.json(getRows(result));
});

// ── POST /api/fund-transactions ───────────────────────────────────────────────
router.post("/fund-transactions", async (req, res): Promise<void> => {
  const { date, fund, type, amountUgx, description, referenceType, referenceId, allowOverdraft } = req.body ?? {};

  if (
    typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !VALID_FUNDS.includes(fund) ||
    !VALID_TYPES.includes(type) ||
    typeof amountUgx !== "number" || amountUgx <= 0 ||
    typeof description !== "string" || description.trim().length === 0
  ) {
    res.status(400).json({ error: "Invalid data. Provide date, fund, type, amountUgx, description." });
    return;
  }

  if (type === "debit" && !allowOverdraft) {
    const balance = await getFundBalance(fund);
    if (balance < amountUgx) {
      res.status(400).json({ error: "Insufficient balance", balance, required: amountUgx, fund });
      return;
    }
  }

  const insertResult = await db.execute(sql`
    INSERT INTO fund_transactions (farm_id, date, fund, type, amount_ugx, description, reference_type, reference_id)
    VALUES (
      ${FARM_ID},
      ${date},
      ${fund},
      ${type},
      ${Math.round(amountUgx)},
      ${description.trim()},
      ${referenceType ?? null},
      ${referenceId ?? null}
    )
    RETURNING *
  `);
  const row = getRows(insertResult)[0];
  res.status(201).json(row ?? {});
});

// ── DELETE /api/fund-transactions/:id ─────────────────────────────────────────
router.delete("/fund-transactions/:id", async (req, res): Promise<void> => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const result = await db.execute(sql`
    DELETE FROM fund_transactions
    WHERE id = ${id} AND farm_id = ${FARM_ID}
    RETURNING id
  `);
  const rows = getRows(result);
  if (!rows.length) { res.status(404).json({ error: "Transaction not found" }); return; }
  res.json({ ok: true });
});

export default router;
