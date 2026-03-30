/**
 * One-time script: generates narration MP3 files for each promo video scene
 * using OpenAI gpt-audio model (text-in → audio-out).
 * Run: node generate-audio.mjs
 */
import OpenAI from "openai";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, "public", "audio");
fs.mkdirSync(OUT_DIR, { recursive: true });

const client = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
});

// Scene narrations — warm, confident male African voice
const SCENES = [
  {
    id: "scene0",
    text: "Are you tired of managing your poultry farm with just a notebook? There is a better way.",
  },
  {
    id: "scene1",
    text: "Missed feed records. Forgotten vaccine schedules. Poor egg tracking. Every day without the right system costs you money — sometimes thousands.",
  },
  {
    id: "scene2",
    text: "Introducing PoultryPro — your smart poultry farm command center. Built right here for African farmers like you.",
  },
  {
    id: "scene3",
    text: "Record your daily data. Plan your feed formula phase by phase. Track every egg collected and sold. Monitor all expenses. Get a full financial report — all in one simple app.",
  },
  {
    id: "scene4",
    text: "Farmers using PoultryPro save up to fifteen hours every single week, and grow their profits by forty percent.",
  },
  {
    id: "scene5",
    text: "PoultryPro — farming made smart. Start your free trial today. Message us on WhatsApp to get started.",
  },
];

async function generateAudio(id, text) {
  const outPath = path.join(OUT_DIR, `${id}.mp3`);
  console.log(`Generating ${id}.mp3 ...`);

  const response = await client.chat.completions.create({
    model: "gpt-audio",
    modalities: ["text", "audio"],
    audio: { voice: "onyx", format: "mp3" },
    messages: [
      {
        role: "system",
        content:
          "You are a professional narrator for a poultry farm app promo video. Speak in a warm, authoritative, confident tone. Pace yourself naturally — not too fast. Do not add any extra words or commentary. Read exactly what is given to you.",
      },
      { role: "user", content: text },
    ],
  });

  const audioData = response.choices[0]?.message?.audio?.data;
  if (!audioData) throw new Error(`No audio data for ${id}`);

  fs.writeFileSync(outPath, Buffer.from(audioData, "base64"));
  console.log(`  ✓ Saved ${id}.mp3`);
}

(async () => {
  console.log("Generating narration audio files...\n");
  for (const scene of SCENES) {
    try {
      await generateAudio(scene.id, scene.text);
    } catch (err) {
      console.error(`  ✗ Failed ${scene.id}:`, err.message);
    }
  }
  console.log("\nDone!");
})();
