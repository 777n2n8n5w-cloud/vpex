// VPEX regression check (signature_themes). Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then node tests/signature_themes.js
// The six Signature themes (Design System 3: ds/themes.py + ds/sig/*.css + ds/sig.js -> sig.css, sig.js) are the VPEX owner's
// own: only his login can see, try or use them. Checks: sig.css is built and scoped; contrast; owner-only gating (UI, saved
// choice, other logins); try-on never saves until Keep; switching keeps data; no sideways scroll on every main screen at
// 320/390/1280; each theme's environment mounts and reacts (bolts to the goal, a satellite per call, the cast count, the tape);
// motion off and Reduce Motion stop every decorative animation; the old Signature six move to the new ones; nothing loads for
// anyone else.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const BASE = (process.env.BASE || 'http://127.0.0.1:8765/index.html');
const IDS = ['sig-penthouse', 'sig-strongroom', 'sig-orbit', 'sig-monolith', 'sig-mercury', 'sig-atelier'];
const ENV = { 'sig-penthouse': 'skyline', 'sig-strongroom': 'vault', 'sig-orbit': 'orbit', 'sig-monolith': 'beam', 'sig-mercury': 'mercury', 'sig-atelier': 'atelier' };
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };

// split a selector list on its top-level commas (not the ones inside :is() / :not())
function splitTop(s) { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; }
// ---------- static: build, scoping, contrast ----------
(function staticChecks() {
  let built = true;
  try { cp.execFileSync('python3', [path.join(ROOT, 'ds/build.py'), '--check'], { stdio: 'pipe' }); } catch (e) { built = false; }
  check('sig.css and sig.js are up to date with ds/ (python3 ds/build.py)', built);
  check('the old Signature sources are gone', !fs.existsSync(path.join(ROOT, 'sig')));
  const css = fs.readFileSync(path.join(ROOT, 'sig.css'), 'utf8');
  check('sig.css stays small (only the owner ever downloads it)', css.length < 120000, css.length);
  check('no unexpanded placeholders', !/@T[\s\[.:#,{]/.test(css));
  // every rule is scoped to a Signature theme (or its picker tile), so the public themes can't be touched
  const bad = [];
  (function walk(s0, inKf) {
    const s = s0.replace(/\/\*[\s\S]*?\*\//g, ''); let i = 0;
    while (i < s.length) {
      const open = s.indexOf('{', i); if (open < 0) break;
      const pre = s.slice(i, open).trim();
      let depth = 1, j = open + 1; while (j < s.length && depth) { if (s[j] === '{') depth++; else if (s[j] === '}') depth--; j++; }
      const body = s.slice(open + 1, j - 1);
      if (/^@(media|supports)/.test(pre)) walk(body, false);
      else if (/^@(keyframes|font-face|property)/.test(pre) || inKf) { /* not selectors */ }
      else if (pre) splitTop(pre).forEach(sel => { sel = sel.trim(); if (!/data-(theme|ds)="sig-/.test(sel) && !/^\.th-win\[data-env="/.test(sel)) bad.push(sel); });
      i = j;
    }
  })(css, false);
  check('every rule in sig.css is scoped to a Signature theme', bad.length === 0, bad.slice(0, 4));
  // contrast from each theme's own tokens (as built)
  const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  for (const id of IDS) {
    const m = css.match(new RegExp(':root\\[data-theme="' + id + '"\\] \\{([\\s\\S]*?)\\n\\}'));
    check(id + ': tokens built', !!m); if (!m) continue;
    const tok = {}; m[1].replace(/--([a-z-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g, (x, k, c) => { tok[k] = c; });
    for (const bg of ['bg', 'surface']) {
      check(id + ': text on ' + bg + ' >= 7:1', cr(tok.text, tok[bg]) >= 7, cr(tok.text, tok[bg]).toFixed(2));
      check(id + ': dim text on ' + bg + ' >= 4.5:1', cr(tok['text-dim'], tok[bg]) >= 4.5, cr(tok['text-dim'], tok[bg]).toFixed(2));
      check(id + ': faint text on ' + bg + ' >= 4.5:1', cr(tok['text-faint'], tok[bg]) >= 4.5, cr(tok['text-faint'], tok[bg]).toFixed(2));
    }
    check(id + ': accent on its surface >= 3:1', cr(tok.accent, tok.surface) >= 3, cr(tok.accent, tok.surface).toFixed(2));
    check(id + ': text on accent buttons >= 4.5:1', cr(tok['accent-text'], tok['accent-fill']) >= 4.5, [tok['accent-text'], tok['accent-fill']]);
    ['interested', 'notinterested', 'voicemail', 'noanswer', 'badnum', 'callback'].forEach(o => check(id + ': ' + o + ' color visible on cards >= 3:1', cr(tok[o], tok.surface) >= 3, cr(tok[o], tok.surface).toFixed(2)));
    const cb = (m[1].match(/--call-bg:([^;]+);/) || [])[1] || '', stops = cb.match(/#[0-9A-Fa-f]{6}/g) || [];
    stops.forEach(c => check(id + ': Call label on ' + c + ' >= 4.5:1', cr(tok['call-text'], c) >= 4.5, cr(tok['call-text'], c).toFixed(2)));
  }
})();

// ---------- runtime ----------
const GF = process.env.SIG_FONTS || '';   // optional: a folder with fonts.css + files (screenshots only)
async function boot(br, o) {
  const ctx = await br.newContext({ timezoneId: 'America/New_York', viewport: { width: o.w || 390, height: 844 }, colorScheme: o.scheme || 'dark', isMobile: (o.w || 390) < 500, hasTouch: (o.w || 390) < 500, reducedMotion: o.reduce ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage(); const errs = [], reqs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('request', r => reqs.push(r.url()));
  if (o.force) await ctx.addInitScript(() => { window.__vxForce = true; });
  await page.route(/gstatic\.com\/firebasejs/, r => r.abort());
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route(/^tel:|sms:/, r => r.abort());
  await page.clock.install({ time: new Date('2026-10-21T14:10:00-04:00') });   // inside calling hours, so Call isn't held back
  await page.goto(BASE + '#mockbench'); await page.waitForTimeout(500);
  await page.evaluate(o => {
    const db = demoSeed(), now = Date.now();
    db['members/vOwn'] = { username: 'vincent', name: 'Vincent', role: 'admin', active: true, lastSeen: now };
    localStorage.setItem('vpex_mockbench', '1'); localStorage.setItem('__mockfs', JSON.stringify(db));
    const email = (o.user || 'vincent') + '@dovetail-f863c.firebaseapp.com', uid = o.user === 'sam' ? 'dR2' : 'vOwn';
    localStorage.setItem('__mockauth', JSON.stringify({ [email]: { uid, pw: 'test' } }));
    localStorage.setItem('vpex_oc_seen', String(now));
    if (o.theme) localStorage.setItem('dovetail_dialer_theme_v1', o.theme);
    if (o.flag) localStorage.setItem('vpex_sig_ok', '1');
    if (o.prev) localStorage.setItem('vpex_sig_prev', o.prev);
    if (o.motionOff) localStorage.setItem('dovetail_motion', 'off');
    sessionStorage.setItem('__mocksess', JSON.stringify({ uid, email }));
  }, o);
  reqs.length = 0;
  await page.goto(BASE); await page.waitForTimeout(o.wait || 2400);
  return { ctx, page, errs, reqs };
}
const ev = (page, fn, a) => page.evaluate(fn, a);
const click = async (page, sel, ms) => { await page.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); }, sel); await page.waitForTimeout(ms || 350); };
const overflow = page => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth);

(async () => {
  const br = await chromium.launch();

  // 1. Owner on each theme: paints from the head, no errors, every main screen fits, the theme's own pieces work
  for (const id of IDS) {
    for (const w of [320, 390, 1280]) {
      const { ctx, page, errs } = await boot(br, { theme: id, flag: true, w });
      const st = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), sig: document.documentElement.classList.contains('sig'),
        css: !!(document.getElementById('sigCss') && document.getElementById('sigCss').sheet), js: !!window.VPEXSig, mounted: window.DSENV && DSENV.state.name, ds: document.documentElement.getAttribute('data-ds'),
        bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(), call: !!document.querySelector('.call-btn') }));
      check(id + ' ' + w + ': applied for the owner, its environment mounted', st.t === id && st.sig && st.css && st.js && st.mounted === ENV[id] && st.ds === id, st);
      check(id + ' ' + w + ': its tokens are live', /^#/.test(st.bg), st.bg);
      check(id + ' ' + w + ': lead card and Call button render', st.call);
      for (const v of ['Dial', 'History', 'Pipeline', 'Tasks', 'Vault']) {
        await click(page, '#viewTab' + v, 450);
        const ov = await overflow(page); check(id + ' ' + w + ' ' + v + ': no sideways scroll', ov <= 1, ov);
      }
      await click(page, '#viewTabDial', 400);
      await click(page, '#menuBtn', 350); await click(page, '[data-set-cat="app"]', 350);
      const ovm = await overflow(page); check(id + ' ' + w + ' settings: no sideways scroll', ovm <= 1, ovm);
      await click(page, '#openSigBtn', 900);
      const sm = await ev(page, () => { const m = document.getElementById('sigModal'), b = m.querySelector('.modal'); return { show: m.classList.contains('show'), tiles: m.querySelectorAll('#sigList .th-tile').length, wide: b.scrollWidth - b.clientWidth, active: (m.querySelector('#sigList .th-tile.active') || {}).dataset }; });
      check(id + ' ' + w + ': Signature screen opens with a tile for each theme', sm.show && sm.tiles === IDS.length, sm);
      check(id + ' ' + w + ': Signature screen fits', sm.wide <= 1, sm.wide);
      check(id + ' ' + w + ': current theme marked in use', sm.active && sm.active.themeChoice === id, sm.active);
      await page.keyboard.press('Escape'); await page.waitForTimeout(250);
      check(id + ' ' + w + ': no page errors', errs.length === 0, errs.slice(0, 2));
      await ctx.close();
    }
  }

  // 2. Each environment reacts to the work
  {
    const { ctx, page } = await boot(br, { theme: 'sig-strongroom', flag: true, w: 1280 });
    const lit = async g => { await ev(page, g => { document.documentElement.style.setProperty('--goal-p', String(g)); }, g); await ev(page, () => DSENV.refresh()); return ev(page, () => document.querySelectorAll('.dse-sr-bolts i.on').length); };
    check('strongroom: sixteen bolts on the door', await ev(page, () => document.querySelectorAll('.dse-sr-bolts i').length) === 16);
    const b0 = await lit(0), b5 = await lit(0.5), b1 = await lit(1);
    check('strongroom: the bolts lock as the day reaches its goal', b0 === 0 && b5 === 8 && b1 === 16, [b0, b5, b1]);
    const t0 = await ev(page, () => document.querySelector('.dse-sr-wheel').style.transform);
    await ev(page, () => DSENV.pulse('voicemail')); const t1 = await ev(page, () => document.querySelector('.dse-sr-wheel').style.transform);
    check('strongroom: a logged call turns the wheel', t0 !== t1 && /rotate/.test(t1), [t0, t1]);
    await ctx.close();
  }
  {
    const { ctx, page } = await boot(br, { theme: 'sig-monolith', flag: true, w: 1280 });
    const n = await ev(page, () => ({ cast: document.querySelector('.dse-mo-num').textContent, today: document.getElementById('todayNum').textContent, tex: document.querySelector('.dse-mo-tex').width > 0 }));
    check('monolith: today\u2019s count is cast into the wall', n.cast === n.today && n.tex, n);
    await ctx.close();
  }
  {
    const { ctx, page } = await boot(br, { theme: 'sig-atelier', flag: true });
    const w = async g => { await ev(page, g => { document.documentElement.style.setProperty('--goal-p', String(g)); }, g); await ev(page, () => DSENV.refresh()); return ev(page, () => document.querySelector('.dse-at-tape').style.getPropertyValue('--at-g')); };
    const a0 = await w(0.1), a1 = await w(0.9);
    check('atelier: the tape measure unrolls toward the goal', +a0 < +a1 && +a1 > 0.8, [a0, a1]);
    check('atelier: the tape is numbered', await ev(page, () => document.querySelectorAll('.dse-at-marks span').length) >= 4);
    await ctx.close();
  }
  for (const id of ['sig-penthouse', 'sig-orbit', 'sig-mercury']) {
    const { ctx, page, errs } = await boot(br, { theme: id, flag: true, w: 1280, force: true });
    await page.waitForTimeout(800);
    const r = await ev(page, () => ({ live: DSENV.state.live, c: [...document.querySelectorAll('#dsEnv canvas')].filter(c => c.width > 0).length }));
    check(id + ': its scene draws (motion on)', r.live && r.c >= 1, r);
    await ev(page, () => DSENV.pulse('interested')); await page.waitForTimeout(400);
    check(id + ': a logged call reaches the scene without errors', !errs.length, errs.slice(0, 2));
    await ctx.close();
  }

  // 3. Motion: on = the scene moves; off (Themes switch or the phone's setting) or Reduce Motion = one still frame, nothing animating
  for (const mode of ['on', 'off', 'reduce']) {
    for (const id of IDS) {
      const { ctx, page } = await boot(br, { theme: id, flag: true, force: true, motionOff: mode === 'off', reduce: mode === 'reduce' });
      await page.waitForTimeout(500);
      const r = await ev(page, () => ({ live: DSENV.state.live, anims: document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('#dsEnv')).length }));
      if (mode === 'on') check(id + ': motion on, the environment moves', r.live || r.anims > 0, r);
      else check(id + ': motion ' + mode + ' holds the environment still', !r.live && r.anims === 0, r);
      await ctx.close();
    }
  }

  // 4. Try-on: nothing saved until Keep; Back restores; Keep and Use save; data untouched
  {
    const { ctx, page, errs } = await boot(br, { theme: 'flow' });
    const before = await ev(page, () => ({ k: Object.keys(localStorage).filter(k => /^dovetail_team_|^vpex_team_/.test(k)).map(k => k + ':' + Object.keys(JSON.parse(localStorage.getItem(k) || '{}')).sort().join(',')).join('|'),
      name: (document.querySelector('.lead-name') || {}).textContent, worked: (document.getElementById('progNum') || {}).textContent }));
    check('owner: Signature row shown in Look & app', await ev(page, () => !document.getElementById('openSigBtn').hidden));
    await click(page, '#openThemesBtn', 400);
    check('owner: entry at the top of the standard picker', await ev(page, () => !document.getElementById('sigEntry').hidden));
    check('standard picker never lists Signature themes', await ev(page, () => document.querySelectorAll('[data-theme-choice^="sig-"]').length === 0));
    await click(page, '#sigEntry', 900);
    await click(page, '[data-sig-try="sig-strongroom"]', 700);
    let s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), saved: localStorage.getItem('dovetail_dialer_theme_v1'), bar: !document.getElementById('sigTry').hidden, name: document.getElementById('sigTryName').textContent }));
    check('try: applies live without saving', s.t === 'sig-strongroom' && s.saved === 'flow' && s.bar && s.name === 'Strongroom', s);
    await click(page, '#sigNext', 500); await click(page, '#sigNext', 500); await click(page, '#sigPrev', 500);
    s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), saved: localStorage.getItem('dovetail_dialer_theme_v1') }));
    check('try: cycles through them', s.t === 'sig-orbit' && s.saved === 'flow', s);
    for (const v of ['History', 'Tasks', 'Dial']) await click(page, '#viewTab' + v, 350);
    check('try: the bar stays while using the app', await ev(page, () => !document.getElementById('sigTry').hidden && document.documentElement.getAttribute('data-theme') === 'sig-orbit'));
    await click(page, '#sigBack', 900);
    s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), saved: localStorage.getItem('dovetail_dialer_theme_v1'), sig: document.documentElement.classList.contains('sig'), env: DSENV.state.name, art0: document.getElementById('dsEnv').children.length, over: !!document.getElementById('sigOver'), modal: document.getElementById('sigModal').classList.contains('show') }));
    check('back: restores the old theme and cleans up', s.t === 'flow' && s.saved === 'flow' && !s.sig && s.env === 'meridian', s);
    check('back: returns to the Signature screen', s.modal);
    await click(page, '[data-sig-try="sig-monolith"]', 600); await click(page, '#sigKeep', 600);
    s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), saved: localStorage.getItem('dovetail_dialer_theme_v1'), ok: localStorage.getItem('vpex_sig_ok'), prev: localStorage.getItem('vpex_sig_prev'), bar: document.getElementById('sigTry').hidden }));
    check('keep: saves it, remembers the old theme', s.t === 'sig-monolith' && s.saved === 'sig-monolith' && s.ok === '1' && s.prev === 'flow' && s.bar, s);
    await click(page, '#menuBtn', 300); await click(page, '[data-set-cat="app"]', 300); await click(page, '#openSigBtn', 800);
    await click(page, '[data-sig-use="sig-mercury"]', 700);
    s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), saved: localStorage.getItem('dovetail_dialer_theme_v1'), prev: localStorage.getItem('vpex_sig_prev'), modal: document.getElementById('sigModal').classList.contains('show') }));
    check('use: switches straight away', s.t === 'sig-mercury' && s.saved === 'sig-mercury' && s.prev === 'flow' && !s.modal, s);
    const after = await ev(page, () => ({ k: Object.keys(localStorage).filter(k => /^dovetail_team_|^vpex_team_/.test(k)).map(k => k + ':' + Object.keys(JSON.parse(localStorage.getItem(k) || '{}')).sort().join(',')).join('|'),
      name: (document.querySelector('.lead-name') || {}).textContent, worked: (document.getElementById('progNum') || {}).textContent }));
    check('switching keeps the same lead, progress and saved data', after.name === before.name && after.worked === before.worked && after.k === before.k, { before, after });
    // reload: paints straight from the head
    await page.reload(); await page.waitForTimeout(200);
    const early = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), sig: document.documentElement.classList.contains('sig') }));
    check('reload: applied before the app starts (no flash of another theme)', early.t === 'sig-mercury' && early.sig, early);
    await page.waitForTimeout(2200);
    await click(page, '#menuBtn', 300); await click(page, '[data-set-cat="app"]', 300); await click(page, '#openThemesBtn', 400);
    await click(page, '[data-themecat="floor"]', 400); await click(page, '[data-theme-choice="gallery"]', 500);
    s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), sig: document.documentElement.classList.contains('sig'), env: DSENV.state.name, art0: document.getElementById('dsEnv').children.length }));
    check('picking a standard theme leaves Signature cleanly', s.t === 'gallery' && !s.sig && s.env === 'window', s);
    check('try-on flow: no page errors', errs.length === 0, errs.slice(0, 2));
    await ctx.close();
  }

  // 4b. Stress: 60 fast switches, switching mid-call, resizing; nothing leaks or breaks
  {
    const { ctx, page, errs } = await boot(br, { theme: 'sig-strongroom', flag: true });
    await click(page, '#menuBtn', 300); await click(page, '[data-set-cat="app"]', 300); await click(page, '#openSigBtn', 800);
    await click(page, '[data-sig-try="sig-penthouse"]', 400);
    for (let i = 0; i < 60; i++) await ev(page, () => document.getElementById('sigNext').click());
    await page.waitForTimeout(1200);
    let s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), env: DSENV.state.name, layers: document.querySelectorAll('#dsEnv').length, beacons: document.querySelectorAll('#dsEnv .dse-ph-beacon').length }));
    check('60 fast switches end on the right theme with one clean scene', s.t === 'sig-penthouse' && s.env === 'skyline' && s.layers === 1 && s.beacons === 1, s);
    // mid-call: switch themes while a call is live
    await ev(page, () => document.querySelector('.call-btn').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))); await page.waitForTimeout(1500);
    await ev(page, () => document.getElementById('sigNext').click()); await ev(page, () => document.getElementById('sigNext').click());   // penthouse -> strongroom -> orbit
    await page.waitForTimeout(900);
    s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), live: document.body.classList.contains('st-live'), outs: document.querySelectorAll('#outcomesRow [data-outcome]').length }));
    check('switching mid-call keeps the call live', s.t === 'sig-orbit' && s.live && s.outs >= 4, s);
    await ev(page, () => document.querySelector('#outcomesRow [data-outcome="voicemail"]').click()); await page.waitForTimeout(800);
    check('logging the call still works after switching', await ev(page, () => !document.body.classList.contains('st-live')));
    await click(page, '#sigBack', 900);
    for (const [w, h] of [[1280, 900], [320, 640], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(400);
      const r = await ev(page, () => ({ ov: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth, door: (document.querySelector('.dse-sr-door') || {}).style ? document.querySelector('.dse-sr-door').style.width : null }));
      check('strongroom re-lays its door at ' + w + 'x' + h + ' and nothing scrolls sideways', r.ov <= 1 && /px$/.test(r.door || ''), r);
    }
    check('stress: no page errors', errs.length === 0, errs.slice(0, 2));
    await ctx.close();
  }

  // 4c. The old Signature six move to the new ones on the owner's phone
  for (const [old, now] of [['sig-urushi', 'sig-strongroom'], ['sig-horologe', 'sig-monolith'], ['sig-prism', 'sig-mercury']]) {
    const { ctx, page } = await boot(br, { theme: old, flag: true });
    const s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), saved: localStorage.getItem('dovetail_dialer_theme_v1') }));
    check('owner: ' + old + ' becomes ' + now, s.t === now && s.saved === now, s);
    await ctx.close();
  }

  // 5. Anyone else: never sees them, a saved one is undone at sign-in, and nothing extra loads
  {
    const { ctx, page, errs, reqs } = await boot(br, { user: 'sam', theme: 'sig-strongroom', flag: true, prev: 'flow', wait: 2600 });
    const s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), sig: document.documentElement.classList.contains('sig'), ok: localStorage.getItem('vpex_sig_ok'), saved: localStorage.getItem('dovetail_dialer_theme_v1'), row: document.getElementById('openSigBtn').hidden }));
    check('other login: phone goes back to its own theme, flag cleared', s.t === 'flow' && !s.sig && !s.ok && s.saved === 'flow', s);
    check('other login: no Signature row', s.row);
    await click(page, '#menuBtn', 300); await click(page, '[data-set-cat="app"]', 300); await click(page, '#openThemesBtn', 400);
    check('other login: no entry in the picker', await ev(page, () => document.getElementById('sigEntry').hidden && document.querySelectorAll('[data-theme-choice^="sig-"]').length === 0));
    await ev(page, () => { const b = document.getElementById('sigEntry'); b.hidden = false; b.click(); }); await page.waitForTimeout(700);
    check('other login: forcing the hidden button open does nothing', await ev(page, () => !document.getElementById('sigModal').classList.contains('show')));
    check('other login: no page errors', errs.length === 0, errs.slice(0, 2));
    await ctx.close();
  }
  {
    const { ctx, page, reqs } = await boot(br, { user: 'sam', theme: 'flow' });
    await click(page, '#menuBtn', 300); await click(page, '[data-set-cat="app"]', 300); await click(page, '#openThemesBtn', 600);
    const extra = reqs.filter(u => /sig\.(css|js)|fonts\/ds\/(cormorant|cinzel|michroma|unbounded|caslondisplay)/.test(u));
    check('other login: no Signature styles, script or fonts downloaded', extra.length === 0, extra);
    await ctx.close();
  }
  {
    // a phone that never had the owner on it ignores a hand-set theme value
    const { ctx, page } = await boot(br, { user: 'sam', theme: 'sig-mercury' });
    const s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), saved: localStorage.getItem('dovetail_dialer_theme_v1') }));
    check('no flag: a typed-in Signature theme is ignored', s.t !== 'sig-mercury' && s.saved !== 'sig-mercury', s);
    await ctx.close();
  }
  {
    // the owner's demo office looks standard (it's for showing people)
    const { ctx, page } = await boot(br, { theme: 'sig-atelier', flag: true, prev: 'gallery' });
    await page.goto(BASE + '#demo'); await page.reload(); await page.waitForTimeout(2200);
    const s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), ok: localStorage.getItem('vpex_sig_ok'), saved: localStorage.getItem('dovetail_dialer_theme_v1') }));
    check('demo office: shows a standard theme but keeps his choice', s.t !== 'sig-atelier' && s.ok === '1' && s.saved === 'sig-atelier', s);
    await ctx.close();
  }

  await br.close();
  console.log((fail ? 'FAILED ' : 'ok ') + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
