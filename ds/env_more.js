  /* ===== Design System 3: shared scene engines for the Places, Sports, Seasons and Styles collections =====
     Each engine serves several themes; a theme tunes it with its own settings (THEMES[].eo, here E.opt) and dresses it
     with its own stylesheet (ds/themes/<id>.css). Same rules as the scenes above: heat brightens or quickens, the goal
     fills, a logged call pulses in the outcome's color, and everything stops with Motion off, Reduce Motion or idle. */
  function dsRgb(hex, fb) { var m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim()); if (!m) return fb || "255,255,255"; var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(","); }
  function dsPick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function dsCallPoint() { var b = document.querySelector("#mainArea .call-btn"), r = b && b.getClientRects().length ? b.getBoundingClientRect() : null; return r ? [r.left + r.width / 2, r.top + r.height / 2] : [innerWidth / 2, innerHeight * 0.62]; }
  function dsDecor(root, E, list) { (list || []).forEach(function (n) { var d = E.el("div", "dse-dc dse-dc-" + n); for (var i = 0; i < 3; i++) d.appendChild(E.el("i")); root.appendChild(d); }); }
  function dsOn(el) { el.classList.remove("on"); void el.offsetWidth; el.classList.add("on"); }

  /* ---------- drift: weather and things in the air. snow, rain, petals, leaves, hearts, confetti, bubbles, bats,
     fireflies, shapes. More of them as calling heats up; a logged call throws a handful in the outcome's color
     (or, with flash, lights the sky). ---------- */
  DSENV.register("drift", function (root, E) {
    var o = E.opt || {}, shape = o.shape || "snow", cols = (o.colors || ["#FFFFFF"]).map(function (c) { return dsRgb(c); });
    dsDecor(root, E, o.decor);
    var flash = E.el("div", "dse-flash"); root.appendChild(flash);
    var C = E.canvas(root), P = [], acc = 0;
    var dir = o.dir || "down", sp = o.speed || [0.6, 1.4], sz = o.size || [1, 3];
    function make(col, at) {
      var W = innerWidth, H = innerHeight, s = E.rnd(sz[0], sz[1]), v = E.rnd(sp[0], sp[1]), p = { s: s, c: col || dsPick(cols), a: Math.random() * 6.28, va: E.rnd(-0.04, 0.04) * (o.spin || 1), ph: Math.random() * 6.28, life: 1 };
      if (at) { p.x = at[0]; p.y = at[1]; var an = Math.random() * 6.28, f = E.rnd(1.5, 5); p.vx = Math.cos(an) * f; p.vy = Math.sin(an) * f - 2; p.burst = 1; return p; }
      if (dir === "up") { p.x = Math.random() * W; p.y = H + 10; p.vx = 0; p.vy = -v; }
      else if (dir === "right") { p.x = -20; p.y = Math.random() * H; p.vx = v * 6; p.vy = 0; }
      else if (dir === "float") { p.x = Math.random() * W; p.y = Math.random() * H; p.vx = E.rnd(-0.2, 0.2); p.vy = E.rnd(-0.15, 0.15); p.life = 0.001; p.grow = 1; }
      else { p.x = Math.random() * (W + 200) - 100; p.y = -10; p.vx = (o.wind || 0) * v; p.vy = v; }
      return p;
    }
    function seed() { var n = target(0.2); P = []; for (var i = 0; i < n; i++) { var p = make(); if (dir !== "float") { p.y = Math.random() * innerHeight; if (dir === "right") p.x = Math.random() * innerWidth; } else p.life = Math.random(); P.push(p); } }
    function target(h) { return Math.round((o.n || 40) * Math.min(2.2, innerWidth * innerHeight / 900000 + 0.35) * (0.6 + h * (o.heatGain || 0.8))); }
    function draw1(c, p) {
      var r = p.s, a = p.burst ? p.life : (dir === "float" ? Math.sin(Math.min(1, p.life) * Math.PI) : 1) * (o.alpha || 0.9);
      if (a <= 0.01) return;
      c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.globalAlpha = Math.max(0, Math.min(1, a));
      var col = "rgb(" + p.c + ")";
      switch (shape) {
        case "snow": { var g = c.createRadialGradient(0, 0, 0, 0, 0, r * 1.6); g.addColorStop(0, "rgba(" + p.c + ",1)"); g.addColorStop(1, "rgba(" + p.c + ",0)"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 1.6, 0, 6.283); c.fill(); break; }
        case "streak": c.rotate(-p.a + Math.atan2(p.vy, p.vx || 0.0001)); c.strokeStyle = "rgba(" + p.c + ",.55)"; c.lineWidth = Math.max(1, r * 0.5); c.beginPath(); c.moveTo(-r * 9, 0); c.lineTo(0, 0); c.stroke(); break;
        case "petal": c.scale(1, 0.55 + 0.45 * Math.cos(p.ph)); c.fillStyle = col; c.beginPath(); c.moveTo(0, -r); c.bezierCurveTo(r, -r, r, r * 0.6, 0, r); c.bezierCurveTo(-r, r * 0.6, -r, -r, 0, -r); c.fill(); break;
        case "leaf": c.scale(1, 0.6 + 0.4 * Math.cos(p.ph)); c.fillStyle = col; c.beginPath(); c.moveTo(0, -r * 1.4); c.quadraticCurveTo(r, 0, 0, r * 1.4); c.quadraticCurveTo(-r, 0, 0, -r * 1.4); c.fill(); c.strokeStyle = "rgba(0,0,0,.25)"; c.lineWidth = 0.8; c.beginPath(); c.moveTo(0, -r * 1.2); c.lineTo(0, r * 1.2); c.stroke(); break;
        case "heart": c.fillStyle = col; c.beginPath(); c.moveTo(0, r * 0.9); c.bezierCurveTo(-r * 1.4, -r * 0.1, -r * 0.6, -r * 1.2, 0, -r * 0.45); c.bezierCurveTo(r * 0.6, -r * 1.2, r * 1.4, -r * 0.1, 0, r * 0.9); c.fill(); break;
        case "confetti": c.scale(1, Math.cos(p.ph)); c.fillStyle = col; c.fillRect(-r, -r * 0.45, r * 2, r * 0.9); break;
        case "bubble": c.strokeStyle = "rgba(" + p.c + ",.55)"; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, r, 0, 6.283); c.stroke(); c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.arc(-r * 0.35, -r * 0.35, r * 0.22, 0, 6.283); c.fill(); break;
        case "bat": { var f = Math.sin(p.ph * 3) * 0.6; c.rotate(-p.a); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-r * 1.2, -r * (0.9 + f), -r * 2.4, -r * f * 0.6); c.quadraticCurveTo(-r * 1.4, r * 0.2, -r * 1, r * 0.5); c.quadraticCurveTo(-r * 0.4, r * 0.2, 0, r * 0.6);
          c.quadraticCurveTo(r * 0.4, r * 0.2, r * 1, r * 0.5); c.quadraticCurveTo(r * 1.4, r * 0.2, r * 2.4, -r * f * 0.6); c.quadraticCurveTo(r * 1.2, -r * (0.9 + f), 0, 0); c.fill(); break; }
        case "mote": { var tw = 0.5 + 0.5 * Math.sin(p.ph * 2); var g2 = c.createRadialGradient(0, 0, 0, 0, 0, r * 4); g2.addColorStop(0, "rgba(" + p.c + "," + (0.9 * tw).toFixed(2) + ")"); g2.addColorStop(0.25, "rgba(" + p.c + "," + (0.35 * tw).toFixed(2) + ")"); g2.addColorStop(1, "rgba(" + p.c + ",0)"); c.fillStyle = g2; c.beginPath(); c.arc(0, 0, r * 4, 0, 6.283); c.fill(); break; }
        case "geo": { c.strokeStyle = col; c.lineWidth = 1.6; var k = Math.floor(p.ph * 10) % 3; c.beginPath();
          if (k === 0) { c.moveTo(0, -r); c.lineTo(r * 0.87, r * 0.5); c.lineTo(-r * 0.87, r * 0.5); c.closePath(); } else if (k === 1) c.rect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4); else c.arc(0, 0, r * 0.8, 0, 6.283); c.stroke(); break; }
        default: c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, 0, 6.283); c.fill();
      }
      c.restore();
    }
    seed();
    return {
      fps: o.fps || 30,
      resize: function () { C.size(); seed(); },
      vars: function (h) { root.style.setProperty("--dr-h", h.toFixed(2)); },
      pulse: function (k, col) {
        if (o.flash) { flash.style.setProperty("--fc", col); dsOn(flash); }
        var at = dsCallPoint(), c = dsRgb(col); for (var i = 0; i < (o.burst || 26); i++) P.push(make(c, at));
      },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, k = (dt || 16) / 16, h = E.heat(), want = target(h);
        c.clearRect(0, 0, W, H);
        acc += k * (dir === "float" ? 0.4 : 0.25) * (want / 40 + 0.2);
        var live = 0; for (var q = 0; q < P.length; q++) if (!P[q].burst) live++;
        while (acc > 1) { acc--; if (live < want) { P.push(make()); live++; } }
        for (var i = P.length - 1; i >= 0; i--) {
          var p = P[i];
          p.ph += 0.03 * k; p.a += p.va * k;
          if (p.burst) { p.vy += 0.12 * k; p.vx *= 0.985; p.life -= 0.012 * k; }
          else if (dir === "float") { p.life += 0.003 * k; }
          else if (o.sway) p.x += Math.sin(p.ph) * o.sway * k;
          p.x += p.vx * k; p.y += p.vy * k;
          if ((p.burst && p.life <= 0) || p.y > H + 40 || p.y < -60 || p.x > W + 160 || p.x < -200 || (dir === "float" && p.life >= 1)) { P.splice(i, 1); continue; }
          draw1(c, p);
        }
      }
    };
  });

  /* ---------- bokeh: a city at night through a long lens. Out-of-focus lights in three depths drift and breathe;
     optional rain on the glass. More lights come up as calling heats up. ---------- */
  DSENV.register("bokeh", function (root, E) {
    var o = E.opt || {}, cols = (o.colors || ["#FFC46B", "#FF6B8A", "#6BD1FF"]).map(function (c) { return dsRgb(c); });
    dsDecor(root, E, o.decor);
    var C = E.canvas(root, 0.6), R = o.rain ? E.canvas(root) : null, L = [], drops = [];
    function seed() { var W = innerWidth, H = innerHeight, n = Math.round(Math.min(70, 18 + W * H / 26000)); L = [];
      for (var i = 0; i < n; i++) { var z = Math.random(); L.push({ x: Math.random() * W, y: H * (0.15 + Math.random() * 0.8), r: 10 + z * 46, z: z, c: dsPick(cols), ph: Math.random() * 6.28, on: Math.random() }); }
      drops = []; if (R) for (var j = 0; j < Math.round(W * H / 9000); j++) drops.push({ x: Math.random() * W, y: Math.random() * H, l: E.rnd(8, 22), s: E.rnd(5, 11) }); }
    seed();
    var boost = 0, bc = cols[0];
    return {
      fps: 24,
      resize: function () { C.size(); if (R) R.size(); seed(); },
      pulse: function (k, col) { boost = 1; bc = dsRgb(col); },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, k = (dt || 16) / 16, h = E.heat(), t = ts / 1000;
        c.clearRect(0, 0, W, H); c.globalCompositeOperation = "lighter";
        for (var i = 0; i < L.length; i++) { var b = L[i]; if (b.on > 0.35 + (1 - h) * 0.5 && !boost) continue;
          var x = b.x + Math.sin(t * 0.05 + b.ph) * 30 * (1 - b.z), y = b.y + Math.cos(t * 0.04 + b.ph) * 12, a = (0.10 + 0.08 * Math.sin(t * 0.6 + b.ph)) * (0.5 + b.z * 0.7) + boost * 0.12;
          var col = boost > 0.05 && i % 3 === 0 ? bc : b.c, g = c.createRadialGradient(x, y, b.r * 0.55, x, y, b.r);
          g.addColorStop(0, "rgba(" + col + "," + a.toFixed(3) + ")"); g.addColorStop(0.85, "rgba(" + col + "," + (a * 1.25).toFixed(3) + ")"); g.addColorStop(1, "rgba(" + col + ",0)");
          c.fillStyle = g; c.beginPath(); c.arc(x, y, b.r, 0, 6.283); c.fill(); }
        c.globalCompositeOperation = "source-over"; boost *= Math.pow(0.96, k);
        if (R) { var rc = R.x; rc.clearRect(0, 0, W, H); rc.strokeStyle = "rgba(200,220,255,.22)"; rc.lineWidth = 1;
          rc.beginPath(); for (var j = 0; j < drops.length; j++) { var d = drops[j]; d.y += d.s * k; d.x -= d.s * 0.18 * k; if (d.y > H) { d.y = -d.l; d.x = Math.random() * (W + 80); } rc.moveTo(d.x, d.y); rc.lineTo(d.x + d.l * 0.18, d.y - d.l); } rc.stroke(); }
      }
    };
  });

  /* ---------- waves: open water. Five swells roll at different speeds with foam on their crests and glints on the
     surface; the sea rises with calling heat, and a logged call sends a swell through it. ---------- */
  DSENV.register("waves", function (root, E) {
    var o = E.opt || {}, cols = o.colors || ["#06313F", "#0B5266", "#127A8C", "#2AB3BF", "#9FF0EC"], foam = dsRgb(o.foam || "#FFFFFF");
    dsDecor(root, E, o.decor);
    var C = E.canvas(root), swell = 0, sc = foam, top = o.top || 0.52;
    return {
      fps: 24,
      resize: function () { C.size(); },
      pulse: function (k, col) { swell = 1; sc = dsRgb(col, foam); },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, t = ts / 1000, h = E.heat(), k = (dt || 16) / 16, amp0 = 1 + h * 0.8 + swell * 1.2;
        c.clearRect(0, 0, W, H);
        for (var L = 0; L < 5; L++) {
          var base = H * (top + L * (1 - top) / 5.2), amp = (6 + L * 5) * amp0, len = 0.004 + (4 - L) * 0.0015, spd = 0.35 + L * 0.18, y0;
          c.beginPath(); c.moveTo(0, H);
          for (var x = 0; x <= W + 16; x += 16) { var y = base + Math.sin(x * len + t * spd + L * 1.3) * amp + Math.sin(x * len * 2.3 - t * spd * 0.7 + L) * amp * 0.35; if (x === 0) { c.lineTo(0, y); y0 = y; } else c.lineTo(x, y); }
          c.lineTo(W, H); c.closePath();
          var g = c.createLinearGradient(0, base - amp, 0, H); g.addColorStop(0, cols[Math.min(cols.length - 1, L + 1)]); g.addColorStop(1, cols[0]); c.fillStyle = g; c.fill();
          c.beginPath(); for (var x2 = 0; x2 <= W + 16; x2 += 16) { var y2 = base + Math.sin(x2 * len + t * spd + L * 1.3) * amp + Math.sin(x2 * len * 2.3 - t * spd * 0.7 + L) * amp * 0.35; if (x2 === 0) c.moveTo(0, y2); else c.lineTo(x2, y2); }
          c.strokeStyle = "rgba(" + (swell > 0.05 ? sc : foam) + "," + (0.10 + L * 0.05 + swell * 0.2).toFixed(2) + ")"; c.lineWidth = 1.5; c.stroke();
          for (var gx = (t * 40 * (L + 1)) % 140; gx < W; gx += 140) { var gy = base + Math.sin(gx * len + t * spd + L * 1.3) * amp - 2; var gl = 0.5 + 0.5 * Math.sin(t * 3 + gx); c.fillStyle = "rgba(" + foam + "," + (gl * 0.35).toFixed(2) + ")"; c.fillRect(gx, gy, 6 + L * 2, 1.4); }
        }
        swell *= Math.pow(0.97, k);
      }
    };
  });

  /* ---------- aurora: the northern lights. Three curtains of light ripple over a snowfield under the stars; they burn
     brighter with calling heat; a logged call ripples a curtain in the outcome's color. ---------- */
  DSENV.register("aurora", function (root, E) {
    var o = E.opt || {}, cols = (o.colors || ["#3DFFB0", "#43C6FF", "#B06BFF"]).map(function (c) { return dsRgb(c); });
    dsDecor(root, E, o.decor);
    var C = E.canvas(root, 0.5), boost = 0, bc = cols[0];
    return {
      fps: 24,
      resize: function () { C.size(); },
      pulse: function (k, col) { boost = 1; bc = dsRgb(col); },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, t = ts / 1000, h = E.heat(), k = (dt || 16) / 16;
        c.clearRect(0, 0, W, H); c.globalCompositeOperation = "lighter";
        for (var L = 0; L < 3; L++) {
          var col = L === 0 && boost > 0.05 ? bc : cols[L % cols.length], baseY = H * (0.22 + L * 0.1), step = 6;
          for (var x = -10; x < W + 10; x += step) {
            var y = baseY + Math.sin(x * 0.004 + t * (0.25 + L * 0.07) + L * 2) * 46 + Math.sin(x * 0.011 - t * 0.33 + L) * 18;
            var hgt = (90 + 70 * Math.sin(x * 0.006 + t * 0.4 + L * 1.7)) * (0.8 + h * 0.6 + boost * 0.5);
            var a = (0.05 + 0.05 * Math.sin(x * 0.02 + t * 1.1 + L * 3)) * (0.8 + h * 0.7 + boost);
            var g = c.createLinearGradient(0, y - hgt, 0, y + 12); g.addColorStop(0, "rgba(" + col + ",0)"); g.addColorStop(0.75, "rgba(" + col + "," + a.toFixed(3) + ")"); g.addColorStop(1, "rgba(" + col + ",0)");
            c.fillStyle = g; c.fillRect(x, y - hgt, step + 1, hgt + 12);
          }
        }
        c.globalCompositeOperation = "source-over"; boost *= Math.pow(0.97, k);
      }
    };
  });

  /* ---------- fireworks: a night of celebration. Rockets go up more often as calling heats up and break into showers
     of sparks; a logged call sends one up from the Call button in the outcome's color. ---------- */
  DSENV.register("fireworks", function (root, E) {
    var o = E.opt || {}, cols = (o.colors || ["#FFD166", "#EF476F", "#4CC9F0", "#FFFFFF"]).map(function (c) { return dsRgb(c); });
    dsDecor(root, E, o.decor);
    var C = E.canvas(root), R = [], S = [], acc = 0;
    function rocket(col, from) { var W = innerWidth, H = innerHeight, x = from ? from[0] : W * E.rnd(0.12, 0.88); R.push({ x: x, y: from ? from[1] : H + 8, vx: E.rnd(-0.6, 0.6), vy: -E.rnd(7, 10) * Math.min(1.2, H / 800 + 0.4), ty: H * E.rnd(0.12, 0.4), c: col || dsPick(cols) }); }
    function boom(r) { var n = 46 + Math.floor(Math.random() * 30), sh = Math.random() < 0.3; for (var i = 0; i < n; i++) { var a = i / n * 6.283, f = E.rnd(1.8, 4.2) * (sh ? 1 : E.rnd(0.6, 1)); S.push({ x: r.x, y: r.y, vx: Math.cos(a) * f, vy: Math.sin(a) * f, l: 1, c: Math.random() < 0.2 ? "255,255,255" : r.c, d: E.rnd(0.008, 0.016) }); } }
    return {
      fps: 30,
      resize: function () { C.size(); },
      pulse: function (k, col) { rocket(dsRgb(col), dsCallPoint()); },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, k = (dt || 16) / 16, h = E.heat();
        c.globalCompositeOperation = "destination-out"; c.fillStyle = "rgba(0,0,0,.28)"; c.fillRect(0, 0, W, H); c.globalCompositeOperation = "lighter";
        acc += (0.006 + h * 0.03) * k * (o.rate || 1); while (acc > 1) { acc--; if (R.length < 6) rocket(); }
        for (var i = R.length - 1; i >= 0; i--) { var r = R[i]; r.x += r.vx * k; r.y += r.vy * k; r.vy += 0.09 * k;
          c.fillStyle = "rgba(" + r.c + ",.9)"; c.fillRect(r.x - 1, r.y - 1, 2, 4);
          if (r.y <= r.ty || r.vy >= -0.5) { boom(r); R.splice(i, 1); } }
        for (var j = S.length - 1; j >= 0; j--) { var s = S[j]; s.vx *= 0.985; s.vy = s.vy * 0.985 + 0.045 * k; s.x += s.vx * k; s.y += s.vy * k; s.l -= s.d * k;
          if (s.l <= 0) { S.splice(j, 1); continue; } c.fillStyle = "rgba(" + s.c + "," + Math.min(1, s.l * 1.2).toFixed(2) + ")"; c.fillRect(s.x - 1, s.y - 1, 2.2, 2.2); }
        c.globalCompositeOperation = "source-over";
      }
    };
  });

  /* ---------- grid: retro future. A neon grid runs toward you under a striped sun, faster as calling heats up;
     a logged call lights the grid in the outcome's color. ---------- */
  DSENV.register("grid", function (root, E) {
    var o = E.opt || {}, line = dsRgb(o.line || "#FF3DD8");
    dsDecor(root, E, o.decor || ["sun", "ridge"]);
    var C = E.canvas(root), off = 0, flash = 0, fc = line;
    return {
      fps: 30,
      resize: function () { C.size(); },
      pulse: function (k, col) { flash = 1; fc = dsRgb(col, line); },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, k = (dt || 16) / 16, h = E.heat(), hz = H * (o.horizon || 0.6), col = flash > 0.05 ? fc : line;
        c.clearRect(0, 0, W, H); off = (off + (0.004 + h * 0.012) * k) % 1;
        c.strokeStyle = "rgba(" + col + "," + (0.55 + flash * 0.4).toFixed(2) + ")"; c.lineWidth = 1.3; c.shadowColor = "rgba(" + col + ",.9)"; c.shadowBlur = 6;
        c.beginPath();
        for (var i = 0; i < 18; i++) { var z = (i + off) / 18, y = hz + (H - hz) * z * z; c.moveTo(0, y); c.lineTo(W, y); }
        for (var j = -14; j <= 14; j++) { c.moveTo(W / 2 + j * 18, hz); c.lineTo(W / 2 + j * W * 0.16, H); }
        c.stroke(); c.shadowBlur = 0;
        var g = c.createLinearGradient(0, hz, 0, hz + (H - hz) * 0.35); g.addColorStop(0, "rgba(" + dsRgb(o.haze || "#2A0838") + ",1)"); g.addColorStop(1, "rgba(" + dsRgb(o.haze || "#2A0838") + ",0)"); c.fillStyle = g; c.fillRect(0, hz - 1, W, (H - hz) * 0.35);
        flash *= Math.pow(0.94, k);
      }
    };
  });

  /* ---------- pixels: an arcade cabinet. Pixel stars stream past; a squad of pixel invaders marches across the top,
     faster as calling heats up; a logged call blows one apart in the outcome's color. ---------- */
  DSENV.register("pixels", function (root, E) {
    var o = E.opt || {}, cols = (o.colors || ["#39FF14", "#FF2E97", "#00E5FF", "#FFE600"]).map(function (c) { return dsRgb(c); });
    var C = E.canvas(root), stars = [], bits = [], X = 0, dirx = 1, step = 0, frame = 0;
    var SPR = [["00100000100", "00010001000", "00111111100", "01101110110", "11111111111", "10111111101", "10100000101", "00011011000"],
               ["00100000100", "10010001001", "10111111101", "11101110111", "11111111111", "01111111110", "00100000100", "01000000010"]];
    var alive = [];
    function seed() { var W = innerWidth, H = innerHeight; stars = []; for (var i = 0; i < Math.round(W * H / 7000); i++) stars.push({ x: Math.random() * W, y: Math.random() * H, s: E.rnd(0.4, 2.2), z: Math.random() < 0.15 }); alive = []; for (var j = 0; j < 18; j++) alive.push(1); }
    seed();
    function cell() { return innerWidth < 600 ? 3 : 4; }
    return {
      fps: 30,
      resize: function () { C.size(); seed(); },
      pulse: function (k, col) { var i = alive.indexOf(1); var live = []; alive.forEach(function (a, n) { if (a) live.push(n); }); if (!live.length) { alive = alive.map(function () { return 1; }); return; }
        var n = dsPick(live); alive[n] = 0; var p = pos(n), c = dsRgb(col); for (var b = 0; b < 30; b++) bits.push({ x: p[0] + 22, y: p[1] + 16, vx: E.rnd(-3, 3), vy: E.rnd(-3, 2), l: 1, c: c }); },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, k = (dt || 16) / 16, h = E.heat(), u = cell();
        c.clearRect(0, 0, W, H);
        for (var i = 0; i < stars.length; i++) { var s = stars[i]; s.y += s.s * k * (0.6 + h); if (s.y > H) { s.y = 0; s.x = Math.random() * W; } c.fillStyle = s.z ? "rgba(" + cols[2] + ",.8)" : "rgba(255,255,255," + (0.25 + s.s * 0.2).toFixed(2) + ")"; c.fillRect(Math.round(s.x / 2) * 2, Math.round(s.y / 2) * 2, 2, 2); }
        frame += k; if (frame > 26 - h * 16) { frame = 0; step ^= 1; X += dirx * u * 2; var span = 6 * 14 * u; if (X > W - span - 30 || X < 10) { dirx = -dirx; } if (alive.every(function (a) { return !a; })) alive = alive.map(function () { return 1; }); }
        for (var n = 0; n < 18; n++) { if (!alive[n]) continue; var p = pos(n), spr = SPR[step], col = cols[(Math.floor(n / 6)) % cols.length];
          c.fillStyle = "rgba(" + col + ",.55)"; for (var yy = 0; yy < 8; yy++) for (var xx = 0; xx < 11; xx++) if (spr[yy][xx] === "1") c.fillRect(p[0] + xx * u, p[1] + yy * u, u, u); }
        for (var b = bits.length - 1; b >= 0; b--) { var q = bits[b]; q.x += q.vx * k; q.y += q.vy * k; q.vy += 0.08 * k; q.l -= 0.02 * k; if (q.l <= 0) { bits.splice(b, 1); continue; } c.fillStyle = "rgba(" + q.c + "," + q.l.toFixed(2) + ")"; c.fillRect(Math.round(q.x), Math.round(q.y), u, u); }
      }
    };
    function pos(n) { var u = cell(), hd = document.querySelector('header.top'), top = hd ? hd.getBoundingClientRect().bottom + 16 : 140; return [X + (n % 6) * 14 * u + 20, top + Math.floor(n / 6) * 11 * u]; }
  });

  /* ---------- code: a terminal at night. Columns of characters rain down the screen, thicker as calling heats up;
     a logged call floods a column in the outcome's color. ---------- */
  DSENV.register("code", function (root, E) {
    var o = E.opt || {}, base = dsRgb(o.color || "#33FF8C"), CH = "0123456789ABCDEF$#%&*+=<>/\\|{}[]";
    var C = E.canvas(root), cols = [], fs = 15;
    function seed() { fs = innerWidth < 600 ? 13 : 15; var n = Math.ceil(innerWidth / fs); cols = []; for (var i = 0; i < n; i++) cols.push({ y: Math.random() * innerHeight, s: E.rnd(0.6, 1.8), on: Math.random(), c: null, ch: [] }); }
    seed();
    return {
      fps: 20,
      resize: function () { C.size(); seed(); },
      pulse: function (k, col) { for (var i = 0; i < 6; i++) { var cl = dsPick(cols); cl.c = dsRgb(col); cl.y = 0; cl.on = 0; cl.s = 2.4; } },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, k = (dt || 16) / 16, h = E.heat();
        c.globalCompositeOperation = "destination-out"; c.fillStyle = "rgba(0,0,0,.14)"; c.fillRect(0, 0, W, H); c.globalCompositeOperation = "source-over";
        c.font = "600 " + fs + "px ui-monospace, Menlo, Consolas, monospace"; c.textBaseline = "top";
        for (var i = 0; i < cols.length; i++) { var cl = cols[i]; if (cl.on > 0.25 + h * 0.6 && !cl.c) continue;
          cl.y += cl.s * fs * 0.35 * k; var ch = CH[Math.floor(Math.random() * CH.length)], col = cl.c || base;
          c.fillStyle = "rgba(" + col + ",.85)"; c.fillText(ch, i * fs, cl.y);
          c.fillStyle = "rgba(220,255,235,.9)"; c.fillText(CH[Math.floor(Math.random() * CH.length)], i * fs, cl.y + fs);
          if (cl.y > H + fs) { cl.y = -fs * E.rnd(0, 20); cl.c = null; cl.s = E.rnd(0.6, 1.8); cl.on = Math.random(); } }
      }
    };
  });

  /* ---------- noir: a detective's office after dark. Light through venetian blinds lies across the wall and slowly
     shifts; smoke curls; film grain flickers. A logged call goes off like a flashbulb. ---------- */
  DSENV.register("noir", function (root, E) {
    root.appendChild(E.el("div", "dse-nr-blinds"));
    root.appendChild(E.el("div", "dse-nr-smoke"));
    var C = E.canvas(root, 0.35); C.c.classList.add("dse-nr-grain");
    var flash = E.el("div", "dse-flash"); root.appendChild(flash);
    return {
      fps: 12,
      resize: function () { C.size(); },
      pulse: function (k, col) { flash.style.setProperty("--fc", "#FFFFFF"); dsOn(flash); },
      draw: function () {
        var c = C.x, W = innerWidth, H = innerHeight, n = Math.round(W * H / 900);
        c.clearRect(0, 0, W, H);
        for (var i = 0; i < n; i++) { var v = Math.random(); c.fillStyle = v < 0.5 ? "rgba(0,0,0,.18)" : "rgba(255,255,255,.12)"; c.fillRect(Math.random() * W, Math.random() * H, 1.6, 1.6); }
      }
    };
  });

  /* ---------- marble: black marble veined in gold. The stone is drawn once; a slow light passes over it, and a logged
     call sends a gleam across in the outcome's color. ---------- */
  DSENV.register("marble", function (root, E) {
    var o = E.opt || {}, vein = dsRgb(o.vein || "#D8B46A"), vein2 = dsRgb(o.vein2 || "#B9BCC4");
    var cv = E.el("canvas", "dse-mb-stone"); root.appendChild(cv);
    var sheen = E.el("div", "dse-mb-sheen"); root.appendChild(sheen);
    var gleam = E.el("div", "dse-mb-gleam"); root.appendChild(gleam);
    function paint() {
      var W = innerWidth, H = innerHeight, c = cv.getContext("2d"), R = dsSeeded(17); cv.width = W; cv.height = H; c.clearRect(0, 0, W, H);
      for (var b = 0; b < 10; b++) { var x = R() * W, y = R() * H, r = 120 + R() * 380, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(255,255,255,.035)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
      function vein1(col, w, a) { var x = R() * W, y = R() * H, an = R() * 6.283; c.beginPath(); c.moveTo(x, y);
        for (var s = 0; s < 120; s++) { an += (R() - 0.5) * 0.5; x += Math.cos(an) * 14; y += Math.sin(an) * 14; c.lineTo(x, y); if (R() < 0.04) { var bx = x, by = y, ba = an + (R() - 0.5) * 1.6; c.moveTo(bx, by); for (var q = 0; q < 14; q++) { ba += (R() - 0.5) * 0.6; bx += Math.cos(ba) * 10; by += Math.sin(ba) * 10; c.lineTo(bx, by); } c.moveTo(x, y); } }
        c.strokeStyle = "rgba(" + col + "," + a + ")"; c.lineWidth = w; c.stroke(); }
      for (var i = 0; i < 9; i++) vein1(vein2, 0.8 + R() * 1.4, 0.10 + R() * 0.1);
      for (var j = 0; j < 6; j++) { vein1(vein, 1 + R() * 1.6, 0.35 + R() * 0.3); }
    }
    paint();
    return {
      resize: paint,
      pulse: function (k, col) { gleam.style.setProperty("--fc", col); dsOn(gleam); }
    };
  });

  /* ---------- paper: a sheet of good paper. Fibres and flecks are drawn once; nothing moves until a call is logged,
     which blooms like a drop of ink in the outcome's color. ---------- */
  DSENV.register("paper", function (root, E) {
    var o = E.opt || {};
    var cv = E.el("canvas", "dse-pp-fibre"); root.appendChild(cv);
    function paint() {
      var W = innerWidth, H = innerHeight, c = cv.getContext("2d"), R = dsSeeded(29); cv.width = W; cv.height = H; c.clearRect(0, 0, W, H);
      for (var i = 0; i < W * H / 260; i++) { c.fillStyle = R() < 0.5 ? "rgba(90,80,60,.05)" : "rgba(255,255,255,.5)"; var x = R() * W, y = R() * H, a = R() * 6.283, l = 2 + R() * 9; c.save(); c.translate(x, y); c.rotate(a); c.fillRect(0, 0, l, 0.6); c.restore(); }
      for (var j = 0; j < W * H / 9000; j++) { c.fillStyle = "rgba(60,50,40," + (0.08 + R() * 0.12).toFixed(2) + ")"; c.beginPath(); c.arc(R() * W, R() * H, 0.4 + R() * 1, 0, 6.283); c.fill(); }
      if (o.rule) { c.strokeStyle = "rgba(" + dsRgb(o.rule) + ",.12)"; c.lineWidth = 1; for (var y2 = 72; y2 < H; y2 += 32) { c.beginPath(); c.moveTo(0, y2 + 0.5); c.lineTo(W, y2 + 0.5); c.stroke(); } }
    }
    paint();
    return {
      resize: paint,
      pulse: function (k, col) { var p = dsCallPoint(), b = E.el("i", "dse-pp-ink"); b.style.cssText = "left:" + (p[0] + E.rnd(-160, 160)) + "px;top:" + (p[1] + E.rnd(-220, 60)) + "px"; b.style.setProperty("--fc", col); root.appendChild(b); setTimeout(function () { b.remove(); }, 4200); }
    };
  });

  /* ---------- halftone: a comic-book page. Halftone dots drift, sunburst rays turn slowly; a logged call lands a
     sound effect in a burst. ---------- */
  DSENV.register("halftone", function (root, E) {
    root.appendChild(E.el("div", "dse-ht-rays"));
    root.appendChild(E.el("div", "dse-ht-dots"));
    var words = ["POW!", "ZAP!", "BAM!", "WOW!", "YES!"];
    return {
      pulse: function (k, col) { var p = dsCallPoint(), b = E.el("div", "dse-ht-burst"); b.textContent = k === "interested" ? "YES!" : dsPick(words);
        b.style.cssText = "left:" + Math.min(innerWidth - 140, Math.max(10, p[0] + E.rnd(-180, 60))) + "px;top:" + Math.max(80, p[1] - E.rnd(140, 260)) + "px"; b.style.setProperty("--fc", col); root.appendChild(b); setTimeout(function () { b.remove(); }, 1600); }
    };
  });

  /* ---------- field: the playing surface, seen from the stands. Markings for the sport are drawn once in perspective;
     the stands glitter at night, lane markings rush past on the track, and a logged call sends the ball (or the car)
     across in the outcome's color. ---------- */
  DSENV.register("field", function (root, E) {
    var o = E.opt || {}, kind = o.kind || "pitch";
    dsDecor(root, E, o.decor);
    var base = E.el("canvas", "dse-fd-surface"); root.appendChild(base);
    var C = E.canvas(root), balls = [], crowd = [], dash = 0;
    var HZ = o.horizon || 0.44;
    function P(x, z) { var W = innerWidth, H = innerHeight, hz = H * HZ, s = 0.32 + 0.68 * z; return [W / 2 + x * W * 0.62 * s, hz + (H - hz) * Math.pow(z, 1.25)]; }
    function line(c, pts) { c.beginPath(); pts.forEach(function (q, i) { var s = P(q[0], q[1]); if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); }); c.stroke(); }
    function arc(c, cx, cz, r, a0, a1) { var pts = []; for (var a = a0; a <= a1 + 0.001; a += (a1 - a0) / 40) pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r * 0.9]); line(c, pts); }
    function paint() {
      var W = innerWidth, H = innerHeight, c = base.getContext("2d"); base.width = W; base.height = H; c.clearRect(0, 0, W, H);
      var surf = o.surface || ["#1F6B32", "#237A39"], lc = o.lines || "rgba(255,255,255,.55)";
      c.beginPath(); var q = [P(-1.6, 0), P(1.6, 0), P(1.6, 1.05), P(-1.6, 1.05)]; c.moveTo(q[0][0], q[0][1]); q.forEach(function (s) { c.lineTo(s[0], s[1]); }); c.closePath();
      var g = c.createLinearGradient(0, H * HZ, 0, H); g.addColorStop(0, surf[0]); g.addColorStop(1, surf[1]); c.fillStyle = g; c.fill();
      c.save(); c.clip();
      if (kind === "pitch" || kind === "gridiron" || kind === "fairway") for (var b = 0; b < 12; b++) { if (b % 2) continue; var a1 = P(-1.6, b / 12), a2 = P(1.6, (b + 1) / 12); c.fillStyle = "rgba(255,255,255,.045)"; c.fillRect(0, a1[1], W, a2[1] - a1[1]); }
      if (kind === "hardwood") { c.strokeStyle = "rgba(60,30,10,.18)"; c.lineWidth = 1; for (var pl = -1.6; pl <= 1.6; pl += 0.06) line(c, [[pl, 0], [pl, 1.05]]); }
      if (kind === "rink") { c.strokeStyle = "rgba(120,160,190,.12)"; for (var s2 = 0; s2 < 60; s2++) { var x0 = Math.random() * 3 - 1.5, z0 = Math.random(); c.lineWidth = 0.8; line(c, [[x0, z0], [x0 + Math.random() * 0.3, z0 + Math.random() * 0.05]]); } }
      if (kind === "clay") { for (var d = 0; d < W * H / 400; d++) { c.fillStyle = Math.random() < 0.5 ? "rgba(120,40,10,.06)" : "rgba(255,220,180,.06)"; c.fillRect(Math.random() * W, H * HZ + Math.random() * H * (1 - HZ), 2, 2); } }
      c.restore();
      c.strokeStyle = lc; c.lineWidth = 2;
      if (kind === "pitch") { line(c, [[-1, 0.02], [1, 0.02], [1, 1], [-1, 1], [-1, 0.02]]); line(c, [[-1, 0.5], [1, 0.5]]); arc(c, 0, 0.5, 0.22, 0, 6.283); line(c, [[-0.45, 0.02], [-0.45, 0.17], [0.45, 0.17], [0.45, 0.02]]); line(c, [[-0.45, 1], [-0.45, 0.85], [0.45, 0.85], [0.45, 1]]); }
      if (kind === "gridiron") { line(c, [[-0.9, 0.02], [0.9, 0.02], [0.9, 1], [-0.9, 1], [-0.9, 0.02]]); for (var yd = 1; yd < 10; yd++) line(c, [[-0.9, yd / 10], [0.9, yd / 10]]); c.fillStyle = lc; }
      if (kind === "hardwood") { c.strokeStyle = o.lines || "rgba(30,20,10,.6)"; line(c, [[-1, 0.02], [1, 0.02], [1, 1], [-1, 1], [-1, 0.02]]); line(c, [[-1, 0.5], [1, 0.5]]); arc(c, 0, 0.5, 0.18, 0, 6.283); arc(c, 0, 0.02, 0.5, 0, Math.PI); line(c, [[-0.2, 0.02], [-0.2, 0.3], [0.2, 0.3], [0.2, 0.02]]); line(c, [[-0.2, 1], [-0.2, 0.72], [0.2, 0.72], [0.2, 1]]); }
      if (kind === "rink") { c.strokeStyle = "rgba(200,30,40,.55)"; line(c, [[-1, 0.5], [1, 0.5]]); c.strokeStyle = "rgba(30,80,200,.5)"; line(c, [[-1, 0.33], [1, 0.33]]); line(c, [[-1, 0.67], [1, 0.67]]); c.strokeStyle = "rgba(200,30,40,.45)"; arc(c, 0, 0.5, 0.18, 0, 6.283); arc(c, -0.55, 0.18, 0.13, 0, 6.283); arc(c, 0.55, 0.18, 0.13, 0, 6.283); arc(c, -0.55, 0.82, 0.13, 0, 6.283); arc(c, 0.55, 0.82, 0.13, 0, 6.283); }
      if (kind === "clay") { line(c, [[-0.75, 0.05], [0.75, 0.05], [0.75, 1], [-0.75, 1], [-0.75, 0.05]]); line(c, [[-0.58, 0.05], [-0.58, 1]]); line(c, [[0.58, 0.05], [0.58, 1]]); line(c, [[-0.58, 0.3], [0.58, 0.3]]); line(c, [[-0.58, 0.75], [0.58, 0.75]]); line(c, [[0, 0.3], [0, 0.75]]); c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = 3; line(c, [[-0.85, 0.52], [0.85, 0.52]]); }
      if (kind === "fairway") { var gp = P(0.35, 0.22); c.fillStyle = "rgba(160,230,140,.35)"; c.beginPath(); c.ellipse(gp[0], gp[1], W * 0.09, H * 0.025, 0, 0, 6.283); c.fill(); c.strokeStyle = "#F4F1E6"; c.lineWidth = 2; c.beginPath(); c.moveTo(gp[0], gp[1]); c.lineTo(gp[0], gp[1] - H * 0.09); c.stroke(); c.fillStyle = o.flag || "#E8433A"; c.beginPath(); c.moveTo(gp[0], gp[1] - H * 0.09); c.lineTo(gp[0] + 22, gp[1] - H * 0.08); c.lineTo(gp[0], gp[1] - H * 0.07); c.fill(); }
      if (kind === "track") { c.strokeStyle = "rgba(255,255,255,.75)"; for (var ln = -1; ln <= 1.001; ln += 0.5) line(c, [[ln, 0], [ln, 1.05]]); var cz = 0.12; for (var cx = -1; cx < 1; cx += 0.1) { var p1 = P(cx, cz), p2 = P(cx + 0.1, cz + 0.035); c.fillStyle = Math.round((cx + 1) * 10) % 2 ? "#111" : "#F2F2F2"; c.fillRect(p1[0], p1[1], p2[0] - p1[0], p2[1] - p1[1]); } }
      crowd = []; if (o.night) for (var i = 0; i < Math.round(W / 4); i++) crowd.push({ x: Math.random() * W, y: H * (HZ - 0.02 - Math.random() * 0.18), f: 0 });
    }
    paint();
    return {
      fps: 24,
      resize: function () { C.size(); paint(); },
      pulse: function (k, col) { var p = dsCallPoint(); balls.push({ t: 0, x0: p[0], y0: p[1], x1: innerWidth * E.rnd(0.15, 0.85), y1: innerHeight * (HZ + 0.06), c: dsRgb(col) }); crowd.forEach(function (q) { if (Math.random() < 0.25) q.f = 1; }); },
      draw: function (ts, dt) {
        var c = C.x, W = innerWidth, H = innerHeight, k = (dt || 16) / 16, h = E.heat();
        c.clearRect(0, 0, W, H);
        for (var i = 0; i < crowd.length; i++) { var q = crowd[i]; if (q.f < 0.02 && Math.random() < 0.0015 * (1 + h * 6) * k) q.f = 1; if (q.f > 0.02) { c.fillStyle = "rgba(255,255,255," + q.f.toFixed(2) + ")"; c.beginPath(); c.arc(q.x, q.y, 1.5 + q.f * 2.5, 0, 6.283); c.fill(); q.f *= Math.pow(0.85, k); } }
        if (kind === "track") { dash = (dash + (0.01 + h * 0.03) * k) % 0.1; c.strokeStyle = "rgba(255,226,90,.85)"; c.lineWidth = 3;
          for (var z = dash; z < 1.05; z += 0.1) { var a = P(0, z), b = P(0, Math.min(1.05, z + 0.045)); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); } }
        for (var j = balls.length - 1; j >= 0; j--) { var bl = balls[j]; bl.t += 0.018 * k; if (bl.t >= 1) { balls.splice(j, 1); continue; }
          for (var tr = 8; tr >= 0; tr--) { var tt = Math.max(0, bl.t - tr * 0.012), x = bl.x0 + (bl.x1 - bl.x0) * tt, y = bl.y0 + (bl.y1 - bl.y0) * tt - Math.sin(tt * Math.PI) * H * 0.35;
            c.fillStyle = "rgba(" + bl.c + "," + (tr ? 0.4 * (1 - tr / 9) : 1).toFixed(2) + ")"; c.beginPath(); c.arc(x, y, tr ? 3 : 6, 0, 6.283); c.fill(); } }
      }
    };
  });
