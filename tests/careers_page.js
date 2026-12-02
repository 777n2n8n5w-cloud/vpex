// VPEX regression check (careers_page): the Dovetail careers page (_careers/index.html, published at its own address
// https://dovetail-f863c.web.app by Firebase Hosting; GitHub Pages leaves "_" folders out of vpexdialer.com).
// Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then NODE_PATH=<dir with playwright> node tests/careers_page.js
// Checks: a referral link counts one visit; the 3-step form validates, remembers a draft and sends an application the server
// accepts (parsed with the server's own checks), carrying the influencer's code and campaign; failures say so; the
// influencer kit draws a flyer with a QR code; it's not on vpexdialer.com; phone layout.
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
    const sent = []; let reply = 200;
    await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await page.route(/cloudfunctions\.net\/careers/, async r => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204 });
      sent.push(JSON.parse(r.request().postData() || '{}'));
      const b = sent[sent.length - 1];
      return r.fulfill({ status: b.t === 'visit' ? 204 : reply, contentType: 'application/json', body: b.t === 'visit' ? '' : JSON.stringify(reply === 200 ? { ok: true } : { error: 'x' }) });
    });
    await page.goto(PAGE + '?ref=maya&c=winter-push&utm_source=instagram'); await page.waitForTimeout(800);
    check('visit counted once with the code' + tag, sent.filter(s => s.t === 'visit').length === 1 && sent[0].ref === 'MAYA', sent);
    await page.reload(); await page.waitForTimeout(500);
    check('a reload in the same visit is not counted again' + tag, sent.filter(s => s.t === 'visit').length === 1);
    check('hero: role, both seats, referral' + tag, await page.evaluate(() => /Sales Representative/.test(document.querySelector('.hero h1').innerText) && document.querySelectorAll('.locs span').length === 2 && /MAYA/.test(document.querySelector('.refpill').innerText)));
    // step 1 validation
    await page.click('[data-next]'); await page.waitForTimeout(200);
    check('step 1 stops on a missing name' + tag, await page.evaluate(() => !document.querySelector('fieldset[data-step="0"]').classList.contains('hide') && document.querySelector('fieldset[data-step="1"]').classList.contains('hide')));
    await page.fill('#firstName', 'Ava'); await page.fill('#lastName', 'Martinez'); await page.fill('#email', 'ava@example.com');
    await page.fill('#phone', '555-0199'); await page.fill('#city', 'Hazlet'); await page.fill('#state', 'NJ');
    await page.click('[data-next]'); await page.waitForTimeout(200);
    check('a 7-digit phone is refused' + tag, await page.evaluate(() => !document.querySelector('fieldset[data-step="0"]').classList.contains('hide')));
    await page.fill('#phone', '(732) 555-0199');
    await page.click('[data-next]'); await page.waitForTimeout(200);
    await page.check('input[name=setting][value="0"]'); await page.check('input[value=Full-time]'); await page.selectOption('#startDate', 'Immediately');
    // a draft survives a reload
    await page.reload(); await page.waitForTimeout(500);
    check('draft remembered after a reload' + tag, await page.evaluate(() => document.getElementById('firstName').value === 'Ava' && document.getElementById('email').value === 'ava@example.com'));
    await page.click('[data-next]'); await page.waitForTimeout(200); await page.click('[data-next]'); await page.waitForTimeout(200);
    await page.selectOption('#experience', '3–5 years'); await page.check("input[value='Cold calling']"); await page.check('input[value=SIE]');
    await page.fill('#fitNote', 'Five years on the phones.'); await page.check('input[name=consent]');
    check('referral code prefilled' + tag, await page.evaluate(() => document.getElementById('refCode').value === 'MAYA'));
    check('heard-from guessed from the link' + tag, await page.evaluate(() => document.getElementById('heardFrom').value === 'Instagram'));
    // a server error is shown, nothing lost
    reply = 500; await page.click('[data-next]'); await page.waitForTimeout(500);
    check('a failed send says so and keeps the form' + tag, await page.evaluate(() => /couldn't send/i.test(document.querySelector('.err').innerText) && !!document.getElementById('fitNote')));
    reply = 200; await page.click('[data-next]'); await page.waitForTimeout(600);
    const ap = sent.filter(s => s.t === 'apply').pop();
    const parsed = ap && L.parseApplication(ap.d);
    check('application accepted by the server\'s own checks' + tag, !!parsed && !parsed.spam, ap);
    check('carries the code, campaign and source' + tag, parsed && parsed.refCode === 'MAYA' && parsed.campaign === 'winter-push' && parsed.utmSource === 'instagram' && parsed.workSetting === 'In-office' && parsed.officeLocation === 'New York, NY', parsed);
    check('thank-you shown, draft cleared' + tag, await page.evaluate(() => /Application received/.test(document.body.innerText) && !localStorage.getItem('dv_draft')));
    check('no admin or demo controls on the public page' + tag, await page.evaluate(() => !/Dashboard|Demo mode|sample data/i.test(document.body.innerText)));
    // the influencer kit
    await page.goto(PAGE + '?kit=MAYA'); await page.waitForTimeout(1500);
    check('kit: flyer image drawn' + tag, await page.evaluate(() => { const i = document.getElementById('flyimg'); return !!i && /^data:image\/png/.test(i.src) && i.naturalWidth === 1080 && i.naturalHeight === 1350; }));
    check('kit: link carries the code to this page' + tag, await page.evaluate(() => document.getElementById('klink').value === 'https://dovetail-f863c.web.app/?ref=MAYA'));
    await page.click('[data-f=story]'); await page.waitForTimeout(1200);
    check('kit: story size' + tag, await page.evaluate(() => document.getElementById('flyimg').naturalHeight === 1920));
    check('no sideways scroll' + tag, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    check('no page errors' + tag, errs.length === 0, errs);
    await ctx.close();
  }
  const fs = require('fs'), path = require('path');
  const cfg = fs.readFileSync(path.join(__dirname, '..', '_config.yml'), 'utf8');
  check('not published on vpexdialer.com (Jekyll skips "_" folders unless included)', !/^\s*-\s*_careers/m.test(cfg));
  const fb = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'firebase.json'), 'utf8'));
  check('Firebase Hosting serves _careers', fb.hosting && fb.hosting.public === '_careers');
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
