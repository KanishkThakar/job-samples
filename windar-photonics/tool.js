/* Turbine performance monitoring test set (demo). One synthetic year of 10-minute LiDAR and SCADA records for six
   turbines of three invented types, with events planted on purpose: yaw misalignment of three sizes, icing, logged and
   unlogged curtailment, data dropouts, a drifting SCADA clock and wake from a neighbour. The generator keeps the true
   lost energy of every period; a monitoring pipeline with switchable checks finds losses, estimates energy and raises
   alarms, and a scorer compares each monitoring version with the truth, split by turbine type and season.
   All data and turbine types are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const DAYS = 365, SPD = 144, N = DAYS * SPD, RHO0 = 1.225;
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dayDate = (d) => new Date(Date.UTC(2025, 0, 1 + d));
  const dayLabel = (d) => { const x = dayDate(d); return `${x.getUTCDate()} ${MON[x.getUTCMonth()]}`; };
  const doy = (m, dd) => Math.round((Date.UTC(2025, m - 1, dd) - Date.UTC(2025, 0, 1)) / 864e5);
  const season = (d) => { const m = dayDate(d).getUTCMonth(); return m === 11 || m < 2 ? "Winter" : m < 5 ? "Spring" : m < 8 ? "Summer" : "Autumn"; };
  const SEASONS = ["Winter", "Spring", "Summer", "Autumn"];
  const TYPES = {
    K23: { name: "K23", rated: 2300, vin: 3, vr: 12.0 },
    K36: { name: "K36", rated: 3600, vin: 3, vr: 11.5 },
    K42: { name: "K42", rated: 4200, vin: 3, vr: 11.0 },
  };
  // Reference power curve at 1.225 kg/m³: cubic between cut-in and rated with a smooth knee, cut-out at 25 m/s.
  function curve(T, v) {
    if (!(v >= T.vin) || v >= 25) return 0;
    const x = (v * v * v - T.vin ** 3) / (T.vr ** 3 - T.vin ** 3);
    return T.rated * x / Math.pow(1 + Math.pow(x, 8), 0.125);
  }
  const TURB = [
    { id: "T01", type: "K23", bias: 0.01 },
    { id: "T02", type: "K23", bias: -0.02, wake: [250, 290], by: "T01" },
    { id: "T03", type: "K36", bias: 0.0 },
    { id: "T04", type: "K36", bias: 0.02 },
    { id: "T05", type: "K42", bias: -0.01, wake: [60, 100], by: "T06" },
    { id: "T06", type: "K42", bias: 0.015 },
  ];
  const ti = (id) => TURB.findIndex((t) => t.id === id);

  // ---------- planted events (the answer key) ----------
  const EVENTS = [
    { kind: "yaw", fault: true, t: "T01", d0: doy(3, 10), d1: doy(5, 5), deg: 7, what: "Yaw misalignment 7°" },
    { kind: "yaw", fault: true, t: "T04", d0: doy(6, 18), d1: doy(9, 2), deg: 12, what: "Yaw misalignment 12° after maintenance (vane refitted with an offset)" },
    { kind: "yaw", fault: true, t: "T06", d0: doy(10, 1), d1: doy(12, 31), deg: 3, what: "Yaw misalignment 3°" },
    ...TURB.map((T) => ({ kind: "icing", fault: true, t: T.id, d0: doy(1, 20), d1: doy(1, 24), f: 0.7, what: "Iced blades, farm-wide cold spell" })),
    ...["T05", "T06"].map((id) => ({ kind: "icing", fault: true, t: id, d0: doy(12, 8), d1: doy(12, 9), f: 0.6, what: "Iced blades on the two K42 units" })),
    ...[[3, 3], [3, 4], [4, 15], [9, 9], [9, 10], [10, 21]].flatMap(([m, dd]) => TURB.map((T) => ({ kind: "curtail", fault: false, t: T.id, d0: doy(m, dd), d1: doy(m, dd), h: [10, 18], cap: 0.5, logged: true, what: "Grid curtailment to 50%, logged as a setpoint" }))),
    { kind: "curtail", fault: false, t: "T03", d0: doy(11, 3), d1: doy(11, 12), h: [22, 6], cap: 0.7, logged: false, what: "Night-time cap to 70%, not logged" },
    { kind: "gap", fault: false, t: "T02", d0: doy(2, 14), d1: doy(2, 15), src: "scada", what: "SCADA power tag missing during a storm" },
    { kind: "gap", fault: false, t: "T05", d0: doy(10, 28), d1: doy(10, 28), src: "scada", what: "SCADA power tag missing in high wind" },
    { kind: "gap", fault: false, t: "T04", d0: doy(8, 18), d1: doy(8, 20), src: "lidar", what: "LiDAR readings missing in heavy rain (during the yaw fault)" },
    { kind: "gap", fault: false, t: "T01", d0: doy(11, 20), d1: doy(11, 20), src: "lidar", what: "LiDAR readings missing in high wind" },
    { kind: "clock", fault: false, t: "T03", d0: doy(7, 1), d1: DAYS - 1, what: "SCADA clock drifts from 0 to 30 min behind the LiDAR clock" },
    { kind: "wake", fault: false, t: "T02", d0: 0, d1: DAYS - 1, what: "Wake from T01 when the wind is from 250° to 290°" },
    { kind: "wake", fault: false, t: "T05", d0: 0, d1: DAYS - 1, what: "Wake from T06 when the wind is from 60° to 100°" },
  ];

  // ---------- generator ----------
  function build() {
    const r = rng(9031);
    const gauss = () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    // Farm-level weather.
    const vFarm = new Float32Array(N), dir = new Float32Array(N), temp = new Float32Array(N);
    let zs = 0, zf = 0, zt = 0, dd = 240;
    const phS = Math.exp(-1 / (SPD * 1.5)), phF = Math.exp(-1 / 3), phT = Math.exp(-1 / (SPD * 3));
    for (let t = 0; t < N; t++) {
      const day = t / SPD, hour = (t % SPD) / 6;
      zs = phS * zs + Math.sqrt(1 - phS * phS) * gauss(); zf = phF * zf + Math.sqrt(1 - phF * phF) * gauss(); zt = phT * zt + Math.sqrt(1 - phT * phT) * gauss();
      const m = 8.4 + 1.6 * Math.cos(2 * Math.PI * (day - 15) / 365);
      vFarm[t] = Math.max(0.2, m * Math.exp(0.36 * zs - 0.065) * (1 + 0.07 * zf));
      dd += 0.004 * (240 - dd) + 2.2 * gauss(); dir[t] = ((dd % 360) + 360) % 360;
      temp[t] = 8.5 - 8 * Math.cos(2 * Math.PI * (day - 20) / 365) + 3 * zt + 1.8 * Math.sin(2 * Math.PI * (hour - 9) / 24);
    }
    const inEv = (e, t) => { const d = Math.floor(t / SPD); if (d < e.d0 || d > e.d1) return false; if (!e.h) return true; const h = (t % SPD) / 6; return e.h[0] < e.h[1] ? h >= e.h[0] && h < e.h[1] : h >= e.h[0] || h < e.h[1]; };
    for (const e of EVENTS.filter((x) => x.kind === "icing")) for (let t = e.d0 * SPD; t < (e.d1 + 1) * SPD; t++) temp[t] = Math.min(temp[t], -2.5 + 0.8 * Math.sin(t / 9));
    const tdat = TURB.map((T, i) => {
      const ty = TYPES[T.type], evs = EVENTS.filter((e) => e.t === T.id);
      const lw = new Float32Array(N), ld = new Float32Array(N), wk = new Float32Array(N), P = new Float32Array(N), Ph = new Float32Array(N), nw = new Float32Array(N), sp = new Float32Array(N), fl = new Uint8Array(N), yawT = new Float32Array(N);
      const cut = new Float32Array(N), tags = new Uint8Array(N); // bit 1 curtailed, 2 power missing, 4 lidar missing, 8 waked
      let zi = 0;
      for (let t = 0; t < N; t++) {
        zi = 0.6 * zi + 0.8 * gauss();
        let v = vFarm[t] * (1 + T.bias) * (1 + 0.03 * zi), wakeI = 0;
        if (T.wake) { const c = (T.wake[0] + T.wake[1]) / 2, hw = (T.wake[1] - T.wake[0]) / 2, off = Math.abs(dir[t] - c); if (off < hw) { wakeI = 1 - off / hw; v *= 1 - 0.2 * wakeI; tags[t] |= 8; } }
        let yaw = 0, ice = 1, cap = ty.rated, logged = 0, anem = 1;
        for (const e of evs) {
          if (!inEv(e, t)) continue;
          if (e.kind === "yaw") yaw = e.deg;
          if (e.kind === "icing") { ice = e.f; anem = 0.85; }
          if (e.kind === "curtail") { cap = e.cap * ty.rated; logged = e.logged ? 1 : 0; tags[t] |= 1; }
        }
        const rho = 101325 / (287.05 * (temp[t] + 273.15)), vn = v * Math.cbrt(rho / RHO0);
        const eps = 1 + 0.025 * gauss(), wakeF = 1 - 0.07 * wakeI;
        Ph[t] = Math.min(cap, curve(ty, vn) * eps * wakeF);
        const unc = curve(ty, vn * Math.cos(yaw * Math.PI / 180)) * eps * wakeF * ice;
        P[t] = Math.min(cap, unc); cut[t] = unc - P[t];
        lw[t] = v * (1 + 0.01 * gauss()); ld[t] = yaw + 4 * gauss(); wk[t] = Math.max(0, wakeI * 0.2 + 0.01 * gauss());
        nw[t] = (0.93 * v + 0.3 + 0.25 * gauss()) * anem; sp[t] = cap; fl[t] = logged; yawT[t] = yaw;
      }
      // Dropouts.
      for (const e of evs.filter((x) => x.kind === "gap")) for (let t = e.d0 * SPD; t < (e.d1 + 1) * SPD; t++) {
        if (e.src === "scada" && lw[t] > 10.5) { tags[t] |= 2; }
        if (e.src === "lidar" && (lw[t] > 11 || e.t === "T04") && r() < 0.8) { tags[t] |= 4; }
      }
      // SCADA channels as logged: shifted by the clock drift where there is one (linear interpolation).
      const drift = evs.find((x) => x.kind === "clock");
      const lag = new Float32Array(N); // minutes the SCADA clock is behind
      if (drift) for (let t = drift.d0 * SPD; t < N; t++) lag[t] = 30 * (t - drift.d0 * SPD) / (N - drift.d0 * SPD);
      const shift = (x, t) => { const s = t - lag[t] / 10, a = Math.floor(s), f = s - a; if (a < 0 || a + 1 >= N) return x[Math.max(0, Math.min(N - 1, a))]; return x[a] * (1 - f) + x[a + 1] * f; };
      const sP = new Float32Array(N), sW = new Float32Array(N), sT = new Float32Array(N), sSp = new Float32Array(N), sFl = new Uint8Array(N);
      for (let t = 0; t < N; t++) {
        sP[t] = tags[t] & 2 ? NaN : (lag[t] ? shift(P, t) : P[t]); sW[t] = lag[t] ? shift(nw, t) : nw[t]; sT[t] = lag[t] ? shift(temp, t) : temp[t];
        const tt = lag[t] ? Math.max(0, Math.round(t - lag[t] / 10)) : t; sSp[t] = sp[tt]; sFl[t] = fl[tt];
        if (tags[t] & 4) { lw[t] = NaN; ld[t] = NaN; wk[t] = NaN; }
      }
      return { T, ty, lidar: { ws: lw, dir: ld, wake: wk }, scada: { P: sP, ws: sW, temp: sT, setp: sSp, flag: sFl }, truth: { P, Ph, cut, yaw: yawT, tags, lag } };
    });
    // True lost energy for every planted event (MWh), from the generator's own healthy and actual power.
    const gold = EVENTS.map((e, k) => {
      const D = tdat[ti(e.t)]; let lost = 0;
      if (e.kind !== "wake" && e.kind !== "clock" && e.kind !== "gap") for (let t = e.d0 * SPD; t < (e.d1 + 1) * SPD; t++) if (inEv(e, t)) lost += e.kind === "curtail" ? D.truth.cut[t] : D.truth.Ph[t] - D.truth.P[t];
      return { ...e, k, lostMWh: lost / 6 / 1000 };
    });
    return { tdat, gold, dir };
  }

  // ---------- monitoring pipeline ----------
  const PRESETS = {
    v1: { label: "v1 SCADA power curve", ref: "scada", density: false, curtail: "none", gaps: "zero", align: false, yaw: false, wake: false, scale: false, cause: false },
    v2: { label: "v2 LiDAR power curve", ref: "lidar", density: true, curtail: "flag", gaps: "pair", align: false, yaw: false, wake: false, scale: false, cause: false },
    v3: { label: "v3 LiDAR with checks", ref: "lidar", density: true, curtail: "flat", gaps: "pair", align: true, yaw: true, wake: true, scale: true, cause: true },
  };
  const lagCache = new Map();
  // Clock check: per turbine and 14-day block, find the SCADA delay (in minutes) that best lines SCADA wind up with LiDAR wind.
  function estimateLags(D) {
    if (lagCache.has(D)) return lagCache.get(D);
    const B = 14 * SPD, out = new Float32Array(N), blocks = [];
    for (let b0 = 0; b0 < N; b0 += B) {
      const b1 = N - (b0 + B) < B / 2 ? N : b0 + B; let best = 0, bestC = -2; // a short tail joins the last block
      for (let L = -40; L <= 40; L += 2) {
        let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, n = 0;
        for (let t = b0 + 8; t < b1 - 8; t += 2) {
          const x = D.lidar.ws[t]; const s = t + L / 10, a = Math.floor(s), f = s - a; const y = D.scada.ws[a] * (1 - f) + D.scada.ws[a + 1] * f;
          if (!(x === x) || !(y === y)) continue; n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
        }
        const c = (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
        if (c > bestC) { bestC = c; best = L; }
      }
      if (Math.abs(best) < 4) best = 0; // below the noise of this check
      blocks.push({ d0: b0 / SPD, lag: best }); for (let t = b0; t < b1; t++) out[t] = best;
      if (b1 === N) break;
    }
    const res = { lag: out, blocks }; lagCache.set(D, res); return res;
  }
  function runMonitor(data, o, thr) {
    const days = [], events = [];
    data.tdat.forEach((D, i) => {
      const ty = D.ty, R = ty.rated, lg = o.align ? estimateLags(D).lag : null;
      const at = (x, t) => { if (!lg || !lg[t]) return x[t]; const s = t + lg[t] / 10, a = Math.floor(s), f = s - a; if (a < 0 || a + 1 >= N) return x[t]; return x[a] * (1 - f) + x[a + 1] * f; };
      const atN = (x, t) => (!lg || !lg[t] ? x[t] : x[Math.min(N - 1, Math.max(0, Math.round(t + lg[t] / 10)))]);
      const row = [];
      for (let d = 0; d < DAYS; d++) {
        let sP = 0, sE = 0, nPR = 0, loss = 0, nValid = 0, nMiss = 0, nWake = 0, tSum = 0, tN = 0; const dirs = [];
        for (let t = d * SPD; t < (d + 1) * SPD; t++) {
          let P = at(D.scada.P, t); const temp = at(D.scada.temp, t);
          let v = o.ref === "lidar" ? D.lidar.ws[t] : (at(D.scada.ws, t) - 0.3) / 0.93;
          if (temp === temp) { tSum += temp; tN++; }
          if (!(v === v)) { nMiss++; continue; }
          if (v > 20) continue; // storm hysteresis near cut-out: outside the curve this check trusts
          if (!(P === P)) { if (o.gaps === "pair") { nMiss++; continue; } P = 0; }
          if (o.density) v *= Math.cbrt(101325 / (287.05 * (temp + 273.15)) / RHO0);
          const E = curve(ty, v);
          if (o.curtail !== "none" && atN(D.scada.flag, t)) continue;
          if (o.curtail === "flat" && P < 0.97 * R && E > 1.1 * P && P > 0) {
            const p1 = at(D.scada.P, Math.max(0, t - 1)), p2 = at(D.scada.P, Math.min(N - 1, t + 1));
            if (Math.abs(p1 - P) < 0.002 * R || Math.abs(p2 - P) < 0.002 * R) continue;
          }
          if (o.wake && D.lidar.wake[t] > 0.05) { nWake++; continue; }
          nValid++; loss += E - P;
          if (E > 0.05 * R) { sP += P; sE += E; nPR++; }
          if (o.yaw && v > 5 && v < 12 && D.lidar.dir[t] === D.lidar.dir[t]) dirs.push(D.lidar.dir[t]);
        }
        const pr = nPR >= 24 && sE >= 0.1 * R * SPD ? sP / sE : null; // no verdict on days with too little wind
        const scale = o.scale && nValid ? (nValid + nMiss + nWake) / nValid : 1;
        row.push({ d, pr, dirs, lossMWh: Math.max(0, loss) * scale / 6 / 1000, temp: tN ? tSum / tN : null });
      }
      // Yaw check: median LiDAR wind direction relative to the nacelle over a 3-day window.
      for (let d = 0; d < DAYS; d++) {
        const x = row[d], pool = o.yaw ? [].concat(d ? row[d - 1].dirs : [], x.dirs, d + 1 < DAYS ? row[d + 1].dirs : []).sort((a, b) => a - b) : [];
        x.yawEst = pool.length >= 48 && x.dirs.length >= 12 ? pool[pool.length >> 1] : null;
        x.alarm = (x.pr !== null && x.pr < 1 - thr) || (x.yawEst !== null && Math.abs(x.yawEst) >= 2);
        x.verdict = x.pr !== null || x.yawEst !== null;
      }
      for (const x of row) delete x.dirs;
      days.push(row);
      // Merge alarm days into events; days without a verdict (too little wind) do not break an event.
      let cur = null;
      for (let d = 0; d < DAYS; d++) {
        const x = row[d];
        if (x.alarm) { if (!cur) cur = { i, t: D.T.id, d0: d, d1: d, days: [] }; cur.d1 = d; cur.days.push(d); }
        else if (cur && x.verdict) { events.push(cur); cur = null; }
      }
      if (cur) events.push(cur);
    });
    for (const e of events) {
      const rows = e.days.map((d) => days[e.i][d]);
      e.estMWh = rows.reduce((s, x) => s + x.lossMWh, 0);
      const yawDays = rows.filter((x) => x.yawEst !== null && Math.abs(x.yawEst) >= 2), cold = rows.filter((x) => x.temp !== null && x.temp < 1).length;
      e.cause = !o.cause ? "underperformance" : yawDays.length * 2 >= rows.length ? "yaw" : cold * 2 >= rows.length ? "icing" : "underperformance";
      if (o.cause && e.cause === "yaw") { const ys = yawDays.map((x) => x.yawEst).sort((a, b) => a - b); e.yawDeg = ys[ys.length >> 1]; }
    }
    return { days, events, o };
  }

  // ---------- scorer ----------
  function score(data, res) {
    const faults = data.gold.filter((g) => g.fault);
    const ov = (e, g) => e.t === g.t && e.d0 <= g.d1 && e.d1 >= g.d0;
    const perFault = faults.map((g) => {
      const hits = res.events.filter((e) => ov(e, g));
      const est = hits.reduce((s, e) => s + e.days.filter((d) => d >= g.d0 && d <= g.d1).reduce((a, d) => a + res.days[e.i][d].lossMWh, 0), 0);
      return { g, found: hits.length > 0, causeOk: hits.some((e) => e.cause === g.kind), est };
    });
    const traps = data.gold.filter((g) => !g.fault && g.kind !== "wake");
    const fa = res.events.filter((e) => !faults.some((g) => ov(e, g))).map((e) => {
      const D = data.tdat[e.i]; let curt = 0, miss = 0, wake = 0, n = 0;
      for (const d of e.days) for (let t = d * SPD; t < (d + 1) * SPD; t++) { const tg = D.truth.tags[t]; n++; if (tg & 1) curt++; if (tg & 6) miss++; if (tg & 8) wake++; }
      const clock = traps.some((g) => g.kind === "clock" && ov(e, g));
      e.trap = curt ? "curtailment" : miss ? "data gap" : wake > n * 0.2 ? "wake" : clock && res.o.ref === "lidar" && !res.o.align ? "clock drift" : "no planted event (measurement noise)";
      return e;
    });
    const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
    const split = (key) => { const groups = {}; const add = (k) => (groups[k] = groups[k] || { faults: 0, found: 0, causeOk: 0, trueMWh: 0, estMWh: 0, fa: 0 });
      for (const f of perFault) { const k = key(f.g.t, f.g.d0); add(k); groups[k].faults++; groups[k].found += f.found; groups[k].causeOk += f.causeOk; groups[k].trueMWh += f.g.lostMWh; groups[k].estMWh += f.est; }
      for (const e of fa) { const k = key(e.t, e.d0); add(k); groups[k].fa++; } return groups; };
    return {
      faults: faults.length, found: sum(perFault, (f) => f.found), causeOk: sum(perFault, (f) => f.causeOk), trueMWh: sum(perFault, (f) => f.g.lostMWh), estMWh: sum(perFault, (f) => f.est),
      falseAlarms: fa.length, faDays: sum(fa, (e) => e.days.length), fa, perFault,
      byType: split((t) => TURB[ti(t)].type), bySeason: split((t, d) => season(d)),
    };
  }

  // ---------- UI ----------
  const memo = new Map();
  let DATA = null; const state = { ver: "v3", opts: { ...PRESETS.v3 }, thr: 0.03, turb: 3, month: 7 };
  const $ = (id) => document.getElementById(id);
  const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
  function timeline(res, sc) {
    const W = 2, L = 44, H = 13, rows = TURB.length, w = L + DAYS * W + 6, h = 22 + rows * (H * 2 + 8);
    let s = `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Planted events and monitoring alarms by turbine and day">`;
    for (let m = 0; m < 12; m++) { const x = L + doy(m + 1, 1) * W; s += `<line x1="${x}" y1="12" x2="${x}" y2="${h}" stroke="#e3e1da"/><text x="${x + 2}" y="10" font-size="9" fill="#5d6170">${MON[m]}</text>`; }
    TURB.forEach((T, i) => {
      const y = 18 + i * (H * 2 + 8);
      s += `<text x="0" y="${y + H}" font-size="10" fill="#17181c">${T.id}</text><text x="0" y="${y + H * 2 - 1}" font-size="8" fill="#5d6170">${T.type}</text>`;
      for (const g of DATA.gold.filter((g) => g.t === T.id && g.kind !== "wake")) {
        const col = g.fault ? "#b3261e" : g.kind === "curtail" ? "#8a5a00" : g.kind === "gap" ? "#5d6170" : "#c9b98f";
        s += `<rect x="${L + g.d0 * W}" y="${y}" width="${Math.max(W, (g.d1 - g.d0 + 1) * W)}" height="${H - 2}" fill="${col}" opacity="${g.kind === "clock" ? 0.35 : 0.85}"><title>${esc(g.what)} (${dayLabel(g.d0)} to ${dayLabel(g.d1)})</title></rect>`;
      }
      for (const e of res.events.filter((e) => e.t === T.id)) {
        const bad = sc.fa.includes(e);
        s += `<rect x="${L + e.d0 * W}" y="${y + H}" width="${(e.d1 - e.d0 + 1) * W}" height="${H - 2}" fill="${bad ? "#e0721b" : "#2f5bea"}"><title>${bad ? "False alarm" : "Alarm"} ${dayLabel(e.d0)} to ${dayLabel(e.d1)}: ${esc(e.cause)}, ${f1(e.estMWh)} MWh${bad ? " (" + esc(e.trap) + ")" : ""}</title></rect>`;
      }
    });
    return s + "</svg>";
  }
  function powerCurve(o) {
    const D = DATA.tdat[state.turb], ty = D.ty, R = ty.rated, d0 = doy(state.month + 1, 1), d1 = state.month === 11 ? DAYS : doy(state.month + 2, 1);
    const W = 520, H = 250, X = (v) => 40 + v / 25 * (W - 50), Y = (p) => H - 24 - p / R * (H - 40);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Power against reference wind speed">`;
    for (let v = 0; v <= 25; v += 5) s += `<line x1="${X(v)}" y1="10" x2="${X(v)}" y2="${H - 24}" stroke="#eee"/><text x="${X(v)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">${v}</text>`;
    s += `<text x="${W - 8}" y="${H - 8}" font-size="10" text-anchor="end" fill="#5d6170">m/s</text><text x="4" y="14" font-size="10" fill="#5d6170">kW</text><text x="4" y="${Y(R) + 4}" font-size="9" fill="#5d6170">${R}</text>`;
    const lg = o.align ? estimateLags(D).lag : null;
    const at = (x, t) => { if (!lg || !lg[t]) return x[t]; const s2 = t + lg[t] / 10, a = Math.floor(s2), f = s2 - a; return a + 1 < N ? x[a] * (1 - f) + x[a + 1] * f : x[t]; };
    let pts = "";
    for (let t = d0 * SPD; t < d1 * SPD; t += 3) {
      const P = at(D.scada.P, t), temp = at(D.scada.temp, t); let v = o.ref === "lidar" ? D.lidar.ws[t] : (at(D.scada.ws, t) - 0.3) / 0.93;
      if (!(v === v) || !(P === P)) continue; if (o.density) v *= Math.cbrt(101325 / (287.05 * (temp + 273.15)) / RHO0);
      const tg = D.truth.tags[t], fault = D.truth.yaw[t] > 0 || D.truth.P[t] < D.truth.Ph[t] - 1;
      const col = tg & 1 ? "#8a5a00" : fault ? "#b3261e" : tg & 8 ? "#c9b98f" : "#2f5bea";
      pts += `<circle cx="${X(Math.min(25, v)).toFixed(1)}" cy="${Y(P).toFixed(1)}" r="1.4" fill="${col}" opacity=".45"/>`;
    }
    let c = ""; for (let v = 0; v <= 25; v += 0.25) c += `${v ? "L" : "M"}${X(v).toFixed(1)},${Y(curve(ty, v)).toFixed(1)}`;
    return s + pts + `<path d="${c}" fill="none" stroke="#17181c" stroke-width="1.6"/></svg>`;
  }
  function render() {
    const o = state.opts, thr = state.thr;
    const res = runMonitor(DATA, o, thr), sc = score(DATA, res);
    // Comparison of all versions at the current threshold.
    const vers = Object.entries(PRESETS).map(([k, p]) => { const key = k + "|" + thr; if (!memo.has(key)) memo.set(key, score(DATA, runMonitor(DATA, p, thr))); return [p.label, memo.get(key)]; });
    if (state.ver === "custom") vers.push(["Custom (your switches)", sc]);
    $("wdp-cmp").innerHTML = `<div class="tablewrap"><table><tr><th>Monitoring version</th><th>Losses found (of ${sc.faults})</th><th>Cause right</th><th>Lost energy estimated vs true</th><th>False alarms</th></tr>${vers.map(([n, s]) => `<tr${(state.ver !== "custom" && n === PRESETS[state.ver].label) || (state.ver === "custom" && n.startsWith("Custom")) ? ' style="background:var(--accent-soft)"' : ""}><td><b>${esc(n)}</b></td><td>${s.found}</td><td>${s.causeOk}</td><td>${f1(s.estMWh)} of ${f1(s.trueMWh)} MWh (${Math.round(s.estMWh / s.trueMWh * 100)}%)</td><td>${s.falseAlarms} <span class="note">(${s.faDays} days)</span></td></tr>`).join("")}</table></div>`;
    $("wdp-time").innerHTML = timeline(res, sc) + `<div class="note">Top bar per turbine: planted events (<span style="color:#b3261e">■</span> faults, <span style="color:#8a5a00">■</span> curtailment, <span style="color:#5d6170">■</span> data gaps, <span style="color:#c9b98f">■</span> clock drift). Bottom bar: alarms from the selected version (<span style="color:#2f5bea">■</span> on a planted fault, <span style="color:#e0721b">■</span> false alarm). Hover for details. Wake is not drawn; it comes and goes with wind direction.</div>`;
    const tbl = (groups, order) => `<div class="tablewrap"><table><tr><th></th><th>Found</th><th>Cause right</th><th>Estimated vs true MWh</th><th>False alarms</th></tr>${order.filter((k) => groups[k]).map((k) => { const g = groups[k]; return `<tr><td><b>${k}</b></td><td>${g.found} of ${g.faults}</td><td>${g.causeOk}</td><td>${g.faults ? `${f1(g.estMWh)} of ${f1(g.trueMWh)}` : "·"}</td><td>${g.fa ? `<span class="pill warn">${g.fa}</span>` : "0"}</td></tr>`; }).join("")}</table></div>`;
    $("wdp-split").innerHTML = `<div class="grid2"><div><div class="label">By turbine type</div>${tbl(sc.byType, Object.keys(TYPES))}</div><div><div class="label">By season (event start)</div>${tbl(sc.bySeason, SEASONS)}</div></div>`;
    $("wdp-faults").innerHTML = `<div class="tablewrap" style="max-height:360px;overflow:auto"><table><tr><th>Planted fault</th><th>Turbine</th><th>Period</th><th>True lost energy</th><th>Selected version</th></tr>${sc.perFault.map((f) => `<tr><td>${esc(f.g.what)}</td><td>${f.g.t} <span class="note">${TURB[ti(f.g.t)].type}</span></td><td>${dayLabel(f.g.d0)} to ${dayLabel(f.g.d1)}</td><td>${f1(f.g.lostMWh)} MWh</td><td>${f.found ? `<span class="pill good">found</span> ${f1(f.est)} MWh${f.causeOk ? "" : ' <span class="note">cause not named</span>'}` : '<span class="pill bad">missed</span>'}</td></tr>`).join("")}</table></div>`;
    $("wdp-fa").innerHTML = sc.fa.length ? `<div class="tablewrap" style="max-height:300px;overflow:auto"><table><tr><th>False alarm</th><th>Turbine</th><th>Reported loss</th><th>What the turbine really had</th></tr>${sc.fa.map((e) => `<tr><td>${dayLabel(e.d0)}${e.d1 > e.d0 ? " to " + dayLabel(e.d1) : ""}</td><td>${e.t}</td><td>${f1(e.estMWh)} MWh, ${esc(e.cause)}</td><td>${esc(e.trap)}</td></tr>`).join("")}</table></div>` : '<p class="small"><span class="pill good">none</span> No alarms outside the planted faults.</p>';
    const lagInfo = o.align ? DATA.tdat.map((D) => { const b = estimateLags(D).blocks.filter((x) => x.lag); return b.length ? `${D.T.id}: SCADA ${b[0].lag} min behind from ${dayLabel(b[0].d0)}, ${b[b.length - 1].lag} min by ${dayLabel(b[b.length - 1].d0)}` : ""; }).filter(Boolean).join("; ") : "";
    $("wdp-lag").innerHTML = o.align ? `<p class="small">Clock check: ${lagInfo || "no offset found"}. SCADA channels are shifted back before they are paired with LiDAR.</p>` : "";
    $("wdp-pc").innerHTML = powerCurve(o) + `<div class="note">${TURB[state.turb].id} (${TURB[state.turb].type}), ${MON[state.month]}: SCADA power against the wind speed the selected version uses${o.density ? ", density-normalised" : ""}. Line: reference curve. <span style="color:#2f5bea">●</span> normal <span style="color:#b3261e">●</span> planted fault <span style="color:#8a5a00">●</span> curtailed <span style="color:#c9b98f">●</span> waked</div>`;
  }
  function syncOpts() {
    const o = state.opts;
    $("wdp-ref").value = o.ref; $("wdp-curt").value = o.curtail; $("wdp-gaps").value = o.gaps;
    for (const k of ["density", "align", "yaw", "wake", "scale", "cause"]) $("wdp-o-" + k).checked = o[k];
  }
  window.addEventListener("DOMContentLoaded", () => {
    DATA = build();
    $("wdp-ver").onchange = () => { state.ver = $("wdp-ver").value; if (PRESETS[state.ver]) { state.opts = { ...PRESETS[state.ver] }; syncOpts(); } render(); };
    const custom = () => { state.ver = "custom"; $("wdp-ver").value = "custom"; const o = state.opts; o.ref = $("wdp-ref").value; o.curtail = $("wdp-curt").value; o.gaps = $("wdp-gaps").value; for (const k of ["density", "align", "yaw", "wake", "scale", "cause"]) o[k] = $("wdp-o-" + k).checked; render(); };
    for (const id of ["wdp-ref", "wdp-curt", "wdp-gaps", "wdp-o-density", "wdp-o-align", "wdp-o-yaw", "wdp-o-wake", "wdp-o-scale", "wdp-o-cause"]) $(id).onchange = custom;
    const thr = () => { state.thr = +$("wdp-thr").value / 100; $("wdp-thr-v").textContent = $("wdp-thr").value + "%"; };
    $("wdp-thr").oninput = () => { thr(); render(); }; thr();
    $("wdp-turb").innerHTML = TURB.map((T, i) => `<option value="${i}" ${i === state.turb ? "selected" : ""}>${T.id} (${T.type})</option>`).join("");
    $("wdp-month").innerHTML = MON.map((m, i) => `<option value="${i}" ${i === state.month ? "selected" : ""}>${m} 2025</option>`).join("");
    $("wdp-turb").onchange = () => { state.turb = +$("wdp-turb").value; render(); };
    $("wdp-month").onchange = () => { state.month = +$("wdp-month").value; render(); };
    syncOpts(); render();
  });
})();
