/* ===== VPEX Design System 3: environments =====
     Each theme has a world behind the app (#dsEnv): light, weather, a city, a circuit. It lives inside the main script
     (built in by ds/build.py) and reacts to the work: --heat (calling momentum) brightens it, --goal-p (today toward the
     goal) fills it, and data-flash (a call just logged) sends a pulse through it in the outcome's color.
     Cost: layers animate transform and opacity only; canvases draw at 24-30 frames a second at most, at no more than
     1.5x pixel density, and stop when the tab is hidden, after 90 s without a touch (html.vx-idle), with the Motion
     switch off or Reduce Motion on (they then draw one still frame). Under automation they draw one still frame too.
     Signature scenes register from sig.js with DSENV.register(name, fn). */
  var DSENV = (function () {
    var S = { scenes: {}, cur: null, name: "", raf: 0, last: 0, heat: 0.1, goal: 0, w: 0, h: 0, root: null, live: false, poll: 0 };
    function reduced() { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
    function moving() { return motionOn() && !reduced() && !(navigator.webdriver && !window.__vxForce) && !document.hidden && !document.documentElement.classList.contains("vx-idle"); }
    function el(tag, cls, css) { var e = document.createElement(tag); if (cls) e.className = cls; if (css) e.style.cssText = css; return e; }
    function canvas(parent, scale) {
      var c = el("canvas", "dse-c"), dpr = Math.min(1.5, window.devicePixelRatio || 1) * (scale || 1);
      c.style.cssText = "inset:0;width:100%;height:100%"; parent.appendChild(c);
      var x = c.getContext("2d");
      function size() { c.width = Math.max(1, Math.round(innerWidth * dpr)); c.height = Math.max(1, Math.round(innerHeight * dpr)); x.setTransform(dpr, 0, 0, dpr, 0, 0); }
      size();
      return { c: c, x: x, dpr: dpr, size: size };
    }
    function v(name, fb) { var s = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return s || fb; }
    function num(name, fb) { var n = parseFloat(v(name, "")); return isNaN(n) ? fb : n; }
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function mount() {
      var r = S.root; if (!r) return;
      var d = document.documentElement, id = d.getAttribute("data-theme") || (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "flowlight" : "flow");
      var t = (typeof themeById === "function" && themeById(id)) || {}, name = t.env || "none";
      d.setAttribute("data-ds", id);
      d.setAttribute("data-ds-mo", t.mo || "glide");
      if (name === S.name && S.cur) return;
      stop();
      if (S.cur && S.cur.destroy) try { S.cur.destroy(); } catch (e) {}
      r.innerHTML = ""; S.cur = null; S.name = name;
      if (name === "none" || !S.scenes[name]) { d.removeAttribute("data-env"); return; }
      d.setAttribute("data-env", name);
      try { S.cur = S.scenes[name](r, api) || {}; } catch (e) { S.cur = null; r.innerHTML = ""; d.removeAttribute("data-env"); return; }
      readVars(); resize();
      if (S.cur.draw) S.cur.draw(0, 0);
      start();
    }
    function readVars() {
      var b = document.body && document.body.style.getPropertyValue("--heat");
      S.heat = parseFloat(b || v("--heat", "0.1")) || 0.1; S.goal = num("--goal-p", 0);
      if (S.cur && S.cur.vars) S.cur.vars(S.heat, S.goal);
    }
    function resize() { S.w = innerWidth; S.h = innerHeight; if (S.cur && S.cur.resize) S.cur.resize(S.w, S.h); if (S.cur && S.cur.draw && !S.live) S.cur.draw(S.last, 0); }
    function loop(ts) {
      S.raf = 0; if (!S.cur || !S.cur.draw) return;
      if (!moving()) { S.live = false; still(true); return; }
      still(false);
      var fps = S.cur.fps || 30, dt = ts - S.last;
      if (dt >= 1000 / fps - 2) { S.cur.draw(ts, Math.min(dt, 100)); S.last = ts; }
      S.live = true; S.raf = requestAnimationFrame(loop);
    }
    // (only touch the class when it really changes: a class write, even a no-op one, is a mutation)
    function still(on) { var c = document.documentElement.classList; if (c.contains("ds-still") !== on) c.toggle("ds-still", on); }
    function start() {
      still(!moving());
      if (S.cur && S.cur.draw && !S.raf) S.raf = requestAnimationFrame(loop);
    }
    function stop() { if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0; S.live = false; }
    var api = { el: el, canvas: canvas, v: v, rnd: rnd, heat: function () { return S.heat; }, goal: function () { return S.goal; }, moving: moving };
    function pulse(kind) {
      var col = v("--" + ({ interested: "interested", callback: "callback", voicemail: "voicemail", noanswer: "noanswer", notinterested: "notinterested", badnumber: "badnum", goal: "accent" }[kind] || "accent"), v("--accent", "#fff"));
      if (S.cur && S.cur.pulse) try { S.cur.pulse(kind, col); } catch (e) {}
      burst(kind, col);
      readVars();
    }
    // A ring of light and a few sparks from the Call button (or the middle of the screen) when a call is logged.
    function burst(kind, col) {
      if (!moving() || !document.body.animate) return;
      var b = document.querySelector("#mainArea .call-btn"), r = b && b.getClientRects().length ? b.getBoundingClientRect() : null;
      var x = r ? r.left + r.width / 2 : innerWidth / 2, y = r ? r.top + r.height / 2 : innerHeight * 0.55;
      var ring = el("div", "ds-burst"); ring.style.left = x + "px"; ring.style.top = y + "px"; ring.style.setProperty("--burst", col); document.body.appendChild(ring);
      ring.animate([{ transform: "scale(1)", opacity: 0.95 }, { transform: "scale(" + (kind === "interested" || kind === "goal" ? 26 : 16) + ")", opacity: 0 }], { duration: kind === "interested" ? 1100 : 800, easing: "cubic-bezier(.2,.8,.2,1)" }).onfinish = function () { ring.remove(); };
      var n = kind === "interested" ? 14 : kind === "goal" ? 22 : 0;
      for (var i = 0; i < n; i++) (function (i) {
        var s = el("div", "ds-spark"); s.style.left = x + "px"; s.style.top = y + "px"; s.style.setProperty("--burst", col); document.body.appendChild(s);
        var a = (i / n) * Math.PI * 2 + rnd(-0.2, 0.2), d = rnd(70, 160);
        s.animate([{ transform: "translate(0,0) scale(1)", opacity: 1 }, { transform: "translate(" + Math.cos(a) * d + "px," + (Math.sin(a) * d - 30) + "px) scale(.2)", opacity: 0 }], { duration: rnd(700, 1100), easing: "cubic-bezier(.15,.7,.3,1)" }).onfinish = function () { s.remove(); };
      })(i);
    }
    function boot() {
      if (S.root) return;
      S.root = document.getElementById("dsEnv"); if (!S.root) return;
      mount();
      new MutationObserver(function (m) {
        m.forEach(function (x) {
          if (x.attributeName === "data-theme") mount();
          if (x.attributeName === "data-flash") { var k = document.documentElement.getAttribute("data-flash"); if (k) pulse(k); }
          if (x.attributeName === "data-motion") start();
        });
      }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-flash", "data-motion"] });
      setInterval(function () { if (!S.raf && S.cur && S.cur.draw && moving()) start(); }, 3000);   // back from idle (vx-idle clears on the next touch)
      if (window.matchMedia) { var mq = window.matchMedia("(prefers-color-scheme: light)"); if (mq.addEventListener) mq.addEventListener("change", function () { if (!document.documentElement.getAttribute("data-theme")) { S.name = ""; mount(); } }); }
      var rt = 0; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(resize, 120); });
      document.addEventListener("visibilitychange", start);
      document.addEventListener("pointerdown", function () { setTimeout(start, 0); }, { passive: true });
      S.poll = setInterval(readVars, 2500);
    }
    return { register: function (n, f) { S.scenes[n] = f; if (S.name === n || (S.root && !S.cur)) { S.name = ""; mount(); } }, boot: boot, mount: mount, pulse: pulse, state: S };
  })();
  window.DSENV = DSENV;

  /* ---------- VPEX (dark): Meridian. Navy depth, a gold dawn under the work, engraved meridians turning slowly,
     and gold dust that drifts up faster as the calls come. ---------- */
  DSENV.register("meridian", function (root, E) {
    root.appendChild(E.el("div", "dse-mer-sky"));
    root.appendChild(E.el("div", "dse-mer-sun"));
    var rings = E.el("div", "dse-mer-rings"); root.appendChild(rings);
    // the engraving is drawn once, then turned by CSS (no per-frame cost)
    var rc = document.createElement("canvas"), S = 1400; rc.width = rc.height = S; rings.appendChild(rc);
    var x = rc.getContext("2d"); x.translate(S / 2, S / 2); x.strokeStyle = "rgba(236,193,95,.11)"; x.lineWidth = 1;
    for (var i = 0; i < 46; i++) { x.beginPath(); x.ellipse(0, 0, 120 + i * 13, (120 + i * 13) * 0.42, i * 0.068, 0, Math.PI * 2); x.stroke(); }
    x.strokeStyle = "rgba(120,150,255,.07)"; for (var j = 0; j < 24; j++) { x.beginPath(); x.ellipse(0, 0, 640, 640 * 0.42, j * Math.PI / 24, 0, Math.PI * 2); x.stroke(); }
    var C = E.canvas(root), dust = [];
    function seed() { dust = []; var n = Math.round(Math.min(70, innerWidth * innerHeight / 22000)); for (var k = 0; k < n; k++) dust.push({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: E.rnd(0.5, 1.7), s: E.rnd(0.06, 0.24), p: Math.random() * 6.28 }); }
    seed();
    var flash = 0, fc = "#ECC15F";
    return {
      fps: 24,
      resize: function () { C.size(); seed(); },
      pulse: function (k, col) { flash = 1; fc = col; },
      draw: function (ts, dt) {
        var c = C.x, h = E.heat(); c.clearRect(0, 0, innerWidth, innerHeight);
        var sp = 0.4 + h * 1.6;
        for (var k = 0; k < dust.length; k++) {
          var d = dust[k]; d.y -= d.s * sp * (dt / 16); d.x += Math.sin(ts / 2400 + d.p) * 0.08; if (d.y < -4) { d.y = innerHeight + 4; d.x = Math.random() * innerWidth; }
          var a = 0.18 + 0.32 * (0.5 + 0.5 * Math.sin(ts / 900 + d.p)) + flash * 0.4;
          c.fillStyle = flash > 0.05 ? fc : "#F1CF7E"; c.globalAlpha = Math.min(0.9, a); c.beginPath(); c.arc(d.x, d.y, d.r * (1 + flash), 0, 6.283); c.fill();
        }
        c.globalAlpha = 1; flash *= 0.94;
      }
    };
  });

  /* ---------- VPEX Light: Daylight. Porcelain light that drifts, a gold warmth from below, the same engraving faintly. ---------- */
  DSENV.register("daylight", function (root, E) {
    root.appendChild(E.el("div", "dse-day-a")); root.appendChild(E.el("div", "dse-day-b"));
    var rings = E.el("div", "dse-mer-rings dse-day-rings"); root.appendChild(rings);
    var rc = document.createElement("canvas"), S = 1400; rc.width = rc.height = S; rings.appendChild(rc);
    var x = rc.getContext("2d"); x.translate(S / 2, S / 2); x.strokeStyle = "rgba(28,42,134,.07)"; x.lineWidth = 1;
    for (var i = 0; i < 46; i++) { x.beginPath(); x.ellipse(0, 0, 120 + i * 13, (120 + i * 13) * 0.42, i * 0.068, 0, Math.PI * 2); x.stroke(); }
    return { pulse: function (k, col) { var f = E.el("div", "dse-flare"); f.style.setProperty("--fc", col); root.appendChild(f); setTimeout(function () { f.remove(); }, 1400); } };
  });

  /* ---------- Afterglow: a desert horizon at dusk. The sun sits on the horizon and climbs a little as you heat up;
     ridges in three depths shift with your pointer; stars come out above. ---------- */
  DSENV.register("horizon", function (root, E) {
    var sky = E.el("div", "dse-hz-sky"); root.appendChild(sky);
    var stars = E.el("div", "dse-hz-stars"); root.appendChild(stars);
    var sun = E.el("div", "dse-hz-sun"); root.appendChild(sun);
    var glow = E.el("div", "dse-hz-glow"); root.appendChild(glow);
    var ridges = [];
    var paths = ["M0 70 L8 58 L15 63 L24 48 L33 60 L41 52 L52 64 L61 50 L70 59 L80 46 L90 57 L100 51 L100 100 L0 100Z",
      "M0 74 L10 66 L19 71 L30 61 L42 70 L55 62 L66 72 L77 64 L88 70 L100 63 L100 100 L0 100Z",
      "M0 82 L12 77 L26 81 L40 75 L53 80 L67 76 L81 81 L92 77 L100 80 L100 100 L0 100Z"];
    paths.forEach(function (d, i) {
      var r = E.el("div", "dse-hz-ridge r" + i);
      r.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="' + d + '"/></svg>';
      root.appendChild(r); ridges.push(r);
    });
    var px = 0.5, tx = 0.5;
    function move(e) { tx = e.clientX / innerWidth; }
    window.addEventListener("pointermove", move, { passive: true });
    return {
      fps: 30,
      destroy: function () { window.removeEventListener("pointermove", move); },
      vars: function (h, g) { root.style.setProperty("--hz-h", h.toFixed(2)); root.style.setProperty("--hz-g", g.toFixed(3)); },
      pulse: function (k, col) { glow.style.setProperty("--fc", col); glow.classList.remove("on"); void glow.offsetWidth; glow.classList.add("on"); },
      draw: function () {
        px += (tx - px) * 0.06;
        for (var i = 0; i < ridges.length; i++) ridges[i].style.transform = "translate3d(" + ((0.5 - px) * (8 + i * 10)).toFixed(1) + "px,0,0)";
      }
    };
  });
  try { DSENV.boot(); } catch (e) {}
