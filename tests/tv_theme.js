// VPEX regression check (tv_theme): Floor TV wears the whole theme, and moves with it.
//  - The app behind the TV steps aside, so the theme's own room (background, lights, texture, effects) fills the screen;
//    closing the TV brings the app back.
//  - Panels are the theme's cards (frame, card background), headings and numbers use the theme's display type, the
//    theme's motif sits in the board's corner, and each kit adds its accent (Terminal's "//" headings).
//  - Motion: the screen opens in sequence (then settles), a turning board deals its rows in, a number that climbs rolls
//    with a light across its card, the room warms with the floor's pace. Motion off: none of it, nothing hidden.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/tv_theme.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };

async function open(br, theme, opts = {}) {
  const ctx = await br.newContext({ viewport: opts.vp || { width: 1920, height: 1080 }, timezoneId: 'America/New_York' });
  await ctx.addInitScript(([t, o]) => { if (o.force) window.__vxForce = true; try { localStorage.setItem('dovetail_dialer_theme_v1', t); if (o.still) localStorage.setItem('dovetail_motion', 'off'); } catch (e) {} }, [theme, opts]);
  await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  // a weekday afternoon, so the demo floor has calls and conversations today whatever time the test runs (at 1 AM the
  // board is empty and nobody wears the crown)
  await p.clock.setSystemTime(new Date(opts.at || '2026-11-17T14:30:00-05:00'));
  await p.goto(BASE + (opts.hash || '#demo-insurance')); await p.waitForTimeout(2600);
  await p.evaluate(() => window.__vpexTvTest.open());
  return { ctx, p, errs };
}
const look = p => p.evaluate(() => {
  const cs = (sel, pseudo) => { const e = document.querySelector(sel); return e ? getComputedStyle(e, pseudo || null) : null; };
  return {
    shell: getComputedStyle(document.querySelector('.shell')).visibility, tvBg: cs('#floorTv').backgroundColor,
    atmo: cs('#vxAtmo').visibility, kpiBg: cs('#floorTv .tv-kpi').backgroundImage, kpiShadow: cs('#floorTv .tv-kpi').boxShadow,
    brandFont: cs('#floorTv .tv-brand b').fontFamily, brandCase: cs('#floorTv .tv-brand b').textTransform, numFont: cs('#floorTv .tv-kpi b').fontFamily,
    art: cs('#floorTv .tv-board', '::before').backgroundImage, h3Before: cs('#floorTv .tv-panel h3', '::before').content,
    rule: cs('#floorTv .tv-top', '::after').backgroundImage, heat: document.body.style.getPropertyValue('--heat'),
    boot: document.getElementById('floorTv').classList.contains('tv-boot'), overflow: document.documentElement.scrollWidth > innerWidth + 1 || document.getElementById('floorTv').scrollWidth > innerWidth + 1
  };
});

(async () => {
  const br = await chromium.launch();
  // ---- Royal (ledger kit): the theme's room, cards, type and motif ----
  {
    const { ctx, p, errs } = await open(br, 'royal'); await p.waitForTimeout(800);
    const L = await look(p);
    check('royal: the app steps aside while the TV is up (its room shows through)', L.shell === 'hidden' && L.atmo === 'visible' && /rgba\(0, 0, 0, 0\)|transparent/.test(L.tvBg), L);
    check('royal: the numbers sit on the theme’s cards (card background inside its gold frame, its shadow)', /linear-gradient/.test(L.kpiBg) && /rgb\(240, 213, 138\)/.test(L.kpiBg) && L.kpiShadow !== 'none', L.kpiBg.slice(0, 300));
    check('royal: headings and numbers in the theme’s display type (Cinzel, capitals)', /Cinzel/.test(L.brandFont) && L.brandCase === 'uppercase' && /Cinzel/.test(L.numFont), L);
    check('royal: the theme’s motif in the board’s corner', /data:image\/svg/.test(L.art), L.art.slice(0, 60));
    check('royal: the theme’s header rule under the top line', /linear-gradient/.test(L.rule), L.rule);
    check('royal: the room warms with the floor’s pace', +L.heat >= 0.08 && +L.heat <= 1, L.heat);
    check('tests see it settled (no opening sequence under automation)', !L.boot);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    const back = await p.evaluate(() => ({ shell: getComputedStyle(document.querySelector('.shell')).visibility, heat: document.body.style.getPropertyValue('--heat'), tv: !!document.getElementById('floorTv') }));
    check('closing the TV brings the app back and gives the room back its own pace', back.shell === 'visible' && !back.heat && !back.tv, back);
    check('royal: no page errors', !errs.length, errs.slice(0, 3));
    await ctx.close();
  }
  // ---- Terminal (hud kit) and the house theme: each in its own hand ----
  {
    const { ctx, p } = await open(br, 'terminal'); await p.waitForTimeout(800);
    const L = await look(p);
    check('terminal: HUD headings start with //', /\/\//.test(L.h3Before), L.h3Before);
    await ctx.close();
    const f = await open(br, 'flow'); await f.p.waitForTimeout(800);
    const tab = await f.p.evaluate(() => { const t = document.querySelector('#floorTv .tv-tab.on'); return t ? getComputedStyle(t).backgroundColor : ''; });
    check('house theme: the board’s selected tab is filled (its tabs are underlines in the app)', tab && !/rgba\(0, 0, 0, 0\)/.test(tab), tab);
    await f.ctx.close();
  }
  // ---- Motion on: the opening sequence, the board dealing in, numbers rolling ----
  {
    const { ctx, p, errs } = await open(br, 'royal', { force: true }); await p.waitForTimeout(300);
    let m = await p.evaluate(() => ({ boot: document.getElementById('floorTv').classList.contains('tv-boot'), kpi: getComputedStyle(document.querySelector('#floorTv .tv-kpi')).animationName, row: getComputedStyle(document.querySelector('#floorTv .tv-row')).animationName, hr: getComputedStyle(document.querySelector('#floorTv .tv-hr i')).animationName }));
    check('motion: the screen opens in sequence (cards rise, rows deal in, the hours grow)', m.boot && /tvRise/.test(m.kpi) && /tvRowIn/.test(m.row) && /tvGrowY/.test(m.hr), m);
    await p.waitForTimeout(3000);
    m = await p.evaluate(() => ({ boot: document.getElementById('floorTv').classList.contains('tv-boot'), k: [...document.querySelectorAll('#floorTv .tv-kpi b')].map(b => b.textContent) }));
    check('motion: then it settles, every number at its real value', !m.boot && /^\d/.test(m.k[0]), m);
    const real = await p.evaluate(() => window.__vpexTvTest.data().calls.toLocaleString());
    check('motion: the calls count lands on the real number', m.k[0] === real, { shown: m.k[0], real });
    await p.evaluate(() => document.querySelector('#floorTv [data-tv-metric="1"]').click()); await p.waitForTimeout(100);
    m = await p.evaluate(() => ({ deal: document.querySelector('#floorTv .tv-board').classList.contains('tv-deal'), row: getComputedStyle(document.querySelector('#floorTv .tv-row')).animationName, bar: getComputedStyle(document.querySelector('#floorTv .tv-bar i')).animationName }));
    check('motion: a new ranking deals its rows in and draws its bars', m.deal && /tvRowIn/.test(m.row) && /tvGrowX/.test(m.bar), m);
    const lead = await p.evaluate(() => { const r = document.querySelector('#floorTv .tv-row.top .tv-rank'); return r ? getComputedStyle(r).animationName : ''; });
    check('motion: the leader’s crown keeps time', /tvCrown/.test(lead), lead);
    check('motion: no page errors', !errs.length, errs.slice(0, 3));
    await ctx.close();
  }
  // ---- Motion off: nothing moves, nothing is hidden ----
  {
    const { ctx, p } = await open(br, 'royal', { force: true, still: true }); await p.waitForTimeout(300);
    const m = await p.evaluate(() => ({ boot: document.getElementById('floorTv').classList.contains('tv-boot'), row: getComputedStyle(document.querySelector('#floorTv .tv-row')).animationName, op: getComputedStyle(document.querySelector('#floorTv .tv-kpi')).opacity }));
    check('motion off: no opening sequence, everything shown at once', !m.boot && m.row === 'none' && m.op === '1', m);
    await ctx.close();
  }
  // ---- Phone width: still fits ----
  {
    const { ctx, p } = await open(br, 'terminal', { vp: { width: 390, height: 844 } }); await p.waitForTimeout(800);
    const L = await look(p);
    check('phone: nothing runs off the side', !L.overflow, L.overflow);
    await ctx.close();
  }
  await br.close();
  console.log('tv_theme: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
