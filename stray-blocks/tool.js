/* Anonymisation and utility checks for gridded image time series (demo). A synthetic region of farm parcels on a 20 m
   grid; each field in the dataset is a block of pixels with an NDVI time series. A configurable stand-in anonymiser
   (outline treatment, date shift, pixel noise, block-level series noise) produces anonymised blocks. Two
   re-identification attacks run against them (shape matching against public parcel outlines, nearest-neighbour matching
   of the series against a public coarse series per parcel, searching over date shifts), and the same crop-type and yield
   models are trained on original and anonymised blocks to report the utility gap next to the re-identification rate.
   Every parcel, crop curve and yield is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const sig = (x) => 1 / (1 + Math.exp(-x));

  // ---------- Synthetic region ----------
  const DAYS = Array.from({ length: 20 }, (_, i) => 8 * i); // 20 acquisitions, every 8 days, day of season 0 to 152
  const CROPS = {
    corn: { g: 60, s: 125, peak: 0.86, yield: 11.0 },
    soybean: { g: 76, s: 132, peak: 0.82, yield: 3.6 },
    wheat: { g: 16, s: 82, peak: 0.78, yield: 6.2 },
  };
  const CROP_KEYS = Object.keys(CROPS);
  const N_PARCELS = 200, N_DATA = 90;
  // Field curve: green-up and senescence as two logistic steps, shifted by planting offset, scaled by vigour, with an optional stress dip.
  function ndvi(f, t) {
    const c = CROPS[f.crop];
    const green = sig((t - c.g - f.plant) / 6.5) - sig((t - c.s - f.plant) / 7);
    let v = 0.15 + (c.peak - 0.15) * f.amp * green;
    if (f.stress) { const e = f.stress; v -= e.depth * Math.exp(-((t - e.day) ** 2) / (2 * 6 * 6)) + (t > e.day ? 0.3 * e.depth * green : 0); }
    return v;
  }
  function polygon(r, areaPx) {
    const k = 4 + Math.floor(r() * 4), ang = Array.from({ length: k }, (_, i) => (2 * Math.PI * (i + 0.15 + 0.7 * r())) / k);
    const stretch = 1 + 1.4 * r(), rot = r() * Math.PI;
    let pts = ang.map((a) => { const rad = 0.75 + 0.5 * r(); const x = Math.cos(a) * rad * stretch, y = Math.sin(a) * rad; return [x * Math.cos(rot) - y * Math.sin(rot), x * Math.sin(rot) + y * Math.cos(rot)]; });
    let A = 0; for (let i = 0; i < k; i++) { const a = pts[i], b = pts[(i + 1) % k]; A += a[0] * b[1] - b[0] * a[1]; } A = Math.abs(A) / 2;
    const sc = Math.sqrt(areaPx / A); return pts.map((p) => [p[0] * sc, p[1] * sc]);
  }
  function rasterize(poly) {
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]); const x0 = Math.floor(Math.min(...xs)), x1 = Math.ceil(Math.max(...xs)), y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
    const px = [];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const cx = x + 0.5, cy = y + 0.5; let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > cy) !== (b[1] > cy) && cx < ((b[0] - a[0]) * (cy - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside; }
      if (inside) px.push([x - x0, y - y0]);
    }
    return px;
  }
  function shapeDesc(px) { // area, boundary length per sqrt(area), elongation from the coordinate covariance: unchanged by 90° turns and flips
    const set = new Set(px.map((p) => p[0] + "," + p[1])); let edge = 0;
    for (const [x, y] of px) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!set.has(x + dx + "," + (y + dy))) edge++;
    const n = px.length, mx = px.reduce((a, p) => a + p[0], 0) / n, my = px.reduce((a, p) => a + p[1], 0) / n;
    let sxx = 0, syy = 0, sxy = 0; for (const [x, y] of px) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
    sxx /= n; syy /= n; sxy /= n; const tr = sxx + syy, det = sxx * syy - sxy * sxy, d = Math.sqrt(Math.max(tr * tr / 4 - det, 0));
    return { n, logn: Math.log(n), perim: edge / Math.sqrt(n), elong: Math.sqrt((tr / 2 + d) / Math.max(tr / 2 - d, 1e-9)) };
  }
  function makeRegion() {
    const r = rng(7031), parcels = [];
    for (let i = 0; i < N_PARCELS; i++) {
      const crop = CROP_KEYS[Math.floor(r() * 3)], areaHa = 6 + 54 * r() ** 1.3, poly = polygon(r, areaHa * 25); // 20 m pixels: 25 per hectare
      const px = rasterize(poly);
      const f = { id: `PCL-${90001 + i}`, crop, poly, px, desc: shapeDesc(px), plant: (r() - 0.5) * 20, amp: 0.8 + 0.25 * r(), stress: r() < 0.55 ? { day: 40 + 90 * r(), depth: 0.05 + 0.17 * r() } : null };
      f.pixAmp = Array.from({ length: px.length }, () => 1 + 0.05 * gauss(r));
      f.withinSd = 0.02 + 0.02 * r();
      const sv = f.stress ? f.stress.depth : 0;
      f.yield = +(CROPS[crop].yield * (0.55 + 0.45 * (f.amp - 0.8) / 0.25) * (1 - 1.1 * sv) * (1 + 0.04 * gauss(r))).toFixed(2);
      f.publicSeries = DAYS.map((t) => ndvi(f, t) + 0.015 * gauss(r)); // a public coarse satellite series for every parcel (synthetic)
      parcels.push(f);
    }
    const order = parcels.map((p, i) => [r(), i]).sort((a, b) => a[0] - b[0]).slice(0, N_DATA).map((a) => a[1]).sort((a, b) => a - b);
    return { parcels, data: order.map((i) => parcels[i]) };
  }
  const REG = makeRegion();

  // ---------- Stand-in anonymiser ----------
  // outline: "keep" (coordinates removed only), "turn" (random 90° turn and flip), "square" (pixels re-laid into a square, count kept), "fixed" (16 × 16 sample)
  function anonymise(f, cfg, seed) {
    const r = rng(seed); const shift = cfg.shift ? Math.round((2 * r() - 1) * cfg.shift) : 0;
    let px = f.px.map((p) => p.slice()), pixIdx = px.map((_, i) => i);
    if (cfg.outline === "turn") { const k = Math.floor(r() * 4), flip = r() < 0.5; px = px.map(([x, y]) => { let a = flip ? [-x, y] : [x, y]; for (let i = 0; i < k; i++) a = [-a[1], a[0]]; return a; }); const mx = Math.min(...px.map((p) => p[0])), my = Math.min(...px.map((p) => p[1])); px = px.map(([x, y]) => [x - mx, y - my]); }
    if (cfg.outline === "square") { const side = Math.ceil(Math.sqrt(px.length)); px = px.map((_, i) => [i % side, Math.floor(i / side)]); }
    if (cfg.outline === "fixed") { pixIdx = Array.from({ length: 256 }, () => Math.floor(r() * f.px.length)); px = pixIdx.map((_, i) => [i % 16, Math.floor(i / 16)]); }
    const n = pixIdx.length;
    // block mean series on the block's own timeline (day d of the block is day d + shift of the season)
    const mean = DAYS.map((t) => {
      // pixel noise averages out over the block; block-level noise is one draw per date for the whole block
      return ndvi(f, t + shift) + (cfg.noise / Math.sqrt(n)) * gauss(r) + cfg.blockNoise * gauss(r);
    });
    const sd = Math.sqrt(f.withinSd ** 2 + cfg.noise ** 2);
    return { id: f.id, crop: f.crop, px, pixIdx, mean, sd, shift, desc: cfg.outline === "fixed" ? null : shapeDesc(px), yield: f.yield };
  }
  const original = (f) => ({ id: f.id, crop: f.crop, px: f.px, pixIdx: f.px.map((_, i) => i), mean: DAYS.map((t) => ndvi(f, t)), sd: f.withinSd, shift: 0, desc: f.desc, yield: f.yield });

  // ---------- Attacks ----------
  const interp = (s, d) => { const x = d / 8; if (x < 0 || x > s.length - 1) return NaN; const i = Math.min(Math.floor(x), s.length - 2), w = x - i; return s[i] * (1 - w) + s[i + 1] * w; };
  const MAXS = 30, SPAN = 152 + 2 * MAXS + 1;
  REG.parcels.forEach((p) => { p.pubT = Float64Array.from({ length: SPAN }, (_, k) => interp(p.publicSeries, k - MAXS)); }); // public series at every whole day
  function seriesDist(block, p, maxShift) {
    let best = Infinity; const T = p.pubT, m = block.mean;
    for (let s = -maxShift; s <= maxShift; s += 1) {
      let sum = 0, cnt = 0;
      for (let i = 0; i < m.length; i++) { const v = T[DAYS[i] + s + MAXS]; if (v === v && v !== undefined) { const e = m[i] - v; sum += e * e; cnt++; } }
      if (cnt >= 12 && sum / cnt < best) best = sum / cnt;
    }
    return Math.sqrt(best);
  }
  function shapeDist(block, p, outline) {
    if (!block.desc) return 0; // fixed-size blocks carry no shape
    const a = block.desc, b = p.desc;
    if (outline === "square") return Math.abs(a.logn - b.logn) / 0.02; // the attacker knows blocks are squares, so only the pixel count is left
    return Math.abs(a.logn - b.logn) / 0.02 + Math.abs(a.perim - b.perim) / 0.05 + Math.abs(Math.log(a.elong / b.elong)) / 0.03;
  }
  function attack(blocks, cfg) {
    const maxShift = 30; let shapeHit = 0, seriesHit = 0, bothHit = 0; const detail = {};
    for (const b of blocks) {
      const sd = REG.parcels.map((p) => shapeDist(b, p, cfg.outline)), qd = REG.parcels.map((p) => seriesDist(b, p, maxShift));
      const argmin = (xs) => xs.reduce((bi, v, i) => (v < xs[bi] ? i : bi), 0);
      const shapeOn = !!b.desc, si = shapeOn ? argmin(sd) : -1, qi = argmin(qd);
      const tiesAtBest = shapeOn ? sd.filter((v) => v <= sd[si] + 1e-9).length : N_PARCELS;
      // combined: series distance in units of its spread, plus shape distance (each shape unit is one tolerance step)
      const qs = qd.slice().sort((x, y) => x - y), scale = qs[Math.floor(qs.length / 4)] - qs[0] || 1e-6;
      const comb = REG.parcels.map((_, i) => (qd[i] - qs[0]) / scale + (shapeOn ? Math.min(sd[i], 50) : 0));
      const ci = argmin(comb);
      const sOk = shapeOn && REG.parcels[si].id === b.id && tiesAtBest === 1, qOk = REG.parcels[qi].id === b.id, cOk = REG.parcels[ci].id === b.id;
      shapeHit += shapeOn ? (REG.parcels[si].id === b.id ? 1 / tiesAtBest : 0) : 1 / N_PARCELS; seriesHit += qOk; bothHit += cOk;
      detail[b.id] = { shape: shapeOn ? REG.parcels[si].id : null, shapeOk: sOk, series: REG.parcels[qi].id, seriesOk: qOk, combined: REG.parcels[ci].id, combinedOk: cOk };
    }
    const n = blocks.length; return { shape: shapeHit / n, series: seriesHit / n, combined: bothHit / n, detail };
  }

  // ---------- Utility: the same models on original and anonymised blocks (5-fold cross-validation over fields) ----------
  function feats(b) {
    const m = b.mean, peak = Math.max(...m), integ = m.reduce((a, v) => a + v, 0) / m.length, late = m.slice(10, 16).reduce((a, v) => a + v, 0) / 6;
    return [peak, integ, late, b.sd];
  }
  function ridge(X, y, lam) {
    const d = X[0].length, A = Array.from({ length: d }, () => new Float64Array(d)), v = new Float64Array(d);
    X.forEach((x, k) => { for (let i = 0; i < d; i++) { v[i] += x[i] * y[k]; for (let j = 0; j < d; j++) A[i][j] += x[i] * x[j]; } });
    for (let i = 1; i < d; i++) A[i][i] += lam; // no penalty on the intercept
    for (let c = 0; c < d; c++) { let p = c; for (let r = c + 1; r < d; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; [v[c], v[p]] = [v[p], v[c]]; for (let r = 0; r < d; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < d; k++) A[r][k] -= f * A[c][k]; v[r] -= f * v[c]; } }
    return Array.from(v, (vi, i) => vi / A[i][i]);
  }
  function utility(blocks) {
    const n = blocks.length, fold = blocks.map((_, i) => i % 5); let correct = 0; const pred = new Array(n);
    for (let k = 0; k < 5; k++) {
      const tr = blocks.filter((_, i) => fold[i] !== k), te = blocks.map((b, i) => [b, i]).filter(([, i]) => fold[i] === k);
      const cent = {}; CROP_KEYS.forEach((c) => { const xs = tr.filter((b) => b.crop === c); cent[c] = DAYS.map((_, j) => xs.reduce((a, b) => a + b.mean[j], 0) / xs.length); });
      // yield: ridge on series features, one model per crop label (labels ship with the data)
      const models = {}; CROP_KEYS.forEach((c) => { const xs = tr.filter((b) => b.crop === c); const F = xs.map(feats), mu = F[0].map((_, j) => F.reduce((a, f) => a + f[j], 0) / F.length), sd = F[0].map((_, j) => Math.sqrt(F.reduce((a, f) => a + (f[j] - mu[j]) ** 2, 0) / F.length) || 1); models[c] = { mu, sd, w: ridge(F.map((f) => [1, ...f.map((v, j) => (v - mu[j]) / sd[j])]), xs.map((b) => b.yield), 1.0) }; });
      for (const [b, i] of te) {
        const guess = CROP_KEYS.reduce((best, c) => { const d = b.mean.reduce((a, v, j) => a + (v - cent[c][j]) ** 2, 0); return d < best[1] ? [c, d] : best; }, ["", Infinity])[0];
        if (guess === b.crop) correct++;
        const m = models[b.crop], x = [1, ...feats(b).map((v, j) => (v - m.mu[j]) / m.sd[j])]; pred[i] = x.reduce((a, v, j) => a + v * m.w[j], 0);
      }
    }
    const ys = blocks.map((b) => b.yield), rmse = Math.sqrt(ys.reduce((a, y, i) => a + (y - pred[i]) ** 2, 0) / n);
    // R² within crop (yield levels differ a lot between crops, so the pooled R² would flatter any model)
    let ssr = 0, sst = 0; CROP_KEYS.forEach((c) => { const idx = blocks.map((b, i) => (b.crop === c ? i : -1)).filter((i) => i >= 0), m = idx.reduce((a, i) => a + ys[i], 0) / idx.length; idx.forEach((i) => { ssr += (ys[i] - pred[i]) ** 2; sst += (ys[i] - m) ** 2; }); });
    return { cropAcc: correct / n, rmse, r2: 1 - ssr / sst };
  }

  // ---------- Run ----------
  const BASE_UTIL = utility(REG.data.map(original));
  const ORIG = REG.data.map(original);
  let origAtt = null; const memo = {};
  function evaluate(cfg) {
    const key = [cfg.outline, cfg.shift, cfg.noise, cfg.blockNoise].join("|"); if (memo[key]) return memo[key];
    if (!origAtt) origAtt = attack(ORIG, { outline: "keep" });
    const anon = REG.data.map((f, i) => anonymise(f, cfg, 5000 + i));
    return (memo[key] = { anon, att: attack(anon, cfg), attOrig: origAtt, uA: utility(anon), uO: BASE_UTIL });
  }

  // ---------- Drawing ----------
  function blockSvg(f, b, dayIdx, label) {
    const xs = b.px.map((p) => p[0]), ys = b.px.map((p) => p[1]), w = Math.max(...xs) + 1, h = Math.max(...ys) + 1, S = Math.min(200 / w, 200 / h);
    const r = rng(77 + dayIdx), noise = (b.sd - f.withinSd) > 1e-9 ? Math.sqrt(b.sd ** 2 - f.withinSd ** 2) : 0;
    const col = (v) => { const t = Math.max(0, Math.min(1, (v - 0.1) / 0.8)); return `rgb(${Math.round(200 - 150 * t)},${Math.round(185 - 20 * t)},${Math.round(130 - 90 * t)})`; };
    let s = `<svg viewBox="0 0 ${w * S + 2} ${h * S + 18}" width="100%" style="max-width:220px" role="img" aria-label="${esc(label)}">`;
    b.px.forEach((p, k) => { const v = b.mean[dayIdx] * f.pixAmp[b.pixIdx[k]] + noise * gauss(r) + f.withinSd * 0.5 * gauss(r); s += `<rect x="${(p[0] * S + 1).toFixed(1)}" y="${(p[1] * S + 1).toFixed(1)}" width="${(S + 0.3).toFixed(2)}" height="${(S + 0.3).toFixed(2)}" fill="${col(v)}"/>`; });
    return s + `<text x="1" y="${h * S + 14}" font-size="11" fill="#5d6170">${esc(label)}</text></svg>`;
  }
  function seriesSvg(f, o, a, matched) {
    const W = 460, H = 200, L = 34, R = 10, T = 10, B = 26, x = (d) => L + (d / 152) * (W - L - R), y = (v) => T + (1 - (v - 0.05) / 0.9) * (H - T - B);
    const line = (vals, c, wd, dash) => `<path d="${vals.map((v, i) => `${i ? "L" : "M"}${x(DAYS[i]).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="${c}" stroke-width="${wd}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="NDVI series">`;
    for (let v = 0.2; v <= 0.9; v += 0.2) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 4}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`;
    s += `<text x="${(L + W - R) / 2}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#5d6170">day of the block's own timeline (original: day of season)</text>`;
    s += line(o.mean, "#1f7a4d", 2) + line(a.mean, "#2f5bea", 2.4, "") + (matched ? line(matched.publicSeries, "#b3261e", 1.4, "4 3") : "");
    return s + "</svg>";
  }

  // ---------- UI ----------
  const pc = (v) => (v < 0.1 && v > 0 ? (100 * v).toFixed(1) : Math.round(100 * v)) + "%";
  const sg = (v, d) => { const r = +v.toFixed(d); return (r > 0 ? "+" : r < 0 ? "-" : "") + Math.abs(r).toFixed(d); };
  function cfgNow() {
    return { outline: document.getElementById("sb-outline").value, shift: +document.getElementById("sb-shift").value, noise: +document.getElementById("sb-noise").value, blockNoise: +document.getElementById("sb-bnoise").value };
  }
  function render() {
    const cfg = cfgNow();
    document.getElementById("sb-shift-v").textContent = cfg.shift; document.getElementById("sb-noise-v").textContent = cfg.noise.toFixed(2); document.getElementById("sb-bnoise-v").textContent = cfg.blockNoise.toFixed(3);
    const E = evaluate(cfg), chance = 1 / N_PARCELS;
    const gapAcc = E.uA.cropAcc - E.uO.cropAcc, gapR2 = E.uA.r2 - E.uO.r2;
    const pill = (v) => `<span class="pill ${v > 0.2 ? "bad" : v > 0.05 ? "warn" : "good"}">${pc(v)}</span>`;
    document.getElementById("sb-side").innerHTML = `
      <div class="card"><div class="label">Re-identification rate (top-1 match among ${N_PARCELS} public parcels)</div>
        <div class="tablewrap" style="border:0"><table><tr><th>Attack</th><th>Original blocks, no location</th><th>Anonymised</th></tr>
        <tr><td>Shape matching against parcel outlines</td><td>${pill(E.attOrig.shape)}</td><td>${pill(E.att.shape)}</td></tr>
        <tr><td>Nearest neighbour on the series (searches ±30 days)</td><td>${pill(E.attOrig.series)}</td><td>${pill(E.att.series)}</td></tr>
        <tr><td>Both combined</td><td>${pill(E.attOrig.combined)}</td><td>${pill(E.att.combined)}</td></tr></table></div>
        <div class="note">Chance is ${(100 * chance).toFixed(1)}%. Shape matching counts a tie among k parcels as 1/k of a hit.</div></div>
      <div class="card"><div class="label">Same models, original vs anonymised (5-fold CV over ${N_DATA} fields)</div>
        <div class="tablewrap" style="border:0"><table><tr><th>Model</th><th>Original</th><th>Anonymised</th><th>Gap</th></tr>
        <tr><td>Crop type, nearest centroid on the series</td><td class="mono">${pc(E.uO.cropAcc)}</td><td class="mono">${pc(E.uA.cropAcc)}</td><td><span class="pill ${gapAcc < -0.05 ? "bad" : gapAcc < -0.02 ? "warn" : "good"}">${sg(100 * gapAcc, 1)} pts</span></td></tr>
        <tr><td>Yield, ridge per crop: R² within crop</td><td class="mono">${E.uO.r2.toFixed(2)}</td><td class="mono">${E.uA.r2.toFixed(2)}</td><td><span class="pill ${gapR2 < -0.1 ? "bad" : gapR2 < -0.03 ? "warn" : "good"}">${sg(gapR2, 2)}</span></td></tr>
        <tr><td>Yield RMSE (t/ha)</td><td class="mono">${E.uO.rmse.toFixed(2)}</td><td class="mono">${E.uA.rmse.toFixed(2)}</td><td class="mono">${sg(E.uA.rmse - E.uO.rmse, 2)}</td></tr></table></div>
        <div class="note">Trained and tested on the same kind of block, as a buyer would.</div></div>`;
    const sel = document.getElementById("sb-field"); if (!sel.innerHTML) sel.innerHTML = REG.data.map((f, i) => `<option value="${i}">${f.id} · ${f.crop} · ${(f.px.length / 25).toFixed(1)} ha</option>`).join("");
    const i = +sel.value || 0, f = REG.data[i], a = E.anon[i], o = original(f), d = E.att.detail[f.id], matched = REG.parcels.find((p) => p.id === d.combined);
    const peak = o.mean.indexOf(Math.max(...o.mean));
    document.getElementById("sb-one").innerHTML = `<div class="grid2"><div class="row" style="gap:12px;align-items:flex-start">${blockSvg(f, o, peak, "original block, day " + DAYS[peak])}${blockSvg(f, a, Math.max(0, Math.min(19, peak - Math.round(a.shift / 8))), "anonymised block")}</div>
      <div>${seriesSvg(f, o, a, matched)}<div class="row small" style="gap:12px"><span style="color:#1f7a4d">■ original mean</span><span style="color:#2f5bea">■ anonymised mean (shift ${a.shift >= 0 ? "+" : ""}${a.shift} d)</span><span style="color:#b3261e">■ public series of the combined match</span></div></div></div>
      <div class="small" style="margin-top:8px">Shape attack: ${d.shape ? `${esc(d.shape)} <span class="pill ${d.shapeOk ? "bad" : "good"}">${d.shapeOk ? "re-identified" : "missed"}</span>` : '<span class="pill good">no shape left</span>'} · Series attack: ${esc(d.series)} <span class="pill ${d.seriesOk ? "bad" : "good"}">${d.seriesOk ? "re-identified" : "missed"}</span> · Combined: ${esc(d.combined)} <span class="pill ${d.combinedOk ? "bad" : "good"}">${d.combinedOk ? "re-identified" : "missed"}</span></div>`;
    renderSweep(cfg);
  }
  function renderSweep(cfg) {
    const pts = [0, 0.01, 0.02, 0.03, 0.04, 0.06, 0.08].map((bl) => { const E = evaluate({ ...cfg, blockNoise: bl }); return { bl, reid: E.att.combined, r2: E.uA.r2, acc: E.uA.cropAcc }; });
    const W = 560, H = 210, L = 40, R = 40, T = 12, B = 30, x = (v) => L + (v / 0.08) * (W - L - R), y = (v) => T + (1 - v) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Re-identification and yield R² as block-level noise grows">`;
    for (let v = 0; v <= 1.001; v += 0.25) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 4}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${Math.round(v * 100)}%</text><text x="${W - R + 4}" y="${y(v) + 4}" font-size="10" fill="#5d6170">${v.toFixed(2)}</text>`;
    pts.forEach((p) => (s += `<text x="${x(p.bl)}" y="${H - 14}" font-size="10" text-anchor="middle" fill="#5d6170">${p.bl.toFixed(2)}</text>`));
    s += `<text x="${(L + W - R) / 2}" y="${H - 2}" font-size="10" text-anchor="middle" fill="#5d6170">block-level noise added to the series (NDVI standard deviation)</text>`;
    const path = (k, c, dash) => `<path d="${pts.map((p, i) => `${i ? "L" : "M"}${x(p.bl).toFixed(1)},${y(Math.max(0, p[k])).toFixed(1)}`).join("")}" fill="none" stroke="${c}" stroke-width="2.4"${dash ? ` stroke-dasharray="${dash}"` : ""}/>` + pts.map((p) => `<circle cx="${x(p.bl)}" cy="${y(Math.max(0, p[k]))}" r="3" fill="${c}"/>`).join("");
    s += path("reid", "#b3261e") + path("r2", "#2f5bea") + path("acc", "#1f7a4d", "4 3");
    document.getElementById("sb-sweep").innerHTML = s + `</svg><div class="row small" style="gap:14px"><span style="color:#b3261e">■ combined re-identification (left axis)</span><span style="color:#2f5bea">■ yield R² within crop (right axis)</span><span style="color:#1f7a4d">■ crop type accuracy (left axis)</span></div><div class="note">Other settings as chosen above. Original blocks: yield R² ${BASE_UTIL.r2.toFixed(2)}, crop accuracy ${pc(BASE_UTIL.cropAcc)}.</div>`;
  }
  window.SB_TEST = { REG, evaluate, anonymise, utility, original, BASE_UTIL };
  window.addEventListener("DOMContentLoaded", () => {
    // sliders update their label while dragging and recompute on release; each setting runs both attacks over 90 blocks and 200 parcels
    const labels = () => { const c = cfgNow(); document.getElementById("sb-shift-v").textContent = c.shift; document.getElementById("sb-noise-v").textContent = c.noise.toFixed(2); document.getElementById("sb-bnoise-v").textContent = c.blockNoise.toFixed(3); };
    ["sb-shift", "sb-noise", "sb-bnoise"].forEach((id) => { document.getElementById(id).oninput = labels; document.getElementById(id).onchange = render; });
    ["sb-outline", "sb-field"].forEach((id) => (document.getElementById(id).onchange = render));
    render();
  });
})();
