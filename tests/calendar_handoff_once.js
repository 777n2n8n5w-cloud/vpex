// VPEX regression check (calendar_handoff_once): a handoff appointment shows once on the Calendar.
// A handoff makes the closer's task ("Appointment — handoff from Jordan") and records the appointment on the lead.
// The Calendar used to list both, so the closer and the admin saw the same lead twice at the same time.
//  - Demo offices (admin, Everyone's), phone light/dark and computer: on every day of the month, no handoff lead is
//    listed twice; its row says Appointment and has Call, Move and Done; the day's count and its
//    "N follow-ups · N appointments" line match the rows; a handoff no longer counts as a follow-up.
//  - Real team on the in-page backend: Sam (closer) sees each of his handoff appointments once, as his task; Jordan
//    (setter) still sees the appointments he set (once each, "With Sam Ortiz"); no page errors, no sideways scroll.
//   python3 -m http.server 8765 (repo root), then node tests/calendar_handoff_once.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const CLOCK = '2026-12-03T14:30:00-05:00';   // a Thursday afternoon in New York

// Walk every day of the shown month that has something on it; return per-day rows and summaries.
const walk = async pg => {
  await pg.evaluate(() => document.querySelector('#viewTabs [data-view="calendar"]').click()); await pg.waitForTimeout(500);
  const keys = await pg.evaluate(() => [...document.querySelectorAll('.cal-day:not(.other)')].filter(b => b.querySelector('.cal-c')).map(b => b.getAttribute('data-cal-day')));
  const out = [];
  for (const k of keys) {
    await pg.evaluate(k => document.querySelector('[data-cal-day="' + k + '"]').click(), k); await pg.waitForTimeout(120);
    out.push(await pg.evaluate(k => {
      const cell = document.querySelector('[data-cal-day="' + k + '"] .cal-c'), sum = (document.querySelector('.cal-day-view') || document.body).innerText;
      const rows = [...document.querySelectorAll('.cal-day-view .cal-item')].map(i => ({
        name: (i.querySelector('.cal-name') || {}).textContent || '', done: i.classList.contains('done'), appt: i.classList.contains('appt'),
        chip: [...i.querySelectorAll('.qi-status')].map(c => c.textContent).join(','), note: (i.querySelector('.cal-note') || {}).textContent || '',
        l2: (i.querySelector('.cal-l2') || {}).textContent || '', time: (i.querySelector('.cal-time') || {}).textContent || '',
        call: !!i.querySelector('.cal-call'), move: !!i.querySelector('[data-move-task]'), check: !!i.querySelector('[data-toggle-task]') }));
      const fu = sum.match(/(\d+) follow-ups?/), ap = sum.match(/(\d+) appointments?/);
      return { k, cell: cell && !cell.classList.contains('done') ? +cell.textContent : 0, rows, fu: fu ? +fu[1] : 0, ap: ap ? +ap[1] : 0, sw: document.documentElement.scrollWidth, vw: innerWidth };
    }, k));
  }
  return out;
};
const isHo = r => /handoff from/.test(r.note) || r.appt;

(async () => {
  const br = await chromium.launch();
  const blocked = /gstatic\.com\/firebasejs|fonts\.(googleapis|gstatic)|cloudfunctions|googletagmanager/;
  for (const [w, sch, offices] of [[390, 'light', ['insurance', 'realestate', 'mca', 'auto', 'solar']], [390, 'dark', ['mca']], [1280, 'light', ['solar']]]) for (const o of offices) {
    const tag = 'demo ' + o + ' ' + w + ' ' + sch;
    const ctx = await br.newContext({ viewport: { width: w, height: 844 }, colorScheme: sch, isMobile: w < 500, hasTouch: w < 500, timezoneId: 'America/New_York' });
    await ctx.clock.install({ time: new Date(CLOCK) });
    const pg = await ctx.newPage(); const errs = [];
    pg.on('pageerror', e => errs.push(e.message.slice(0, 160)));
    await pg.route(blocked, r => r.abort());
    await pg.goto(BASE + '#demo-' + o); await pg.waitForTimeout(2500);
    const days = await walk(pg);
    const twice = [], hoRows = [], bad = [];
    days.forEach(d => {
      const seen = {};
      d.rows.filter(isHo).forEach(r => { if (seen[r.name]) twice.push(d.k + ' ' + r.name); seen[r.name] = 1; hoRows.push(r); });
      const open = d.rows.filter(r => !r.done && !/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun|Yesterday)/.test(r.time)), openHo = open.filter(isHo).length, openFu = open.length - openHo;
      if (d.cell !== open.length || d.ap !== openHo || d.fu !== openFu) bad.push({ k: d.k, cell: d.cell, open: open.length, ap: d.ap, openHo, fu: d.fu, openFu });
    });
    check(tag + ': handoff appointments on the month', hoRows.filter(r => !r.done).length >= 3, hoRows.length);
    check(tag + ': no handoff lead listed twice on a day', !twice.length, twice);
    check(tag + ': handoff rows say Appointment', hoRows.every(r => /Appointment/.test(r.chip)), hoRows.filter(r => !/Appointment/.test(r.chip)));
    check(tag + ': open handoff rows have Call, Move and Done', hoRows.filter(r => !r.done).every(r => r.call && r.move && r.check), hoRows.filter(r => !r.done && !(r.call && r.move && r.check)));
    check(tag + ': day count and "follow-ups · appointments" match the rows', !bad.length, bad);
    check(tag + ': no sideways scroll', days.every(d => d.sw <= d.vw), days.filter(d => d.sw > d.vw).map(d => d.k));
    check(tag + ': no page errors', !errs.length, errs);
    await ctx.close();
  }

  // ---------- a real team on the in-page backend: Sam (closer) and Jordan (setter) ----------
  const ctx = await br.newContext({ timezoneId: 'America/New_York' });
  await ctx.clock.install({ time: new Date(CLOCK) });
  const errs = [];
  const boot = await ctx.newPage();
  await boot.route(/gstatic\.com\/firebasejs/, r => r.abort());
  await boot.goto(BASE + '#mockbench'); await boot.waitForTimeout(500);
  const hoSeed = await boot.evaluate(() => {
    const db = demoSeed(), out = [];
    Object.keys(db).filter(k => /^leadChunks\/c/.test(k)).forEach(k => Object.values(db[k].leads).forEach(l => { if (l.handoff) out.push({ name: l.name, from: l.handoff.from.uid, ap: l.handoff.apptAt }); }));
    localStorage.setItem('vpex_mockbench', '1'); localStorage.setItem('__mockfs', JSON.stringify(db));
    localStorage.setItem('__mockauth', JSON.stringify({ 'sam@dovetail-f863c.firebaseapp.com': { uid: 'dR2', pw: 'test' }, 'jordan@dovetail-f863c.firebaseapp.com': { uid: 'dR1', pw: 'test' } }));
    return out;
  });
  await boot.close();
  const open = async (uid, email, w, sch) => {
    const p = await ctx.newPage(); await p.setViewportSize({ width: w, height: 844 }); await p.emulateMedia({ colorScheme: sch });
    p.on('pageerror', e => errs.push(uid + ': ' + e.message));
    await p.route(/gstatic\.com\/firebasejs|fonts\./, r => r.abort());
    await p.addInitScript(([u, e]) => { try { sessionStorage.setItem('__mocksess', JSON.stringify({ uid: u, email: e })); } catch (x) {} }, [uid, email]);
    await p.goto(BASE); await p.waitForTimeout(2800);
    return p;
  };
  const decStart = Date.parse('2026-12-01T00:00:00-05:00'), janStart = Date.parse('2027-01-01T00:00:00-05:00');
  const inMonth = hoSeed.filter(x => x.ap >= decStart && x.ap < janStart && x.ap > Date.parse(CLOCK) - 86400000);   // one more than a day past is done
  for (const [who, uid, w, sch] of [['Sam (closer)', 'dR2', 390, 'light'], ['Jordan (setter)', 'dR1', 1280, 'dark']]) {
    const p = await open(uid, (uid === 'dR2' ? 'sam' : 'jordan') + '@dovetail-f863c.firebaseapp.com', w, sch);
    const days = await walk(p);
    const rows = days.flatMap(d => d.rows.filter(isHo).map(r => Object.assign({ k: d.k }, r)));
    const counts = {}; rows.forEach(r => { counts[r.k + ' ' + r.name] = (counts[r.k + ' ' + r.name] || 0) + 1; });
    const dup = Object.keys(counts).filter(k => counts[k] > 1);
    const mine = uid === 'dR2' ? inMonth : inMonth.filter(x => x.from === uid);
    check(who + ': every handoff appointment this month is on the Calendar', mine.every(x => rows.some(r => r.name === x.name)), { mine: mine.map(x => x.name), rows: rows.map(r => r.name) });
    check(who + ': each one listed once', mine.length >= 1 && !dup.length, { dup, n: mine.length });
    if (uid === 'dR2') check(who + ': as his own task (Done and Move), labeled Appointment', rows.every(r => !r.appt && /Appointment/.test(r.chip) && r.check), rows);
    else check(who + ': as the appointment he set, with Sam', rows.length >= 1 && rows.every(r => r.appt && /With Sam Ortiz/.test(r.l2)), rows);
    check(who + ': no sideways scroll', days.every(d => d.sw <= d.vw));
  }
  check('team: no page errors', !errs.length, errs);
  await br.close();
  console.log('calendar_handoff_once: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
