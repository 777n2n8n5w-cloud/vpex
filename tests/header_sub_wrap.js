// VPEX regression check (header_sub_wrap). Run like tests/smoke.js: python3 -m http.server 8765 in the repo root, then NODE_PATH=<playwright> node tests/header_sub_wrap.js
// 1) The header subtitle on History/Pipeline/Tasks/Calendar/Vault ("You · 0 calls today · 150/240 worked") breaks only
//    between its parts on a narrow phone, never leaving "worked" (or "today") alone on a line.
// 2) The sales page price card: the condensed heavy face stays on the price block, while the billing note, the included
//    list, the trial line and the compare links use the normal face (stretch 100%) and stay readable (4.5:1).
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
function lum(c) {
  let v = (/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(c) || []).slice(1).map(Number);
  if (!v.length) v = (/rgba?\((\d+), (\d+), (\d+)/.exec(c) || []).slice(1).map(x => x / 255);
  const f = x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  return 0.2126 * f(v[0]) + 0.7152 * f(v[1]) + 0.0722 * f(v[2]);
}
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// For each " · " part of the subtitle: the set of line tops its characters sit on.
const subLines = p => p.evaluate(() => {
  const el = document.getElementById('headerSub'), tn = el.firstChild; if (!tn) return null;
  const txt = tn.textContent, parts = [], re = /[^·]+/g; let m;
  while ((m = re.exec(txt))) {
    const a = m.index + (m[0].length - m[0].trimStart().length), z = m.index + m[0].trimEnd().length; if (z <= a) continue;
    const tops = new Set();
    for (let i = a; i < z; i++) { const r = document.createRange(); r.setStart(tn, i); r.setEnd(tn, i + 1); const b = r.getBoundingClientRect(); if (b.width) tops.add(Math.round(b.top)); }
    parts.push({ t: txt.slice(a, z), lines: tops.size });
  }
  const all = new Set(); for (let i = 0; i < txt.length; i++) { const r = document.createRange(); r.setStart(tn, i); r.setEnd(tn, i + 1); const b = r.getBoundingClientRect(); if (b.width) all.add(Math.round(b.top)); }
  return { txt, parts, lines: all.size, sw: document.documentElement.scrollWidth, vw: innerWidth };
});

(async () => {
  const br = await chromium.launch();
  for (const o of ['insurance', 'realestate', 'mca', 'auto', 'solar']) {
    for (const c of [{ w: 390, s: 'light' }, { w: 390, s: 'dark' }, { w: 360, s: 'light' }, { w: 1280, s: 'light' }]) {
      if (o !== 'insurance' && c.w === 360) continue;
      const tag = o + ' ' + c.w + ' ' + c.s, phone = c.w < 500;
      const ctx = await br.newContext({ viewport: { width: c.w, height: 844 }, colorScheme: c.s, isMobile: phone, hasTouch: phone, timezoneId: 'America/New_York' });
      await ctx.route(/gstatic\.com\/firebasejs|fonts\.(googleapis|gstatic)\.com|cloudfunctions/, r => r.abort());
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2500);
      for (const v of ['history', 'tasks', 'calendar']) {
        await p.evaluate(v => document.querySelector('#viewTabs [data-view="' + v + '"]').click(), v); await p.waitForTimeout(400);
        const g = await subLines(p);
        check(tag + ' ' + v + ': subtitle has its parts', g && g.parts.length >= 3 && /worked$/.test(g.txt), g);
        if (!g) continue;
        check(tag + ' ' + v + ': every part stays on one line', g.parts.every(x => x.lines === 1), g.parts);
        if (!phone) check(tag + ' ' + v + ': one line on a computer', g.lines === 1, g);
        check(tag + ' ' + v + ': no sideways scroll', g.sw <= g.vw, g);
      }
      check(tag + ': no page errors', !errs.length, errs);
      await ctx.close();
    }
  }
  // Price card on the sales page
  for (const c of [{ w: 390, s: 'light' }, { w: 390, s: 'dark' }, { w: 1280, s: 'light' }]) {
    const tag = 'price ' + c.w + ' ' + c.s, phone = c.w < 500;
    const ctx = await br.newContext({ viewport: { width: c.w, height: 844 }, colorScheme: c.s, isMobile: phone, hasTouch: phone });
    await ctx.route(/gstatic\.com\/firebasejs|fonts\.(googleapis|gstatic)\.com|cloudfunctions/, r => r.abort());
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + '#mockbench'); await p.waitForTimeout(2000);
    const r = await p.evaluate(() => {
      const card = document.querySelector('#authScreen.landing .lp-price'); if (!card) return null;
      const bgOf = e => { while (e) { const b = getComputedStyle(e).backgroundColor; if (b && !/rgba\(0, 0, 0, 0\)|transparent/.test(b)) return b; e = e.parentElement; } return 'rgb(255, 255, 255)'; };
      const st = s => [...card.querySelectorAll(s)].map(e => { const cs = getComputedStyle(e); return { s, stretch: cs.fontStretch, weight: +cs.fontWeight, color: cs.color, bg: bgOf(e), h: e.getBoundingClientRect().height }; });
      return { price: st('.lp-price-top b')[0], body: [...st('.lp-price-note'), ...st('.lp-fine'), ...st('.lp-incl li')], links: st('.lp-inlink'), sw: document.documentElement.scrollWidth, vw: innerWidth };
    });
    check(tag + ': price card is there', r && r.price && r.body.length >= 8, r);
    if (r) {
      check(tag + ': $49 keeps its display face', r.price.stretch === '104%' && r.price.weight >= 800, r.price);
      check(tag + ': card sentences use the normal face', r.body.every(x => x.stretch === '100%'), r.body.map(x => x.s + ' ' + x.stretch));
      check(tag + ': fine print isn\'t heavy', r.body.filter(x => /note|fine/.test(x.s)).every(x => x.weight <= 500), r.body.map(x => x.s + ' ' + x.weight));
      check(tag + ': card text 4.5:1', r.body.every(x => ratio(x.color, x.bg) >= 4.5), r.body.map(x => x.s + ' ' + ratio(x.color, x.bg).toFixed(2)));
      check(tag + ': compare links keep a 44 px tap area', r.links.length >= 4 && r.links.every(x => x.h >= 44 && x.stretch === '100%'), r.links);
      check(tag + ': no sideways scroll', r.sw <= r.vw, r);
    }
    check(tag + ': no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
