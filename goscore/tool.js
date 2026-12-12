/* Affordability backtest harness (demo). 6,000 synthetic loan applications over 24 months, each with a bureau-style
   score, stated income and a transaction history summary (verified inflow, income volatility, essential spend, debt
   payments, overdraft days, minimum balance) and a known 12-month default outcome. A baseline scorecard and two model
   releases are fitted as logistic regressions, cut-offs are set on a validation window, and the test window reports
   approval uplift and loss rate by segment, for a chronological or a random split. Everything is generated here.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const N = 6000, MONTHS = 24, LIVE_FROM = 16; // months 1-16 came from a backfilled archive, 17-24 from the live pipeline
  const SEGS = ["salaried", "self-employed", "gig income", "thin file"];
  const sig = (x) => 1 / (1 + Math.exp(-x));
  // ---- synthetic applications ----
  function makeApps() {
    const r = rng(20271), apps = [];
    for (let i = 0; i < N; i++) {
      const m = Math.floor(r() * MONTHS), gigShare = 0.1 + 0.2 * m / (MONTHS - 1), u = r();
      const seg = u < 0.15 ? 3 : u < 0.15 + gigShare ? 2 : u < 0.35 + gigShare ? 1 : 0;
      const inflow = Math.exp(Math.log([3.2, 3.0, 2.2, 2.6][seg]) + 0.25 * gauss(r)); // thousands per month
      const cv = Math.max(0.02, [0.08, 0.28, 0.45, 0.2][seg] + 0.08 * gauss(r));
      const stated = inflow * (1 + Math.max(-0.1, [0.03, 0.12, 0.2, 0.08][seg] + 0.12 * gauss(r)));
      const essRatio = Math.min(0.85, Math.max(0.2, 0.45 + 0.1 * gauss(r))) * (1 + 0.006 * m); // essentials creep up over time
      const debtRatio = Math.max(0, 0.12 + 0.08 * gauss(r));
      const amount = Math.round(10 * (1 + r() * 9)) / 10, inst = amount / 12 * 1.1;
      const disp = (inflow * (1 - essRatio - debtRatio) - inst) / inflow;
      const od = Math.max(0, Math.round(6 * (0.25 - disp) * 10 + 3 * gauss(r)));
      const bureau = seg === 3 ? null : Math.min(850, Math.max(300, Math.round([690, 670, 640][seg] + 60 * gauss(r) + 120 * (disp - 0.25))));
      const z = bureau == null ? 0 : (bureau - 670) / 70;
      const pd = sig(-3.4 - 0.75 * z - 5.0 * (disp - 0.25) + 1.6 * (cv - 0.2) + 0.035 * od + 0.25 * gauss(r));
      const bad = r() < pd ? 1 : 0;
      const minBalTrue = 1.5 * disp + 0.4 * gauss(r);
      // archive months: the vendor backfill computed the 90-day minimum balance over a window that runs past the
      // application date, so it partly reflects what happened afterwards
      const minBal = m < LIVE_FROM ? minBalTrue - 0.7 * bad + 0.2 * gauss(r) : minBalTrue;
      apps.push({ m, seg, bureau, thin: seg === 3 ? 1 : 0, z, stated, inflow, cv, disp, od, minBal, amount, inst, bad });
    }
    return apps;
  }
  // ---- models: logistic regression on standardised features, fitted by gradient descent ----
  const MODELS = {
    "Baseline scorecard": (a) => [a.z, a.thin, a.inst / a.stated],
    "Release A (affordability)": (a) => [a.z, a.thin, a.inst / a.stated, a.disp, a.cv, a.od],
    "Release B (adds min balance)": (a) => [a.z, a.thin, a.inst / a.stated, a.disp, a.cv, a.od, a.minBal],
  };
  function fit(rows, fx) {
    const X = rows.map(fx), k = X[0].length, n = X.length;
    const mu = Array(k).fill(0), sd = Array(k).fill(0);
    X.forEach((x) => x.forEach((v, j) => (mu[j] += v / n))); X.forEach((x) => x.forEach((v, j) => (sd[j] += (v - mu[j]) ** 2 / n)));
    sd.forEach((v, j) => (sd[j] = Math.sqrt(v) || 1));
    const Z = X.map((x) => x.map((v, j) => (v - mu[j]) / sd[j])), y = rows.map((a) => a.bad);
    const w = Array(k).fill(0); let b = 0;
    for (let it = 0; it < 300; it++) {
      const g = Array(k).fill(0); let gb = 0;
      for (let i = 0; i < n; i++) { const e = sig(b + Z[i].reduce((s, v, j) => s + v * w[j], 0)) - y[i]; gb += e; for (let j = 0; j < k; j++) g[j] += e * Z[i][j]; }
      b -= 0.8 * gb / n; for (let j = 0; j < k; j++) w[j] -= 0.8 * (g[j] / n + 0.001 * w[j]);
    }
    return (a) => sig(b + fx(a).reduce((s, v, j) => s + ((v - mu[j]) / sd[j]) * w[j], 0));
  }
  function auc(rows, p) {
    const s = rows.map((a) => [p(a), a.bad]).sort((x, y) => x[0] - y[0]); let rank = 0, sumPos = 0, nPos = 0;
    s.forEach(([, bad], i) => { rank = i + 1; if (bad) { sumPos += rank; nPos++; } });
    const nNeg = s.length - nPos; return (sumPos - nPos * (nPos + 1) / 2) / (nPos * nNeg);
  }
  const stats = (rows) => { const amt = rows.reduce((s, a) => s + a.amount, 0); return { n: rows.length, loss: amt ? rows.reduce((s, a) => s + a.amount * a.bad, 0) / amt : 0 }; };
  // ---- splits ----
  function split(apps, kind) {
    if (kind === "time") return { train: apps.filter((a) => a.m < 12), val: apps.filter((a) => a.m >= 12 && a.m < LIVE_FROM), test: apps.filter((a) => a.m >= LIVE_FROM) };
    const r = rng(77), idx = apps.map((a, i) => [r(), i]).sort((x, y) => x[0] - y[0]).map((x) => apps[x[1]]);
    const nTr = apps.filter((a) => a.m < 12).length, nVa = apps.filter((a) => a.m >= 12 && a.m < LIVE_FROM).length;
    return { train: idx.slice(0, nTr), val: idx.slice(nTr, nTr + nVa), test: idx.slice(nTr + nVa) };
  }
  // Cut-offs come from the validation window only: the baseline approves the target share; each release takes the
  // most lenient cut-off whose validation loss rate is no higher than the baseline's.
  const FITS = {};
  function backtest(apps, kind, target) {
    const S = split(apps, kind), out = {};
    const preds = FITS[kind] || (FITS[kind] = Object.fromEntries(Object.entries(MODELS).map(([n, fx]) => [n, fit(S.train, fx)]))); // fitted once per split
    const sorted = (rows, p) => rows.map((a) => [p(a), a]).sort((x, y) => x[0] - y[0]);
    const baseVal = sorted(S.val, preds["Baseline scorecard"]), kB = Math.round(target * baseVal.length);
    const cutB = baseVal[Math.max(0, kB - 1)][0], baseValLoss = stats(baseVal.slice(0, kB).map((x) => x[1])).loss;
    for (const [n, p] of Object.entries(preds)) {
      let cut = cutB;
      if (n !== "Baseline scorecard") {
        const sv = sorted(S.val, p); let amt = 0, lost = 0; cut = sv[0][0];
        sv.forEach(([pd, a]) => { amt += a.amount; lost += a.amount * a.bad; if (lost / amt <= baseValLoss) cut = pd; });
      }
      const appr = S.test.filter((a) => p(a) <= cut);
      const curve = sorted(S.test, p).reduce((acc, [, a], i, arr) => { acc.amt += a.amount; acc.lost += a.amount * a.bad; if ((i + 1) % 60 === 0 || i === arr.length - 1) acc.pts.push([(i + 1) / arr.length, acc.lost / acc.amt]); return acc; }, { amt: 0, lost: 0, pts: [] }).pts;
      out[n] = { auc: auc(S.test, p), valAuc: auc(S.val, p), rate: appr.length / S.test.length, loss: stats(appr).loss, curve,
        seg: SEGS.map((_, k) => { const all = S.test.filter((a) => a.seg === k), ap = appr.filter((a) => a.seg === k); return { n: all.length, rate: ap.length / all.length, loss: stats(ap).loss }; }) };
    }
    out.sizes = { train: S.train.length, val: S.val.length, test: S.test.length, testBad: stats(S.test).loss };
    return out;
  }
  const COLORS = { "Baseline scorecard": "#8b93a7", "Release A (affordability)": "#2f5bea", "Release B (adds min balance)": "#c08a2c" };
  function chart(res) {
    const W = 640, H = 270, L = 50, B = 34, T = 12, R = 12, names = Object.keys(MODELS);
    const hi = Math.max(...names.flatMap((n) => res[n].curve.map((p) => p[1]))) * 1.08;
    const x = (v) => L + v * (W - L - R), y = (v) => T + (1 - v / hi) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Loss rate against approval rate in the test window">`;
    for (let i = 0; i <= 4; i++) { const v = hi * i / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${(100 * v).toFixed(1)}%</text>`; }
    for (let i = 0; i <= 10; i += 2) s += `<text x="${x(i / 10)}" y="${H - 16}" font-size="11" text-anchor="middle" fill="#5d6170">${i * 10}%</text>`;
    s += `<text x="${(L + W - R) / 2}" y="${H - 2}" font-size="11" text-anchor="middle" fill="#5d6170">share of test applications approved (safest first)</text>`;
    names.forEach((n) => { s += `<path d="${res[n].curve.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join("")}" fill="none" stroke="${COLORS[n]}" stroke-width="2"/><circle cx="${x(res[n].rate)}" cy="${y(res[n].loss)}" r="5" fill="${COLORS[n]}" stroke="#fff" stroke-width="1.5"/>`; });
    return s + `</svg><div class="row small" style="gap:14px">${names.map((n) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[n]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}<span class="note">Dots: operating points from the validation cut-offs.</span></div>`;
  }
  const pc = (v, d) => (100 * v).toFixed(d == null ? 1 : d) + "%";
  const pp = (v) => `${v >= 0 ? "+" : ""}${(100 * v).toFixed(1)} pp`;
  let APPS = null; const cache = {};
  function run() {
    const kind = document.getElementById("gs-split").value, target = +document.getElementById("gs-target").value / 100;
    document.getElementById("gs-tv").textContent = Math.round(target * 100) + "%";
    APPS = APPS || makeApps();
    const key = kind + target; const res = cache[key] || (cache[key] = backtest(APPS, kind, target));
    const base = res["Baseline scorecard"], names = Object.keys(MODELS);
    const sz = res.sizes;
    document.getElementById("gs-out").innerHTML = `
      <p class="note small" style="margin:10px 0">${kind === "time" ? `Train months 1-12 (${sz.train}), validate 13-${LIVE_FROM} (${sz.val}), test ${LIVE_FROM + 1}-${MONTHS} (${sz.test} applications).` : `Random split with the same sizes: train ${sz.train}, validate ${sz.val}, test ${sz.test}, all months mixed.`} Loss rate is defaulted amount over approved amount; the whole test window has ${pc(sz.testBad)}.</p>
      <div class="grid3">${names.map((n) => { const r = res[n], up = r.rate - base.rate, dl = r.loss - base.loss; return `<div class="card"><div class="label">${esc(n)}</div><div class="stat">${pc(r.rate)} <small>approved</small></div><div class="note">Loss rate ${pc(r.loss, 2)}${n === "Baseline scorecard" ? "" : ` (<span style="color:${dl > 0.0005 ? "var(--bad)" : "var(--good)"}">${pp(dl)}</span>) · approvals <b>${pp(up)}</b>`} · AUC test ${r.auc.toFixed(3)}, validation ${r.valAuc.toFixed(3)}</div></div>`; }).join("")}</div>
      <div class="card" style="margin-top:14px"><div class="label">Loss rate against approval rate, test window</div>${chart(res)}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Segment (test)</th><th>Applications</th>${names.map((n) => `<th>${esc(n.replace(/ \(.*/, ""))}: approved · loss</th>`).join("")}</tr>${SEGS.map((sg, k) => `<tr><td>${sg}</td><td class="mono">${base.seg[k].n}</td>${names.map((n) => { const v = res[n].seg[k], worse = n !== "Baseline scorecard" && v.loss > base.seg[k].loss + 0.002; return `<td class="mono"${worse ? ' style="background:var(--bad-soft)"' : ""}>${pc(v.rate, 0)} · ${pc(v.loss, 1)}</td>`; }).join("")}</tr>`).join("")}</table></div>
      <p class="note small">Red cells: the release loses more than the baseline in that segment at its chosen cut-off.</p>`;
  }
  window.addEventListener("DOMContentLoaded", () => { ["gs-split", "gs-target"].forEach((id) => (document.getElementById(id).oninput = run)); run(); });
})();
