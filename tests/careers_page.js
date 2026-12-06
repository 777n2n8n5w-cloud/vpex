// VPEX regression check (careers_page): the Dovetail careers page (_careers/index.html, published at its own address
// https://dovetail-f863c.web.app by Firebase Hosting; GitHub Pages leaves "_" folders out of vpexdialer.com).
// Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then NODE_PATH=<dir with playwright> node tests/careers_page.js
// Checks: a referral link counts one visit; the landing page (Staten Island, no license questions, no "pre-IPO"); the one
// short form asks for name, phone, email and the contact OK, remembers a draft, explains what's missing, retries a server
// hiccup and sends an application the server accepts with the influencer's code; a bot is thanked and nothing is sent;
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
    check('landing: the role, Staten Island in-office, no experience needed, full training' + tag, /Sales Representative/i.test(body) && /In-office in Staten Island, NY/.test(body) && /No experience needed/.test(body) && /Full training provided/.test(body));
    check('landing: no "pre-IPO" wording anywhere' + tag, !/pre-?IPO/i.test(await page.content()));
    check('landing: referral shown' + tag, /Referral code: MAYA/.test(body));
    await page.goto(PAGE); await page.waitForTimeout(400);
    check('the plain link doesn\'t show a code from an earlier referral link on this phone (it is still credited)' + tag, !/Referral code/.test(await page.evaluate(() => document.body.innerText)) && await page.evaluate(() => JSON.parse(localStorage.getItem('dv_attr') || '{}').ref === 'MAYA'));
    await page.goto(PAGE + '?ref=maya&c=winter-push&utm_source=instagram'); await page.waitForTimeout(400);
    check('no license questions or mentions anywhere' + tag, !/licens/i.test(body));
    check('fonts and logo are served from this site (nothing loads from other sites)' + tag, outside.length === 0, outside);
    check('fonts loaded' + tag, await page.evaluate(() => document.fonts.check('600 40px "Source Serif 4"') && document.fonts.check('500 16px Inter')));
    // one short form: name, phone, email and the contact OK
    await page.click('.s-btn'); await page.waitForTimeout(200);
    check('what\'s missing is explained, in place' + tag, await page.evaluate(() => document.querySelectorAll('.s-form .s-ferr').length === 4) && sent.filter(s => s.t === 'apply').length === 0);
    await page.fill('[name=firstName]', 'Ava'); await page.fill('[name=lastName]', 'Martinez'); await page.fill('[name=email]', 'ava@example.com'); await page.fill('[name=phone]', '555-0199');
    await page.click('.s-btn'); await page.waitForTimeout(200);
    check('a 7-digit phone is explained' + tag, /10-digit/.test(await page.evaluate(() => document.body.innerText)));
    await page.fill('[name=phone]', '(732) 555-0199');
    check('the error clears as they type' + tag, await page.evaluate(() => !document.querySelector('[name=phone]').classList.contains('bad')));
    await page.reload(); await page.waitForTimeout(500);
    check('draft remembered after a reload' + tag, await page.evaluate(() => document.querySelector('[name=firstName]').value === 'Ava' && document.querySelector('[name=phone]').value === '(732) 555-0199'));
    await page.click('.s-btn'); await page.waitForTimeout(250);
    check('the contact OK is asked for before anything is sent' + tag, /Check the box/.test(await page.evaluate(() => document.querySelector('.s-err').innerText)) && sent.filter(s => s.t === 'apply').length === 0);
    await page.check('input[name=consent]');
    // a server hiccup is retried; then the thank-you
    let tries = 0; reply = () => (++tries < 2 ? 503 : 200);
    await page.click('.s-btn'); await page.waitForTimeout(3500);
    check('a brief server hiccup is retried and goes through' + tag, tries === 2 && /Application received/.test(await page.evaluate(() => document.body.innerText)) && /Thank you, Ava/.test(await page.evaluate(() => document.body.innerText)), tries);
    const ap = sent.filter(s => s.t === 'apply').pop();
    const parsed = ap && L.parseApplication(ap.d);
    check('application accepted by the server\'s own checks' + tag, !!parsed && !parsed.spam, ap && ap.d);
    check('carries the code, campaign, source and seat' + tag, parsed && parsed.refCode === 'MAYA' && parsed.campaign === 'winter-push' && parsed.utmSource === 'instagram' && parsed.heardFrom === 'Instagram' && parsed.workSetting === 'In-office' && parsed.officeLocation === 'Staten Island, NY', parsed);
    check('thank-you shown, draft cleared' + tag, await page.evaluate(() => !localStorage.getItem('dv_draft3')));
    // a lasting failure is explained and nothing is lost
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(PAGE); await page.waitForTimeout(400); reply = 400;
    await page.fill('[name=firstName]', 'Mia'); await page.fill('[name=lastName]', 'Lee'); await page.fill('[name=email]', 'mia@example.com'); await page.fill('[name=phone]', '7325550101');
    await page.check('input[name=consent]'); await page.click('.s-btn'); await page.waitForTimeout(600);
    check('a refused application is explained and nothing is lost' + tag, /check your name, email and phone/.test(await page.evaluate(() => document.querySelector('.s-err').innerText)) && await page.evaluate(() => document.querySelector('[name=firstName]').value === 'Mia'));
    // a filled-in hidden field (a bot) gets the thank-you but nothing is sent
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.goto(PAGE); await page.waitForTimeout(400); reply = 200;
    const before = sent.filter(s => s.t === 'apply').length;
    await page.fill('[name=firstName]', 'Bot'); await page.fill('[name=lastName]', 'Bot'); await page.fill('[name=email]', 'bot@example.com'); await page.fill('[name=phone]', '7325550102');
    await page.evaluate(() => { document.querySelector('[name=website]').value = 'spam'; }); await page.check('input[name=consent]'); await page.click('.s-btn'); await page.waitForTimeout(400);
    check('a bot that fills the hidden field is thanked, and nothing is sent' + tag, sent.filter(s => s.t === 'apply').length === before && /Application received/.test(await page.evaluate(() => document.body.innerText)));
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
  check('link preview: title, description, large image', /Sales Representatives/.test(meta('og:title') || '') && /Apply in 30 seconds/.test(meta('og:description') || '') && meta('twitter:card') === 'summary_large_image');
  check('link preview: image is an absolute https address on this site', meta('og:image') === 'https://dovetail-f863c.web.app/og-v2.jpg' && meta('og:url') === 'https://dovetail-f863c.web.app/');
  const og = fs.readFileSync(path.join(__dirname, '..', '_careers', 'og-v2.jpg'));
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
