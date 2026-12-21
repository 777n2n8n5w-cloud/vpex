// VPEX regression check (demo_interested_stage): a demo lead whose last call was Interested is never left in New Lead.
//  - Logging Interested moves a New Lead to Qualified in the app; the demo seed left two such leads (Sam's) in New Lead
//    with no next step, under Pipeline's line "called, no yes yet. They move up on their own when they say they're interested."
//  - Now every worked lead whose last outcome is Interested is Qualified or further along, with a value and a stage date;
//    New Lead holds only leads that never said yes; follow-ups, handoffs and the "Mine" list are unchanged.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/demo_interested_stage.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 500)); } };
const CLOCKS = ['2026-12-16T10:00:00-05:00', '2026-12-11T14:00:00-05:00'];
const CF = [{ n: '390 dark', w: 390, h: 844, s: 'dark', m: true }, { n: '1280 light', w: 1280, h: 860, s: 'light', m: false }];

(async () => {
  const br = await chromium.launch();
  for (const o of ['insurance', 'realestate', 'mca', 'auto', 'solar']) for (let ci = 0; ci < CLOCKS.length; ci++) {
    const c = CF[(ci + o.length) % 2], tag = o + ' ' + c.n + ' ' + CLOCKS[ci].slice(0, 10);
    const ctx = await br.newContext({ viewport: { width: c.w, height: c.h }, colorScheme: c.s, isMobile: c.m, hasTouch: c.m, timezoneId: 'America/New_York' });
    await ctx.clock.install({ time: new Date(CLOCKS[ci]) });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2200);
    const d = await p.evaluate(() => {
      const db = demoSeed(), L = [];
      Object.keys(db).forEach(k => { if (/^leadChunks\/c\d+$/.test(k)) Object.values(db[k].leads).forEach(l => L.push(l)); });
      const stuck = L.filter(l => l.outcome === 'interested' && l.stage === 'New Lead').map(l => l.name);
      const yes = L.filter(l => l.outcome === 'interested' && !l.handoff);   // a handed-off lead's value is the closer's to set
      return { n: L.length, stuck, yes: yes.length, noAmt: yes.filter(l => !(l.amount > 0)).map(l => l.name), noLog: yes.filter(l => !(l.stageLog && l.stageLog.length)).map(l => l.name),
        newCalled: L.filter(l => l.stage === 'New Lead' && l.calledAt).length, fu: L.filter(l => (l.tasks || []).some(t => t.auto)).length, ho: L.filter(l => l.handoff).length,
        mine: L.filter(l => (l.tasks || []).some(t => !t.done && t.assignee && t.assignee.uid === 'dAdm')).length };
    });
    check(tag + ': 300 leads', d.n === 300, d.n);
    check(tag + ': no Interested lead left in New Lead', !d.stuck.length, d.stuck);
    check(tag + ': some leads said Interested', d.yes >= 5, d.yes);
    check(tag + ': every Interested lead (not handed off) has a value', !d.noAmt.length, d.noAmt);
    check(tag + ': every Interested lead (not handed off) has a stage date', !d.noLog.length, d.noLog);
    check(tag + ': follow-ups and handoffs still there; "Mine" starts empty', d.fu >= 10 && d.ho >= 5 && d.mine === 0, { fu: d.fu, ho: d.ho, mine: d.mine });
    // On screen: the New Lead line's "called, no yes yet" is exactly the called leads in New Lead
    await p.evaluate(() => { const b = document.querySelector('#viewTabs [data-view="pipeline"]'); b && b.click(); }); await p.waitForTimeout(600);
    const s = await p.evaluate(() => ({ line: (document.querySelector('.pipe-new') || {}).textContent || '', sw: document.documentElement.scrollWidth, vw: innerWidth,
      names: [...document.querySelectorAll('[data-stage="New Lead"] .lead-name, [data-stage="New Lead"] .pipe-name')].map(e => e.textContent.trim()) }));
    const m = /([\d,]+) called, no yes yet/.exec(s.line);
    check(tag + ': "called, no yes yet" counts only leads that never said yes', m && +m[1].replace(/,/g, '') === d.newCalled, { line: s.line, newCalled: d.newCalled });
    check(tag + ': no sideways scroll', s.sw <= s.vw + 1, s);
    check(tag + ': no page errors', !errs.length, errs);
    if (ci === 0 && o === 'mca') await p.screenshot({ path: (process.env.OUT || '/tmp') + '/demo_interested_stage_mca.png' });
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
