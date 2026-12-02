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
['firstName', 'lastName', 'email', 'phone'].forEach(k => check('required: ' + k, miss(k) === null));
['city', 'state', 'workSetting', 'schedule', 'startDate', 'experience', 'heardFrom', 'fitNote'].forEach(k => check('optional: ' + k, !!miss(k) && miss(k)[k] === ''));
const bare = L.parseApplication({ firstName: 'Liam', lastName: 'Chen', email: 'l@x.co', phone: '732 555 0100', consent: true });
check('just name, email and phone is enough', !!bare && bare.workSetting === '' && bare.licenses.length === 0, bare);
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

// resumes
const b64 = buf => buf.toString('base64');
const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(500, 32)]);
const r1 = L.parseResume({ name: 'Ava Resume.pdf', data: b64(pdf) });
check('a PDF resume is accepted with its own type', r1 && !r1.bad && r1.type === 'application/pdf' && r1.buf.length === pdf.length, r1 && r1.bad);
check('a data: URL prefix is fine', !L.parseResume({ name: 'a.pdf', data: 'data:application/pdf;base64,' + b64(pdf) }).bad);
const zip = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(100)]);
check('Word (.docx) accepted', L.parseResume({ name: 'cv.docx', data: b64(zip) }).type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
check('a photo of a resume (.jpg) accepted', L.parseResume({ name: 'cv.JPG', data: b64(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2])) }).type === 'image/jpeg');
check('a web page renamed .pdf is refused', L.parseResume({ name: 'cv.pdf', data: b64(Buffer.from('<html><script>')) }).bad === 'type');
check('an .exe or .html is refused', L.parseResume({ name: 'x.exe', data: b64(pdf) }).bad === 'type' && L.parseResume({ name: 'x.html', data: b64(Buffer.from('<p>')) }).bad === 'type' && L.parseResume({ name: 'x.svg', data: b64(Buffer.from('<svg>')) }).bad === 'type');
check('over 5 MB is refused', L.parseResume({ name: 'big.pdf', data: b64(Buffer.concat([Buffer.from('%PDF'), Buffer.alloc(5 * 1024 * 1024)])) }).bad === 'size');
check('junk base64 is refused', L.parseResume({ name: 'a.pdf', data: '<<<not base64>>>' }).bad === 'size');
check('no file is fine', L.parseResume(null) === null && L.parseResume({}) === null && L.parseResume(undefined) === null);
const nm = L.parseResume({ name: '../../etc/pa ss<wd>.pdf', data: b64(pdf) }).name;
check('the file name can\'t climb folders or carry markup', !/[\/<>]/.test(nm) && /\.pdf$/.test(nm), nm);
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
