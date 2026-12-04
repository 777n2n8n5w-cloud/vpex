// VPEX regression check (careers_iv): the interview link on the careers page (_careers/index.html#iv=<application>.<secret>).
// The applicant got it in a text from Command Center → Hiring. They see who will call, pick a time (shown in their own time
// zone), book it, add it to their calendar, and can move it. Separate from the dialer's booking page (vpexdialer.com/book/).
// Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then NODE_PATH=<playwright> node tests/careers_iv.js
const { chromium } = require('playwright');
const L = require('../functions/lib.js');
const ROOT = (process.env.BASE || 'http://127.0.0.1:8765/index.html').replace(/index\.html.*$/, '');
const PAGE = ROOT + '_careers/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const NOW = Date.parse('2026-12-03T15:00:00Z');   // Thu 10:00 AM in New York, 9:00 AM in Chicago
const KEY = 'abcDEF123456.' + '0123456789abcdef'.repeat(2);
const iv = { s: 'x', exp: NOW + L.IV_TTL, tz: 'America/New_York', hrs: [600, 1080], days: [1, 2, 3, 4, 5], len: 30, me: 'Vincent', co: 'Acme Co', role: 'Sales Representative', n: 0 };

(async () => {
  const br = await chromium.launch();
  for (const c of [{ w: 390, n: 'phone' }, { w: 1280, n: 'desktop' }]) {
    const tag = ' (' + c.n + ')';
    const ctx = await br.newContext({ viewport: { width: c.w, height: 844 }, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/Chicago' });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.clock.install({ time: new Date(NOW) });
    const sent = [], outside = []; let slots = L.ivSlots(iv, NOW, []), picked = 0, n = 0, mode = 'ok';
    page.on('request', r => { const u = r.url(); if (!u.startsWith(ROOT) && !/cloudfunctions\.net/.test(u) && !/^(data|blob):/.test(u)) outside.push(u); });
    const view = () => ({ first: 'Ava', me: 'Vincent', co: 'Acme Co', role: 'Sales Representative', len: 30, slots, picked, left: Math.max(0, 3 - n) });
    await page.route(/cloudfunctions\.net\/careers/, async r => {
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204 });
      const b = JSON.parse(r.request().postData() || '{}'); sent.push(b);
      const json = (st, o) => r.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(o) });
      if (b.t !== 'iv' || b.k !== KEY || mode === 'gone') return json(404, { error: 'gone' });
      if (b.at === undefined) return json(200, view());
      if (mode === 'taken') { mode = 'ok'; slots = slots.filter(t => t !== b.at); return json(409, { error: 'taken', view: view() }); }
      if (slots.indexOf(b.at) < 0) return json(409, { error: 'taken', view: view() });
      picked = b.at; n++; return json(200, Object.assign(view(), { ok: true }));
    });
    await page.goto(PAGE + '#iv=' + KEY); await page.waitForTimeout(900);
    let body = await page.evaluate(() => document.body.innerText);
    check('asks for the times with the key in the body, never the address' + tag, sent.length === 1 && sent[0].t === 'iv' && sent[0].k === KEY && sent[0].at === undefined, sent);
    check('greets Ava and says who will call, about what, how long' + tag, /Hi Ava, pick a time for your intro call/.test(body) && /Vincent from Acme Co will call you about the Sales Representative role\. It takes about 30 minutes\./.test(body), body.slice(0, 400));
    check('times are in Ava\'s own time zone (Central): noon in New York is 11:00 AM' + tag, /Central Standard Time/.test(body) && await page.evaluate(() => document.querySelector('[data-iv-t]').textContent) === '11:00 AM');
    check('grouped by day' + tag, await page.evaluate(() => [...document.querySelectorAll('.ivday')].map(h => h.textContent)).then(d => d[0] === 'Thursday, December 3' && d[1] === 'Friday, December 4' && d.length === 6));
    check('no Apply buttons on this page' + tag, await page.evaluate(() => [...document.querySelectorAll('[data-apply]')].every(a => getComputedStyle(a).display === 'none' || !a.offsetParent)));
    check('Book waits for a pick' + tag, await page.evaluate(() => document.getElementById('ivBook').disabled));
    // someone else takes the time first
    mode = 'taken';
    const first = await page.evaluate(() => +document.querySelectorAll('[data-iv-t]')[2].getAttribute('data-iv-t'));
    await page.evaluate(() => document.querySelectorAll('[data-iv-t]')[2].click()); await page.waitForTimeout(150);
    check('picking a time names it on the button' + tag, await page.evaluate(() => document.getElementById('ivBook').textContent) === 'Book Thursday, December 3 at 12:00 PM');
    await page.evaluate(() => document.getElementById('ivBook').click()); await page.waitForTimeout(500);
    body = await page.evaluate(() => document.body.innerText);
    check('a time taken a moment ago: says so, and it\'s gone from the list' + tag, /That time was just taken/.test(body) && !(await page.$('[data-iv-t="' + first + '"]')) && await page.evaluate(() => document.getElementById('ivBook').disabled));
    await page.evaluate(() => document.querySelectorAll('[data-iv-t]')[4].click()); await page.waitForTimeout(100);
    await page.evaluate(() => document.getElementById('ivBook').click()); await page.waitForTimeout(500);
    body = await page.evaluate(() => document.body.innerText);
    check('booked: the time in their zone and who will call' + tag, /You're booked/.test(body) && /Vincent from Acme Co will call you Thursday, December 3 at 1:30 PM \(Central Standard Time\)/.test(body), body.slice(0, 300));
    check('the booking sent the picked time' + tag, sent.slice(-1)[0].at === picked && picked === Date.parse('2026-12-03T19:30:00Z'), [sent.slice(-1)[0], picked]);
    const cal = await page.evaluate(() => ({ ics: decodeURIComponent(document.querySelector('a[download]').getAttribute('href').split(',')[1]), g: document.querySelector('a[href^="https://calendar.google.com"]').getAttribute('href') }));
    check('Add to calendar: a real event at that time, 30 minutes' + tag, /DTSTART:20261203T193000Z/.test(cal.ics) && /DTEND:20261203T200000Z/.test(cal.ics) && /SUMMARY:Intro call with Acme Co/.test(cal.ics), cal.ics);
    check('Google Calendar too' + tag, /dates=20261203T193000Z\/20261203T200000Z/.test(cal.g));
    await page.evaluate(() => document.querySelector('[data-iv-change]').click()); await page.waitForTimeout(150);
    body = await page.evaluate(() => document.body.innerText);
    check('Need a different time? shows the times and their current booking' + tag, /You're booked for Thursday, December 3 at 1:30 PM\. Pick a new time to move it\./.test(body) && !!(await page.$('[data-iv-t]')));
    await page.evaluate(() => document.querySelector('[data-iv-keep]').click()); await page.waitForTimeout(150);
    check('Keep my current time goes back' + tag, /You're booked/.test(await page.evaluate(() => document.body.innerText)));
    // expired link
    mode = 'gone'; await page.reload(); await page.waitForTimeout(800);
    check('an expired or closed link says what to do' + tag, /This link has expired/.test(await page.evaluate(() => document.body.innerText)) && /Reply to the text/.test(await page.evaluate(() => document.body.innerText)));
    // a broken key is just the careers page
    await page.goto(PAGE + '?x=1#iv=nope'); await page.waitForTimeout(700);
    check('a broken link opens the normal careers page' + tag, !!(await page.$('#apply')));
    check('nothing loads from anywhere else' + tag, !outside.length, outside.slice(0, 3));
    check('no page errors' + tag, !errs.length, errs.slice(0, 3));
    if (c.w < 500) check('phone: nothing runs off the side' + tag, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await ctx.close();
  }
  // the link that's texted: /interview/ shows its own card and icon in Messages, then opens the times
  {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'America/New_York' });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.clock.install({ time: new Date(NOW) });
    await page.route(/cloudfunctions\.net\/careers/, r => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204 }) : r.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ first: 'Ava', me: 'Vincent', co: 'Acme Co', role: 'Sales Representative', len: 30, slots: L.ivSlots(iv, NOW, []), picked: 0, left: 3 }) }));
    const res = await ctx.request.get(ROOT + '_careers/interview/index.html'); const html = await res.text();
    const meta = (p) => (html.match(new RegExp('<meta property="' + p + '" content="([^"]+)"')) || [])[1];
    check('the texted link has its own card: title, words and picture', meta('og:title') === 'Pick a time for your intro call' && meta('og:image') === 'https://dovetail-f863c.web.app/interview-card.jpg' && /summary_large_image/.test(html), [meta('og:title'), meta('og:image')]);
    check('…and its own icon', /rel="apple-touch-icon" href="interview-icon-180\.png"/.test(html) && /<base href="\.\.\/">/.test(html));
    check('it is the scheduling page itself, no redirect (Messages runs a page\'s scripts when it builds the card)', !/location\.replace/.test(html) && /function renderInterview/.test(html) && !/Now hiring/.test(html.split('</head>')[0]));
    for (const f of ['interview-card.jpg', 'interview-icon-64.png', 'interview-icon-180.png', 'interview-icon-512.png']) {
      const r = await ctx.request.get(ROOT + '_careers/' + f); check(f + ' is there', r.status() === 200 && (await r.body()).length > 2000, r.status());
    }
    await page.goto(ROOT + '_careers/interview/index.html#iv=' + KEY); await page.waitForTimeout(1200);
    check('opening it stays on the link and shows the times there', page.url().endsWith('/_careers/interview/index.html#iv=' + KEY), page.url());
    check('the page keeps the interview card while it\'s open', await page.evaluate(() => document.querySelector('meta[property="og:title"]').content) === 'Pick a time for your intro call');
    check('its fonts load from the site root', await page.evaluate(() => document.fonts.check('900 20px "RH Display"')));
    check('…and shows them', /Hi Ava, pick a time for your intro call/.test(await page.evaluate(() => document.body.innerText)) && !!(await page.$('[data-iv-t]')));
    check('no page errors (texted link)', !errs.length, errs.slice(0, 3));
    await ctx.close();
  }
  await br.close();
  console.log('careers_iv: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
