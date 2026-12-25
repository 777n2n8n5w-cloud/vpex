// VPEX regression check (counts_singular), build 2027-05-06.
//  One conversation reads "1 conversation", not "1 conversations" (and the same for follow-ups, callbacks, warm leads,
//  leads waiting outside a filter): the Results report's By rep rows, its copied text, the daily recap, the
//  follow-ups-due toast, the owner/agent lines. Follows calls_singular (build 2027-05-05).
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/counts_singular.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const AT = '2026-12-28T09:05:00-05:00';   // Monday morning: You hasn't called yet
const ONE = /(^|[^\d,.$])1\s+(calls|conversations|callbacks|follow-ups|warm leads|leads are)\b/;

(async () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  check('source: countN helper is there', /function countN\(n, one, many, shown\)/.test(src));
  for (const bad of ['rec.tot.reached + " conversations', 'r.reached + " conversations', "p.reached + ' conversations", 'r.callbacks + " callbacks', 'T.reached + " conversations',
    'rs[0].reached + " conversations', 't.toLocaleString() + " conversations', 'r.calls + " calls, ', 'r.dueNext + " follow-ups', 'rec.tot.dueNext + " follow-ups',
    'orphan.length + " warm leads', "allPendingLeads().length + ' leads are", 'showToast(total + " follow-ups are due', '(old.tasks || []).length + " follow-ups', 'kpi("calls", r.calls', 'kpi("conversations", r.reached', 'kpi("t", n.talk.toLocaleString(), "conversations"', "' + r.calls + '</b> calls</span>"])
    check('source: no raw count before a plural (' + bad + ')', !src.includes(bad));

  const br = await chromium.launch();
  for (const [o, w, s] of [['insurance', 390, 'dark'], ['mca', 390, 'light'], ['auto', 1280, 'light']]) {
    const tag = o + ' ' + w + ' ' + s + ':';
    const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 800 }, isMobile: w < 500, hasTouch: w < 500, colorScheme: s, timezoneId: 'America/New_York' });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date(AT) });
    await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2300);
    // one call that reaches someone: Not interested is a conversation
    await p.evaluate(() => document.getElementById('callBtn').click()); await p.waitForTimeout(700);
    const logged = await p.evaluate(() => { const b = [...document.querySelectorAll('[data-outcome="notinterested"]')].find(b => b.offsetParent); if (b) b.click(); return !!b; });
    check(tag + ' logged a Not interested call', logged);
    await p.waitForTimeout(900);
    await p.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); document.getElementById('openReportBtn').click(); }); await p.waitForTimeout(900);
    const rep = await p.evaluate(() => [...document.querySelectorAll('.rp-rep')].map(e => e.innerText.replace(/\s+/g, ' ')));
    check(tag + ' report has rep rows', rep.length > 0, rep);
    check(tag + ' report rows never "1 conversations"/"1 calls"', rep.every(t => !ONE.test(t)), rep);
    const you = rep.find(t => /^You\b/.test(t));
    check(tag + ' report: You · 1 call · 1 conversation', !!you && /1 call · 1 conversation · /.test(you), you);
    const whole = await p.evaluate(() => document.body.innerText);
    check(tag + ' nothing on screen says "1 conversations" etc.', !ONE.test(whole), (whole.match(ONE) || [])[0]);
    const sx = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    check(tag + ' no sideways scroll', !sx);
    check(tag + ' no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
