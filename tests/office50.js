// VPEX regression check (office50): a 50-rep floor stays quick on every phone.
// Loads a full-size office straight into the page (50 reps, 20,000 leads, 15,000 calls a day for 3 weeks), then feeds it
// the changes a busy floor makes (a teammate's call, its lead, their "on a call" line) and times what the page does per
// change on each screen. Before the fix every teammate's call made each phone re-read the whole month of calls: ~1.7 s
// of work per call on a fast computer (more on a phone), with changes arriving about every 2 s. Also checks the numbers
// stay right (today's calls, the contest on the Floor TV).
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/office50.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const BUDGET = +(process.env.OFFICE50_MS || 450);   // ms of main-thread work per change, on CI's machines (the old code: 1,500+)

async function run(br, view, as) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'America/New_York' });
  await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '#demo-insurance'); await p.waitForTimeout(2600);
  const info = await p.evaluate(as => window.__big.load({ leads: 20000, days: 20, as }), as);
  await p.waitForTimeout(1200);
  if (view === 'tv') await p.evaluate(() => window.__vpexTvTest.open());
  else if (view !== 'dial') await p.evaluate(v => document.querySelector('#viewTabs [data-view="' + v + '"]').click(), view);
  await p.waitForTimeout(600);
  const before = await p.evaluate(() => window.__big.counts());
  const cdp = await ctx.newCDPSession(p); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start');
  const N = 10;
  for (let i = 0; i < N; i++) { await p.evaluate(i => window.__big.tick(i), i); await p.waitForTimeout(1300); }
  const { profile } = await cdp.send('Profiler.stop');
  const cnt = {}; profile.samples.forEach((s, i) => cnt[s] = (cnt[s] || 0) + (profile.timeDeltas[i] || 0));
  let busy = 0; profile.nodes.forEach(n => { const f = n.callFrame.functionName; if (f !== '(idle)' && f !== '(program)') busy += cnt[n.id] || 0; });
  const per = Math.round(busy / 1000 / N), after = await p.evaluate(() => window.__big.counts());
  const contest = await p.evaluate(() => { const b = document.querySelector('.tv-contest'); return b ? b.textContent : ''; });
  await ctx.close();
  return { info, per, before, after, errs, contest };
}

(async () => {
  const br = await chromium.launch();
  for (const [view, as] of [['dial', 'rep'], ['dial', 'admin'], ['history', 'admin'], ['calendar', 'rep'], ['tv', 'admin'], ['pipeline', 'admin']]) {
    const r = await run(br, view, as), tag = view + ' (' + as + '): ';
    check(tag + 'the office loaded (' + r.info.leads + ' leads, ' + r.info.calls + ' calls)', r.info.leads >= 20000 && r.info.calls > 250000, r.info);
    check(tag + 'a teammate\'s call costs ' + r.per + ' ms of work (budget ' + BUDGET + ')', r.per < BUDGET, r.per);
    check(tag + 'today\'s calls count every new call', r.after.today === r.before.today + 10, { before: r.before, after: r.after });
    check(tag + 'no page errors', !r.errs.length, r.errs.slice(0, 3));
    if (view === 'tv') check(tag + 'the contest line counts the contest\'s calls', /leads with \d+/.test(r.contest), r.contest);
  }
  await br.close();
  console.log('office50:', pass, 'passed,', fail, 'failed'); process.exit(fail ? 1 : 0);
})();
