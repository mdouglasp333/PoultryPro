/**
 * Generates PoultryPro-Promo.mp4 using FFmpeg.
 * Combines scene images (Ken-Burns-lite) + narration tracks + ambient loop.
 * Output: public/PoultryPro-Promo.mp4  (served as a static asset)
 */
import { execFileSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IMG = path.join(__dirname, 'public/images');
const AUD = path.join(__dirname, 'public/audio');
const OUT = path.join(__dirname, 'public/PoultryPro-Promo.mp4');

// ── Scene segments: [image_stem, duration_seconds] ─────────────────────────
// Scene 0  – stressed farmer (hook)          6.36s
// Scene 1  – exhausted farmer (problem)     11.52s
// Scene 2  – sunrise farm (reveal)           9.504s
// Scene 3  – features (split into 6 ×7.676s each = 46.056s)
//   3a chicken_house  → Dashboard
//   3b eggs_collection → Daily Records
//   3c stressed_farmer → Feed Formula
//   3d exhausted_farmer → Egg Production
//   3e chicken_house   → Expenses
//   3f happy_farmer    → Reports
// Scene 4  – happy_farmer (benefits)         8.448s
// Scene 5  – sunrise_farm (CTA)              8.256s

const SEGMENTS = [
  ['stressed_farmer',   6.360],   // 0 – Hook
  ['exhausted_farmer', 11.520],   // 1 – Problem
  ['sunrise_farm',      9.504],   // 2 – Reveal
  ['feature-0',         7.676],   // 3a – Dashboard      (actual UI screenshot)
  ['feature-1',         7.676],   // 3b – Daily Records  (actual UI screenshot)
  ['feature-2',         7.676],   // 3c – Feed Formula   (actual UI screenshot)
  ['feature-3',         7.676],   // 3d – Egg Production (actual UI screenshot)
  ['feature-4',         7.676],   // 3e – Expenses       (actual UI screenshot)
  ['feature-5',         7.756],   // 3f – Reports        (actual UI screenshot)
  ['happy_farmer',      8.448],   // 4 – Benefits
  ['sunrise_farm',      8.256],   // 5 – CTA
];

const N    = SEGMENTS.length;                                    // 11
const TDUR = SEGMENTS.reduce((s, [, d]) => s + d, 0);           // ≈ 90.1s
const FPS  = 30;
const W    = 1080;
const H    = 1920;

console.log(`Segments: ${N}   Total duration: ${TDUR.toFixed(2)}s`);

// ── Build FFmpeg argument list ─────────────────────────────────────────────
const args = ['-y'];

// Image inputs (each looped for its scene duration)
for (const [img, dur] of SEGMENTS) {
  args.push('-loop', '1', '-framerate', String(FPS), '-t', String(dur), '-i', `${IMG}/${img}.png`);
}

// Ambient: loop indefinitely, trim to total duration
args.push('-stream_loop', '-1', '-t', String(TDUR), '-i', `${AUD}/chicken-ambient.mp3`);

// Narration tracks (one per scene, concatenated in audio filter)
for (let i = 0; i <= 5; i++) {
  args.push('-i', `${AUD}/scene${i}.mp3`);
}

// ── filter_complex ─────────────────────────────────────────────────────────
// Video: scale each image to 1080×1920 (cover crop) + gentle Ken Burns zoom
const filters = [];

SEGMENTS.forEach(([, dur], i) => {
  // Fast path: scale to cover 1080×1920, center-crop, set frame rate
  filters.push(
    `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,` +
    `crop=${W}:${H},fps=${FPS},setsar=1[v${i}]`
  );
});

// Concat all video segments
filters.push(SEGMENTS.map((_, i) => `[v${i}]`).join('') + `concat=n=${N}:v=1:a=0[vout]`);

// Concat all 6 narration tracks
filters.push(
  Array.from({ length: 6 }, (_, i) => `[${N + 1 + i}:a]`).join('') +
  `concat=n=6:v=0:a=1[narr]`
);

// Mix narration (full) + ambient (22%)
filters.push(`[narr][${N}:a]amix=inputs=2:weights=1 0.22:normalize=0[aout]`);

args.push(
  '-filter_complex', filters.join(';'),
  '-map', '[vout]',
  '-map', '[aout]',
  '-c:v', 'libx264',
  '-preset', 'fast',
  '-crf', '23',
  '-pix_fmt', 'yuv420p',
  '-c:a', 'aac',
  '-b:a', '128k',
  '-movflags', '+faststart',
  '-t', String(TDUR),
  OUT,
);

// ── Run ────────────────────────────────────────────────────────────────────
console.log('Running FFmpeg… (this may take 1–2 minutes)');
const t0 = Date.now();
try {
  execFileSync('ffmpeg', args, { stdio: 'inherit' });
  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  const { size } = (await import('fs')).statSync(OUT);
  console.log(`\n✓ Done in ${elapsed}s — ${(size / 1024 / 1024).toFixed(1)} MB → ${OUT}`);
} catch (e) {
  console.error('FFmpeg failed:', e.message);
  process.exit(1);
}
