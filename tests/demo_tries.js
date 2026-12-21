// VPEX regression check (demo_tries): demo leads get at most 8 tries, and a bad number shows on the first or second dial.
//  - Before build 2027-05-01 about 1,300 demo calls were spread over the first 150 leads only, so History read "Call 13"
//    and "Bad number · Call 9" (8 dials before anyone noticed the number was dead). Now a lead gets at most 8 tries, a dead
//    number is never dialed again, and once the first list is used up the calls go on down the
//    second list (60 more leads on it, 300 in all, so a visitor still has fresh leads to dial).
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/demo_tries.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };

(async () => {
  const br = await chromium.launch();
  const CF = [['insurance', 390, 'dark', '2026-12-21T10:30:00-05:00'], ['realestate', 390, 'light', '2026-12-28T11:00:00-05:00'], ['mca', 1280, 'light', '2027-01-05T16:30:00-05:00'],
    ['auto', 390, 'dark', '2026-12-17T14:00:00-05:00'], ['solar', 390, 'light', '2026-12-21T19:00:00-05:00']];
  for (const [o, w, s, at] of CF) {
    const tag = o + ' ' + w + ' ' + s + ' ' + at.slice(0, 10) + ':';
    const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 800 }, isMobile: w < 500, hasTouch: w < 500, colorScheme: s, timezoneId: 'America/New_York' });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date(at) });
    await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2500);
    const d = await p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('__mockfs') || '{}'), calls = [], L = {};
      Object.keys(fs).filter(k => /^callDays\//.test(k)).forEach(k => Object.values(fs[k].calls || {}).forEach(c => calls.push(c)));
      Object.keys(fs).filter(k => /^leadChunks\/c/.test(k)).forEach(k => Object.assign(L, fs[k].leads));
      calls.sort((a, b) => a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : 0);
      const per = {}, after = [], deadAt = {};
      calls.forEach(c => { per[c.leadId] = (per[c.leadId] || 0) + 1; if (deadAt[c.leadId]) after.push(c.name); if (c.outcomeKey === 'badnum') deadAt[c.leadId] = 1; });
      const done = Object.values(L).filter(l => l.status === 'done').length;
      const hdr = (document.body.innerText.match(/(\d+)\/300 worked/) || [])[1];
      return { n: calls.length, max: Math.max(...calls.map(c => c.attempt)), maxPer: Math.max(...Object.values(per)), bad: calls.filter(c => c.outcomeKey === 'badnum').map(c => c.attempt),
        after, leads: Object.keys(per).length, done, hdr: hdr ? +hdr : null, total: Object.keys(L).length, second: Object.keys(per).filter(id => +id.slice(2) >= 150).length, v: localStorage.getItem('dovetail_demo_v') };
    });
    check(tag + ' demo data version 16', d.v === '16:' + o, d.v);
    check(tag + ' calls seeded', d.n > 500, d.n);
    check(tag + ' 300 leads, at least 80 never called', d.total === 300 && d.total - d.leads >= 80, { total: d.total, worked: d.leads });
    check(tag + ' no lead tried more than 8 times', d.max <= 8 && d.maxPer <= 8, { max: d.max, maxPer: d.maxPer });
    check(tag + ' some bad numbers, each on the 1st or 2nd dial', d.bad.length >= 3 && d.bad.every(a => a <= 2), d.bad);
    check(tag + ' a dead number is never dialed again', !d.after.length, d.after.slice(0, 3));
    check(tag + ' worked leads = leads with calls', d.done === d.leads, { done: d.done, leads: d.leads });
    if (d.n > 1100) check(tag + ' a full two weeks reaches the second list', d.second > 20 && d.leads <= 300, { second: d.second, leads: d.leads });
    await p.evaluate(() => document.querySelectorAll('.nt,.toast').forEach(x => x.remove()));
    await p.evaluate(() => document.querySelector('#viewTabs [data-view="history"]').click()); await p.waitForTimeout(700);
    const h = await p.evaluate(() => [...document.querySelectorAll('.hist-item')].map(r => r.innerText.replace(/\s+/g, ' ')));
    const hdr = await p.evaluate(() => +((document.body.innerText.replace(/\s+/g, ' ').match(/(\d+)\/300 worked/) || [])[1] || 0));
    check(tag + ' header "N/300 worked" counts every lead called', hdr === d.leads, { hdr, leads: d.leads });
    check(tag + ' History rows', h.length >= 20, h.length);
    check(tag + ' History never shows Call 9 or more', !h.some(t => /Call (9|[1-9]\d)\b/.test(t)), h.filter(t => /Call (9|[1-9]\d)\b/.test(t)).slice(0, 3));
    const sx = await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    check(tag + ' no sideways scroll', sx);
    check(tag + ' no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
