/* Optimized model quality regression test set (demo). Nineteen hard cases (in-image text, hands and faces at several
   resolutions, colour-critical edits, patterned try-on garments, long lipsync clips, easy prompts), each with a base
   model output and hand marks for the defect that matters. Every optimized version is run on the set and scored
   against the base output (OCR on the text, region SSIM, CIELAB colour difference, lip-to-audio lag), next to
   latency percentiles, memory from bit width, cost per run and a Pareto front. Models, images, hardware, prices and
   degradations are invented and drawn in code. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const S = 64, FPS = 25, EASY = 0.95;
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const $ = (id) => document.getElementById(id);

  // ---------- 5x7 bitmap font: drawn into the images and reused as the OCR templates ----------
  const FONT = {};
  ("A 01110100011000111111100011000110001|B 11110100011000111110100011000111110|C 01110100011000010000100001000101110|" +
   "D 11110100011000110001100011000111110|E 11111100001000011110100001000011111|F 11111100001000011110100001000010000|" +
   "G 01110100011000010111100011000101111|H 10001100011000111111100011000110001|I 01110001000010000100001000010001110|" +
   "K 10001100101010011000101001001010001|L 10000100001000010000100001000011111|M 10001110111010110101100011000110001|" +
   "N 10001100011100110101100111000110001|O 01110100011000110001100011000101110|P 11110100011000111110100001000010000|" +
   "R 11110100011000111110101001001010001|S 01111100001000001110000010000111110|T 11111001000010000100001000010000100|" +
   "U 10001100011000110001100011000101110|0 01110100011001110101110011000101110|1 00100011000010000100001000010001110|" +
   "2 01110100010000100010001000100011111|3 11111000100010000010000011000101110|4 00010001100101010010111110001000010|" +
   "5 11111100001111000001000011000101110|6 00110010001000011110100011000101110|7 11111000010001000100010000100001000|" +
   "8 01110100011000101110100011000101110|9 01110100011000101111000010001001100|% 11000110010001000100010001001100011|" +
   "  00000000000000000000000000000000000").split("|").forEach((e) => { FONT[e[0]] = e.slice(2); });
  const GLYPHS = Object.keys(FONT);

  // ---------- drawing (each output is a 64x64 RGB image, values 0..1) ----------
  const blank = (c) => { const a = new Float32Array(S * S * 3); for (let i = 0; i < S * S; i++) a.set(c, i * 3); return a; };
  function put(a, x, y, c, al = 1) { x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= S || y >= S) return; const i = (y * S + x) * 3; for (let k = 0; k < 3; k++) a[i + k] += (c[k] - a[i + k]) * al; }
  function rect(a, x, y, w, h, c, al) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(a, i, j, c, al); }
  function oval(a, cx, cy, rx, ry, c, al) { for (let j = Math.floor(cy - ry); j <= cy + ry; j++) for (let i = Math.floor(cx - rx); i <= cx + rx; i++) { const dx = (i + 0.5 - cx) / rx, dy = (j + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) put(a, i, j, c, al); } }
  function vgrad(a, c1, c2, y0 = 0, y1 = S) { for (let j = y0; j < y1; j++) { const t = (j - y0) / Math.max(1, y1 - y0 - 1); for (let i = 0; i < S; i++) put(a, i, j, c1.map((v, k) => v + (c2[k] - v) * t)); } }
  function write(a, str, x0, y0, c, al) { [...str].forEach((ch, n) => { const g = FONT[ch]; for (let b = 0; b < 35; b++) if (g[b] === "1") put(a, x0 + n * 6 + (b % 5), y0 + Math.floor(b / 5), c, al); }); }
  function region(a, R, f) { for (let j = R[1]; j < R[1] + R[3]; j++) for (let i = R[0]; i < R[0] + R[2]; i++) if (f(i, j)) put(a, i, j, f(i, j)); }

  const sign = (bg, board, ink, str, x, y, glow) => (a) => { vgrad(a, hx(bg[0]), hx(bg[1])); rect(a, 2, y - 5, 60, 17, hx(board)); if (glow) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) write(a, str, x + dx, y + dy, hx(glow), 0.12); write(a, str, x, y, hx(ink)); };
  function hand(a) { vgrad(a, hx("#e4ebf1"), hx("#c9d4de")); const sk = hx("#e0ac8a"); oval(a, 32, 44, 12, 13, sk); [[21, 17], [26, 12], [31, 11], [36, 14]].forEach(([x, y]) => rect(a, x, y, 3, 34 - y, sk)); for (let k = 0; k < 7; k++) rect(a, 43 + Math.floor(k / 2), 40 - 2 * k, 3, 3, sk); rect(a, 20, 33, 22, 2, hx("#c98f70"), 0.5); }
  function face(a) { vgrad(a, hx("#d4dccb"), hx("#b9c4ae")); oval(a, 32, 28, 17, 18, hx("#3b2a22")); oval(a, 32, 34, 13, 16, hx("#d9a07c")); for (const x of [26, 38]) { oval(a, x, 30, 3.2, 1.8, hx("#f6f2ec")); oval(a, x, 30, 1.2, 1.5, hx("#2a1d16")); rect(a, x - 3, 26, 6, 1, hx("#4a3428")); } rect(a, 31, 32, 2, 5, hx("#c48a68")); rect(a, 28, 41, 8, 2, hx("#a8454a")); }
  function room(wall, floor) { return (a) => { a.set(blank(hx(wall))); rect(a, 0, 46, 64, 18, hx(floor)); }; }
  const garment = (pat) => (a) => { vgrad(a, hx("#eeeae4"), hx("#d8d2c8")); oval(a, 32, 12, 7, 8, hx("#c58f6c")); rect(a, 18, 22, 28, 30, hx("#ffffff")); rect(a, 12, 22, 6, 18, hx("#ffffff")); rect(a, 46, 22, 6, 18, hx("#ffffff")); region(a, [12, 22, 40, 30], (i, j) => ((i >= 18 && i < 46) || j < 40) && pat(i, j)); rect(a, 20, 52, 24, 12, hx("#3c4150")); };

  const C = (id, tag, task, res, prompt, draw, mark) => ({ id, tag, task, res, prompt, draw, mark });
  const CASES = [
    C("T1", "text", "text-to-image", 1024, "Storefront at 8 am, painted sign that reads KAFE MILO", (a) => { sign(["#f3d9b1", "#c98f5a"], "#2b2f3a", "#f4ecd8", "KAFE MILO", 6, 26)(a); rect(a, 0, 44, 64, 20, hx("#8a5a3c")); rect(a, 26, 48, 12, 16, hx("#3a2a20")); }, { kind: "text", text: "KAFE MILO", x: 6, y: 26 }),
    C("T2", "text", "text-to-image", 1024, "Shop window poster, red letters SALE 40% on white", sign(["#dfe4ea", "#c4ccd6"], "#fafafa", "#c8202a", "SALE 40%", 9, 28), { kind: "text", text: "SALE 40%", x: 9, y: 28 }),
    C("T3", "text", "text-to-image", 2048, "Close-up of a crate label printed LOT 9071B, soft grey ink", sign(["#cfcbc3", "#b8b3a9"], "#e8e6e0", "#8f8a80", "LOT 9071B", 6, 30), { kind: "text", text: "LOT 9071B", x: 6, y: 30 }),
    C("T4", "text", "text-to-image", 1024, "Neon sign NIGHT RUN over a dark street", sign(["#14121f", "#241c33"], "#1b1726", "#ff6ad5", "NIGHT RUN", 6, 27, "#ff6ad5"), { kind: "text", text: "NIGHT RUN", x: 6, y: 27 }),
    C("H1", "anatomy", "text-to-image", 512, "Open hand waving, plain background (512 px)", hand, { kind: "anatomy", label: "five separate fingers", r: [19, 10, 30, 26] }),
    C("H2", "anatomy", "text-to-image", 1024, "Open hand waving, plain background (1024 px)", hand, { kind: "anatomy", label: "five separate fingers", r: [19, 10, 30, 26] }),
    C("H3", "anatomy", "text-to-image", 2048, "Open hand waving, plain background (2048 px)", hand, { kind: "anatomy", label: "five separate fingers", r: [19, 10, 30, 26] }),
    C("F1", "anatomy", "text-to-image", 1024, "Head-and-shoulders portrait, neutral light (1024 px)", face, { kind: "anatomy", label: "eyes, brows and mouth", r: [20, 24, 24, 22] }),
    C("F2", "anatomy", "text-to-image", 2048, "Head-and-shoulders portrait, neutral light (2048 px)", face, { kind: "anatomy", label: "eyes, brows and mouth", r: [20, 24, 24, 22] }),
    C("E1", "colour", "image-to-image", 1024, "Edit: recolour the sofa teal, keep the red cushion exactly as it is", (a) => { room("#ece4d8", "#b8977a")(a); rect(a, 8, 28, 48, 18, hx("#1f7a7a")); rect(a, 6, 24, 6, 22, hx("#1a6a6a")); rect(a, 52, 24, 6, 22, hx("#1a6a6a")); rect(a, 36, 28, 11, 10, hx("#c22f3a")); }, { kind: "colour", label: "red cushion", r: [37, 29, 9, 8] }),
    C("E2", "colour", "image-to-image", 1024, "Edit: swap the background for a grey studio, keep the orange bottle", (a) => { vgrad(a, hx("#9a9ca0"), hx("#cfd1d4")); rect(a, 26, 20, 12, 34, hx("#f07a1a")); rect(a, 29, 12, 6, 8, hx("#2c2c2c")); rect(a, 28, 30, 8, 10, hx("#fff4e0")); }, { kind: "colour", label: "orange bottle body", r: [26, 42, 12, 11] }),
    C("E3", "colour", "image-to-image", 1024, "Edit: brighten the room, keep the sage wall paint", (a) => { room("#9caf88", "#c9b08e")(a); rect(a, 38, 8, 18, 22, hx("#f4f6f0")); rect(a, 46, 8, 2, 22, hx("#7d8c6c")); }, { kind: "colour", label: "sage wall", r: [4, 6, 28, 30] }),
    C("G1", "garment", "image-to-image", 1024, "Try-on: model wearing the navy striped shirt from the product photo", garment((i, j) => (j % 4 < 2 ? hx("#1e2a52") : null)), { kind: "pattern", label: "2 px navy stripes", r: [20, 24, 24, 16] }),
    C("G2", "garment", "image-to-image", 1024, "Try-on: model wearing the red gingham shirt from the product photo", garment((i, j) => { const u = (i >> 2) & 1, v = (j >> 2) & 1; return u && v ? hx("#b3202c") : u || v ? hx("#e08a90") : null; }), { kind: "pattern", label: "4 px gingham checks", r: [20, 24, 24, 16] }),
    C("G3", "garment", "image-to-image", 1024, "Try-on: model wearing the green polka-dot shirt from the product photo", garment((i, j) => { const dx = (i % 6) - 2.5, dy = (j % 6) - 2.5; return dx * dx + dy * dy < 3.2 ? hx("#ffffff") : hx("#2f7d4f"); }), { kind: "pattern", label: "polka dots", r: [20, 24, 24, 16] }),
    C("L1", "lipsync", "video-to-video", 0, "Lipsync: 6 s talking-head clip, new voice track", null, { kind: "sync", dur: 6 }),
    C("L2", "lipsync", "video-to-video", 0, "Lipsync: 24 s talking-head clip, new voice track", null, { kind: "sync", dur: 24 }),
    C("Z1", "easy", "text-to-image", 1024, "Clear sky over a flat horizon", (a) => { vgrad(a, hx("#5d8fd6"), hx("#bcd6f2"), 0, 40); vgrad(a, hx("#8a9a6a"), hx("#6c7a50"), 40, 64); }, { kind: "same" }),
    C("Z2", "easy", "text-to-image", 1024, "One red ball on a white table", (a) => { a.set(blank(hx("#f4f3ef"))); oval(a, 32, 50, 14, 4, hx("#d6d3cb")); oval(a, 32, 36, 12, 12, hx("#cc3333")); oval(a, 28, 31, 3, 2.5, hx("#e88a8a")); }, { kind: "same" }),
  ];
  const TAGS = { text: "In-image text", anatomy: "Hands and faces", colour: "Colour-critical edits", garment: "Patterned garments", lipsync: "Long lipsync clips", easy: "Easy prompts (should look the same)" };
  CASES.forEach((c) => { if (c.draw) { c.base = blank([1, 1, 1]); c.draw(c.base); } });

  // ---------- optimized versions: compression recipes (invented) ----------
  const VERSIONS = [
    { name: "Base", bits: 16, prune: 0, cache: 1, steps: 28 },
    { name: "v1", bits: 8, prune: 0, cache: 2, steps: 28 },
    { name: "v2", bits: 4, prune: 0.3, cache: 3, steps: 28 },
    { name: "v3", bits: 8, prune: 0, cache: 1, steps: 8 },
  ];
  const recipe = (v) => v.name === "Base" ? "bf16, 28 steps (reference)" : [v.bits === 16 ? "bf16" : `int${v.bits} weights`, v.prune ? `${Math.round(v.prune * 100)}% pruned` : "", v.cache > 1 ? `cache reuse every ${v.cache} steps` : "", v.steps < 28 ? `distilled to ${v.steps} steps` : ""].filter(Boolean).join(" + ");

  // Planted degradations. Their strength follows the recipe and the case resolution; the metrics measured on the
  // result are real. Warp: structure moves (worse with pruning and int4, grows with resolution squared). Blur: fine
  // detail lost (distillation, pruning). Colour shift: cache reuse. Noise: weight quantization (2x2 blocks at int4).
  const BLUR = { 28: 0, 16: 0.25, 8: 0.6, 4: 0.85 }, NOISE = { 16: 0.002, 8: 0.005, 4: 0.008 };
  function sample(a, x, y, k) { x = Math.min(S - 1, Math.max(0, x)); y = Math.min(S - 1, Math.max(0, y)); const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(S - 1, x0 + 1), y1 = Math.min(S - 1, y0 + 1), fx = x - x0, fy = y - y0, g = (i, j) => a[(j * S + i) * 3 + k]; return (g(x0, y0) * (1 - fx) + g(x1, y0) * fx) * (1 - fy) + (g(x0, y1) * (1 - fx) + g(x1, y1) * fx) * fy; }
  function warp(a, w) { const o = new Float32Array(a.length); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) for (let k = 0; k < 3; k++) o[(j * S + i) * 3 + k] = sample(a, i + w * Math.sin((2 * Math.PI * j) / 7), j + 0.5 * w * Math.sin((2 * Math.PI * i) / 9), k); return o; }
  function blur(a) { const o = new Float32Array(a.length); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) for (let k = 0; k < 3; k++) { let s = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) s += a[(Math.min(S - 1, Math.max(0, j + dj)) * S + Math.min(S - 1, Math.max(0, i + di))) * 3 + k]; o[(j * S + i) * 3 + k] = s / 9; } return o; }
  function degrade(c, v, seed) {
    const rf = c.res / 1024, r = rng(seed);
    const w = Math.max(0, (2 * v.prune + (v.bits === 4 ? 0.4 : 0)) * (rf * rf - 0.75));
    const a = w > 0.01 ? warp(c.base, w) : Float32Array.from(c.base);
    const b = Math.min(0.9, BLUR[v.steps] + v.prune * 0.3 * rf);
    if (b > 0) { const bl = blur(a); for (let i = 0; i < a.length; i++) a[i] += (bl[i] - a[i]) * b; }
    const d = (v.cache - 1) * 0.013, dir = [1, -0.3, -0.75], sd = NOISE[v.bits], blk = v.bits === 4 ? 2 : 1;
    for (let y = 0; y < S; y += blk) for (let x = 0; x < S; x += blk) for (let k = 0; k < 3; k++) { const n = gauss(r) * sd; for (let j = y; j < y + blk; j++) for (let i = x; i < x + blk; i++) { const p = (j * S + i) * 3 + k; a[p] = clamp01(a[p] + d * dir[k] + n); } }
    return a;
  }

  // ---------- metrics ----------
  const lum = (a) => { const y = new Float32Array(S * S); for (let i = 0; i < S * S; i++) y[i] = 0.299 * a[3 * i] + 0.587 * a[3 * i + 1] + 0.114 * a[3 * i + 2]; return y; };
  // SSIM on luma, 8x8 uniform windows with stride 4 inside the region R = [x, y, w, h]; C1 = (0.01)^2, C2 = (0.03)^2.
  function ssim(A, B, R = [0, 0, S, S]) {
    const [rx, ry, rw, rh] = R, win = Math.min(8, rw, rh), st = Math.max(1, win >> 1), C1 = 1e-4, C2 = 9e-4, n = win * win; let sum = 0, cnt = 0;
    for (let y0 = ry; y0 + win <= ry + rh; y0 += st) for (let x0 = rx; x0 + win <= rx + rw; x0 += st) {
      let ma = 0, mb = 0; for (let j = y0; j < y0 + win; j++) for (let i = x0; i < x0 + win; i++) { ma += A[j * S + i]; mb += B[j * S + i]; } ma /= n; mb /= n;
      let va = 0, vb = 0, cv = 0; for (let j = y0; j < y0 + win; j++) for (let i = x0; i < x0 + win; i++) { const da = A[j * S + i] - ma, db = B[j * S + i] - mb; va += da * da; vb += db * db; cv += da * db; } va /= n; vb /= n; cv /= n;
      sum += ((2 * ma * mb + C1) * (2 * cv + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2)); cnt++;
    }
    return sum / cnt;
  }
  function psnr(a, b) { let m = 0; for (let i = 0; i < a.length; i++) m += (a[i] - b[i]) ** 2; m /= a.length; return m === 0 ? Infinity : 10 * Math.log10(1 / m); }
  // sRGB (D65) to CIELAB; colour difference is CIE76 delta E (Euclidean distance in L*a*b*).
  function lab(r, g, b) {
    const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)), R = lin(r), G = lin(g), B = lin(b);
    const X = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047, Y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B, Z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
    const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  }
  function meanLab(a, R) { const m = [0, 0, 0]; let n = 0; for (let j = R[1]; j < R[1] + R[3]; j++) for (let i = R[0]; i < R[0] + R[2]; i++) { const p = (j * S + i) * 3, L = lab(a[p], a[p + 1], a[p + 2]); for (let k = 0; k < 3; k++) m[k] += L[k]; n++; } return m.map((v) => v / n); }
  const deltaE = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  // OCR by template matching: binarize the marked text strip at the midpoint of its luma range, pick the closest glyph per cell.
  function ocr(a, m) {
    const Y = lum(a), n = m.text.length; let lo = 1, hi = 0;
    for (let j = m.y; j < m.y + 7; j++) for (let i = m.x; i < m.x + n * 6 - 1; i++) { const v = Y[j * S + i]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    let bg = 0; for (let i = m.x; i < m.x + n * 6 - 1; i++) bg += Y[(m.y - 1) * S + i] + Y[(m.y + 7) * S + i];
    const thr = (lo + hi) / 2, bright = bg / (2 * (n * 6 - 1)) < thr; let out = ""; // background rows above and below the strip set the polarity
    for (let q = 0; q < n; q++) {
      let bits = ""; for (let b = 0; b < 35; b++) { const v = Y[(m.y + Math.floor(b / 5)) * S + m.x + q * 6 + (b % 5)]; bits += (bright ? v > thr : v < thr) ? "1" : "0"; }
      let best = " ", bd = 99; for (const g of GLYPHS) { let d = 0; for (let b = 0; b < 35; b++) if (FONT[g][b] !== bits[b]) d++; if (d < bd) { bd = d; best = g; } }
      out += best;
    }
    return out;
  }
  // Lipsync: syllable envelope of the voice track vs the mouth-open signal per frame. Lag per 2 s window (1 s hop) from the
  // peak of the normalized cross-correlation, refined with a parabola through the peak and its neighbours.
  function syllables(dur, seed) { const r = rng(seed), s = []; for (let t = 0.2; t < dur; t += 0.16 + 0.2 * r()) s.push([t, 0.5 + 0.5 * r(), 0.06 + 0.03 * r()]); return s; }
  const env = (sy, t) => sy.reduce((v, [c, a, w]) => v + a * Math.exp(-0.5 * ((t - c) / w) ** 2), 0);
  function measureLag(aud, mo, s0, len, maxL = 8) {
    const cc = [];
    for (let L = -maxL; L <= maxL; L++) {
      const xs = [], ys = []; for (let i = s0; i < s0 + len; i++) if (i + L >= 0 && i + L < mo.length) { xs.push(aud[i]); ys.push(mo[i + L]); }
      const mx = xs.reduce((p, q) => p + q, 0) / xs.length, my = ys.reduce((p, q) => p + q, 0) / ys.length; let sxy = 0, sxx = 0, syy = 0;
      xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; syy += (ys[i] - my) ** 2; }); cc.push(sxy / Math.sqrt(sxx * syy + 1e-12));
    }
    let k = 0; cc.forEach((v, i) => { if (v > cc[k]) k = i; });
    let d = 0; if (k > 0 && k < cc.length - 1) { const den = cc[k - 1] - 2 * cc[k] + cc[k + 1]; if (den < 0) d = (0.5 * (cc[k - 1] - cc[k + 1])) / den; }
    return k - maxL + d;
  }
  const driftRate = (v) => 0.1 * (v.cache - 1) + 0.003 * (28 - v.steps) + (v.bits === 4 ? 0.02 : 0) + 0.06 * v.prune; // frames of lag per second (planted)
  function lipsync(dur, v, seed) {
    const sy = syllables(dur, seed), N = dur * FPS, r = rng(seed + 1), rate = driftRate(v);
    const aud = [], base = [], opt = []; for (let n = 0; n < N; n++) { const t = n / FPS; aud.push(env(sy, t)); base.push(env(sy, t) + 0.03 * gauss(r)); opt.push(env(sy, t - (rate * t) / FPS) + 0.03 * gauss(r)); }
    const win = []; for (let s = 0; s + 2 * FPS <= N; s += FPS) { const lb = measureLag(aud, base, s, 2 * FPS), lo = measureLag(aud, opt, s, 2 * FPS); win.push({ t: s / FPS + 1, base: lb, opt: lo, gap: Math.abs(lo - lb) }); }
    return { win, rate, maxGap: Math.max(...win.map((w) => w.gap)) };
  }

  // ---------- speed, memory, cost (invented hardware "GPU-A" at an invented price) ----------
  const PARAMS = 6e9, FIXED_GB = 2.1, PRICE_H = 2.4, RUNS = 400, BITF = { 16: 1, 8: 0.62, 4: 0.48 };
  const latencyModel = (v) => { const full = 1 / v.cache + (1 - 1 / v.cache) * 0.12; return 0.15 + v.steps * 0.105 * BITF[v.bits] * (1 - 0.75 * v.prune) * full; };
  function pct(sorted, p) { const h = (sorted.length - 1) * p, lo = Math.floor(h), hi = Math.min(sorted.length - 1, lo + 1); return sorted[lo] + (sorted[hi] - sorted[lo]) * (h - lo); }
  const vseed = (v) => 1000003 * v.bits + 7919 * Math.round(v.prune * 100) + 131 * v.cache + v.steps;
  function speed(v) {
    const r = rng(vseed(v)), mu = latencyModel(v), xs = [];
    for (let i = 0; i < RUNS; i++) xs.push(mu * Math.exp(0.05 * gauss(r)) * (r() < 0.02 ? 1.6 : 1));
    xs.sort((p, q) => p - q); const mean = xs.reduce((p, q) => p + q, 0) / RUNS;
    return { p50: pct(xs, 0.5), p95: pct(xs, 0.95), mean, memGB: (PARAMS * (1 - v.prune) * v.bits) / 8 / 1e9 + FIXED_GB, cost1k: ((mean * PRICE_H) / 3600) * 1000 };
  }

  // ---------- run one version over the whole set (raw numbers; thresholds are applied later) ----------
  function evaluate(v) {
    const isBase = v.name === "Base";
    const cases = CASES.map((c, ci) => {
      const m = c.mark;
      if (m.kind === "sync") return { c, sync: isBase ? { win: [], maxGap: 0, rate: 0 } : lipsync(m.dur, v, 4242 + ci) };
      const out = isBase ? c.base : degrade(c, v, 97 * ci + vseed(v)), YB = lum(c.base), YO = lum(out);
      const res = { c, out, ssim: ssim(YB, YO), psnr: psnr(c.base, out) };
      if (m.kind === "text") res.read = ocr(out, m);
      if (m.kind === "anatomy" || m.kind === "pattern") res.rssim = ssim(YB, YO, m.r);
      if (m.kind === "colour") res.de = deltaE(meanLab(c.base, m.r), meanLab(out, m.r));
      return res;
    });
    const img = cases.filter((x) => x.out), fin = img.filter((x) => isFinite(x.psnr));
    return { v, sp: speed(v), cases, meanSsim: img.reduce((s, x) => s + x.ssim, 0) / img.length, meanPsnr: fin.length ? fin.reduce((s, x) => s + x.psnr, 0) / fin.length : Infinity };
  }
  function judge(x, T) {
    const m = x.c.mark;
    if (m.kind === "text") { const err = [...m.text].filter((ch, i) => x.read[i] !== ch).length; return { pass: err === 0, val: `${err}/${m.text.length} wrong`, why: err ? `reads ‘${x.read}’ instead of ‘${m.text}’` : `reads ‘${x.read}’` }; }
    if (m.kind === "anatomy" || m.kind === "pattern") return { pass: x.rssim >= T.ssim, val: `SSIM ${x.rssim.toFixed(3)}`, why: `${m.label}: region SSIM ${x.rssim.toFixed(3)} ${x.rssim >= T.ssim ? "≥" : "<"} ${T.ssim.toFixed(2)}` };
    if (m.kind === "colour") return { pass: x.de <= T.de, val: `ΔE ${x.de.toFixed(2)}`, why: `${m.label}: mean ΔE*ab ${x.de.toFixed(2)} ${x.de <= T.de ? "≤" : ">"} ${T.de.toFixed(1)}` };
    if (m.kind === "same") return { pass: x.ssim >= EASY, val: `SSIM ${x.ssim.toFixed(3)}`, why: `whole image SSIM ${x.ssim.toFixed(3)} ${x.ssim >= EASY ? "≥" : "<"} ${EASY}` };
    const bad = x.sync.win.find((w) => w.gap > T.sync);
    return { pass: !bad, val: `${x.sync.maxGap.toFixed(2)} fr`, why: bad ? `lip lag passes ${T.sync} frames in the window centred on ${bad.t} s (max ${x.sync.maxGap.toFixed(2)} frames = ${((x.sync.maxGap / FPS) * 1000).toFixed(0)} ms)` : `max lag gap ${x.sync.maxGap.toFixed(2)} frames over ${m.dur} s` };
  }
  // Pareto front on (cost per 1000 runs, mean SSIM gap): a version is on it if no other is at least as good on both and better on one.
  function pareto(pts) { return pts.map((p) => !pts.some((q) => q !== p && q.x <= p.x && q.y <= p.y && (q.x < p.x || q.y < p.y))); }

  // ---------- UI ----------
  const state = { sel: 1, caseI: 0, results: null };
  const custom = () => ({ name: "Your recipe", bits: +$("pru-bits").value, prune: +$("pru-prune").value / 100, cache: +$("pru-cache").value, steps: +$("pru-steps").value });
  const thr = () => ({ ssim: +$("pru-ts").value, de: +$("pru-td").value, sync: +$("pru-tl").value });
  function bmp(a) {
    const row = S * 3, size = 54 + row * S, b = new Uint8Array(size), dv = new DataView(b.buffer);
    b[0] = 66; b[1] = 77; dv.setUint32(2, size, true); dv.setUint32(10, 54, true); dv.setUint32(14, 40, true); dv.setInt32(18, S, true); dv.setInt32(22, S, true); dv.setUint16(26, 1, true); dv.setUint16(28, 24, true); dv.setUint32(34, row * S, true);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = ((S - 1 - y) * S + x) * 3, o = 54 + y * row + x * 3; b[o] = Math.round(clamp01(a[i + 2]) * 255); b[o + 1] = Math.round(clamp01(a[i + 1]) * 255); b[o + 2] = Math.round(clamp01(a[i]) * 255); }
    let s = ""; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return "data:image/bmp;base64," + btoa(s);
  }
  function diffImg(a, b) { const o = new Float32Array(a.length); for (let i = 0; i < S * S; i++) { const d = Math.min(1, ((Math.abs(a[3 * i] - b[3 * i]) + Math.abs(a[3 * i + 1] - b[3 * i + 1]) + Math.abs(a[3 * i + 2] - b[3 * i + 2])) / 3) * 6); o[3 * i] = 1; o[3 * i + 1] = 1 - d; o[3 * i + 2] = 1 - d; } return o; }
  function pic(a, m, cap) {
    const box = m.r || (m.kind === "text" ? [m.x - 1, m.y - 1, m.text.length * 6 + 1, 9] : null);
    return `<figure style="margin:0;text-align:center"><svg viewBox="0 0 ${S} ${S}" width="100%" style="max-width:170px;border:1px solid var(--line);border-radius:8px"><image href="${bmp(a)}" width="${S}" height="${S}" style="image-rendering:pixelated"/>${box ? `<rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" fill="none" stroke="#2f5bea" stroke-width="0.6" stroke-dasharray="1.5 1"/>` : ""}</svg><figcaption class="small note">${cap}</figcaption></figure>`;
  }
  function lagChart(sync, T, dur) {
    const W = 420, H = 150, L = 34, B = 24, top = 8, R = 8, ymax = Math.max(T.sync * 1.5, sync.maxGap * 1.15, 1);
    const x = (t) => L + (t / dur) * (W - L - R), y = (v) => top + (1 - v / ymax) * (H - top - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Lip lag versus time">`;
    for (let i = 0; i <= 3; i++) { const v = (ymax * i) / 3; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 4}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`; }
    s += `<text x="${L + 4}" y="${top + 10}" font-size="10" fill="#5d6170">lag gap vs base (frames)</text>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(T.sync)}" y2="${y(T.sync)}" stroke="#b3261e" stroke-dasharray="4 3"/><text x="${W - R}" y="${y(T.sync) - 4}" font-size="10" text-anchor="end" fill="#b3261e">tolerance ${T.sync} frames</text>`;
    if (sync.win.length) s += `<path d="${sync.win.map((w, i) => `${i ? "L" : "M"}${x(w.t).toFixed(1)},${y(w.gap).toFixed(1)}`).join("")}" fill="none" stroke="#2f5bea" stroke-width="2"/>`;
    for (let t = 0; t <= dur; t += dur > 10 ? 4 : 1) s += `<text x="${x(t)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">${t}s</text>`;
    return s + "</svg>";
  }
  function paretoChart(rows) {
    const pts = rows.map((r) => ({ x: r.sp.cost1k, y: 1 - r.meanSsim, r })), on = pareto(pts);
    const W = 440, H = 250, L = 48, B = 34, top = 12, R = 14, xm = Math.max(...pts.map((p) => p.x)) * 1.1, ym = Math.max(0.01, ...pts.map((p) => p.y)) * 1.2;
    const x = (v) => L + (v / xm) * (W - L - R), y = (v) => top + (1 - v / ym) * (H - top - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Cost against quality gap">`;
    for (let i = 0; i <= 4; i++) { const v = (ym * i) / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v.toFixed(3)}</text>`; }
    for (let i = 0; i <= 4; i++) { const v = (xm * i) / 4; s += `<text x="${x(v)}" y="${H - 18}" font-size="10" text-anchor="middle" fill="#5d6170">$${v.toFixed(2)}</text>`; }
    s += `<text x="${(L + W - R) / 2}" y="${H - 3}" font-size="10.5" text-anchor="middle" fill="#5d6170">cost per 1,000 runs at 1024 px</text><text x="10" y="${(top + H - B) / 2}" font-size="10.5" text-anchor="middle" fill="#5d6170" transform="rotate(-90 10 ${(top + H - B) / 2})">1 − mean SSIM</text>`;
    const front = pts.filter((p, i) => on[i]).sort((a, b) => a.x - b.x);
    s += `<path d="${front.map((p, i) => `${i ? "L" : "M"}${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join("")}" fill="none" stroke="#2f5bea" stroke-width="1.5" stroke-dasharray="5 3"/>`;
    pts.forEach((p, i) => { const f = p.r.fails; s += `<circle cx="${x(p.x)}" cy="${y(p.y)}" r="6" fill="${on[i] ? "#2f5bea" : "#fff"}" stroke="${f ? "#b3261e" : "#1f7a4d"}" stroke-width="2.5"/><text x="${x(p.x) > W * 0.6 ? x(p.x) - 9 : x(p.x) + 9}" y="${y(p.y) - 7}" font-size="11" fill="#17181c"${x(p.x) > W * 0.6 ? ' text-anchor="end"' : ""}>${esc(p.r.v.name)}${f ? ` · ${f} failed` : " · all pass"}</text>`; });
    return { svg: s + "</svg>", on };
  }

  function renderAll(recompute) {
    $("pru-pv").textContent = $("pru-prune").value; $("pru-tsv").textContent = (+$("pru-ts").value).toFixed(2); $("pru-tdv").textContent = (+$("pru-td").value).toFixed(1); $("pru-tlv").textContent = $("pru-tl").value;
    if (recompute || !state.results) state.results = VERSIONS.concat([custom()]).map(evaluate);
    else state.results[4] = state.results[4].v.name === "Your recipe" && JSON.stringify(state.results[4].v) === JSON.stringify(custom()) ? state.results[4] : evaluate(custom());
    const T = thr(), rows = state.results, base = rows[0];
    rows.forEach((r) => { r.j = r.cases.map((x) => judge(x, T)); r.fails = r.v.name === "Base" ? 0 : r.j.filter((j) => !j.pass).length; });
    const { svg, on } = paretoChart(rows);
    $("pru-sum").innerHTML = `<table><tr><th>Version</th><th>Recipe</th><th>p50</th><th>p95</th><th>Memory</th><th>$ / 1,000 runs</th><th>Speed-up</th><th>Mean SSIM</th><th>Mean PSNR</th><th>Hard checks</th></tr>${rows.map((r, i) => `<tr${i === state.sel ? ' style="background:var(--accent-soft)"' : ""}><td><b>${esc(r.v.name)}</b>${on[i] ? ' <span class="pill info">Pareto</span>' : ""}</td><td class="small">${esc(recipe(r.v))}</td><td class="mono">${r.sp.p50.toFixed(2)} s</td><td class="mono">${r.sp.p95.toFixed(2)} s</td><td class="mono">${r.sp.memGB.toFixed(1)} GB</td><td class="mono">$${r.sp.cost1k.toFixed(2)}</td><td class="mono">${(base.sp.p50 / r.sp.p50).toFixed(2)}×</td><td class="mono">${i ? r.meanSsim.toFixed(3) : "1 (ref)"}</td><td class="mono">${i ? r.meanPsnr.toFixed(1) + " dB" : "∞"}</td><td>${i ? `<span class="pill ${r.fails ? "bad" : "good"}">${CASES.length - r.fails}/${CASES.length} pass</span>` : "reference"}</td></tr>`).join("")}</table>`;
    $("pru-par").innerHTML = `<div class="label">Speed and cost vs quality gap</div>${svg}<div class="note small">Filled dots sit on the Pareto front for cost and mean SSIM gap. Red rings fail at least one hand-marked check: the front alone does not say a version is safe to ship.</div>`;
    $("pru-tags").innerHTML = `<div class="label">Pass rate by hard-case type</div><table><tr><th>Case type</th>${rows.slice(1).map((r) => `<th>${esc(r.v.name)}</th>`).join("")}</tr>${Object.entries(TAGS).map(([k, lbl]) => `<tr><td class="small">${lbl}</td>${rows.slice(1).map((r) => { const js = r.j.filter((_, i) => CASES[i].tag === k), p = js.filter((j) => j.pass).length; return `<td><span class="pill ${p === js.length ? "good" : p ? "warn" : "bad"}">${p}/${js.length}</span></td>`; }).join("")}</tr>`).join("")}</table>`;
    const R = rows[state.sel];
    $("pru-tabs").innerHTML = rows.slice(1).map((r, i) => `<button data-v="${i + 1}" class="${i + 1 === state.sel ? "on" : ""}">${esc(r.v.name)}</button>`).join("");
    $("pru-custom").style.display = state.sel === 4 ? "flex" : "none";
    $("pru-cases").innerHTML = `<div class="tablewrap"><table><tr><th>Case</th><th>Type</th><th>Result</th></tr>${R.cases.map((x, i) => `<tr data-c="${i}" style="cursor:pointer${i === state.caseI ? ";background:var(--accent-soft)" : ""}"><td class="small"><b>${x.c.id}</b> ${esc(x.c.prompt)}</td><td class="small">${x.c.task}${x.c.res ? `<br>${x.c.res} px` : ""}</td><td><span class="pill ${R.j[i].pass ? "good" : "bad"}">${R.j[i].pass ? "pass" : "fail"}</span><div class="small mono">${R.j[i].val}</div></td></tr>`).join("")}</table></div>`;
    const x = R.cases[state.caseI], jd = R.j[state.caseI], c = x.c;
    const ml = c.mark.kind === "text" ? `text must read ‘${c.mark.text}’` : c.mark.kind === "same" ? `whole image should match the base (SSIM ≥ ${EASY})` : c.mark.kind === "sync" ? `lips must stay within ${T.sync} frames of the base model's timing` : `${c.mark.label} (${c.mark.kind === "colour" ? "colour" : "structure"} inside the marked box)`;
    $("pru-view").innerHTML = `<div class="card"><div class="label">${c.id} · ${TAGS[c.tag]} · ${esc(R.v.name)} vs base</div><p class="small" style="margin:0 0 8px">${esc(c.prompt)}</p><p class="small note" style="margin:0 0 10px">Hand mark: ${esc(ml)}</p>
      ${x.out ? `<div class="grid3">${pic(c.base, c.mark, "base output")}${pic(x.out, c.mark, esc(R.v.name) + " output")}${pic(diffImg(c.base, x.out), c.mark, "difference ×6")}</div><p class="small mono" style="margin:10px 0 0">PSNR ${isFinite(x.psnr) ? x.psnr.toFixed(1) + " dB" : "∞"} · whole-image SSIM ${x.ssim.toFixed(3)}</p>` : `${lagChart(x.sync, T, c.mark.dur)}<p class="small mono" style="margin:6px 0 0">planted drift ${x.sync.rate.toFixed(3)} frames/s · ${FPS} fps · lag measured by cross-correlation per 2 s window</p>`}
      <p style="margin:10px 0 0"><span class="pill ${jd.pass ? "good" : "bad"}">${jd.pass ? "pass" : "fail"}</span> <span class="small" style="white-space:pre-wrap">${esc(jd.why)}</span></p></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("pru-sum")) return;
    ["pru-bits", "pru-prune", "pru-cache", "pru-steps"].forEach((id) => ($(id).oninput = () => renderAll(false)));
    ["pru-ts", "pru-td", "pru-tl"].forEach((id) => ($(id).oninput = () => renderAll(false)));
    $("pru-tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { state.sel = +b.dataset.v; renderAll(false); } };
    $("pru-cases").onclick = (e) => { const t = e.target.closest("tr[data-c]"); if (t) { state.caseI = +t.dataset.c; renderAll(false); } };
    renderAll(true);
  });
})();
