// VPEX regression check (demo_key_dates): the demo Vault shows the repeat business VPEX keeps track of.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/demo_key_dates.js
// Every demo customer who already bought (funded / closed) carries one of the industry's key dates, coming up soon:
// "Renewal eligible in 8 days" (business funding), "X-date in 40 days" (insurance), "Service due in 5 days" (auto)...
// Before, demo customers had no key dates, so "Reach out" only ever showed closing steps.
// Checks, per demo and clock (incl. one where the dates cross into the new year), at 390 dark and 1280 light:
//  - Reach out lists each customer's key date with the right number of days, in the industry's own words
//  - the date is inside the label's warning window (same table as the Vault's "Add date"), and it's on the customer's card
//  - still-committed customers carry none; closing steps still show; no sideways scroll, no page errors
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const WANT = {
  insurance: [['Catherine Hughes', 'Birthday', 6], ['Priya Patel', 'X-date', 40], ['Elena Morgan', 'Turning 65', 75]],
  realestate: [['Catherine Hughes', 'Lease ends', 50], ['Priya Patel', 'Birthday', 12], ['Elena Morgan', 'Birthday', 9]],   // sold: renting till they buy, never a listing expiring
  mca: [['Catherine Hughes', 'Renewal eligible', 8], ['Priya Patel', 'Payoff date', 18], ['Elena Morgan', 'Birthday', 12]],
  auto: [['Catherine Hughes', 'Service due', 5], ['Priya Patel', 'Service due', 12], ['Elena Morgan', 'Birthday', 11]],   // just bought from us: no lease ending
  solar: [['Catherine Hughes', 'Warranty check', 25], ['Priya Patel', 'Battery add-on', 20], ['Elena Morgan', 'Birthday', 9]],   // Catherine's system already has a battery
};
// Dates and interests that contradict a customer who already bought (build 2027-05-10): a used Civic bought 60 days ago
// had "Lease ends in 60 days"; a closed sale had "Listing expires in 10 days"; every auto customer was "Interested in: Lease ends next spring".
const NEVER = { realestate: /Listing expires|Move-up buyer/, auto: /Lease ends/ };
const INTEREST = { realestate: 'Buying their next home', auto: 'Trade-up in 2 years' };
const RUNS = [
  ['insurance', 390, 'dark', '2026-12-17T10:30:00-05:00'], ['insurance', 1280, 'light', '2026-12-28T09:15:00-05:00'],
  ['realestate', 390, 'light', '2026-12-17T10:30:00-05:00'], ['realestate', 1280, 'dark', '2026-12-29T09:00:00-05:00'], ['mca', 390, 'dark', '2026-12-28T14:00:00-05:00'],
  ['mca', 1280, 'light', '2026-12-17T10:30:00-05:00'], ['auto', 390, 'dark', '2026-12-29T11:00:00-05:00'],
  ['solar', 390, 'light', '2026-12-17T10:30:00-05:00'], ['solar', 1280, 'light', '2027-01-05T10:00:00-05:00'],
];
(async () => {
  const br = await chromium.launch();
  for (const [ind, w, sch, clock] of RUNS) {
    const tag = `${ind} ${w} ${sch} ${clock.slice(0, 10)}`;
    const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 900 }, colorScheme: sch, isMobile: w < 500, hasTouch: w < 500, timezoneId: 'America/New_York' });
    await ctx.clock.install({ time: new Date(clock) });
    const pg = await ctx.newPage(); const errs = [];
    pg.on('pageerror', e => errs.push(e.message.slice(0, 160)));
    await pg.route(/gstatic\.com\/firebasejs|fonts\.(googleapis|gstatic)|cloudfunctions|googletagmanager/, r => r.abort());
    await pg.goto(BASE + '#demo-' + ind); await pg.waitForTimeout(2800);
    await pg.evaluate(() => document.querySelector('#viewTabs [data-view="vault"]').click()); await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('__mockfs') || '{}');
      const vault = Object.keys(fs).filter(k => /vault\/dv\d$/.test(k)).map(k => fs[k]);
      return { rows: [...document.querySelectorAll('.va-row')].map(b => b.innerText.replace(/\s+/g, ' ').trim()),
        vault: vault.map(v => ({ n: v.name, kd: v.keyDates || [], st: (v.investments || [])[0].status, it: v.interests || '' })),
        sw: document.documentElement.scrollWidth, vw: innerWidth };
    });
    for (const [name, label, days] of WANT[ind]) {
      const row = r.rows.find(t => t.startsWith(name) && t.includes(label));
      check(`${tag}: Reach out shows ${name} · ${label} in ${days} days`, row && row.includes(label + ' in ' + days + ' days'), r.rows);
      const v = r.vault.find(x => x.n === name) || {};
      check(`${tag}: ${name} is a customer who bought, with one key date`, /Funded|Closed/.test(v.st) && v.kd.length === 1 && v.kd[0].label === label, v);
      check(`${tag}: ${label} is inside its warning window`, v.kd[0] && days <= v.kd[0].lead, v.kd);
    }
    if (NEVER[ind]) {
      check(`${tag}: no customer who bought carries a date or interest that contradicts the purchase`, r.vault.every(v => !v.kd.some(k => NEVER[ind].test(k.label)) && !NEVER[ind].test(v.it)) && !r.rows.some(t => NEVER[ind].test(t)), { v: r.vault, rows: r.rows });
      check(`${tag}: interest reads "${INTEREST[ind]}"`, r.vault.every(v => v.it === INTEREST[ind]), r.vault.map(v => v.it));
    }
    check(`${tag}: committed customers carry no key dates`, r.vault.filter(v => v.st === 'Committed').every(v => !v.kd.length), r.vault);
    check(`${tag}: closing steps still show`, r.rows.some(t => /Step (overdue|due)/.test(t)), r.rows);
    check(`${tag}: no sideways scroll`, r.sw <= r.vw, r);
    // the customer's own card lists the date
    const opened = await pg.evaluate(n => { const b = [...document.querySelectorAll('.va-row')].find(x => x.innerText.startsWith(n)); if (!b) return false; b.click(); return true; }, WANT[ind][1][0]);
    await pg.waitForTimeout(400);
    const card = await pg.evaluate(() => { const m = [...document.querySelectorAll('.modal-overlay.show')].pop(); return m ? m.innerText.replace(/\s+/g, ' ') : ''; });
    check(`${tag}: ${WANT[ind][1][0]}'s card lists ${WANT[ind][1][1]}`, opened && card.includes(WANT[ind][1][1]), card.slice(0, 400));
    check(`${tag}: no page errors`, !errs.length, errs);
    if (process.env.SHOTS && w === 390) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); await pg.screenshot({ path: `${process.env.SHOTS}/kd-${ind}-${sch}.png` }); }
    await ctx.close();
  }
  await br.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
