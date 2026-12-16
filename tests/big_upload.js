// VPEX regression check (big_upload): a list of thousands uploaded on one device reaches the whole team.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/big_upload.js
// Runs the real app on the in-page backend (#mockbench), signed in to an office (10 leads per record):
// 1. The phone uploads 1,200 leads. Every one is in the database within seconds, and the office computer shows all of them
//    (a 4,249-lead list once reached the computer as 349: the phone rewrote its whole saved copy once per record, ~850
//    times at up to 5 MB, and froze or crashed before the rest was sent).
// 2. This device's saved copy is written a handful of times for the whole upload, not once per record.
// 3. New records are made in one write each (they used to be asked to update first, come back "not found", then made).
// 4. While it saves, the pill counts ("Saving 400 of 1,200…"), and it says when the whole list is saved.
// 5. A browser whose storage is too small for the list still saves everything else, with the unconfirmed leads kept by name.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const now = Date.now();
const N = 1200;
const FN = 'Aaron Brian Carlos Dmitri Elena Farid Grace Hiro Imani Jonas Keira Liam Mateo Nadia Omar Priya Quinn Rafael Sofia Tariq Uma Victor Wendy Xavier Yusuf Zara Alan Beth Cyrus Dana Eli Fiona Gavin Hana Ivan Jade Kofi Lena Marco Nina'.split(' ');
const LN = 'Abbott Baker Castillo Dorsey Ellison Fong Gupta Hale Ibarra Jensen Kowalski Lindqvist Mbeki Novak Okafor Petrov Quintero Rossi Sato Tran Underwood Varga Whitfield Xu Yilmaz Zeller Ames Brandt Cohen Duarte Engel Farrow Grimes Holt Iqbal Joyce Kerr Lowe Moreno Nash'.split(' ');
const CSV = 'Name,Phone,Email,Title,City,State\n' + Array.from({ length: N }, (_, i) =>
  `${FN[i % 40]} ${LN[Math.floor(i / 40) % 40]},(732) ${String(5000000 + i * 7).replace(/^(\d{3})(\d{4})$/, '$1-$2')},doc${i}@example.com,Internal Medicine,Town${i},NJ`).join('\n') + '\n';
const db0 = () => ({
  'offices/acme': { name: 'Acme Insurance', industry: 'insurance', plan: 'trial', trialEnds: now + 5 * 864e5, ownerUid: 'a1', createdAt: now, invite: 'abc123xyz', locked: false },
  'offices/acme/members/a1': { username: 'boss', name: 'Dana Cruz', role: 'admin', active: true },
  'offices/acme/leadChunks/_team': { roster: [{ uid: 'a1', name: 'Dana Cruz', role: 'admin', active: true }] },
  'offices/acme/leadChunks/c001': { leads: { L1: { name: 'Lead One', phone: '7325551001', status: 'pending', seq: 1 } } },
});
const AUTH = { 'boss@acme.vpex.app': { uid: 'a1', pw: 'testpass1' } };
const KEY = 'vpex_team_a1';
async function open(ctx, w, fresh, init) {
  const page = await ctx.newPage(); await page.setViewportSize({ width: w, height: 900 });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.errs = errs;
  await page.route(/gstatic\.com\/firebasejs|fonts\.googleapis/, r => r.abort());
  await page.addInitScript(([KEY, init]) => {
    const o = Storage.prototype.setItem; window.__saves = 0;
    Storage.prototype.setItem = function (k, v) {
      if (k === KEY) { window.__saves++; if (window.__quota && v.length > window.__quota) throw new DOMException('full', 'QuotaExceededError'); }
      return o.call(this, k, v);
    };
    if (init) (new Function(init))();
  }, [KEY, init || '']);
  await page.goto(BASE + '#mockbench'); await page.waitForTimeout(300);
  await page.evaluate(([db, auth, fresh]) => { localStorage.setItem('vpex_mockbench', '1'); if (fresh) localStorage.setItem('__mockfs', JSON.stringify(db)); localStorage.setItem('__mockauth', JSON.stringify(auth));
    localStorage.setItem('vpex_office', 'acme'); sessionStorage.setItem('__mocksess', JSON.stringify({ uid: 'a1', email: 'boss@acme.vpex.app' })); }, [db0(), AUTH, fresh]);
  await page.goto(BASE + '?o=acme'); await page.waitForTimeout(2600);
  return page;
}
const server = p => p.evaluate(() => { const fs = JSON.parse(localStorage.getItem('__mockfs') || '{}'); let n = 0, docs = 0; for (const k in fs) if (/^offices\/acme\/leadChunks\/c/.test(k)) { docs++; n += Object.keys(fs[k].leads || {}).length; } return { n, docs }; });
const appLeads = p => p.evaluate(() => window.__mockLeads().length);
const pill = p => p.evaluate(() => (document.getElementById('savePill') || {}).textContent || '');
const toastTxt = p => p.evaluate(() => [...document.querySelectorAll('.toast, #toast')].map(t => t.textContent).join(' | '));
async function upload(page) {
  await page.evaluate(() => document.querySelector('#addLeadsBtn').click()); await page.waitForTimeout(300);
  await page.setInputFiles('#leadFileInput', { name: 'doctors.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await page.waitForFunction(() => window.__mockImp && window.__mockImp(), null, { timeout: 120000 });
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.__saves = 0; window.__mockWrites = 0; });
  await page.evaluate(() => document.getElementById('submitUpload').click());
}

(async () => {
  const br = await chromium.launch();

  // ---------- 1-4: the phone uploads, the computer gets every lead ----------
  {
    const ctx = await br.newContext({ timezoneId: 'America/New_York' });
    const phone = await open(ctx, 390, true, 'window.__mockLatency = 40;');
    check('office starts with one lead', (await appLeads(phone)) === 1, await appLeads(phone));
    await upload(phone);
    const t0 = Date.now(); let seen = [], done = -1;
    while (Date.now() - t0 < 60000) {
      const p = await pill(phone); if (seen[seen.length - 1] !== p) seen.push(p);
      if ((await server(phone)).n === N + 1 && !/Saving/.test(p)) { done = Date.now() - t0; break; }
      await sleep(150);
    }
    const sv = await server(phone);
    check('every uploaded lead is in the database', sv.n === N + 1, sv);
    check('…within 60 seconds', done > 0, { done, seen });
    check('the phone has the whole list', (await appLeads(phone)) === N + 1, await appLeads(phone));
    const saves = await phone.evaluate(() => window.__saves);
    check('this device\'s copy is written a handful of times, not once per record', saves <= 40, { saves, records: sv.docs });
    const writes = await phone.evaluate(() => window.__mockWrites);
    check('each new record is made in one write', writes <= sv.docs + 15, { writes, records: sv.docs });
    check('the pill counted the leads while they saved', seen.some(t => new RegExp('Saving [\\d,]+ of ' + N.toLocaleString('en-US')).test(t)), seen);
    check('…and ends Synced', /Synced/.test(await pill(phone)), await pill(phone));
    check('it says when the whole list is saved', new RegExp('All ' + N.toLocaleString('en-US') + ' leads from .* saved to your team').test(await toastTxt(phone)), await toastTxt(phone));
    const pc = await open(ctx, 1440, false);
    await pc.waitForTimeout(1500);
    check('the office computer shows every lead', (await appLeads(pc)) === N + 1, await appLeads(pc));
    check('no page errors', !phone.errs.length && !pc.errs.length, phone.errs.concat(pc.errs));
    await ctx.close();
  }

  // ---------- 5: a browser too small to hold the unconfirmed list ----------
  {
    const ctx = await br.newContext({ timezoneId: 'America/New_York' });
    const phone = await open(ctx, 390, true, 'window.__mockLatency = 1500;');
    await phone.evaluate(() => { window.__quota = 200000; });
    await upload(phone);
    await sleep(700);
    const st = await phone.evaluate(KEY => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return 'unreadable'; } }, KEY);
    const ids = st && st.unsaved ? Object.keys(st.unsaved) : [];
    check('the saved copy is still written when the full list doesn\'t fit', st && typeof st === 'object', st);
    check('…with the unconfirmed leads kept by name', ids.length >= N && ids.every(id => !st.unsaved[id].p), { n: ids.length });
    check('…and the settings still saved', st && st.queueOrder !== undefined, st && Object.keys(st));
    const t0 = Date.now();
    while (Date.now() - t0 < 60000 && (await server(phone)).n < N + 1) await sleep(300);
    check('the whole list still reaches the database', (await server(phone)).n === N + 1, await server(phone));
    check('no page errors (small storage)', !phone.errs.length, phone.errs);
    await ctx.close();
  }

  await br.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
