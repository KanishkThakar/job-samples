/* Charging session log checks (demo). One synthetic day of logs from automatic conductive charging at an invented
   container terminal (two quay-side wait points, a queue-lane rail and a dynamic lane) and an invented logistics depot
   (three loading bays): the charging points' contact and meter lines plus each vehicle's own state-of-charge reports.
   Faults are planted on purpose: short contact losses, contact lost for the rest of a stop, sessions that never start,
   meter and state-of-charge mismatches, duplicate and missing lines. A checker that never sees the plant list rebuilds
   every session from the raw lines, reconciles delivered energy, and reports uptime, failed connections and minutes
   lost per vehicle and per charging point. Sites, vehicles, power ratings and logs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const clock = (s) => { s = Math.round(s); return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
  const stamp = (s) => `2026-11-03T${clock(s)}`; // synthetic day, Tue 3 Nov 2026
  const mins = (s) => (s / 60).toFixed(1);
  const OFFSET_OK = 60; // mm from the rail centre line that the pickup still reaches (synthetic tolerance)

  // ---------- Sites, charging points and vehicles (all synthetic) ----------
  const POINTS = [
    { id: "WP-1", site: "Varnholt Terminal", kind: "stationary", where: "quay-side wait point", kw: 150 },
    { id: "WP-2", site: "Varnholt Terminal", kind: "stationary", where: "quay-side wait point", kw: 150 },
    { id: "QL-1", site: "Varnholt Terminal", kind: "stationary", where: "queue lane by the gate", kw: 150 },
    { id: "LANE-A", site: "Varnholt Terminal", kind: "dynamic", where: "120 m lane under the cranes", kw: 200 },
    { id: "BAY-1", site: "Ostbrik Depot", kind: "stationary", where: "loading bay", kw: 100 },
    { id: "BAY-2", site: "Ostbrik Depot", kind: "stationary", where: "loading bay", kw: 100 },
    { id: "BAY-3", site: "Ostbrik Depot", kind: "stationary", where: "loading bay", kw: 100 },
  ];
  const PT = Object.fromEntries(POINTS.map((p) => [p.id, p]));
  const VEH = [
    ...[901, 902, 903, 904, 905].map((n) => ({ id: `TT-${n}`, type: "terminal tractor", cap: 200, use: 0.36 })),
    ...[951, 952].map((n) => ({ id: `RS-${n}`, type: "reachstacker", cap: 300, use: 0.55 })),
    ...[971, 972, 973, 974].map((n) => ({ id: `DT-${n}`, type: "delivery truck", cap: 120, use: 0.42 })),
  ];
  const VH = Object.fromEntries(VEH.map((v) => [v.id, v]));

  // ---------- Simulate the day: stops on the rail, contact intervals, energy and state of charge ----------
  function simulate() {
    const r = rng(311), S = [], occ = Object.fromEntries(POINTS.map((p) => [p.id, []]));
    const free = (pt, a, b) => occ[pt].every(([x, y]) => b + 20 < x || a > y + 20); // a stationary rail holds one vehicle at a time
    const stop = (veh, pt, t0, dwell) => { const s = { id: 0, veh, pt, t0: Math.round(t0), t1: Math.round(t0 + dwell), offset: Math.round(45 * r() * (r() < 0.5 ? -1 : 1)), faults: [] }; S.push(s); occ[pt].push([s.t0, s.t1]); return s; };
    for (const v of VEH) {
      if (v.type === "terminal tractor") { // cycle quay to yard: one lane run and, when a wait point is free, a stop under the crane
        let t = 300 + r() * 1200;
        while (t < 86000) {
          t += 60 * (10 + 14 * r()); stop(v.id, "LANE-A", t, 55 + 70 * r()); t += 60 * (3 + 5 * r());
          const d = 60 * (2 + 6 * r()), wp = (r() < 0.5 ? ["WP-1", "WP-2"] : ["WP-2", "WP-1"]).find((p) => free(p, t, t + d)); if (wp) { stop(v.id, wp, t, d); t += d; }
        }
      } else if (v.type === "reachstacker") { // breaks and shift changes on the queue-lane rail
        let t = 1800 + r() * 3600;
        while (t < 84000) { t += 60 * (95 + 50 * r()); const d = 60 * (12 + 14 * r()); if (free("QL-1", t, t + d)) { stop(v.id, "QL-1", t, d); t += d; } }
      } else { // delivery truck: charges while it loads between routes
        let t = 5 * 3600 + r() * 2400;
        while (t < 20.5 * 3600) { const d = 60 * (24 + 20 * r()), bay = ["BAY-1", "BAY-2", "BAY-3"].find((p) => free(p, t, t + d)); if (bay) { stop(v.id, bay, t, d); t += d; } else t += 300; t += 60 * (60 + 55 * r()); }
      }
    }
    S.sort((a, b) => a.t0 - b.t0); S.forEach((s, i) => (s.id = `S${String(i + 1).padStart(3, "0")}`));
    // Plant faults on chosen sessions (the checker never sees this list).
    const pool = (f) => S.filter((s) => !s.faults.length && f(s));
    const take = (f, n, tag) => { const c = pool(f); for (let k = 0; k < n && c.length; k++) { const i = Math.floor(r() * c.length); c.splice(i, 1)[0].faults.push(tag); } };
    const stat = (s) => PT[s.pt].kind === "stationary";
    take((s) => stat(s) && s.t1 - s.t0 > 150, 12, "short_drop");
    take((s) => stat(s) && s.t1 - s.t0 > 360, 4, "contact_lost");
    take((s) => stat(s), 4, "off_rail");
    take((s) => s.pt === "LANE-A", 1, "off_rail");
    take((s) => stat(s), 1, "no_contact_on_rail");
    take((s) => stat(s) && s.t1 - s.t0 > 300, 2, "meter_jump");
    take((s) => stat(s) && s.t1 - s.t0 > 300, 1, "meter_stuck");
    take((s) => stat(s) && s.t1 - s.t0 > 300, 1, "soc_frozen");
    take((s) => stat(s), 3, "missing_contact_off");
    take((s) => stat(s), 1, "missing_drive_off");
    take(() => true, 2, "missing_soc");
    take(() => true, 5, "duplicate_line");
    // Contact intervals and the energy each one delivers.
    for (const s of S) {
      const P = PT[s.pt], f = s.faults[0];
      if (f === "off_rail") s.offset = Math.round((75 + 70 * r()) * (r() < 0.5 ? -1 : 1));
      const a = s.t0 + 3 + Math.round(5 * r()), b = s.t1 - 2 - Math.round(3 * r());
      let iv = f === "off_rail" || f === "no_contact_on_rail" ? [] : [[a, b]];
      if (f === "short_drop") { const n = 1 + Math.floor(r() * 3); for (let k = 0; k < n; k++) { const [x, y] = iv.pop(), m = Math.round(x + (y - x) * (0.25 + 0.5 * r())), g = 3 + Math.round(22 * r()); iv.push([x, m], [m + g, y]); } iv.sort((p, q) => p[0] - q[0]); }
      if (f === "contact_lost") iv = [[a, Math.round(a + (b - a) * (0.3 + 0.35 * r()))]];
      s.iv = iv; s.eff = 0.93 + 0.06 * (r() - 0.5); s.taper = 0.9 + 0.1 * r();
      s.ivKwh = iv.map(([x, y]) => (P.kw * s.taper * (y - x)) / 3600);
    }
    // Vehicle state of charge through the day (the vehicle's own reports), capped at 95 %.
    const soc = Object.fromEntries(VEH.map((v) => [v.id, 55 + 25 * r()])), last = Object.fromEntries(VEH.map((v) => [v.id, 0]));
    for (const s of S) {
      const v = VH[s.veh]; soc[v.id] = Math.max(8, soc[v.id] - (v.use * (s.t0 - last[v.id])) / 60 / v.cap * 100 * (last[v.id] ? 1 : 0.2));
      s.socStart = +soc[v.id].toFixed(1);
      const room = ((95 - soc[v.id]) / 100) * v.cap; let into = 0;
      s.ivKwh = s.ivKwh.map((k) => { const cut = Math.max(0, Math.min(k, (room - into) / s.eff)); into += cut * s.eff; return cut; });
      soc[v.id] += (into / v.cap) * 100; s.socEnd = +soc[v.id].toFixed(1); last[v.id] = s.t1;
    }
    return S;
  }

  // ---------- Emit the raw log lines (what the charging points and the vehicles actually send) ----------
  function emit(S) {
    const r = rng(97), reg = Object.fromEntries(POINTS.map((p, i) => [p.id, 10000 + 3000 * i + Math.round(900 * r())])), L = [];
    for (const s of S) {
      const P = PT[s.pt], f = s.faults[0], lane = P.kind === "dynamic", lines = [];
      const add = (t, txt, kind) => lines.push({ t, txt: `${stamp(t)} ${txt}`, kind });
      add(s.t0, `${s.pt} ${s.veh} ${lane ? "LANE_ENTER" : "PARK"} offset_mm=${s.offset}`, "start");
      if (f !== "missing_soc") add(s.t0 + 2, `${s.veh} BMS soc=${s.socStart.toFixed(1)}`, "soc");
      s.iv.forEach(([x, y], k) => {
        add(x, `${s.pt} ${s.veh} CONTACT_ON meter_kwh=${reg[s.pt].toFixed(3)}`, "on");
        let e = s.ivKwh[k];
        if (f === "meter_jump" && k === 0) e += 40 + 30 * r();
        if (f === "meter_stuck") e = 0;
        reg[s.pt] += e;
        if (!(f === "missing_contact_off" && k === s.iv.length - 1)) add(y, `${s.pt} ${s.veh} CONTACT_OFF meter_kwh=${reg[s.pt].toFixed(3)}`, "off");
      });
      if (f !== "missing_drive_off") add(s.t1, `${s.pt} ${s.veh} ${lane ? "LANE_EXIT" : "DRIVE_OFF"} meter_kwh=${reg[s.pt].toFixed(3)}`, "end");
      if (f !== "missing_soc") add(s.t1 + 1, `${s.veh} BMS soc=${(f === "soc_frozen" ? s.socStart : s.socEnd).toFixed(1)}`, "soc");
      if (f === "duplicate_line") { const d = lines.filter((l) => l.kind === "on" || l.kind === "off" || l.kind === "start"); const c = d[Math.floor(r() * d.length)] || lines[0]; lines.push({ ...c, dup: true }); }
      s.lines = lines.map((l) => l.txt); L.push(...lines);
    }
    L.sort((a, b) => a.t - b.t || (a.dup ? 1 : 0) - (b.dup ? 1 : 0));
    return L.map((l) => l.txt);
  }

  // ---------- The checker: works from the raw lines only ----------
  function check(lines, cfg) {
    const seen = new Set(), dups = [], ev = [];
    for (const ln of lines) {
      if (seen.has(ln)) { dups.push(ln); continue; } seen.add(ln);
      const m = ln.match(/^\S+T(\d\d):(\d\d):(\d\d) (\S+) (\S+)(?: (\S+))?(?: (\S+)=(\S+))?$/); if (!m) continue;
      const t = +m[1] * 3600 + +m[2] * 60 + +m[3];
      if (m[5] === "BMS") ev.push({ t, veh: m[4], type: "BMS", soc: +ln.split("soc=")[1] });
      else ev.push({ t, pt: m[4], veh: m[5], type: m[6], key: m[7], val: +m[8], ln });
    }
    const bms = {}; ev.filter((e) => e.type === "BMS").forEach((e) => (bms[e.veh] = bms[e.veh] || []).push(e));
    const sessions = [], open = {}, K = (pt, veh) => `${pt}|${veh}`;
    const close = (S, tEnd, endMeter, how) => {
      S.t1 = tEnd; S.endMeter = endMeter; S.endHow = how;
      if (S.onAt !== null) { S.iv.push([S.onAt, tEnd, S.onMeter, endMeter]); S.flags.push("missing_contact_off"); S.onAt = null; }
      sessions.push(S); delete open[K(S.pt, S.veh)];
    };
    // A stop whose end line never arrived: end it at the vehicle's next state-of-charge report, sent as it drives off.
    const closeMissing = (S, before) => {
      const rep = (bms[S.veh] || []).find((b) => b.t > S.lastT && b.t <= Math.min(before, S.lastT + 3600)); S.flags.push("missing_drive_off");
      close(S, rep ? rep.t : S.lastT, S.lastMeter, rep ? "vehicle report" : "last line");
    };
    for (const e of ev) {
      if (e.type === "BMS") continue;
      if (e.type === "PARK" || e.type === "LANE_ENTER") {
        // A vehicle cannot be in two places, and a stationary rail holds one vehicle: anything still open there never ended.
        Object.values(open).filter((o) => o.veh === e.veh || (o.pt === e.pt && PT[e.pt].kind === "stationary")).forEach((o) => closeMissing(o, e.t));
        open[K(e.pt, e.veh)] = { pt: e.pt, veh: e.veh, t0: e.t, offset: e.val, iv: [], onAt: null, onMeter: null, flags: [], lastT: e.t, lastMeter: null, lines: [e.ln] };
        continue;
      }
      const S = open[K(e.pt, e.veh)]; if (!S) continue; S.lines.push(e.ln); S.lastT = e.t;
      if (e.type === "CONTACT_ON") { S.onAt = e.t; S.onMeter = e.val; S.lastMeter = e.val; }
      else if (e.type === "CONTACT_OFF") { if (S.onAt !== null) S.iv.push([S.onAt, e.t, S.onMeter, e.val]); S.onAt = null; S.lastMeter = e.val; }
      else if (e.type === "DRIVE_OFF" || e.type === "LANE_EXIT") close(S, e.t, e.val, "end line");
    }
    Object.values(open).forEach((S) => closeMissing(S, Infinity));
    for (const S of sessions) {
      const P = PT[S.pt], V = VH[S.veh], onRail = S.t1 - S.t0, contact = S.iv.reduce((a, [x, y]) => a + y - x, 0);
      S.onRail = onRail; S.contact = contact; S.lost = Math.max(0, onRail - contact - 20);
      S.kwh = S.iv.reduce((a, [, , m0, m1]) => a + (m1 - m0), 0);
      S.drops = Math.max(0, S.iv.length - 1); S.dropSec = S.iv.slice(1).reduce((a, iv, k) => a + iv[0] - S.iv[k][1], 0);
      if (!S.iv.length) S.flags.push(Math.abs(S.offset) > OFFSET_OK ? "failed_off_rail" : "failed_on_rail");
      if (S.drops) S.flags.push("short_drop");
      const lastOff = S.iv.length ? S.iv[S.iv.length - 1][1] : null;
      if (lastOff !== null && !S.flags.includes("missing_contact_off") && S.t1 - lastOff > 30) S.flags.push("contact_lost");
      const maxK = S.iv.reduce((a, [x, y]) => a + (P.kw * (y - x)) / 3600, 0);
      if (S.kwh > maxK * 1.02 + 0.2) S.flags.push("meter_over_rating");
      const rs = (bms[S.veh] || []).filter((b) => b.t >= S.t0 && b.t <= S.t0 + 60)[0], re = (bms[S.veh] || []).filter((b) => b.t >= S.t1 - 60 && b.t <= S.t1 + 60).pop();
      if (!rs || !re || (S.endHow === "vehicle report" && rs === re)) { S.flags.push("no_soc"); S.vehKwh = null; }
      else {
        S.vehKwh = ((re.soc - rs.soc) / 100) * V.cap;
        S.expKwh = S.kwh * cfg.eff; S.diff = S.vehKwh - S.expKwh;
        if (Math.abs(S.diff) > Math.max(cfg.floor, (cfg.tol / 100) * Math.max(S.expKwh, S.vehKwh))) S.flags.push("energy_mismatch");
      }
    }
    sessions.sort((a, b) => a.t0 - b.t0);
    return { sessions, dups };
  }

  // Which checker flag(s) a planted fault should produce.
  const EXPECT = { short_drop: ["short_drop"], contact_lost: ["contact_lost"], off_rail: ["failed_off_rail"], no_contact_on_rail: ["failed_on_rail"], meter_jump: ["meter_over_rating", "energy_mismatch"], meter_stuck: ["energy_mismatch"], soc_frozen: ["energy_mismatch"], missing_contact_off: ["missing_contact_off"], missing_drive_off: ["missing_drive_off"], missing_soc: ["no_soc"], duplicate_line: ["duplicate removed"] };
  const LABEL = { short_drop: "short contact losses", contact_lost: "contact lost for the rest of the stop", failed_off_rail: "failed to start: vehicle off the rail", failed_on_rail: "failed to start: on the rail, no contact", meter_over_rating: "meter reads more than the point can deliver", energy_mismatch: "meter and state of charge disagree", missing_contact_off: "missing CONTACT_OFF line", missing_drive_off: "missing end line", no_soc: "no vehicle state-of-charge report", "duplicate removed": "duplicate line removed" };
  const PLANT_LABEL = { short_drop: "Short contact losses", contact_lost: "Contact lost, not regained", off_rail: "Stopped off the rail", no_contact_on_rail: "No contact although on the rail", meter_jump: "Meter register jump", meter_stuck: "Meter register stuck", soc_frozen: "Vehicle state of charge frozen", missing_contact_off: "Missing CONTACT_OFF", missing_drive_off: "Missing DRIVE_OFF", missing_soc: "Missing state-of-charge reports", duplicate_line: "Duplicate line" };

  // ---------- Rendering ----------
  let SIM, LINES, RES, VIEW = "point", SEL = null;
  function evaluate() {
    const key = (s) => `${s.pt}|${s.veh}|${s.t0}`, byKey = Object.fromEntries(RES.sessions.map((s) => [key(s), s]));
    const rows = {}; let falseAlarms = [];
    for (const s of SIM) for (const f of s.faults) {
      const c = byKey[key(s)], found = f === "duplicate_line" ? RES.dups.some((d) => s.lines.includes(d)) : !!c && EXPECT[f].some((x) => c.flags.includes(x));
      const row = (rows[f] = rows[f] || { n: 0, found: 0 }); row.n++; if (found) row.found++;
    }
    const plantedKeys = new Set(SIM.filter((s) => s.faults.length && s.faults[0] !== "duplicate_line").map(key));
    falseAlarms = RES.sessions.filter((c) => c.flags.length && !plantedKeys.has(key(c)));
    return { rows, falseAlarms };
  }
  function strip(pt, h0) {
    const W = 660, H = 46, x = (t) => 4 + ((t - h0 * 3600) / (3 * 3600)) * (W - 8);
    let s = `<svg viewBox="0 0 ${W} ${H + 18}" width="100%" role="img" aria-label="Stops and contact at ${pt}"><rect x="4" y="8" width="${W - 8}" height="${H - 16}" fill="#f4f3ee"/>`;
    for (let k = 0; k <= 6; k++) s += `<text x="${4 + (k / 6) * (W - 8)}" y="${H + 12}" font-size="10.5" text-anchor="middle" fill="#5d6170">${clock(h0 * 3600 + k * 1800).slice(0, 5)}</text>`;
    for (const c of RES.sessions.filter((c) => c.pt === pt && c.t1 >= h0 * 3600 && c.t0 <= (h0 + 3) * 3600)) {
      const bad = c.flags.length > 0;
      s += `<rect x="${x(c.t0).toFixed(1)}" y="10" width="${Math.max(1.5, x(c.t1) - x(c.t0)).toFixed(1)}" height="${H - 20}" fill="${bad ? "#fbe7e5" : "#e3e1da"}" stroke="${bad ? "#b3261e" : "none"}" stroke-width="0.8"><title>${c.veh} ${clock(c.t0)} to ${clock(c.t1)}${bad ? ": " + c.flags.map((f) => LABEL[f]).join(", ") : ""}</title></rect>`;
      for (const [a, b] of c.iv) s += `<rect x="${x(a).toFixed(1)}" y="15" width="${Math.max(1, x(b) - x(a)).toFixed(1)}" height="${H - 30}" fill="#1f7a4d"/>`;
    }
    return s + "</svg>";
  }
  function table(group) {
    const G = {};
    for (const c of RES.sessions) {
      const k = c[group], g = (G[k] = G[k] || { stops: 0, onRail: 0, contact: 0, failed: 0, lost: 0, drops: 0, kwh: 0, mism: 0, unrec: 0 });
      g.stops++; g.onRail += c.onRail; g.contact += c.contact; g.lost += c.lost; g.drops += c.drops; g.kwh += c.kwh;
      if (!c.iv.length) g.failed++; if (c.flags.includes("energy_mismatch")) g.mism++; if (c.flags.includes("no_soc")) g.unrec++;
    }
    const keys = group === "pt" ? POINTS.map((p) => p.id) : VEH.map((v) => v.id);
    return `<table><tr><th>${group === "pt" ? "Charging point" : "Vehicle"}</th><th>Stops</th><th>Connection uptime</th><th>Failed connections</th><th>Contact drops</th><th>Minutes lost</th><th>Delivered kWh (meter)</th><th>Energy mismatches</th><th>Unreconciled</th></tr>${keys.filter((k) => G[k]).map((k) => { const g = G[k], up = 1 - g.lost / g.onRail;
      return `<tr><td><b>${k}</b><div class="note small">${group === "pt" ? esc(PT[k].where) + ", " + esc(PT[k].site) : esc(VH[k].type)}</div></td><td class="mono">${g.stops}</td><td class="mono"><span class="pill ${up >= 0.97 ? "good" : up >= 0.9 ? "warn" : "bad"}">${(100 * up).toFixed(1)}%</span></td><td class="mono">${g.failed}</td><td class="mono">${g.drops}</td><td class="mono">${mins(g.lost)}</td><td class="mono">${g.kwh.toFixed(1)}</td><td class="mono">${g.mism}</td><td class="mono">${g.unrec}</td></tr>`; }).join("")}</table>`;
  }
  function render() {
    const cfg = { tol: +document.getElementById("elr-tol").value, eff: +document.getElementById("elr-eff").value, floor: 0.5 };
    document.getElementById("elr-tol-v").textContent = cfg.tol; document.getElementById("elr-eff-v").textContent = cfg.eff.toFixed(2);
    RES = check(LINES, cfg);
    const C = RES.sessions, tot = (f) => C.reduce((a, c) => a + f(c), 0), up = 1 - tot((c) => c.lost) / tot((c) => c.onRail);
    const failed = C.filter((c) => !c.iv.length).length, lost = tot((c) => c.lost), flagged = C.filter((c) => c.flags.length);
    const rawOn = LINES.filter((l) => l.includes(" CONTACT_ON ")).length, rawStops = LINES.filter((l) => / (PARK|LANE_ENTER) /.test(l)).length;
    document.getElementById("elr-stats").innerHTML = [
      ["Connection uptime", `${(100 * up).toFixed(2)}%`, `share of time on the rail in contact, allowing 20 s per stop to connect and disconnect; all ${C.length} stops`],
      ["Failed connections", `${failed}`, `stops with no contact at all (raw log: ${rawStops} stop lines, ${rawOn} CONTACT_ON lines)`],
      ["Minutes lost", `${mins(lost)}`, `time on the rail without contact, beyond a 20 s handshake allowance`],
    ].map(([l, v, n]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="note">${n}</div></div>`).join("");
    const E = evaluate();
    document.getElementById("elr-plant").innerHTML = `<table><tr><th>Planted fault</th><th>Planted</th><th>Found by the checker</th><th>Expected flag</th></tr>${Object.keys(PLANT_LABEL).filter((f) => E.rows[f]).map((f) => `<tr><td>${PLANT_LABEL[f]}</td><td class="mono">${E.rows[f].n}</td><td><span class="pill ${E.rows[f].found === E.rows[f].n ? "good" : "bad"}">${E.rows[f].found}/${E.rows[f].n}</span></td><td class="small">${EXPECT[f].map((x) => LABEL[x]).join(" or ")}</td></tr>`).join("")}<tr><td><b>Flags on sessions with nothing planted</b></td><td></td><td><span class="pill ${E.falseAlarms.length ? "warn" : "good"}">${E.falseAlarms.length}</span></td><td class="small">${E.falseAlarms.length ? "raise the tolerance or check the efficiency assumption" : "none at these settings"}</td></tr></table>`;
    document.getElementById("elr-tabs").innerHTML = [["point", "Per charging point"], ["veh", "Per vehicle"]].map(([k, l]) => `<button data-k="${k}" class="${VIEW === k ? "on" : ""}">${l}</button>`).join("");
    document.querySelectorAll("#elr-tabs button").forEach((b) => (b.onclick = () => { VIEW = b.dataset.k; render(); }));
    document.getElementById("elr-table").innerHTML = table(VIEW === "point" ? "pt" : "veh");
    const pt = document.getElementById("elr-pt").value, h0 = +document.getElementById("elr-h").value;
    document.getElementById("elr-strip").innerHTML = strip(pt, h0) + `<div class="small note">Grey: vehicle on the rail. Green: contact. Red outline: the checker flagged the stop. Hover a stop for details.</div>`;
    document.getElementById("elr-list").innerHTML = flagged.map((c, i) => `<div class="case fail" data-i="${i}" style="cursor:pointer"><div class="row" style="justify-content:space-between"><span><b class="mono">${c.pt}</b> · ${c.veh} · ${clock(c.t0)} to ${clock(c.t1)} · ${mins(c.onRail)} min on the rail</span><span>${c.flags.map((f) => `<span class="pill ${/failed|lost|mismatch|over/.test(f) ? "bad" : "warn"}">${LABEL[f]}</span>`).join(" ")}</span></div>
      <div class="meta">contact ${mins(c.contact)} min${c.drops ? ` · ${c.drops} drop${c.drops > 1 ? "s" : ""}, ${c.dropSec} s` : ""} · lost ${mins(c.lost)} min · offset ${c.offset} mm · meter ${c.kwh.toFixed(2)} kWh${c.vehKwh !== null ? ` · vehicle ${c.vehKwh.toFixed(2)} kWh vs expected ${c.expKwh.toFixed(2)} kWh` : ""}</div>
      ${SEL === i ? `<pre>${esc(c.lines.join("\n"))}</pre>` : ""}</div>`).join("") + (RES.dups.length ? `<div class="case"><b>${RES.dups.length} duplicate lines removed</b><pre>${esc(RES.dups.join("\n"))}</pre></div>` : "");
    document.querySelectorAll("#elr-list .case[data-i]").forEach((d) => (d.onclick = () => { SEL = SEL === +d.dataset.i ? null : +d.dataset.i; render(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    SIM = simulate(); LINES = emit(SIM);
    document.getElementById("elr-pt").innerHTML = POINTS.map((p) => `<option value="${p.id}">${p.id} (${esc(p.where)})</option>`).join("");
    document.getElementById("elr-h").innerHTML = [0, 3, 6, 9, 12, 15, 18, 21].map((h) => `<option value="${h}"${h === 6 ? " selected" : ""}>${clock(h * 3600).slice(0, 5)} to ${clock((h + 3) * 3600).slice(0, 5)}</option>`).join("");
    ["elr-tol", "elr-eff", "elr-pt", "elr-h"].forEach((id) => (document.getElementById(id).oninput = render));
    document.getElementById("elr-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["# Synthetic charging logs, invented sites and vehicles\n" + LINES.join("\n")], { type: "text/plain" })); a.download = "charging-session-logs.txt"; a.click(); };
    render();
  });
})();
