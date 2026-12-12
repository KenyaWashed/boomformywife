// Usage: node tools/shot.mjs <url> <out.png> [waitMs=2500] [width=1280] [height=800] [keys...]
// Screenshots a page with a bundled headless Chromium. Prints console errors.
import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
const [url, out, waitMs = '2500', w = '1280', h = '800', ...keys] = process.argv.slice(2);
const browser = await pw.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--autoplay-policy=no-user-gesture-required'], headless: true });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const errs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', e => errs.push(`[pageerror] ${e.message}`));
await page.goto(url, { waitUntil: 'load' });
for (const k of keys) { await page.keyboard.press(k); await page.waitForTimeout(150); }
await page.waitForTimeout(+waitMs);
await page.screenshot({ path: out });
console.log('saved', out);
if (errs.length) console.log(errs.slice(0, 20).join('\n'));
await browser.close();
