import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, farmsTable, usersTable } from "@workspace/db";
import { requireRole } from "../middlewares/authMiddleware";

const router: IRouter = Router();

/** GET /farms — superadmin: all farms; admin/manager/user: their own farm */
router.get("/farms", async (req, res): Promise<void> => {
  if (req.user?.role === "superadmin") {
    const farms = await db.select().from(farmsTable).orderBy(farmsTable.id);
    res.json(farms);
    return;
  }

  const farmId = req.user?.farmId;
  if (!farmId) {
    res.status(400).json({ error: "No farm associated with this user" });
    return;
  }

  const [farm] = await db.select().from(farmsTable).where(eq(farmsTable.id, farmId)).limit(1);
  if (!farm) {
    res.status(404).json({ error: "Farm not found" });
    return;
  }
  res.json([farm]);
});

/** POST /farms — superadmin only: create a new farm */
router.post("/farms", requireRole("superadmin"), async (req, res): Promise<void> => {
  const { name, slug } = req.body as { name: string; slug: string };
  if (!name || !slug) {
    res.status(400).json({ error: "name and slug are required" });
    return;
  }

  const [farm] = await db.insert(farmsTable).values({ name, slug }).returning();
  res.status(201).json(farm);
});

/** PUT /farms/:id — superadmin only: update a farm */
router.put("/farms/:id", requireRole("superadmin"), async (req, res): Promise<void> => {
  const farmId = parseInt(req.params.id, 10);
  const { name, slug } = req.body as { name?: string; slug?: string };

  const [farm] = await db
    .update(farmsTable)
    .set({ ...(name && { name }), ...(slug && { slug }) })
    .where(eq(farmsTable.id, farmId))
    .returning();

  if (!farm) {
    res.status(404).json({ error: "Farm not found" });
    return;
  }
  res.json(farm);
});

/** GET /farms/:id/users — superadmin: list users for a farm */
router.get("/farms/:id/users", requireRole("superadmin"), async (req, res): Promise<void> => {
  const farmId = parseInt(req.params.id, 10);
  const users = await db
    .select({ id: usersTable.id, username: usersTable.username, role: usersTable.role, displayName: usersTable.displayName })
    .from(usersTable)
    .where(eq(usersTable.farmId, farmId));
  res.json(users);
});

export default router;
