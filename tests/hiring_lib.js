// VPEX regression check (hiring_lib): the server side of the careers page (functions/lib.js). No browser needed:
// node tests/hiring_lib.js
const L = require('../functions/lib.js');
let pass = 0, fail = 0; const check = (n, ok, i) => { if (ok) pass++; else { fail++; console.log('FAIL', n, i === undefined ? '' : JSON.stringify(i)); } };

const good = {
  firstName: ' Ava ', lastName: 'Martinez', email: 'Ava.M@Example.com', phone: '(732) 555-0199', city: 'Hazlet', state: 'NJ',
  linkedin: 'linkedin.com/in/ava', workSetting: 'In-office', officeLocation: 'New York, NY', schedule: 'Full-time', startDate: 'Immediately',
  contactTime: 'Morning', experience: '3–5 years', background: ['Cold calling', 'Cold calling', 'Hacking'], recentRole: 'SDR, HubSpot',
  licenses: ['SIE', 'Series 7', 'Fake'], education: "Bachelor's degree", fitNote: 'Line one\nLine two', resumeUrl: 'javascript:alert(1)',
  heardFrom: 'Instagram', refCode: 'maya-1', campaign: 'Winter Push', utmSource: 'instagram', utmMedium: 'bio', referrerHost: 'l.instagram.com', consent: true,
  status: 'Approved', createdAt: 1, notes: 'sneaky'
};
const a = L.parseApplication(JSON.stringify(good));
check('a complete application parses', !!a && a.firstName === 'Ava' && a.email === 'ava.m@example.com', a);
check('status, dates and notes can\'t be set by the applicant', a && !('status' in a) && !('createdAt' in a) && !('notes' in a), a);
check('referral code is normalized', a && a.refCode === 'MAYA1', a && a.refCode);
check('campaign becomes a clean tag', a && a.campaign === 'winter-push', a && a.campaign);
check('lists keep only known choices, once each', a && a.background.join('|') === 'Cold calling' && a.licenses.join('|') === 'SIE|Series 7', a);
check('links must be https web addresses', a && a.linkedin === 'https://linkedin.com/in/ava' && a.resumeUrl === '', a && [a.linkedin, a.resumeUrl]);
check('the note keeps its line breaks', a && a.fitNote === 'Line one\nLine two', a && a.fitNote);
const miss = k => { const o = Object.assign({}, good); delete o[k]; return L.parseApplication(o); };
['firstName', 'lastName', 'email', 'phone', 'city', 'state', 'workSetting', 'schedule', 'startDate', 'experience'].forEach(k => check('required: ' + k, miss(k) === null));
check('consent is required', L.parseApplication(Object.assign({}, good, { consent: false })) === null);
check('a bad email is refused', L.parseApplication(Object.assign({}, good, { email: 'nope' })) === null);
check('a short phone is refused', L.parseApplication(Object.assign({}, good, { phone: '555-0199' })) === null);
check('an unknown choice is refused', L.parseApplication(Object.assign({}, good, { workSetting: 'Moon base' })) === null);
check('open to either drops the office', L.parseApplication(Object.assign({}, good, { workSetting: 'Either' })).officeLocation === '');
check('the hidden spam field marks it spam', L.parseApplication(Object.assign({}, good, { website: 'http://x' })).spam === true);
check('junk is refused', L.parseApplication('not json') === null && L.parseApplication('[1]') === null && L.parseApplication(null) === null);
const long = L.parseApplication(Object.assign({}, good, { firstName: 'x'.repeat(500), fitNote: 'y'.repeat(5000) }));
check('long values are capped', long && long.firstName.length === 60 && long.fitNote.length === 800);
check('visits carry a clean code', L.parseVisit({ t: 'visit', ref: 'maya!' }) === 'MAYA' && L.parseVisit({ t: 'apply', ref: 'MAYA' }) === '' && L.parseVisit('x') === '');
check('only the careers page may post', L.careersOriginOk('https://dovetail-f863c.web.app') && !L.careersOriginOk('https://evil.example') && !L.careersOriginOk('https://vpexdialer.com'));
const m = L.hiringMessage('abc', a, { name: 'Maya Torres' });
check('alert names the applicant, the influencer and opens Command', m.title === 'New applicant: Ava M.' && /via Maya Torres/.test(m.body) && /#command$/.test(m.link) && m.kind === 'hiring', m);
check('alert without an influencer on file shows the code', /code MAYA1/.test(L.hiringMessage('x', a, null).body));
check('direct applicants say so', /^direct/.test(L.hiringMessage('x', Object.assign({}, a, { refCode: '', campaign: '' }), null).body));
check('alert has an FCM shape', !!L.fcmMessage('tok', m, 60).webpush.notification.title);

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
