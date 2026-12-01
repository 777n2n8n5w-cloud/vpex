// VPEX regression check (appts_set): "appointments set" counts every follow-up booked after an Interested call.
//  - Interested, then a time picked on the sheet: +1. Moving the time on the same sheet: still that one.
//  - Interested, then Skip (the automatic follow-up, nothing booked): no appointment. Callback booked: no appointment.
//  - Handoffs to a closer still count (the demo office's handoffs today), and the count survives a reload.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/appts_set.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
const NOW = '2026-11-05T15:00:00Z';   // Thu 10:00 AM in New York
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const ev = (page, f, a) => page.evaluate(f, a);

async function call(page) { await page.clock.fastForward(25000); await page.waitForTimeout(60); await ev(page, () => document.getElementById('callBtn').click()); await page.waitForTimeout(200); }
async function out(page, o) { await ev(page, o => document.querySelector('.out-btn[data-outcome="' + o + '"]').click(), o); await page.waitForTimeout(400); }
async function clearPrompts(page) { await ev(page, () => { ['tpLater', 'dnLater'].forEach(id => { const b = document.getElementById(id); if (b) b.click(); }); }); }
const appts = page => ev(page, () => window.__vpexTvTest.data().appts);
const handoffsToday = page => ev(page, () => { const t0 = new Date(); t0.setHours(0, 0, 0, 0); return window.__apptLeads().filter(l => l.handoff && l.handoff.at >= t0.getTime()).length; });
async function pickTime(page, n) {
  await page.locator('.fu-days [data-fu-day]').nth(1).click(); await page.waitForTimeout(150);
  await page.locator('[data-fu-part="pm"]').click(); await page.waitForTimeout(150);
  await page.locator('.fu-times [data-fu-at]:not([disabled])').nth(n).click(); await page.waitForTimeout(200);
}

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'America/New_York' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.clock.install({ time: new Date(NOW) });
  await page.route(/gstatic\.com\/firebasejs|cloudfunctions/, r => r.abort());
  await page.goto(BASE + '#demo-insurance'); await page.waitForTimeout(2500);

  const a0 = await appts(page), h0 = await handoffsToday(page);
  check('handoffs to a closer made today count as appointments set', a0 === h0, { a0, h0 });

  // Interested + a time booked: +1, and moving it on the same sheet keeps the one
  const L1 = await ev(page, () => window.__fuCurrent());
  await call(page); await out(page, 'interested');
  check('Interested opens the follow-up sheet', await ev(page, () => document.getElementById('fuSheet').classList.contains('show')));
  check('nothing counts until a time is booked', await appts(page) === a0);
  await pickTime(page, 1);
  check('booking a time after Interested: +1 appointment set', await appts(page) === a0 + 1, { a0, now: await appts(page) });
  await pickTime(page, 3);
  check('moving the time on the same sheet: still one', await appts(page) === a0 + 1, await appts(page));
  await page.locator('#fuX').click(); await page.waitForTimeout(300); await clearPrompts(page);
  const rec = await ev(page, id => (window.__apptLeads().find(l => l.id === id) || {}).appts, L1.id);
  const tk = (await ev(page, id => window.__fuTasks(id), L1.id)).filter(t => !t.done);
  check('the lead keeps who set it, when, and the booked time', rec && rec.length === 1 && rec[0].by && rec[0].by.name && rec[0].due === tk[0].dueAt, { rec, tk });

  // Interested, then Skip: the automatic follow-up isn't an appointment
  await call(page); await out(page, 'interested');
  await page.locator('#fuKeep').click(); await page.waitForTimeout(300); await clearPrompts(page);
  check('Interested and Skip (nothing booked): no appointment', await appts(page) === a0 + 1, await appts(page));

  // Callback later, booked: a callback, not an appointment
  await call(page); await out(page, 'callback');
  await pickTime(page, 2); await page.locator('#fuX').click(); await page.waitForTimeout(300); await clearPrompts(page);
  check('a callback booked: no appointment', await appts(page) === a0 + 1, await appts(page));

  // another Interested booked: +1
  await call(page); await out(page, 'interested'); await pickTime(page, 4);
  await page.locator('#fuBook').click(); await page.waitForTimeout(300); await clearPrompts(page);
  check('each Interested call with a booked follow-up counts: 2', await appts(page) === a0 + 2, await appts(page));

  // the Floor TV shows it, and the count survives a reload
  await ev(page, () => window.__vpexTvTest.open()); await page.waitForTimeout(800);
  const kpi = await ev(page, () => [...document.querySelectorAll('#floorTv .tv-kpi')].map(x => x.innerText.replace(/\s+/g, ' ')).find(t => /appointments? set/.test(t)) || '');
  check('the Floor TV shows the appointments set', new RegExp('^' + (a0 + 2) + ' appointments set').test(kpi), kpi);
  const feed = await ev(page, () => document.getElementById('floorTv').innerText);
  check('the Floor TV explains how appointments count', /follow-up booked after an Interested call/.test(feed));
  await page.reload(); await page.waitForTimeout(2500);
  check('after a reload: still ' + (a0 + 2), await appts(page) === a0 + 2, await appts(page));
  check('no page errors', !errs.length, errs.slice(0, 3));
  await br.close();
  console.log('appts_set: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
