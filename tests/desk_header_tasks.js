// VPEX regression check (desk_header_tasks), build 2027-05-04.
//  1) Laptops (1100-1360px): the header status line ("You · 4 calls today · 211/300 worked") was cut by a one-line ellipsis
//     to "Y…" at 1100px and "…211/300 wor…" at 1280px on every tab but Dial. It now wraps between its parts (two lines at most),
//     Synced drops below when it has to, and nothing in the header is clipped, also with a long name and four-digit counts.
//  2) Tasks: the "Call N due now" banner and the Handoffs by setter card touched (0px gap); now 8px or more apart.
//  3) Tasks: a kind chip that matches every follow-up ("All 23 · Interested 23") filtered nothing; it's left out (and the row,
//     when only All is left). Chips that do filter still show and work.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/desk_header_tasks.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 600)); } };
const AT = '2026-12-23T10:30:00-05:00';
const mk = async (br, w, s) => {
  const ctx = await br.newContext({ viewport: { width: w, height: w < 500 ? 844 : 800 }, isMobile: w < 500, hasTouch: w < 500, colorScheme: s, timezoneId: 'America/New_York' });
  await ctx.route(/gstatic\.com\/firebasejs|cloudfunctions|fonts\.g|googletagmanager/, r => r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date(AT) });
  return { ctx, p, errs };
};
const view = (p, v) => p.evaluate(v => document.querySelector('#viewTabs [data-view="' + v + '"]').click(), v);

(async () => {
  const br = await chromium.launch();
  // ---------- 1) header status line on a computer ----------
  for (const [o, w, s] of [['realestate', 1100, 'dark'], ['insurance', 1180, 'light'], ['mca', 1280, 'dark'], ['solar', 1366, 'light'], ['auto', 1440, 'dark'], ['realestate', 1920, 'light']]) {
    const tag = 'header ' + o + ' ' + w + ' ' + s + ':';
    const { ctx, p, errs } = await mk(br, w, s);
    await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2300);
    for (const v of ['history', 'pipeline', 'tasks', 'calendar', 'vault']) {
      await view(p, v); await p.waitForTimeout(350);
      for (const long of [0, 1]) {
        if (long) await p.evaluate(() => { document.getElementById('headerSub').textContent = 'Jessica\u00a0· 128\u00a0calls\u00a0today\u00a0· 1,211/2,400\u00a0worked'; });
        const r = await p.evaluate(() => {
          const s = document.getElementById('headerSub'), h = document.querySelector('header.top'), lh = parseFloat(getComputedStyle(s).lineHeight) || 16;
          const clipped = [...h.querySelectorAll('*')].filter(e => e.offsetParent && getComputedStyle(e).overflow !== 'visible' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)).map(e => (e.className || e.id || e.tagName) + ':' + (e.innerText || '').slice(0, 40));
          const b = s.getBoundingClientRect(), tabs = h.querySelector('.view-tabs').getBoundingClientRect(), pill = document.getElementById('savePill').getBoundingClientRect();
          return { txt: s.innerText, lines: Math.round(b.height / lh), clipped, overTabs: b.right > tabs.left + 1 || pill.right > tabs.left + 1, hh: Math.round(h.getBoundingClientRect().height), sx: document.documentElement.scrollWidth > document.documentElement.clientWidth };
        });
        const t = tag + ' ' + v + (long ? ' (long name, big counts)' : '');
        check(t + ' status line shown in full (no ellipsis)', !r.clipped.length, r);
        check(t + ' status line is two lines at most', r.lines <= 2, r);
        check(t + ' status line and Synced stay left of the tabs', !r.overTabs, r);
        check(t + ' header stays compact', r.hh <= 100, r.hh);
        check(t + ' no sideways scroll', !r.sx);
        if (!long && w >= 1366) check(t + ' one line on a wide screen', r.lines === 1, r);
      }
      await p.evaluate(() => window.dispatchEvent(new Event('resize')));
    }
    await view(p, 'dial'); await p.waitForTimeout(300);
    const d = await p.evaluate(() => { const s = document.getElementById('headerSub'); return { txt: s.textContent, h: s.getBoundingClientRect().height }; });
    check(tag + ' Dial tab: no empty status line', d.txt !== '' || d.h === 0, d);
    check(tag + ' no page errors', !errs.length, errs);
    await ctx.close();
  }
  // ---------- 2) and 3) Tasks: banner/handoff gap, kind chips ----------
  for (const [o, w, s] of [['insurance', 390, 'dark'], ['realestate', 390, 'light'], ['mca', 1280, 'light'], ['auto', 1280, 'dark'], ['solar', 320, 'light']]) {
    const tag = 'tasks ' + o + ' ' + w + ' ' + s + ':';
    const { ctx, p, errs } = await mk(br, w, s);
    await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2300);
    await p.evaluate(() => document.querySelectorAll('.nt,.toast').forEach(x => x.remove()));
    await view(p, 'tasks'); await p.waitForTimeout(600);
    const r = await p.evaluate(() => {
      const bn = document.querySelector('.fu-banner'), ho = document.querySelector('.ho-groups');
      const chips = [...document.querySelectorAll('[data-tk-kind]')].map(b => ({ k: b.getAttribute('data-tk-kind'), n: +(b.querySelector('.chip-n') || {}).textContent }));
      return { gap: bn && ho ? Math.round(ho.getBoundingClientRect().top - bn.getBoundingClientRect().bottom) : null, chips, open: document.querySelectorAll('.task-item').length,
        sx: document.documentElement.scrollWidth > document.documentElement.clientWidth };
    });
    check(tag + ' banner and handoffs card both shown', r.gap !== null, r);
    if (r.gap !== null) check(tag + ' banner and handoffs card don\'t touch (8px+)', r.gap >= 8 && r.gap <= 24, r.gap);
    const all = (r.chips.find(c => c.k === 'all') || {}).n;
    check(tag + ' no chip that matches every follow-up', !r.chips.some(c => c.k !== 'all' && c.n === all), r.chips);
    check(tag + ' no row with All alone', r.chips.length !== 1, r.chips);
    check(tag + ' follow-ups listed', r.open >= 5, r.open);
    check(tag + ' no sideways scroll', !r.sx);
    // Mine has no follow-ups in a demo: no chip row with All 0 alone. (Chips that do filter, e.g. Interested 1 and Retries: tests/followups_tab.js.)
    await p.evaluate(() => { const b = document.querySelector('[data-tscope="mine"]'); if (b) b.click(); }); await p.waitForTimeout(300);
    const m = await p.evaluate(() => ({ n: document.querySelectorAll('.task-item').length, chips: document.querySelectorAll('[data-tk-kind]').length }));
    if (!m.n) check(tag + ' Mine, nothing open: no chip row', m.chips === 0, m);
    check(tag + ' no page errors', !errs.length, errs);
    await ctx.close();
  }
  await br.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
