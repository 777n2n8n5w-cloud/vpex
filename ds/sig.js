/* VPEX Signature themes: the owner's own scenes. Loaded only for the owner's login (index.html sigAssets).
   Generated into sig.js by ds/build.py from ds/sig.js. Each scene registers with the environment engine (DSENV) in
   index.html, which runs it with the same rules as every theme: capped frame rate, stops when hidden or idle, one
   still frame for Reduce Motion or with Motion off. */
(function () {
  var D = window.DSENV; if (!D) return;
  window.VPEXSig = {
    mount: function () { D.mount(); },
    // a soft cross-fade when switching between Signature themes
    fade: function () {
      try {
        var f = document.createElement("div"), bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#000";
        f.style.cssText = "position:fixed;inset:0;z-index:400;pointer-events:none;background:" + bg + ";opacity:1;transition:opacity .5s ease";
        document.body.appendChild(f); requestAnimationFrame(function () { requestAnimationFrame(function () { f.style.opacity = "0"; }); });
        setTimeout(function () { f.remove(); }, 700);
      } catch (e) {}
    }
  };
  function seeded(n) { var s = n; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

  /* ---------- Penthouse: Manhattan at night from sixty floors up ---------- */
  D.register("skyline", function (root, E) {
    root.appendChild(E.el("div", "dse-ph-sky"));
    var bok = E.canvas(root); bok.c.classList.add("dse-ph-bokeh");
    var city = E.el("canvas", "dse-ph-city"); root.appendChild(city);
    root.appendChild(E.el("div", "dse-ph-glass"));
    var beacon = E.el("div", "dse-ph-beacon"); root.appendChild(beacon);
    var cx = city.getContext("2d"), litFor = -1, towers = [], lights = [], px = 0.5, tx = 0.5, dpr = Math.min(1.5, window.devicePixelRatio || 1);
    function build() {
      var R = seeded(7), W = innerWidth, H = innerHeight, x = -10, base = H;
      towers = [];
      while (x < W + 20) {
        var w = 26 + R() * 70, h = H * (0.12 + R() * 0.26) * (R() < 0.12 ? 1.7 : 1), cap = R();
        towers.push({ x: x, w: w, h: h, cap: cap, seed: Math.floor(R() * 1e6) }); x += w + 2 + R() * 10;
      }
      var tall = towers.reduce(function (m, t) { return t.h > m.h ? t : m; }, towers[0]);
      beacon.style.left = (tall.x + tall.w / 2) + "px"; beacon.style.top = (base - tall.h - 26) + "px";
      lights = []; var n = Math.round(Math.min(90, W * H / 16000));
      for (var i = 0; i < n; i++) { var yy = Math.random(); lights.push({ x: Math.random() * W, y: H * (0.12 + yy * 0.9), r: E.rnd(6, 18) + (1 - yy) * 26, a: E.rnd(0.04, 0.16) + yy * 0.08, w: Math.random() < 0.72, p: Math.random() * 6.28, s: E.rnd(0.02, 0.09) }); }
      litFor = -1; drawCity();
    }
    function drawCity() {
      var W = innerWidth, H = innerHeight, g = E.goal(), lit = Math.round((0.18 + 0.82 * Math.min(1, g)) * 100);
      if (lit === litFor) return; litFor = lit;
      city.width = Math.round(W * dpr); city.height = Math.round(H * dpr); city.style.cssText = "inset:0;width:100%;height:100%"; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, W, H);
      towers.forEach(function (t, k) {
        var top = H - t.h, gr = cx.createLinearGradient(0, top, 0, H); gr.addColorStop(0, "#0E0F16"); gr.addColorStop(1, "#06070B");
        cx.fillStyle = gr; cx.fillRect(t.x, top, t.w, t.h);
        if (t.cap > 0.8) { cx.beginPath(); cx.moveTo(t.x, top); cx.lineTo(t.x + t.w / 2, top - t.w * 0.6); cx.lineTo(t.x + t.w, top); cx.fill(); }
        cx.fillStyle = "rgba(230,203,145,.08)"; cx.fillRect(t.x, top, 1, t.h);
        var R = seeded(t.seed + 1), cols = Math.max(2, Math.floor(t.w / 9)), rows = Math.floor(t.h / 11);
        for (var r = 1; r < rows; r++) for (var c = 0; c < cols; c++) {
          if (R() * 100 > lit * 0.72) continue;
          var warm = R() < 0.78;
          cx.fillStyle = warm ? "rgba(255,214,150," + (0.35 + R() * 0.5).toFixed(2) + ")" : "rgba(170,200,255," + (0.3 + R() * 0.4).toFixed(2) + ")";
          cx.fillRect(t.x + 3 + c * ((t.w - 6) / cols), top + r * 11, 3, 4);
        }
      });
    }
    build();
    function move(e) { tx = e.clientX / innerWidth; }
    window.addEventListener("pointermove", move, { passive: true });
    return {
      fps: 24,
      destroy: function () { window.removeEventListener("pointermove", move); },
      resize: function () { bok.size(); build(); },
      vars: function () { drawCity(); },
      pulse: function (k, col) { beacon.style.setProperty("--fc", col); beacon.classList.remove("on"); void beacon.offsetWidth; beacon.classList.add("on"); },
      draw: function (ts) {
        var c = bok.x, W = innerWidth, H = innerHeight; c.clearRect(0, 0, W, H); px += (tx - px) * 0.05;
        for (var i = 0; i < lights.length; i++) {
          var L = lights[i], fl = 0.75 + 0.25 * Math.sin(ts * L.s / 16 + L.p), x = L.x + (0.5 - px) * 30 * (L.r / 26);
          var gr = c.createRadialGradient(x, L.y, 0, x, L.y, L.r);
          var col = L.w ? "255,200,130" : "150,180,255";
          gr.addColorStop(0, "rgba(" + col + "," + (L.a * fl).toFixed(3) + ")"); gr.addColorStop(0.7, "rgba(" + col + "," + (L.a * fl * 0.5).toFixed(3) + ")"); gr.addColorStop(1, "rgba(" + col + ",0)");
          c.fillStyle = gr; c.beginPath(); c.arc(x, L.y, L.r, 0, 6.283); c.fill();
        }
        city.style.transform = "translate3d(" + ((0.5 - px) * 12).toFixed(1) + "px,0,0)";
      }
    };
  });
  function rgbOf(hex, fb) { var m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim()); if (!m) return fb || "255,255,255"; var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(","); }
  function hoursNow() { var d = new Date(); return d.getHours() + d.getMinutes() / 60; }
  function lut(stops, n) {   // stops: [[pos, "#rrggbb"], ...] -> n RGB triples
    var out = new Uint8ClampedArray(n * 3);
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1), k = 1; while (k < stops.length - 1 && t > stops[k][0]) k++;
      var a = stops[k - 1], b = stops[k], f = Math.max(0, Math.min(1, (t - a[0]) / ((b[0] - a[0]) || 1))), x = parseInt(a[1].slice(1), 16), y = parseInt(b[1].slice(1), 16);
      out[i * 3] = ((x >> 16) & 255) * (1 - f) + ((y >> 16) & 255) * f; out[i * 3 + 1] = ((x >> 8) & 255) * (1 - f) + ((y >> 8) & 255) * f; out[i * 3 + 2] = (x & 255) * (1 - f) + (y & 255) * f;
    }
    return out;
  }

  /* ---------- Strongroom: a private bank vault. A great steel door stands behind the work, its guilloché rosette turning
     slowly; sixteen bolts slide out and light up one by one as today's calls reach the goal; every logged call turns the
     wheel, and an Interested call sends a gold gleam across the steel. ---------- */
  D.register("vault", function (root, E) {
    root.appendChild(E.el("div", "dse-sr-steel"));
    root.appendChild(E.el("div", "dse-sr-sheen"));
    var door = E.el("div", "dse-sr-door"); root.appendChild(door);
    var face = E.el("canvas", "dse-sr-face"), ros = E.el("canvas", "dse-sr-rosette"), bolts = E.el("div", "dse-sr-bolts"), wheel = E.el("canvas", "dse-sr-wheel"), gleam = E.el("div", "dse-sr-gleam");
    [face, ros, bolts, wheel, gleam].forEach(function (x) { door.appendChild(x); });
    var NB = 16, bl = [], size = 0, spin = 0, lit = -1;
    for (var i = 0; i < NB; i++) { var b = E.el("i"); bolts.appendChild(b); bl.push(b); }
    function ring(c, r, w, style) { c.beginPath(); c.arc(0, 0, r, 0, 6.2832); c.lineWidth = w; c.strokeStyle = style; c.stroke(); }
    function metal(c, R, a, b) { var g = c.createConicGradient ? c.createConicGradient(-0.6, 0, 0) : null; if (!g) return a;
      [[0, a], [0.12, b], [0.25, a], [0.4, b], [0.55, a], [0.7, b], [0.85, a], [1, a]].forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }
    function drawFace() {
      var c = face.getContext("2d"), S = size, R = S / 2; c.setTransform(1, 0, 0, 1, R, R); c.clearRect(-R, -R, S, S);
      var sh = c.createRadialGradient(0, 0, R * 0.8, 0, 0, R); sh.addColorStop(0, "rgba(0,0,0,.6)"); sh.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = sh; c.beginPath(); c.arc(0, 0, R, 0, 6.2832); c.fill();
      c.fillStyle = metal(c, R, "#2A2E33", "#4A5058"); c.beginPath(); c.arc(0, 0, R * 0.97, 0, 6.2832); c.fill();
      var p = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R * 0.86); p.addColorStop(0, "#262A2F"); p.addColorStop(1, "#141618"); c.fillStyle = p; c.beginPath(); c.arc(0, 0, R * 0.86, 0, 6.2832); c.fill();
      ring(c, R * 0.86, 2, "rgba(0,0,0,.7)"); ring(c, R * 0.865, 1, "rgba(255,255,255,.10)"); ring(c, R * 0.97, 1.5, "rgba(217,179,95,.35)");
      ring(c, R * 0.80, 1, "rgba(217,179,95,.18)"); ring(c, R * 0.405, 1, "rgba(217,179,95,.22)"); ring(c, R * 0.37, 1, "rgba(255,255,255,.06)");
      for (var k = 0; k < 64; k++) { var a = k * 6.2832 / 64; c.fillStyle = "rgba(10,10,12,.8)"; c.beginPath(); c.arc(Math.cos(a) * R * 0.915, Math.sin(a) * R * 0.915, R * 0.008, 0, 6.2832); c.fill(); c.fillStyle = "rgba(255,255,255,.14)"; c.beginPath(); c.arc(Math.cos(a) * R * 0.915 - 1, Math.sin(a) * R * 0.915 - 1, R * 0.004, 0, 6.2832); c.fill(); }
      // the combination ring: ticks and numbers
      c.fillStyle = "rgba(238,234,226,.55)"; c.font = "600 " + Math.max(10, Math.round(R * 0.032)) + "px Cinzel, Georgia, serif"; c.textAlign = "center"; c.textBaseline = "middle";
      for (var t = 0; t < 100; t++) { var an = t * 6.2832 / 100 - Math.PI / 2, l = t % 10 === 0 ? 0.03 : t % 5 === 0 ? 0.02 : 0.011;
        c.strokeStyle = t % 10 === 0 ? "rgba(217,179,95,.7)" : "rgba(238,234,226,.28)"; c.lineWidth = t % 10 === 0 ? 2 : 1;
        c.beginPath(); c.moveTo(Math.cos(an) * R * 0.80, Math.sin(an) * R * 0.80); c.lineTo(Math.cos(an) * R * (0.80 - l), Math.sin(an) * R * (0.80 - l)); c.stroke();
        if (t % 10 === 0) c.fillText(String(t), Math.cos(an) * R * 0.735, Math.sin(an) * R * 0.735); }
    }
    function drawRosette() {
      var c = ros.getContext("2d"), S = size, R = S / 2; c.setTransform(1, 0, 0, 1, R, R); c.clearRect(-R, -R, S, S); c.lineWidth = 1;
      for (var k = 0; k < 40; k++) { var ph = k * 6.2832 / 40; c.strokeStyle = k % 4 === 0 ? "rgba(217,179,95,.30)" : "rgba(217,179,95,.13)"; c.beginPath();
        for (var a = 0; a <= 6.2832 + 0.01; a += 0.012) { var r = R * (0.55 + 0.1 * Math.sin(8 * a + ph) * Math.cos(3 * a - ph * 0.5)); if (a === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        c.stroke(); }
    }
    function drawWheel() {
      var c = wheel.getContext("2d"), S = size, R = S / 2; c.setTransform(1, 0, 0, 1, R, R); c.clearRect(-R, -R, S, S);
      for (var k = 0; k < 3; k++) { var a = k * 2.0944 - Math.PI / 2, ex = Math.cos(a) * R * 0.33, ey = Math.sin(a) * R * 0.33;
        c.lineCap = "round"; c.lineWidth = R * 0.034; c.strokeStyle = "rgba(0,0,0,.55)"; c.beginPath(); c.moveTo(4, 6); c.lineTo(ex + 4, ey + 6); c.stroke();
        var g = c.createLinearGradient(0, 0, ex, ey); g.addColorStop(0, "#9AA3AD"); g.addColorStop(0.5, "#E7E2D6"); g.addColorStop(1, "#7E868F"); c.lineWidth = R * 0.026; c.strokeStyle = g; c.beginPath(); c.moveTo(0, 0); c.lineTo(ex, ey); c.stroke();
        var kn = c.createRadialGradient(ex - R * 0.012, ey - R * 0.012, 1, ex, ey, R * 0.045); kn.addColorStop(0, "#FFF4D2"); kn.addColorStop(0.5, "#D9B35F"); kn.addColorStop(1, "#7A5A1E"); c.fillStyle = kn; c.beginPath(); c.arc(ex, ey, R * 0.045, 0, 6.2832); c.fill(); }
      var h = c.createRadialGradient(-R * 0.04, -R * 0.05, R * 0.01, 0, 0, R * 0.13); h.addColorStop(0, "#F2EEE6"); h.addColorStop(0.45, "#9AA3AD"); h.addColorStop(1, "#3A3F45"); c.fillStyle = h; c.beginPath(); c.arc(0, 0, R * 0.13, 0, 6.2832); c.fill();
      ring(c, R * 0.13, 2, "rgba(0,0,0,.5)"); ring(c, R * 0.085, 1.5, "rgba(217,179,95,.8)"); c.fillStyle = "#D9B35F"; c.beginPath(); c.arc(0, 0, R * 0.03, 0, 6.2832); c.fill();
    }
    function setBolts() {
      var n = Math.round(Math.min(1, E.goal()) * NB); if (n === lit && size) return; lit = n; var R = size / 2;
      bl.forEach(function (b, k) { var on = k < n; b.className = on ? "on" : ""; b.style.transform = "rotate(" + (k * 360 / NB - 90) + "deg) translateX(" + Math.round(R * (on ? 0.885 : 0.84)) + "px)"; });
    }
    function layout() {
      var W = innerWidth, H = innerHeight, wide = W > 760;
      size = Math.round(wide ? Math.min(H * 1.2, W * 0.7, 1150) : Math.min(Math.max(W * 1.3, 480), 760));
      door.style.width = door.style.height = size + "px";
      door.style.left = Math.round((wide ? W * 0.68 : W * 0.5) - size / 2) + "px"; door.style.top = Math.round((wide ? H * 0.56 : H * 0.7) - size / 2) + "px";
      [face, ros, wheel].forEach(function (c) { c.width = c.height = size; });
      drawFace(); drawRosette(); drawWheel(); lit = -1; setBolts();
    }
    layout();
    return {
      resize: layout,
      vars: setBolts,
      pulse: function (k, col) {
        spin += k === "interested" || k === "goal" ? 240 : 72; wheel.style.transform = "rotate(" + spin + "deg)";
        gleam.style.setProperty("--fc", k === "interested" || k === "goal" ? "#F3D98E" : col); gleam.classList.remove("on"); void gleam.offsetWidth; gleam.classList.add("on");
        setBolts();
      }
    };
  });

  /* ---------- Orbit: mission control in deep space. Stars in three depths drift with the pointer; a planet's limb glows
     in the corner; one satellite circles the work for every call made today, and each new call launches the next. ---------- */
  D.register("orbit", function (root, E) {
    root.appendChild(E.el("div", "dse-or-neb"));
    root.appendChild(E.el("div", "dse-or-planet"));
    var C = E.canvas(root), stars = [], sats = [], px = 0.5, tx = 0.5, py = 0.5, ty = 0.5, ping = 0, pc = "98,230,255";
    var orbits = [{ r: 0.30, e: 0.62, tilt: -0.42, s: 0.0011 }, { r: 0.42, e: 0.46, tilt: 0.30, s: 0.0008 }, { r: 0.56, e: 0.36, tilt: -0.12, s: 0.0006 }];
    function seed() { var W = innerWidth, H = innerHeight, n = Math.round(Math.min(420, W * H / 3200)); stars = [];
      for (var i = 0; i < n; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, z: Math.random(), p: Math.random() * 6.28, w: Math.random() < 0.06 }); }
    var inited = false;
    function sync() { var n = Math.min(30, E.calls()); while (sats.length < n) sats.push({ o: sats.length % 3, a: Math.random() * 6.28, born: inited ? 1 : 0 }); if (sats.length > n) sats.length = n; inited = true; }
    function centre() { var W = innerWidth, H = innerHeight; return W > 760 ? [W * 0.5, H * 0.5, Math.max(W, H)] : [W * 0.5, H * 0.58, H * 0.9]; }
    function move(e) { tx = e.clientX / innerWidth; ty = e.clientY / innerHeight; }
    window.addEventListener("pointermove", move, { passive: true });
    seed(); sync();
    return {
      fps: 30,
      destroy: function () { window.removeEventListener("pointermove", move); },
      resize: function () { C.size(); seed(); },
      vars: sync,
      pulse: function (k, col) { sync(); ping = 1; pc = rgbOf(col, pc); var s = sats[sats.length - 1]; if (s) s.born = 1; },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, k = (dt || 16) / 16, h = E.heat(), m = centre(), cx = m[0], cy = m[1], D = m[2];
        c.clearRect(0, 0, W, H); px += (tx - px) * 0.04; py += (ty - py) * 0.04;
        for (var i = 0; i < stars.length; i++) { var s = stars[i], x = s.x + (0.5 - px) * s.z * 26, y = s.y + (0.5 - py) * s.z * 18, a = 0.25 + s.z * 0.6;
          if (s.w) a *= 0.6 + 0.4 * Math.sin(ts / 400 + s.p); c.fillStyle = s.w ? "rgba(255,214,160," + a.toFixed(2) + ")" : "rgba(220,235,255," + a.toFixed(2) + ")"; var r = 0.6 + s.z * 1.1; c.fillRect(x, y, r, r); }
        c.lineWidth = 1;
        for (var o = 0; o < orbits.length; o++) { var O = orbits[o]; c.save(); c.translate(cx, cy); c.rotate(O.tilt); c.strokeStyle = "rgba(98,230,255," + (0.16 + o * 0.03) + ")"; c.setLineDash(o === 1 ? [2, 6] : []);
          c.beginPath(); c.ellipse(0, 0, D * O.r, D * O.r * O.e, 0, 0, 6.2832); c.stroke(); c.restore(); }
        c.setLineDash([]);
        for (var j = 0; j < sats.length; j++) { var S = sats[j], O2 = orbits[S.o]; S.a += O2.s * k * (0.6 + h * 1.6) * 16;
          var co = Math.cos(O2.tilt), si = Math.sin(O2.tilt);
          for (var tr = 10; tr >= 0; tr--) { var aa = S.a - tr * 0.018, ex = Math.cos(aa) * D * O2.r, ey = Math.sin(aa) * D * O2.r * O2.e, X = cx + ex * co - ey * si, Y = cy + ex * si + ey * co;
            if (tr) { c.fillStyle = "rgba(" + (S.born > 0.05 ? "255,179,71" : "98,230,255") + "," + (0.35 * (1 - tr / 11)).toFixed(2) + ")"; c.fillRect(X - 0.8, Y - 0.8, 1.6, 1.6); }
            else { var front = Math.sin(aa) > 0; c.fillStyle = "rgba(98,230,255,.22)"; c.beginPath(); c.arc(X, Y, 8 + S.born * 12, 0, 6.2832); c.fill();
              c.fillStyle = S.born > 0.05 ? "#FFD08A" : front ? "#E8FBFF" : "rgba(200,240,255,.6)"; c.fillRect(X - 1.6, Y - 1.6, 3.2, 3.2); c.fillStyle = "rgba(160,220,255,.7)"; c.fillRect(X - 5, Y - 0.6, 3, 1.2); c.fillRect(X + 2, Y - 0.6, 3, 1.2); } }
          S.born *= Math.pow(0.985, k); }
        if (ping > 0.01) { var rr = (1 - ping) * D * 0.6; c.strokeStyle = "rgba(" + pc + "," + (ping * 0.6).toFixed(2) + ")"; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, rr, 0, 6.2832); c.stroke(); ping *= Math.pow(0.95, k); }
      }
    };
  });

  /* ---------- Monolith: board-formed concrete in the manner of a gallery architect: panel seams, the round holes of the
     form ties, and today's call count cast enormous into the wall. One beam of sunlight crosses it and moves with the
     real time of day. Nothing else moves. ---------- */
  D.register("beam", function (root, E) {
    var tex = E.el("canvas", "dse-mo-tex"); root.appendChild(tex);
    var num = E.el("div", "dse-mo-num"); root.appendChild(num);
    var beam = E.el("div", "dse-mo-beam"); root.appendChild(beam);
    root.appendChild(E.el("div", "dse-mo-shade"));
    function drawTex() {
      var W = innerWidth, H = innerHeight, c = tex.getContext("2d"), R = (function (s) { return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })(5);
      tex.width = W; tex.height = H; c.clearRect(0, 0, W, H);
      for (var b = 0; b < 14; b++) { var x = R() * W, y = R() * H, r = 80 + R() * 260, g = c.createRadialGradient(x, y, 0, x, y, r), d = R() < 0.5; g.addColorStop(0, d ? "rgba(60,55,50,.06)" : "rgba(255,255,255,.10)"); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
      var n = Math.round(W * H / 55); for (var i = 0; i < n; i++) { var dk = R() < 0.6; c.fillStyle = dk ? "rgba(40,38,35," + (0.04 + R() * 0.08).toFixed(3) + ")" : "rgba(255,255,255," + (0.05 + R() * 0.1).toFixed(3) + ")"; c.fillRect(R() * W, R() * H, R() < 0.92 ? 1 : 2, 1); }
      var pw = W > 760 ? 360 : 200, ph = pw / 2;
      for (var y2 = ph; y2 < H; y2 += ph) { c.fillStyle = "rgba(40,38,35,.10)"; c.fillRect(0, y2, W, 1); c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(0, y2 + 1, W, 1); }
      for (var x2 = pw; x2 < W; x2 += pw) { c.fillStyle = "rgba(40,38,35,.10)"; c.fillRect(x2, 0, 1, H); c.fillStyle = "rgba(255,255,255,.35)"; c.fillRect(x2 + 1, 0, 1, H); }
      for (var yy = 0; yy < H + ph; yy += ph) for (var xx = 0; xx < W + pw; xx += pw) [[1 / 6, 1 / 4], [1 / 2, 1 / 4], [5 / 6, 1 / 4], [1 / 6, 3 / 4], [1 / 2, 3 / 4], [5 / 6, 3 / 4]].forEach(function (q) {
        var hx = xx + q[0] * pw, hy = yy + q[1] * ph, hr = W > 760 ? 7 : 5, g = c.createRadialGradient(hx - 1, hy - 1, 0, hx, hy, hr);
        g.addColorStop(0, "rgba(30,28,26,.38)"); g.addColorStop(0.7, "rgba(60,56,52,.18)"); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.beginPath(); c.arc(hx, hy, hr, 0, 6.2832); c.fill();
        c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = 1; c.beginPath(); c.arc(hx, hy, hr - 0.5, 0.2, 1.9); c.stroke(); });
    }
    var last = -1, shown = -1;
    function place() {
      var hr = hoursNow(), m = Math.floor(hr * 4); if (m !== last) { last = m;
        var p = Math.max(0, Math.min(1, (hr - 7) / 12)), arc = Math.sin(Math.PI * p), day = hr >= 6.5 && hr <= 20;
        beam.style.setProperty("--mo-x", (-10 + p * 80).toFixed(1) + "vw"); beam.style.setProperty("--mo-rot", (24 - p * 48).toFixed(1) + "deg");
        beam.style.setProperty("--mo-op", (day ? 0.55 + 0.45 * arc : 0.18).toFixed(2)); beam.style.setProperty("--mo-warm", (1 - arc).toFixed(2)); }
      var n = E.calls(); if (n !== shown) { shown = n; num.textContent = String(n); }
    }
    drawTex(); place();
    return { fps: 1, resize: drawTex, vars: place, draw: place,
      pulse: function (k, col) { place(); beam.style.setProperty("--fc", col); beam.classList.remove("on"); void beam.offsetWidth; beam.classList.add("on"); } };
  });

  /* ---------- Mercury: liquid metal. Pools of chrome drift, stretch and merge behind smoked glass, each surface mirroring
     a bright sky and a dark horizon; their thin edges shimmer like oil on water. Calling heat speeds them up; a logged call
     drops a new bead in that tints the shimmer with the outcome. ---------- */
  D.register("mercury", function (root, E) {
    root.appendChild(E.el("div", "dse-hg-bg"));
    var cv = E.el("canvas", "dse-hg-liquid"); root.appendChild(cv);
    root.appendChild(E.el("div", "dse-hg-smoke"));
    var cx = cv.getContext("2d"), w = 0, h = 0, SC = 4, img = null, balls = [], tint = 0, tc = [255, 255, 255];
    var CHROME = lut([[0, "#F4F6FA"], [0.36, "#AEB4C2"], [0.46, "#3A3F4A"], [0.5, "#0E1014"], [0.57, "#2A2E37"], [0.78, "#7C8494"], [1, "#B8BFCC"]], 256);
    var FILM = lut([[0, "#B79CFF"], [0.2, "#7FD8FF"], [0.4, "#A8FFD6"], [0.6, "#FFE59A"], [0.8, "#FF9AD2"], [1, "#B79CFF"]], 256);
    function size() {
      SC = innerWidth > 900 ? 4 : 3; w = Math.ceil(innerWidth / SC); h = Math.ceil(innerHeight / SC); cv.width = w; cv.height = h; img = cx.createImageData(w, h);
      var n = innerWidth > 760 ? 6 : 4, base = Math.min(w, h); balls = balls.filter(function (b) { return !b.life; });
      while (balls.length < n) balls.push({ x: Math.random() * w, y: Math.random() * h, vx: E.rnd(-0.25, 0.25), vy: E.rnd(-0.2, 0.2), r: base * E.rnd(0.09, 0.16), p: Math.random() * 6.28 });
      balls.length = n; balls.forEach(function (b) { b.x = Math.min(w, b.x); b.y = Math.min(h, b.y); });
    }
    size();
    return {
      fps: 24,
      resize: size,
      pulse: function (k, col) {
        var m = /^#?([0-9a-f]{6})$/i.exec((col || "").trim()); if (m) { var n = parseInt(m[1], 16); tc = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; tint = 1; }
        var b = document.querySelector("#mainArea .call-btn"), r = b && b.getClientRects().length ? b.getBoundingClientRect() : null;
        balls.push({ x: (r ? r.left + r.width / 2 : innerWidth / 2) / SC, y: (r ? r.top : innerHeight * 0.6) / SC, vx: 0, vy: 0.8, r: Math.min(w, h) * 0.07, p: 0, life: 1 });
      },
      draw: function (ts, dt) {
        if (!img) return;
        var k = (dt || 16) / 16, sp = 0.5 + E.heat() * 1.5, d = img.data, t = ts / 1000, nb = balls.length;
        for (var i = nb - 1; i >= 0; i--) { var B = balls[i];
          B.vx += Math.sin(t * 0.3 + B.p) * 0.004 * k; B.vy += Math.cos(t * 0.23 + B.p * 1.3) * 0.004 * k; B.vx *= 0.995; B.vy *= 0.995;
          B.x += B.vx * sp * k; B.y += B.vy * sp * k;
          if (B.x < -B.r * 0.3) B.vx += 0.02 * k; if (B.x > w + B.r * 0.3) B.vx -= 0.02 * k; if (B.y < -B.r * 0.3) B.vy += 0.02 * k; if (B.y > h + B.r * 0.3) B.vy -= 0.02 * k;
          if (B.life) { B.life -= 0.004 * k; B.r *= B.life > 0.3 ? 1.002 : 0.985; if (B.life <= 0) balls.splice(i, 1); } }
        // each bead is a smooth dome, (1 - d²/R²)³, so tops are flat and edges curve away; the surface is where they sum to 0.2
        nb = balls.length; var bx = new Float32Array(nb), by = new Float32Array(nb), ir = new Float32Array(nb), rm = 0;
        for (var q = 0; q < nb; q++) { var RR = balls[q].r / 0.644; bx[q] = balls[q].x; by[q] = balls[q].y; ir[q] = 1 / (RR * RR); rm += RR; } rm = (rm / (nb || 1)) * 0.6;
        var shift = Math.floor(t * 20) & 255, tr = tint, o = 0;
        for (var y = 0; y < h; y++) for (var x = 0; x < w; x++, o += 4) {
          var f = 0, gx = 0, gy = 0;
          for (var j = 0; j < nb; j++) { var dx = x - bx[j], dy = y - by[j], u = (dx * dx + dy * dy) * ir[j]; if (u < 1) { var qq = 1 - u, q2 = qq * qq, cc = 6 * q2 * ir[j]; f += q2 * qq; gx += cc * dx; gy += cc * dy; } }
          if (f < 0.16) { d[o + 3] = 0; continue; }
          var nx = gx * rm, ny = gy * rm, inv = 1 / Math.sqrt(nx * nx + ny * ny + 1); nx *= inv; ny *= inv;
          // a studio matcap: bright sky above, a dark horizon that bends round the bead below its middle, the floor beneath
          var hv = ny - 0.42 + 0.55 * nx * nx, ci = Math.max(0, Math.min(255, ((hv + 1) * 0.5 * 255) | 0)) * 3, r = CHROME[ci], g = CHROME[ci + 1], b = CHROME[ci + 2];
          var sx = nx + 0.22, sy = ny + 0.3, s2 = Math.exp(-(sx * sx + sy * sy) * 40); r += (255 - r) * s2; g += (255 - g) * s2; b += (255 - b) * s2;
          var edge = f < 0.34 ? (0.34 - f) / 0.14 : 0;
          if (edge > 0) { var fi = (((f * 900) | 0) + shift & 255) * 3, fr = FILM[fi], fg = FILM[fi + 1], fb = FILM[fi + 2];
            if (tr > 0.02) { fr += (tc[0] - fr) * tr; fg += (tc[1] - fg) * tr; fb += (tc[2] - fb) * tr; }
            var e2 = Math.min(1, edge) * 0.7; r += (fr - r) * e2; g += (fg - g) * e2; b += (fb - b) * e2; }
          d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = f < 0.2 ? ((f - 0.16) / 0.04 * 255) | 0 : 255;
        }
        cx.putImageData(img, 0, 0); tint *= Math.pow(0.97, k);
      }
    };
  });

  /* ---------- Atelier: a tailor's atelier. Grey chalk-stripe flannel, a fold of oxblood silk lining at the corner with
     a hand-stitched seam and a slow sheen, and a tailor's tape measure along the bottom that unrolls toward today's goal.
     A logged call is marked with a stroke of tailor's chalk. ---------- */
  D.register("atelier", function (root, E) {
    root.appendChild(E.el("div", "dse-at-cloth"));
    var lining = E.el("div", "dse-at-lining"); root.appendChild(lining); lining.appendChild(E.el("i", "dse-at-stitch"));
    var tape = E.el("div", "dse-at-tape"); root.appendChild(tape);
    var roll = E.el("div", "dse-at-roll"); tape.appendChild(roll);
    var marks = E.el("div", "dse-at-marks"); roll.appendChild(marks);
    tape.appendChild(E.el("i", "dse-at-tab"));
    function numbers() { marks.innerHTML = ""; var W = innerWidth, step = W > 760 ? 96 : 64; for (var x = step, n = 1; x < W * 1.2; x += step, n++) { var s = document.createElement("span"); s.textContent = n; s.style.left = x + "px"; marks.appendChild(s); } }
    var gl = -1;
    function vars() { var g = Math.min(1, E.goal()); if (Math.abs(g - gl) < 0.002) return; gl = g; tape.style.setProperty("--at-g", g.toFixed(3)); }
    numbers(); vars();
    return {
      resize: numbers,
      vars: vars,
      pulse: function (k, col) {
        var W = innerWidth, H = innerHeight, y = H * E.rnd(0.25, 0.75), x = W * E.rnd(0.05, 0.25), len = W * E.rnd(0.35, 0.6);
        var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
        svg.setAttribute("class", "dse-at-chalk"); svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.style.cssText = "inset:0;width:100%;height:100%";
        p.setAttribute("d", "M" + x.toFixed(0) + " " + y.toFixed(0) + " q" + (len / 2).toFixed(0) + " " + E.rnd(-30, 30).toFixed(0) + " " + len.toFixed(0) + " " + E.rnd(-14, 14).toFixed(0));
        p.style.setProperty("--fc", col); p.style.setProperty("--len", Math.ceil(len * 1.1)); svg.appendChild(p); root.appendChild(svg);
        setTimeout(function () { svg.remove(); }, 3200); vars();
      }
    };
  });
})();
