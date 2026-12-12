/* Spatial hold-out benchmark (demo). Synthetic drill holes clustered in drilling programs over a 10 x 10 km area,
   four baselines (global mean, nearest hole, inverse-distance weighting, regression on a magnetic survey), scored on
   a random 5-fold split and on a spatial block split with an optional buffer. The deposit, holes and survey are
   generated in the browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const SIZE = 10000; // metres

  // Synthetic deposit: background grade plus elongated ore shoots; a magnetic survey that partly tracks them.
  const r = rng(20261212);
  const BODIES = Array.from({ length: 6 }, () => ({ x: 1200 + 7600 * r(), y: 1200 + 7600 * r(), a: 1.5 + 3 * r(), l: 500 + 900 * r(), w: 150 + 250 * r(), th: Math.PI * r() }));
  const body = (b, x, y) => { const dx = x - b.x, dy = y - b.y, u = dx * Math.cos(b.th) + dy * Math.sin(b.th), v = -dx * Math.sin(b.th) + dy * Math.cos(b.th); return Math.exp(-0.5 * ((u / b.l) ** 2 + (v / b.w) ** 2)); };
  const grade = (x, y) => 0.15 + 0.00002 * x + BODIES.reduce((s, b) => s + b.a * body(b, x, y), 0);
  const MAG_OFF = BODIES.map(() => [gauss(r) * 120, gauss(r) * 120]);
  const magnetic = (x, y) => BODIES.reduce((s, b, i) => s + 40 * b.a * body({ ...b, l: 1.4 * b.l, w: 1.6 * b.w + 150 }, x - MAG_OFF[i][0], y - MAG_OFF[i][1]), 0);

  // Holes: tight drilling programs around targets (four on ore shoots, two on dead ground) plus scattered regional holes.
  const HOLES = [];
  const centres = BODIES.slice(0, 4).map((b) => [b.x, b.y]).concat([[1000 + 8000 * r(), 1000 + 8000 * r()], [1000 + 8000 * r(), 1000 + 8000 * r()]]);
  centres.forEach(([cx, cy], k) => { const n = 26 + Math.floor(14 * r()), sp = 160 + 80 * r(), side = Math.ceil(Math.sqrt(n));
    for (let i = 0; i < n; i++) { const x = cx + ((i % side) - side / 2) * sp + gauss(r) * 30, y = cy + (Math.floor(i / side) - side / 2) * sp + gauss(r) * 30; if (x > 0 && y > 0 && x < SIZE && y < SIZE) HOLES.push({ id: `P${k + 1}-${String(i + 1).padStart(2, "0")}`, x, y }); } });
  for (let i = 0; i < 45; i++) HOLES.push({ id: `R-${String(i + 1).padStart(2, "0")}`, x: 300 + 9400 * r(), y: 300 + 9400 * r() });
  HOLES.forEach((h) => { h.g = +(grade(h.x, h.y) * Math.exp(0.3 * gauss(r) - 0.045)).toFixed(3); h.mag = +(magnetic(h.x, h.y) + 6 * gauss(r)).toFixed(1); });

  // Models: fit(train) returns predict(hole).
  const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  function solve(A, b) { const n = b.length; const M = A.map((row, i) => row.concat([b[i]])); for (let c = 0; c < n; c++) { let p = c; for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i; [M[c], M[p]] = [M[p], M[c]]; for (let i = 0; i < n; i++) if (i !== c) { const f = M[i][c] / M[c][c]; for (let j = c; j <= n; j++) M[i][j] -= f * M[c][j]; } } return M.map((row, i) => row[n] / row[i]); }
  const MODELS = {
    "Global mean": (tr) => { const m = tr.reduce((s, h) => s + h.g, 0) / tr.length; return () => m; },
    "Nearest hole": (tr) => (h) => tr.reduce((best, t) => (dist2(t, h) < dist2(best, h) ? t : best), tr[0]).g,
    "IDW, 8 holes": (tr) => (h) => { const nb = tr.map((t) => [dist2(t, h), t.g]).sort((a, b) => a[0] - b[0]).slice(0, 8); let sw = 0, s = 0; for (const [d, g] of nb) { const w = 1 / (d + 1e3); sw += w; s += w * g; } return s / sw; },
    "Magnetics regression": (tr) => { const f = (h) => [1, h.mag, h.mag * h.mag / 100]; const X = tr.map(f), k = 3; const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => X.reduce((s, x) => s + x[i] * x[j], 0) + (i === j && i ? 1e-6 : 0))); const b = Array.from({ length: k }, (_, i) => X.reduce((s, x, n) => s + x[i] * tr[n].g, 0)); const w = solve(A, b); return (h) => Math.max(0, f(h).reduce((s, v, i) => s + v * w[i], 0)); },
  };

  function crossval(folds, buffer) {
    const res = {};
    for (const [name, fit] of Object.entries(MODELS)) {
      const pred = new Array(HOLES.length);
      for (const test of folds) {
        if (!test.length) continue; const inTest = new Set(test);
        const train = HOLES.filter((h, i) => !inTest.has(i) && (!buffer || test.every((j) => dist2(h, HOLES[j]) > buffer * buffer)));
        const p = fit(train); test.forEach((j) => (pred[j] = p(HOLES[j])));
      }
      const mean = HOLES.reduce((s, h) => s + h.g, 0) / HOLES.length;
      const sse = HOLES.reduce((s, h, i) => s + (pred[i] - h.g) ** 2, 0), sst = HOLES.reduce((s, h) => s + (h.g - mean) ** 2, 0);
      res[name] = { rmse: Math.sqrt(sse / HOLES.length), r2: 1 - sse / sst };
    }
    return res;
  }
  function randomFolds(k) { const rr = rng(7); const idx = HOLES.map((_, i) => i); for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rr() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } return Array.from({ length: k }, (_, f) => idx.filter((_, n) => n % k === f)); }
  const blockOf = (h, K) => Math.min(K - 1, Math.floor((h.x / SIZE) * K)) * K + Math.min(K - 1, Math.floor((h.y / SIZE) * K));
  const blockFolds = (K) => Array.from({ length: K * K }, (_, b) => HOLES.map((h, i) => (blockOf(h, K) === b ? i : -1)).filter((i) => i >= 0));

  const COL = (g) => { const t = Math.min(1, Math.log1p(g) / Math.log1p(4)); return `hsl(${(220 - 200 * t).toFixed(0)},${(55 + 30 * t).toFixed(0)}%,${(88 - 45 * t).toFixed(0)}%)`; };
  function mapSvg(K, buffer, hi) {
    const W = 420, s = W / SIZE; let o = `<svg viewBox="0 0 ${W} ${W}" width="100%" role="img" aria-label="Drill hole map">`;
    const n = 42, c = W / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) o += `<rect x="${(i * c).toFixed(1)}" y="${(W - (j + 1) * c).toFixed(1)}" width="${(c + 0.3).toFixed(1)}" height="${(c + 0.3).toFixed(1)}" fill="${COL(grade((i + 0.5) * SIZE / n, (j + 0.5) * SIZE / n))}" opacity="0.55"/>`;
    for (let i = 1; i < K; i++) o += `<line x1="${(i * W) / K}" x2="${(i * W) / K}" y1="0" y2="${W}" stroke="#17181c" stroke-dasharray="4 3" stroke-width="0.8"/><line y1="${(i * W) / K}" y2="${(i * W) / K}" x1="0" x2="${W}" stroke="#17181c" stroke-dasharray="4 3" stroke-width="0.8"/>`;
    const test = HOLES.filter((h) => blockOf(h, K) === hi);
    if (test.length) { const bx = Math.floor(hi / K), by = hi % K; o += `<rect x="${(bx * W) / K}" y="${W - ((by + 1) * W) / K}" width="${W / K}" height="${W / K}" fill="none" stroke="#b3261e" stroke-width="2.5"/>`; }
    HOLES.forEach((h) => { const isT = blockOf(h, K) === hi, out = !isT && buffer && test.some((t) => dist2(t, h) <= buffer * buffer);
      o += `<circle cx="${(h.x * s).toFixed(1)}" cy="${(W - h.y * s).toFixed(1)}" r="${isT ? 3.6 : 2.8}" fill="${out ? "#c9c7c0" : COL(h.g)}" stroke="${isT ? "#b3261e" : "#17181c"}" stroke-width="${isT ? 1.4 : 0.6}"><title>${h.id}: ${h.g} g/t</title></circle>`; });
    return o + "</svg>";
  }
  function bars(rand, spat) {
    const names = Object.keys(rand), W = 440, rowH = 46, L = 140, max = Math.max(...names.flatMap((n) => [rand[n].rmse, spat[n].rmse])) * 1.1;
    let o = `<svg viewBox="0 0 ${W} ${names.length * rowH + 24}" width="100%" role="img" aria-label="RMSE random vs spatial">`;
    names.forEach((n, i) => { const y = i * rowH + 6, x = (v) => ((W - L - 50) * v) / max;
      o += `<text x="0" y="${y + 18}" font-size="12" fill="#17181c">${n}</text><rect x="${L}" y="${y + 4}" width="${x(rand[n].rmse)}" height="14" fill="#8b93a7"/><text x="${L + x(rand[n].rmse) + 4}" y="${y + 15}" font-size="11" fill="#5d6170">${rand[n].rmse.toFixed(2)}</text><rect x="${L}" y="${y + 21}" width="${x(spat[n].rmse)}" height="14" fill="#2f5bea"/><text x="${L + x(spat[n].rmse) + 4}" y="${y + 32}" font-size="11" fill="#5d6170">${spat[n].rmse.toFixed(2)}</text>`; });
    return o + `<text x="${L}" y="${names.length * rowH + 20}" font-size="11" fill="#5d6170">grey: random 5-fold · blue: spatial blocks · RMSE in g/t</text></svg>`;
  }
  let RAND = null;
  function run() {
    const K = +document.getElementById("mf-k").value, buffer = +document.getElementById("mf-buf").value;
    document.getElementById("mf-kv").textContent = `${K} × ${K} (${(SIZE / K / 1000).toFixed(1)} km blocks)`; document.getElementById("mf-bv").textContent = buffer;
    const hiSel = document.getElementById("mf-hi");
    const blocks = blockFolds(K); const nonEmpty = blocks.map((b, i) => [i, b.length]).filter(([, n]) => n);
    const prev = +hiSel.value; hiSel.innerHTML = nonEmpty.map(([i, n]) => `<option value="${i}">Block ${String.fromCharCode(65 + Math.floor(i / K))}${(i % K) + 1} · ${n} hole${n === 1 ? "" : "s"}</option>`).join("");
    const hi = nonEmpty.some(([i]) => i === prev) ? prev : nonEmpty.reduce((a, b) => (b[1] > a[1] ? b : a))[0]; hiSel.value = String(hi);
    RAND = RAND || crossval(randomFolds(5), 0);
    const spat = crossval(blocks, buffer);
    document.getElementById("mf-map").innerHTML = mapSvg(K, buffer, hi) + `<div class="note small">${HOLES.length} synthetic holes over a 10 × 10 km area, coloured by grade on the true field. Red square: the highlighted test block. Grey: training holes dropped by the buffer.</div>`;
    document.getElementById("mf-bars").innerHTML = bars(RAND, spat);
    const names = Object.keys(RAND);
    const rankR = names.slice().sort((a, b) => RAND[a].rmse - RAND[b].rmse), rankS = names.slice().sort((a, b) => spat[a].rmse - spat[b].rmse);
    document.getElementById("mf-table").innerHTML = `<table><tr><th>Model</th><th>RMSE random</th><th>RMSE spatial</th><th>Change</th><th>R² random</th><th>R² spatial</th></tr>${names.map((n) => { const ch = spat[n].rmse / RAND[n].rmse - 1; return `<tr><td>${n}</td><td class="mono">${RAND[n].rmse.toFixed(3)}</td><td class="mono">${spat[n].rmse.toFixed(3)}</td><td><span class="pill ${ch > 0.25 ? "bad" : ch > 0.08 ? "warn" : "good"}">${ch >= 0 ? "+" : ""}${(100 * ch).toFixed(0)}%</span></td><td class="mono">${RAND[n].r2.toFixed(2)}</td><td class="mono">${spat[n].r2.toFixed(2)}</td></tr>`; }).join("")}</table>`;
    document.getElementById("mf-verdict").innerHTML = `<div class="card"><div class="label">Best model on a random split</div><div class="stat">${rankR[0]}</div></div><div class="card"><div class="label">Best model on a spatial split</div><div class="stat">${rankS[0]}</div></div><div class="card"><div class="label">Largest drop</div><div class="stat">${(() => { const w = names.reduce((a, n) => (spat[n].rmse / RAND[n].rmse > spat[a].rmse / RAND[a].rmse ? n : a)); return `${w} <small>RMSE ×${(spat[w].rmse / RAND[w].rmse).toFixed(2)}</small>`; })()}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => { ["mf-k", "mf-buf", "mf-hi"].forEach((id) => (document.getElementById(id).oninput = run)); run(); });
})();
