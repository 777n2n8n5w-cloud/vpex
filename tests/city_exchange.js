// VPEX regression check (city_exchange): Command City's Exchange side and the agents' teams. Run like tests/smoke.js.
// On agent_city's fictional office, plus Wall Street's quotes and the hourly audit built by the server's own code
// (functions/lib.js) and a morning strategy review. Checks: the Exchange side's districts across the channel, each opening its
// own view; Wall Street keeps verified data, analysis and AI forecast apart and labeled, with every quote linked; a symbol
// with no quote is named, never filled in; the Ops Center shows the audit, every department, and a live feed that updates
// when the database changes, with no refresh; every agent has its three-person team (verification counts, a next step),
// a duplicate finding is folded, an unsourced outside claim is held back, findings are handed to the departments that can
// use them; the Security Chief and Director walk both sides; no page errors on phone or desktop.
const fs = require('fs');
const { chromium } = require('playwright');
const L = require('../functions/lib.js');
const BASE = (process.env.BASE || 'http://127.0.0.1:8765/index.html');
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 500)); } };
const src = fs.readFileSync(__dirname + '/agent_city.js', 'utf8');
const A = {}; new Function('module', 'require', '__dirname', src.slice(0, src.indexOf('\n(async () => {')).replace(/^const \{ chromium \}.*$/m, '') + '\nmodule.seed = seed; module.M = M;')(A, require, __dirname);
const N = A.M.NOW, H = JSON.parse(fs.readFileSync(__dirname + '/fixtures/intel/yahoo_hist.json'));
function quotes() {
  const q = (sym, name, pct) => { const x = L.parseYahooHist(H, sym, name); x.src = 'Yahoo Finance'; x.at = N - 4 * 60000; if (pct !== undefined) { x.pct = pct; } return x; };
  const d = { at: N - 4 * 60000, why: 'market', open: true, idx: [q('^GSPC', 'S&P 500'), q('^IXIC', 'Nasdaq', 0.8), q('^VIX', 'VIX', -3)], yields: [Object.assign(q('^TNX', '10-year Treasury yield'), { last: 4.12, chg: 0.06 })],
    watch: [q('NVDA', 'Nvidia', 5.1), q('MSFT', 'Microsoft', -0.4), q('AMD', 'AMD', 1.2)], miss: ['Arm'], fb: 0 };
  d.idx[2].last = 13.4; d.n = 7; d.read = L.marketRead(d); return d;
}
function seed() {
  const db = A.seed();
  db['agents/intel/items/quotes'] = quotes();
  db['agents/audit/items/latest'] = L.auditChecks({ intel: db['agents/intel/items/latest'], quotes: db['agents/intel/items/quotes'], runs: [{ name: 'Deploy VPEX notifications', status: 'completed', conclusion: 'failure', created_at: '2027-04-01T10:00:00Z', html_url: 'https://github.com/777n2n8n5w-cloud/vpex/actions/runs/1' }], queue: [], logs: [] }, N);
  db['agents/strategy/items/latest'] = { at: N - 2 * 3600000, date: 'Friday', notes: [{ dept: 'mkt', t: 'Lead with the two new S-1s on today’s investor calls', d: 'Both are AI infrastructure names.' }],
    forecast: [{ t: 'AI chip names likely stay volatile into next week’s earnings', d: 'Nvidia moved 5% today on no single headline.', horizon: 'Next week', conf: 'Low' }] };
  // the same headline found twice: the AI Scout found it first, the Market Analyst's copy is folded
  const I = db['agents/intel/items/latest']; I.news.markets = [Object.assign({}, I.news.ai[0]), { t: 'A claim with no link', src: 'Somewhere', u: '' }];
  return db;
}

(async () => {
  const br = await chromium.launch();
  for (const c of [{ w: 390, h: 844, n: 'phone' }, { w: 1280, h: 860, n: 'desktop' }]) {
    const tag = ' (' + c.n + ')';
    const ctx = await br.newContext({ viewport: { width: c.w, height: c.h }, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/New_York' });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (/Command City frame/.test(m.text())) errs.push(m.text()); });
    await page.clock.install({ time: new Date(N) });
    await page.route(/gstatic\.com\/firebasejs|fonts\.googleapis|open-meteo/, r => r.abort());
    await page.route(/api\.github\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(A.M.GH) }));
    await page.goto(BASE + '#mockbench'); await page.waitForTimeout(500);
    await page.evaluate(([db]) => { localStorage.clear(); localStorage.setItem('vpex_mockbench', '1'); localStorage.setItem('__mockfs', JSON.stringify(db));
      localStorage.setItem('__mockauth', JSON.stringify({ 'vincent@dovetail-f863c.firebaseapp.com': { uid: 'vOwn', pw: 'testpass1' } }));
      sessionStorage.setItem('__mocksess', JSON.stringify({ uid: 'vOwn', email: 'vincent@dovetail-f863c.firebaseapp.com' })); }, [seed()]);
    await page.goto(BASE + '?go=1'); await page.waitForTimeout(3200);
    const ev = (f, a) => page.evaluate(f, a);
    await ev(() => document.getElementById('cmdBtn').click());
    await page.clock.runFor(5000); await page.waitForTimeout(400);
    const body = () => ev(() => document.getElementById('cxcBody').innerText.replace(/\s+/g, ' '));

    // ---- the map ----
    const D = await ev(() => { const s = window.__city.s; const ks = ['research', 'wall', 'ops', 'agentshq', 'firm', 'security', 'pulse', 'dispatch']; return ks.map(k => s.B.filter(b => b.dist === k).length); });
    check('the Exchange side across the channel: every district has buildings from its data' + tag, D.every(n => n > 0), D);
    const ws = await ev(() => window.__city.s.B.filter(b => b.dist === 'wall').map(b => b.name));
    check('Wall Street: the Exchange, the indexes and a tower per AI & tech name' + tag, ws.includes('The Exchange') && ws.includes('S&P 500') && ws.includes('Nvidia (NVDA)') && !ws.some(n => /Arm/.test(n)), ws);
    const homes = await ev(() => { const w = window.__ag.AG.walk; const ys = k => w[k] ? w[k].path.map(p => p[1]) : []; return { sec: Math.max(...ys('sec')), dir: Math.max(...ys('dir')), mkt: Math.min(...ys('mkt')), cl_d: Math.min(...ys('cl_d')), cl_v: Math.max(...ys('cl_v')) }; });
    check('the Security Chief and Director cross to both sides; intelligence and the firm\'s closer live on the Exchange side, VPEX\'s on VPEX\'s' + tag, homes.sec > 80 && homes.dir > 80 && homes.mkt > 50 && homes.cl_d > 50 && homes.cl_v < 46, homes);

    // ---- Wall Street ----
    await ev(() => window.__city.open('wall')); await page.clock.runFor(1500); await page.waitForTimeout(200);
    let t = await body();
    check('Wall Street opens the markets view' + tag, await ev(() => document.getElementById('cxcTitle').textContent === 'Wall Street') && /Market open · updates every 5 minutes/.test(t), t.slice(0, 200));
    check('…verified data, analysis and AI forecast, each labeled and in that order' + tag, /Verified data Quotes from Yahoo Finance.*Analysis Worked out only from the numbers above.*AI forecast From Claude’s morning strategy review\. An opinion, not verified data and not investment advice/.test(t), t.slice(0, 600));
    const links = await ev(() => [...document.querySelectorAll('#cxcBody .mk-t, #cxcBody .mk-tb a')].map(a => a.getAttribute('href')));
    check('…every quote links to its source' + tag, links.length >= 7 && links.every(u => /^https:\/\/finance\.yahoo\.com\/quote\//.test(u)), links);
    check('…a name with no quote is named, nothing filled in' + tag, /No quote right now for Arm\. Nothing is filled in for them\./.test(t));
    check('…the analysis from the numbers: breadth and movers' + tag, /2 of 3 AI & tech names are up on the day/.test(t) && /Strongest: Nvidia \+5\.10%\. Weakest: Microsoft −0\.40%\./.test(t), t);
    check('…the forecast with its horizon and confidence' + tag, /AI chip names likely stay volatile.*Next week · Low confidence/.test(t));
    check('…sparklines drawn from the closes' + tag, await ev(() => document.querySelectorAll('#cxcBody svg.mk-sp polyline').length >= 6));
    // live: a new quote doc redraws the open view by itself
    await ev(() => window.__ag.col('intel').doc('quotes').update({ open: false }));
    await page.clock.runFor(600); await page.waitForTimeout(250);
    check('…and redraws on its own when new quotes land (no refresh)' + tag, /Market closed · updates hourly/.test(await body()));

    // ---- Ops Center ----
    await ev(() => window.__city.open('ops')); await page.clock.runFor(1500); await page.waitForTimeout(200);
    t = await body();
    check('Ops Center: the self-audit, with the failed workflow linked' + tag, /Self-audit/.test(t) && /Deploy VPEX notifications failed/.test(t) && await ev(() => !!document.querySelector('#cxcBody .ops-au a[href^="https://github.com/"]')), t.slice(0, 300));
    check('…every department in the table' + tag, await ev(() => document.querySelectorAll('#cxcBody .ops-tb tr').length) === 18);
    check('…the live feed, with hand-offs between departments' + tag, /Live feed/.test(t) && /Shared with /.test(t), t.slice(0, 900));
    const before = await ev(() => document.querySelectorAll('#cxcBody .ops-feed li').length);
    await ev(() => window.__ag.col('log').doc('zz1').set({ agent: 'mkt', t: 'Nasdaq crossed its 20-day average', d: 'Verified: Yahoo Finance', at: Date.now() }));
    await page.clock.runFor(600); await page.waitForTimeout(250);
    t = await body();
    check('…a new event shows up on its own, newest first' + tag, /Nasdaq crossed its 20-day average/.test(t) && (await ev(() => document.querySelector('#cxcBody .ops-feed li b').textContent)) === 'Nasdaq crossed its 20-day average', before);
    await ev(() => document.querySelector('#cxcBody [data-ops-f="alert"]').click()); await page.waitForTimeout(150);
    t = await body();
    check('…the Alerts filter: big verified moves and requests for help' + tag, /Nvidia \+5\.10% on the day/.test(t) && !/Nasdaq crossed/.test(t), t.slice(0, 600));

    // ---- teams ----
    const all = await ev(() => { const a = window.__ag.all(); return Object.fromEntries(Object.keys(a).map(k => [k, { team: a[k].team, inbox: (a[k].inbox || []).length, finds: a[k].finds.map(f => ({ t: f.t, v: f.v, dupOf: f.dupOf })) }])); });
    check('every agent has its team: verification counts and a next step' + tag, Object.values(all).every(x => x.team && x.team.v && 'next' in x.team), Object.keys(all).filter(k => !all[k].team));
    const mf = all.mkt.finds, dup = mf.filter(f => f.v === 'dup')[0];
    check('a headline two agents found is folded into the first one\'s' + tag, dup && dup.dupOf === 'ai' && all.ai.finds.some(f => f.t === dup.t && f.v === 'ok'), mf);
    check('an outside claim with no working link is held back' + tag, mf.some(f => f.t === 'A claim with no link' && f.v === 'un'));
    check('internal findings are marked as VPEX\'s own records' + tag, all.sec.finds.length === 0 || all.sec.finds.every(f => f.v === 'own' || f.v === 'dup'));
    check('findings are handed to departments that can use them (IPO filings to the firm\'s closer)' + tag, all.cl_d.inbox > 0 && all.mkt.team.out > 0, [all.cl_d.inbox, all.mkt.team]);
    await ev(() => window.__ag.open('mkt')); await page.clock.runFor(1200); await page.waitForTimeout(150);
    t = await body();
    check('an agent\'s panel shows its team, the morning review note and badges' + tag, /Execution .*Research & Verification .*Strategy & Optimization .*Next: /.test(t) && /Morning strategy review Lead with the two new S-1s/.test(t) && /Verified/.test(t) && /Duplicate/.test(t) && /No source/.test(t), t.slice(0, 700));
    await ev(() => window.__ag.open('cl_d')); await page.clock.runFor(1200); await page.waitForTimeout(150);
    check('…and what other departments handed it' + tag, /From other departments \d+ From Market Analyst · New IPO filings to raise on investor calls/.test(await body()));

    // ---- the other districts ----
    for (const [k, title, re] of [['research', 'Research Row', /The intelligence desk.*Daily Brief.*Morning strategy review/], ['agentshq', 'Agent HQ', /Nothing an agent proposes happens until you approve it here/], ['firm', 'Firm Floor', /sales organization.*Sales Director/], ['security', 'Security', /Execution/]]) {
      await ev((x) => window.__city.open(x), k); await page.clock.runFor(1200); await page.waitForTimeout(150);
      t = await body();
      check(title + ' opens its view' + tag, await ev((x) => document.getElementById('cxcTitle').textContent === x, title) && re.test(t), t.slice(0, 300));
    }
    await ev(() => window.__city.close()); await page.clock.runFor(1500);
    if (c.n === 'desktop') { await ev(() => { window.__city.s.cam.z = 0.9; }); await page.clock.runFor(800); await page.waitForTimeout(200); }
    check('no page errors' + tag, errs.length === 0 && await ev(() => window.__city.s.err) === 0, errs);
    await ctx.close();
  }
  await br.close();
  console.log('city_exchange: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e && e.stack); process.exit(1); });
