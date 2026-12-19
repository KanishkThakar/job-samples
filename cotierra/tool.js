/* Biochar MRV data checks (demo). Synthetic reactor runs and field application records for four invented coffee
   farms, with problems planted on purpose. The checks flag each problem, carbon removal is computed with and without
   the flagged batches, and the batches a verifier should look at are listed with reasons. All data and all
   factors are synthetic settings, not a methodology. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // Synthetic settings (not taken from any standard).
  const PERSIST = 0.75;            // assumed share of biochar carbon still stored at the end of the crediting horizon
  const YIELD = [0.2, 0.38];       // assumed plausible biochar dry mass / feedstock dry mass
  const MIN_LOW = 15;              // a low-temperature stretch counts if it lasts at least this many minutes
  const STEP = 5, RUN = 180, BURN = [30, 150]; // readings every 5 min; pyrolysis start/stop marked by the operator
  const CO2_PER_C = 44 / 12;       // molar mass ratio CO2 / C
  const FEED = { "coffee husk": 0.68, "coffee pulp": 0.58, "coffee parchment": 0.72, "coffee pruning wood": 0.76 }; // synthetic lab organic carbon
  const FARMS = [
    { id: "F1", name: "Finca Velarmo", poly: [[0, 0], [320, 20], [360, 180], [260, 260], [60, 240], [-20, 120]] },
    { id: "F2", name: "Finca Quenzaro", poly: [[0, 0], [240, -30], [300, 120], [200, 210], [30, 170]] },
    { id: "F3", name: "Granja Tallerro", poly: [[0, 0], [400, 0], [400, 120], [220, 160], [0, 140]] },
    { id: "F4", name: "Finca Obrisa", poly: [[0, 40], [150, 0], [280, 60], [260, 220], [90, 250], [10, 170]] },
  ];
  const TYPES = {
    lowtemp: "Low-temperature stretch", gap: "Sensor gap", duplicate: "Duplicate batch",
    yield: "Implausible yield", outside: "Application outside field", twice: "Batch applied twice",
  };
  const PLANTED = [[0, 2, "lowtemp"], [2, 5, "lowtemp"], [1, 3, "gap"], [3, 6, "gap"], [1, 6, "duplicate"],
    [0, 5, "yield"], [3, 2, "yield"], [2, 3, "outside"], [3, 4, "outside"], [0, 7, "twice"]];
  const OUTSIDE_PT = { F3: [300, 215], F4: [335, 140] };

  const day = (n) => new Date(Date.UTC(2026, 8, 1) + n * 864e5).toISOString().slice(0, 10);
  function inside(pt, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; }
  function pointIn(r, poly) { const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]); for (;;) { const p = [Math.round(Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs))), Math.round(Math.min(...ys) + r() * (Math.max(...ys) - Math.min(...ys)))]; if (inside(p, poly)) return p; } }

  function generate() {
    const r = rng(20261204), batches = [], apps = []; let appN = 1;
    const feeds = Object.keys(FEED);
    FARMS.forEach((farm, f) => {
      for (let k = 0; k < 8; k++) {
        const id = `B-9${f + 1}${String(k + 1).padStart(2, "0")}`, d = k * 10 + f * 2 + Math.floor(r() * 3);
        const feedstock = feeds[Math.floor(r() * feeds.length)], wet = Math.round(450 + r() * 450), moisture = +(0.1 + r() * 0.1).toFixed(2);
        const dry = wet * (1 - moisture), out = Math.round(dry * (0.25 + r() * 0.08)), corg = +(FEED[feedstock] + (r() - 0.5) * 0.04).toFixed(3);
        const set = 590 + r() * 60; let e = 0; const temps = [];
        for (let t = 0; t <= RUN; t += STEP) {
          e = 0.6 * e + gauss(r) * 10;
          const base = t < BURN[0] ? 90 + (set - 90) * (t / BURN[0]) : t <= BURN[1] ? set : set - (set - 250) * ((t - BURN[1]) / (RUN - BURN[1]));
          temps.push(Math.round(base + e));
        }
        if (r() < 0.3) temps[(8 + Math.floor(r() * 20))] = null; // an occasional dropped reading in a clean run
        batches.push({ id, farm: farm.id, date: day(d), feedstock, wet, moisture, out, corg, temps });
        const nApps = r() < 0.5 ? 1 : 2, share = 0.95 + r() * 0.05;
        for (let a = 0; a < nApps; a++) apps.push({ id: `A-9${String(appN++).padStart(3, "0")}`, batch: id, farm: farm.id, date: day(d + 4 + a * 6 + Math.floor(r() * 4)), pt: pointIn(r, farm.poly), kg: Math.round((out * share) / nApps) });
      }
    });
    const B = (f, k) => batches[f * 8 + k];
    for (const [f, k, type] of PLANTED) {
      const b = B(f, k), mine = apps.filter((a) => a.batch === b.id);
      if (type === "lowtemp") { const s = 60 + 5 * Math.floor(r() * 6); for (let t = s; t < s + 30; t += STEP) b.temps[t / STEP] = Math.round(430 + r() * 35); }
      if (type === "gap") { const s = 50 + 5 * Math.floor(r() * 8); for (let t = s; t < s + 40; t += STEP) b.temps[t / STEP] = null; }
      if (type === "yield") { b.out = Math.round(b.wet * (1 - b.moisture) * (f === 0 ? 0.55 : 0.47)); const n = mine.length; mine.forEach((a) => (a.kg = Math.round((b.out * 0.97) / n))); }
      if (type === "outside") mine[0].pt = OUTSIDE_PT[b.farm].slice();
      if (type === "twice") { mine.forEach((a) => apps.splice(apps.indexOf(a), 1)); const d0 = (Date.parse(b.date) - Date.UTC(2026, 8, 1)) / 864e5; [0, 1].forEach((i) => apps.push({ id: `A-9${String(appN++).padStart(3, "0")}`, batch: b.id, farm: b.farm, date: day(d0 + 3 + i * 17), pt: pointIn(r, FARMS[f].poly), kg: b.out })); }
      if (type === "duplicate") {
        const src = B(f, 1), copy = { ...src, id: b.id, temps: src.temps.slice() };
        batches[f * 8 + k] = copy; mine.forEach((a) => apps.splice(apps.indexOf(a), 1));
        apps.filter((a) => a.batch === src.id).forEach((a) => apps.push({ ...a, id: `A-9${String(appN++).padStart(3, "0")}`, batch: copy.id, pt: a.pt.slice() }));
      }
    }
    apps.sort((a, b) => a.id.localeCompare(b.id));
    return { batches, apps };
  }
  const DATA = generate();

  // The checks. They see only the records, never the PLANTED list.
  function check(cfg) {
    const flags = {}; const add = (id, type, detail) => (flags[id] = flags[id] || []).push({ type, detail });
    const seen = {};
    for (const b of DATA.batches) {
      const burn = b.temps.map((c, i) => ({ t: i * STEP, c })).filter((p) => p.t >= BURN[0] && p.t <= BURN[1]);
      const ok = burn.filter((p) => p.c !== null);
      let run = null; const lows = [];
      const close = () => { if (run && run.end - run.start + STEP >= MIN_LOW) lows.push(run); run = null; };
      for (const p of ok) {
        if (p.c < cfg.tmin) { if (run && p.t - run.end > STEP) close(); if (!run) run = { start: p.t, end: p.t, min: p.c }; run.end = p.t; run.min = Math.min(run.min, p.c); }
        else close();
      }
      close();
      lows.forEach((l) => add(b.id, "lowtemp", `${l.end - l.start + STEP} min below ${cfg.tmin} °C (min ${l.min} °C) from minute ${l.start}`));
      for (let i = 1; i < ok.length; i++) { const g = ok[i].t - ok[i - 1].t; if (g > cfg.maxGap) add(b.id, "gap", `no reading for ${g} min (minute ${ok[i - 1].t} to ${ok[i].t})`); }
      const y = b.out / (b.wet * (1 - b.moisture));
      if (y < YIELD[0] || y > YIELD[1]) add(b.id, "yield", `${b.out} kg biochar from ${Math.round(b.wet * (1 - b.moisture))} kg dry ${b.feedstock} is a yield of ${(y * 100).toFixed(0)}%, outside ${YIELD[0] * 100} to ${YIELD[1] * 100}%`);
      const fp = [b.farm, b.date, b.feedstock, b.wet, b.out, b.temps.join(",")].join("|");
      if (seen[fp]) add(b.id, "duplicate", `same farm, date, feedstock, masses and temperature log as ${seen[fp]}`); else seen[fp] = b.id;
      const mine = DATA.apps.filter((a) => a.batch === b.id), farm = FARMS.find((f) => f.id === b.farm);
      mine.filter((a) => !inside(a.pt, farm.poly)).forEach((a) => add(b.id, "outside", `${a.id} at (${a.pt[0]} m, ${a.pt[1]} m) is outside the ${farm.name} boundary`));
      const applied = mine.reduce((s, a) => s + a.kg, 0);
      if (applied > b.out * 1.02) add(b.id, "twice", `${mine.length} application records total ${applied} kg but the run produced ${b.out} kg (${mine.map((a) => a.id + " on " + a.date).join(", ")})`);
    }
    return flags;
  }
  const tco2 = (a) => { const b = DATA.batches.find((x) => x.id === a.batch); return (a.kg * b.corg * PERSIST * CO2_PER_C) / 1000; };

  function tempSvg(b, cfg, flags) {
    const W = 520, H = 220, L = 38, R = 8, T = 10, Bt = 26, x = (t) => L + (t / RUN) * (W - L - R), y = (c) => T + (1 - c / 800) * (H - T - Bt);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Reactor temperature log for ${b.id}">`;
    s += `<rect x="${x(BURN[0])}" y="${T}" width="${x(BURN[1]) - x(BURN[0])}" height="${H - T - Bt}" fill="#e8eefe"/>`;
    [0, 200, 400, 600, 800].forEach((c) => (s += `<line x1="${L}" x2="${W - R}" y1="${y(c)}" y2="${y(c)}" stroke="#e3e1da"/><text x="${L - 4}" y="${y(c) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${c}</text>`));
    [0, 30, 60, 90, 120, 150, 180].forEach((t) => (s += `<text x="${x(t)}" y="${H - 10}" font-size="10" text-anchor="middle" fill="#5d6170">${t}</text>`));
    b.temps.forEach((c, i) => { if (c === null && i * STEP >= BURN[0] && i * STEP <= BURN[1]) s += `<rect x="${x(i * STEP - STEP / 2)}" y="${T}" width="${x(STEP) - x(0)}" height="${H - T - Bt}" fill="#fdf1d8"/>`; });
    s += `<line x1="${L}" x2="${W - R}" y1="${y(cfg.tmin)}" y2="${y(cfg.tmin)}" stroke="#b3261e" stroke-dasharray="4 3"/>`;
    let seg = []; const segs = [];
    b.temps.forEach((c, i) => { if (c === null) { if (seg.length) segs.push(seg); seg = []; } else seg.push([x(i * STEP), y(c)]); });
    if (seg.length) segs.push(seg);
    segs.forEach((p) => (s += `<polyline fill="none" stroke="#2f5bea" stroke-width="2" points="${p.map((q) => q.join(",")).join(" ")}"/>`));
    b.temps.forEach((c, i) => { const t = i * STEP; if (c !== null && c < cfg.tmin && t >= BURN[0] && t <= BURN[1]) s += `<circle cx="${x(t)}" cy="${y(c)}" r="3" fill="#b3261e"/>`; });
    s += `<text x="${(x(BURN[0]) + x(BURN[1])) / 2}" y="${T + 12}" font-size="10" text-anchor="middle" fill="#2f5bea">pyrolysis window (operator start/stop)</text></svg>`;
    return s + `<div class="small note">°C against minutes since ignition. Dashed line: minimum temperature ${cfg.tmin} °C. Amber bands: missing readings. ${flags.some((f) => f.type === "lowtemp" || f.type === "gap") ? "" : "No temperature or gap flag for this run."}</div>`;
  }
  function mapSvg(b) {
    const farm = FARMS.find((f) => f.id === b.farm), pts = DATA.apps.filter((a) => a.farm === farm.id), all = farm.poly.concat(pts.map((a) => a.pt));
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), x0 = Math.min(...xs) - 25, y0 = Math.min(...ys) - 25, w = Math.max(...xs) - x0 + 25, h = Math.max(...ys) - y0 + 25;
    let s = `<svg viewBox="${x0} ${y0} ${w} ${h}" width="100%" style="max-height:240px" role="img" aria-label="Field boundary and application points, ${esc(farm.name)}"><g transform="translate(0 ${2 * y0 + h}) scale(1 -1)">`;
    s += `<polygon points="${farm.poly.map((p) => p.join(",")).join(" ")}" fill="#e3f4ea" stroke="#1f7a4d" stroke-width="2"/>`;
    pts.forEach((a) => { const mine = a.batch === b.id, out = !inside(a.pt, farm.poly); s += `<circle cx="${a.pt[0]}" cy="${a.pt[1]}" r="${mine ? 8 : 4}" fill="${out ? "#b3261e" : mine ? "#2f5bea" : "#9aa0ad"}" stroke="#fff" stroke-width="1.5"><title>${a.id} · ${a.batch} · ${a.kg} kg · ${a.date}</title></circle>`; });
    return s + `</g></svg><div class="small note">${esc(farm.name)} field boundary (metres from the farm reference corner). Large dots: applications of ${b.id}; red: outside the boundary; grey: other batches.</div>`;
  }

  let sel = null;
  function render() {
    const cfg = { tmin: +document.getElementById("cotr-tmin").value, maxGap: +document.getElementById("cotr-gap").value };
    document.getElementById("cotr-tmin-v").textContent = cfg.tmin; document.getElementById("cotr-gap-v").textContent = cfg.maxGap;
    const flags = check(cfg), flagged = new Set(Object.keys(flags));
    const claimed = DATA.apps.reduce((s, a) => s + tco2(a), 0), kept = DATA.apps.filter((a) => !flagged.has(a.batch)).reduce((s, a) => s + tco2(a), 0);
    const planted = PLANTED.map(([f, k, type]) => ({ id: DATA.batches[f * 8 + k].id, type })), caught = planted.filter((p) => (flags[p.id] || []).some((x) => x.type === p.type));
    const falseFlags = []; Object.entries(flags).forEach(([id, fs]) => fs.forEach((x) => { if (!planted.some((p) => p.id === id && p.type === x.type)) falseFlags.push({ id, ...x }); }));
    document.getElementById("cotr-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Claimed from all records</div><div class="stat">${claimed.toFixed(2)} <small>t CO₂e</small></div><div class="small note">${DATA.apps.length} application records, ${DATA.batches.length} reactor runs</div></div>
      <div class="card"><div class="label">Without flagged batches</div><div class="stat">${kept.toFixed(2)} <small>t CO₂e</small></div><div class="small note">${flagged.size} batches held back, ${(claimed - kept).toFixed(2)} t (${((1 - kept / claimed) * 100).toFixed(1)}%) not credited until reviewed</div></div>
      <div class="card"><div class="label">Planted problems caught</div><div class="stat">${caught.length}<small> of ${planted.length}</small></div><div class="small note">${falseFlags.length} flag${falseFlags.length === 1 ? "" : "s"} on clean records at these settings</div></div></div>`;
    const atStake = (id) => DATA.apps.filter((a) => a.batch === id).reduce((s, a) => s + tco2(a), 0);
    const rows = [...flagged].sort((a, b) => atStake(b) - atStake(a));
    document.getElementById("cotr-list").innerHTML = rows.length ? `<div class="tablewrap"><table><tr><th>Batch</th><th>Farm</th><th>t CO₂e at stake</th><th>Why a verifier should look</th></tr>${rows.map((id) => { const b = DATA.batches.find((x) => x.id === id); return `<tr><td><button class="btn small ghost" data-b="${id}">${id}</button></td><td class="small">${esc(FARMS.find((f) => f.id === b.farm).name)}<br><span class="note">${b.date} · ${b.feedstock}</span></td><td>${atStake(id).toFixed(3)}</td><td class="small">${flags[id].map((x) => `<div><span class="pill ${planted.some((p) => p.id === id && p.type === x.type) ? "bad" : "warn"}">${TYPES[x.type]}</span> ${esc(x.detail)}</div>`).join("")}</td></tr>`; }).join("")}</table></div>` : '<p class="small"><span class="pill good">nothing flagged</span></p>';
    document.querySelectorAll("#cotr-list [data-b]").forEach((el) => (el.onclick = () => { sel = el.dataset.b; document.getElementById("cotr-batch").value = sel; detail(cfg, flags); }));
    document.getElementById("cotr-score").innerHTML = `<div class="tablewrap"><table><tr><th>Planted problem</th><th>Batch</th><th>Found by the checks</th></tr>${planted.map((p) => `<tr><td>${TYPES[p.type]}</td><td class="mono">${p.id}</td><td>${caught.includes(p) ? '<span class="pill good">flagged</span>' : '<span class="pill bad">missed</span>'}</td></tr>`).join("")}${falseFlags.map((x) => `<tr><td>${TYPES[x.type]} <span class="note">(not planted)</span></td><td class="mono">${x.id}</td><td><span class="pill warn">false flag</span></td></tr>`).join("")}</table></div>`;
    document.getElementById("cotr-batch").innerHTML = DATA.batches.map((b) => `<option value="${b.id}">${b.id} · ${esc(FARMS.find((f) => f.id === b.farm).name)} · ${b.date}${flags[b.id] ? " · flagged" : ""}</option>`).join("");
    if (!sel) sel = rows[0] || DATA.batches[0].id;
    document.getElementById("cotr-batch").value = sel;
    detail(cfg, flags);
    document.getElementById("cotr-records").innerHTML = `<div class="tablewrap"><table><tr><th>Batch</th><th>Farm</th><th>Date</th><th>Feedstock</th><th>Wet kg</th><th>Moisture</th><th>Biochar kg</th><th>Organic C</th><th>Applied kg</th></tr>${DATA.batches.map((b) => `<tr><td class="mono">${b.id}</td><td>${b.farm}</td><td>${b.date}</td><td>${b.feedstock}</td><td>${b.wet}</td><td>${(b.moisture * 100).toFixed(0)}%</td><td>${b.out}</td><td>${(b.corg * 100).toFixed(1)}%</td><td>${DATA.apps.filter((a) => a.batch === b.id).reduce((s, a) => s + a.kg, 0)}</td></tr>`).join("")}</table></div>`;
  }
  function detail(cfg, flags) {
    sel = document.getElementById("cotr-batch").value;
    const b = DATA.batches.find((x) => x.id === sel), fl = flags[b.id] || [], mine = DATA.apps.filter((a) => a.batch === b.id), dry = b.wet * (1 - b.moisture);
    document.getElementById("cotr-detail").innerHTML = `<div class="grid2"><div class="card"><div class="label">Reactor run ${b.id}</div>${tempSvg(b, cfg, fl)}</div><div class="card"><div class="label">Application records</div>${mapSvg(b)}</div></div>
      <div class="card" style="margin-top:12px"><div class="small">${b.wet} kg ${b.feedstock} at ${(b.moisture * 100).toFixed(0)}% moisture = ${dry.toFixed(0)} kg dry → ${b.out} kg biochar (yield ${((b.out / dry) * 100).toFixed(1)}%), organic carbon ${(b.corg * 100).toFixed(1)}%.<br>
      Applied: ${mine.map((a) => `${a.id} ${a.kg} kg on ${a.date} = ${tco2(a).toFixed(3)} t CO₂e`).join("; ") || "none"}.</div>
      <div style="margin-top:6px">${fl.length ? fl.map((x) => `<div class="small"><span class="pill bad">${TYPES[x.type]}</span> ${esc(x.detail)}</div>`).join("") : '<span class="pill good">no flags</span>'}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    ["cotr-tmin", "cotr-gap"].forEach((id) => (document.getElementById(id).oninput = render));
    document.getElementById("cotr-batch").onchange = () => { const cfg = { tmin: +document.getElementById("cotr-tmin").value, maxGap: +document.getElementById("cotr-gap").value }; detail(cfg, check(cfg)); };
    render();
  });
})();
