/* External validation report for an ECG classifier (demo). Synthetic records from four sources (the development site,
   another hospital's 12-lead device, a single-lead patch, and an older clinic population), a fixed split by source, and
   per-source and per-subgroup discrimination and calibration for two model releases: AUROC with a Hanley-McNeil interval,
   sensitivity and specificity at a threshold, Brier score, expected calibration error, calibration intercept and slope,
   and a reliability diagram. Records and model scores are simulated in the browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const sig = (x) => 1 / (1 + Math.exp(-x)), logit = (p) => Math.log(p / (1 - p));
  // Sources: n records, prevalence of the positive class (atrial fibrillation, say), share aged 65+, share female.
  const SOURCES = [
    { id: "A", name: "Site A, 12-lead (development site, held-out patients)", n: 700, prev: 0.15, old: 0.4, fem: 0.48, internal: true },
    { id: "B", name: "Site B, 12-lead from another vendor", n: 450, prev: 0.12, old: 0.45, fem: 0.5 },
    { id: "C", name: "Single-lead patch", n: 450, prev: 0.09, old: 0.3, fem: 0.55 },
    { id: "D", name: "Clinic, older population", n: 350, prev: 0.24, old: 0.8, fem: 0.46 },
  ];
  // How the simulated releases behave: d = separation between classes (AUROC = Phi(d / sqrt 2) for a pure shift),
  // shift = a device offset in the raw score. The model maps score to probability with Site A's calibration.
  const REL = {
    "Model v1 (synthetic)": { d: { A: 2.5, B: 2.3, C: 1.5, D: 2.2 }, shift: { A: 0, B: 0.45, C: -0.5, D: 0 }, oldMul: 0.85 },
    "Model v2 (synthetic, retrained with patch data)": { d: { A: 2.55, B: 2.3, C: 2.1, D: 2.2 }, shift: { A: 0, B: 0.45, C: 0, D: 0 }, oldMul: 0.85, oldClinicMul: 0.62 },
  };
  const DA = 2.5, PA = 0.15; // the development-site calibration both releases use: posterior log-odds given the score
  function records() {
    const r = rng(41); const out = [];
    for (const s of SOURCES) for (let i = 0; i < s.n; i++) {
      const y = r() < s.prev ? 1 : 0, old = r() < s.old, fem = r() < s.fem;
      out.push({ src: s.id, y, old, fem, eps: gauss(r), id: `${s.id}-9${String(i).padStart(4, "0")}` });
    }
    return out;
  }
  const RECS = records();
  function predict(rel) {
    const R = REL[rel];
    return RECS.map((x) => {
      let d = R.d[x.src]; if (x.old) d *= x.src === "D" && R.oldClinicMul ? R.oldClinicMul : R.oldMul;
      const score = d * x.y + x.eps + R.shift[x.src];
      return { ...x, p: sig(logit(PA) - DA * DA / 2 + DA * score) };
    });
  }
  // ---- metrics ----
  function auroc(xs) {
    const s = xs.slice().sort((a, b) => a.p - b.p); let sumPos = 0; const nP = xs.filter((x) => x.y).length, nN = xs.length - nP;
    for (let i = 0; i < s.length;) { let j = i; while (j < s.length && s[j].p === s[i].p) j++; const avg = (i + j + 1) / 2; for (let k = i; k < j; k++) if (s[k].y) sumPos += avg; i = j; }
    if (!nP || !nN) return { auc: NaN, lo: NaN, hi: NaN, nP, nN };
    const A = (sumPos - nP * (nP + 1) / 2) / (nP * nN);
    const q1 = A / (2 - A), q2 = 2 * A * A / (1 + A); // Hanley & McNeil (1982) standard error
    const se = Math.sqrt((A * (1 - A) + (nP - 1) * (q1 - A * A) + (nN - 1) * (q2 - A * A)) / (nP * nN));
    return { auc: A, lo: Math.max(0, A - 1.96 * se), hi: Math.min(1, A + 1.96 * se), nP, nN };
  }
  function calib(xs) {
    const bins = Array.from({ length: 10 }, () => ({ n: 0, p: 0, y: 0 }));
    xs.forEach((x) => { const b = bins[Math.min(9, Math.floor(x.p * 10))]; b.n++; b.p += x.p; b.y += x.y; });
    const N = xs.length, ece = bins.reduce((a, b) => a + (b.n ? (b.n / N) * Math.abs(b.p / b.n - b.y / b.n) : 0), 0);
    // Logistic recalibration y ~ a + b * logit(p), fitted by Newton-Raphson with step halving: slope 1 and intercept 0 are perfect.
    const L = xs.map((x) => logit(Math.min(1 - 1e-9, Math.max(1e-9, x.p))));
    const ll = (a, b) => xs.reduce((s, x, i) => { const m = sig(a + b * L[i]); return s + (x.y ? Math.log(m + 1e-300) : Math.log(1 - m + 1e-300)); }, 0);
    let a = 0, b = 1, cur = ll(a, b);
    for (let it = 0; it < 50; it++) {
      let g0 = 0, g1 = 0, h00 = 0, h01 = 0, h11 = 0;
      xs.forEach((x, i) => { const l = L[i], m = sig(a + b * l), w = m * (1 - m); g0 += x.y - m; g1 += (x.y - m) * l; h00 += w; h01 += w * l; h11 += w * l * l; });
      const det = h00 * h11 - h01 * h01; if (!(det > 1e-12)) break;
      let da = (h11 * g0 - h01 * g1) / det, db = (-h01 * g0 + h00 * g1) / det, step = 1, next;
      while (step > 1e-4 && !((next = ll(a + step * da, b + step * db)) >= cur)) step /= 2;
      if (step <= 1e-4) break; a += step * da; b += step * db; if (next - cur < 1e-10) { cur = next; break; } cur = next;
    }
    const brier = xs.reduce((s, x) => s + (x.p - x.y) ** 2, 0) / N, meanP = xs.reduce((s, x) => s + x.p, 0) / N, obs = xs.reduce((s, x) => s + x.y, 0) / N;
    return { bins, ece, slope: b, intercept: a, brier, meanP, obs };
  }
  const cm = (xs, t) => { const tp = xs.filter((x) => x.y && x.p >= t).length, fn = xs.filter((x) => x.y && x.p < t).length, tn = xs.filter((x) => !x.y && x.p < t).length, fp = xs.filter((x) => !x.y && x.p >= t).length; return { sens: tp / (tp + fn), spec: tn / (tn + fp), tp, fn, fp, tn }; };
  function report(rel, t) {
    const P = predict(rel);
    const per = SOURCES.map((s) => { const xs = P.filter((x) => x.src === s.id); return { s, n: xs.length, ...auroc(xs), ...calib(xs), ...cm(xs, t) }; });
    const SUB = [["Female", (x) => x.fem], ["Male", (x) => !x.fem], ["Under 65", (x) => !x.old], ["65 and over", (x) => x.old]];
    const sub = SOURCES.map((s) => ({ s, cells: SUB.map(([name, f]) => { const xs = P.filter((x) => x.src === s.id && f(x)); return { name, n: xs.length, ...auroc(xs), ...cm(xs, t) }; }) }));
    return { per, sub, SUB };
  }
  const f3 = (x) => (isNaN(x) ? "–" : x.toFixed(3)), f2 = (x) => (isNaN(x) ? "–" : x.toFixed(2)), pc = (x) => (isNaN(x) ? "–" : Math.round(100 * x) + "%");
  const COLORS = { A: "#17181c", B: "#2f5bea", C: "#c08a2c", D: "#a15fb0" };
  function reliability(per) {
    const W = 330, Ht = 300, L = 40, B = 34, T = 10, R = 10; const x = (v) => L + v * (W - L - R), y = (v) => T + (1 - v) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Reliability diagram by source"><line x1="${x(0)}" y1="${y(0)}" x2="${x(1)}" y2="${y(1)}" stroke="#c9c7bf" stroke-dasharray="4 3"/>`;
    for (let i = 0; i <= 5; i++) { const v = i / 5; s += `<text x="${x(v)}" y="${Ht - 18}" font-size="10" text-anchor="middle" fill="#5d6170">${v.toFixed(1)}</text><text x="${L - 5}" y="${y(v) + 3}" font-size="10" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`; }
    s += `<text x="${(L + W - R) / 2}" y="${Ht - 3}" font-size="10.5" text-anchor="middle" fill="#5d6170">mean predicted risk (bins with 10+ records)</text>`;
    per.forEach((r) => { const pts = r.bins.filter((b) => b.n >= 10).map((b) => [b.p / b.n, b.y / b.n]); s += `<path d="${pts.map(([a, b], i) => `${i ? "L" : "M"}${x(a).toFixed(1)},${y(b).toFixed(1)}`).join("")}" fill="none" stroke="${COLORS[r.s.id]}" stroke-width="2"/>` + pts.map(([a, b]) => `<circle cx="${x(a).toFixed(1)}" cy="${y(b).toFixed(1)}" r="2.6" fill="${COLORS[r.s.id]}"/>`).join(""); });
    return s + `</svg><div class="row small" style="gap:10px">${per.map((r) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[r.s.id]};vertical-align:middle"></span> ${r.s.id}</span>`).join("")}<span class="note">y: observed rate</span></div>`;
  }
  function render() {
    const rel = document.getElementById("ek-rel").value, t = +document.getElementById("ek-t").value;
    document.getElementById("ek-tv").textContent = t.toFixed(2);
    const { per, sub, SUB } = report(rel, t), A = per[0];
    const flag = (r) => { const f = []; if (!r.s.internal && A.auc - r.auc > 0.03) f.push(`<span class="pill bad">AUROC ${f3(A.auc - r.auc)} below site A</span>`); if (r.ece > 0.03) f.push(`<span class="pill warn">ECE ${f3(r.ece)}</span>`); if (r.slope < 0.8 || r.slope > 1.25) f.push(`<span class="pill warn">slope ${f2(r.slope)}</span>`); return f.join(" ") || '<span class="pill good">within limits</span>'; };
    document.getElementById("ek-src").innerHTML = `<div class="tablewrap"><table><tr><th>Source</th><th>n (positive)</th><th>AUROC (95% CI)</th><th>Sens / spec at ${t.toFixed(2)}</th><th>Brier</th><th>Predicted vs observed rate</th><th>ECE</th><th>Calibration intercept / slope</th><th>Flags</th></tr>${per.map((r) => `<tr><td><b>${r.s.id}</b> <span class="small">${esc(r.s.name)}</span>${r.s.internal ? ' <span class="pill info">internal</span>' : ' <span class="pill">external</span>'}</td><td class="mono">${r.n} (${r.nP})</td><td class="mono">${f3(r.auc)} <span class="note">${f3(r.lo)}-${f3(r.hi)}</span></td><td class="mono">${pc(r.sens)} / ${pc(r.spec)}</td><td class="mono">${f3(r.brier)}</td><td class="mono">${pc(r.meanP)} vs ${pc(r.obs)}</td><td class="mono">${f3(r.ece)}</td><td class="mono">${f2(r.intercept)} / ${f2(r.slope)}</td><td class="small">${flag(r)}</td></tr>`).join("")}</table></div>`;
    document.getElementById("ek-rd").innerHTML = reliability(per);
    document.getElementById("ek-sub").innerHTML = `<div class="tablewrap"><table><tr><th>Source</th>${SUB.map(([n]) => `<th>${n}</th>`).join("")}</tr>${sub.map((row) => `<tr><td><b>${row.s.id}</b></td>${row.cells.map((c) => `<td class="mono small"${c.nP < 15 ? ' style="color:var(--muted)"' : A.auc - c.auc > 0.05 ? ' style="background:var(--bad-soft)"' : ""}>${f3(c.auc)}<br><span class="note">sens ${pc(c.sens)} · ${c.nP} pos${c.nP < 15 ? ", too few" : ""}</span></td>`).join("")}</tr>`).join("")}</table></div>`;
    const other = Object.keys(REL).find((k) => k !== rel), po = report(other, t).per;
    document.getElementById("ek-cmp").innerHTML = `<div class="tablewrap"><table><tr><th>Source</th><th>AUROC, this release</th><th>AUROC, ${esc(other.replace(/ \(.*/, ""))}</th><th>ECE, this release</th><th>ECE, ${esc(other.replace(/ \(.*/, ""))}</th></tr>${per.map((r, i) => `<tr><td>${r.s.id}</td><td class="mono">${f3(r.auc)}</td><td class="mono">${f3(po[i].auc)}</td><td class="mono">${f3(r.ece)}</td><td class="mono">${f3(po[i].ece)}</td></tr>`).join("")}</table></div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const sel = document.getElementById("ek-rel"); sel.innerHTML = Object.keys(REL).map((k) => `<option>${esc(k)}</option>`).join(""); sel.value = Object.keys(REL)[0];
    ["ek-rel", "ek-t"].forEach((id) => (document.getElementById(id).oninput = render)); render();
  });
})();
