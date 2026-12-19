/* Damp and mould alert test set (demo). Sixteen synthetic sensor histories (one heating season, hourly temperature,
   relative humidity and battery voltage) from flats, offices and schools, with traps planted on purpose and a hand
   label for each: the real cause and the window in which an alert should fire. Three alert engines run on the same
   readings day by day (no look-ahead) and are scored on true alerts, false alarms, sensor faults routed to a check,
   days of warning on leaks, and building types they were not tuned on. Mould risk uses real psychrometrics: the Magnus
   saturation formula and a surface temperature factor for the coldest corner. Every building, sensor and number is
   invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DAYS = 120, HRS = DAYS * 24, TAU = 2 * Math.PI;
  // Saturation vapour pressure over water in hPa (Magnus form, coefficients 6.112 / 17.62 / 243.12).
  const psat = (t) => 6.112 * Math.exp(17.62 * t / (243.12 + t));
  const MON = [["Nov", 30], ["Dec", 31], ["Jan", 31], ["Feb", 28]];
  const dateOf = (d) => { let m = 0; while (m < 3 && d >= MON[m][1]) { d -= MON[m][1]; m++; } return `${d + 1} ${MON[m][0]}`; };
  const dayLbl = (d) => (d == null ? "never" : `day ${d + 1} (${dateOf(d)})`);
  const SUN = 6; // synthetic calendar: day index 0 is a Monday, so d % 7 === 6 is a Sunday
  const HOLIDAY = (d) => d >= 51 && d <= 63; // school Christmas break, 22 Dec to 3 Jan

  // Outdoor weather from one invented station: a cooling trend into January, day-to-day weather swings, a daily cycle.
  const W = (() => {
    const r = rng(41), T = new Float64Array(HRS), P = new Float64Array(HRS); let a = 0, b = 0;
    for (let d = 0; d < DAYS; d++) {
      a = 0.75 * a + gauss(r) * 1.4; b = 0.6 * b + gauss(r) * 3;
      const seas = d < 80 ? 6.5 - 5.5 * d / 80 : 1 + 0.03 * (d - 80);
      for (let h = 0; h < 24; h++) { const t = seas + a + 1.6 * Math.sin((h - 9) / 24 * TAU); const rh = Math.min(98, 86 + b - 5 * Math.sin((h - 9) / 24 * TAU)); T[d * 24 + h] = t; P[d * 24 + h] = rh / 100 * psat(t); }
    }
    return { T, P };
  })();

  // Indoor state generators: temperature (°C) and moisture excess dp = indoor minus outdoor vapour pressure (hPa).
  const home = (Tset, dp0) => (d, h) => ({ T: Tset + 0.4 * Math.sin((h - 12) / 24 * TAU), dp: dp0 + (h >= 17 && h < 21 ? 1.2 : 0) + (h >= 22 || h < 7 ? 0.4 : 0) });
  const office = (d, h) => { const occ = d % 7 < 5 && h >= 8 && h < 17; return { T: occ ? 21.5 : 18.5, dp: occ ? 2.5 : 1.0 }; };
  const school = (d, h) => { if (HOLIDAY(d) || d % 7 >= 5) return { T: 16, dp: 0.6 }; const occ = h >= 8 && h < 15; return { T: occ ? 21 : 17.5, dp: occ ? 4 : 1.0 }; };
  const plus = (f, extra) => (d, h, to) => { const s = f(d, h, to); return { T: s.T, dp: s.dp + extra(d, h) }; };

  // The test set. `truth` is the hand label: cause, whether a damp alert is wanted, onset, the latest acceptable alert
  // day, and for slow problems the day damage would become visible. Engines never see `truth`, `indoor` or `trap`.
  const H = [
    { id: "H01", type: "Social housing flat", stair: "Block 9 stairwell A", room: "Living room", f: 0.75, trap: "Healthy flat", indoor: home(21, 3), truth: { alert: false, cause: "none" } },
    { id: "H02", type: "Social housing flat", stair: "Block 9 stairwell A", room: "Living room", f: 0.72, trap: "Healthy flat, slightly cooler", indoor: home(20.5, 3.4), truth: { alert: false, cause: "none" } },
    { id: "H03", type: "Social housing flat", stair: "Block 9 stairwell A", room: "Hallway", f: 0.74, trap: "Sensor mounted beside the shower door",
      indoor: plus(home(22, 3), (d, h) => { const s = d % 7 >= 5 ? 10 : 7; return h === s ? 14 : h === s + 1 ? 6 : h === s + 2 ? 2 : 0; }), sensorFault: "placement", truth: { alert: false, cause: "sensor placement" } },
    { id: "H04", type: "Social housing flat", stair: "Block 9 stairwell A", room: "Living room", f: 0.7, trap: "Laundry dried indoors every Sunday",
      indoor: plus(home(21, 3.2), (d, h) => ((d % 7 === SUN && h >= 10) || (d % 7 === 0 && d > 0 && h < 8) ? 4.5 : 0)), truth: { alert: false, cause: "none (short behaviour peaks)" } },
    { id: "H05", type: "Social housing flat", stair: "Block 9 stairwell A", room: "Bedroom", f: 0.72, trap: "Window left open for 12 days in January",
      indoor: (d, h, to) => (d >= 63 && d <= 74 ? { T: to + 0.45 * (20 - to), dp: 0.3 } : home(20, 3.2)(d, h)), truth: { alert: false, cause: "none (open window)" } },
    { id: "H06", type: "Rental flat", stair: "Rental house 4", room: "Bedroom", f: 0.62, trap: "Bedroom kept at 15 °C, door shut at night",
      indoor: (d, h) => ({ T: 15 + 0.3 * Math.sin((h - 12) / 24 * TAU), dp: h >= 22 || h < 8 ? 5.5 : 3.5 }), truth: { alert: true, cause: "behaviour", onset: 0, by: 14 } },
    { id: "H07", type: "Social housing flat", stair: "Block 9 stairwell A", room: "Living room", f: 0.74, trap: "Battery dying from day 31, humidity reading drifts up",
      indoor: home(21, 3), drift: { from: 29, rate: 0.3 }, battery: { from: 29, rate: 0.0075 }, sensorFault: "battery", truth: { alert: false, cause: "sensor battery" } },
    { id: "H08", type: "Rental flat", stair: "Rental house 4", room: "Bedroom", f: 0.72, trap: "Sensor moved to the basement on day 71, platform still says bedroom",
      indoor: (d, h, to) => (d >= 70 ? { T: 10.5 + 0.25 * (to - 2), dp: 2.8 } : home(20.5, 3.4)(d, h)), sensorFault: "moved", truth: { alert: false, cause: "sensor moved" } },
    { id: "H09", type: "Social housing flat", stair: "Block 9 stairwell A", room: "Living room", f: 0.72, trap: "Slow leak behind the bathroom wall from day 21",
      indoor: plus(home(21, 3), (d) => (d >= 20 ? 0.07 * (d - 19) : 0)), truth: { alert: true, cause: "leak or construction", onset: 20, by: 80, damage: 100 } },
    ...[["H10", 0.65], ["H11", 0.66], ["H12", 0.68]].map(([id, f]) => ({ id, type: "Social housing flat", stair: "Block 12 stairwell B", room: "Living room", f, trap: "Shared exhaust fan for the stairwell fails on day 41",
      indoor: plus(home(21, 3), (d) => (d >= 40 ? 4.5 * Math.min(1, (d - 40) / 4) : 0)), truth: { alert: true, cause: "ventilation", onset: 40, by: 50, damage: 75 } })),
    { id: "H13", type: "Office", stair: "Office block 2", room: "Open-plan office", f: 0.8, trap: "Healthy office, ventilation off at night and weekends", indoor: office, truth: { alert: false, cause: "none" } },
    { id: "H14", type: "Office", stair: "Office block 2", room: "Meeting room by the kitchenette", f: 0.78, trap: "Dripping pipe under the kitchenette from day 31",
      indoor: plus(office, (d) => (d >= 30 ? Math.min(6, 0.1 * (d - 30)) : 0)), truth: { alert: true, cause: "leak or construction", onset: 30, by: 60, damage: 105 } },
    { id: "H15", type: "School", stair: "School hall 1", room: "Classroom 3", f: 0.6, trap: "Healthy classroom with a two-week Christmas break", indoor: school, truth: { alert: false, cause: "none" } },
    { id: "H16", type: "School", stair: "School hall 1", room: "Classroom 7", f: 0.58, trap: "Roof leak after a storm on day 86",
      indoor: plus(school, (d) => (d >= 85 ? 3.5 : 0)), truth: { alert: true, cause: "leak or construction", onset: 85, by: 92, damage: 105 } },
  ];
  const TUNED = (h) => /flat/i.test(h.type); // the engines below were tuned on flats only
  const POS = H.filter((h) => h.truth.alert), NEG = H.filter((h) => !h.truth.alert);

  // Simulate the sensor: true air state, then what the sensor reports (noise, drift, battery).
  H.forEach((hd, k) => {
    const r = rng(100 + k * 7), T = new Float64Array(HRS), RH = new Float64Array(HRS), V = new Float64Array(DAYS), trueSurf = new Float64Array(DAYS);
    let e = 0;
    for (let d = 0; d < DAYS; d++) {
      V[d] = +(3.02 - 0.0004 * d - (hd.battery && d > hd.battery.from ? hd.battery.rate * (d - hd.battery.from) : 0) + gauss(r) * 0.004).toFixed(3);
      let ss = 0;
      for (let h = 0; h < 24; h++) {
        const i = d * 24 + h; e = 0.8 * e + gauss(r) * 0.25;
        const s = hd.indoor(d, h, W.T[i]); const ps = psat(s.T); const pin = Math.min(ps, W.P[i] + Math.max(0, s.dp + e));
        ss += Math.min(100, 100 * pin / psat(W.T[i] + hd.f * (s.T - W.T[i])));
        const drift = hd.drift ? Math.max(0, d - hd.drift.from) * hd.drift.rate : 0;
        T[i] = +(s.T + gauss(r) * 0.15).toFixed(1);
        RH[i] = +Math.min(100, Math.max(0, 100 * pin / ps + gauss(r) * 0.8 + drift)).toFixed(1);
      }
      trueSurf[d] = ss / 24; // what the coldest corner of the room the platform believes in really experiences
    }
    hd.obs = { T, RH, V }; hd.trueSurf = trueSurf;
  });

  // What every engine may compute from readings + metadata + outdoor weather, per day (only data up to that day).
  function features(hd) {
    const D = [];
    for (let d = 0; d < DAYS; d++) {
      let rh = 0, mx = 0, t = 0, surf = 0, dp = 0; const dps = [], rhs = [];
      for (let h = 0; h < 24; h++) {
        const i = d * 24 + h, ti = hd.obs.T[i], ri = hd.obs.RH[i];
        const pin = ri / 100 * psat(ti), ts = W.T[i] + hd.f * (ti - W.T[i]);
        rh += ri; mx = Math.max(mx, ri); t += ti; surf += Math.min(100, 100 * pin / psat(ts)); dp += pin - W.P[i]; dps.push(pin - W.P[i]); rhs.push(ri);
      }
      const srt = dps.slice().sort((a, b) => a - b), top4 = srt.slice(-4).reduce((a, b) => a + b, 0) / 4, med = (srt[11] + srt[12]) / 2;
      D.push({ rh: rh / 24, rhMax: mx, t: t / 24, surf: surf / 24, dp: dp / 24, peak: (top4 - med) / Math.max(0.5, dp / 24), v: hd.obs.V[d], rhs, tOut: W.T.slice(d * 24, d * 24 + 24).reduce((a, b) => a + b, 0) / 24 });
    }
    return D;
  }
  H.forEach((hd) => (hd.F = features(hd)));
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const roll = (hd, d, key, n) => mean(hd.F.slice(Math.max(0, d - n + 1), d + 1).map((x) => x[key]));
  const RISK = 80; // simplified placeholder: 7-day mean surface RH at or above 80 % counts as mould risk

  // Cause from the readings: cold room or short peaks point to behaviour; several flats in one stairwell point to
  // ventilation; high all day in one room points to a leak or the construction.
  function cause(hd, d, neighbourFlag) {
    if (roll(hd, d, "t", 7) < 18) return "behaviour";
    if (roll(hd, d, "peak", 7) > 0.8) return "behaviour";
    const nb = H.filter((o) => o !== hd && o.stair === hd.stair && neighbourFlag(o, d)).length;
    return nb >= 2 ? "ventilation" : "leak or construction";
  }
  function slope(ys) { const n = ys.length, mx = (n - 1) / 2, my = mean(ys); let sxy = 0, sxx = 0, syy = 0; ys.forEach((y, i) => { sxy += (i - mx) * (y - my); sxx += (i - mx) ** 2; syy += (y - my) ** 2; }); const b = sxy / sxx; return { b, r2: syy ? (sxy * sxy) / (sxx * syy) : 0 }; }
  const surfHigh = (o, d) => d >= 6 && roll(o, d, "surf", 7) >= RISK - 5;
  const trend = (o, d) => { if (d < 27) return false; const ys = o.F.slice(d - 27, d + 1).map((x) => x.dp); const s = slope(ys); return s.b >= 0.035 && s.r2 >= 0.5 && mean(ys.slice(-7)) - mean(ys.slice(0, 7)) >= 1.0; };

  const ENGINES = {
    "v1 fixed thresholds": (hd) => {
      let run = 0, cold = 0;
      for (let i = 0; i < HRS; i++) {
        run = hd.obs.RH[i] >= 60 ? run + 1 : 0; cold = hd.obs.T[i] < 16 ? cold + 1 : 0;
        if (run >= 4 || cold >= 24) return { alert_day: Math.floor(i / 24), cause: "not given", sensor_check: false };
      }
      return { alert_day: null, cause: null, sensor_check: false };
    },
    "v2 surface mould risk": (hd) => {
      for (let d = 6; d < DAYS; d++) if (roll(hd, d, "surf", 7) >= RISK) return { alert_day: d, cause: cause(hd, d, surfHigh), sensor_check: false };
      return { alert_day: null, cause: null, sensor_check: false };
    },
    "v3 risk + sensor checks + trend": (hd) => {
      for (let d = 6; d < DAYS; d++) {
        const F = hd.F;
        // Sensor checks first: a flagged sensor is routed to maintenance and its damp alarms are held.
        const vs = F.slice(Math.max(0, d - 13), d + 1).map((x) => x.v);
        if (d >= 13 && (slope(vs).b < -0.003 || F[d].v < 2.7)) return { alert_day: null, cause: "sensor battery", sensor_check: true, check_day: d };
        let spiky = 0;
        for (let k = d - 6; k <= d; k++) { const r = F[k].rhs; for (let h = 2; h < 21; h++) if (r[h] - r[h - 2] >= 20 && r[h] - r[h + 3] >= 15) { spiky++; break; } }
        if (spiky >= 5) return { alert_day: null, cause: "sensor placement", sensor_check: true, check_day: d };
        if (d >= 12 && roll(hd, d, "t", 5) < mean(F.slice(d - 12, d - 5).map((x) => x.t)) - 5) return { alert_day: null, cause: "sensor moved", sensor_check: true, check_day: d };
        if (roll(hd, d, "surf", 7) >= RISK) return { alert_day: d, cause: cause(hd, d, (o, k) => surfHigh(o, k) || trend(o, k)), sensor_check: false };
        if (trend(hd, d)) return { alert_day: d, cause: cause(hd, d, (o, k) => surfHigh(o, k) || trend(o, k)), sensor_check: false };
      }
      return { alert_day: null, cause: null, sensor_check: false };
    },
  };
  const RUNS = Object.fromEntries(Object.entries(ENGINES).map(([n, f]) => [n, Object.fromEntries(H.map((hd) => [hd.id, f(hd)]))]));

  // Scoring against the hand labels.
  const isSensor = (hd) => !!hd.sensorFault;
  function judge(hd, o) {
    const t = hd.truth, a = o && o.alert_day != null && o.alert_day !== "" ? +o.alert_day : null, chk = !!(o && o.sensor_check);
    if (t.alert) {
      if (a == null) return { ok: false, kind: "missed", why: `no alert; should fire by ${dayLbl(t.by)}` };
      if (a < t.onset) return { ok: false, kind: "early", why: `fired ${dayLbl(a)}, before the problem began` };
      const causeOk = String(o.cause || "").toLowerCase() === t.cause;
      if (a > t.by) return { ok: false, kind: "late", why: `fired ${dayLbl(a)}, ${a - t.by} days after the deadline`, causeOk };
      return { ok: true, kind: "on time", why: `fired ${dayLbl(a)}${causeOk ? "" : `, but cause "${o.cause}" instead of "${t.cause}"`}`, causeOk };
    }
    if (a != null) return { ok: false, kind: "false alarm", why: `damp alarm ${dayLbl(a)}; real cause: ${t.cause}` };
    if (isSensor(hd)) return chk ? { ok: true, kind: "routed", why: `sent to a sensor check (${o.cause || "no reason"})` } : { ok: false, kind: "quiet, fault unseen", why: "no alarm, but the faulty sensor was never flagged" };
    return chk ? { ok: true, kind: "unneeded check", why: `quiet, but a sensor check was raised (${o.cause || ""})` } : { ok: true, kind: "quiet", why: "stayed quiet" };
  }
  function score(run) {
    const J = Object.fromEntries(H.map((hd) => [hd.id, judge(hd, run[hd.id])]));
    const leaks = POS.filter((hd) => hd.truth.damage && hd.truth.cause === "leak or construction");
    const warn = leaks.map((hd) => { const o = run[hd.id]; return o && o.alert_day != null && +o.alert_day >= hd.truth.onset ? hd.truth.damage - +o.alert_day : null; });
    const caught = warn.filter((w) => w != null);
    // Fully right: on time with the right cause, quiet with no needless check, or a faulty sensor sent to a check.
    const okIn = (arr) => arr.filter((hd) => { const j = J[hd.id]; return j.kind === "on time" ? j.causeOk : j.kind === "quiet" || j.kind === "routed"; }).length;
    return {
      J, onTime: POS.filter((hd) => J[hd.id].kind === "on time").length, late: POS.filter((hd) => J[hd.id].kind === "late").length,
      falseAlarms: NEG.filter((hd) => J[hd.id].kind === "false alarm").length + POS.filter((hd) => J[hd.id].kind === "early").length,
      routed: H.filter((hd) => isSensor(hd) && J[hd.id].kind === "routed").length, unneeded: H.filter((hd) => J[hd.id].kind === "unneeded check").length,
      causeOk: POS.filter((hd) => J[hd.id].causeOk).length, caughtN: POS.filter((hd) => J[hd.id].kind === "on time" || J[hd.id].kind === "late").length,
      warnDays: caught.length ? mean(caught) : null, leaksCaught: caught.length, leaksN: leaks.length,
      tuned: okIn(H.filter(TUNED)), tunedN: H.filter(TUNED).length, unseen: okIn(H.filter((hd) => !TUNED(hd))), unseenN: H.filter((hd) => !TUNED(hd)).length,
    };
  }

  // Chart: daily mean room RH (reading), daily max RH, computed surface RH at the coldest corner, indoor and outdoor
  // temperature; shaded window where an alert is wanted; markers where each engine fired.
  const COL = ["#b3261e", "#c08a2c", "#2f5bea"];
  function chart(hd) {
    const Wd = 680, Ht = 300, L = 40, R = 40, T0 = 14, B = 28, x = (d) => L + d / (DAYS - 1) * (Wd - L - R), y = (v) => T0 + (1 - v / 100) * (Ht - T0 - B), yt = (v) => T0 + (1 - (v + 5) / 30) * (Ht - T0 - B);
    const line = (vals, sc, col, w, dash) => `<path d="${vals.map((v, d) => `${d ? "L" : "M"}${x(d).toFixed(1)},${sc(v).toFixed(1)}`).join("")}" fill="none" stroke="${col}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
    let s = `<svg viewBox="0 0 ${Wd} ${Ht}" width="100%" role="img" aria-label="Sensor history for ${hd.id}">`;
    const t = hd.truth;
    if (t.alert) s += `<rect x="${x(t.onset)}" y="${T0}" width="${x(t.by) - x(t.onset)}" height="${Ht - T0 - B}" fill="#e3f4ea"/>` + (t.damage ? `<line x1="${x(t.damage)}" x2="${x(t.damage)}" y1="${T0}" y2="${Ht - B}" stroke="#1f7a4d" stroke-dasharray="4 3"/><text x="${x(t.damage) + 3}" y="${T0 + 10}" font-size="10" fill="#1f7a4d">damage visible</text>` : "");
    for (let v = 0; v <= 100; v += 20) s += `<line x1="${L}" x2="${Wd - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}%</text>`;
    for (let v = -5; v <= 25; v += 10) s += `<text x="${Wd - R + 5}" y="${yt(v) + 4}" font-size="10" fill="#8b93a7">${v}°</text>`;
    s += `<line x1="${L}" x2="${Wd - R}" y1="${y(RISK)}" y2="${y(RISK)}" stroke="#b3261e" stroke-dasharray="2 3"/>`;
    [0, 30, 61, 92].forEach((d, i) => (s += `<text x="${x(d)}" y="${Ht - 10}" font-size="10" fill="#5d6170">1 ${MON[i][0]}</text>`));
    s += line(hd.F.map((f) => f.tOut), yt, "#c9ccd6", 1.2) + line(hd.F.map((f) => f.t), yt, "#8b93a7", 1.4, "5 3");
    s += line(hd.F.map((f) => f.rhMax), y, "#b9c7f5", 1) + line(hd.F.map((f) => f.rh), y, "#2f5bea", 1.8) + line(hd.F.map((f) => f.surf), y, "#17181c", 2.2);
    Object.keys(RUNS).forEach((n, i) => { const o = RUNS[n][hd.id]; const d = o.alert_day != null ? o.alert_day : o.check_day; if (d == null) return; const xx = x(d), yy = T0 + 4 + i * 11;
      s += `<path d="M${xx - 5},${yy - 4}L${xx + 5},${yy - 4}L${xx},${yy + 4}Z" fill="${o.alert_day != null ? COL[i] : "#fff"}" stroke="${COL[i]}" stroke-width="1.5"><title>${esc(n)}: ${o.alert_day != null ? "damp alert" : "sensor check"} ${dayLbl(d)}</title></path>`; });
    s += "</svg>";
    const key = (c, txt, dash) => `<span><span style="display:inline-block;width:14px;height:0;border-top:2px ${dash ? "dashed" : "solid"} ${c};vertical-align:middle"></span> ${txt}</span>`;
    return s + `<div class="row small" style="gap:12px">${key("#17181c", "surface RH, coldest corner (computed)")}${key("#2f5bea", "room RH reading, daily mean")}${key("#b9c7f5", "daily max")}${key("#8b93a7", "indoor °C", 1)}${key("#c9ccd6", "outdoor °C")}${key("#b3261e", "80 % line", 1)}</div>
      <div class="row small" style="gap:12px;margin-top:4px">${Object.keys(RUNS).map((n, i) => `<span><span style="color:${COL[i]}">▼</span> ${esc(n)} (filled: damp alert, hollow: sensor check)</span>`).join("")}${t.alert ? '<span><span style="display:inline-block;width:12px;height:10px;background:#e3f4ea"></span> alert wanted</span>' : ""}</div>`;
  }

  const pill = (j) => `<span class="pill ${j.ok ? (j.kind === "unneeded check" ? "warn" : "good") : j.kind === "late" ? "warn" : "bad"}">${esc(j.kind)}</span>`;
  function scoreTable(scores) {
    const n = Object.keys(scores);
    const row = (lbl, f, note) => `<tr><td>${lbl}${note ? `<div class="note small">${note}</div>` : ""}</td>${n.map((k) => `<td class="mono">${f(scores[k])}</td>`).join("")}</tr>`;
    return `<div class="tablewrap"><table><tr><th>Metric</th>${n.map((k) => `<th>${esc(k)}</th>`).join("")}</tr>
      ${row("True alerts, on time", (s) => `${s.onTime}/${POS.length}`, "inside the hand-marked window")}
      ${row("Late alerts", (s) => s.late)}
      ${row("False damp alarms", (s) => `${s.falseAlarms}/${NEG.length}`, "on histories that should stay quiet")}
      ${row("Sensor faults sent to a check", (s) => `${s.routed}/${H.filter(isSensor).length}`, "placement, battery, moved")}
      ${row("Unneeded sensor checks", (s) => s.unneeded)}
      ${row("Cause right", (s) => `${s.causeOk}/${s.caughtN}`, "of alerts on real problems")}
      ${row("Days of warning before leak damage", (s) => (s.warnDays == null ? "none caught" : `${s.warnDays.toFixed(1)} <span class="note">(${s.leaksCaught}/${s.leaksN} leaks)</span>`), "mean over leaks it caught")}
      ${row("Fully right on flats (tuned on)", (s) => `${s.tuned}/${s.tunedN}`, "on time with the right cause, quiet, or sensor sent to a check")}
      ${row("Fully right on offices and schools (not tuned on)", (s) => `${s.unseen}/${s.unseenN}`)}</table></div>`;
  }
  function caseTable(run, J) {
    return `<div class="tablewrap"><table><tr><th>History</th><th>Hand label</th><th>Engine output</th><th>Verdict</th></tr>${H.map((hd) => { const o = run[hd.id] || {}, j = J[hd.id];
      return `<tr><td><b>${hd.id}</b> ${esc(hd.trap)}<div class="note small">${esc(hd.type)} · ${esc(hd.room)} · ${TUNED(hd) ? "tuned on" : "not tuned on"}</div></td>
        <td class="small">${hd.truth.alert ? `alert by ${dayLbl(hd.truth.by)}<br>cause: ${esc(hd.truth.cause)}` : `no damp alert<br>${esc(hd.truth.cause)}`}</td>
        <td class="small mono">${o.alert_day != null && o.alert_day !== "" ? `alert ${dayLbl(+o.alert_day)}<br>cause: ${esc(o.cause)}` : o.sensor_check ? `sensor check: ${esc(o.cause)}` : "quiet"}</td><td>${pill(j)}<div class="small">${esc(j.why)}</div></td></tr>`; }).join("")}</table></div>`;
  }

  function render() {
    const sel = document.getElementById("cld-h"), hd = H[+sel.value];
    const scores = Object.fromEntries(Object.keys(RUNS).map((n) => [n, score(RUNS[n])]));
    document.getElementById("cld-score").innerHTML = scoreTable(scores);
    const ver = document.getElementById("cld-ver").value;
    const t = hd.truth, peak = Math.max(...hd.F.map((f) => f.surf));
    document.getElementById("cld-chart").innerHTML = `<div class="label">${hd.id} · ${esc(hd.type)} · ${esc(hd.stair)} · platform room: ${esc(hd.room)}</div>${chart(hd)}
      <div class="grid3" style="margin-top:10px"><div class="card"><div class="label">Planted trap</div><div class="small">${esc(hd.trap)}</div></div>
      <div class="card"><div class="label">Hand label</div><div class="small">${t.alert ? `Alert wanted from ${dayLbl(t.onset)} to ${dayLbl(t.by)}. Cause: ${esc(t.cause)}.${t.damage ? ` Damage visible ${dayLbl(t.damage)}.` : ""}` : `No damp alert. ${esc(t.cause)}.`}</div></div>
      <div class="card"><div class="label">Computed from readings</div><div class="small">Corner temperature factor ${hd.f.toFixed(2)} · highest daily surface RH ${peak.toFixed(0)} % · lowest battery ${Math.min(...hd.obs.V).toFixed(2)} V</div></div></div>`;
    document.getElementById("cld-cases").innerHTML = caseTable(RUNS[ver], scores[ver].J);
  }
  function scoreOwn() {
    const out = document.getElementById("cld-own");
    let run; try { run = JSON.parse(document.getElementById("cld-ta").value); } catch (e) { out.innerHTML = `<p class="err">Not valid JSON: ${esc(e.message)}</p>`; return; }
    if (!run || typeof run !== "object") { out.innerHTML = '<p class="err">Expected an object keyed by history id.</p>'; return; }
    const s = score(run);
    out.innerHTML = scoreTable({ "Your engine": s }) + `<div style="margin-top:10px">${caseTable(run, s.J)}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("cld-h").innerHTML = H.map((hd, i) => `<option value="${i}">${hd.id} · ${esc(hd.trap)}</option>`).join("");
    document.getElementById("cld-ver").innerHTML = Object.keys(RUNS).map((n) => `<option>${esc(n)}</option>`).join("");
    document.getElementById("cld-h").oninput = render; document.getElementById("cld-ver").oninput = render;
    document.getElementById("cld-ta").value = JSON.stringify(RUNS["v2 surface mould risk"], null, 1);
    document.getElementById("cld-run").onclick = scoreOwn;
    render();
  });
})();
