// VPEX regression check (demo_call_order): a demo office's two weeks of calls follow the floor's own rules.
//  - No lead is called again within 3 hours of its last call (so History never shows two reps on one lead minutes apart).
//  - An Interested or Callback lead a rep got is called next only by that rep (one the visitor, "You", got goes back to the floor).
//  - "Call N" counts a lead's calls in order (1, 2, 3 ...), in the data and on the History tab.
//  - A lead that said Not interested or was a Bad number is never called again (that outcome is only ever a lead's last call;
//    before version 9, 700+ of ~1,300 calls landed on leads already closed this way).
//  - The rest of the demo keeps its shape: same call count per day, 10+ open follow-ups, handoffs, every called lead's last
//    outcome matches its last call.
//  - A phone that cached the older demo (version 6) gets the new one.
// Five demos at five clocks (Wed 2:30 PM, Mon 9:05 AM, Wed 1:10 AM, Mon 9 AM after Thanksgiving, Sat noon), New York time.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/demo_call_order.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const CLOCKS = ['2026-12-02T14:30:00-05:00', '2026-12-07T09:05:00-05:00', '2026-12-02T01:10:00-05:00', '2026-11-30T09:00:00-05:00', '2026-12-05T12:00:00-05:00'];
const DEMOS = ['insurance', 'realestate', 'mca', 'auto', 'solar'];

(async () => {
  const br = await chromium.launch();
  for (const at of CLOCKS) for (const d of DEMOS) {
    const tag = d + ' @' + at.slice(5, 16);
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York' });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.setSystemTime(new Date(at));
    await p.goto(BASE + '#demo-' + d); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => {
      const db = demoSeed(), calls = [], perDay = {};
      Object.keys(db).filter(k => /^callDays\/\d{4}-\d\d-\d\d$/.test(k)).forEach(k => { const cs = Object.values(db[k].calls || {}); perDay[k] = cs.length; cs.forEach(c => calls.push(c)); });
      const leads = {}; Object.keys(db).filter(k => /^leadChunks\/c\d+$/.test(k)).forEach(k => Object.assign(leads, db[k].leads));
      const by = {}; calls.forEach(c => (by[c.leadId] = by[c.leadId] || []).push(c));
      const v = { soon: [], taken: [], order: [], last: [], name: [], closed: [] };
      Object.keys(by).forEach(id => {
        const cs = by[id].sort((a, b) => a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : 0), L = leads[id];
        cs.forEach((c, i) => {
          if (c.attempt !== i + 1) v.order.push(c.name + ' #' + (i + 1) + ' says Call ' + c.attempt);
          if (c.name !== L.name) v.name.push(c.name + ' vs ' + L.name);
          if (i && cs.slice(0, i).some(x => x.outcomeKey === 'notinterested' || x.outcomeKey === 'badnum')) v.closed.push(c.name + ' call ' + (i + 1) + ' after ' + cs.slice(0, i).find(x => x.outcomeKey === 'notinterested' || x.outcomeKey === 'badnum').outcome);
          if ((c.outcomeKey === 'notinterested') !== (c.outcome === 'Not interested') || (c.outcomeKey === 'noanswer') !== (c.outcome === 'No answer')) v.closed.push(c.name + ' label ' + c.outcomeKey + '/' + c.outcome);
          if (!i) return; const pr = cs[i - 1], gap = Date.parse(c.timestamp) - Date.parse(pr.timestamp);
          if (gap < 3 * 3600000) v.soon.push(c.name + ' ' + Math.round(gap / 60000) + ' min after ' + pr.by.name + ' (' + c.by.name + ')');
          if ((pr.outcomeKey === 'interested' || pr.outcomeKey === 'callback') && pr.by.uid !== 'dAdm' && pr.by.uid !== c.by.uid) v.taken.push(c.name + ': ' + pr.outcomeKey + ' for ' + pr.by.name + ', then ' + c.by.name);
        });
        const lc = cs[cs.length - 1]; if (L.calledAt !== lc.timestamp || L.outcome !== lc.outcomeKey || L.status !== 'done') v.last.push(L.name);
      });
      const Ls = Object.values(leads);
      const ni = calls.filter(c => c.outcomeKey === 'notinterested' || c.outcomeKey === 'badnum').length;
      return { ni, n: calls.length, perDay, called: Object.keys(by).length, v, fu: Ls.filter(l => (l.tasks || []).some(t => !t.done)).length, ho: Ls.filter(l => l.handoff).length,
        unknown: calls.filter(c => !leads[c.leadId]).length, ver: localStorage.getItem('dovetail_demo_v') };
    });
    check(tag + ': two weeks of calls', r.n > 900 && r.called >= 140, { n: r.n, called: r.called });
    check(tag + ': every call is on a lead in the list', r.unknown === 0, r.unknown);
    check(tag + ': no lead redialed within 3 hours', !r.v.soon.length, r.v.soon.slice(0, 4));
    check(tag + ': an Interested or Callback lead stays with the rep who got it', !r.v.taken.length, r.v.taken.slice(0, 4));
    check(tag + ': no lead is called again after Not interested or Bad number', !r.v.closed.length, { k: r.v.closed.length, e: r.v.closed.slice(0, 4) });
    check(tag + ': some leads did close as Not interested or Bad number', r.ni >= 10, r.ni);
    check(tag + ': Call N counts each lead\'s calls in order', !r.v.order.length, r.v.order.slice(0, 4));
    check(tag + ': each call carries its lead\'s name', !r.v.name.length, r.v.name.slice(0, 3));
    check(tag + ': each lead\'s last outcome is its last call', !r.v.last.length, r.v.last.slice(0, 4));
    check(tag + ': follow-ups and handoffs still there', r.fu >= 10 && r.ho >= 5, { fu: r.fu, ho: r.ho });
    check(tag + ': demo data version 12', /^12:/.test(r.ver || ''), r.ver);
    // History tab: a lead's rows read Call 1, 2, 3 ... going back in time (newest first)
    if (at === CLOCKS[0] || at === CLOCKS[1]) {
      await p.evaluate(() => document.querySelector('#viewTabs [data-view="history"]').click()); await p.waitForTimeout(600);
      const h = await p.evaluate(() => {
        const rows = [...document.querySelectorAll('#viewHistory .hist-item, .hist-item')].slice(0, 120).map(e => { const nm = (e.querySelector('.hist-name') || {}).textContent || ''; const m = e.textContent.match(/Call (\d+)/); return { nm: nm.trim(), n: m ? +m[1] : null }; }).filter(x => x.nm && x.n);
        const seen = {}, bad = []; rows.forEach(x => { if (seen[x.nm] !== undefined && x.n >= seen[x.nm]) bad.push(x.nm + ': Call ' + x.n + ' listed under Call ' + seen[x.nm]); seen[x.nm] = x.n; });
        return { rows: rows.length, bad, sw: document.documentElement.scrollWidth > innerWidth + 1 };
      });
      check(tag + ': History shows calls with their number', h.rows >= 20, h.rows);
      check(tag + ': History never lists a later call number under an earlier one for the same lead', !h.bad.length, h.bad.slice(0, 3));
      check(tag + ': History no sideways scroll', !h.sw);
    }
    check(tag + ': no page errors', !errs.length, errs.slice(0, 3));
    await ctx.close();
  }
  // A phone that cached the older demo gets the new one
  {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York' });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g/, r => r.abort());
    const p = await ctx.newPage(); await p.clock.setSystemTime(new Date(CLOCKS[0]));
    await p.goto(BASE + '#demo-insurance'); await p.waitForTimeout(1200);
    await p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('__mockfs')); Object.keys(fs).forEach(k => { if (/^callDays\/\d{4}-\d\d-\d\d$/.test(k)) Object.values(fs[k].calls).forEach(c => { c.attempt = 9; }); }); localStorage.setItem('__mockfs', JSON.stringify(fs)); localStorage.setItem('dovetail_demo_v', '10:insurance'); });
    await p.reload(); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('__mockfs')); let nine = 0, all = 0; Object.keys(fs).forEach(k => { if (/^callDays\/\d{4}-\d\d-\d\d$/.test(k)) Object.values(fs[k].calls).forEach(c => { all++; if (c.attempt === 9) nine++; }); }); return { nine, all, v: localStorage.getItem('dovetail_demo_v') }; });
    check('cached older demo is replaced', r.v === '12:insurance' && r.all > 900 && r.nine < r.all / 4, r);
    await ctx.close();
  }
  await br.close();
  console.log(`demo_call_order: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
