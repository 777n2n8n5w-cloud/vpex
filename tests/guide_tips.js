// VPEX regression check (guide_tips). Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then NODE_PATH=<dir with playwright> node tests/guide_tips.js
// Getting started: a guide of short tours (one per part of VPEX) played on the real screens with the user's own leads,
// progress saved, replayable from Settings › Look & app › Guide & tips. Tips: one at a time, fitted to what the person is
// doing, shown once, dismissable, listed to read again, and switched off with one tick.
const { chromium } = require('playwright');
const BASE = (process.env.BASE || 'http://127.0.0.1:8765/index.html');
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 500)); } };
async function open(br, c) {
  const ctx = await br.newContext({ viewport: { width: c.w, height: 844 }, colorScheme: c.s, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/New_York' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.clock.install({ time: new Date('2026-10-20T15:00:00Z') });
  await page.route(/gstatic\.com\/firebasejs|fonts\.googleapis/, r => r.abort());
  await page.goto(BASE + '#demo-insurance'); await page.waitForTimeout(2500);
  return { ctx, page, errs };
}
const click = (page, sel) => page.evaluate(s => { const el = document.querySelector(s); if (!el) throw new Error('missing ' + s); el.click(); }, sel);
(async () => {
  const br = await chromium.launch();
  for (const c of [{ n: 'phone', w: 390, s: 'dark' }, { n: 'desk', w: 1280, s: 'light' }]) {
    const { ctx, page, errs } = await open(br, c);
    // Settings › Look & app › Guide & tips opens the guide
    await page.evaluate(() => document.getElementById('menuBtn').click()); await page.waitForTimeout(300);
    check(c.n + ' the Settings row is called Guide & tips', /Guide & tips/.test(await page.evaluate(() => document.getElementById('openTourBtn').textContent)));
    await page.evaluate(() => document.getElementById('openTourBtn').click()); await page.waitForTimeout(600);
    let hub = await page.evaluate(() => document.getElementById('featModalBody').innerText);
    check(c.n + ' the guide says what VPEX is and lists every part', /power dialer and CRM/.test(hub) && ['Make your first call', 'Add and import leads', 'Your list', 'Follow-ups and tasks', 'Lead cards and your pipeline', 'Help on every call', 'Track your results', 'Run your team', 'Make it yours'].every(t => hub.includes(t)) && /0 of 9 done/.test(hub), hub.slice(0, 600));
    check(c.n + ' the guide fits the screen', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    // play the first chapter on the real screen, with a real lead's name
    await click(page, '#gdStart'); await page.waitForTimeout(900);
    const lead = await page.evaluate(() => document.querySelector('.lead-name[data-open-lead]').textContent.trim());
    let card = await page.evaluate(() => ({ t: document.getElementById('tourT').textContent, b: document.getElementById('tourB').textContent, hole: document.querySelector('.tour-hole').getBoundingClientRect().width }));
    check(c.n + ' a tour lights up the real screen and uses the lead\'s name', card.t === 'Your next lead, picked for you' && card.b.includes(lead.split(' ')[0]) && card.hole > 50, card);
    check(c.n + ' the tour card is a labelled dialog with focus', await page.evaluate(() => { const d = document.querySelector('.tour-card'); return d.getAttribute('role') === 'dialog' && document.activeElement === d; }));
    const inView = () => page.evaluate(() => { const r = document.querySelector('.tour-card').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; });
    check(c.n + ' the card stays on screen', await inView());
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500);
    card = await page.evaluate(() => document.getElementById('tourT').textContent);
    check(c.n + ' arrow keys step through it', card === 'One tap to call', card);
    for (let i = 0; i < 3; i++) { await page.evaluate(() => document.getElementById('tourNext').click()); await page.waitForTimeout(500); }
    check(c.n + ' Done closes it and marks the part done', await page.evaluate(() => !document.getElementById('tourLayer')));
    await page.evaluate(() => window.__openGuide()); await page.waitForTimeout(400);
    hub = await page.evaluate(() => document.getElementById('featModalBody').innerText);
    check(c.n + ' progress is saved', /1 of 9 done/.test(hub) && /Replay/.test(hub) && /Start: Add and import leads/.test(hub), hub.slice(0, 400));
    // a tour that opens a window closes it after; Escape leaves without marking done
    await page.evaluate(() => window.__gdPlay('leads')); await page.waitForTimeout(500);
    await page.evaluate(() => document.getElementById('tourNext').click()); await page.waitForTimeout(800);
    check(c.n + ' the import tour opens Add leads on the upload choices', await page.evaluate(() => document.getElementById('loadModal').classList.contains('show') && document.getElementById('tourT').textContent === 'Files and photos'));
    check(c.n + ' the tour sits above the open window', await page.evaluate(() => { const r = document.querySelector('.tour-card').getBoundingClientRect(); const e = document.elementFromPoint(r.left + 20, r.top + 20); return !!e && !!e.closest('.tour-card'); }));
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    check(c.n + ' Escape leaves the tour', await page.evaluate(() => !document.getElementById('tourLayer')));
    await page.evaluate(() => document.getElementById('closeLoadModal').click());
    await page.evaluate(() => window.__openGuide()); await page.waitForTimeout(300);
    check(c.n + ' …without marking that part done', /1 of 9 done/.test(await page.evaluate(() => document.getElementById('featModalBody').innerText)));
    await page.evaluate(() => document.getElementById('gdLater').click()); await page.waitForTimeout(200);
    // every chapter plays to the end without errors
    for (const ch of ['list', 'follow', 'crm', 'help', 'track', 'team', 'yours']) {
      await page.evaluate(ch => window.__gdPlay(ch), ch);
      for (let i = 0; i < 8; i++) { await page.waitForTimeout(450); if (!(await page.evaluate(() => !!document.getElementById('tourLayer')))) break; check(c.n + ' ' + ch + ' card on screen', await inView()); await page.evaluate(() => document.getElementById('tourNext').click()); }
      await page.waitForTimeout(500);
      check(c.n + ' ' + ch + ' tour ends with every window closed', await page.evaluate(() => !document.getElementById('tourLayer') && !document.querySelector('.modal-overlay.show')), await page.evaluate(() => [...document.querySelectorAll('.modal-overlay.show')].map(m => m.id)));
    }
    // tips
    await page.evaluate(() => { window.__tipsTest = true; for (let i = 0; i < 5; i++) window.__tipEvent('outcome', { k: 'noanswer' }); });
    await page.evaluate(() => window.__tipCheck()); await page.waitForTimeout(400);
    let tip = await page.evaluate(() => (document.getElementById('tipCard') || {}).innerText || '');
    check(c.n + ' a tip shows, fitted to what just happened', tip.length > 20 && /tip/i.test(tip), tip);
    const firstTip = tip.split('\n')[1];
    check(c.n + ' the tip fits the screen', await page.evaluate(() => { const r = document.getElementById('tipCard').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
    await page.evaluate(() => document.querySelector('[data-tip-ok]').click()); await page.waitForTimeout(200);
    await page.evaluate(() => window.__tipCheck()); await page.waitForTimeout(300);
    tip = await page.evaluate(() => (document.getElementById('tipCard') || {}).innerText || '');
    check(c.n + ' a tip isn\'t shown twice', !tip.includes(firstTip), [firstTip, tip]);
    await page.evaluate(() => { const x = document.querySelector('[data-tip-off]'); if (x) x.click(); });
    // the list of tips, and turning them off
    await page.evaluate(() => window.__openGuide()); await page.waitForTimeout(300);
    await click(page, '#gdTipsAll'); await page.waitForTimeout(300);
    const list = await page.evaluate(() => document.getElementById('featModalBody').innerText);
    check(c.n + ' every tip can be read again', /Seen/.test(list) && /Not yet/.test(list) && /Getting started/.test(list), list.slice(0, 300));
    await page.evaluate(() => document.querySelector('[data-tl="opener"]').click()); await page.waitForTimeout(500);
    check(c.n + ' opening a tip from the list shows it', /strong first 10 seconds/.test(await page.evaluate(() => (document.getElementById('tipCard') || {}).innerText || '')));
    await page.evaluate(() => document.querySelector('[data-tip-ok]').click());
    await page.evaluate(() => window.__openGuide()); await page.waitForTimeout(300);
    await page.evaluate(() => { const e = document.getElementById('gdTipsOn'); e.checked = false; e.dispatchEvent(new Event('change')); }); await page.waitForTimeout(200);
    await page.evaluate(() => document.getElementById('gdLater').click()); await page.waitForTimeout(200);
    await page.evaluate(() => window.__tipCheck()); await page.waitForTimeout(300);
    check(c.n + ' turned off: no tips', await page.evaluate(() => !document.getElementById('tipCard')));
    check(c.n + ' no page errors', errs.length === 0, errs);
    await ctx.close();
  }
  await br.close();
  console.log(`guide_tips: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
