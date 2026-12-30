// VPEX regression check (tomorrow_key). Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then NODE_PATH=<playwright> node tests/tomorrow_key.js
// "Tomorrow" for the floor views' follow-up counts is the next calendar day (dayStart(1)), not now + 24 hours: in the first
// hour of a fall-back Sunday (a 25-hour day) now + 24 h is still today, so today's late follow-ups were counted as tomorrow's
// and dropped out of "overdue". Checks the source, the date maths at the clock-change hours, and that the demos still open there.
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = process.env.BASE ? process.env.BASE.replace(/index\.html$/, '') : 'http://127.0.0.1:8765/';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const src = fs.readFileSync(__dirname + '/../index.html', 'utf8');
check('no tomorrow key built from now + 24 h', !/localDateStr\(new Date\((now|Date\.now\(\)) \+ (DAY|864e5|86400000)\)\)/.test(src));
check('every repStats call passes a calendar-day key', (src.match(/repStats\([^;]*localDateStr\(new Date\(dayStart\(1\)\)\)/g) || []).length >= 5);
const ds = src.match(/function dayStart\(offsetDays\) \{[^\n]*\}/), lds = src.match(/function localDateStr\(d\) \{[\s\S]*?\n  \}/);
check('dayStart and localDateStr found', !!(ds && lds));
(async () => {
  const br = await chromium.launch();
  // [UTC instant, NY local, expected tomorrow]
  const T = [['2026-11-01T04:30:00Z', 'fall-back Sunday 12:30 AM', '2026-11-02'], ['2026-11-01T05:30:00Z', 'fall-back Sunday 1:30 AM (first)', '2026-11-02'],
    ['2027-03-14T04:30:00Z', 'spring-forward Saturday 11:30 PM', '2027-03-14'], ['2027-03-14T05:30:00Z', 'spring-forward Sunday 12:30 AM', '2027-03-15'],
    ['2027-03-15T03:30:00Z', 'spring-forward Sunday 11:30 PM', '2027-03-15'], ['2026-12-31T23:30:00Z', 'New Year’s Eve 6:30 PM', '2027-01-01'],
    ['2026-12-30T16:30:00Z', 'ordinary Wednesday', '2026-12-31']];
  const ctx = await br.newContext({ timezoneId: 'America/New_York' });
  for (const [at, name, want] of T) {
    const page = await ctx.newPage();
    await page.clock.install({ time: new Date(at) });
    await page.goto('about:blank');
    const got = await page.evaluate(([a, b]) => { const DAY = 86400000; const dayStart = eval('(' + a.replace(/^function dayStart/, 'function') + ')'); const localDateStr = eval('(' + b.replace(/^function localDateStr/, 'function') + ')');
      return { key: localDateStr(new Date(dayStart(1))), old: localDateStr(new Date(Date.now() + DAY)) }; }, [ds[0], lds[0]]);
    check(name + ': tomorrow is ' + want, got.key === want, got);
    await page.close();
  }
  await ctx.close();
  // the demos open cleanly in the fall-back hour and on New Year's Eve
  for (const [o, at] of [['insurance', '2026-11-01T05:30:00Z'], ['solar', '2026-12-31T23:30:00Z']]) for (const w of [390, 1280]) {
    const c = await br.newContext({ viewport: { width: w, height: 844 }, isMobile: w < 500, hasTouch: w < 500, timezoneId: 'America/New_York' });
    await c.route(/gstatic\.com\/firebasejs|fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    const page = await c.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.clock.install({ time: new Date(at) });
    await page.goto(BASE + '#demo-' + o); await page.waitForSelector('#callBtn', { timeout: 15000 }); await page.waitForTimeout(600);
    for (const v of ['tasks', 'pipeline', 'dial']) { await page.locator('[data-view="' + v + '"]:visible').first().click(); await page.waitForTimeout(300); }
    const t = await page.evaluate(() => document.getElementById('mainArea').innerText);
    check(o + ' ' + w + ' at ' + at + ': opens, no page errors, no NaN/undefined', !errs.length && !/NaN|undefined/.test(t), errs);
    await c.close();
  }
  await br.close(); console.log(`tomorrow_key: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
