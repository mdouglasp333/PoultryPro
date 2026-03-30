/**
 * Captures screenshots of each Scene3 feature UI using Playwright.
 * Output: public/images/feature-0.png … feature-5.png
 */
import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname  = path.dirname(fileURLToPath(import.meta.url));
const BASE_URL   = 'http://localhost:80/promo-video/';
const OUT_DIR    = path.join(__dirname, 'public', 'images');
const FEATURES   = ['Dashboard','Daily Records','Feed Formula','Egg Production','Expenses','Reports'];

(async () => {
  const CHROMIUM = '/nix/store/43y6k6fj85l4kcd1yan43hpdld6nmjmp-ungoogled-chromium-131.0.6778.204/bin/chromium';
  const browser = await chromium.launch({
    executablePath: CHROMIUM,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });
  const page    = await browser.newPage();

  // Match the exact 9:16 portrait dimensions (1080×1920)
  await page.setViewportSize({ width: 1080, height: 1920 });

  for (let i = 0; i < FEATURES.length; i++) {
    const url = `${BASE_URL}?capture=${i}`;
    console.log(`Capturing feature ${i}: ${FEATURES[i]} …`);
    await page.goto(url, { waitUntil: 'networkidle' });

    // Wait for fonts + icons to render
    await page.waitForTimeout(800);

    const outPath = path.join(OUT_DIR, `feature-${i}.png`);
    await page.screenshot({ path: outPath, fullPage: false });
    console.log(`  ✓ Saved → ${outPath}`);
  }

  await browser.close();
  console.log('\nAll 6 feature screenshots captured.');
})();
