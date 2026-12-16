// VPEX regression check (design_themes): Design System 3, the public themes.
// Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then NODE_PATH=<dir with playwright> node tests/design_themes.js
//  - Built from ds/ (python3 ds/build.py --check); no styles left for retired themes (tools/prune_themes.py --check).
//  - Eleven public themes in two collections (Essentials: VPEX, VPEX Light, High contrast; Floor: eight worlds), each with
//    readable tokens (text 7:1, secondary 4.5:1, Call label 4.5:1 on every stop of its fill).
//  - The 107 retired themes all move to an existing new theme: a stored choice, a synced choice, a typed-in one.
//  - The picker: collection tabs, a tile per theme with its scene in miniature, picking applies and saves, no Signature tiles.
//  - Every theme at 390 and 1280: applied, its environment mounted, Call on one line, no sideways scroll on the main
//    screens, a call logs with no page errors.
//  - Motion: the environment moves with Motion on, holds still with Motion off, Reduce Motion, or when idle; a logged call
//    sends a burst from the Call button.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
const ALL = JSON.parse(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/^  var THEMES = (\[.*\]);$/m)[1]);
const ENV = {}; ALL.forEach(t => { ENV[t.id] = t.env === 'none' ? '' : t.env; });
const COLS = { essentials: 3, floor: 8, places: 9, sports: 7, seasons: 9, styles: 8 };
// this file walks every screen for the first two collections; tests/design_collections.js does the other four
const IDS = (process.env.DS_COLS || 'essentials,floor').split(',').reduce((a, c) => a.concat(ALL.filter(t => t.col === c).map(t => t.id)), []);
let P = 0, F = 0;
const check = (label, ok, info) => { if (ok) P++; else { F++; console.log('FAIL', label, info === undefined ? '' : JSON.stringify(info)); } };
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

(function staticChecks() {
  for (const [tool, args] of [['ds/build.py', ['--check']], ['tools/prune_themes.py', ['--check']]]) {
    let ok = true; try { cp.execFileSync('python3', [path.join(ROOT, tool)].concat(args), { stdio: 'pipe' }); } catch (e) { ok = false; }
    check(tool + ' --check', ok);
  }
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const themes = JSON.parse(html.match(/^  var THEMES = (\[.*\]);$/m)[1]);
  check('44 public themes (50 with the owner\u2019s six)', themes.length === 44, themes.length);
  for (const [c, n] of Object.entries(COLS)) check('collection ' + c + ' has ' + n, themes.filter(t => t.col === c).length === n, themes.filter(t => t.col === c).map(t => t.id));
  check('every public theme has its own stylesheet or is plain', themes.every(t => t.env === 'none' || fs.existsSync(path.join(ROOT, 'ds/themes', t.id + '.css'))), themes.filter(t => !fs.existsSync(path.join(ROOT, 'ds/themes', t.id + '.css'))).map(t => t.id));
  check('no Signature theme in the public list', !themes.some(t => /^sig-/.test(t.id)));
  const retired = JSON.parse(html.match(/var THEME_RETIRED = (\{.*?\});/)[1]);
  const pub = new Set(themes.map(t => t.id)), sig = ['sig-penthouse', 'sig-strongroom', 'sig-orbit', 'sig-monolith', 'sig-mercury', 'sig-atelier'];
  check('all 95 retired themes have a new home (the other 15 old names are themes again)', Object.keys(retired).length === 95, Object.keys(retired).length);
  check('no current theme is also listed as retired', !Object.keys(retired).some(k => pub.has(k)), Object.keys(retired).filter(k => pub.has(k)));
  const lost = Object.entries(retired).filter(([k, v]) => !(pub.has(v) || sig.includes(v)) || (/^sig-/.test(k) !== /^sig-/.test(v)));
  check('retired public themes go to public ones, retired Signature to Signature', !lost.length, lost.slice(0, 4));
  for (const id of themes.map(t => t.id)) {
    const tokSrc = html.slice(html.indexOf('/* DS:TOKENS:BEGIN'), html.indexOf('/* DS:TOKENS:END */'));
    const m = tokSrc.match(new RegExp('\\[data-theme="' + id + '"\\] \\{([^}]*)\\}'));
    check(id + ': tokens built', !!m); if (!m) continue;
    const tok = {}; m[1].replace(/--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g, (x, k, c) => { tok[k] = c; });
    for (const bg of ['bg', 'surface']) {
      check(id + ': text on ' + bg + ' >= 7:1', cr(tok.text, tok[bg]) >= 7, cr(tok.text, tok[bg]).toFixed(2));
      check(id + ': secondary text on ' + bg + ' >= 4.5:1', cr(tok['text-dim'], tok[bg]) >= 4.5, cr(tok['text-dim'], tok[bg]).toFixed(2));
      check(id + ': faint text on ' + bg + ' >= 4.5:1', cr(tok['text-faint'], tok[bg]) >= 4.5, cr(tok['text-faint'], tok[bg]).toFixed(2));
    }
    check(id + ': accent marks visible on its surface >= 3:1', cr(tok.accent, tok.surface) >= 3, cr(tok.accent, tok.surface).toFixed(2));
    ['interested', 'notinterested', 'voicemail', 'noanswer', 'badnum', 'callback'].forEach(o => check(id + ': ' + o + ' visible on cards >= 3:1', cr(tok[o], tok.surface) >= 3, cr(tok[o], tok.surface).toFixed(2)));
    const cb = (m[1].match(/--call-bg:([^;]+);/) || [])[1] || '', stops = cb.match(/#[0-9A-Fa-f]{6}/g) || [];
    check(id + ': Call fill found', stops.length > 0, cb);
    stops.forEach(c => check(id + ': Call label on ' + c + ' >= 4.5:1', cr(tok['call-text'], c) >= 4.5, cr(tok['call-text'], c).toFixed(2)));
  }
})();

async function boot(br, o) {
  const ctx = await br.newContext({ viewport: { width: o.w, height: o.w > 900 ? 860 : 844 }, colorScheme: o.scheme || 'dark', isMobile: o.w < 500, hasTouch: o.w < 500,
    reducedMotion: o.reduce ? 'reduce' : 'no-preference', timezoneId: 'America/New_York' });
  await ctx.addInitScript(o => { try { if (o.force) window.__vxForce = true; if (o.theme) localStorage.setItem('dovetail_dialer_theme_v1', o.theme); if (o.still) localStorage.setItem('dovetail_motion', 'off'); } catch (e) {} }, o);
  await ctx.route(/gstatic|googleapis|cloudfunctions/, r => r.abort());
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.clock.setSystemTime(new Date('2026-11-17T14:30:00-05:00'));
  await page.goto(BASE + '#demo-' + (o.ind || 'insurance')); await page.waitForTimeout(o.wait || 2400);
  return { ctx, page, errs };
}
const ev = (page, fn, a) => page.evaluate(fn, a);
const click = async (page, sel, ms) => { await page.evaluate(s => { const e = document.querySelector(s); if (e) e.click(); }, sel); await page.waitForTimeout(ms || 350); };
const overflow = page => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth);

(async () => {
  const br = await chromium.launch();
  // 1. The picker
  {
    const { ctx, page, errs } = await boot(br, { w: 390, theme: 'flow' });
    await click(page, '#openThemesBtn', 500);
    const tabs = await ev(page, () => [...document.querySelectorAll('#themeCats [data-themecat]')].map(b => b.getAttribute('data-themecat')));
    check('picker: Essentials and Floor collections (no Signature for anyone but the owner)', tabs.includes('essentials') && tabs.includes('floor') && !tabs.includes('sig'), tabs);
    const ess = await ev(page, () => [...document.querySelectorAll('#themeSwatchRow [data-theme-choice]')].map(b => b.getAttribute('data-theme-choice')));
    check('Essentials lists VPEX, VPEX Light, High contrast (and Auto)', ['flow', 'flowlight', 'contrast'].every(i => ess.includes(i)), ess);
    await click(page, '[data-themecat="floor"]', 400);
    const floor = await ev(page, () => [...document.querySelectorAll('#themeSwatchRow .th-tile')].map(b => ({ id: b.getAttribute('data-theme-choice'), env: b.querySelector('.th-win').getAttribute('data-env'), art: getComputedStyle(b.querySelector('.th-env')).backgroundImage !== 'none' })));
    check('Floor lists its eight worlds', floor.length === 8, floor.map(f => f.id));
    check('each tile shows its scene in miniature', floor.every(f => f.env === ENV[f.id] && f.art), floor.filter(f => !(f.env === ENV[f.id] && f.art)));
    for (const c of ['places', 'sports', 'seasons', 'styles']) {
      await click(page, '[data-themecat="' + c + '"]', 350);
      const tl = await ev(page, () => [...document.querySelectorAll('#themeSwatchRow .th-tile')].map(b => ({ id: b.getAttribute('data-theme-choice'), art: getComputedStyle(b.querySelector('.th-env')).backgroundImage !== 'none' })));
      check(c + ': ' + COLS[c] + ' tiles, each with its scene in miniature', tl.length === COLS[c] && tl.every(x => x.art), tl.filter(x => !x.art).map(x => x.id).concat([tl.length]));
    }
    const ov = await ev(page, () => { const b = document.getElementById('themeCats'); return b.scrollWidth > b.clientWidth ? 'scrolls' : 'fits'; });
    check('the six collection tabs fit or scroll inside their bar (never the page)', (await overflow(page)) <= 1, ov);
    check('no Signature tiles', await ev(page, () => document.querySelectorAll('[data-theme-choice^="sig-"]').length === 0));
    await click(page, '[data-themecat="floor"]', 350); await click(page, '[data-theme-choice="ember"]', 900);
    const s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), ds: document.documentElement.getAttribute('data-ds'), saved: localStorage.getItem('dovetail_dialer_theme_v1'), env: DSENV.state.name }));
    check('picking a theme applies, saves and mounts its scene', s.t === 'ember' && s.ds === 'ember' && s.saved === 'ember' && s.env === 'embers', s);
    check('picker: no page errors', !errs.length, errs.slice(0, 2));
    await ctx.close();
  }
  // 2. Every theme on every main screen, phone and desktop
  for (const id of IDS) {
    for (const w of [390, 1280]) {
      const { ctx, page, errs } = await boot(br, { w, theme: id });
      const st = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), ds: document.documentElement.getAttribute('data-ds'), env: DSENV.state.name === 'none' ? '' : DSENV.state.name,
        envAttr: document.documentElement.getAttribute('data-env') || '', bg: getComputedStyle(document.documentElement).getPropertyValue('--ds-g').trim() }));
      check(id + ' ' + w + ': applied with its tokens', st.t === id && st.ds === id && /^#/.test(st.bg), st);
      check(id + ' ' + w + ': its environment mounted', st.env === ENV[id] && st.envAttr === ENV[id], st);
      await page.waitForSelector('#mainArea .call-btn', { timeout: 6000 }).catch(() => {});
      const call = await ev(page, () => { const b = document.querySelector('#mainArea .call-btn'); if (!b) return null; const r = b.getBoundingClientRect(), lh = parseFloat(getComputedStyle(b).lineHeight) || 20; return { h: r.height, lines: Math.round((b.scrollHeight - 0) / Math.max(lh, 1)), wrap: b.scrollWidth > b.clientWidth + 1 }; });
      check(id + ' ' + w + ': Call button fits on one line', call && !call.wrap && call.h < 90, call);
      for (const v of ['Dial', 'History', 'Pipeline', 'Tasks', 'Calendar', 'Vault']) {
        await click(page, '#viewTab' + v, 450);
        const ov = await overflow(page); check(id + ' ' + w + ' ' + v + ': no sideways scroll', ov <= 1, ov);
      }
      await click(page, '#viewTabDial', 400);
      await ev(page, () => { const b = document.querySelector('#mainArea .call-btn'); b && b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }); await page.waitForTimeout(700);
      await ev(page, () => { const o = document.querySelector('#outcomesRow [data-outcome="noanswer"]'); o && o.click(); }); await page.waitForTimeout(700);
      check(id + ' ' + w + ': a call logs with no page errors', !errs.length, errs.slice(0, 2));
      await ctx.close();
    }
  }
  // 3. Retired themes move to their nearest new one
  for (const [old, now] of [['royal', 'flow'], ['ivory', 'gallery'], ['gameday', 'gridiron'], ['cybergrid', 'synthwave'], ['hd_easter', 'bloom']]) {
    const { ctx, page } = await boot(br, { w: 390, theme: old });
    const s = await ev(page, () => ({ t: document.documentElement.getAttribute('data-theme'), ds: document.documentElement.getAttribute('data-ds'), saved: localStorage.getItem('dovetail_dialer_theme_v1') }));
    check('stored ' + old + ' becomes ' + now, s.t === now && s.ds === now && s.saved === now, s);
    await ctx.close();
  }
  check('a retired theme arriving from another device lands on its new one (themeQuiet maps it)', /function themeQuiet\(name\) \{[^}]*THEME_RETIRED\[name\]/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')));
  check('the team TV theme maps a retired one too', /function tvThemeCfg\(\)[\s\S]{0,200}THEME_RETIRED\[c\.id\]/.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')));
  // 4. Motion
  {
    const { ctx, page, errs } = await boot(br, { w: 1280, theme: 'voltage', force: true });
    await page.waitForTimeout(700);
    check('motion on: the environment draws', await ev(page, () => DSENV.state.live && !document.documentElement.classList.contains('ds-still')));
    await ev(page, () => document.documentElement.setAttribute('data-flash', 'interested')); await page.waitForTimeout(60);
    check('a logged call sends a burst from the Call button', await ev(page, () => document.querySelectorAll('.ds-burst').length >= 1));
    await ev(page, () => document.documentElement.removeAttribute('data-flash'));
    await ev(page, () => document.documentElement.classList.add('vx-idle')); await page.waitForTimeout(400);
    check('idle: the environment stops', await ev(page, () => !DSENV.state.live && document.documentElement.classList.contains('ds-still')));
    check('motion: no page errors', !errs.length, errs.slice(0, 2));
    await ctx.close();
  }
  for (const o of [{ still: true, tag: 'Motion off' }, { reduce: true, tag: 'Reduce Motion' }]) {
    const { ctx, page } = await boot(br, Object.assign({ w: 1280, theme: 'afterglow', force: true }, o));
    await page.waitForTimeout(600);
    const r = await ev(page, () => ({ live: DSENV.state.live, anims: document.getAnimations().filter(a => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('#dsEnv')).length }));
    check(o.tag + ': the environment holds one still frame', !r.live && r.anims === 0, r);
    await ctx.close();
  }
  await br.close();
  console.log((process.env.DS_COLS ? 'design_collections' : 'design_themes') + ': ' + P + ' passed, ' + F + ' failed');
  process.exit(F ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
