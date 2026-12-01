// VPEX regression check (calendar_agenda): the day reads like an agenda.
//  - Today: a "Now" line between what's behind you and what's next; the next follow-up is marked with how long until it;
//    "x of y done" for today's plan, which moves when one is done.
//  - Paging months brings the agenda along (the 1st, or today in this month); a sideways swipe on a phone turns the month
//    (and doesn't also pick the day it ended on).
//  - A follow-up booked after an Interested call shows as an Appointment on the Calendar and the Tasks tab.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/calendar_agenda.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const NOW = '2026-11-25T16:20:00Z';   // Wed Nov 25, 11:20 AM in New York
const ev = (page, f, a) => page.evaluate(f, a);
const tab = (page, v) => ev(page, v => document.querySelector('#viewTabs [data-view="' + v + '"]').click(), v).then(() => page.waitForTimeout(300));
const view = page => ev(page, () => {
  const dv = document.querySelector('.cal-day-view'); const kids = dv ? [...dv.querySelectorAll('.cal-now, .cal-item')] : [];
  const nowAt = kids.findIndex(e => e.classList.contains('cal-now')), next = dv && dv.querySelector('.cal-item.next');
  return { title: (document.querySelector('.cal-title') || {}).textContent, sel: (document.querySelector('.cal-day.sel') || { getAttribute: () => '' }).getAttribute('data-cal-day'),
    head: (dv && dv.querySelector('h3') || {}).textContent, prog: (dv && dv.querySelector('.cal-prog-t') || {}).textContent || '', nowAt, nowTxt: nowAt >= 0 ? kids[nowAt].textContent : '',
    afterNow: nowAt >= 0 && kids[nowAt + 1] ? kids[nowAt + 1].classList.contains('next') : null, next: next ? next.querySelector('.cal-next').textContent : '',
    nextTime: next ? next.querySelector('.cal-time').textContent : '', nows: dv ? dv.querySelectorAll('.cal-now').length : 0 };
});

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'America/New_York' });
  await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g/, r => r.abort());
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.clock.install({ time: new Date(NOW) });
  await page.goto(BASE + '#demo-insurance'); await page.waitForTimeout(2500);
  await ev(page, () => document.querySelectorAll('.nt,.toast').forEach(x => x.remove()));

  // a follow-up booked after Interested, for this afternoon
  await page.clock.fastForward(25000); await ev(page, () => document.getElementById('callBtn').click()); await page.waitForTimeout(200);
  await ev(page, () => document.querySelector('.out-btn[data-outcome="interested"]').click()); await page.waitForTimeout(400);
  await page.locator('[data-fu-part="pm"]').click(); await page.waitForTimeout(150);
  const booked = await ev(page, () => { const b = document.querySelector('.fu-times [data-fu-at]:not([disabled])'); const at = +b.getAttribute('data-fu-at'); b.click(); return at; });
  await page.waitForTimeout(200); await page.locator('#fuX').click(); await page.waitForTimeout(300);
  await ev(page, () => { ['tpLater', 'dnLater'].forEach(id => { const b = document.getElementById(id); if (b) b.click(); }); });

  await tab(page, 'calendar');
  let v = await view(page);
  check('today: a Now line, once', v.nows === 1 && /^Now · 11:2\d AM$/.test(v.nowTxt), v);
  check('today: the next follow-up comes right after the Now line, marked with how long until it', v.afterNow === true && /^(Now|In \d+ min|In \d+ h( \d+ min)?)$/.test(v.next), v);
  check('today: how much of the plan is done', /^0 of \d+ done$/.test(v.prog), v.prog);
  const bk = await ev(page, t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }, booked);
  await page.locator('[data-cal-day="' + bk + '"]').click(); await page.waitForTimeout(200);
  const appt = await ev(page, () => [...document.querySelectorAll('.cal-item')].some(i => /Appointment/.test(i.innerText) && i.querySelector('[data-toggle-task]')));
  check('a follow-up booked after Interested shows as an Appointment on its day', appt, bk);
  await ev(page, () => { const b = document.querySelector('[data-cal-today]'); if (b) b.click(); }); await page.waitForTimeout(200);
  // done from the agenda moves the count
  const total = +v.prog.split(' of ')[1].split(' ')[0];
  await ev(page, () => { const it = [...document.querySelectorAll('.cal-group:not(.late):not(.done) .cal-item:not(.appt) [data-toggle-task]')][0]; it.click(); }); await page.waitForTimeout(400);
  v = await view(page);
  check('marking one done: 1 of ' + total + ' done', v.prog === '1 of ' + total + ' done', v.prog);
  await tab(page, 'tasks');
  const tk = await ev(page, () => [...document.querySelectorAll('.task-item')].some(i => /Appointment/.test(i.innerText)));
  check('the Tasks tab calls it an Appointment too', tk);
  await tab(page, 'calendar');

  // paging months brings the agenda along
  await page.locator('[data-cal-nav="1"]').click(); await page.waitForTimeout(200);
  v = await view(page);
  check('next month: the agenda is its 1st', v.title === 'December 2026' && v.sel === '2026-12-01' && /December 1/.test(v.head), v);
  await page.locator('[data-cal-nav="-1"]').click(); await page.waitForTimeout(200);
  v = await view(page);
  check('back to this month: the agenda is today again', v.title === 'November 2026' && v.sel === '2026-11-25' && v.head === 'Today', v);
  check('other days have no Now line', (await (async () => { await page.locator('[data-cal-day="2026-11-27"]').click(); await page.waitForTimeout(200); return (await view(page)).nows; })()) === 0);
  await page.locator('[data-cal-today]').click(); await page.waitForTimeout(200);

  // swipe left on the month: next month (and no day picked by the swipe's end)
  const swipe = (dx) => ev(page, dx => {
    const g = document.querySelector('.cal-grid'), r = g.getBoundingClientRect(), y = r.top + r.height / 2, x0 = r.left + r.width / 2, el = document.elementFromPoint(x0, y);
    const T = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [T(x0)], changedTouches: [T(x0)] }));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [T(x0 + dx)] }));
    el.click();   // the tap a phone may send after the swipe ends
  }, dx);
  await swipe(-120); await page.waitForTimeout(250);
  v = await view(page);
  check('swipe left: next month, agenda on its 1st (the swipe didn’t pick a day)', v.title === 'December 2026' && v.sel === '2026-12-01', v);
  await page.waitForTimeout(500); await swipe(140); await page.waitForTimeout(250);
  v = await view(page);
  check('swipe right: back to this month, today', v.title === 'November 2026' && v.sel === '2026-11-25', v);
  check('no page errors', !errs.length, errs.slice(0, 3));
  await br.close();
  console.log('calendar_agenda: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
