// VPEX regression check (hiring_iv_lib): interview links, the server side (functions/lib.js). No browser needed:
// node tests/hiring_iv_lib.js
// The owner texts an applicant #iv=<application>.<secret>; the careers function offers times inside the owner's interview
// hours (owner's time zone), away from other interviews and the owner's booked calls, and a pick sets the interview.
const L = require('../functions/lib.js');
let pass = 0, fail = 0; const check = (n, ok, i) => { if (ok) pass++; else { fail++; console.log('FAIL', n, i === undefined ? '' : JSON.stringify(i)); } };
const NOW = Date.parse('2026-12-03T15:00:00Z');   // Thu 10:00 AM in New York
const S = 'a'.repeat(32), TZ = 'America/New_York';
const iv = { s: S, at: NOW, exp: NOW + L.IV_TTL, tz: TZ, hrs: [600, 1080], days: [1, 2, 3, 4, 5], len: 30, me: 'Vincent', co: 'Acme Co', role: 'Sales Representative', n: 0 };
const app = { firstName: 'Ava', lastName: 'Martinez', status: 'Interview requested', statusHistory: [], iv };
const ny = t => new Date(t).toLocaleString('en-US', { timeZone: TZ, weekday: 'short', hour: 'numeric', minute: '2-digit' });

check('a key is the application id and a 32-character secret', JSON.stringify(L.ivKey('abcDEF123456.' + S)) === JSON.stringify({ id: 'abcDEF123456', secret: S }));
check('anything else is no key', [null, '', 'abc.' + S, 'abcDEF123456.' + S.slice(1), 'abcDEF123456.' + S.toUpperCase(), 'a/b/c123.' + S, 'abcDEF123456' + S].every(k => L.ivKey(k) === null));
check('the right secret matches, a wrong one doesn\'t', L.ivMatch(iv, S) && !L.ivMatch(iv, 'b'.repeat(32)) && !L.ivMatch({}, S));
check('a live link', L.ivLive(iv, app, NOW));
check('expired, turned off, bad time zone or no secret: not live', !L.ivLive(Object.assign({}, iv, { exp: NOW - 1 }), app, NOW) && !L.ivLive(Object.assign({}, iv, { off: true }), app, NOW)
  && !L.ivLive(Object.assign({}, iv, { tz: 'Mars/Base' }), app, NOW) && !L.ivLive(Object.assign({}, iv, { s: '' }), app, NOW));
check('approved or rejected applicants\' links close', !L.ivLive(iv, Object.assign({}, app, { status: 'Rejected' }), NOW) && !L.ivLive(iv, Object.assign({}, app, { status: 'Approved' }), NOW));

const slots = L.ivSlots(iv, NOW, []);
check('times start 2 hours out, on the half hour (12:00 PM today)', slots[0] === Date.parse('2026-12-03T17:00:00Z'), ny(slots[0]));
check('every time is inside 10 AM–6 PM on a weekday, New York time, and leaves room for the call', slots.every(t => { const p = L.zParts(t, TZ); return p.wd >= 1 && p.wd <= 5 && p.min >= 600 && p.min + 30 <= 1080; }));
check('no weekend times', !slots.some(t => [0, 6].indexOf(L.zParts(t, TZ).wd) >= 0));
check('a week of times at most', slots[slots.length - 1] <= NOW + 7 * 864e5 && slots.length === 12 + 16 * 4 + 1, slots.length);   // today, Fri, Mon–Wed, and 10 AM next Thursday
const busy = [Date.parse('2026-12-03T18:00:00Z')];
const s2 = L.ivSlots(iv, NOW, busy);
check('another interview (or a booked call) holds its half hour', s2.indexOf(busy[0]) < 0 && s2.indexOf(busy[0] - 18e5) >= 0 && s2.indexOf(busy[0] + 18e5) >= 0);
const s3 = L.ivSlots(Object.assign({}, iv, { len: 60 }), NOW, busy);
check('a 60-minute call keeps an hour clear of other interviews and still ends by 6 PM', s3.indexOf(busy[0] - 18e5) < 0 && s3.every(t => L.zParts(t, TZ).min + 60 <= 1080));
check('Saturday hours offer Saturday', L.ivSlots(Object.assign({}, iv, { days: [6] }), NOW, []).every(t => L.zParts(t, TZ).wd === 6));
check('no time zone, no times', L.ivSlots(Object.assign({}, iv, { tz: '' }), NOW, []).length === 0);

const at = slots[3];
const up = L.ivApply(app, at, NOW);
check('a pick schedules the interview in the owner\'s time (the Command Center field)', up.status === 'Interview scheduled' && up.interviewAt === '2026-12-03T13:30' && up.ivAt === at, up);
check('the pick is in the history, by the applicant, and counted', up.statusHistory.slice(-1)[0].status === 'Interview scheduled' && up.statusHistory.slice(-1)[0].by === 'applicant' && up['iv.n'] === 1);
const up2 = L.ivApply(Object.assign({}, app, { ivAt: at }), slots[8], NOW);
check('picking again moves it', up2.statusHistory.slice(-1)[0].status === 'Moved their interview' && up2.ivAt === slots[8]);
const v = L.ivView(Object.assign({}, app, { email: 'secret@x.com', phone: '555' }), iv, slots, NOW);
check('the page gets first name, who will call, and the times; nothing else about the applicant', v.first === 'Ava' && v.me === 'Vincent' && v.co === 'Acme Co' && v.len === 30 && v.left === 3 && v.picked === 0
  && !JSON.stringify(v).includes('secret@x.com') && !JSON.stringify(v).includes('Martinez') && !JSON.stringify(v).includes(S));
check('a past pick isn\'t shown as booked', L.ivView(Object.assign({}, app, { ivAt: NOW - 1 }), iv, slots, NOW).picked === 0);
const msg = L.ivMessage('app1', app, at, TZ, false);
check('the owner\'s phone hears about it', /^Interview booked: Ava M\.$/.test(msg.title) && /Thu, Dec 3, 1:30\s?PM/.test(msg.body) && msg.kind === 'hiring', msg);
check('a move says so', /^Interview moved/.test(L.ivMessage('app1', app, at, TZ, true).title));

console.log('hiring_iv_lib: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
