// VPEX regression check (demo_details), build 2027-05-08.
//  Demo leads' details agree with their list and notes. Real estate: both lists ("Expired listings", "FSBO") are
//  sellers, so a lead is never "Buying", and a note names the lead's own list (before, 4 in 10 note-only leads named
//  the other list). MCA: a merchant "Paying off an older advance" has an open position; no "for the holidays" note
//  that goes stale after Christmas. Auto: a lease turn-in has no trade-in.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/demo_details.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };

(async () => {
  const br = await chromium.launch();
  const runs = [['realestate', 390, 'dark'], ['realestate', 1280, 'light'], ['mca', 390, 'light'], ['auto', 390, 'dark']];
  for (const [d, w, s] of runs) {
    const tag = d + ' ' + w + ' ' + s + ':';
    const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 800 }, isMobile: w < 500, hasTouch: w < 500, colorScheme: s, timezoneId: 'America/New_York' });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date('2026-12-28T10:30:00-05:00') });
    await p.goto(BASE + '#demo-' + d); await p.waitForTimeout(2300);
    const leads = await p.evaluate(() => {
      const out = [], seen = {};
      const walk = (o, k) => { if (!o || typeof o !== 'object' || k > 6) return; if (o.id && /^dm\d+$/.test(o.id) && 'notes' in o) { if (!seen[o.id]) { seen[o.id] = 1; out.push({ id: o.id, qf: o.qf || null, notes: o.notes || '', source: o.source }); } return; } for (const x in o) walk(o[x], k + 1); };
      for (let i = 0; i < localStorage.length; i++) { try { walk(JSON.parse(localStorage.getItem(localStorage.key(i))), 0); } catch (e) {} }
      return out;
    });
    check(tag + ' found the demo leads', leads.length >= 250, leads.length);
    const bad = []; let qfN = 0, noteN = 0;
    for (const l of leads) {
      if (/for the holidays|before winter/i.test(l.notes)) bad.push([l.id, 'seasonal note', l.notes]);
      if (d === 'realestate') {
        if (l.qf) { qfN++; if (l.qf.side === 'Buying') bad.push([l.id, l.source, 'Buying']);
          if (/wants it (sold|listed)|Listing expired|pricing opinion/.test(l.notes) && l.qf.side !== 'Selling') bad.push([l.id, l.notes, l.qf.side]);
          if (l.source === 'FSBO' && /Listing expired with another agent/.test(l.notes)) bad.push([l.id, 'FSBO lead with an expired listing note']); }
        else if (/^(Expired listing|For sale by owner) \|/.test(l.notes)) { noteN++;
          const want = l.source === 'FSBO' ? 'For sale by owner' : 'Expired listing';
          if (l.notes.indexOf(want + ' |') !== 0) bad.push([l.id, l.source, l.notes.split('|')[0]]); }
      }
      if (d === 'mca' && l.qf) { qfN++; if (/older advance/.test(l.notes) && l.qf.positions === 'None') bad.push([l.id, 'paying off an advance with no positions']); }
      if (d === 'auto' && l.qf) { qfN++; if (/Lease turn-in/.test(l.notes) && l.qf.trade && l.qf.trade !== 'None') bad.push([l.id, 'lease turn-in with a trade-in', l.qf.trade]); }
    }
    check(tag + ' leads carry details', qfN > 100, qfN);
    if (d === 'realestate') check(tag + ' some leads carry list notes', noteN > 40, noteN);
    check(tag + ' details agree with the list and notes', !bad.length, bad.slice(0, 8));
    const txt = await p.evaluate(() => document.body.innerText);
    check(tag + ' nothing on screen says Buying on a seller list', !(d === 'realestate' && /Selling or buying\s*Buying/i.test(txt)));
    const sx = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    check(tag + ' no sideways scroll', !sx);
    check(tag + ' no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
