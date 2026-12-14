// VPEX regression check (city_round6): VPEX's messages and the firm's kept apart, the day's guide, and the alert center.
// Run like tests/smoke.js. On city_round3's fictional office, plus two VPEX messages and two firm messages waiting for approval.
// Checks: every approval says whose it is; VPEX's outbox shows only VPEX messages and the firm's only the firm's, each with its
// own building on its own side of the city (Agent HQ's pods hold neither); the Approvals list keeps them in separate, labeled
// sections. Today opens by itself the first time on a computer, lists the day in order, checks steps off as the work gets done
// and keeps manual ticks for the day. The alert center: a bell with the unread count, the count in the tab's title, a pop-up
// for each new alert on a computer (none on a phone), mark all read, the chime setting; asking "what should I do" answers from
// Today. No page errors.
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/city_round3.js', 'utf8');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const R = {}; new Function('module', 'require', '__dirname', src.slice(0, src.indexOf('\n(async () => {')).replace(/^const \{ chromium \}.*$/m, '') + '\nmodule.openCity = openCity; module.N = N;')(R, require, __dirname);
const msg = (id, agent, biz, t, ch) => ({ id, agent, kind: 'message', sev: 'info', status: 'pending', at: R.N - 3600000, t, d: 'Draft', act: { type: 'send', biz, ch: ch || 'text', to: '+15125550100', body: 'Hi Dana, quick note.' } });
(async () => {
  const br = await chromium.launch();
  for (const c of [{ w: 1280, h: 860, n: 'desktop' }, { w: 390, h: 844, n: 'phone' }]) {
    const tag = ' (' + c.n + ')';
    const { ctx, page, errs, ev } = await R.openCity(br, c, { ls: { vpex_today_on: '1' } });
    await ev(() => { window.__ag.AG.tourChecked = false; window.__city.s.born = -1e9; });
    await page.clock.runFor(1500); await page.waitForTimeout(250);
    // ---- Today, by itself, on a computer ----
    const title0 = await ev(() => document.getElementById('cxcCard').classList.contains('open') ? document.getElementById('cxcTitle').textContent : '');
    if (c.n === 'desktop') check('the Executive Brief (which links to Today) opens by itself the first time today on a computer' + tag, title0 === 'Executive Brief', title0);
    else check('…not on a phone (the short tour is there instead)' + tag, title0 !== 'Executive Brief', title0);
    // ---- the messages, two of each (on top of the one firm message the office already has waiting) ----
    const d0 = await ev(() => window.__ag.AG.q.filter(x => x.status === 'pending' && window.__ag.bizOf(x) === 'd').length);
    await ev(([a, b, c2, d]) => { const Q = window.__ag.col('queue'); [a, b, c2, d].forEach(x => Q.doc(x.id).set(x)); }, [msg('mv1', 'msg_v', 'v', 'Opener to Peak Solar'), msg('mv2', 'lg_v', 'v', 'Follow-up to Acme Insurance', 'email'), msg('md1', 'msg_d', 'd', 'Weekly update to Gus Holdings'), msg('md2', 'cl_d', 'd', 'Note to Fran Family Office')]);
    await page.clock.runFor(1500); await page.waitForTimeout(250);
    const biz = await ev(() => window.__ag.AG.q.filter(x => /^m[vd]\d$/.test(x.id)).map(x => x.id + ':' + window.__ag.bizOf(x)).sort().join(' '));
    check('every message knows whose it is' + tag, biz === 'md1:d md2:d mv1:v mv2:v', biz);
    await ev(() => window.__ag.view('outbox_v', '')); await page.clock.runFor(800); await page.waitForTimeout(150);
    let t = await ev(() => document.getElementById('cxcBody').innerText.replace(/\s+/g, ' '));
    check('the VPEX outbox shows only VPEX messages' + tag, /VPEX outbox 2/.test(t) && /Opener to Peak Solar/.test(t) && /Follow-up to Acme Insurance/.test(t) && !/Gus Holdings|Fran Family/.test(t) && await ev(() => document.getElementById('cxcTitle').textContent === 'VPEX outbox'), t.slice(0, 400));
    await ev(() => window.__ag.view('outbox_d', '')); await page.clock.runFor(800); await page.waitForTimeout(150);
    t = await ev(() => document.getElementById('cxcBody').innerText.replace(/\s+/g, ' '));
    const firmT = await ev(() => document.getElementById('cxcTitle').textContent);
    check('the firm’s outbox shows only the firm’s messages, under the firm’s name' + tag, new RegExp('outbox ' + (d0 + 2) + ' ').test(t) && /Gus Holdings/.test(t) && /Fran Family/.test(t) && !/Peak Solar|Acme Insurance/.test(t) && / outbox$/.test(firmT) && firmT !== 'VPEX outbox', [firmT, t.slice(0, 300)]);
    await ev(() => window.__ag.view('queue', 'agentshq')); await page.clock.runFor(800); await page.waitForTimeout(150);
    const secs = await ev(() => [...document.querySelectorAll('#cxcBody .ag-box')].map(s => s.className.match(/b-(\w+)/)[1] + ':' + s.querySelectorAll('.ag-q').length));
    check('Approvals keeps them in separate labeled sections, VPEX first' + tag, secs[0] === 'v:2' && secs[1] === 'd:' + (d0 + 2), secs);
    check('…each message carries its business on it' + tag, await ev(() => [...document.querySelectorAll('#cxcBody .ag-box.b-v .ag-biz')].every(e => e.textContent === 'VPEX') && [...document.querySelectorAll('#cxcBody .ag-box.b-d .ag-biz')].every(e => e.textContent !== 'VPEX')));
    const bld = await ev(() => { const B = window.__city.s.B; const g = id => B.filter(b => b.id === id)[0] || {}; return { v: g('outbox:v').dist, vt: g('outbox:v').tagline, d: g('outbox:d').dist, dt: g('outbox:d').tagline, pods: B.filter(b => /^ahq:p/.test(b.id) && /^ahq:pm[vd]/.test(b.id)).length }; });
    check('in the city: VPEX’s outbox on VPEX’s side, the firm’s on the Exchange side, Agent HQ holding neither' + tag, bld.v === 'content' && bld.d === 'agentshq' && /2 messages to approve/.test(bld.vt) && new RegExp((d0 + 2) + ' messages to approve').test(bld.dt) && bld.pods === 0, bld);
    // ---- Today ----
    let S = await ev(() => window.__ag.today().map(s => ({ id: s.id, t: s.t, n: s.n, done: s.done, g: s.grp })));
    check('Today: in order, morning first, with the two outboxes as separate steps' + tag, S[0].g === 'Morning' && S.some(s => s.id === 'out_v' && s.n === 2 && !s.done) && S.some(s => s.id === 'out_d' && s.n === d0 + 2 && !s.done) && S.some(s => s.g === 'End of day'), S);
    await ev(() => { ['mv1', 'mv2'].forEach(id => window.__ag.col('queue').doc(id).update({ status: 'denied', decidedAt: Date.now() })); });
    await page.clock.runFor(1200); await page.waitForTimeout(200);
    S = await ev(() => window.__ag.today().map(s => ({ id: s.id, done: s.done, n: s.n })));
    check('…clearing the VPEX outbox checks its step off by itself' + tag, S.filter(s => s.id === 'out_v')[0].done === true && S.filter(s => s.id === 'out_d')[0].done === false, S);
    await ev(() => window.__ag.view('today', '')); await page.clock.runFor(600); await page.waitForTimeout(150);
    await ev(() => document.querySelector('[data-today-tick="brief"]').click()); await page.waitForTimeout(150);
    check('…a manual tick sticks for the day' + tag, await ev(() => window.__ag.today().filter(s => s.id === 'brief')[0].done) && /^\d+ of \d+ done$/.test(await ev(() => document.querySelector('.today-h span').textContent)));
    // ---- alerts ----
    await ev(() => window.__ag.alertScan()); await page.waitForTimeout(100);
    const al = await ev(() => ({ n: document.getElementById('cxcBellN').textContent, hidden: document.getElementById('cxcBellN').hidden, title: document.title, toasts: document.querySelectorAll('#cxcToasts .cxc-toast').length, list: window.__ag.alerts().map(a => a.t) }));
    check('alerts: the bell counts what’s unread, and the tab title shows it' + tag, !al.hidden && +al.n >= 2 && /^\(\d+\) /.test(al.title) && al.list.some(x => x === (/ outbox$/.test(firmT) ? firmT.replace(/ outbox$/, '') : '') + ' message to approve'), al);
    await ev(() => window.__ag.alertScan());   // everything so far has been seen once; what comes next is new
    await ev(() => window.__ag.col('queue').doc('mv3').set({ id: 'mv3', agent: 'msg_v', kind: 'message', sev: 'info', status: 'pending', at: Date.now(), t: 'Opener to Bright Roofing', act: { type: 'send', biz: 'v', ch: 'text', to: '+15125550101', body: 'Hi' } }));
    await page.clock.runFor(800); await page.waitForTimeout(200);
    const tt = await ev(() => [...document.querySelectorAll('#cxcToasts .cxc-toast')].map(e => e.innerText.replace(/\s+/g, ' ')));
    if (c.n === 'desktop') check('…on a computer, a new VPEX message pops up as soon as it arrives, labeled VPEX' + tag, tt.some(x => /^VPEX VPEX message to approve Opener to Bright Roofing/.test(x)), tt);
    else check('…a phone gets no pop-ups (the bell and the phone’s own notifications do it)' + tag, tt.length === 0, tt);
    await ev(() => document.getElementById('cxcBell').click()); await page.waitForTimeout(150);
    check('…the bell opens the list, with the chime and computer-notification settings' + tag, await ev(() => !document.getElementById('cxcAlerts').hidden && !!document.querySelector('[data-al-snd]') && !!document.querySelector('[data-al-desk]')));
    await ev(() => document.querySelector('[data-al-all]').click()); await page.waitForTimeout(150);
    check('…mark all read clears the count and the title' + tag, await ev(() => document.getElementById('cxcBellN').hidden && !/^\(\d+\)/.test(document.title)));
    await ev(() => { const x = document.querySelector('[data-al-snd]'); x.checked = true; x.dispatchEvent(new Event('change', { bubbles: true })); });
    check('…the chime setting is kept' + tag, await ev(() => localStorage.getItem('vpex_alert_sound') === '1'));
    // ---- ask ----
    const a = await ev(() => window.__ag.ask('what should I do?'));
    check('ask: "what should I do" answers with Today’s next step' + tag, /^Next: .+\(\d+ of \d+ done today\.\)$/.test(a.a), a);
    const b = await ev(() => window.__ag.ask('anything in my outbox?'));
    check('ask: the two outboxes, apart' + tag, /^VPEX outbox: \d+ to approve\. .+ outbox: \d+ to approve\.$/.test(b.a), b);
    check('no page errors' + tag, errs.length === 0, errs);
    await ctx.close();
  }
  await br.close();
  console.log('city_round6: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e && e.stack); process.exit(1); });
