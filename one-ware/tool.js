/* Generated model shift test set (demo). Synthetic 16x16 PCB pad images (OK / NOK: scratch, solder void, bridge),
   rendered under shifted conditions (lighting, a second camera, a new board revision, small defects) with a clean
   held-out split per condition. Three stand-in "generated" models with different prefilters are trained in the
   browser, quantised to fixed point, and scored per condition on accuracy, defect catch rate and calibration (ECE).
   Images, models and conditions are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const S = 16, N = S * S;

  // Board layouts per revision: substrate level, copper pad rectangle, trace.
  const REV = {
    A: { mask: 85, pad: [4, 5, 11, 10], trace: [11, 7, 15, 8] },
    B: { mask: 105, pad: [6, 4, 13, 9], trace: [0, 6, 6, 7] },
  };
  const CONDITIONS = [
    { id: "val", name: "Validation split (same conditions as training)", rev: "A", gain: 1, glare: 0, blur: false, noise: 5, small: false },
    { id: "dim", name: "Dim lighting", rev: "A", gain: 0.62, glare: 0, blur: false, noise: 5, small: false },
    { id: "glare", name: "Bright light with glare", rev: "A", gain: 1.12, glare: 45, blur: false, noise: 5, small: false },
    { id: "cam2", name: "Second camera (softer, noisier)", rev: "A", gain: 1, glare: 0, blur: true, noise: 9, small: false },
    { id: "revB", name: "Board revision B", rev: "B", gain: 1, glare: 0, blur: false, noise: 5, small: false },
    { id: "small", name: "Small defects only", rev: "A", gain: 1, glare: 0, blur: false, noise: 5, small: true },
  ];
  const DEFECTS = ["scratch", "solder void", "bridge"];

  function render(rev, defect, size, r) {
    const L = REV[rev]; const im = new Float32Array(N).fill(L.mask);
    const fill = (x0, y0, x1, y1, v) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x >= 0 && y >= 0 && x < S && y < S) im[y * S + x] = v; };
    fill(L.trace[0], L.trace[1], L.trace[2], L.trace[3], 170); fill(L.pad[0], L.pad[1], L.pad[2], L.pad[3], 200);
    const [px0, py0, px1, py1] = L.pad; const ri = (a, b) => a + Math.floor(r() * (b - a + 1));
    if (defect === "scratch") { const len = size === "small" ? ri(2, 3) : ri(5, 7); let x = ri(px0, px1 - 2), y = ri(py0, py1); const dy = r() < 0.5 ? 0 : 1; for (let k = 0; k < len; k++) { if (x <= px1 && y <= py1) im[y * S + x] = 105; x++; if (dy && k % 2) y++; } }
    if (defect === "solder void") { const w = size === "small" ? 1 : ri(2, 3); const x = ri(px0 + 1, px1 - w), y = ri(py0 + 1, py1 - w); fill(x, y, x + w - 1, y + w - 1, 118); }
    if (defect === "bridge") { const len = size === "small" ? ri(1, 2) : ri(3, 4); const x = ri(px0 + 1, px1 - 1); const up = r() < 0.5; for (let k = 1; k <= len; k++) { const y = up ? py0 - k : py1 + k; if (y >= 0 && y < S) { im[y * S + x] = 190; if (size !== "small" && x + 1 < S) im[y * S + x + 1] = 190; } } }
    return im;
  }
  // Camera and lighting: gain, glare gradient, optional blur, sensor noise, 8-bit quantisation.
  function capture(im, c, r, gainJitter) {
    const g = c.gain * (1 + gainJitter * (r() - 0.5)); let out = new Float32Array(N);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) out[y * S + x] = im[y * S + x] * g + (c.glare * (x + y)) / (2 * (S - 1));
    if (c.blur) { const b = new Float32Array(N); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && xx >= 0 && yy < S && xx < S) { s += out[yy * S + xx] * (dx || dy ? 1 : 2); n += dx || dy ? 1 : 2; } } b[y * S + x] = s / n; } out = b; }
    for (let i = 0; i < N; i++) out[i] = Math.max(0, Math.min(255, Math.round(out[i] + c.noise * gauss(r))));
    return out;
  }
  function makeSet(c, n, seed, gainJitter) {
    const r = rng(seed); const xs = [];
    for (let i = 0; i < n; i++) { const y = i % 2; const defect = y ? DEFECTS[Math.floor(r() * 3)] : null; xs.push({ img: capture(render(c.rev, defect, c.small ? "small" : r() < 0.2 ? "small" : "normal", r), c, r, gainJitter), y, rev: c.rev, defect }); }
    return xs;
  }
  const GOLDEN = { A: render("A", null, "normal", rng(1)), B: render("B", null, "normal", rng(1)) };

  // Prefilters: what each stand-in generated model sees.
  const standardise = (v) => { let m = 0; for (const a of v) m += a; m /= v.length; let s = 0; for (const a of v) s += (a - m) ** 2; s = Math.sqrt(s / v.length) || 1; return Array.from(v, (a) => (a - m) / s); };
  const PREFILTERS = {
    raw: (s) => Array.from(s.img, (a) => (a - 128) / 64), // fixed scaling, set once from the training camera
    norm: (s) => standardise(s.img),
    golden: (s) => { const a = standardise(s.img), g = standardise(GOLDEN[s.rev]); return a.map((v, i) => v - g[i]); },
  };
  const MODELS = [
    { id: "G1", name: "G1 · raw pixels", pre: "raw", hidden: 12 },
    { id: "G2", name: "G2 · brightness-normalising prefilter", pre: "norm", hidden: 12 },
    { id: "G3", name: "G3 · difference to the golden sample", pre: "golden", hidden: 12 },
  ];

  // Two-layer network (ReLU hidden layer, sigmoid output), mini-batch SGD with momentum and cross-entropy loss.
  function train(X, Y, hidden, seed, epochs) {
    const r = rng(seed), D = X[0].length; const W1 = Array.from({ length: hidden }, () => Float64Array.from({ length: D }, () => gauss(r) * Math.sqrt(2 / D))), b1 = new Float64Array(hidden), W2 = Float64Array.from({ length: hidden }, () => gauss(r) * Math.sqrt(1 / hidden)); let b2 = 0;
    const V1 = W1.map(() => new Float64Array(D)), vb1 = new Float64Array(hidden), V2 = new Float64Array(hidden); let vb2 = 0;
    const lr = 0.01, mom = 0.9, B = 16, idx = X.map((_, i) => i); const h = new Float64Array(hidden);
    for (let ep = 0; ep < epochs; ep++) {
      for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
      for (let s = 0; s < idx.length; s += B) {
        const gW1 = W1.map(() => new Float64Array(D)), gb1 = new Float64Array(hidden), gW2 = new Float64Array(hidden); let gb2 = 0; const n = Math.min(B, idx.length - s);
        for (let k = s; k < s + n; k++) {
          const x = X[idx[k]], y = Y[idx[k]]; let z = b2;
          for (let j = 0; j < hidden; j++) { let a = b1[j]; const w = W1[j]; for (let d = 0; d < D; d++) a += w[d] * x[d]; h[j] = a > 0 ? a : 0; z += W2[j] * h[j]; }
          const p = 1 / (1 + Math.exp(-z)), g = p - y; gb2 += g;
          for (let j = 0; j < hidden; j++) { gW2[j] += g * h[j]; if (h[j] > 0) { const gh = g * W2[j]; gb1[j] += gh; const gw = gW1[j]; for (let d = 0; d < D; d++) gw[d] += gh * x[d]; } }
        }
        for (let j = 0; j < hidden; j++) { V2[j] = mom * V2[j] - (lr * gW2[j]) / n; W2[j] += V2[j]; vb1[j] = mom * vb1[j] - (lr * gb1[j]) / n; b1[j] += vb1[j]; const w = W1[j], v = V1[j], gw = gW1[j]; for (let d = 0; d < D; d++) { v[d] = mom * v[d] - lr * (gw[d] / n + 1e-4 * w[d]); w[d] += v[d]; } }
        vb2 = mom * vb2 - (lr * gb2) / n; b2 += vb2;
      }
    }
    return { W1, b1, W2, b2, hidden, D };
  }
  function forward(M, x, Q) {
    let z = M.b2;
    for (let j = 0; j < M.hidden; j++) {
      let a = M.b1[j]; const w = Q ? Q.W1[j] : M.W1[j];
      for (let d = 0; d < M.D; d++) a += w[d] * (Q ? Q.qin(x[d]) : x[d]);
      let hj = a > 0 ? a : 0; if (Q) hj = Q.qh(hj);
      z += (Q ? Q.W2[j] : M.W2[j]) * hj;
    }
    return 1 / (1 + Math.exp(-z));
  }
  // Fixed-point export: symmetric per-tensor weights at `bits`, 8-bit inputs and hidden activations, ranges taken from the training set.
  function quantise(M, Xtrain, bits) {
    const lv = 2 ** (bits - 1) - 1; const qv = (arr) => { let mx = 0; for (const w of arr) mx = Math.max(mx, Math.abs(w)); const s = mx / lv || 1; return Float64Array.from(arr, (w) => Math.round(w / s) * s); };
    let inMax = 0; for (const x of Xtrain) for (const v of x) inMax = Math.max(inMax, Math.abs(v));
    let hMax = 0; for (const x of Xtrain) for (let j = 0; j < M.hidden; j++) { let a = M.b1[j]; for (let d = 0; d < M.D; d++) a += M.W1[j][d] * x[d]; hMax = Math.max(hMax, a); }
    const si = inMax / 127 || 1, sh = hMax / 255 || 1;
    return { W1: M.W1.map(qv), W2: qv(M.W2), qin: (v) => Math.max(-127, Math.min(127, Math.round(v / si))) * si, qh: (v) => Math.min(255, Math.round(v / sh)) * sh, inMax, hMax };
  }
  function metrics(ps, ys) {
    let ok = 0, tp = 0, pos = 0; const bins = Array.from({ length: 10 }, () => ({ n: 0, conf: 0, acc: 0 }));
    ps.forEach((p, i) => { const pred = p >= 0.5 ? 1 : 0, right = pred === ys[i]; if (right) ok++; if (ys[i]) { pos++; if (pred) tp++; } const conf = Math.max(p, 1 - p); const b = bins[Math.min(9, Math.floor((conf - 0.5) * 20))]; b.n++; b.conf += conf; b.acc += right ? 1 : 0; });
    const ece = bins.reduce((s, b) => s + (b.n ? (b.n / ps.length) * Math.abs(b.acc / b.n - b.conf / b.n) : 0), 0);
    return { acc: ok / ps.length, recall: tp / pos, ece, bins };
  }

  let STATE = null;
  function build(augment, bits) {
    const base = CONDITIONS[0];
    let trainSet = makeSet(base, 700, 101, 0.14);
    if (augment) trainSet = trainSet.concat(makeSet({ ...base, gain: 0.8 }, 150, 102, 0.5), makeSet({ ...base, gain: 1.1, glare: 25 }, 150, 103, 0.3));
    const tests = CONDITIONS.map((c, k) => ({ c, set: makeSet(c, 300, 500 + k, 0.14) }));
    const results = MODELS.map((m, mi) => {
      const pre = PREFILTERS[m.pre]; const X = trainSet.map(pre), Y = trainSet.map((s) => s.y);
      const M = train(X, Y, m.hidden, 7 + mi, 40); const Q = quantise(M, X, bits);
      const per = tests.map(({ c, set }) => { const Xt = set.map(pre), yt = set.map((s) => s.y); const fp = metrics(Xt.map((x) => forward(M, x)), yt), q = metrics(Xt.map((x) => forward(M, x, Q)), yt); return { c, fp, q }; });
      return { m, per, Q };
    });
    return { augment, bits, trainN: trainSet.length, tests, results };
  }

  const pc = (v) => `${(100 * v).toFixed(1)}%`;
  const qcost = (p) => { const d = 100 * (p.fp.acc - p.q.acc); return Math.abs(d) < 0.05 ? "no change" : d > 0 ? `costs ${d.toFixed(1)} points` : `gains ${(-d).toFixed(1)} points`; };
  const thumb = (img) => { let s = `<svg viewBox="0 0 ${S} ${S}" width="56" height="56" shape-rendering="crispEdges" style="border-radius:4px;display:block">`; for (let i = 0; i < N; i++) { const v = img[i] | 0; s += `<rect x="${i % S}" y="${(i / S) | 0}" width="1" height="1" fill="rgb(${Math.round(v * 0.75)},${v},${Math.round(v * 0.6)})"/>`; } return s + "</svg>"; };
  function reliability(per) {
    const W = 300, H = 220, L = 34, B = 26, T = 8, R = 8; const x = (v) => L + ((v - 0.5) / 0.5) * (W - L - R), y = (v) => T + (1 - v) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Reliability diagram"><line x1="${x(0.5)}" y1="${y(0.5)}" x2="${x(1)}" y2="${y(1)}" stroke="#c9c7bf" stroke-dasharray="4 3"/>`;
    [0.5, 0.75, 1].forEach((v) => { s += `<text x="${x(v)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">${v}</text><text x="${L - 4}" y="${y(v) + 3}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`; });
    [["fp", "#2f5bea"], ["q", "#c08a2c"]].forEach(([k, col]) => { const pts = per[k].bins.filter((b) => b.n >= 5).map((b) => [b.conf / b.n, b.acc / b.n]); s += `<path d="${pts.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join("")}" fill="none" stroke="${col}" stroke-width="2"/>${pts.map((p) => `<circle cx="${x(p[0]).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="2.5" fill="${col}"/>`).join("")}`; });
    return s + `<text x="${(L + W) / 2}" y="${H}" font-size="10" text-anchor="middle" fill="#5d6170">confidence</text></svg><div class="row small" style="gap:12px"><span style="color:#2f5bea">● full precision</span><span style="color:#c08a2c">● quantised</span><span class="note">dashed: perfectly calibrated</span></div>`;
  }

  const $ = (id) => document.getElementById(id);
  function show() {
    const R = STATE; const mi = +$("ow-model").value, ci = +$("ow-cond").value;
    const head = `<tr><th>Condition</th>${R.results.map((x) => `<th>${esc(x.m.name)}<div class="note" style="text-transform:none;letter-spacing:0">full precision → ${R.bits}-bit</div></th>`).join("")}</tr>`;
    const worst = R.results.map((x) => x.per.slice(1).reduce((a, p) => (x.per[0].q.acc - p.q.acc > x.per[0].q.acc - a.q.acc ? p : a), x.per[1]));
    const body = R.tests.map(({ c }, k) => `<tr><td>${esc(c.name)}</td>${R.results.map((x, j) => { const p = x.per[k], v = x.per[0]; const d = v.q.acc - p.q.acc; const cls = k === 0 ? "info" : d > 0.15 ? "bad" : d > 0.05 ? "warn" : "good"; return `<td class="mono"${worst[j] === p ? ' style="background:var(--bad-soft)"' : ""}>${pc(p.fp.acc)} → <span class="pill ${cls}">${pc(p.q.acc)}</span><div class="note small">defects caught ${pc(p.q.recall)} · ECE ${p.q.ece.toFixed(3)}</div></td>`; }).join("")}</tr>`).join("");
    const X = R.results[mi], P = X.per[ci];
    const samples = R.tests.map(({ c, set }) => `<div style="text-align:center"><div class="row" style="gap:4px;justify-content:center">${thumb(set[0].img)}${thumb(set[1].img)}</div><div class="note small" style="max-width:130px">${esc(c.name)}</div></div>`).join("");
    $("ow-out").innerHTML = `
      <div class="note" style="margin-bottom:8px">${R.trainN} training images (revision A, normal light, first camera${R.augment ? ", plus brightness and glare augmentation" : ""}); 300 held-out images per condition, half with a defect. Cell: accuracy at full precision → after the fixed-point export (${R.bits}-bit weights, 8-bit inputs and activations); the pill colour is the drop from that model's quantised validation score, and the red cell is its largest drop.</div>
      <div class="tablewrap"><table>${head}${body}</table></div>
      <div class="grid3" style="margin-top:14px">${R.results.map((x, j) => { const w = worst[j]; return `<div class="card"><div class="label">${esc(x.m.id)}: largest drop</div><div class="stat">${(100 * (x.per[0].q.acc - w.q.acc)).toFixed(1)} <small>points: ${esc(w.c.name)}</small></div><div class="note">Validation ${pc(x.per[0].q.acc)} quantised. Defects caught there: ${pc(w.q.recall)}. Quantisation alone: ${qcost(w)} on that condition, ${qcost(x.per[0])} on validation.</div></div>`; }).join("")}</div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Calibration: ${esc(X.m.id)}, ${esc(P.c.name)}</div>${reliability(P)}<div class="small">ECE ${P.fp.ece.toFixed(3)} full precision, ${P.q.ece.toFixed(3)} quantised. Accuracy ${pc(P.fp.acc)} → ${pc(P.q.acc)}.</div></div>
      <div class="card"><div class="label">One OK and one NOK image per condition</div><div class="row" style="gap:10px;align-items:flex-start">${samples}</div><div class="note small" style="margin-top:8px">Defects: scratch, solder void, bridge. Inputs to the ${R.bits}-bit export are clipped to the range seen in training (${X.Q.inMax.toFixed(2)} for ${esc(X.m.id)}).</div></div></div>`;
  }
  function run() { const aug = $("ow-aug").checked, bits = +$("ow-bits").value; STATE = build(aug, bits); show(); }
  window.addEventListener("DOMContentLoaded", () => {
    $("ow-model").innerHTML = MODELS.map((m, i) => `<option value="${i}">${esc(m.name)}</option>`).join("");
    $("ow-cond").innerHTML = CONDITIONS.map((c, i) => `<option value="${i}"${i === 2 ? " selected" : ""}>${esc(c.name)}</option>`).join("");
    $("ow-model").oninput = show; $("ow-cond").oninput = show; $("ow-aug").onchange = run; $("ow-bits").oninput = run;
    run();
  });
})();
