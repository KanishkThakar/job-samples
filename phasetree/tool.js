/* Prediction accuracy benchmark for materials models (demo). A synthetic reference set of binary compounds with
   "reference" formation energies stands in for DFT data. Two model releases predict each energy with an
   uncertainty. The benchmark reports error and calibration split by chemistry family, structure type and distance
   from the training data, rebuilds each binary convex hull from reference and from predicted energies to score phase
   stability calls, and accepts a pasted release. Every number is generated in the browser from a fixed seed.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const f3 = (v) => (v === null || !isFinite(v) ? "n/a" : v.toFixed(3));
  const pc = (v) => (v === null || !isFinite(v) ? "n/a" : Math.round(100 * v) + "%");

  // Element systems are real element pairs; every energy below is synthetic and says nothing about them.
  const FAMILIES = {
    "Steel-type (Fe–X)": { systems: [["Fe", "Al", 0.32], ["Fe", "Ni", 0.09], ["Fe", "Mn", 0.06], ["Fe", "Cr", 0.05]], structs: ["B2", "L1₂", "D0₃"] },
    "Lightweight alloys": { systems: [["Al", "Mg", 0.08], ["Mg", "Zn", 0.12], ["Al", "Ti", 0.38]], structs: ["L1₂", "Laves C14", "B2"] },
    "Magnet alloys": { systems: [["Fe", "Co", 0.10], ["Mn", "Al", 0.22], ["Mn", "Bi", 0.10]], structs: ["B2", "L1₀", "NiAs-type"] },
    "Metal–hydrogen": { systems: [["Ti", "H", 0.45], ["Mg", "H", 0.25], ["Zr", "H", 0.55]], structs: ["fluorite", "rutile-type", "rocksalt"] },
    "Metal–oxygen": { systems: [["Zn", "O", 1.75], ["Fe", "O", 1.45], ["Al", "O", 3.0]], structs: ["rocksalt", "corundum", "spinel", "wurtzite"] },
  };
  const ELEMENTS = ["Fe", "Al", "Ni", "Mn", "Cr", "Mg", "Zn", "Ti", "Co", "Bi", "H", "Zr", "O", "Cu", "Si"];
  const STRUCTS = [...new Set(Object.values(FAMILIES).flatMap((f) => f.structs))];
  const XS = [[1, 3], [1, 2], [2, 3], [1, 1], [3, 2], [2, 1], [3, 1]]; // A:B ratios
  const sub = (n) => (n === 1 ? "" : String(n).replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[d]));

  // Feature vector: element fractions plus a structure one-hot weighted 0.1. Distance = nearest training neighbour.
  function feat(A, B, x, st) { const v = new Array(ELEMENTS.length + STRUCTS.length).fill(0); v[ELEMENTS.indexOf(A)] += 1 - x; v[ELEMENTS.indexOf(B)] += x; v[ELEMENTS.length + STRUCTS.indexOf(st)] = 0.1; return v; }
  const dist = (u, v) => Math.sqrt(u.reduce((s, a, i) => s + (a - v[i]) ** 2, 0));

  function build() {
    const r = rng(20261218); const mats = []; let id = 9001;
    for (const [fam, F] of Object.entries(FAMILIES)) for (const [A, B, depth] of F.systems) {
      const skew = gauss(r) * 0.6;
      for (const [a, b] of XS) {
        if (r() < 0.25) continue;
        const x = b / (a + b); const st = F.structs[Math.floor(r() * F.structs.length)];
        const shape = -depth * 4 * x * (1 - x) * (1 + skew * (x - 0.5));
        const ref = shape * (0.7 + 0.45 * r()) + 0.015 * gauss(r);
        mats.push({ id: "M-" + id++, fam, sys: `${A}–${B}`, A, B, x, formula: `${A}${sub(a)}${B}${sub(b)}`, st, ref: +ref.toFixed(4), f: feat(A, B, x, st) });
      }
    }
    // Synthetic training set: dense on steels, light alloys and oxides; sparse on hydrides and Mn/Bi magnets.
    const cover = { Fe: 1, Al: 1, Ni: 0.9, O: 0.9, Ti: 0.6, Mg: 0.7, Zn: 0.7, Cu: 0.8, Si: 0.8, Cr: 0.5, Co: 0.4, Mn: 0.25, Bi: 0.05, H: 0.08, Zr: 0.15 };
    const train = [];
    while (train.length < 600) {
      const A = ELEMENTS[Math.floor(r() * ELEMENTS.length)], B = ELEMENTS[Math.floor(r() * ELEMENTS.length)];
      if (A === B || r() > cover[A] * cover[B]) continue;
      train.push(feat(A, B, 0.1 + 0.8 * r(), STRUCTS[Math.floor(r() * STRUCTS.length)]));
    }
    for (const m of mats) m.d = +Math.min(...train.map((t) => dist(m.f, t))).toFixed(3);
    return mats;
  }
  const MATS = build();
  const BIN = (d) => (d < 0.15 ? "near (d < 0.15)" : d < 0.3 ? "mid (0.15 to 0.3)" : "far (d ≥ 0.3)");
  const SPLITS = { "Chemistry family": (m) => m.fam, "Structure type": (m) => m.st, "Distance to training data": (m) => BIN(m.d) };

  // Two synthetic model releases. Release 2 is sharper near the training data, drifts on hydrides and is overconfident.
  function release(seed, p) {
    const r = rng(seed); const out = {};
    for (const m of MATS) {
      const sd = p.s0 + p.s1 * m.d; const bias = (p.bias[m.fam] || 0) * (0.5 + m.d * 2);
      out[m.id] = { pred: +(m.ref + bias + gauss(r) * sd).toFixed(4), sigma: +(p.k * (p.u0 + p.u1 * m.d)).toFixed(4) };
    }
    return out;
  }
  const RELEASES = {
    "Model release 1": release(11, { s0: 0.03, s1: 0.12, u0: 0.03, u1: 0.12, k: 1, bias: { "Metal–hydrogen": 0.03 } }),
    "Model release 2": release(22, { s0: 0.012, s1: 0.16, u0: 0.03, u1: 0.12, k: 0.6, bias: { "Metal–hydrogen": 0.08, "Magnet alloys": -0.02 } }),
  };

  // Lower convex hull over composition x in [0,1] with elemental end points at 0 eV/atom.
  function hull(pts) {
    const p = [{ x: 0, e: 0 }, { x: 1, e: 0 }, ...pts].sort((a, b) => a.x - b.x || a.e - b.e); const h = [];
    for (const q of p) { while (h.length >= 2 && (h[h.length - 1].x - h[h.length - 2].x) * (q.e - h[h.length - 2].e) - (h[h.length - 1].e - h[h.length - 2].e) * (q.x - h[h.length - 2].x) <= 0) h.pop(); h.push(q); }
    return h;
  }
  const hullAt = (h, x) => { for (let i = 1; i < h.length; i++) if (x <= h[i].x + 1e-12) { const a = h[i - 1], b = h[i]; return a.e + (b.e - a.e) * (x - a.x) / (b.x - a.x || 1); } return 0; };
  function aboveHull(list, key) {
    const out = {}; const bySys = {};
    for (const m of list) (bySys[m.sys] = bySys[m.sys] || []).push(m);
    for (const ms of Object.values(bySys)) { const h = hull(ms.map((m) => ({ x: m.x, e: key(m) }))); for (const m of ms) out[m.id] = Math.max(0, key(m) - hullAt(h, m.x)); }
    return out;
  }
  const REF_EAH = aboveHull(MATS, (m) => m.ref);
  const TOL = 1e-6; // "stable" = on the hull

  // Two-sided normal quantiles z(p) with P(|Z| ≤ z) = p, used for the calibration curve.
  const ZQ = [[0.1, 0.1257], [0.2, 0.2533], [0.3, 0.3853], [0.4, 0.5244], [0.5, 0.6745], [0.6, 0.8416], [0.7, 1.0364], [0.8, 1.2816], [0.9, 1.6449], [0.95, 1.96]];

  function metrics(list, P) {
    const rows = list.filter((m) => P[m.id] && isFinite(P[m.id].pred));
    if (!rows.length) return { n: 0 };
    const e = rows.map((m) => P[m.id].pred - m.ref); const s = rows.map((m) => Math.max(1e-6, +P[m.id].sigma || 0));
    const n = rows.length;
    const mae = e.reduce((a, b) => a + Math.abs(b), 0) / n, bias = e.reduce((a, b) => a + b, 0) / n, rmse = Math.sqrt(e.reduce((a, b) => a + b * b, 0) / n);
    const cov = (z) => e.filter((v, i) => Math.abs(v) <= z * s[i]).length / n;
    return { n, mae, bias, rmse, c68: cov(1), c95: cov(1.96), curve: ZQ.map(([p, z]) => [p, cov(z)]) };
  }
  function stability(P) {
    const pe = aboveHull(MATS.filter((m) => P[m.id]), (m) => P[m.id].pred);
    let tp = 0, fp = 0, fn = 0, tn = 0, err = 0, n = 0;
    for (const m of MATS) { if (!(m.id in pe)) continue; const a = REF_EAH[m.id] <= TOL, b = pe[m.id] <= TOL; if (a && b) tp++; else if (!a && b) fp++; else if (a && !b) fn++; else tn++; err += Math.abs(pe[m.id] - REF_EAH[m.id]); n++; }
    const prec = tp / (tp + fp || 1), rec = tp / (tp + fn || 1);
    return { tp, fp, fn, tn, prec, rec, f1: prec + rec ? (2 * prec * rec) / (prec + rec) : 0, eahMae: err / (n || 1), pe };
  }

  const state = { rel: "Model release 1", split: "Distance to training data", sys: "Ti–H", pasted: null };
  const relData = () => (state.rel === "Pasted release" ? state.pasted : RELEASES[state.rel]);

  function bars(title, groups) {
    const W = 330, H = 170, pad = 34, names = Object.keys(groups), rels = Object.keys(RELEASES).concat(state.pasted ? ["Pasted release"] : []);
    const vals = names.map((g) => rels.map((rn) => groups[g][rn])); const max = Math.max(0.02, ...vals.flat().filter(isFinite));
    const cols = ["#9aa4c2", "#2f5bea", "#1f7a4d"]; const bw = (W - pad - 10) / names.length;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(title)}"><text x="${pad}" y="12" font-size="11" fill="#5d6170">${esc(title)}</text>`;
    names.forEach((g, i) => { rels.forEach((rn, j) => { const v = groups[g][rn]; if (!isFinite(v)) return; const h = (H - 60) * v / max, x = pad + i * bw + 6 + j * ((bw - 12) / rels.length); s += `<rect x="${x}" y="${H - 34 - h}" width="${(bw - 12) / rels.length - 2}" height="${h}" fill="${cols[j]}"><title>${esc(rn + ": " + f3(v))}</title></rect>`; }); s += `<text x="${pad + i * bw + bw / 2}" y="${H - 20}" font-size="10" text-anchor="middle" fill="#5d6170">${esc(g.split(" (")[0])}</text>`; });
    s += `<text x="${pad - 4}" y="${H - 34}" font-size="10" text-anchor="end" fill="#5d6170">0</text><text x="${pad - 4}" y="${H - 34 - (H - 60)}" font-size="10" text-anchor="end" fill="#5d6170">${max.toFixed(2)}</text>`;
    s += rels.map((rn, j) => `<rect x="${pad + j * 100}" y="${H - 10}" width="9" height="9" fill="${cols[j]}"/><text x="${pad + 12 + j * 100}" y="${H - 2}" font-size="10" fill="#5d6170">${esc(rn.replace("Model release", "Release"))}</text>`).join("");
    return s + "</svg>";
  }
  function calib(curves) {
    const W = 330, H = 170, pad = 34, sz = H - 50; const X = (p) => pad + (W - pad - 20) * p, Y = (p) => 14 + sz * (1 - p);
    const cols = ["#9aa4c2", "#2f5bea", "#1f7a4d"];
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Calibration curve"><text x="${pad}" y="10" font-size="11" fill="#5d6170">Calibration: share of errors inside the stated interval</text>`;
    s += `<line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" stroke="#c9c7bf" stroke-dasharray="4 3"/><line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(0)}" stroke="#c9c7bf"/><line x1="${X(0)}" y1="${Y(0)}" x2="${X(0)}" y2="${Y(1)}" stroke="#c9c7bf"/>`;
    curves.forEach(([rn, c], j) => { if (!c) return; s += `<polyline fill="none" stroke="${cols[j]}" stroke-width="2" points="${[[0, 0]].concat(c).map(([p, o]) => `${X(p)},${Y(o)}`).join(" ")}"><title>${esc(rn)}</title></polyline>`; });
    s += `<text x="${X(0.5)}" y="${H - 18}" font-size="10" text-anchor="middle" fill="#5d6170">stated interval (nominal coverage)</text><text x="${X(0) - 4}" y="${Y(1) + 4}" font-size="10" text-anchor="end" fill="#5d6170">1</text><text x="${X(1)}" y="${Y(1) + 12}" font-size="10" text-anchor="end" fill="#5d6170">below the dashed line = overconfident</text>`;
    return s + "</svg>";
  }
  function hullPlot(sys, P) {
    const ms = MATS.filter((m) => m.sys === sys); const W = 640, H = 230, pad = 46;
    const es = ms.flatMap((m) => [m.ref, P[m.id] ? P[m.id].pred - P[m.id].sigma : 0, P[m.id] ? P[m.id].pred + P[m.id].sigma : 0]).concat([0]);
    const lo = Math.min(...es) * 1.1, hi = Math.max(0.02, ...es);
    const X = (x) => pad + (W - pad - 16) * x, Y = (e) => 14 + (H - 50) * (hi - e) / (hi - lo);
    const hr = hull(ms.map((m) => ({ x: m.x, e: m.ref }))), hp = hull(ms.filter((m) => P[m.id]).map((m) => ({ x: m.x, e: P[m.id].pred })));
    const [A, B] = sys.split("–");
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Convex hull for ${esc(sys)}"><line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(0)}" stroke="#c9c7bf"/>`;
    s += `<polyline fill="none" stroke="#17181c" stroke-width="1.6" points="${hr.map((q) => `${X(q.x)},${Y(q.e)}`).join(" ")}"/><polyline fill="none" stroke="#2f5bea" stroke-width="1.6" stroke-dasharray="5 4" points="${hp.map((q) => `${X(q.x)},${Y(q.e)}`).join(" ")}"/>`;
    for (const m of ms) {
      const p = P[m.id]; const onR = REF_EAH[m.id] <= TOL;
      if (p) s += `<line x1="${X(m.x) + 4}" y1="${Y(p.pred - p.sigma)}" x2="${X(m.x) + 4}" y2="${Y(p.pred + p.sigma)}" stroke="#2f5bea" opacity=".45"/><circle cx="${X(m.x) + 4}" cy="${Y(p.pred)}" r="3.5" fill="#2f5bea"><title>${esc(`${m.formula} predicted ${f3(p.pred)} ± ${f3(p.sigma)} eV/atom`)}</title></circle>`;
      s += `<rect x="${X(m.x) - 7}" y="${Y(m.ref) - 3.5}" width="7" height="7" fill="${onR ? "#17181c" : "#fff"}" stroke="#17181c"><title>${esc(`${m.formula} (${m.st}) reference ${f3(m.ref)} eV/atom, ${f3(REF_EAH[m.id])} above hull`)}</title></rect>`;
      s += `<text x="${X(m.x)}" y="${H - 22}" font-size="10" text-anchor="middle" fill="#5d6170">${esc(m.formula)}</text>`;
    }
    s += `<text x="${X(0)}" y="${H - 8}" font-size="10" fill="#5d6170">${A}</text><text x="${X(1)}" y="${H - 8}" font-size="10" text-anchor="end" fill="#5d6170">${B}</text><text x="${pad - 6}" y="${Y(0) + 4}" font-size="10" text-anchor="end" fill="#5d6170">0</text><text x="${pad - 6}" y="${Y(lo) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${lo.toFixed(2)}</text>`;
    s += `<text x="${X(0.5)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">squares: reference (filled = on hull, solid line) · dots: predicted ± σ (dashed hull) · eV/atom</text>`;
    return s + "</svg>";
  }

  function render() {
    const P = relData(); const allRel = Object.assign({}, RELEASES, state.pasted ? { "Pasted release": state.pasted } : {});
    document.getElementById("pt-tabs").innerHTML = Object.keys(allRel).map((k) => `<button data-rel="${esc(k)}" class="${k === state.rel ? "on" : ""}">${esc(k)}</button>`).join("");
    const M = metrics(MATS, P), S = stability(P), base = RELEASES["Model release 1"];
    document.getElementById("pt-cards").innerHTML = `<div class="card"><div class="label">MAE, all ${M.n} compounds</div><div class="stat">${f3(M.mae)}<small> eV/atom</small></div></div>
      <div class="card"><div class="label">Inside ±1σ / ±2σ (ideal 68% / 95%)</div><div class="stat">${pc(M.c68)}<small> / ${pc(M.c95)}</small></div></div>
      <div class="card"><div class="label">Stable-phase calls (on hull)</div><div class="stat">F1 ${S.f1.toFixed(2)}</div><div class="small note">${S.tp} found, ${S.fn} missed, ${S.fp} false stable · E above hull MAE ${f3(S.eahMae)}</div></div>`;
    const fn = SPLITS[state.split]; const groups = [...new Set(MATS.map(fn))].sort();
    const rows = groups.map((g) => { const L = MATS.filter((m) => fn(m) === g); const a = metrics(L, P), b = metrics(L, base); return { g, a, d: a.mae - b.mae }; });
    document.getElementById("pt-split").innerHTML = Object.keys(SPLITS).map((k) => `<option ${k === state.split ? "selected" : ""}>${esc(k)}</option>`).join("");
    const flag = (r) => (r.a.c68 < 0.5 ? '<span class="pill bad">overconfident</span>' : r.a.c68 > 0.85 ? '<span class="pill warn">underconfident</span>' : "");
    document.getElementById("pt-table").innerHTML = `<table><thead><tr><th>Split</th><th>n</th><th>MAE</th><th>Mean error</th><th>RMSE</th><th>±1σ</th><th>±2σ</th><th>MAE vs release 1</th></tr></thead><tbody>${rows.map((r) =>
      `<tr><td class="small">${esc(r.g)} ${flag(r)}</td><td>${r.a.n}</td><td class="mono">${f3(r.a.mae)}</td><td class="mono">${(r.a.bias >= 0 ? "+" : "") + f3(r.a.bias)}</td><td class="mono">${f3(r.a.rmse)}</td><td>${pc(r.a.c68)}</td><td>${pc(r.a.c95)}</td><td>${state.rel === "Model release 1" ? "" : `<span class="pill ${r.d > 0.005 ? "bad" : r.d < -0.005 ? "good" : "info"}">${(r.d >= 0 ? "+" : "") + f3(r.d)}</span>`}</td></tr>`).join("")}</tbody></table>`;
    const bins = {}; for (const b of ["near (d < 0.15)", "mid (0.15 to 0.3)", "far (d ≥ 0.3)"]) { bins[b] = {}; for (const [rn, R] of Object.entries(allRel)) bins[b][rn] = metrics(MATS.filter((m) => BIN(m.d) === b), R).mae; }
    document.getElementById("pt-bars").innerHTML = bars("MAE (eV/atom) by distance to training data", bins);
    document.getElementById("pt-calib").innerHTML = calib(Object.entries(allRel).map(([rn, R]) => [rn, metrics(MATS, R).curve]));
    const systems = [...new Set(MATS.map((m) => m.sys))];
    document.getElementById("pt-sys").innerHTML = systems.map((s) => `<option ${s === state.sys ? "selected" : ""}>${esc(s)}</option>`).join("");
    document.getElementById("pt-hull").innerHTML = hullPlot(state.sys, P);
    const sm = MATS.filter((m) => m.sys === state.sys);
    document.getElementById("pt-hullnote").innerHTML = sm.map((m) => { const a = REF_EAH[m.id] <= TOL, b = S.pe[m.id] <= TOL; return `<span class="pill ${a === b ? "good" : "bad"}" title="distance to training ${m.d}">${esc(m.formula)}: ${a ? "stable" : "unstable"} → ${b ? "stable" : "unstable"}</span>`; }).join(" ");
  }

  function parsePaste(txt) {
    const out = {}; let bad = 0;
    for (const line of txt.split(/\r?\n/)) { const c = line.split(",").map((x) => x.trim()); if (!/^M-\d+$/.test(c[0] || "")) continue; const p = parseFloat(c[1]), s = parseFloat(c[2]); if (isFinite(p) && isFinite(s)) out[c[0]] = { pred: p, sigma: s }; else bad++; }
    return { out, n: Object.keys(out).length, bad };
  }

  window.addEventListener("DOMContentLoaded", () => {
    const R2 = RELEASES["Model release 2"];
    document.getElementById("pt-paste").value = "id,predicted_eV_per_atom,sigma\n" + MATS.map((m) => `${m.id},${R2[m.id].pred},${R2[m.id].sigma}`).join("\n");
    document.getElementById("pt-tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-rel]"); if (b) { state.rel = b.dataset.rel; render(); } });
    document.getElementById("pt-split").onchange = (e) => { state.split = e.target.value; render(); };
    document.getElementById("pt-sys").onchange = (e) => { state.sys = e.target.value; render(); };
    document.getElementById("pt-score").onclick = () => {
      const r = parsePaste(document.getElementById("pt-paste").value);
      document.getElementById("pt-msg").textContent = r.n ? `Scored ${r.n} of ${MATS.length} compounds${r.bad ? `, skipped ${r.bad} unreadable rows` : ""}.` : "No rows like M-9001,-0.123,0.05 found.";
      if (r.n) { state.pasted = r.out; state.rel = "Pasted release"; render(); }
    };
    document.getElementById("pt-csv").onclick = () => {
      const lines = ["id,formula,system,family,structure,x_B,distance_to_training,reference_eV_per_atom,reference_e_above_hull"].concat(MATS.map((m) => [m.id, m.formula, m.sys, m.fam, m.st, m.x.toFixed(3), m.d, m.ref, REF_EAH[m.id].toFixed(4)].join(",")));
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = "synthetic_reference_set.csv"; a.click();
    };
    render();
  });
})();
