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
      if (name === S.name && S.cur && S.id === id) return;
      stop();
      if (S.cur && S.cur.destroy) try { S.cur.destroy(); } catch (e) {}
      r.innerHTML = ""; S.cur = null; S.name = name; S.id = id; api.opt = t.eo || {};   // one scene can serve several themes, each with its own settings (eo)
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
    var api = { el: el, canvas: canvas, v: v, rnd: rnd, heat: function () { return S.heat; }, goal: function () { return S.goal; }, moving: moving,
      calls: function () { var n = document.getElementById("todayNum"); return n ? parseInt(n.textContent, 10) || 0 : 0; } };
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
    return { refresh: readVars, register: function (n, f) { S.scenes[n] = f; if (S.name === n || (S.root && !S.cur)) { S.name = ""; mount(); } }, boot: boot, mount: mount, pulse: pulse, state: S };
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
  function dsSeeded(n) { var s = n; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function dsHours() { var d = new Date(); return d.getHours() + d.getMinutes() / 60; }
  function dsFlare(root, E, col, cls) { var f = E.el("div", cls || "dse-flare"); f.style.setProperty("--fc", col); root.appendChild(f); setTimeout(function () { f.remove(); }, 1600); }

  /* ---------- Glacier: inside the ice. Frosted slabs at different depths shift with the pointer; light refracted
     through water above draws a slow caustic net across them, brighter as the calls come. ---------- */
  DSENV.register("facets", function (root, E) {
    root.appendChild(E.el("div", "dse-gl-deep"));
    var C = E.canvas(root, 0.5); C.c.classList.add("dse-gl-caustic");
    var slabs = E.el("div", "dse-gl-slabs"); root.appendChild(slabs);
    for (var i = 0; i < 5; i++) slabs.appendChild(E.el("i", "s" + i));
    var px = 0.5, tx = 0.5, py = 0.5, ty = 0.5;
    function move(e) { tx = e.clientX / innerWidth; ty = e.clientY / innerHeight; }
    window.addEventListener("pointermove", move, { passive: true });
    function net(c, W, H, t, a, vert) {
      var n = vert ? 9 : 12, L = vert ? W : H, M = vert ? H : W;
      for (var k = 0; k < n; k++) {
        var b = L * (k + 0.5) / n; c.beginPath();
        for (var q = 0; q <= M + 24; q += 24) {
          var o = Math.sin(q * 0.0062 + t * 0.32 + k * 1.7) * 30 + Math.sin(q * 0.0141 - t * 0.21 + k * 0.9) * 15;
          if (vert) { if (q === 0) c.moveTo(b + o, q); else c.lineTo(b + o, q); } else { if (q === 0) c.moveTo(q, b + o); else c.lineTo(q, b + o); }
        }
        c.stroke();
      }
    }
    return {
      fps: 24,
      destroy: function () { window.removeEventListener("pointermove", move); },
      resize: function () { C.size(); },
      pulse: function (k, col) { dsFlare(root, E, col, "dse-gl-ripple"); },
      draw: function (ts) {
        var c = C.x, W = innerWidth, H = innerHeight, h = E.heat(), t = ts / 1000;
        c.clearRect(0, 0, W, H); c.lineWidth = 3;
        c.strokeStyle = "rgba(255,255,255," + (0.7 + h * 0.3).toFixed(2) + ")"; net(c, W, H, t, 1, false);
        c.strokeStyle = "rgba(60,190,220," + (0.32 + h * 0.25).toFixed(2) + ")"; net(c, W, H, t * 0.8 + 40, 1, true);
        px += (tx - px) * 0.05; py += (ty - py) * 0.05;
        slabs.style.transform = "translate3d(" + ((0.5 - px) * 18).toFixed(1) + "px," + ((0.5 - py) * 12).toFixed(1) + "px,0)";
      }
    };
  });

  /* ---------- Voltage: a live circuit board. Traces and chips are drawn once; current runs along them as light, more
     of it as calling heats up; every logged call fires a surge in the outcome's color; a probe light follows the pointer. ---------- */
  DSENV.register("circuit", function (root, E) {
    root.appendChild(E.el("div", "dse-vo-glow"));
    var B = E.canvas(root); B.c.classList.add("dse-vo-board");
    var C = E.canvas(root);
    var probe = E.el("div", "dse-vo-probe"); root.appendChild(probe);
    var traces = [], pulses = [], acc = 0, G = 22;
    function build() {
      B.size(); C.size();
      var W = innerWidth, H = innerHeight, R = dsSeeded(11), c = B.x, n = Math.max(36, Math.min(150, Math.round(W * H / 9000)));
      traces = []; c.clearRect(0, 0, W, H);
      var dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
      for (var i = 0; i < n; i++) {
        var x = Math.round(R() * W / G) * G, y = Math.round(R() * H / G) * G, d = Math.floor(R() * 4) * 2, pts = [[x, y]], segs = 2 + Math.floor(R() * 4);
        for (var s = 0; s < segs; s++) { var len = (2 + Math.floor(R() * 7)) * G, v = dirs[d]; x += v[0] * len; y += v[1] * len; pts.push([x, y]); d = (d + (R() < 0.5 ? 1 : 7)) % 8; if (R() < 0.5) { v = dirs[d]; len = (1 + Math.floor(R() * 2)) * G; } }
        var cum = [0]; for (var p = 1; p < pts.length; p++) cum.push(cum[p - 1] + Math.hypot(pts[p][0] - pts[p - 1][0], pts[p][1] - pts[p - 1][1]));
        traces.push({ p: pts, c: cum, len: cum[cum.length - 1], f: 0 });
      }
      c.lineWidth = 1.2; c.strokeStyle = "rgba(79,139,255,.20)"; c.lineJoin = "round";
      traces.forEach(function (t) { c.beginPath(); t.p.forEach(function (q, k) { if (k) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); c.stroke(); });
      c.fillStyle = "#04060E"; c.strokeStyle = "rgba(125,242,255,.35)";
      traces.forEach(function (t) { [t.p[0], t.p[t.p.length - 1]].forEach(function (q) { c.beginPath(); c.arc(q[0], q[1], 2.6, 0, 6.283); c.fill(); c.stroke(); }); });
      // a few chips: dark packages with pins
      var chips = Math.max(3, Math.round(W * H / 220000));
      for (var k = 0; k < chips; k++) {
        var cw = (3 + Math.floor(R() * 4)) * G, ch = (2 + Math.floor(R() * 3)) * G, cx = Math.round(R() * (W - cw) / G) * G, cy = Math.round(R() * (H - ch) / G) * G;
        c.fillStyle = "rgba(10,15,31,.92)"; c.fillRect(cx, cy, cw, ch); c.strokeStyle = "rgba(79,139,255,.28)"; c.strokeRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1);
        c.fillStyle = "rgba(125,242,255,.30)";
        for (var q = cx + 8; q < cx + cw - 4; q += 9) { c.fillRect(q, cy - 5, 3, 5); c.fillRect(q, cy + ch, 3, 5); }
        c.beginPath(); c.arc(cx + 9, cy + 9, 2.5, 0, 6.283); c.fill();
      }
    }
    function at(t, d) {
      for (var k = 1; k < t.c.length; k++) if (d <= t.c[k]) { var a = t.p[k - 1], b = t.p[k], f = (d - t.c[k - 1]) / ((t.c[k] - t.c[k - 1]) || 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
      return t.p[t.p.length - 1];
    }
    function spawn(col, fast) { if (!traces.length) return; var t = traces[Math.floor(Math.random() * traces.length)]; pulses.push({ t: t, d: 0, s: (fast ? E.rnd(4, 7) : E.rnd(1.4, 3)), col: col || "125,242,255" }); }
    function rgb(hex) { var m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim()); if (!m) return "125,242,255"; var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(","); }
    function move(e) { probe.style.transform = "translate3d(" + e.clientX + "px," + e.clientY + "px,0)"; probe.style.opacity = "1"; }
    window.addEventListener("pointermove", move, { passive: true });
    build();
    return {
      fps: 30,
      destroy: function () { window.removeEventListener("pointermove", move); },
      resize: build,
      pulse: function (k, col) { var c = rgb(col); for (var i = 0; i < 26; i++) spawn(c, true); },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, h = E.heat(), k = (dt || 16) / 16;
        c.clearRect(0, 0, W, H);
        acc += (0.05 + h * 0.3) * k; while (acc > 1) { acc--; if (pulses.length < 70) spawn(); }
        for (var i = pulses.length - 1; i >= 0; i--) {
          var P = pulses[i]; P.d += P.s * k;
          if (P.d >= P.t.len) { P.t.f = 1; P.t.fc = P.col; pulses.splice(i, 1); continue; }
          for (var j = 7; j >= 0; j--) {
            var q = at(P.t, Math.max(0, P.d - j * 5)), a = j === 0 ? 1 : 0.5 * (1 - j / 8);
            c.fillStyle = "rgba(" + P.col + "," + a.toFixed(2) + ")"; c.fillRect(q[0] - (j ? 1 : 1.6), q[1] - (j ? 1 : 1.6), j ? 2 : 3.2, j ? 2 : 3.2);
          }
          var hq = at(P.t, P.d); c.fillStyle = "rgba(" + P.col + ",.16)"; c.beginPath(); c.arc(hq[0], hq[1], 7, 0, 6.283); c.fill();
        }
        for (var m = 0; m < traces.length; m++) {
          var T = traces[m]; if (T.f < 0.02) continue;
          var e = T.p[T.p.length - 1]; c.fillStyle = "rgba(" + (T.fc || "125,242,255") + "," + (T.f * 0.5).toFixed(2) + ")"; c.beginPath(); c.arc(e[0], e[1], 4 + T.f * 6, 0, 6.283); c.fill(); T.f *= Math.pow(0.93, k);
        }
      }
    };
  });

  /* ---------- Ember: a forge at night. A low fire breathes at the bottom of the screen; sparks rise, wander and cool from
     white-gold to red; the fire and the spark rate climb with calling heat; a logged call throws a plume. ---------- */
  DSENV.register("embers", function (root, E) {
    var forge = E.el("div", "dse-em-forge"); root.appendChild(forge);
    root.appendChild(E.el("div", "dse-em-smoke"));
    var C = E.canvas(root), sp = [], acc = 0;
    var ramp = ["255,240,200", "255,214,140", "255,170,80", "255,130,50", "230,90,30", "170,50,20"];
    function spawn(col, x0) {
      var W = innerWidth, H = innerHeight;
      sp.push({ x: x0 != null ? x0 + E.rnd(-40, 40) : W * E.rnd(0.05, 0.95), y: H + 6, vx: E.rnd(-0.35, 0.35), vy: -E.rnd(0.7, 2) * (col ? 1.8 : 1),
        life: 1, dec: E.rnd(0.0022, 0.005), r: E.rnd(0.7, 2.1), ph: Math.random() * 6.28, col: col });
    }
    function rgb(hex) { var m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim()); if (!m) return null; var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(","); }
    return {
      fps: 30,
      resize: function () { C.size(); },
      vars: function (h) { root.style.setProperty("--em-h", h.toFixed(2)); },
      pulse: function (k, col) { var c = rgb(col), b = document.querySelector("#mainArea .call-btn"), r = b && b.getClientRects().length ? b.getBoundingClientRect() : null; for (var i = 0; i < 36; i++) spawn(c, r ? r.left + r.width / 2 : innerWidth / 2); forge.classList.remove("on"); void forge.offsetWidth; forge.classList.add("on"); },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, h = E.heat(), k = (dt || 16) / 16;
        c.clearRect(0, 0, W, H); c.globalCompositeOperation = "lighter";
        acc += (0.18 + h * 1.4) * k * Math.min(1.6, W / 900 + 0.4); while (acc > 1) { acc--; if (sp.length < 240) spawn(); }
        for (var i = sp.length - 1; i >= 0; i--) {
          var p = sp[i]; p.vy -= 0.006 * k; p.vx += Math.sin(ts / 520 + p.ph) * 0.025 * k; p.vx *= 0.99;
          p.x += p.vx * k; p.y += p.vy * k; p.life -= p.dec * k;
          if (p.life <= 0 || p.y < -10) { sp.splice(i, 1); continue; }
          var col = p.col || ramp[Math.min(5, Math.floor((1 - p.life) * 6))], fl = 0.7 + 0.3 * Math.sin(ts / 90 + p.ph);
          c.fillStyle = "rgba(" + col + "," + (0.12 * p.life * fl).toFixed(3) + ")"; c.beginPath(); c.arc(p.x, p.y, p.r * 4, 0, 6.283); c.fill();
          c.fillStyle = "rgba(" + col + "," + (0.9 * p.life * fl).toFixed(3) + ")"; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.fill();
        }
        c.globalCompositeOperation = "source-over";
      }
    };
  });

  /* ---------- Grove: under a forest canopy. Sun comes through the leaves in soft patches that drift and flicker as the
     leaves move; light shafts slant down from the top right; dust turns slowly in them. ---------- */
  DSENV.register("canopy", function (root, E) {
    root.appendChild(E.el("div", "dse-gr-shade"));
    var shafts = E.el("div", "dse-gr-shafts"); root.appendChild(shafts);
    var C = E.canvas(root, 0.6); C.c.classList.add("dse-gr-dapple");
    var leaves = E.el("div", "dse-gr-leaves"); root.appendChild(leaves);
    for (var i = 0; i < 4; i++) leaves.appendChild(E.el("i", "l" + i));
    var spots = [], motes = [];
    function seed() {
      var W = innerWidth, H = innerHeight, n = Math.round(Math.min(22, 8 + W * H / 90000)); spots = []; motes = [];
      for (var k = 0; k < n; k++) spots.push({ x: Math.random() * W, y: Math.random() * H, r: E.rnd(60, 170) * Math.max(0.7, Math.min(1.4, W / 1100)), ph: Math.random() * 6.28, f: E.rnd(0.6, 1.4), g: Math.random() < 0.25 });
      for (var m = 0; m < Math.round(Math.min(60, W * H / 22000)); m++) motes.push({ x: Math.random() * W, y: Math.random() * H, r: E.rnd(0.6, 1.6), ph: Math.random() * 6.28, s: E.rnd(0.05, 0.18) });
    }
    seed();
    var glow = 0, gc = "242,206,126";
    return {
      fps: 24,
      resize: function () { C.size(); seed(); },
      vars: function (h) { root.style.setProperty("--gr-h", h.toFixed(2)); },
      pulse: function (k, col) { dsFlare(root, E, col, "dse-gr-flare"); glow = 1; },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, h = E.heat(), t = ts / 1000, k = (dt || 16) / 16;
        c.clearRect(0, 0, W, H); c.globalCompositeOperation = "lighter";
        for (var i = 0; i < spots.length; i++) {
          var s = spots[i], x = s.x + Math.sin(t * 0.07 * s.f + s.ph) * 60, y = s.y + Math.cos(t * 0.05 * s.f + s.ph) * 40;
          var leaf = 0.55 + 0.25 * Math.sin(t * 1.3 * s.f + s.ph) + 0.2 * Math.sin(t * 3.1 * s.f + s.ph * 2);
          var a = (0.15 + h * 0.1 + glow * 0.06) * leaf, col = s.g ? "121,217,160" : gc;
          var g = c.createRadialGradient(x, y, 0, x, y, s.r); g.addColorStop(0, "rgba(" + col + "," + a.toFixed(3) + ")"); g.addColorStop(0.55, "rgba(" + col + "," + (a * 0.45).toFixed(3) + ")"); g.addColorStop(1, "rgba(" + col + ",0)");
          c.fillStyle = g; c.beginPath(); c.ellipse(x, y, s.r, s.r * 0.72, s.ph, 0, 6.283); c.fill();
        }
        for (var m = 0; m < motes.length; m++) {
          var d = motes[m]; d.x += Math.sin(t * 0.3 + d.ph) * 0.12 * k; d.y += (Math.cos(t * 0.2 + d.ph) * 0.08 + d.s * 0.4) * k; if (d.y > H + 4) { d.y = -4; d.x = Math.random() * W; }
          c.fillStyle = "rgba(255,240,200," + (0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.7 + d.ph))).toFixed(2) + ")"; c.beginPath(); c.arc(d.x, d.y, d.r, 0, 6.283); c.fill();
        }
        c.globalCompositeOperation = "source-over"; glow *= 0.96;
      }
    };
  });

  /* ---------- Arena: game night under the lights. Floodlight rigs at the top corners sweep beams through the haze; the
     crowd below glitters, and camera flashes pop more often as calling heats up. A logged call sets off the whole stand. ---------- */
  DSENV.register("floodlights", function (root, E) {
    var stage = E.el("div", "dse-ar-stage"); root.appendChild(stage);
    for (var b = 0; b < 4; b++) stage.appendChild(E.el("i", "dse-ar-beam b" + b));
    root.appendChild(E.el("div", "dse-ar-rig l")); root.appendChild(E.el("div", "dse-ar-rig r"));
    var C = E.canvas(root), crowd = [], flashes = [], acc = 0, base = document.createElement("canvas");
    function seed() {
      var W = innerWidth, H = innerHeight, rows = 9, top = H * 0.70; crowd = [];
      for (var r = 0; r < rows; r++) {
        var y = top + (H - top) * (r / rows) + 6, gap = 7 + r * 1.6;
        for (var x = (r % 2) * gap / 2; x < W; x += gap) crowd.push({ x: x + E.rnd(-1.5, 1.5), y: y + E.rnd(-1.5, 1.5), r: 0.9 + r * 0.22, c: Math.random() < 0.18 ? 1 : 0, ph: Math.random() * 6.28 });
      }
      // the stand is drawn once; each frame only a few seats glint
      base.width = C.c.width; base.height = C.c.height; var b = base.getContext("2d"); b.setTransform(C.dpr, 0, 0, C.dpr, 0, 0);
      crowd.forEach(function (p) { b.fillStyle = p.c ? "rgba(255,91,46,.28)" : "rgba(160,180,210,.2)"; b.fillRect(p.x, p.y, p.r * 1.6, p.r * 1.6); });
    }
    seed();
    function flash(burst) { var W = innerWidth, H = innerHeight; flashes.push({ x: Math.random() * W, y: H * E.rnd(0.70, 0.99), life: 1, r: E.rnd(8, 18) * (burst ? 1.3 : 1) }); }
    return {
      fps: 24,
      resize: function () { C.size(); seed(); },
      vars: function (h) { root.style.setProperty("--ar-h", h.toFixed(2)); },
      pulse: function (k, col) { for (var i = 0; i < 30; i++) flash(true); stage.style.setProperty("--fc", col); stage.classList.remove("on"); void stage.offsetWidth; stage.classList.add("on"); },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, h = E.heat(), k = (dt || 16) / 16;
        c.clearRect(0, 0, W, H);
        c.drawImage(base, 0, 0, W, H);
        for (var i = 0; i < 40 && crowd.length; i++) { var p = crowd[(i * 7919 + Math.floor(ts / 900) * 131) % crowd.length]; c.fillStyle = p.c ? "rgba(255,140,100,.6)" : "rgba(220,230,255,.5)"; c.fillRect(p.x, p.y, p.r * 1.6, p.r * 1.6); }
        acc += (0.03 + h * 0.18) * k; while (acc > 1) { acc--; flash(); }
        c.globalCompositeOperation = "lighter";
        for (var j = flashes.length - 1; j >= 0; j--) {
          var f = flashes[j]; f.life -= 0.09 * k; if (f.life <= 0) { flashes.splice(j, 1); continue; }
          var g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * (1.4 - f.life * 0.4)); g.addColorStop(0, "rgba(255,255,255," + (0.95 * f.life).toFixed(2) + ")"); g.addColorStop(0.25, "rgba(220,235,255," + (0.35 * f.life).toFixed(2) + ")"); g.addColorStop(1, "rgba(200,220,255,0)");
          c.fillStyle = g; c.beginPath(); c.arc(f.x, f.y, f.r * 1.4, 0, 6.283); c.fill();
        }
        c.globalCompositeOperation = "source-over";
      }
    };
  });

  /* ---------- Gallery: a white wall in a gallery with a tall window. Daylight falls across it through the mullions and
     moves with the real time of day: low and from the left in the morning, high at noon, long and warm in the evening.
     Nothing else moves except, very slowly, the shadow of a branch outside. ---------- */
  DSENV.register("window", function (root, E) {
    root.appendChild(E.el("div", "dse-ga-wall"));
    var light = E.el("div", "dse-ga-light"); root.appendChild(light);
    light.appendChild(E.el("i", "dse-ga-panes")); light.appendChild(E.el("i", "dse-ga-branch"));
    var last = -1;
    function place() {
      var hr = dsHours(), m = Math.floor(hr * 4); if (m === last) return; last = m;
      var p = Math.max(0, Math.min(1, (hr - 7) / 12)), day = hr >= 6 && hr <= 20.5, arc = Math.sin(Math.PI * p);
      light.style.setProperty("--ga-x", (-6 + p * 56).toFixed(1) + "vw");
      light.style.setProperty("--ga-y", (34 - arc * 26).toFixed(1) + "vh");
      light.style.setProperty("--ga-skew", (-34 + p * 68).toFixed(1) + "deg");
      light.style.setProperty("--ga-len", (1.5 - arc * 0.5).toFixed(2));
      light.style.setProperty("--ga-warm", (1 - arc).toFixed(2));
      light.style.setProperty("--ga-op", (day ? 0.55 + 0.45 * arc : 0.22).toFixed(2));
    }
    place();
    return {
      fps: 1,
      vars: place,
      pulse: function (k, col) { light.style.setProperty("--fc", col); light.classList.remove("on"); void light.offsetWidth; light.classList.add("on"); },
      draw: place
    };
  });

  /* ---------- Daybreak: a sky that keeps your hours. The colors follow the clock (rose at dawn, clear blue at noon,
     lilac at dusk, a pale violet night with a moon), the sun crosses on its arc, and clouds drift past in three depths. ---------- */
  DSENV.register("sky", function (root, E) {
    var sky = E.el("div", "dse-db-sky"); root.appendChild(sky);
    var sun = E.el("div", "dse-db-sun"); root.appendChild(sun);
    var moon = E.el("div", "dse-db-moon"); root.appendChild(moon);
    var glow = E.el("div", "dse-db-glow"); root.appendChild(glow);
    var clouds = [];
    var K = [[0, "#BEC3EA", "#E2DBF3"], [5, "#C6C6EC", "#EBD9EF"], [6.5, "#D6D3F4", "#FBCFC2"], [9, "#BCDBF7", "#EEF2FB"], [13, "#A8D0F4", "#E8F3FC"],
      [16.5, "#B9D2F2", "#F3E8F1"], [18.7, "#CFC3EE", "#F9C9B6"], [20.5, "#C4C0EA", "#EAD8EF"], [24, "#BEC3EA", "#E2DBF3"]];
    function mix(a, b, f) { var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); function ch(s) { return Math.round(((x >> s) & 255) * (1 - f) + ((y >> s) & 255) * f); } return "rgb(" + ch(16) + "," + ch(8) + "," + ch(0) + ")"; }
    var last = -1;
    function paint() {
      var hr = dsHours(), m = Math.floor(hr * 6); if (m === last) return; last = m;
      for (var i = 1; i < K.length; i++) if (hr <= K[i][0]) { var a = K[i - 1], b = K[i], f = (hr - a[0]) / (b[0] - a[0]); sky.style.background = "linear-gradient(180deg," + mix(a[1], b[1], f) + " 0%," + mix(a[2], b[2], f) + " 78%)"; break; }
      var p = (hr - 6) / 14, up = p > 0 && p < 1, arc = Math.sin(Math.PI * Math.max(0, Math.min(1, p)));
      sun.style.left = (8 + Math.max(0, Math.min(1, p)) * 84).toFixed(1) + "%"; sun.style.top = (62 - arc * 50).toFixed(1) + "%"; sun.style.opacity = up ? (0.55 + arc * 0.45).toFixed(2) : "0";
      sun.style.setProperty("--db-warm", (1 - arc).toFixed(2)); moon.style.opacity = up ? "0" : ".9";
    }
    function seed() {
      clouds.forEach(function (c) { c.el.remove(); }); clouds = [];
      var W = innerWidth, n = W < 600 ? 5 : 8;
      for (var i = 0; i < n; i++) { var d = i % 3, el = E.el("i", "dse-db-cloud d" + d); root.insertBefore(el, glow); clouds.push({ el: el, x: Math.random() * (W + 400) - 200, y: E.rnd(4, 58), s: (0.05 + d * 0.06) * E.rnd(0.8, 1.2), sc: (0.6 + d * 0.35) * E.rnd(0.85, 1.2) }); }
    }
    seed(); paint();
    var tick = 0;
    return {
      fps: 20,
      resize: seed,
      vars: function (h) { root.style.setProperty("--db-h", h.toFixed(2)); },
      pulse: function (k, col) { glow.style.setProperty("--fc", col); glow.classList.remove("on"); void glow.offsetWidth; glow.classList.add("on"); },
      draw: function (ts, dt) {
        var W = innerWidth, k = (dt || 16) / 16;
        for (var i = 0; i < clouds.length; i++) { var c = clouds[i]; c.x += c.s * k; if (c.x > W + 260) c.x = -360; c.el.style.transform = "translate3d(" + c.x.toFixed(1) + "px," + c.y.toFixed(1) + "vh,0) scale(" + c.sc.toFixed(2) + ")"; }
        if (++tick % 40 === 0 || !dt) paint();
      }
    };
  });

  try { DSENV.boot(); } catch (e) {}
