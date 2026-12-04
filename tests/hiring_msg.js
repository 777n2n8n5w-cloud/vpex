// VPEX regression check (hiring_msg): Command Center → Hiring → Message. One tap texts an applicant from the owner's own
// phone: the text that fits where they are (invite, follow up, reminder, next steps, not a fit), signed with the owner's
// name and company, and invites carry the applicant's own interview link (careers site #iv=…, separate from the dialer's
// booking links). Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then NODE_PATH=<playwright> node tests/hiring_msg.js
const { chromium } = require('playwright');
const BASE = (process.env.BASE || 'http://127.0.0.1:8765/index.html');
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const NOW = Date.parse('2026-12-03T15:20:00Z');   // Thu 10:20 AM in New York, 7:20 AM in California
const DAY = 864e5, HR = 3600000;

function app(id, o) {
  return Object.assign({ firstName: 'Ava', lastName: 'Martinez', email: id + '@example.com', phone: '(732) 555-0101', city: 'Brooklyn', state: 'NY', workSetting: 'In-office', schedule: 'Full-time',
    startDate: 'Immediately', experience: '1–2 years', background: [], licenses: [], refCode: '', status: 'New', createdAt: NOW - HR, statusHistory: [] }, o);
}
function seed(cfg) {
  const db = {};
  db['members/vOwn'] = { username: 'vincent', name: 'Vincent Nickel', role: 'admin', active: true, lastSeen: NOW };
  db['config/billing'] = { price: 49, foundingPrice: 29 };
  db['hiring/apps/items/a1'] = app('a1', {});
  db['hiring/apps/items/a2'] = app('a2', { firstName: 'Liam', lastName: 'Chen', state: 'CA', city: 'Fresno', createdAt: NOW - 2 * HR });
  db['hiring/apps/items/a3'] = app('a3', { firstName: 'Noah', lastName: 'Patel', status: 'Interview scheduled', ivAt: NOW + 3 * HR, interviewAt: '2026-12-03T13:20', createdAt: NOW - 2 * DAY });
  db['hiring/apps/items/a4'] = app('a4', { firstName: 'Sofia', lastName: 'Rossi', status: 'Interview requested', createdAt: NOW - 3 * DAY, msgs: [{ k: 'invite', ch: 'sms', at: NOW - 2 * DAY }] });
  db['hiring/apps/items/a5'] = app('a5', { firstName: '<img src=x onerror="window.__xss=1">', lastName: 'Zed', status: 'Rejected', createdAt: NOW - 5 * DAY });
  if (cfg) db['hiring/cfg/items/msg'] = cfg;
  return db;
}

(async () => {
  const br = await chromium.launch();
  async function open(c, db) {
    const ctx = await br.newContext({ viewport: { width: c.w, height: 844 }, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/New_York' });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.clock.install({ time: new Date(NOW) });
    await page.route(/gstatic\.com\/firebasejs|fonts\.googleapis/, r => r.abort());
    await page.route(/api\.github\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"workflow_runs":[]}' }));
    await page.goto(BASE + '#mockbench'); await page.waitForTimeout(500);
    await page.evaluate((db) => { localStorage.clear(); localStorage.setItem('vpex_cmd_prefs', '{"view":"panels"}'); localStorage.setItem('vpex_mockbench', '1'); localStorage.setItem('__mockfs', JSON.stringify(db));
      localStorage.setItem('__mockauth', JSON.stringify({ 'vincent@dovetail-f863c.firebaseapp.com': { uid: 'vOwn', pw: 'testpass1' } }));
      sessionStorage.setItem('__mocksess', JSON.stringify({ uid: 'vOwn', email: 'vincent@dovetail-f863c.firebaseapp.com' })); }, db);
    await page.goto(BASE + '?go=1'); await page.waitForTimeout(3200);
    // sms: and mailto: links would leave the page: keep it here, the app's own handlers still run
    await page.evaluate(() => document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href^="sms:"],a[href^="mailto:"]'); if (a) { e.preventDefault(); window.__opened = a.getAttribute('href'); } }, true));
    await page.evaluate(() => document.getElementById('cmdBtn').click()); await page.waitForTimeout(1800);
    return { ctx, page, errs };
  }
  const ev = (page, f, a) => page.evaluate(f, a);
  const fs = (page) => ev(page, () => JSON.parse(localStorage.getItem('__mockfs') || '{}'));
  const sheet = async (page, id) => { await ev(page, id => document.querySelector('#cx-hiring [data-cx-hire="' + id + '"]').click(), id); await page.waitForTimeout(500); };
  const msgBox = (page) => ev(page, () => { const b = document.getElementById('hrMsg'); if (!b) return null; const on = b.querySelector('[data-hr-msg].on'), s = b.querySelector('#hrSend'), em = b.querySelector('[data-hr-send="email"]');
    return { txt: b.innerText, kind: on ? on.textContent : '', bub: (b.querySelector('#hrBub') || {}).innerText || '', sms: s ? s.getAttribute('href') : '', mail: em ? em.getAttribute('href') : '', setup: !!b.querySelector('#hrMeCo') }; });
  const close = (page) => ev(page, () => { document.getElementById('featClose').click(); }).then(() => page.waitForTimeout(300));

  // ---- phone: first time sets up the signature, then one tap texts ----
  {
    const tag = ' (phone)';
    const { ctx, page, errs } = await open({ w: 390 }, seed(null));
    check('no quick text buttons until the signature is set' + tag, await ev(page, () => !document.querySelector('#cx-hiring [data-hr-quick]')));
    await sheet(page, 'a1');
    let m = await msgBox(page);
    check('the sheet opens with Message first, asking once for name and company' + tag, m && m.setup && /Message Ava/.test(m.txt), m);
    check('your name is filled in from your login' + tag, await ev(page, () => document.getElementById('hrMeName').value === 'Vincent'));
    await ev(page, () => { document.getElementById('hrMeName').value = 'Vincent'; document.getElementById('hrMeCo').value = ''; document.getElementById('hrMeSave').click(); }); await page.waitForTimeout(300);
    check('company is required' + tag, await ev(page, () => { const e = document.getElementById('hrMeErr'); return e && !e.hidden && /company/.test(e.textContent); }));
    await ev(page, () => { document.getElementById('hrMeCo').value = 'Acme Co'; document.querySelector('[data-hr-day="5"]').click(); document.getElementById('hrMeSave').click(); }); await page.waitForTimeout(600);
    let db = await fs(page);
    const cfg = db['hiring/cfg/items/msg'] || {};
    check('saved once: name, company, role, hours, days, call length, time zone' + tag, cfg.me === 'Vincent' && cfg.co === 'Acme Co' && cfg.role === 'Sales Representative' && JSON.stringify(cfg.hrs) === '[600,1080]'
      && JSON.stringify(cfg.days) === '[1,2,3,4]' && cfg.len === 30 && cfg.tz === 'America/New_York', cfg);
    m = await msgBox(page);
    const link = (m.bub.match(/https:\/\/dovetail-f863c\.web\.app\/interview\/#iv=a1\.[a-f0-9]{32}/) || [''])[0];
    check('a new applicant gets the invite' + tag, m.kind === 'Invite' && /^Hi Ava, this is Vincent with Acme Co\. Thanks for applying for the Sales Representative role!/.test(m.bub), m.bub);
    check('the invite carries Ava\'s own interview link (its own address, so the text shows the interview card)' + tag, !!link, m.bub);
    check('the link note says what Ava can pick (days you chose, your hours)' + tag, /pick a 30-minute call: Mon, Tue, Wed, Thu, 10 AM–6 PM/.test(m.txt), m.txt);
    check('Text Ava opens Messages to her number with the whole text in it' + tag, m.sms.startsWith('sms:+17325550101') && decodeURIComponent(m.sms.split('body=')[1] || '') === m.bub, m.sms);
    await ev(page, () => document.getElementById('hrSend').click()); await page.waitForTimeout(600);
    db = await fs(page); let a1 = db['hiring/apps/items/a1'];
    check('one tap: Messages opens' + tag, await ev(page, () => /^sms:/.test(window.__opened || '')));
    check('the text is logged on her application' + tag, a1.msgs && a1.msgs.length === 1 && a1.msgs[0].k === 'invite' && a1.msgs[0].ch === 'sms' && a1.msgs[0].at >= NOW && a1.msgs[0].at < NOW + 60000, a1.msgs);
    check('her link goes live with your hours (14 days)' + tag, a1.iv && link.endsWith('.' + a1.iv.s) && a1.iv.exp - a1.iv.at === 14 * DAY && a1.iv.tz === 'America/New_York' && JSON.stringify(a1.iv.days) === '[1,2,3,4]' && a1.iv.co === 'Acme Co' && a1.iv.n === 0, a1.iv);
    check('a new applicant moves to Interview requested' + tag, a1.status === 'Interview requested' && a1.statusHistory.slice(-1)[0].status === 'Interview requested', a1.status);
    m = await msgBox(page);
    check('the sheet says it was texted' + tag, /Texted invite/.test(m.txt), m.txt);
    check('History shows the text' + tag, await ev(page, () => /Texted: Invite/.test(document.querySelector('.hr-tl').innerText)));
    await ev(page, () => document.querySelector('[data-hr-msg="nudge"]').click()); await page.waitForTimeout(200);
    m = await msgBox(page);
    check('a follow-up reuses the same link, so the first text\'s link still works' + tag, m.bub.includes(link) && /following up/.test(m.bub), m.bub);
    await ev(page, () => document.querySelector('[data-hr-msg="pass"]').click()); await page.waitForTimeout(200);
    m = await msgBox(page);
    check('Not a fit: a kind no, with no link' + tag, /decided to go with other candidates/.test(m.bub) && !/https:/.test(m.bub), m.bub);
    check('Email has a subject and the same words' + tag, /^mailto:a1%40example\.com\?subject=Your%20application%20at%20Acme%20Co&body=/.test(m.mail), m.mail);
    await ev(page, () => document.getElementById('hrBub').click()); await page.waitForTimeout(200);
    await page.locator('#hrMsgTx').fill('Hi Ava, quick question for you.'); await page.waitForTimeout(150);
    m = await msgBox(page);
    check('tap the text to change it; Text sends your words' + tag, decodeURIComponent(m.sms.split('body=')[1]) === 'Hi Ava, quick question for you.', m.sms);
    await close(page);

    // the list: one-tap text per applicant, picked for where they are
    await page.waitForTimeout(300);
    const quick = await ev(page, () => [...document.querySelectorAll('#cx-hiring [data-hr-quick]')].map(a => [a.getAttribute('data-hr-quick'), a.textContent.trim()]));
    const q = Object.fromEntries(quick);
    check('each applicant in the list has a one-tap text, the right one for them' + tag, q.a2 === 'Invite' && q.a3 === 'Reminder' && q.a4 === 'Follow up' && q.a5 === 'Not a fit', quick);
    await ev(page, () => document.querySelector('#cx-hiring [data-hr-quick="a2"]').click()); await page.waitForTimeout(600);
    db = await fs(page);
    check('tapping it texts without opening anything else' + tag, db['hiring/apps/items/a2'].msgs.length === 1 && db['hiring/apps/items/a2'].status === 'Interview requested' && !(await ev(page, () => document.getElementById('featModal').classList.contains('show'))));
    check('…and its invite link is live' + tag, await ev(page, () => /#iv=a2\.[a-f0-9]{32}/.test(decodeURIComponent(window.__opened))) && /^[a-f0-9]{32}$/.test(db['hiring/apps/items/a2'].iv.s));
    await sheet(page, 'a2');
    m = await msgBox(page);
    check('7:20 AM in California: the sheet says so before you text' + tag, /It’s 7:20 AM for Liam \(CA\)/.test(m.txt), m.txt);
    await close(page);
    await sheet(page, 'a3');
    m = await msgBox(page);
    check('a booked interview: the reminder, with the time' + tag, m.kind === 'Reminder' && /Looking forward to our call today at 1:20 PM/.test(m.bub), m.bub);
    check('and that Noah picked it from the link' + tag, /Noah picked/.test(m.txt), m.txt);
    await close(page);
    await sheet(page, 'a5');
    check('names stay text' + tag, await ev(page, () => !window.__xss && !document.querySelector('#hrMsg img')));
    check('no page errors' + tag, !errs.length, errs.slice(0, 3));
    await ctx.close();
  }
  // ---- desktop: the Message section, no list buttons ----
  {
    const tag = ' (desktop)';
    const { ctx, page, errs } = await open({ w: 1280 }, seed({ me: 'Vincent', co: 'Acme Co', role: 'Account Executive', hrs: [540, 1020], days: [1, 2, 3, 4, 5], len: 15 }));
    check('no one-tap list buttons on a computer' + tag, await ev(page, () => !document.querySelector('#cx-hiring [data-hr-quick]')));
    await sheet(page, 'a1');
    const m = await msgBox(page);
    check('ready to send with your saved role and hours' + tag, !m.setup && /Account Executive role/.test(m.bub) && /pick a 15-minute call: Mon–Fri, 9 AM–5 PM/.test(m.txt), m);
    await ev(page, () => document.querySelector('[data-hr-send="copy"]').click()); await page.waitForTimeout(500);
    const a1 = (await fs(page))['hiring/apps/items/a1'];
    check('Copy logs it too (and opens her link)' + tag, a1.msgs && a1.msgs[0].ch === 'copy' && a1.iv && a1.iv.len === 15, a1.msgs);
    await ev(page, () => document.getElementById('hrMset').click()); await page.waitForTimeout(200);
    check('Message settings opens the same form, filled' + tag, await ev(page, () => document.getElementById('hrMeCo').value === 'Acme Co' && document.getElementById('hrLen').value === '15'));
    check('no page errors' + tag, !errs.length, errs.slice(0, 3));
    await ctx.close();
  }
  await br.close();
  console.log('hiring_msg: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
