// VPEX regression check (careers_page): the Dovetail careers page (_careers/index.html, published at its own address
// https://dovetail-f863c.web.app by Firebase Hosting; GitHub Pages leaves "_" folders out of vpexdialer.com).
// Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then NODE_PATH=<dir with playwright> node tests/careers_page.js
// Checks: a referral link counts one visit; the landing page (seats, steps, FAQ, no license questions, no "pre-IPO");
// the 2-step form asks only for name, email and phone, remembers a draft, attaches a resume (checked by the server's own
// rules), and sends an application the server accepts with the influencer's code; problems are explained, answers kept;
// the influencer kit draws all six flyers (3 sizes, 2 styles) with a QR code; fonts are self-hosted; phone layout.
const { chromium } = require('playwright');
const L = require('../functions/lib.js');
const ROOT = (process.env.BASE || 'http://127.0.0.1:8765/index.html').replace(/index\.html.*$/, '');
const PAGE = ROOT + '_careers/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };

(async () => {
  const br = await chromium.launch();
  for (const c of [{ w: 390, n: 'phone' }, { w: 1280, n: 'desktop' }]) {
    const tag = ' (' + c.n + ')';
    const ctx = await br.newContext({ viewport: { width: c.w, height: 844 }, isMobile: c.w < 500, hasTouch: c.w < 500 });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    const sent = []; let reply = 200, outside = [];
    page.on('request', r => { const u = r.url(); if (!u.startsWith(ROOT) && !/cloudfunctions\.net/.test(u) && !u.startsWith('data:') && !u.startsWith('blob:')) outside.push(u); });
    await page.route(/cloudfunctions\.net\/careers/, async r => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204 });
      const b = JSON.parse(r.request().postData() || '{}'); sent.push(b);
      if (b.t === 'visit') return r.fulfill({ status: 204 });
      const st = typeof reply === 'function' ? reply(b) : reply;
      return r.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(st === 200 ? { ok: true } : { error: 'x' }) });
    });
    await page.goto(PAGE + '?ref=maya&c=winter-push&utm_source=instagram'); await page.waitForTimeout(900);
    check('visit counted once with the code' + tag, sent.filter(s => s.t === 'visit').length === 1 && sent[0].ref === 'MAYA', sent);
    await page.reload(); await page.waitForTimeout(500);
    check('a reload in the same visit is not counted again' + tag, sent.filter(s => s.t === 'visit').length === 1);
    const body = await page.evaluate(() => document.body.innerText);
    check('landing: both seats, Staten Island and remote' + tag, /Staten Island, NY/.test(body) && /Anywhere in the U\.S\./.test(body) && !/New York, NY/.test(body));
    check('landing: no "pre-IPO" wording anywhere' + tag, !/pre-?IPO/i.test(await page.content()));
    check('landing: friendly promises (no experience, resume optional)' + tag, /No experience needed/.test(body) && /Resume optional/.test(body));
    check('landing: the 3-step path and FAQ' + tag, (await page.$$('.steps li')).length === 3 && (await page.$$('details')).length === 4);
    check('landing: referral shown' + tag, /referred · code MAYA/.test(body));
    check('no license questions or mentions anywhere' + tag, !(await page.$('input[value="Series 7"]')) && !/licens/i.test(body));
    check('fonts are self-hosted (nothing loads from other sites)' + tag, outside.length === 0, outside);
    check('fonts loaded' + tag, await page.evaluate(() => document.fonts.check('900 40px "RH Display"') && document.fonts.check('500 16px "RH Text"')));
    // step 1: only name, email and phone are required
    await page.click('[data-next]'); await page.waitForTimeout(200);
    check('step 1 explains what\'s missing, in place' + tag, await page.evaluate(() => document.querySelectorAll('fieldset[data-step="0"] .ferr').length === 4 && !document.querySelector('fieldset[data-step="0"]').classList.contains('hide')));
    await page.fill('#firstName', 'Ava'); await page.fill('#lastName', 'Martinez'); await page.fill('#email', 'ava@example.com'); await page.fill('#phone', '555-0199');
    await page.click('[data-next]'); await page.waitForTimeout(200);
    check('a 7-digit phone is explained' + tag, await page.evaluate(() => /10-digit/.test(document.body.innerText) && document.querySelector('fieldset[data-step="1"]').classList.contains('hide')));
    await page.fill('#phone', '(732) 555-0199');
    check('the error clears as they type' + tag, await page.evaluate(() => !document.getElementById('phone').classList.contains('bad')));
    await page.click('[data-next]'); await page.waitForTimeout(250);
    check('city and state are optional' + tag, await page.evaluate(() => !document.querySelector('fieldset[data-step="1"]').classList.contains('hide')));
    await page.check('input[name=setting][value="0"]'); await page.check('input[name=startDate][value=Immediately]'); await page.check("input[value='Cold calling']");
    await page.reload(); await page.waitForTimeout(500);
    check('draft remembered after a reload' + tag, await page.evaluate(() => document.getElementById('firstName').value === 'Ava' && document.querySelector('input[name=setting][value="0"]').checked));
    await page.click('[data-next]'); await page.waitForTimeout(250);
    // resume: wrong type and too big are explained; a PDF attaches
    await page.setInputFiles('#file', { name: 'virus.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') }); await page.waitForTimeout(150);
    check('an .exe is refused with a reason' + tag, /won't open on our side/.test(await page.evaluate(() => document.getElementById('fileErr').innerText)));
    await page.setInputFiles('#file', { name: 'huge.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5 * 1024 * 1024 + 10, 65) }); await page.waitForTimeout(150);
    check('over 5 MB is refused with a reason' + tag, /over 5 MB/.test(await page.evaluate(() => document.getElementById('fileErr').innerText)));
    const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(2000, 32)]);
    await page.setInputFiles('#file', { name: 'Ava Martinez Resume.pdf', mimeType: 'application/pdf', buffer: pdf }); await page.waitForTimeout(150);
    check('a PDF attaches and shows its name' + tag, /Ava Martinez Resume\.pdf/.test(await page.evaluate(() => document.querySelector('.filechip').innerText)));
    check('referral code prefilled, heard-from guessed' + tag, await page.evaluate(() => document.getElementById('refCode').value === 'MAYA' && document.getElementById('heardFrom').value === 'Instagram'));
    // consent is the only thing step 2 asks for
    await page.click('[data-next]'); await page.waitForTimeout(250);
    check('step 2 only asks for the contact OK' + tag, /Tick the box/.test(await page.evaluate(() => document.querySelector('.err').innerText)) && sent.filter(s => s.t === 'apply').length === 0);
    await page.check('input[name=consent]');
    // a server hiccup is retried; a lasting failure is explained and nothing is lost
    let tries = 0; reply = () => (++tries < 2 ? 503 : 200);
    await page.click('[data-next]'); await page.waitForTimeout(3500);
    check('a brief server hiccup is retried and goes through' + tag, tries === 2 && /You're in, Ava!/.test(await page.evaluate(() => document.body.innerText)), tries);
    const ap = sent.filter(s => s.t === 'apply').pop();
    const parsed = ap && L.parseApplication(ap.d), rf = ap && L.parseResume(ap.f);
    check('application accepted by the server\'s own checks' + tag, !!parsed && !parsed.spam, ap && ap.d);
    check('carries the code, campaign, seat and start' + tag, parsed && parsed.refCode === 'MAYA' && parsed.campaign === 'winter-push' && parsed.utmSource === 'instagram' && parsed.workSetting === 'In-office' && parsed.officeLocation === 'Staten Island, NY' && parsed.startDate === 'Immediately', parsed);
    check('resume accepted by the server\'s own checks' + tag, rf && !rf.bad && rf.type === 'application/pdf' && rf.buf.length === pdf.length, rf && rf.bad);
    check('thank-you shown, draft cleared' + tag, await page.evaluate(() => !localStorage.getItem('dv_draft2')));
    // a minimal application: just the basics
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(PAGE); await page.waitForTimeout(500); reply = 200;
    await page.fill('#firstName', 'Liam'); await page.fill('#lastName', 'Chen'); await page.fill('#email', 'liam@example.com'); await page.fill('#phone', '7325550100');
    await page.click('[data-next]'); await page.waitForTimeout(200); await page.check('input[name=consent]'); await page.click('[data-next]'); await page.waitForTimeout(700);
    const ap2 = sent.filter(s => s.t === 'apply').pop(), p2 = L.parseApplication(ap2.d);
    check('just name, email and phone is a complete application' + tag, p2 && p2.firstName === 'Liam' && p2.workSetting === '' && !ap2.f && p2.refCode === '', p2);
    // the server refuses a file: explained, answers kept
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(PAGE); await page.waitForTimeout(400); reply = 415;
    await page.fill('#firstName', 'Mia'); await page.fill('#lastName', 'Lee'); await page.fill('#email', 'mia@example.com'); await page.fill('#phone', '7325550101');
    await page.click('[data-next]'); await page.waitForTimeout(200);
    await page.setInputFiles('#file', { name: 'cv.pdf', mimeType: 'application/pdf', buffer: pdf }); await page.check('input[name=consent]'); await page.click('[data-next]'); await page.waitForTimeout(600);
    check('a refused file is explained and nothing is lost' + tag, /couldn't read that resume/.test(await page.evaluate(() => document.querySelector('.err').innerText)) && await page.evaluate(() => document.getElementById('firstName').value === 'Mia'));
    // influencer kit: six flyers
    await page.goto(PAGE + '?kit=MAYA'); await page.waitForTimeout(1500);
    const sizes = { post: [1080, 1350], story: [1080, 1920], square: [1080, 1080] };
    for (const st of ['midnight', 'daylight']) for (const f of Object.keys(sizes)) {
      await page.click(`[data-s=${st}]`); await page.click(`[data-f=${f}]`); await page.waitForTimeout(700);
      const d = await page.evaluate(() => { const i = document.getElementById('flyimg'); return [i.naturalWidth, i.naturalHeight, /^data:image\/png/.test(i.src)]; });
      check(`kit: ${st} ${f} flyer drawn at full size` + tag, d[0] === sizes[f][0] && d[1] === sizes[f][1] && d[2], d);
    }
    check('kit: link carries the code to this page' + tag, await page.evaluate(() => document.getElementById('klink').value === 'https://dovetail-f863c.web.app/?ref=MAYA'));
    check('kit: three captions with the link' + tag, await page.evaluate(() => [...document.querySelectorAll('.cap')].filter(c => /\?ref=MAYA/.test(c.innerText)).length === 3));
    check('no sideways scroll' + tag, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    check('no page errors' + tag, errs.length === 0, errs);
    await ctx.close();
  }
  const fs = require('fs'), path = require('path');
  // the link preview a text message shows
  const html = fs.readFileSync(path.join(__dirname, '..', '_careers', 'index.html'), 'utf8');
  const meta = k => (new RegExp('<meta (?:property|name)="' + k + '" content="([^"]+)"').exec(html) || [])[1];
  check('link preview: title, description, large image', /Sales Representatives/.test(meta('og:title') || '') && /Apply in 2 minutes/.test(meta('og:description') || '') && meta('twitter:card') === 'summary_large_image');
  check('link preview: image is an absolute https address on this site', meta('og:image') === 'https://dovetail-f863c.web.app/og.jpg' && meta('og:url') === 'https://dovetail-f863c.web.app/');
  const og = fs.readFileSync(path.join(__dirname, '..', '_careers', 'og.jpg'));
  const jpgSize = b => { for (let i = 2; i < b.length;) { const m = b[i + 1], len = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + len; } return [0, 0]; };
  check('link preview: image is 1200x630 and under 300 KB', jpgSize(og).join('x') === '1200x630' && og.length < 300000, [jpgSize(og), og.length]);
  check('link preview: icons exist', fs.existsSync(path.join(__dirname, '..', '_careers', 'icon-180.png')) && fs.existsSync(path.join(__dirname, '..', '_careers', 'icon-64.png')));
  const cfg = fs.readFileSync(path.join(__dirname, '..', '_config.yml'), 'utf8');
  check('not published on vpexdialer.com (Jekyll skips "_" folders unless included)', !/^\s*-\s*_careers/m.test(cfg));
  const fb = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'firebase.json'), 'utf8'));
  check('Firebase Hosting serves _careers', fb.hosting && fb.hosting.public === '_careers');
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
