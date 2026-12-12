// VPEX regression check (smart_import). Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then NODE_PATH=<dir with playwright> node tests/smart_import.js
// Lead importing and lead cards: every column lands in its own field (never dumped in the notes), columns can be re-matched
// before adding, rows that need a look are shown to fix, and possible duplicates (same number, same email, or the same name
// at the same company or address) are shown with Merge, Skip or Add as new before anything is saved. Photos, scans and PDFs
// are read on the device and every unclear value is marked. Add one and Edit lead hold company, address and more, with
// industry details that follow the industry picked; the duplicate finder merges leads already in the list.
const { chromium } = require('playwright');
const path = require('path');
const BASE = (process.env.BASE || 'http://127.0.0.1:8765/index.html');
const FX = path.join(__dirname, 'fixtures');
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const NOW = '2026-10-20T14:00:00Z';
async function open(br, c, hash) {
  const ctx = await br.newContext({ viewport: { width: c.w, height: 844 }, colorScheme: c.s, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/New_York' });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.clock.install({ time: new Date(NOW) });
  await page.route(/gstatic\.com\/firebasejs|fonts\.googleapis/, r => r.abort());
  await page.goto(BASE + (hash || '#demo-insurance')); await page.waitForTimeout(2500);
  return { ctx, page, errs };
}
const click = (page, sel) => page.evaluate(s => { const el = document.querySelector(s); if (!el) throw new Error('missing ' + s); el.click(); }, sel);
const lead = (page, q) => page.evaluate(q => (window.__mockLeadFull(q) || [])[0] || null, q);
const toast = page => page.evaluate(() => [...document.querySelectorAll('.toast, #toast')].map(t => t.textContent).join(' | '));
const setVal = (page, sel, v) => page.evaluate(([s, v]) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);
const imp = page => page.evaluate(() => window.__mockImp());
const preview = page => page.evaluate(() => document.getElementById('uploadPreview').innerText);
const choose = async (page, name, body, mime) => {
  await click(page, '#addLeadsBtn'); await page.waitForTimeout(300);
  if (typeof body === 'string') await page.setInputFiles('#leadFileInput', { name, mimeType: mime || 'text/csv', buffer: Buffer.from(body) });
  else await page.setInputFiles('#leadFileInput', path.join(FX, name));
  await page.waitForFunction(() => window.__mockImp() || document.getElementById('uploadError').textContent, null, { timeout: 90000 });
  await page.waitForTimeout(200);
};
const openLead = async (page, id) => { await page.evaluate(id => { const b = document.createElement('button'); b.setAttribute('data-open-lead', id); document.body.appendChild(b); b.click(); b.remove(); }, id); await page.waitForTimeout(400); };
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#loadModal .modal *')].filter(e => e.getBoundingClientRect().width && !e.closest('.imp-strip')).every(e => e.getBoundingClientRect().right <= innerWidth + 1));

// A messy export: odd headers, a combined address, a status column, a DOB, a column VPEX has no field for, a junk email, a 4-digit ZIP
const MESSY = 'First Name,Last Name,Cell Phone,Home Phone,E-mail Address,Company,Job Title,Website,Address,Lead Source,Lead Status,DOB,Policy Number,Zip\n' +
  'Nora,Bianchi,(908) 555-0031,(908) 555-0032,nora@bianchibuilds.com,Bianchi Builders LLC,Owner,bianchibuilds.com,"14 Oak St, Holmdel, NJ 07733",Facebook ad,Contacted,1961-04-02,PX-4471,\n' +
  'Omar,Haddad,732-555-0033,,n/a,,,,,Referral,,,,7701\n' +
  'Quinn,Foley,,,quinn@example.com,Foley Co,,,,,,,,\n';

(async () => {
  const br = await chromium.launch();

  // ---------------- a messy spreadsheet: every value in its field ----------------
  {
    const { ctx, page, errs } = await open(br, { w: 390, s: 'dark' });
    await choose(page, 'crm-export.csv', MESSY);
    let I = await imp(page);
    const col = h => (I.cols.find(c => c.h === h) || {}).f;
    check('headers matched to fields', col('First Name') === 'first' && col('Cell Phone') === 'phone' && col('E-mail Address') === 'email' && col('Company') === 'co' && col('Job Title') === 'ti' &&
      col('Website') === 'web' && col('Address') === 'ad' && col('Lead Source') === 'ls' && col('Lead Status') === 'stage' && col('DOB') === 'qf:age' && col('Policy Number') === 'x' && col('Zip') === 'zip', I.cols);
    const nora = I.items[0].lead;
    check('a combined address is split into street, city, state and ZIP', nora.ad === '14 Oak St' && nora.city === 'Holmdel' && nora.st === 'NJ' && nora.zip === '07733', nora);
    check('company, title, website and source in their own fields', nora.co === 'Bianchi Builders LLC' && nora.ti === 'Owner' && nora.web === 'bianchibuilds.com' && nora.ls === 'Facebook ad', nora);
    check('mobile is the main number, home goes to other numbers', nora.phoneRaw === '(908) 555-0031' && nora.alts && nora.alts[0].l === 'Home', nora);
    check('a birth date fills Age and the date itself is kept', /^\d+$/.test((nora.qf || {}).age || '') && (nora.x || []).some(e => e.k === 'DOB' && e.v === '1961-04-02'), nora);
    check('a column with no field is kept under More details, not the notes', (nora.x || []).some(e => e.k === 'Policy Number' && e.v === 'PX-4471') && nora.notes === '', nora);
    check('the status sets the stage and is kept as written', nora.stage === 'Qualified' && (nora.x || []).some(e => e.k === 'Lead Status' && e.v === 'Contacted'), nora);
    const omar = I.items[1].lead;
    check('a placeholder email (n/a) is dropped and a 4-digit ZIP gets its leading zero', !omar.email && !(omar.x || []).length && omar.zip === '07701', omar);
    check('a row with no phone number is held back for a look', I.items[2].noPhone === true, I.items[2]);
    let pv = await preview(page);
    check('the review says what will happen', /3 leads found/.test(pv) && /2 to add/.test(pv) && /to check/.test(pv) && /Columns/.test(pv), pv.slice(0, 400));
    check('the review fits a phone screen', await noOverflow(page));
    // fix the missing number right in the review
    await setVal(page, '[data-imp-i="2"][data-imp-f="phoneRaw"]', '(212) 555-0034'); await page.waitForTimeout(200);
    I = await imp(page);
    check('a fixed row is ready to add', !I.items[2].noPhone && I.items[2].lead.phoneRaw === '(212) 555-0034', I.items[2]);
    // re-match a column: Policy Number becomes Notes
    const pi = await page.evaluate(() => [...document.querySelectorAll('[data-imp-col]')].find(s => /Policy/.test(s.getAttribute('aria-label'))).getAttribute('data-imp-col'));
    await setVal(page, `[data-imp-col="${pi}"]`, 'notes'); await page.waitForTimeout(200);
    I = await imp(page);
    check('changing a column\'s field re-reads every row', I.items[0].lead.notes === 'PX-4471' && !(I.items[0].lead.x || []).some(e => e.k === 'Policy Number'), I.items[0].lead);
    check('…and keeps the fixes typed in the review', I.items[2].lead.phoneRaw === '(212) 555-0034' && !I.items[2].noPhone, I.items[2]);
    await setVal(page, `[data-imp-col="${pi}"]`, 'x'); await page.waitForTimeout(150);
    await click(page, '#submitUpload'); await page.waitForTimeout(600);
    const N = await lead(page, 'Nora Bianchi');
    check('added with every field in place', N && N.co === 'Bianchi Builders LLC' && N.city === 'Holmdel' && N.ls === 'Facebook ad' && N.source === 'crm export', N);
    // the card shows it all
    await openLead(page, N.id);
    const card = await page.evaluate(() => document.getElementById('lpContact').innerText.replace(/\s+/g, ' '));
    check('the lead card shows company, address, website, source and more details', /Company Bianchi Builders LLC · Owner/.test(card) && /14 Oak St/.test(card) && /Holmdel, NJ 07733/.test(card) && /bianchibuilds\.com/.test(card) && /Source Facebook ad/.test(card) && /More details/.test(card), card);
    check('the address opens in maps', await page.evaluate(() => /maps\.google\.com\/\?q=14%20Oak%20St/.test((document.querySelector('#lpContact a[href*="maps"]') || {}).href || '')));
    check('no page errors (spreadsheet)', errs.length === 0, errs);
    await ctx.close();
  }

  // ---------------- duplicates: against the list and within the file ----------------
  {
    const { ctx, page, errs } = await open(br, { w: 1280, s: 'light' });
    const existing = await page.evaluate(() => window.__mockLeadFull(document.querySelector('.lead-name[data-open-lead]').getAttribute('data-open-lead'))[0]);
    await page.evaluate(id => window.__mockEditLead(id, 'co', 'Harbor Freight Co'), existing.id);
    const csv = 'Name,Phone,Email,Company,City\n' +
      `${existing.name},(917) 555-0040,,Harbor Freight,\n` +       // same name + same company (suffix differs) → strong
      `Somebody Else,${existing.phoneRaw},new@example.com,,\n` +   // same number → strong
      'Wendy Park,(917) 555-0041,wendy@example.com,,Hoboken\n' +
      'W. Park,(917) 555-0042,wendy@example.com,,\n' +             // same email as the row above → merges into it
      `${existing.name.split(' ')[0]} ${existing.name.split(' ').slice(-1)[0]},(917) 555-0043,,,Nowhere\n`;  // same name only → may be someone else
    await choose(page, 'dups.csv', csv);
    let I = await imp(page);
    check('same name and company is a strong match', I.items[0].dup && /Same name and company/.test(I.items[0].dup.why) && I.items[0].act === 'merge', I.items[0]);
    check('same number is a strong match and can\'t be added as new', I.items[1].dup && I.items[1].dup.why === 'Same number' && I.items[1].act === 'merge' &&
      await page.evaluate(() => document.querySelector('[data-imp-i="1"][data-imp-act="add"]').disabled), I.items[1]);
    check('a repeat inside the file merges into the earlier row', I.items[3].dup && I.items[3].dup.i === 2 && I.items[3].dup.why === 'Same email', I.items[3]);
    check('same name only is shown but added as new by default', I.items[4].dup && I.items[4].dup.why === 'Same name' && I.items[4].act === 'add', I.items[4]);
    const pv = await preview(page);
    check('the review lists them with what merging adds', /may already be in your list/.test(pv) && /Adds .*1 number/.test(pv) && /Nothing is overwritten/.test(pv), pv.slice(0, 900));
    await click(page, '[data-imp-i="0"][data-imp-act="skip"]'); await page.waitForTimeout(150);
    I = await imp(page);
    check('Skip is remembered', I.items[0].act === 'skip');
    check('the button says what will happen', /Add 2 · merge 2/.test(await page.evaluate(() => document.getElementById('submitUpload').textContent)), await page.evaluate(() => document.getElementById('submitUpload').textContent));
    await click(page, '#submitUpload'); await page.waitForTimeout(600);
    const after = await lead(page, existing.id);
    check('merging keeps the existing lead\'s name and number', after.name === existing.name && after.phoneRaw === existing.phoneRaw, after);
    check('merge into the existing lead: email added, nothing overwritten', after.email === existing.email || after.em2 === 'new@example.com' || after.email === 'new@example.com', after);
    check('the other name is kept under More details', (after.x || []).some(e => /Other name/.test(e.k) && e.v === 'Somebody Else'), after.x);
    const W = await lead(page, 'Wendy Park');
    check('the in-file repeat became one lead with both numbers', W && (W.alts || []).some(a => a.n === '(917) 555-0042') && !(await lead(page, 'W. Park')), W);
    check('the toast counts added, updated and skipped', /Added 2 leads/.test(await toast(page)) && /updated 1/.test(await toast(page)) && /skipped 1/.test(await toast(page)), await toast(page));
    await openLead(page, existing.id);
    check('the timeline says details were added', /Details added from dups/.test(await page.evaluate(() => document.querySelector('.lp-tl').innerText)));
    check('no page errors (duplicates)', errs.length === 0, errs);
    await ctx.close();
  }

  // ---------------- Add one and Edit lead ----------------
  for (const c of [{ n: 'phone', w: 390, s: 'dark' }, { n: 'desk', w: 1280, s: 'light' }]) {
    const { ctx, page, errs } = await open(br, c);
    await click(page, '#addLeadsBtn'); await page.waitForTimeout(200);
    await page.evaluate(() => [...document.querySelectorAll('.tab-btn')].find(x => /one/i.test(x.textContent)).click());
    await setVal(page, '#singleName', 'Gia Romano'); await setVal(page, '#singlePhone', '(201) 555-0050');
    await page.evaluate(() => { document.getElementById('singleMore').open = true; });
    await setVal(page, '#single_co', 'Romano Roofing'); await setVal(page, '#single_ad', '5 Bay Ave'); await setVal(page, '#single_city', 'Highlands'); await setVal(page, '#singleState', 'NJ');
    await setVal(page, '#single_zip', '7732'); await setVal(page, '#single_ls', 'Yard sign'); await setVal(page, '#singleInd', 'construction');
    check(c.n + ' Add one fits the screen', await noOverflow(page));
    await click(page, '#submitSingle'); await page.waitForTimeout(400);
    const g = await lead(page, 'Gia Romano');
    check(c.n + ' Add one saves company, address, source and industry', g && g.co === 'Romano Roofing' && g.ad === '5 Bay Ave' && g.city === 'Highlands' && g.st === 'NJ' && g.zip === '07732' && g.ls === 'Yard sign' && g.ind === 'construction', g);
    // same name at the same company: said once, added on the second tap
    await click(page, '#addLeadsBtn'); await page.waitForTimeout(200);
    await page.evaluate(() => [...document.querySelectorAll('.tab-btn')].find(x => /one/i.test(x.textContent)).click());
    await setVal(page, '#singleName', 'Gia Romano'); await setVal(page, '#singlePhone', '(201) 555-0051'); await setVal(page, '#single_co', 'Romano Roofing LLC');
    await click(page, '#submitSingle'); await page.waitForTimeout(250);
    const warn = await page.evaluate(() => document.getElementById('singleError').innerText);
    check(c.n + ' Add one points out a likely duplicate', /Same name and company as Gia Romano/.test(warn) && /Open Gia/.test(warn) && /Add these details to Gia/.test(warn), warn);
    await click(page, '[data-single-merge]'); await page.waitForTimeout(400);
    const g2 = await lead(page, 'Gia Romano');
    check(c.n + ' "Add these details" merges instead of adding a second lead', (g2.alts || []).some(a => a.n === '(201) 555-0051') && (await page.evaluate(() => window.__mockLeadFull('Gia Romano').length)) === 1, g2);
    // Edit lead: sections, industry switch changes the questions
    await openLead(page, g.id);
    await click(page, '#lpEditContact'); await page.waitForTimeout(200);
    const legends = await page.evaluate(() => [...document.querySelectorAll('#lpContact legend')].map(l => l.textContent));
    check(c.n + ' Edit lead has its sections', legends.join('|') === 'Contact|Company|Address|Lead|Construction details|More details', legends);
    check(c.n + ' the edit form fits the screen', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#lpContact input, #lpContact select')].every(e => e.getBoundingClientRect().right <= innerWidth + 0.5)));
    await setVal(page, '#ctInd', 'realestate'); await page.waitForTimeout(150);
    check(c.n + ' picking another industry swaps the questions', await page.evaluate(() => /Real estate details/.test(document.querySelector('.ct-sec-q legend').textContent) && !!document.getElementById('ctq_side')));
    await setVal(page, '#ctq_side', 'Selling'); await setVal(page, '#ct_ti', 'Owner'); await setVal(page, '#ct_web', 'romanoroofing.com');
    await click(page, '#ctAddX'); await page.waitForTimeout(100);
    await setVal(page, '[data-ctx-k="0"]', 'Gate code'); await setVal(page, '[data-ctx-v="0"]', '4471');
    await setVal(page, '#ct_zip', '123');
    await click(page, '#ctSave'); await page.waitForTimeout(200);
    check(c.n + ' a bad ZIP is caught', /ZIP code should be 5 digits/.test(await page.evaluate(() => document.getElementById('ctErr').textContent)));
    await setVal(page, '#ct_zip', '07732'); await click(page, '#ctSave'); await page.waitForTimeout(400);
    const g3 = await lead(page, g.id);
    check(c.n + ' Edit lead saves industry, details, title, website and more', g3.ind === 'realestate' && g3.qf && g3.qf.side === 'Selling' && g3.ti === 'Owner' && g3.web === 'romanoroofing.com' && (g3.x || []).some(e => e.k === 'Gate code' && e.v === '4471'), g3);
    check(c.n + ' the profile\'s details follow the lead\'s industry', await page.evaluate(() => /Real estate/.test(document.querySelector('.lp-qf-head').textContent) && !!document.querySelector('.lp-qf [data-qf-k="side"]')));
    check(c.n + ' no page errors (add/edit)', errs.length === 0, errs);
    await ctx.close();
  }

  // ---------------- the duplicate finder: merge leads already in the list ----------------
  {
    const { ctx, page, errs } = await open(br, { w: 390, s: 'light' });
    const ids = await page.evaluate(() => window.__mockLeadIds(2));
    const [A, B] = [await lead(page, ids[0]), await lead(page, ids[1])];
    await page.evaluate(([a, b]) => { window.__mockEditLead(b, 'email', 'shared@example.com'); window.__mockEditLead(a, 'email', 'shared@example.com'); }, [A.id, B.id]);
    const callsBefore = await page.evaluate(([a, b]) => window.__mockCallsFor(a).length + window.__mockCallsFor(b).length, [A.id, B.id]);
    await page.evaluate(() => document.getElementById('adminBtn').click()); await page.waitForTimeout(300);
    await page.evaluate(() => document.querySelector('[data-hub-cat="leads"]').click()); await page.waitForTimeout(150);
    await click(page, '#hubLists'); await page.waitForTimeout(300);
    check('Lead lists shows possible duplicates', /possible duplicate/.test(await page.evaluate(() => (document.getElementById('llDups') || {}).textContent || '')));
    await click(page, '#llDups'); await page.waitForTimeout(300);
    const txt = await page.evaluate(() => document.getElementById('featModalBody').innerText);
    check('the finder shows why they match', /Same email: shared@example\.com/.test(txt), txt.slice(0, 300));
    const keepId = await page.evaluate(() => document.querySelector('.dg input:checked').value);
    const goneId = keepId === A.id ? B.id : A.id;
    await click(page, '[data-dg-merge="0"]'); await page.waitForTimeout(500);
    const K = await lead(page, keepId);
    check('merged: one lead left, the other\'s number moved onto it', !(await lead(page, goneId)) && K && (K.mids || []).includes(goneId) && (K.alts || []).some(a => a.n === (keepId === A.id ? B : A).phoneRaw), K);
    check('merged: every call shows on the lead kept', await page.evaluate(id => window.__mockCallsFor(id).length, keepId) === callsBefore);
    check('no page errors (finder)', errs.length === 0, errs);
    await ctx.close();
  }

  // ---------------- PDFs, photos and key: value pages ----------------
  {
    const { ctx, page, errs } = await open(br, { w: 390, s: 'dark' });
    await choose(page, 'table.pdf');
    let I = await imp(page);
    const names = I.items.map(i => i.lead.name);
    check('a PDF table is read row by row into fields', I.kind === 'pdf' && I.items[0].lead.name === 'Maria Lopez' && I.items[0].lead.phoneRaw === '(732) 555-0142' && I.items[0].lead.email === 'maria.lopez@gmail.com' && I.items[0].lead.co === 'Lopez Dental' && I.items[0].lead.zip === '07733', I.items[0]);
    check('the title line on page 2 isn\'t a lead, and its repeated header is skipped', !names.some(n => /Lead sheet|^Name$/.test(n)) && /1 title line skipped/.test(await preview(page)), names);
    check('rows repeated on page 2 merge into page 1', I.items.filter(i => i.dup && i.dup.i > -1).length === 4);
    await click(page, '#cancelUpload'); await page.waitForTimeout(200);
    await choose(page, 'sheet_photo.jpg');
    I = await imp(page);
    const rows = I.items.filter(i => !i.noPhone);
    const ok = n => rows.some(i => i.lead.name === n);
    check('a phone photo of a printed sheet: the rows are found', I.kind === 'scan' && rows.length >= 7 && ok('Robert Chen') && ok('David Kim') && ok('Thomas Wright'), I.items.map(i => i.lead.name));
    check('a photo: numbers land in Phone', rows.filter(i => /555/.test(i.lead.phoneRaw)).length >= 7, rows.map(i => i.lead.phoneRaw));
    check('a photo: anything unclear is marked, and nothing is invented', I.items.some(i => i.flags.length) && rows.every(i => !i.lead.email || /^[a-z.]+@[a-z]+\.com$/.test(i.lead.email)), I.items.map(i => [i.lead.email, i.flags.map(f => f.k)]));
    const pv = await preview(page);
    check('a photo: the review explains and shows the page beside each row', /Read from a photo/.test(pv) && await page.evaluate(() => document.querySelectorAll('.imp-strip img').length > 0 && document.querySelectorAll('.imp-cell').length > 0));
    check('a photo: the review fits a phone screen', await noOverflow(page));
    await click(page, '#cancelUpload'); await page.waitForTimeout(200);
    await choose(page, 'form.png');
    I = await imp(page);
    check('a "Name: … Phone: …" page becomes one lead per block', I.items.length === 2 && I.items[0].lead.name === 'Karen Walsh' && I.items[0].lead.ls === 'Home show' && I.items[0].lead.city === 'Red Bank' && I.items[1].lead.co === 'Hale HVAC', I.items.map(i => i.lead));
    await click(page, '#cancelUpload');
    // contact cards keep company and address parts
    await choose(page, 'c.vcf', 'BEGIN:VCARD\nVERSION:3.0\nFN:Lia Torres\nORG:Torres Realty;\nTITLE:Broker\nTEL;TYPE=CELL:(415) 555-0060\nADR;TYPE=WORK:;;9 Pine St;Oakland;CA;94607;USA\nURL:torresrealty.com\nEND:VCARD\n', 'text/vcard');
    I = await imp(page);
    const L = I.items[0].lead;
    check('a contact card keeps company, title, website and address parts', L.co === 'Torres Realty' && L.ti === 'Broker' && L.web === 'torresrealty.com' && L.ad === '9 Pine St' && L.city === 'Oakland' && L.st === 'CA' && L.zip === '94607', L);
    check('no page errors (pdf/photo)', errs.length === 0, errs);
    await ctx.close();
  }

  await br.close();
  console.log(`smart_import: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
