/* WORDPLAY Paint (M5.5): the painted atmosphere behind and in front of the Horizons world.
   Canvas 2D only, no libraries. Static layers are painted once per chapter into offscreen canvases
   (sky, far range, middle ground); the live layer adds only light and motion: drifting clouds, sun rays,
   birds, motes or fireflies, water shimmer, swaying foreground. ~30 fps, paused when hidden or in calm mode.
   Art direction: paper dioramas at a chosen hour. Depth comes from aerial perspective (every layer leans
   toward the horizon haze), rim light on ridges that face the sun, soft mist between layers, and grain. */
(function (WP) {
  "use strict";
  const P = WP.Paint = {};
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  const calm = () => document.body.classList.contains("calm") || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const rnd = s => { const x = Math.sin(s * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  const rgb = h => { if (h.indexOf("rgb") === 0) return h.replace(/[^\d,.]/g, "").split(",").slice(0, 3).map(Number); h = h.replace("#", ""); if (h.length === 3) h = h.split("").map(c => c + c).join(""); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const mix = (a, b, t, al) => { const A = rgb(a), B = rgb(b), c = A.map((v, i) => Math.round(v + (B[i] - v) * t)); return al == null ? "rgb(" + c + ")" : "rgba(" + c + "," + al + ")"; };
  const rgba = (h, a) => "rgba(" + rgb(h) + "," + a + ")";
  function mk(w, h) { const c = document.createElement("canvas"); c.width = Math.ceil(w * DPR); c.height = Math.ceil(h * DPR); const x = c.getContext("2d"); x.scale(DPR, DPR); return [c, x]; }

  /* paper grain, made once, used as a CSS overlay everywhere */
  let grain = null;
  P.grain = function () {
    if (grain) return grain;
    const c = document.createElement("canvas"); c.width = c.height = 180; const x = c.getContext("2d"), d = x.createImageData(180, 180);
    for (let i = 0; i < d.data.length; i += 4) { const v = 120 + Math.random() * 135 | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = Math.random() * 46 | 0; }
    x.putImageData(d, 0, 0); grain = c.toDataURL("image/png");
    document.documentElement.style.setProperty("--grain", "url(" + grain + ")");
    return grain;
  };

  function ridge(x, seed, w, y0, amp, h, step, sharp) {
    x.beginPath(); x.moveTo(-2, h); x.lineTo(-2, y0);
    for (let i = 0; i <= w + 4; i += step || 6) {
      const t = i + seed * 50;
      let y = y0 - amp * (.55 * Math.sin(t / 97 + seed) + .3 * Math.sin(t / 41 + seed * 2.3) + .15 * Math.sin(t / 17 + seed * 5.1));
      if (sharp) y -= sharp * Math.pow(Math.max(0, Math.sin(t / 150 + seed * 3)), 6);
      x.lineTo(i, y);
    }
    x.lineTo(w + 4, h); x.closePath();
  }
  function ridgeY(seed, i, y0, amp, sharp) { const t = i + seed * 50; let y = y0 - amp * (.55 * Math.sin(t / 97 + seed) + .3 * Math.sin(t / 41 + seed * 2.3) + .15 * Math.sin(t / 17 + seed * 5.1)); if (sharp) y -= sharp * Math.pow(Math.max(0, Math.sin(t / 150 + seed * 3)), 6); return y; }
  function vgrad(x, y0, y1, stops) { const g = x.createLinearGradient(0, y0, 0, y1); stops.forEach(s => g.addColorStop(s[0], s[1])); return g; }
  function glow(x, cx, cy, r, col, a) { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(.35, rgba(col, a * .45)); g.addColorStop(1, rgba(col, 0)); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); }

  /* small silhouette vocabulary, all original */
  function roundTree(x, cx, by, r, col, hi) { x.fillStyle = col; x.fillRect(cx - r * .09, by - r * 1.2, r * .18, r * 1.2); [[0, -1.5, 1], [-.55, -1.15, .72], [.55, -1.2, .75], [0, -2.1, .7]].forEach(([dx, dy, s]) => { x.beginPath(); x.arc(cx + dx * r, by + dy * r, r * s, 0, 7); x.fill(); }); if (hi) { x.fillStyle = hi; x.beginPath(); x.arc(cx - r * .35, by - r * 1.9, r * .45, 0, 7); x.fill(); } }
  function cypress(x, cx, by, h, col) { x.fillStyle = col; x.beginPath(); x.moveTo(cx, by - h); x.bezierCurveTo(cx + h * .2, by - h * .6, cx + h * .16, by - h * .1, cx + h * .06, by); x.lineTo(cx - h * .06, by); x.bezierCurveTo(cx - h * .16, by - h * .1, cx - h * .2, by - h * .6, cx, by - h); x.fill(); }
  function pine(x, cx, by, h, col) { x.fillStyle = col; x.beginPath(); for (let k = 0; k < 3; k++) { const y = by - h * (.3 + k * .27), w = h * (.36 - k * .09); x.moveTo(cx - w, y + h * .22); x.lineTo(cx, y - h * .12); x.lineTo(cx + w, y + h * .22); } x.fill(); x.fillRect(cx - h * .03, by - h * .3, h * .06, h * .3); }
  function block(x, cx, by, w, h, col, roof) { x.fillStyle = col; x.fillRect(cx - w / 2, by - h, w, h); if (roof === "gable") { x.beginPath(); x.moveTo(cx - w / 2 - 2, by - h); x.lineTo(cx, by - h - w * .45); x.lineTo(cx + w / 2 + 2, by - h); x.fill(); } else if (roof === "dome") { x.beginPath(); x.arc(cx, by - h, w / 2, Math.PI, 0); x.fill(); } else if (roof === "spire") { x.fillRect(cx - 1, by - h - 14, 2, 14); } }
  function windows(x, cx, by, w, h, lit, seed) { for (let r = 0; r < Math.floor(h / 9) - 1; r++) for (let c = 0; c < Math.max(1, Math.floor(w / 7)); c++) { if (rnd(seed + r * 7 + c * 13) > lit) continue; x.fillStyle = rnd(seed + r + c) > .5 ? "rgba(255,214,140,.85)" : "rgba(255,232,180,.6)"; x.fillRect(cx - w / 2 + 3 + c * 7, by - h + 5 + r * 9, 2.4, 3.4); } }

  const KIND_X = { office: .62, home: .3, agora: .58, cinema: .7, coast: .74, garden: .64, market: .3, radio: .66, cafe: .55, arena: .32, studio: .6, harbor: .7 };

  /* one chapter's static backdrop: sky, far range, middle ground */
  const cache = new Map();
  P.backdrop = function (pal, W, H, base) {
    const key = [pal.top, pal.kind, W, H, base].join("|"); if (cache.has(key)) return cache.get(key);
    const M = 460, WW = W + M, kind = pal.kind, night = !!pal.moon, sunCol = pal.sun ? pal.sun[2] : "#F6EEDF";
    const sx = WW * (KIND_X[kind] || .5), sy = pal.sun ? pal.sun[0] * H / 470 : H * .22, sr = pal.sun ? pal.sun[1] : 16;
    // sky
    const [sky, s] = mk(WW, H);
    s.fillStyle = vgrad(s, 0, H, [[0, pal.top], [.38, mix(pal.top, pal.hz, .38)], [.72, pal.hz], [1, mix(pal.hz, "#FFFFFF", .12)]]); s.fillRect(0, 0, WW, H);
    if (night) {
      for (let k = 0; k < 160; k++) { const a = rnd(k + 3) * .8 + .1, r = rnd(k + 9) * 1.1 + .3; s.fillStyle = "rgba(246,238,223," + a.toFixed(2) + ")"; s.beginPath(); s.arc(rnd(k) * WW, rnd(k + 40) * H * .62, r, 0, 7); s.fill(); }
      const band = s.createLinearGradient(0, H * .05, WW, H * .4); band.addColorStop(0, "rgba(255,255,255,0)"); band.addColorStop(.5, "rgba(200,210,255,.07)"); band.addColorStop(1, "rgba(255,255,255,0)"); s.fillStyle = band; s.fillRect(0, 0, WW, H * .6);
      glow(s, sx, sy, 120, "#C9D6FF", .22); s.fillStyle = "#F4EEDC"; s.beginPath(); s.arc(sx, sy, 15, 0, 7); s.fill();
      s.fillStyle = "rgba(160,150,140,.25)"; [[-4, -3, 3], [5, 4, 2.2], [3, -6, 1.6]].forEach(([dx, dy, r]) => { s.beginPath(); s.arc(sx + dx, sy + dy, r, 0, 7); s.fill(); });
    } else {
      glow(s, sx, sy, sr * 9, sunCol, .32); glow(s, sx, sy, sr * 3.6, sunCol, .55);
      const dg = s.createRadialGradient(sx - sr * .3, sy - sr * .3, 0, sx, sy, sr); dg.addColorStop(0, "#FFFDF4"); dg.addColorStop(1, sunCol); s.fillStyle = dg; s.beginPath(); s.arc(sx, sy, sr, 0, 7); s.fill();
    }
    // horizon haze band
    s.fillStyle = vgrad(s, base - 190, base - 60, [[0, rgba(pal.hz, 0)], [.6, rgba(pal.hz, .5)], [1, rgba(pal.hz, 0)]]); s.fillRect(0, base - 190, WW, 130);
    // far range: two ridges leaning into the haze, rim-lit on the sun side
    const [far, f] = mk(WW, H);
    [[.5, 9.1, base - 150, 38, 60], [.2, 1.3, base - 118, 30, 30]].forEach(([haze, seed, y0, amp, sharp], k) => {
      const col = mix(pal.far, pal.hz, haze);
      ridge(f, seed, WW, y0, amp, H, 5, sharp); f.fillStyle = vgrad(f, y0 - amp - sharp, base, [[0, mix(col, "#FFFFFF", .06)], [1, mix(col, pal.hz, .3)]]); f.fill();
      if (!night) { f.save(); f.globalCompositeOperation = "lighter"; f.strokeStyle = rgba(sunCol, k ? .18 : .12); f.lineWidth = 1.2; f.beginPath(); for (let i = 0; i <= WW; i += 5) { const y = ridgeY(seed, i, y0, amp, sharp); const near = Math.max(0, 1 - Math.abs(i - sx) / 300); if (near > 0) { f.globalAlpha = near; f.moveTo(i, y); f.lineTo(i + 5, ridgeY(seed, i + 5, y0, amp, sharp)); } } f.stroke(); f.restore(); }
      f.fillStyle = vgrad(f, y0 - 10, y0 + 60, [[0, rgba(pal.hz, 0)], [1, rgba(pal.hz, .45)]]); f.fillRect(0, y0 - 10, WW, 70);
    });
    // middle ground: hills and a silhouette of the place
    const [mid, m] = mk(WW, H);
    const my = base - 76, midCol = mix(pal.mid, pal.hz, .12), dark = mix(pal.mid, pal.near, .45), lightCol = night ? "rgba(255,214,140,.9)" : null;
    if (kind === "coast" || kind === "harbor") {
      // sea with the sky in it
      const sea = base - 70;
      m.fillStyle = vgrad(m, sea, base + 20, [[0, mix(pal.hz, pal.far, .25)], [1, mix(pal.far, pal.near, .35)]]); m.fillRect(0, sea, WW, base - sea + 40);
      if (!night) { const rg = m.createLinearGradient(sx - 40, 0, sx + 40, 0); rg.addColorStop(0, rgba(sunCol, 0)); rg.addColorStop(.5, rgba(sunCol, .55)); rg.addColorStop(1, rgba(sunCol, 0)); m.fillStyle = rg; for (let k = 0; k < 14; k++) m.fillRect(sx - 40 + rnd(k) * 20, sea + 4 + k * 3.4, 60 - k * 3, 1.4); }
      ridge(m, 4.4, WW, sea + 2, 10, sea + 10, 7); m.fillStyle = mix(pal.far, pal.hz, .2); m.fill();
      for (let k = 0; k < 4; k++) { const ix = rnd(k + 2) * WW, iw = 40 + rnd(k) * 70; m.fillStyle = mix(pal.far, pal.hz, .15); m.beginPath(); m.ellipse(ix, sea + 1, iw, 9 + rnd(k + 5) * 8, 0, Math.PI, 0); m.fill(); }
    } else {
      ridge(m, 4.1, WW, my, 22, H, 6); m.fillStyle = vgrad(m, my - 30, base, [[0, midCol], [1, mix(pal.mid, pal.near, .3)]]); m.fill();
    }
    const placeX = k => 30 + k * (WW - 60) / 13 + rnd(k * 3) * 18;
    for (let k = 0; k < 14; k++) {
      const x = placeX(k), by = (kind === "coast" || kind === "harbor") ? base - 72 : ridgeY(4.1, x, my, 22) + 4, s2 = .7 + rnd(k + 11) * .6;
      if (kind === "office" || kind === "cinema" || kind === "radio") { const w = 14 + rnd(k) * 16, h = 20 + rnd(k + 4) * (kind === "office" ? 54 : 34); block(m, x, by, w, h, dark, rnd(k + 8) > .8 ? "spire" : null); windows(m, x, by, w, h, night ? .5 : .14, k * 31); if (kind === "radio" && k % 4 === 0) { m.fillStyle = dark; m.fillRect(x - .7, by - h - 30, 1.4, 30); m.fillStyle = "#FF7A6A"; m.fillRect(x - 1.2, by - h - 32, 2.4, 2.4); } }
      else if (kind === "home" || kind === "arena") { if (k % 3 === 1) { block(m, x, by, 18 * s2, 12 * s2, dark, "gable"); if (night || kind === "home") { m.fillStyle = "rgba(255,214,140," + (night ? .9 : .45) + ")"; m.fillRect(x + 2, by - 8 * s2, 3, 3); } } else roundTree(m, x, by, 7 * s2, dark, mix(pal.mid, "#FFFFFF", .1)); }
      else if (kind === "garden") { if (k % 2) cypress(m, x, by, 34 * s2, dark); else roundTree(m, x, by, 8 * s2, dark, mix(pal.mid, "#FFC3A0", .15)); }
      else if (kind === "agora") { if (k % 4 === 0) { block(m, x, by, 24, 18, dark, "dome"); } else if (k % 4 === 2) { for (let c = 0; c < 4; c++) { m.fillStyle = dark; m.fillRect(x - 12 + c * 7, by - 22, 3, 22); } m.fillRect(x - 14, by - 25, 28, 3); } else cypress(m, x, by, 28 * s2, dark); }
      else if (kind === "market") { if (k % 2) { m.fillStyle = dark; m.beginPath(); m.moveTo(x - 14, by - 10); m.lineTo(x, by - 24 * s2); m.lineTo(x + 14, by - 10); m.fill(); m.fillRect(x - 12, by - 10, 24, 10); } else roundTree(m, x, by, 7 * s2, dark); }
      else if (kind === "cafe") { const w = 16 + rnd(k) * 14, h = 16 + rnd(k + 3) * 22; block(m, x, by, w, h, dark, rnd(k) > .5 ? "gable" : null); windows(m, x, by, w, h, .45, k * 17); }
      else if (kind === "coast" || kind === "harbor") { if (k % 5 === 0) { m.fillStyle = dark; m.beginPath(); m.moveTo(x - 9, by + 2); m.lineTo(x + 9, by + 2); m.lineTo(x + 6, by + 6); m.lineTo(x - 6, by + 6); m.fill(); m.fillRect(x - .6, by - 12, 1.2, 14); m.beginPath(); m.moveTo(x + .6, by - 12); m.lineTo(x + 8, by); m.lineTo(x + .6, by); m.fillStyle = mix(pal.hz, "#FFFFFF", .5); m.fill(); } }
      else if (kind === "studio") { const w = 22 + rnd(k) * 12, h = 14 + rnd(k + 1) * 18; block(m, x, by, w, h, dark, null); if (k % 3 === 0) { m.fillStyle = night ? "rgba(255,90,120,.75)" : "rgba(255,240,200,.35)"; m.fillRect(x - w / 2 + 3, by - h + 3, w - 6, 4); } }
      else roundTree(m, x, by, 7 * s2, dark);
    }
    if (lightCol && (kind === "home" || kind === "garden" || kind === "agora")) for (let k = 0; k < 20; k++) { m.fillStyle = lightCol; m.globalAlpha = .4 + rnd(k) * .5; m.fillRect(rnd(k + 70) * WW, my - 2 + rnd(k + 71) * 18, 1.6, 1.6); m.globalAlpha = 1; }
    m.fillStyle = vgrad(m, my + 6, base + 10, [[0, rgba(pal.hz, 0)], [1, rgba(pal.hz, night ? .18 : .32)]]); m.fillRect(0, my + 6, WW, base - my + 10);
    const out = { sky, far, mid, M, sx, sy, sr, night, sunCol, pal };
    cache.set(key, out); if (cache.size > 14) cache.delete(cache.keys().next().value);
    return out;
  };

  /* cloud sprites: soft, built from radial gradients so they need no blur filter */
  function cloudSprite(seed, col) {
    const [c, x] = mk(220, 70);
    for (let k = 0; k < 7; k++) { const cx = 30 + k * 26 + rnd(seed + k) * 14, cy = 40 - Math.sin(k / 6 * Math.PI) * 14 + rnd(seed * 3 + k) * 6, r = 18 + rnd(seed + k * 7) * 12; const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, rgba(col, .5)); g.addColorStop(1, rgba(col, 0)); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); }
    return c;
  }

  /* ---------- live atmosphere ---------- */
  P.Atmos = function (canvas, o) {
    const W = o.W, H = o.H, base = o.base, SP = o.SP || 340, icons = o.icons, ctx = canvas.getContext("2d");
    canvas.width = Math.ceil(W * DPR); canvas.height = Math.ceil(H * DPR); canvas.style.width = W + "px"; canvas.style.height = H + "px"; ctx.scale(DPR, DPR);
    const pal = i => WP.Horizons.palette(icons[i]);
    const clouds = [0, 1, 2, 3].map(k => ({ img: cloudSprite(k * 5 + 1, "#FFF6EA"), x: rnd(k + 1) * W, y: 24 + rnd(k + 4) * H * .26, v: 4 + rnd(k + 6) * 5, s: .7 + rnd(k + 8) * .6 }));
    const motes = Array.from({ length: 22 }, (_, k) => ({ x: rnd(k + 1) * W, y: H * .3 + rnd(k + 2) * H * .55, ph: rnd(k + 3) * 6, v: .2 + rnd(k + 4) * .4 }));
    let p = o.p || 0, run = false, raf = 0, last = 0, t0 = performance.now(), birdsAt = 6;
    const vis = () => { const fi = p / SP, out = []; for (let i = Math.max(0, Math.floor(fi)); i <= Math.min(icons.length - 1, Math.ceil(fi)); i++) { const a = Math.max(0, 1 - Math.abs(fi - i)); if (a > .001) out.push([i, a]); } if (!out.length) out.push([Math.max(0, Math.min(icons.length - 1, Math.round(fi))), 1]); return out; };
    function frame(now) {
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      const v = vis();
      v.forEach(([i, a]) => {
        const B = P.backdrop(pal(i), W, H, base), off = (p - i * SP);
        ctx.globalAlpha = a;
        ctx.drawImage(B.sky, -B.M / 2 + off * .08, 0, W + B.M, H);
        if (!B.night && !calm()) {
          // sun rays: a slow fan of light
          const sx = -B.M / 2 + off * .08 + B.sx, sy = B.sy;
          ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.translate(sx, sy); ctx.rotate(Math.sin(t * .05) * .08);
          for (let k = 0; k < 5; k++) { const ang = Math.PI * (.2 + k * .14) + Math.sin(t * .11 + k) * .02, len = H * 1.05, wd = .07 + (k % 3) * .03; const g = ctx.createLinearGradient(0, 0, Math.cos(ang) * len, Math.sin(ang) * len); g.addColorStop(0, rgba(B.sunCol, .055 * a)); g.addColorStop(.6, rgba(B.sunCol, .02 * a)); g.addColorStop(1, rgba(B.sunCol, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ang - wd) * len, Math.sin(ang - wd) * len); ctx.lineTo(Math.cos(ang + wd) * len, Math.sin(ang + wd) * len); ctx.fill(); }
          ctx.restore();
        }
        ctx.globalAlpha = a;
        clouds.forEach(c => { const x = ((c.x + t * c.v + off * .16) % (W + 260) + W + 260) % (W + 260) - 220; ctx.globalAlpha = a * (B.night ? .25 : .8); ctx.drawImage(c.img, x, c.y, 220 * c.s, 70 * c.s); });
        ctx.globalAlpha = a;
        ctx.drawImage(B.far, -B.M / 2 + off * .32, 0, W + B.M, H);
        ctx.drawImage(B.mid, -B.M / 2 + off * .58, 0, W + B.M, H);
        if ((B.pal.kind === "coast" || B.pal.kind === "harbor") && !calm()) { ctx.strokeStyle = "rgba(255,248,230,.5)"; ctx.lineWidth = 1; for (let k = 0; k < 9; k++) { const sx = (rnd(k + 20) * W + off * .58), sy = base - 66 + rnd(k + 21) * 50, w = 10 + 8 * Math.sin(t * 1.3 + k); ctx.globalAlpha = a * (.3 + .3 * Math.sin(t * 2 + k)); ctx.beginPath(); ctx.moveTo(sx - w / 2, sy); ctx.lineTo(sx + w / 2, sy); ctx.stroke(); } }
        ctx.globalAlpha = 1;
      });
      const night = P.backdrop(pal(v[0][0]), W, H, base).night;
      if (!calm()) {
        // motes by day, fireflies by night
        motes.forEach((d, k) => { const x = (d.x + Math.sin(t * d.v + d.ph) * 14 + W) % W, y = d.y + Math.cos(t * d.v * .8 + d.ph) * 10; const al = night ? .4 + .6 * Math.max(0, Math.sin(t * 1.7 + d.ph * 2)) : .35; ctx.fillStyle = night ? "rgba(255,226,150," + al.toFixed(2) + ")" : "rgba(255,248,232," + al + ")"; ctx.beginPath(); ctx.arc(x, y, night ? 1.6 : 1.1, 0, 7); ctx.fill(); if (night) { ctx.fillStyle = "rgba(255,220,140," + (al * .18).toFixed(2) + ")"; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); } });
        // a small flock crosses now and then
        const bt = (t - birdsAt); if (!night && bt > 0 && bt < 22) { const bx = W + 40 - bt * (W + 120) / 22, by = H * .2 + Math.sin(bt * .6) * 10; ctx.strokeStyle = "rgba(42,33,29,.55)"; ctx.lineWidth = 1.4; ctx.lineCap = "round"; [[0, 0], [14, 6], [26, -3], [9, 12]].forEach(([dx, dy], k) => { const f = Math.sin(t * 9 + k) * 3; ctx.beginPath(); ctx.moveTo(bx + dx - 5, by + dy - f); ctx.quadraticCurveTo(bx + dx - 2, by + dy - 4, bx + dx, by + dy); ctx.quadraticCurveTo(bx + dx + 2, by + dy - 4, bx + dx + 5, by + dy - f); ctx.stroke(); }); } else if (bt >= 22) birdsAt = t + 18 + Math.random() * 20;
      }
    }
    function loop(now) { raf = 0; if (!run) return; if (now - last > 32) { last = now; frame(now); } raf = requestAnimationFrame(loop); }
    const onVis = () => { if (document.hidden) api.stop(); else if (!calm()) api.start(); };
    document.addEventListener("visibilitychange", onVis);
    const api = {
      setPos(np) { p = np; if (!run) frame(performance.now()); },
      start() { if (run || calm()) { frame(performance.now()); return; } run = true; raf = requestAnimationFrame(loop); },
      stop() { run = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      dispose() { api.stop(); document.removeEventListener("visibilitychange", onVis); }
    };
    frame(performance.now());
    return api;
  };

  /* ---------- foreground: framing silhouettes that sway, light leak and vignette ---------- */
  P.Front = function (canvas, o) {
    const W = o.W, H = o.H, ctx = canvas.getContext("2d");
    canvas.width = Math.ceil(W * DPR); canvas.height = Math.ceil(H * DPR); canvas.style.width = W + "px"; canvas.style.height = H + "px"; ctx.scale(DPR, DPR);
    const blades = Array.from({ length: Math.round(W / 5) }, (_, k) => ({ x: k * 5 + rnd(k) * 4, h: 10 + rnd(k + 1) * (k % 9 === 0 ? 44 : 22), ph: rnd(k + 2) * 6, c: k % 7 === 0 ? 1 : 0 }));
    let run = false, raf = 0, last = 0, t0 = performance.now(), shift = 0;
    function frame(now) {
      const t = (now - t0) / 1000; ctx.clearRect(0, 0, W, H);
      const ink = o.ink || "#1A1412";
      // low mist between the valley and the viewer, drifting slowly
      [[H - 92, 1, .22], [H - 58, -1, .16]].forEach(([y, dir, a], k) => { const x = W / 2 + Math.sin(t * .05 * dir + k) * 60; const g = ctx.createRadialGradient(x, y, 0, x, y, W * .75); g.addColorStop(0, "rgba(255,244,226," + a + ")"); g.addColorStop(1, "rgba(255,244,226,0)"); ctx.save(); ctx.scale(1, .16); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y / .16, W * .75, 0, 7); ctx.fill(); ctx.restore(); });
      // out-of-focus light close to the lens
      if (!calm()) for (let k = 0; k < 6; k++) { const bx = (rnd(k + 50) * W + Math.sin(t * .07 + k) * 30 + shift * .2) % (W + 60) - 30, by = H * (.12 + rnd(k + 60) * .7) + Math.cos(t * .05 + k) * 16, r = 12 + rnd(k + 70) * 22; const g = ctx.createRadialGradient(bx, by, r * .55, bx, by, r); g.addColorStop(0, "rgba(255,236,200," + (.07 + rnd(k) * .07).toFixed(3) + ")"); g.addColorStop(1, "rgba(255,236,200,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill(); }
      ctx.lineCap = "round";
      blades.forEach(b => { const sway = calm() ? 0 : Math.sin(t * 1.1 + b.ph + b.x / 90) * (b.h / 9); const x = ((b.x + shift) % (W + 10) + W + 10) % (W + 10) - 5; ctx.strokeStyle = ink; ctx.lineWidth = b.c ? 2.2 : 1.6; ctx.beginPath(); ctx.moveTo(x, H + 2); ctx.quadraticCurveTo(x + sway * .3, H - b.h * .55, x + sway, H - b.h); ctx.stroke(); if (b.c && b.h > 30) { ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(x + sway, H - b.h - 3, 2.2, 5, sway / 30, 0, 7); ctx.fill(); } });
      // a branch reaching in from the top corner
      if (o.branch) { ctx.save(); ctx.translate(-6, H * (o.branchY || .36)); ctx.scale(-1, 1); ctx.rotate(calm() ? 0 : Math.sin(t * .6) * .012); ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-60, 26, -120, 30); ctx.stroke(); ctx.lineWidth = 1.6; for (let k = 0; k < 11; k++) { const u = k / 10, bx = -u * 118, by = u * 30 - u * u * 6 + 2; ctx.beginPath(); ctx.ellipse(bx - 4, by + (k % 2 ? 7 : -5), 3.6, 8.5, (k % 2 ? .9 : -.9) + Math.sin(t + k) * .06, 0, 7); ctx.fill(); } ctx.restore(); }
    }
    function loop(now) { raf = 0; if (!run) return; if (now - last > 40) { last = now; frame(now); } raf = requestAnimationFrame(loop); }
    const api = { setShift(s) { shift = s; if (!run) frame(performance.now()); }, start() { if (run || calm()) { frame(performance.now()); return; } run = true; raf = requestAnimationFrame(loop); }, stop() { run = false; if (raf) cancelAnimationFrame(raf); raf = 0; }, dispose() { api.stop(); } };
    frame(performance.now());
    return api;
  };

  /* a small static painting of a chapter's place, for cards, the band and situations */
  P.vignette = function (icon, W, H) {
    const pal = WP.Horizons.palette(icon), base = H - 10, B = P.backdrop(pal, W, H, base);
    const [c, x] = mk(W, H);
    x.drawImage(B.sky, -B.M / 2, 0, W + B.M, H); x.drawImage(B.far, -B.M / 2, 0, W + B.M, H); x.drawImage(B.mid, -B.M / 2, 0, W + B.M, H);
    return c;
  };
})(window.WP = window.WP || {});
