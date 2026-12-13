// VPEX regression check (vault_header_money): the Vault header's money line counts only money that landed.
//  - "$540K funded" on the business funding demo counted Committed deals too (an accepted offer, an approval).
//    Funded/Closed deals now make the first number; Committed ones show apart as "$N <committed>, not yet <funded>"
//    in each industry's words (submitted / applied / under contract / sold / signed / committed).
//  - The two numbers add up to every non-cancelled deal, so nothing is dropped.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/vault_header_money.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 500)); } };
// [money word, pending words] per office as a rep reads them
const WORDS = {
  mca: ['funded', 'submitted, not yet funded'],
  insurance: ['in premium', 'applied, not yet issued'],
  realestate: ['in sales', 'under contract, not yet sold'],
  auto: ['in sales', 'sold, not yet delivered'],
  solar: ['in contracts', 'signed, not yet installed'],
};
const money = s => { const m = /^\$([\d.]+)([KM]?)$/.exec(s); return m ? Number(m[1]) * (m[2] === 'M' ? 1e6 : m[2] === 'K' ? 1e3 : 1) : NaN; };

(async () => {
  const br = await chromium.launch();
  const runs = [];
  for (const o of Object.keys(WORDS)) runs.push([o, 390, 'dark']);
  runs.push(['mca', 1280, 'light'], ['insurance', 390, 'light']);
  for (const [o, w, scheme] of runs) {
    const tag = o + ' ' + w + ' ' + scheme;
    const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 800 }, isMobile: w < 500, hasTouch: w < 500, colorScheme: scheme, timezoneId: 'America/New_York' });
    await ctx.clock.install({ time: new Date('2026-12-14T11:00:00-05:00') });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2200);
    const seed = await p.evaluate(() => { const db = demoSeed(); const out = { landed: 0, pend: 0 };
      Object.keys(db).filter(k => /^vault\//.test(k)).forEach(k => (db[k].investments || []).forEach(i => { if (i.status === 'Committed') out.pend += Number(i.amount) || 0; else if (i.status !== 'Cancelled') out.landed += Number(i.amount) || 0; }));
      return out; });
    await p.evaluate(() => { const b = document.querySelector('#viewTabs [data-view="vault"]'); b && b.click(); }); await p.waitForTimeout(600);
    const r = await p.evaluate(() => { const s = document.querySelector('#mainArea .tasks-sub'); const pe = s && s.querySelector('.vault-pend');
      return { txt: s ? s.textContent : '', sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
        subR: s ? s.getBoundingClientRect().right : 0, pendColor: pe ? getComputedStyle(pe).color : '', bg: getComputedStyle(document.body).backgroundColor }; });
    const [mw, pw] = WORDS[o];
    const re = new RegExp('^5 \\S+ · (\\$[\\d.]+[KM]?) ' + mw + '(?: · (\\$[\\d.]+[KM]?) ' + pw.replace(/,/g, ',') + ')?$');
    const m = re.exec(r.txt.replace(/ /g, ' '));
    check(tag + ': header reads "N · $X ' + mw + ' · $Y ' + pw + '"', !!m, r.txt);
    check(tag + ': seed has committed deals (the case this covers)', seed.pend > 0, seed);
    if (m) {
      check(tag + ': first number is Funded/Closed only', Math.abs(money(m[1]) - seed.landed) <= Math.max(1000, seed.landed * 0.05), { txt: r.txt, seed });
      check(tag + ': committed shown apart', !!m[2] && Math.abs(money(m[2]) - seed.pend) <= Math.max(1000, seed.pend * 0.05), { txt: r.txt, seed });
    }
    check(tag + ': no sideways page scroll', r.sw <= r.cw + 1, r);
    check(tag + ': header line stays on screen', r.subR <= r.cw + 1, r);
    check(tag + ': no page errors', !errs.length, errs);
    if (o === 'mca' && w === 1280) {
      // old wording that mixed them must be gone
      check(tag + ': no "$540K funded"', !/\$540K funded/.test(r.txt), r.txt);
    }
    await ctx.close();
  }
  await br.close();
  console.log(`vault_header_money: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
