/**
 * Records the EXACT animated promo video using Playwright, then mixes in
 * the narration + ambient audio with FFmpeg to produce a final MP4.
 *
 * Run:  node record-video.mjs
 * Output: public/PoultryPro-Promo.mp4
 */
import { chromium } from 'playwright';
import { execFileSync } from 'child_process';
import { mkdirSync, renameSync, statSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname  = path.dirname(fileURLToPath(import.meta.url));
const AUD        = path.join(__dirname, 'public', 'audio');
const TMP        = path.join(__dirname, '.tmp-recording');
const FINAL      = path.join(__dirname, 'public', 'PoultryPro-Promo.mp4');
const CHROMIUM   = '/nix/store/43y6k6fj85l4kcd1yan43hpdld6nmjmp-ungoogled-chromium-131.0.6778.204/bin/chromium';
const VIDEO_URL  = 'http://localhost:80/promo-video/?headless=1';

// Exact total duration (sum of all narration files, ms)
const TOTAL_MS   = 6360 + 11520 + 9504 + 46056 + 8448 + 8256; // 90144 ms
const BUFFER_MS  = 1500; // small buffer for last scene to finish

mkdirSync(TMP, { recursive: true });

// ── Step 1: Record animated video with Playwright ─────────────────────────
console.log('Step 1/3: Recording animated video in headless browser…');
console.log(`         (this takes ~${Math.round((TOTAL_MS + BUFFER_MS) / 1000)}s — please wait)`);

const browser = await chromium.launch({
  executablePath: CHROMIUM,
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
         '--autoplay-policy=no-user-gesture-required'],
});

const context = await browser.newContext({
  viewport: { width: 1080, height: 1920 },
  recordVideo: {
    dir:  TMP,
    size: { width: 1080, height: 1920 },
  },
});

const page = await context.newPage();
await page.goto(VIDEO_URL, { waitUntil: 'networkidle' });
console.log('         Browser open — scenes advancing on timer…');

// Wait for all scenes to play through
await page.waitForTimeout(TOTAL_MS + BUFFER_MS);

// Close context to flush & save the video file
await context.close();
await browser.close();

// Find the recorded webm (Playwright names it with a random hash)
import { readdirSync } from 'fs';
const webms = readdirSync(TMP).filter(f => f.endsWith('.webm'));
if (!webms.length) throw new Error('No webm recorded — check if the browser started correctly');
const rawWebm = path.join(TMP, webms[0]);
console.log(`         ✓ Recorded: ${webms[0]}`);

// ── Step 2: Mix narration + ambient audio with FFmpeg ─────────────────────
console.log('Step 2/3: Mixing narration + ambient audio…');

const TDUR_S = (TOTAL_MS / 1000).toFixed(3);
const ffArgs = [
  '-y',
  '-i', rawWebm,
  // Ambient looped
  '-stream_loop', '-1', '-t', TDUR_S, '-i', `${AUD}/chicken-ambient.mp3`,
  // Narration tracks
  '-i', `${AUD}/scene0.mp3`,
  '-i', `${AUD}/scene1.mp3`,
  '-i', `${AUD}/scene2.mp3`,
  '-i', `${AUD}/scene3.mp3`,
  '-i', `${AUD}/scene4.mp3`,
  '-i', `${AUD}/scene5.mp3`,
  '-filter_complex',
  '[2:a][3:a][4:a][5:a][6:a][7:a]concat=n=6:v=0:a=1[narr];' +
  '[narr][1:a]amix=inputs=2:weights=1 0.22:normalize=0[aout]',
  '-map', '0:v',
  '-map', '[aout]',
  '-c:v', 'libx264',
  '-preset', 'fast',
  '-crf', '22',
  '-pix_fmt', 'yuv420p',
  '-c:a', 'aac',
  '-b:a', '128k',
  '-movflags', '+faststart',
  '-t', TDUR_S,
  FINAL,
];

execFileSync('ffmpeg', ffArgs, { stdio: 'inherit' });

// ── Step 3: Report ────────────────────────────────────────────────────────
const { size } = statSync(FINAL);
console.log(`\nStep 3/3: Done!`);
console.log(`  ✓ ${FINAL}`);
console.log(`  Size: ${(size / 1024 / 1024).toFixed(1)} MB   Duration: ${(TOTAL_MS/1000).toFixed(1)}s`);
console.log('\nDownload link is live at /promo-video/PoultryPro-Promo.mp4');
