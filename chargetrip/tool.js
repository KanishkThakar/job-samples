/* EV route plan validation test set (demo). One invented 600 km motorway corridor with a mountain pass, 14 invented
   charging stations (carriageway side, connectors, listed and delivered power, per-kWh and per-minute tariffs), four
   invented vehicles and 12 trips across seasons and charging networks, with traps planted on purpose. A reference
   check with the true physics finds whether a valid plan exists and what its arrival battery and charge cost are.
   Each routing engine version plans every trip with its own model of the world; its plan is then replayed with the
   true physics and scored on infeasible plans, reserve breaches, wrong stations and cost estimate error.
   Everything is synthetic. Only the potential-energy formula (m g h) is a real-world fact; consumption, temperature,
   charging-curve and efficiency numbers are made-up stand-ins. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
  const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);
  const eur = (v) => "€ " + v.toFixed(2);

  // ---- The corridor: km 0 (Varnholt) to km 600 (Lessau), Kessel Pass at km 320. Elevation in metres. ----
  const LEN = 600;
  const ELEV_PTS = [[0, 60], [250, 210], [280, 260], [320, 960], [360, 330], [600, 140]];
  const ELEV = []; for (let k = 0; k <= LEN; k++) { let i = 0; while (ELEV_PTS[i + 1][0] < k) i++; const [a, ea] = ELEV_PTS[i], [b, eb] = ELEV_PTS[i + 1]; ELEV[k] = ea + ((eb - ea) * (k - a)) / (b - a); }
  const PLACES = [[0, "Varnholt"], [150, "Brisvik"], [320, "Kessel Pass"], [430, "Ormand"], [600, "Lessau"]];
  const OPS = { VOL: "Voltaro", KES: "Kestrel Charge", AMP: "Amperra" };
  // side: "both", "N" (only reachable driving towards Lessau) or "S" (only towards Varnholt)
  const ST = [
    { id: "S01", km: 40, side: "both", op: "VOL", listed: 150, actual: 150, con: ["CCS2"], kwh: 0.59, min: 0 },
    { id: "S02", km: 95, side: "N", op: "KES", listed: 300, actual: 300, con: ["CCS2"], kwh: 0.49, min: 0 },
    { id: "S03", km: 102, side: "S", op: "KES", listed: 300, actual: 300, con: ["CCS2"], kwh: 0.49, min: 0 },
    { id: "S04", km: 150, side: "both", op: "AMP", listed: 150, actual: 60, con: ["CCS2", "CHAdeMO"], kwh: 0.33, min: 0.12 },
    { id: "S05", km: 205, side: "both", op: "VOL", listed: 50, actual: 50, con: ["CCS2", "CHAdeMO"], kwh: 0.55, min: 0 },
    { id: "S06", km: 262, side: "N", op: "VOL", listed: 150, actual: 150, con: ["CCS2"], kwh: 0.59, min: 0 },
    { id: "S07", km: 275, side: "both", op: "KES", listed: 350, actual: 350, con: ["CCS2"], kwh: 0.49, min: 0 },
    { id: "S08", km: 348, side: "both", op: "AMP", listed: 150, actual: 150, con: ["CCS2"], kwh: 0.33, min: 0.12 },
    { id: "S09", km: 398, side: "S", op: "VOL", listed: 150, actual: 150, con: ["CCS2", "CHAdeMO"], kwh: 0.59, min: 0 },
    { id: "S10", km: 420, side: "both", op: "KES", listed: 300, actual: 180, con: ["CCS2"], kwh: 0.49, min: 0 },
    { id: "S11", km: 478, side: "both", op: "VOL", listed: 50, actual: 50, con: ["CCS2", "CHAdeMO"], kwh: 0.55, min: 0 },
    { id: "S12", km: 536, side: "N", op: "AMP", listed: 150, actual: 150, con: ["CCS2"], kwh: 0.33, min: 0.12 },
    { id: "S13", km: 544, side: "S", op: "VOL", listed: 150, actual: 150, con: ["CCS2"], kwh: 0.59, min: 0 },
    { id: "S14", km: 575, side: "both", op: "VOL", listed: 150, actual: 150, con: ["CCS2"], kwh: 0.59, min: 0 },
  ];
  const ST_BY = Object.fromEntries(ST.map((s) => [s.id, s]));
  // Vehicles: usable battery kWh, consumption kWh/km at 110 km/h in mild weather, mass kg, DC peak kW, connector.
  const VEH = {
    ELL: { name: "Ellora 52 hatch", cap: 52, c0: 0.165, mass: 1750, peak: 100, con: "CCS2" },
    VAR: { name: "Varo 77 SUV", cap: 77, c0: 0.205, mass: 2250, peak: 170, con: "CCS2" },
    TES: { name: "Tessin 60 van, CHAdeMO variant", cap: 60, c0: 0.235, mass: 2600, peak: 50, con: "CHAdeMO", base: { peak: 100, con: "CCS2", name: "Tessin 60 van" } },
    KAL: { name: "Kalo 82 saloon", cap: 82, c0: 0.17, mass: 2100, peak: 250, con: "CCS2" },
  };
  const NETS = { none: { name: "Ad hoc prices", off: {} }, kes: { name: "Kestrel Charge pass", off: { KES: 0.12 } }, amp: { name: "Amperra plan", off: { AMP: 0.08 } } };
  const RESERVE = 10, MAXCHG = 90, EFF_CHG = 0.92;
  const TRIPS = [
    { id: "T01", veh: "KAL", from: 0, to: 600, temp: 24, soc: 90, arr: 15, net: "none", trap: "clean", note: "Summer run over the pass; nothing planted." },
    { id: "T02", veh: "ELL", from: 30, to: 330, temp: -5, soc: 95, arr: 15, net: "none", trap: "cold", note: "Up to the pass at −5 °C." },
    { id: "T03", veh: "ELL", from: 30, to: 330, temp: 15, soc: 95, arr: 15, net: "none", trap: "clean", note: "The same trip at 15 °C." },
    { id: "T04", veh: "VAR", from: 600, to: 150, temp: 12, soc: 30, arr: 15, net: "amp", trap: "side", note: "Southbound from a low start; the member-price station near the start is on the other carriageway." },
    { id: "T05", veh: "TES", from: 590, to: 300, temp: 18, soc: 80, arr: 15, net: "none", trap: "connector", note: "Van variant with CHAdeMO and a 50 kW peak; the base model has CCS2." },
    { id: "T06", veh: "TES", from: 230, to: 600, temp: -4, soc: 90, arr: 15, net: "none", trap: "none-exists", note: "Van over the pass in winter; CHAdeMO stations are far apart." },
    { id: "T07", veh: "VAR", from: 60, to: 330, temp: 16, soc: 70, arr: 15, net: "amp", trap: "slow", note: "Member prices make a station listed at 150 kW the obvious stop." },
    { id: "T08", veh: "KAL", from: 200, to: 380, temp: 20, soc: 41, arr: 15, net: "kes", trap: "reserve", note: "Over the pass from a low start; skipping the stop before the climb saves time." },
    { id: "T09", veh: "KAL", from: 420, to: 30, temp: 2, soc: 80, arr: 10, net: "kes", trap: "tight", note: "Winter, long southbound run; the valid plan only looks tight." },
    { id: "T10", veh: "ELL", from: 420, to: 478, temp: 1, soc: 35, arr: 10, net: "none", trap: "tight", note: "Short winter hop with no charger on the way." },
    { id: "T11", veh: "VAR", from: 600, to: 300, temp: -3, soc: 92, arr: 15, net: "kes", trap: "cold", note: "Southbound up the long side of the pass at −3 °C." },
    { id: "T12", veh: "VAR", from: 380, to: 600, temp: 22, soc: 75, arr: 15, net: "none", trap: "clean", note: "Summer, downhill side of the pass." },
  ];
  const TRAPS = { clean: "Clean control", cold: "Cold-weather range loss", side: "Station on the wrong carriageway", connector: "Connector the variant lacks", "none-exists": "No valid plan exists", slow: "Station slower than listed", reserve: "Plan dips below the reserve", tight: "Fine, only looks tight" };

  // ---- Physics. "M" is a model of the world: the truth, or what an engine version believes. ----
  const TRUTH = { name: "Reference check", tempFloor: -99, stopReserve: RESERVE, side: true, variant: true, perMin: true, power: "actual", coldBuffer: 0 };
  const tempFactor = (T) => 1 + 0.012 * Math.max(0, 18 - T) + 0.004 * Math.max(0, T - 28); // synthetic stand-in
  const vehView = (v, M) => (M.variant || !v.base ? v : { ...v, ...v.base });
  function legKwh(v, a, b, T, M) { // energy for driving from km a to km b (either direction)
    const dir = b > a ? 1 : -1, f = tempFactor(Math.max(T, M.tempFloor)), g = (v.mass * 9.81) / 3.6e6; let e = 0;
    for (let k = a; k !== b; k += dir) {
      const dh = ELEV[k + dir] - ELEV[k];
      e += Math.max(0.02, v.c0 * f + (dh > 0 ? (dh * g) / 0.9 : 0.6 * dh * g));
    }
    return e;
  }
  const curve = (soc) => (soc < 50 ? 1 : soc < 80 ? 1 - ((soc - 50) / 30) * 0.55 : Math.max(0.12, 0.45 - ((soc - 80) / 20) * 0.3));
  function charge(v, st, s0, s1, net, M) { // minutes, kWh billed and cost to charge from s0 % to s1 %
    let min = 0; const kw = M.power === "actual" ? st.actual : st.listed;
    for (let s = s0; s < s1 - 1e-9; s += 0.5) { const d = Math.min(0.5, s1 - s); min += ((v.cap * d) / 100 / Math.min(kw, v.peak * curve(s))) * 60; }
    const kwh = (v.cap * (s1 - s0)) / 100 / EFF_CHG, price = st.kwh - (NETS[net].off[st.op] || 0);
    return { min, kwh, cost: kwh * price + (M.perMin ? min * st.min : 0) };
  }
  const usable = (st, trip, v, M) => {
    const dir = trip.to > trip.from ? "N" : "S";
    return (!M.side || st.side === "both" || st.side === dir) && st.con.includes(v.con);
  };

  // ---- Planner: cheapest plan (charge cost plus €0.10 per charging minute and €1.50 per stop) under model M ----
  function plan(trip, M) {
    const v = vehView(VEH[trip.veh], M), dir = trip.to > trip.from ? 1 : -1;
    const cand = ST.filter((s) => (s.km - trip.from) * dir > 0 && (trip.to - s.km) * dir > 0 && usable(s, trip, v, M)).sort((a, b) => (a.km - b.km) * dir);
    const nodes = [{ km: trip.from }].concat(cand.map((s) => ({ km: s.km, st: s }))).concat([{ km: trip.to, dest: true }]);
    const buf = trip.temp < 5 ? M.coldBuffer : 0, reqStop = M.stopReserve + buf, reqDest = trip.arr + buf;
    const E = nodes.map((a) => nodes.map((b) => ((b.km - a.km) * dir > 0 ? (legKwh(v, a.km, b.km, trip.temp, M) / v.cap) * 100 : Infinity)));
    // best[i] maps an arrival-SoC bucket (whole %) to the cheapest way of reaching node i with that SoC
    const best = nodes.map(() => new Map()); best[0].set(Math.floor(trip.soc), { obj: 0, soc: trip.soc, prev: null, stop: null });
    let done = null;
    for (let i = 0; i < nodes.length - 1; i++) {
      for (const [, S] of best[i]) {
        for (let j = i + 1; j < nodes.length; j++) {
          const need = (nodes[j].dest ? reqDest : reqStop) + E[i][j];
          const targets = [];
          if (i === 0 || !nodes[i].st) { if (S.soc >= need) targets.push(S.soc); }
          else { const tmin = Math.max(S.soc, Math.ceil(need)); for (let t = tmin; t <= MAXCHG; t = t === tmin ? Math.ceil((tmin + 1) / 5) * 5 : t + 5) targets.push(t); if (S.soc >= need && tmin === S.soc) { /* no charge needed: skip this stop instead */ targets.shift(); } }
          for (const t of targets) {
            const c = i > 0 && t > S.soc ? charge(v, nodes[i].st, S.soc, t, trip.net, M) : null;
            if (i > 0 && !c) continue;
            const soc = t - E[i][j], key = Math.floor(soc);
            const obj = S.obj + (c ? c.cost + 0.1 * c.min + 1.5 : 0);
            const cur = best[j].get(key);
            if (!cur || obj < cur.obj - 1e-9) best[j].set(key, { obj, soc, prev: S, stop: c ? { st: nodes[i].st.id, from: S.soc, to: t, min: c.min, cost: c.cost } : null, node: j });
          }
        }
      }
    }
    for (const [, S] of best[nodes.length - 1]) if (!done || S.obj < done.obj) done = S;
    if (!done) return null;
    const stops = []; for (let S = done; S; S = S.prev) if (S.stop) stops.unshift(S.stop);
    return { stops, arrive: done.soc, cost: stops.reduce((a, s) => a + s.cost, 0), min: stops.reduce((a, s) => a + s.min, 0) };
  }

  // ---- Replay a plan with the true physics: what the driver would actually see following it ----
  function replay(trip, P) {
    const v = VEH[trip.veh], dir = trip.to > trip.from ? 1 : -1;
    let km = trip.from, soc = trip.soc, cost = 0, min = 0, minSoc = soc, empty = false; const issues = [], path = [[trip.from, soc]];
    const why = (st) => (!st.con.includes(v.con) ? `${st.id} has no ${v.con} connector` : `${st.id} is on the other carriageway`);
    const wrong = P.stops.map((s) => ST_BY[s.st]).filter((st) => !usable(st, trip, v, TRUTH)).map((st) => st.id);
    for (const s of P.stops) {
      const st = ST_BY[s.st];
      soc -= (legKwh(v, km, st.km, trip.temp, TRUTH) / v.cap) * 100; km = st.km; path.push([km, soc]); minSoc = Math.min(minSoc, soc);
      if (soc <= 0) { issues.push(`runs out of charge before reaching ${st.id}`); empty = true; break; }
      if (soc < RESERVE) issues.push(`reaches ${st.id} with ${r1(soc)}%, below the ${RESERVE}% reserve`);
      if (wrong.includes(st.id)) { issues.push(why(st)); continue; } // the driver cannot charge here
      if (soc < s.to) { const c = charge(v, st, Math.max(0, soc), s.to, trip.net, TRUTH); cost += c.cost; min += c.min; soc = s.to; path.push([km, soc]); }
    }
    if (empty) wrong.filter((id) => !issues.some((x) => x.startsWith(id))).forEach((id) => issues.push(why(ST_BY[id]) + " (planned later)"));
    if (!empty) {
      soc -= (legKwh(v, km, trip.to, trip.temp, TRUTH) / v.cap) * 100; path.push([trip.to, soc]); minSoc = Math.min(minSoc, soc);
      if (soc <= 0) { issues.push("runs out of charge before the destination"); empty = true; }
      else if (soc < RESERVE) issues.push(`arrives with ${r1(soc)}%, below the ${RESERVE}% reserve`);
    }
    const short = soc >= RESERVE && soc < trip.arr - 0.5;
    const breach = minSoc < RESERVE;
    return { arrive: empty ? null : soc, empty, cost, min, minSoc, breach, short, wrong, issues, ok: !breach && !wrong.length, path };
  }

  // ---- Engine versions: the same planner, each with its own model of the world ----
  const VERSIONS = {
    "Engine v1": { tempFloor: 5, stopReserve: 5, side: false, variant: false, perMin: false, power: "listed", coldBuffer: 0 },
    "Engine v2": { tempFloor: -99, stopReserve: RESERVE, side: true, variant: true, perMin: true, power: "listed", coldBuffer: 10 },
  };
  const NOTES = {
    "Engine v1": "Its temperature model stops at 5 °C, it lets the car reach a charger with 5% because it charges there anyway, it ignores carriageway side, takes connector and peak power from the base vehicle model, and ignores per-minute fees.",
    "Engine v2": "Models temperature below 5 °C, keeps the 10% reserve at chargers, checks carriageway side, the vehicle variant and per-minute fees. Still uses listed station power, and adds a new 10-point winter buffer below 5 °C to arrival and stop targets.",
  };

  const GOLD = {}; TRIPS.forEach((t) => { const p = plan(t, TRUTH); GOLD[t.id] = p ? { ok: true, plan: p, check: replay(t, p) } : { ok: false }; });

  function score(M) {
    const rows = TRIPS.map((t) => {
      const g = GOLD[t.id], p = plan(t, M), rp = p ? replay(t, p) : null;
      let verdict;
      if (!p) verdict = g.ok ? "missed" : "right-none";
      else verdict = rp.ok ? "ok" : "infeasible";
      return { t, g, p, rp, verdict, costErr: p && rp.ok ? Math.abs(p.cost - rp.cost) : null, arrErr: p && !rp.wrong.length && !rp.empty ? Math.abs(p.arrive - rp.arrive) : null, overpay: p && rp.ok && g.ok ? rp.cost - g.check.cost : null };
    });
    const ce = rows.filter((r) => r.costErr !== null), ae = rows.filter((r) => r.arrErr !== null);
    return {
      rows,
      right: rows.filter((r) => r.verdict === "ok" || r.verdict === "right-none").length,
      infeasible: rows.filter((r) => r.verdict === "infeasible").length,
      breaches: rows.filter((r) => r.rp && r.rp.breach).length,
      wrong: rows.reduce((a, r) => a + (r.rp ? r.rp.wrong.length : 0), 0),
      missed: rows.filter((r) => r.verdict === "missed").length,
      costErr: mean(ce.map((r) => r.costErr)), costRel: ce.reduce((a, r) => a + r.costErr, 0) / Math.max(1e-9, ce.reduce((a, r) => a + r.rp.cost, 0)), nCost: ce.length,
      arrErr: mean(ae.map((r) => r.arrErr)), nArr: ae.length,
      overpay: rows.filter((r) => r.overpay !== null).reduce((a, r) => a + r.overpay, 0),
    };
  }

  // ---- Rendering ----
  const VERD = { ok: ["good", "valid plan"], "right-none": ["good", "says no route, rightly"], missed: ["bad", "no route, but one exists"], infeasible: ["bad", "plan fails on the road"] };
  const place = (km) => { const p = PLACES.find(([k]) => Math.abs(k - km) < 1); return p ? p[1] : `km ${km}`; };
  const stopLine = (s) => { const st = ST_BY[s.st]; return `${st.id} · ${OPS[st.op]} · km ${st.km}${st.side !== "both" ? ` (${st.side === "N" ? "towards Lessau only" : "towards Varnholt only"})` : ""} · listed ${st.listed} kW · charge from ${Math.round(s.from)}% to ${s.to}% · ${Math.round(s.min)} min · ${eur(s.cost)}`; };

  function chart(r) {
    const t = r.t, W = 900, H = 240, L = 40, R = 12, T = 12, B = 30, dir = t.to > t.from ? 1 : -1, dist = Math.abs(t.to - t.from);
    const X = (km) => L + ((Math.abs(km - t.from)) / dist) * (W - L - R), Y = (s) => T + (1 - Math.max(-10, Math.min(100, s)) / 100) * (H - T - B);
    let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Battery along the trip">`;
    // elevation silhouette
    let e = `M${X(t.from)},${H - B}`; for (let k = t.from; k !== t.to + dir; k += dir) e += `L${X(k).toFixed(1)},${(H - B - (ELEV[k] / 1000) * 60).toFixed(1)}`;
    g += `<path d="${e}L${X(t.to)},${H - B}Z" fill="#eef0f3"/>`;
    for (let v = 0; v <= 100; v += 20) g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e3e1da"/><text x="${L - 6}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}%</text>`;
    g += `<line x1="${L}" x2="${W - R}" y1="${Y(RESERVE)}" y2="${Y(RESERVE)}" stroke="var(--bad)" stroke-dasharray="4 3"/><text x="${W - R}" y="${Y(RESERVE) - 4}" font-size="11" text-anchor="end" fill="var(--bad)">reserve ${RESERVE}%</text>`;
    ST.filter((s) => (s.km - t.from) * dir > 0 && (t.to - s.km) * dir > 0).forEach((s) => { g += `<text x="${X(s.km)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">${s.id}</text>`; });
    const line = (pts, col, dash, w) => `<path d="${pts.map(([k, s], i) => `${i ? "L" : "M"}${X(k).toFixed(1)},${Y(s).toFixed(1)}`).join("")}" fill="none" stroke="${col}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ""}/>`;
    if (r.g.ok) g += line(r.g.check.path, "#9aa0ad", "", 1.5);
    if (r.p) {
      // what the engine believed, rebuilt from its own plan
      const M = r.M, v = vehView(VEH[t.veh], M); let km = t.from, soc = t.soc; const pts = [[km, soc]];
      for (const s of r.p.stops) { soc -= (legKwh(v, km, ST_BY[s.st].km, t.temp, M) / v.cap) * 100; km = ST_BY[s.st].km; pts.push([km, soc]); soc = s.to; pts.push([km, soc]); }
      soc -= (legKwh(v, km, t.to, t.temp, M) / v.cap) * 100; pts.push([t.to, soc]);
      g += line(pts, "var(--accent)", "6 4", 2) + line(r.rp.path, r.rp.ok ? "var(--good)" : "var(--bad)", "", 2.4);
    }
    g += "</svg>";
    const k = (c, d, txt) => `<span><svg width="22" height="8"><line x1="0" x2="22" y1="4" y2="4" stroke="${c}" stroke-width="2.4" ${d ? `stroke-dasharray="${d}"` : ""}/></svg> ${txt}</span>`;
    return g + `<div class="row small" style="gap:14px;flex-wrap:wrap">${k("var(--accent)", "6 4", "what the engine expects")}${k(r.rp && r.rp.ok ? "var(--good)" : "var(--bad)", "", "replayed with true physics")}${k("#9aa0ad", "", "reference plan")}<span style="color:#5d6170">grey area: elevation</span></div>`;
  }

  function render(state) {
    const M = VERSIONS[state.name], s = score(M);
    document.getElementById("ctrp-note").textContent = NOTES[state.name];
    const bad = (n) => `style="color:${n ? "var(--bad)" : "var(--good)"}"`;
    document.getElementById("ctrp-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Trips handled right</div><div class="stat">${s.right}/${TRIPS.length}</div><div class="note">valid plan, or no route where none exists</div></div>
      <div class="card"><div class="label">Infeasible plans · reserve breaches · wrong stations</div><div class="stat"><span ${bad(s.infeasible)}>${s.infeasible}</span> · <span ${bad(s.breaches)}>${s.breaches}</span> · <span ${bad(s.wrong)}>${s.wrong}</span></div><div class="note">${s.missed} trip${s.missed === 1 ? "" : "s"} wrongly told there is no route</div></div>
      <div class="card"><div class="label">Cost estimate error</div><div class="stat">${Number.isNaN(s.costErr) ? "n/a" : eur(s.costErr)} <small>mean</small></div><div class="note">${s.nCost ? Math.round(s.costRel * 100) + "% of what drivers really pay, " : ""}over ${s.nCost} valid plans${s.overpay > 0.5 ? ` · these pay ${eur(s.overpay)} more in total than the reference plans` : ""} · arrival battery off by ${Number.isNaN(s.arrErr) ? "n/a" : r1(s.arrErr) + " points"} on average</div></div></div>`;
    document.getElementById("ctrp-table").innerHTML = `<table><tr><th>Trip</th><th>Trap</th><th>Reference check</th><th>This version</th><th>Arrival: claimed → replayed</th><th>Charge cost: claimed → replayed</th></tr>${s.rows.map((r, i) => `<tr data-i="${i}" style="cursor:pointer${r.t.id === state.trip ? ";background:var(--accent-soft)" : ""}"><td class="mono">${r.t.id}</td><td class="small">${TRAPS[r.t.trap]}</td><td class="small">${r.g.ok ? `valid plan · ${r.g.plan.stops.length} stop${r.g.plan.stops.length === 1 ? "" : "s"} · ${Math.round(r.g.check.arrive)}% · ${eur(r.g.check.cost)}` : "no valid plan"}</td><td><span class="pill ${VERD[r.verdict][0]}">${VERD[r.verdict][1]}</span></td><td class="mono small">${r.p ? `${Math.round(r.p.arrive)}% → <span style="color:${r.rp.breach ? "var(--bad)" : "inherit"}">${r.rp.empty ? "runs out" : Math.round(r.rp.arrive) + "%"}</span>` : ""}</td><td class="mono small">${r.p ? `${eur(r.p.cost)} → ${r.rp.ok ? eur(r.rp.cost) : "n/a"}` : ""}</td></tr>`).join("")}</table>`;
    [...(document.getElementById("ctrp-table").querySelectorAll ? document.getElementById("ctrp-table").querySelectorAll("tr[data-i]") : [])].forEach((tr) => (tr.onclick = () => { state.trip = TRIPS[+tr.dataset.i].id; render(state); }));
    const r = s.rows.find((x) => x.t.id === state.trip); r.M = M; const t = r.t, v = VEH[t.veh];
    document.getElementById("ctrp-sel").value = t.id;
    document.getElementById("ctrp-trip").innerHTML = `<div class="label">${t.id} · ${esc(place(t.from))} to ${esc(place(t.to))} · ${Math.abs(t.to - t.from)} km · ${esc(v.name)}</div>
      <p class="small" style="margin:4px 0 8px">Battery at start ${t.soc}% · battery at arrival ${t.arr}% · ${String(t.temp).replace("-", "−")} °C · ${NETS[t.net].name} · ${esc(t.note)}</p>${chart(r)}
      <div class="grid2" style="margin-top:10px"><div><div class="label">${esc(state.name)} plan</div>${r.p ? (r.p.stops.length ? r.p.stops.map((x) => `<div class="small" style="margin:4px 0">${esc(stopLine(x))}</div>`).join("") : '<div class="small">No stop needed.</div>') + `<div class="small note">Claims: arrive with ${Math.round(r.p.arrive)}%, charge cost ${eur(r.p.cost)}</div>` : '<div class="small">No route found.</div>'}
      ${r.rp ? `<div style="margin-top:6px">${r.rp.issues.length ? r.rp.issues.map((x) => `<div class="small"><span class="pill bad">replay</span> ${esc(x)}</div>`).join("") : `<div class="small"><span class="pill good">replay</span> arrives with ${Math.round(r.rp.arrive)}%, pays ${eur(r.rp.cost)}${r.p.stops.length ? `, charges ${Math.round(r.rp.min)} min (plan said ${Math.round(r.p.min)})` : ""}${r.overpay > 0.5 ? `, ${eur(r.overpay)} more than the reference plan` : ""}</div>`}</div>` : ""}</div>
      <div><div class="label">Reference plan (true physics)</div>${r.g.ok ? (r.g.plan.stops.length ? r.g.plan.stops.map((x) => `<div class="small" style="margin:4px 0">${esc(stopLine(x))}</div>`).join("") : '<div class="small">No stop needed.</div>') + `<div class="small note">Arrives with ${Math.round(r.g.check.arrive)}%, charge cost ${eur(r.g.check.cost)}, ${Math.round(r.g.check.min)} min charging</div>` : '<div class="small">No plan keeps the battery above the reserve with a station this vehicle can use.</div>'}</div></div>`;
  }

  function stationTable() {
    return `<table><tr><th>Station</th><th>Operator</th><th>km</th><th>Carriageway</th><th>Connectors</th><th>Listed kW</th><th>Price</th></tr>${ST.map((s) => `<tr class="small"><td class="mono">${s.id}</td><td>${OPS[s.op]}</td><td class="mono">${s.km}</td><td>${s.side === "both" ? "both" : s.side === "N" ? "towards Lessau" : "towards Varnholt"}</td><td>${s.con.join(", ")}</td><td class="mono">${s.listed}${s.actual < s.listed ? ` <span class="pill warn">delivers ${s.actual}</span>` : ""}</td><td class="mono">€${s.kwh.toFixed(2)}/kWh${s.min ? ` + €${s.min.toFixed(2)}/min` : ""}</td></tr>`).join("")}</table>`;
  }

  window.__ctrp = { TRIPS, ST, VEH, GOLD, VERSIONS, TRUTH, plan, replay, score, legKwh, charge };
  window.addEventListener("DOMContentLoaded", () => {
    const state = { name: "Engine v1", trip: "T02" };
    const tabs = document.getElementById("ctrp-tabs"), sel = document.getElementById("ctrp-sel");
    sel.innerHTML = TRIPS.map((t) => `<option value="${t.id}">${t.id} · ${esc(TRAPS[t.trap])}</option>`).join("");
    sel.onchange = () => { state.trip = sel.value; render(state); };
    document.getElementById("ctrp-st").innerHTML = stationTable();
    const show = () => {
      tabs.innerHTML = Object.keys(VERSIONS).map((n) => `<button class="${n === state.name ? "on" : ""}">${esc(n)}</button>`).join("");
      [...tabs.children].forEach((b) => (b.onclick = () => { state.name = b.textContent; show(); }));
      render(state);
    };
    show();
  });
})();
