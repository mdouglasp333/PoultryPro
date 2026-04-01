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
  const filter = flockId ? eq(feedIngredientsTable.flockId, flockId) : undefined;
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

export default router;
