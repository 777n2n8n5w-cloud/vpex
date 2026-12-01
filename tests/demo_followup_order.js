// VPEX regression check (demo_followup_order): in the demo offices an overdue follow-up was set on an earlier call, so it
//   never belongs to a lead whose last call came after it was due (the old seed showed "Callback later 11h ago" beside a
//   follow-up overdue since two days back). Each overdue one is due at least an hour after the lead's last call. The demo
//   keeps the same follow-ups count, overdue count and stages, and the Tasks and Pipeline tabs open cleanly.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/demo_followup_order.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const CLOCKS = [
  { n: 'Mon 9 AM', t: '2026-12-07T14:00:00Z' }, { n: 'Tue 1 AM', t: '2026-12-01T06:00:00Z' }, { n: 'Wed 3 PM', t: '2026-12-02T20:00:00Z' },
  { n: 'Fri 6 PM', t: '2026-12-04T23:00:00Z' }, { n: 'Sat noon', t: '2026-12-05T17:00:00Z' }, { n: 'Sun 8 PM', t: '2026-12-06T01:00:00Z' },
  { n: 'Mon after Thanksgiving', t: '2026-11-30T15:00:00Z' },
];
const DEMOS = ['insurance', 'realestate', 'mca', 'auto', 'solar'];

(async () => {
  const br = await chromium.launch();
  for (let i = 0; i < CLOCKS.length; i++) {
    const k = CLOCKS[i], o = DEMOS[i % DEMOS.length], tag = k.n + ' ' + o + ':';
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: i % 2 ? 'dark' : 'light', timezoneId: 'America/New_York' });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date(k.t) });
    await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2500);
    const fs = await p.evaluate(() => JSON.parse(localStorage.getItem('__mockfs')));
    const now = Date.parse(k.t), fus = [];
    Object.keys(fs).filter(x => /^leadChunks\/c\d+$/.test(x)).forEach(x => Object.values(fs[x].leads || {}).forEach(L => {
      (L.tasks || []).forEach(t => fus.push({ n: L.name, due: t.dueAt, called: Date.parse(L.calledAt), stage: L.stage, done: t.done }));
    }));
    const over = fus.filter(f => !f.done && f.due < now);
    check(tag + ' the demo has follow-ups (10+ open)', fus.filter(f => !f.done).length >= 10, fus.length);
    check(tag + ' some are overdue', over.length >= 3, over.length);
    const bad = over.filter(f => !(f.called < f.due - 3600000)).map(f => ({ n: f.n, dueH: ((f.due - now) / 36e5).toFixed(1), calledH: ((f.called - now) / 36e5).toFixed(1) }));
    check(tag + ' every overdue follow-up is due 1h+ after the lead\'s last call', !bad.length, bad);
    check(tag + ' every follow-up lead has a stage before Committed', fus.every(f => f.stage && f.stage !== 'Committed'), fus.map(f => f.stage));
    for (const v of ['tasks', 'pipeline']) {
      await p.evaluate(v => document.querySelector('#viewTabs [data-view="' + v + '"]').click(), v); await p.waitForTimeout(400);
      const g = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: innerWidth, txt: document.body.innerText }));
      check(tag + ' ' + v + ' opens without sideways scroll', g.sw <= g.vw, g.sw);
      if (v === 'tasks') check(tag + ' Tasks shows overdue follow-ups', /Overdue/.test(g.txt));
    }
    check(tag + ' no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log('demo_followup_order: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
