import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, feedIngredientsTable } from "@workspace/db";
import {
  GetFeedFormulationResponse,
  UpdateFeedFormulationBody,
  UpdateFeedFormulationResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/feed-formulation", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  const filter = flockId ? eq(feedIngredientsTable.flockId, flockId) : undefined;
  const rows = await db.select().from(feedIngredientsTable).where(filter).orderBy(feedIngredientsTable.id);
  res.json(GetFeedFormulationResponse.parse({ ingredients: rows }));
});

router.put("/feed-formulation", async (req, res): Promise<void> => {
  const parsed = UpdateFeedFormulationBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid feed formulation body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const flockId = req.activeFlockId ?? null;
  const updatedIngredients = [];

  for (const ing of parsed.data.ingredients) {
    const filter = flockId
      ? and(eq(feedIngredientsTable.name, ing.name), eq(feedIngredientsTable.flockId, flockId))
      : eq(feedIngredientsTable.name, ing.name);

    const existing = await db.select().from(feedIngredientsTable).where(filter);

    let row;
    if (existing.length > 0) {
      [row] = await db
        .update(feedIngredientsTable)
        .set(ing)
        .where(filter)
        .returning();
    } else {
      [row] = await db
        .insert(feedIngredientsTable)
        .values({ ...ing, flockId })
        .returning();
    }
    updatedIngredients.push(row);
  }

  res.json(UpdateFeedFormulationResponse.parse({ ingredients: updatedIngredients }));
});

export default router;
