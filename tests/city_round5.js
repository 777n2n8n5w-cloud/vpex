// VPEX regression check (city_round5): the golden hour and the call plan, the churn radar, the Academy, future mode, the
// investor update kit, and asking the city. Run like tests/smoke.js.
// On city_round3's fictional office (Thursday Nov 5, 2:20 PM in New York), plus 420 calls over three weeks to leads in
// Texas, New York and California, where Texas picks up at 10 AM their time far more than anywhere else at any hour, a
// callback promised for tomorrow, two offices whose dialing fell off, and a new rep who hasn't dialed. Checks: the golden
// hour is found from the calls (and only with enough of them; a thin hour isn't golden), the plan puts Central leads in
// their golden hour with callbacks first and stays inside each state's calling hours, the plan goes to the server for the
// reps' notifications, the churn radar flags the right offices with a check-in each, the Academy flags the stalled rep,
// future mode projects and labels it, Friday's update kit drafts one note per committed investor for approval (once),
// asking the city answers from the data and says so when it can't; no page errors.
const fs = require('fs');
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const src = fs.readFileSync(__dirname + '/city_round3.js', 'utf8');
const R = {}; new Function('module', 'require', '__dirname', src.slice(0, src.indexOf('\n(async () => {')).replace(/^const \{ chromium \}.*$/m, '') + '\nmodule.openCity = openCity; module.N = N; module.seed = seed;')(R, require, __dirname);
const N = R.N, DAY = 864e5;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

(async () => {
  const br = await chromium.launch();
  for (const c of [{ w: 390, h: 844, n: 'phone' }, { w: 1280, h: 860, n: 'desktop' }]) {
    const tag = ' (' + c.n + ')';
    const { ctx, page, errs, ev } = await R.openCity(br, c, {});
    // offices: last week's call counts (Quiet Co went silent, Acme halved)
    await ev(([a, b]) => { const fsx = JSON.parse(localStorage.getItem('__mockfs')); fsx['offices/quietco/callDays/n_' + a] = { c: 140 }; fsx['offices/acme/callDays/n_' + b] = { c: 300 }; localStorage.setItem('__mockfs', JSON.stringify(fsx)); }, [iso(N - 9 * DAY), iso(N - 10 * DAY)]);
    // the calls: leads in TX, NY and CA; TX answers at 10 AM local, everyone else rarely
    await ev(([N]) => {
      const L = window.__ag.leads(), mem = window.__ag.members(), reps = Object.keys(mem).filter(u => mem[u].role === 'rep');
      const zones = [['TX', 'America/Chicago'], ['NY', 'America/New_York'], ['CA', 'America/Los_Angeles']];
      for (let i = 0; i < 150; i++) { const z = zones[i % 3]; L.push({ id: 'gz' + i, name: 'Lead ' + i, phone: '(512) 555-' + String(1000 + i), notes: 'Somewhere ' + z[0] + ' 75001', st: z[0], status: i < 90 ? 'done' : 'new' }); }
      const calls = []; let k = 0;
      const at = (iana, daysAgo, h) => { const d = new Date(N - daysAgo * 86400000); const p = new Intl.DateTimeFormat('en-US', { timeZone: iana, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).reduce((o, x) => (o[x.type] = x.value, o), {}); const g = Date.UTC(+p.year, +p.month - 1, +p.day, h, 15); const q = new Intl.DateTimeFormat('en-US', { timeZone: iana, hourCycle: 'h23', hour: '2-digit' }).format(new Date(g)); return g - (Number(q) - h) * 3600000; };
      for (let i = 0; i < 420; i++) {
        const lead = 'gz' + (i % 90), z = zones[(i % 90) % 3], h = z[0] === 'TX' && i % 2 ? 10 : 9 + (i % 9), day = 1 + (i % 20);
        const good = z[0] === 'TX' && h === 10 ? i % 4 !== 0 : i % 7 === 0;
        calls.push({ id: 'c' + (k++), leadId: lead, name: 'L', phone: '5125550000', outcomeKey: good ? (i % 3 ? 'interested' : 'callback') : 'noanswer', outcome: 'x', attempt: 1, timestamp: new Date(at(z[1], day, h)).toISOString(), by: { uid: reps[i % Math.max(1, reps.length - 1)] || 'r1', name: (mem[reps[i % Math.max(1, reps.length - 1)]] || {}).name || 'Rep' } });
      }
      window.__ag.pushCalls(calls);
      // a callback promised for tomorrow at 11:15 AM New York, and a brand-new rep who hasn't dialed
      const tom = new Date(N + 86400000), y = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(tom);
      window.__ag.tasks().push({ id: 'cbx', leadId: 'gz100', leadName: 'Callback Carla', type: 'Call', priority: 'High', due: y, dueAt: Date.parse(y + 'T11:15:00-05:00'), done: false });
      mem.newbie = { uid: 'newbie', name: 'Nora Newbie', role: 'rep', active: true, createdAt: N - 5 * 86400000 };
    }, [N]);
    await page.clock.runFor(4000); await page.waitForTimeout(400);

    // ---- the golden hour ----
    const G = await ev(() => window.__ag.golden());
    const g10 = G.hours.filter(x => x.h === 10)[0];
    check('golden hour: learned from your own calls' + tag, G.learned && G.n >= 400, [G.n]);
    check('…10 AM (lead\'s local time) is golden: even its low end beats your average' + tag, G.gold.indexOf(10) >= 0 && g10.lo > G.base, { g10, base: G.base });
    check('…no other hour is' + tag, G.gold.length === 1, G.gold);
    const thin = await ev(() => { const m = window.__ag.golden(); return m.hours.filter(x => x.n < 25 && x.golden).length; });
    check('…an hour with under 25 calls is never golden' + tag, thin === 0);

    // ---- the call plan ----
    const P = await ev(() => { const p = window.__ag.plan(1); return p.blocks.map(b => ({ h0: b.h0, h1: b.h1, g: b.z && b.z.g, lh: b.z && b.z.lh, gold: b.z && b.z.golden, n: b.n, cbs: b.cbs.map(x => x.leadName) })); });
    // 10 AM in the lead's own time is golden, so the plan walks it across the country: Eastern, then Central, then Pacific
    const gold = P.filter(b => b.gold).map(b => b.g + '@' + b.h0 + '/' + b.lh).join(' ');
    check('tomorrow\'s plan follows the golden hour west: Eastern at 10, Central at 11, Pacific at 1 (each 10 AM theirs)' + tag, gold === 'E@10/10 C@11/10 P@13/10', P);
    check('…the promised callback first, in its hour' + tag, P.some(b => b.cbs.indexOf('Callback Carla') >= 0 && b.h0 <= 11 && b.h1 > 11), P.filter(b => b.cbs.length));
    check('…California never before 8 AM there (11 AM your time)' + tag, P.filter(b => b.g === 'P').every(b => b.h0 >= 11), P);
    check('…every hour from 8 AM to 9 PM is covered' + tag, P[0].h0 === 8 && P[P.length - 1].h1 === 21);
    await ev(() => window.__ag.planSync()); await page.clock.runFor(500); await page.waitForTimeout(150);
    const pd = await ev(() => JSON.parse(localStorage.getItem('__mockfs'))['agents/plan/items/today']);
    check('…its golden windows go to the server for the reps\' notifications' + tag, pd && pd.windows.some(w => w.zone === 'Central' && w.lh === 10) && pd.uids.length >= 1 && pd.calls >= 400, pd && { w: pd.windows, u: pd.uids });
    await ev(() => document.querySelector('[data-ag-plan]').click()); await page.clock.runFor(1200); await page.waitForTimeout(200);
    let t = await ev(() => document.getElementById('cxcBody').innerText.replace(/\s+/g, ' '));
    check('the Call plan view: what to call now, today and tomorrow hour by hour, and how the hours were learned' + tag, /Right now/i.test(t) && /Today Your time/.test(t) && /Tomorrow Your time/.test(t) && /Callbacks first: Callback Carla at 11:15/.test(t) && /Call Central leads: it’s 10 AM there, their golden hour/.test(t) && /An hour is golden only when even the low end beats your \d+% average/.test(t), t.slice(0, 900));

    // ---- the churn radar ----
    await ev(() => window.__ag.offices());
    await page.clock.runFor(3000); await page.waitForTimeout(400);
    const C = await ev(() => window.__ag.churn().map(x => ({ n: x.o.d.name, lvl: x.lvl, c: x.o.calls, p: x.o.prev })));
    check('churn radar: the office that went silent, then the one that halved' + tag, C.length === 2 && C[0].n === 'Quiet Co Realty' && C[0].lvl === 3 && C[1].n === 'Acme Auto Sales' && C[1].lvl === 2, C);
    await ev(() => window.__ag.view('churn', '')); await page.clock.runFor(1000); await page.waitForTimeout(150);
    const links = await ev(() => [...document.querySelectorAll('#cxcBody .churn a')].map(a => a.getAttribute('href')));
    check('…each with a check-in text to its owner, sent only when you tap it' + tag, links.length === 2 && links.every(h => /^sms:\+?\d+[?&]body=Hi%20/.test(h)), links);

    // ---- the Academy ----
    const A = await ev(() => window.__ag.academy().reps.map(r => ({ n: r.m.name, stall: r.stall, age: r.age, dials: r.n })));
    check('the Academy: the new rep with no dials by day 5 is stalling, listed first' + tag, A[0] && A[0].n === 'Nora Newbie' && A[0].stall && A[0].dials === 0, A);
    check('…reps with calls show them' + tag, A.some(r => r.dials > 0));

    // ---- future mode ----
    const F = await ev(() => window.__ag.future(30));
    check('future mode: a projection of revenue, leads and offices 30 days out' + tag, F && F.days === 30 && typeof F.fresh === 'number' && typeof F.offices === 'number' && F.mrr >= 0, F);
    await ev(() => document.querySelector('[data-ag-future]').click()); await page.clock.runFor(800); await page.waitForTimeout(150);
    t = await ev(() => document.getElementById('cxcBody').innerText.replace(/\s+/g, ' '));
    check('…labeled as a projection, not a promise' + tag, /Projection Today’s pace carried forward\. Not a promise/.test(t) && /fresh leads left/.test(t), t.slice(0, 300));

    // ---- the investor update kit ----
    const k1 = await ev(() => window.__ag.kit(true)); await page.clock.runFor(500);
    const q = await ev(() => window.__ag.AG.q.filter(x => /^upd_/.test(x.id)).map(x => ({ t: x.t, body: x.act.body, to: x.act.to, st: x.status })));
    check('update kit: a note to each committed investor, waiting for your OK' + tag, k1 >= 1 && q.length === k1 && q.every(x => x.st === 'pending' && /^Hi \w+, .* here\. Hope your week was a good one\./.test(x.body) && x.to), q);
    check('…nothing a regulator would flag in it' + tag, q.every(x => !/guarant|return|profit|risk-free/i.test(x.body)));
    check('…and only once a week' + tag, (await ev(() => window.__ag.kit(true))) === 0);

    // ---- ask the city ----
    const ask = (s) => ev((s) => window.__ag.ask(s), s);
    const a1 = await ask('Who’s my best closer this month?');
    check('ask: best closer, from the calls' + tag, /: \d+ interested from \d+ calls in the last 30 days \(\d+%\)\./.test(a1.a), a1);
    const a2 = await ask('what should we call now?');
    check('ask: what to call now, from the plan' + tag, /^(Call \w+ leads|Nothing callable|Outside calling hours)/.test(a2.a), a2);
    const a3 = await ask('which offices are slipping?');
    check('ask: churn' + tag, /2 offices slipping: Quiet Co Realty \(0 vs 140 calls\), Acme Auto Sales/.test(a3.a), a3);
    const a4 = await ask('who is stalling?');
    check('ask: stalled reps' + tag, /Nora Newbie \(day 5, 0 dials\)/.test(a4.a), a4);
    const a5 = await ask('what is the meaning of life');
    check('ask: says what it can answer instead of guessing' + tag, a5.none === true && /I can answer from your own data/.test(a5.a));
    await ev(() => document.querySelector('[data-ag-ask]').click()); await page.waitForTimeout(150);
    await page.fill('#cxcAskQ', 'how many leads are left?'); await page.press('#cxcAskQ', 'Enter'); await page.waitForTimeout(200);
    check('ask: the box in the city answers, with Show me' + tag, /fresh leads/.test(await ev(() => document.getElementById('cxcAskA').innerText)) && await ev(() => !!document.querySelector('[data-ask-go]')));
    check('no page errors' + tag, errs.length === 0, errs);
    await ctx.close();
  }
  await br.close();
  console.log('city_round5: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e && e.stack); process.exit(1); });
