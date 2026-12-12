// VPEX regression check (demo_vault_pipeline): two things a prospect reads in the demo agree with each other.
//  - Vault: each sample record's deal name fits its amount. Business funding's "$40K advance" is a $40K advance (it showed
//    $250K advance on a $40K card); a car's price fits the car; a policy's annual premium fits the policy; a solar contract
//    fits the system (no 6.4 kW system at $100K).
//  - Pipeline: the New Lead line splits "not called yet" from "called, no yes yet", so it agrees with the header's
//    "150/240 worked" (it said "210 not worked yet").
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/demo_vault_pipeline.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 500)); } };
// What each sample deal may cost, per industry (amount in dollars): [deal name pattern, low, high]
const FITS = {
  mca: d => { const m = /^\$(\d+)K (advance|renewal)$/.exec(d.deal); return m && Number(m[1]) * 1000 === d.amount; },
  auto: d => { const y = Number((/^(\d{4}) /.exec(d.deal) || [])[1]); if (!y) return false; const age = 2026 - y; return age <= 2 ? d.amount >= 25000 && d.amount <= 70000 : age <= 6 ? d.amount >= 15000 && d.amount <= 45000 : d.amount >= 4000 && d.amount <= 20000; },
  insurance: d => /^(IUL|Whole life)/.test(d.deal) ? d.amount >= 5000 && d.amount <= 30000 : /^Term life/.test(d.deal) ? d.amount >= 500 && d.amount <= 6000 : /Home \+ auto/.test(d.deal) ? d.amount >= 2000 && d.amount <= 8000 : false,
  solar: d => { const kw = Number((/(\d+(?:\.\d+)?) kW/.exec(d.deal) || [])[1]); if (!kw) return false; const per = d.amount / (kw * 1000); return per >= 1.8 && per <= 6; },
  realestate: d => d.amount >= 100000,
};

(async () => {
  const br = await chromium.launch();
  for (const o of ['insurance', 'realestate', 'mca', 'auto', 'solar']) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'America/New_York' });
    await ctx.clock.install({ time: new Date('2026-12-11T14:00:00-05:00') });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2200);
    const deals = await p.evaluate(() => { const db = demoSeed(); return Object.keys(db).filter(k => /^vault\//.test(k)).map(k => ({ name: db[k].name, deal: db[k].investments[0].deal, amount: db[k].investments[0].amount })); });
    check(o + ': 5 Vault samples', deals.length === 5, deals.length);
    deals.forEach(d => check(o + ': Vault "' + d.deal + '" fits $' + d.amount.toLocaleString(), FITS[o](d), d));
    if (o === 'mca') check('mca: deal names are all different', new Set(deals.map(d => d.deal)).size === 5, deals);
    // Vault on screen: the card's line names the same advance as its amount
    await p.evaluate(() => { const b = document.querySelector('#viewTabs [data-view="vault"]'); b && b.click(); }); await p.waitForTimeout(500);
    if (o === 'mca') {
      const txt = await p.evaluate(() => document.body.innerText);
      check('mca: Vault no longer shows "$250K advance"', !/\$250K advance/.test(txt));
      check('mca: Vault shows "$40K advance"', /\$40K advance/.test(txt));
    }
    // Pipeline's New Lead line agrees with "N/240 worked"
    await p.evaluate(() => { const b = document.querySelector('#viewTabs [data-view="pipeline"]'); b && b.click(); }); await p.waitForTimeout(500);
    const r = await p.evaluate(() => ({ line: (document.querySelector('.pipe-new') || {}).textContent || '', head: document.getElementById('headerSub').textContent.replace(/ /g, ' '),
      n: +(((document.querySelector('[data-stage="New Lead"] .stage-count') || {}).textContent) || 0) }));
    const m = /(\d+)\/(\d+) worked/.exec(r.head) || [], worked = +m[1], total = +m[2];
    const a = /^([\d,]+) not called yet · ([\d,]+) called, no yes yet\. They move up on their own when they say they’re interested\.$/.exec(r.line);
    check(o + ': New Lead line splits not called / called', !!a, r.line);
    if (a) {
      check(o + ': "not called yet" = leads not worked (' + (total - worked) + ')', +a[1].replace(/,/g, '') === total - worked, { line: r.line, head: r.head });
      check(o + ': the two parts add up to the New Lead count', +a[1].replace(/,/g, '') + +a[2].replace(/,/g, '') === r.n, { line: r.line, n: r.n });
    }
    check(o + ': no "not worked yet" wording', !/not worked yet/.test(r.line), r.line);
    check(o + ': no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log(`demo_vault_pipeline: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
