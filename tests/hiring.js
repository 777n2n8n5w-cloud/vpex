// VPEX regression check (hiring): Command Center → Hiring, the owner's private view of applicants from the careers page.
// Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then NODE_PATH=<dir with playwright> node tests/hiring.js
// On the in-page backend with fictional applicants and influencers. Checks: only the owner gets it; counts, filters, search
// and sort; the applicant sheet (source, status with history, interview time, notes, delete); influencers with visits and
// applicants; adding an influencer; a new application arriving live (toast, Needs you); escaping; phone and desktop layouts.
const { chromium } = require('playwright');
const BASE = (process.env.BASE || 'http://127.0.0.1:8765/index.html');
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const NOW = Date.parse('2026-12-02T15:20:00Z');
const MIN = 60000, DAY = 864e5;

function app(id, o) {
  return Object.assign({ firstName: 'Ava', lastName: 'Martinez', email: id + '@example.com', phone: '(732) 555-0101', city: 'Brooklyn', state: 'NY', linkedin: '', workSetting: 'In-office',
    officeLocation: 'New York, NY', schedule: 'Full-time', startDate: 'Immediately', contactTime: '', experience: '1–2 years', background: ['Cold calling'], recentRole: '', licenses: [],
    education: '', fitNote: '', resumeUrl: '', heardFrom: 'Instagram', refCode: '', campaign: '', utmSource: '', utmMedium: '', referrerHost: '', consent: true, status: 'New', createdAt: NOW - DAY, statusHistory: [] }, o);
}
function seed() {
  const db = {};
  db['members/vOwn'] = { username: 'vincent', name: 'Vincent Nickel', role: 'admin', active: true, lastSeen: NOW };
  db['members/tadm'] = { username: 'lee', name: 'Lee Admin', role: 'admin', active: true };
  db['config/billing'] = { price: 49, foundingPrice: 29 };
  db['hiring/inf/items/MAYA'] = { name: 'Maya Torres', handle: 'mayasells', platform: 'Instagram', campaign: 'winter-push', contact: '', createdAt: NOW - 20 * DAY };
  db['hiring/inf/items/JBLAKE'] = { name: 'Jordan Blake', handle: 'jblake', platform: 'TikTok', campaign: '', contact: '', createdAt: NOW - 20 * DAY };
  db['hiring/stats/items/MAYA'] = { v: 40, at: NOW };
  db['hiring/stats/items/JBLAKE'] = { v: 10, at: NOW };
  db['hiring/apps/items/a1'] = app('a1', { firstName: 'Ava', lastName: 'Martinez', refCode: 'MAYA', campaign: 'winter-push', utmSource: 'instagram', referrerHost: 'l.instagram.com', createdAt: NOW - 2 * 3600000, fitNote: 'Five years on the phones.\nI want private markets.', experience: '5+ years', licenses: ['SIE', 'Series 7'], resumeFile: { path: 'hiring/resumes/a1/Ava Resume.pdf', name: 'Ava Resume.pdf', size: 92160, type: 'application/pdf' } });
  db['hiring/apps/items/a2'] = app('a2', { firstName: 'Liam', lastName: 'Chen', refCode: 'MAYA', workSetting: 'Remote', officeLocation: 'Anywhere in the U.S.', createdAt: NOW - 1 * DAY, experience: 'Under 1 year' });
  db['hiring/apps/items/a3'] = app('a3', { firstName: 'Noah', lastName: 'Patel', refCode: 'JBLAKE', status: 'Approved', createdAt: NOW - 3 * DAY, statusHistory: [{ status: 'Approved', at: NOW - 2 * DAY }] });
  db['hiring/apps/items/a4'] = app('a4', { firstName: 'Sofia', lastName: 'Rossi', refCode: '', status: 'Interview requested', createdAt: NOW - 9 * DAY, updatedAt: NOW - 5 * DAY });
  db['hiring/apps/items/a5'] = app('a5', { firstName: '<img src=x onerror="window.__xss=1">', lastName: 'Zed', refCode: 'ZOE22', status: 'Rejected', createdAt: NOW - 12 * DAY });
  return db;
}

(async () => {
  const br = await chromium.launch();
  async function open(c, sess, db) {
    const ctx = await br.newContext({ viewport: { width: c.w, height: c.h || 844 }, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/New_York' });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.clock.install({ time: new Date(NOW) });
    await page.route(/gstatic\.com\/firebasejs|fonts\.googleapis/, r => r.abort());
    await page.route(/api\.github\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"workflow_runs":[]}' }));
    await page.goto(BASE + '#mockbench'); await page.waitForTimeout(500);
    await page.evaluate(([db, sess]) => { localStorage.clear(); localStorage.setItem('vpex_cmd_prefs', '{"view":"panels"}'); localStorage.setItem('vpex_mockbench', '1'); localStorage.setItem('__mockfs', JSON.stringify(db));
      localStorage.setItem('__mockauth', JSON.stringify({ 'vincent@dovetail-f863c.firebaseapp.com': { uid: 'vOwn', pw: 'testpass1' }, 'lee@dovetail-f863c.firebaseapp.com': { uid: 'tadm', pw: 'testpass1' } }));
      sessionStorage.setItem('__mocksess', JSON.stringify({ uid: sess.uid, email: sess.email })); }, [db, sess]);
    await page.goto(BASE + '?go=1'); await page.waitForTimeout(3200);
    return { ctx, page, errs };
  }
  const OWNER = { uid: 'vOwn', email: 'vincent@dovetail-f863c.firebaseapp.com' };
  const ev = (page, f, a) => page.evaluate(f, a);
  const txt = (page, sel) => ev(page, (s) => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
  const fs = (page) => ev(page, () => JSON.parse(localStorage.getItem('__mockfs') || '{}'));
  const rows = (page) => ev(page, () => [...document.querySelectorAll('#cx-hiring .cx-hires .cx-tr:not(.cx-th)')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));

  for (const c of [{ w: 390, n: 'phone' }, { w: 1280, h: 860, n: 'desktop' }]) {
    const tag = ' (' + c.n + ')';
    let { ctx, page, errs } = await open(c, OWNER, seed());
    await ev(page, () => document.getElementById('cmdBtn').click()); await page.waitForTimeout(1800);
    check('Hiring section is in Command' + tag, await ev(page, () => !!document.getElementById('cx-hiring') && !document.getElementById('cx-hiring').hidden));
    check('Hiring is in the section list' + tag, await ev(page, () => !!document.querySelector('#cmd [data-cx-go="hiring"]')));
    const h = await txt(page, '#cx-hiring');
    check('KPIs: 2 new, 1 in interviews, 1 approved, 5 total' + tag, /New to review\s*2/.test(h) && /In interviews\s*1/.test(h) && /Approved\s*1/.test(h) && /All applicants\s*5/.test(h), h.slice(0, 300));
    check('KPIs: 3 this week' + tag, /This week\s*3/.test(h), h.slice(0, 300));
    let r = await rows(page);
    check('all 5 applicants listed, newest first' + tag, r.length === 5 && /^Ava Martinez/.test(r[0]) && /^Liam Chen/.test(r[1]), r);
    check('source names the influencer' + tag, /Maya Torres/.test(r[0]), r[0]);
    check('unknown code says so' + tag, r.some(x => /Code ZOE22/.test(x)), r);
    check('a name with markup shows as text, never runs' + tag, await ev(page, () => !window.__xss && [...document.querySelectorAll('#cx-hiring .cx-hires b')].some(b => /<img src=x/.test(b.textContent))));
    check('unread applicants are marked' + tag, await ev(page, () => document.querySelectorAll('#cx-hiring .cx-tr.new').length === 5));
    // Needs you
    const needs = await ev(page, () => [...document.querySelectorAll('#cx-needs .cx-in b')].map(b => b.innerText));
    check('Needs you: 2 new applicants to review' + tag, needs.some(t => /^2 new applicants to review$/.test(t)), needs);
    check('Needs you: an interview request waiting' + tag, needs.some(t => /^1 interview request not scheduled yet$/.test(t)), needs);
    // filters
    await ev(page, () => document.querySelector('#cx-hiring [data-cx-hire-st="Approved"]').click()); await page.waitForTimeout(250);
    r = await rows(page); check('Approved filter' + tag, r.length === 1 && /^Noah Patel/.test(r[0]), r);
    await ev(page, () => document.querySelector('#cx-hiring .cx-hire-st [data-cx-hire-st="all"]').click()); await page.waitForTimeout(250);
    await page.selectOption('#cxHireSrc', 'MAYA'); await page.waitForTimeout(250);
    r = await rows(page); check('source filter: Maya\'s 2' + tag, r.length === 2 && r.every(x => /Maya/.test(x)), r);
    await page.selectOption('#cxHireSrc', 'direct'); await page.waitForTimeout(250);
    r = await rows(page); check('source filter: direct' + tag, r.length === 1 && /^Sofia Rossi/.test(r[0]), r);
    await page.selectOption('#cxHireSrc', 'all'); await page.waitForTimeout(150);
    await page.fill('#cxHireQ', 'liam'); await page.waitForTimeout(250);
    r = await rows(page); check('search' + tag, r.length === 1 && /^Liam/.test(r[0]), r);
    check('search keeps focus while typing' + tag, await ev(page, () => document.activeElement && document.activeElement.id === 'cxHireQ'));
    await page.fill('#cxHireQ', ''); await page.waitForTimeout(150);
    await page.selectOption('#cxHireSort', 'exp'); await page.waitForTimeout(250);
    r = await rows(page); check('sort by experience' + tag, /^Ava Martinez/.test(r[0]) && /^Liam/.test(r[r.length - 1]), r);
    await page.selectOption('#cxHireSort', 'new'); await page.waitForTimeout(150);
    // the applicant sheet
    await ev(page, () => document.querySelector('#cx-hiring [data-cx-hire="a1"]').click()); await page.waitForTimeout(400);
    const sh = await txt(page, '#hrSheet');
    check('sheet: name, source, code, campaign' + tag, /Ava Martinez/.test(sh) && /Maya Torres/.test(sh) && /MAYA/.test(sh) && /winter-push/.test(sh) && /l\.instagram\.com/.test(sh), sh.slice(0, 400));
    check('sheet: contact, licenses, note' + tag, /a1@example\.com/.test(sh) && /\(732\) 555-0101/.test(sh) && /SIE, Series 7/.test(sh) && /private markets/.test(sh));
    check('list marks who attached a resume' + tag, await ev(page, () => !!document.querySelector('#cx-hiring [data-cx-hire="a1"] .cx-res') && !document.querySelector('#cx-hiring [data-cx-hire="a2"] .cx-res')));
    check('sheet: resume file with name and size, opened through the private file store' + tag, /Ava Resume\.pdf · 90 KB/.test(sh) && await ev(page, () => !!document.getElementById('hrResume')));
    check('sheet: call, text, email' + tag, await ev(page, () => { const a = [...document.querySelectorAll('#hrSheet .hr-acts a')].map(x => x.getAttribute('href')); return a[0] === 'tel:7325550101' && a[1] === 'sms:7325550101' && a[2] === 'mailto:a1@example.com'; }));
    check('opened applicant is no longer marked new' + tag, await ev(page, () => !document.querySelector('#cx-hiring [data-cx-hire="a1"]').classList.contains('new')));
    await ev(page, () => document.querySelector('#hrSheet [data-hr-st="Interview scheduled"]').click()); await page.waitForTimeout(500);
    let d = await fs(page);
    check('status saved with history' + tag, d['hiring/apps/items/a1'].status === 'Interview scheduled' && d['hiring/apps/items/a1'].statusHistory.length === 1 && d['hiring/apps/items/a1'].statusHistory[0].status === 'Interview scheduled', d['hiring/apps/items/a1']);
    check('sheet redraws: interview time field shows' + tag, await ev(page, () => { const x = document.querySelector('#hrSheet .hr-iv'); return !!x && !x.hidden; }));
    await page.fill('#hrIv', '2026-12-04T10:30'); await ev(page, () => document.getElementById('hrIvSave').click()); await page.waitForTimeout(400);
    await page.fill('#hrNotes', 'Strong opener. Bring to Raleigh?'); await ev(page, () => document.getElementById('hrNoteSave').click()); await page.waitForTimeout(400);
    d = await fs(page);
    check('interview time and note saved' + tag, d['hiring/apps/items/a1'].interviewAt === '2026-12-04T10:30' && d['hiring/apps/items/a1'].notes === 'Strong opener. Bring to Raleigh?', d['hiring/apps/items/a1']);
    check('history lists applied and the change' + tag, /Applied/.test(await txt(page, '#hrSheet .hr-tl')) && /Interview scheduled/.test(await txt(page, '#hrSheet .hr-tl')));
    await ev(page, () => document.getElementById('featClose').click()); await page.waitForTimeout(300);
    check('list shows the new status' + tag, /Interview scheduled/.test((await rows(page))[0]));
    // delete needs two taps
    await ev(page, () => document.querySelector('#cx-hiring [data-cx-hire="a5"]').click()); await page.waitForTimeout(300);
    await ev(page, () => document.getElementById('hrDel').click()); await page.waitForTimeout(200);
    check('delete asks again first' + tag, !!(await fs(page))['hiring/apps/items/a5'] && /Tap again/.test(await txt(page, '#hrDel')));
    await ev(page, () => document.getElementById('hrDel').click()); await page.waitForTimeout(500);
    check('deleted' + tag, !(await fs(page))['hiring/apps/items/a5'] && (await rows(page)).length === 4);
    // influencers
    await ev(page, () => document.querySelector('[data-cx-hire-tab="inf"]').click()); await page.waitForTimeout(300);
    const inf = await ev(page, () => [...document.querySelectorAll('#cx-hiring .cx-infs li')].map(li => li.innerText.replace(/\s+/g, ' ')));
    check('influencers: Maya first, 40 visits, 2 applied, 1 interview, 5% applied' + tag, /Maya Torres MAYA/.test(inf[0] || '') && /40 visits/.test(inf[0]) && /2 applied/.test(inf[0]) && /1 interviews/.test(inf[0]) && /5% of visitors applied/.test(inf[0]), inf);
    check('influencers: Jordan 1 approved' + tag, /Jordan Blake/.test(inf[1] || '') && /1 approved/.test(inf[1]), inf);
    await ev(page, () => [...document.querySelectorAll('#cx-hiring button')].find(b => /Add an influencer/.test(b.innerText)).click()); await page.waitForTimeout(300);
    await page.fill('#hrInName', 'Chris Okafor'); await page.fill('#hrInHandle', '@chrisok'); await page.waitForTimeout(100);
    check('code suggested from the handle' + tag, await ev(page, () => document.getElementById('hrInCode').value === 'CHRISOK'));
    await page.fill('#hrInCamp', 'Jan Push'); await ev(page, () => document.getElementById('hrInSave').click()); await page.waitForTimeout(500);
    d = await fs(page);
    check('influencer saved under their code' + tag, d['hiring/inf/items/CHRISOK'] && d['hiring/inf/items/CHRISOK'].name === 'Chris Okafor' && d['hiring/inf/items/CHRISOK'].handle === 'chrisok' && d['hiring/inf/items/CHRISOK'].campaign === 'jan-push', d['hiring/inf/items/CHRISOK']);
    await ev(page, () => [...document.querySelectorAll('#cx-hiring button')].find(b => /Add an influencer/.test(b.innerText)).click()); await page.waitForTimeout(300);
    await page.fill('#hrInName', 'Dup'); await page.fill('#hrInCode', 'MAYA'); await ev(page, () => document.getElementById('hrInSave').click()); await page.waitForTimeout(300);
    check('a taken code is refused' + tag, /taken/.test(await txt(page, '#hrInErr')));
    await ev(page, () => document.getElementById('featClose').click()); await page.waitForTimeout(200);
    await ev(page, () => { const li = [...document.querySelectorAll('#cx-hiring .cx-infs li')].find(x => /Maya/.test(x.innerText)); [...li.querySelectorAll('button')].find(b => /Applicants/.test(b.innerText)).click(); }); await page.waitForTimeout(300);
    r = await rows(page); check('Applicants from an influencer card filters to them' + tag, r.length === 2 && r.every(x => /Maya/.test(x)), r);
    await page.selectOption('#cxHireSrc', 'all'); await page.waitForTimeout(150);
    await ev(page, () => { window.__toasts = []; const t = document.getElementById('toast'); new MutationObserver(() => window.__toasts.push(t.innerText)).observe(t, { childList: true, subtree: true, characterData: true }); });
    // a new application arrives while Command is open (written from another tab, the way the server would)
    const p2 = await ctx.newPage(); await p2.goto(BASE.replace(/index\.html.*$/, 'robots.txt'));
    await p2.evaluate(([a]) => { const db = JSON.parse(localStorage.getItem('__mockfs')); db['hiring/apps/items/a9'] = a; localStorage.setItem('__mockfs', JSON.stringify(db)); }, [app('a9', { firstName: 'Harper', lastName: 'Lewis', refCode: 'JBLAKE', createdAt: NOW })]);
    await page.waitForTimeout(900);
    check('live: a new applicant appears at the top' + tag, /^Harper Lewis/.test((await rows(page))[0] || ''), await rows(page));
    check('live: a toast names them and the influencer' + tag, await ev(page, () => window.__toasts.some(t => /New applicant: Harper L\.\s+(· )?Jordan Blake/.test(t))), await ev(page, () => window.__toasts));
    check('live: Pulse logs it' + tag, /New applicant: Harper Lewis/.test(await txt(page, '#cx-pulse')));
    check('live: Needs you counts 2 new' + tag, await ev(page, () => [...document.querySelectorAll('#cx-needs .cx-in b')].some(b => /^2 new applicants to review$/.test(b.innerText))));
    await p2.close();
    // search palette finds applicants
    check('no sideways scroll' + tag, await ev(page, () => document.getElementById('cmd').scrollWidth <= innerWidth + 1));
    check('no page errors' + tag, errs.length === 0, errs);
    await ctx.close();
  }
  // ---- not the owner: no Command, and the database refuses hiring/ ----
  {
    const { ctx, page } = await open({ w: 1280 }, { uid: 'tadm', email: 'lee@dovetail-f863c.firebaseapp.com' }, seed());
    check('team admin: no Command button', await ev(page, () => { const b = document.getElementById('cmdBtn'); return !b || getComputedStyle(b).display === 'none'; }));
    check('team admin: #command does not open', await ev(page, () => { location.hash = '#command'; return true; }) && await page.waitForTimeout(800).then(() => ev(page, () => { const r = document.getElementById('cmd'); return !r || r.hidden; })));
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
