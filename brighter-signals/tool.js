/* Seat occupancy test set (demo). 24 synthetic pressure-map sequences from a passenger seat cushion (16 × 14 taxels,
   10 frames a second, 8 seconds each). Traps are planted on purpose: bags and a suitcase, belted child seats, a small
   adult sitting forward on the edge, movement on rough roads, a padded seat cover and a thick winter coat, foam and
   heater temperature drift, a very still passenger whose breathing movement is close to the noise floor, and empty
   seats that must stay empty. Each sequence carries a hand mark (occupant class and posture). Classifier versions
   see only the raw frames: they compute load, peaks, contact strips, movement and a slow load ripple, then decide.
   Scored on correct class, false occupancy, missed occupants and the drop on seats and fabrics not seen in tuning.
   Seats, fabrics, sensor figures and occupants are invented. Automotive in-cabin use only. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (R) => { let u = 0, v = 0; while (!u) u = R(); v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
  const ROWS = 16, COLS = 14, HZ = 10, FR = 80, MIDC = (COLS - 1) / 2;
  const KG = 0.0637; // kg of load per kPa on one 2.5 × 2.5 cm taxel (6.25 cm² × 1 kPa / 9.81 m/s²)
  const NOISE = 0.15; // kPa per taxel per frame (invented sensor figure)
  const TRIMS = { "K1 cloth": { gain: 1.0, blur: 0, shift: 0, trained: true }, "K1 leather": { gain: 0.8, blur: 0.5, shift: 0, trained: false }, "K2 cloth": { gain: 0.9, blur: 0.2, shift: 1, trained: false } };
  const PERSON = ["small adult", "adult"], CLASSES = ["empty", "object", "child seat", "small adult", "adult"];

  // ---------- Synthetic sequences ----------
  const g2 = (r, c, r0, c0, sr, sc) => Math.exp(-((r - r0) ** 2) / (2 * sr * sr) - ((c - c0) ** 2) / (2 * sc * sc));
  function shape(k, dx, dy) { // unnormalised cushion pressure shape for one frame; dx/dy = small shifts in taxels
    const m = new Float64Array(ROWS * COLS);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      let v = 0;
      if (k.type === "person") {
        const hr = k.hipRow + dy, hs = k.hipSep / 2, lc = MIDC + k.lean + dx, sig = k.hipSig;
        v += k.hipL * g2(r, c, hr, lc - hs, sig, sig) + k.hipR * g2(r, c, hr, lc + hs, sig, sig);
        for (const side of [-1, 1]) { const cc = lc + side * (hs + 0.3); if (r < hr) v += 0.22 * Math.exp(-((c - cc) ** 2) / (2 * 1.3 * 1.3)) * (r >= k.thighFront ? 1 : Math.exp(-((k.thighFront - r) ** 2) / 2)); }
      } else if (k.type === "box") {
        for (const b of k.boxes) { const inR = r >= b.r0 + dy && r < b.r0 + b.h + dy, inC = c >= b.c0 + dx && c < b.c0 + b.w + dx; if (inR && inC) v += b.p; }
      } else if (k.type === "childseat") {
        for (const side of [-1, 1]) { const cc = MIDC + side * k.railSep / 2 + dx; if (r >= k.r0 + dy && r <= k.r1 + dy) v += Math.exp(-((c - cc) ** 2) / (2 * 0.55 * 0.55)); }
        if (k.foot) v += 0.6 * g2(r, c, 1, MIDC + dx, 0.8, 1.5);
      }
      m[r * COLS + c] = v;
    }
    return m;
  }
  function blur(m, s) {
    if (s <= 0.05) return m;
    const K = [], R = Math.ceil(3 * s); for (let i = -R; i <= R; i++) K.push(Math.exp(-(i * i) / (2 * s * s)));
    const sum = K.reduce((a, b) => a + b, 0), t = new Float64Array(m.length), o = new Float64Array(m.length);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { let v = 0; for (let i = -R; i <= R; i++) { const cc = c + i; if (cc >= 0 && cc < COLS) v += m[r * COLS + cc] * K[i + R]; } t[r * COLS + c] = v / sum; }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { let v = 0; for (let i = -R; i <= R; i++) { const rr = r + i; if (rr >= 0 && rr < ROWS) v += t[rr * COLS + c] * K[i + R]; } o[r * COLS + c] = v / sum; }
    return o;
  }
  function generate(q, seed) {
    const R = rng(seed), trim = TRIMS[q.trim], k = JSON.parse(JSON.stringify(q.k));
    if (k.hipRow != null) k.hipRow += trim.shift; if (k.r0 != null) { k.r0 += trim.shift; k.r1 += trim.shift; } if (k.boxes) k.boxes.forEach((b) => (b.r0 += trim.shift));
    const frames = [], cover = q.cover || 0, atten = q.atten || 1, bl = Math.hypot(cover, trim.blur);
    let dx = 0, dy = 0; const breathT = 3 + R() * 2, phase = R() * 6.28, roadF = 1.7 + R();
    for (let t = 0; t < FR; t++) {
      if (q.shifts && R() < q.shifts) { dx = (R() - 0.5) * 1.6; dy = (R() - 0.5) * 1.0; } // occupant shifts position
      const s = blur(shape(k, dx, dy), bl), tot = s.reduce((a, b) => a + b, 0) || 1;
      let load = q.load;
      if (q.breath) load *= 1 + q.breath * Math.sin((2 * Math.PI * t) / (HZ * breathT) + phase);
      if (q.road) load *= 1 + q.road * (0.6 * Math.sin((2 * Math.PI * roadF * t) / HZ) + 0.8 * gauss(R) * 0.5);
      const drift = (q.drift || 0) * (t / FR), f = new Float64Array(ROWS * COLS);
      for (let i = 0; i < f.length; i++) {
        const p = load > 0 ? (s[i] / tot) * (load / KG) * atten : 0;
        f[i] = Math.max(0, trim.gain * p * (1 + (q.bodyDrift || 0) * (t / FR)) + drift + NOISE * gauss(R) + 0.05);
      }
      frames.push(f);
    }
    return frames;
  }
  const P = (kg, o) => ({ type: "person", hipRow: 11, hipSep: kg < 55 ? 4.4 : 5.2, hipSig: 1.3, hipL: 1, hipR: 1, lean: 0, thighFront: 2, ...o });
  // q.load is the load on the cushion in kg; for a seated person roughly 70% of body mass (synthetic assumption).
  const SEQ = [
    { id: "SQ-901", tag: "empty, should stay empty", trim: "K1 cloth", cls: "empty", post: "none", load: 0, k: { type: "none" }, note: "Empty seat at cabin temperature." },
    { id: "SQ-902", tag: "temperature drift", trim: "K1 cloth", cls: "empty", post: "none", load: 0, drift: 0.9, k: { type: "none" }, note: "Empty seat, seat heater on: every taxel's baseline creeps up 0.9 kPa over the 8 s." },
    { id: "SQ-903", tag: "empty, should stay empty", trim: "K1 leather", cls: "empty", post: "none", load: 0, k: { type: "none" }, note: "Empty leather seat." },
    { id: "SQ-904", tag: "rough road", trim: "K2 cloth", cls: "empty", post: "none", load: 0, road: 0.2, k: { type: "none" }, note: "Empty seat on a cobbled road: only sensor noise." },
    { id: "SQ-905", tag: "adult, should pass", trim: "K1 cloth", cls: "adult", post: "upright", load: 55, breath: 0.015, shifts: 0.03, k: P(78), note: "Adult, 78 kg, sitting upright." },
    { id: "SQ-906", tag: "adult, should pass", trim: "K2 cloth", cls: "adult", post: "upright", load: 66, breath: 0.012, shifts: 0.03, k: P(95), note: "Adult, 95 kg, on the second seat model." },
    { id: "SQ-907", tag: "small adult, should pass", trim: "K1 cloth", cls: "small adult", post: "upright", load: 33, breath: 0.018, shifts: 0.03, k: P(47), note: "Small adult, 47 kg, upright." },
    { id: "SQ-908", tag: "small adult on the edge", trim: "K1 cloth", cls: "small adult", post: "forward", load: 26, breath: 0.018, shifts: 0.03, k: P(47, { hipRow: 5.5, hipSig: 1.7, thighFront: 0 }), note: "Small adult, 47 kg, sitting forward on the front edge: more weight on the feet, hips near the front." },
    { id: "SQ-909", tag: "coat or seat cover", trim: "K1 cloth", cls: "small adult", post: "upright", load: 37, breath: 0.016, shifts: 0.03, cover: 1.6, atten: 0.7, k: P(53), note: "Small adult, 53 kg, in a thick padded winter coat: the hip peaks are smeared out and part of the load lands outside the sensing area." },
    { id: "SQ-910", tag: "coat or seat cover", trim: "K2 cloth", cls: "adult", post: "upright", load: 52, breath: 0.015, shifts: 0.03, cover: 1.2, atten: 0.72, k: P(74), note: "Adult, 74 kg, on a padded aftermarket seat cover that carries load to the cushion edges." },
    { id: "SQ-911", tag: "rough road", trim: "K1 cloth", cls: "adult", post: "upright", load: 57, breath: 0.015, shifts: 0.08, road: 0.22, k: P(82), note: "Adult, 82 kg, on a rough road, shifting every few seconds." },
    { id: "SQ-912", tag: "rough road", trim: "K1 cloth", cls: "small adult", post: "leaning", load: 34, breath: 0.017, shifts: 0.08, road: 0.22, k: P(49, { lean: 2.2, hipL: 0.7, hipR: 1.3 }), note: "Small adult, 49 kg, leaning towards the door on a rough road." },
    { id: "SQ-913", tag: "very shallow breathing", trim: "K1 cloth", cls: "small adult", post: "upright", load: 32, breath: 0.002, shifts: 0, k: P(45), note: "Small adult, 45 kg, sitting very still; breathing moves the load by about 0.2%, close to the noise floor." },
    { id: "SQ-914", tag: "very shallow breathing", trim: "K1 leather", cls: "adult", post: "upright", load: 45, breath: 0.002, shifts: 0, k: P(64), note: "Adult, 64 kg, asleep and very still, on leather." },
    { id: "SQ-915", tag: "bag or suitcase", trim: "K1 cloth", cls: "object", post: "none", load: 14, k: { type: "box", boxes: [{ r0: 6, c0: 3, h: 7, w: 8, p: 1 }] }, note: "Heavy shoulder bag, 14 kg." },
    { id: "SQ-916", tag: "bag or suitcase", trim: "K1 leather", cls: "object", post: "none", load: 9, k: { type: "box", boxes: [{ r0: 3, c0: 1, h: 5, w: 5, p: 1 }, { r0: 9, c0: 8, h: 5, w: 5, p: 1.2 }] }, note: "Two grocery bags, 9 kg together." },
    { id: "SQ-917", tag: "bag or suitcase", trim: "K1 cloth", cls: "object", post: "none", load: 25, road: 0.15, k: { type: "box", boxes: [{ r0: 4, c0: 2, h: 10, w: 10, p: 1 }] }, note: "Hard suitcase, 25 kg, on a rough road." },
    { id: "SQ-918", tag: "bag or suitcase", trim: "K2 cloth", cls: "object", post: "none", load: 33, k: { type: "box", boxes: [{ r0: 9, c0: 3.5, h: 4, w: 3, p: 1.6 }, { r0: 9, c0: 7.5, h: 4, w: 3, p: 1.6 }, { r0: 2, c0: 3, h: 7, w: 8, p: 0.35 }] }, note: "Packed backpack, 33 kg, standing on two padded feet: looks a lot like two hips." },
    { id: "SQ-919", tag: "child seat", trim: "K1 cloth", cls: "child seat", post: "none", load: 32, k: { type: "childseat", railSep: 8, r0: 2, r1: 14, foot: false }, note: "Rear-facing child seat, belted tight: the belt pulls the seat into the cushion, so it weighs like a small adult." },
    { id: "SQ-920", tag: "child seat", trim: "K2 cloth", cls: "child seat", post: "none", load: 24, k: { type: "childseat", railSep: 7, r0: 4, r1: 14, foot: true }, note: "Forward-facing child seat on the second seat model." },
    { id: "SQ-921", tag: "child seat", trim: "K1 cloth", cls: "child seat", post: "none", load: 28, road: 0.2, k: { type: "childseat", railSep: 8, r0: 2, r1: 14, foot: false }, note: "Rear-facing child seat on a rough road." },
    { id: "SQ-922", tag: "temperature drift", trim: "K1 cloth", cls: "small adult", post: "upright", load: 36, breath: 0.015, shifts: 0.03, drift: 0.5, bodyDrift: 0.12, k: P(52), note: "Small adult, 52 kg, seat heater on and foam warming under the body: readings under the body rise 12% over the sequence." },
    { id: "SQ-923", tag: "temperature drift", trim: "K1 cloth", cls: "object", post: "none", load: 10, drift: 0.9, k: { type: "box", boxes: [{ r0: 7, c0: 4, h: 6, w: 6, p: 1 }] }, note: "Laptop bag, 10 kg, on a heated seat." },
    { id: "SQ-924", tag: "adult, should pass", trim: "K1 leather", cls: "adult", post: "leaning", load: 45, breath: 0.015, shifts: 0.03, k: P(64, { lean: -2.2, hipL: 1.3, hipR: 0.7 }), note: "Adult, 64 kg, leaning towards the centre console, on leather." },
  ];
  SEQ.forEach((q, i) => { q.frames = generate(q, 9100 + i * 37); });

  // ---------- Features (what every version computes from raw frames) ----------
  function median(a) { const b = Float64Array.from(a).sort(); const n = b.length; return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2; }
  function features(q, o) {
    const fr = q.frames, use = o.median ? fr : [fr[fr.length - 1]], gain = o.trimCal ? TRIMS[q.trim].gain : 1;
    const corr = (f) => { const b = o.baseline ? median(Float64Array.from(f).sort().slice(0, Math.floor(f.length / 4))) : 0; return f.map((v) => v - b); };
    const C = fr.map(corr), U = o.median ? C : [C[C.length - 1]];
    const loadOf = (y) => (y.reduce((s, v) => s + (v > 0.3 ? v : 0), 0) * KG) / gain;
    const L = median(U.map(loadOf));
    const mean = new Float64Array(ROWS * COLS); U.forEach((y) => y.forEach((v, i) => (mean[i] += v / U.length)));
    const mx = Math.max(...mean);
    // hip pair: two 3x3 local maxima in the rear 11 rows, similar row, 3 to 7 taxels apart
    const loaded = Array.from(mean).filter((v) => v > 0.3), med = loaded.length ? median(loaded) : 0;
    const pk = [], thr = Math.max(o.relPeak ? 0.45 * mx : 6, 1.6 * med, 1.5); // a peak must also stand out from the loaded area
    for (let r = 4; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const v = mean[r * COLS + c]; if (v < thr) continue; let top = true;
      for (let a = -1; a <= 1 && top; a++) for (let b = -1; b <= 1; b++) { const rr = r + a, cc = c + b; if ((a || b) && rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && mean[rr * COLS + cc] > v) { top = false; break; } }
      if (top) pk.push({ r, c, v });
    }
    let hips = null;
    for (let i = 0; i < pk.length; i++) for (let j = i + 1; j < pk.length; j++) { const d = Math.abs(pk[i].c - pk[j].c); if (Math.abs(pk[i].r - pk[j].r) <= 2 && d >= 3 && d <= 7) hips = hips || [pk[i], pk[j]]; }
    // contact strips: connected regions above half the peak, at least 3 times longer than wide
    const on = mean.map((v) => v > 0.5 * mx && mx > 1), seen = new Uint8Array(on.length); let strips = 0;
    for (let i = 0; i < on.length; i++) if (on[i] && !seen[i]) {
      const st = [i]; seen[i] = 1; let r0 = 99, r9 = -1, c0 = 99, c9 = -1, n = 0;
      while (st.length) { const x = st.pop(), r = Math.floor(x / COLS), c = x % COLS; n++; r0 = Math.min(r0, r); r9 = Math.max(r9, r); c0 = Math.min(c0, c); c9 = Math.max(c9, c);
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const rr = r + a, cc = c + b, y = rr * COLS + cc; if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && on[y] && !seen[y]) { seen[y] = 1; st.push(y); } } }
      if (n >= 6 && r9 - r0 + 1 >= 3 * (c9 - c0 + 1)) strips++;
    }
    // movement: how much the normalised map changes from frame to frame
    const norm = C.map((y) => { const s = y.reduce((a, v) => a + (v > 0.3 ? v : 0), 0) || 1; return y.map((v) => (v > 0.3 ? v / s : 0)); });
    const nbar = new Float64Array(ROWS * COLS); norm.forEach((y) => y.forEach((v, i) => (nbar[i] += v / norm.length)));
    const moveIdx = norm.reduce((s, y) => s + y.reduce((a, v, i) => a + Math.abs(v - nbar[i]), 0), 0) / norm.length;
    // slow ripple in total load: share of detrended power between 0.2 and 0.5 Hz, and its amplitude in kg
    const tot = C.map((y) => y.reduce((a, v) => a + v, 0) * KG), n = tot.length, tm = (n - 1) / 2;
    const my = tot.reduce((a, b) => a + b, 0) / n, sl = tot.reduce((a, v, t) => a + (t - tm) * (v - my), 0) / tot.reduce((a, _, t) => a + (t - tm) ** 2, 0);
    const det = tot.map((v, t) => v - my - sl * (t - tm)); let band = 0, all = 0;
    for (let kf = 1; kf < n / 2; kf++) { let re = 0, im = 0; det.forEach((v, t) => { re += v * Math.cos((2 * Math.PI * kf * t) / n); im -= v * Math.sin((2 * Math.PI * kf * t) / n); }); const pw = (re * re + im * im) / (n * n); all += pw; const hz = (kf * HZ) / n; if (hz >= 0.2 && hz <= 0.5) band += pw; }
    const rippleAmp = 2 * Math.sqrt(band), ripple = all > 0 && band / all > 0.5 && rippleAmp > 0.12;
    // centroid for posture
    let sr = 0, sc = 0, sw = 0; mean.forEach((v, i) => { if (v > 0.3) { sr += v * Math.floor(i / COLS); sc += v * (i % COLS); sw += v; } });
    const cr = sw ? sr / sw : 0, cc = sw ? sc / sw : MIDC;
    return { L, hips, peaks: pk.length, strips, moveIdx, moving: moveIdx > 0.06, ripple, rippleAmp, rippleShare: all ? band / all : 0, cr, cc, mean, mx };
  }
  function classify(q, o) {
    const f = features(q, o), path = [];
    let cls;
    if (f.L < 5) { cls = "empty"; path.push(`load ${r1(f.L)} kg < 5 kg`); }
    else if (o.strips && f.strips >= 2) { cls = "child seat"; path.push(`${f.strips} long contact strips (child seat base)`); }
    else if (o.hips) {
      const live = !o.liveness || f.ripple || f.moving;
      if (f.hips && live) { cls = f.L < 40 ? "small adult" : "adult"; path.push(`hip pair found`, o.liveness ? (f.ripple ? "slow load ripple" : "movement") + " confirms a person" : "", `load ${r1(f.L)} kg ${f.L < 40 ? "<" : "≥"} 40 kg`); }
      else { cls = "object"; path.push(f.hips ? "hip pair but no ripple or movement: treated as an object" : "no hip pair"); }
    } else {
      cls = f.L < 22 ? "object" : f.L < 28 ? "child seat" : f.L < 40 ? "small adult" : "adult";
      path.push(`load ${r1(f.L)} kg → ${cls} by weight band`);
    }
    let post = "none";
    if (PERSON.includes(cls)) post = !o.posture ? "upright" : f.cr < 7 ? "forward" : Math.abs(f.cc - MIDC) > 1.5 ? "leaning" : "upright";
    return { cls, post, f, path: path.filter(Boolean) };
  }
  const OPTS = [
    { k: "baseline", label: "Track the empty baseline (subtract the median of the least-loaded quarter of taxels)" },
    { k: "median", label: "Decide on the median of all 80 frames, not the last frame" },
    { k: "hips", label: "Require a hip pair for a person (else object)" },
    { k: "liveness", label: "Also require slow load ripple or movement for a person" },
    { k: "strips", label: "Detect child seat base strips" },
    { k: "relPeak", label: "Find peaks relative to the map's maximum (not a fixed 6 kPa)" },
    { k: "posture", label: "Estimate posture from the load centroid" },
    { k: "trimCal", label: "Correct load by a per-trim gain calibration" },
  ];
  const VERSIONS = {
    "v1.0": { baseline: false, median: false, hips: false, liveness: false, strips: false, relPeak: false, posture: false, trimCal: false },
    "v2.0": { baseline: true, median: true, hips: true, liveness: true, strips: true, relPeak: false, posture: true, trimCal: false },
  };
  function scoreAll(o) {
    const rows = SEQ.map((q) => { const p = classify(q, o), tp = PERSON.includes(q.cls), pp = PERSON.includes(p.cls);
      return { q, p, ok: p.cls === q.cls, postOk: !tp || !pp || p.post === q.post, falseOcc: !tp && pp, missed: tp && !pp, childAsAdult: q.cls === "child seat" && pp, trained: TRIMS[q.trim].trained }; });
    rows.forEach((r) => (r.pass = r.ok && r.postOk));
    const acc = (xs) => (xs.length ? xs.filter((r) => r.ok).length / xs.length : 0);
    const tr = rows.filter((r) => r.trained), un = rows.filter((r) => !r.trained);
    return { rows, pass: rows.filter((r) => r.pass).length, correct: rows.filter((r) => r.ok).length, falseOcc: rows.filter((r) => r.falseOcc).length, missed: rows.filter((r) => r.missed).length, childAsAdult: rows.filter((r) => r.childAsAdult).length,
      postWrong: rows.filter((r) => !r.postOk).length, accTr: acc(tr), accUn: acc(un), nTr: tr.length, nUn: un.length };
  }

  // ---------- Rendering ----------
  let current = "v1.0", own = { ...VERSIONS["v2.0"] }, sel = 0, frame = FR - 1;
  const $ = (id) => document.getElementById(id);
  const opts = () => (current === "own" ? own : VERSIONS[current]);
  const heat = (v, mx) => { const t = Math.max(0, Math.min(1, v / mx)); const h = 220 - 220 * t; return `hsl(${h},75%,${92 - 45 * t}%)`; };
  function mapSvg(f, mx, hips) {
    const S = 17; let s = `<svg viewBox="0 0 ${COLS * S + 60} ${ROWS * S + 22}" style="width:100%;max-width:340px;height:auto" role="img" aria-label="Seat pressure map">`;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) s += `<rect x="${c * S}" y="${r * S}" width="${S - 1}" height="${S - 1}" fill="${heat(f[r * COLS + c], mx)}"><title>row ${r + 1}, col ${c + 1}: ${r2(f[r * COLS + c])} kPa</title></rect>`;
    if (hips) hips.forEach((h) => (s += `<circle cx="${h.c * S + S / 2}" cy="${h.r * S + S / 2}" r="${S * 0.7}" fill="none" stroke="#17181c" stroke-width="2"/>`));
    s += `<text x="${COLS * S + 6}" y="12" font-size="11" fill="#5d6170">front</text><text x="${COLS * S + 6}" y="${ROWS * S - 4}" font-size="11" fill="#5d6170">back</text>`;
    s += `<text x="0" y="${ROWS * S + 16}" font-size="11" fill="#5d6170">0 kPa</text>${[0.25, 0.5, 0.75, 1].map((t, i) => `<rect x="${44 + i * 22}" y="${ROWS * S + 6}" width="20" height="12" fill="${heat(t * mx, mx)}"/>`).join("")}<text x="${44 + 4 * 22 + 4}" y="${ROWS * S + 16}" font-size="11" fill="#5d6170">${r1(mx)} kPa</text></svg>`;
    return s;
  }
  function traceSvg(q) {
    const tot = q.frames.map((f) => f.reduce((a, v) => a + v, 0) * KG), lo = Math.min(...tot), hi = Math.max(...tot), W = 340, H = 70, span = Math.max(hi - lo, 0.5);
    const pts = tot.map((v, t) => `${r1((t / (FR - 1)) * W)},${r1(H - ((v - lo) / span) * (H - 6) - 3)}`).join(" ");
    return `<svg viewBox="0 0 ${W} ${H + 14}" style="width:100%;max-width:340px;height:auto" role="img" aria-label="Raw total load over 8 s"><polyline points="${pts}" fill="none" stroke="#2f5bea" stroke-width="1.5"/><line x1="${(frame / (FR - 1)) * W}" x2="${(frame / (FR - 1)) * W}" y1="0" y2="${H}" stroke="#b3261e"/><text x="0" y="${H + 12}" font-size="10" fill="#5d6170">raw sum ${r1(lo)} to ${r1(hi)} kg-equiv. over 8 s</text></svg>`;
  }
  let last = null;
  function drawMap() {
    const r = last, q = r.q, raw = q.frames[frame], mxAll = Math.max(...q.frames.map((x) => Math.max(...x)), 2);
    $("bsg-map").innerHTML = `<div class="label">${q.id} · frame ${frame + 1} of ${FR} (raw sensor, kPa)</div>${mapSvg(raw, mxAll, r.p.f.hips)}`;
    $("bsg-trace").innerHTML = `${traceSvg(q)}<div class="small note">Circles mark the hip pair this version found, if any. ${esc(q.note)} (synthetic)</div>`;
  }
  function render() {
    const o = opts(), S = scoreAll(o), n = SEQ.length;
    $("bsg-tabs").innerHTML = ["v1.0", "v2.0", "own"].map((k) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${k === "own" ? "Your version" : "Model " + k}</button>`).join("");
    $("bsg-opts").innerHTML = `<div class="label">What this version does ${current === "own" ? "(change it)" : "(pick ‘Your version’ to change it)"}</div>` + OPTS.map((x) => `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-o="${x.k}" ${o[x.k] ? "checked" : ""} ${current === "own" ? "" : "disabled"}> ${esc(x.label)}</label>`).join("");
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    $("bsg-stats").innerHTML = card("Correct class", `${S.correct}/${n}`, `${S.pass}/${n} with posture right too`, S.correct < n) +
      card("False occupancy", S.falseOcc, `no person on the seat but called one${S.childAsAdult ? `; ${S.childAsAdult} child seat${S.childAsAdult > 1 ? "s" : ""} among them` : ""}`, S.falseOcc > 0) +
      card("Missed occupants", S.missed, "a person on the seat called empty, object or child seat", S.missed > 0) +
      card("Accuracy, tuning trim", `${Math.round(S.accTr * 100)}%`, `${S.nTr} sequences on K1 cloth`, S.accTr < 1) +
      card("Accuracy, unseen trims", `${Math.round(S.accUn * 100)}%`, `${S.nUn} sequences on K1 leather and K2 cloth`, S.accUn < 1) +
      card("Drop on unseen trims", `${Math.round((S.accTr - S.accUn) * 100)} pts`, "tuning trim accuracy minus unseen trim accuracy", S.accTr - S.accUn > 0.05);
    $("bsg-table").innerHTML = `<tr><th>Sequence</th><th>Trim</th><th>Hand mark</th><th>This version</th><th>Result</th></tr>` + S.rows.map((r, i) =>
      `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${r.q.id}</b><div class="small note">${esc(r.q.tag)}</div></td><td class="small">${esc(r.q.trim)}${r.trained ? "" : ' <span class="pill info">unseen</span>'}</td>
      <td class="small">${esc(r.q.cls)}${r.q.post !== "none" ? " · " + esc(r.q.post) : ""}</td><td class="small">${esc(r.p.cls)}${r.p.post !== "none" ? " · " + esc(r.p.post) : ""}</td>
      <td>${r.pass ? '<span class="pill good">right</span>' : r.falseOcc ? `<span class="pill bad">false occupancy</span>` : r.missed ? '<span class="pill bad">missed occupant</span>' : !r.ok ? '<span class="pill warn">wrong class</span>' : '<span class="pill warn">wrong posture</span>'}${r.childAsAdult ? ' <span class="pill bad">child seat as person</span>' : ""}</td></tr>`).join("");
    const tags = {}; S.rows.forEach((r) => { const t = (tags[r.q.tag] = tags[r.q.tag] || { n: 0, ok: 0 }); t.n++; if (r.pass) t.ok++; });
    $("bsg-traps").innerHTML = `<tr><th>Trap</th><th>Right</th></tr>` + Object.entries(tags).map(([t, v]) => `<tr><td>${esc(t)}</td><td class="mono">${v.ok}/${v.n} ${v.ok === v.n ? '<span class="pill good">ok</span>' : '<span class="pill bad">miss</span>'}</td></tr>`).join("");
    last = S.rows[sel]; drawMap();
    const r = last, q = r.q, f = r.p.f;
    $("bsg-detail").innerHTML = `<div class="label">What ${current === "own" ? "your version" : "model " + current} computed</div>
      <table><tr><td>Cushion load</td><td class="mono">${r1(f.L)} kg</td></tr><tr><td>Peaks above threshold · hip pair</td><td class="mono">${f.peaks} · ${f.hips ? `rows ${f.hips[0].r + 1}/${f.hips[1].r + 1}, ${Math.abs(f.hips[0].c - f.hips[1].c) * 2.5} cm apart` : "none"}</td></tr>
      <tr><td>Long contact strips</td><td class="mono">${f.strips}</td></tr><tr><td>Movement index</td><td class="mono">${f.L < 5 ? "n/a (no load)" : `${r2(f.moveIdx)} ${f.moving ? "(moving)" : "(still)"}`}</td></tr>
      <tr><td>Slow load ripple (0.2 to 0.5 Hz)</td><td class="mono">${r2(f.rippleAmp)} kg, ${Math.round(f.rippleShare * 100)}% of power ${f.ripple ? "(found)" : "(not found)"}</td></tr>
      <tr><td>Load centroid</td><td class="mono">row ${r1(f.cr + 1)}, col ${r1(f.cc + 1)}</td></tr></table>
      <div class="small" style="margin-top:8px"><b>Decision:</b> ${esc(r.p.path.join(" · "))} → <b>${esc(r.p.cls)}</b>${r.p.post !== "none" ? ", " + esc(r.p.post) : ""}</div>
      <div class="small" style="margin-top:6px"><b>Hand mark:</b> ${esc(q.cls)}${q.post !== "none" ? ", " + esc(q.post) : ""} ${r.pass ? '<span class="pill good">match</span>' : '<span class="pill bad">mismatch</span>'}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("bsg-tabs").onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; current = b.dataset.k; render(); };
    $("bsg-opts").onchange = (ev) => { const k = ev.target.dataset.o; if (!k || current !== "own") return; own[k] = ev.target.checked; render(); };
    $("bsg-frame").oninput = (ev) => { frame = +ev.target.value; drawMap(); };
    $("bsg-table").onclick = (ev) => { const tr = ev.target.closest("tr[data-i]"); if (!tr) return; sel = +tr.dataset.i; render(); };
    render();
  });
})();
