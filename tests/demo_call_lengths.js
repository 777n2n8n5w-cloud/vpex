// VPEX regression check (demo_call_lengths): demo calls last as long as their outcome would.
//  - Before build 2027-04-29 the demo seed gave every call that wasn't No answer or Voicemail 1 to 8 minutes, so History
//    read "Bad number · 3:13 on call" and "Not interested · 7:40 on call". A bad number is a few seconds; a no is a minute
//    or two; Interested and Callback stay 1 to 8 minutes. One random draw per call either way, so nothing else moves.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/demo_call_lengths.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const RANGE = { badnum: [4, 20], notinterested: [20, 120], interested: [60, 480], callback: [60, 480], noanswer: [15, 30], voicemail: [30, 55] };

(async () => {
  const br = await chromium.launch();
  const CF = [['insurance', 390, 'dark'], ['realestate', 390, 'light'], ['mca', 1280, 'light'], ['auto', 390, 'dark'], ['solar', 390, 'light']];
  for (const [o, w, s] of CF) {
    const tag = o + ' ' + w + ' ' + s + ':';
    const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 800 }, isMobile: w < 500, hasTouch: w < 500, colorScheme: s, timezoneId: 'America/New_York' });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date('2026-12-21T10:30:00-05:00') });
    await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2500);
    const d = await p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('__mockfs') || '{}'), calls = [];
      Object.keys(fs).filter(k => /^callDays\//.test(k)).forEach(k => Object.values(fs[k].calls || {}).forEach(c => calls.push({ k: c.outcomeKey, t: c.talk })));
      return { calls, v: localStorage.getItem('dovetail_demo_v') };
    });
    check(tag + ' demo data version 17', d.v === '17:' + o, d.v);
    check(tag + ' calls seeded', d.calls.length > 500, d.calls.length);
    Object.keys(RANGE).forEach(k => {
      const xs = d.calls.filter(c => c.k === k), bad = xs.filter(c => !(typeof c.t === 'number' && c.t >= RANGE[k][0] && c.t <= RANGE[k][1]));
      check(tag + ' ' + k + ' calls last ' + RANGE[k][0] + '-' + RANGE[k][1] + ' s', xs.length > 0 && !bad.length, { n: xs.length, bad: bad.slice(0, 5) });
    });
    // History: Bad number rows say seconds, never minutes
    await p.evaluate(() => document.querySelectorAll('.nt,.toast').forEach(x => x.remove()));
    await p.evaluate(() => document.querySelector('#viewTabs [data-view="history"]').click()); await p.waitForTimeout(700);
    const rows = await p.evaluate(() => [...document.querySelectorAll('#historyList > *, .hist-item, .history-item')].map(r => r.innerText.replace(/\s+/g, ' ')).filter(t => /Bad number/.test(t) && /on call/.test(t)));
    const longBad = rows.filter(t => /\d+:\d\d on call/.test(t));
    check(tag + ' History: Bad number calls read in seconds', !longBad.length, { rows: rows.slice(0, 3), longBad: longBad.slice(0, 3) });
    const sx = await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    check(tag + ' no sideways scroll', sx);
    check(tag + ' no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
