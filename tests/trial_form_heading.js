// VPEX regression check (trial_form_heading): "Start free trial" scrolls the sales page to the sign-up form, and the form's
// heading ("Start your free trial") must be in full view: on a computer not hidden under the sticky top bar, on a phone not
// cut at the top edge. Covers the hero button, the top bar's button, a lower "Start my free trial" and a demo's
// Start free trial (?trial=<industry>). NODE_PATH=<dir with playwright> node tests/trial_form_heading.js
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/index.html';
let pass = 0, fail = 0;
function check(name, ok, info) { if (ok) pass++; else { fail++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } }
const FB_STUB = {
  'firebase-app-compat.js': 'window.firebase={apps:[],initializeApp:function(){var a={auth:function(){return {onAuthStateChanged:function(cb){setTimeout(function(){cb(null)},0);return function(){}},setPersistence:function(){return Promise.resolve()},currentUser:null}},firestore:function(){return {settings:function(){},enablePersistence:function(){return Promise.resolve()}}}};window.firebase.apps.push(a);return a},app:function(){return window.firebase.apps[0]}};',
  'firebase-auth-compat.js': 'window.firebase.auth=function(){};window.firebase.auth.Auth={Persistence:{LOCAL:"local"}};',
  'firebase-firestore-compat.js': 'window.firebase.firestore=function(){};window.firebase.firestore.FieldValue={};',
  'firebase-messaging-compat.js': 'window.firebase.messaging=function(){};',
};
const CONFIGS = [
  { name: '390 light', w: 390, h: 844, s: 'light' }, { name: '390 dark', w: 390, h: 844, s: 'dark' },
  { name: '1280 light', w: 1280, h: 860, s: 'light' }, { name: '1440 dark', w: 1440, h: 900, s: 'dark' },
];
const WAYS = ['hero', 'lower', 'topbar', 'demo'];

(async () => {
  const browser = await chromium.launch();
  for (const c of CONFIGS) for (const way of WAYS) {
    if (way === 'topbar' && c.w < 900) continue;   // phones have no top-bar button (the dock does the same thing)
    const ctx = await browser.newContext({ viewport: { width: c.w, height: c.h }, colorScheme: c.s, isMobile: c.w < 500, hasTouch: c.w < 500 });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.route(/gstatic\.com\/firebasejs/, r => { const f = Object.keys(FB_STUB).find(k => r.request().url().endsWith(k)); return f ? r.fulfill({ contentType: 'application/javascript', body: FB_STUB[f] }) : r.abort(); });
    await page.route(/googleapis|google-analytics|googletagmanager/, r => r.abort());
    const tag = c.name + ' ' + way;
    await page.goto(BASE + (way === 'demo' ? '?trial=solar' : ''));
    await page.waitForSelector('#heroCta', { state: 'visible', timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(900);
    if (way === 'hero') await page.click('#heroCta');
    if (way === 'lower' || way === 'topbar') {
      // scroll well down the page first, so the top bar is stuck, then use a "Start ... free trial" button
      await page.evaluate(() => { const s = document.getElementById('authScreen'); s.scrollTop = Math.round(s.scrollHeight * 0.45); });
      await page.waitForTimeout(500);
      const sel = way === 'topbar' ? '#authScreen .auth-top [data-lp-cta]' : '#authScreen [data-lp-cta]:not(.auth-top [data-lp-cta]):not([tabindex="-1"])';
      const ok = await page.evaluate(s => { const b = [...document.querySelectorAll(s)].find(x => x.offsetParent); if (!b) return false; b.click(); return true; }, sel);
      check(tag + ': button found', ok, sel);
    }
    await page.waitForTimeout(1500);   // smooth scroll + focus
    const r = await page.evaluate(() => {
      const h = document.getElementById('authSub').getBoundingClientRect(), bar = document.querySelector('#authScreen .auth-top');
      const bs = getComputedStyle(bar), br = bar.getBoundingClientRect(), barOn = bs.position === 'sticky' && br.bottom > 0 && br.top < 60;
      const o = document.getElementById('suOffice').getBoundingClientRect();
      return { top: Math.round(h.top), bottom: Math.round(h.bottom), barBottom: barOn ? Math.round(br.bottom) : 0, text: document.getElementById('authSub').textContent,
        focus: document.activeElement && document.activeElement.id, oTop: Math.round(o.top), oBottom: Math.round(o.bottom), vh: innerHeight, ind: document.getElementById('suInd').value,
        sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth };
    });
    check(tag + ': heading reads "Start your free trial"', r.text === 'Start your free trial', r.text);
    check(tag + ': heading not cut at the top (8 px+ below the edge or the top bar)', r.top >= r.barBottom + 8, r);
    check(tag + ': heading fully on screen', r.bottom <= r.vh && r.top < r.vh / 2, r);
    check(tag + ': office name box focused and on screen', r.focus === 'suOffice' && r.oTop >= r.barBottom && r.oBottom <= r.vh, r);
    if (way === 'demo') check(tag + ': the demo\'s industry is picked', r.ind === 'solar', r.ind);
    check(tag + ': no sideways scroll', r.sw <= r.vw, r);
    check(tag + ': no page errors', errs.length === 0, errs);
    await ctx.close();
  }
  await browser.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
