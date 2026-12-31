// VPEX regression check (lead_card_taps): on touch screens the lead card's top row (Previous / Back, Skip, Remove,
// Profile) and its hot-list star keep their look but answer a ~44 px tap, without reaching into each other or any
// other button; a tap just outside Skip's edge still skips; computers (mouse) are unchanged.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/lead_card_taps.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const ev = (page, f, a) => page.evaluate(f, a);
async function open(br, c, hash) {
  const ctx = await br.newContext({ viewport: { width: c.w, height: c.h || 860 }, colorScheme: c.s, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/New_York' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.clock.install({ time: new Date('2026-11-04T11:30:00-05:00') });   // a weekday late morning in New York
  await page.addInitScript(() => { try { sessionStorage.setItem('vpex_demo_hi', '1'); } catch (e) {} });
  if (c.th) await page.addInitScript(t => { try { localStorage.setItem('dovetail_dialer_theme_v1', t); } catch (e) {} }, c.th);
  await page.route(/gstatic\.com\/firebasejs|fonts\.g/, r => r.abort());
  await page.goto(BASE + hash); await page.waitForSelector('#callBtn', { timeout: 20000 }); await page.waitForTimeout(1500);
  await ev(page, () => { document.querySelectorAll('.toast').forEach(t => t.remove()); const e = document.getElementById('skipBtn'); if (e) e.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(300);
  return { ctx, page, errs };
}
// how far past each edge a tap still lands on the button, and which other buttons its tap box would cover
const measure = (page, sel) => ev(page, sel => {
  const el = document.querySelector(sel); if (!el || !el.offsetParent) return null; const b = el.getBoundingClientRect();
  const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === el || el.contains(e)); };
  const cx = b.left + b.width / 2, cy = b.top + b.height / 2; let up = 0, dn = 0, lf = 0, rt = 0;
  while (up < 20 && hit(cx, b.top - up - 0.5)) up++; while (dn < 20 && hit(cx, b.bottom + dn + 0.5)) dn++;
  while (lf < 20 && hit(b.left - lf - 0.5, cy)) lf++; while (rt < 20 && hit(b.right + rt + 0.5, cy)) rt++;
  const box = { l: b.left - lf, r: b.right + rt, t: b.top - up, b: b.bottom + dn };
  const others = [...document.querySelectorAll('#mainArea button, #mainArea a, #mainArea input, #mainArea select, #mainArea [data-open-lead]')].filter(o => o !== el && !o.contains(el) && !el.contains(o) && o.offsetParent);
  const steals = others.filter(o => { const r = o.getBoundingClientRect(); const x = Math.min(Math.max(r.left + r.width / 2, box.l), box.r), y = Math.min(Math.max(r.top + r.height / 2, box.t), box.b);
    return r.width && r.left + r.width / 2 >= box.l && r.left + r.width / 2 <= box.r && r.top + r.height / 2 >= box.t && r.top + r.height / 2 <= box.b; }).map(o => o.id || o.className);
  // every other button's own middle still answers as itself
  const lost = others.filter(o => { const r = o.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return false; const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && el.contains(e) && !o.contains(e); }).map(o => o.id || o.className);
  return { w: Math.round(b.width), h: Math.round(b.height), W: Math.round(box.r - box.l), H: Math.round(box.b - box.t), mid: hit(cx, cy), steals, lost };
}, sel);
(async () => {
  const br = await chromium.launch();
  const C = [{ n: '390-dark', w: 390, s: 'dark' }, { n: '390-light', w: 390, s: 'light' }, { n: '375x667-light', w: 375, h: 667, s: 'light' },
    { n: '390-light/starfighter', w: 390, s: 'light', th: 'starfighter' }, { n: '360-dark/neobrutalism', w: 360, s: 'dark', th: 'neobrutalism' }];
  for (const c of C) for (const o of (c.n === '390-dark' ? ['insurance', 'mca', 'solar'] : ['insurance'])) {
    const { ctx, page, errs } = await open(br, c, '#demo-' + o);
    const t = c.n + ' ' + o + ' ';
    // log one outcome first so Previous is live
    for (const [sel, minW, minH] of [['#skipBtn', 43, 42], ['#removeLeadBtn', 60, 42], ['#prevBtn', 42, 42], ['.lead-name-row .star-btn', 42, 42]]) {
      const r = await measure(page, sel);
      check(t + sel + ' is on the card', !!r, r);
      if (!r) continue;
      check(t + sel + ' keeps its look (box no taller than 40 px)', r.h <= 40, r);
      check(t + sel + ' answers a ~44 px tap', r.mid && r.W >= minW && r.H >= minH, r);
      check(t + sel + ' tap box covers no other button', !r.steals.length && !r.lost.length, r);
    }
    // a tap 3 px above Skip's top edge still skips to the next lead
    const before = await ev(page, () => document.querySelector('.lead-name').textContent);
    const sb = await ev(page, () => { const b = document.getElementById('skipBtn').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top - 3 }; });
    await page.touchscreen.tap(sb.x, sb.y); await page.waitForTimeout(500);
    const after = await ev(page, () => document.querySelector('.lead-name').textContent);
    check(t + 'a tap just above Skip skips the lead', after && after !== before, { before, after });
    const sw = await ev(page, () => document.documentElement.scrollWidth);
    check(t + 'no sideways scroll', sw <= c.w, sw);
    check(t + 'no page errors', !errs.length, errs);
    await ctx.close();
  }
  // computers (mouse): unchanged, no invisible frames
  for (const s of ['light', 'dark']) {
    const { ctx, page, errs } = await open(br, { w: 1280, s }, '#demo-insurance');
    const pe = await ev(page, () => ['#skipBtn', '#removeLeadBtn', '#prevBtn', '.lead-name-row .star-btn'].map(q => { const e = document.querySelector(q); return e ? getComputedStyle(e, '::before').content : 'missing'; }));
    check('1280 ' + s + ': no tap frames with a mouse', pe.every(x => x === 'none' || x === 'normal'), pe);
    check('1280 ' + s + ': no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close(); console.log(`lead_card_taps: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
