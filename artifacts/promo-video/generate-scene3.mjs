/**
 * Regenerates scene3 narration with a full ~22-second script
 * covering all 6 PWA features in sequence.
 */
import OpenAI from "openai";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const client = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
});

const NARRATION = `
Dashboard — see your live bird count, daily egg total, and cycle profit at a glance.
Daily Records — log feed consumed, eggs collected and sold, and any bird losses, with automatic saving.
Feed Formula — your complete phase-by-phase feed plan, from Pre-Starter all the way through Layer Two.
Egg Production — track your collection history and weekly performance charts.
Expenses — monitor feed, medicine, labour, and every cost on your farm.
Reports — your break-even price per tray, the right selling price, and your full profit analysis — all calculated automatically.
`.trim();

async function run() {
  console.log("Re-generating scene3.mp3 (~22s narration)...");
  const response = await client.chat.completions.create({
    model: "gpt-audio",
    modalities: ["text", "audio"],
    audio: { voice: "onyx", format: "mp3" },
    messages: [
      {
        role: "system",
        content:
          "You are a professional narrator for a poultry farm app promo video. Speak in a warm, authoritative, confident tone. Take a small natural pause between each feature. Do not rush. Read exactly what is given — no extra commentary.",
      },
      { role: "user", content: NARRATION },
    ],
  });

  const audioData = response.choices[0]?.message?.audio?.data;
  if (!audioData) throw new Error("No audio data returned");

  const outPath = path.join(__dirname, "public", "audio", "scene3.mp3");
  fs.writeFileSync(outPath, Buffer.from(audioData, "base64"));
  const stat = fs.statSync(outPath);
  console.log(`✓ Saved scene3.mp3 (${(stat.size / 1024).toFixed(1)} KB)`);
}

run().catch(e => { console.error("Error:", e.message); process.exit(1); });
