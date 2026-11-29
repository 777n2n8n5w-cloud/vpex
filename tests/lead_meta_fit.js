// VPEX regression check (lead_meta_fit). Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then NODE_PATH=<playwright> node tests/lead_meta_fit.js
// The line under the phone number (the lead's local time, then the qualifying answers) swipes sideways on phones. When part
// of it is out of view it fades at the right edge (class "more") until swiped to the end, instead of showing a cut-off sliver.
// On computers and tablets (no swipe) it wraps, so the qualifying answers are always fully in view, also when the lead is
// outside calling hours (that warning used to take the whole line and push the answers off the card).
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const DAY = '2026-11-30T16:30:00Z', NIGHT = '2026-11-30T07:30:00Z';   // Mon 11:30 AM / 2:30 AM in New York
const geo = p => p.evaluate(() => {
  const m = document.querySelector('#mainContent .lead-meta, .card .lead-meta'); if (!m) return null;
  const card = m.closest('.card').getBoundingClientRect(), b = m.getBoundingClientRect(), q = m.querySelector('.qf-row'), w = m.querySelector('.lead-where');
  const qb = q ? q.getBoundingClientRect() : null, s = getComputedStyle(m);
  return { more: m.classList.contains('more'), over: m.scrollWidth - m.clientWidth, sl: m.scrollLeft, mask: s.webkitMaskImage || s.maskImage, wrap: s.flexWrap,
    q: qb && { l: qb.left, r: qb.right, t: qb.top }, card: { l: card.left, r: card.right }, row: { l: b.left, r: b.right }, late: !!(w && w.classList.contains('late')), wh: w ? w.getBoundingClientRect().top : 0, ww: w ? w.getBoundingClientRect().width : 0,
    sw: document.documentElement.scrollWidth, vw: innerWidth };
});
(async () => {
  const br = await chromium.launch();
  const runs = [];
  for (const o of ['insurance', 'realestate', 'mca', 'auto', 'solar']) {
    runs.push({ o, w: 390, s: 'dark', t: DAY }, { o, w: 390, s: 'light', t: NIGHT }, { o, w: 1280, s: 'light', t: DAY }, { o, w: 1280, s: 'dark', t: NIGHT });
  }
  runs.push({ o: 'insurance', w: 768, s: 'light', t: NIGHT, touch: true });
  for (const c of runs) {
    const tag = c.o + ' ' + c.w + ' ' + c.s + ' ' + (c.t === DAY ? 'day' : 'night');
    const phone = c.w < 500;
    const ctx = await br.newContext({ viewport: { width: c.w, height: 900 }, colorScheme: c.s, isMobile: phone || !!c.touch, hasTouch: phone || !!c.touch, timezoneId: 'America/New_York' });
    await ctx.route(/gstatic\.com\/firebasejs|fonts\.(googleapis|gstatic)\.com|cloudfunctions/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date(c.t) });
    await p.goto(BASE + '#demo-' + c.o); await p.waitForTimeout(2500);
    const g = await geo(p);
    check(tag + ': line under the number is there with qualifying answers', g && g.q, g);
    if (!g || !g.q) { await ctx.close(); continue; }
    check(tag + ': lead-where late matches the clock', g.late === (c.t === NIGHT), g.late);
    if (phone) {
      check(tag + ': overflowing line fades at the right edge', g.over > 2 ? g.more && /gradient/.test(g.mask) : !g.more, g);
      if (g.over > 2) {
        await p.evaluate(() => { const m = document.querySelector('.card .lead-meta'); m.scrollLeft = m.scrollWidth; });
        await p.waitForTimeout(150);
        const g2 = await geo(p);
        check(tag + ': swiped to the end, no fade and the answers in view', !g2.more && g2.q.r <= g2.row.r + 1 && (g2.q.l >= g2.row.l - 1 || g2.q.r - g2.q.l > g2.row.r - g2.row.l), g2);   // (answers wider than the row: their end is in view)
        await p.evaluate(() => { const m = document.querySelector('.card .lead-meta'); m.scrollLeft = 0; });
        await p.waitForTimeout(150);
        check(tag + ': back at the start, the fade returns', (await geo(p)).more);
      }
      // the next lead's card gets its own fade state
      await p.evaluate(() => { const b = document.getElementById('skipBtn'); if (b) b.click(); }); await p.waitForTimeout(500);
      const g3 = await geo(p);
      check(tag + ': next card: fade matches its overflow', g3 && (g3.over > 2) === g3.more, g3);
    } else {
      check(tag + ': wraps on a computer or tablet', g.wrap === 'wrap' && g.over <= 1, g);
      check(tag + ': qualifying answers fully inside the card', g.q.l >= g.card.l && g.q.r <= g.card.r, g);
      check(tag + ': no fade on a computer or tablet', !/gradient/.test(g.mask || ''), g.mask);
      if (g.ww + 6 + (g.q.r - g.q.l) <= g.row.r - g.row.l - 8) check(tag + ': local time and answers share one line when they fit', Math.abs(g.q.t - g.wh) < 8, g);
    }
    check(tag + ': no sideways scroll', g.sw <= g.vw, [g.sw, g.vw]);
    check(tag + ': no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
