// VPEX regression check (handoff_alert_run): several handoffs from one setter, one tap from the alert.
// A real team on the in-page backend (demo data): Mia (rep) sends Sam (closer) two "call now" handoffs.
//  - Sam's alert ("New handoff from Mia") has "▶ Call Mia's N" (N = Mia's open handoffs, as on Tasks), 44 px tall, on screen
//    at 390 px (light) and 1280 px (dark)
//  - Tapping it starts the run through Mia's leads: "Mia's leads · N left", the newest call-now handoff first
//  - No alert pops up mid-run for another of Mia's leads, and the run carries on through them
//  - A handoff the closer calls counts as opened: its seen mark reaches Mia ("Opened by Sam"), and the "New handoff" pill drops it
//  - A lone handoff (setter with only that one open) shows no run button
// No page errors, no sideways scroll.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/handoff_alert_run.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const CLOCK = '2026-12-03T14:30:00-05:00';   // a Thursday afternoon in New York

(async () => {
  const br = await chromium.launch();
  for (const cfg of [{ w: 390, sch: 'light' }, { w: 1280, sch: 'dark' }]) {
    const tag = cfg.w + ' ' + cfg.sch;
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
      const p = await ctx.newPage(); await p.setViewportSize({ width: w, height: w < 500 ? 844 : 900 }); await p.emulateMedia({ colorScheme: sch });
      p.on('pageerror', e => errs.push(uid + ': ' + e.message));
      await p.route(/gstatic\.com\/firebasejs|fonts\./, r => r.abort());
      await p.addInitScript(([u, e]) => { try { sessionStorage.setItem('__mocksess', JSON.stringify({ uid: u, email: e })); } catch (x) {}
        window.addEventListener('click', ev => { const a = ev.target.closest && ev.target.closest('a[href^="tel:"]'); if (a) ev.preventDefault(); }); }, [uid, email]);
      await p.goto(BASE); await p.waitForTimeout(2800);
      return p;
    };
    const sam = await open('dR2', 'sam@dovetail-f863c.firebaseapp.com', cfg.w, cfg.sch);
    const mia = await open('dR3', 'mia@dovetail-f863c.firebaseapp.com', 390, 'dark');
    const tab = (p, v) => p.evaluate(v => document.querySelector('#viewTabs [data-view="' + v + '"]').click(), v).then(() => p.waitForTimeout(400));
    const miaCount = async () => { await tab(sam, 'tasks'); return sam.evaluate(() => { const r = [...document.querySelectorAll('.ho-g-row')].find(x => /Mia/.test(x.textContent)); return r ? +r.querySelector('.ho-g-call').textContent.match(/\d+$/)[0] : 0; }); };
    await sam.evaluate(() => { const x = document.getElementById('hoAlertLater'); x && x.click(); });
    const n0 = await miaCount();
    await tab(sam, 'dial');

    // Mia sends Sam two leads, "call now"
    const sent = [];
    await tab(mia, 'dial');
    for (let i = 0; i < 2; i++) {
      const lid = await mia.evaluate(() => document.querySelector('#mainArea [data-open-lead]').getAttribute('data-open-lead'));
      sent.push(lid);
      await mia.evaluate(id => { const b = document.createElement('button'); b.setAttribute('data-handoff', id); document.body.appendChild(b); b.click(); b.remove(); }, lid); await mia.waitForTimeout(400);
      await mia.evaluate(() => document.getElementById('hoGo').click()); await mia.waitForTimeout(700);
      await mia.evaluate(() => { const b = document.querySelector('.modal-overlay.show .modal-close, #featClose'); b && b.click(); }); await mia.waitForTimeout(300);
    }
    await sam.waitForTimeout(3000);
    const a = await sam.evaluate(() => {
      const box = document.getElementById('hoAlert'), run = document.getElementById('hoAlertRun');
      const r = run && run.getBoundingClientRect();
      return { show: !!(box && box.classList.contains('show')), k: box ? box.querySelector('.ho-a-k').textContent : '', run: run ? run.textContent.trim() : null, h: r ? r.height : 0, inView: r ? r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight : false };
    });
    check(tag + ': Sam gets the alert from Mia', a.show && /New handoff from Mia/.test(a.k), a);
    check(tag + ': alert has "▶ Call Mia\'s N" with N = her open handoffs', a.run === '▶ Call Mia’s ' + (n0 + 2), { a, n0 });
    check(tag + ': run button 44 px+ and on screen', a.h >= 44 && a.inView, a);
    check(tag + ': alert fits the screen', await sam.evaluate(() => { const r = document.getElementById('hoAlert').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
    if (cfg.w === 390) await sam.screenshot({ path: (process.env.OUT || '/tmp') + '/handoff_alert_run.png' }).catch(() => {});

    // one tap: the run through Mia's leads
    await sam.evaluate(() => document.getElementById('hoAlertRun').click()); await sam.waitForTimeout(500);
    const s1 = await sam.evaluate(() => ({ tag: (document.querySelector('.queue-tag') || {}).textContent, cur: window.__fuCurrent(), alert: document.getElementById('hoAlert').classList.contains('show') }));
    check(tag + ': run starts, "Mia\'s leads · N left"', s1.tag === 'Mia’s leads · ' + (n0 + 2) + ' left', s1);
    check(tag + ': a call-now handoff comes first', s1.cur && sent.indexOf(s1.cur.id) >= 0, { s1, sent });
    check(tag + ': alert closed', !s1.alert, s1);
    const firstSeen = await sam.evaluate(id => (window.__apptLeads().find(x => x.id === id) || {}).handoff, s1.cur && s1.cur.id);
    check(tag + ': the lead the run brings up counts as opened', firstSeen && firstSeen.seen === true && firstSeen.seenAt > 0, firstSeen);

    // call it, log voicemail, go on: no alert pops up for the other one of Mia's mid-run
    await sam.evaluate(() => document.getElementById('callBtn').click()); await sam.waitForTimeout(300);
    await sam.evaluate(() => document.querySelector('[data-outcome="voicemail"]').click()); await sam.waitForTimeout(600);
    await sam.evaluate(() => { const c = document.querySelector('.modal-overlay.show [data-fu-skip], .modal-overlay.show #fuSkip'); if (c) c.click(); }); await sam.waitForTimeout(3000);
    const s2 = await sam.evaluate(() => ({ tag: (document.querySelector('.queue-tag') || {}).textContent, cur: window.__fuCurrent(), alert: document.getElementById('hoAlert').classList.contains('show') }));
    check(tag + ': no alert mid-run for Mia\'s other new lead', !s2.alert, s2);
    check(tag + ': run carries on, one fewer left', s2.tag === 'Mia’s leads · ' + (n0 + 1) + ' left' && s2.cur && s2.cur.id !== s1.cur.id, s2);
    check(tag + ': the second call-now handoff is next', s2.cur && sent.indexOf(s2.cur.id) >= 0, { s2, sent });
    // Sam calls it (after the floor's pacing gap between calls): opened
    for (let i = 0; i < 40; i++) {
      await sam.evaluate(() => document.getElementById('callBtn').click()); await sam.waitForTimeout(500);
      if (await sam.evaluate(() => /Call again/.test((document.getElementById('callBtn') || {}).textContent || ''))) break;
      await sam.waitForTimeout(1000);
    }
    const both = await sam.evaluate(ids => ids.map(id => ((window.__apptLeads().find(x => x.id === id) || {}).handoff || {}).seen === true), sent);
    check(tag + ': both handoffs Sam called count as opened', both.every(Boolean), both);
    const pill = await sam.evaluate(() => [...document.querySelectorAll('.need-pill')].map(b => b.textContent).filter(t => /New handoff/.test(t)));
    check(tag + ': no "New handoff" pill for leads Sam already called', !pill.some(t => /New handoff/.test(t)), pill);
    await sam.evaluate(() => document.querySelector('[data-outcome="voicemail"]').click()); await sam.waitForTimeout(600);
    await sam.evaluate(() => { const c = document.querySelector('.modal-overlay.show [data-fu-skip], .modal-overlay.show #fuSkip'); if (c) c.click(); }); await sam.waitForTimeout(3500);
    // Mia sees it was opened
    const mseen = await mia.evaluate(ids => ids.map(id => { const h = (window.__apptLeads().find(x => x.id === id) || {}).handoff; return !!(h && h.seen); }), sent);
    check(tag + ': Mia sees both handoffs opened by Sam', mseen.every(Boolean), mseen);
    const sw = await sam.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    check(tag + ': no sideways scroll', sw[0] <= sw[1], sw);

    // a lone handoff: the admin sends Sam one lead; only one from the admin is open, so no run button
    if (cfg.w === 390) {
      const adm = await open('dAdm', 'demo@dovetail-f863c.firebaseapp.com', 390, 'light');
      const had = await sam.evaluate(() => window.__apptLeads().filter(x => x.handoff && x.handoff.from && x.handoff.from.uid === 'dAdm').length);
      await tab(adm, 'dial');
      const lid = await adm.evaluate(() => { const e = document.querySelector('#mainArea [data-open-lead]'); return e && e.getAttribute('data-open-lead'); });
      await adm.evaluate(id => { const b = document.createElement('button'); b.setAttribute('data-handoff', id); document.body.appendChild(b); b.click(); b.remove(); }, lid); await adm.waitForTimeout(400);
      const ok = await adm.evaluate(() => { const s = document.querySelector('[data-ho-uid="dR2"]'); if (s) s.click(); const g = document.getElementById('hoGo'); if (g) { g.click(); return true; } return false; }); await adm.waitForTimeout(3000);
      const lone = await sam.evaluate(() => { const b = document.getElementById('hoAlert'); return { show: !!(b && b.classList.contains('show')), k: b ? b.querySelector('.ho-a-k').textContent : '', run: !!document.getElementById('hoAlertRun') }; });
      if (ok && !had) {
        check('lone handoff: alert shows', lone.show, lone);
        check('lone handoff: no run button', !lone.run, lone);
      } else check('lone handoff: admin could send one', ok, { ok, had });
      await adm.close();
    }
    check(tag + ': no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log('handoff_alert_run: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
