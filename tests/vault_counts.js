// VPEX regression check (vault_counts), build 2027-05-09.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/vault_counts.js
// A count of one reads singular where an owner looks at customers and offices:
//  - every demo's Vault customer card: "1 project" / "1 sale" / "1 deal" / "1 policy" / "1 advance" / "1 investment"
//    (it read "1 projects", "1 sales"... on every demo customer)
//  - the owner's Command Center: a one-rep office with one call and one lead reads "1 active rep", "1 call, 7 days",
//    "1 lead" in its detail and "1 call/7d", "1 lead" in the office list; bigger counts stay plural
//  - solar demo: a customer whose system already has a battery isn't due a "Battery add-on" and isn't marked
//    interested in one
// Plus no sideways scroll and no page errors.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const ONE = { solar: 'project', auto: 'sale', realestate: 'deal', insurance: 'policy', mca: 'advance', investments: 'investment' };
const RUNS = [['solar', 390, 'dark'], ['auto', 390, 'light'], ['realestate', 1280, 'light'], ['insurance', 390, 'dark'], ['mca', 1280, 'dark'], ['investments', 390, 'light'], ['solar', 1280, 'light']];
const NOW = Date.parse('2026-12-28T15:30:00Z');
const DAY = 864e5;
const ny = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

(async () => {
  const br = await chromium.launch();
  for (const [ind, w, sch] of RUNS) {
    const tag = `${ind} ${w} ${sch}`;
    const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 900 }, colorScheme: sch, isMobile: w < 500, hasTouch: w < 500, timezoneId: 'America/New_York' });
    await ctx.clock.install({ time: new Date('2026-12-28T10:30:00-05:00') });
    const pg = await ctx.newPage(); const errs = [];
    pg.on('pageerror', e => errs.push(e.message.slice(0, 160)));
    await pg.route(/gstatic\.com\/firebasejs|fonts\.(googleapis|gstatic)|cloudfunctions|googletagmanager/, r => r.abort());
    await pg.goto(BASE + '#demo-' + ind); await pg.waitForTimeout(2800);
    await pg.evaluate(() => document.querySelector('#viewTabs [data-view="vault"]').click()); await pg.waitForTimeout(500);
    const names = await pg.evaluate(() => [...document.querySelectorAll('.va-row:not(.static)')].map(b => b.innerText.split('\n')[0].trim()));
    check(`${tag}: Reach out lists customers`, names.length >= 3, names);
    let cards = 0;
    for (const n of names) {
      await pg.evaluate(n => { const b = [...document.querySelectorAll('.va-row:not(.static)')].find(x => x.innerText.startsWith(n)); b && b.click(); }, n);
      await pg.waitForTimeout(350);
      const st = await pg.evaluate(() => { const m = [...document.querySelectorAll('.modal-overlay.show')].pop(); if (!m) return null;
        const d = [...m.querySelectorAll('.coach-stats > div')][1]; return d ? { n: d.querySelector('b').innerText.trim(), l: d.querySelector('span').innerText.trim(), all: m.innerText.replace(/\s+/g, ' ') } : null; });
      if (!st) { check(`${tag}: ${n}'s card opens`, false); continue; }
      cards++;
      check(`${tag}: ${n}'s card: "${st.n} ${st.l}" agrees in number`, st.n === '1' ? st.l === ONE[ind] : st.l === ONE[ind].replace(/y$/, 'ie') + 's', st);
      check(`${tag}: ${n}'s card never says "1 …s"`, !/(^|[^\d.,$])1 (projects|sales|deals|policies|advances|investments)\b/.test(st.all), st.all.slice(0, 300));
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
      await pg.evaluate(() => { const m = [...document.querySelectorAll('.modal-overlay.show')].pop(); const x = m && m.querySelector('#vClose'); x && x.click(); }); await pg.waitForTimeout(150);
    }
    check(`${tag}: opened every customer card`, cards === names.length, { cards, names });
    if (ind === 'solar') {
      const v = await pg.evaluate(() => { const fs = JSON.parse(localStorage.getItem('__mockfs') || '{}');
        return Object.keys(fs).filter(k => /vault\/dv\d$/.test(k)).map(k => ({ n: fs[k].name, deal: fs[k].investments[0].deal, kd: (fs[k].keyDates || []).map(d => d.label), i: fs[k].interests })); });
      const bat = v.filter(c => /battery/i.test(c.deal));
      check(`${tag}: two customers already have a battery`, bat.length === 2, v);
      check(`${tag}: no battery owner is due a "Battery add-on"`, bat.every(c => !c.kd.includes('Battery add-on') && !/battery/i.test(c.i)), bat);
      check(`${tag}: a customer without a battery still gets the add-on date`, v.some(c => !/battery/i.test(c.deal) && c.kd.includes('Battery add-on')), v);
    }
    check(`${tag}: no sideways scroll`, await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    check(`${tag}: no page errors`, !errs.length, errs);
    if (process.env.SHOTS && w === 390) await pg.screenshot({ path: `${process.env.SHOTS}/vc-${ind}-${sch}.png` });
    await ctx.close();
  }

  // ---- the owner's Command Center: a one-rep office with one call and one lead, next to a bigger one ----
  const db = {};
  db['members/vOwn'] = { username: 'vincent', name: 'Vincent Nickel', role: 'admin', active: true, lastSeen: NOW };
  db['config/billing'] = { price: 49, foundingPrice: 29 };
  db['agents/cfg/items/plan'] = { auto: false };
  const off = (id, name, reps, calls, leads) => {
    db['offices/' + id] = { name, industry: 'solar', ownerUid: id + '0', createdAt: NOW - 5 * DAY, invite: 'abc123xyz', locked: false, plan: 'trial', trialEnds: NOW + 9 * DAY };
    for (let k = 0; k < reps; k++) db['offices/' + id + '/members/' + id + k] = k === 0 ? { username: 'boss', name: 'Kim Lo', role: 'admin', active: true, lastSeen: NOW - 3600000 } : { name: 'Rep ' + k, role: 'rep', active: true };
    db['offices/' + id + '/callDays/n_' + ny(NOW - DAY)] = { c: calls };
    const L = {}; for (let k = 0; k < leads; k++) L['l' + k] = { name: 'Lead ' + k }; db['offices/' + id + '/leadChunks/c001'] = { leads: L };
  };
  off('onerep', 'Onerep Solar', 1, 1, 1);
  off('bigco', 'Bigco Solar', 4, 120, 2);
  for (const c of [{ w: 390, n: 'phone' }, { w: 1280, h: 860, n: 'desktop' }]) {
    const tag = ' (' + c.n + ')';
    const ctx = await br.newContext({ viewport: { width: c.w, height: c.h || 844 }, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/New_York' });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.clock.install({ time: new Date(NOW) });
    await page.route(/gstatic\.com\/firebasejs|fonts\.googleapis/, r => r.abort());
    await page.route(/api\.github\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"workflow_runs":[]}' }));
    await page.goto(BASE + '#mockbench'); await page.waitForTimeout(500);
    await page.evaluate((db) => { localStorage.clear(); localStorage.setItem('vpex_cmd_prefs', '{"view":"panels"}'); localStorage.setItem('vpex_mockbench', '1'); localStorage.setItem('__mockfs', JSON.stringify(db));
      localStorage.setItem('__mockauth', JSON.stringify({ 'vincent@dovetail-f863c.firebaseapp.com': { uid: 'vOwn', pw: 'testpass1' } }));
      sessionStorage.setItem('__mocksess', JSON.stringify({ uid: 'vOwn', email: 'vincent@dovetail-f863c.firebaseapp.com' })); }, db);
    await page.goto(BASE + '?go=1'); await page.waitForTimeout(3200);
    await page.evaluate(() => document.getElementById('cmdBtn').click()); await page.waitForTimeout(1800);
    const row = (name) => page.evaluate(n => { const o = [...document.querySelectorAll('#cx-offices .cx-off')].find(x => x.innerText.includes(n)); const r = o && o.querySelector('.cx-off-n'); return r ? r.innerText.replace(/\s+/g, ' ') : ''; }, name);
    const r1 = await row('Onerep Solar'), r2 = await row('Bigco Solar');
    check('command: one-rep office row reads "1 rep · 1 call/7d · 1 lead"' + tag, /\b1 rep\b/.test(r1) && /\b1 call\/7d/.test(r1) && /\b1 lead\b/.test(r1) && !/\b1 (reps|calls|leads)\b/.test(r1), r1);
    check('command: bigger office stays plural' + tag, /\b4 reps\b/.test(r2) && /\b120 calls\/7d/.test(r2) && /\b2 leads\b/.test(r2), r2);
    await page.evaluate(() => { [...document.querySelectorAll('#cx-offices .cx-off-name')].forEach(b => { if (/Onerep/.test(b.textContent)) b.click(); }); }); await page.waitForTimeout(500);
    const det = await page.evaluate(() => { const s = [...document.querySelectorAll('.cxd-stats')].pop(); return s ? s.innerText.replace(/\s+/g, ' ') : ''; });
    check('command: office detail reads "1 active rep", "1 call, 7 days", "1 lead"' + tag, /\b1 active rep\b/.test(det) && /\b1 call, 7 days/.test(det) && /\b1 lead\b/.test(det) && !/\b1 (active reps|calls|leads)\b/.test(det), det);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    await page.evaluate(() => { [...document.querySelectorAll('#cx-offices .cx-off-name')].forEach(b => { if (/Bigco/.test(b.textContent)) b.click(); }); }); await page.waitForTimeout(500);
    const det2 = await page.evaluate(() => { const s = [...document.querySelectorAll('.cxd-stats')].pop(); return s ? s.innerText.replace(/\s+/g, ' ') : ''; });
    check('command: bigger office detail stays plural' + tag, /\b4 active reps\b/.test(det2) && /\b120 calls, 7 days/.test(det2) && /\b2 leads\b/.test(det2), det2);
    check('command: no sideways scroll' + tag, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    check('command: no page errors' + tag, !errs.length, errs.slice(0, 3));
    await ctx.close();
  }
  await br.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
