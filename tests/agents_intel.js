// VPEX regression check (agents_intel): the intelligence desk behind Agent City (functions/lib.js and functions/index.js).
// No browser needed: node tests/agents_intel.js
// Parses real samples of each free source (tests/fixtures/intel: Yahoo Finance, NY Fed, SEC EDGAR, Google News), builds the
// Daily Brief only from those facts (every point with its links), then runs the real intel functions against an in-memory
// database with the sources stubbed: what's saved, a source failing, the owner-only refresh and the morning push.
const fs = require('fs'), path = require('path'), Module = require('module');
const L = require('../functions/lib.js');
const F = path.join(__dirname, 'fixtures', 'intel') + '/';
let pass = 0, fail = 0;
const check = (n, ok, i) => { if (ok) pass++; else { fail++; console.log('FAIL', n, i === undefined ? '' : JSON.stringify(i).slice(0, 400)); } };
const NOW = Date.parse('2026-12-04T11:15:00Z');
const OWNER_TOKEN = 'owner-test-token-' + 'x'.repeat(20), REP_TOKEN = 'rep-test-token-' + 'x'.repeat(20);   // Fri 6:15 AM in New York, the morning run

// ---- the parsers, on what the sources really send ----
const sp = L.parseYahoo(JSON.parse(fs.readFileSync(F + 'yahoo_gspc.json')), '^GSPC', 'S&P 500');
check('Yahoo: the level, the day before and the change', sp && sp.last === 7405.98 && sp.prev === 7401.26 && sp.chg === 4.72 && sp.pct === 0.06, sp);
check('Yahoo: the change is from the last two closes, not the range start', sp.prev !== 7182.78);
check('Yahoo: the source link is the quote page', sp.u === 'https://finance.yahoo.com/quote/%5EGSPC/');
check('Yahoo: junk gives nothing', L.parseYahoo({}, 'X') === null && L.parseYahoo({ chart: { result: [{ meta: {} }] } }, 'X') === null);
const ef = L.parseEffr(JSON.parse(fs.readFileSync(F + 'effr.json')));
check('NY Fed: the effective rate, its date and target range', ef && ef.rate === 3.89 && ef.date === '2026-12-02' && ef.lo === 3.75 && ef.hi === 4 && /newyorkfed\.org/.test(ef.u), ef);
const sec = L.parseSec(fs.readFileSync(F + 'sec_s1.xml', 'utf8'));
check('SEC: every filing in the feed, with form, company, CIK and link', sec.length === 9 && sec[1].form === 'S-1' && sec[1].co === 'Alaska Silver Corp.' && sec[1].cik === '0001893899' && /^https:\/\/www\.sec\.gov\/Archives\//.test(sec[1].u) && sec[1].filed === '2026-12-03', sec[1]);
const fresh = L.secNew(sec, NOW, 7);
check('SEC: new registrations only (no amendments or S-1MEF), one per company, filed in the last 7 days', fresh.map(f => f.co).join('|') === 'Alaska Silver Corp.|Fairmount Biotech Opportunities Corp.|CALLAN JMB INC.|Vertical Data Inc.', fresh.map(f => f.co));
check('SEC: an old filing re-posted today isn\'t new (Xiasan, filed Nov 17)', !fresh.some(f => /Xiasan/.test(f.co)));
check('SEC: amendments are counted apart', L.secAmended(sec, NOW, 7) === 2);
const news = L.parseNews(fs.readFileSync(F + 'news_ai.xml', 'utf8'), 8);
check('News: headlines without the " - Outlet" tail, the outlet, link and time', news.length === 8 && news[0].t === 'AI startup Cognition valued at $78 billion in $3 billion funding round' && news[0].src === 'Reuters' && /^https:\/\/news\.google\.com\//.test(news[0].u) && news[0].at > 0, news[0]);
check('News: the same story twice is kept once', new Set(news.map(n => n.t.toLowerCase())).size === news.length);
check('News: entities decoded, no markup left', news.every(n => !/[<>]|&amp;|&#39;/.test(n.t)));
check('News: only https links', L.parseNews('<item><title>x - Y</title><link>javascript:alert(1)</link><source>Y</source></item>').length === 0);

// ---- the brief: only facts, each with its links ----
const mk = (sym, name, last, pct) => ({ sym, name, last, prev: 1, chg: 1, pct, at: sp.at, u: L.yahooPage(sym) });
const d = { markets: [sp, mk('^IXIC', 'Nasdaq', 25000, 0.31), mk('^DJI', 'Dow', 48000, -0.12)], yields: [{ sym: '^TNX', name: '10-year', last: 4.123, chg: 0.06, u: L.yahooPage('^TNX') }], effr: ef,
  filings: fresh, news: { ai: news, private: [{ t: 'Secondaries hit a record', src: 'WSJ', u: 'https://example.com/wsj' }] } };
const B = L.intelBrief(d, NOW);
check('3 to 5 talking points', B.length >= 3 && B.length <= 5, B.length);
check('stocks: the move, the level and the day it closed', B[0].t === 'Stocks: the S&P 500 rose 0.06% to 7,405.98, the Nasdaq rose 0.31% and the Dow fell 0.12% yesterday.', B[0].t);
check('rates: 10-year with its daily move in basis points, fed funds with the target range', B[1].t === 'Rates: the 10-year Treasury yield is 4.12% (up 6 basis points on the day) and the effective fed funds rate is 3.89% (target range 3.75–4.00%).', B[1].t);
check('IPO pipeline: how many and who, said accurately (S-1s are also used for other offerings)', /^IPO pipeline: 4 companies filed new S-1 or F-1 registration statements with the SEC in the past week \(the forms used for IPOs and other share offerings\), including Alaska Silver Corp\., Fairmount Biotech Opportunities Corp\. and CALLAN JMB INC\.$/.test(B[2].t), B[2].t);
check('AI: the headline quoted word for word, with its outlet', B[3].t === 'AI: “AI startup Cognition valued at $78 billion in $3 billion funding round” (Reuters).', B[3].t);
check('every talking point links to where it came from', B.every(p => p.src.length && p.src.every(s => /^https:\/\//.test(s.u) && s.l)), B.map(p => p.src));
check('the stock point links all three indexes', B[0].src.length === 3);
check('the IPO point links the SEC feed and each company named', B[2].src.length === 4 && B[2].src.slice(1).every(s => /sec\.gov\/Archives/.test(s.u)));
check('a weekend brief names the day of the last close', /on Friday\.$/.test(L.intelBrief({ markets: [Object.assign({}, sp, { at: Date.parse('2026-12-04T21:00:00Z') })] }, Date.parse('2026-12-06T11:15:00Z'))[0].t));
check('nothing in, nothing made up', L.intelBrief({}, NOW).length === 0);
check('without filings the IPO headline stands in', /^IPO news: “Big IPO”/.test((L.intelBrief({ news: { ipo: [{ t: 'Big IPO', src: 'CNBC', u: 'https://x.com' }] } }, NOW)[0] || {}).t || ''));
check('the morning push carries the first point', /^Your morning brief: 5 talking points$/.test(L.briefMessage({ brief: B, date: '2026-12-04' }).title) && L.briefMessage({ brief: B, date: '2026-12-04' }).body.startsWith('Stocks:'));

// ---- the real server functions, on an in-memory database ----
(async () => {
  const store = {}, pushes = [];
  const clone = o => JSON.parse(JSON.stringify(o));
  function snap(p) { const x = store[p]; return { exists: !!x, id: p.split('/').pop(), data: () => x && clone(x), get: k => x && x[k] }; }
  function docRef(p) { return { path: p, get: async () => snap(p), set: async (v) => { store[p] = clone(v); }, update: async (v) => { Object.assign(store[p], clone(v)); }, delete: async () => { delete store[p]; } }; }
  const q = (c, f) => ({ where: (k, op, v) => q(c, f.concat([[k, op, v]])), limit: () => q(c, f), orderBy: () => q(c, f),
    get: async () => { const docs = Object.keys(store).filter(k => k.startsWith(c + '/') && k.split('/').length === c.split('/').length + 1).filter(k => f.every(([fk, op, v]) => op === '==' ? store[k][fk] === v : op === '<' ? store[k][fk] < v : op === '>' ? store[k][fk] > v : true)).map(k => Object.assign(snap(k), { ref: docRef(k) })); return { docs, empty: !docs.length, size: docs.length, forEach: fn => docs.forEach(fn) }; } });
  const col = c => Object.assign(q(c, []), { doc: id => docRef(c + '/' + (id || Math.random().toString(36).slice(2))), add: async v => { store[c + '/' + Math.random().toString(36).slice(2)] = clone(v); } });
  const db = { doc: docRef, collection: col, runTransaction: async fn => fn({ get: r => r.get(), set: (r, v) => r.set(v), update: (r, v) => r.update(v) }) };
  const admin = { initializeApp() {}, firestore: Object.assign(() => db, { FieldValue: { increment: n => n }, FieldPath: function () {} }),
    auth: () => ({ getUserByEmail: async () => ({ uid: 'ownerUid1' }), verifyIdToken: async t => t === OWNER_TOKEN ? { email: L.OWNER_EMAIL, uid: 'ownerUid1' } : t === REP_TOKEN ? { email: 'rep@x.com', uid: 'r1' } : Promise.reject(new Error('bad')) }),
    messaging: () => ({ sendEach: async ms => { ms.forEach(m => pushes.push(m)); return { responses: ms.map(() => ({ success: true })) }; } }) };
  store['pushTokens/t1'] = { uid: 'ownerUid1', token: 'tok', office: '', ua: 'x', tz: 'America/New_York', at: 1 };
  const fns = {}, reg = name => (o, h) => { const f = typeof o === 'function' ? o : h; return f; };
  const stub = { onRequest: reg(), onSchedule: reg(), onDocumentWritten: reg(), onDocumentCreated: reg(), setGlobalOptions() {} };
  const logger = { info() {}, warn() {}, error: (...a) => console.log('server error log', ...a) };
  const orig = Module._load;
  Module._load = function (req) { if (req === 'firebase-admin') return admin; if (req === 'firebase-functions/logger') return logger; if (/^firebase-functions/.test(req)) return stub; return orig.apply(this, arguments); };
  let down = new Set(), calls = [], flaky = false, refused = new Set(), inNews = 0, maxNews = 0;
  global.fetch = async (url) => {
    calls.push(url);
    if (url.includes('news.google.com')) {
      inNews++; maxNews = Math.max(maxNews, inNews); await new Promise(r => setTimeout(r, 20)); inNews--;
      if (flaky && !refused.has(url)) { refused.add(url); return { ok: false, status: 503, text: async () => '' }; }
    }
    const ok = (body) => ({ ok: true, status: 200, text: async () => body });
    if (url.includes('yahoo.com')) { const sym = decodeURIComponent(url.split('/chart/')[1].split('?')[0]); if (down.has('yahoo')) return { ok: false, status: 429, text: async () => '' };
      const j = JSON.parse(fs.readFileSync(F + 'yahoo_gspc.json')); j.chart.result[0].meta.symbol = sym; if (/TNX|FVX|IRX/.test(sym)) { j.chart.result[0].meta.regularMarketPrice = 4.12; j.chart.result[0].indicators.quote[0].close = [4.0, 4.05, 4.06, 4.12]; } return ok(JSON.stringify(j)); }
    if (url.includes('newyorkfed')) return ok(fs.readFileSync(F + 'effr.json', 'utf8'));
    if (url.includes('sec.gov')) { if (down.has('sec')) throw new Error('timeout'); return ok(url.includes('type=F-1') ? '<feed></feed>' : fs.readFileSync(F + 'sec_s1.xml', 'utf8')); }
    if (url.includes('news.google.com')) return ok(fs.readFileSync(F + 'news_ai.xml', 'utf8'));
    throw new Error('unexpected ' + url);
  };
  const realNow = Date.now; Date.now = () => NOW;
  const X = require('../functions/index.js');
  Module._load = orig;
  await X.intelMorning();
  const latest = store['agents/intel/items/latest'], day = store['agents/intel/days/2026-12-04'];
  check('the morning run saves the facts for the agents', latest && latest.markets.length === 5 && latest.yields.length === 3 && latest.effr.rate === 3.89 && latest.filings.length === 4 && latest.news.ai.length === 8, latest && Object.keys(latest));
  check('…and a copy for the day', day && day.date === '2026-12-04' && day.brief.length === latest.brief.length);
  check('…with 3 to 5 talking points, all sourced', latest.brief.length >= 3 && latest.brief.length <= 5 && latest.brief.every(p => p.src.every(s => /^https:\/\//.test(s.u))), latest.brief);
  check('…every source answered', latest.errs.length === 0, latest.errs);
  check('…the Daily Brief logs it', Object.keys(store).some(k => k.startsWith('agents/log/items/') && store[k].agent === 'brief' && /^Brief ready: \d talking points$/.test(store[k].t)));
  check('…and your phone gets the first point', pushes.length === 1 && /morning brief/.test(JSON.stringify(pushes[0])), pushes.length);
  check('SEC is asked with a contact in the User-Agent, as it requires', /intel@vpexdialer\.com/.test(L.INTEL_UA));
  down = new Set(['sec', 'yahoo']); pushes.length = 0;
  await X.intelClose();
  const l2 = store['agents/intel/items/latest'];
  check('a source that fails is named, the rest still go out', l2.errs.includes('SEC S-1') && l2.errs.includes('S&P 500') && l2.markets.length === 0 && l2.news.ai.length === 8 && l2.brief.length >= 2, l2.errs);
  check('the afternoon run doesn\'t push', pushes.length === 0);
  down = new Set(); flaky = true; maxNews = 0;
  await X.intelClose();
  const l3 = store['agents/intel/items/latest'];
  check('news searches go one at a time (Google refuses a burst)', maxNews === 1, maxNews);
  check('a refused news search is asked once more, and gets through', refused.size === 6 && l3.errs.length === 0 && l3.news.ai.length === 8 && l3.news.private.length === 8, l3.errs);
  flaky = false;
  const call = (headers) => new Promise(res => { const r = { _s: 200, set() { return r; }, status(s) { r._s = s; return r; }, json(j) { res({ s: r._s, j }); return r; } }; X.intelNow({ method: 'POST', get: h => headers[h.toLowerCase()] || '' }, r); });
  check('refresh: signed out is refused', (await call({})).s === 401);
  check('refresh: a rep\'s login is refused', (await call({ authorization: 'Bearer ' + REP_TOKEN })).s === 403);
  let r = await call({ authorization: 'Bearer ' + OWNER_TOKEN });
  check('refresh: within 2 minutes of the last run, the owner gets the fresh copy (no new run)', r.s === 200 && r.j.cached === true, r);
  Date.now = () => NOW + 5 * 60000;
  r = await call({ authorization: 'Bearer ' + OWNER_TOKEN });
  check('refresh: later, the owner gets a new run', r.s === 200 && r.j.points >= 3 && store['agents/intel/items/latest'].why === 'refresh', r);
  Date.now = realNow;
  console.log('agents_intel: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e && e.stack); process.exit(1); });
