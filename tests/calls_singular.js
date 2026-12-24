// VPEX regression check (calls_singular), build 2027-05-05.
//  One call reads "1 call", not "1 calls": the Dial tab's big count ("1 call today"), My coach, the rep tracker,
//  the Results report's By rep rows and its copied text, and the owner/manager lines built from a call count.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/calls_singular.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const AT = '2026-12-28T09:05:00-05:00';   // Monday morning: You hasn't called yet
const ONE = /(^|[^\d,.$])1\s+calls\b/;

(async () => {
  // source: every count built into a sentence goes through callsN or picks call/calls itself
  const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  check('source: callsN helper is there', /function callsN\(n, shown\)/.test(src));
  for (const bad of ['rec.tot.calls + " calls', 'r.calls + " calls \\u00b7', "p.calls + ' calls", 'o.calls + " calls this week', 'cmdNum(o.calls || 0) + " calls', 'cmdNum(F.tToday.calls) + " calls', 'r.calls + " calls vs', 'r.calls + " calls and', 'r.calls + " calls today and', 'n.calls + " calls"', "<span>calls today</span>", "<span>calls this week</span>"])
    check('source: no raw count before "calls" (' + bad + ')', !src.includes(bad));

  const br = await chromium.launch();
  for (const [o, w, s] of [['insurance', 390, 'dark'], ['realestate', 390, 'light'], ['solar', 1280, 'light']]) {
    const tag = o + ' ' + w + ' ' + s + ':';
    const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 800 }, isMobile: w < 500, hasTouch: w < 500, colorScheme: s, timezoneId: 'America/New_York' });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date(AT) });
    await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2300);
    const hero = () => p.evaluate(() => ({ n: document.getElementById('todayNum').textContent, u: document.getElementById('todayUnit').textContent }));
    const call = async () => {
      await p.evaluate(() => document.getElementById('callBtn').click()); await p.waitForTimeout(700);
      await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(b => b.offsetParent && /^No answer$/.test(b.innerText.trim())); b && b.click(); });
      await p.waitForTimeout(900);
    };
    let h = await hero();
    check(tag + ' starts at 0 calls today', h.n === '0' && h.u === 'calls today', h);
    await call(); h = await hero();
    check(tag + ' after one call: "1 call today"', h.n === '1' && h.u === 'call today', h);
    // My coach tile
    await p.evaluate(() => document.getElementById('openCoachBtn').click()); await p.waitForTimeout(900);
    const coach = await p.evaluate(() => { const d = document.querySelector('.coach-stats'); return d ? d.innerText : ''; });
    check(tag + ' My coach tile reads "1 call today"', /\b1\s+call today/.test(coach) && !ONE.test(coach), coach);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    // Results report: You's row
    await p.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); document.getElementById('openReportBtn').click(); }); await p.waitForTimeout(900);
    const rep = await p.evaluate(() => [...document.querySelectorAll('.rp-rep')].map(e => e.innerText));
    check(tag + ' report has rep rows', rep.length > 0, rep);
    check(tag + ' report never says "1 calls"', rep.every(t => !ONE.test(t)), rep);
    const you = rep.find(t => /^You\b/.test(t));
    if (you && /\b1 call\b/.test(you)) check(tag + ' report: You · 1 call', /1 call · /.test(you.replace(/\s+/g, ' ')), you);
    await p.keyboard.press('Escape'); await p.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#viewTabs [data-view="dial"]').click()); await p.waitForTimeout(300);
    await call(); h = await hero();
    check(tag + ' after two calls: "2 calls today"', h.n === '2' && h.u === 'calls today', h);
    const sx = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    check(tag + ' no sideways scroll', !sx);
    check(tag + ' no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
