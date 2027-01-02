// VPEX regression check (pipeline_taps): on touch screens the small buttons reps use on Pipeline, Tasks and Calendar keep
// their look but answer a ~44 px tap: Move on a Pipeline card's next-step line (34 px), the card's call (38 px) and
// remove (40 px) buttons, Tasks' "Completed (N)" toggle (18 px of text) and the Calendar's lead names (32 px; they clip
// their text, so they grow by padding and give it back as negative margin: nothing on the page moves). No frame takes
// a tap from another control; a tap just outside the old edge works; computers (mouse) are unchanged.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/pipeline_taps.js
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
  return { ctx, page, errs };
}
const view = async (page, v) => { await ev(page, v => { document.querySelectorAll('.toast').forEach(t => t.remove()); document.querySelector('#viewTabs [data-view="' + v + '"]').click(); }, v); await page.waitForTimeout(500); };
const closeAll = page => ev(page, () => { document.querySelectorAll('.modal-backdrop, .modal-bg, .sheet-bg, .lp-backdrop').forEach(m => m.click()); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
// the tap box of the n-th visible match: how far a tap still lands on it in each direction, and whose middle it covers
const measure = (page, sel, n) => ev(page, ([sel, n]) => {
  const el = [...document.querySelectorAll(sel)].filter(e => e.offsetParent)[n || 0]; if (!el) return null;
  el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect();
  const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === el || el.contains(e)); };
  const cx = b.left + b.width / 2, cy = b.top + b.height / 2; let up = 0, dn = 0, lf = 0, rt = 0;
  while (up < 25 && hit(cx, b.top - up - 0.5)) up++; while (dn < 25 && hit(cx, b.bottom + dn + 0.5)) dn++;
  while (lf < 25 && hit(b.left - lf - 0.5, cy)) lf++; while (rt < 25 && hit(b.right + rt + 0.5, cy)) rt++;
  const box = { l: b.left - lf, r: b.right + rt, t: b.top - up, b: b.bottom + dn };
  const others = [...document.querySelectorAll('#mainArea button, #mainArea a, #mainArea input, #mainArea select, #mainArea textarea, #mainArea [data-open-lead]')]
    .filter(o => o !== el && !o.contains(el) && !el.contains(o) && o.offsetParent);
  const steals = others.filter(o => { const r = o.getBoundingClientRect(); const mx = r.left + r.width / 2, my = r.top + r.height / 2;
    return r.width && mx >= box.l && mx <= box.r && my >= box.t && my <= box.b; }).map(o => o.id || o.className);
  const lost = others.filter(o => { const r = o.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight || !r.width) return false; const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && el.contains(e) && !o.contains(e); }).map(o => o.id || o.className);
  return { w: Math.round(b.width), h: Math.round(b.height), W: Math.round(box.r - box.l), H: Math.round(box.b - box.t), mid: hit(cx, cy), steals, lost };
}, [sel, n]);
// every card's place on the page, with and without the touch rule for Calendar names (they must match: nothing moves)
const layout = page => ev(page, () => [...document.querySelectorAll('#mainArea .cal-item, #mainArea .cal-l1, #mainArea .cal-acts')].slice(0, 40).map(e => { const r = e.getBoundingClientRect(); return Math.round(r.top + scrollY) + ':' + Math.round(r.height); }).join(','));
const noRule = page => ev(page, () => { const s = document.createElement('style'); s.id = 'pt-off'; s.textContent = '.cal-item .cal-name { min-height: 32px !important; padding: 4px 0 !important; margin: 0 !important; }'; document.head.appendChild(s); });
const CTRL = [['pipeline', 'button.nx-go', 'Move (next step)', [30, 38]], ['pipeline', '.pipe-item-controls .pipe-call', 'card call button', [36, 40]], ['pipeline', '.pipe-item-controls .pipe-delete-btn', 'card remove button', [36, 42]],
  ['tasks', '#toggleDoneTasks', 'Completed toggle', [14, 24]], ['calendar', '.cal-item .cal-name', 'Calendar lead name', [40, 46]]];
(async () => {
  const br = await chromium.launch();
  const C = [{ n: '390-light', w: 390, s: 'light' }, { n: '390-dark', w: 390, s: 'dark' }, { n: '375x667-light', w: 375, h: 667, s: 'light' },
    { n: '390-light/starfighter', w: 390, s: 'light', th: 'starfighter' }, { n: '360-dark/neobrutalism', w: 360, h: 740, s: 'dark', th: 'neobrutalism' }];
  for (const c of C) for (const o of (c.n === '390-light' ? ['insurance', 'realestate', 'solar'] : c.n === '390-dark' ? ['insurance', 'mca'] : ['insurance'])) {
    const { ctx, page, errs } = await open(br, c, '#demo-' + o);
    const t = c.n + ' ' + o + ' ';
    for (const [v, sel, name, look] of CTRL) {
      await view(page, v);
      for (const n of [0, 1]) {
        const r = await measure(page, sel, n);
        if (!r && n) continue;
        check(t + name + ' #' + n + ' is on ' + v, !!r, r);
        if (!r) continue;
        check(t + name + ' #' + n + ' keeps its size', r.h >= look[0] && r.h <= look[1], r);
        check(t + name + ' #' + n + ' answers a ~44 px tap', r.mid && r.H >= 43 && r.W >= 44, r);
        check(t + name + ' #' + n + ' tap box covers no other control', !r.steals.length && !r.lost.length, r);
      }
    }
    // Completed open: the toggle still covers none of the finished tasks under it
    await view(page, 'tasks');
    await ev(page, () => { const b = document.getElementById('toggleDoneTasks'); b && b.click(); }); await page.waitForTimeout(400);
    const ro = await measure(page, '#toggleDoneTasks');
    check(t + 'Completed open: toggle covers no finished task', ro && !ro.steals.length && !ro.lost.length && ro.H >= 43, ro);
    // a tap 10 px above the toggle's text closes it again
    const tb = await ev(page, () => { const e = document.getElementById('toggleDoneTasks'); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.left + 40, y: b.top - 10, txt: e.textContent }; });
    await page.touchscreen.tap(tb.x, tb.y); await page.waitForTimeout(400);
    const after = await ev(page, () => { const e = document.getElementById('toggleDoneTasks'); return e ? e.textContent : 'gone'; });
    check(t + 'a tap just above "Completed" toggles it', after !== tb.txt && /▾/.test(after), { before: tb.txt, after });
    // a tap 4 px below Move opens the move picker
    await view(page, 'pipeline');
    const mv = await ev(page, () => { const e = document.querySelector('button.nx-go'); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.bottom + 4 }; });
    const sheet = () => ev(page, () => { const e = document.getElementById('fuSheet'); return !!e && e.classList.contains('show'); });
    const m0 = await sheet();
    await page.touchscreen.tap(mv.x, mv.y); await page.waitForTimeout(500);
    const m1 = await sheet();
    check(t + 'a tap just below Move opens the move picker', !m0 && m1, { m0, m1 });
    await ev(page, () => { const e = document.getElementById('fuSheet'); if (e) e.classList.remove('show'); }); await closeAll(page); await page.waitForTimeout(300);
    // Calendar: nothing moves; a tap 5 px above a lead name opens that lead
    await view(page, 'calendar');
    const l1 = await layout(page); await noRule(page); await page.waitForTimeout(100); const l0 = await layout(page);
    await ev(page, () => document.getElementById('pt-off').remove()); await page.waitForTimeout(100);
    check(t + 'Calendar: every card stays where it was', l1 === l0 && l1.length > 0, { l0: l0.slice(0, 120), l1: l1.slice(0, 120) });
    const cn = await ev(page, () => { const e = [...document.querySelectorAll('.cal-item .cal-name')].find(x => x.offsetParent); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.left + Math.min(30, b.width / 2), y: b.top + 1, name: e.textContent }; });
    await page.touchscreen.tap(cn.x, cn.y); await page.waitForTimeout(500);
    const opened = await ev(page, n => [...document.querySelectorAll('.lp-name, .lead-profile h2, [role="dialog"] h2, [role="dialog"] h3')].some(e => e.offsetParent && e.textContent.includes(n)), cn.name);
    check(t + 'a tap at the top edge of a Calendar name opens the lead', opened, cn);
    await closeAll(page);
    const sw = await ev(page, () => document.documentElement.scrollWidth);
    check(t + 'no sideways scroll', sw <= c.w, sw);
    check(t + 'no page errors', !errs.length, errs);
    await ctx.close();
  }
  // computers (mouse): unchanged, no invisible frames, Calendar names at their old size
  for (const s of ['light', 'dark']) {
    const { ctx, page, errs } = await open(br, { w: 1280, h: 860, s }, '#demo-insurance');
    await view(page, 'pipeline');
    const pe = await ev(page, () => ['button.nx-go', '.pipe-item-controls .pipe-call', '.pipe-item-controls .pipe-delete-btn'].map(q => { const e = document.querySelector(q); return e ? getComputedStyle(e, '::before').content : 'missing'; }));
    check('1280 ' + s + ': no Pipeline tap frames with a mouse', pe.every(x => x === 'none' || x === 'normal'), pe);
    await view(page, 'calendar');
    const h = await ev(page, () => { const e = document.querySelector('.cal-item .cal-name'); return e ? Math.round(e.getBoundingClientRect().height) : -1; });
    check('1280 ' + s + ': Calendar names keep their mouse size', h >= 28 && h <= 36, h);
    check('1280 ' + s + ': no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close(); console.log(`pipeline_taps: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
