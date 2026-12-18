// VPEX regression check (late_days_overdue): the Overdue follow-ups list and Tasks cards count days late by calendar days.
//  - Round 68 moved Pipeline and the lead sheet to calendar days, but the owner's "Overdue follow-ups" list (and the
//    Follow-Up agent, and the overdue call run) still counted hours: a follow-up due yesterday 8 AM read "26 hours late"
//    at 10 AM, and one due Thursday 11 PM read "4 days late" on Tuesday beside Pipeline's "5 days late".
//  - Tasks cards said "Overdue · Mon, Dec 14 ..." with no count; they now say "Overdue · 1 day late · Mon, Dec 14 ...".
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/late_days_overdue.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const NOW = '2026-12-15T15:00:00Z';   // Tue Dec 15, 10 AM New York
// Mon Dec 14 8 AM (26 hours: was "26 hours late") and Thu Dec 10 11 PM (107 hours: was "4 days late"), New York time.
const WHEN = [Date.parse('2026-12-14T13:00:00Z'), Date.parse('2026-12-11T04:00:00Z')];
const WANT = ['1 day late', '5 days late'];

async function open(br, o, w, s) {
  const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 800 }, isMobile: w < 500, hasTouch: w < 500, colorScheme: s, timezoneId: 'America/New_York' });
  await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date(NOW) });
  await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2500);
  return { ctx, p, errs };
}
const tab = async (p, v) => { await p.evaluate(() => document.querySelectorAll('.nt,.toast').forEach(x => x.remove())); await p.evaluate(v => document.querySelector('#viewTabs [data-view="' + v + '"]').click(), v); await p.waitForTimeout(600); };
const closeModals = p => p.evaluate(() => { document.querySelectorAll('.modal-backdrop.open,.modal.open,[data-feat-close]').forEach(x => { const c = x.querySelector && x.querySelector('.modal-close,[data-close]'); if (c) c.click(); }); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });

(async () => {
  const br = await chromium.launch();
  for (const k of [{ o: 'insurance', w: 390, s: 'dark' }, { o: 'mca', w: 390, s: 'light' }, { o: 'realestate', w: 1280, s: 'light' }]) {
    const tag = k.o + ' ' + k.w + ' ' + k.s + ':';
    const { ctx, p, errs } = await open(br, k.o, k.w, k.s);
    // Two interested pipeline leads with one open follow-up each; due Mon 8 AM and Thu 11 PM. Every other open follow-up
    // more than a day late is moved to tomorrow, so the Overdue list holds just these two.
    const moved = await p.evaluate(({ when, now }) => {
      const fs = JSON.parse(localStorage.getItem('__mockfs')); const out = [];
      const keys = Object.keys(fs).filter(x => /^leadChunks\/c\d+$/.test(x));
      for (const key of keys) for (const l of Object.values(fs[key].leads)) {
        const open = (l.tasks || []).filter(t => !t.done);
        if (out.length < 2 && l.stage && l.stage !== 'New Lead' && l.stage !== 'Closed Lost' && l.stage !== 'Committed' && open.length === 1 && !open[0].pinned) {
          const t = open[0], at = when[out.length]; t.dueAt = at; t.due = new Date(at).toISOString().slice(0, 10); out.push(l.name); continue;
        }
        for (const t of open) { const d = t.dueAt || (t.due ? Date.parse(t.due + 'T12:00:00Z') : Infinity); if (d < now - 86400000) { t.dueAt = now + 86400000; t.due = new Date(now + 86400000).toISOString().slice(0, 10); } }
      }
      localStorage.setItem('__mockfs', JSON.stringify(fs)); return out;
    }, { when: WHEN, now: Date.parse(NOW) });
    check(tag + ' found two pipeline leads to move', moved.length === 2, moved);
    await p.reload(); await p.waitForTimeout(2500);

    // Owner's Overdue follow-ups list
    await p.evaluate(() => document.querySelectorAll('.nt,.toast').forEach(x => x.remove()));
    await p.evaluate(() => document.getElementById('adminBtn').click()); await p.waitForTimeout(400);
    await p.evaluate(() => { const c = document.querySelector('#adminModal [data-hub-cat="investors"]'); if (c) c.click(); }); await p.waitForTimeout(300);
    const opened = await p.evaluate(() => { const b = document.getElementById('hubOverdue'); if (!b) return null; b.click(); return true; });
    await p.waitForTimeout(500);
    const rows = await p.evaluate(() => [...document.querySelectorAll('.od-row')].map(r => r.innerText.replace(/\s+/g, ' ')));
    check(tag + ' the Overdue follow-ups list opens', !!opened && rows.length >= 2, { opened, rows });
    moved.forEach((n, i) => {
      const r = rows.find(x => x.includes(n)) || '';
      check(tag + ' Overdue list: ' + WANT[i], r.includes(' · ' + WANT[i] + ' · '), r);
    });
    check(tag + ' Overdue list never says "hours late"', !rows.some(r => /hours? late/.test(r)), rows);
    check(tag + ' Overdue list rows fit on screen', await p.evaluate(() => [...document.querySelectorAll('.od-row')].every(e => e.getBoundingClientRect().right <= innerWidth + 1)));
    if (k.w === 390 && k.s === 'dark' && process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/' + k.o + '-overdue.png' });
    await closeModals(p); await p.waitForTimeout(300);
    await p.reload(); await p.waitForTimeout(2500);

    // Pipeline agrees
    await tab(p, 'pipeline');
    const pipe = await p.evaluate(names => names.map(n => {
      const card = [...document.querySelectorAll('#mainArea *')].filter(e => e.children.length < 40 && e.textContent.includes(n) && /Overdue/.test(e.textContent)).sort((a, b) => a.textContent.length - b.textContent.length)[0];
      const m = card && card.textContent.match(/Overdue · (\d+ days? late|late today)/); return m ? m[1] : null;
    }), moved);
    check(tag + ' Pipeline says the same days late', pipe[0] === WANT[0] && pipe[1] === WANT[1], pipe);

    // Tasks cards
    await tab(p, 'tasks');
    await p.evaluate(() => { const b = [...document.querySelectorAll('#mainArea button, #mainArea [role="tab"]')].find(x => /^(Everyone|All)/.test(x.textContent.trim())); if (b) b.click(); });
    await p.waitForTimeout(500);
    await p.evaluate(() => { [...document.querySelectorAll('#mainArea button')].filter(x => /^Show (all|\d+ more)/i.test(x.textContent.trim())).forEach(x => x.click()); });
    await p.waitForTimeout(400);
    const due = await p.evaluate(names => names.map(n => {
      const it = [...document.querySelectorAll('.task-item')].find(x => x.textContent.includes(n));
      return it ? it.querySelector('.task-due').textContent : null;
    }), moved);
    moved.forEach((n, i) => check(tag + ' Tasks card: "Overdue · ' + WANT[i] + ' · <date>"', !!due[i] && due[i].startsWith('Overdue · ' + WANT[i] + ' · '), due[i]));
    const today = await p.evaluate(() => [...document.querySelectorAll('.task-item.overdue .task-due')].map(x => x.textContent).filter(x => /^Overdue · late today/.test(x)));
    check(tag + ' Tasks cards never say "late today" (they show the time instead)', today.length === 0, today);
    check(tag + ' task due lines fit on screen', await p.evaluate(() => [...document.querySelectorAll('.task-due')].every(e => e.getBoundingClientRect().right <= innerWidth + 1)));
    check(tag + ' no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    check(tag + ' no page errors', !errs.length, errs);
    if (k.w === 390 && k.s === 'dark' && process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/' + k.o + '-tasks.png' });
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
