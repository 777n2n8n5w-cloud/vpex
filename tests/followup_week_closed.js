// VPEX regression check (followup_week_closed): the follow-up sheet's "In a week" quick pick never lands on a closed day.
//  - Before build 2027-04-30 "In a week" was the suggested time plus 7 days, unchecked: a callback logged Thursday Dec 17
//    offered "In a week · 10 AM" = Christmas Day, and one logged the Wednesday before Thanksgiving week offered Thanksgiving.
//    The suggested time and the 30/60/90-day picks already skip closed days (closedDayName); now "In a week" does too,
//    moving to the next weekday, and the chip names the day it moved to ("Mon 10 AM"). Other weeks are unchanged.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/followup_week_closed.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const CLOSED = ['2026-11-26', '2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01'];
// clock (ET), the day "In a week" should land on (ET), and the chip's small text
const CASES = [
  ['2026-12-17T10:30:00-05:00', '2026-12-28', /^Mon 10 AM$/, 'Thu Dec 17: Christmas Day moves to Mon Dec 28'],
  ['2026-12-16T10:30:00-05:00', '2026-12-28', /^Mon 10 AM$/, 'Wed Dec 16: Christmas Eve moves past Christmas and the weekend'],
  ['2026-11-18T10:30:00-05:00', '2026-11-27', /^Fri 10 AM$/, 'Wed Nov 18: Thanksgiving moves to Fri Nov 27'],
  ['2026-12-21T10:30:00-05:00', '2026-12-29', /^10 AM$/, 'Mon Dec 21: an ordinary week is unchanged'],
  ['2026-12-23T10:30:00-05:00', '2027-01-04', /^10 AM$/, 'Wed Dec 23: suggested Mon Dec 28, a week later Jan 4, unchanged']
];
const CF = [['insurance', 390, 'dark'], ['solar', 390, 'light'], ['mca', 1280, 'light']];

(async () => {
  const br = await chromium.launch();
  for (const [clock, want, sub, name] of CASES) for (const [o, w, s] of CF) {
    const tag = name + ' (' + o + ' ' + w + ' ' + s + '):';
    const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 800 }, isMobile: w < 500, hasTouch: w < 500, colorScheme: s, timezoneId: 'America/New_York' });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
    await ctx.addInitScript(() => window.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="tel:"], a[href^="sms:"]'); if (a && !e.defaultPrevented) e.preventDefault(); }));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date(clock) });
    await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2600);
    await p.evaluate(() => document.querySelectorAll('.nt,.toast').forEach(x => x.remove()));
    // a lead in an Eastern state, so the rep's clock and the lead's agree
    await p.evaluate(() => { const b = document.getElementById('callBtn'); b.scrollIntoView({ block: 'center' }); b.click(); });
    await p.waitForTimeout(1200);
    const lg = await p.evaluate(() => { const b = [...document.querySelectorAll('.out-btn[data-outcome="callback"]')].find(x => x.offsetParent); if (!b) return false; b.click(); return true; });
    check(tag + ' Callback later logged', lg);
    await p.waitForTimeout(900);
    const r = await p.evaluate(() => {
      const sh = document.getElementById('fuSheet'), wk = [...document.querySelectorAll('#fuBody [data-fu-q]')].find(b => /In a week/.test(b.textContent));
      if (!sh || !sh.classList.contains('show') || !wk) return { open: !!(sh && sh.classList.contains('show')), wk: !!wk };
      const ts = +wk.getAttribute('data-fu-at'), d = new Date(ts), ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const row = wk.parentElement, rr = row.getBoundingClientRect(), br = wk.getBoundingClientRect(), bx = document.getElementById('fuBody').getBoundingClientRect();
      const later = [...document.querySelectorAll('#fuBody .fu-later [data-fu-q]')].map(b => { const t = new Date(+b.getAttribute('data-fu-at')); return { l: b.querySelector('b').textContent, dow: t.getDay(), ymd: t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0') }; });
      return { open: true, wk: true, ymd, h: d.getHours(), dow: d.getDay(), sub: (wk.querySelector('small') || {}).textContent, fits: br.right <= bx.right + 1 && br.left >= bx.left - 1, bh: br.height, later };
    });
    if (r.later) {
      check(tag + ' 30/60/90-day picks shown', r.later.length === 3, r.later);
      check(tag + ' 30/60/90-day picks on weekdays, never closed days', r.later.every(x => x.dow % 6 !== 0 && CLOSED.indexOf(x.ymd) < 0), r.later);
    }
    check(tag + ' sheet open with "In a week"', r.open && r.wk, r);
    if (r.wk) {
      check(tag + ' lands on ' + want, r.ymd === want, r.ymd);
      check(tag + ' never a closed day or weekend', CLOSED.indexOf(r.ymd) < 0 && r.dow % 6 !== 0, r);
      check(tag + ' keeps the suggested time (10 AM)', r.h === 10, r.h);
      check(tag + ' chip reads ' + sub, sub.test(r.sub || ''), r.sub);
      check(tag + ' chip fits the sheet, 36 px+ tall', r.fits && r.bh >= 36, r);
      // tapping it picks that time for booking
      await p.evaluate(() => [...document.querySelectorAll('#fuBody [data-fu-q]')].find(b => /In a week/.test(b.textContent)).click());
      await p.waitForTimeout(300);
      const on = await p.evaluate(() => { const b = [...document.querySelectorAll('#fuBody [data-fu-q]')].find(b => /In a week/.test(b.textContent)); return b && b.getAttribute('aria-pressed'); });
      check(tag + ' a tap selects it', on === 'true', on);
    }
    const sx = await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    check(tag + ' no sideways scroll', sx);
    check(tag + ' no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
