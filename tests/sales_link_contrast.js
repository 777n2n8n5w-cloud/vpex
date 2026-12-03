// VPEX regression check (sales_link_contrast): the gold text links on the sales page ("Check any state's calling hours now")
// read at 4.5:1 or better against what's behind them, on phones and computers, light and dark (they were 4.07:1 in light).
// Their 44 px tap height and the hero's gold headline stay as they were.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/sales_link_contrast.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 500)); } };
(async () => {
  const br = await chromium.launch();
  for (const [w, sch, theme] of [[390, 'light'], [390, 'dark'], [1280, 'light'], [1280, 'dark'], [390, 'light', 'flowlight']]) {
    const tag = w + ' ' + sch + (theme ? ' ' + theme : '');
    const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 900 }, colorScheme: sch, isMobile: w < 500, hasTouch: w < 500 });
    const pg = await ctx.newPage(); const errs = [];
    pg.on('pageerror', e => errs.push(e.message.slice(0, 160)));
    await pg.route(/gstatic\.com\/firebasejs|fonts\.(googleapis|gstatic)|cloudfunctions|googletagmanager/, r => r.abort());
    await pg.goto(BASE + '#mockbench'); await pg.waitForTimeout(1800);
    if (theme) { await pg.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme); await pg.waitForTimeout(200); }
    const r = await pg.evaluate(() => {
      const rgba = c => { const m = (c || '').match(/[\d.]+/g) || []; return m.length >= 3 ? [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1] : null; };
      const lum = c => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const behind = e => {   // composite the backgrounds from the element up to the first opaque one
        const layers = []; for (let a = e; a; a = a.parentElement) { const c = rgba(getComputedStyle(a).backgroundColor); if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; } }
        let out = [255, 255, 255]; layers.reverse().forEach(c => { out = out.map((v, i) => v * (1 - c[3]) + c[i] * c[3]); }); return out;
      };
      const links = [...document.querySelectorAll('#authScreen .lp-inlink')].filter(a => a.getBoundingClientRect().width > 0);
      const hero = document.querySelector('#authScreen.landing .hero-h span');
      return { links: links.map(a => { const fg = rgba(getComputedStyle(a).color), bg = behind(a), A = lum(fg), B = lum(bg);
        return { t: a.textContent.trim().slice(0, 40), cr: Math.round((Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05) * 100) / 100, h: Math.round(a.getBoundingClientRect().height) }; }),
        hero: hero && getComputedStyle(hero).color, sw: document.documentElement.scrollWidth, vw: innerWidth };
    });
    check(tag + ': the sales page has its gold text links', r.links.length >= 1, r);
    r.links.forEach(l => { check(tag + ': "' + l.t + '" reads at 4.5:1 or better', l.cr >= 4.5, l); check(tag + ': "' + l.t + '" stays 44 px tall', l.h >= 44, l); });
    if (sch === 'light') check(tag + ': hero gold headline unchanged (#9A6F10)', r.hero === 'rgb(154, 111, 16)', r.hero);
    else check(tag + ': hero gold headline unchanged (#FFC94D)', r.hero === 'rgb(255, 201, 77)', r.hero);
    check(tag + ': no sideways scroll', r.sw <= r.vw, r);
    check(tag + ': no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log('sales_link_contrast: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
