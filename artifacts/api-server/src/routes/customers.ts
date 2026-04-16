import { Router, type IRouter } from "express";
import { eq, and, ilike, sql } from "drizzle-orm";
import { db, customersTable } from "@workspace/db";

const router: IRouter = Router();

// ── GET /customers/search?q=name ──────────────────────────────────────────────
router.get("/customers/search", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.status(400).json({ error: "No farm" }); return; }

  const q = String(req.query.q ?? "").trim();
  if (!q) { res.json([]); return; }

  const rows = await db
    .select()
    .from(customersTable)
    .where(and(eq(customersTable.farmId, farmId), ilike(customersTable.name, `%${q}%`)))
    .limit(10)
    .orderBy(customersTable.name);

  res.json(rows);
});

// ── GET /customers/:id/balance ─────────────────────────────────────────────────
// Returns the customer's net balance across all egg + bird sales.
// Positive netBalance = they have credit on account.
// Negative netBalance = they still owe the farm money.
router.get("/customers/:id/balance", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.status(400).json({ error: "No farm" }); return; }

  const customerId = Number(req.params.id);
  if (!Number.isFinite(customerId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [customer] = await db
    .select()
    .from(customersTable)
    .where(and(eq(customersTable.id, customerId), eq(customersTable.farmId, farmId)));

  if (!customer) { res.status(404).json({ error: "Customer not found" }); return; }

  const balanceResult = await db.execute<{ credit: number; outstanding: number }>(sql`
    SELECT
      COALESCE(SUM(CASE WHEN amount_paid_ugx > total_ugx THEN amount_paid_ugx - total_ugx ELSE 0 END), 0) AS credit,
      COALESCE(SUM(CASE WHEN total_ugx > amount_paid_ugx THEN total_ugx - amount_paid_ugx ELSE 0 END), 0) AS outstanding
    FROM (
      SELECT amount_paid_ugx, total_ugx FROM egg_sales WHERE customer_id = ${customerId}
      UNION ALL
      SELECT amount_paid_ugx, total_ugx FROM bird_sales WHERE customer_id = ${customerId}
    ) sales
  `);
  const balance = balanceResult.rows[0];

  const credit = Number(balance?.credit ?? 0);
  const outstanding = Number(balance?.outstanding ?? 0);
  const netBalance = credit - outstanding;

  res.json({ customerId, name: customer.name, phone: customer.phone, credit, outstanding, netBalance });
});

// ── GET /customers ─────────────────────────────────────────────────────────────
router.get("/customers", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.status(400).json({ error: "No farm" }); return; }

  const rows = await db
    .select()
    .from(customersTable)
    .where(eq(customersTable.farmId, farmId))
    .orderBy(customersTable.name);

  res.json(rows);
});

// ── PATCH /customers/:id ───────────────────────────────────────────────────────
router.patch("/customers/:id", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.status(400).json({ error: "No farm" }); return; }

  const customerId = Number(req.params.id);
  if (!Number.isFinite(customerId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { name, phone } = req.body ?? {};
  if (typeof name !== "string" || name.trim().length === 0) {
    res.status(400).json({ error: "name is required" });
    return;
  }

  const [existing] = await db
    .select()
    .from(customersTable)
    .where(and(eq(customersTable.id, customerId), eq(customersTable.farmId, farmId)));

  if (!existing) { res.status(404).json({ error: "Customer not found" }); return; }

  const [updated] = await db
    .update(customersTable)
    .set({ name: name.trim(), phone: phone?.trim() || null })
    .where(and(eq(customersTable.id, customerId), eq(customersTable.farmId, farmId)))
    .returning();

  res.json(updated);
});

// ── POST /customers ────────────────────────────────────────────────────────────
router.post("/customers", async (req, res): Promise<void> => {
  const farmId = req.user?.farmId;
  if (!farmId) { res.status(400).json({ error: "No farm" }); return; }

  const { name, phone } = req.body ?? {};
  if (typeof name !== "string" || name.trim().length === 0) {
    res.status(400).json({ error: "name is required" });
    return;
  }

  const [row] = await db
    .insert(customersTable)
    .values({ farmId, name: name.trim(), phone: phone?.trim() || null })
    .returning();

  res.status(201).json(row);
});

export default router;
