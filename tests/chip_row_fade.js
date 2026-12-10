// VPEX regression check (chip_row_fade): chip rows that swipe sideways show there are more chips.
//  On a phone the History outcome chips (All, Interested, Callback later, Voicemail, No answer, Not interested, Bad number)
//  sit in one row that scrolls sideways; at 390 px the row was cut mid-chip at the screen edge with no cue that it scrolls.
//  Now any .filter-row that runs past the edge fades out there (class "more") until it's swiped to the end; rows that
//  fit or wrap (computers) never fade. Tapping a chip still filters.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/chip_row_fade.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 400)); } };
const look = (p, sel) => p.evaluate(sel => {
  const r = document.querySelector(sel); if (!r || !r.offsetParent) return null;
  const cs = getComputedStyle(r), m = cs.maskImage || cs.webkitMaskImage || 'none', chips = [...r.querySelectorAll('.filter-chip')];
  const rr = r.getBoundingClientRect(), last = chips[chips.length - 1];
  return { mask: m, more: r.classList.contains('more'), scrolls: r.scrollWidth > r.clientWidth + 1, n: chips.length, right: rr.right,
    lastR: last && last.getBoundingClientRect().right, ov: document.documentElement.scrollWidth > innerWidth };
}, sel);
const tab = async (p, name, touch) => { const b = p.getByRole('button', { name, exact: true }).first(); if (touch) await b.tap(); else await b.click(); await p.waitForTimeout(700); };
(async () => {
  const br = await chromium.launch();
  for (const o of ['insurance', 'realestate', 'mca', 'auto', 'solar']) {
    for (const [w, h, scheme, touch] of [[390, 844, 'light', true], [390, 844, 'dark', true], [360, 640, 'light', true], [768, 1024, 'light', true], [1280, 900, 'light', false]]) {
      const tag = o + ' ' + w + ' ' + scheme;
      const ctx = await br.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, colorScheme: scheme, timezoneId: 'America/New_York' });
      await ctx.addInitScript(() => { try { sessionStorage.setItem('vpex_demo_hi', '1'); } catch (e) {} });
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.clock.install({ time: new Date('2026-12-10T19:00:00Z') });   // Thu 2 PM in New York
      await p.route(/gstatic\.com\/firebasejs|googleapis|cloudfunctions/, r => r.abort());
      await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2500);
      await tab(p, 'History', touch);
      const a = await look(p, '#filterRow');
      check(tag + ': History chips are there', a && a.n >= 5, a);
      if (!a) { await ctx.close(); continue; }
      check(tag + ': no sideways page scroll', !a.ov, a);
      if (a.scrolls) {
        check(tag + ': row runs past the edge, so it fades there', a.more && /gradient/.test(a.mask), a);
        await p.evaluate(() => { const r = document.querySelector('#filterRow'); r.scrollLeft = r.scrollWidth; });
        await p.waitForTimeout(250);
        const b = await look(p, '#filterRow');
        check(tag + ': swiped to the end: no fade, last chip fully in view', !b.more && b.mask === 'none' && b.lastR <= b.right + 1, b);
        await p.evaluate(() => { document.querySelector('#filterRow').scrollLeft = 0; });
        await p.waitForTimeout(250);
        const c = await look(p, '#filterRow');
        check(tag + ': swiped back: fade is back', c.more && /gradient/.test(c.mask), c);
      } else {
        check(tag + ': row fits or wraps: no fade', !a.more && a.mask === 'none', a);
      }
      if (w >= 1280) check(tag + ': computers: History chips never fade', !a.more, a);
      if (w <= 390) check(tag + ': phones: History chips swipe', a.scrolls, a);
      // a tap on a chip still filters, and the row re-rendered by the filter keeps the right fade state
      const chip = p.locator('#filterRow [data-filter="interested"]');
      if (touch) await chip.tap(); else await chip.click();
      await p.waitForTimeout(500);
      const on = await p.evaluate(() => { const c = document.querySelector('#filterRow .filter-chip.active'); return c && c.getAttribute('data-filter'); });
      check(tag + ': tapping Interested filters to it', on === 'interested', on);
      const d = await look(p, '#filterRow');
      check(tag + ': after the filter, fade matches the row', d && d.more === (d.scrolls && d.lastR > d.right + 1), d);
      // the other tabs' chip rows: fade only while something is out of view
      for (const t of ['Pipeline', 'Tasks']) {
        await tab(p, t, touch);
        const rows = await p.evaluate(() => [...document.querySelectorAll('.filter-row')].filter(r => r.offsetParent).map(r => ({ more: r.classList.contains('more'), hidden: r.scrollWidth - r.clientWidth - r.scrollLeft > 2 })));
        check(tag + ': ' + t + ': every chip row fades only when chips are out of view', rows.every(r => r.more === r.hidden), rows);
      }
      check(tag + ': no page errors', errs.length === 0, errs);
      await ctx.close();
    }
  }
  await br.close();
  console.log('chip_row_fade: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
