// VPEX regression check (list_zone_fade): on a phone, the time zone chips under "Your list" show there are more.
//  The chips sit in one row that scrolls sideways; at 390 px the last zone (Pacific) was cut at the screen edge with nothing
//  saying the row scrolls. Now the row fades out at its right edge, and a small spacer lets the last chip scroll clear of
//  the fade. Computers wrap the chips instead (no fade). Tapping a chip still narrows the list.
//   python3 -m http.server 8765 (repo root), then NODE_PATH=<playwright> node tests/list_zone_fade.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
const check = (n, ok, info) => { if (ok) pass++; else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info).slice(0, 400)); } };
const look = p => p.evaluate(() => {
  const z = document.querySelector('#queueControls .qc-zones'); if (!z) return null;
  const cs = getComputedStyle(z), m = cs.maskImage || cs.webkitMaskImage || 'none', chips = [...z.querySelectorAll('.qc-z')];
  const zr = z.getBoundingClientRect(), last = chips[chips.length - 1];
  return { mask: m, wrap: cs.flexWrap, scrolls: z.scrollWidth > z.clientWidth + 1, n: chips.length, zr: [zr.left, zr.right],
    ov: document.documentElement.scrollWidth > innerWidth, lastR: last && last.getBoundingClientRect().right, lastTxt: last && last.textContent.trim(),
    tall: chips.every(c => c.getBoundingClientRect().height >= 36) };
});
(async () => {
  const br = await chromium.launch();
  for (const o of ['insurance', 'realestate', 'mca', 'auto', 'solar']) {
    for (const [w, h, scheme, touch] of [[390, 844, 'light', true], [390, 844, 'dark', true], [360, 640, 'light', true], [1280, 900, 'light', false]]) {
      const tag = o + ' ' + w + ' ' + scheme;
      const ctx = await br.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, colorScheme: scheme, timezoneId: 'America/New_York' });
      await ctx.addInitScript(() => { try { sessionStorage.setItem('vpex_demo_hi', '1'); } catch (e) {} });
      const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
      await p.clock.install({ time: new Date('2026-11-20T16:30:00Z') });   // Fri 11:30 AM in New York: all four zones have leads
      await p.route(/gstatic\.com\/firebasejs|googleapis|cloudfunctions/, r => r.abort());
      await p.goto(BASE + '#demo-' + o); await p.waitForTimeout(2500);
      const a = await look(p);
      check(tag + ': time zone chips are there', a && a.n >= 2, a);
      if (!a) { await ctx.close(); continue; }
      check(tag + ': chips at least 36 px tall', a.tall, a);
      check(tag + ': no sideways page scroll', !a.ov, a);
      if (w < 900) {
        check(tag + ': row fades at its right edge', /gradient/.test(a.mask), a.mask);
        check(tag + ': row scrolls sideways (more chips than fit)', a.scrolls, a);
        await p.evaluate(() => { const z = document.querySelector('#queueControls .qc-zones'); z.scrollLeft = z.scrollWidth; });
        await p.waitForTimeout(150);
        const b = await look(p);
        check(tag + ': scrolled to the end, the last chip clears the fade', b.lastR <= b.zr[1] - 18, { last: b.lastR, edge: b.zr[1], chip: b.lastTxt });
      } else {
        check(tag + ': computers: no fade, chips wrap', a.mask === 'none' && a.wrap === 'wrap', a);
      }
      // a tap on a zone still narrows the list to it
      const first = p.locator('#queueControls .qc-z').first(), name = (await first.textContent()).trim().split(' ')[0];
      if (touch) await first.tap(); else await first.click();
      await p.waitForTimeout(300);
      const on = await p.evaluate(() => { const b = document.querySelector('#queueControls .qc-z.active'); return b && b.textContent.trim(); });
      check(tag + ': tapping ' + name + ' narrows the list to it', !!on && on.indexOf(name) === 0, on);
      check(tag + ': no page errors', errs.length === 0, errs);
      await ctx.close();
    }
  }
  await br.close();
  console.log('list_zone_fade: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
