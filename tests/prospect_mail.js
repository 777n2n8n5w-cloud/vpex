// VPEX regression check (prospect_mail): VPEX prospect emails that go out on their own from the owner's Gmail
// (functions/lib.js mail*, functions/index.js prospectMailer and mailKey). No browser needed: node tests/prospect_mail.js
// Checks the sequence and the daily ramp, that the emails match the drafts the app writes word for word (plus the
// mailing address and opt-out line), then runs the real job against an in-memory database with Gmail stubbed.
const fs = require('fs'), path = require('path'), Module = require('module');
const L = require('../functions/lib.js');
let pass = 0, fail = 0;
const check = (n, ok, i) => { if (ok) pass++; else { fail++; console.log('FAIL', n, i === undefined ? '' : JSON.stringify(i).slice(0, 500)); } };
const DAY = 864e5, NOW = Date.parse('2026-12-08T15:05:00Z');   // a Tuesday, 10:05 AM in New York
const OWNER_TOKEN = 'owner-test-token-' + 'x'.repeat(20), REP_TOKEN = 'rep-test-token-' + 'x'.repeat(20);
const ADDR = '123 Main St, Suite 4, Newark, NJ 07102';

// ---- the same words as the app's drafts ----
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = /var SO_TPL = (\{[\s\S]*?\n  \});/.exec(html);
let APP = null; try { APP = Function('return ' + m[1])(); } catch (e) {}
check('the app\'s templates are readable', !!APP);
['v_introA', 'v_introB', 'v_bump', 'v_break'].forEach(k => check('server email matches the app\'s draft: ' + k, APP && APP[k].s === L.MAIL_TPL[k].s && APP[k].b === L.MAIL_TPL[k].b, k));

// ---- settings and the daily ramp ----
check('off unless switched on', L.mailCfg({}).ready === false && L.mailCfg({ mail: { addr: ADDR } }).ready === false);
check('on without a mailing address: not ready', L.mailCfg({ mail: { on: true, addr: ' ' } }).ready === false);
check('on with an address: ready, signed with the first name', (c => c.ready && c.name === 'Vincent' && c.addr === ADDR)(L.mailCfg({ mail: { on: true, addr: '  ' + ADDR + ' ', name: 'Vincent Smith' } })));
check('ramp: 20 a day the first week', L.mailCap(NOW, NOW) === 20 && L.mailCap(NOW - 6 * DAY, NOW) === 20);
check('ramp: 30 the second week, 40 the third', L.mailCap(NOW - 7 * DAY, NOW) === 30 && L.mailCap(NOW - 15 * DAY, NOW) === 40);
check('ramp: never more than 50', L.mailCap(NOW - 200 * DAY, NOW) === 50);
check('spread: 16 runs a day, the last one sends what\'s left (8 at most)', L.mailRunsLeft(9, 5) === 16 && L.mailRunsLeft(16, 35) === 1 && L.mailTake(20, 9, 5) === 2 && L.mailTake(5, 16, 35) === 5 && L.mailTake(30, 16, 35) === 8 && L.mailTake(0, 10, 5) === 0);

// ---- who is due ----
const H = (st, at, n) => ({ st, at, n: n || '' });
const P = {
  fresh: { id: 'p1', co: 'Harbor Insurance', name: 'Dana Ruiz', email: 'Dana@HarborIns.example', st: 'new', at: 1, hist: [H('new', NOW - DAY)] },
  noMail: { id: 'p2', co: 'Phone Only LLC', phone: '(201) 555-0100', st: 'new', at: 2, hist: [] },
  bump: { id: 'p3', co: 'Shore Realty', name: '', email: 'info@shorerealty.example', st: 'contacted', at: 3, hist: [H('new', NOW - 9 * DAY), H('contacted', NOW - 4 * DAY)] },
  early: { id: 'p4', co: 'Too Soon Co', email: 'a@toosoon.example', st: 'contacted', at: 4, hist: [H('contacted', NOW - 2 * DAY)] },
  brk: { id: 'p5', co: 'Last Call Mortgage', name: 'Sam Lee', email: 'sam@lastcall.example', st: 'contacted', at: 5, hist: [H('contacted', NOW - 10 * DAY), H('contacted', NOW - 6 * DAY)] },
  done: { id: 'p6', co: 'All Done', email: 'x@done.example', st: 'contacted', at: 6, hist: [H('contacted', NOW - 30 * DAY), H('contacted', NOW - 20 * DAY), H('contacted', NOW - 10 * DAY)] },
  replied: { id: 'p7', co: 'Replied Inc', email: 'r@replied.example', st: 'replied', at: 7, hist: [H('contacted', NOW - 5 * DAY), H('replied', NOW - 4 * DAY)] },
  bounced: { id: 'p8', co: 'Bounced Inc', email: '', badEmail: 'b@bounced.example', st: 'new', at: 8, hist: [] },
  bad: { id: 'p9', co: 'Typo Co', email: 'not an email', st: 'new', at: 9, hist: [] }
};
check('a new prospect with an email gets opener A or B (the app\'s split)', /^v_intro[AB]$/.test(L.mailStep(P.fresh, NOW)) && L.mailStep(P.fresh, NOW) === L.mailVar('p1'));
check('3 days after the opener: the follow-up; not before', L.mailStep(P.bump, NOW) === 'v_bump' && L.mailStep(P.early, NOW) === '');
check('5 days after the follow-up: the last note, then nothing', L.mailStep(P.brk, NOW) === 'v_break' && L.mailStep(P.done, NOW) === '');
check('never: no email, bounced, a bad address, or replied', ['noMail', 'bounced', 'bad', 'replied'].every(k => L.mailStep(P[k], NOW) === ''));
const pick = L.mailPick(Object.values(P), NOW, 10);
check('follow-ups go before openers', pick.map(x => x.p.id).join() === 'p3,p5,p1', pick.map(x => x.p.id));
check('the run size is respected', L.mailPick(Object.values(P), NOW, 2).length === 2);
const cfg = L.mailCfg({ mail: { on: true, addr: ADDR, name: 'Vincent' } });
const e1 = L.mailBuild(P.fresh, 'v_introA', cfg), e2 = L.mailBuild(P.bump, 'v_bump', cfg);
check('the email: to the prospect, first name and company filled in, signed', e1.to === 'dana@harborins.example' && /^Hi Dana,/.test(e1.text) && /sales floors like Harbor Insurance\./.test(e1.text) && /\n\nVincent\nVPEX · vpexdialer\.com/.test(e1.text) && e1.subject === "Your floor's dialer, for $49 a rep", e1);
check('no name on file: "Hi there"', /^Hi there,/.test(e2.text) && e2.subject === 'Re: VPEX for Shore Realty', e2);
check('every email ends with the mailing address and a way to opt out', [e1, e2].every(e => e.text.endsWith('\n\n--\nVPEX · ' + ADDR + '\nNot interested? Reply "stop" and I won\'t email again.')));
check('no promises beyond the facts: no discount language', !/discount|% off|guarantee/i.test(Object.values(L.MAIL_TPL).map(t => t.s + t.b).join(' ')));
const pt = L.mailPatch(P.fresh, 'v_introA', NOW);
check('after sending: contacted, with the step in its journey', pt.st === 'contacted' && pt.lastTpl === 'v_introA' && pt.hist.length === 2 && pt.hist[1].st === 'contacted' && /on its own: opener A/.test(pt.hist[1].n));

// ---- the real server job ----
(async () => {
  const store = {};
  const clone = o => o === undefined ? o : JSON.parse(JSON.stringify(o));
  const DEL = { __del: 1 };
  const apply = (cur, v) => { const o = Object.assign({}, cur || {}); Object.keys(v).forEach(k => { if (v[k] && v[k].__del) delete o[k]; else o[k] = clone(v[k]); }); return o; };
  function snap(p) { const x = store[p]; return { exists: !!x, id: p.split('/').pop(), data: () => x && clone(x), get: k => x && x[k] }; }
  function docRef(p) { return { path: p, get: async () => snap(p), set: async (v, o) => { store[p] = o && o.merge ? apply(store[p], v) : apply({}, v); }, update: async v => { if (!store[p]) throw new Error('no doc'); store[p] = apply(store[p], v); }, delete: async () => { delete store[p]; } }; }
  let n = 0;
  const col = c => ({ doc: id => docRef(c + '/' + (id || 'auto' + (++n))), add: async v => { store[c + '/auto' + (++n)] = clone(v); },
    get: async () => ({ docs: Object.keys(store).filter(k => k.startsWith(c + '/') && k.split('/').length === c.split('/').length + 1).map(k => snap(k)) }),
    select: () => ({ get: async () => ({ docs: [] }) }) });
  const db = { doc: docRef, collection: col, batch: () => ({ set() {}, commit: async () => {} }), runTransaction: async fn => { const w = []; await fn({ get: r => r.get(), update: (r, v) => w.push([r, v]), set: (r, v) => w.push([r, v]) }); for (const [r, v] of w) await r.update(v); } };
  const admin = { initializeApp() {}, firestore: Object.assign(() => db, { FieldValue: { increment: x => x, delete: () => DEL }, FieldPath: function () {} }),
    auth: () => ({ getUserByEmail: async () => ({ uid: 'ownerUid1' }), verifyIdToken: async t => t === OWNER_TOKEN ? { email: L.OWNER_EMAIL, uid: 'ownerUid1' } : t === REP_TOKEN ? { email: 'rep@x.com', uid: 'r1' } : Promise.reject(new Error('bad')) }),
    messaging: () => ({ sendEach: async ms => ({ responses: ms.map(() => ({ success: true })) }) }) };
  const reg = () => (o, h) => typeof o === 'function' ? o : h;
  const stub = { onRequest: reg(), onSchedule: reg(), onDocumentWritten: reg(), onDocumentCreated: reg(), setGlobalOptions() {} };
  const logger = { info() {}, warn() {}, error: (...a) => console.log('server error log', ...a) };
  const orig = Module._load;
  Module._load = function (req) { if (req === 'firebase-admin') return admin; if (req === 'firebase-functions/logger') return logger; if (/^firebase-functions/.test(req)) return stub; return orig.apply(this, arguments); };
  // Gmail, stubbed: what was sent, and which addresses or passwords it refuses
  let mails = [], made = [], refuseTo = {}, badPass = {};
  global.__vpexMailer = o => { made.push(o); return {
    verify: async () => { if (badPass[o.auth.pass]) throw Object.assign(new Error('Invalid login'), { code: 'EAUTH', responseCode: 535 }); return true; },
    sendMail: async msg => { if (badPass[o.auth.pass]) throw Object.assign(new Error('Invalid login'), { code: 'EAUTH', responseCode: 535 }); if (refuseTo[msg.to]) throw Object.assign(new Error('rejected'), { responseCode: 550 }); mails.push(msg); return { messageId: 'm' + mails.length }; } }; };
  const realNow = Date.now, realST = global.setTimeout; let clock = NOW; Date.now = () => clock; global.setTimeout = f => realST(f, 0);
  const X = require('../functions/index.js');
  Module._load = orig;
  const reset = () => { Object.keys(store).forEach(k => delete store[k]); Object.keys(P).forEach(k => { store['agents/prospects/items/' + P[k].id] = clone(Object.assign({}, P[k], { id: undefined })); }); mails = []; made = []; };
  const pros = id => store['agents/prospects/items/' + id];
  const logs = () => Object.keys(store).filter(k => k.startsWith('agents/log/items/')).map(k => store[k]);

  reset();
  await X.prospectMailer();
  check('off by default: nothing sent', mails.length === 0 && made.length === 0);
  store['agents/cfg/items/plan'] = { mail: { on: true, addr: ADDR, name: 'Vincent', since: NOW - DAY } };
  await X.prospectMailer();
  check('on, but Gmail not connected: nothing sent', mails.length === 0);
  store['serverKeys/gmail'] = { user: 'vincentsconnect1@gmail.com', pass: 'abcdabcdabcdabcd' };
  store['agents/cfg/items/plan'] = { mail: { on: true, addr: '', since: NOW - DAY } };
  await X.prospectMailer();
  check('connected, but no mailing address: nothing sent', mails.length === 0);
  store['agents/cfg/items/plan'] = { mail: { on: true, addr: ADDR, name: 'Vincent', since: NOW - DAY } };
  await X.prospectMailer();
  check('first run of the day (20 to send, 16 runs): 2 emails, follow-ups first', mails.length === 2 && mails[0].to === 'info@shorerealty.example' && mails[1].to === 'sam@lastcall.example', mails.map(x => x.to));
  check('sent from Gmail over a secure connection, from Vincent', made[0].host === 'smtp.gmail.com' && made[0].port === 465 && made[0].secure === true && mails[0].from.name === 'Vincent' && mails[0].from.address === 'vincentsconnect1@gmail.com');
  check('the email carries the address and opt-out line', mails.every(x => x.text.includes(ADDR) && /Reply "stop"/.test(x.text)));
  check('each emailed prospect moves along its sequence', pros('p3').st === 'contacted' && pros('p3').lastTpl === 'v_bump' && pros('p3').hist.filter(h => h.st === 'contacted').length === 2 && pros('p5').lastTpl === 'v_break');
  check('the day\'s count is kept for the app', store['agents/state/items/mailer'].sent === 2 && store['agents/state/items/mailer'].cap === 20 && store['agents/state/items/mailer'].day === L.nyDate(NOW));
  check('Email & Text logs what went out, without a notification', (l => l.length === 1 && l[0].agent === 'msg_v' && l[0].n === 0 && /^Emailed 2 prospects on its own$/.test(l[0].t) && /Shore Realty \(follow-up\), Last Call Mortgage \(last note\)\. 2 of 20 today\./.test(l[0].d))(logs()), logs());
  clock = NOW + 30 * 60000; await X.prospectMailer();
  check('next run: the opener goes; nobody is emailed twice', mails.length === 3 && mails[2].to === 'dana@harborins.example' && store['agents/state/items/mailer'].sent === 3, mails.map(x => x.to));
  clock = NOW + 60 * 60000; await X.prospectMailer();
  check('nothing left due: nothing sent', mails.length === 3);
  // a full day
  reset(); store['serverKeys/gmail'] = { user: 'vincentsconnect1@gmail.com', pass: 'abcdabcdabcdabcd' };
  store['agents/cfg/items/plan'] = { mail: { on: true, addr: ADDR, since: NOW - DAY } };
  for (let i = 0; i < 40; i++) store['agents/prospects/items/n' + i] = { co: 'Co ' + i, email: 'owner' + i + '@co' + i + '.example', st: 'new', at: 100 + i, hist: [] };
  store['agents/state/items/mailer'] = { day: L.nyDate(NOW), sent: 19, key: true };
  clock = NOW; await X.prospectMailer();
  check('the daily cap holds: 19 already sent, 1 more', mails.length === 1 && store['agents/state/items/mailer'].sent === 20);
  await X.prospectMailer();
  check('at the cap: nothing more today', mails.length === 1);
  clock = NOW + DAY; mails = []; await X.prospectMailer();
  check('a new day starts a new count', mails.length >= 1 && store['agents/state/items/mailer'].sent === mails.length && store['agents/state/items/mailer'].day === L.nyDate(NOW + DAY));
  // Gmail turns an address down: that prospect is put back to try later
  reset(); store['serverKeys/gmail'] = { user: 'vincentsconnect1@gmail.com', pass: 'abcdabcdabcdabcd' };
  store['agents/cfg/items/plan'] = { mail: { on: true, addr: ADDR, since: NOW - DAY } };
  refuseTo['info@shorerealty.example'] = 1; clock = NOW;
  await X.prospectMailer();
  check('one address refused: it is put back as it was, the next one still goes', pros('p3').st === 'contacted' && pros('p3').lastTpl === undefined && pros('p3').hist.length === 2 && pros('p3').mailedAt === undefined && mails.map(x => x.to).join() === 'sam@lastcall.example', [pros('p3'), mails.map(x => x.to)]);
  refuseTo = {};
  // the app password stops working: paused, and the owner is told
  reset(); store['serverKeys/gmail'] = { user: 'vincentsconnect1@gmail.com', pass: 'zzzzzzzzzzzzzzzz' }; badPass.zzzzzzzzzzzzzzzz = 1;
  store['agents/cfg/items/plan'] = { mail: { on: true, addr: ADDR, since: NOW - DAY } };
  await X.prospectMailer();
  check('password refused: nobody marked as emailed, sending paused', mails.length === 0 && pros('p3').hist.length === 2 && pros('p1').st === 'new' && !!store['agents/state/items/mailer'].bad);
  check('password refused: a notification tells the owner', logs().some(l => l.n === 1 && /Gmail refused the app password/.test(l.t)));
  made = []; await X.prospectMailer();
  check('while paused it doesn\'t keep knocking', made.length === 0);
  // connecting Gmail: the owner's login only, checked with Gmail before it's kept
  const call = (headers, body) => new Promise(res => { const r = { _s: 200, set() { return r; }, status(s) { r._s = s; return r; }, json(j) { res({ s: r._s, j }); return r; } }; X.mailKey({ method: 'POST', body, get: h => headers[h.toLowerCase()] }, r); });
  const own = { authorization: 'Bearer ' + OWNER_TOKEN };
  check('connect: signed out is refused', (await call({}, {})).s === 401);
  check('connect: a rep\'s login is refused', (await call({ authorization: 'Bearer ' + REP_TOKEN }, { user: 'a@b.co', pass: 'abcdabcdabcdabcd' })).s === 403);
  check('connect: an app password must be 16 letters', (await call(own, { user: 'vincentsconnect1@gmail.com', pass: 'short' })).j.error === 'pass');
  delete store['agents/state/items/mailer'];
  let r = await call(own, { user: 'vincentsconnect1@gmail.com', pass: 'zzzz zzzz zzzz zzzz' });
  check('connect: Gmail refuses it, so it isn\'t kept', r.s === 400 && r.j.error === 'refused' && store['serverKeys/gmail'].pass === 'zzzzzzzzzzzzzzzz', r);
  clock += 20000;
  r = await call(own, { user: 'VincentsConnect1@gmail.com', pass: 'good goodgood good' });
  check('connect: a good one is saved where no login can read it, and sending resumes', r.s === 200 && store['serverKeys/gmail'].pass === 'goodgoodgoodgood' && store['serverKeys/gmail'].user === 'vincentsconnect1@gmail.com' && store['agents/state/items/mailer'].key === true && !store['agents/state/items/mailer'].bad && !JSON.stringify(store['agents/state/items/mailer']).includes('goodgood'), r);
  clock += 20000; mails = [];
  await X.prospectMailer();
  check('after reconnecting, due emails go out', mails.length > 0);
  r = await call(own, { off: true });
  check('disconnect: the password is deleted', r.s === 200 && !store['serverKeys/gmail'] && store['agents/state/items/mailer'].key === false);
  mails = []; clock += 3600000; await X.prospectMailer();
  check('disconnected: nothing sent', mails.length === 0);
  Date.now = realNow; global.setTimeout = realST; delete global.__vpexMailer;
  console.log('prospect_mail: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e && e.stack); process.exit(1); });
