/* Demand forecast benchmark (demo). Three years of synthetic weekly sales for 24 SKUs in three groups, with seasonality,
   trend, regular price changes, planned promotions and a post-promotion dip. Naive and seasonal naive baselines and two
   regression "releases" are run on a rolling-origin chronological split, and error is reported by SKU group, promotion
   week and horizon. Every SKU, price and number is generated in the browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const WEEKS = 156, TRAIN = 104, H = 8, PER = 8;
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  // Group settings are invented: price elasticity, how much a promotion display adds, and the dip in the week after.
  const GROUPS = [
    { name: "Beverages", elast: -2.0, display: 1.25, dip: 0.8, season: (w) => 0.25 * Math.cos(2 * Math.PI * (w - 28) / 52) },
    { name: "Snacks", elast: -2.6, display: 1.35, dip: 0.88, season: (w) => 0.1 * Math.cos(2 * Math.PI * (w - 10) / 52) + (w >= 46 && w <= 51 ? 0.35 : 0) },
    { name: "Household", elast: -1.4, display: 1.15, dip: 0.7, season: (w) => 0.06 * Math.cos(2 * Math.PI * (w - 2) / 52) },
  ];

  function makeData(seed) {
    const r = rng(seed); const skus = [];
    GROUPS.forEach((g, gi) => {
      for (let k = 0; k < PER; k++) {
        const base = 60 + 340 * r(), trend = (r() - 0.5) * 0.3 / 52, p0 = +(1.5 + 6 * r()).toFixed(2);
        const priceUpAt = r() < 0.5 ? Math.floor(60 + 80 * r()) : -1, priceUp = 1.06 + 0.06 * r();
        const price = [], promo = [], post = [], sales = []; let lvl = 0, next = Math.floor(3 + 8 * r());
        for (let t = 0; t < WEEKS; t++) {
          const reg = p0 * (priceUpAt >= 0 && t >= priceUpAt ? priceUp : 1);
          let isPromo = 0;
          if (t === next) { isPromo = 1; next = t + (r() < 0.3 ? 1 : Math.floor(5 + 7 * r())); if (next === t + 1 && promo[t - 1]) next = t + 6; }
          const disc = isPromo ? 0.15 + 0.15 * Math.floor(r() * 3) / 2 : 0;
          price.push(+(reg * (1 - disc)).toFixed(2)); promo.push(isPromo);
          post.push(t > 0 && promo[t - 1] && !isPromo ? 1 : 0);
          lvl = 0.95 * lvl + 0.045 * gauss(r);
          const mu = base * Math.exp(trend * t + g.season(t % 52) + lvl + g.elast * Math.log(price[t] / reg) + (isPromo ? Math.log(g.display) : 0) + (post[t] ? Math.log(g.dip) : 0) + g.elast * 0.5 * Math.log(reg / p0));
          sales.push(Math.max(0, Math.round(mu * Math.exp(0.09 * gauss(r)))));
        }
        skus.push({ id: `SKU-9${gi + 1}${String(k + 1).padStart(2, "0")}`, group: g.name, price, promo, post, sales, priceUpAt });
      }
    });
    return skus;
  }

  // Ridge least squares via normal equations and Gaussian elimination.
  function fit(X, y, lam) {
    const p = X[0].length, A = Array.from({ length: p }, () => Array(p + 1).fill(0));
    for (let i = 0; i < X.length; i++) { const x = X[i]; for (let a = 0; a < p; a++) { A[a][p] += x[a] * y[i]; for (let b = 0; b < p; b++) A[a][b] += x[a] * x[b]; } }
    for (let a = 1; a < p; a++) A[a][a] += lam;
    for (let c = 0; c < p; c++) { let m = c; for (let r2 = c + 1; r2 < p; r2++) if (Math.abs(A[r2][c]) > Math.abs(A[m][c])) m = r2; [A[c], A[m]] = [A[m], A[c]];
      for (let r2 = 0; r2 < p; r2++) if (r2 !== c) { const f = A[r2][c] / A[c][c]; for (let k = c; k <= p; k++) A[r2][k] -= f * A[c][k]; } }
    return A.map((row, i) => row[p] / row[i]);
  }
  const fourier = (t) => [1, 2, 3].flatMap((k) => [Math.sin(2 * Math.PI * k * t / 52), Math.cos(2 * Math.PI * k * t / 52)]);
  // A regression "release": log sales on trend, yearly Fourier terms and optional price/promo features, refit at each
  // origin on all history, then shifted by the mean residual of the last 8 weeks (a local level correction).
  function regression(feats) {
    const row = (s, t) => [1, t / 52, ...fourier(t), ...(feats.price ? [Math.log(s.price[t])] : []), ...(feats.promo ? [s.promo[t]] : []), ...(feats.post ? [s.post[t]] : [])];
    return (s, o) => {
      const X = [], y = []; for (let t = 0; t < o; t++) { X.push(row(s, t)); y.push(Math.log(1 + s.sales[t])); }
      const b = fit(X, y, 0.1), pred = (t) => row(s, t).reduce((a, v, i) => a + v * b[i], 0);
      let adj = 0; for (let t = o - 8; t < o; t++) adj += (y[t] - pred(t)) / 8;
      return Array.from({ length: H }, (_, h) => Math.max(0, Math.exp(pred(o + h) + adj) - 1));
    };
  }
  const MODELS = {
    "Naive (last week)": (s, o) => Array(H).fill(s.sales[o - 1]),
    "Seasonal naive (52 weeks ago)": (s, o) => Array.from({ length: H }, (_, h) => s.sales[o + h - 52]),
    "Release v1: seasonality only": regression({}),
    "Release v2: + price and promo": regression({ price: 1, promo: 1 }),
  };

  // Rolling origin over the held-out year: train on weeks [0, o), forecast weeks o..o+H-1 (inside the data).
  function evaluate(skus) {
    const res = {};
    for (const [name, f] of Object.entries(MODELS)) {
      const acc = () => ({ ae: 0, a: 0, e: 0, n: 0 }); const add = (b, fc, ac) => { b.ae += Math.abs(fc - ac); b.a += ac; b.e += fc - ac; b.n++; };
      const R = { all: acc(), promo: acc(), post: acc(), regular: acc(), byH: Array.from({ length: H }, acc), byG: {}, bySku: {}, h1: {} };
      for (const s of skus) {
        R.byG[s.group] = R.byG[s.group] || acc(); R.bySku[s.id] = acc(); R.h1[s.id] = Array(WEEKS).fill(null);
        for (let o = TRAIN; o < WEEKS; o++) {
          const fc = f(s, o);
          for (let h = 0; h < H && o + h < WEEKS; h++) {
            const t = o + h, a = s.sales[t], v = fc[h];
            add(R.all, v, a); add(R.byH[h], v, a); add(R.byG[s.group], v, a); add(R.bySku[s.id], v, a);
            add(s.promo[t] ? R.promo : s.post[t] ? R.post : R.regular, v, a);
            if (h === 0) R.h1[s.id][t] = v;
          }
        }
      }
      res[name] = R;
    }
    return res;
  }
  const wape = (b) => b.ae / b.a, bias = (b) => b.e / b.a;
  const pc = (x) => (100 * x).toFixed(1) + "%";
  const COLORS = ["#8b93a7", "#c08a2c", "#a15fb0", "#2f5bea"];

  function horizonChart(res) {
    const names = Object.keys(res), W = 640, Ht = 240, L = 46, B = 30, T = 12, R = 12;
    const vals = names.flatMap((n) => res[n].byH.map(wape)); const hi = Math.max(...vals) * 1.1;
    const x = (h) => L + (h / (H - 1)) * (W - L - R), y = (v) => T + (1 - v / hi) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="WAPE by forecast horizon">`;
    for (let i = 0; i <= 4; i++) { const v = hi * i / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${Math.round(100 * v)}%</text>`; }
    for (let h = 0; h < H; h++) s += `<text x="${x(h)}" y="${Ht - 12}" font-size="11" text-anchor="middle" fill="#5d6170">${h + 1}</text>`;
    s += `<text x="${(L + W - R) / 2}" y="${Ht}" font-size="11" text-anchor="middle" fill="#5d6170">weeks ahead</text>`;
    names.forEach((n, i) => { s += `<path d="${res[n].byH.map((b, h) => `${h ? "L" : "M"}${x(h).toFixed(1)},${y(wape(b)).toFixed(1)}`).join("")}" fill="none" stroke="${COLORS[i]}" stroke-width="${i >= 2 ? 2.6 : 1.6}"/>`; });
    return s + "</svg>" + legend(names);
  }
  const legend = (names) => `<div class="row small" style="gap:14px">${names.map((n, i) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[i]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}</div>`;

  function skuChart(s, res) {
    const names = Object.keys(res), W = 640, Ht = 230, L = 42, B = 26, T = 10, R = 10, t0 = TRAIN - 12;
    const ts = Array.from({ length: WEEKS - t0 }, (_, i) => t0 + i);
    const hi = Math.max(...ts.map((t) => Math.max(s.sales[t], ...names.map((n) => res[n].h1[s.id][t] || 0)))) * 1.08;
    const x = (t) => L + ((t - t0) / (WEEKS - 1 - t0)) * (W - L - R), y = (v) => T + (1 - v / hi) * (Ht - T - B), bw = (W - L - R) / (WEEKS - 1 - t0);
    let g = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Actual sales and one-week-ahead forecasts">`;
    ts.forEach((t) => { if (s.promo[t]) g += `<rect x="${(x(t) - bw / 2).toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${Ht - T - B}" fill="#fdf1d8"/>`; else if (s.post[t]) g += `<rect x="${(x(t) - bw / 2).toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${Ht - T - B}" fill="#fbe7e5"/>`; });
    g += `<line x1="${x(TRAIN - 0.5)}" x2="${x(TRAIN - 0.5)}" y1="${T}" y2="${Ht - B}" stroke="#5d6170" stroke-dasharray="4 3"/><text x="${x(TRAIN - 0.5) + 4}" y="${T + 11}" font-size="11" fill="#5d6170">test year starts</text>`;
    for (let i = 0; i <= 3; i++) { const v = hi * i / 3; g += `<text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${Math.round(v)}</text>`; }
    [t0, 104, 117, 130, 143, 155].forEach((t) => (g += `<text x="${x(t)}" y="${Ht - 8}" font-size="11" text-anchor="middle" fill="#5d6170">wk ${t + 1}</text>`));
    names.forEach((n, i) => { const pts = ts.filter((t) => res[n].h1[s.id][t] != null); if (i < 2) return; g += `<path d="${pts.map((t, k) => `${k ? "L" : "M"}${x(t).toFixed(1)},${y(res[n].h1[s.id][t]).toFixed(1)}`).join("")}" fill="none" stroke="${COLORS[i]}" stroke-width="2"/>`; });
    g += `<path d="${ts.map((t, k) => `${k ? "L" : "M"}${x(t).toFixed(1)},${y(s.sales[t]).toFixed(1)}`).join("")}" fill="none" stroke="#17181c" stroke-width="1.6"/>`;
    return g + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:#17181c;vertical-align:middle"></span> actual</span>${names.slice(2).map((n, i) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[i + 2]};vertical-align:middle"></span> ${esc(n)}, 1 week ahead</span>`).join("")}<span><span style="display:inline-block;width:12px;height:10px;background:#fdf1d8"></span> promotion week</span><span><span style="display:inline-block;width:12px;height:10px;background:#fbe7e5"></span> week after</span></div>`;
  }

  const SKUS = makeData(20261213); let RES = null;
  function render() {
    RES = RES || evaluate(SKUS);
    const names = Object.keys(RES), best = (k) => names.reduce((a, n) => (wape(RES[n][k]) < wape(RES[a][k]) ? n : a), names[0]);
    const cols = [["all", "All test weeks"], ["regular", "Regular weeks"], ["promo", "Promotion weeks"], ["post", "Week after a promotion"]];
    const nW = (k) => RES[names[0]][k].n;
    const main = `<div class="tablewrap"><table><tr><th>Model</th>${cols.map(([k, l]) => `<th>${l}<br><span class="note">${nW(k)} forecasts</span></th>`).join("")}<th>Bias, promotion weeks</th><th>Bias, week after</th></tr>${names.map((n) => `<tr><td><b>${esc(n)}</b></td>${cols.map(([k]) => `<td class="mono"${best(k) === n ? ' style="background:var(--accent-soft)"' : ""}>${pc(wape(RES[n][k]))}</td>`).join("")}<td><span class="pill ${bias(RES[n].promo) < -0.1 ? "bad" : bias(RES[n].promo) > 0.1 ? "warn" : "good"}">${bias(RES[n].promo) > 0 ? "+" : ""}${pc(bias(RES[n].promo))}</span></td>${(() => { const b = bias(RES[n].post); return `<td><span class="pill ${b < -0.1 ? "bad" : b > 0.1 ? "warn" : "good"}">${b > 0 ? "+" : ""}${pc(b)}</span></td>`; })()}</tr>`).join("")}</table></div><div class="note" style="margin-top:6px">WAPE = sum of absolute errors / sum of actual units. Bias = sum of (forecast - actual) / sum of actual: negative means the model under-forecast, which is where stockouts come from; positive means excess stock. The best model in each column is shaded.</div>`;
    const grp = `<div class="tablewrap"><table><tr><th>Model</th>${GROUPS.map((g) => `<th>${g.name}</th>`).join("")}</tr>${names.map((n) => `<tr><td>${esc(n)}</td>${GROUPS.map((g) => `<td class="mono">${pc(wape(RES[n].byG[g.name]))}</td>`).join("")}</tr>`).join("")}</table></div>`;
    document.getElementById("bc-table").innerHTML = main;
    document.getElementById("bc-groups").innerHTML = grp;
    document.getElementById("bc-h").innerHTML = horizonChart(RES);
    const s = SKUS.find((x) => x.id === document.getElementById("bc-sku").value) || SKUS[0];
    const nPromo = s.promo.slice(TRAIN).reduce((a, b) => a + b, 0);
    document.getElementById("bc-skuchart").innerHTML = skuChart(s, RES) + `<div class="note" style="margin-top:6px">${esc(s.id)} (${s.group}): ${nPromo} promotion weeks in the test year${s.priceUpAt >= 0 ? `, regular price raised in week ${s.priceUpAt + 1}` : ""}. WAPE for this SKU: ${names.map((n) => `${esc(n.split(":")[0])} ${pc(wape(RES[n].bySku[s.id]))}`).join(" · ")}.</div>`;
    document.getElementById("bc-json").textContent = JSON.stringify({ split: { train_weeks: `1-${TRAIN}`, test_weeks: `${TRAIN + 1}-${WEEKS}`, horizons: `1-${H}`, origins: WEEKS - TRAIN }, metric: "WAPE = sum|forecast - actual| / sum actual", models: Object.fromEntries(names.map((n) => [n, { all: +wape(RES[n].all).toFixed(4), regular: +wape(RES[n].regular).toFixed(4), promotion: +wape(RES[n].promo).toFixed(4), post_promotion: +wape(RES[n].post).toFixed(4), promo_bias: +bias(RES[n].promo).toFixed(4), post_promo_bias: +bias(RES[n].post).toFixed(4), by_group: Object.fromEntries(GROUPS.map((g) => [g.name, +wape(RES[n].byG[g.name]).toFixed(4)])), by_horizon: RES[n].byH.map((b) => +wape(b).toFixed(4)) }])) }, null, 1);
  }
  window.addEventListener("DOMContentLoaded", () => {
    const sel = document.getElementById("bc-sku");
    sel.innerHTML = SKUS.map((s) => `<option value="${s.id}">${s.id} · ${s.group}</option>`).join("");
    sel.value = SKUS[0].id; sel.oninput = render; render();
  });
})();
