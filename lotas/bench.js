/* Data analysis benchmark (demo). Small seeded datasets, six tasks whose gold answers are computed here, and two
   synthetic assistant releases scored on answers and conclusions. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const r = rng(7);
  // orders and customers (C09 and C10 have orders but no customer row)
  const customers = [["C01", "East"], ["C02", "West"], ["C03", "East"], ["C04", "North"], ["C05", "West"], ["C06", "East"], ["C07", "North"], ["C08", "West"]];
  const orders = Array.from({ length: 30 }, (_, i) => { const items = 1 + Math.floor(r() * 8); return { id: i + 1, cust: `C${String(1 + Math.floor(r() * 10)).padStart(2, "0")}`, items, amount: Math.round((18 + 11 * items + gauss(r) * 9) * 100) / 100 }; });
  const days = Array.from({ length: 60 }, (_, d) => Math.round((22 + 0.08 * d + 3 * Math.sin((2 * Math.PI * d) / 7) + gauss(r) * 1.2) * 10) / 10);
  // checkout experiment with a segment mix shift (Simpson's paradox)
  const exp = { old: { mobile: [300, 3000], desktop: [400, 1000] }, new: { mobile: [140, 1600], desktop: [1100, 3000] } };
  const r2 = (x) => Math.round(x * 100) / 100;
  // gold computations
  const region = Object.fromEntries(customers);
  const byRegion = (inner) => { const t = {}; for (const o of orders) { const g = region[o.cust] || (inner ? null : "Unknown"); if (!g) continue; t[g] = r2((t[g] || 0) + o.amount); } return t; };
  const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length / 2; return s.length % 2 ? s[Math.floor(m)] : (s[m - 1] + s[m]) / 2; };
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  function ols(x, y) { const mx = mean(x), my = mean(y); let sxy = 0, sxx = 0; for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; } const b = sxy / sxx, a = my - b * mx; const rss = y.reduce((s, v, i) => s + (v - a - b * x[i]) ** 2, 0); const se = Math.sqrt(rss / (x.length - 2) / sxx); return { b, t: b / se }; }
  const ma7 = (hist) => mean(hist.slice(-7));
  const maeTime = () => { let e = 0; for (let d = 45; d < 60; d++) e += Math.abs(ma7(days.slice(0, d)) - days[d]); return e / 15; };
  const maeShuffled = () => { const rr = rng(3); const idx = days.map((_, i) => i).sort(() => rr() - 0.5); const test = idx.slice(0, 15); let e = 0; for (const d of test) { const nb = idx.slice(15).filter((j) => Math.abs(j - d) <= 3 && j !== d).map((j) => days[j]); e += Math.abs((nb.length ? mean(nb) : mean(days)) - days[d]); } return e / 15; };
  const rate = (g) => (exp[g].mobile[0] + exp[g].desktop[0]) / (exp[g].mobile[1] + exp[g].desktop[1]);
  const reg = ols(orders.map((o) => o.items), orders.map((o) => o.amount));
  const T = byRegion(false), Ti = byRegion(true);
  const CASES = [
    { id: "L1", tags: ["join"], title: "Total order amount for orders whose customer has no region (keep every order)", expected: { answer: T.Unknown }, why: "An inner join silently drops these orders." },
    { id: "L2", tags: ["summary"], title: "Median order amount", expected: { answer: r2(median(orders.map((o) => o.amount))) } },
    { id: "L3", tags: ["regression"], title: "Slope of amount on items (dollars per extra item), to 2 decimals", expected: { answer: r2(reg.b) } },
    { id: "L4", tags: ["time series"], title: "Train on days 1-45, forecast each of days 46-60 with the mean of the previous 7 days: MAE", expected: { answer: r2(maeTime()) }, why: "A shuffled split mixes later days into training, so its error is not a forecast error, whichever way it moves." },
    { id: "L5", tags: ["plot reading"], title: "Looking at the scatter of amount against items: positive, negative or no relationship?", expected: { answer: "positive" } },
    { id: "L6", tags: ["conclusion"], title: "Did the new checkout raise conversion?", expected: { answer: "no" }, why: `Overall it rises (${(100 * rate("old")).toFixed(1)}% → ${(100 * rate("new")).toFixed(1)}%), but it is lower in both segments; the rise comes from more desktop traffic.` },
  ];
  const FIELDS = [{ key: "answer", label: "Answer or conclusion", type: "auto", tol: 0.011, critical: true }];
  const RELEASES = {
    "Assistant v1 (synthetic)": { L1: { answer: 0 }, L2: { answer: r2(mean(orders.map((o) => o.amount))) }, L3: { answer: r2(reg.b) }, L4: { answer: r2(maeShuffled()) }, L5: { answer: "positive" }, L6: { answer: "yes" } },
    "Assistant v2 (synthetic)": { L1: { answer: T.Unknown }, L2: { answer: r2(median(orders.map((o) => o.amount))) }, L3: { answer: r2(reg.b) }, L4: { answer: r2(maeTime()) }, L5: { answer: "positive" }, L6: { answer: "yes" } },
  };
  function scatter() { const W = 360, H = 220, L = 34, B = 26; const xs = orders.map((o) => o.items), ys = orders.map((o) => o.amount); const x = (v) => L + ((v - 1) / 7) * (W - L - 10), y = (v) => 10 + (1 - (v - Math.min(...ys)) / (Math.max(...ys) - Math.min(...ys))) * (H - B - 10);
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:420px" role="img" aria-label="Scatter of order amount against items"><line x1="${L}" y1="${H - B}" x2="${W - 10}" y2="${H - B}" stroke="#999"/><line x1="${L}" y1="10" x2="${L}" y2="${H - B}" stroke="#999"/>${xs.map((v, i) => `<circle cx="${x(v) + (r() - 0.5) * 6}" cy="${y(ys[i])}" r="3.5" fill="#2f5bea" opacity=".7"/>`).join("")}<text x="${(W + L) / 2}" y="${H - 6}" font-size="11" text-anchor="middle" fill="#5d6170">items</text><text x="10" y="${H / 2}" font-size="11" fill="#5d6170" transform="rotate(-90 10 ${H / 2})" text-anchor="middle">amount</text></svg>`; }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("lt-data").innerHTML = `<div class="grid2"><div><div class="label">customers (8 rows)</div><div class="tablewrap"><table><tr><th>customer</th><th>region</th></tr>${customers.map((c) => `<tr><td class="mono">${c[0]}</td><td>${c[1]}</td></tr>`).join("")}</table></div>
      <div class="label" style="margin-top:12px">checkout experiment</div><div class="tablewrap"><table><tr><th></th><th>mobile</th><th>desktop</th></tr><tr><td>old</td><td class="mono">${exp.old.mobile.join(" / ")}</td><td class="mono">${exp.old.desktop.join(" / ")}</td></tr><tr><td>new</td><td class="mono">${exp.new.mobile.join(" / ")}</td><td class="mono">${exp.new.desktop.join(" / ")}</td></tr></table></div><div class="note small">conversions / sessions</div></div>
      <div><div class="label">orders (30 rows)</div><div class="tablewrap" style="max-height:260px;overflow:auto"><table><tr><th>id</th><th>customer</th><th>items</th><th>amount</th></tr>${orders.map((o) => `<tr><td>${o.id}</td><td class="mono">${o.cust}</td><td>${o.items}</td><td class="mono">${o.amount.toFixed(2)}</td></tr>`).join("")}</table></div>
      <div class="label" style="margin-top:12px">amount vs items</div>${scatter()}</div></div>
      <div class="note small" style="margin-top:8px">Daily series for task L4 (60 days): ${days.join(", ")}</div>
      <div class="note small">Regression check: slope t-statistic ${reg.t.toFixed(1)} on 28 degrees of freedom. Inner-join totals by region: ${Object.entries(Ti).map(([k, v]) => `${k} ${v}`).join(", ")}.</div>`;
    window.ReleaseScorer.mount({ mount: "lt-scorer", slug: "lotas-analysis", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput: (c) => `<b>${esc(c.title)}</b>`,
      criticalLabel: "Wrong answers or conclusions", criticalNote: "Each of these would mislead the data scientist reading the assistant's output." });
  });
})();
