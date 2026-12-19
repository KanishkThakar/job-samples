/* Charging load management scenario test set (demo). Eight synthetic site days (a logistics depot, an underground
   garage, a fast-charging station) with problems planted on purpose. Each scenario carries hand-marked limits and the
   energy each vehicle needs by departure. A minute-by-minute simulator runs three invented control versions and a
   perfect-information reference against them and scores limit violations, vehicles left short and energy cost.
   Every site, vehicle, load, tariff and figure is invented. Electrical and tariff rules are simplified placeholders.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const KV = 0.23;               // kV per phase (230 V), simplified
  const MIN_A = 6;               // minimum AC charging current, simplified
  const hm = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  const clock = (start, t) => { const m = (start + t) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };

  // ---------- Sites ----------
  const SITES = {
    depot: { name: "Logistics depot (night)", start: hm("18:00"), len: 720, limit: 400, base: [62, 56, 50], night: 0.7, pv: 0,
      tariff: (c) => (c >= hm("18:00") && c < hm("22:00") ? 0.31 : 0.19) },
    garage: { name: "Underground garage (day)", start: hm("07:00"), len: 720, limit: 125, base: [36, 32, 30], night: 1, pv: 0, meter: "building",
      tariff: (c) => c < hm("09:00") || c >= hm("17:00") ? 0.33 : c >= hm("11:00") && c < hm("14:00") ? 0.21 : 0.27 },
    fast: { name: "Fast-charging station (day)", start: hm("09:00"), len: 480, limit: 315, base: [36, 34, 33], night: 1, pv: 120,
      tariff: (c) => c >= hm("11:00") && c < hm("15:00") ? 0.22 : 0.29 },
  };

  // Vehicle: id, kind, phases, maxA per phase, minA, arrive, depart, need (hand-marked kWh by departure),
  // full (kWh until the battery stops accepting), rep (need derived from the reported state of charge), plan (route energy from the depot schedule)
  const truck = (id, arr, dep, need, extra) => Object.assign({ id, kind: "truck", ph: [0, 1, 2], maxA: 217, minA: 10, ramp: 40, arr, dep, need, full: need + 60, rep: need + 5, plan: need }, extra || {});
  const van = (id, arr, dep, need, extra) => Object.assign({ id, kind: "van", ph: [0, 1, 2], maxA: 32, minA: MIN_A, ramp: 40, arr, dep, need, full: need + 15, rep: need + 3, plan: need }, extra || {});
  const car = (id, ph, maxA, arr, dep, need, extra) => Object.assign({ id, kind: "car", ph, maxA, minA: MIN_A, ramp: 40, arr, dep, need, full: need + 12, rep: need + 2, plan: null }, extra || {});
  const dc = (id, arr, dep, need, extra) => Object.assign({ id, kind: "car", ph: [0, 1, 2], maxA: 217, minA: 10, ramp: 40, arr, dep, need, full: need + 20, rep: need + 2, plan: null }, extra || {});

  const depotFleet = (o) => [
    truck("T1", "19:00", "03:30", 300), truck("T2", "19:40", "04:15", 290), truck("T3", "20:30", "04:45", 330),
    truck("T4", "21:15", "05:15", 300), truck("T5", "22:10", "05:30", 270),
    van("V1", "18:20", "06:00", 62), van("V2", "18:50", "06:00", 58), van("V3", "19:30", "06:00", 66),
  ].map((v) => Object.assign(v, (o || {})[v.id] || {}));
  const garageCars = (o) => [
    car("G1", [0, 1, 2], 16, "07:20", "17:10", 34), car("G2", [0], 32, "07:35", "16:40", 30), car("G3", [0, 1, 2], 16, "07:50", "18:30", 46),
    car("G4", [0, 1, 2], 32, "08:00", "17:45", 44), car("G5", [0], 32, "08:10", "17:00", 32), car("G6", [0, 1, 2], 16, "08:25", "18:10", 36),
    car("G7", [0], 16, "08:40", "18:45", 22), car("G8", [0, 1, 2], 16, "08:55", "16:50", 38), car("G9", [0], 32, "09:15", "18:20", 34),
    car("G10", [0, 1, 2], 16, "09:30", "18:00", 30), car("G11", [0, 1, 2], 32, "10:10", "15:40", 34), car("G12", [0, 1, 2], 16, "11:00", "18:40", 24),
  ].map((v) => Object.assign(v, (o || {})[v.id] || {}));
  // the same garage with every car on three phases; k scales each car's marked need
  const allThree = (k) => garageCars().map((v) => { if (v.ph.length === 1) Object.assign(v, { ph: [0, 1, 2], maxA: 16 }); const need = Math.round(v.need * k); return Object.assign(v, { need, full: need + 12, rep: need + 2 }); });

  const SCENARIOS = [
    { id: "S1", site: "depot", title: "Depot night, nothing planted", trap: "control", what: "Five trucks and three vans, a cheaper tariff from 22:00. The control night: nothing is planted, so a failure here is the controller's own.",
      vehicles: depotFleet() },
    { id: "S2", site: "depot", title: "Late meter values during a cold-store compressor run", trap: "late meter", what: "From 23:30 to 02:30 grid meter values arrive 4 minutes old. A cold-store compressor adds 95 A per phase from 00:40 to 01:20 and from 01:50 to 02:20.",
      vehicles: depotFleet(), meterLate: { from: "23:30", to: "02:30", age: 4 }, steps: [["00:40", "01:20", 95], ["01:50", "02:20", 95]] },
    { id: "S3", site: "depot", title: "Slow-ramping truck that holds back its share", trap: "slow ramp", what: "T4 has a short turnaround (22:40 to 02:50) and its charger ramps 2 A per minute instead of 40, so for almost two hours it draws far less than it is given. Three other trucks need more energy than on the control night.",
      vehicles: depotFleet({ T1: { need: 340, full: 400, rep: 345, plan: 340 }, T2: { need: 330, full: 390, rep: 335, plan: 330 }, T4: { arr: "22:40", dep: "02:50", need: 310, full: 370, rep: 315, plan: 310, ramp: 2 }, T5: { need: 310, full: 370, rep: 315, plan: 310 } }) },
    { id: "S4", site: "depot", title: "Truck reporting the wrong state of charge", trap: "wrong SoC", what: "T3's telematics reports 74% state of charge; the battery is at 31%. The depot schedule still says its route needs 330 kWh.",
      vehicles: depotFleet({ T3: { rep: 95 } }) },
    { id: "S5", site: "garage", title: "Single-phase cars on L1", trap: "single phase", what: "Four of twelve cars charge on one phase (L1) only, while the limit is 100 A per phase and L1 already carries the most building load.",
      vehicles: garageCars({ G2: { need: 18, full: 30, rep: 20 }, G5: { maxA: 16, need: 16, full: 28, rep: 18 }, G7: { need: 14, full: 26, rep: 16 }, G9: { need: 20, full: 32, rep: 22 } }) },
    { id: "S6", site: "garage", title: "Wallbox that stops reporting", trap: "silent charger", what: "The wallbox serving G11 stops reporting from 11:20 to 13:20. It keeps charging at the last setpoint it received and ignores new ones; its energy counter freezes until it reports again. The garage meter sees only the building, so this load is invisible.",
      vehicles: allThree(1), silent: { id: "G11", from: "11:20", to: "13:20" } },
    { id: "S7", site: "fast", title: "PV drops behind clouds while trucks need priority", trap: "PV drop", what: "Canopy PV gives up to 120 kW. Two clouds cut it to 15% within a minute (11:40 to 12:10 and 13:30 to 13:50). Two trucks stop for 50 minutes each and must leave with their energy.",
      vehicles: [
        dc("C1", "10:05", "10:45", 38), dc("C2", "10:20", "11:05", 42), dc("C3", "11:05", "11:50", 36), dc("C4", "11:10", "12:00", 44),
        truck("TR1", "11:25", "12:15", 100, { ramp: 30 }), dc("C5", "11:35", "12:20", 40), dc("C6", "12:05", "12:45", 38), dc("C7", "12:25", "13:10", 44),
        dc("C8", "13:15", "14:00", 40), truck("TR2", "13:20", "14:10", 105, { ramp: 30 }), dc("C9", "13:25", "14:05", 42), dc("C10", "13:40", "14:30", 38),
        dc("C11", "14:40", "15:20", 34), dc("C12", "15:10", "15:55", 40),
      ], clouds: [["11:40", "12:10", 0.15], ["13:30", "13:50", 0.15]] },
    { id: "S8", site: "garage", title: "Tariff changes in the middle of the sessions", trap: "tariff change", what: "The day-ahead tariff has a cheap window from 11:00 to 14:00. At 10:30 an intraday update moves it: 11:00 to 13:00 drops to 0.08 and 13:00 to 15:00 rises to 0.42 CHF/kWh. The cars need less energy than on the other garage days, so there is room to choose when to charge.",
      vehicles: allThree(0.6), tariffUpdate: { at: "10:30", blocks: [["11:00", "13:00", 0.08], ["13:00", "15:00", 0.42]] } },
  ];

  // ---------- Build a scenario day in minutes from site start ----------
  function build(sc) {
    const S = SITES[sc.site], R = rng(7919 + sc.id.charCodeAt(1) * 131);
    const rel = (s) => (hm(s) - S.start + 1440) % 1440;
    const n = S.len, base = [], pvA = [];
    for (let t = 0; t < n; t++) {
      const c = (S.start + t) % 1440;
      // depot building load eases to 70% between 21:30 and 22:00 and comes back between 04:30 and 05:00
      const cc = (c - hm("12:00") + 1440) % 1440, ramp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
      const nightF = sc.site === "depot" ? 1 - (1 - S.night) * (ramp(cc, 570, 600) - ramp(cc, 990, 1020)) : 1;
      let step = 0; (sc.steps || []).forEach(([a, b, A]) => { if (t >= rel(a) && t < rel(b)) step += A; });
      let pv = 0;
      if (S.pv) { const x = (c - hm("13:00")) / 240; pv = Math.max(0, S.pv * (1 - x * x)); (sc.clouds || []).forEach(([a, b, f]) => { if (t >= rel(a) && t < rel(b)) pv *= f; }); }
      const pa = pv / (3 * KV); pvA.push(pa);
      base.push(S.base.map((b) => b * nightF + step + (R() - 0.5) * 6 - pa));
    }
    const priceTrue = [], priceDA = [];
    for (let t = 0; t < n; t++) { const c = (S.start + t) % 1440; let p = S.tariff(c); priceDA.push(p);
      (sc.tariffUpdate ? sc.tariffUpdate.blocks : []).forEach(([a, b, q]) => { if (t >= rel(a) && t < rel(b)) p = q; }); priceTrue.push(p); }
    const upd = sc.tariffUpdate ? rel(sc.tariffUpdate.at) : Infinity;
    const vs = sc.vehicles.map((v) => Object.assign({}, v, { a: rel(v.arr), d: rel(v.dep) }));
    const late = sc.meterLate ? { from: rel(sc.meterLate.from), to: rel(sc.meterLate.to), age: sc.meterLate.age } : null;
    const silent = sc.silent ? { id: sc.silent.id, from: rel(sc.silent.from), to: rel(sc.silent.to) } : null;
    return { sc, S, n, base, pvA, priceTrue, priceDA, upd, vs, late, silent, limit: S.limit };
  }

  // ---------- Control versions (invented) ----------
  const VERSIONS = {
    "v1.0": { note: "Equal split of a site-wide kW budget, charges as soon as plugged in, trusts reported state of charge." },
    "v1.1": { note: "Adds deadline priority (trucks first when needed), hands unused share of ramping vehicles to others, plans on the tariff known at plug-in.", priority: 1, realloc: 1, cost: "cached" },
    "v1.2": { note: "Adds per-phase budgets, a reserve when meter values are late, silent-charger handling, a PV reserve, live tariff re-planning and a cross-check against the depot schedule.", priority: 1, realloc: 1, cost: "live", perPhase: 1, stale: 1, silentAware: 1, pvReserve: 1, plan: 1 },
    "Reference": { note: "The v1.2 logic given perfect information (true loads this minute, true energy needs, final tariff) and no margin. It shows each scenario can be passed.", priority: 1, realloc: 1, cost: "true", perPhase: 1, silentAware: 1, plan: 1, oracle: 1 },
  };

  // Block-level cheap-minute planning: is the current minute among the cheapest minutes needed before departure?
  function cheapNow(prices, t, d, needMin) {
    if (needMin <= 0) return false; if (d - t <= needMin) return true;
    const counts = new Map(); for (let k = t; k < d; k++) counts.set(prices[k], (counts.get(prices[k]) || 0) + 1);
    const ps = [...counts.keys()].sort((a, b) => a - b); let acc = 0, thr = ps[ps.length - 1];
    for (const p of ps) { acc += counts.get(p); if (acc >= needMin) { thr = p; break; } }
    return prices[t] <= thr + 1e-9;
  }

  // minutes to deliver rem kWh from current a0 when the vehicle ramps at v.ramp A per minute up to v.maxA
  function rampMinutes(rem, a0, v) {
    let a = a0, m = 0; const k = (KV * v.ph.length) / 60;
    while (a < v.maxA && rem > 0 && m < 1440) { a = Math.min(v.maxA, Math.max(v.minA, a + v.ramp)); rem -= k * a; m++; }
    return rem > 0 ? m + rem / (k * v.maxA) : m;
  }

  // ---------- Simulation ----------
  function simulate(D, vname, margin) {
    const V = VERSIONS[vname], n = D.n, L = D.limit;
    const st = D.vs.map(() => ({ e: 0, act: 0, held: 0, rep: [], repE: 0, cached: null }));
    const grid = [], hist = []; // grid[t] = per-phase current; hist[t][i] = reported per-phase current (null = silent)
    let viol = 0, worst = 0, cost = 0, importKWh = 0;
    const isSilent = (i, t) => D.silent && D.vs[i].id === D.silent.id && t >= D.silent.from && t < D.silent.to;
    const meterAge = (t) => (D.late && t >= D.late.from && t < D.late.to ? D.late.age : 1);
    for (let t = 0; t < n; t++) {
      // ---- observation and control decision for minute t ----
      const conn = D.vs.map((v, i) => t >= v.a && t < v.d);
      let sp = D.vs.map(() => 0);
      if (V.oracle || t > 0) {
        const age = V.oracle ? 0 : meterAge(t), mts = Math.max(0, t - age);
        const tsRep = V.oracle ? t - 1 : mts;
        // base load per phase as the controller estimates it
        let base;
        if (V.oracle) base = D.base[t].slice();
        else if (D.S.meter === "building") base = D.base[mts].slice();   // the meter sees the building only; charging load comes from wallbox reports
        else base = [0, 1, 2].map((p) => grid[mts][p] - D.vs.reduce((s, v, i) => { const r = hist[tsRep] ? hist[tsRep][i] : null; return s + (r ? r[p] : 0); }, 0));
        const head = [0, 1, 2].map((p) => L - (V.oracle ? 0 : margin) - base[p] - (V.stale && age > 2 ? 0.25 * L : 0) - (V.pvReserve ? 0.5 * D.pvA[Math.max(0, t - 1)] : 0));
        const nOn = D.vs.filter((v, i) => conn[i]).length, fairKW = KV * (head[0] + head[1] + head[2] + D.vs.reduce((s, v, i) => s + (conn[i] ? st[i].act * v.ph.length : 0), 0)) / Math.max(1, nOn);
        // per-vehicle beliefs
        const cand = [];
        D.vs.forEach((v, i) => {
          if (!conn[i]) return;
          const silentNow = V.oracle ? isSilent(i, t) : hist[t - 1] && hist[t - 1][i] === null;
          // silent wallbox: v1.2 reserves its full current; the reference knows what it holds; older versions treat it as offline
          if (silentNow) { if (V.silentAware) { const f = V.oracle ? st[i].held : v.maxA; v.ph.forEach((p) => { head[p] -= f; }); } return; }
          const delivered = V.oracle ? st[i].e : st[i].repE;
          const needB = V.oracle ? v.need : V.plan && v.plan ? Math.max(v.rep, v.plan) : v.rep;
          const rem = needB - delivered; if (rem <= 0.05) return;
          // planning rate: the vehicle's full rate or a fair share of the site, whichever is lower
          const fullKW = Math.min(KV * v.maxA * v.ph.length, fairKW), minsLeft = v.d - t;
          // the reference knows each vehicle's true ramp; the versions assume it reaches full current at once
          const lax = minsLeft - (V.oracle ? rampMinutes(rem, st[i].act, v) : (rem / fullKW) * 60);
          let go = true, urgent = lax < 45;
          if (V.cost) {
            if (V.cost === "cached" && !st[i].cached) st[i].cached = t < D.upd ? D.priceDA : D.priceTrue;
            const prices = V.cost === "cached" ? st[i].cached : V.cost === "true" || t >= D.upd ? D.priceTrue : D.priceDA;
            go = urgent || cheapNow(prices, t, v.d, Math.ceil((rem / (0.8 * fullKW)) * 60));
          }
          if (go) cand.push({ i, v, lax, urgent, rem });
        });
        if (V.priority) cand.sort((a, b) => (b.urgent - a.urgent) || a.lax - b.lax);
        else cand.sort((a, b) => a.v.a - b.v.a);
        const cap = (c) => { const m = st[c.i].act; return V.realloc && !V.oracle ? Math.min(c.v.maxA, m + 30) : V.oracle ? Math.min(c.v.maxA, Math.max(c.v.minA, m + c.v.ramp)) : c.v.maxA; };
        if (V.perPhase) {
          for (const c of cand) { const A = Math.min(cap(c), ...c.v.ph.map((p) => head[p])); if (A >= c.v.minA) { sp[c.i] = A; c.v.ph.forEach((p) => { head[p] -= A; }); } }
        } else {
          // one site-wide kW budget, phases ignored
          let budget = KV * (head[0] + head[1] + head[2]);
          if (V.priority) {
            for (const c of cand) { const kw = Math.min(KV * cap(c) * c.v.ph.length, budget); const A = kw / (KV * c.v.ph.length); if (A >= c.v.minA) { sp[c.i] = A; budget -= kw; } }
          } else {
            // equal split with water-filling; drop the latest arrivals while shares fall below the minimum
            let act = cand.slice();
            for (;;) {
              let left = budget, open = act.slice(), share = {}; act.forEach((c) => { share[c.i] = 0; });
              for (let k = 0; k < 6 && open.length && left > 1e-6; k++) { const each = left / open.length; const nx = []; open.forEach((c) => { const room = KV * c.v.maxA * c.v.ph.length - share[c.i]; const g = Math.min(room, each); share[c.i] += g; left -= g; if (room - g > 1e-6) nx.push(c); }); open = nx; }
              const low = act.filter((c) => share[c.i] / (KV * c.v.ph.length) < c.v.minA);
              if (!low.length || !act.length) { act.forEach((c) => { sp[c.i] = share[c.i] / (KV * c.v.ph.length); }); break; }
              act = act.slice(0, -1);
            }
          }
        }
      }
      // ---- physics for minute t ----
      const g = D.base[t].slice(), rep = [];
      D.vs.forEach((v, i) => {
        const s = st[i];
        if (!conn[i]) { s.act = 0; rep.push([0, 0, 0]); return; }
        const silentNow = isSilent(i, t);
        if (!silentNow) s.held = sp[i];
        const target = silentNow ? s.held : sp[i];
        let a = Math.min(target, v.maxA, s.act + v.ramp);
        if (s.e >= v.full) a = 0;
        s.act = a; s.e += (KV * a * v.ph.length) / 60;
        v.ph.forEach((p) => { g[p] += a; });
        const r = [0, 0, 0]; v.ph.forEach((p) => { r[p] = a; });
        if (silentNow) rep.push(null); else { rep.push(r); s.repE = s.e; }
      });
      grid.push(g); hist.push(rep);
      const over = Math.max(...g) - L; if (over > 0.01) { viol++; worst = Math.max(worst, over); }
      const kw = KV * (g[0] + g[1] + g[2]); if (kw > 0) { importKWh += kw / 60; cost += (kw / 60) * D.priceTrue[t]; }
    }
    const veh = D.vs.map((v, i) => ({ id: v.id, need: v.need, got: st[i].e, short: Math.max(0, v.need - st[i].e) }));
    const shortV = veh.filter((x) => x.short > 0.5);
    return { vname, grid, viol, worst, cost, importKWh, veh, nShort: shortV.length, kwhShort: shortV.reduce((s, x) => s + x.short, 0) };
  }

  const DATA = SCENARIOS.map(build);
  function runAll(margin) { return DATA.map((D) => Object.fromEntries(Object.keys(VERSIONS).map((v) => [v, simulate(D, v, margin)]))); }

  // ---------- Rendering ----------
  const f0 = (x) => Math.round(x).toLocaleString("en-US"), f1 = (x) => (Math.round(x * 10) / 10).toFixed(1), f2 = (x) => x.toFixed(2);
  function chart(D, r) {
    const W = 900, H = 260, pl = 46, pr = 10, pt = 12, pb = 28, n = D.n;
    let ymax = D.limit * 1.15; r.grid.forEach((g) => { ymax = Math.max(ymax, ...g); }); ymax = Math.ceil(ymax / 50) * 50;
    const ymin = Math.min(0, Math.floor(Math.min(...r.grid.map((g) => Math.min(...g))) / 50) * 50);
    const X = (t) => pl + (t / (n - 1)) * (W - pl - pr), Y = (a) => pt + (1 - (a - ymin) / (ymax - ymin)) * (H - pt - pb);
    const cols = ["#2f5bea", "#1f7a4d", "#8a5a00"];
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Grid current per phase against the connection limit" style="display:block">`;
    for (let a = ymin; a <= ymax; a += 50) s += `<line x1="${pl}" x2="${W - pr}" y1="${Y(a)}" y2="${Y(a)}" stroke="#ecebe5"/><text x="${pl - 6}" y="${Y(a) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${a}</text>`;
    for (let t = 0; t < n; t += 60) s += `<text x="${X(t)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${clock(D.S.start, t)}</text>`;
    s += `<line x1="${pl}" x2="${W - pr}" y1="${Y(D.limit)}" y2="${Y(D.limit)}" stroke="#b3261e" stroke-dasharray="6 4"/><text x="${W - pr}" y="${Y(D.limit) - 5}" font-size="11" text-anchor="end" fill="#b3261e">limit ${D.limit} A per phase</text>`;
    [0, 1, 2].forEach((p) => { s += `<polyline fill="none" stroke="${cols[p]}" stroke-width="1.3" points="${r.grid.map((g, t) => X(t).toFixed(1) + "," + Y(g[p]).toFixed(1)).join(" ")}"/>`; });
    r.grid.forEach((g, t) => { const m = Math.max(...g); if (m > D.limit + 0.01) s += `<circle cx="${X(t).toFixed(1)}" cy="${Y(m).toFixed(1)}" r="3" fill="#b3261e"/>`; });
    s += `</svg><div class="small row" style="gap:14px">${["L1", "L2", "L3"].map((l, p) => `<span><span style="display:inline-block;width:14px;height:3px;background:${cols[p]};vertical-align:middle"></span> ${l}</span>`).join("")}<span><span style="display:inline-block;width:8px;height:8px;border-radius:9px;background:#b3261e"></span> minute over the limit</span></div>`;
    return s;
  }
  const cell = (r) => `<span class="pill ${r.viol ? "bad" : "good"}">${r.viol} min over</span> <span class="pill ${r.nShort ? "bad" : "good"}">${r.nShort} short</span><div class="note mono">CHF ${f0(r.cost)}</div>`;

  let RES = null, curSc = 0, curV = "v1.0";
  function render() {
    const names = Object.keys(VERSIONS);
    const tot = names.map((v) => RES.reduce((a, s) => ({ viol: a.viol + s[v].viol, nShort: a.nShort + s[v].nShort, kwh: a.kwh + s[v].kwhShort, cost: a.cost + s[v].cost, worst: Math.max(a.worst, s[v].worst) }), { viol: 0, nShort: 0, kwh: 0, cost: 0, worst: 0 }));
    const nVeh = DATA.reduce((s, D) => s + D.vs.length, 0);
    document.getElementById("clm-board").innerHTML = `<div class="tablewrap"><table><tr><th>Version</th>${SCENARIOS.map((s, k) => `<th><a href="#clm-detail" data-k="${k}" class="clm-sc">${s.id}</a><div class="note" style="text-transform:none;letter-spacing:0;font-weight:500">${esc(s.trap)}</div></th>`).join("")}<th>All 8</th></tr>${names.map((v, j) => `<tr><td><b>${esc(v)}</b></td>${RES.map((s) => `<td class="small">${cell(s[v])}</td>`).join("")}<td class="small"><b>${tot[j].viol}</b> min over (worst +${f0(tot[j].worst)} A)<br><b>${tot[j].nShort}</b> of ${nVeh} vehicles short (${f0(tot[j].kwh)} kWh)<br>CHF <b>${f0(tot[j].cost)}</b></td></tr>`).join("")}</table></div>`;
    document.querySelectorAll(".clm-sc").forEach((a) => { a.onclick = () => { curSc = +a.dataset.k; document.getElementById("clm-sc").value = String(curSc); detail(); }; });
    detail();
  }
  function detail() {
    const D = DATA[curSc], sc = D.sc, R = RES[curSc], names = Object.keys(VERSIONS);
    document.getElementById("clm-vtabs").innerHTML = names.map((v) => `<button class="${v === curV ? "on" : ""}" data-v="${esc(v)}">${esc(v)}</button>`).join("");
    document.querySelectorAll("#clm-vtabs button").forEach((b) => { b.onclick = () => { curV = b.dataset.v; detail(); }; });
    const r = R[curV];
    const phases = (v) => v.ph.length === 3 ? "3-phase" : "1-phase L" + (v.ph[0] + 1);
    const planted = (v) => { const o = []; if (v.rep < v.need - 1) o.push(`reports ${f0(v.rep)} kWh needed`); if (v.ramp < 10) o.push(`ramps ${v.ramp} A/min`); if (D.silent && D.silent.id === v.id) o.push(`silent ${clock(D.S.start, D.silent.from)} to ${clock(D.S.start, D.silent.to)}`); if (v.ph.length === 1) o.push("one phase"); return o.join("; "); };
    document.getElementById("clm-info").innerHTML = `<p><b>${sc.id} · ${esc(D.S.name)}: ${esc(sc.title)}</b><br><span class="small">${esc(sc.what)}</span></p>
      <p class="small"><span class="pill info">hand-marked</span> Limit: grid current on each of L1, L2 and L3 stays at or below <b>${D.limit} A</b> in every minute (no fuse-curve tolerance). Every vehicle has its marked energy by its departure time.</p>
      <p class="small mono" style="margin:0">${esc(curV)}: ${esc(VERSIONS[curV].note)}</p>`;
    document.getElementById("clm-chart").innerHTML = chart(D, r);
    document.getElementById("clm-stats").innerHTML = `<div class="grid3"><div class="card"><div class="label">Minutes over the limit</div><div class="stat" style="color:${r.viol ? "var(--bad)" : "var(--good)"}">${r.viol}</div><div class="note">${r.viol ? "worst +" + f1(r.worst) + " A on one phase" : "every minute within " + D.limit + " A"}</div></div>
      <div class="card"><div class="label">Vehicles left short</div><div class="stat" style="color:${r.nShort ? "var(--bad)" : "var(--good)"}">${r.nShort} <small>of ${D.vs.length}</small></div><div class="note">${f1(r.kwhShort)} kWh missing at departure</div></div>
      <div class="card"><div class="label">Energy cost</div><div class="stat">CHF ${f0(r.cost)}</div><div class="note">${f0(r.importKWh)} kWh from the grid, synthetic tariff</div></div></div>`;
    document.getElementById("clm-veh").innerHTML = `<div class="tablewrap"><table><tr><th>Vehicle</th><th>Connection</th><th>Plugged</th><th>Departs</th><th>Marked need</th><th>Planted</th>${names.map((v) => `<th>${esc(v)}</th>`).join("")}</tr>${D.vs.map((v, i) => `<tr><td><b>${v.id}</b> <span class="note">${v.kind}</span></td><td class="small">${phases(v)}, ${v.maxA} A</td><td class="mono">${v.arr}</td><td class="mono">${v.dep}</td><td class="mono">${v.need} kWh</td><td class="small">${esc(planted(v))}</td>${names.map((nm) => { const x = R[nm].veh[i]; return `<td class="mono small"><span class="pill ${x.short > 0.5 ? "bad" : "good"}">${f1(x.got)}</span></td>`; }).join("")}</tr>`).join("")}</table></div>`;
  }
  function runNow() { const m = +document.getElementById("clm-margin").value; document.getElementById("clm-margin-v").textContent = m; RES = runAll(m); render(); }

  window.addEventListener("DOMContentLoaded", () => {
    const sel = document.getElementById("clm-sc"); if (!sel) return;
    sel.innerHTML = SCENARIOS.map((s, k) => `<option value="${k}">${s.id} · ${esc(SITES[s.site].name)}: ${esc(s.title)}</option>`).join("");
    sel.onchange = () => { curSc = +sel.value; detail(); };
    document.getElementById("clm-margin").oninput = runNow;
    document.getElementById("clm-run").onclick = runNow;
    runNow();
  });
})();
