// VPEX regression check (demo_ages), build 2027-05-07.
//  The insurance demo's leads carry an age that fits what they're shopping for: Medicare 65+ (64 on the "Turning 65"
//  list), final expense 55+, and a lead "Retiring next year" is 60 or older. Before, ages were drawn 32-75 regardless,
//  so the very first lead read "Medicare · Age 42" to an insurance owner trying the demo.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/demo_ages.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };

(async () => {
  const br = await chromium.launch();
  for (const [w, s] of [[390, 'dark'], [1280, 'light']]) {
    const tag = 'insurance ' + w + ' ' + s + ':';
    const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 800 }, isMobile: w < 500, hasTouch: w < 500, colorScheme: s, timezoneId: 'America/New_York' });
    await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date('2026-12-28T10:30:00-05:00') });
    await p.goto(BASE + '#demo-insurance'); await p.waitForTimeout(2300);
    const leads = await p.evaluate(() => {
      const out = [], seen = {};
      const walk = (o, d) => { if (!o || typeof o !== 'object' || d > 6) return; if (o.id && /^dm\d+$/.test(o.id) && 'notes' in o) { if (!seen[o.id]) { seen[o.id] = 1; out.push({ id: o.id, qf: o.qf || null, notes: o.notes, source: o.source }); } return; } for (const k in o) walk(o[k], d + 1); };
      for (let i = 0; i < localStorage.length; i++) { try { walk(JSON.parse(localStorage.getItem(localStorage.key(i))), 0); } catch (e) {} }
      return out;
    });
    check(tag + ' found the demo leads', leads.length >= 250, leads.length);
    const bad = [], NEED = { 'Medicare': 64, 'Final expense': 55 };
    let qfN = 0, t65 = 0;
    for (const l of leads) {
      const i = +l.id.slice(2);
      if (l.qf && l.qf.age) {
        qfN++; const a = +l.qf.age;
        if (!(a >= 18 && a <= 85)) bad.push([l.id, 'age out of range', a]);
        if (NEED[l.qf.product] && a < NEED[l.qf.product]) bad.push([l.id, l.qf.product, a]);
        if (l.qf.product === 'Medicare' && a < 65 && l.source !== 'Turning 65') bad.push([l.id, 'Medicare under 65 off the Turning 65 list', a]);
        if (/Retiring next year/.test(l.notes) && a < 60) bad.push([l.id, 'retiring at', a]);
        if (l.source === 'Turning 65') { t65++; if (l.qf.product !== 'Medicare' || a !== 64) bad.push([l.id, 'Turning 65 list', l.qf.product, a]); }
      } else {
        const m = /^(.*?) \| age (\d+) \|/.exec(l.notes || '');
        if (m) { const a = +m[2];
          if (/Medicare/.test(m[1]) && a < 64) bad.push([l.id, 'note', m[1], a]);
          if (/Final expense/.test(m[1]) && a < 55) bad.push([l.id, 'note', m[1], a]);
          if (l.source === 'Turning 65' && a !== 64) bad.push([l.id, 'note on Turning 65 list', a]); }
      }
    }
    check(tag + ' leads carry ages', qfN > 100, qfN);
    check(tag + ' some leads are on the Turning 65 list', t65 > 5, t65);
    check(tag + ' every age fits the product, the list and the notes', !bad.length, bad.slice(0, 8));
    // what the rep sees on the first card
    const chips = await p.evaluate(() => { const c = document.querySelector('.lead-card, #leadCard') || document.body; return c.innerText.replace(/\s+/g, ' '); });
    const ma = /Medicare\s*Age (\d+)/.exec(chips);
    check(tag + ' first card never shows Medicare with an age under 64', !ma || +ma[1] >= 64, ma && ma[0]);
    const sx = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    check(tag + ' no sideways scroll', !sx);
    check(tag + ' no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
