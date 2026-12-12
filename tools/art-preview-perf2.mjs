import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
const [url, secs = '12'] = process.argv.slice(2);
const browser = await pw.launch({ executablePath: await chromium.executablePath(), args: process.env.ARTCPU ? [...chromium.args.filter(a => !/gl=|angle|swiftshader|gpu/.test(a)), '--disable-gpu', '--disable-accelerated-2d-canvas'] : chromium.args, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__work = []; window.__flush = location.search.includes('flush=1');
  window.requestAnimationFrame = (cb) => raf((n) => { const a = performance.now(); cb(n); if (window.__flush) { const cv = document.querySelector("canvas"); if (cv) cv.getContext("2d").getImageData(0,0,1,1); } const b = performance.now(); window.__work.push([Math.round(a), Math.round(b - a)]); });
});
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(+secs * 1000);
const r = await page.evaluate(() => { const w = window.__work; const gaps = []; for (let i = 1; i < w.length; i++) { const g = w[i][0] - w[i-1][0]; if (g > 100 || w[i][1] > 50) gaps.push({ at: w[i][0], gap: g, work: w[i][1], prevWork: w[i-1][1] }); } const ws = w.map(x => x[1]).sort((a,b)=>a-b); return { n: w.length, medWork: ws[ws.length>>1], p95: ws[Math.floor(ws.length*.95)], gaps }; });
console.log(JSON.stringify(r));
await browser.close();
