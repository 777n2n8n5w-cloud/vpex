// VPEX regression check (handoff_groups): leads reps hand to a closer stay grouped by the rep who sent them, and the
// closer calls one rep's leads in one tap ("Call Jordan's 3").
//  - Closer (Sam, mock team from the demo data): Tasks shows "From your setters" with one row per setter (count, due,
//    new), each with a Call button; tapping a setter's name shows only their leads (tap again for all); every handed-off
//    task says "From <setter>". The Dial tab has a "Call Jordan's N" pill.
//  - The run: the queue tag says "Jordan's leads · N left", the next-move line names the setter and their note, logging
//    an outcome moves to the next of Jordan's leads only, and the last one ends with "all of Jordan's leads done".
//  - A rep (Mia) sees no setter block; a new handoff from Mia lands in Sam's "Mia's leads" group right away.
//  - Demo office (admin, Everyone's): "Handoffs by setter" with Jordan's and Mia's leads; demo handoff leads carry Sam's
//    appointment, not a rep's follow-up, and none is still a New Lead. Phone and computer, light and dark: no sideways
//    scroll, 44 px+ taps, no page errors.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/handoff_groups.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const CLOCK = '2026-12-03T14:30:00-05:00';   // a Thursday afternoon in New York

(async () => {
  const br = await chromium.launch();
  // ---------- the demo office (admin looking at everyone's) ----------
  for (const [w, sch] of [[390, 'light'], [390, 'dark'], [1280, 'light']]) for (const o of (w === 390 && sch === 'light' ? ['insurance', 'mca', 'solar'] : ['realestate'])) {
    const tag = 'demo ' + o + ' ' + w + ' ' + sch;
    const ctx = await br.newContext({ viewport: { width: w, height: 844 }, colorScheme: sch, isMobile: w < 500, hasTouch: w < 500, timezoneId: 'America/New_York' });
    await ctx.clock.install({ time: new Date(CLOCK) });
    const pg = await ctx.newPage(); const errs = [];
    pg.on('pageerror', e => errs.push(e.message.slice(0, 160)));
    await pg.route(/gstatic\.com\/firebasejs|fonts\.(googleapis|gstatic)|cloudfunctions|googletagmanager/, r => r.abort());
    await pg.goto(BASE + '#demo-' + o); await pg.waitForTimeout(2500);
    const seed = await pg.evaluate(() => window.__apptLeads().filter(x => x.handoff).map(x => ({ from: x.handoff.from.name, open: window.__fuTasks(x.id).filter(t => !t.done).map(t => (t.assignee || {}).name) })));
    check(tag + ': 8 demo handoffs from the reps', seed.length === 8 && seed.every(x => /Jordan|Mia/.test(x.from)), seed);
    check(tag + ': a handed-off lead carries only the closer\'s work', seed.every(x => x.open.every(n => n === 'Sam Ortiz')), seed);
    await pg.evaluate(() => document.querySelector('#viewTabs [data-view="tasks"]').click()); await pg.waitForTimeout(500);
    const t = await pg.evaluate(() => {
      const b = document.querySelector('.ho-groups');
      return { head: b && b.querySelector('.ho-g-head').textContent, rows: b ? [...b.querySelectorAll('.ho-g-row')].map(r => ({ who: r.querySelector('.ho-g-who b').textContent, sub: r.querySelector('.ho-g-who span').textContent, call: r.querySelector('.ho-g-call').textContent, ch: Math.round(r.querySelector('.ho-g-call').getBoundingClientRect().height), wh: Math.round(r.querySelector('.ho-g-who').getBoundingClientRect().height) })) : [],
        from: [...document.querySelectorAll('.tk-from')].map(e => e.textContent), sw: document.documentElement.scrollWidth, vw: innerWidth };
    });
    check(tag + ': "Handoffs by setter" for the admin', t.head === 'Handoffs by setter', t);
    check(tag + ': one row per setter, Jordan and Mia', t.rows.length === 2 && t.rows.map(r => r.who).sort().join() === 'Jordan’s leads,Mia’s leads', t.rows);
    check(tag + ': each row counts its leads and has "Call <name>\'s N"', t.rows.every(r => /^\d+ leads?/.test(r.sub) && /^Call (Jordan|Mia)’s \d+$/.test(r.call.trim())), t.rows);
    check(tag + ': rows and Call buttons are 44 px+', t.rows.every(r => r.ch >= 44 && r.wh >= 44), t.rows);
    check(tag + ': handed-off tasks say who they came from', t.from.length >= 3 && t.from.every(x => /^From (Jordan|Mia)$/.test(x)), t.from);
    check(tag + ': no sideways scroll', t.sw <= t.vw, t);
    if (o === 'insurance') {
      const n0 = await pg.evaluate(() => document.querySelectorAll('#mainArea .task-item').length);
      await pg.evaluate(() => document.querySelector('[data-ho-from]').click()); await pg.waitForTimeout(300);
      const f = await pg.evaluate(() => ({ items: document.querySelectorAll('#mainArea .task-item').length, from: [...document.querySelectorAll('#mainArea .task-item')].map(i => (i.querySelector('.tk-from') || {}).textContent || ''), on: document.querySelector('.ho-g-row.on .ho-g-who span').textContent }));
      check(tag + ': tapping a setter shows only their leads', f.items >= 1 && f.items < n0 && new Set(f.from).size === 1 && /^From /.test(f.from[0]), f);
      check(tag + ': and says how to see all again', /tap for all/.test(f.on), f);
      await pg.evaluate(() => document.querySelector('.ho-g-row.on [data-ho-from]').click()); await pg.waitForTimeout(300);
      check(tag + ': tapping again shows everything', (await pg.evaluate(() => document.querySelectorAll('#mainArea .task-item').length)) === n0);
    }
    check(tag + ': no page errors', !errs.length, errs);
    await ctx.close();
  }
  // a demo handoff lead is never still a New Lead
  {
    const ctx = await br.newContext({ timezoneId: 'America/New_York' }); await ctx.clock.install({ time: new Date(CLOCK) });
    const pg = await ctx.newPage(); await pg.route(/gstatic\.com\/firebasejs|fonts\./, r => r.abort());
    await pg.goto(BASE + '#mockbench'); await pg.waitForTimeout(500);
    const st = await pg.evaluate(() => { const db = demoSeed(), out = []; Object.keys(db).filter(k => /^leadChunks\/c/.test(k)).forEach(k => Object.values(db[k].leads).forEach(l => { if (l.handoff) out.push(l.stage); })); return out; });
    check('demo handoff leads are past New Lead', st.length === 8 && st.every(s => s !== 'New Lead'), st);
    await ctx.close();
  }

  // ---------- a real team on the in-page backend: Sam (closer) and Mia (rep) ----------
  const ctx = await br.newContext({ timezoneId: 'America/New_York' });
  await ctx.clock.install({ time: new Date(CLOCK) });
  const errs = [];
  const boot = await ctx.newPage();
  await boot.route(/gstatic\.com\/firebasejs/, r => r.abort());
  await boot.goto(BASE + '#mockbench'); await boot.waitForTimeout(500);
  await boot.evaluate(() => {
    const db = demoSeed();
    localStorage.setItem('vpex_mockbench', '1'); localStorage.setItem('__mockfs', JSON.stringify(db));
    localStorage.setItem('__mockauth', JSON.stringify({ 'demo@dovetail-f863c.firebaseapp.com': { uid: 'dAdm', pw: 'test' }, 'sam@dovetail-f863c.firebaseapp.com': { uid: 'dR2', pw: 'test' }, 'mia@dovetail-f863c.firebaseapp.com': { uid: 'dR3', pw: 'test' } }));
  });
  await boot.close();
  const open = async (uid, email, w, sch) => {
    const p = await ctx.newPage(); await p.setViewportSize({ width: w || 390, height: 844 }); if (sch) await p.emulateMedia({ colorScheme: sch });
    p.on('pageerror', e => errs.push(uid + ': ' + e.message));
    await p.route(/gstatic\.com\/firebasejs|fonts\./, r => r.abort());
    await p.addInitScript(([u, e]) => { try { sessionStorage.setItem('__mocksess', JSON.stringify({ uid: u, email: e })); } catch (x) {}
      window.__toasts = []; new MutationObserver(() => { const t = document.querySelector('.toast'); if (t && t.textContent && window.__toasts[window.__toasts.length - 1] !== t.textContent) window.__toasts.push(t.textContent); }).observe(document, { subtree: true, childList: true, characterData: true });
      window.addEventListener('click', ev => { const a = ev.target.closest && ev.target.closest('a[href^="tel:"]'); if (a) ev.preventDefault(); }); }, [uid, email]);
    await p.goto(BASE); await p.waitForTimeout(2800);
    return p;
  };
  const sam = await open('dR2', 'sam@dovetail-f863c.firebaseapp.com');
  const mia = await open('dR3', 'mia@dovetail-f863c.firebaseapp.com', 390, 'dark');
  const tab = (p, v) => p.evaluate(v => document.querySelector('#viewTabs [data-view="' + v + '"]').click(), v).then(() => p.waitForTimeout(400));
  const groups = p => p.evaluate(() => { const b = document.querySelector('.ho-groups'); return b ? { head: b.querySelector('.ho-g-head').textContent, rows: [...b.querySelectorAll('.ho-g-row')].map(r => ({ uid: r.querySelector('[data-ho-run]').getAttribute('data-ho-run'), who: r.querySelector('.ho-g-who b').textContent, sub: r.querySelector('.ho-g-who span').textContent, call: r.querySelector('.ho-g-call').textContent.trim() })) } : null; });

  await tab(sam, 'tasks');
  const g0 = await groups(sam);
  check('closer: "From your setters"', g0 && g0.head === 'From your setters', g0);
  check('closer: Jordan\'s and Mia\'s leads, each with a Call button', g0 && g0.rows.length === 2 && g0.rows.every(r => /^Call (Jordan|Mia)’s \d+$/.test(r.call)), g0);
  const jr = g0 && g0.rows.filter(r => /Jordan/.test(r.who))[0], jn = jr ? +jr.call.match(/\d+$/)[0] : 0;
  await tab(sam, 'dial');
  const pills = await sam.evaluate(() => [...document.querySelectorAll('[data-ho-run].need-pill')].map(b => b.textContent));
  check('closer: Dial tab has "Call Jordan\'s N" and "Call Mia\'s N"', pills.length === 2 && pills.some(x => /Call Jordan’s \d+/.test(x)) && pills.some(x => /Call Mia’s \d+/.test(x)), pills);
  await tab(mia, 'tasks');
  check('rep: no setter block', !(await groups(mia)));
  check('rep: no "Call Jordan\'s" pill', !(await mia.evaluate(() => document.querySelector('[data-ho-run]'))));

  // the run through Jordan's leads
  await sam.evaluate(() => [...document.querySelectorAll('[data-ho-run].need-pill')].find(b => /Jordan/.test(b.textContent)).click()); await sam.waitForTimeout(500);
  const seen = [];
  for (let i = 0; i < jn; i++) {
    const s = await sam.evaluate(() => ({ tag: (document.querySelector('.queue-tag') || {}).textContent, name: (document.querySelector('#mainArea .lead-name') || {}).textContent, move: document.body.innerText.match(/From Jordan[^\n]*/) ? document.body.innerText.match(/From Jordan[^\n]*/)[0] : '' }));
    check('run ' + (i + 1) + ': queue tag "Jordan\'s leads · N left"', s.tag === 'Jordan’s leads · ' + (jn - i) + ' left', s);
    check('run ' + (i + 1) + ': next move names Jordan and the note', /^From Jordan: “Wants the details walked through”/.test(s.move), s);
    check('run ' + (i + 1) + ': a new lead each time', s.name && seen.indexOf(s.name) < 0, { s, seen }); seen.push(s.name);
    await sam.evaluate(() => document.getElementById('callBtn').click()); await sam.waitForTimeout(300);
    await sam.evaluate(() => { const b = document.querySelector('[data-outcome="voicemail"]'); b && b.click(); }); await sam.waitForTimeout(600);
    await sam.evaluate(() => { const c = document.querySelector('.modal-overlay.show [data-fu-skip], .modal-overlay.show #fuSkip'); if (c) c.click(); }); await sam.waitForTimeout(200);
  }
  const toasts = await sam.evaluate(() => window.__toasts.join(' | '));
  check('run: ends with "all of Jordan\'s leads done"', /all of Jordan’s leads done/.test(toasts), toasts);
  check('run: Sam is back off the run', !(await sam.evaluate(() => /Jordan’s leads ·/.test((document.querySelector('.queue-tag') || {}).textContent || ''))));

  // a new handoff from Mia lands in Sam's "Mia's leads"
  await tab(sam, 'tasks');
  const before = ((await groups(sam)).rows.filter(r => /Mia/.test(r.who))[0] || { call: 'Call Mia’s 0' }).call;
  await tab(mia, 'dial');
  const lid = await mia.evaluate(() => document.querySelector('#mainArea .lead-name') && document.querySelector('#mainArea [data-open-lead]').getAttribute('data-open-lead'));
  await mia.evaluate(id => { const b = document.createElement('button'); b.setAttribute('data-handoff', id); document.body.appendChild(b); b.click(); b.remove(); }, lid); await mia.waitForTimeout(400);
  await mia.evaluate(() => document.getElementById('hoGo').click()); await mia.waitForTimeout(2500);
  await sam.evaluate(() => { const x = document.getElementById('hoAlertLater'); x && x.click(); }); await tab(sam, 'tasks');
  const after = ((await groups(sam)).rows.filter(r => /Mia/.test(r.who))[0] || {});
  check('a new handoff from Mia shows up in Sam\'s "Mia\'s leads" (one more, marked new)', +(after.call || '').match(/\d+$/) === +before.match(/\d+$/) + 1 && /1 new/.test(after.sub), { before, after });
  const sw = await sam.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  check('closer Tasks: no sideways scroll', sw[0] <= sw[1], sw);
  check('team: no page errors', !errs.length, errs);
  await br.close();
  console.log('handoff_groups: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
