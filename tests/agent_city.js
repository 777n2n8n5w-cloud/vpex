// VPEX regression check (agent_city): Command → Agent City. Run like tests/smoke.js: python3 -m http.server 8765 in the repo
// root, then NODE_PATH=<dir with playwright> node tests/agent_city.js
// On the in-page backend with command_center's fictional office, plus: a login unused for 40 days, an admin promoted since
// the Security Chief's last snapshot, a name with markup in it, and the intelligence desk's facts built by the server's own
// code from real source samples (tests/fixtures/intel). Checks: eighteen agents walk the city's streets and can be tapped;
// each panel has its status, findings with sources, what's waiting and its activity; nothing runs until approved (approve
// turns a login off / takes admin away / sends a rep's message through Message your floor / opens a setting; deny does
// nothing); the brief's talking points all link out; the key scan is clean on the real app and catches a planted key;
// the panels view lists the agents too; Needs you counts the approvals; no page errors on phone or desktop.
const fs = require('fs');
const { chromium } = require('playwright');
const L = require('../functions/lib.js');
const BASE = (process.env.BASE || 'http://127.0.0.1:8765/index.html');
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const src = fs.readFileSync(__dirname + '/command_center.js', 'utf8');
const M = {}; new Function('module', 'require', src.slice(0, src.indexOf('(async () => {')).replace(/^const \{ chromium \}.*$/m, '') + '\nmodule.seed = seed; module.GH = GH; module.NOW = NOW;')(M, require);
const F = __dirname + '/fixtures/intel/', DAY = 864e5;
function intel(now) {
  const sp = L.parseYahoo(JSON.parse(fs.readFileSync(F + 'yahoo_gspc.json')), '^GSPC', 'S&P 500');
  const mk = (sym, name, last, pct) => ({ sym, name, last, prev: 1, chg: 1, pct, at: sp.at, u: L.yahooPage(sym) });
  const d = { at: now - 3 * 3600000, date: L.nyDate(now), markets: [sp, mk('^IXIC', 'Nasdaq', 25410.22, 0.31), mk('^DJI', 'Dow', 47950.1, -0.12)],
    yields: [{ sym: '^TNX', name: '10-year Treasury yield', last: 4.12, chg: 0.06, u: L.yahooPage('^TNX') }], effr: L.parseEffr(JSON.parse(fs.readFileSync(F + 'effr.json'))),
    filings: L.parseSec(fs.readFileSync(F + 'sec_s1.xml', 'utf8')).filter(f => f.form === 'S-1').slice(0, 3), amended: 2,
    news: { ai: L.parseNews(fs.readFileSync(F + 'news_ai.xml', 'utf8'), 8), ipo: [{ t: 'Fintech files for Nasdaq IPO', src: 'Reuters', u: 'https://example.com/ipo', at: now - 3600000 }], markets: [], aiipo: [], macro: [{ t: 'Fed holds rates', src: 'AP', u: 'https://example.com/fed', at: now - 7200000 }], private: [] }, errs: [] };
  d.brief = L.intelBrief(d, now); return d;
}
function seed() {
  const db = M.seed(), N = M.NOW;
  db['members/r9'] = { username: 'pat', name: 'Pat Quinn', role: 'rep', active: true, lastSeen: N - 40 * DAY };
  db['members/a7'] = { username: 'alex', name: 'Alex <img src=x onerror="window.__xss=1">', role: 'admin', active: true, lastSeen: N - DAY };
  const m = {}; ['vOwn', 'r1', 'r2', 'r3', 'r9', 'a7'].forEach(u => { const x = db['members/' + u]; m[u] = { role: u === 'a7' ? 'rep' : x.role, active: true, name: x.name }; });
  db['agents/state/items/sec'] = { m, at: N - 2 * DAY };
  db['agents/intel/items/latest'] = intel(N);
  return db;
}
const KEY = 's' + 'k_live_' + 'Abc123'.repeat(5);   // built here so this file never holds one

(async () => {
  const br = await chromium.launch();
  for (const c of [{ w: 390, h: 844, n: 'phone' }, { w: 1280, h: 860, n: 'desktop', plant: true }]) {
    const tag = ' (' + c.n + ')';
    const ctx = await br.newContext({ viewport: { width: c.w, height: c.h }, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/New_York' });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (/Command City frame/.test(m.text())) errs.push(m.text()); });
    await page.clock.install({ time: new Date(M.NOW) });
    await page.route(/gstatic\.com\/firebasejs|fonts\.googleapis|open-meteo/, r => r.abort());
    await page.route(/api\.github\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(M.GH) }));
    let refresh = null;
    await page.route(/cloudfunctions\.net\/intelNow/, r => { refresh = r.request().headers()['authorization'] || ''; r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true,"points":4}' }); });
    if (c.plant) await page.route(/\/book\/index\.html/, r => r.fulfill({ status: 200, contentType: 'text/html', body: '<script>var stripe = "' + KEY + '";</script>' }));
    await page.goto(BASE + '#mockbench'); await page.waitForTimeout(500);
    await page.evaluate(([db]) => { localStorage.clear(); localStorage.setItem('vpex_mockbench', '1'); localStorage.setItem('__mockfs', JSON.stringify(db));
      localStorage.setItem('__mockauth', JSON.stringify({ 'vincent@dovetail-f863c.firebaseapp.com': { uid: 'vOwn', pw: 'testpass1' } }));
      sessionStorage.setItem('__mocksess', JSON.stringify({ uid: 'vOwn', email: 'vincent@dovetail-f863c.firebaseapp.com' })); }, [seed()]);
    await page.goto(BASE + '?go=1'); await page.waitForTimeout(3200);
    await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
    const ev = (f, a) => page.evaluate(f, a);
    const fs1 = () => ev(() => JSON.parse(localStorage.getItem('__mockfs') || '{}'));
    await ev(() => document.getElementById('cmdBtn').click());
    await page.clock.runFor(5000); await page.waitForTimeout(400);

    // ---- the city ----
    const wide = async () => { const cam0 = await ev(() => { const s = window.__city.s, p = window.__city.p(27, 46, 0), c = { x: s.cam.x, y: s.cam.y, z: s.cam.z }; s.fly = null; s.cam.x = p[0]; s.cam.y = p[1]; s.cam.z = 0.12; return c; }); await page.clock.runFor(200); await page.waitForTimeout(150); return cam0; };   // a phone opens on VPEX's side: step back to see both sides
    const unwide = (c0) => ev((c) => { Object.assign(window.__city.s.cam, c); }, c0);
    const cam0 = await wide();
    const pos1 = await ev(() => JSON.parse(JSON.stringify(window.__ag.AG.pos)));
    await unwide(cam0); await page.clock.runFor(200); await page.waitForTimeout(150);
    check('twenty-two agents on the streets (the Sales Director and ten sales agents among them)' + tag, Object.keys(pos1).length === 22 && ['dir', 'lg_v', 'lg_d', 'cl_v', 'cl_d'].every(k => pos1[k]), Object.keys(pos1));
    const pos1b = await ev(() => JSON.parse(JSON.stringify(window.__ag.AG.pos)));
    await page.clock.runFor(1500); await page.waitForTimeout(150);
    const pos2 = await ev(() => JSON.parse(JSON.stringify(window.__ag.AG.pos)));
    check('they walk' + tag, Object.keys(pos1b).filter(k => pos2[k] && Math.hypot(pos1b[k].x - pos2[k].x, pos1b[k].y - pos2[k].y) > 2).length >= 8);
    const dock = await ev(() => document.getElementById('cxcDock').innerText.replace(/\s+/g, ' ').trim());
    check('the dock has the Brief, Follow-ups and Approvals with how many are waiting' + tag, /^Brief Follow-ups( \d+)? Approvals \d+ /.test(dock), dock);
    let S = await ev(() => { const a = window.__ag.all(); return Object.fromEntries(Object.keys(a).map(k => [k, { st: a[k].status, line: a[k].line, f: a[k].finds.length, w: a[k].wait.length }])); });
    check('every agent has a status and a line' + tag, Object.keys(S).length === 22 && Object.values(S).every(x => x.st && x.line), S);

    // ---- Security Chief ----
    let Q = await ev(() => window.__ag.AG.q.map(x => ({ id: x.id, agent: x.agent, kind: x.kind, t: x.t, st: x.status })));
    check('security: a login unused for 40 days is proposed for turning off, not turned off' + tag, Q.some(x => x.id === 'sec_off_r9' && x.st === 'pending') && (await fs1())['members/r9'].active === true, Q);
    check('security: the new admin is an alert, and taking it back is proposed' + tag, S.sec.st === 'alert' && Q.some(x => /^sec_rep_a7_/.test(x.id) && x.st === 'pending'), [S.sec, Q]);
    check('security: one idea at a time in the queue' + tag, Q.filter(x => x.kind === 'idea' && x.st === 'pending').length === 1, Q.filter(x => x.kind === 'idea'));
    check('security: the failed health check is an alert with its log' + tag, await ev(() => window.__ag.all().sec.finds.some(f => /failed$/.test(f.t) && f.src[0].u && /github\.com/.test(f.src[0].u))));
    await page.clock.runFor(1500); await page.waitForTimeout(400);
    const scan = await ev(() => window.__ag.AG.scan);
    if (c.plant) {
      check('key scan: a planted secret key is caught' + tag, scan && scan.hits.length === 1 && scan.hits[0].k === 'Stripe secret key', scan);
      check('key scan: it is an alert, and replacing it is proposed' + tag, await ev(() => window.__ag.all().sec.finds.some(f => /Stripe secret key is visible/.test(f.t)) && window.__ag.AG.q.some(x => /^sec_key_Stripesecretkey/.test(x.id))));
    } else {
      check('key scan: the real app holds no secret keys (the scanner doesn\'t flag itself)' + tag, scan && scan.bytes > 500000 && scan.hits.length === 0, scan && scan.hits);
      check('key scan: says so, with the scanned page as its source' + tag, await ev(() => window.__ag.all().sec.finds.some(f => f.sev === 'ok' && /No secret keys/.test(f.t) && f.src[0].u)));
    }

    // tap the Security Chief on the city
    // (when it isn't walking under a district's name, which takes the tap)
    let p = null;
    for (let i = 0; i < 80 && !p; i++) { p = await ev(() => { const q = window.__ag.AG.pos.sec; return q && q.x > 30 && q.x < innerWidth - 30 && q.y > 140 && q.y < innerHeight - 140 && !(window.__city.s.hits || []).some(r => q.x >= r.x - 8 && q.x <= r.x + r.w + 8 && q.y >= r.y - 8 && q.y <= r.y + r.h + 8) ? q : null; }); if (!p) { await page.clock.runFor(700); await page.waitForTimeout(60); } }
    if (c.w < 500) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
    await page.clock.runFor(1200); await page.waitForTimeout(300);
    check('tapping an agent opens its card' + tag, await ev(() => document.getElementById('cxcCard').classList.contains('open') && document.getElementById('cxcTitle').textContent === 'Security Chief' && !!document.querySelector('#cxcBody [data-ag-panel="sec"]')));
    const panel = await ev(() => { const b = document.querySelector('#cxcBody .ag-p'); return { st: b.querySelector('.ag-st').textContent, h: [...b.querySelectorAll('h4')].map(h => h.textContent), wait: b.querySelectorAll('[data-ag-yes]').length, watch: b.querySelectorAll('.ag-w li').length, off: b.querySelectorAll('.ag-w li.off').length }; });
    check('its panel: status, waiting for you, findings, what it watches, activity' + tag, panel.st === 'Alert' && /^Waiting for you/.test(panel.h[0]) && panel.h.includes('Findings') && panel.h.includes('What I watch') && panel.h.includes('Activity') && panel.wait >= 3, panel);
    check('it says what it can\'t watch yet, and why' + tag, panel.watch === 6 && panel.off === 2);
    check('it stops walking while you read it' + tag, await (async () => { const a = await ev(() => window.__ag.AG.walk.sec.s); await page.clock.runFor(800); return a === await ev(() => window.__ag.AG.walk.sec.s); })());
    check('names with markup stay text' + tag, await ev(() => !window.__xss && !document.querySelector('#cxcBody img')));
    check('first snapshot was kept; the panel says when' + tag, /Compared with the team list you last approved/.test(await ev(() => document.querySelector('#cxcBody').innerText)));

    // deny, then approve
    const idea = Q.filter(x => x.kind === 'idea' && x.st === 'pending')[0];
    await ev(id => window.__ag.decide(id, false), idea.id); await page.waitForTimeout(400);
    let db = await fs1();
    check('deny: marked denied, nothing opened' + tag, db['agents/queue/items/' + idea.id].status === 'denied' && !(await ev(() => window.__opened.length)));
    await ev(() => window.__ag.auto()); await page.waitForTimeout(400);
    const idea2 = await ev(() => window.__ag.AG.q.filter(x => x.kind === 'idea' && x.status === 'pending')[0]);
    check('the next idea comes once you answer' + tag, idea2 && idea2.id !== idea.id, idea2);
    await ev(id => document.querySelector('[data-ag-yes="' + id + '"]') ? document.querySelector('[data-ag-yes="' + id + '"]').click() : window.__ag.decide(id, true), idea2.id); await page.waitForTimeout(500);
    db = await fs1();
    check('approve an idea: its setting opens, and it\'s done' + tag, (await ev(() => window.__opened[0] || '')).startsWith('https://') && db['agents/queue/items/' + idea2.id].status === 'done', [await ev(() => window.__opened), db['agents/queue/items/' + idea2.id]]);
    await ev(() => window.__ag.decide('sec_off_r9', true)); await page.waitForTimeout(500);
    db = await fs1();
    check('approve: Pat\'s login is turned off, and the queue says done' + tag, db['members/r9'].active === false && db['agents/queue/items/sec_off_r9'].status === 'done' && /can't sign in/.test(db['agents/queue/items/sec_off_r9'].result), db['agents/queue/items/sec_off_r9']);
    const repId = (await ev(() => window.__ag.AG.q.filter(x => /^sec_rep_a7_/.test(x.id))[0].id));
    await ev(id => window.__ag.decide(id, true), repId); await page.waitForTimeout(500);
    db = await fs1();
    check('approve: the new admin is a rep again' + tag, db['members/a7'].role === 'rep' && db['agents/queue/items/' + repId].status === 'done');
    check('every decision is in the activity log' + tag, Object.keys(db).filter(k => k.startsWith('agents/log/items/') && /^You (approved|denied): /.test(db[k].t)).length >= 4);

    // ---- Rep Outreach: drafts wait for you, approved ones go out through Message your floor ----
    const rq = await ev(() => window.__ag.AG.q.filter(x => x.agent === 'rep' && x.status === 'pending').map(x => ({ id: x.id, t: x.t, d: x.d, act: x.act })));
    check('rep outreach: drafts are waiting, none sent' + tag, rq.length >= 1 && !Object.keys(await fs1()).some(k => k.startsWith('pushFloor/')), rq);
    const sam = rq.filter(x => x.act && x.act.uid === 'r2')[0];
    check('rep outreach: Sam, idle, gets a check-in with his real numbers' + tag, sam && /Sam/.test(sam.d) && /minutes/.test(sam.d), rq);
    await ev(id => window.__ag.decide(id, true), sam.id); await page.waitForTimeout(400);
    db = await fs1();
    const pf = Object.keys(db).filter(k => k.startsWith('pushFloor/')).map(k => db[k]);
    check('approve: sent to Sam only, through Message your floor' + tag, pf.length === 1 && pf[0].to.join() === 'r2' && pf[0].body === sam.act.body && pf[0].uid === 'vOwn', pf);
    await page.clock.runFor(26000); await page.waitForTimeout(300);
    check('…and marked done when it\'s handed over' + tag, (await fs1())['agents/queue/items/' + sam.id].status === 'done');

    // ---- the intelligence desk ----
    await ev(() => window.__ag.open('brief')); await page.clock.runFor(1200); await page.waitForTimeout(300);
    const brief = await ev(() => [...document.querySelectorAll('#cxcBody .ag-brief li')].map(li => ({ t: li.querySelector('p').textContent, links: [...li.querySelectorAll('.ag-src a')].map(a => a.href) })));
    check('brief: 3 to 5 talking points' + tag, brief.length >= 3 && brief.length <= 5, brief.length);
    check('brief: every point links to its sources' + tag, brief.every(b => b.links.length && b.links.every(u => /^https:\/\//.test(u))), brief);
    check('brief: the numbers match the sources (S&P 500 7,405.98, fed funds 3.89%)' + tag, /7,405\.98/.test(brief[0].t) && /3\.89%/.test(brief[1].t), brief.map(b => b.t));
    await ev(() => document.querySelector('#cxcBody .ag-acts.top [data-ag-run]:last-child').click()); await page.waitForTimeout(400);
    check('Refresh now asks the server with your sign-in' + tag, /^Bearer /.test(refresh || ''), refresh);
    await ev(() => { window.__ag.AG.intel = null; window.__ag.AG.cache = null; }); await page.waitForTimeout(100);
    await ev(() => { window.__ag.open('brief'); [...document.querySelectorAll('#cxcBody [data-ag-run]')].filter(b => b.textContent === 'Refresh now')[0].click(); }); await page.waitForTimeout(600);
    check('after a refresh the brief shows right away, even if the live read is still reconnecting' + tag, await ev(() => !!(window.__ag.AG.intel && window.__ag.AG.intel.brief && window.__ag.AG.intel.brief.length)));
    for (const id of ['mkt', 'ai', 'fin']) {
      await ev(i => window.__ag.open(i), id); await page.waitForTimeout(250);
      const r = await ev(() => ({ f: [...document.querySelectorAll('#cxcBody .ag-f')].map(f => !!f.querySelector('.ag-src a[href^="https://"]')), stats: document.querySelectorAll('#cxcBody .ag-stats a[href^="https://"]').length }));
      check(id + ': every fact links to its source' + tag, r.f.length > 0 && r.f.every(Boolean), r);
    }
    check('market analyst: the indexes, each linked' + tag, await ev(() => { window.__ag.open('mkt'); return document.querySelectorAll('#cxcBody .ag-stats a[href*="finance.yahoo.com"]').length === 3; }));
    check('market analyst: new IPO filings from the SEC' + tag, await ev(() => /filed new S-1 or F-1 registrations/.test(document.querySelector('#cxcBody').innerText) && !!document.querySelector('#cxcBody a[href*="sec.gov"]')));

    // ---- the sales office ----
    for (const id of ['cl_d', 'fu_d', 'in_d', 'rep', 'hire']) {
      await ev(i => window.__ag.open(i), id); await page.waitForTimeout(200);
      const r = await ev(() => { const b = document.querySelector('#cxcBody .ag-p'); return { ok: !!b && !!b.querySelector('.ag-line').textContent, finds: [...b.querySelectorAll('.ag-f')].map(f => !!f.querySelector('.ag-src')) }; });
      check(id + ': panel with its findings, each with a source' + tag, r.ok && r.finds.every(Boolean), r);
    }
    check('firm follow-up agent: the late interested follow-up, with the lead as source' + tag, await ev(() => { window.__ag.open('fu_d'); return /over a day late|follow-up/.test(document.querySelector('#cxcBody .ag-line').textContent) && !!document.querySelector('#cxcBody .ag-src button'); }));
    await ev(() => window.__ag.open('rep')); await page.waitForTimeout(200);
    const drafts0 = await ev(() => window.__ag.AG.q.filter(x => x.agent === 'rep').length);
    await ev(() => [...document.querySelectorAll('#cxcBody [data-ag-run]')].filter(b => b.textContent === 'Draft a check-in')[0].click()); await page.waitForTimeout(400);
    await ev(() => [...document.querySelectorAll('#cxcBody [data-ag-run]')].filter(b => b.textContent === 'Draft a check-in')[0].click()); await page.waitForTimeout(400);
    check('rep outreach: a newer draft for the same rep replaces the older one' + tag, await ev(() => { const q = window.__ag.AG.q.filter(x => /^rep_manual_/.test(x.id)); return q.length === 2 && q.filter(x => x.status === 'pending').length === 1 && q.filter(x => x.status === 'expired').length === 1; }));
    check('rep outreach: "Draft a check-in" drafts one for your OK (not sent)' + tag, await ev(() => window.__ag.AG.q.filter(x => x.agent === 'rep').length) === drafts0 + 2 && Object.keys(await fs1()).filter(k => k.startsWith('pushFloor/')).length === 1);

    // ---- approvals list and Needs you ----
    await ev(() => document.querySelector('#cxcDock [data-ag-queue]').click()); await page.waitForTimeout(300);
    check('the approvals card lists what\'s waiting with Approve and Deny' + tag, await ev(() => document.getElementById('cxcTitle').textContent === 'Approvals' && document.querySelectorAll('#cxcBody [data-ag-yes]').length >= 1 && document.querySelectorAll('#cxcBody [data-ag-no]').length >= 1));
    check('Needs you counts the waiting proposals' + tag, await ev(() => { window.__city.close(); return true; }) && /agent proposals? waiting for your OK/.test(await ev(() => document.getElementById('cx-needs').innerText)));

    // ---- the panels view ----
    await ev(() => window.__city.set(false)); await page.waitForTimeout(400);
    check('panels view: an Agents section with all twenty-two' + tag, await ev(() => document.querySelectorAll('#cx-agents .ag-card').length === 22 && !document.getElementById('cx-agents').hidden));
    await ev(() => document.querySelector('#cx-agents [data-ag-open="cl_d"]').click()); await page.waitForTimeout(300);
    check('panels view: tapping an agent opens its panel' + tag, await ev(() => document.getElementById('featModal').classList.contains('show') && !!document.querySelector('#featModal .ag-p[data-ag-panel="cl_d"]') && /Closing/.test(document.querySelector('#featModal .ag-hero').innerText)));
    await ev(() => { window.__city.set(true); });
    check('no page errors' + tag, !errs.length, errs.slice(0, 3));
    if (c.w < 500) check('phone: nothing runs off the side' + tag, await ev(() => document.documentElement.scrollWidth <= innerWidth));
    await ctx.close();
  }
  await br.close();
  console.log('agent_city: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
