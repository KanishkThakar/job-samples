/* Portrait input and identity test set (demo). Sixteen synthetic selfies drawn in code (cartoon shapes, no real
   people), each with a planted problem and a hand-set accept / fix / retake call; an input gate that measures
   sharpness, backlight, glare, blockiness, face count and crop from the pixels; and eight before and after pairs from
   one invented company where skin tone, face shape, hair, crop and background are measured in CIELAB.
   All people, colours and settings are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const W = 96, H = 120;
  const SKIN = { light: [0.93, 0.78, 0.68], medium: [0.8, 0.6, 0.46], tan: [0.68, 0.48, 0.34], dark: [0.45, 0.3, 0.21], deep: [0.3, 0.2, 0.14] };
  const HAIR = { black: [0.07, 0.06, 0.06], brown: [0.32, 0.21, 0.12], blond: [0.8, 0.68, 0.42], gray: [0.64, 0.64, 0.66], auburn: [0.52, 0.23, 0.12] };
  const WALL = { white: [0.93, 0.93, 0.92], teal: [0.46, 0.62, 0.63], green: [0.55, 0.7, 0.52], blue: [0.55, 0.66, 0.82], gray: [0.62, 0.63, 0.65] };
  const PRESET = { bg: [0.84, 0.86, 0.89], outfit: [0.15, 0.19, 0.29], ry: 22, top: 0.1 };
  const IDEAL = [0.78, 0.58, 0.45]; // the single "nice skin" target a naive retouch pulls every face toward
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), mul = (a, k) => a.map((v) => v * k);
  const inE = (X, Y, cx, cy, rx, ry) => ((X - cx) / rx) ** 2 + ((Y - cy) / ry) ** 2;

  // ---- colour science (standard sRGB D65 to CIELAB, and CIE76 colour difference) ----
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  function lab(rgb) {
    const [r, g, b] = rgb.map((v) => lin(Math.min(1, Math.max(0, v))));
    const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
    const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  }
  const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

  // ---- drawing a synthetic person (cartoon shapes only) ----
  const capOf = (p, cy, ry) => (p.style === "tall" ? { cy: cy - 0.6 * ry, ry: 1.45 * ry } : { cy: cy - 0.35 * ry, ry: 0.85 * ry });
  const headTop = (p, cy, ry) => { const c = capOf(p, cy, ry); return c.cy - c.ry; };
  function person(p, g, X, Y) {
    const { cx, cy, rx, ry } = g, L = g.light == null ? 1 : g.light; let col = null;
    if (inE(X, Y, cx, cy + 2.45 * ry, 2.7 * rx, 1.15 * ry) < 1) col = g.outfit;
    if (Math.abs(X - cx) < 0.42 * rx && Y > cy + 0.5 * ry && Y < cy + 1.8 * ry) col = mul(p.skin, 0.72);
    if (p.style === "long" && inE(X, Y, cx, cy + 0.25 * ry, 1.3 * rx, 1.3 * ry) < 1 && Y < cy + 1.4 * ry) col = p.hair;
    const r2 = inE(X, Y, cx, cy, rx, ry);
    if (r2 < 1) {
      col = mul(p.skin, 1 - 0.06 * r2);
      for (const s of [-1, 1]) {
        const ex = cx + s * 0.38 * rx, ey = cy - 0.15 * ry;
        if (inE(X, Y, ex, ey, 0.12 * rx, 0.07 * ry) < 1) col = [0.1, 0.08, 0.08];
        if (p.glasses) { const e = inE(X, Y, ex, ey, 0.26 * rx, 0.16 * ry); if (e < 1 && e > 0.7) col = [0.1, 0.1, 0.12];
          if (g.glare === "big" && inE(X, Y, ex + 0.03 * rx, ey - 0.02 * ry, 0.2 * rx, 0.12 * ry) < 1) col = [1, 1, 1];
          if (g.glare === "small" && s === 1 && inE(X, Y, ex + 0.12 * rx, ey - 0.08 * ry, 0.05 * rx, 0.03 * ry) < 1) col = [1, 1, 1]; }
      }
      if (inE(X, Y, cx, cy + 0.5 * ry, 0.25 * rx, 0.045 * ry) < 1) col = [p.skin[0] * 0.7, p.skin[1] * 0.45, p.skin[2] * 0.45];
    }
    const c = capOf(p, cy, ry);
    if (inE(X, Y, cx, c.cy, 1.1 * rx, c.ry) < 1 && Y < cy - 0.55 * ry) col = p.hair;
    return col && (col[0] === 1 && col[1] === 1 ? col : mul(col, L));
  }
  // A scene: one person plus background, optional second face and the camera problems applied afterwards.
  function draw(p, sc) {
    const img = new Float32Array(W * H * 3), f = sc.lowres || 1;
    const g = { cx: sc.cx, cy: sc.cy, rx: sc.ry * p.wide, ry: sc.ry, light: sc.light, glare: sc.glare, outfit: sc.outfit || [0.35, 0.36, 0.4] };
    const wall = mix(sc.wallRGB || WALL[sc.wall], [1, 1, 1], sc.backlight || 0);
    const at = (X, Y) => { let c = wall; if (sc.second) { const s = sc.second; c = person(s.p, { cx: s.cx, cy: s.cy, rx: s.ry * s.p.wide, ry: s.ry, light: sc.light, outfit: [0.5, 0.3, 0.3] }, X, Y) || c; } return person(p, g, X, Y) || c; };
    const SS = f > 1 ? [[0.5, 0.5]] : [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]; // 2×2 anti-aliasing
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = [0, 0, 0]; for (const [ox, oy] of SS) { const v = at(Math.floor(x / f) * f + (f > 1 ? f / 2 : ox), Math.floor(y / f) * f + (f > 1 ? f / 2 : oy)); c[0] += v[0] / SS.length; c[1] += v[1] / SS.length; c[2] += v[2] / SS.length; }
      img.set(c, 3 * (y * W + x));
    }
    if (sc.blur) for (let pass = 0; pass < 2; pass++) for (const dir of [1, W]) { const src = img.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let ch = 0; ch < 3; ch++) { let s = 0, n = 0; for (let k = -sc.blur; k <= sc.blur; k++) { const xx = dir === 1 ? x + k : x, yy = dir === 1 ? y : y + k; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; s += src[3 * (yy * W + xx) + ch]; n++; } img[3 * (y * W + x) + ch] = s / n; } }
    const r = rng(sc.seed || 1); for (let i = 0; i < img.length; i++) img[i] += (sc.noise == null ? 0.012 : sc.noise) * gauss(r);
    if (sc.jpeg) { const lv = sc.jpeg > 0.5 ? 10 : 64; for (let by = 0; by < H; by += 8) for (let bx = 0; bx < W; bx += 8) for (let ch = 0; ch < 3; ch++) { let m = 0; for (let y = by; y < by + 8; y++) for (let x = bx; x < bx + 8; x++) m += img[3 * (y * W + x) + ch]; m /= 64; for (let y = by; y < by + 8; y++) for (let x = bx; x < bx + 8; x++) { const i = 3 * (y * W + x) + ch; img[i] = Math.round((img[i] + (m - img[i]) * sc.jpeg) * lv) / lv; } } }
    for (let i = 0; i < img.length; i++) img[i] = Math.min(1, Math.max(0, img[i]));
    // Face boxes as a (synthetic) face detector would report them, clipped to the frame.
    const box = (cx, cy, rx, ry) => ({ x0: cx - rx, y0: cy - ry, x1: cx + rx, y1: cy + ry, cut: cy + ry > H - 1 });
    const faces = [box(g.cx, g.cy, g.rx, g.ry)]; if (sc.second) faces.push(box(sc.second.cx, sc.second.cy, sc.second.ry * sc.second.p.wide, sc.second.ry));
    return { img, g, faces, sc, p };
  }
  const px = (im, x, y) => { x = Math.max(0, Math.min(W - 1, Math.round(x))); y = Math.max(0, Math.min(H - 1, Math.round(y))); const i = 3 * (y * W + x); return [im[i], im[i + 1], im[i + 2]]; };
  const patch = (im, x0, y0, x1, y1) => { const s = [0, 0, 0]; let n = 0; for (let y = Math.max(0, Math.round(y0)); y <= Math.min(H - 1, Math.round(y1)); y++) for (let x = Math.max(0, Math.round(x0)); x <= Math.min(W - 1, Math.round(x1)); x++) { const c = px(im, x, y); s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; n++; } return n ? s.map((v) => v / n) : [0, 0, 0]; };

  // ---- input gate: measurements taken from the pixels ----
  function measure(D) {
    const im = D.img, { cx, cy, rx, ry } = D.g, f = D.faces[0];
    const x0 = Math.max(1, Math.round(f.x0)), x1 = Math.min(W - 2, Math.round(f.x1)), y0 = Math.max(1, Math.round(f.y0)), y1 = Math.min(H - 2, Math.round(f.y1));
    let s = 0, s2 = 0, n = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const v = 4 * lum(px(im, x, y)) - lum(px(im, x - 1, y)) - lum(px(im, x + 1, y)) - lum(px(im, x, y - 1)) - lum(px(im, x, y + 1)); s += v; s2 += v * v; n++; }
    const sharp = 1000 * (s2 / n - (s / n) ** 2);
    const cheek = mix(patch(im, cx - 0.6 * rx, cy + 0.05 * ry, cx - 0.3 * rx, cy + 0.3 * ry), patch(im, cx + 0.3 * rx, cy + 0.05 * ry, cx + 0.6 * rx, cy + 0.3 * ry), 0.5);
    const bg = mix(patch(im, 0, 0, 9, 9), patch(im, W - 10, 0, W - 1, 9), 0.5);
    const backlight = lum(bg) / Math.max(0.02, lum(cheek));
    let clip = 0; for (let y = 0; y < 10; y++) for (const x of [0, 2, 4, 6, 8, W - 9, W - 7, W - 5, W - 3, W - 1]) if (lum(px(im, x, y)) > 0.97) clip++; const bgClip = clip / 100;
    let gl = 0, gn = 0; for (let y = Math.round(cy - 0.32 * ry); y <= Math.round(cy + 0.02 * ry); y++) for (let x = Math.round(cx - 0.68 * rx); x <= Math.round(cx + 0.68 * rx); x++) { gn++; if (lum(px(im, x, y)) > 0.9) gl++; }
    let bd = 0, bn = 0, id = 0, inn = 0; for (let y = 0; y < H; y++) for (let x = 0; x + 1 < W; x++) { const d = Math.abs(lum(px(im, x + 1, y)) - lum(px(im, x, y))); if (x % 8 === 7) { bd += d; bn++; } else { id += d; inn++; } }
    for (let x = 0; x < W; x++) for (let y = 0; y + 1 < H; y++) { const d = Math.abs(lum(px(im, x, y + 1)) - lum(px(im, x, y))); if (y % 8 === 7) { bd += d; bn++; } else { id += d; inn++; } }
    const area = (b) => Math.max(0, Math.min(W, b.x1) - Math.max(0, b.x0)) * Math.max(0, Math.min(H, b.y1) - Math.max(0, b.y0));
    const second = D.faces.length > 1 ? area(D.faces[1]) / area(f) : 0;
    return { sharp, backlight, bgClip, glare: gl / gn, block: (bd / bn) / (id / inn), second, faces: D.faces.length, chinCut: f.cut, src: D.sc.src || 1080 };
  }
  const ORDER = { accept: 0, fix: 1, retake: 2 };
  function gate(m, c) {
    const why = []; const hit = (act, t) => why.push([act, t]);
    if (m.src < c.min_short_side) hit("retake", `source is ${m.src} px on the short side (< ${c.min_short_side})`);
    if (c.chin_in_frame && m.chinCut) hit("retake", "chin is outside the frame");
    if (m.faces > 1) { if (c.second_face === "any" || m.second >= c.second_face_retake_ratio) hit("retake", `second face, ${(100 * m.second).toFixed(0)}% the size of the main face`); else hit("fix", `small second face (${(100 * m.second).toFixed(0)}%), removed with the background`); }
    if (m.sharp < c.blur_retake) hit("retake", `sharpness ${m.sharp.toFixed(2)} < ${c.blur_retake}`); else if (m.sharp < c.blur_fix) hit("fix", `sharpness ${m.sharp.toFixed(2)} < ${c.blur_fix}, sharpen`);
    if (c.backlight_needs_clipped_bg && m.bgClip < 0.5) { /* background not blown out: a dark face on a bright wall is not backlight */ }
    else if (m.backlight > c.backlight_retake) hit("retake", `background ${m.backlight.toFixed(2)}× brighter than the face`); else if (m.backlight > c.backlight_fix) hit("fix", `backlight ${m.backlight.toFixed(2)}×, relight the face`);
    if (c.glare_retake != null && m.glare > c.glare_retake) hit("retake", `${(100 * m.glare).toFixed(1)}% of the eye area is blown out`);
    if (c.block_retake != null && m.block > c.block_retake) hit("retake", `8×8 blockiness ${m.block.toFixed(2)} > ${c.block_retake}`);
    const act = why.reduce((a, [w]) => (ORDER[w] > ORDER[a] ? w : a), "accept");
    return { act, why };
  }

  // ---- the sixteen test selfies ----
  const P = (skin, hair, style, wide, glasses) => ({ skin: SKIN[skin], hair: HAIR[hair], style, wide, glasses, skinName: skin, hairName: hair });
  const base = { cx: 48, cy: 54, ry: 25, light: 1, src: 1080 };
  const S = (id, title, tags, gold, p, sc, src) => ({ id, title, tags, gold, p, sc: { ...base, seed: id.charCodeAt(1) * 31 + +id.slice(1), ...sc }, source: src || "smartphone upload" });
  const SELFIES = [
    S("S01", "Clean selfie, light skin", ["clean"], "accept", P("light", "brown", "short", 0.8, false), { wall: "teal" }),
    S("S02", "Clean selfie, dark skin", ["clean"], "accept", P("dark", "black", "short", 0.82, false), { wall: "white" }),
    S("S03", "Clean, glasses without glare", ["clean", "glasses"], "accept", P("medium", "auburn", "long", 0.78, true), { wall: "gray" }, "photo booth"),
    S("S04", "Clean, deep skin tone, soft indoor light", ["clean"], "accept", P("deep", "black", "short", 0.84, false), { wall: "blue", light: 0.92 }),
    S("S05", "Slight motion blur", ["blur"], "fix", P("tan", "black", "short", 0.8, false), { wall: "teal", blur: 1 }),
    S("S06", "Strong motion blur", ["blur"], "retake", P("light", "blond", "long", 0.78, false), { wall: "green", blur: 3 }),
    S("S07", "Mild backlight from a window", ["backlight"], "fix", P("medium", "brown", "short", 0.82, false), { wall: "white", backlight: 0.7, light: 0.62 }),
    S("S08", "Strong backlight, face in shadow", ["backlight"], "retake", P("light", "gray", "short", 0.8, false), { wall: "white", backlight: 0.95, light: 0.3 }),
    S("S09", "Glare covering both lenses", ["glare", "glasses"], "retake", P("tan", "brown", "short", 0.8, true), { wall: "gray", glare: "big" }),
    S("S10", "Chin cut off at the bottom", ["crop"], "retake", P("medium", "black", "long", 0.8, false), { wall: "teal", cy: 96, ry: 28 }),
    S("S11", "Colleague far behind, small", ["second face"], "fix", P("dark", "black", "short", 0.8, false), { wall: "white", second: { p: P("light", "brown", "short", 0.8, false), cx: 84, cy: 22, ry: 6 } }),
    S("S12", "Second person close beside", ["second face"], "retake", P("light", "auburn", "long", 0.78, false), { wall: "blue", cx: 40, second: { p: P("tan", "black", "short", 0.82, false), cx: 82, cy: 56, ry: 21 } }),
    S("S13", "Old low-resolution photo", ["low resolution"], "retake", P("medium", "gray", "short", 0.84, true), { wall: "gray", lowres: 4, src: 240 }, "existing photo"),
    S("S14", "Heavily compressed old photo", ["compression"], "retake", P("tan", "brown", "long", 0.78, false), { wall: "green", jpeg: 0.85 }, "existing photo"),
    S("S15", "Lightly compressed upload (fine)", ["compression"], "accept", P("light", "black", "short", 0.8, false), { wall: "teal", jpeg: 0.25 }),
    S("S16", "Small highlight on one lens (fine)", ["glare", "glasses"], "accept", P("dark", "black", "short", 0.82, true), { wall: "white", glare: "small" }, "photo booth"),
  ];
  SELFIES.forEach((s) => { s.D = draw(s.p, s.sc); s.m = measure(s.D); });

  // ---- one invented company set: eight accepted selfies and their finished portraits ----
  const TEAM = [
    ["E01", P("light", "blond", "short", 0.8, false), "teal"], ["E02", P("deep", "black", "tall", 0.86, false), "white"],
    ["E03", P("medium", "brown", "long", 0.78, true), "green"], ["E04", P("dark", "black", "short", 0.9, false), "blue"],
    ["E05", P("tan", "auburn", "long", 0.8, false), "gray"], ["E06", P("light", "gray", "short", 0.88, true), "white"],
    ["E07", P("dark", "brown", "short", 0.8, false), "teal"], ["E08", P("medium", "black", "short", 0.82, false), "blue"],
  ].map(([id, p, wall], i) => ({ id, p, wall, before: draw(p, { ...base, wall, seed: 500 + i }) }));
  function finish(t, f, seed) {
    const ry = PRESET.ry, top = PRESET.top * H;
    const cy = f.crop === "head" ? top + (ry * 1.2 + (headTop(t.p, 0, ry) < -1.21 * ry ? -headTop(t.p, 0, ry) - 1.2 * ry : 0)) : top + 1.2 * ry;
    const p = { ...t.p, skin: mix(t.p.skin, IDEAL, f.skin_blend), wide: t.p.wide >= 0.86 ? t.p.wide * (1 - f.slim_wide) : t.p.wide };
    return draw(p, { cx: 48, cy, ry, light: 1, wallRGB: mix(PRESET.bg, WALL[t.wall], f.bg_leak), outfit: PRESET.outfit, noise: 0.006, seed });
  }
  // Identity and consistency measurements, all from pixels.
  function faceStats(D) {
    const im = D.img, { cx, cy, rx, ry } = D.g;
    const skin = mix(patch(im, cx - 0.6 * rx, cy + 0.05 * ry, cx - 0.3 * rx, cy + 0.3 * ry), patch(im, cx + 0.3 * rx, cy + 0.05 * ry, cx + 0.6 * rx, cy + 0.3 * ry), 0.5);
    const d = (x, y) => dE(patch(im, x - 1, y - 1, x + 1, y + 1), skin), TH = 8; // 3×3 mean so sensor noise does not end the walk early
    // Walk from inside the face until the colour leaves the skin tone, then place the edge between pixels (sub-pixel).
    const edge = (x, y, dx, dy) => { let k = 0; while (k < 80) { const x2 = x + (k + 1) * dx, y2 = y + (k + 1) * dy; if (x2 < 0 || y2 < 0 || x2 > W - 1 || y2 > H - 1) return k; const a = d(x + k * dx, y + k * dy), b = d(x2, y2); if (b >= TH) return k + Math.max(0, Math.min(1, (TH - a) / Math.max(1e-6, b - a))); k++; } return k; };
    const yr = Math.round(cy + 0.15 * ry), x0 = Math.round(cx), xb = Math.round(cx + 0.5 * rx);
    const width = edge(x0, yr, -1, 0) + edge(x0, yr, 1, 0), height = edge(x0, yr, 0, -1) + edge(xb, yr, 0, 1);
    const hairTopY = cy - 0.55 * ry - 0.12 * ry;
    const hair = patch(im, cx - 0.3 * rx, hairTopY - 0.35 * ry, cx + 0.3 * rx, hairTopY);
    return { skin, shape: width / height, hair };
  }
  function setStats(D) {
    const im = D.img, bg = mix(patch(im, 0, 0, 5, 5), patch(im, W - 6, 0, W - 1, 5), 0.5);
    let y = 0; while (y < H - 1 && dE(px(im, D.g.cx, y), bg) < 10) y++;
    return { bg, bgDE: dE(bg, PRESET.bg), topMargin: y / H };
  }
  const LIM = { skin: 5, shape: 5, hair: 8, bg: 3, top: [0.06, 0.14] };
  function runTeam(f) {
    return TEAM.map((t, i) => {
      const after = finish(t, f, 900 + i), b = faceStats(t.before), a = faceStats(after), s = setStats(after);
      const r = { t, after, skinDE: dE(a.skin, b.skin), shapePct: 100 * (a.shape / b.shape - 1), hairDE: dE(a.hair, b.hair), bgDE: s.bgDE, top: s.topMargin };
      r.fails = [r.skinDE > LIM.skin ? "skin tone" : "", Math.abs(r.shapePct) > LIM.shape ? "face shape" : "", r.hairDE > LIM.hair ? "hair" : "", r.bgDE > LIM.bg ? "background" : "", r.top < LIM.top[0] || r.top > LIM.top[1] ? "crop" : ""].filter(Boolean);
      return r;
    });
  }

  // ---- two synthetic pipeline versions: gate thresholds plus finishing behaviour ----
  const VERSIONS = {
    "Pipeline v1 (synthetic)": { gate: { min_short_side: 600, chin_in_frame: true, second_face: "any", second_face_retake_ratio: 0, blur_retake: 1.5, blur_fix: 4, backlight_fix: 1.6, backlight_retake: 3.5, backlight_needs_clipped_bg: false, glare_retake: null, block_retake: null },
      finish: { skin_blend: 0.2, bg_leak: 0.2, crop: "head", slim_wide: 0 } },
    "Pipeline v2 (synthetic)": { gate: { min_short_side: 600, chin_in_frame: true, second_face: "ratio", second_face_retake_ratio: 0.25, blur_retake: 1.5, blur_fix: 6, backlight_fix: 1.6, backlight_retake: 3.5, backlight_needs_clipped_bg: true, glare_retake: 0.05, block_retake: 1.8 },
      finish: { skin_blend: 0.03, bg_leak: 0, crop: "face", slim_wide: 0.1 } },
  };
  function scoreGate(cfg) {
    const rows = SELFIES.map((s) => { const d = cfg.decisions && cfg.decisions[s.id] ? { act: String(cfg.decisions[s.id]).toLowerCase(), why: [["", "decision pasted in"]] } : gate(s.m, cfg.gate); return { s, ...d, ok: d.act === s.gold }; });
    const L = ["accept", "fix", "retake"], M = L.map(() => L.map(() => 0)); rows.forEach((r) => { const i = L.indexOf(r.s.gold), j = L.indexOf(r.act); if (i >= 0 && j >= 0) M[i][j]++; });
    return { rows, M, L, ok: rows.filter((r) => r.ok).length, letThrough: rows.filter((r) => r.s.gold === "retake" && r.act !== "retake").length, wrongRetake: rows.filter((r) => r.s.gold !== "retake" && r.act === "retake").length };
  }

  // ---- rendering ----
  const IMG = {}; let imgN = 0;
  const cv = (D, label) => { const k = "i" + imgN++; IMG[k] = D.img; return `<canvas class="bpt-c" width="${W}" height="${H}" data-k="${k}" role="img" aria-label="${esc(label)}"></canvas>`; };
  function paint(root) {
    if (!root.querySelectorAll) return;
    root.querySelectorAll("canvas[data-k]").forEach((c) => { const im = IMG[c.dataset.k]; const ctx = c.getContext && c.getContext("2d"); if (!im || !ctx) return; const d = ctx.createImageData(W, H); for (let i = 0, j = 0; i < im.length; i += 3, j += 4) { d.data[j] = 255 * im[i]; d.data[j + 1] = 255 * im[i + 1]; d.data[j + 2] = 255 * im[i + 2]; d.data[j + 3] = 255; } ctx.putImageData(d, 0, 0); });
  }
  const pill = (a) => `<span class="pill ${a === "accept" ? "good" : a === "fix" ? "warn" : "bad"}">${esc(a)}</span>`;
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(VERSIONS); let cur = names[0], cfg = VERSIONS[cur];
    function render() {
      imgN = 0; for (const k in IMG) delete IMG[k];
      const g = scoreGate(cfg);
      $("bpt-gate-sum").innerHTML = `<div class="grid3"><div class="card"><div class="label">Selfies decided right</div><div class="stat">${g.ok}/${SELFIES.length}</div><div class="note">accept, fix or retake, against the hand-set call${cfg !== VERSIONS[names[0]] ? (() => { const b = scoreGate(VERSIONS[names[0]]).rows; const fx = g.rows.filter((r, i) => r.ok && !b[i].ok).length, br = g.rows.filter((r, i) => !r.ok && b[i].ok); return `. Against v1: ${fx} fixed, ${br.length} newly wrong${br.length ? " (" + br.map((r) => r.s.id).join(", ") + ")" : ""}`; })() : ""}</div></div>
        <div class="card"><div class="label">Bad selfies let through</div><div class="stat" style="color:${g.letThrough ? "var(--bad)" : "var(--good)"}">${g.letThrough}</div><div class="note">should be a retake, went on to editing</div></div>
        <div class="card"><div class="label">Good selfies sent back</div><div class="stat" style="color:${g.wrongRetake ? "var(--bad)" : "var(--good)"}">${g.wrongRetake}</div><div class="note">the employee is asked for a new photo for no reason</div></div></div>
        <div class="tablewrap" style="margin-top:12px"><table><tr><th>Hand-set call ↓ / pipeline →</th>${g.L.map((l) => `<th>${l}</th>`).join("")}</tr>${g.L.map((l, i) => `<tr><th>${l}</th>${g.M[i].map((v, j) => `<td class="mono" style="${i === j ? "background:var(--good-soft)" : v ? "background:var(--bad-soft)" : ""}">${v}</td>`).join("")}</tr>`).join("")}</table></div>`;
      $("bpt-gate").innerHTML = `<div class="bpt-grid">${g.rows.map((r) => `<div class="case ${r.ok ? "pass" : "fail"}">${cv(r.s.D, r.s.title)}<div class="meta">${r.s.id} · ${esc(r.s.source)} · ${r.s.tags.map(esc).join(", ")}</div><div class="small"><b>${esc(r.s.title)}</b></div>
        <div class="small">should ${pill(r.s.gold)} got ${pill(r.act)}</div><div class="small note">${r.why.length ? r.why.map(([, t]) => esc(t)).join("; ") : "no check fired"}</div>
        <div class="small mono note">sharp ${r.s.m.sharp.toFixed(2)} · backlight ${r.s.m.backlight.toFixed(2)}× · glare ${(100 * r.s.m.glare).toFixed(1)}% · block ${r.s.m.block.toFixed(2)}</div></div>`).join("")}</div>`;
      const team = runTeam(cfg.finish), tops = team.map((r) => r.top);
      const cnt = (k) => team.filter((r) => r.fails.includes(k)).length;
      $("bpt-id-sum").innerHTML = `<div class="grid3"><div class="card"><div class="label">Portraits that still look like the person</div><div class="stat">${team.filter((r) => !r.fails.some((f) => f === "skin tone" || f === "face shape" || f === "hair")).length}/${team.length}</div><div class="note">skin ΔE ≤ ${LIM.skin}, face width-to-height change ≤ ${LIM.shape}%, hair ΔE ≤ ${LIM.hair} (CIELAB, CIE76)</div></div>
        <div class="card"><div class="label">Identity drift</div><div class="stat">${Math.max(...team.map((r) => r.skinDE)).toFixed(1)} <small>worst skin ΔE</small></div><div class="note">${cnt("skin tone")} skin tone · ${cnt("face shape")} face shape · ${cnt("hair")} hair failures</div></div>
        <div class="card"><div class="label">Consistency across the set</div><div class="stat">${(100 * (Math.max(...tops) - Math.min(...tops))).toFixed(1)}% <small>spread of head-top margin</small></div><div class="note">worst background ΔE ${Math.max(...team.map((r) => r.bgDE)).toFixed(1)} from the preset · ${cnt("crop")} crop · ${cnt("background")} background failures</div></div></div>`;
      $("bpt-id").innerHTML = `<div class="tablewrap"><table><tr><th>Employee</th><th>Selfie</th><th>Portrait</th><th>Skin ΔE</th><th>Face shape</th><th>Hair ΔE</th><th>Head-top margin</th><th>Background ΔE</th><th></th></tr>${team.map((r) => `<tr><td><b>${r.t.id}</b><div class="note small">${esc(r.t.p.skinName)} skin · ${esc(r.t.p.hairName)} ${esc(r.t.p.style)} hair${r.t.p.glasses ? " · glasses" : ""}</div></td>
        <td>${cv(r.t.before, r.t.id + " selfie")}</td><td>${cv(r.after, r.t.id + " finished portrait")}</td>
        <td class="mono"${r.fails.includes("skin tone") ? ' style="color:var(--bad)"' : ""}>${r.skinDE.toFixed(1)}</td><td class="mono"${r.fails.includes("face shape") ? ' style="color:var(--bad)"' : ""}>${r.shapePct >= 0 ? "+" : ""}${r.shapePct.toFixed(1)}%</td>
        <td class="mono"${r.fails.includes("hair") ? ' style="color:var(--bad)"' : ""}>${r.hairDE.toFixed(1)}</td><td class="mono"${r.fails.includes("crop") ? ' style="color:var(--bad)"' : ""}>${(100 * r.top).toFixed(1)}%</td>
        <td class="mono"${r.fails.includes("background") ? ' style="color:var(--bad)"' : ""}>${r.bgDE.toFixed(1)}</td><td>${r.fails.length ? r.fails.map((f) => `<span class="pill bad">${f}</span>`).join(" ") : '<span class="pill good">ok</span>'}</td></tr>`).join("")}</table></div>`;
      paint($("bpt-gate")); paint($("bpt-id"));
      $("bpt-tabs").innerHTML = names.concat(["Edit settings"]).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
      [...$("bpt-tabs").children].forEach((b) => (b.onclick = () => { cur = b.textContent; if (VERSIONS[cur]) { cfg = VERSIONS[cur]; $("bpt-ta").value = JSON.stringify(cfg, null, 1); $("bpt-msg").textContent = ""; } else $("bpt-msg").textContent = "Change the settings below (or add \"decisions\": {\"S01\": \"accept\", ...} to score your own gate's calls), then press Score."; render(); }));
    }
    $("bpt-ta").value = JSON.stringify(cfg, null, 1);
    $("bpt-go").onclick = () => { try { const v = JSON.parse($("bpt-ta").value); if (!v.gate || !v.finish) throw new Error("expected an object with \"gate\" and \"finish\""); cfg = { gate: { ...VERSIONS[names[0]].gate, ...v.gate }, finish: { ...VERSIONS[names[0]].finish, ...v.finish }, decisions: v.decisions }; cur = "Edit settings"; $("bpt-msg").textContent = ""; render(); } catch (e) { $("bpt-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    render();
  });
})();
