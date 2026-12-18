/* Forest growth monitoring checks (demo). Synthetic afforestation plots, each split into 12 hexes with a
   satellite-style canopy index series (every 8 days, April to October, many dates lost to cloud) and a landowner
   record (planting date, species, area, felling notices). Faults are planted on purpose: a cloudy summer with haze
   the cloud mask missed, a neighbour's clear-cut leaking into edge hexes, planting dates entered a year late,
   harvests and storm damage. A checker flags each fault, re-estimates carbon at each year end using only data
   available then, and the error per plot and region is compared with a records-only baseline and an unchecked fit.
   The index, growth curve and carbon numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const HEX = 12, EDGE = [0, 1, 2], SOIL = 0.15, SPAN = 0.7, Y0 = 2016, Y1 = 2025;
  const REGIONS = ["North basin", "East ridge", "South coast"];
  const SPECIES = { "Norway spruce": 300, "Scots pine": 260, "Silver birch": 220 };   // synthetic max tCO2 per ha
  const CLOUDY = { region: "East ridge", year: 2023 };
  const STORM = { region: "North basin", t: 2022.8 };
  // Synthetic growth curve: canopy cover from age (years) and site quality q; carbon per ha = max * cover^1.5.
  const cover = (age, q, k) => (age <= 0 ? 0 : 1 - Math.exp(-Math.pow((q * age) / 6, k || 1.6)));
  // The generator gives each species its own curve shape; every estimator below assumes the shape 1.6.
  const SHAPE = { "Norway spruce": 1.85, "Scots pine": 1.6, "Silver birch": 1.35 };
  const zOf = (c) => Math.pow(-Math.log(1 - Math.min(0.995, Math.max(0.0005, c))), 1 / 1.6);   // linear in age
  const season = (f) => (f < 0.415 ? 0.3 + 0.7 * Math.max(0, (f - 0.25) / 0.165) : f < 0.665 ? 1 : 0.3 + 0.7 * Math.max(0, (0.82 - f) / 0.155));  // f = fraction of year; flat June to August
  const SUMMER = (f) => f >= 0.415 && f < 0.665;   // June to August

  function buildPlots() {
    const r = rng(42017), plots = [];
    for (let i = 0; i < 24; i++) {
      const region = REGIONS[Math.floor(i / 8)], k = i % 8, sp = Object.keys(SPECIES)[i % 3];
      const faults = [];
      if (region === CLOUDY.region) faults.push("cloudy summer");
      if (k === 1 || (k === 5 && i < 16)) faults.push("edge contamination");
      if (k === 2 || k === 6) faults.push("planting date a year late");
      if (k === 3 && i !== 3) faults.push("harvest");
      if (region === STORM.region && (k === 4 || k === 5 || k === 7)) faults.push("storm damage");
      const plantYear = 2016 + Math.floor(r() * 4), t0 = plantYear + 0.3 + 0.1 * r(), q = 0.75 + 0.5 * r();
      const area = +(4 + 21 * r()).toFixed(1);
      const lost = {};                     // hex -> time of loss
      let harvestT = null, edgeT = null;
      if (faults.includes("harvest")) { harvestT = 2023.1 + 0.2 * r(); [6, 7, 8, 9].forEach((h) => (lost[h] = harvestT)); }
      if (faults.includes("storm damage")) { const n = 3 + Math.floor(r() * 3); while (Object.keys(lost).length < n) { const h = 3 + Math.floor(r() * 9); lost[h] = STORM.t; } }
      if (faults.includes("edge contamination")) edgeT = 2022.1 + (r() < 0.5 ? 0 : 1);
      const record = { species: sp, area_ha: area, planted: +(t0 + (faults.includes("planting date a year late") ? 1 : 0)).toFixed(2), felling: harvestT ? { t: +harvestT.toFixed(2), hexes: 4 } : null };
      const obs = [];
      for (let y = Y0; y <= Y1; y++) for (let d = 92; d < 300; d += 8) {
        const t = y + d / 365, f = d / 365, cloudyYear = faults.includes("cloudy summer") && y === CLOUDY.year && SUMMER(f);
        if (r() < (cloudyYear ? 0.9 : 0.4)) continue;   // masked by the cloud mask
        const haze = r() < (cloudyYear ? 0.5 : 0.04) ? 0.15 + 0.15 * r() : 0;
        const v = [];
        for (let h = 0; h < HEX; h++) {
          let c = cover(t - t0, q * (0.94 + 0.012 * h), SHAPE[sp]);
          if (lost[h] !== undefined && t >= lost[h]) c = Math.min(c, 0.03);
          let x = SOIL + SPAN * c * season(f) + 0.018 * gauss(r) - haze;
          if (edgeT && EDGE.includes(h) && t >= edgeT) x -= 0.2 * season(f);
          v.push(+Math.max(0, Math.min(1, x)).toFixed(3));
        }
        obs.push({ t: +t.toFixed(3), v });
      }
      plots.push({ id: `PL-9${String(i + 1).padStart(2, "0")}`, region, faults, record, obs, truth: { t0, q, lost, edgeT } });
    }
    return plots;
  }
  const trueCarbon = (p, T) => { const at = T + 0.55; let s = 0; for (let h = 0; h < HEX; h++) { let c = cover(at - p.truth.t0, p.truth.q * (0.94 + 0.012 * h), SHAPE[p.record.species]); if (p.truth.lost[h] !== undefined && at >= p.truth.lost[h]) c = Math.min(c, 0.03); s += Math.pow(c, 1.5); } return (p.record.area_ha / HEX) * SPECIES[p.record.species] * s; };

  // Summer summaries per hex, using only observations up to the end of year T.
  const quant = (a, q) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  function summers(p, T, agg) {
    const out = {};
    for (const o of p.obs) { const y = Math.floor(o.t); if (y > T || !SUMMER(o.t - y)) continue; (out[y] = out[y] || { n: 0, v: Array.from({ length: HEX }, () => []) }).n++; o.v.forEach((x, h) => out[y].v[h].push(x)); }
    for (const y in out) out[y].hex = out[y].v.map((a) => agg(a));
    return out;
  }
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const toCover = (v) => Math.min(0.995, Math.max(0.0005, (v - SOIL) / SPAN));
  function fitAnchored(pts, t0) { let a = 0, b = 0; for (const [t, z] of pts) if (t > t0) { a += z * (t - t0); b += (t - t0) ** 2; } return b ? a / b : 0; }
  function fitFree(pts) { const n = pts.length, mt = mean(pts.map((x) => x[0])), mz = mean(pts.map((x) => x[1])); let sxy = 0, sxx = 0; for (const [t, z] of pts) { sxy += (t - mt) * (z - mz); sxx += (t - mt) ** 2; } const b = sxy / sxx; return { slope: b, t0: mt - mz / b }; }
  const carbonFromCovers = (p, covers) => (p.record.area_ha / HEX) * SPECIES[p.record.species] * covers.reduce((s, c) => s + Math.pow(c, 1.5), 0);

  // Baseline: the landowner record and the growth curve at average site quality; harvest taken from felling notices.
  function baseline(p, T) { const at = T + 0.55, c = cover(at - p.record.planted, 1); const f = p.record.felling && p.record.felling.t <= T + 1 ? (HEX - p.record.felling.hexes) / HEX : 1; return p.record.area_ha * SPECIES[p.record.species] * Math.pow(c, 1.5) * f; }
  // Unchecked: every hex, the mean of every unmasked summer observation, growth curve anchored on the recorded date.
  function unchecked(p, T) {
    const S = summers(p, T, mean), pts = Object.keys(S).map((y) => [+y + 0.54, zOf(toCover(mean(S[y].hex)))]);
    const s = fitAnchored(pts, p.record.planted), x = s * (T + 0.55 - p.record.planted);
    return p.record.area_ha * SPECIES[p.record.species] * Math.pow(x > 0 ? 1 - Math.exp(-Math.pow(x, 1.6)) : 0, 1.5);
  }
  // Checked: flag faults, drop or route around them, then fit.
  function checked(p, T, plots) {
    const S = summers(p, T, (a) => quant(a, 0.5)), years = Object.keys(S).map(Number).sort((a, b) => a - b), flags = [];
    // Cloudy summer: fewer than 3 clear summer dates, or this plot falls while most plots in its region fall too.
    const falling = (y) => { const ds = plots.filter((o) => o.region === p.region && o !== p).map((o) => { const s = summers(o, y, (a) => quant(a, 0.5)); return s[y] && s[y - 1] ? mean(s[y].hex) - mean(s[y - 1].hex) : NaN; }).filter((x) => !isNaN(x)); return ds.length ? ds.filter((x) => x < -0.03).length / ds.length : 0; };
    const bad = new Set();
    for (let y = Y0 + 1; y <= T; y++) { const n = S[y] ? S[y].n : 0, prev = years.filter((v) => v < y).pop(); const d = S[y] && prev !== undefined ? mean(S[y].hex) - mean(S[prev].hex) : 0; if (n < 3 || (d < -0.04 && falling(y) >= 0.5)) { bad.add(y); flags.push({ f: "cloudy summer", y }); } }
    // Edge contamination: the three edge hexes drop together while the core does not.
    let edgeFrom = null; const core = [...Array(HEX).keys()].filter((h) => !EDGE.includes(h));
    const good = years.filter((y) => !bad.has(y));
    const med = (a) => quant(a, 0.5);
    good.forEach((y, i) => { if (!i || edgeFrom) return; const pr = good[i - 1]; const de = mean(EDGE.map((h) => S[y].hex[h] - S[pr].hex[h])), dc = med(core.map((h) => S[y].hex[h] - S[pr].hex[h])); if (de < 0.03 && de - dc < -0.1) { edgeFrom = y; flags.push({ f: "edge contamination", y }); } });
    // Loss: a non-edge hex falls by more than 0.15 against its own previous summer, or loses most of its canopy signal.
    const lostFrom = {};
    good.forEach((y, i) => { if (!i) return; const pr = good[i - 1]; core.forEach((h) => { const a = S[pr].hex[h] - SOIL, b = S[y].hex[h] - SOIL; if (lostFrom[h] === undefined && (b - a < -0.15 || (a > 0.06 && b < 0.35 * a))) lostFrom[h] = y; }); });
    const lostH = Object.keys(lostFrom).map(Number);
    if (lostH.length) { const felled = p.record.felling && p.record.felling.t <= T + 1; flags.push({ f: felled ? "harvest" : "storm damage", y: Math.min(...lostH.map((h) => lostFrom[h])), n: lostH.length }); }
    const use = (y) => (edgeFrom && y >= edgeFrom ? core : [...Array(HEX).keys()]).filter((h) => !(lostFrom[h] !== undefined && y >= lostFrom[h]));
    const healthy = [...Array(HEX).keys()].filter((h) => lostFrom[h] === undefined && !(edgeFrom && EDGE.includes(h)));
    const pts = good.map((y) => [y + 0.54, zOf(toCover(mean(healthy.length ? healthy.map((h) => S[y].hex[h]) : use(y).map((h) => S[y].hex[h]))))]);
    let t0 = p.record.planted;
    const young = pts.filter((x) => x[1] > 0.15 && x[0] - t0 < 7);   // summers with visible canopy, early growth
    if (young.length >= 3) { const fr = fitFree(young); if (Math.abs(fr.t0 - p.record.planted) > 0.6 && fr.slope > 0) { t0 = fr.t0; flags.push({ f: "planting date a year late", y: +fr.t0.toFixed(1) }); } }
    const s = fitAnchored(pts, t0), x = s * (T + 0.55 - t0), cFit = x > 0 ? 1 - Math.exp(-Math.pow(x, 1.6)) : 0;
    const last = good[good.length - 1];
    const covers = [...Array(HEX).keys()].map((h) => (lostFrom[h] !== undefined ? toCover(S[last].hex[h]) : cFit));
    return { c: carbonFromCovers(p, covers), flags, t0, slope: s };
  }

  function evaluate(plots, T) {
    const rows = plots.map((p) => { const tr = trueCarbon(p, T), ck = checked(p, T, plots); return { p, tr, b: baseline(p, T), u: unchecked(p, T), ck: ck.c, flags: ck.flags, fit: ck }; });
    const err = (e, t) => (100 * (e - t)) / t;
    const sum = (rs, k) => rs.reduce((s, x) => s + x[k], 0);
    const regions = REGIONS.map((g) => { const rs = rows.filter((x) => x.p.region === g); return { g, tr: sum(rs, "tr"), b: sum(rs, "b"), u: sum(rs, "u"), ck: sum(rs, "ck"), mape: ["b", "u", "ck"].map((k) => mean(rs.map((x) => Math.abs(err(x[k], x.tr))))) }; });
    const all = ["b", "u", "ck"].map((k) => ({ mape: mean(rows.map((x) => Math.abs(err(x[k], x.tr)))), within: rows.filter((x) => Math.abs(err(x[k], x.tr)) <= 10).length }));
    const planted = [], found = [];
    rows.forEach((x) => { x.p.faults.forEach((f) => planted.push(x.p.id + f)); x.flags.forEach((f) => found.push(x.p.id + f.f)); });
    // A fault only counts as plantable if it has already happened by the end of year T.
    const live = (x, f) => f === "cloudy summer" ? T >= CLOUDY.year : f === "storm damage" ? T >= Math.floor(STORM.t) + 1 : f === "harvest" ? T >= Math.floor(x.p.record.felling.t) : f === "edge contamination" ? T >= Math.floor(x.p.truth.edgeT) : true;
    let tp = 0, fn = 0, fp = 0;
    rows.forEach((x) => { const want = x.p.faults.filter((f) => live(x, f)), got = [...new Set(x.flags.map((f) => f.f))]; want.forEach((f) => (got.includes(f) ? tp++ : fn++)); got.forEach((f) => { if (!want.includes(f)) fp++; }); x.want = want; x.got = got; });
    return { rows, regions, all, tp, fn, fp, err };
  }

  const fmt = (v) => Math.round(v).toLocaleString("en-GB");
  const sgn = (v) => (Math.round(v) === 0 ? "0%" : (v > 0 ? "+" : "") + v.toFixed(0) + "%");
  function chart(p, T, fit) {
    const W = 640, H = 220, l = 36, rr = 10, top = 10, bot = 22, X = (t) => l + ((t - Y0) * (W - l - rr)) / (Y1 + 1 - Y0), Y = (v) => top + (1 - v) * (H - top - bot);
    const pts = p.obs.filter((o) => o.t < T + 1);
    const core = [...Array(HEX).keys()].filter((h) => !EDGE.includes(h));
    const dots = pts.map((o) => `<circle cx="${X(o.t).toFixed(1)}" cy="${Y(mean(core.map((h) => o.v[h]))).toFixed(1)}" r="1.8" fill="#4a7fb5"/><circle cx="${X(o.t).toFixed(1)}" cy="${Y(mean(EDGE.map((h) => o.v[h]))).toFixed(1)}" r="1.6" fill="#d69a1e" opacity=".75"/>`).join("");
    let curve = ""; for (let t = Math.max(Y0, fit.t0); t <= T + 1; t += 0.05) { const x = fit.slope * (t - fit.t0); curve += `${X(t).toFixed(1)},${Y(SOIL + SPAN * (x > 0 ? 1 - Math.exp(-Math.pow(x, 1.6)) : 0)).toFixed(1)} `; }
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;background:#fff;border:1px solid var(--line);border-radius:8px">
      ${[0.2, 0.4, 0.6, 0.8].map((v) => `<line x1="${l}" x2="${W - rr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#eee"/><text x="4" y="${Y(v) + 4}" font-size="10" fill="#888">${v}</text>`).join("")}
      ${[...Array(Y1 - Y0 + 1).keys()].map((k) => `<text x="${X(Y0 + k) + 4}" y="${H - 6}" font-size="10" fill="#888">${Y0 + k}</text><line x1="${X(Y0 + k)}" x2="${X(Y0 + k)}" y1="${top}" y2="${H - bot}" stroke="#f3f3f3"/>`).join("")}
      <line x1="${X(p.record.planted)}" x2="${X(p.record.planted)}" y1="${top}" y2="${H - bot}" stroke="#999" stroke-dasharray="3 3"/><text x="${X(p.record.planted) + 3}" y="${top + 10}" font-size="10" fill="#666">recorded planting</text>
      ${dots}<polyline points="${curve}" fill="none" stroke="#2e9a5a" stroke-width="2"/></svg>
      <div class="note">Blue: mean index of the 9 core hexes on each unmasked date. Amber: the 3 edge hexes. Green: the checked growth fit at summer peak (canopy index = 0.15 + 0.7 × cover).</div>`;
  }

  let PLOTS = null;
  function render() {
    const T = +document.getElementById("arb-year").value, E = evaluate(PLOTS, T), names = ["Records-only baseline", "Unchecked satellite fit", "Checked fit"];
    document.getElementById("arb-sum").innerHTML = `<div class="grid3">${names.map((n, i) => `<div class="card"><div class="label">${n}</div><div class="stat">${E.all[i].mape.toFixed(1)}% <small>mean abs error</small></div><div class="note">${E.all[i].within} of ${E.rows.length} plots within ±10% of the true carbon at the end of ${T}.</div></div>`).join("")}</div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Project total by region, end of ${T} (tCO2, synthetic)</div><div class="tablewrap" style="border:0"><table><tr><th>Region</th><th>True</th><th>Baseline</th><th>Unchecked</th><th>Checked</th></tr>${E.regions.map((g) => `<tr><td>${g.g}</td><td class="mono">${fmt(g.tr)}</td>${["b", "u", "ck"].map((k) => { const d = (100 * (g[k] - g.tr)) / g.tr; return `<td class="mono">${fmt(g[k])} <span class="pill ${Math.abs(d) <= 5 ? "good" : d > 0 ? "bad" : "warn"}">${sgn(d)}</span></td>`; }).join("")}</tr>`).join("")}</table></div><div class="note">Red: overstated by more than 5%. Amber: understated by more than 5%.</div></div>
      <div class="card"><div class="label">Fault flags against the planted faults</div><div class="stat">${E.tp}/${E.tp + E.fn}</div><div class="note">planted faults that had happened by the end of ${T} and were flagged · ${E.fp} false flag${E.fp === 1 ? "" : "s"}</div></div></div>`;
    document.getElementById("arb-tab").innerHTML = `<div class="tablewrap"><table><tr><th>Plot</th><th>Region</th><th>Planted faults</th><th>Flags raised</th><th>True tCO2</th><th>Baseline</th><th>Unchecked</th><th>Checked</th></tr>${E.rows.map((x) => `<tr><td><a href="#" data-arb="${PLOTS.indexOf(x.p)}">${x.p.id}</a><div class="note">${esc(x.p.record.species)}, ${x.p.record.area_ha} ha</div></td><td class="small">${x.p.region}</td><td class="small">${x.want.map((f) => `<span class="pill ${x.got.includes(f) ? "good" : "bad"}">${esc(f)}</span>`).join(" ") || '<span class="note">none</span>'}</td><td class="small">${x.flags.map((f) => `<span class="pill ${x.want.includes(f.f) ? "info" : "warn"}">${esc(f.f)} ${f.y}</span>`).join(" ") || '<span class="note">none</span>'}</td><td class="mono">${fmt(x.tr)}</td>${["b", "u", "ck"].map((k) => { const d = E.err(x[k], x.tr); return `<td class="mono" style="${Math.abs(d) > 10 ? (d > 0 ? "color:var(--bad)" : "color:#9a6b00") : ""}">${sgn(d)}</td>`; }).join("")}</tr>`).join("")}</table></div><div class="note">Planted faults: green if flagged, red if missed. Flags: blue if they match a planted fault, amber if false. Error columns are estimate minus true, as a share of true.</div>`;
    document.querySelectorAll("#arb-tab a[data-arb]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); document.getElementById("arb-plot").value = a.dataset.arb; plot(); }));
    plot();
  }
  function plot() {
    const T = +document.getElementById("arb-year").value, p = PLOTS[+document.getElementById("arb-plot").value], ck = checked(p, T, PLOTS);
    const hist = []; for (let y = 2019; y <= T; y++) hist.push([y, trueCarbon(p, y), baseline(p, y), unchecked(p, y), checked(p, y, PLOTS).c]);
    document.getElementById("arb-chart").innerHTML = `<div class="small" style="margin-bottom:6px"><b>${p.id}</b> · ${p.region} · ${esc(p.record.species)} · ${p.record.area_ha} ha · recorded planting ${p.record.planted.toFixed(1)}${ck.t0 !== p.record.planted ? ` · checked fit puts it at ${ck.t0.toFixed(1)}` : ""}${p.record.felling ? ` · felling notice ${p.record.felling.t.toFixed(1)}` : ""}</div>${chart(p, T, ck)}
      <div class="tablewrap" style="margin-top:10px"><table><tr><th>Year end (data up to then)</th><th>True tCO2</th><th>Baseline</th><th>Unchecked</th><th>Checked</th></tr>${hist.map((h) => `<tr><td>${h[0]}</td>${h.slice(1).map((v) => `<td class="mono">${fmt(v)}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    PLOTS = buildPlots();
    document.getElementById("arb-year").innerHTML = [2021, 2022, 2023, 2024, 2025].map((y) => `<option ${y === 2023 ? "selected" : ""}>${y}</option>`).join("");
    document.getElementById("arb-plot").innerHTML = PLOTS.map((p, i) => `<option value="${i}">${p.id} · ${p.region} · ${p.faults.join(", ") || "no planted fault"}</option>`).join("");
    document.getElementById("arb-plot").value = String(PLOTS.findIndex((p) => p.id === "PL-914"));
    document.getElementById("arb-year").onchange = render; document.getElementById("arb-plot").onchange = plot;
    document.getElementById("arb-dl").onclick = () => { const lines = ["plot,region,date,hex,index"]; PLOTS.forEach((p) => p.obs.forEach((o) => o.v.forEach((v, h) => lines.push([p.id, p.region, o.t, h, v].join(","))))); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = "arbonics-synthetic-hex-series.csv"; a.click(); };
    render();
  });
})();
