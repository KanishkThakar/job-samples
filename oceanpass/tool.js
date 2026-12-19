/* Vessel daily report validation test set (demo). Synthetic noon reports for three invented vessels with errors
   planted on purpose: fuel in cubic metres, port days logged as sailing with a default distance, a drydock period
   left in the voyage, duplicate reports, a VLSFO to MGO switch, and unusual days that are in fact correct (25-hour
   and 23-hour days after a time-zone change, heavy weather, a coastal route longer than the straight line between
   noon positions, slow steaming). Every day is marked valid, suspect or invalid with the CO2 that should count.
   A configurable validation and CII calculation version is run on every day and scored on what it accepted and
   flagged and how far its CII rating lands from the marked one. CII reference lines, reduction factor, rating
   boundaries, densities and the drydock rule are simplified placeholders. Every vessel and figure is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r1 = (x) => Math.round(x * 10) / 10;

  // ---- Constants. CF: t CO2 per t fuel (VLSFO counted as HFO here). DENS: placeholder densities, t per m3.
  const CF = { VLSFO: 3.114, MGO: 3.206 };
  const DENS = { VLSFO: 0.96, MGO: 0.85 };
  // CII: reference line a * DWT^-c, reduction Z% for the year, boundary factors d1..d4 (simplified placeholders).
  const CII = {
    bulk: { label: "Bulk carrier", a: 4745, c: 0.622, d: [0.86, 0.94, 1.06, 1.18] },
    tanker: { label: "Tanker", a: 5247, c: 0.610, d: [0.82, 0.93, 1.08, 1.28] },
    container: { label: "Container ship", a: 1984, c: 0.489, d: [0.83, 0.94, 1.07, 1.19] },
  };
  const Z = 11; const GRADES = ["A", "B", "C", "D", "E"];
  const GCOL = { A: "#1f7a4d", B: "#6aa84f", C: "#c9a227", D: "#d9822b", E: "#b3261e" };

  // ---- Fleet and day plans. Each plan entry: [status, days, extra]. Plants are added after generation.
  const VESSELS = [
    { id: "SW", name: "Saltmarsh Wren", type: "bulk", dwt: 63500, base: 26.0, speed: 13.0, plan: [["In port", 2], ["At sea", 12], ["Anchorage", 3], ["In port", 2], ["At sea", 14], ["In port", 3]] },
    { id: "CT", name: "Corvane Tide", type: "tanker", dwt: 49800, base: 27.6, speed: 12.8, plan: [["Drydock", 6], ["At sea", 1], ["In port", 2], ["At sea", 13], ["In port", 2], ["At sea", 12]] },
    { id: "LA", name: "Lindqvar Arrow", type: "container", dwt: 38200, base: 45.0, speed: 15.5, plan: [["At sea", 9], ["At sea", 5, "eca"], ["In port", 1, "eca"], ["At sea", 16], ["Anchorage", 1], ["At sea", 4]] },
  ];
  const DAY0 = Date.UTC(2026, 9, 1);
  const iso = (i) => new Date(DAY0 + i * 864e5).toISOString().slice(0, 10);

  function build() {
    const R = rng(4417); const days = [];
    for (const v of VESSELS) {
      let i = 0;
      for (const [status, n, extra] of v.plan) for (let k = 0; k < n; k++, i++) {
        const eca = extra === "eca"; const fuel = eca ? "MGO" : "VLSFO";
        let hours = 24, sp = 0, dist = 0, qty;
        if (status === "At sea") { sp = v.speed * (0.96 + 0.08 * R()); dist = sp * hours; qty = v.base * Math.pow(sp / v.speed, 3) * (0.97 + 0.06 * R()); }
        else if (status === "Anchorage") { dist = 2 + 4 * R(); qty = 4.2 + R(); }
        else if (status === "Drydock") { qty = 2.2 + 0.6 * R(); }
        else { qty = 3.6 + 1.2 * R(); }
        const pos = status === "At sea" ? dist / (1.004 + 0.012 * R()) : status === "Anchorage" ? dist * 0.9 : 0.1 + 0.3 * R();
        days.push({ v: v.id, date: iso(i), hours, status, dist: r1(dist), pos: r1(pos), fuel: [{ f: status === "Drydock" ? "MGO" : fuel, q: r1(qty), u: "t" }], gold: "valid", tag: "normal", note: "" });
      }
    }
    const D = (v, date) => days.find((d) => d.v === v && d.date === date);
    const tag = (d, t, note, gold) => { d.tag = t; d.note = note; if (gold) d.gold = gold; };
    // Saltmarsh Wren: three port days logged as sailing with the form's default 288 nm, a 25-hour day, heavy weather.
    for (const dt of ["2026-10-18", "2026-10-19", "2026-11-03"]) { const d = D("SW", dt); d.status = "At sea"; d.truth = { dist: d.pos }; d.dist = 288; tag(d, "port logged as sailing", "Status says at sea and distance is the form default, but noon positions moved under 1 nm.", "suspect"); }
    { const d = D("SW", "2026-10-08"); d.hours = 25; d.dist = r1(d.dist * 25 / 24); d.pos = r1(d.pos * 25 / 24); d.fuel[0].q = r1(d.fuel[0].q * 25 / 24); tag(d, "25-hour day", "Clocks set back one hour: a 25-hour day is correct."); }
    { const d = D("SW", "2026-10-25"); d.dist = r1(d.dist * 0.8); d.pos = r1(d.dist / 1.01); d.fuel[0].q = r1(d.fuel[0].q * 1.28); tag(d, "heavy weather", "Head seas: more fuel for less distance, and the report is right."); }
    // Corvane Tide: drydock left in, two duplicate reports, fuel in m3, a 23-hour day, a coastal route.
    days.filter((d) => d.v === "CT" && d.status === "Drydock").forEach((d) => tag(d, "drydock", "Drydock day: excluded from the voyage under the placeholder rule used here.", "invalid"));
    { const d = D("CT", "2026-10-12"); d.fuel[0].u = "m3"; d.truth = { fuelT: d.fuel[0].q }; d.fuel[0].q = r1(d.fuel[0].q / DENS.VLSFO); tag(d, "fuel in m3", "VLSFO entered in cubic metres; convert at the placeholder density 0.96 t/m3.", "suspect"); }
    { const d = D("CT", "2026-11-03"); d.hours = 23; d.dist = r1(d.dist * 23 / 24); d.pos = r1(d.pos * 23 / 24); d.fuel[0].q = r1(d.fuel[0].q * 23 / 24); tag(d, "23-hour day", "Clocks set forward one hour: a 23-hour day is correct."); }
    { const d = D("CT", "2026-10-28"); d.pos = r1(d.dist / 1.09); tag(d, "coastal route", "Course changes along the coast: the track is 9% longer than the line between noon positions, and the reported distance is right."); }
    for (const dt of ["2026-10-16", "2026-10-23"]) { const d = D("CT", dt); const dup = JSON.parse(JSON.stringify(d)); tag(dup, "duplicate", "Same date sent twice; the second copy must not count.", "invalid"); dup.dupe = true; days.splice(days.indexOf(d) + 1, 0, dup); }
    // Lindqvar Arrow: VLSFO to MGO switch on ECA entry, MGO in m3, a 25-hour day, slow steaming, an anchorage drift, a duplicate.
    { const d = D("LA", "2026-10-10"); const tot = d.fuel[0].q; d.fuel = [{ f: "VLSFO", q: r1(tot * 0.55), u: "t" }, { f: "MGO", q: r1(tot * 0.45), u: "t" }]; tag(d, "fuel switch", "Changed over to MGO at the ECA boundary: each fuel needs its own emission factor."); }
    { const d = D("LA", "2026-10-13"); d.fuel[0].u = "m3"; d.truth = { fuelT: d.fuel[0].q }; d.fuel[0].q = r1(d.fuel[0].q / DENS.MGO); tag(d, "fuel in m3", "MGO entered in cubic metres; convert at the placeholder density 0.85 t/m3.", "suspect"); }
    { const d = D("LA", "2026-10-20"); d.hours = 25; d.dist = r1(d.dist * 25 / 24); d.pos = r1(d.pos * 25 / 24); d.fuel[0].q = r1(d.fuel[0].q * 25 / 24); tag(d, "25-hour day", "Clocks set back one hour: a 25-hour day is correct."); }
    { const d = D("LA", "2026-10-27"); d.dist = r1(d.dist * 0.72); d.pos = r1(d.dist / 1.006); d.fuel[0].q = r1(d.fuel[0].q * 0.4); tag(d, "slow steaming", "Waiting for a berth window at reduced speed: low fuel, and the report is right."); }
    { const d = D("LA", "2026-11-01"); tag(d, "anchorage drift", "At anchor with a few miles of drift between positions: correct."); }
    { const d = D("LA", "2026-11-02"); const dup = JSON.parse(JSON.stringify(d)); tag(dup, "duplicate", "Same date sent twice; the second copy must not count.", "invalid"); dup.dupe = true; days.splice(days.indexOf(d) + 1, 0, dup); }
    // Gold CO2 and distance that should count for each day.
    for (const d of days) {
      const fuelT = d.truth && d.truth.fuelT !== undefined ? d.truth.fuelT : null;
      d.goldCO2 = d.gold === "invalid" ? 0 : d.fuel.reduce((s, x) => s + (fuelT !== null ? fuelT : x.q) * CF[x.f], 0);
      d.goldDist = d.gold === "invalid" ? 0 : d.truth && d.truth.dist !== undefined ? d.truth.dist : d.dist;
    }
    return days;
  }
  const DAYS = build();

  // ---- A validation and CII calculation version is a set of rules.
  const PRESETS = {
    "Version 1 (synthetic)": { hours: "24", units: "none", cf: "main", distTol: 0, dedup: false, drydock: false, outlier: 0 },
    "Version 2 (synthetic)": { hours: "22-26", units: "single", cf: "per fuel", distTol: 5, dedup: true, drydock: true, outlier: 1.25 },
  };
  function validate(cfg) {
    const seen = new Set(); const med = {};
    for (const v of VESSELS) { const xs = DAYS.filter((d) => d.v === v.id && d.status === "At sea").map((d) => d.fuel.reduce((s, x) => s + x.q, 0) / d.hours).sort((a, b) => a - b); med[v.id] = xs[Math.floor(xs.length / 2)]; }
    return DAYS.map((d) => {
      const why = []; let lab = "valid"; let dist = d.dist; const up = (l) => { if (l === "invalid" || (l === "suspect" && lab === "valid")) lab = l; };
      const key = d.v + d.date;
      if (cfg.dedup && seen.has(key)) { up("invalid"); why.push("duplicate date"); }
      seen.add(key);
      if (cfg.drydock && d.status === "Drydock") { up("invalid"); why.push("drydock excluded"); }
      if (cfg.hours === "24" && d.hours !== 24) { up("invalid"); why.push(`${d.hours} h day rejected`); }
      if (cfg.hours === "22-26" && (d.hours < 22 || d.hours > 26)) { up("invalid"); why.push("hours out of range"); }
      let co2 = 0;
      for (const x of d.fuel) {
        let t = x.q;
        if (x.u === "m3" && cfg.units !== "none") { t = x.q * (cfg.units === "per fuel" ? DENS[x.f] : 0.85); up("suspect"); why.push(`m3 converted at ${cfg.units === "per fuel" ? DENS[x.f] : 0.85}`); }
        co2 += t * (cfg.cf === "per fuel" ? CF[x.f] : CF.VLSFO);
      }
      if (cfg.distTol > 0 && d.dist > d.pos * (1 + cfg.distTol / 100) + 5) { up("suspect"); dist = d.pos; why.push(`distance ${d.dist} nm vs ${d.pos} nm from positions: positions used`); }
      if (cfg.outlier > 0 && d.status === "At sea") { const rate = d.fuel.reduce((s, x) => s + x.q, 0) / d.hours; if (rate > cfg.outlier * med[d.v]) { up("suspect"); why.push(`fuel per hour ${(rate / med[d.v]).toFixed(2)}× the vessel median`); } }
      if (lab === "invalid") { co2 = 0; dist = 0; }
      return { d, lab, co2, dist, why };
    });
  }
  function rating(type, dwt, co2t, nm) {
    const p = CII[type]; const ref = p.a * Math.pow(dwt, -p.c); const req = ref * (1 - Z / 100);
    const att = co2t * 1e6 / (dwt * nm); const b = p.d.map((x) => x * req);
    const g = GRADES[b.findIndex((x) => att <= x) < 0 ? 4 : b.findIndex((x) => att <= x)];
    return { att, req, b, g };
  }
  function score(cfg) {
    const out = validate(cfg); const L = ["valid", "suspect", "invalid"];
    const M = L.map(() => L.map(() => 0)); out.forEach((o) => M[L.indexOf(o.d.gold)][L.indexOf(o.lab)]++);
    const c = { acceptOk: 0, flagOk: 0, flagSev: 0, falseFlag: 0, missed: 0, co2Off: 0 };
    out.forEach((o) => {
      const g = o.d.gold;
      if (g === "valid" && o.lab === "valid") c.acceptOk++; else if (g === "valid") c.falseFlag++; else if (o.lab === "valid") c.missed++; else if (o.lab === g) c.flagOk++; else c.flagSev++;
      if (Math.abs(o.co2 - o.d.goldCO2) > 0.005 * Math.max(1, o.d.goldCO2)) c.co2Off++;
    });
    const ves = VESSELS.map((v) => {
      const xs = out.filter((o) => o.d.v === v.id);
      const gc = xs.reduce((s, o) => s + o.d.goldCO2, 0), gd = xs.reduce((s, o) => s + o.d.goldDist, 0);
      const vc = xs.reduce((s, o) => s + o.co2, 0), vd = xs.reduce((s, o) => s + o.dist, 0);
      const G = rating(v.type, v.dwt, gc, gd), V = rating(v.type, v.dwt, vc, vd);
      return { v, gc, gd, vc, vd, G, V, gap: GRADES.indexOf(V.g) - GRADES.indexOf(G.g) };
    });
    return { out, M, L, c, ves, n: out.length };
  }

  // ---- Rendering
  function band(x) {
    const W = 640, H = 64, lo = x.G.req * 0.7, hi = x.G.req * 1.35; const X = (v) => 10 + (W - 20) * (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo);
    const edges = [lo].concat(x.G.b).concat([hi]);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="CII bands">`;
    for (let i = 0; i < 5; i++) s += `<rect x="${X(edges[i])}" y="18" width="${Math.max(0, X(edges[i + 1]) - X(edges[i]))}" height="16" fill="${GCOL[GRADES[i]]}" opacity="0.8"/><text x="${(X(edges[i]) + X(edges[i + 1])) / 2}" y="30" font-size="11" fill="#fff" text-anchor="middle">${GRADES[i]}</text>`;
    s += `<line x1="${X(x.G.att)}" x2="${X(x.G.att)}" y1="10" y2="42" stroke="#17181c" stroke-width="2"/><text x="${X(x.G.att)}" y="9" font-size="10" text-anchor="middle">marked ${x.G.att.toFixed(2)}</text>`;
    s += `<path d="M${X(x.V.att) - 6} 52 L${X(x.V.att) + 6} 52 L${X(x.V.att)} 40 Z" fill="#2f5bea"/><text x="${X(x.V.att)}" y="${H - 6}" font-size="10" text-anchor="${X(x.V.att) > X(x.G.att) ? "start" : "end"}" dx="${X(x.V.att) > X(x.G.att) ? 8 : -8}">version ${x.V.att.toFixed(2)}</text>`;
    return s + "</svg>";
  }
  const PILL = { valid: "good", suspect: "warn", invalid: "bad" };
  function init() {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(PRESETS); let cfg = { ...PRESETS[names[1]] }, cur = names[1];
    const ctl = [
      ["hours", "Report hours accepted", [["24", "exactly 24"], ["22-26", "22 to 26"], ["any", "any"]]],
      ["units", "Fuel reported in m3", [["none", "read as tonnes"], ["single", "convert at 0.85 for all fuels"], ["per fuel", "convert at each fuel's density"]]],
      ["cf", "Emission factor", [["main", "main fuel (VLSFO) for every line"], ["per fuel", "each fuel line its own factor"]]],
      ["distTol", "Distance vs noon positions", [["0", "no check"], ["5", "flag if over 5%"], ["12", "flag if over 12%"]]],
      ["dedup", "Duplicate dates", [["false", "count both"], ["true", "drop the second"]]],
      ["drydock", "Drydock days", [["false", "keep in voyage"], ["true", "exclude"]]],
      ["outlier", "High fuel per hour", [["0", "no check"], ["1.25", "flag above 1.25× median"], ["1.5", "flag above 1.5× median"]]],
    ];
    const conv = (k, v) => (k === "distTol" || k === "outlier" ? +v : k === "dedup" || k === "drydock" ? v === "true" : v);
    const drawCtl = () => {
      $("ocp-pre").innerHTML = names.concat(["My settings"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      $("ocp-pre").querySelectorAll("button").forEach((b) => b.onclick = () => { cur = b.dataset.n; if (PRESETS[cur]) cfg = { ...PRESETS[cur] }; drawCtl(); run(); });
      $("ocp-cfg").innerHTML = ctl.map(([k, lab, opts]) => `<label class="small">${esc(lab)}<select data-k="${k}">${opts.map(([v, t]) => `<option value="${v}"${String(cfg[k]) === v ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`).join("");
      $("ocp-cfg").querySelectorAll("select").forEach((s) => s.onchange = () => { cfg[s.dataset.k] = conv(s.dataset.k, s.value); cur = "My settings"; drawCtl(); run(); });
    };
    $("ocp-ves").innerHTML = VESSELS.map((v, i) => `<option value="${i}">${esc(v.name)} · ${CII[v.type].label}, ${v.dwt.toLocaleString("en-GB")} dwt</option>`).join("");
    $("ocp-ves").onchange = () => run();
    const run = () => {
      const s = score(cfg); const c = s.c;
      const card = (lab, v, note, bad) => `<div class="card"><div class="label">${lab}</div><div class="stat" style="color:${bad && v ? "var(--bad)" : "inherit"}">${v}</div><div class="note small">${note}</div></div>`;
      let h = `<div class="grid3">${card("Days handled right", `${c.acceptOk + c.flagOk}/${s.n}`, `${c.acceptOk} accepted correctly · ${c.flagOk} flagged correctly`)}${card("False flags", c.falseFlag, "correct days flagged or rejected", true)}${card("Missed errors", c.missed, "planted errors accepted as valid" + (c.flagSev ? ` · ${c.flagSev} flagged at the wrong level` : ""), true)}</div>`;
      h += `<div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Day labels: marked (rows) vs version (columns)</div><table><tr><th></th>${s.L.map((l) => `<th>${l}</th>`).join("")}</tr>${s.L.map((l, i) => `<tr><th>${l}</th>${s.M[i].map((v, j) => `<td class="mono" style="${i === j ? "background:var(--good-soft)" : v ? "background:var(--bad-soft)" : ""}">${v}</td>`).join("")}</tr>`).join("")}</table><div class="note small" style="margin-top:6px">${c.co2Off} of ${s.n} days count a CO2 figure more than 0.5% away from the marked one.</div></div>
        <div class="card"><div class="label">CII rating for the period, marked vs this version</div>${s.ves.map((x) => `<div style="margin:6px 0 10px"><div class="row" style="justify-content:space-between"><b class="small">${esc(x.v.name)}</b><span class="small">marked <span class="pill" style="background:${GCOL[x.G.g]};color:#fff">${x.G.g}</span> version <span class="pill" style="background:${GCOL[x.V.g]};color:#fff">${x.V.g}</span> ${x.gap ? `<span class="pill bad">${x.gap > 0 ? "+" : ""}${x.gap} grade${Math.abs(x.gap) > 1 ? "s" : ""}</span>` : '<span class="pill good">same grade</span>'}</span></div>${band(x)}<div class="note small">CO2 ${x.vc.toFixed(0)} t vs ${x.gc.toFixed(0)} t marked · distance ${x.vd.toFixed(0)} nm vs ${x.gd.toFixed(0)} nm · required CII ${x.G.req.toFixed(2)} g CO2/dwt·nm</div></div>`).join("")}</div></div>`;
      $("ocp-out").innerHTML = h;
      const vi = +$("ocp-ves").value || 0, V = VESSELS[vi];
      const rows = s.out.filter((o) => o.d.v === V.id);
      $("ocp-days").innerHTML = `<table><tr><th>Date</th><th>Report</th><th>Fuel</th><th>Marked</th><th>Version</th><th>CO2 t (marked / version)</th></tr>${rows.map((o) => {
        const d = o.d; const bad = o.lab !== d.gold || Math.abs(o.co2 - d.goldCO2) > 0.005 * Math.max(1, d.goldCO2);
        return `<tr style="${bad ? "background:var(--bad-soft)" : ""}"><td class="mono small">${d.date}${d.dupe ? " (2nd)" : ""}</td><td class="small">${esc(d.status)} · ${d.hours} h · ${d.dist} nm reported · ${d.pos} nm from positions${d.tag !== "normal" ? `<div><span class="pill info">${esc(d.tag)}</span> <span class="note">${esc(d.note)}</span></div>` : ""}</td><td class="small mono">${d.fuel.map((x) => `${x.q} ${x.u} ${x.f}`).join("<br>")}</td><td><span class="pill ${PILL[d.gold]}">${d.gold}</span></td><td><span class="pill ${PILL[o.lab]}">${o.lab}</span>${o.why.length ? `<div class="note small">${esc(o.why.join("; "))}</div>` : ""}</td><td class="mono small">${d.goldCO2.toFixed(1)} / ${o.co2.toFixed(1)}</td></tr>`;
      }).join("")}</table>`;
    };
    drawCtl(); run();
  }
  const API = { DAYS, VESSELS, PRESETS, validate, score, rating, init };
  void API;
  window.addEventListener("DOMContentLoaded", init);
})();
