// VPEX regression check (demo_handoff_value): handed-off demo leads carry a deal value, like every other lead past New Lead.
//  - Before build 2027-05-02 the 8 demo handoffs (the closer's appointments) sat in Pipeline's Qualified with an empty "$0"
//    box, so 8 of the 14 Qualified deals had no value and the stage total and forecast left them out. A setter prices the
//    deal when they hand it off; now the demo does too (from the lead's place in the list, so the rest of the demo is unchanged).
//  - The desktop Pipeline's value box (84px) clipped seven-figure deals (a $1,050,000 listing); the box now
//    fits ten characters in whatever font is showing (on phones too: with the fallback font, before VPEX's own loads, 104px clipped it).
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/demo_handoff_value.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };

(async () => {
  const br = await chromium.launch();
  const CF = [['insurance', 390, 'light', '2026-12-22T11:00:00-05:00'], ['realestate', 1440, 'light', '2026-12-28T10:00:00-05:00'], ['realestate', 390, 'dark', '2026-12-22T11:00:00-05:00'], ['realestate', 320, 'light', '2026-12-22T11:00:00-05:00', 'nofont'], ['mca', 1280, 'light', '2027-01-05T15:00:00-05:00'],
    ['auto', 390, 'dark', '2026-12-17T14:00:00-05:00'], ['solar', 1280, 'dark', '2026-12-21T19:00:00-05:00']];
  for (const [o, w, s, at, nofont] of CF) {
    const tag = o + ' ' + w + ' ' + s + ' ' + at.slice(0, 10) + (nofont ? ' (VPEX font not loaded)' : '') + ':';
    const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 800 }, isMobile: w < 500, hasTouch: w < 500, colorScheme: s, timezoneId: 'America/New_York' });
    await ctx.route(nofont ? /gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager|vpex-sans/ : /gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date(at) });
    await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2500);
    const d = await p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('__mockfs') || '{}'), L = {};
      Object.keys(fs).filter(k => /^leadChunks\/c/.test(k)).forEach(k => Object.assign(L, fs[k].leads));
      const all = Object.values(L), ho = all.filter(l => l.handoff), past = all.filter(l => l.stage && l.stage !== 'New Lead');
      return { ho: ho.length, hoNo: ho.filter(l => !(Number(l.amount) > 0)).map(l => l.name), pastNo: past.filter(l => !(Number(l.amount) > 0)).map(l => l.name + ' ' + l.stage),
        hoLog: ho.filter(l => !(l.stageLog || []).length).length, q: all.filter(l => l.stage === 'Qualified').reduce((a, l) => a + (Number(l.amount) || 0), 0), v: localStorage.getItem('dovetail_demo_v') };
    });
    check(tag + ' demo data version 17', d.v === '17:' + o, d.v);
    check(tag + ' handoffs seeded', d.ho >= 4, d.ho);
    check(tag + ' every handed-off lead has a value', !d.hoNo.length, d.hoNo);
    check(tag + ' every lead past New Lead has a value', !d.pastNo.length, d.pastNo);
    check(tag + ' handed-off leads say when they reached their stage', !d.hoLog, d.hoLog);
    await p.evaluate(() => document.querySelectorAll('.nt,.toast').forEach(x => x.remove()));
    await p.evaluate(() => document.querySelector('#viewTabs [data-view="pipeline"]').click()); await p.waitForTimeout(800);
    const pv = await p.evaluate(() => {
      const items = [...document.querySelectorAll('.pipe-item')], empty = [];
      items.forEach(it => { const inp = it.querySelector('.pipe-amount'), sel = it.querySelector('select'); if (inp && !inp.value.trim() && !(sel && sel.value === 'New Lead')) empty.push((it.querySelector('.pipe-item-name') || it).innerText.split('\n')[0]); });
      const txt = document.body.innerText.replace(/\s+/g, ' ');
      return { n: items.length, empty, clip: [...document.querySelectorAll('.pipe-amount')].filter(i => i.scrollWidth > i.clientWidth + 1).map(i => i.value), qh: (txt.match(/Qualified (\d+) · \$([\d.]+)([KM]?)/) || []).slice(1) };
    });
    check(tag + ' Pipeline lists deals', pv.n >= 10, pv.n);
    check(tag + ' no Pipeline deal shows an empty value box', !pv.empty.length, pv.empty);
    check(tag + ' every value fits its box ($1,050,000 included on desktop)', !pv.clip.length, pv.clip);
    if (pv.qh.length) { const amt = +pv.qh[1] * (pv.qh[2] === 'M' ? 1e6 : pv.qh[2] === 'K' ? 1e3 : 1); check(tag + ' Qualified total counts the handoffs', Math.abs(amt - d.q) <= d.q * 0.01 + 5000, { hdr: pv.qh, q: d.q }); }
    const sx = await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    check(tag + ' no sideways scroll', sx);
    check(tag + ' no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
