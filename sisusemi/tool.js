/* Wafer test result comparison (demo). A synthetic split-lot feasibility test: four lots, treated and reference
   wafers, die-level leakage current from two parametric testers and Dit from nine test sites per wafer. Problems are
   planted on purpose (tester offset and drift between measurement days, edge-die outliers, mislabelled wafers, missing
   dies). The script pairs wafers fairly, reports the improvement with its spread per lot and per wafer zone, and lists
   every wafer it excluded and why. All data is generated in the browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // ---------- wafer geometry: dies on a grid inside the usable radius, three radial zones ----------
  const R = 11, DIES = [];
  for (let i = -11; i < 11; i++) for (let j = -11; j < 11; j++) {
    const far = Math.hypot(Math.max(Math.abs(i), Math.abs(i + 1)), Math.max(Math.abs(j), Math.abs(j + 1)));
    if (far > R - 0.3) continue;
    const rr = Math.hypot(i + 0.5, j + 0.5) / R;
    DIES.push({ i, j, rr, zone: rr < 0.45 ? 0 : rr < 0.8 ? 1 : 2 });
  }
  const ZONES = ["center", "middle", "edge"];
  const ZONE_W = ZONES.map((_, z) => DIES.filter((d) => d.zone === z).length / DIES.length);
  const DIT_SITES = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [0.85, 0], [-0.85, 0], [0, 0.85], [0, -0.85]];

  // ---------- planted truth (synthetic) ----------
  const TRUE_LEAK_RATIO = 0.6, TRUE_DIT_X = 2.0;   // treated / reference leakage, reference / treated Dit
  const TOOL = (tool, day) => (tool === "PT-2" ? 1.25 : 1 + 0.008 * (day - 1));  // PT-2 reads 25% high; PT-1 drifts up
  // Each lot: 8 wafers; odd wafer numbers treated on the split sheet. Measurement tool and day per group.
  const LOTS = [
    { id: "L9A01", base: 1.00, tT: ["PT-1", 2], tR: ["PT-1", 9] },
    { id: "L9A02", base: 1.08, tT: ["PT-1", 4], tR: ["PT-1", 4] },
    { id: "L9A03", base: 0.95, tT: ["PT-2", 14], tR: ["PT-1", 6] },
    { id: "L9A04", base: 1.12, tT: ["PT-2", 16], tR: ["PT-2", 16] },
  ];
  const PLANTED = {
    "L9A01": "PT-1 drift: treated measured day 2, reference day 9",
    "L9A02-W03": "split sheet says treated; the wafer never went through the treatment chamber",
    "L9A02-W06": "probe lost contact on one side: 36% of dies missing, all outside the center zone",
    "L9A02-W05": "scattered missing dies (about 8%)",
    "L9A03": "treated measured on PT-2 (reads 25% high), reference on PT-1, and the reference wafers lost half their edge ring at probe",
    "L9A04-W01": "scratch: a cluster of shorted edge dies",
    "L9A04-W08": "split sheet says reference; the chamber log shows it was treated",
  };

  function makeData() {
    const r = rng(20261219), wafers = [], monitor = {}, chamberLog = new Set();
    LOTS.forEach((lot, li) => {
      for (let w = 1; w <= 8; w++) {
        const id = `${lot.id}-W${String(w).padStart(2, "0")}`;
        const sheet = w % 2 === 1 ? "treated" : "reference";
        let actual = sheet;
        if (id === "L9A02-W03") actual = "reference";
        if (id === "L9A04-W08") actual = "treated";
        if (actual === "treated") chamberLog.add(id);
        const [tool, day] = sheet === "treated" ? lot.tT : lot.tR;
        const wEff = 0.025 * gauss(r), dEff = 0.05 * gauss(r);
        const leak = DIES.map((d) => {
          let lg = lot.base + wEff + 0.45 * d.rr ** 4 + 0.12 * gauss(r) + (actual === "treated" ? Math.log10(TRUE_LEAK_RATIO) : 0);
          if (r() < (d.zone === 2 ? 0.012 : 0.002)) lg += 1 + 1.2 * r();                       // shorted die
          if (id === "L9A04-W01" && d.zone === 2 && d.i > 3 && d.j < -2) lg += 1.5 + r();         // scratch cluster
          let v = 10 ** lg * TOOL(tool, day) * (1 + 0.02 * gauss(r));
          if (id === "L9A02-W06" && d.i + 0.5 < -1.5 && d.rr > 0.3) v = null;                     // probe contact lost
          if (id === "L9A02-W05" && r() < 0.1) v = null;
          if (lot.id === "L9A03" && sheet === "reference" && d.zone === 2 && d.j + 0.5 > 0) v = null;     // lower half of edge ring not probed
          return v;
        });
        const dit = DIT_SITES.map(([x, y]) => 2.0e11 * 10 ** (0.03 * li) * Math.exp(dEff + 0.08 * gauss(r) + 0.25 * Math.hypot(x, y) ** 2) / (actual === "treated" ? TRUE_DIT_X : 1));
        wafers.push({ id, lot: lot.id, sheet, actual, tool, day, leak, dit });
      }
    });
    // Monitor wafer: a reference standard measured on each tester each day it was used. True value 1.000.
    wafers.forEach((w) => { const k = `${w.tool}|${w.day}`; if (!monitor[k]) monitor[k] = +(TOOL(w.tool, w.day) * (1 + 0.004 * gauss(r))).toFixed(3); });
    return { wafers, monitor, chamberLog };
  }

  // ---------- analysis ----------
  const median = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const geo = (a) => Math.exp(mean(a.map(Math.log)));
  const FIX_LABELS = { monitor: "Monitor-wafer correction per tester and day", robust: "Zone medians (outlier-robust)", labels: "Split sheet checked against chamber log", coverage: "Coverage rule (≥ 75% dies) and zone-matched stats" };

  function analyse(D, fx) {
    const excluded = [], kept = [];
    for (const w of D.wafers) {
      const present = w.leak.filter((v) => v != null).length, cov = present / DIES.length;
      const inLog = D.chamberLog.has(w.id);
      if (fx.labels && (w.sheet === "treated") !== inLog) { excluded.push({ id: w.id, why: `split sheet says ${w.sheet}, chamber log ${inLog ? "lists it as treated" : "has no record of it"}` }); continue; }
      if (fx.coverage && cov < 0.75) { excluded.push({ id: w.id, why: `only ${(100 * cov).toFixed(0)}% of dies measured (rule: at least 75%)` }); continue; }
      const corr = fx.monitor ? D.monitor[`${w.tool}|${w.day}`] : 1;
      const vals = w.leak.map((v) => (v == null ? null : v / corr));
      const stat = (arr) => (fx.robust ? median(arr) : mean(arr));
      const zone = ZONES.map((_, z) => stat(vals.filter((v, k) => v != null && DIES[k].zone === z)));
      const all = vals.filter((v) => v != null);
      // Zone-matched: weight each zone by its share of the full die map, so missing dies cannot change the mix.
      const whole = fx.coverage ? (fx.robust ? Math.exp(ZONE_W.reduce((s, wz, z) => s + wz * Math.log(zone[z]), 0)) : ZONE_W.reduce((s, wz, z) => s + wz * zone[z], 0)) : stat(all);
      const wMed = median(all), outZ = [0, 0, 0];
      vals.forEach((v, k) => { if (v != null && v > 10 * wMed) outZ[DIES[k].zone]++; });
      kept.push({ ...w, cov, corr, zone, whole, outZ, outliers: outZ[0] + outZ[1] + outZ[2], ditMean: mean(w.dit) });
    }
    // Pair within each lot: same tester first, then nearest measurement day, then wafer order.
    const pairs = [];
    for (const lot of LOTS) {
      const T = kept.filter((w) => w.lot === lot.id && w.sheet === "treated"), Rf = kept.filter((w) => w.lot === lot.id && w.sheet === "reference");
      const used = new Set();
      for (const t of T) {
        const c = Rf.filter((x) => !used.has(x.id)).sort((a, b) => (a.tool !== t.tool) - (b.tool !== t.tool) || Math.abs(a.day - t.day) - Math.abs(b.day - t.day) || a.id.localeCompare(b.id))[0];
        if (!c) { excluded.push({ id: t.id, why: "no reference wafer left in its lot to pair with" }); continue; }
        used.add(c.id);
        pairs.push({ lot: lot.id, t, r: c, leak: 1 - t.whole / c.whole, zone: ZONES.map((_, z) => 1 - t.zone[z] / c.zone[z]), dit: c.ditMean / t.ditMean, crossTool: t.tool !== c.tool, dayGap: Math.abs(t.day - c.day) });
      }
      Rf.filter((x) => !used.has(x.id)).forEach((x) => excluded.push({ id: x.id, why: "no treated wafer left in its lot to pair with" }));
    }
    // Spread: seeded bootstrap over pairs, 90% interval.
    const boot = (f) => { const r = rng(7), out = []; for (let b = 0; b < 1000; b++) { const s = pairs.map(() => pairs[Math.floor(r() * pairs.length)]); out.push(f(s)); } out.sort((a, b) => a - b); return [out[50], out[949]]; };
    const leakAll = mean(pairs.map((p) => p.leak)), ditAll = geo(pairs.map((p) => p.dit));
    const lots = LOTS.map((lot) => { const ps = pairs.filter((p) => p.lot === lot.id); return { id: lot.id, n: ps.length, leak: mean(ps.map((p) => p.leak)), lo: Math.min(...ps.map((p) => p.leak)), hi: Math.max(...ps.map((p) => p.leak)), dit: geo(ps.map((p) => p.dit)), ditLo: Math.min(...ps.map((p) => p.dit)), ditHi: Math.max(...ps.map((p) => p.dit)), cross: ps.some((p) => p.crossTool), gap: Math.max(...ps.map((p) => p.dayGap)) }; });
    const zones = ZONES.map((_, z) => ({ leak: mean(pairs.map((p) => p.zone[z])), ci: boot((s) => mean(s.map((p) => p.zone[z]))) }));
    // What a pooled spreadsheet would say: every die labelled treated against every die labelled reference.
    return { pairs, kept, excluded, leakAll, leakCI: boot((s) => mean(s.map((p) => p.leak))), ditAll, ditCI: boot((s) => geo(s.map((p) => p.dit))), lots, zones };
  }
  function pooledNaive(D) {
    const t = [], rf = [];
    D.wafers.forEach((w) => w.leak.forEach((v) => { if (v != null) (w.sheet === "treated" ? t : rf).push(v); }));
    return 1 - mean(t) / mean(rf);
  }

  // ---------- rendering ----------
  const pc = (x) => `${x < 0 ? "−" : ""}${Math.abs(100 * x).toFixed(1)}%`;
  function waferMap(w, corr) {
    const S = 13, pad = 8, size = 2 * R * S + 2 * pad, c = size / 2;
    const vals = w.leak.filter((v) => v != null).map((v) => v / corr), med = median(vals);
    const lo = Math.log10(5), hi = Math.log10(40);
    const col = (v) => { const t = Math.max(0, Math.min(1, (Math.log10(v) - lo) / (hi - lo))); return `hsl(${215 - 175 * t},${55 + 20 * t}%,${88 - 40 * t}%)`; };
    let s = `<svg viewBox="0 0 ${size} ${size}" width="100%" style="max-width:340px" role="img" aria-label="Die map of leakage for ${w.id}"><circle cx="${c}" cy="${c}" r="${R * S + 3}" fill="#f4f3ee" stroke="#c9c7bf"/>`;
    DIES.forEach((d, k) => {
      const v = w.leak[k], x = c + d.i * S, y = c + d.j * S;
      if (v == null) { s += `<rect x="${x + 0.5}" y="${y + 0.5}" width="${S - 1}" height="${S - 1}" fill="#fff" stroke="#b9b7ae" stroke-dasharray="2 2"><title>missing</title></rect>`; return; }
      const vc = v / corr, out = vc > 10 * med;
      s += `<rect x="${x + 0.5}" y="${y + 0.5}" width="${S - 1}" height="${S - 1}" fill="${out ? "#b3261e" : col(vc)}"><title>${ZONES[d.zone]} die (${d.i},${d.j}): ${vc.toFixed(1)} pA${out ? " · outlier" : ""}</title></rect>`;
    });
    s += `<path d="M ${c - 8} ${c + R * S + 2} L ${c} ${c + R * S - 6} L ${c + 8} ${c + R * S + 2}" fill="#c9c7bf"/></svg>`;
    return s + `<div class="small note">Colour: leakage after correction, 5 pA (blue) to 40 pA (red). Dark red: more than 10× the wafer median. Dashed: missing. Notch at the bottom.</div>`;
  }

  let DATA = null;
  function render() {
    const fx = {}; Object.keys(FIX_LABELS).forEach((k) => (fx[k] = document.getElementById(`ssm-${k}`).checked));
    const A = analyse(DATA, fx), naive = pooledNaive(DATA);
    const allOn = analyse(DATA, { monitor: true, robust: true, labels: true, coverage: true });
    document.getElementById("ssm-head").innerHTML = `
      <div class="card"><div class="label">Leakage reduction, ${A.pairs.length} wafer pairs</div><div class="stat">${pc(A.leakAll)}</div><div class="note">90% bootstrap interval ${pc(A.leakCI[0])} to ${pc(A.leakCI[1])}. Planted true effect: ${pc(1 - TRUE_LEAK_RATIO)}.</div></div>
      <div class="card"><div class="label">Dit reduction (reference ÷ treated)</div><div class="stat">${A.ditAll.toFixed(2)}×</div><div class="note">90% interval ${A.ditCI[0].toFixed(2)}× to ${A.ditCI[1].toFixed(2)}×, nine sites per wafer. Planted: ${TRUE_DIT_X.toFixed(1)}×.</div></div>
      <div class="card"><div class="label">Pooled spreadsheet answer</div><div class="stat">${pc(naive)}</div><div class="note">Mean of every die marked treated against every die marked reference, no pairing, no corrections.</div></div>`;
    document.getElementById("ssm-lots").innerHTML = `<div class="label">Per lot (pairs formed inside each lot)</div><div class="tablewrap"><table><tr><th>Lot</th><th>Pairs</th><th>Measured</th><th>Leakage reduction · range</th><th>Dit reduction · range</th></tr>${A.lots.map((l) => { const L = LOTS.find((x) => x.id === l.id); return `<tr><td><b>${l.id}</b>${PLANTED[l.id] ? `<div class="small" style="color:var(--bad)">planted: ${esc(PLANTED[l.id])}</div>` : ""}</td><td class="mono">${l.n}</td><td class="small">treated ${L.tT[0]} day ${L.tT[1]} · ref ${L.tR[0]} day ${L.tR[1]}${l.cross ? ` <span class="pill ${fx.monitor ? "info" : "bad"}">${fx.monitor ? "cross-tool, corrected" : "cross-tool, uncorrected"}</span>` : l.gap > 3 ? ` <span class="pill ${fx.monitor ? "info" : "warn"}">${l.gap} days apart${fx.monitor ? ", corrected" : ""}</span>` : ""}</td><td class="mono">${pc(l.leak)} <span class="note">${pc(l.lo)} to ${pc(l.hi)}</span></td><td class="mono">${l.dit.toFixed(2)}× <span class="note">${l.ditLo.toFixed(2)} to ${l.ditHi.toFixed(2)}</span></td></tr>`; }).join("")}</table></div>`;
    document.getElementById("ssm-zones").innerHTML = `<div class="label">Per wafer zone (${ZONES.map((z, i) => `${z} ${(100 * ZONE_W[i]).toFixed(0)}% of dies`).join(", ")})</div><div class="tablewrap"><table><tr><th>Zone</th><th>Leakage reduction</th><th>90% interval</th><th>Outlier dies on kept wafers</th></tr>${A.zones.map((z, i) => { const out = A.kept.reduce((n, w) => n + w.outZ[i], 0); return `<tr><td>${ZONES[i]}</td><td class="mono">${pc(z.leak)}</td><td class="mono">${pc(z.ci[0])} to ${pc(z.ci[1])}</td><td class="mono">${out}</td></tr>`; }).join("")}</table></div>`;
    // Value of each fix: switch it off alone from the all-on analysis.
    const rows = [["All four fixes on", allOn.leakAll, allOn.ditAll]].concat(Object.keys(FIX_LABELS).map((k) => { const a = analyse(DATA, { monitor: true, robust: true, labels: true, coverage: true, [k]: false }); return [`Without: ${FIX_LABELS[k]}`, a.leakAll, a.ditAll]; }));
    const none = analyse(DATA, { monitor: false, robust: false, labels: false, coverage: false });
    rows.push(["All four fixes off (pairs only)", none.leakAll, none.ditAll], ["Pooled spreadsheet", naive, null]);
    document.getElementById("ssm-fixes").innerHTML = `<div class="label">What each fix is worth (planted truth ${pc(1 - TRUE_LEAK_RATIO)} leakage, ${TRUE_DIT_X.toFixed(1)}× Dit)</div><div class="tablewrap"><table><tr><th>Analysis</th><th>Leakage reduction</th><th>Off by</th><th>Dit reduction</th></tr>${rows.map(([n, l, d]) => `<tr><td>${esc(n)}</td><td class="mono">${pc(l)}</td><td class="mono" style="color:${Math.abs(l - (1 - TRUE_LEAK_RATIO)) > 0.03 ? "var(--bad)" : "var(--good)"}">${l - (1 - TRUE_LEAK_RATIO) >= 0 ? "+" : "−"}${(100 * Math.abs(l - (1 - TRUE_LEAK_RATIO))).toFixed(1)} pts</td><td class="mono">${d == null ? "n/a" : d.toFixed(2) + "×"}</td></tr>`).join("")}</table></div>`;
    document.getElementById("ssm-excl").innerHTML = `<div class="label">Excluded wafers (${A.excluded.length})</div>${A.excluded.length ? A.excluded.map((e) => `<div class="case fail"><b class="mono">${e.id}</b> <span class="small">${esc(e.why)}</span></div>`).join("") : '<div class="note">None. Switch on the label check or the coverage rule to see which wafers would go.</div>'}
      <details style="margin-top:10px"><summary class="small">All ${A.pairs.length} pairs</summary><div class="tablewrap" style="margin-top:8px"><table><tr><th>Treated</th><th>Reference</th><th>Testers · days</th><th>Leakage reduction</th><th>Dit</th></tr>${A.pairs.map((p) => `<tr><td class="mono">${p.t.id}</td><td class="mono">${p.r.id}</td><td class="small">${p.t.tool} d${p.t.day} · ${p.r.tool} d${p.r.day}</td><td class="mono">${pc(p.leak)}</td><td class="mono">${p.dit.toFixed(2)}×</td></tr>`).join("")}</table></div></details>`;
    const wid = document.getElementById("ssm-wafer").value, w = DATA.wafers.find((x) => x.id === wid);
    const corr = fx.monitor ? DATA.monitor[`${w.tool}|${w.day}`] : 1, kept = A.kept.find((x) => x.id === wid), ex = A.excluded.find((x) => x.id === wid);
    document.getElementById("ssm-map").innerHTML = `<div class="label">Die map · ${w.id}</div>${waferMap(w, corr)}
      <div class="small" style="margin-top:6px">Split sheet: ${w.sheet} · ${w.tool} day ${w.day} · monitor ${DATA.monitor[`${w.tool}|${w.day}`].toFixed(3)} · ${w.leak.filter((v) => v != null).length}/${DIES.length} dies</div>
      ${PLANTED[w.id] ? `<div class="small" style="color:var(--bad)">planted: ${esc(PLANTED[w.id])}</div>` : ""}${PLANTED[w.lot] ? `<div class="small" style="color:var(--bad)">planted for lot ${w.lot}: ${esc(PLANTED[w.lot])}</div>` : ""}
      <div class="small">${ex ? `<span class="pill bad">excluded</span> ${esc(ex.why)}` : kept ? `<span class="pill good">kept</span> zone ${fx.robust ? "medians" : "means"}: ${kept.zone.map((v, z) => `${ZONES[z]} ${v.toFixed(1)} pA`).join(", ")} · ${kept.outliers} outlier dies` : ""}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    DATA = makeData();
    const sel = document.getElementById("ssm-wafer");
    sel.innerHTML = DATA.wafers.map((w) => `<option value="${w.id}"${w.id === "L9A04-W01" ? " selected" : ""}>${w.id} (${w.sheet}${PLANTED[w.id] ? ", planted problem" : ""})</option>`).join("");
    sel.value = "L9A04-W01";
    sel.onchange = render;
    Object.keys(FIX_LABELS).forEach((k) => (document.getElementById(`ssm-${k}`).onchange = render));
    render();
  });
})();
