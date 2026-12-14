import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, feedIngredientsTable, flocksTable } from "@workspace/db";
import {
  GetFeedFormulationResponse,
  UpdateFeedFormulationBody,
  UpdateFeedFormulationResponse,
} from "@workspace/api-zod";
import { requireRole } from "../middlewares/authMiddleware";

const router: IRouter = Router();

// ── Preset formula definitions ────────────────────────────────────────────────
type PhaseKey = 'preStarter' | 'starter' | 'grower' | 'developer' | 'preLayer' | 'prePeak' | 'layer1' | 'layer2';

interface PresetIngredient {
  name: string;
  defaultPricePerKgUgx?: number;
  preStarter: number; starter: number; grower: number; developer: number;
  preLayer: number; prePeak: number; layer1: number; layer2: number;
}

interface FormulaPreset {
  label: string;
  ingredients: PresetIngredient[];
}

export const FORMULA_PRESETS: Record<string, FormulaPreset> = {
  hendrix5: {
    label: 'Hendrix 5%',
    ingredients: [
      // Chick(0-8wks)→starter/grower  Grower(8-17wks)→developer  Pre-lay(17-20wks)→preLayer/prePeak  Layer1(20-40wks)→layer1  Layer2(40+wks)→layer2
      // preStarter not used by Hendrix formula (no separate pre-starter phase)
      { name: 'Layer Conc 5%',   defaultPricePerKgUgx:4200, preStarter:0, starter:60,  grower:60,  developer:50,  preLayer:50,  prePeak:50,  layer1:50,  layer2:50  },
      { name: 'Stock Feed Lime',                             preStarter:0, starter:20,  grower:20,  developer:20,  preLayer:90,  prePeak:90,  layer1:95,  layer2:100 },
      { name: 'Maize',                                       preStarter:0, starter:180, grower:180, developer:200, preLayer:180, prePeak:180, layer1:185, layer2:175 },
      { name: 'Maize Bran',                                  preStarter:0, starter:520, grower:520, developer:530, preLayer:490, prePeak:490, layer1:500, layer2:525 },
      { name: 'Soybean Meal',                                preStarter:0, starter:120, grower:120, developer:100, preLayer:100, prePeak:100, layer1:95,  layer2:90  },
      { name: 'Sunflower Meal',                              preStarter:0, starter:100, grower:100, developer:100, preLayer:90,  prePeak:90,  layer1:75,  layer2:60  },
    ],
  },
  hendrix10: {
    label: 'Hendrix 10%',
    ingredients: [
      { name: 'Maize Bran',      preStarter:0, starter:500, grower:500, developer:600, preLayer:500, prePeak:500, layer1:500, layer2:500 },
      { name: 'Broken Maize',    preStarter:0, starter:210, grower:210, developer:170, preLayer:215, prePeak:215, layer1:210, layer2:200 },
      { name: 'Soybean',         preStarter:0, starter:140, grower:140, developer:25,  preLayer:40,  prePeak:40,  layer1:105, layer2:60  },
      { name: 'Layer Conc 10%',  defaultPricePerKgUgx:4100, preStarter:0, starter:120, grower:120, developer:100, preLayer:100, prePeak:100, layer1:100, layer2:100 },
      { name: 'Sunflower',       preStarter:0, starter:20,  grower:20,  developer:95,  preLayer:100, prePeak:100, layer1:0,   layer2:50  },
      { name: 'Lime',            preStarter:0, starter:10,  grower:10,  developer:10,  preLayer:45,  prePeak:45,  layer1:85,  layer2:90  },
    ],
  },
  hendrix20: {
    label: 'Hendrix 20%',
    ingredients: [
      // 250 kg batch size
      { name: 'Layer Conc 20%',  defaultPricePerKgUgx:3900, preStarter:0, starter:50,  grower:50,  developer:50,  preLayer:50,  prePeak:50,  layer1:50,  layer2:50  },
      { name: 'Stock Feed Lime',                             preStarter:0, starter:0,   grower:0,   developer:3,   preLayer:20,  prePeak:20,  layer1:22,  layer2:24  },
      { name: 'Maize',                                       preStarter:0, starter:50,  grower:50,  developer:50,  preLayer:43,  prePeak:43,  layer1:49,  layer2:48  },
      { name: 'Maize Bran',                                  preStarter:0, starter:125, grower:125, developer:140, preLayer:130, prePeak:130, layer1:129, layer2:128 },
      { name: 'Sunflower Meal',                              preStarter:0, starter:25,  grower:25,  developer:7,   preLayer:7,   prePeak:7,   layer1:0,   layer2:0   },
    ],
  },
  klc5: {
    label: 'Koudijs KLC5%',
    ingredients: [
      // Pre-Starter: Galdus Layer at 84 g/bird (not a bag quantity — stored as g/bird convention)
      { name: 'Galdus Layer',     preStarter:84, starter:0,  grower:0,  developer:0,   preLayer:0,   prePeak:0,   layer1:0,   layer2:0   },
      { name: 'KBC 30/35',        preStarter:0,  starter:50, grower:50, developer:0,   preLayer:0,   prePeak:0,   layer1:0,   layer2:0   },
      { name: 'KLC 5',            defaultPricePerKgUgx:4200, preStarter:0, starter:0,  grower:0,  developer:50,  preLayer:50,  prePeak:50,  layer1:50,  layer2:50  },
      { name: 'Broken Maize',     preStarter:0,  starter:76, grower:87, developer:560, preLayer:350, prePeak:360, layer1:390, layer2:390 },
      { name: 'Maize Bran',       preStarter:0,  starter:17, grower:30, developer:260, preLayer:260, prePeak:240, layer1:240, layer2:230 },
      { name: 'Soya Cake',        preStarter:0,  starter:0,  grower:0,  developer:110, preLayer:180, prePeak:200, layer1:150, layer2:150 },
      { name: 'Sun Flower',       preStarter:0,  starter:0,  grower:0,  developer:0,   preLayer:100, prePeak:70,  layer1:60,  layer2:60  },
      { name: 'Limestone/Shells', preStarter:0,  starter:0,  grower:0,  developer:20,  preLayer:60,  prePeak:80,  layer1:110, layer2:120 },
    ],
  },
  klc10: {
    label: 'Koudijs KLC10%',
    ingredients: [
      { name: 'Galdus Layer',     preStarter:84, starter:0,  grower:0,  developer:0,   preLayer:0,   prePeak:0,   layer1:0,   layer2:0   },
      { name: 'KBC 30/35',        preStarter:0,  starter:50, grower:50, developer:0,   preLayer:0,   prePeak:0,   layer1:0,   layer2:0   },
      { name: 'KLC 10',           defaultPricePerKgUgx:4100, preStarter:0,  starter:0,  grower:0,  developer:50,  preLayer:50,  prePeak:50,  layer1:50,  layer2:50  },
      { name: 'Broken Maize',     preStarter:0,  starter:76, grower:87, developer:290, preLayer:225, prePeak:225, layer1:160, layer2:150 },
      { name: 'Maize Bran',       preStarter:0,  starter:17, grower:30, developer:130, preLayer:125, prePeak:110, layer1:140, layer2:145 },
      { name: 'Soya Cake',        preStarter:0,  starter:0,  grower:0,  developer:20,  preLayer:30,  prePeak:30,  layer1:50,  layer2:50  },
      { name: 'Sun Flower',       preStarter:0,  starter:0,  grower:0,  developer:0,   preLayer:45,  prePeak:45,  layer1:50,  layer2:50  },
      { name: 'Limestone/Shells', preStarter:0,  starter:0,  grower:0,  developer:10,  preLayer:25,  prePeak:40,  layer1:50,  layer2:55  },
    ],
  },
  klc20: {
    label: 'Koudijs KLC20%',
    ingredients: [
      { name: 'Galdus Layer',     preStarter:84, starter:0,  grower:0,  developer:0,   preLayer:0,   prePeak:0,   layer1:0,   layer2:0   },
      { name: 'KBC 30/35',        preStarter:0,  starter:50, grower:50, developer:0,   preLayer:0,   prePeak:0,   layer1:0,   layer2:0   },
      { name: 'KLC 20',           defaultPricePerKgUgx:3900, preStarter:0,  starter:0,  grower:0,  developer:50,  preLayer:50,  prePeak:50,  layer1:50,  layer2:50  },
      { name: 'Broken Maize',     preStarter:0,  starter:76, grower:87, developer:138, preLayer:100, prePeak:103, layer1:98,  layer2:98  },
      { name: 'Maize Bran',       preStarter:0,  starter:17, grower:30, developer:57,  preLayer:87,  prePeak:75,  layer1:75,  layer2:72  },
      { name: 'Limestone/Shells', preStarter:0,  starter:0,  grower:0,  developer:5,   preLayer:13,  prePeak:22,  layer1:27,  layer2:30  },
    ],
  },
};

// ── GET /feed-formulation ─────────────────────────────────────────────────────
router.get("/feed-formulation", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const filter = eq(feedIngredientsTable.flockId, flockId);
  const rows = await db.select().from(feedIngredientsTable).where(filter).orderBy(feedIngredientsTable.id);
  res.json(GetFeedFormulationResponse.parse({ ingredients: rows }));
});

// ── PUT /feed-formulation ─────────────────────────────────────────────────────
router.put("/feed-formulation", async (req, res): Promise<void> => {
  const parsed = UpdateFeedFormulationBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid feed formulation body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }
  const updatedIngredients = [];

  for (const ing of parsed.data.ingredients) {
    const filter = and(eq(feedIngredientsTable.name, ing.name), eq(feedIngredientsTable.flockId, flockId));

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

// ── PUT /feed-formulation/preset ──────────────────────────────────────────────
// Switches the active feed formula to a named preset.
// Preserves existing ingredient prices; replaces quantities.
router.put("/feed-formulation/preset", requireRole("admin", "manager"), async (req, res): Promise<void> => {
  const { preset } = req.body as { preset: string };

  if (!preset || !FORMULA_PRESETS[preset]) {
    res.status(400).json({ error: `Unknown preset "${preset}". Valid: ${Object.keys(FORMULA_PRESETS).join(", ")}` });
    return;
  }

  const flockId = req.activeFlockId;
  if (!flockId) {
    res.status(400).json({ error: "No active flock" });
    return;
  }

  // 1. Capture existing prices (by ingredient name)
  const existing = await db
    .select({ name: feedIngredientsTable.name, price: feedIngredientsTable.pricePerKgUgx })
    .from(feedIngredientsTable)
    .where(eq(feedIngredientsTable.flockId, flockId));
  const priceMap = new Map(existing.map(r => [r.name, r.price]));

  // 2. Delete all current ingredients for this flock
  await db.delete(feedIngredientsTable).where(eq(feedIngredientsTable.flockId, flockId));

  // 3. Insert preset ingredients (preserving prices)
  const presetData = FORMULA_PRESETS[preset];
  const inserted = [];
  for (const ing of presetData.ingredients) {
    const [row] = await db
      .insert(feedIngredientsTable)
      .values({
        flockId,
        name: ing.name,
        pricePerKgUgx: priceMap.get(ing.name) ?? ing.defaultPricePerKgUgx ?? 0,
        preStarter: ing.preStarter,
        starter: ing.starter,
        grower: ing.grower,
        developer: ing.developer,
        preLayer: ing.preLayer,
        prePeak: ing.prePeak,
        layer1: ing.layer1,
        layer2: ing.layer2,
      })
      .returning();
    inserted.push(row);
  }

  // 4. Persist the selected preset on the flock record
  await db
    .update(flocksTable)
    .set({ feedFormulaPreset: preset })
    .where(eq(flocksTable.id, flockId));

  res.json({ preset, label: presetData.label, ingredients: inserted });
});


// ── Broiler ingredient prices (shared across devices, stored in feed_ingredients) ──
// Rows use name prefix "broiler_price::{formula}::{ingredient}"
const BROILER_PRICE_PREFIX = "broiler_price::";

router.get("/broiler-prices", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const rows = await db
    .select()
    .from(feedIngredientsTable)
    .where(eq(feedIngredientsTable.flockId, flockId));

  const book: Record<string, Record<string, string>> = { ugachick: {}, koudijs: {}, hendrix: {}, koudijs_pellets: {} };
  for (const row of rows) {
    if (!row.name.startsWith(BROILER_PRICE_PREFIX)) continue;
    const rest = row.name.slice(BROILER_PRICE_PREFIX.length);
    const sep = rest.indexOf("::");
    if (sep < 0) continue;
    const formula = rest.slice(0, sep);
    const ingredient = rest.slice(sep + 2);
    if (!book[formula]) book[formula] = {};
    book[formula][ingredient] = String(row.pricePerKgUgx ?? 0);
  }
  res.json(book);
});

router.put("/broiler-prices", async (req, res): Promise<void> => {
  const flockId = req.activeFlockId;
  if (!flockId) { res.status(400).json({ error: "No active flock" }); return; }

  const book = req.body ?? {};
  // Delete existing broiler price rows for this flock
  const existing = await db
    .select({ id: feedIngredientsTable.id, name: feedIngredientsTable.name })
    .from(feedIngredientsTable)
    .where(eq(feedIngredientsTable.flockId, flockId));

  const toDelete = existing.filter(r => r.name.startsWith(BROILER_PRICE_PREFIX)).map(r => r.id);
  if (toDelete.length) {
    for (const id of toDelete) {
      await db.delete(feedIngredientsTable).where(and(eq(feedIngredientsTable.id, id), eq(feedIngredientsTable.flockId, flockId)));
    }
  }

  const inserts: any[] = [];
  for (const [formula, prices] of Object.entries(book as Record<string, Record<string, string>>)) {
    if (!prices || typeof prices !== "object") continue;
    for (const [ingredient, priceStr] of Object.entries(prices)) {
      const price = Number(priceStr);
      if (!Number.isFinite(price) || price <= 0) continue;
      inserts.push({
        flockId,
        name: `${BROILER_PRICE_PREFIX}${formula}::${ingredient}`,
        pricePerKgUgx: price,
      });
    }
  }
  if (inserts.length) {
    await db.insert(feedIngredientsTable).values(inserts);
  }
  res.json({ ok: true });
});

export default router;
