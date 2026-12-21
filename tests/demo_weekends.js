// VPEX regression check (demo_weekends): the demo offices don't put follow-ups or closer appointments on a Saturday or Sunday.
//  - Automatic follow-ups count business days (addBusinessDays skips weekends), but the demo seeded them 2 days back and 1 or 3
//    days ahead, so a Monday visitor saw "Overdue · Sat, Dec 12" on auto follow-ups and Sunday appointments on the Calendar.
//  - A seeded follow-up or appointment that would land on a weekend now moves off it (earlier if overdue, later if upcoming),
//    still inside the lead's calling hours, alongside the closed holidays (demo_closed_days.js). Demo data version 16.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/demo_weekends.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const ZN = { NY: 'America/New_York', NJ: 'America/New_York', FL: 'America/New_York', MA: 'America/New_York', GA: 'America/New_York', TX: 'America/Chicago', IL: 'America/Chicago', CA: 'America/Los_Angeles', AZ: 'America/Phoenix', CO: 'America/Denver' };
const partsIn = (ts, z) => { const o = {}; new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', hour: '2-digit', weekday: 'short' }).formatToParts(new Date(ts)).forEach(q => { o[q.type] = q.value; }); return { h: Number(o.hour) % 24, wd: o.weekday }; };
// Each clock puts a weekend where the old seed landed something: overdue follow-ups 2 days back (Mon, Tue), upcoming ones
// 1 and 3 days ahead (Thu, Fri, Sat), closer appointments 1 to 3 days after a recent call.
const CLOCKS = [
  { n: 'Mon Dec 14 10:30 AM ET', t: '2026-12-14T15:30:00Z', o: 'mca', w: 390, s: 'dark' },
  { n: 'Tue Dec 15 2 PM ET', t: '2026-12-15T19:00:00Z', o: 'insurance', w: 390, s: 'light' },
  { n: 'Thu Dec 17 11 AM ET', t: '2026-12-17T16:00:00Z', o: 'solar', w: 1280, s: 'light' },
  { n: 'Fri Dec 18 3 PM ET', t: '2026-12-18T20:00:00Z', o: 'realestate', w: 390, s: 'dark' },
  { n: 'Sat Dec 19 11 AM ET', t: '2026-12-19T16:00:00Z', o: 'auto', w: 390, s: 'light' },
];

(async () => {
  const br = await chromium.launch();
  for (const k of CLOCKS) {
    const ctx = await br.newContext({ viewport: { width: k.w, height: k.w < 500 ? 844 : 800 }, isMobile: k.w < 500, hasTouch: k.w < 500, colorScheme: k.s, timezoneId: 'America/New_York' });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date(k.t) });
    await p.goto(BASE + '#demo-' + k.o); await p.waitForTimeout(2500);
    const fs = await p.evaluate(() => JSON.parse(localStorage.getItem('__mockfs')));
    const tag = k.n + ' ' + k.o + ':';
    const now = Date.parse(k.t);
    const leads = []; Object.keys(fs).filter(x => /^leadChunks\/c\d+$/.test(x)).forEach(x => Object.values(fs[x].leads).forEach(l => leads.push(l)));
    const items = [];
    leads.forEach(l => {
      (l.tasks || []).forEach(t => { if (!t.done) items.push({ w: /^Appointment/.test(t.note || '') ? 'appointment' : 'follow-up', at: t.dueAt, due: t.due, st: l.st, nm: l.name }); });
    });
    const fus = items.filter(i => i.w === 'follow-up');
    check(tag + ' seeded follow-ups and appointments exist (15+ follow-ups, 1+ open appointment)', fus.length >= 15 && items.some(i => i.w === 'appointment'), { fus: fus.length, all: items.length });
    check(tag + ' some follow-ups are overdue, some upcoming', fus.some(i => i.at < now) && fus.some(i => i.at > now));
    const wk = items.filter(i => /^(Sat|Sun)$/.test(partsIn(i.at, ZN[i.st]).wd));
    check(tag + ' none on a Saturday or Sunday (lead’s time)', !wk.length, wk.map(i => i.w + ' ' + i.nm + ' ' + i.st + ' ' + new Date(i.at).toISOString()));
    const outHours = items.filter(i => { const q = partsIn(i.at, ZN[i.st]); return !(q.h >= 9 && q.h < 20); });
    check(tag + ' all inside the lead’s calling hours', !outHours.length, outHours.map(i => i.nm + ' ' + new Date(i.at).toISOString()));
    check(tag + ' follow-up due dates match their times', fus.every(i => i.due === new Date(i.at).toISOString().slice(0, 10)));
    const late = fus.filter(i => i.at < now - 86400000 * 6);
    check(tag + ' overdue ones stay recent (within 6 days)', !late.length, late.map(i => new Date(i.at).toISOString()));
    // Tasks (Everyone's) shows no "Sat," / "Sun," due line
    await p.evaluate(() => document.querySelectorAll('.nt,.toast').forEach(x => x.remove()));
    await p.evaluate(() => document.querySelector('#viewTabs [data-view="tasks"]').click()); await p.waitForTimeout(500);
    await p.evaluate(() => { const b = [...document.querySelectorAll('#mainArea button')].find(x => /^Everyone/.test(x.textContent.trim())); if (b) b.click(); }); await p.waitForTimeout(500);
    const tl = await p.evaluate(() => document.getElementById('mainArea').innerText);
    const wkLine = (tl.match(/(Overdue|Due)[^\n]*\b(Sat|Sun), [A-Z][a-z]{2} \d+/g) || []);
    check(tag + ' Tasks shows no weekend due date', !wkLine.length, wkLine);
    check(tag + ' Tasks lists follow-ups', /Follow-up call|Follow up on the overview/.test(tl), tl.slice(0, 300));
    // Calendar (Everyone's): weekend days this month carry no to-dos from today on, and none before either
    await p.evaluate(() => document.querySelector('#viewTabs [data-view="calendar"]').click()); await p.waitForTimeout(500);
    await p.evaluate(() => { const b = [...document.querySelectorAll('#mainArea button')].find(x => /^Everyone/.test(x.textContent.trim())); if (b) b.click(); }); await p.waitForTimeout(400);
    const cal = await p.evaluate(() => [...document.querySelectorAll('.cal-day:not(.other)')].map(d => ({ k: d.dataset.calDay, l: d.getAttribute('aria-label') || '', wd: new Date(d.dataset.calDay + 'T12:00:00').getDay() })));
    const calWk = cal.filter(d => (d.wd === 0 || d.wd === 6) && /\d+ (scheduled|to do|open|appointment)/i.test(d.l));
    check(tag + ' Calendar has weekend days', cal.filter(d => d.wd === 0 || d.wd === 6).length >= 8, cal.length);
    check(tag + ' Calendar weekends carry no to-dos or appointments', !calWk.length, calWk);
    const sw = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    check(tag + ' no sideways page scroll', sw[0] <= sw[1] + 1, sw);
    check(tag + ' no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log(`demo_weekends: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
