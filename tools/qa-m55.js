// M5.5 pre-launch checks on iPhone sizes: load time, frame budget, running animations, reduced motion,
// key buttons visible without scrolling, text clipping, accessible names, errors. Prints one JSON line per size.
// Run: node tools/qa-m55.js <appDir> <fallbackDir> <seed.json>
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const [, , D, FB, SEED] = process.argv;
const SIZES = [[375, 667, "SE"], [390, 844, "14"], [430, 932, "Pro Max"]];
async function open(b, w, h, reduce) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  const html = fs.readFileSync(D + '/index.html', 'utf8');
  await ctx.route('**/fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await ctx.route('http://local.test/**', r => { const u = new URL(r.request().url()); if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>' + html + '</body></html>' }); const rel = decodeURIComponent(u.pathname); for (const base of [D, FB]) { const f = path.join(base, rel); if (fs.existsSync(f)) return r.fulfill({ path: f }); } return r.fulfill({ status: 404, body: 'nf' }); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(s => { if (!localStorage.getItem('wordplay:v1')) localStorage.setItem('wordplay:v1', s); }, fs.readFileSync(SEED, 'utf8'));
  const t0 = Date.now(); await p.goto('http://local.test/', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('.h5 .cta5', { timeout: 15000 }); const loadMs = Date.now() - t0;
  return { ctx, p, errs, loadMs };
}
const inView = (p, sel) => p.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1; }, sel);
(async () => {
  const b = await chromium.launch();
  for (const [w, h, name] of SIZES) {
    const { ctx, p, errs, loadMs } = await open(b, w, h, false);
    await p.waitForTimeout(1500);
    const home = {
      ctaVisible: await inView(p, '.h5 .cta5'), modesVisible: await inView(p, '.mode5'), linksVisible: await inView(p, '.links5'),
      fps: await p.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(Math.round(n / 2)); }; requestAnimationFrame(f); })),
      animations: await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length),
      unnamedButtons: await p.evaluate(() => [...document.querySelectorAll('button')].filter(x => !(x.textContent.trim() || x.getAttribute('aria-label'))).length),
      clipped: await p.evaluate(() => [...document.querySelectorAll('.h5t,.kick5,.cap5,.cta5 span,.links5 button,.mode5 button')].filter(e => e.scrollWidth > e.clientWidth + 2).length),
      overflowX: await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    };
    // round: the action area must be reachable without scrolling the page
    await p.click('.h5 .cta5'); await p.waitForTimeout(2200);
    const round = { actionsVisible: await inView(p, '#actions'), stageFits: await p.evaluate(() => { const s = document.getElementById('stage'); return s ? s.scrollHeight <= s.clientHeight + 4 || getComputedStyle(s).overflowY !== 'visible' : null; }), overflowX: await p.evaluate(() => document.documentElement.scrollWidth > innerWidth) };
    // stop and look at the end screen: the next-round button must be on screen
    await p.click('.x5', { force: true }); await p.waitForTimeout(2600);
    const end = (await p.$('.e5')) ? { nextVisible: await inView(p, '.btns5 .cta5'), overflowX: await p.evaluate(() => document.documentElement.scrollWidth > innerWidth) } : { note: 'nothing answered, back home' };
    await ctx.close();
    // reduced motion: the world renders still, nothing loops
    const R = await open(b, w, h, true); await R.p.waitForTimeout(1500);
    const calm = { animations: await R.p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.getTiming().iterations === Infinity).length), errors: R.errs.length };
    await R.ctx.close();
    console.log(JSON.stringify({ size: name, loadMs, home, round, end, calm, errors: errs }));
  }
  await b.close();
})();
