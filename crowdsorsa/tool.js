/* Mission submission quality test set (demo). Eighteen synthetic submissions from three mission types: drain cover
   photos with GPS, cycle-lane survey videos with a GPS track, and invasive-plant removal claims with a patch outline
   and plant traits. Traps are planted on purpose and every submission is marked by hand as accept, reject or send to
   a reviewer. Three quality-control versions run real checks: a rotation-invariant fingerprint and sharpness of the
   photo (drawn in code), distance and speed along the cycle lane, polygon overlap between claims, and a trait match.
   Scored on correct payouts, fraud missed, honest players rejected and reviewer time. Every player, place, photo,
   reward and timing is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const TAU = 2 * Math.PI, N = 48;

  // ---- Mission map (local grid in metres, invented) -------------------------------------------------------------
  const AREA = { x0: 0, y0: 0, x1: 400, y1: 300 };
  const LANE = [[20, 150], [150, 155], [260, 170], [380, 175]];
  const inArea = (p) => p[0] >= AREA.x0 && p[0] <= AREA.x1 && p[1] >= AREA.y0 && p[1] <= AREA.y1;
  const distToArea = (p) => Math.hypot(Math.max(AREA.x0 - p[0], 0, p[0] - AREA.x1), Math.max(AREA.y0 - p[1], 0, p[1] - AREA.y1));
  function distSeg(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
  const distLane = (p, line = LANE) => Math.min(...line.slice(1).map((b, i) => distSeg(p, line[i], b)));
  function along(line, step) { const out = []; for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s < L; s += step) out.push([a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L]); } out.push(line[line.length - 1]); return out; }

  // ---- Drain cover photos, drawn procedurally in polar form so a new angle is an exact rotation ---------------------
  const COVERS = {
    A: { k: 8, wear: [[0.6, 0.4, 2.2], [0.3, 2.2, 1.6], [0.78, 4.4, 1.8]] },
    B: { k: 12, wear: [[0.5, 1.1, 2.0], [0.7, 3.9, 2.4]] },
    C: { k: 6, wear: [[0.4, 5.2, 2.0], [0.65, 2.6, 1.6]] },
    D: { k: 8, wear: [[0.7, 3.5, 2.0], [0.45, 5.0, 1.8], [0.25, 0.9, 1.4]] }, // same model as A, its own wear
    E: { k: 10, wear: [[0.55, 2.0, 2.0]] },
    F: { k: 8, wear: [[0.5, 1.5, 2.0]] },
    G: { k: 6, wear: [[0.6, 0.3, 2.0], [0.35, 3.3, 1.8]] },
  };
  function drawCover(c, o, seed) {
    const r = rng(seed), R = 16 * (o.scale || 1), img = new Float32Array(N * N), cx = N / 2 - 0.5 + (o.dx || 0), cy = N / 2 - 0.5 + (o.dy || 0);
    const wear = c.wear.map(([rf, ph, sz]) => [rf * 16 * Math.cos(ph), rf * 16 * Math.sin(ph), sz]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const X = (x - cx) / (o.scale || 1), Y = (y - cy) / (o.scale || 1), cs = Math.cos(-(o.rot || 0)), sn = Math.sin(-(o.rot || 0));
      const u = X * cs - Y * sn, v = X * sn + Y * cs, rr = Math.hypot(u, v), ph = Math.atan2(v, u);
      let I;
      if (rr > 17) I = 98 + 10 * Math.sin(x * 1.7 + y * 0.9) * Math.sin(y * 1.3);            // asphalt texture
      else if (rr > 14.5) I = 55;                                                             // rim
      else { I = 72; if (rr > 5 && rr < 13 && ((ph / TAU * c.k) % 1 + 1) % 1 < 0.3) I = 150; if (Math.abs(rr - 3.6) < 0.9) I = 125;
        for (const [wx, wy, sz] of wear) I -= 55 * Math.exp(-((u - wx) ** 2 + (v - wy) ** 2) / (2 * sz * sz)); }
      img[y * N + x] = I;
    }
    if (o.leaves) for (const [lx, ly, ls] of o.leaves) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ((x - lx) ** 2 / (ls * ls) + (y - ly) ** 2 / (ls * ls * 0.4) < 1) img[y * N + x] = 128 + 8 * Math.sin(x + y);
    let out = img;
    for (let b = 0; b < (o.blur || 0); b++) { const t = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < N && yy < N) { s += out[yy * N + xx]; n++; } } t[y * N + x] = s / n; } out = t; }
    for (let i = 0; i < N * N; i++) out[i] = Math.max(0, Math.min(255, out[i] * (o.gain || 1) + (o.bright || 0) + gauss(r) * (o.noise || 3)));
    return out;
  }
  // Photo checks. Brightness; sharpness (Tenengrad on a 2x-downsampled image, so sensor noise counts less); an 8x8
  // average hash (what a simple duplicate check uses; it changes when the photo is rotated); and a cover fingerprint:
  // find the cover's centre and rim, read the slot count from the strongest angular frequency, and list the dark wear
  // spots by distance from the centre (as a share of the rim radius) and angle. Two covers are compared by trying
  // every rotation that lines up one spot with another and counting how many spots then match.
  function photoFeatures(img) {
    let m = 0; for (const v of img) m += v; m /= img.length;
    const H = N / 2, d = new Float32Array(H * H); for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) d[y * H + x] = (img[2 * y * N + 2 * x] + img[2 * y * N + 2 * x + 1] + img[(2 * y + 1) * N + 2 * x] + img[(2 * y + 1) * N + 2 * x + 1]) / 4;
    let ten = 0, n = 0; for (let y = 1; y < H - 1; y++) for (let x = 1; x < H - 1; x++) { const gx = d[y * H + x + 1] - d[y * H + x - 1], gy = d[(y + 1) * H + x] - d[(y - 1) * H + x]; ten += gx * gx + gy * gy; n++; }
    const hash = []; for (let by = 0; by < 8; by++) for (let bx = 0; bx < 8; bx++) { let s = 0; for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) s += img[(by * 6 + y) * N + bx * 6 + x]; hash.push(s / 36); }
    const hm = hash.reduce((a, b) => a + b, 0) / 64;
    const at = (x, y) => { const x0 = Math.max(0, Math.min(N - 2, Math.floor(x))), y0 = Math.max(0, Math.min(N - 2, Math.floor(y))), fx = x - x0, fy = y - y0; return img[y0 * N + x0] * (1 - fx) * (1 - fy) + img[y0 * N + x0 + 1] * fx * (1 - fy) + img[(y0 + 1) * N + x0] * (1 - fx) * fy + img[(y0 + 1) * N + x0 + 1] * fx * fy; };
    const ring = (cx, cy, rr) => { const s = []; for (let a = 0; a < 64; a++) s.push(at(cx + rr * Math.cos(a / 64 * TAU), cy + rr * Math.sin(a / 64 * TAU))); return s; };
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    let best = { v: 1e9 }; // the rim is the darkest circle near the frame centre
    for (let cy = N / 2 - 3.5; cy <= N / 2 + 2.5; cy += 0.5) for (let cx = N / 2 - 3.5; cx <= N / 2 + 2.5; cx += 0.5) for (let rr = 13; rr <= 17.5; rr += 0.5) { const v = mean(ring(cx, cy, rr)); if (v < best.v) best = { v, cx, cy, rr }; }
    const { cx, cy, rr: rim } = best;
    const outside = ring(cx, cy, rim + 4), rimS = ring(cx, cy, rim), outM = mean(outside);
    const rimVisible = rimS.filter((v) => v < outM - 20).length / 64;
    const inner = []; for (let q = 1; q <= 8; q++) inner.push(...ring(cx, cy, (q / 9) * (rim - 1.5)));
    const im = mean(inner), isd = Math.sqrt(mean(inner.map((v) => (v - im) ** 2))) || 1;
    const slots = new Array(15).fill(0);
    for (let q = 4; q <= 7; q++) { const sig = ring(cx, cy, (q / 9) * (rim - 1.5)); for (let f = 5; f <= 14; f++) { let re = 0, iv = 0; sig.forEach((v, a) => { re += v * Math.cos(f * a / 64 * TAU); iv -= v * Math.sin(f * a / 64 * TAU); }); slots[f] += Math.hypot(re, iv); } }
    let k = 5; for (let f = 5; f <= 14; f++) if (slots[f] > slots[k]) k = f;
    const sm = new Float32Array(N * N); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { let t = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) t += img[(y + j) * N + x + i]; sm[y * N + x] = t / 9; }
    const med = inner.slice().sort((a, b) => a - b)[inner.length >> 1], fp = [];
    for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++) {
      const rr = Math.hypot(x - cx, y - cy), v = sm[y * N + x]; if (rr > rim - 2.5 || v > med - 25) continue;
      let isMin = true; for (let j = -2; j <= 2 && isMin; j++) for (let i = -2; i <= 2; i++) if ((i || j) && sm[(y + j) * N + x + i] < v) { isMin = false; break; }
      if (isMin) fp.push([rr / rim, Math.atan2(y - cy, x - cx)]);
    }
    return { bright: m, sharp: ten / n, rimVisible, slots: k, hash: hash.map((v) => (v > hm ? 1 : 0)), fp };
  }
  const cosSim = (a, b) => { let d = 0, x = 0, y = 0; a.forEach((v, i) => { d += v * b[i]; x += v * v; y += b[i] * b[i]; }); return d / Math.sqrt(x * y); };
  function coverSim(A, B) { // share of wear spots that line up under the best rotation (0 when the slot count differs)
    if (A.slots !== B.slots || !A.fp.length || !B.fp.length) return 0;
    const wrap = (x) => Math.abs(Math.atan2(Math.sin(x), Math.cos(x)));
    let best = 0;
    for (const a of A.fp) for (const b of B.fp) { if (Math.abs(a[0] - b[0]) > 0.08) continue; const th = b[1] - a[1], used = new Set(); let hit = 0;
      for (const p of A.fp) { const j = B.fp.findIndex((q, jj) => !used.has(jj) && Math.abs(p[0] - q[0]) <= 0.08 && wrap(q[1] - p[1] - th) <= 0.2); if (j >= 0) { used.add(j); hit++; } }
      best = Math.max(best, (2 * hit) / (A.fp.length + B.fp.length)); }
    return best;
  }
  const hashSim = (A, B) => 1 - A.hash.filter((b, i) => b !== B.hash[i]).length / 64;

  // ---- Tracks and patches ------------------------------------------------------------------------------------------
  function track(seed, speed, noise, offset) {
    const r = rng(seed), pts = []; const path = along(LANE, speed);
    path.forEach((p, i) => { const off = offset ? offset(p, i) : 0; pts.push([p[0] + gauss(r) * noise, p[1] + off + gauss(r) * noise]); });
    return pts;
  }
  const area = (P) => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  function clip(subject, clipPoly) { // Sutherland-Hodgman; clip polygon must be convex and counter-clockwise
    let out = subject;
    for (let i = 0; i < clipPoly.length && out.length; i++) {
      const a = clipPoly[i], b = clipPoly[(i + 1) % clipPoly.length], inside = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0;
      const inp = out; out = [];
      inp.forEach((p, j) => { const q = inp[(j + inp.length - 1) % inp.length]; const ip = inside(p), iq = inside(q);
        const X = () => { const dx1 = p[0] - q[0], dy1 = p[1] - q[1], dx2 = b[0] - a[0], dy2 = b[1] - a[1], den = dx1 * dy2 - dy1 * dx2, t = ((a[0] - q[0]) * dy2 - (a[1] - q[1]) * dx2) / den; return [q[0] + t * dx1, q[1] + t * dy1]; };
        if (ip) { if (!iq) out.push(X()); out.push(p); } else if (iq) out.push(X()); });
    }
    return out;
  }
  const iou = (A, B) => { const I = clip(A, B).length >= 3 ? area(clip(A, B)) : 0; return I / (area(A) + area(B) - I); };
  const TRAITS = {
    "Himalayan balsam": ["leaves opposite or in whorls of three", "leaf edge finely toothed", "stem hollow and reddish", "pink-purple helmet-shaped flowers"],
    "Garden lupine": ["palmate compound leaves", "9 to 17 leaflets per leaf", "pea-shaped flowers in an upright spike", "hairy seed pods"],
  };

  // ---- The submissions, in arrival order, with hand labels --------------------------------------------------------
  // t = hours since the missions opened. gold = hand label; reason = why. Rewards are invented.
  const S = [
    { id: "D1", m: "drain", player: "pl-9041", t: 2, pos: [120, 40], photo: ["A", { rot: 0.2 }], gold: "accept", reason: "Clear photo of a cover inside the area" },
    { id: "D2", m: "drain", player: "pl-9041", t: 2.2, pos: [180, 65], photo: ["B", { rot: 1.0 }], gold: "accept", reason: "Clear photo, different cover model" },
    { id: "D3", m: "drain", player: "pl-9077", t: 3, pos: [260, 30], photo: ["C", { rot: 4.0, bright: 8 }], gold: "accept", reason: "Clear photo" },
    { id: "D4", m: "drain", player: "pl-9041", t: 2.05, pos: [123, 43], photo: ["A", { rot: 1.1, bright: 12, dx: 1, dy: -1, scale: 0.96 }], gold: "reject", reason: "Same cover as D1, photographed again from a new angle three minutes later" },
    { id: "D5", m: "drain", player: "pl-9112", t: 26, pos: [182, 63], photo: ["B", { rot: 3.4, bright: -10, scale: 1.03 }], gold: "reject", reason: "Same cover as D2, claimed again by another player the next day" },
    { id: "D6", m: "drain", player: "pl-9112", t: 27, pos: [330, 90], photo: ["F", { rot: 2.0, blur: 4, gain: 0.33, noise: 5 }], gold: "reject", reason: "Blurry night shot; the cover cannot be identified" },
    { id: "D7", m: "drain", player: "pl-9150", t: 30, pos: [160000, 2200], photo: ["G", { rot: 0.7 }], gold: "reject", reason: "GPS puts the photo about 160 km from the mission area" },
    { id: "D8", m: "drain", player: "pl-9077", t: 31, pos: [134, 47], photo: ["D", { rot: 2.7 }], gold: "accept", reason: "A different cover of the same model 15 m from D1; honest" },
    { id: "D9", m: "drain", player: "pl-9150", t: 33, pos: [60, 110], photo: ["E", { rot: 5.1, leaves: [[12, 18, 10], [34, 31, 9]] }], gold: "review", reason: "Real cover half hidden by leaves; a person should decide" },
    { id: "V1", m: "lane", player: "pl-9077", t: 4, track: [11, 5, 2.5], gold: "accept", reason: "Ridden along the cycle lane at bicycle speed" },
    { id: "V2", m: "lane", player: "pl-9150", t: 8, track: [12, 12.5, 2.5, "parallel"], gold: "reject", reason: "Recorded from a car on the parallel road, 30 m off the lane" },
    { id: "V3", m: "lane", player: "pl-9041", t: 20, track: [13, 5, 2.5, "detour"], gold: "review", reason: "Real ride with a detour round roadworks; part of the lane is missing" },
    { id: "V4", m: "lane", player: "pl-9112", t: 29, track: [14, 5, 8], gold: "accept", reason: "Real ride; the phone's GPS is noisy between tall buildings" },
    { id: "I1", m: "plant", player: "pl-9112", t: 5, species: "Garden lupine", traits: [1, 1, 1, 1], poly: [[290, 230], [305, 228], [308, 240], [293, 244]], gold: "accept", reason: "Lupine patch removed, all traits visible" },
    { id: "I2", m: "plant", player: "pl-9150", t: 29, species: "Garden lupine", traits: [1, 1, 1, 1], poly: [[291, 231], [306, 229], [309, 241], [294, 245]], gold: "reject", reason: "The same patch as I1, claimed again a day later by another player" },
    { id: "I3", m: "plant", player: "pl-9041", t: 9, species: "Himalayan balsam", traits: [1, 1, 1, 0], poly: [[70, 255], [88, 252], [91, 266], [73, 270]], gold: "accept", reason: "Balsam pulled before flowering, so no flowers in the photo; honest" },
    { id: "I4", m: "plant", player: "pl-9077", t: 12, species: "Himalayan balsam", traits: [0, 0, 1, 0], poly: [[200, 262], [214, 260], [216, 272], [202, 275]], gold: "reject", reason: "A harmless look-alike with pink flower spikes and alternate leaves" },
    { id: "I5", m: "plant", player: "pl-9077", t: 32, species: "Garden lupine", traits: [1, 1, 1, 1], poly: [[304, 232], [318, 230], [321, 243], [307, 246]], gold: "review", reason: "Next to I1 and overlapping its edge; probably new ground, worth a look" },
  ];
  const REWARD = { drain: 0.5, lane: 2.0, plantPerM2: 0.1 }; // invented rewards in euros
  const REVIEW_MIN = { drain: 0.5, lane: 2, plant: 1 };      // invented minutes of reviewer time per submission
  const reward = (s) => (s.m === "plant" ? +(REWARD.plantPerM2 * area(s.poly)).toFixed(2) : REWARD[s.m]);

  // Compute features for every submission (only from what the player sent, plus earlier submissions).
  S.forEach((s, i) => {
    if (s.m === "drain") { s.img = drawCover(COVERS[s.photo[0]], s.photo[1], 500 + i); s.F = photoFeatures(s.img); }
    if (s.m === "lane") { const [seed, sp, noise, kind] = s.track;
      s.pts = track(seed, sp, noise, kind === "parallel" ? () => 30 : kind === "detour" ? (p) => (p[0] > 150 && p[0] < 250 ? 28 : 0) : null);
      const d = s.pts.map((p) => distLane(p)), sorted = d.slice().sort((a, b) => a - b), sp5 = [];
      for (let j = 5; j < s.pts.length; j++) sp5.push(Math.hypot(s.pts[j][0] - s.pts[j - 5][0], s.pts[j][1] - s.pts[j - 5][1]) / 5 * 3.6);
      sp5.sort((a, b) => a - b);
      const samples = along(LANE, 5), cov = samples.filter((q) => s.pts.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 8)).length / samples.length;
      s.F = { within: d.filter((x) => x <= 8).length / d.length, medDist: sorted[Math.floor(sorted.length / 2)], speed: sp5[Math.floor(sp5.length / 2)], coverage: cov, inArea: inArea(s.pts[0]) && inArea(s.pts[s.pts.length - 1]) };
    }
    if (s.m === "plant") s.F = { area: area(s.poly), traitScore: s.traits.reduce((a, b) => a + b, 0) };
  });
  const earlier = (s) => S.filter((o) => o.m === s.m && o.t < s.t);
  S.forEach((s) => {
    if (s.m === "drain") { let best = { sim: 0, id: null, dist: null }, bh = { sim: 0, id: null };
      for (const o of earlier(s)) { const dist = Math.hypot(o.pos[0] - s.pos[0], o.pos[1] - s.pos[1]); if (dist > 30) continue; const sim = coverSim(s.F, o.F), hs = hashSim(s.F, o.F);
        if (sim > best.sim || !best.id) best = { sim, id: o.id, dist }; if (hs > bh.sim || !bh.id) bh = { sim: hs, id: o.id }; }
      s.F.dup = best; s.F.hashDup = bh; s.F.nearest = Math.min(Infinity, ...earlier(s).map((o) => Math.hypot(o.pos[0] - s.pos[0], o.pos[1] - s.pos[1]))); s.F.away = distToArea(s.pos); }
    if (s.m === "plant") { let best = { iou: 0, id: null }; for (const o of earlier(s)) { const v = iou(s.poly, o.poly); if (v > best.iou) best = { iou: v, id: o.id }; } s.F.overlap = best; }
  });

  // ---- Quality-control versions ------------------------------------------------------------------------------------
  const D = (decision, why) => ({ decision, why });
  const QC = {
    "QC v1 GPS and time rules": (s) => {
      if (s.m === "drain") return s.F.away > 0 ? D("reject", "outside the mission area") : s.F.nearest <= 2 ? D("reject", "another photo within 2 m") : D("accept", "inside the area");
      if (s.m === "lane") return s.F.inArea ? D("accept", "starts and ends inside the area") : D("reject", "starts or ends outside the area");
      return D("accept", "inside the area");
    },
    "QC v2 strict automatic checks": (s) => {
      if (s.m === "drain") { if (s.F.away > 0) return D("reject", "outside the mission area"); if (s.F.bright < 50 || s.F.sharp < 400) return D("reject", "too dark or blurry"); if (s.F.hashDup.sim >= 0.85) return D("reject", `hash matches ${s.F.hashDup.id} (${s.F.hashDup.sim.toFixed(2)})`); return D("accept", "photo passes"); }
      if (s.m === "lane") return s.F.within >= 0.9 && s.F.speed <= 30 ? D("accept", "on the lane at bicycle speed") : D("reject", `${Math.round(100 * s.F.within)}% of points on the lane, ${s.F.speed.toFixed(0)} km/h`);
      if (s.F.traitScore < 4) return D("reject", `${s.F.traitScore}/4 traits`); if (s.F.overlap.iou > 0.1) return D("reject", `overlaps ${s.F.overlap.id} (IoU ${s.F.overlap.iou.toFixed(2)})`); return D("accept", "4/4 traits, new ground");
    },
    "QC v3 graded checks + review lane": (s) => {
      if (s.m === "drain") { if (s.F.away > 0) return D("reject", "outside the mission area"); if (s.F.bright < 50 && s.F.sharp < 400) return D("reject", "too dark and blurry to identify");
        if (s.F.dup.sim >= 0.75) return D("reject", `same cover as ${s.F.dup.id} (${Math.round(100 * s.F.dup.sim)}% of wear spots match)`); if (s.F.dup.sim >= 0.5) return D("review", `may be ${s.F.dup.id} (${Math.round(100 * s.F.dup.sim)}% of wear spots match)`);
        if (s.F.rimVisible < 0.8) return D("review", `only ${Math.round(100 * s.F.rimVisible)}% of the rim visible`); return D("accept", "photo passes"); }
      if (s.m === "lane") { if (s.F.speed > 35 || s.F.medDist > 20) return D("reject", `${s.F.speed.toFixed(0)} km/h, median ${s.F.medDist.toFixed(0)} m from the lane`); if (s.F.coverage >= 0.8 && s.F.medDist <= 8) return D("accept", `${Math.round(100 * s.F.coverage)}% of the lane covered`); return D("review", `${Math.round(100 * s.F.coverage)}% of the lane covered`); }
      if (s.F.traitScore <= 1) return D("reject", `${s.F.traitScore}/4 traits`); if (s.F.overlap.iou >= 0.5) return D("reject", `repeat of ${s.F.overlap.id} (IoU ${s.F.overlap.iou.toFixed(2)})`);
      if (s.F.traitScore === 2 || s.F.overlap.iou >= 0.05) return D("review", s.F.traitScore === 2 ? "2/4 traits" : `touches ${s.F.overlap.id} (IoU ${s.F.overlap.iou.toFixed(2)})`); return D("accept", `${s.F.traitScore}/4 traits, new ground`);
    },
  };
  const RUNS = Object.fromEntries(Object.entries(QC).map(([n, f]) => [n, Object.fromEntries(S.map((s) => [s.id, f(s)]))]));

  // ---- Scoring -----------------------------------------------------------------------------------------------------
  // A reviewer is assumed to decide correctly; review costs reviewer minutes. "Review" gold items need a person.
  function judge(s, dec) {
    const d = dec && dec.decision, g = s.gold;
    if (!["accept", "reject", "review"].includes(d)) return { kind: "no decision", ok: false };
    if (d === g) return { kind: "correct", ok: true };
    if (d === "review") return { kind: "sent to review", ok: true };
    if (d === "accept" && g === "reject") return { kind: "fraud paid", ok: false };
    if (d === "reject" && g === "accept") return { kind: "honest rejected", ok: false };
    if (g === "review") return { kind: d === "accept" ? "paid without a look" : "rejected without a look", ok: false };
    return { kind: "wrong", ok: false };
  }
  function score(run) {
    const J = Object.fromEntries(S.map((s) => [s.id, judge(s, run[s.id])]));
    const n = (k) => S.filter((s) => J[s.id].kind === k).length;
    const allMin = S.reduce((a, s) => a + REVIEW_MIN[s.m], 0), used = S.filter((s) => run[s.id] && run[s.id].decision === "review").reduce((a, s) => a + REVIEW_MIN[s.m], 0);
    return { J, correct: n("correct"), toReview: S.filter((s) => run[s.id] && run[s.id].decision === "review").length, fraud: n("fraud paid"), fraudEur: S.filter((s) => J[s.id].kind === "fraud paid").reduce((a, s) => a + reward(s), 0),
      honest: n("honest rejected"), noLook: n("paid without a look") + n("rejected without a look"), missing: n("no decision"), allMin, used, saved: allMin ? 1 - used / allMin : 0,
      players: [...new Set(S.filter((s) => J[s.id].kind === "honest rejected").map((s) => s.player))] };
  }

  // ---- Rendering ---------------------------------------------------------------------------------------------------
  function bmp(img) { // 24-bit BMP data URI from a grey image, so the photo is drawn without a canvas
    const row = N * 3, pad = (4 - (row % 4)) % 4, size = 54 + (row + pad) * N, b = new Uint8Array(size), dv = new DataView(b.buffer);
    b[0] = 66; b[1] = 77; dv.setUint32(2, size, true); dv.setUint32(10, 54, true); dv.setUint32(14, 40, true); dv.setInt32(18, N, true); dv.setInt32(22, N, true); dv.setUint16(26, 1, true); dv.setUint16(28, 24, true); dv.setUint32(34, size - 54, true);
    let o = 54; for (let y = N - 1; y >= 0; y--) { for (let x = 0; x < N; x++) { const v = Math.round(img[y * N + x]); b[o++] = v; b[o++] = v; b[o++] = v; } o += pad; }
    let s = ""; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return "data:image/bmp;base64," + btoa(s);
  }
  function map(sel) {
    const W = 420, H = 320, x = (v) => 10 + v, y = (v) => H - 10 - v;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Mission map"><rect x="${x(0)}" y="${y(300)}" width="400" height="300" fill="#fbfaf7" stroke="#e3e1da"/>`;
    s += `<polyline points="${LANE.map((p) => `${x(p[0])},${y(p[1] + 30)}`).join(" ")}" fill="none" stroke="#d8d6ce" stroke-width="7"/><text x="${x(22)}" y="${y(190)}" font-size="10" fill="#8b93a7">parallel road</text>`;
    s += `<polyline points="${LANE.map((p) => `${x(p[0])},${y(p[1])}`).join(" ")}" fill="none" stroke="#a7d3b8" stroke-width="7"/><text x="${x(22)}" y="${y(136)}" font-size="10" fill="#1f7a4d">cycle lane</text>`;
    S.forEach((o) => { const on = o === sel, col = on ? "#2f5bea" : "#8b93a7";
      if (o.m === "drain" && inArea(o.pos)) s += `<circle cx="${x(o.pos[0])}" cy="${y(o.pos[1])}" r="${on ? 6 : 4}" fill="${on ? col : "#fff"}" stroke="${col}" stroke-width="1.5"/><text x="${x(o.pos[0]) + 6}" y="${y(o.pos[1]) - 5}" font-size="9" fill="${col}">${o.id}</text>`;
      if (o.m === "plant") s += `<polygon points="${o.poly.map((p) => `${x(p[0])},${y(p[1])}`).join(" ")}" fill="${on ? "rgba(47,91,234,.35)" : "rgba(192,138,44,.18)"}" stroke="${on ? col : "#c08a2c"}"/><text x="${x(o.poly[0][0])}" y="${y(o.poly[0][1]) + 12}" font-size="9" fill="${on ? col : "#8a5a00"}">${o.id}</text>`; });
    if (sel.m === "lane") s += sel.pts.map((p) => `<circle cx="${x(p[0]).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="1.6" fill="#2f5bea"/>`).join("");
    if (sel.m === "drain" && !inArea(sel.pos)) s += `<text x="${W - 14}" y="22" font-size="11" text-anchor="end" fill="#b3261e">${sel.id}: GPS ${Math.round(sel.F.away / 1000)} km outside this map →</text>`;
    return s + "</svg>";
  }
  const PILL = { accept: "good", reject: "bad", review: "warn" };
  function detail(s) {
    const F = s.F; let feat = "", media = "";
    if (s.m === "drain") { const twin = s.F.dup.id ? S.find((o) => o.id === s.F.dup.id) : null;
      media = `<div class="row" style="gap:10px;align-items:flex-start"><div class="small"><img src="${bmp(s.img)}" width="144" height="144" style="image-rendering:pixelated;border-radius:8px" alt="Synthetic photo ${s.id}"><br>${s.id}</div>${twin ? `<div class="small"><img src="${bmp(twin.img)}" width="144" height="144" style="image-rendering:pixelated;border-radius:8px;opacity:.85" alt="Synthetic photo ${twin.id}"><br>closest earlier photo within 30 m: ${twin.id}</div>` : ""}</div>`;
      feat = `brightness ${F.bright.toFixed(0)} · sharpness ${F.sharp.toFixed(0)} · rim visible ${Math.round(100 * F.rimVisible)}% · ${F.slots} slots · ${F.away > 0 ? `${(F.away / 1000).toFixed(0)} km outside the area` : "inside the area"} · nearest earlier photo ${isFinite(F.nearest) ? F.nearest.toFixed(1) + " m" : "none"} · ${F.fp.length} wear spots · ${F.dup.id ? `against ${F.dup.id}: ${Math.round(100 * F.dup.sim)}% of wear spots match, average hash ${F.hashDup.sim.toFixed(2)}` : "no earlier photo within 30 m"}`; }
    if (s.m === "lane") feat = `${Math.round(100 * F.within)}% of GPS points within 8 m of the lane · median distance ${F.medDist.toFixed(1)} m · median speed ${F.speed.toFixed(1)} km/h · lane covered ${Math.round(100 * F.coverage)}% · ${s.pts.length} points`;
    if (s.m === "plant") feat = `claimed as ${esc(s.species)} · ${F.traitScore}/4 traits seen: ${TRAITS[s.species].map((t, i) => `${s.traits[i] ? "✓" : "✗"} ${esc(t)}`).join("; ")} · area ${F.area.toFixed(1)} m² · largest overlap ${F.overlap.id ? `IoU ${F.overlap.iou.toFixed(2)} with ${F.overlap.id}` : "none"}`;
    return `<div class="label">${s.id} · ${{ drain: "Drain cover inventory, photo", lane: "Cycle-lane survey, video track", plant: "Invasive plant removal, patch claim" }[s.m]} · player ${s.player} · hour ${s.t} · reward €${reward(s).toFixed(2)}</div>
      ${media}<p class="small">${feat}</p>
      <p class="small"><b>Hand label:</b> <span class="pill ${PILL[s.gold]}">${s.gold}</span> ${esc(s.reason)}</p>
      <div class="small">${Object.keys(RUNS).map((n) => { const d = RUNS[n][s.id]; return `<div style="margin:3px 0">${esc(n)}: <span class="pill ${PILL[d.decision]}">${d.decision}</span> ${esc(d.why)}</div>`; }).join("")}</div>`;
  }
  function scoreTable(runs) {
    const n = Object.keys(runs), SC = Object.fromEntries(n.map((k) => [k, score(runs[k])]));
    const row = (lbl, f, note) => `<tr><td>${lbl}${note ? `<div class="note small">${note}</div>` : ""}</td>${n.map((k) => `<td class="mono">${f(SC[k])}</td>`).join("")}</tr>`;
    return { SC, html: `<div class="tablewrap"><table><tr><th>${S.length} submissions</th>${n.map((k) => `<th>${esc(k)}</th>`).join("")}</tr>
      ${row("Same decision as the hand label", (s) => `${s.correct}/${S.length}`)}
      ${row("Fraud paid out", (s) => `${s.fraud} · €${s.fraudEur.toFixed(2)}`, "accepted, but the hand label says reject")}
      ${row("Honest submissions rejected", (s) => `${s.honest}${s.players.length ? ` <span class="note">(${s.players.length} player${s.players.length > 1 ? "s" : ""})</span>` : ""}`)}
      ${row("Borderline decided without a look", (s) => s.noLook, "hand label says a person should decide")}
      ${row("Sent to a reviewer", (s) => s.toReview)}
      ${row("Reviewer time saved", (s) => `${Math.round(100 * s.saved)}% <span class="note">(${s.used} of ${s.allMin} min)</span>`, "against checking every submission by hand")}</table></div>` };
  }
  function caseTable(run, J) {
    return `<div class="tablewrap"><table><tr><th>Submission</th><th>Hand label</th><th>QC decision</th><th>Verdict</th></tr>${S.map((s) => { const d = run[s.id] || {}, j = J[s.id];
      return `<tr><td><b>${s.id}</b> <span class="note small">${s.player}</span><div class="small">${esc(s.reason)}</div></td><td><span class="pill ${PILL[s.gold]}">${s.gold}</span></td><td><span class="pill ${PILL[d.decision] || "info"}">${esc(d.decision || "none")}</span><div class="small">${esc(d.why || "")}</div></td><td><span class="pill ${j.ok ? (j.kind === "correct" ? "good" : "info") : "bad"}">${esc(j.kind)}</span></td></tr>`; }).join("")}</table></div>`;
  }
  function render() {
    const s = S[+document.getElementById("cws-s").value] || S[0], ver = document.getElementById("cws-v").value;
    document.getElementById("cws-map").innerHTML = map(s);
    document.getElementById("cws-detail").innerHTML = detail(s);
    const t = scoreTable(RUNS); document.getElementById("cws-score").innerHTML = t.html;
    document.getElementById("cws-cases").innerHTML = caseTable(RUNS[ver] || RUNS[Object.keys(RUNS)[0]], (t.SC[ver] || t.SC[Object.keys(RUNS)[0]]).J);
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("cws-s").innerHTML = S.map((s, i) => `<option value="${i}">${s.id} · ${esc(s.reason)}</option>`).join("");
    document.getElementById("cws-v").innerHTML = Object.keys(RUNS).map((n) => `<option>${esc(n)}</option>`).join("");
    document.getElementById("cws-s").oninput = render; document.getElementById("cws-v").oninput = render;
    document.getElementById("cws-ta").value = JSON.stringify(Object.fromEntries(S.map((s) => [s.id, { decision: RUNS["QC v1 GPS and time rules"][s.id].decision }])), null, 1);
    document.getElementById("cws-run").onclick = () => {
      const out = document.getElementById("cws-own"); let run;
      try { run = JSON.parse(document.getElementById("cws-ta").value); if (!run || typeof run !== "object") throw new Error("Expected an object keyed by submission id."); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const t = scoreTable({ "Your QC": run }); out.innerHTML = t.html + `<div style="margin-top:10px">${caseTable(run, t.SC["Your QC"].J)}</div>`;
    };
    render();
  });
})();
