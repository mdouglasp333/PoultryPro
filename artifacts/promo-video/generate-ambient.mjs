/**
 * Generates a chicken farm ambient background sound loop (~15s)
 * Uses gpt-audio to produce chicken vocalizations.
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

async function run() {
  console.log("Generating chicken-ambient.mp3...");
  const response = await client.chat.completions.create({
    model: "gpt-audio",
    modalities: ["text", "audio"],
    audio: { voice: "echo", format: "mp3" },
    messages: [
      {
        role: "system",
        content:
          "You are a sound effects artist in a recording studio. You only produce realistic chicken and hen farm ambient sounds using your voice: soft clucking, bawking, cooing, wing flapping sounds, and hen calls. Do NOT speak any words or sentences. Only produce chicken vocalizations and farm ambience sounds. Vary the sounds naturally — some soft clucks, some louder bawks, some quiet cooing.",
      },
      {
        role: "user",
        content: "Produce 15 seconds of chicken farm ambient sounds — hens clucking, occasional bawking, soft background chicken noises. Keep it natural and varied.",
      },
    ],
  });

  const audioData = response.choices[0]?.message?.audio?.data;
  if (!audioData) throw new Error("No audio data returned");

  const outPath = path.join(__dirname, "public", "audio", "chicken-ambient.mp3");
  fs.writeFileSync(outPath, Buffer.from(audioData, "base64"));
  const stat = fs.statSync(outPath);
  console.log(`✓ Saved chicken-ambient.mp3 (${(stat.size / 1024).toFixed(1)} KB)`);
}

run().catch(e => { console.error("Error:", e.message); process.exit(1); });
