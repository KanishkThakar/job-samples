/* Site round findings test set (demo). Recorded rounds on yard, campus and industrial routes, with findings planted
   on purpose (open gates, spills, blocked exits, vehicles in no-parking zones, fence damage) and decoys (a legally
   parked trailer, rain puddles, glare), split by condition. Each perception and reporting version turns a round into
   reports; a separate scorer matches reports to planted findings and counts findings caught, false alarms per round
   and correct zone attribution per condition. Sites, robots and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  const CONDS = ["day", "night", "rain", "glare"];
  const TYPES = ["open_gate", "spill", "blocked_exit", "vehicle", "fence"];
  const TYPE_LABEL = { open_gate: "Gate open", spill: "Spill logged", blocked_exit: "Blocked exit", vehicle: "Vehicle in no-parking zone", fence: "Fence damage" };
  const KIND_FOR = { open_gate: "gate", spill: "floor", blocked_exit: "exit", vehicle: "noparking", fence: "fence" };
  // Zones are rectangles [x0, y0, x1, y1] in metres on each route's local map. out = outdoors.
  const Z = (name, kind, r, out) => ({ name, kind, r, out });
  const ROUTES = [
    { id: "Y", name: "Yard route", robot: "R-01", path: [[10, 9], [86, 9], [86, 31], [10, 31], [10, 9]], zones: [
      Z("North gate", "gate", [40, 0, 60, 5], 1), Z("Fire lane", "noparking", [8, 5, 90, 13], 1), Z("Yard · row A", "bays", [8, 13, 50, 27], 1),
      Z("Yard · row B", "bays", [50, 13, 90, 27], 1), Z("Service road", "floor", [8, 27, 90, 35], 1), Z("Workshop · exit", "exit", [20, 35, 32, 40], 0),
      Z("Fence · east", "fence", [90, 0, 96, 40], 1)] },
    { id: "C", name: "Campus route", robot: "R-02", path: [[10, 18], [36, 18], [46, 14], [85, 14], [46, 14], [36, 18], [10, 18]], zones: [
      Z("Building B · lobby", "floor", [5, 8, 38, 28], 0), Z("Building B · east exit", "exit", [38, 14, 43, 22], 0), Z("Walkway", "floor", [43, 10, 88, 18], 1),
      Z("Fence · south", "fence", [43, 4, 96, 10], 1), Z("Lot 2 · fire lane", "noparking", [43, 18, 88, 24], 1), Z("Lot 2 · bays", "bays", [43, 24, 88, 40], 1),
      Z("Lot 2 · gate", "gate", [88, 10, 96, 30], 1)] },
    { id: "I", name: "Industrial route", robot: "R-03", path: [[10, 19], [78, 19], [86, 26], [52, 27]], zones: [
      Z("Warehouse · aisle 3", "floor", [8, 8, 45, 15], 0), Z("Warehouse · aisle 4", "floor", [8, 15, 45, 23], 0), Z("Dock exit 2", "exit", [45, 15, 50, 23], 0),
      Z("Loading dock · no-parking", "noparking", [50, 12, 80, 24], 1), Z("Dock apron", "floor", [50, 24, 80, 30], 1), Z("East yard", "floor", [80, 8, 95, 30], 1),
      Z("Fence · north", "fence", [50, 30, 95, 34], 1), Z("East yard gate", "gate", [95, 8, 100, 30], 1)] },
  ];
  const routeOf = (id) => ROUTES.find((r) => r.id === id);
  const inRect = (r, x, y) => x >= r[0] && x < r[2] && y >= r[1] && y < r[3];
  const rectDist = (r, x, y) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - y, 0, y - r[3]));
  function zoneAt(route, x, y) { // the zone that contains the point, else the nearest one
    return route.zones.find((z) => inRect(z.r, x, y)) || route.zones.slice().sort((a, b) => rectDist(a.r, x, y) - rectDist(b.r, x, y))[0];
  }
  // Nearest point on the route polyline: where the robot stood when the object was closest, its distance along the
  // route (for the timestamp) and which side of the robot the object was on (cam 1 left, cam 2 right).
  function nearest(route, x, y) {
    let best = null, along = 0; const P = route.path;
    for (let i = 0; i + 1 < P.length; i++) {
      const [ax, ay] = P[i], [bx, by] = P[i + 1], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (L * L)));
      const px = ax + t * dx, py = ay + t * dy, d = Math.hypot(x - px, y - py);
      if (!best || d < best.d - 1e-9) best = { d, px, py, s: along + t * L, cam: dx * (y - ay) - dy * (x - ax) < 0 ? 1 : 2 };
      along += L;
    }
    return best;
  }

  // ---------- The recorded rounds (gold) ----------
  // 3 routes x 4 conditions x 3 rounds. Each round has 2 to 4 planted findings inside the right kind of zone and within
  // 9 m of the route, plus decoys: on the yard a trailer parked legally in row A next to the fire lane, every round;
  // in rain two puddles outdoors; in glare one bright reflection.
  const START = { day: [600, 900], night: [1290, 1530], rain: [480, 1200], glare: [430, 1050] }; // minutes after midnight
  function buildRounds() {
    const r = rng(20261218); const rounds = []; let fid = 0;
    for (const route of ROUTES) {
      let n = 0;
      for (const cond of CONDS) for (let k = 0; k < 3; k++) {
        n++; const id = `${route.id}-${String(n).padStart(2, "0")}`;
        let start = START[cond][0] + Math.floor(r() * (START[cond][1] - START[cond][0]));
        if (cond === "glare") start = r() < 0.5 ? 430 + Math.floor(r() * 40) : 1030 + Math.floor(r() * 40);
        const findings = [], decoys = [];
        const place = (zones, maxD) => { for (let t = 0; t < 200; t++) { const z = zones[Math.floor(r() * zones.length)]; const x = z.r[0] + 0.5 + r() * (z.r[2] - z.r[0] - 1), y = z.r[1] + 0.5 + r() * (z.r[3] - z.r[1] - 1); const nb = nearest(route, x, y); if (nb.d <= maxD && findings.concat(decoys).every((f) => Math.hypot(f.x - x, f.y - y) > 3)) return { x: +x.toFixed(1), y: +y.toFixed(1) }; } return null; };
        const count = 2 + Math.floor(r() * 3);
        for (let i = 0; i < count; i++) {
          const type = TYPES[Math.floor(r() * TYPES.length)];
          const p = place(route.zones.filter((z) => z.kind === KIND_FOR[type]), 9); if (!p) continue;
          findings.push({ fid: fid++, type, ...p, zone: zoneAt(route, p.x, p.y).name, u: r(), nx: gauss(r), ny: gauss(r) });
        }
        if (route.id === "Y") decoys.push({ fid: fid++, kind: "trailer", looks: "vehicle", x: 30, y: 15.5, u: r(), nx: gauss(r), ny: gauss(r) });
        if (cond === "rain") for (let i = 0; i < 2; i++) { const p = place(route.zones.filter((z) => z.out), 8); if (p) decoys.push({ fid: fid++, kind: "puddle", looks: "spill", ...p, u: r(), nx: gauss(r), ny: gauss(r) }); }
        if (cond === "glare") { const p = place(route.zones, 8); if (p) decoys.push({ fid: fid++, kind: "glare", looks: "spill", ...p, u: r(), nx: gauss(r), ny: gauss(r) }); }
        rounds.push({ id, route: route.id, cond, start, findings, decoys });
      }
    }
    return rounds;
  }

  // ---------- Perception and reporting versions (synthetic) ----------
  // p[cond][type]: chance the detector fires on an object within 6 m; it fades to zero at 12 m.
  // locate "pose": the report carries the robot's own position, and the zone is the zone the robot stood in.
  // locate "project": camera bearing plus radar range put the report at the object, with condition-dependent error.
  // A vehicle is reported only if the zone the report lands in is a no-parking zone.
  const P = (g, s, e, v, f) => ({ open_gate: g, spill: s, blocked_exit: e, vehicle: v, fence: f });
  const VERSIONS = {
    "v1 camera, pose-tagged": { locate: "pose", p: { day: P(0.93, 0.9, 0.92, 0.95, 0.82), night: P(0.7, 0.45, 0.58, 0.78, 0.4), rain: P(0.78, 0.62, 0.74, 0.85, 0.6), glare: P(0.62, 0.5, 0.6, 0.8, 0.55) },
      decoy: { puddle: 0.7, glare: 0.5 }, rainSpillFilter: false, sd: {} },
    "v2 camera + radar, projected": { locate: "project", p: { day: P(0.95, 0.9, 0.95, 0.97, 0.84), night: P(0.92, 0.48, 0.9, 0.95, 0.5), rain: P(0.9, 0.62, 0.88, 0.94, 0.62), glare: P(0.88, 0.52, 0.86, 0.94, 0.6) },
      decoy: { puddle: 0.7, glare: 0.5 }, rainSpillFilter: true, sd: { day: 0.6, night: 0.9, rain: 1.2, glare: 1.0 } },
  };
  const fade = (d) => (d <= 6 ? 1 : Math.max(0, 1 - (d - 6) / 6));
  const hhmm = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
  function runVersion(V, rounds) {
    const reports = [];
    for (const rd of rounds) {
      const route = routeOf(rd.route);
      const objs = rd.findings.map((f) => ({ ...f, looks: f.type, pr: V.p[rd.cond][f.type] }))
        .concat(rd.decoys.map((d) => ({ ...d, pr: d.kind === "trailer" ? V.p[rd.cond].vehicle : d.kind === "puddle" ? V.decoy.puddle : V.decoy.glare })));
      for (const o of objs) {
        const nb = nearest(route, o.x, o.y);
        if (!(o.u < o.pr * fade(nb.d))) continue; // shared draw per object, so versions are compared on the same luck
        let x, y;
        if (V.locate === "pose") { x = nb.px; y = nb.py; } else { const sd = V.sd[rd.cond]; x = o.x + o.nx * sd; y = o.y + o.ny * sd; }
        const zone = zoneAt(route, x, y);
        if (o.looks === "vehicle" && zone.kind !== "noparking") continue;
        if (o.looks === "spill" && V.rainSpillFilter && rd.cond === "rain" && zone.out) continue; // puddle filter
        reports.push({ round: rd.id, type: o.looks, x: +x.toFixed(1), y: +y.toFixed(1), zone: zone.name, time: hhmm(rd.start + nb.s / 0.5 / 60), cam: nb.cam });
      }
    }
    return reports;
  }

  // ---------- Scorer (independent of the versions: it sees only planted findings and reports) ----------
  function score(rounds, reports, radius) {
    const byRound = {}; for (const rp of reports) (byRound[rp.round] = byRound[rp.round] || []).push(rp);
    const agg = {}; for (const c of CONDS.concat("all")) agg[c] = { planted: 0, caught: 0, zoneOk: 0, fa: 0, rounds: 0, exitsMissed: 0 };
    const perRound = {}, faList = [];
    for (const rd of rounds) {
      const reps = byRound[rd.id] || [];
      const pairs = [];
      rd.findings.forEach((f, fi) => reps.forEach((rp, ri) => { if (rp.type !== f.type) return; const d = Math.hypot(rp.x - f.x, rp.y - f.y); if (d <= radius) pairs.push([d, fi, ri]); }));
      pairs.sort((a, b) => a[0] - b[0]);
      const fM = {}, rM = {};
      for (const [d, fi, ri] of pairs) if (fM[fi] === undefined && rM[ri] === undefined) { fM[fi] = ri; rM[ri] = fi; }
      const res = { findings: rd.findings.map((f, fi) => ({ f, rep: fM[fi] === undefined ? null : reps[fM[fi]] })), reports: reps.map((rp, ri) => ({ rp, f: rM[ri] === undefined ? null : rd.findings[rM[ri]] })) };
      perRound[rd.id] = res;
      for (const c of [rd.cond, "all"]) {
        const a = agg[c]; a.rounds++; a.planted += rd.findings.length;
        for (const x of res.findings) { if (x.rep) { a.caught++; if (x.rep.zone === x.f.zone) a.zoneOk++; } else if (x.f.type === "blocked_exit") a.exitsMissed++; }
        for (const x of res.reports) if (!x.f) a.fa++;
      }
      for (const x of res.reports) if (!x.f) faList.push({ ...x.rp, route: rd.route });
    }
    // False alarms that come back at the same spot on at least half of a route's rounds: the reports people learn to ignore.
    const cl = {};
    for (const fa of faList) { const k = `${fa.route}|${fa.type}|${Math.round(fa.x / 5)}|${Math.round(fa.y / 5)}`; (cl[k] = cl[k] || { ...fa, rounds: new Set() }).rounds.add(fa.round); }
    const repeats = Object.values(cl).map((c) => ({ route: c.route, type: c.type, zone: c.zone, x: c.x, y: c.y, n: c.rounds.size, of: rounds.filter((r) => r.route === c.route).length })).filter((c) => c.n * 2 >= c.of).sort((a, b) => b.n - a.n);
    return { agg, perRound, repeats };
  }

  // ---------- Pasted reports ----------
  function parsePasted(text, rounds) {
    const arr = JSON.parse(text); if (!Array.isArray(arr)) throw new Error("Expected a JSON array of reports.");
    const ids = new Set(rounds.map((r) => r.id));
    return arr.map((o, i) => {
      if (!ids.has(o.round)) throw new Error(`Report ${i + 1}: unknown round "${o.round}".`);
      if (!TYPES.includes(o.type)) throw new Error(`Report ${i + 1}: type must be one of ${TYPES.join(", ")}.`);
      if (!isFinite(o.x) || !isFinite(o.y)) throw new Error(`Report ${i + 1}: x and y must be numbers (metres on the route map).`);
      const route = routeOf(o.round[0]); const zone = o.zone || zoneAt(route, +o.x, +o.y).name;
      if (!route.zones.some((z) => z.name === zone)) throw new Error(`Report ${i + 1}: zone "${zone}" is not on the ${route.name.toLowerCase()}.`);
      return { round: o.round, type: o.type, x: +o.x, y: +o.y, zone, time: o.time || "", cam: o.cam || "" };
    });
  }

  // ---------- Rendering ----------
  const ROUNDS = buildRounds();
  const OUT = {}; for (const [n, V] of Object.entries(VERSIONS)) OUT[n] = runVersion(V, ROUNDS);
  const pct = (a, b) => (b ? (100 * a / b).toFixed(0) + "%" : "n/a");
  const $ = (id) => document.getElementById(id);
  let pasted = null;

  function table(scores) {
    const names = Object.keys(scores);
    const head = `<tr><th>Condition</th>${names.map((n) => `<th colspan="3">${esc(n)}</th>`).join("")}</tr><tr><th></th>${names.map(() => "<th>Caught</th><th>False alarms / round</th><th>Right zone</th>").join("")}</tr>`;
    const rows = CONDS.concat("all").map((c) => `<tr${c === "all" ? ' style="font-weight:650"' : ""}><td>${c === "all" ? "All rounds" : c}</td>${names.map((n, i) => {
      const a = scores[n].agg[c], b = scores[names[0]].agg[c];
      const caught = a.caught / a.planted, cb = b.caught / b.planted;
      const mark = i > 0 && Math.abs(caught - cb) > 0.001 ? ` <span class="pill ${caught > cb ? "good" : "bad"}">${caught > cb ? "+" : ""}${(100 * (caught - cb)).toFixed(0)}</span>` : "";
      return `<td class="mono">${a.caught}/${a.planted} (${pct(a.caught, a.planted)})${mark}<div class="bar" style="margin-top:4px"><span style="width:${(100 * caught).toFixed(0)}%"></span></div></td><td class="mono">${(a.fa / a.rounds).toFixed(2)}</td><td class="mono">${pct(a.zoneOk, a.caught)}</td>`;
    }).join("")}</tr>`).join("");
    return `<div class="tablewrap"><table>${head}${rows}</table></div>`;
  }

  function mapSvg(rd, res) {
    const route = routeOf(rd.route), S = 6.4, W = 100 * S, H = 42 * S;
    const fill = { gate: "#e8eefe", noparking: "#fbe7e5", bays: "#f1f0eb", floor: "#eef6f1", exit: "#fdf1d8", fence: "#ece6f3" };
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Map of round ${rd.id}">`;
    for (const z of route.zones) { const [x0, y0, x1, y1] = z.r; s += `<rect x="${x0 * S}" y="${y0 * S}" width="${(x1 - x0) * S}" height="${(y1 - y0) * S}" fill="${fill[z.kind]}" stroke="#d6d3ca"/><text x="${x0 * S + 4}" y="${y0 * S + 12}" font-size="10" fill="#5d6170">${esc(z.name)}</text>`; }
    s += `<polyline points="${route.path.map(([x, y]) => `${x * S},${y * S}`).join(" ")}" fill="none" stroke="#17181c" stroke-width="2" stroke-dasharray="6 4"/>`;
    s += `<circle cx="${route.path[0][0] * S}" cy="${route.path[0][1] * S}" r="6" fill="#17181c"/><text x="${route.path[0][0] * S + 9}" y="${route.path[0][1] * S + 4}" font-size="11" font-weight="700">${route.robot} dock</text>`;
    for (const d of rd.decoys) s += `<g><rect x="${d.x * S - 5}" y="${d.y * S - 5}" width="10" height="10" fill="#c9c6bd"/><title>Decoy: ${d.kind}</title></g>`;
    for (const x of res.reports) if (x.f) s += `<line x1="${x.f.x * S}" y1="${x.f.y * S}" x2="${x.rp.x * S}" y2="${x.rp.y * S}" stroke="#8b93a7" stroke-dasharray="2 2"/>`;
    for (const x of res.findings) s += `<circle cx="${x.f.x * S}" cy="${x.f.y * S}" r="7" fill="${x.rep ? "#1f7a4d" : "#b3261e"}"><title>Planted: ${TYPE_LABEL[x.f.type]} · ${esc(x.f.zone)}</title></circle>`;
    for (const x of res.reports) { const c = !x.f ? "#b3261e" : x.rp.zone === x.f.zone ? "#1f7a4d" : "#8a5a00"; s += `<g><path d="M${x.rp.x * S - 5},${x.rp.y * S - 5}L${x.rp.x * S + 5},${x.rp.y * S + 5}M${x.rp.x * S + 5},${x.rp.y * S - 5}L${x.rp.x * S - 5},${x.rp.y * S + 5}" stroke="${c}" stroke-width="3"/><title>Report: ${TYPE_LABEL[x.rp.type]} · ${esc(x.rp.zone)}</title></g>`; }
    return s + `</svg><div class="row small note" style="gap:14px"><span>● planted finding (green caught, red missed)</span><span>✕ report (green right zone, amber wrong zone, red false alarm)</span><span>■ decoy</span><span>- - - route</span></div>`;
  }

  function roundView(rd, res) {
    const route = routeOf(rd.route);
    const lines = res.reports.map((x) => {
      const v = !x.f ? '<span class="pill bad">false alarm</span>' : x.rp.zone === x.f.zone ? '<span class="pill good">caught, right zone</span>' : `<span class="pill warn">caught, wrong zone</span> <span class="small note">it is in ${esc(x.f.zone)}</span>`;
      return `<div class="case ${!x.f ? "fail" : "pass"}"><b>${TYPE_LABEL[x.rp.type]}</b> · ${esc(x.rp.zone)} · ${esc(x.rp.time)}${x.rp.cam ? ` · cam ${x.rp.cam}` : ""} &nbsp;${v}</div>`;
    }).join("") || '<div class="note">No reports from this round.</div>';
    const missed = res.findings.filter((x) => !x.rep).map((x) => `<div class="case fail"><span class="pill bad">missed</span> ${TYPE_LABEL[x.f.type]} · ${esc(x.f.zone)} <span class="small note">(${nearest(route, x.f.x, x.f.y).d.toFixed(1)} m from the route)</span></div>`).join("");
    return `<div class="label">${esc(route.name)} · ${route.robot} · round ${rd.id} · ${rd.cond} · starts ${hhmm(rd.start)} · ${rd.findings.length} planted, ${rd.decoys.length} decoy${rd.decoys.length === 1 ? "" : "s"}</div>${mapSvg(rd, res)}
      <div class="grid2" style="margin-top:12px"><div><div class="label">What reached the site team</div>${lines}</div><div><div class="label">Planted but not reported</div>${missed || '<div class="note">Nothing missed.</div>'}</div></div>`;
  }

  function render() {
    const radius = +$("zd-rad").value; $("zd-rad-v").textContent = radius;
    const sets = { ...OUT }; if (pasted) sets["Pasted version"] = pasted;
    const scores = {}; for (const n of Object.keys(sets)) scores[n] = score(ROUNDS, sets[n], radius);
    const names = Object.keys(scores);
    const sel = $("zd-ver"); const keep = sel.value; sel.innerHTML = names.map((n) => `<option>${esc(n)}</option>`).join(""); if (names.includes(keep)) sel.value = keep;
    $("zd-table").innerHTML = table(scores);
    const [a, b] = names; const ra = scores[a].perRound, rb = scores[b].perRound;
    const regress = [], fixed = [];
    for (const rd of ROUNDS) ra[rd.id].findings.forEach((x, i) => { const y = rb[rd.id].findings[i]; if (x.rep && !y.rep) regress.push({ rd, f: x.f }); if (!x.rep && y.rep) fixed.push({ rd, f: x.f }); });
    const groups = (list) => { const g = {}; for (const { rd, f } of list) { const k = `${TYPE_LABEL[f.type]}, ${rd.cond}`; g[k] = (g[k] || 0) + 1; } return Object.entries(g).sort((p, q) => q[1] - p[1]).map(([k, n]) => `${n} × ${esc(k)}`).join("; ") || "none"; };
    $("zd-cards").innerHTML = names.map((n) => {
      const s = scores[n];
      const rep = s.repeats.length ? s.repeats.map((c) => `<div class="small" style="margin-top:4px"><span class="pill bad">${c.n}/${c.of} rounds</span> ${TYPE_LABEL[c.type]} · ${esc(c.zone)}</div>`).join("") : '<div class="small note" style="margin-top:4px">No false alarm repeats on half the rounds of a route.</div>';
      return `<div class="card"><div class="label">${esc(n)}</div><div class="stat">${s.agg.all.exitsMissed} <small>blocked exits missed of ${ROUNDS.reduce((t, r) => t + r.findings.filter((f) => f.type === "blocked_exit").length, 0)}</small></div><div class="small" style="margin-top:8px"><b>Same false alarm, same place, round after round</b></div>${rep}</div>`;
    }).join("") + `<div class="card"><div class="label">${esc(b)} against ${esc(a)}</div><div class="small"><b>Newly caught (${fixed.length}):</b> ${groups(fixed)}</div><div class="small" style="margin-top:8px"><b>Caught before, missed now (${regress.length}):</b> ${groups(regress)}</div></div>`;
    $("zd-cards").className = names.length > 2 ? "grid2" : "grid3";
    const rd = ROUNDS.find((r) => r.id === $("zd-round").value);
    $("zd-round-view").innerHTML = roundView(rd, scores[sel.value].perRound[rd.id]);
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("zd-round").innerHTML = ROUTES.map((rt) => `<optgroup label="${esc(rt.name)} · ${rt.robot}">${ROUNDS.filter((r) => r.route === rt.id).map((r) => `<option value="${r.id}">${r.id} · ${r.cond} · ${hhmm(r.start)}</option>`).join("")}</optgroup>`).join("");
    $("zd-round").value = "Y-01";
    ["zd-rad", "zd-ver", "zd-round"].forEach((id) => ($(id).oninput = render));
    $("zd-ver").onchange = render; $("zd-round").onchange = render;
    $("zd-load").onclick = () => { $("zd-paste").value = JSON.stringify(OUT[Object.keys(OUT)[1]].map(({ round, type, x, y, zone }) => ({ round, type, x, y, zone }))).replace(/\},\{/g, "},\n{"); };
    $("zd-score").onclick = () => { try { pasted = parsePasted($("zd-paste").value, ROUNDS); $("zd-err").textContent = `Scored ${pasted.length} pasted reports as "Pasted version".`; render(); } catch (e) { $("zd-err").textContent = e.message; } };
    render();
  });
})();
