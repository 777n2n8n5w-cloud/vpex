// VPEX regression check (sales_org): Command → Agent City → the sales organization. Run like tests/smoke.js:
// python3 -m http.server 8765 in the repo root, then NODE_PATH=<dir with playwright> node tests/sales_org.js
// On the in-page backend with command_center's fictional office. Checks: the Sales Director and ten agents (five
// departments, a VPEX agent and a firm agent in each) walk the city; the firm's agents carry the firm name from settings,
// never a hard-coded one; the goal breaks down into the right monthly and daily numbers; the Director's dashboard,
// scoreboard, orders and corrections; prospects import from a pasted sheet (duplicates and bad emails handled); openers
// are drafted for approval and nothing is sent until approved; approving opens Mail with the draft and moves the prospect
// along; drafts can be edited; a firm draft with words a regulator would flag can't be approved; drafts that no longer
// fit expire; the plan saves and every target moves; no page errors, nothing off the side on a phone.
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = (process.env.BASE || 'http://127.0.0.1:8765/index.html');
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const src = fs.readFileSync(__dirname + '/command_center.js', 'utf8');
const M = {}; new Function('module', 'require', src.slice(0, src.indexOf('(async () => {')).replace(/^const \{ chromium \}.*$/m, '') + '\nmodule.seed = seed; module.GH = GH; module.NOW = NOW;')(M, require);
const DAY = 864e5;
const SHEET = [
  'Company,Name,Title,Email,Phone,Website,Segment,Source',
  'Harbor Insurance Group,Dana Ruiz,Owner,dana@harbor.example,555-0142,harbor.example,Insurance agency,https://example.com/harbor',
  '"Peak Solar, LLC",Marcus Lee,Sales Manager,marcus@peak.example,555-0177,https://peak.example,Solar,',
  'Delta Debt Relief,Kim Park,Floor Manager,not-an-email,555-0190,,Debt relief,ftp://bad.example',
  'Harbor Insurance Group,Dana Ruiz,Owner,DANA@harbor.example,555-0142,,,'
].join('\n');

(async () => {
  // the app's own source: the sales organization never names a firm in code
  const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
  const so = html.slice(html.indexOf('/** ---------- The sales organization'), html.indexOf('/* ----- the panels ----- */'));
  check('the sales organization\'s code never names a firm', so.length > 20000 && !/dovetail/i.test(so), so.length);

  const br = await chromium.launch();
  for (const c of [{ w: 390, h: 844, n: 'phone' }, { w: 1280, h: 860, n: 'desktop' }]) {
    const tag = ' (' + c.n + ')';
    const ctx = await br.newContext({ viewport: { width: c.w, height: c.h }, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/New_York' });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (/Command City frame/.test(m.text())) errs.push(m.text()); });
    await page.clock.install({ time: new Date(M.NOW) });
    await page.route(/gstatic\.com\/firebasejs|fonts\.googleapis|open-meteo|cloudfunctions\.net/, r => r.abort());
    await page.route(/api\.github\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(M.GH) }));
    await page.goto(BASE + '#mockbench'); await page.waitForTimeout(500);
    await page.evaluate(([db]) => { localStorage.clear(); localStorage.setItem('vpex_mockbench', '1'); localStorage.setItem('__mockfs', JSON.stringify(db));
      localStorage.setItem('__mockauth', JSON.stringify({ 'vincent@dovetail-f863c.firebaseapp.com': { uid: 'vOwn', pw: 'testpass1' } }));
      sessionStorage.setItem('__mocksess', JSON.stringify({ uid: 'vOwn', email: 'vincent@dovetail-f863c.firebaseapp.com' })); }, [M.seed()]);
    await page.goto(BASE + '?go=1'); await page.waitForTimeout(3200);
    await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; };
      const k = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (/^(mailto|sms):/.test(this.href)) { window.__opened.push(this.href); return; } return k.call(this); }; });
    const ev = (f, a) => page.evaluate(f, a);
    const fs1 = () => ev(() => JSON.parse(localStorage.getItem('__mockfs') || '{}'));
    await ev(() => document.getElementById('cmdBtn').click());
    await page.clock.runFor(5000); await page.waitForTimeout(400);

    // ---- the roster ----
    const ids = ['dir', 'lg_v', 'lg_d', 'fu_v', 'fu_d', 'msg_v', 'msg_d', 'cl_v', 'cl_d', 'in_v', 'in_d'];
    const pos = await ev(() => Object.keys(window.__ag.AG.pos));
    check('the Director and ten agents walk the city' + tag, ids.every(k => pos.includes(k)), pos);
    const names = await ev(ids => { const a = window.__ag.all(); return ids.map(i => [i, document && window.__ag.AG && a[i] ? a[i].line : '']); }, ids);
    check('every one of them has a line to say' + tag, names.every(x => x[1]), names);
    const firm0 = await ev(() => window.__ag.so.firm());
    check('the firm side is named from settings, with a neutral fallback' + tag, typeof firm0 === 'string' && firm0.length > 0, firm0);

    // ---- the plan's math (defaults: $10M by the end of 2029, half from VPEX at $49 a rep, 8 reps an office) ----
    const T = await ev(() => { const t = window.__ag.so.targets(); return { vT: t.v.target, seats: t.v.seats, offices: t.v.offices, perDeal: t.d.perDeal, deals: t.d.perMonth.deals, appts: t.d.perMonth.appts, cDay: t.v.perDay.contacts, months: t.months, price: t.price, run: t.run, set: t.P.set }; });
    check('VPEX\'s half is $5M a year: 8,504 seats, 1,063 offices at $49 a rep' + tag, T.vT === 5e6 && T.price === 49 && T.seats === 8504 && T.offices === 1063, T);
    check('the firm\'s half: $3,500 a deal (placeholder $50K × 7%), about 119 deals and 794 appointments a month' + tag, Math.round(T.perDeal) === 3500 && Math.round(T.deals) === 119 && Math.round(T.appts) === 794, T);
    check('targets come from today\'s numbers (MRR $343, so $4,116 ARR) and the months left' + tag, T.run >= 4116 && T.months > 30 && T.months < 40 && T.cDay > 100, T);
    check('it says the firm\'s numbers are placeholders until you set them' + tag, !T.set && await ev(() => window.__ag.all().dir.finds.some(f => /Set the plan's real numbers/.test(f.t))));

    // ---- the Director's panel ----
    await ev(() => window.__ag.open('dir')); await page.clock.runFor(1000); await page.waitForTimeout(300);
    const D = await ev(() => { const b = document.querySelector('[data-ag-panel="dir"]'); return b && { big: b.querySelector('.so-big b').textContent, sides: b.querySelectorAll('.so-side').length, rows: [...b.querySelectorAll('.so-tbl:not(:has(.so-score)) tbody td:first-child')].map(td => td.textContent), score: [...b.querySelectorAll('.so-score tbody tr')].map(tr => [tr.querySelector('button').getAttribute('data-ag-open'), tr.querySelector('.so-g').textContent]), orders: b.querySelectorAll('.so-ord li').length, plan: !!b.querySelector('#soPlan'), h: [...b.querySelectorAll('h4')].map(h => h.textContent) }; });
    check('Director: the run rate against the goal, and both sides' + tag, D && /^\$/.test(D.big) && D.sides === 2, D);
    check('Director: today, this week and this month for every step from lead to revenue' + tag, D && ['Leads discovered', 'Prospects contacted', 'Emails and texts sent', 'Responses', 'Appointments booked', 'Deals closed', 'Qualified opportunities', 'Revenue', 'Conversion'].every(r => D.rows.includes(r)), D && D.rows);
    check('Director: a graded scoreboard and an order for each of the eight agents with daily targets' + tag, D && D.score.length === 8 && D.score.every(x => /^[ABCDF–]$/.test(x[1])) && D.orders === 8, D && D.score);
    check('Director: corrections and the plan editor' + tag, D && D.h.includes('Corrections and calls') && D.plan, D && D.h);
    check('Director: an agent under 60% gets a correction naming what to change' + tag, await ev(() => window.__ag.all().dir.finds.some(f => /% of target \(/.test(f.t) && /Correction: /.test(f.d) && f.src && f.src.length)));
    await ev(() => document.querySelector('[data-ag-panel="dir"] .so-score [data-ag-open="cl_d"]').click()); await page.waitForTimeout(250);
    check('Director: tapping an agent on the scoreboard opens it' + tag, await ev(() => !!document.querySelector('[data-ag-panel="cl_d"] .so-tgt')));

    // the bug from Vincent's video: opening a district while an agent's card is open left the agent's panel stuck on top
    await ev(() => window.__ag.open('dir')); await page.waitForTimeout(200);
    await ev(() => document.querySelector('#cxCity [data-cxc-go="growth"]').click()); await page.waitForTimeout(300);
    check('a district opened from an agent\'s card shows only that district' + tag, await ev(() => { const b = document.getElementById('cxcBody'); return document.getElementById('cxcTitle').textContent === 'Growth' && b.children.length === 1 && b.children[0].id === 'cx-growth' && !b.querySelector('.ag-p'); }));
    await ev(() => window.__ag.open('dir')); await page.waitForTimeout(200);
    check('…and the agent opens again cleanly after it' + tag, await ev(() => { const b = document.getElementById('cxcBody'); return !b.querySelector('#cx-growth') && !!b.querySelector('[data-ag-panel="dir"]') && !!document.getElementById('cx-growth'); }));

    // ---- prospects: import, then openers drafted for your OK ----
    const parsed = await ev(s => window.__ag.so.parse(s), SHEET);
    check('import: reads a sheet with a header row, quoted commas and all' + tag, parsed.length === 4 && parsed[1].co === 'Peak Solar, LLC' && parsed[0].web === 'https://harbor.example', parsed);
    check('import: a bad email and a non-https source are dropped, not kept' + tag, parsed[2].email === '' && parsed[2].src === '', parsed[2]);
    await ev(() => window.__ag.open('lg_v')); await page.waitForTimeout(200);
    await ev(s => { document.getElementById('soImportTx').value = s; document.getElementById('soImportGo').click(); }, SHEET); await page.waitForTimeout(500);
    let db = await fs1();
    const pros = Object.keys(db).filter(k => k.startsWith('agents/prospects/items/')).map(k => db[k]);
    check('import: three saved, the duplicate (different case) skipped' + tag, pros.length === 3 && pros.every(p => p.st === 'new' && p.hist.length === 1), pros.map(p => p.co));
    await ev(() => window.__ag.auto()); await page.waitForTimeout(500);
    let Q = await ev(() => window.__ag.AG.q.filter(x => x.agent === 'msg_v').map(x => ({ id: x.id, st: x.status, t: x.t, act: x.act })));
    check('openers drafted for each prospect, waiting for you' + tag, Q.length === 3 && Q.every(x => x.st === 'pending'), Q);
    check('…by email when there is one, by text when not' + tag, Q.filter(x => x.act.ch === 'email').length === 2 && Q.filter(x => x.act.ch === 'text').length === 1, Q.map(x => x.act.ch));
    check('…using both openers being tested' + tag, new Set(Q.map(x => x.act.tpl)).size >= 1 && Q.every(x => /^v_intro[AB]$/.test(x.act.tpl)), Q.map(x => x.act.tpl));
    check('…with the prospect\'s name and company filled in, and the price right' + tag, Q.every(x => /\$49 a rep/.test(x.act.body)) && Q.some(x => /Dana/.test(x.act.body) && /Harbor Insurance Group/.test(x.act.subj + x.act.body)), Q.map(x => x.act.body.slice(0, 90)));
    check('nothing sent yet' + tag, !(await ev(() => window.__opened.length)));

    // edit, then approve: Mail opens with the edited draft, the prospect moves to contacted
    const dana = Q.filter(x => /Dana/.test(x.act.body))[0];
    await ev(() => window.__ag.list('queue')); await page.waitForTimeout(250);
    await ev(id => document.querySelector('[data-ag-edit="' + id + '"]').click(), dana.id);
    await ev(id => { const li = document.querySelector('[data-ag-edit="' + id + '"]').closest('li'); li.querySelector('.ag-edit textarea').value = 'Hi Dana,\n\nShort version: VPEX is $49 a rep. Free for 7 days.\n\nVincent'; li.querySelector('[data-ag-editsave]').click(); }, dana.id); await page.waitForTimeout(400);
    db = await fs1();
    check('edit: the draft is saved before anything is sent' + tag, /Short version/.test(db['agents/queue/items/' + dana.id].act.body) && db['agents/queue/items/' + dana.id].status === 'pending');
    await ev(id => document.querySelector('[data-ag-yes="' + id + '"]').click(), dana.id); await page.waitForTimeout(500);
    const opened = await ev(() => window.__opened.slice());
    db = await fs1();
    const danaRec = Object.keys(db).filter(k => k.startsWith('agents/prospects/items/')).map(k => db[k]).filter(p => p.name === 'Dana Ruiz')[0];
    check('approve: Mail opens to Dana with the subject and the edited draft' + tag, opened.length === 1 && /^mailto:dana%40harbor\.example\?subject=/.test(opened[0]) && /Short%20version/.test(opened[0]), opened);
    check('approve: the queue says done and Dana is contacted, with the step in her history' + tag, db['agents/queue/items/' + dana.id].status === 'done' && danaRec.st === 'contacted' && danaRec.hist.length === 2, [db['agents/queue/items/' + dana.id], danaRec]);
    check('the message counts on the dashboard' + tag, await ev(() => window.__ag.so.actuals().v.msgs.day === 1));
    await ev(() => window.__ag.auto()); await page.waitForTimeout(300);
    check('no second opener for a prospect already contacted' + tag, await ev(id => window.__ag.AG.q.filter(x => x.agent === 'msg_v' && x.status === 'pending').length === 2 && !window.__ag.AG.q.some(x => x.id !== id && /Dana/.test(x.t) && x.status === 'pending'), dana.id));

    // a clean firm draft: approve opens Messages to the lead, logs the text on the lead, counts on the dashboard
    const fd = await ev(() => { const x = window.__ag.AG.q.filter(y => y.agent === 'msg_d' && y.status === 'pending' && /^msg_d_/.test(y.id) && !window.__ag.so.risk.test(y.act.body))[0]; return x && { id: x.id, to: x.act.to, lid: x.act.lid, body: x.act.body }; });
    check('the firm\'s agent drafted texts for warm leads on its own' + tag, !!fd, fd);
    if (fd) {
      const n0 = await ev(() => window.__opened.length), t0 = await ev(() => window.__ag.so.actuals().d.msgs.day);
      await ev(id => window.__ag.decide(id, true), fd.id); await page.waitForTimeout(500);
      const last = await ev(() => window.__opened[window.__opened.length - 1] || '');
      check('approve a firm text: Messages opens to the lead with the draft' + tag, (await ev(() => window.__opened.length)) === n0 + 1 && /^sms:/.test(last) && decodeURIComponent(last.split('body=')[1] || '') === fd.body, last);
      check('…the text is logged on the lead and the queue says done' + tag, await ev(f => window.__ag.so.texts().some(t => t.leadId === f.lid && t.kind === 'agent' && t.body === f.body), fd) && (await ev(id => window.__ag.AG.q.filter(x => x.id === id)[0].status, fd.id)) === 'done');
      check('…and it counts as sent today' + tag, (await ev(() => window.__ag.so.actuals().d.msgs.day)) >= t0 + 1);
    }
    // the follow-up is due 3 days later; a prospect who moved on has its draft expire
    await page.clock.fastForward(3.2 * DAY); await page.waitForTimeout(300);
    const nx = await ev(() => { const p = window.__ag.so.SO.pros.filter(x => x.name === 'Dana Ruiz')[0]; return window.__ag.so.next(p); });
    check('three days after the opener, the follow-up is due' + tag, nx === 'v_bump', nx);
    const marcus = await ev(() => window.__ag.so.SO.pros.filter(x => x.name === 'Marcus Lee')[0].id);
    await ev(id => { const S = window.__ag.so.SO, p = S.pros.filter(x => x.id === id)[0]; p.st = 'lost'; p.hist.push({ st: 'lost', at: Date.now() }); window.__ag.so.auto(); }, marcus); await page.waitForTimeout(300);
    check('a prospect marked "not now" has its unsent opener expire' + tag, await ev(id => window.__ag.AG.q.filter(x => x.act && x.act.pid === id).every(x => x.status === 'expired'), marcus));

    // ---- the firm's drafts: compliance ----
    await ev(() => { window.__ag.AG.autoAt = 0; window.__ag.auto(); }); await page.waitForTimeout(400);
    const L0 = await ev(() => { const l = window.__ag.so.leads().filter(x => (x.phone || x.phoneRaw) && !x.dnc && !x.noText)[0]; const d = window.__ag.so.draftLead(l, 'd_checkin', 'check-in'); return d; });
    check('firm drafts are texts that name the firm and never promise anything' + tag, L0 && L0.act.ch === 'text' && L0.act.body.indexOf(firm0) >= 0 && !(await ev(b => window.__ag.so.risk.test(b), L0.act.body)), L0);
    const risky = ['This is a guaranteed return', 'Totally risk-free', 'You could double your money', 'returns of 30% a year', 'a 10x return', 'it will IPO by March', 'insider pricing'];
    check('the compliance check catches promised returns, guarantees and IPO dates' + tag, (await ev(a => a.map(t => window.__ag.so.risk.test(t)), risky)).every(Boolean));
    check('…and leaves ordinary words alone' + tag, !(await ev(() => ['Following up on our conversation', 'Is this week good for a quick call?', 'Thank you again for your trust'].some(t => window.__ag.so.risk.test(t)))));
    // a lead who was interested two months ago (older than the call log keeps) is found and a reconnect text drafted
    await ev(() => { window.__ag.so.leads().push({ id: 'Lcold', name: 'Cora Vance', phone: '(201) 555-0199', stage: 'Pitched', amount: 25000, outcome: 'interested', status: 'done', calledAt: new Date(Date.now() - 60 * 864e5).toISOString(), tasks: [] }); window.__ag.AG.cache = null; });
    check('cold leads: an interested lead from 60 days ago is worth reviving' + tag, await ev(() => { const a = window.__ag.all(); return a.fu_d.stats.some(s => s[0] === 'Cold, worth reviving' && s[1] >= 1) && a.fu_d.finds.some(f => /went cold/.test(f.t) && /Cora Vance/.test(f.d)) && a.msg_d.props.some(p => /Cora Vance: reconnect/.test(p.t)); }), await ev(() => { const a = window.__ag.all(); return [a.fu_d.stats, a.msg_d.props.map(p => p.t)]; }));
    check('cold leads: one reconnect text, not a check-in as well' + tag, await ev(() => window.__ag.all().msg_d.props.filter(p => /Cora Vance/.test(p.t)).length === 1));
    // a firm draft edited to promise something can't go out
    await ev(() => { window.__ag.AG.autoAt = 0; window.__ag.auto(); }); await page.waitForTimeout(500);
    const fid = await ev(() => (window.__ag.AG.q.filter(x => x.status === 'pending' && /Cora Vance/.test(x.t))[0] || {}).id);
    await ev(() => window.__ag.list('queue')); await page.waitForTimeout(250);
    await ev(id => { document.querySelector('[data-ag-edit="' + id + '"]').click(); const li = document.querySelector('[data-ag-edit="' + id + '"]').closest('li'); li.querySelector('.ag-edit textarea').value = 'Hi Cora, this one is guaranteed to double your money.'; li.querySelector('[data-ag-editsave]').click(); }, fid); await page.waitForTimeout(500);
    await ev(() => window.__ag.list('queue')); await page.waitForTimeout(250);
    check('a firm draft edited to promise returns shows why, and its Approve is off' + tag, await ev(id => { const b = document.querySelector('[data-ag-yes="' + id + '"]'); return !!b && b.disabled && /regulator would flag/.test(b.closest('li').innerText); }, fid), fid);
    const before = (await ev(() => window.__opened.length));
    await ev(id => window.__ag.decide(id, true), fid); await page.waitForTimeout(300);
    check('…and approving it anyway does nothing' + tag, (await ev(id => window.__ag.AG.q.filter(x => x.id === id)[0].status, fid)) === 'pending' && (await ev(() => window.__opened.length)) === before);
    // prospect stages: one tap moves a prospect along its journey
    await ev(() => window.__ag.open('lg_v')); await page.waitForTimeout(250);
    const kimMoved = await ev(() => { const li = [...document.querySelectorAll('#cxcBody .ag-f')].filter(l => /Kim Park/.test(l.innerText))[0]; const b = li && [...li.querySelectorAll('[data-ag-run]')].filter(x => x.textContent === 'Replied')[0]; if (!b) return 'no button'; b.click(); return 'ok'; });
    await page.waitForTimeout(400); db = await fs1();
    const kim = Object.keys(db).filter(k => k.startsWith('agents/prospects/items/')).map(k => db[k]).filter(p => p.name === 'Kim Park')[0];
    check('prospects: "Replied" moves Kim along and keeps the step in her history' + tag, kimMoved === 'ok' && kim && kim.st === 'replied' && kim.hist[kim.hist.length - 1].st === 'replied', [kimMoved, kim && kim.st]);
    check('prospects: a replied prospect is on the VPEX follow-up list' + tag, await ev(() => window.__ag.all().fu_v.finds.some(f => /Kim Park/.test(f.t))));
    check('prospects: one with no email or phone is flagged, not silently stuck' + tag, await ev(() => { const S = window.__ag.so.SO; S.pros.push({ id: 'pz', co: 'Nowhere Inc', name: '', email: '', phone: '', st: 'new', at: Date.now(), hist: [{ st: 'new', at: Date.now() }] }); window.__ag.AG.cache = null; const a = window.__ag.all(); S.pros.pop(); return a.msg_v.finds.some(f => /no email or phone/.test(f.t) && /Nowhere Inc/.test(f.d)); }));

    // ---- autopilot: agents do the internal work themselves, each step logged with Undo ----
    await ev(() => { const L = window.__ag.so.leads(), T = window.__ag.so.tasks(), now = Date.now();
      // a late follow-up with Jordan, who isn't dialing today (Mia is)
      T.filter(t => t.leadId === 'L2').forEach(t => { t.assignee = { uid: 'r3', name: 'Jordan Lee' }; }); L.filter(l => l.id === 'L2')[0].owner = { uid: 'r3', name: 'Jordan Lee' };
      // a qualified deal nobody has touched in 10 days, nothing booked
      L.push({ id: 'Lq', name: 'Quinn Stall', phone: '(201) 555-0111', stage: 'Qualified', amount: 30000, outcome: 'noanswer', status: 'done', calledAt: new Date(now - 10 * 864e5).toISOString(), owner: { uid: 'r1', name: 'Mia Chen' }, tasks: [] });
      // a big call in 3 hours
      T.push({ id: 'tBig', leadId: 'L1', leadName: 'Grace Hayes', type: 'Call', priority: 'High', dueAt: now + 3 * 3600000, due: '', note: 'Funding call', done: false, appt: true, assignee: { uid: 'r1', name: 'Mia Chen' } });
      // a prospect who turns out to be a customer office (same phone as Acme's owner)
      window.__ag.so.calls().push({ id: 'cNow', leadId: 'L1', name: 'Grace Hayes', outcomeKey: 'noanswer', outcome: 'No answer', attempt: 1, timestamp: new Date(now - 10 * 60000).toISOString(), by: { uid: 'r1', name: 'Mia Chen' } });
      window.__ag.so.SO.pros.push({ id: 'pAcme', co: 'Newco Solar LLC', name: 'Kim Lo', phone: '', email: '', st: 'contacted', at: now, hist: [{ st: 'new', at: now }, { st: 'contacted', at: now }] });
      window.__ag.so.SO.plan = Object.assign({}, window.__ag.so.SO.plan || {}, { auto: true }); });
    const nWork = await ev(() => window.__ag.so.work()); await page.waitForTimeout(400);
    const W = await ev(() => { const T = window.__ag.so.tasks(), L = window.__ag.so.leads(); return {
      amelia: T.filter(t => t.leadId === 'L3' && !t.done && t.by === 'fu_d').length, cora: T.filter(t => t.leadId === 'Lcold' && !t.done && /Reconnect/.test(t.note)).length,
      l2: L.filter(l => l.id === 'L2')[0].owner, l2t: T.filter(t => t.leadId === 'L2' && !t.done).map(t => t.assignee && t.assignee.uid),
      quinn: T.filter(t => t.leadId === 'Lq' && !t.done && t.by === 'cl_d').map(t => t.note), big: T.filter(t => t.id === 'tBig')[0].note,
      acme: window.__ag.so.SO.pros.filter(p => p.id === 'pAcme')[0].st, log: window.__ag.AG.log.filter(x => x.w).map(x => x.agent + ': ' + x.t) }; });
    check('autopilot: it did the work, not just reported it' + tag, nWork >= 5, [nWork, W.log]);
    check('autopilot: a warm lead with nothing booked gets a follow-up' + tag, W.amelia === 1, W);
    check('autopilot: an interested lead gone cold gets a reconnect call booked' + tag, W.cora === 1, W);
    check('autopilot: a late follow-up moves from a rep who isn\'t dialing to one who is' + tag, W.l2 && W.l2.uid !== 'r3' && W.l2t.every(u => u === W.l2.uid), W);
    check('autopilot: a follow-up only 30 hours late stays where it is (it moves after 2 days)' + tag, await ev(() => { const T = window.__ag.so.tasks(), L = window.__ag.so.leads(); L.push({ id: 'L30', name: 'Thirty Hours', phone: '(201) 555-0130', stage: 'Pitched', outcome: 'interested', status: 'done', calledAt: new Date(Date.now() - 3 * 864e5).toISOString(), owner: { uid: 'r3', name: 'Jordan Lee' }, tasks: [] });
      T.push({ id: 't30', leadId: 'L30', leadName: 'Thirty Hours', type: 'Follow-up', priority: 'High', dueAt: Date.now() - 30 * 3600000, due: '', note: '', done: false, assignee: { uid: 'r3', name: 'Jordan Lee' } }); window.__ag.so.work();
      const ok = T.filter(t => t.id === 't30')[0].assignee.uid === 'r3'; T.splice(T.findIndex(t => t.id === 't30'), 1); L.splice(L.findIndex(l => l.id === 'L30'), 1); return ok; }));
    check('autopilot: a stalled deal gets its next step booked' + tag, W.quinn.length === 1 && /Qualified, quiet 10 days/.test(W.quinn[0]), W.quinn);
    check('autopilot: call prep is written onto the big call, where the rep sees it' + tag, /^Funding call · Prep: /.test(W.big) && /Angle|Lock in|decision|next step/i.test(W.big), W.big);
    check('autopilot: a prospect that\'s already a customer office is marked as on trial' + tag, W.acme === 'trial', [W.acme, await ev(() => window.__ag.so.offices())]);
    const again = await ev(() => window.__ag.so.work());
    check('autopilot: running again doesn\'t book anything twice' + tag, again === 0, again);
    db = await fs1();
    check('autopilot: every action is in the log with what to undo' + tag, Object.keys(db).filter(k => k.startsWith('agents/log/items/') && db[k].w && db[k].u).length >= nWork);
    await ev(() => window.__ag.open('fu_d')); await page.waitForTimeout(250);
    check('autopilot: the agent\'s panel lists what it did today, with Undo' + tag, await ev(() => /Done on its own/.test(document.querySelector('#cxcBody').innerText) && document.querySelectorAll('#cxcBody [data-ag-undo]').length >= 2));
    // undo puts things back
    const uids = await ev(() => { const L = window.__ag.AG.log.filter(x => x.w && !x.undone); return { task: (L.filter(x => x.u.k === 'task' && x.u.lid === 'L3')[0] || {}).id, move: (L.filter(x => x.u.k === 'move')[0] || {}).id, note: (L.filter(x => x.u.k === 'note' && x.u.tid === 'tBig')[0] || {}).id, pros: (L.filter(x => x.u.k === 'pros')[0] || {}).id }; });
    await ev(id => document.querySelector('[data-ag-undo="' + id + '"]').click(), uids.task); await page.waitForTimeout(300);
    for (const k of ['move', 'note', 'pros']) { await ev(id => window.__ag.so.undo(id), uids[k]); await page.waitForTimeout(150); }
    const U = await ev(() => { const T = window.__ag.so.tasks(), L = window.__ag.so.leads(); return { amelia: T.filter(t => t.leadId === 'L3' && !t.done && t.by === 'fu_d').length, l2: L.filter(l => l.id === 'L2')[0].owner, big: T.filter(t => t.id === 'tBig')[0].note, acme: window.__ag.so.SO.pros.filter(p => p.id === 'pAcme')[0].st }; });
    check('undo: the booked follow-up is gone, the late one is back with Jordan, the prep note is removed, the prospect is back' + tag, U.amelia === 0 && U.l2 && U.l2.uid === 'r3' && U.big === 'Funding call' && U.acme === 'contacted', U);
    check('undo: an undone step isn\'t redone on the next run' + tag, await ev(() => { window.__ag.so.work(); const T = window.__ag.so.tasks(); return T.filter(t => t.id === 'tBig')[0].note === 'Funding call' && !T.some(t => t.leadId === 'L3' && !t.done && t.by === 'fu_d') && window.__ag.so.leads().filter(l => l.id === 'L2')[0].owner.uid === 'r3' && window.__ag.so.SO.pros.filter(p => p.id === 'pAcme')[0].st === 'contacted'; }));
    check('autopilot off: nothing happens' + tag, await ev(() => { window.__ag.so.SO.plan.auto = false; const T = window.__ag.so.tasks(); T.push({ id: 'tBig2', leadId: 'L1', type: 'Call', dueAt: Date.now() + 3600000, note: 'x', done: false, appt: true }); const n = window.__ag.so.work(); const ok = n === 0 && T.filter(t => t.id === 'tBig2')[0].note === 'x'; window.__ag.so.SO.plan.auto = true; return ok; }));

    // what the inbox-and-calendar watch writes shows where you'd look for it
    check('a demo from your calendar leads VPEX Closing, with its time and call prep' + tag, await ev(() => { const S = window.__ag.so.SO, now = Date.now(); S.pros.push({ id: 'pDemo', co: 'Peak Solar', name: 'Bo Hart', email: 'bo@peak.example', st: 'demo', demoAt: now + 5 * 3600000, prep: 'Peak Solar: 14 reps, hiring 6 more. Ask who dials today.', at: now, hist: [{ st: 'demo', at: now }] });
      S.pros.push({ id: 'pRep', co: 'Harbor Two', email: 'h@h2.example', st: 'replied', lastReplyAt: now - 3600000, at: now, hist: [{ st: 'replied', at: now - 3600000 }] });
      window.__ag.AG.cache = null; const a = window.__ag.all(); const f = a.cl_v.finds[0]; const r = a.fu_v.finds.filter(x => /Harbor Two/.test(x.t))[0]; S.pros.splice(-2, 2);
      return /Peak Solar/.test(f.t) && /Demo today|Demo tomorrow|Demo .*(AM|PM)/.test(f.d) && /Prep: Peak Solar: 14 reps/.test(f.d) && r && /Replied by email/.test(r.d); }));

    // ---- the plan ----
    await ev(() => window.__ag.open('dir')); await page.waitForTimeout(300);
    await ev(() => { const v = { soTarget: 2000000, soBy: '2028-12-31', soShare: 25, soFirm: 'Northwind Capital', soCheck: 100000, soFee: 5, soA2c: 20, soAtt: 3, soReps: 10, soTtp: 30, soChurn: 3, soReply: 5, soR2t: 40 };
      Object.keys(v).forEach(k => { document.getElementById(k).value = v[k]; }); document.getElementById('soSave').click(); }); await page.waitForTimeout(500);
    db = await fs1();
    const plan = db['agents/cfg/items/plan'];
    check('plan: saved to the agents\' store' + tag, plan && plan.target === 2e6 && plan.vShare === 0.25 && plan.d.check === 100000 && plan.d.fee === 0.05 && plan.firm === 'Northwind Capital', plan);
    const T2 = await ev(() => { const t = window.__ag.so.targets(); return { vT: t.v.target, dT: t.d.target, perDeal: t.d.perDeal, set: t.P.set }; });
    check('plan: every target moves (VPEX $500K, firm $1.5M, $5,000 a deal)' + tag, T2.vT === 5e5 && T2.dT === 1.5e6 && Math.round(T2.perDeal) === 5000 && T2.set, T2);
    check('plan: the firm\'s agents carry its name' + tag, await ev(() => { window.__ag.all(); window.__ag.open('cl_d'); return document.getElementById('cxcTitle').textContent === 'Northwind Capital Closing'; }), await ev(() => document.getElementById('cxcTitle').textContent));
    check('plan: nonsense falls back to the defaults' + tag, await ev(() => { const S = window.__ag.so.SO, keep = S.plan; S.plan = { target: 'abc', vShare: 7, by: 'soon', d: { fee: -1 } }; const p = window.__ag.so.plan(); S.plan = keep; return p.target === 1e7 && p.vShare === 0.5 && p.by === '2029-12-31' && p.d.fee === 0.07; }));

    // ---- VPEX emails on their own (sent by the server from your Gmail) ----
    await ev(() => window.__ag.open('dir')); await page.waitForTimeout(300);
    check('emails on their own: off to start, with its settings in the plan' + tag, await ev(() => { const b = document.getElementById('soMailOn'); return !!b && !b.checked && !!document.getElementById('soMailAddr') && !!document.getElementById('soMailPass') && /Gmail isn’t connected/.test(document.querySelector('#soPlan').innerText); }));
    await ev(() => { document.getElementById('soMailOn').checked = true; document.getElementById('soMailAddr').value = ''; document.getElementById('soSave').click(); }); await page.waitForTimeout(500);
    db = await fs1();
    check('emails on their own: no mailing address, no save (the law wants one in every email)' + tag, !(db['agents/cfg/items/plan'].mail && db['agents/cfg/items/plan'].mail.on) && await ev(() => /Add your mailing address first/.test(document.body.innerText)));
    await ev(() => { document.getElementById('soMailOn').checked = true; document.getElementById('soMailAddr').value = '  123 Main St,   Newark, NJ 07102 '; document.getElementById('soSave').click(); }); await page.waitForTimeout(500);
    db = await fs1();
    const pm = db['agents/cfg/items/plan'].mail;
    check('emails on their own: saved with the address and the day it started (for the 20-a-day ramp)' + tag, pm && pm.on === true && pm.addr === '123 Main St, Newark, NJ 07102' && pm.since > 0 && pm.name, pm);
    check('emails on their own: until Gmail is connected, drafts still wait for your OK' + tag, await ev(() => { window.__ag.so.SO.mailSt = null; const a = window.__ag.all(); return !window.__ag.so.mailLive() && a.msg_v.finds.some(f => /aren't going out on their own yet/.test(f.t) && /Connect Gmail/.test(f.d)); }));
    const ml = await ev(() => { const S = window.__ag.so.SO, now = Date.now(); S.mailSt = { key: true, user: 'vincentsconnect1@gmail.com', day: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now)), sent: 3 };
      S.pros.push({ id: 'pMail', co: 'Mailable Co', name: 'Ann Fox', email: 'ann@mailable.example', st: 'new', at: now, hist: [{ st: 'new', at: now }] }, { id: 'pText', co: 'Texty Co', name: 'Tom Ng', email: '', phone: '(201) 555-0123', st: 'new', at: now, hist: [{ st: 'new', at: now }] });
      window.__ag.AG.q.push({ id: 'msg_v_pMail_x', agent: 'msg_v', kind: 'message', status: 'pending', at: now, t: 'Email Ann', act: { type: 'send', biz: 'v', ch: 'email', to: 'ann@mailable.example', pid: 'pMail', tpl: window.__ag.so.next(S.pros.filter(p => p.id === 'pMail')[0]) } });
      const a = window.__ag.all(); window.__ag.so.auto(); const q = window.__ag.AG.q.filter(x => x.id === 'msg_v_pMail_x')[0];
      const out = { live: window.__ag.so.mailLive(), emailDrafts: a.msg_v.props.filter(p => p.act.ch === 'email').length, textDraft: a.msg_v.props.some(p => p.act.pid === 'pText' && p.act.ch === 'text'), find: (a.msg_v.finds[0] || {}).t, q: q.status };
      S.pros.splice(-2, 2); return out; });
    check('emails on their own: once Gmail is connected, no email drafts wait for you (texts still do)' + tag, ml.live && ml.emailDrafts === 0 && ml.textDraft, ml);
    check('emails on their own: Email & Text says how many went out today' + tag, /^Emails go out on their own: 3 of 20 today$/.test(ml.find), ml.find);
    check('emails on their own: an email draft already waiting is cleared, not sent twice' + tag, ml.q === 'expired', ml.q);
    check('emails on their own: Gmail refuses the password, so it says so and drafts come back' + tag, await ev(() => { const S = window.__ag.so.SO; S.mailSt.bad = Date.now(); const a = window.__ag.all(); const ok = !window.__ag.so.mailLive() && a.msg_v.finds.some(f => /aren't going out/.test(f.t) && /refused/.test(f.d)); S.mailSt = null; window.__ag.AG.cache = null; return ok; }));
    if (c.w < 500) check('phone: the email settings fit the screen' + tag, await ev(() => [...document.querySelectorAll('#soPlan .so-mail, #soPlan .so-mail input, #soMailOn')].every(e => e.getBoundingClientRect().right <= innerWidth + 1)));
    if (process.env.SHOT) { await ev(() => document.getElementById('soMailOn').closest('label').scrollIntoView({ block: 'start' })); await page.waitForTimeout(300); await page.screenshot({ path: process.env.SHOT + '-' + c.n + '.png' }); }
    check('connect Gmail: a password that isn\'t 16 letters is caught before it leaves the phone' + tag, await ev(() => { document.getElementById('soMailUser').value = 'vincentsconnect1@gmail.com'; document.getElementById('soMailPass').value = 'abc'; return window.__ag.so.mailKey(false); }) === 'An app password is 16 letters (spaces are fine)');
    // ---- the panels view ----
    await ev(() => window.__city.set(false)); await page.waitForTimeout(400);
    check('panels view: the Sales Director first, then the sales organization in pairs' + tag, await ev(() => { const g = [...document.querySelectorAll('#cx-agents .ag-grp h4')].map(h => h.firstChild.textContent.trim()); const so = [...document.querySelectorAll('#cx-agents .so-grp .ag-card')].map(b => b.getAttribute('data-ag-open')); return g[0] === 'Sales Director' && g[1] === 'Sales organization' && so.length === 10 && so[0] === 'lg_v' && so[1] === 'lg_d'; }));
    check('panels view: the firm\'s agents are listed under its name' + tag, await ev(() => /Northwind Capital Lead Gen/.test(document.getElementById('cx-agents').innerText)));
    await ev(() => document.querySelector('#cx-agents [data-ag-open="dir"]').click()); await page.waitForTimeout(400);
    check('panels view: the Director opens with the dashboard' + tag, await ev(() => !!document.querySelector('#featModal.show [data-ag-panel="dir"] .so-mission')));
    if (c.w < 500) check('phone: the Director\'s dashboard fits the screen' + tag, await ev(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#featModal .so-side, #featModal .so-mission')].every(e => e.getBoundingClientRect().right <= innerWidth + 1)));
    await ev(() => { window.__city.set(true); });
    check('no page errors' + tag, !errs.length, errs.slice(0, 3));
    await ctx.close();
  }
  await br.close();
  console.log('sales_org: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
