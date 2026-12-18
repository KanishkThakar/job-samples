/* Field operation detection test set (demo). Twelve synthetic fields in three regions with one season of known
   operations (ploughing, reduced tillage, harrowing, sowing, spraying, harvest, cover crop termination), simulated
   machine sessions and satellite passes, two detector versions run on that evidence, and a blind scorer that matches
   detected records to the truth and reports missed operations, wrong type, date error and wrong field by crop and
   region. Fields, regions, dates, machine data and thresholds are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const DAY0 = Date.UTC(2025, 6, 1); // day 0 = 1 Jul 2025; the season runs to 31 Oct 2026
  const day = (s) => Math.round((Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) - DAY0) / 86400000);
  const iso = (d) => new Date(DAY0 + d * 86400000).toISOString().slice(0, 10);
  const SEASON_END = day("2026-10-31");

  const TYPES = ["ploughing", "reduced tillage", "harrowing", "sowing", "spraying", "harvest", "cover crop termination"];
  const SHORT = { ploughing: "PL", "reduced tillage": "RT", harrowing: "HR", sowing: "SW", spraying: "SP", harvest: "HV", "cover crop termination": "CT" };
  // Synthetic crop calendars for a 2026 harvest: [type, base date, jitter in days]. "tillage" becomes ploughing or reduced tillage per field.
  const CAL = {
    "winter wheat": [["tillage", "2025-09-08", 5], ["harrowing", "2025-09-20", 3, "plough"], ["sowing", "2025-09-24", 6], ["spraying", "2026-04-20", 8], ["spraying", "2026-05-28", 6], ["harvest", "2026-08-06", 6]],
    "oilseed rape": [["tillage", "2025-08-08", 4], ["sowing", "2025-08-18", 4], ["spraying", "2025-10-02", 6], ["spraying", "2026-04-12", 6], ["harvest", "2026-07-22", 5]],
    "spring barley": [["cover crop termination", "2026-03-25", 6, "cover"], ["tillage", "2026-04-02", 4], ["sowing", "2026-04-12", 4], ["spraying", "2026-05-18", 6], ["harvest", "2026-08-12", 6]],
    maize: [["cover crop termination", "2026-04-05", 6, "cover"], ["tillage", "2026-04-18", 4], ["harrowing", "2026-04-26", 2], ["sowing", "2026-04-30", 4], ["spraying", "2026-06-01", 6], ["harvest", "2026-10-08", 8]],
  };
  const REGIONS = [
    { id: "N", name: "North", spring: 12, autumn: -6, harvest: 10, crops: ["winter wheat", "spring barley", "oilseed rape", "spring barley"] },
    { id: "C", name: "Central", spring: 0, autumn: 0, harvest: 0, crops: ["oilseed rape", "maize", "winter wheat", "spring barley"] },
    { id: "S", name: "South", spring: -12, autumn: 6, harvest: -10, crops: ["winter wheat", "maize", "spring barley", "oilseed rape"] },
  ];
  // Machine settings: working width (m), speed (km/h), depth range (cm). Synthetic but in a plausible order.
  const MACH = { ploughing: [3, 6.5, 22, 30], "reduced tillage": [4, 11, 8, 14], harrowing: [6, 14, 3, 6], sowing: [4, 10, 2, 5], spraying: [24, 12, 0, 0], harvest: [7.5, 6, 0, 0], "cover crop termination": [6, 9, 0, 3] };

  // ---- Build the season: fields, true operations, and the evidence a detector sees ----
  function build(seed) {
    const r = rng(seed); const fields = [], truth = [], sessions = [], passes = {};
    REGIONS.forEach((reg, ri) => {
      // Two by two block of adjacent fields (metres). Slot 2 has no road access and is entered through slot 0.
      const w0 = 260 + Math.round(180 * r()), w1 = 160 + Math.round(160 * r()), h0 = 160 + Math.round(120 * r()), h1 = 90 + Math.round(110 * r());
      const rect = [[0, 0, w0, h0], [w0, 0, w1, h0], [0, h0, w0, h1], [w0, h0, w1, h1]];
      rect.forEach(([x, y, w, h], s) => fields.push({ id: `${reg.id}${s + 1}`, region: reg.name, ri, slot: s, x, y, w, h, ha: +((w * h) / 10000).toFixed(1), crop: reg.crops[s], tillage: r() < 0.5 ? "plough" : "reduced", cover: r() < 0.7, via: s === 2 ? `${reg.id}1` : null }));
      // Satellite passes every 5 days; each clear with probability 0.45.
      const off = Math.floor(5 * r()); passes[reg.name] = []; for (let d = off; d <= SEASON_END + 40; d += 5) if (r() < 0.45) passes[reg.name].push(d);
    });
    let n = 0;
    for (const f of fields) {
      const reg = REGIONS[f.ri];
      for (const [t0, base, jit, cond] of CAL[f.crop]) {
        if (cond === "plough" && f.tillage !== "plough") continue; if (cond === "cover" && !f.cover) continue;
        const type = t0 === "tillage" ? (f.tillage === "plough" ? "ploughing" : "reduced tillage") : t0;
        const b = day(base), m = +base.slice(5, 7); const shift = type === "harvest" ? reg.harvest : m >= 3 && m <= 6 ? reg.spring : reg.autumn;
        const d = b + shift + Math.round((r() * 2 - 1) * jit);
        const op = { id: `T${++n}`, field: f.id, type, date: d, crop: f.crop, region: f.region };
        // Evidence: most operations come with a machine session; some were done by machines that do not log (satellite only).
        const satOnly = type !== "spraying" && r() < (type === "harvest" ? 0.45 : 0.25);
        op.source = satOnly ? "satellite only" : "machine log"; truth.push(op);
        if (!satOnly) {
          const [w, v, dmin, dmax] = MACH[type]; const rate = (w * v) / 10 * 0.7; // ha per hour
          const pings = 40 + Math.floor(40 * r()); const inside = Math.round(pings * (0.86 + 0.1 * r()));
          sessions.push({ date: d, first_ping_field: f.via || f.id, pings_by_field: f.via ? { [f.id]: inside, [f.via]: pings - inside } : { [f.id]: pings }, depth_cm: +(dmin + (dmax - dmin) * r()).toFixed(1), speed_kmh: +(v * (0.85 + 0.3 * r())).toFixed(1), seed_flow: type === "sowing", liquid_flow: type === "spraying", grain_flow: type === "harvest", minutes: Math.round((f.ha / rate) * 60), _truth: op.id });
        }
      }
    }
    return { fields, truth, sessions, passes };
  }

  // ---- Satellite change detection: what becomes visible, and which clear passes bracket it ----
  const visibleFrom = (op) => op.date + (op.type === "sowing" ? 10 : 0); // emergence shows about 10 days after sowing (synthetic)
  function satEvidence(world) {
    return world.truth.filter((op) => op.source === "satellite only" && op.type !== "harrowing").map((op) => {
      const P = world.passes[op.region], v = visibleFrom(op); const after = P.find((d) => d >= v), before = [...P].reverse().find((d) => d < v);
      return { field: op.field, change: op.type === "sowing" ? "emergence" : op.type === "harvest" ? "crop removed" : op.type === "cover crop termination" ? "green cover browned" : "soil disturbed", residue_pct: op.type === "reduced tillage" ? 40 : op.type === "ploughing" ? 8 : null, last_clear_before: before, first_clear_after: after !== undefined && after - v <= 40 ? after : undefined, _truth: op.id };
    }).filter((e) => e.first_clear_after !== undefined);
  }

  // ---- Two detector versions (synthetic). Each turns evidence into dated, field-level records. ----
  const DETECTORS = {
    "Detector v1 (synthetic)": {
      field: (s) => s.first_ping_field, // the field where the session starts
      type: (s) => (s.grain_flow ? "harvest" : s.liquid_flow ? "spraying" : s.seed_flow ? "sowing" : s.depth_cm >= 18 ? "ploughing" : s.depth_cm >= 12 ? "reduced tillage" : "harrowing"),
      keep: () => true,
      sat: (e) => ({ type: e.change === "emergence" ? "sowing" : e.change === "crop removed" ? "harvest" : "ploughing", date: e.first_clear_after }),
    },
    "Detector v2 (synthetic)": {
      field: (s) => Object.entries(s.pings_by_field).sort((a, b) => b[1] - a[1])[0][0], // the field with most GPS points
      type: (s) => (s.grain_flow ? "harvest" : s.liquid_flow ? "spraying" : s.seed_flow ? "sowing" : s.depth_cm >= 18 ? "ploughing" : s.depth_cm >= 7 ? "reduced tillage" : s.depth_cm >= 2.5 && s.speed_kmh >= 12 ? "harrowing" : "cover crop termination"),
      keep: (s) => s.minutes >= 10, // new noise filter: drops sessions shorter than 10 minutes
      sat: (e) => {
        const mid = e.last_clear_before === undefined ? e.first_clear_after : Math.round((e.last_clear_before + e.first_clear_after) / 2);
        const type = e.change === "emergence" ? "sowing" : e.change === "crop removed" ? "harvest" : e.change === "green cover browned" ? "cover crop termination" : e.residue_pct >= 30 ? "reduced tillage" : "ploughing";
        return { type, date: mid - (e.change === "emergence" ? 10 : 0) };
      },
    },
  };
  // _from links a record to the evidence it came from; only the test harness reads it, never the scorer.
  function detect(world, det) {
    const recs = [];
    world.sessions.filter(det.keep).forEach((s) => recs.push({ field: det.field(s), type: det.type(s), date: s.date, source: "machine log", _from: s._truth }));
    satEvidence(world).forEach((e) => { const o = det.sat(e); recs.push({ field: e.field, type: o.type, date: o.date, source: "satellite", _from: e._truth }); });
    return recs.sort((a, b) => a.date - b.date).map((x, i) => ({ id: `D${i + 1}`, ...x }));
  }

  // ---- Blind scorer: matches records to true operations by field, type and date only ----
  function score(world, recs, tol) {
    const pairs = [];
    world.truth.forEach((t) => recs.forEach((d) => {
      const dd = Math.abs(d.date - t.date);
      if (d.field === t.field && d.type === t.type && dd <= 21) pairs.push([1, dd, t, d]);
      else if (d.field === t.field && d.type !== t.type && dd <= 10) pairs.push([2, dd, t, d]);
      else if (d.field !== t.field && d.type === t.type && dd <= 3) pairs.push([3, dd, t, d]);
    }));
    pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const usedT = new Map(), usedD = new Set();
    for (const [p, dd, t, d] of pairs) { if (usedT.has(t.id) || usedD.has(d.id)) continue; usedT.set(t.id, { p, dd, d }); usedD.add(d.id); }
    const rows = world.truth.map((t) => { const m = usedT.get(t.id); let status = "missed";
      if (m) status = m.p === 1 ? (m.dd <= tol ? "correct" : "date error") : m.p === 2 ? "wrong type" : "wrong field";
      return { t, m, status, err: m ? m.d.date - t.date : null }; });
    const extra = recs.filter((d) => !usedD.has(d.id));
    const STAT = ["correct", "missed", "wrong type", "date error", "wrong field"];
    const tally = (xs) => Object.fromEntries(STAT.map((k) => [k, xs.filter((x) => x.status === k).length]));
    const by = (key) => { const g = {}; rows.forEach((x) => (g[x.t[key]] = g[x.t[key]] || []).push(x)); return Object.fromEntries(Object.entries(g).map(([k, xs]) => [k, { n: xs.length, ...tally(xs) }])); };
    const dateErrs = rows.filter((x) => x.m && x.m.p === 1).map((x) => Math.abs(x.err));
    return { rows, extra, total: tally(rows), n: rows.length, byCrop: by("crop"), byRegion: by("region"), byType: by("type"), mae: dateErrs.length ? dateErrs.reduce((a, b) => a + b, 0) / dateErrs.length : 0 };
  }

  // ---- UI ----
  const $ = (id) => document.getElementById(id);
  const COL = { correct: "var(--good)", missed: "#8b93a7", "wrong type": "var(--warn)", "date error": "var(--accent)", "wrong field": "var(--bad)" };
  const CROPC = { "winter wheat": "#efe3c2", "spring barley": "#e6efc9", "oilseed rape": "#f6f0b0", maize: "#dbeccf" };
  function boot() {
    const world = build(1);
    const names = Object.keys(DETECTORS); let cur = names[1], fieldSel = "N3";
    function render() {
      const tol = +$("ea-tol").value; $("ea-tol-v").textContent = tol;
      const res = Object.fromEntries(names.map((n) => [n, score(world, detect(world, DETECTORS[n]), tol)])); const s = res[cur], base = cur !== names[0] ? res[names[0]] : null;
      $("ea-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
      [...$("ea-tabs").children].forEach((b) => (b.onclick = () => { cur = b.textContent; render(); }));
      const newly = base ? s.rows.filter((x, i) => x.status !== "correct" && base.rows[i].status === "correct").length : 0, fixed = base ? s.rows.filter((x, i) => x.status === "correct" && base.rows[i].status !== "correct").length : 0;
      $("ea-stats").innerHTML = ["correct", "missed", "wrong type", "date error", "wrong field"].map((k) => `<div class="card"><div class="label">${k === "correct" ? "Recorded right" : k}</div><div class="stat" style="color:${k === "correct" ? "var(--ink)" : s.total[k] ? COL[k] : "var(--good)"}">${s.total[k]}${k === "correct" ? `<small> / ${s.n}</small>` : ""}</div>${k === "date error" ? `<div class="note">beyond ±${tol} d · mean |error| ${s.mae.toFixed(1)} d</div>` : k === "correct" ? `<div class="note">${s.extra.length} extra record${s.extra.length === 1 ? "" : "s"}${base ? ` · vs v1: ${fixed} fixed, ${newly} newly wrong` : ""}</div>` : ""}</div>`).join("");
      const tbl = (title, g) => `<div class="tablewrap"><table><tr><th>${title}</th><th>ops</th><th>right</th><th>missed</th><th>wrong type</th><th>date</th><th>wrong field</th></tr>${Object.entries(g).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="mono">${v.n}</td><td class="mono">${Math.round((100 * v.correct) / v.n)}%</td>${["missed", "wrong type", "date error", "wrong field"].map((q) => `<td class="mono" style="${v[q] ? `color:${COL[q]};font-weight:650` : "color:var(--muted)"}">${v[q]}</td>`).join("")}</tr>`).join("")}</table></div>`;
      $("ea-crop").innerHTML = tbl("Crop", s.byCrop); $("ea-region").innerHTML = tbl("Region", s.byRegion);
      // Confusion: true type (rows) vs recorded type (columns) for operations matched on the right field.
      const M = TYPES.map(() => TYPES.concat(["missed"]).map(() => 0));
      s.rows.forEach((x) => { const i = TYPES.indexOf(x.t.type); const j = x.status === "missed" || x.status === "wrong field" ? TYPES.length : TYPES.indexOf(x.m.d.type); if (x.status !== "wrong field") M[i][j]++; });
      $("ea-conf").innerHTML = `<table><tr><th>true \\ recorded</th>${TYPES.map((t) => `<th title="${t}">${SHORT[t]}</th>`).join("")}<th>missed</th></tr>${TYPES.map((t, i) => `<tr><th>${t}</th>${M[i].map((v, j) => `<td class="mono" style="${i === j && v ? "background:var(--good-soft)" : v ? (j === TYPES.length ? "background:#eef0f4" : "background:var(--bad-soft)") : "color:#c4c4c4"}">${v}</td>`).join("")}</tr>`).join("")}</table>`;
      // Map: three blocks of fields, shaded by share recorded right.
      const S = 0.3, gap = 40; let x0 = 10, svg = "";
      REGIONS.forEach((reg) => {
        const fs = world.fields.filter((f) => f.ri === REGIONS.indexOf(reg)); const W = Math.max(...fs.map((f) => f.x + f.w)) * S;
        svg += `<text x="${x0}" y="14" font-size="12" font-weight="650" fill="#5d6170">${reg.name}</text>`;
        fs.forEach((f) => { const rs = s.rows.filter((x) => x.t.field === f.id), ok = rs.filter((x) => x.status === "correct").length, wf = rs.filter((x) => x.status === "wrong field").length;
          const X = x0 + f.x * S, Y = 22 + f.y * S, w = f.w * S, h = f.h * S;
          svg += `<g class="ea-f" data-f="${f.id}" style="cursor:pointer"><rect x="${X}" y="${Y}" width="${w - 2}" height="${h - 2}" rx="3" fill="${CROPC[f.crop]}" stroke="${f.id === fieldSel ? "#17181c" : wf ? "#b3261e" : "#b9b6ab"}" stroke-width="${f.id === fieldSel ? 2.5 : wf ? 2 : 1}"/>
            <text x="${X + 6}" y="${Y + 15}" font-size="11.5" font-weight="700">${f.id}</text><text x="${X + 6}" y="${Y + 28}" font-size="10" fill="#5d6170">${f.ha} ha</text>
            <text x="${X + 6}" y="${Y + h - 8}" font-size="10.5" fill="${ok === rs.length ? "#1f7a4d" : "#b3261e"}">${ok}/${rs.length} right</text></g>`; });
        svg += `<line x1="${x0}" y1="20" x2="${x0 + W}" y2="20" stroke="#8b93a7" stroke-dasharray="4 3"/>`; x0 += W + gap;
      });
      $("ea-map").innerHTML = `<svg viewBox="0 0 ${x0} ${22 + 480 * S + 10}" width="100%" role="img" aria-label="Field map">${svg}</svg><div class="note small">Dashed line: farm road. Fields N3, C3 and S3 have no road access and are entered through the field above. Shading is the crop; a red outline means an operation from this field was recorded on another one.</div>`;
      document.querySelectorAll("#ea-map .ea-f").forEach((g) => (g.onclick = () => { fieldSel = g.getAttribute("data-f"); render(); }));
      // Timeline for the selected field.
      const f = world.fields.find((x) => x.id === fieldSel); const rs = s.rows.filter((x) => x.t.field === f.id);
      const recsHere = detect(world, DETECTORS[cur]).filter((d) => d.field === f.id);
      const W = 900, X = (d) => 20 + ((W - 40) * d) / SEASON_END; let tl = "";
      for (let m = 0; m <= 16; m++) { const d = Math.round((Date.UTC(2025, 6 + m, 1) - DAY0) / 86400000); tl += `<line x1="${X(d)}" y1="30" x2="${X(d)}" y2="90" stroke="#ecebe5"/><text x="${X(d) + 2}" y="104" font-size="10" fill="#8b93a7">${new Date(DAY0 + d * 86400000).toLocaleString("en-GB", { month: "short", timeZone: "UTC" })}</text>`; }
      tl += `<line x1="20" y1="60" x2="${W - 20}" y2="60" stroke="#b9b6ab"/><text x="20" y="22" font-size="10.5" fill="#5d6170">true operations</text><text x="20" y="122" font-size="10.5" fill="#5d6170">recorded by ${esc(cur)}</text>`;
      rs.forEach((x) => { tl += `<circle cx="${X(x.t.date)}" cy="44" r="6" fill="${COL[x.status]}"/><text x="${X(x.t.date) - 7}" y="36" font-size="9.5" font-weight="650">${SHORT[x.t.type]}</text>`; if (x.m && x.m.d.field === f.id) tl += `<line x1="${X(x.t.date)}" y1="50" x2="${X(x.m.d.date)}" y2="70" stroke="${COL[x.status]}"/>`; });
      recsHere.forEach((d) => { tl += `<rect x="${X(d.date) - 5}" y="70" width="10" height="10" fill="none" stroke="#17181c" stroke-width="1.4"/><text x="${X(d.date) - 7}" y="92" font-size="9.5">${SHORT[d.type]}</text>`; });
      $("ea-tl-h").textContent = `${f.id} · ${f.region} · ${f.crop} · ${f.ha} ha · ${f.tillage === "plough" ? "ploughed" : "reduced tillage"}${f.cover ? " · cover crop" : ""}${f.via ? ` · entered through ${f.via}` : ""}`;
      $("ea-tl").innerHTML = `<svg viewBox="0 0 ${W} 130" width="100%" role="img" aria-label="Season timeline">${tl}</svg>`;
      $("ea-ops").innerHTML = `<table><tr><th>True operation</th><th>Evidence</th><th>Recorded as</th><th>Result</th></tr>${rs.map((x) => `<tr><td><b>${esc(x.t.type)}</b> <span class="mono small">${iso(x.t.date)}</span></td><td class="small">${esc(x.t.source)}</td><td class="small">${x.m ? `${esc(x.m.d.type)} on <b>${esc(x.m.d.field)}</b> <span class="mono">${iso(x.m.d.date)}</span>${x.err ? ` (${x.err > 0 ? "+" : ""}${x.err} d)` : ""}` : "nothing"}</td><td><span class="pill" style="background:#fff;border:1px solid ${COL[x.status]};color:${COL[x.status]}">${x.status}</span></td></tr>`).join("")}</table>`;
    }
    $("ea-tol").oninput = render; render();
  }
  window.addEventListener("DOMContentLoaded", boot);
})();
