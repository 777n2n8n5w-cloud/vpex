// VPEX regression check (late_days_steps): how late a follow-up is, and how a Vault closing step reads.
//  - "Overdue · N days late" counted full 24-hour periods, so a follow-up due yesterday at 3 PM read "late today" at 10 AM,
//    and one due Friday noon read "3 days late" on Tuesday morning beside "Fri, Dec 11". It now counts calendar days.
//  - Vault "Reach out" put "overdue" after a step label that names a finished state: "Cancel period over overdue",
//    "Approved overdue". Now the timing leads: "Step overdue: Cancel period over · 6.4 kW system".
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/late_days_steps.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const NOW = '2026-12-15T15:00:00Z';   // Tue Dec 15, 10 AM New York

async function open(br, o, w, s) {
  const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 800 }, isMobile: w < 500, hasTouch: w < 500, colorScheme: s, timezoneId: 'America/New_York' });
  await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date(NOW) });
  await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2500);
  return { ctx, p, errs };
}
const tab = async (p, v) => { await p.evaluate(() => document.querySelectorAll('.nt,.toast').forEach(x => x.remove())); await p.evaluate(v => document.querySelector('#viewTabs [data-view="' + v + '"]').click(), v); await p.waitForTimeout(600); };

(async () => {
  const br = await chromium.launch();
  for (const k of [{ o: 'mca', w: 390, s: 'dark' }, { o: 'insurance', w: 1280, s: 'light' }]) {
    const tag = k.o + ' ' + k.w + ' ' + k.s + ':';
    const { ctx, p, errs } = await open(br, k.o, k.w, k.s);
    // Move three open follow-ups: yesterday 3 PM, Friday noon, 40 minutes ago (all New York time).
    const moved = await p.evaluate(() => {
      const fs = JSON.parse(localStorage.getItem('__mockfs')); const out = [];
      const when = [Date.parse('2026-12-14T20:00:00Z'), Date.parse('2026-12-11T17:00:00Z'), Date.parse('2026-12-15T14:20:00Z')];
      for (const key of Object.keys(fs).filter(x => /^leadChunks\/c\d+$/.test(x))) {
        for (const l of Object.values(fs[key].leads)) {
          if (out.length >= 3 || !l.stage || l.stage === 'New Lead' || l.stage === 'Closed Lost') continue;
          const open = (l.tasks || []).filter(t => !t.done); if (open.length !== 1) continue;
          const t = open[0], at = when[out.length]; t.dueAt = at; t.due = new Date(at).toISOString().slice(0, 10);
          out.push(l.name);
        }
      }
      localStorage.setItem('__mockfs', JSON.stringify(fs)); return out;
    });
    check(tag + ' found three pipeline leads to move', moved.length === 3, moved);
    await p.reload(); await p.waitForTimeout(2500);
    await tab(p, 'pipeline');
    const lines = await p.evaluate(names => names.map(n => {
      const card = [...document.querySelectorAll('#mainArea *')].filter(e => e.children.length < 40 && e.textContent.includes(n) && /Overdue/.test(e.textContent)).sort((a, b) => a.textContent.length - b.textContent.length)[0];
      const m = card && card.textContent.match(/Overdue · (\d+ days? late|late today)/); return m ? m[1] : (card ? card.textContent.slice(0, 160) : null);
    }), moved);
    check(tag + ' due yesterday 3 PM reads "1 day late" (was "late today")', lines[0] === '1 day late', lines);
    check(tag + ' due Friday noon reads "4 days late" on Tuesday', lines[1] === '4 days late', lines);
    check(tag + ' due 40 minutes ago reads "late today"', lines[2] === 'late today', lines);
    check(tag + ' no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    check(tag + ' no page errors', !errs.length, errs);
    await ctx.close();
  }
  // Vault closing steps
  const want = { solar: /Step overdue: Cancel period over · 6\.4 kW system/, mca: /Step (overdue|due today|due in \d days?): [A-Z]/ };
  for (const [o, re] of Object.entries(want)) for (const m of [{ w: 390, s: 'dark' }, { w: 390, s: 'light' }, { w: 1280, s: 'light' }]) {
    const tag = o + ' ' + m.w + ' ' + m.s + ' Vault:';
    const { ctx, p, errs } = await open(br, o, m.w, m.s);
    await tab(p, 'vault');
    const t = await p.evaluate(() => document.getElementById('mainArea').innerText);
    check(tag + ' closing step leads with its timing', re.test(t), t.slice(0, 500));
    check(tag + ' never "<step> overdue" or "<step> due today"', !/(over|Approved|accepted|signed|Funded|Installed|issued|Delivered|done|in) (overdue|due today|due in)/.test(t), (t.match(/[^\n]*(overdue|due today)[^\n]*/g) || []));
    const fit = await p.evaluate(() => { const W = innerWidth; return [...document.querySelectorAll('#mainArea *')].filter(e => /^Step /.test(e.textContent) && e.children.length === 0).every(e => e.getBoundingClientRect().right <= W + 1); });
    check(tag + ' the step line fits on screen', fit);
    check(tag + ' no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    check(tag + ' no page errors', !errs.length, errs);
    if (m.w === 390 && m.s === 'dark' && process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/' + o + '-vault.png' });
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
