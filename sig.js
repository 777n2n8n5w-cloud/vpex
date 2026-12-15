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
})();
