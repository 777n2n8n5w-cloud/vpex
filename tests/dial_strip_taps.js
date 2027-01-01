// VPEX regression check (dial_strip_taps): on touch screens the Dial strip's pills (Manual dial, Call N late follow-ups)
// keep their 34 px look but answer a ~44 px tap. The Sort & filter row sits flush above the strip, so the frame grows
// down into the free space before the lead card and never takes a tap from Sort & filter, the other pill or the card.
// On short phones (the strip scrolls sideways there) the frame isn't clipped and the strip doesn't scroll up and down.
// The spacing from the pills to the lead card is unchanged; computers (mouse) are unchanged.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/dial_strip_taps.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const ev = (page, f, a) => page.evaluate(f, a);
async function open(br, c, hash) {
  const ctx = await br.newContext({ viewport: { width: c.w, height: c.h || 844 }, colorScheme: c.s, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/New_York' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.clock.install({ time: new Date('2026-11-04T11:30:00-05:00') });   // a weekday late morning in New York
  await page.addInitScript(() => { try { sessionStorage.setItem('vpex_demo_hi', '1'); } catch (e) {} });
  if (c.th) await page.addInitScript(t => { try { localStorage.setItem('dovetail_dialer_theme_v1', t); } catch (e) {} }, c.th);
  await page.route(/gstatic\.com\/firebasejs|fonts\.g/, r => r.abort());
  await page.goto(BASE + hash); await page.waitForSelector('#callBtn', { timeout: 20000 }); await page.waitForTimeout(1500);
  await ev(page, () => { document.querySelectorAll('.toast').forEach(t => t.remove()); const e = document.querySelector('.dial-strip'); if (e) e.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(300);
  return { ctx, page, errs };
}
const measure = (page, sel) => ev(page, sel => {
  const el = document.querySelector(sel); if (!el || !el.offsetParent) return null; const b = el.getBoundingClientRect();
  const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === el || el.contains(e)); };
  const cx = b.left + b.width / 2, cy = b.top + b.height / 2; let up = 0, dn = 0, lf = 0, rt = 0;
  while (up < 20 && hit(cx, b.top - up - 0.5)) up++; while (dn < 20 && hit(cx, b.bottom + dn + 0.5)) dn++;
  while (lf < 20 && hit(b.left - lf - 0.5, cy)) lf++; while (rt < 20 && hit(b.right + rt + 0.5, cy)) rt++;
  const box = { l: b.left - lf, r: b.right + rt, t: b.top - up, b: b.bottom + dn };
  const others = [...document.querySelectorAll('#mainArea button, #mainArea a, #mainArea input, #mainArea select, #mainArea [data-open-lead], #queueControls button, #queueControls a')]
    .filter(o => o !== el && !o.contains(el) && !el.contains(o) && o.offsetParent);
  const steals = others.filter(o => { const r = o.getBoundingClientRect(); const mx = r.left + r.width / 2, my = r.top + r.height / 2;
    return r.width && mx >= box.l && mx <= box.r && my >= box.t && my <= box.b; }).map(o => o.id || o.className);
  const lost = others.filter(o => { const r = o.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return false; const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && el.contains(e) && !o.contains(e); }).map(o => o.id || o.className);
  // the row just above the strip (Sort & filter) still owns every point down to its own bottom edge
  const sort = document.getElementById('qcSortBtn'), sr = sort && sort.getBoundingClientRect();
  const sortKept = !sr || [1, 2, 3].every(d => { const y = Math.min(sr.bottom, b.top) - d; if (y < b.top - 20) return true; const e = document.elementFromPoint(cx, y); return !e || !el.contains(e); });
  return { w: Math.round(b.width), h: Math.round(b.height), W: Math.round(box.r - box.l), H: Math.round(box.b - box.t), up, dn, mid: hit(cx, cy), steals, lost, sortKept };
}, sel);
const PILLS = [['#mdToggle', 'Manual dial'], ['.dial-strip [data-need="overdue"]', 'Call late follow-ups']];
(async () => {
  const br = await chromium.launch();
  const C = [{ n: '390-light', w: 390, s: 'light', gap: 28 }, { n: '390-dark', w: 390, s: 'dark', gap: 28 }, { n: '375x667-light', w: 375, h: 667, s: 'light', gap: 24 },
    { n: '390-light/starfighter', w: 390, s: 'light', th: 'starfighter' }, { n: '360-dark/neobrutalism', w: 360, h: 740, s: 'dark', th: 'neobrutalism' }];
  for (const c of C) for (const o of (c.n === '390-light' ? ['insurance', 'mca', 'solar'] : c.n === '375x667-light' ? ['insurance', 'realestate'] : ['insurance'])) {
    const { ctx, page, errs } = await open(br, c, '#demo-' + o);
    const t = c.n + ' ' + o + ' ';
    for (const [sel, name] of PILLS) {
      const r = await measure(page, sel);
      check(t + name + ' is in the strip', !!r, r);
      if (!r) continue;
      check(t + name + ' keeps its look (34-38 px tall)', r.h >= 30 && r.h <= 38, r);
      check(t + name + ' answers a ~44 px tap', r.mid && r.H >= 43 && r.W >= 44 && r.W >= r.w + 2, r);
      check(t + name + ' frame grows down, not up into Sort & filter', r.up <= 2 && r.sortKept, r);
      check(t + name + ' tap box covers no other button', !r.steals.length && !r.lost.length, r);
    }
    const lay = await ev(page, () => { const s = document.querySelector('.dial-strip'), p = document.getElementById('mdToggle'), card = document.querySelector('#mainArea > .card');
      return { gap: p && card ? Math.round(card.getBoundingClientRect().top - p.getBoundingClientRect().bottom) : null, sh: s.scrollHeight, ch: s.clientHeight, ov: getComputedStyle(s).overflowX }; });
    if (c.gap) check(t + 'pills to lead card spacing unchanged (' + c.gap + ' px)', lay.gap === c.gap, lay);
    check(t + 'strip does not scroll up and down', lay.ov === 'visible' || lay.sh <= lay.ch, lay);
    // a tap 7 px below Manual dial's bottom edge still flips the switch
    const mb = await ev(page, () => { const b = document.getElementById('mdToggle').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.bottom + 7, on: document.getElementById('mdToggle').getAttribute('aria-checked') }; });
    await page.touchscreen.tap(mb.x, mb.y); await page.waitForTimeout(500);
    const on = await ev(page, () => { const e = document.getElementById('mdToggle'); return e ? e.getAttribute('aria-checked') : 'gone'; });
    check(t + 'a tap just below Manual dial switches it', on !== mb.on, { before: mb.on, after: on });
    const sw = await ev(page, () => document.documentElement.scrollWidth);
    check(t + 'no sideways scroll', sw <= c.w, sw);
    check(t + 'no page errors', !errs.length, errs);
    await ctx.close();
  }
  // computers (mouse): unchanged, no invisible frames
  for (const s of ['light', 'dark']) {
    const { ctx, page, errs } = await open(br, { w: 1280, h: 860, s }, '#demo-insurance');
    const pe = await ev(page, () => ['#mdToggle', '.dial-strip .need-pill'].map(q => { const e = document.querySelector(q); return e ? getComputedStyle(e, '::before').content : 'missing'; }));
    check('1280 ' + s + ': no tap frames with a mouse', pe.every(x => x === 'none' || x === 'normal' || x === 'missing'), pe);
    check('1280 ' + s + ': no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close(); console.log(`dial_strip_taps: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
