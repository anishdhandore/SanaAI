import { chromium } from 'playwright-core';
import { mkdirSync } from 'fs';
const CHROME = process.env.HOME + '/Library/Caches/ms-playwright/chromium-1232/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const [mode, arg, scaleArg] = process.argv.slice(2);   // mode: stills "1,4,8" | frames <fps>
const scale = Number(scaleArg || 1);
const browser = await chromium.launch({ executablePath: CHROME });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: scale });
page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
await page.goto('file://' + process.cwd() + '/demo.html');
await page.evaluate(() => window.ready);
if (mode === 'stills') {
  mkdirSync('stills', { recursive: true });
  for (const t of arg.split(',').map(Number)) {
    await page.evaluate((t) => window.render(t), t);
    await page.screenshot({ path: `stills/t${String(t).replace('.', '_')}.png` });
  }
} else {
  const fps = Number(arg); mkdirSync('frames', { recursive: true });
  const total = await page.evaluate(() => window.TOTAL);
  const n = Math.round(total * fps);
  for (let i = 0; i < n; i++) {
    await page.evaluate((t) => window.render(t), i / fps);
    await page.screenshot({ path: `frames/f${String(i).padStart(4, '0')}.png` });
  }
  console.log('frames', n);
}
await browser.close();
