// VPEX regression check (agents_leadgen): VPEX Lead Gen finding prospects on its own (functions/lib.js, functions/index.js).
// No browser needed: node tests/agents_leadgen.js
// Parses a sample of what OpenStreetMap's public listings send (tests/fixtures/leadgen), finds business emails on company
// websites, skips anything already on the list, then runs the real daily job and the owner-only button against an
// in-memory database with the listings and websites stubbed.
const fs = require('fs'), path = require('path'), Module = require('module');
const L = require('../functions/lib.js');
const F = path.join(__dirname, 'fixtures', 'leadgen') + '/';
let pass = 0, fail = 0;
const check = (n, ok, i) => { if (ok) pass++; else { fail++; console.log('FAIL', n, i === undefined ? '' : JSON.stringify(i).slice(0, 500)); } };
const NOW = Date.parse('2026-12-07T12:20:00Z');
const OWNER_TOKEN = 'owner-test-token-' + 'x'.repeat(20), REP_TOKEN = 'rep-test-token-' + 'x'.repeat(20);
const OP = JSON.parse(fs.readFileSync(F + 'overpass_insurance_nj.json', 'utf8'));

// ---- settings and the daily walk through segments and states ----
const C = L.lgCfg({});
check('defaults: five kinds of sales floors, five nearby states, 25 a day', C.segs.length === 5 && C.states.join() === 'NJ,NY,PA,CT,FL' && C.perDay === 25 && C.on);
check('settings: unknown states and kinds are ignored, a silly number falls back', (() => { const c = L.lgCfg({ lg: { states: ['nj', 'ZZ'], segs: ['solar', 'casinos'], perDay: 9999 } }); return c.states.join() === 'NJ' && c.segs.join() === 'solar' && c.perDay === 25; })());
check('settings: it can be switched off', L.lgCfg({ lg: { on: false } }).on === false);
const d0 = L.lgCombos(C, 100, 3), d1 = L.lgCombos(C, 101, 3);
check('each day asks about different segment and state pairs than the day before', d0.length === 3 && d0.every(a => !d1.some(b => b.join() === a.join())), [d0, d1]);
check('within nine days every pair gets asked', (() => { const seen = new Set(); for (let d = 0; d < 9; d++) L.lgCombos(C, d, 3).forEach(c => seen.add(c.join())); return seen.size === 25; })());
check('the query asks for that kind of office inside that state', /ISO3166-2"="US-NJ"/.test(L.overpassQuery('insurance', 'NJ')) && /office"="insurance/.test(L.overpassQuery('insurance', 'NJ')));

// ---- reading the listings ----
const P = L.parseOverpass(OP, 'insurance', 'NJ');
check('listings: named businesses with a phone or a website only', P.map(p => p.co).join('|') === 'Bayshore Insurance Agency|Shore Point Insurance|Raritan Valley Insurance|Bayshore Insurance (2nd office)|Garden State Brokers', P.map(p => p.co));
check('listings: phones in one format, websites with https, emails cleaned', P[0].phone === '(732) 555-0101' && P[2].web === 'https://raritanvalleyins.example' && P[1].email === 'info@shorepointins.example', P.slice(0, 3));
check('listings: each links to its public listing', P.every(p => /^https:\/\/www\.openstreetmap\.org\/(node|way)\/\d+$/.test(p.src)));
check('listings: the segment and city come along', P[0].seg === 'Insurance agency' && P[0].city === 'Hazlet' && P[0].state === 'NJ');
check('listings: junk gives nothing', L.parseOverpass({}, 'insurance', 'NJ').length === 0 && L.parseOverpass(null, 'insurance', 'NJ').length === 0);

// ---- business emails from the company's own site ----
check('email: the site\'s own address first', L.emailFromHtml('<a href="mailto:jane@gmail.com">x</a> Contact <a href="mailto:Sales@BayshoreIns.example">us</a>', 'https://www.bayshoreins.example') === 'sales@bayshoreins.example');
check('email: image names and site-builder addresses are not emails', L.emailFromHtml('<img src="logo@2x.png"> abc@sentry.wixpress.com', 'https://x.example') === '');
check('email: nothing found, nothing made up', L.emailFromHtml('<p>Call us</p>', 'https://x.example') === '');

// ---- only new ones ----
const known = L.lgKnown([{ osm: 'way/512000002' }, { phone: '(201) 555-0107' }, { web: 'https://www.raritanvalleyins.example/about' }]);
const fresh = L.lgFresh(P, known);
check('new only: skips a listing, phone or website already on the list, and the same office listed twice', fresh.map(p => p.co).join('|') === 'Bayshore Insurance Agency', fresh.map(p => p.co));
const rec = L.lgRecord(P[0], NOW, 0);
check('saved as a new prospect with its journey started and its source', rec.st === 'new' && rec.hist[0].st === 'new' && rec.by === 'lg_v' && rec.src === P[0].src && rec.seg === 'Insurance agency · Hazlet, NJ' && rec.name === '');

// ---- the real server job ----
(async () => {
  const store = {};
  const clone = o => JSON.parse(JSON.stringify(o));
  function snap(p) { const x = store[p]; return { exists: !!x, id: p.split('/').pop(), data: () => x && clone(x), get: k => x && x[k] }; }
  function docRef(p) { return { path: p, get: async () => snap(p), set: async (v) => { store[p] = clone(v); }, update: async (v) => { Object.assign(store[p], clone(v)); } }; }
  let n = 0;
  const col = c => ({ doc: id => docRef(c + '/' + (id || 'auto' + (++n))), add: async v => { store[c + '/auto' + (++n)] = clone(v); },
    select: () => ({ get: async () => ({ docs: Object.keys(store).filter(k => k.startsWith(c + '/') && k.split('/').length === c.split('/').length + 1).map(k => snap(k)) }) }) });
  const db = { doc: docRef, collection: col, batch: () => { const w = []; return { set: (r, v) => w.push([r, v]), commit: async () => { for (const [r, v] of w) await r.set(v); } }; }, runTransaction: async fn => fn({ get: r => r.get(), set: (r, v) => r.set(v) }) };
  const admin = { initializeApp() {}, firestore: Object.assign(() => db, { FieldValue: { increment: x => x }, FieldPath: function () {} }),
    auth: () => ({ getUserByEmail: async () => ({ uid: 'ownerUid1' }), verifyIdToken: async t => t === OWNER_TOKEN ? { email: L.OWNER_EMAIL, uid: 'ownerUid1' } : t === REP_TOKEN ? { email: 'rep@x.com', uid: 'r1' } : Promise.reject(new Error('bad')) }),
    messaging: () => ({ sendEach: async ms => ({ responses: ms.map(() => ({ success: true })) }) }) };
  const reg = () => (o, h) => typeof o === 'function' ? o : h;
  const stub = { onRequest: reg(), onSchedule: reg(), onDocumentWritten: reg(), onDocumentCreated: reg(), setGlobalOptions() {} };
  const logger = { info() {}, warn() {}, error: (...a) => console.log('server error log', ...a) };
  const orig = Module._load;
  Module._load = function (req) { if (req === 'firebase-admin') return admin; if (req === 'firebase-functions/logger') return logger; if (/^firebase-functions/.test(req)) return stub; return orig.apply(this, arguments); };
  let asked = [], sites = [], overDown = false, busyMain = true;
  global.fetch = async (url, o) => {
    if (L.OVERPASS_URLS.includes(url)) { const q = decodeURIComponent(String(o.body).slice(5)); asked.push(url + ' ' + q);
      if (overDown) return url === L.OVERPASS_URL ? { ok: false, status: 502, text: async () => '' } : { ok: true, status: 200, text: async () => '<?xml version="1.0"?><html><title>OSM3S Response</title></html>' };
      if (url === L.OVERPASS_URL && busyMain) return { ok: false, status: 502, text: async () => '' };
      return { ok: true, status: 200, text: async () => JSON.stringify(/US-NJ/.test(q) && /insurance/.test(q) ? OP : { elements: [] }) }; }
    sites.push(url);
    if (/bayshoreins/.test(url) && !/contact/.test(url)) return { ok: true, status: 200, text: async () => '<footer>Questions? <a href="mailto:hello@bayshoreins.example">Email us</a></footer>' };
    if (/raritanvalleyins/.test(url) && /contact/.test(url)) return { ok: true, status: 200, text: async () => 'Write to quotes@raritanvalleyins.example' };
    return { ok: true, status: 200, text: async () => '<p>Call us</p>' };
  };
  const realNow = Date.now, realST = global.setTimeout; Date.now = () => NOW; global.setTimeout = (f) => realST(f, 0);
  const X = require('../functions/index.js');
  Module._load = orig;
  // a day whose walk includes insurance in NJ
  let day = 0; for (; day < 30; day++) if (L.lgCombos(C, day, 3).some(c => c.join() === 'insurance,NJ')) break;
  Date.now = () => day * 864e5 + 12 * 3600000;
  store['agents/prospects/items/old1'] = { co: 'Already Here', phone: '(201) 555-0107', st: 'contacted' };
  await X.leadGenDaily();
  const pros = Object.keys(store).filter(k => k.startsWith('agents/prospects/items/') && k !== 'agents/prospects/items/old1').map(k => store[k]);
  check('daily run: three searches; when the main listings server is busy it asks a copy instead', asked.filter(a => a.startsWith(L.OVERPASS_URL)).length === 3 && asked.filter(a => a.startsWith(L.OVERPASS_URLS[1])).length === 3, asked.map(a => a.split(' ')[0]));
  check('daily run: adds the new businesses as new prospects', pros.length === 3 && pros.every(p => p.st === 'new' && p.by === 'lg_v' && /openstreetmap/.test(p.src)), pros.map(p => p.co));
  check('daily run: skips one already on your list (same phone)', !pros.some(p => /Garden State/.test(p.co)));
  check('daily run: finds a business email on the company\'s own site (homepage or contact page)', pros.filter(p => p.email).map(p => p.email).sort().join() === 'hello@bayshoreins.example,info@shorepointins.example,quotes@raritanvalleyins.example', pros.map(p => p.email));
  check('daily run: never opens a Facebook page looking for an email', !sites.some(u => /facebook/.test(u)));
  const log = Object.keys(store).filter(k => k.startsWith('agents/log/items/')).map(k => store[k]);
  check('daily run: says what it did in Lead Gen\'s log', log.length === 1 && log[0].agent === 'lg_v' && log[0].w === 1 && /^Found 3 new prospects$/.test(log[0].t) && /^3 insurance agencies in NJ\. 3 with a business email, 0 phone only\./.test(log[0].d), log);
  asked = []; await X.leadGenDaily();
  check('the next run doesn\'t add the same businesses again', Object.keys(store).filter(k => k.startsWith('agents/prospects/items/')).length === 4);
  overDown = true; asked = [];
  Date.now = () => (day + 1) * 864e5 + 12 * 3600000;
  await X.leadGenDaily();
  const log2 = Object.keys(store).filter(k => k.startsWith('agents/log/items/')).map(k => store[k]).pop();
  check('listings down (and the copies send error pages): nothing added, and the log says which searches didn\'t answer', /^No new prospects today$/.test(log2.t) && /didn't answer/.test(log2.d), log2);
  overDown = false;
  store['agents/cfg/items/plan'] = { lg: { on: false } }; asked = [];
  await X.leadGenDaily();
  check('switched off in the plan: it doesn\'t search', asked.length === 0);
  delete store['agents/cfg/items/plan'];
  const call = (headers) => new Promise(res => { const r = { _s: 200, set() { return r; }, status(s) { r._s = s; return r; }, json(j) { res({ s: r._s, j }); return r; } }; X.leadGenNow({ method: 'POST', get: h => headers[h.toLowerCase()] }, r); });
  check('button: signed out is refused', (await call({})).s === 401);
  check('button: a rep\'s login is refused', (await call({ authorization: 'Bearer ' + REP_TOKEN })).s === 403);
  let r = await call({ authorization: 'Bearer ' + OWNER_TOKEN });
  check('button: the owner gets a run', r.s === 200 && r.j.ok && typeof r.j.added === 'number', r);
  r = await call({ authorization: 'Bearer ' + OWNER_TOKEN });
  check('button: pressed again within 10 minutes, it waits', r.s === 200 && r.j.wait === true, r);
  Date.now = realNow; global.setTimeout = realST;
  // agents' news goes out as a notification to the owner's devices
  const sent = [];
  admin.messaging = () => ({ sendEach: async ms => { sent.push(...ms); return { responses: ms.map(() => ({ success: true })) }; } });
  store['pushTokens/t1'] = { uid: 'ownerUid1', token: 'tok-desktop', ua: 'Mac' }; store['pushTokens/t2'] = { uid: 'ownerUid1', token: 'tok-phone', ua: 'iPhone' };
  db.collection = (orig => c => Object.assign(orig(c), { where: (f, op, v) => ({ limit: () => ({ get: async () => { const docs = Object.keys(store).filter(k => k.startsWith(c + '/') && store[k][f] === v).map(k => Object.assign(snap(k), { ref: docRef(k) })); return { empty: !docs.length, size: docs.length, docs }; } }) }) }))(db.collection);
  await X.agentLogAlert({ params: { id: 'L1' }, data: { data: () => ({ agent: 'fu_v', n: 1, t: 'Harbor Insurance replied by email', d: 'Its follow-ups stopped.' }) } });
  check('a reply reaches every device with notifications on (phone and computer), opening Command', sent.length === 2 && sent.map(m => m.token).sort().join() === 'tok-desktop,tok-phone' && /VPEX Follow-Up: Harbor Insurance replied/.test(sent[0].webpush.notification.title) && /#command\/fu_v$/.test(sent[0].webpush.fcmOptions.link), sent[0]);
  sent.length = 0;
  await X.agentLogAlert({ params: { id: 'L2' }, data: { data: () => ({ agent: 'msg_v', n: 0, t: 'An email bounced' }) } });
  check('routine log lines don\'t notify', sent.length === 0);
  for (let i = 0; i < 8; i++) await X.agentLogAlert({ params: { id: 'B' + i }, data: { data: () => ({ agent: 'lg_v', n: 1, t: 'x' + i }) } });
  check('at most 6 agent notifications an hour', sent.length === 2 * 5, sent.length);
  // the inbox's own checks (replies, bounces, demos on the calendar) live in Python next to it
  try { const o = require('child_process').execFileSync('python3', [path.join(__dirname, 'agents_inbox_check.py')], { encoding: 'utf8' }); check('inbox: replies, bounces and calendar demos (' + o.trim() + ')', /0 failed/.test(o), o); }
  catch (e) { check('inbox: replies, bounces and calendar demos', false, String(e.stdout || e).slice(0, 400)); }
  console.log('agents_leadgen: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e && e.stack); process.exit(1); });
