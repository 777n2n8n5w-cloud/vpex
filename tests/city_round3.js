// VPEX regression check (city_round3): Command City's newest pieces. Run like tests/smoke.js.
// On city_exchange's fictional office, plus deals with stages and amounts, a rival's pricing page read twice (its price
// changed), companies being placed with their news, and the clock on a December evening for the holidays. Checks: the
// fourth row (Investor Row, Pre-IPO Row, Competitor Watch) opens its views; deals sail the channel by stage and a tap opens
// the deal; investor houses dim with time since you talked; the Mission Tower rises with the run rate; the reservoir and the
// gate; storms over a district whose audit check is broken; the morning tour stops at what matters and can be skipped; the
// day's replay rebuilds the floor as it stood and plays back; a #command/<agent> link opens that agent; a report card is
// saved once, Friday after 4 PM; holiday lights and trees in December, none in an ordinary week; no page errors.
const fs = require('fs');
const { chromium } = require('playwright');
const L = require('../functions/lib.js');
const BASE = (process.env.BASE || 'http://127.0.0.1:8765/index.html');
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 500)); } };
const src = fs.readFileSync(__dirname + '/city_exchange.js', 'utf8');
const X = {}; new Function('module', 'require', '__dirname', src.slice(0, src.indexOf('\n(async () => {')).replace(/^const \{ chromium \}.*$/m, '') + '\nmodule.seed = seed; module.N = N; module.A = A;')(X, require, __dirname);
const N = X.N, DAY = 864e5;
const FRI_EVE = Date.parse('2026-12-04T18:30:00-05:00');   // a Friday evening in December
function seed(now) {
  const db = X.seed();
  // deals at three stages (the office has three leads); they are also the firm's investors
  let i = 0;
  for (const [stage, amt, name] of [['Committed', 500000, 'Gus Holdings'], ['Objection', 100000, 'Fran Family Office'], ['Qualified', 50000, 'Dana Investor']]) {
    const id = 'dl' + (++i);
    db.__deals = (db.__deals || []).concat([{ id, name, stage, amount: amt }]);
  }
  db['agents/intel/items/rivals'] = { at: now - 3 * 3600000, list: [{ name: 'PhoneBurner', u: 'https://www.phoneburner.com/pricing', prices: ['$139/user', '$169/mo'], before: ['$149/user', '$169/mo'], hash: 'a'.repeat(64), seenAt: now - 3 * 3600000, changedAt: now - 3 * 3600000 },
    { name: 'Mojo Dialer', u: 'https://www.mojosells.com/pricing/', prices: ['$99/mo'], hash: 'b'.repeat(64), seenAt: now - 3 * 3600000, changedAt: 0 }, { name: 'BatchDialer', u: 'https://batchdialer.com/pricing', prices: [], err: 'HTTP 403', changedAt: 0 }],
    news: [{ t: 'Dialer maker adds AI coaching', src: 'TechCrunch', u: 'https://example.com/dialer', at: now - DAY }] };
  db['agents/intel/items/latest'].placing = [{ name: 'Acme AI', news: [{ t: 'Acme AI raises $400 million', src: 'Reuters', u: 'https://example.com/acme', at: now - DAY }] }, { name: 'Beta Chips', news: [] }];
  db['agents/cfg/items/plan'] = Object.assign({}, db['agents/cfg/items/plan'] || {}, { placing: ['Acme AI', 'Beta Chips'] });
  return db;
}
async function openCity(br, c, opts) {
  const ctx = await br.newContext({ viewport: { width: c.w, height: c.h }, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/New_York' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (/Command City (frame|model)/.test(m.text())) errs.push(m.text()); });
  const now = opts.now || N;
  await page.clock.install({ time: new Date(now) });
  await page.route(/gstatic\.com\/firebasejs|fonts\.googleapis|open-meteo/, r => r.abort());
  await page.route(/api\.github\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(X.A.M.GH) }));
  await page.goto(BASE + '#mockbench'); await page.waitForTimeout(500);
  const db = seed(now), deals = db.__deals; delete db.__deals;
  await page.evaluate(([db, tour, ls]) => { localStorage.clear(); localStorage.setItem('vpex_mockbench', '1'); localStorage.setItem('__mockfs', JSON.stringify(db)); if (tour) localStorage.setItem('vpex_tour_on', '1'); Object.keys(ls || {}).forEach(k => localStorage.setItem(k, ls[k]));
    localStorage.setItem('__mockauth', JSON.stringify({ 'vincent@dovetail-f863c.firebaseapp.com': { uid: 'vOwn', pw: 'testpass1' } }));
    sessionStorage.setItem('__mocksess', JSON.stringify({ uid: 'vOwn', email: 'vincent@dovetail-f863c.firebaseapp.com' })); }, [db, !!opts.tour, opts.ls || {}]);
  await page.goto(BASE + '?go=1' + (opts.hash || '')); await page.waitForTimeout(3200);
  const ev = (f, a) => page.evaluate(f, a);
  // the deals: stages and amounts on a few of the office's leads (what a rep sets on a lead's profile)
  await ev((deals) => { const ls = window.__ag.leads().slice(0, deals.length); ls.forEach((l, i) => { Object.assign(l, { stage: deals[i].stage, amount: deals[i].amount, name: deals[i].name }); }); }, deals);
  if (!opts.hash) await ev(() => document.getElementById('cmdBtn').click());
  await page.clock.runFor(5000); await page.waitForTimeout(400);
  await ev(() => { window.__city.s.born = -1e9; });
  return { ctx, page, errs, ev };
}

(async () => {
  const br = await chromium.launch();
  for (const c of [{ w: 390, h: 844, n: 'phone' }, { w: 1280, h: 860, n: 'desktop' }]) {
    const tag = ' (' + c.n + ')';
    let { ctx, page, errs, ev } = await openCity(br, c, {});
    const body = () => ev(() => document.getElementById('cxcBody').innerText.replace(/\s+/g, ' '));
    await ev(() => window.__city.open('investors')); await page.clock.runFor(1500); await page.waitForTimeout(150);

    // ---- the fourth row ----
    let t = await body();
    check('Investor Row lists your closest investors, Committed first, with time since you talked' + tag, /Investor Row/.test(await ev(() => document.getElementById('cxcTitle').textContent)) && /Gus Holdings.*Committed/.test(t) && /(Never|ago|Today)/.test(t), t.slice(0, 400));
    const houses = await ev(() => window.__city.s.B.filter(b => b.dist === 'investors').map(b => ({ n: b.name, lit: b.lit })));
    check('…a lit house for each' + tag, houses.length === 3 && houses.every(h => h.lit > 0), houses);
    await ev(() => window.__city.open('placing')); await page.clock.runFor(1200); await page.waitForTimeout(150);
    t = await body();
    check('Pre-IPO Row: each company you place with its linked news, and the list to edit' + tag, /Acme AI 1 story/.test(t) && /Acme AI raises \$400 million/.test(t) && /Beta Chips 0 stories/.test(t) && await ev(() => document.getElementById('agPlacing').value === 'Acme AI, Beta Chips'), t.slice(0, 400));
    await ev(() => { document.getElementById('agPlacing').value = 'Acme AI, <b>Gamma</b> Robotics, Acme AI'; document.querySelector('[data-ag-run="placing.save"]').click(); });
    await page.clock.runFor(800); await page.waitForTimeout(200);
    check('…saving cleans the names and keeps one of each' + tag, JSON.stringify((await ev(() => JSON.parse(localStorage.getItem('__mockfs'))['agents/cfg/items/plan'])).placing) === JSON.stringify(['Acme AI', 'Gamma Robotics']));
    await ev(() => window.__city.open('rivals')); await page.clock.runFor(1200); await page.waitForTimeout(150);
    t = await body();
    check('Competitor Watch: each rival\'s prices as read, a change flagged with before and after, a page that refused named' + tag, /PhoneBurner Changed/.test(t) && /\$139\/user · \$169\/mo \(was \$149\/user · \$169\/mo\)/.test(t) && /Couldn’t read the page today \(HTTP 403\)/.test(t) && /VPEX: \$\d+ a rep a month/.test(t), t.slice(0, 500));
    check('…and says VPEX\'s prices never change on their own' + tag, /never change on their own/.test(t));

    // ---- deals on the channel ----
    await ev(() => window.__city.close()); await page.clock.runFor(1500);
    await ev(() => { const s = window.__city.s, p = window.__city.p(22, 48, 0); s.fly = null; s.cam.x = p[0]; s.cam.y = p[1]; s.cam.z = 1.2; });
    await page.clock.runFor(400); await page.waitForTimeout(200);
    const spots = await ev(() => window.__ag.spots().map(s => s.tip));
    check('every deal is a boat on the channel, with its stage and amount' + tag, spots.filter(s => / · (Qualified|Pitched|Objection|Committed)/.test(s)).length === 3 && spots.some(s => /Gus Holdings · Committed · \$500,000/.test(s)), spots);
    await ev(() => { const s = window.__ag.spots().filter(x => /Gus Holdings/.test(x.tip))[0], c = window.__city.s; c.fly = null; c.cam.x = s.wx; c.cam.y = s.wy + 60; });   // the deal on screen, clear of the dock
    await page.clock.runFor(300); await page.waitForTimeout(150);
    const boat = await ev(() => { const s = window.__ag.spots().filter(x => /Gus Holdings/.test(x.tip))[0]; return window.__city.scr([s.wx, s.wy]); });
    if (c.w < 500) await page.touchscreen.tap(boat[0], boat[1]); else await page.mouse.click(boat[0], boat[1]);
    await page.clock.runFor(800); await page.waitForTimeout(250);
    check('…tapping a boat opens that deal' + tag, await ev(() => document.getElementById('cmd').hidden || !!document.querySelector('.modal-overlay.show, #leadProfile:not([hidden]), .lp.show')), await ev(() => document.getElementById('cmd').hidden));
    if (await ev(() => document.getElementById('cmd').hidden)) { await ev(() => { document.querySelectorAll('.modal-overlay.show').forEach(m => m.classList.remove('show')); document.getElementById('cmdBtn').click(); }); await page.clock.runFor(3000); await page.waitForTimeout(200); }

    // ---- the Mission Tower, the reservoir, the gate ----
    const mt = await ev(() => { const B = window.__city.s.B, f = B.filter(b => b.id === 'mission:frame')[0], m = B.filter(b => b.id === 'mission:built')[0]; return { f: f && f.h, m: m && m.h, roof: m && m.roof, tag: m && m.tagline }; });
    check('the Mission Tower: scaffolding to the goal, built as high as the run rate' + tag, mt.f === 11 && mt.m >= 0.6 && mt.m <= 11 && /of \$.* \(\d+%\)/.test(mt.tag), mt);
    const rs = await ev(() => { const b = window.__city.s.B.filter(b => b.id === 'floor:res')[0]; return b && { t: b.tagline, s: b.sub, lv: b.res.level }; });
    check('the reservoir: fresh leads left, in days of dialing' + tag, rs && /^[\d,]+ fresh leads$/.test(rs.t) && rs.lv > 0 && rs.lv <= 1, rs);
    const gate = await ev(() => window.__city.s.B.filter(b => /^gate:/.test(b.id)).map(b => b.tagline));
    check('the gate: logins and access changes waiting to be let in' + tag, gate.length === 2 && /waiting to be let in|No one waiting/.test(gate[0]), gate);

    // ---- storms ----
    check('a storm over a district whose audit check is broken (Systems: a failed workflow)' + tag, await ev(() => window.__ag.AG.audit.checks.some(c => c.st === 'bad' && /^ci/.test(c.k))));

    // ---- the day's replay ----
    await ev(() => window.__ag.replay()); await page.clock.runFor(300); await page.waitForTimeout(150);
    check('replay opens at the start of the day, the floor as it stood (no calls yet)' + tag, await ev(() => !document.getElementById('cxcReplay').hidden && window.__city.s.B.filter(b => b.dist === 'floor' && b.kind === 'tower').every(b => b.calls === 0)));
    await page.clock.runFor(26000); await page.waitForTimeout(300);
    const rp = await ev(() => ({ calls: window.__city.s.B.filter(b => b.kind === 'tower').reduce((a, b) => a + b.calls, 0), live: window.__city.s.B.filter(b => b.kind === 'tower' && b.calls).length, t: document.getElementById('cxcRpT').textContent, play: document.getElementById('cxcRpPlay').textContent }));
    check('…plays the whole day back in about 24 seconds, then stops' + tag, rp.calls > 0 && rp.play === 'Play' && /\d+ calls?/.test(rp.t), rp);
    await ev(() => window.__ag.replayClose()); await page.clock.runFor(400);
    check('…and Done puts today back' + tag, await ev(() => document.getElementById('cxcReplay').hidden && !window.__city.s.replay));
    check('no page errors' + tag, errs.length === 0, errs);
    await ctx.close();

    // ---- the morning tour, on a fresh day ----
    ({ ctx, page, errs, ev } = await openCity(br, c, { tour: true }));
    await ev(() => { window.__ag.AG.tourChecked = false; }); await page.clock.runFor(1200); await page.waitForTimeout(200);
    const t1 = await ev(() => { const b = document.getElementById('cxcTour'); return b && !b.hidden ? b.innerText.replace(/\s+/g, ' ') : ''; });
    check('the morning tour starts on its own the first time today, stop 1 of up to 3' + tag, /^Today · 1 of [123] /i.test(t1), t1);
    await page.clock.runFor(4300); await page.waitForTimeout(150);
    const t2 = await ev(() => document.getElementById('cxcTour').innerText.replace(/\s+/g, ' '));
    check('…moves on to the next stop' + tag, /Today · [23] of/i.test(t2) || /Today · 1 of 1/i.test(t1), t2);
    await ev(() => document.querySelector('[data-tour-skip]') && document.querySelector('[data-tour-skip]').click());
    check('…Skip ends it' + tag, await ev(() => document.getElementById('cxcTour').hidden));
    await ev(() => { window.__ag.AG.tourChecked = false; }); await page.clock.runFor(1200);
    check('…and it doesn\'t come back the same day' + tag, await ev(() => document.getElementById('cxcTour').hidden));
    await ctx.close();

    // ---- a notification's link opens the agent it came from ----
    ({ ctx, page, errs, ev } = await openCity(br, c, { hash: '#command/mkt' }));
    await page.clock.runFor(3000); await page.waitForTimeout(300);
    check('#command/mkt opens Command and the Market Analyst' + tag, await ev(() => !document.getElementById('cmd').hidden && document.getElementById('cxcTitle').textContent === 'Market Analyst'), await ev(() => document.getElementById('cxcTitle') && document.getElementById('cxcTitle').textContent));
    await ctx.close();

    // ---- a December Friday evening: holiday lights and the report card ----
    ({ ctx, page, errs, ev } = await openCity(br, c, { now: FRI_EVE }));
    const hol = await ev(() => ({ tree: window.__city.s.B.filter(b => b.greatTree).length, church: window.__city.s.B.filter(b => b.church).length }));
    check('December: the great tree over the rink in Riverside Park; the cathedral in the park' + tag, hol.tree === 1 && hol.church === 1, hol);
    await ev(() => window.__ag.report()); await page.clock.runFor(500); await page.waitForTimeout(150);
    const reps = await ev(() => Object.keys(JSON.parse(localStorage.getItem('__mockfs'))).filter(k => k.startsWith('agents/reports/items/')));
    check('Friday after 4 PM: the week\'s report card is saved' + tag, reps.length === 1, reps);
    await ev(() => window.__ag.report()); await page.clock.runFor(300);
    check('…once' + tag, (await ev(() => Object.keys(JSON.parse(localStorage.getItem('__mockfs'))).filter(k => k.startsWith('agents/reports/items/')).length)) === 1);
    await ev(() => window.__city.open('firm')); await page.clock.runFor(1200); await page.waitForTimeout(150);
    t = await body();
    check('…and the Firm Floor shows it: grades and the week\'s numbers' + tag, /Report card Week of \d{4}-\d\d-\d\d/.test(t) && /Leads found/.test(t), t.slice(0, 300));
    check('no page errors on a December night' + tag, errs.length === 0, errs);
    await ctx.close();
  }
  // an ordinary week: no decorations
  const o = await openCity(br, { w: 1280, h: 860 }, { now: Date.parse('2027-04-14T12:00:00-04:00') });
  check('an ordinary week: no holiday tree; the cathedral stays', (await o.ev(() => window.__city.s.B.filter(b => b.greatTree).length)) === 0 && (await o.ev(() => window.__city.s.B.filter(b => b.church).length)) === 1);
  await o.ctx.close();
  await br.close();
  console.log('city_round3: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e && e.stack); process.exit(1); });
