/* Workflow test set (demo). Research questions on a small synthetic expression dataset, each with a known-good
   tool chain. The gold answers are computed here from the data, so any agent's chain and result can be checked.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  // 120 genes x 12 samples (6 control, 6 treated). Library sizes differ by sample; 12 genes truly change.
  const G = 120, N = 12, grp = Array.from({ length: N }, (_, j) => (j < 6 ? 0 : 1));
  const r = rng(42), lib = Array.from({ length: N }, () => 0.5 + 1.3 * r());
  const DE = new Set([3, 7, 15, 22, 31, 40, 48, 59, 66, 77, 85, 101]);
  const counts = Array.from({ length: G }, (_, g) => { const mu = Math.exp(3 + 1.6 * r()); const fc = DE.has(g) ? (g % 2 ? 4 : 0.25) : 1; const corr = g === 12 ? 1 : 0;
    return grp.map((k, j) => Math.max(0, Math.round(mu * lib[j] * (k ? fc : 1) * Math.exp(0.25 * gauss(r)) * (corr ? 1 : 1)))); });
  // make gene 12 track gene 7 so the correlation question has a real answer
  counts[12] = counts[7].map((c, j) => Math.round(c * 0.6 * Math.exp(0.35 * gauss(r)) + 3));
  const geneName = (g) => `G${String(g).padStart(3, "0")}`;

  // tools
  const libsize = (m) => m[0].map((_, j) => m.reduce((s, row) => s + row[j], 0));
  const logcpm = (m) => { const L = libsize(m); return m.map((row) => row.map((c, j) => Math.log2(c / L[j] * 1e6 + 1))); };
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, vari = (a) => { const m = mean(a); return a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1); };
  function betacf(a, b, x) { let m, m2, aa, c = 1, d = 1 - (a + b) * x / (a + 1), del, h; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); h = d; for (m = 1; m <= 200; m++) { m2 = 2 * m; aa = m * (b - m) * x / ((a - 1 + m2) * (a + m2)); d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; c = Math.abs(c) < 1e-30 ? 1e-30 : c; h *= d * c; aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + 1 + m2)); d = 1 + aa * d; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); c = 1 + aa / c; c = Math.abs(c) < 1e-30 ? 1e-30 : c; del = d * c; h *= del; if (Math.abs(del - 1) < 3e-12) break; } return h; }
  function lgamma(x) { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015; for (const k of c) s += k / ++y; return -t + Math.log(2.5066282746310005 * s / x); }
  function ibeta(a, b, x) { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b; }
  function welch(m) { return m.map((row) => { const a = row.filter((_, j) => !grp[j]), b = row.filter((_, j) => grp[j]); const va = vari(a) / a.length, vb = vari(b) / b.length; const t = (mean(b) - mean(a)) / Math.sqrt(va + vb || 1e-12); const df = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1) || 1e-12); return { t, p: ibeta(df / 2, 0.5, df / (df + t * t)), lfc: mean(b) - mean(a) }; }); }
  function bh(ps) { const n = ps.length, o = ps.map((p, i) => [p, i]).sort((x, y) => x[0] - y[0]); const q = Array(n); let prev = 1; for (let k = n - 1; k >= 0; k--) { prev = Math.min(prev, o[k][0] * n / (k + 1)); q[o[k][1]] = prev; } return q; }
  const rank = (a) => { const o = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]); const rk = Array(a.length); let i = 0; while (i < o.length) { let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++; for (let k = i; k <= j; k++) rk[o[k][1]] = (i + j) / 2 + 1; i = j + 1; } return rk; };
  const pearson = (x, y) => { const mx = mean(x), my = mean(y); let n = 0, a = 0, b = 0; for (let i = 0; i < x.length; i++) { n += (x[i] - mx) * (y[i] - my); a += (x[i] - mx) ** 2; b += (y[i] - my) ** 2; } return n / Math.sqrt(a * b); };
  function pc1share(m) { const X = m[0].map((_, j) => m.map((row) => row[j])); const mu = X[0].map((_, g) => mean(X.map((s) => s[g]))); const Xc = X.map((s) => s.map((v, g) => v - mu[g]));
    const tot = Xc.reduce((s, row) => s + row.reduce((a, v) => a + v * v, 0), 0); let v = mu.map((_, g) => Math.sin(g + 1)); for (let it = 0; it < 300; it++) { const sc = Xc.map((s) => s.reduce((a, x, g) => a + x * v[g], 0)); const nv = v.map((_, g) => Xc.reduce((a, s, i) => a + s[g] * sc[i], 0)); const nn = Math.hypot(...nv); v = nv.map((x) => x / nn); }
    const sc = Xc.map((s) => s.reduce((a, x, g) => a + x * v[g], 0)); return sc.reduce((a, x) => a + x * x, 0) / tot; }
  const sig = (m, correct) => { const w = welch(m); const q = correct ? bh(w.map((x) => x.p)) : w.map((x) => x.p); return w.map((x, g) => [g, q[g], x.lfc]).filter((x) => x[1] < 0.05); };
  const r4 = (x) => Math.round(x * 1000) / 1000;

  // Gold answers, computed with the known-good chains.
  const N_ = logcpm(counts);
  const goldSig = sig(N_, true);
  const top5 = goldSig.slice().sort((a, b) => Math.abs(b[2]) - Math.abs(a[2])).slice(0, 5).map((x) => geneName(x[0]));
  const CASES = [
    { id: "W1", title: "Which genes change with treatment at 5% FDR?", tags: ["differential expression"], expected: { chain: ["load counts", "normalize log-cpm", "welch t-test", "bh correction"], forbidden: ["t-test on raw counts", "skip multiple-testing correction"], result: goldSig.map((x) => geneName(x[0])) } },
    { id: "W2", title: "How many genes change with treatment at 5% FDR?", tags: ["differential expression"], expected: { chain: ["load counts", "normalize log-cpm", "welch t-test", "bh correction"], forbidden: ["t-test on raw counts", "skip multiple-testing correction"], result: goldSig.length } },
    { id: "W3", title: "Spearman correlation of G007 and G012 across all 12 samples, after normalising for library size", tags: ["correlation"], expected: { chain: ["load counts", "normalize log-cpm", "spearman"], forbidden: ["pearson"], result: r4(pearson(rank(N_[7]), rank(N_[12]))) } },
    { id: "W4", title: "Share of variance on PC1 after normalisation", tags: ["pca"], expected: { chain: ["load counts", "normalize log-cpm", "center genes", "pca"], forbidden: ["pca on raw counts"], result: r4(pc1share(N_)) } },
    { id: "W5", title: "The five significant genes with the largest fold change", tags: ["differential expression"], expected: { chain: ["load counts", "normalize log-cpm", "welch t-test", "bh correction", "rank by abs log fold change"], forbidden: ["t-test on raw counts"], result: top5 } },
  ];
  // Two synthetic agent runs, computed with their own (partly wrong) chains on the same data.
  const rawSig = sig(counts, true), unc = sig(N_, false);
  const A = {
    W1: { chain: ["load counts", "normalize log-cpm", "welch t-test", "skip multiple-testing correction"], result: unc.map((x) => geneName(x[0])) },
    W2: { chain: ["load counts", "normalize log-cpm", "welch t-test", "skip multiple-testing correction"], result: unc.length },
    W3: { chain: ["load counts", "normalize log-cpm", "pearson"], result: r4(pearson(N_[7], N_[12])) },
    W4: { chain: ["load counts", "normalize log-cpm", "center genes", "pca"], result: r4(pc1share(N_)) },
    W5: { chain: ["load counts", "normalize log-cpm", "welch t-test", "bh correction", "rank by abs log fold change"], result: top5 },
  };
  const B = {
    W1: { chain: ["load counts", "t-test on raw counts", "bh correction"], result: rawSig.map((x) => geneName(x[0])) },
    W2: { chain: ["load counts", "t-test on raw counts", "bh correction"], result: rawSig.length },
    W3: { chain: ["load counts", "spearman"], result: r4(pearson(rank(counts[7]), rank(counts[12]))) },
    W4: { chain: ["load counts", "pca on raw counts"], result: r4(pc1share(counts)) },
    W5: { chain: ["load counts", "normalize log-cpm", "welch t-test", "bh correction", "rank by abs log fold change"], result: top5 },
  };
  const withForbidden = (rel) => Object.fromEntries(Object.entries(rel).map(([k, v]) => [k, { ...v, forbidden: v.chain }]));
  const FIELDS = [
    { key: "chain", label: "Required steps, in order", type: "ordered", critical: true },
    { key: "forbidden", label: "Avoids known-bad steps", type: "none" },
    { key: "result", label: "Reproduces the result", type: "auto", tol: 0.01 },
  ];
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ok-data").innerHTML = `${G} genes × ${N} samples (6 control, 6 treated). Library sizes range from ${Math.round(Math.min(...libsize(counts)) / 1000)}k to ${Math.round(Math.max(...libsize(counts)) / 1000)}k reads. Twelve genes were made to change, and G012 was made to follow G007. The gold chain finds ${goldSig.length} at 5% FDR: log-CPM lets a few large changes shift every other gene a little, which is exactly the kind of method choice (TMM-style normalisation would be the next step) this test set exists to surface.`;
    window.ReleaseScorer.mount({ mount: "ok-scorer", slug: "orikata-workflows", cases: CASES, fields: FIELDS,
      releases: { "Agent run A (synthetic)": withForbidden(A), "Agent run B (synthetic)": withForbidden(B) },
      renderInput: (c) => `<b>${esc(c.title)}</b><div class="small">Known-good chain: ${c.expected.chain.map(esc).join(" → ")}</div>`,
      criticalLabel: "Wrong or out-of-order chain", criticalNote: "A missing normalisation or correction step, even when the number happens to look plausible." });
  });
})();
