// VPEX regression check (command_city). Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then NODE_PATH=<dir with playwright> node tests/command_city.js
// Command drawn as a city, on the in-page backend with command_center's fictional operation (Mia dialing, Sam idle, Jordan
// not started; four customer offices; a failed automation run). Checks: the city is Command's default view; a tower per rep,
// a building per office, a station per workflow; light beams over what needs you; the dock flies into a district and opens
// its real panel in the card (buttons still work); tapping a tower opens that rep, tapping an office opens that office;
// Esc and Back come out of a district, then Esc closes Command; Panels switches back and is remembered; phone and desktop;
// no page errors, and the weather lookup failing changes nothing.
const fs = require('fs');
const { chromium } = require('playwright');
const BASE = (process.env.BASE || 'http://127.0.0.1:8765/index.html');
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
// the same fictional operation as the Command Center test
const src = fs.readFileSync(__dirname + '/command_center.js', 'utf8');
const M = {}; new Function('module', 'require', src.slice(0, src.indexOf('(async () => {')).replace(/^const \{ chromium \}.*$/m, '') + '\nmodule.seed = seed; module.GH = GH; module.NOW = NOW;')(M, require);

(async () => {
  const br = await chromium.launch();
  for (const c of [{ w: 390, h: 844, n: 'phone' }, { w: 1280, h: 860, n: 'desktop' }]) {
    const tag = ' (' + c.n + ')';
    const ctx = await br.newContext({ viewport: { width: c.w, height: c.h }, isMobile: c.w < 500, hasTouch: c.w < 500, timezoneId: 'America/New_York' });
    const page = await ctx.newPage(); const errs = [], warns = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (/Command City/.test(m.text())) warns.push(m.text()); });
    await page.clock.install({ time: new Date(M.NOW) });
    await page.route(/gstatic\.com\/firebasejs|fonts\.googleapis/, r => r.abort());
    await page.route(/api\.github\.com/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(M.GH) }));
    await page.route(/open-meteo\.com/, r => r.abort());   // no weather: the city still draws
    await page.goto(BASE + '#mockbench'); await page.waitForTimeout(500);
    await page.evaluate(([db]) => { localStorage.clear(); localStorage.setItem('vpex_mockbench', '1'); localStorage.setItem('__mockfs', JSON.stringify(db));
      localStorage.setItem('__mockauth', JSON.stringify({ 'vincent@dovetail-f863c.firebaseapp.com': { uid: 'vOwn', pw: 'testpass1' } }));
      sessionStorage.setItem('__mocksess', JSON.stringify({ uid: 'vOwn', email: 'vincent@dovetail-f863c.firebaseapp.com' })); }, [M.seed()]);
    await page.goto(BASE + '?go=1'); await page.waitForTimeout(3200);
    const ev = (f, a) => page.evaluate(f, a);
    await ev(() => document.getElementById('cmdBtn').click());
    await page.clock.runFor(4000); await page.waitForTimeout(300);

    check('Command opens as the city' + tag, await ev(() => { const r = document.getElementById('cmd'); return r.classList.contains('cxc-on') && getComputedStyle(document.getElementById('cxCity')).display === 'block' && getComputedStyle(document.querySelector('#cmd .cx-grid')).display === 'none'; }));
    check('the canvas fills the screen and is drawn' + tag, await ev(() => { const cv = document.getElementById('cxcCv'), r = cv.getBoundingClientRect(); if (r.width !== innerWidth || r.height !== innerHeight || !cv.width) return false;
      const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let lit = 0; for (let i = 0; i < d.length; i += 4 * 97) if (d[i] + d[i + 1] + d[i + 2] > 120) lit++; return lit > 50; }));
    const S = await ev(() => { const s = window.__city.s; return { reps: s.B.filter(b => b.kind === 'tower').map(b => b.id + ':' + b.state + ':' + b.calls), offices: s.B.filter(b => b.kind === 'office').map(b => b.id + ':' + (b.alarm ? 'alarm' : b.paid ? 'paid' : 'trial')),
      stations: s.B.filter(b => b.kind === 'station').map(b => b.name + ':' + b.st), beac: s.beac.map(b => b.dist + (b.alert ? '!' : '') + b.n).sort(), hq: !!s.by['hq:tower'] }; });
    check('a tower per rep, Mia live with 30 calls, Sam idle, Jordan not started' + tag, S.reps.join() === 'rep:r1:live:30,rep:r2:idle:8,rep:r3:off:0', S.reps);
    check('Mia is the tallest tower' + tag, await ev(() => { const s = window.__city.s, t = s.B.filter(b => b.kind === 'tower'); return t.every(b => b.h <= s.by['rep:r1'].h); }));
    check('a building per office, Harbor alarmed (declined card), Quiet paid, two trials' + tag, S.offices.length === 4 && S.offices.includes('off:harbor-ins:alarm') && S.offices.includes('off:quietco:paid') && S.offices.includes('off:acme:trial') && S.offices.includes('off:newco:trial'), S.offices);
    check('a station per workflow; the failed check is red' + tag, S.stations.length === 6 && S.stations.includes('Notifications daily check:fail') && S.stations.includes('Website:ok') && S.stations.includes('Instagram bot:run'), S.stations);
    check('beams over what needs you: offices urgent, floor, systems urgent, content' + tag, S.beac.some(x => /^offices!/.test(x)) && S.beac.some(x => /^floor/.test(x)) && S.beac.some(x => /^systems!/.test(x)) && S.beac.some(x => /^content/.test(x)), S.beac);
    check('HQ stands in the middle' + tag, S.hq);
    const dock = await ev(() => document.getElementById('cxcDock').innerText.replace(/\s+/g, ' ').trim());
    check('the dock scrolls sideways on a phone (only the city itself takes over touch)' + tag, await ev(() => getComputedStyle(document.getElementById('cxcDock')).touchAction !== 'none' && getComputedStyle(document.getElementById('cxcCv')).touchAction === 'none'));
    check('district names are on the city and can be tapped' + tag, await ev(() => window.__city.s.hits.filter(h => h.dist).length >= 6));
    check('dock: Brief, Follow-ups, Approvals waiting, Needs you count, Call plan, Ask, More' + tag, /^Brief Follow-ups( \d+)? Approvals \d+ Needs you 11 Call plan Ask the city More$/.test(dock), dock);
    check('More holds every district' + tag, await ev(() => { window.__ag.more(true); const t = document.getElementById('cxcMore').innerText.replace(/\s+/g, ' '); window.__ag.more(false); return ['Headquarters', 'Your floor', 'Offices', 'Hiring', 'Growth', 'Content', 'Systems', 'City Hall', 'Wall Street', 'Research Row', 'Ops Center', 'Agent HQ', 'Firm Floor', 'Security', 'Pulse Square', 'Dispatch', 'Investor Row', 'Pre-IPO Row', 'Competitor Watch'].every(n => t.includes(n)); }));
    check('ticker shows the latest pulse' + tag, /interested|callback|signup|started dialing/i.test(await ev(() => document.getElementById('cxcTick').innerText)));
    check('status line still reads like the panels' + tag, /^3 urgent · 1[01] need you · 3 ideas$/.test(await ev(() => document.getElementById('cxStatus').textContent)), await ev(() => document.getElementById('cxStatus').textContent));

    // into Your floor from the dock
    await ev(() => document.querySelector('[data-cxc-go="floor"]').click()); await page.clock.runFor(2000); await page.waitForTimeout(200);
    check('floor: card open with the real floor panel inside' + tag, await ev(() => { const c = document.getElementById('cxcCard'); return c.classList.contains('open') && document.getElementById('cxcBody').contains(document.getElementById('cx-floor')) && document.querySelectorAll('#cx-floor .cx-reps .cx-tr:not(.cx-th)').length === 3; }));
    check('floor: title and live subtitle' + tag, await ev(() => document.getElementById('cxcTitle').textContent === 'Your floor' && /38 calls · 1 dialing/.test(document.getElementById('cxcSub').textContent)));
    check('floor: camera flew in' + tag, await ev(() => window.__city.s.cam.z > window.__city.s.homeZ0 * 1.5 && window.__city.s.open === 'floor'));
    check('floor: buttons in the card still work (This week)' + tag, await ev(() => { document.querySelector('#cxcBody [data-cx-range="week"]').click(); return true; }) && await (async () => { await page.waitForTimeout(250); return ev(() => /this week/.test(document.querySelector('#cx-floor .cx-mini').innerText)); })());
    await ev(() => document.querySelector('#cxcBody [data-cx-range="today"]').click()); await page.waitForTimeout(150);
    // tap Mia's tower
    const mia = await ev(() => { const c = window.__city, b = c.s.by['rep:r1']; return c.scr(c.p(b.x + b.w / 2, b.y + b.d / 2, b.hh * 0.45)); });
    await page.mouse.click(mia[0], mia[1]); await page.waitForTimeout(400);
    check('tapping Mia’s tower opens Mia' + tag, /Mia Chen/.test(await ev(() => [...document.querySelectorAll('.modal-overlay.show')].map(m => m.innerText).join('|'))));
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    if (await ev(() => !!document.querySelector('.modal-overlay.show'))) { await ev(() => { const m = document.querySelector('.modal-overlay.show'); m.classList.remove('show'); }); }
    // Offices from the brief's tile route too: jump straight to an office building
    await ev(() => document.querySelector('[data-cxc-go="offices"]').click()); await page.clock.runFor(2000); await page.waitForTimeout(200);
    check('offices: card holds the offices panel; floor panel went back' + tag, await ev(() => document.getElementById('cxcBody').contains(document.getElementById('cx-offices')) && !document.getElementById('cxcBody').contains(document.getElementById('cx-floor')) && document.querySelector('#cmd .cx-main').contains(document.getElementById('cx-floor'))));
    const hb = await ev(() => { const c = window.__city, b = c.s.by['off:harbor-ins']; return c.scr(c.p(b.x + b.w / 2, b.y + b.d / 2, b.hh * 0.45)); });
    await page.mouse.click(hb[0], hb[1]); await page.waitForTimeout(400);
    check('tapping Harbor’s building opens Harbor Insurance' + tag, /Harbor Insurance/.test(await ev(() => [...document.querySelectorAll('.modal-overlay.show')].map(m => m.innerText).join('|'))));
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    if (await ev(() => !!document.querySelector('.modal-overlay.show'))) { await ev(() => { const m = document.querySelector('.modal-overlay.show'); m.classList.remove('show'); }); }
    // Needs you, filtered to a district by its beam
    await ev(() => document.querySelector('[data-cxc-needs]').click()); await page.waitForTimeout(300);
    check('Needs you opens the real list in the card' + tag, await ev(() => document.getElementById('cxcBody').contains(document.getElementById('cx-needs')) && document.querySelectorAll('#cx-needs .cx-in').length >= 10));
    // Brief's KPI tiles fly to their district instead of scrolling
    await ev(() => window.__city.open('hq')); await page.clock.runFor(1500); await page.waitForTimeout(200);
    check('HQ holds the brief' + tag, /Good afternoon, Vincent/.test(await ev(() => document.getElementById('cxcBody').innerText)));
    check('the brief\u2019s tiles fit the card (two across, nothing overlapping)' + tag, await ev(() => { const k = [...document.querySelectorAll('#cxcBody .cx-kpi')]; if (k.length < 6) return false;
      const cols = new Set(k.map(x => Math.round(x.getBoundingClientRect().left))).size; return cols === 2 && k.every(x => { const v = x.querySelector('.cx-kv'); return v.scrollWidth <= v.clientWidth + 1 && x.scrollWidth <= x.clientWidth + 1; }); }));
    await ev(() => document.querySelector('#cxcBody .cx-kpi[data-cx-go="floor"]').click()); await page.clock.runFor(1500); await page.waitForTimeout(200);
    check('a brief tile flies to its district' + tag, await ev(() => window.__city.s.open === 'floor' && document.getElementById('cxcTitle').textContent === 'Your floor'));
    // Esc: out of the district first, then out of Command
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    check('Esc comes out of the district, Command stays' + tag, await ev(() => !document.getElementById('cxcCard').classList.contains('open') && !document.getElementById('cmd').hidden && window.__city.s.open === ''));
    // tapping the ground of a district opens it; tapping empty sky closes nothing harmful
    await page.clock.runFor(1500);
    const ground = await ev(() => { const c = window.__city; return c.scr(c.p(9, 39, 0)); });
    await page.mouse.click(ground[0], ground[1]); await page.clock.runFor(1500); await page.waitForTimeout(200);
    check('tapping a district’s ground opens it (Hiring)' + tag, await ev(() => window.__city.s.open === 'hiring' && document.getElementById('cxcBody').contains(document.getElementById('cx-hiring'))));
    await ev(() => document.getElementById('cxcBack').click()); await page.waitForTimeout(200);
    check('Back closes the card' + tag, await ev(() => !document.getElementById('cxcCard').classList.contains('open')));
    // the sky chip cycles live / night / day and remembers
    await ev(() => document.getElementById('cxcSky').click());
    check('sky chip: night view, remembered' + tag, await ev(() => window.__city.s.sky === 'night' && JSON.parse(localStorage.getItem('vpex_cmd_prefs')).sky === 'night'));
    // Panels: back to the list, remembered next time
    await ev(() => document.getElementById('cxView').click()); await page.waitForTimeout(300);
    check('Panels switches back to the list' + tag, await ev(() => !document.getElementById('cmd').classList.contains('cxc-on') && getComputedStyle(document.querySelector('#cmd .cx-grid')).display !== 'none' && !window.__city.s.on && document.querySelectorAll('#cx-floor .cx-reps .cx-tr').length > 1));
    check('every panel is back in place' + tag, await ev(() => ['brief', 'needs', 'floor', 'offices', 'hiring', 'pulse', 'growth', 'content', 'systems', 'controls'].every(k => { const el = document.getElementById('cx-' + k); return el && document.querySelector('#cmd .cx-grid').contains(el); })));
    await ev(() => document.getElementById('cxClose').click()); await page.waitForTimeout(200);
    await ev(() => document.getElementById('cmdBtn').click()); await page.waitForTimeout(800);
    check('Panels is remembered' + tag, await ev(() => !document.getElementById('cmd').classList.contains('cxc-on')));
    await ev(() => document.getElementById('cxView').click()); await page.clock.runFor(1500); await page.waitForTimeout(200);
    check('City again' + tag, await ev(() => document.getElementById('cmd').classList.contains('cxc-on') && window.__city.s.on));
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    check('Esc from the city closes Command and stops drawing' + tag, await ev(() => document.getElementById('cmd').hidden && !window.__city.s.on));
    check('every frame drew cleanly' + tag, !warns.length, warns.slice(0, 3));
    check('no page errors' + tag, errs.length === 0, errs.slice(0, 5));
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
