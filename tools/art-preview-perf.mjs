// Usage: node tools/art-preview-perf.mjs <url> [seconds=4] [w=1280] [h=800]
// Measures requestAnimationFrame cadence on a page (headless Chromium, software GL).
import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
const [url, secs = '4', w = '1280', h = '800'] = process.argv.slice(2);
const browser = await pw.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(1500);
const r = await page.evaluate(async (ms) => {
  const t = []; let last = performance.now();
  await new Promise(res => { const end = last + ms; const f = (n) => { t.push(n - last); last = n; if (n < end) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  const long = []; let acc = 0; for (const x of t) { acc += x; if (x > 50) long.push([Math.round(acc), Math.round(x)]); }
  t.sort((a, b) => a - b);
  return { long, frames: t.length, median: t[t.length >> 1], p95: t[Math.floor(t.length * 0.95)], max: t[t.length - 1] };
}, +secs * 1000);
console.log(JSON.stringify(r));
await browser.close();
