// VPEX regression check (city_round7): the revenue command center. Run like tests/smoke.js.
// On city_round3's fictional office (its three deals) plus nine fictional contacts written to show each case.
// Checks: the engine sorts every contact into five tiers with a reason and a next step (signed but unfunded, docs out,
// interested with nothing booked, a stalled deal with the timing they gave, a big amount named in the notes, a funded
// investor gone quiet, and two dead ones); "401k" is not read as $401K; the money totals; the plan's 70/30 default and a
// saved split kept; the Executive Brief opens by itself on a computer and answers who first, closest, gone quiet; the
// Follow-ups tabs; Insights; the four new agents; the firm's tower with its sign; the simpler dock and the More menu;
// the new Ask answers and alerts. No page errors.
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/city_round3.js', 'utf8');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 700)); } };
const R = {}; new Function('module', 'require', '__dirname', src.slice(0, src.indexOf('\n(async () => {')).replace(/^const \{ chromium \}.*$/m, '') + '\nmodule.openCity = openCity; module.N = N;')(R, require, __dirname);
(async () => {
  const br = await chromium.launch();
  for (const c of [{ w: 1280, h: 860, n: 'desktop' }, { w: 390, h: 844, n: 'phone' }]) {
    const tag = ' (' + c.n + ')';
    const { ctx, page, errs, ev } = await R.openCity(br, c, { ls: { vpex_today_on: '1' } });
    await ev(() => { window.__ag.AG.tourChecked = false; window.__city.s.born = -1e9; });
    await page.clock.runFor(1500); await page.waitForTimeout(250);
    const title0 = await ev(() => document.getElementById('cxcCard').classList.contains('open') ? document.getElementById('cxcTitle').textContent : '');
    if (c.n === 'desktop') check('the Executive Brief opens by itself the first time today on a computer' + tag, title0 === 'Executive Brief', title0);
    // ---- nine contacts, one for each case ----
    await ev(() => {
      const D = 864e5, now = Date.now(), iso = t => new Date(t).toISOString(), L = window.__ag.leads(), calls = [];
      const lead = (id, o) => L.push(Object.assign({ id, name: id, phone: '+1512555' + String(1000 + L.length).slice(-4), notes: '', stage: 'New Lead', amount: 0, status: 'done', outcome: null, calledAt: null }, o));
      const call = (id, ago, k, notes, talk) => calls.push({ id: id + ago + k, leadId: id, name: id, outcomeKey: k, outcome: k, timestamp: iso(now - ago), notes: notes || '', talk: talk || 0, attempt: 1 });
      lead('Ann Signed', { stage: 'Committed', amount: 250000, prog: { email: now - 12 * D, docs: now - 10 * D, returned: now - 5 * D }, outcome: 'interested', calledAt: iso(now - 5 * D) }); call('Ann Signed', 5 * D, 'interested');
      lead('Bob Docs', { stage: 'Pitched', amount: 100000, prog: { docs: now - 4 * D }, outcome: 'interested', calledAt: iso(now - 4 * D) }); call('Bob Docs', 4 * D, 'interested');
      lead('Cal Warm', { notes: 'wants info sent, said 150k from his brokerage', outcome: 'interested', calledAt: iso(now - 3 * D) }); call('Cal Warm', 3 * D, 'interested', 'wants info sent, said 150k from his brokerage', 420);
      lead('Dee Stalled', { stage: 'Pitched', notes: 'call back after the holidays, checks with her accountant', outcome: 'callback', calledAt: iso(now - 20 * D) }); call('Dee Stalled', 20 * D, 'callback', 'call back after the holidays, checks with her accountant');
      lead('Eve Ghost', { outcome: 'noanswer', calledAt: iso(now - 2 * D) }); for (let i = 0; i < 9; i++) call('Eve Ghost', (2 + i) * D, 'noanswer');
      lead('Fay No', { outcome: 'notinterested', calledAt: iso(now - 6 * D) }); call('Fay No', 6 * D, 'notinterested', '', 600);
      lead('Gil Big', { stage: 'Qualified', notes: 'could do $500,000 if the deal is right', outcome: 'interested', calledAt: iso(now - 30 * D) }); call('Gil Big', 30 * D, 'interested', 'could do $500,000 if the deal is right');
      lead('Hal Funded', { stage: 'Committed', amount: 200000, prog: { docs: now - 60 * D, returned: now - 50 * D, funded: now - 40 * D }, outcome: 'interested', calledAt: iso(now - 40 * D) }); call('Hal Funded', 40 * D, 'interested');
      lead('Ivy 401k', { notes: 'has a 401k, rolled it over', outcome: 'interested', calledAt: iso(now - 2 * D) }); call('Ivy 401k', 2 * D, 'interested', 'has a 401k, rolled it over');
      window.__ag.pushCalls(calls);
    });
    const E = await ev(() => { const e = window.__ag.engine(); const o = {}; e.rows.forEach(r => { o[r.name] = { tier: r.tier, kind: r.kind, value: r.value, src: r.src, p: Math.round(r.p * 100), why: r.why, next: r.next }; }); return { o, M: e.M, by: Object.fromEntries(Object.keys(e.by).map(k => [k, e.by[k].length])) }; });
    const o = E.o;
    check('signed but not funded: act now, with the amount and a wire step' + tag, o['Ann Signed'] && o['Ann Signed'].tier === 'now' && o['Ann Signed'].kind === 'signed' && /not funded/.test(o['Ann Signed'].why[0]) && /wire/.test(o['Ann Signed'].next), o['Ann Signed']);
    check('docs out 4 days: act now' + tag, o['Bob Docs'] && o['Bob Docs'].tier === 'now' && o['Bob Docs'].kind === 'docs', o['Bob Docs']);
    check('interested, nothing booked: act now, with the amount named and the info request' + tag, o['Cal Warm'] && o['Cal Warm'].kind === 'nostep' && o['Cal Warm'].value === 150000 && o['Cal Warm'].src === 'mentioned' && o['Cal Warm'].why.includes('Asked for information') && o['Cal Warm'].why.some(w => /7 min/.test(w)), o['Cal Warm']);
    check('a stalled deal: needs attention, next step uses the timing they gave and says who they check with' + tag, o['Dee Stalled'] && o['Dee Stalled'].tier === 'attn' && /after the holidays/.test(o['Dee Stalled'].next) && o['Dee Stalled'].why.some(w => /accountant/.test(w)), o['Dee Stalled']);
    check('nine tries, never reached: dead' + tag, o['Eve Ghost'] && o['Eve Ghost'].tier === 'dead' && /never picked up/.test(o['Eve Ghost'].why[0]), o['Eve Ghost']);
    check('said not interested: dead' + tag, o['Fay No'] && o['Fay No'].tier === 'dead', o['Fay No']);
    check('a $500,000 named in the notes: high value' + tag, o['Gil Big'] && o['Gil Big'].tier === 'high' && o['Gil Big'].value === 500000, o['Gil Big']);
    check('funded 40 days ago and not touched since: high value, ask for a referral' + tag, o['Hal Funded'] && o['Hal Funded'].kind === 'funded' && o['Hal Funded'].tier === 'high' && /refer|who else/.test(o['Hal Funded'].next), o['Hal Funded']);
    check('"401k" is not read as $401K' + tag, o['Ivy 401k'] && !o['Ivy 401k'].value, o['Ivy 401k']);
    check('the office’s Committed deal is signed money too' + tag, o['Gus Holdings'] && o['Gus Holdings'].kind === 'signed', o['Gus Holdings']);
    check('money: signed includes Ann and Gus' + tag, E.M.signed >= 750000 && E.M.signedN >= 2 && E.M.docsN >= 1 && E.M.pipe > 0 && E.M.wpipe > 0, E.M);
    check('every live contact has a reason and a next step' + tag, Object.values(o).every(x => x.why.length && x.next), o);
    // ---- the plan: 70/30 ----
    const sh = await ev(() => window.__ag.planShare());
    check('the plan defaults to 70% the firm, 30% VPEX' + tag, sh === 0.3, sh);
    await ev(() => window.__ag.col('cfg').doc('plan').set({ vShare: 0.5, target: 1e7, by: '2029-12-31', at: 1 }));
    await page.clock.runFor(600); await page.waitForTimeout(100);
    check('a plan saved before the 70/30 change gets 70/30' + tag, await ev(() => window.__ag.planShare()) === 0.3);
    await ev(() => window.__ag.col('cfg').doc('plan').set({ vShare: 0.4, split: 2, target: 1e7, by: '2029-12-31', at: 1, sign: 'DTIG' }));
    await page.clock.runFor(600); await page.waitForTimeout(100);
    check('a split you save afterward is kept' + tag, await ev(() => window.__ag.planShare()) === 0.4);
    check('the sign on the firm’s tower comes from the plan' + tag, await ev(() => window.__ag.sign()) === 'DTIG');
    // ---- the Brief ----
    await ev(() => window.__ag.view('brief', '')); await page.clock.runFor(800); await page.waitForTimeout(150);
    let t = await ev(() => document.getElementById('cxcBody').innerText.replace(/\s+/g, ' '));
    check('Brief: the focus split, and the money tiles' + tag, /Focus: 60% .+ 40% VPEX/.test(t) && /Signed, not funded \$750K/i.test(t) && /Docs out/i.test(t) && /Pipeline/i.test(t), t.slice(0, 500));
    check('Brief: do these first, starting with getting signed money funded' + tag, /Do these first 1 Get \d+ signed investors funded/i.test(t), t.slice(0, 900));
    check('Brief: call first names the signed and warm contacts, with a next step each' + tag, /Call first/i.test(t) && /Ann Signed/.test(t) && /Cal Warm/.test(t), t);
    check('Brief: closest to closing and gone quiet' + tag, /Closest to closing/i.test(t) && /Gone quiet/i.test(t) && /Dee Stalled/.test(t), t);
    check('Brief: both businesses, the firm first' + tag, /Both businesses .*\d+ to act on .* VPEX ?\$/i.test(t), t.slice(-500));
    // ---- Follow-ups ----
    await ev(() => window.__ag.view('follow', '')); await page.clock.runFor(800); await page.waitForTimeout(150);
    t = await ev(() => document.getElementById('cxcBody').innerText.replace(/\s+/g, ' '));
    check('Follow-ups: five tabs with counts, act now first' + tag, /Act now \d+ High value \d+ Attention \d+ Long-term \d+ Dead \d+/.test(t) && /Ann Signed/.test(t) && /Next:/.test(t), t.slice(0, 600));
    const tabsIn = await ev(() => { const b = document.getElementById('cxcBody').getBoundingClientRect(); return [...document.querySelectorAll('[data-fu-tier]')].every(x => { const r = x.getBoundingClientRect(); return r.width > 40 && r.left >= b.left - 1 && r.right <= b.right + 1 && x.scrollWidth <= x.clientWidth + 1; }); });
    check('Follow-ups: all five tabs fit on screen, nothing to scroll sideways' + tag, tabsIn);
    await ev(() => document.querySelector('[data-fu-tier="dead"]').click()); await page.clock.runFor(400); await page.waitForTimeout(100);
    t = await ev(() => document.getElementById('cxcBody').innerText.replace(/\s+/g, ' '));
    check('Follow-ups: the dead tab lists the ones to stop dialing' + tag, /Eve Ghost/.test(t) && /Fay No/.test(t) && !/Ann Signed/.test(t), t.slice(0, 600));
    // ---- Insights ----
    await ev(() => window.__ag.view('insights', '')); await page.clock.runFor(600); await page.waitForTimeout(100);
    t = await ev(() => document.getElementById('cxcBody').innerText.replace(/\s+/g, ' '));
    check('Insights: money being missed, with a reason and an action' + tag, /Money being missed/i.test(t) && /signed but not funded/.test(t) && /→|Call each one/.test(t), t.slice(0, 600));
    // ---- agents ----
    const A = await ev(() => { const a = window.__ag.all(); return { n: Object.keys(a).length, desk: a.desk && a.desk.line, scan: a.scan && a.scan.line, ir: a.ir && a.ir.line, strat: a.strat && a.strat.line, f: a.desk && a.desk.finds.length }; });
    check('four new agents on the firm’s side, each with a line' + tag, A.n === 22 && /signed, not funded/.test(A.desk) && /contacts scored/.test(A.scan) && A.ir && A.strat && A.f >= 2, A);
    await ev(() => window.__ag.list('roster')); await page.clock.runFor(400); await page.waitForTimeout(100);
    t = await ev(() => document.getElementById('cxcBody').innerText.replace(/\s+/g, ' '));
    check('the roster has the Revenue desk' + tag, /Revenue desk Deal Desk/.test(t) && /CRM Scanner/.test(t) && /Investor Relations/.test(t) && /Strategist/.test(t), t.slice(0, 400));
    // ---- the firm's tower ----
    const tw = await ev(() => { const b = window.__city.s.B.filter(x => x.id === 'ff:tower')[0]; return b ? { sign: b.sign, h: b.h, dist: b.dist } : null; });
    check('the firm’s tower stands on the Firm Floor with its letters on top' + tag, tw && tw.sign === 'DTIG' && tw.h >= 12 && tw.dist === 'firm', tw);
    // ---- the dock and More ----
    await ev(() => window.__city.close()); await page.clock.runFor(600); await page.waitForTimeout(100);
    const dock = await ev(() => document.getElementById('cxcDock').innerText.replace(/\s+/g, ' ').trim());
    check('the dock is short: Brief, Follow-ups, Approvals, Needs you, Call plan, Ask, More' + tag, /^Brief Follow-ups \d+ (Approvals \d+ )?(Needs you \d+ )?Call plan Ask the city More$/.test(dock), dock);
    await ev(() => document.querySelector('[data-ag-more]').click()); await page.waitForTimeout(100);
    const more = await ev(() => { const m = document.getElementById('cxcMore'); return { open: !m.hidden, t: m.innerText.replace(/\s+/g, ' ') }; });
    check('More: grouped, the firm first, then VPEX, intelligence, operations, the city' + tag, more.open && /· 70%.*Firm Floor.*Investor Row.*VPEX · 30%.*Offices.*Intelligence.*Insights.*Wall Street.*Team & operations.*Headquarters.*Agents.*Mission.*The city.*Today’s checklist.*Replay today/i.test(more.t), more);
    await ev(() => document.querySelector('#cxcMore [data-cxc-go="offices"]').click()); await page.clock.runFor(1200); await page.waitForTimeout(150);
    check('a district from More opens and More closes' + tag, await ev(() => window.__city.s.open === 'offices' && document.getElementById('cxcMore').hidden));
    // ---- ask, alerts ----
    const a1 = await ev(() => window.__ag.ask('who should I call first?'));
    check('ask: who first answers from the engine' + tag, /^Call .*(Ann Signed|Gus Holdings)/.test(a1.a), a1);
    const a2 = await ev(() => window.__ag.ask("what's in my pipeline?"));
    check('ask: the pipeline' + tag, /in the pipeline, .* likely to close\. \$\d.* is signed and not funded/.test(a2.a), a2);
    const al = await ev(() => window.__ag.alerts().map(x => x.t));
    check('alerts: signed money waiting' + tag, al.some(x => /^Signed, not funded: (Ann Signed|Gus Holdings)/.test(x)), al);
    check('no page errors' + tag, errs.length === 0, errs);
    await ctx.close();
  }
  await br.close();
  console.log('city_round7: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e && e.stack); process.exit(1); });
