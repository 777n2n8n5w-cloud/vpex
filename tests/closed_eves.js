// VPEX regression check (closed_eves): Christmas Eve and New Year's Eve are closed days, like Thanksgiving, Christmas and
// New Year's Day (Vincent, Dec 2026). Automatic follow-ups and suggested times skip them; a rep can still pick one by hand.
//  - Follow-up sheet on Wed Dec 23: the suggested time is Mon Dec 28 (not Christmas Eve or Christmas); the Tomorrow chip says
//    "Christmas Eve"; the Interested follow-up is saved for Monday. Wed Dec 30: Tomorrow says "New Year’s Eve", the
//    follow-up goes to Mon Jan 4. Chips fit a 390 px phone. Tue Dec 22: Wednesday is an ordinary day.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/closed_eves.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const ev = (p, f, a) => p.evaluate(f, a);

async function fuSheet(br, o, c, iso) {
  const cx = await br.newContext({ viewport: { width: c.w, height: c.w < 500 ? 844 : 800 }, colorScheme: c.s, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/New_York' });
  const p = await cx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/gstatic\.com\/firebasejs|fonts\.g|cloudfunctions/, r => r.abort());
  await p.clock.install({ time: new Date(iso) });
  await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2500);
  await p.clock.fastForward(25000); await p.waitForTimeout(80);
  const lead = await ev(p, () => { const n = document.querySelector('.lead-name'); return n && n.getAttribute('data-open-lead'); });
  await ev(p, () => document.getElementById('callBtn').click()); await p.waitForTimeout(250);
  await ev(p, () => document.querySelector('.out-btn[data-outcome="interested"]').click()); await p.waitForTimeout(600);
  return { cx, p, errs, lead };
}
const sheet = p => ev(p, () => {
  const b = document.getElementById('fuBody'), chips = [...b.querySelectorAll('.fu-days .fu-chip')];
  return { open: document.getElementById('fuSheet').classList.contains('show'), book: (document.getElementById('fuBook') || {}).textContent,
    days: chips.map(x => ({ t: x.innerText.replace(/\s+/g, ' ').trim(), on: x.classList.contains('on'), d: x.getAttribute('data-fu-day'), r: x.getBoundingClientRect().right })),
    vw: innerWidth, sw: document.documentElement.scrollWidth };
});
const saved = (p, id) => ev(p, id => window.__ho.tasks(id).map(t => new Date(t.dueAt).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' })), id);

(async () => {
  const br = await chromium.launch();
  for (const o of ['insurance', 'solar']) for (const c of [{ n: 'p-dark', w: 390, s: 'dark' }, { n: 'desk', w: 1280, s: 'light' }]) {
    const tag = o + '/' + c.n;
    for (const k of [{ n: 'Wed Dec 23', iso: '2026-12-23T19:30:00Z', tm: '2026-12-24', eve: 'Christmas Eve', book: /^Book Mon 28 /, day: 'Mon, Dec 28' },
                     { n: 'Wed Dec 30', iso: '2026-12-30T19:30:00Z', tm: '2026-12-31', eve: 'New Year’s Eve', book: /^Book Mon 4 /, day: 'Mon, Jan 4' }]) {
      const { cx, p, errs, lead } = await fuSheet(br, o, c, k.iso);
      const s = await sheet(p), tm = s.days.find(d => d.d === k.tm);
      check(tag + ' ' + k.n + ': follow-up sheet open', s.open, s);
      check(tag + ' ' + k.n + ': suggested time skips the closed days', k.book.test(s.book || '') && tm && !tm.on, s.book);
      check(tag + ' ' + k.n + ': Tomorrow chip says ' + k.eve, tm && tm.t === 'Tomorrow ' + k.eve, tm);
      check(tag + ' ' + k.n + ': chips fit, no sideways scroll', s.days.every(d => d.r <= s.vw + 0.5) && s.sw <= s.vw + 1, s);
      const t = await saved(p, lead);
      check(tag + ' ' + k.n + ': the Interested follow-up is saved for ' + k.day, t.length === 1 && t[0] === k.day, t);
      check(tag + ' ' + k.n + ': no page errors', !errs.length, errs);
      if (c.n === 'p-dark' && o === 'insurance') await p.screenshot({ path: (process.env.OUT || '/tmp') + '/closed_eves_' + k.tm + '.png' }).catch(() => {});
      await cx.close();
    }
    const { cx, p, errs } = await fuSheet(br, o, c, '2026-12-22T19:30:00Z');
    const s = await sheet(p);
    // 10 AM in the lead's own time: 10 or 11 AM New York time depending on which lead is first up (an Eastern or Central lead)
    check(tag + ' Tue Dec 22: suggested time is Tomorrow (Wed 23)', /^Book Tomorrow 1[01] /.test(s.book || ''), s.book);
    check(tag + ' Tue Dec 22: Thursday chip says Christmas Eve', (s.days.find(d => d.d === '2026-12-24') || {}).t === 'Thu 24 Christmas Eve', s.days);
    check(tag + ' Tue Dec 22: no page errors', !errs.length, errs);
    await cx.close();
  }
  await br.close();
  console.log(`closed_eves: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
