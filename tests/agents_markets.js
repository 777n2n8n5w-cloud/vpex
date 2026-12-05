// VPEX regression check (agents_markets): Wall Street's quotes and the Ops Center's hourly self-audit (functions/).
// No browser needed: node tests/agents_markets.js
// The parsers on Yahoo's chart data (3 months of daily closes) and a Stooq-shaped CSV, the market-hours clock, the analysis
// lines (only from verified numbers, each with its basis), the audit's checks, then the real scheduled functions against an
// in-memory database with the sources stubbed: when they run, the Stooq backup, a symbol nobody answers for, and the audit's log.
const fs = require('fs'), path = require('path'), Module = require('module');
const L = require('../functions/lib.js');
const F = path.join(__dirname, 'fixtures', 'intel') + '/';
let pass = 0, fail = 0;
const check = (n, ok, i) => { if (ok) pass++; else { fail++; console.log('FAIL', n, i === undefined ? '' : JSON.stringify(i).slice(0, 400)); } };
const ET = (s) => Date.parse(s + '-05:00');   // December: New York is UTC−5

// ---- the parsers ----
const H = JSON.parse(fs.readFileSync(F + 'yahoo_hist.json'));
const q = L.parseYahooHist(H, '^GSPC', 'S&P 500');
check('history: the quote and its day change, as before', q && q.last === 7405.98 && q.prev === 7401.26 && q.pct === 0.06, q);
check('history: a sparkline of the daily closes, gaps left out', q.spark.length === 62 && q.spark[q.spark.length - 1] === 7405.98 && q.spark.every(Number.isFinite), q.spark && q.spark.length);
check('history: the 20-day average', q.ma20 === 7303.49, q.ma20);
check('history: 1- and 3-month change', q.m1 === Number(((7405.98 - 7283.63) / 7283.63 * 100).toFixed(2)) && q.m3 === Number(((7405.98 - 7000) / 7000 * 100).toFixed(2)), [q.m1, q.m3]);
check('history: the range high and low include today', q.hi >= q.last && q.lo <= 7000);
check('history: junk gives nothing', L.parseYahooHist({}, 'X') === null);
const st = L.parseStooq(fs.readFileSync(F + 'stooq_nvda.csv', 'utf8'), 'NVDA', 'Nvidia');
check('Stooq: the close, the time and its own source link', st && st.last === 183.41 && st.src === 'Stooq' && st.at === Date.parse('2026-12-03T22:00:10Z') && /^https:\/\/stooq\.com\//.test(st.u), st);
check('Stooq: no prior close in it, so no day change is claimed', st.pct === undefined && st.chg === undefined);
check('Stooq: "N/D" (no data) gives nothing', L.parseStooq(fs.readFileSync(F + 'stooq_nd.csv', 'utf8'), 'XYZ') === null && L.parseStooq('', 'X') === null);
check('Stooq: indexes it carries, US stocks, and none for what it lacks', L.stooqSym('^GSPC') === '^spx' && L.stooqSym('NVDA') === 'nvda.us' && L.stooqSym('^VIX') === '' && L.stooqUrl('^TNX') === '');

// ---- the market clock ----
check('market: open at 9:30 AM New York on a weekday', L.marketOpen(ET('2026-12-04T09:30:00')) && !L.marketOpen(ET('2026-12-04T09:29:00')));
check('market: closed at 4 PM', L.marketOpen(ET('2026-12-04T15:59:00')) && !L.marketOpen(ET('2026-12-04T16:00:00')));
check('market: closed on the weekend', !L.marketOpen(ET('2026-12-05T11:00:00')) && !L.marketOpen(ET('2026-12-06T11:00:00')));
check('market: summer time is New York time too', L.marketOpen(Date.parse('2026-07-01T13:30:00Z')) && !L.marketOpen(Date.parse('2026-07-01T13:29:00Z')));

// ---- analysis: from the verified numbers only ----
const w = (n, p) => ({ sym: n, name: n, last: 100, pct: p });
const read = L.marketRead({ idx: [q, { sym: '^VIX', name: 'VIX', last: 13.4 }], yields: [Object.assign({ sym: '^TNX', name: '10-year', last: 4.12 }, { spark: Array(30).fill(4.0).concat([4.12]) })], watch: [w('NVDA', 2.5), w('AMD', -1.25), w('MSFT', 0.4)] });
const k = (x) => read.filter(r => r.k === x)[0] || {};
check('analysis: breadth counted', k('breadth').t === '2 of 3 AI & tech names are up on the day', k('breadth'));
check('analysis: strongest and weakest named with their moves', k('movers').t === 'Strongest: NVDA +2.50%. Weakest: AMD −1.25%.', k('movers'));
check('analysis: the trend against the 20-day average', /^S&P 500 is 1\.4% above its 20-day average, \+1\.68% over a month$/.test(k('trend').t), k('trend'));
check('analysis: VIX read by the rule of thumb, which is stated', /calm market/.test(k('vix').t) && /Below 15 calm/.test(k('vix').basis));
check('analysis: the 10-year\'s month in basis points', k('rates').t === '10-year yield 4.12%, up 12 basis points over a month', k('rates'));
check('analysis: every line says how it was worked out', read.every(r => r.basis && r.t));
check('analysis: nothing in, nothing said', L.marketRead({}).length === 0);
check('analysis: never a forecast', !read.some(r => /will|expect|forecast|likely/i.test(r.t)));

// ---- the audit ----
const NOW = ET('2026-12-04T11:11:00');
const good = L.auditChecks({ intel: { at: NOW - 5 * 36e5, errs: [] }, quotes: { at: NOW - 4 * 60000, n: 20, miss: [] }, runs: [{ name: 'VPEX app tests', status: 'completed', conclusion: 'success', created_at: '2026-12-04T10:00:00Z' }, { name: 'VPEX app tests', status: 'completed', conclusion: 'failure', created_at: '2026-12-03T10:00:00Z' }], queue: [], logs: [] }, NOW);
check('audit: all healthy (an old failure that has since passed doesn\'t count)', good.st === 'ok' && good.bad === 0 && good.warn === 0, good.checks.filter(c => c.st !== 'ok'));
const bad = L.auditChecks({ intel: { at: NOW - 40 * 36e5, errs: ['SEC S-1'] }, quotes: { at: NOW - 45 * 60000, n: 18, miss: ['Arm', 'TSMC'] }, runs: [{ name: 'Deploy VPEX notifications', status: 'completed', conclusion: 'failure', created_at: '2026-12-04T10:00:00Z', html_url: 'https://github.com/x/runs/1' }, { name: 'VPEX Instagram', status: 'completed', conclusion: 'cancelled', created_at: '2026-12-04T10:00:00Z' }],
  queue: [{ status: 'pending', at: NOW - 3 * 864e5 }, { status: 'pending', at: NOW - 36e5 }], logs: [{ err: 1, at: NOW - 36e5, t: 'Couldn\'t read prospects' }], strategy: { at: NOW - 3 * 864e5 } }, NOW);
const c = (k2) => bad.checks.filter(x => x.k === k2)[0] || {};
check('audit: a stale brief is broken', c('intel').st === 'bad' && /40 hours old/.test(c('intel').t), c('intel'));
check('audit: the sources that didn\'t answer are named', c('sources').st === 'warn' && /SEC S-1/.test(c('sources').d));
check('audit: quotes 45 minutes old while the market is open are broken', c('quotes').st === 'bad' && /45 minutes/.test(c('quotes').t), c('quotes'));
check('audit: the same age off-hours is fine', L.auditChecks({ quotes: { at: ET('2026-12-05T11:00:00') - 45 * 60000, n: 20 } }, ET('2026-12-05T11:00:00')).checks.filter(x => x.k === 'quotes')[0].st === 'ok');
check('audit: symbols with no quote are named', c('symbols').st === 'warn' && c('symbols').d === 'Arm, TSMC');
check('audit: a failed workflow on main, with its link; a cancelled one is not a failure', c('ci:Deploy VPEX notifications').st === 'bad' && c('ci:Deploy VPEX notifications').u === 'https://github.com/x/runs/1' && !bad.checks.some(x => /Instagram/.test(x.t)));
check('audit: an approval stuck over 2 days is a bottleneck', c('approvals').st === 'warn' && /^1 approval waiting over 2 days$/.test(c('approvals').t), c('approvals'));
check('audit: agent errors in the last day are counted', c('agents').st === 'warn' && /Couldn't read prospects/.test(c('agents').d));
check('audit: a stale strategy review is flagged', c('strategy').st === 'warn');
check('audit: overall broken', bad.st === 'bad' && bad.bad === 3, [bad.bad, bad.warn]);
check('audit: GitHub not answering is said, not a failure', L.auditChecks({ runsErr: 'GitHub\'s rate limit; next hour' }, NOW).checks.filter(x => x.k === 'ci')[0].st === 'info');


// ---- deep links, Competitor Watch, Pre-IPO Row ----
check('a notification opens the agent it came from', /#command\/mkt$/.test(L.agentMessage({ agent: 'mkt', t: 'x' }, 'a').link) && /#command\/ops$/.test(L.agentMessage({ agent: 'audit', t: 'x' }, 'a').link) && /#command\/$/.test(L.agentMessage({ agent: 'nobody' }, 'a').link));
check('the brief opens the Daily Brief', /#command\/brief$/.test(L.briefMessage({ brief: [], date: '2026-12-04' }).link));
const RP = L.rivalPrices(L.pageText(fs.readFileSync(F + 'rival_pricing.html', 'utf8')));
check('rival pricing: the dollar amounts on the page, not the ones in its code', RP.join() === '$149/user,$169/mo,$199/user,$3.99', RP);
check('rival pricing: a page with no prices gives none', L.rivalPrices(L.pageText('<p>Contact sales</p>')).length === 0);
check('placing: names cleaned, no repeats, at most 8', JSON.stringify(L.placingList({ placing: ['SambaNova', 'SambaNova', '<b>x</b>', 'A'].concat(Array(10).fill(0).map((_, i) => 'Co ' + i)) })) === JSON.stringify(['SambaNova', 'Co 0', 'Co 1', 'Co 2', 'Co 3', 'Co 4', 'Co 5', 'Co 6']) && L.placingList({}).length === 0, L.placingList({ placing: ['SambaNova', 'SambaNova', '<b>x</b>', 'A'] }));


// ---- the golden hour's notification ----
const gw = { id: '1', at: 1000, zone: 'Central', lh: 10, rate: 34.2, n: 58 };
const gm = L.goldenMessage(gw, 21.4, 412);
check('golden: says which leads, the local hour, the rate against the average, and the calls behind it', gm.title === 'Golden hour: call Central leads now' && gm.body === "It's 10 AM there. 34.2% pick up at that hour vs 21.4% on average (from 412 of your calls). 58 leads ready." && gm.tag === 'vpex-golden', gm);
check('golden: due within the quarter hour it starts, once', L.goldenDue({ windows: [gw] }, 1000 - 4 * 60000).length === 1 && L.goldenDue({ windows: [gw] }, 1000 - 6 * 60000).length === 0 && L.goldenDue({ windows: [gw] }, 1000 + 11 * 60000).length === 0 && L.goldenDue({ windows: [gw], sent: { 1: 5 } }, 1000).length === 0);

// ---- the real scheduled functions ----
(async () => {
  const store = {}, pushed = [];
  const clone = o => JSON.parse(JSON.stringify(o));
  function snap(p) { const x = store[p]; return { exists: !!x, id: p.split('/').pop(), data: () => x && clone(x), get: k2 => x && x[k2] }; }
  function docRef(p) { return { path: p, get: async () => snap(p), set: async (v) => { store[p] = clone(v); }, update: async (v) => { Object.assign(store[p], clone(v)); } }; }
  const qq = (cn, f) => ({ where: (k2, op, v) => qq(cn, f.concat([[k2, op, v]])), limit: () => qq(cn, f), orderBy: () => qq(cn, f), select: () => qq(cn, f),
    get: async () => { const docs = Object.keys(store).filter(k2 => k2.startsWith(cn + '/') && k2.split('/').length === cn.split('/').length + 1).filter(k2 => f.every(([fk, op, v]) => op === '==' ? store[k2][fk] === v : op === '>' ? store[k2][fk] > v : true)); return { docs: docs.map(k2 => snap(k2)), size: docs.length, empty: !docs.length }; } });
  const col = cn => Object.assign(qq(cn, []), { doc: id => docRef(cn + '/' + id), add: async v => { store[cn + '/' + Math.random().toString(36).slice(2)] = clone(v); } });
  const db = { doc: docRef, collection: col };
  const admin = { initializeApp() {}, firestore: Object.assign(() => db, { FieldValue: { increment: n => n }, FieldPath: function () {} }), auth: () => ({}), messaging: () => ({ sendEach: async (b) => { pushed.push(...b); return { responses: b.map(() => ({ success: true })) }; } }) };
  const reg = () => (o, h) => typeof o === 'function' ? o : h;

  const stub = { onRequest: reg(), onSchedule: reg(), onDocumentWritten: reg(), onDocumentCreated: reg(), setGlobalOptions() {} };
  const logger = { info() {}, warn() {}, error: (...a) => console.log('server error log', ...a) };
  const orig = Module._load;
  Module._load = function (req) { if (req === 'firebase-admin') return admin; if (req === 'firebase-functions/logger') return logger; if (/^firebase-functions/.test(req)) return stub; return orig.apply(this, arguments); };
  let calls = [], yahooDown = new Set(), gh = 'ok';
  global.fetch = async (url) => {
    calls.push(url);
    const ok = (body) => ({ ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) });
    if (url.includes('yahoo.com')) { const sym = decodeURIComponent(url.split('/chart/')[1].split('?')[0]); if (yahooDown.has(sym)) return { ok: false, status: 429, text: async () => '' };
      const j = JSON.parse(fs.readFileSync(F + 'yahoo_hist.json')); j.chart.result[0].meta.symbol = sym; return ok(JSON.stringify(j)); }
    if (url.includes('stooq.com')) return ok(url.includes('nvda') ? fs.readFileSync(F + 'stooq_nvda.csv', 'utf8') : fs.readFileSync(F + 'stooq_nd.csv', 'utf8'));
    if (url.includes('api.github.com')) return gh === 'ok' ? ok(JSON.stringify({ workflow_runs: [{ name: 'VPEX app tests', status: 'completed', conclusion: 'success', created_at: '2026-12-04T15:00:00Z', html_url: 'https://github.com/r/1' }] })) : { ok: false, status: 403, text: async () => '', json: async () => ({}) };
    throw new Error('unexpected ' + url);
  };
  const realNow = Date.now; let now = ET('2026-12-04T10:05:00'); Date.now = () => now;
  const X = require('../functions/index.js');
  Module._load = orig;
  check('the jobs are exported', typeof X.quotesMarket === 'function' && typeof X.quotesHourly === 'function' && typeof X.auditHourly === 'function');
  await X.quotesMarket();
  const Q = store['agents/intel/items/quotes'];
  check('in market hours: every index, yield and watchlist name saved', Q && Q.idx.length === 5 && Q.yields.length === 3 && Q.watch.length === 12 && Q.n === 20 && Q.open === true && Q.miss.length === 0, Q && [Q.n, Q.miss]);
  check('…each from Yahoo with its link, time and sparkline', Q.watch.every(x => x.src === 'Yahoo Finance' && /^https:\/\/finance\.yahoo\.com\//.test(x.u) && x.at > 0 && x.spark.length > 20));
  check('…with the analysis lines', Q.read.length >= 4 && Q.read.every(r => r.basis));
  calls = [];
  await X.quotesHourly();
  check('the hourly job leaves market hours to the 5-minute one', calls.length === 0);
  now = ET('2026-12-04T09:10:00'); await X.quotesMarket();
  check('the 5-minute job doesn\'t run before the open', calls.length === 0);
  now = ET('2026-12-04T16:05:00'); await X.quotesMarket();
  check('…and gets the closing prices just after 4', calls.length === 20 && store['agents/intel/items/quotes'].open === false);
  now = ET('2026-12-04T16:20:00'); calls = []; await X.quotesMarket();
  check('…then stops', calls.length === 0);
  now = ET('2026-12-05T13:03:00'); await X.quotesHourly();
  check('on the weekend the hourly job runs', calls.length === 20 && store['agents/intel/items/quotes'].why === 'hourly');
  yahooDown = new Set(['NVDA', 'ARM']); calls = [];
  await X.quotesHourly();
  const Q2 = store['agents/intel/items/quotes'], nv = Q2.watch.filter(x => x.sym === 'NVDA')[0];
  check('Yahoo not answering for a name: Stooq\'s quote stands in, labeled', nv && nv.src === 'Stooq' && nv.last === 183.41 && Q2.fb === 1, nv);
  check('…and a name nobody answers for is named, not guessed', Q2.miss.join() === 'Arm' && !Q2.watch.some(x => x.sym === 'ARM'), Q2.miss);
  // the audit
  now = ET('2026-12-05T13:11:00');
  store['agents/intel/items/latest'] = { at: now - 2 * 36e5, errs: [] };
  await X.auditHourly();
  const A = store['agents/audit/items/latest'];
  const logs = () => Object.keys(store).filter(k2 => k2.startsWith('agents/log/items/') && store[k2].agent === 'audit');
  check('the audit saves its checks', A && Array.isArray(A.checks) && A.checks.length >= 4 && A.st === 'warn', A && A.checks.filter(x => x.st !== 'ok'));
  check('…logs the first state once', logs().length === 1 && /slipping/.test(store[logs()[0]].t), logs().map(k2 => store[k2].t));
  await X.auditHourly();
  check('…and not again while nothing changes', logs().length === 1);
  yahooDown = new Set(); await X.quotesHourly(); await X.auditHourly();
  check('…logs again when it all checks out', logs().length === 2 && store['agents/audit/items/latest'].st === 'ok', store['agents/audit/items/latest'].checks.filter(x => x.st !== 'ok'));
  gh = 'limit'; await X.auditHourly();
  check('GitHub\'s rate limit is said plainly and isn\'t a failure', store['agents/audit/items/latest'].checks.some(x => x.k === 'ci' && x.st === 'info') && store['agents/audit/items/latest'].st === 'ok');
  // Competitor Watch, through the morning run's own function
  let rivalHtml = fs.readFileSync(F + 'rival_pricing.html', 'utf8');
  const f0 = global.fetch; global.fetch = async (url) => { if (/phoneburner|mojosells|batchdialer/.test(url)) { if (/batchdialer/.test(url)) return { ok: false, status: 403, text: async () => '' }; return { ok: true, status: 200, text: async () => rivalHtml }; } if (url.includes('news.google.com')) return { ok: true, status: 200, text: async () => fs.readFileSync(F + 'news_ai.xml', 'utf8') }; return f0(url); };
  const rv = () => store['agents/intel/items/rivals'], rlogs = () => Object.keys(store).filter(k => k.startsWith('agents/log/items/') && /changed its prices/.test(store[k].t));
  await X._rivalsRun();
  check('rivals: each pricing page read, prices and a fingerprint saved', rv().list.length === 3 && rv().list[0].prices.join() === '$149/user,$169/mo,$199/user,$3.99' && rv().list[0].hash.length === 64 && rv().news.length === 8, rv());
  check('rivals: a page that refuses is named, not guessed', rv().list[2].err === 'HTTP 403' && rv().list[2].prices.length === 0);
  check('rivals: nothing logged the first time', rlogs().length === 0);
  await X._rivalsRun();
  check('rivals: the same prices again: no change', rlogs().length === 0 && !rv().list[0].changedAt);
  rivalHtml = rivalHtml.replace('$149', '$139');
  await X._rivalsRun();
  check('rivals: a price change is caught that day, with before and after', rlogs().length === 2 && rv().list[0].changedAt > 0 && rv().list[0].before[0] === '$149/user' && rv().list[0].prices[0] === '$139/user' && /Was \$149\/user/.test(store[rlogs()[0]].d), rlogs().map(k => store[k]));
  global.fetch = f0;
  // the golden hour goes out to each rep, once
  now = ET('2026-12-07T10:00:00');
  store['pushTokens/t1'] = { uid: 'r1', token: 'tok1' }; store['pushTokens/t2'] = { uid: 'r2', token: 'tok2' };
  store['agents/plan/items/today'] = { at: now - 36e5, base: 21.4, calls: 412, uids: ['r1', 'r2'], windows: [{ id: String(now + 60000), at: now + 60000, end: now + 36e5, zone: 'Central', lh: 10, rate: 34.2, n: 58 }, { id: 'later', at: now + 3 * 36e5, zone: 'Pacific', lh: 10, rate: 30, n: 20 }] };
  pushed.length = 0; await X.goldenAlerts();
  check('golden: a window starting now notifies every rep', pushed.length === 2 && pushed.every(m => /Golden hour: call Central leads now/.test(JSON.stringify(m))), pushed.map(m => JSON.stringify(m).slice(0, 120)));
  pushed.length = 0; await X.goldenAlerts();
  check('golden: only once', pushed.length === 0 && store['agents/plan/items/today'].sent[String(now + 60000)] === now);
  Date.now = realNow;
  console.log('agents_markets: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e && e.stack); process.exit(1); });
