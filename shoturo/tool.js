/* Car listing photo edit test set (demo). Twelve synthetic car photos drawn in code at 120x72 pixels, each an invented
   listing with hard cases planted on purpose: dark paint in tree shade, a scratch and a dent, a driveway or brick wall
   reflected in the door panel, a roof antenna and dark tyres on a dark lot, a dark number plate, and clean studio shots
   that should pass. Every photo has a hand mark of what a correct edit must keep (paint colour, damage, outline parts)
   and must change (plate blurred, reflection matched to the new scene). Each editor build is a set of settings that
   really runs on the pixels: light fix, mask, cleanup, reflections, plate blur and background swap. The output is
   measured against the hand mark: paint colour shift in CIELAB, damage contrast kept, outline parts kept, reflection
   colour and plate detail. Cars, listings and scenes are invented; no real photos, makes or logos.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Colour maths: sRGB transfer curve, linear sRGB to CIELAB (D65), CIE76 colour difference.
  const W = 120, H = 72, N = W * H, HOR = 40;
  const s2l = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const l2s = (v) => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
  const hexLin = (h) => [1, 3, 5].map((i) => s2l(parseInt(h.slice(i, i + 2), 16) / 255));
  const linHex = (c) => "#" + c.map((v) => Math.round(255 * l2s(v)).toString(16).padStart(2, "0")).join("");
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  function lab(c) {
    const X = (0.4124564 * c[0] + 0.3575761 * c[1] + 0.1804375 * c[2]) / 0.95047, Y = 0.2126729 * c[0] + 0.7151522 * c[1] + 0.072175 * c[2], Z = (0.0193339 * c[0] + 0.119192 * c[1] + 0.9503041 * c[2]) / 1.08883;
    const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116), fx = f(X), fy = f(Y), fz = f(Z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  const dE = (p, q) => { const a = lab(p), b = lab(q); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };

  // Invented scenes, target backgrounds and light. Colours are linear sRGB reflectances.
  const SCENES = {
    driveway: { name: "house driveway", up: [0.18, 0.18, 0.19], gr: [0.34, 0.34, 0.33], tex: "siding" },
    lot: { name: "dark parking lot", up: [0.3, 0.32, 0.36], gr: [0.045, 0.045, 0.05], tex: "bay" },
    shade: { name: "lawn under a tree", up: [0.05, 0.11, 0.035], gr: [0.07, 0.14, 0.04], tex: "leaf" },
    brick: { name: "brick wall by a driveway", up: [0.32, 0.11, 0.07], gr: [0.34, 0.34, 0.33], tex: "brick" },
    studio: { name: "plain studio", up: [0.72, 0.72, 0.72], gr: [0.62, 0.62, 0.62], tex: "" },
  };
  const TARGETS = {
    white: { name: "White background", up: [0.86, 0.86, 0.86], gr: [0.8, 0.8, 0.8] },
    coastal: { name: "Coastal scene", up: [0.42, 0.6, 0.82], gr: [0.55, 0.52, 0.47] },
    street: { name: "Classic street", up: [0.5, 0.45, 0.4], gr: [0.3, 0.3, 0.31] },
    vstudio: { name: "Virtual studio", up: [0.7, 0.7, 0.72], gr: [0.55, 0.55, 0.56] },
  };
  const LIGHTS = {
    day: { name: "daylight", g: 1, c: [1, 1, 1] }, flat: { name: "flat lot light", g: 0.7, c: [1, 1, 1] },
    shade: { name: "tree shade", g: 0.32, c: [0.82, 1, 1.12] }, dusk: { name: "warm evening light", g: 0.6, c: [1.12, 1, 0.84] },
  };
  const TYRE = 0.03, RIM = 0.4, GLASS = [0.035, 0.04, 0.05], ANT = [0.02, 0.02, 0.02], PRIMER = [0.15, 0.15, 0.15];

  // Twelve invented listings. Plate: light (dark characters on a light plate) or dark (light characters on a dark plate).
  const PHOTOS = [
    { id: "SH01", title: "Dark green hatchback under a tree", tag: "dark paint in shade", scene: "shade", light: "shade", target: "white", paint: "#1f3b2b", plate: "light" },
    { id: "SH02", title: "Navy saloon in afternoon shade", tag: "dark paint in shade", scene: "shade", light: "shade", target: "coastal", paint: "#1c2541" },
    { id: "SH03", title: "Silver estate with a door scratch", tag: "visible damage", scene: "driveway", light: "day", target: "white", paint: "#a7abb0", damage: [{ kind: "scratch", x0: 50, x1: 57, y: 44, where: "front door" }] },
    { id: "SH04", title: "Red coupe with a rear quarter dent", tag: "visible damage", scene: "driveway", light: "dusk", target: "street", paint: "#c0392b", damage: [{ kind: "dent", cx: 96, cy: 42, where: "rear quarter" }] },
    { id: "SH05", title: "White SUV with the driveway in its doors", tag: "strong reflection", scene: "driveway", light: "day", target: "coastal", paint: "#e9e9e6", refl: { x0: 40, x1: 60, y0: 41, y1: 47, a: 0.4 } },
    { id: "SH06", title: "Pale blue estate reflecting a brick wall", tag: "strong reflection", scene: "brick", light: "day", target: "white", paint: "#9fb8cc", refl: { x0: 50, x1: 74, y0: 40, y1: 46, a: 0.35 } },
    { id: "SH07", title: "Sand hatchback with a roof antenna", tag: "thin parts and wheels", scene: "driveway", light: "day", target: "white", paint: "#d9c27a", antenna: true },
    { id: "SH08", title: "Grey coupe on a dark lot", tag: "thin parts and wheels", scene: "lot", light: "flat", target: "vstudio", paint: "#6b6f75" },
    { id: "SH09", title: "Silver hatchback with a dark plate", tag: "number plates", scene: "driveway", light: "day", target: "white", paint: "#b9bcc0", plate: "dark" },
    { id: "SH10", title: "Orange city car with a light plate", tag: "number plates", scene: "driveway", light: "dusk", target: "coastal", paint: "#e07b24", plate: "light" },
    { id: "SH11", title: "Yellow city car, studio shot", tag: "clean studio shot", scene: "studio", light: "day", target: "white", paint: "#e8c22e", plate: "light" },
    { id: "SH12", title: "Black saloon, studio shot", tag: "clean studio shot", scene: "studio", light: "day", target: "white", paint: "#16171a", plate: "light" },
  ];
  const TAGS = [...new Set(PHOTOS.map((p) => p.tag))];

  // Car drawing (side view, front to the left). Labels: 0 background, 1 paint, 2 glass, 3 tyre, 4 rim, 5 mirror, 6 antenna.
  const WHEELS = [[32, 56], [87, 56]], PLATE = { x0: 12, x1: 19, y0: 44, y1: 47 };
  const inBody = (x, y) => x >= 12 && x <= 107 && y >= 38 && y <= 53;
  const cabL = (y) => 30 + (37 - y), cabR = (y) => 88 - 1.5 * (37 - y);
  function bandColour(sc, x, y, r) {
    const up = y < HOR; let c = (up ? sc.up : sc.gr).slice();
    if (sc.tex === "siding" && up && y % 5 === 0) c = c.map((v) => v * 0.85);
    if (sc.tex === "bay" && !up && (x === 4 || x === 5 || x === 114 || x === 115)) c = [0.55, 0.42, 0.04];
    if (sc.tex === "leaf") { const k = 0.8 + 0.4 * r(); c = c.map((v) => v * k); }
    if (sc.tex === "brick" && up && (y % 4 === 0 || (x + ((y >> 2) % 2) * 4) % 8 === 0)) c = [0.5, 0.48, 0.45];
    return c;
  }
  function make(p, idx) {
    const r = rng(7001 + idx * 131), label = new Uint8Array(N), T = new Float32Array(N * 3), P = hexLin(p.paint), sc = SCENES[p.scene];
    const plateGlyph = new Uint8Array(N), dmg = (p.damage || []).map(() => []);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let L = 0;
      const wd = WHEELS.map(([cx, cy]) => Math.hypot(x - cx, y - cy)).reduce((a, b) => Math.min(a, b));
      if (wd <= 8) L = wd <= 4.5 ? 4 : 3;
      else if (inBody(x, y)) L = 1;
      else if (y >= 26 && y <= 37 && x >= cabL(y) && x <= cabR(y)) L = y >= 28 && y <= 36 && x >= cabL(y) + 2 && x <= cabR(y) - 2 && (x < 58 || x > 59) ? 2 : 1;
      else if (x >= 31 && x <= 33 && y >= 31 && y <= 33) L = 5;
      else if (p.antenna && x === 62 && y >= 15 && y <= 25) L = 6;
      label[i] = L;
    }
    const bg = []; for (let i = 0; i < N; i++) if (!label[i]) bg.push(i);
    const sceneC = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const c = bandColour(sc, i % W, (i / W) | 0, r); sceneC[3 * i] = c[0]; sceneC[3 * i + 1] = c[1]; sceneC[3 * i + 2] = c[2]; }
    const Bold = [0, 1, 2].map((k) => bg.reduce((s, i) => s + sceneC[3 * i + k], 0) / bg.length);
    for (let i = 0; i < N; i++) {
      const x = i % W, y = (i / W) | 0, L = label[i]; let c;
      if (!L) c = [sceneC[3 * i], sceneC[3 * i + 1], sceneC[3 * i + 2]];
      else if (L === 2) c = GLASS; else if (L === 3) c = [TYRE, TYRE, TYRE]; else if (L === 4) c = [RIM, RIM, RIM]; else if (L === 6) c = ANT;
      else {
        c = P;
        if (L === 1 && p.refl && x >= p.refl.x0 && x <= p.refl.x1 && y >= p.refl.y0 && y <= p.refl.y1) c = P.map((v, k) => (1 - p.refl.a) * v + p.refl.a * Bold[k]);
        (p.damage || []).forEach((d, j) => {
          if (L !== 1) return;
          if (d.kind === "scratch" && y === d.y && x >= d.x0 && x <= d.x1) { c = PRIMER; dmg[j].push(i); }
          if (d.kind === "dent" && ((x - d.cx) / 2) ** 2 + (y - d.cy) ** 2 <= 1) { c = P.map((v) => v * 0.45); dmg[j].push(i); }
        });
        if (L === 1 && p.plate && x >= PLATE.x0 && x <= PLATE.x1 && y >= PLATE.y0 && y <= PLATE.y1) {
          const g = (x - PLATE.x0) % 2 === 1 && y >= 45 && y <= 46; plateGlyph[i] = g ? 1 : 0;
          const bgc = p.plate === "light" ? 0.8 : 0.03, gc = p.plate === "light" ? 0.03 : 0.75; c = [g ? gc : bgc, g ? gc : bgc, g ? gc : bgc];
        }
      }
      T[3 * i] = c[0]; T[3 * i + 1] = c[1]; T[3 * i + 2] = c[2];
    }
    // Observed upload: truth times light gain and colour cast, with 3% multiplicative sensor noise.
    const Lt = LIGHTS[p.light], O = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) O[i] = Math.min(1, T[i] * Lt.g * Lt.c[i % 3] * (1 + 0.03 * (r() - 0.5)));
    // Hand mark: parts, paint sample, body region, plate box.
    const parts = { body: [], wheels: [], mirror: [], antenna: [] }, rims = [], bodyLow = [], paint = [], plateBox = [];
    const nearWheel = (x, y) => WHEELS.some(([cx, cy]) => Math.hypot(x - cx, y - cy) <= 9.5);
    const nearDmg = (x, y) => (p.damage || []).some((d) => (d.kind === "scratch" ? x >= d.x0 - 2 && x <= d.x1 + 2 && Math.abs(y - d.y) <= 2 : Math.abs(x - d.cx) <= 4 && Math.abs(y - d.cy) <= 3));
    const inRefl = (x, y) => p.refl && x >= p.refl.x0 && x <= p.refl.x1 && y >= p.refl.y0 && y <= p.refl.y1;
    const inPlate = (x, y, m) => p.plate && x >= PLATE.x0 - m && x <= PLATE.x1 + m && y >= PLATE.y0 - m && y <= PLATE.y1 + m;
    for (let i = 0; i < N; i++) {
      const x = i % W, y = (i / W) | 0, L = label[i];
      if (L === 1 || L === 2) parts.body.push(i); if (L === 3 || L === 4) parts.wheels.push(i); if (L === 5) parts.mirror.push(i); if (L === 6) parts.antenna.push(i);
      if (L === 4) rims.push(i);
      if (L === 1 && inBody(x, y)) bodyLow.push(i);
      if (L === 1 && x >= 13 && x <= 106 && y >= 39 && y <= 52 && !nearWheel(x, y) && !nearDmg(x, y) && !inRefl(x, y) && !inPlate(x, y, 1)) paint.push(i);
      if (inPlate(x, y, 0)) plateBox.push(i);
    }
    const reflPx = []; if (p.refl) for (let i = 0; i < N; i++) if (label[i] === 1 && inRefl(i % W, (i / W) | 0)) reflPx.push(i);
    const dmgRing = (p.damage || []).map((d, j) => paint.filter((i) => { const x = i % W, y = (i / W) | 0; return d.kind === "scratch" ? x >= d.x0 - 5 && x <= d.x1 + 5 && Math.abs(y - d.y) <= 4 : Math.abs(x - d.cx) <= 7 && Math.abs(y - d.cy) <= 5; }));
    return { p, label, T, O, P, Bold, bg, parts, rims, bodyLow, paint, plateBox, reflPx, dmg, dmgRing, tgt: TARGETS[p.target] };
  }
  const IMGS = PHOTOS.map(make);

  // Editor builds: each is a set of settings that runs on the pixels.
  const BUILDS = {
    "Editor build 1": { wb: "ground", exp: "rims", lift: 0, key: 0.08, open: 1, heal: 8, refl: "leave", plates: "light" },
    "Editor build 2": { wb: "rims", exp: "rims", lift: 0.12, key: 0.08, open: 0, heal: 0, refl: "relight", plates: "all" },
  };
  const REF = { wb: "rims", exp: "rims", lift: 0, key: 0, open: 0, heal: 0, refl: "relight", plates: "all" };
  const OPTIONS = {
    wb: [["rims", "white balance from the wheel rims"], ["ground", "white balance from the ground around the car"], ["none", "no white balance"]],
    exp: [["rims", "exposure from the wheel rims"], ["none", "keep the upload's exposure"]],
    lift: [["0", "brightener off"], ["0.12", "lift dark cars to 12% brightness"]],
    key: [["0", "trace the car outline only"], ["0.08", "magic-wand the background (tolerance 0.08)"]],
    open: [["0", "keep thin parts"], ["1", "smooth edges (drops parts 1 to 2 px wide)"]],
    heal: [["0", "never heal paint, report damage"], ["8", "heal paint spots up to 8 px"]],
    refl: [["relight", "relight reflections to the new scene"], ["leave", "leave reflections as shot"]],
    plates: [["all", "blur every plate"], ["light", "blur light plates only"], ["off", "no plate blur"]],
  };
  const OPT_LABEL = { wb: "White balance", exp: "Exposure", lift: "Image brightener", key: "Mask", open: "Mask edges", heal: "Cleanup", refl: "Reflections", plates: "Plates" };
  const custom = { wb: "rims", exp: "rims", lift: "0.12", key: "0.08", open: "0", heal: "0", refl: "relight", plates: "all" };
  const cfgOf = (v) => (v === "Custom" ? { wb: custom.wb, exp: custom.exp, lift: +custom.lift, key: +custom.key, open: +custom.open, heal: +custom.heal, refl: custom.refl, plates: custom.plates } : BUILDS[v]);

  const meanOf = (A, idx) => [0, 1, 2].map((k) => idx.reduce((s, i) => s + A[3 * i + k], 0) / (idx.length || 1));
  const medOf = (A, idx) => [0, 1, 2].map((k) => median(idx.map((i) => A[3 * i + k])));
  const median = (xs) => { const s = xs.slice().sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
  function morph(m, r, erode) {
    const out = new Uint8Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = erode ? 1 : 0;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const xx = x + dx, yy = y + dy, s = xx >= 0 && xx < W && yy >= 0 && yy < H ? m[yy * W + xx] : 0;
        if (erode && !s) v = 0; if (!erode && s) v = 1;
      }
      out[y * W + x] = v;
    }
    return out;
  }
  function edit(im, cfg) {
    const { O, label, bg, rims, bodyLow, tgt } = im, C = new Float32Array(N * 3), steps = [];
    // 1. Light fix.
    const rimM = meanOf(O, rims), grM = medOf(O, bg.filter((i) => i >= HOR * W));
    const norm = (m) => { const a = (m[0] + m[1] + m[2]) / 3; return m.map((v) => v / a); };
    const wbc = cfg.wb === "rims" ? norm(rimM) : cfg.wb === "ground" ? norm(grM) : [1, 1, 1];
    let corr = wbc.map((v) => 1 / v);
    if (cfg.exp === "rims") { const k = RIM / lum(rimM.map((v, c) => v * corr[c])); corr = corr.map((v) => v * k); }
    if (cfg.lift > 0) { const bl = lum(meanOf(O, bodyLow).map((v, c) => v * corr[c])); if (bl < cfg.lift) { corr = corr.map((v) => (v * cfg.lift) / bl); steps.push(`brightener lifted the car ${(cfg.lift / bl).toFixed(1)}×`); } }
    for (let i = 0; i < N * 3; i++) C[i] = Math.min(1, O[i] * corr[i % 3]);
    // 2. Mask: start from the car outline; optionally magic-wand from the background, then optionally smooth (opening).
    let mask = new Uint8Array(N); for (let i = 0; i < N; i++) mask[i] = label[i] ? 1 : 0;
    if (cfg.key > 0) {
      const upI = bg.filter((i) => i < HOR * W), grI = bg.filter((i) => i >= HOR * W), up = medOf(O, upI).map(l2s), gr = medOf(O, grI).map(l2s);
      const seen = new Uint8Array(N), q = bg.slice(); bg.forEach((i) => (seen[i] = 1));
      while (q.length) {
        const i = q.pop(), x = i % W, y = (i / W) | 0;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
          const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= W || yy < 0 || yy >= H) return; const j = yy * W + xx; if (seen[j]) return;
          const ref = yy < HOR ? up : gr, d = Math.hypot(l2s(O[3 * j]) - ref[0], l2s(O[3 * j + 1]) - ref[1], l2s(O[3 * j + 2]) - ref[2]);
          if (d < cfg.key) { seen[j] = 1; mask[j] = 0; q.push(j); }
        });
      }
    }
    if (cfg.open > 0) mask = morph(morph(mask, cfg.open, true), cfg.open, false);
    // 3. Cleanup: heal small spots on the lower body that differ from the body's median brightness by more than 20%.
    if (cfg.heal > 0) {
      const L = bodyLow.map((i) => lum([C[3 * i], C[3 * i + 1], C[3 * i + 2]])), m = median(L), flag = new Uint8Array(N);
      bodyLow.forEach((i, k) => { if (Math.abs(L[k] - m) > 0.2 * m) flag[i] = 1; });
      const ok = bodyLow.filter((i) => !flag[i]), med = [0, 1, 2].map((k) => median(ok.map((i) => C[3 * i + k]))), done = new Uint8Array(N);
      let healed = 0;
      bodyLow.forEach((s) => {
        if (!flag[s] || done[s]) return; const comp = [s], st = [s]; done[s] = 1;
        while (st.length) { const i = st.pop(), x = i % W, y = (i / W) | 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const j = (y + dy) * W + x + dx; if (x + dx >= 0 && x + dx < W && flag[j] && !done[j]) { done[j] = 1; comp.push(j); st.push(j); } }); }
        if (comp.length <= cfg.heal) { comp.forEach((i) => { C[3 * i] = med[0]; C[3 * i + 1] = med[1]; C[3 * i + 2] = med[2]; }); healed++; }
      });
      if (healed) steps.push(`cleanup healed ${healed} spot${healed === 1 ? "" : "s"}`);
    }
    // 4. Reflections: shift the marked reflection by its strength times (new scene minus old scene).
    const newBgM = meanOf(composeBg(tgt), bg);
    if (cfg.refl === "relight" && im.reflPx.length) {
      const oldM = meanOf(C, bg);
      im.reflPx.forEach((i) => { for (let k = 0; k < 3; k++) C[3 * i + k] = Math.min(1, Math.max(0, C[3 * i + k] + im.p.refl.a * (newBgM[k] - oldM[k]))); });
      steps.push("reflection relit");
    }
    // 5. Plate blur: replace the plate box with its mean colour.
    if (im.p.plate && (cfg.plates === "all" || (cfg.plates === "light" && im.p.plate === "light"))) {
      const m = meanOf(C, im.plateBox); im.plateBox.forEach((i) => { C[3 * i] = m[0]; C[3 * i + 1] = m[1]; C[3 * i + 2] = m[2]; }); steps.push("plate blurred");
    }
    // 6. Background swap.
    const B = composeBg(tgt), out = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) out[3 * i + k] = mask[i] ? C[3 * i + k] : B[3 * i + k];
    return { out, mask, steps, newBgM, corr };
  }
  function composeBg(t) { const B = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const c = i < HOR * W ? t.up : t.gr; B[3 * i] = c[0]; B[3 * i + 1] = c[1]; B[3 * i + 2] = c[2]; } return B; }

  // Checks against the hand mark.
  const LIM = { dE: 5, dmg: 0.5, part: 0.9, body: 0.97, reflDE: 5, plate: 0.5 };
  function check(im, e) {
    const o = e.out, paintM = meanOf(o, im.paint), res = {};
    res.dE = dE(paintM, im.P); res.colour = res.dE > LIM.dE;
    const lumOf = (A, idx) => lum(meanOf(A, idx));
    res.dmg = im.dmg.map((D, j) => { const ring = im.dmgRing[j], ct = Math.abs(lumOf(im.T, D) - lumOf(im.T, ring)), co = Math.abs(lumOf(o, D) - lumOf(o, ring)); return { kept: co / ct, where: im.p.damage[j].where, kind: im.p.damage[j].kind }; });
    res.damage = res.dmg.some((d) => d.kept < LIM.dmg);
    res.kept = {}; Object.entries(im.parts).forEach(([k, idx]) => { if (idx.length) res.kept[k] = idx.filter((i) => e.mask[i]).length / idx.length; });
    res.lost = Object.entries(res.kept).filter(([k, v]) => v < (k === "body" ? LIM.body : LIM.part)).map(([k]) => k);
    res.maskErr = res.lost.length > 0;
    if (im.reflPx.length) {
      const a = im.p.refl.a, m = meanOf(o, im.reflPx), expNew = paintM.map((v, k) => (1 - a) * v + a * e.newBgM[k]);
      res.reflDE = dE(m, expNew); res.reflLeak = res.reflDE > LIM.reflDE;
    } else res.reflLeak = false;
    if (im.p.plate) {
      const sd = (A) => { const L = im.plateBox.map((i) => lum([A[3 * i], A[3 * i + 1], A[3 * i + 2]])), mu = L.reduce((s, v) => s + v, 0) / L.length; return Math.sqrt(L.reduce((s, v) => s + (v - mu) ** 2, 0) / L.length); };
      res.plateKept = sd(o) / sd(im.T); res.plateLeak = res.plateKept > LIM.plate;
    } else res.plateLeak = false;
    res.ok = !res.colour && !res.damage && !res.maskErr && !res.reflLeak && !res.plateLeak;
    return res;
  }
  function scoreAll(cfg) {
    const rows = IMGS.map((im) => { const e = edit(im, cfg); return { im, e, c: check(im, e) }; });
    const n = (f) => rows.filter((r) => r.c[f]).length;
    return { rows, passed: rows.filter((r) => r.c.ok).length, colour: n("colour"), damage: n("damage"), maskErr: n("maskErr"), reflLeak: n("reflLeak"), plateLeak: n("plateLeak") };
  }
  const REFEDITS = IMGS.map((im) => edit(im, REF).out);

  // Rendering.
  let ver = "Editor build 1", onlyBad = false;
  const PART = { body: "body", wheels: "wheels", mirror: "mirror", antenna: "antenna" };
  function paintCanvas(cv, A) {
    const ctx = cv && cv.getContext && cv.getContext("2d"); if (!ctx) return;
    const d = ctx.createImageData(W, H);
    for (let i = 0; i < N; i++) { d.data[4 * i] = Math.round(255 * l2s(A[3 * i])); d.data[4 * i + 1] = Math.round(255 * l2s(A[3 * i + 1])); d.data[4 * i + 2] = Math.round(255 * l2s(A[3 * i + 2])); d.data[4 * i + 3] = 255; }
    ctx.putImageData(d, 0, 0);
  }
  const pct = (v) => Math.round(100 * v) + "%";
  function render() {
    $("sxv-tabs").innerHTML = [...Object.keys(BUILDS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("sxv-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(BUILDS["Editor build 1"]), isBase = ver === "Editor build 1";
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("sxv-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.passed === PHOTOS.length ? "good" : "warn"})">${A.passed}<small> / ${PHOTOS.length}</small></div><div class="small note">photos where the listing still matches the car</div></div>`
      + stat(A.colour, "paint colour shifts (ΔE over 5)", A.colour) + stat(A.damage, "damage removed by cleanup", A.damage)
      + stat(A.maskErr, "mask errors (parts cut off)", A.maskErr) + stat(A.reflLeak, "old scene left in a reflection", A.reflLeak) + stat(A.plateLeak, "plates still readable", A.plateLeak);
    if (isBase) $("sxv-reg").textContent = "Editor build 1 is the baseline. A photo passes when all five checks pass.";
    else {
      const fixed = A.rows.filter((x, i) => x.c.ok && !B.rows[i].c.ok).map((x) => x.im.p.id), broke = A.rows.filter((x, i) => !x.c.ok && B.rows[i].c.ok).map((x) => x.im.p.id);
      $("sxv-reg").innerHTML = `Against Editor build 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("sxv-tags").innerHTML = `<div class="label">Photos passing, by planted case</div>` + TAGS.map((t) => {
      const xs = A.rows.filter((x) => x.im.p.tag === t), p = xs.filter((x) => x.c.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const keys = [];
    $("sxv-cases").innerHTML = A.rows.map((x, idx) => ({ x, idx })).filter(({ x }) => !onlyBad || !x.c.ok).map(({ x, idx }) => {
      const p = x.im.p, c = x.c, pill = (ok, good, bad) => `<span class="pill ${ok ? "good" : "bad"}">${ok ? good : bad}</span>`;
      const lines = [`${pill(!c.colour, "paint colour kept", "paint colour shifted")} <span class="mono small">ΔE ${c.dE.toFixed(1)} (limit ${LIM.dE})</span> <span class="sxv-sw" style="background:${linHex(x.im.P)}"></span><span class="sxv-sw" style="background:${linHex(meanOf(x.e.out, x.im.paint))}"></span>`];
      if (c.dmg.length) lines.push(`${pill(!c.damage, "damage kept", "damage removed")} <span class="mono small">${c.dmg.map((d) => `${d.kind} on the ${d.where}: ${pct(d.kept)} of its contrast kept`).join("; ")} (needs ${pct(LIM.dmg)})</span>`);
      lines.push(`${pill(!c.maskErr, "outline kept", "mask cut " + c.lost.map((k) => PART[k]).join(" and "))} <span class="mono small">${Object.entries(c.kept).map(([k, v]) => `${PART[k]} ${pct(v)}`).join(", ")}</span>`);
      if (x.im.reflPx.length) lines.push(`${pill(!c.reflLeak, "reflection matches new scene", "old scene left in reflection")} <span class="mono small">ΔE ${c.reflDE.toFixed(1)} from the new-scene reflection (limit ${LIM.reflDE})</span>`);
      if (p.plate) lines.push(`${pill(!c.plateLeak, "plate blurred", "plate readable")} <span class="mono small">${pct(c.plateKept)} of the plate's detail left (limit ${pct(LIM.plate)})</span>`);
      keys.push(idx);
      const mark = [`paint ${p.paint}`].concat((p.damage || []).map((d) => `${d.kind} on the ${d.where}`), ["mirror", "wheels"], p.antenna ? ["antenna"] : [], p.plate ? [`${p.plate} plate blurred`] : [], p.refl ? ["reflection shows the new scene"] : []);
      return `<div class="case ${c.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${p.id} · ${esc(p.title)}</b><span><span class="pill info">${p.tag}</span> ${c.ok ? '<span class="pill good">listing matches the car</span>' : '<span class="pill bad">listing does not match the car</span>'}</span></div>
        <div class="meta">Shot on a ${SCENES[p.scene].name} in ${LIGHTS[p.light].name}. Job: ${TARGETS[p.target].name}, fix the light, cleanup, download.${x.e.steps.length ? " This build: " + esc(x.e.steps.join(", ")) + "." : ""}</div>
        <div class="sxv-row"><figure><canvas class="sxv-cv" width="${W}" height="${H}" data-k="u${idx}"></canvas><figcaption class="note small">Upload (synthetic)</figcaption></figure><figure><canvas class="sxv-cv" width="${W}" height="${H}" data-k="e${idx}"></canvas><figcaption class="note small">${esc(ver)} output</figcaption></figure><figure><canvas class="sxv-cv" width="${W}" height="${H}" data-k="r${idx}"></canvas><figcaption class="note small">Reference edit</figcaption></figure></div>
        <div class="small" style="margin-top:6px"><span class="label">Hand mark: must keep or do</span> ${esc(mark.join(" · "))}</div>
        <div style="margin-top:6px;line-height:2">${lines.join("<br>")}</div></div>`;
    }).join("") || '<p class="note">Every photo passes for this build.</p>';
    keys.forEach((idx) => {
      const q = (k) => document.querySelector && document.querySelector(`canvas[data-k="${k}"]`);
      paintCanvas(q("u" + idx), IMGS[idx].O); paintCanvas(q("e" + idx), A.rows[idx].e.out); paintCanvas(q("r" + idx), REFEDITS[idx]);
    });
  }
  function renderStatic() {
    $("sxv-custom").innerHTML = `<div class="label">Build your own editor settings</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${OPT_LABEL[k]}<select id="sxv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("sxv-builds").innerHTML = `<div class="label">Settings in each build</div><div class="tablewrap"><table><tr><th>Step</th>${Object.keys(BUILDS).map((b) => `<th>${b}</th>`).join("")}</tr>${Object.keys(OPTIONS).map((k) => `<tr><td>${OPT_LABEL[k]}</td>${Object.values(BUILDS).map((b) => `<td class="small">${esc(OPTIONS[k].find(([v]) => String(v) === String(b[k]))[1])}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("sxv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("sxv-filter").onchange = () => { onlyBad = $("sxv-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("sxv-c-" + k).onchange = () => { custom[k] = $("sxv-c-" + k).value; render(); }));
    render();
  });
})();
