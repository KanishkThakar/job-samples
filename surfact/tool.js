/* Temperature excursion detection test set (demo). Synthetic tracker traces for medical cases, pallets and trailers
   with events planted on purpose (real excursions of different speeds, door openings, defrost cycles, handling spikes,
   connectivity gaps, sensor placement). Each trace is labelled with whether and when the product was at risk, using a
   product-temperature model the alert versions never see. Alert versions run live (readings arrive late after a gap)
   and are scored on excursions caught, minutes of warning, false alarms and gap handling, by mode and season.
   All traces, routes and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const STEP = 2; // minutes between readings
  const PROFILES = { pharma: { name: "Pharma 2-8 °C", lo: 2, hi: 8, set: 5 }, chilled: { name: "Chilled food 0-4 °C", lo: 0, hi: 4, set: 2 } };
  const TAU = { "Medical case": 60, "Pallet": 150, "Trailer": 200 };   // true product lag (min), hidden from versions
  const TAU_EST = { "Medical case": 45, "Pallet": 120, "Trailer": 160 }; // lag a product-estimate version assumes
  const RISK_BEFORE = 240, RISK_AFTER = 120; // an alert episode counts for an excursion if it is active from 4 h before it starts to 2 h after it ends

  // ---------- Planted events ----------
  const doors = (first, every, n, dur, rise) => ({ k: "door", at: Array.from({ length: n }, (_, i) => first + i * every), dur, rise });
  const S = (id, mode, prof, season, start, hours, events, story) => ({ id, mode, prof, season, start, hours, events, story });
  const TRACES = [
    S("T01", "Medical case", "pharma", "Summer", 6, 8, [{ k: "handling", at: [8, 462], dur: 4, peak: 29 }, doors(60, 45, 8, 2, 6)], "Pharmacy round; tracker warmed in hand at dispatch and delivery scans"),
    S("T02", "Medical case", "pharma", "Summer", 7, 9, [{ k: "exposure", t0: 190, dur: 80, target: 26, kin: 8, kout: 10, label: "case left on a warm dock" }], "Fast real excursion: case left on a warm dock for 80 min"),
    S("T03", "Medical case", "pharma", "Winter", 6, 8, [{ k: "exposure", t0: 170, dur: 150, target: -4, kin: 25, kout: 15, label: "case in unheated cargo area" }], "Cold excursion: case rides in an unheated cargo area"),
    S("T04", "Medical case", "pharma", "Winter", 8, 7, [{ k: "handling", at: [6, 400], dur: 3, peak: 27 }, { k: "gap", t0: 150, dur: 90 }], "Dead zone of 90 min, nothing wrong with the product"),
    S("T05", "Medical case", "pharma", "Summer", 9, 10, [{ k: "gap", t0: 240, dur: 100 }, { k: "exposure", t0: 260, dur: 140, target: 19, kin: 20, kout: 12, label: "case in a hot van, cooling failed" }], "Real excursion that starts inside a 100 min dead zone"),
    S("T06", "Medical case", "pharma", "Winter", 7, 8, [doors(30, 36, 12, 3, 5), { k: "handling", at: [470], dur: 3, peak: 26 }], "Twelve drops before lunch, case opened at each"),
    S("T07", "Trailer", "pharma", "Summer", 4, 14, [{ k: "defrost", first: 120, every: 240, dur: 25, amp: 6 }], "Reefer defrost every 4 h"),
    S("T08", "Trailer", "pharma", "Summer", 5, 14, [{ k: "wall", offset: 1.8, solar: 3.2 }, { k: "defrost", first: 200, every: 300, dur: 20, amp: 4 }], "Tracker against the trailer wall on a sunny day"),
    S("T09", "Trailer", "pharma", "Winter", 4, 12, [{ k: "wall", offset: -3.6, solar: 0.6 }], "Tracker against the trailer wall on a cold night"),
    S("T10", "Trailer", "pharma", "Summer", 3, 16, [{ k: "creep", t0: 120, rate: 0.42 }, { k: "defrost", first: 150, every: 300, dur: 20, amp: 4 }], "Slow real rise: reefer losing capacity over a long leg"),
    S("T11", "Pallet", "chilled", "Summer", 5, 10, [doors(40, 35, 15, 3, 9)], "Grocery round, 15 back doors, pallet away from the door"),
    S("T12", "Pallet", "chilled", "Summer", 5, 10, [doors(40, 30, 14, 8, 11)], "Pallet by the door through 14 long stops: slow real warming"),
    S("T13", "Pallet", "chilled", "Winter", 6, 8, [{ k: "handling", at: [10, 300], dur: 4, peak: 25 }, doors(60, 50, 8, 3, 4)], "Scans at cross-dock plus door stops"),
    S("T14", "Pallet", "chilled", "Summer", 6, 12, [{ k: "exposure", t0: 300, dur: 70, target: 24, kin: 12, kout: 20, label: "pallet left on a sunny dock" }], "Fast real excursion: pallet left on a sunny dock for 70 min"),
    S("T15", "Pallet", "chilled", "Winter", 7, 9, [{ k: "gap", t0: 200, dur: 120 }], "Dead zone of 120 min, nothing wrong with the product"),
    S("T16", "Trailer", "chilled", "Summer", 2, 15, [{ k: "creep", t0: 90, rate: 0.36 }], "Slow real rise over a long chilled leg"),
    S("T17", "Trailer", "chilled", "Winter", 3, 14, [{ k: "defrost", first: 180, every: 240, dur: 25, amp: 5 }, { k: "gap", t0: 420, dur: 60 }], "Defrost cycles plus a 60 min dead zone"),
    S("T18", "Trailer", "chilled", "Summer", 4, 12, [{ k: "defrost", first: 100, every: 210, dur: 36, amp: 5 }], "Long defrost cycles of 36 min"),
    S("T19", "Trailer", "chilled", "Winter", 20, 13, [{ k: "creep", t0: 200, rate: -0.55 }], "Slow real fall: heating mode off on a freezing night"),
    S("T20", "Pallet", "chilled", "Summer", 7, 11, [{ k: "wall", offset: 1.2, solar: 2.8 }, doors(90, 80, 6, 3, 6)], "Tracker on the outside of the wrap, facing the wall"),
    S("T21", "Medical case", "pharma", "Summer", 13, 6, [], "Return leg, nothing planted (control)"),
    S("T22", "Trailer", "pharma", "Winter", 18, 10, [{ k: "exposure", t0: 330, dur: 200, target: -9, kin: 90, kout: 30, label: "reefer unit stopped" }], "Reefer unit stops on a freezing night"),
    S("T23", "Pallet", "chilled", "Winter", 6, 10, [{ k: "gap", t0: 260, dur: 130 }, { k: "exposure", t0: 280, dur: 100, target: -7, kin: 10, kout: 15, label: "pallet staged outside in frost" }], "Pallet staged outside in frost, inside a 130 min dead zone"),
    S("T24", "Trailer", "chilled", "Summer", 5, 14, [doors(120, 70, 8, 4, 8), { k: "defrost", first: 160, every: 240, dur: 25, amp: 4 }], "Eight drops plus defrost cycles"),
  ];
  const KIND = { door: "door openings", handling: "handling spikes", defrost: "defrost cycles", wall: "sensor placement", gap: "connectivity gap", creep: "slow real drift", exposure: "fast real excursion" };

  // ---------- Simulation: true air at the goods, product temperature (hidden label) and tracker readings ----------
  function simulate(T, seed) {
    const P = PROFILES[T.prof], n = T.hours * 60, r = rng(seed); const air = [], prod = [], art = [];
    let dev = 0, a = 0, pr = P.set; const phase = r() * 20;
    const ev = (k) => T.events.filter((e) => e.k === k);
    for (let t = 0; t <= n; t++) {
      // Exposures (doors, docks, unit failures) pull the air towards a target; it recovers when they end.
      let target = null, kin = 1.5;
      for (const e of ev("door")) for (const s of e.at) if (t >= s && t < s + e.dur) { target = P.set + e.rise; kin = 1.5; }
      for (const e of ev("exposure")) if (t >= e.t0 && t < e.t0 + e.dur) { target = e.target; kin = e.kin; }
      const ex = ev("exposure").find((e) => t >= e.t0 + e.dur && t < e.t0 + e.dur + 240); const kout = ex ? ex.kout : 3;
      dev += target !== null ? (target - P.set - dev) * (1 - Math.exp(-1 / kin)) : -dev * (1 - Math.exp(-1 / kout));
      let add = 0.35 * Math.sin(2 * Math.PI * (t + phase) / 22); // reefer or case cycling
      for (const e of ev("defrost")) for (let s = e.first; s < n; s += e.every) if (t >= s && t < s + e.dur) add += e.amp * Math.sin(Math.PI * (t - s) / e.dur);
      for (const e of ev("creep")) if (t > e.t0) add += e.rate * (t - e.t0) / 60;
      const A = P.set + dev + add; air.push(A);
      pr += (A - pr) / TAU[T.mode]; prod.push(pr);
      // Artifacts change the reading only: a warm hand during a scan, or the trailer wall.
      let at = null;
      for (const e of ev("handling")) for (const s of e.at) if (t >= s && t < s + e.dur) at = e.peak - A;
      a += at !== null ? (at - a) * (1 - Math.exp(-1 / 2.5)) : -a * (1 - Math.exp(-1 / 4));
      let wall = 0; const hr = (T.start + t / 60) % 24;
      for (const e of ev("wall")) wall += e.offset + (hr > 7 && hr < 19 ? e.solar * Math.sin(Math.PI * (hr - 7) / 12) : 0);
      art.push(a + wall);
    }
    const gaps = ev("gap").map((g) => ({ t0: g.t0, t1: g.t0 + g.dur }));
    const readings = [];
    for (let t = 0; t <= n; t += STEP) {
      const g = gaps.find((g) => t >= g.t0 && t < g.t1);
      readings.push({ t, v: +(air[t] + art[t] + 0.12 * gauss(r)).toFixed(2), arrive: g ? g.t1 : t });
    }
    // Label: the product is at risk while its modelled temperature is outside the profile range.
    let rs = -1, re = -1, peak = P.set;
    prod.forEach((p, t) => { if (p > P.hi || p < P.lo) { if (rs < 0) rs = t; re = t; } if (Math.abs(p - P.set) > Math.abs(peak - P.set)) peak = p; });
    return { ...T, P, n, air, prod, readings, gaps, risk: rs >= 0 ? { start: rs, end: re } : null, peak };
  }
  const DATA = TRACES.map((T, i) => simulate(T, 1000 + 37 * i));

  // ---------- Alert versions: one live rule with different settings ----------
  const VERSIONS = {
    "v1 Fixed threshold": { band: 0, delay: 0, est: false, horizon: 0, gap: 0, spike: false, note: "Alert on any reading outside the profile range." },
    "v2 Band +1 °C, 30 min": { band: 1, delay: 30, est: false, horizon: 0, gap: 0, spike: false, note: "Alert when readings stay more than 1 °C outside the range for 30 min (tuned to cut false alarms)." },
    "v3 Product estimate + forecast": { band: 0, delay: 0, est: true, horizon: 60, gap: 30, spike: true, note: "Drop isolated jumps over 3 °C, track a lagged product estimate per mode, alert if it is outside the range or its 60 min trend says it will be within 60 min; send a gap notice after 30 min of silence." },
  };
  function runVersion(tr, cfg) {
    const { lo, hi } = tr.P; const tau = TAU_EST[tr.mode];
    let E = null, prevT = null, lastAcc = null, hold = 0, outSince = null, on = false, offSince = null; const hist = []; const alerts = [], ends = [], notices = [];
    let lastArrive = 0;
    for (const rd of tr.readings) {
      if (cfg.gap > 0 && rd.arrive - lastArrive > cfg.gap) notices.push(lastArrive + cfg.gap);
      lastArrive = rd.arrive;
      let v = rd.v;
      if (cfg.spike && lastAcc !== null && Math.abs(v - lastAcc) > 3 && hold < 3) { hold++; continue; }
      hold = 0; lastAcc = v;
      if (cfg.est) { E = E === null ? v : E + (v - E) * (1 - Math.exp(-(rd.t - prevT) / tau)); v = E; hist.push([rd.t, E]); }
      prevT = rd.t;
      let out = v < lo - cfg.band || v > hi + cfg.band;
      if (cfg.est && cfg.horizon > 0) {
        const past = hist.find((h) => h[0] >= rd.t - 60);
        if (past && rd.t - past[0] >= 30) { const slope = (E - past[1]) / (rd.t - past[0]); const pred = E + slope * cfg.horizon; out = out || pred < lo || pred > hi; }
      }
      if (out) { if (outSince === null) outSince = rd.t; } else outSince = null;
      const cond = out && rd.t - outSince >= cfg.delay;
      if (cond) { offSince = null; if (!on) { alerts.push(rd.arrive); on = true; } }
      else if (on) { if (offSince === null) offSince = rd.t; if (rd.t - offSince >= 20) { on = false; ends.push(offSince); } }
    }
    if (on) ends.push(tr.n);
    return { alerts, ends, notices };
  }

  // ---------- Scoring ----------
  function score(outs) {
    const per = DATA.map((tr) => {
      const o = outs[tr.id] || { alerts: [], notices: [] };
      // An alert episode runs from its start until it clears; pasted alerts without an end are instants.
      const sp = (o.alerts || []).map((s, i) => [s, o.ends && o.ends[i] !== undefined ? Math.max(s, o.ends[i]) : s]).sort((a, b) => a[0] - b[0]); const al = sp.map((x) => x[0]);
      let hit = [], fa = al;
      if (tr.risk) { const lo = tr.risk.start - RISK_BEFORE, hi = tr.risk.end + RISK_AFTER; const ov = (x) => x[0] <= hi && x[1] >= lo; hit = sp.filter(ov).map((x) => x[0]); fa = sp.filter((x) => !ov(x)).map((x) => x[0]); }
      const warn = hit.length ? tr.risk.start - hit[0] : null;
      const gapsNoticed = tr.gaps.filter((g) => (o.notices || []).some((x) => x >= g.t0 && x <= g.t1)).length;
      const riskInGap = tr.risk && tr.gaps.some((g) => tr.risk.start < g.t1 && tr.risk.end >= g.t0);
      return { tr, alerts: al, hit, fa, warn, caught: !!(tr.risk && hit.length), gapsNoticed, riskInGap, notices: o.notices || [] };
    });
    const sum = (rows) => {
      const risk = rows.filter((p) => p.tr.risk), caught = risk.filter((p) => p.caught), ws = caught.map((p) => p.warn).sort((a, b) => a - b);
      const hours = rows.reduce((s, p) => s + p.tr.hours, 0), fa = rows.reduce((s, p) => s + p.fa.length, 0);
      return { n: rows.length, risk: risk.length, caught: caught.length, inTime: caught.filter((p) => p.warn >= 0).length, median: ws.length ? (ws.length % 2 ? ws[(ws.length - 1) / 2] : (ws[ws.length / 2 - 1] + ws[ws.length / 2]) / 2) : null, fa, faTraces: rows.filter((p) => p.fa.length).length, per100h: 100 * fa / hours, hours, gaps: rows.reduce((s, p) => s + p.tr.gaps.length, 0), gapsNoticed: rows.reduce((s, p) => s + p.gapsNoticed, 0), gapRisk: rows.filter((p) => p.riskInGap).length, gapRiskCaught: rows.filter((p) => p.riskInGap && p.caught).length };
    };
    return { per, all: sum(per), sum };
  }
  const fmtW = (w) => (w === null ? "" : w >= 0 ? `${Math.round(w)} min early` : `${Math.round(-w)} min late`);
  const clock = (tr, m) => { const x = (tr.start * 60 + m) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(Math.round(x % 60)).padStart(2, "0")}`; };

  // ---------- Chart ----------
  function chart(p) {
    const tr = p.tr, W = 860, H = 280, L = 40, R = 12, T = 26, B = 30;
    const vals = tr.readings.map((r) => r.v).concat(tr.prod, [tr.P.lo - 1, tr.P.hi + 1]);
    const lo = Math.floor(Math.min(...vals)), hi = Math.ceil(Math.max(...vals));
    const x = (m) => L + (m / tr.n) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Temperature trace ${tr.id}">`;
    for (const g of tr.gaps) s += `<rect x="${x(g.t0)}" y="${T}" width="${x(g.t1) - x(g.t0)}" height="${H - T - B}" fill="#e9e7e0"/><text x="${x(g.t0) + 3}" y="${H - B - 4}" font-size="10" fill="#5d6170">no signal, uploaded at ${clock(tr, g.t1)}</text>`;
    if (tr.risk) s += `<rect x="${x(tr.risk.start)}" y="${T}" width="${Math.max(2, x(tr.risk.end) - x(tr.risk.start))}" height="${H - T - B}" fill="#f8dcd8" opacity=".75"/><text x="${x(tr.risk.start) + 3}" y="${T + 11}" font-size="10" fill="#b8433a">product at risk</text>`;
    const step = hi - lo > 16 ? 5 : hi - lo > 8 ? 2 : 1;
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`;
    for (const v of [tr.P.lo, tr.P.hi]) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#b8433a" stroke-dasharray="5 4"/>`;
    for (let m = 0; m <= tr.n; m += 120) s += `<text x="${x(m)}" y="${H - 10}" font-size="10" text-anchor="middle" fill="#5d6170">${clock(tr, m)}</text>`;
    s += `<path d="${tr.readings.map((r, i) => `${i ? "L" : "M"}${x(r.t).toFixed(1)},${y(r.v).toFixed(1)}`).join("")}" fill="none" stroke="#2f5bea" stroke-width="1.4"/>`;
    s += `<path d="${tr.prod.filter((_, i) => i % 2 === 0).map((v, i) => `${i ? "L" : "M"}${x(2 * i).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="#c08a2c" stroke-width="2.2" stroke-dasharray="6 3"/>`;
    for (const a of p.alerts) { const ok = p.hit.includes(a); s += `<path d="M${x(a)},${T - 2} l-6,-10 h12 z" fill="${ok ? "#4f8a63" : "#b8433a"}"/><line x1="${x(a)}" x2="${x(a)}" y1="${T}" y2="${H - B}" stroke="${ok ? "#4f8a63" : "#b8433a"}" stroke-width="1" opacity=".6"/>`; }
    for (const g of p.notices) s += `<circle cx="${x(g)}" cy="${T - 8}" r="5" fill="#fff" stroke="#5d6170" stroke-width="1.5"/>`;
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:14px;height:2px;background:#2f5bea;vertical-align:middle"></span> tracker reading (what versions see, live)</span><span><span style="display:inline-block;width:14px;height:0;border-top:2px dashed #c08a2c;vertical-align:middle"></span> modelled product temperature (label only)</span><span style="color:#4f8a63">▼ alert on an excursion</span><span style="color:#b8433a">▼ false alarm</span><span>○ gap notice</span></div>`;
  }

  // ---------- Rendering ----------
  const $ = (id) => document.getElementById(id);
  let CUR = "v3 Product estimate + forecast", SEL = "T05", OWN = null;
  function customCfg() { return { band: +$("srf-band").value, delay: +$("srf-delay").value, est: $("srf-est").checked, horizon: +$("srf-hor").value, gap: +$("srf-gap").value, spike: $("srf-spike").checked }; }
  function outsFor(name) {
    if (name === "__own") return OWN || {};
    const cfg = name === "__custom" ? customCfg() : VERSIONS[name];
    return Object.fromEntries(DATA.map((tr) => [tr.id, runVersion(tr, cfg)]));
  }
  function render() {
    $("srf-band-v").textContent = $("srf-band").value; $("srf-delay-v").textContent = $("srf-delay").value; $("srf-hor-v").textContent = $("srf-hor").value; $("srf-gap-v").textContent = +$("srf-gap").value ? $("srf-gap").value + " min" : "off";
    const names = Object.keys(VERSIONS);
    $("srf-tabs").innerHTML = names.map((n) => `<button class="${n === CUR ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${CUR === "__custom" ? "on" : ""}" data-n="__custom">Your settings</button><button class="${CUR === "__own" ? "on" : ""}" data-n="__own">Paste my own alerts</button>`;
    $("srf-custom").style.display = CUR === "__custom" ? "" : "none";
    const outs = outsFor(CUR); const sc = score(outs); const a = sc.all;
    $("srf-note").textContent = CUR === "__own" ? (OWN ? "Scoring the alerts you pasted." : "Paste alerts as JSON below and press Score.") : CUR === "__custom" ? "One live rule with your settings." : VERSIONS[CUR].note;
    // Compare all built-in versions side by side.
    const cmpRows = names.concat(["__custom"]).concat(OWN ? ["__own"] : []).map((n) => { const s = score(outsFor(n)).all; return `<tr${n === CUR ? ' style="background:var(--accent-soft)"' : ""}><td>${n === "__custom" ? "Your settings" : n === "__own" ? "Pasted alerts" : esc(n)}</td><td class="mono">${s.caught}/${s.risk}</td><td class="mono">${s.inTime}</td><td class="mono">${fmtW(s.median)}</td><td class="mono">${s.fa}</td><td class="mono">${s.per100h.toFixed(1)}</td><td class="mono">${s.gapsNoticed}/${s.gaps}</td><td class="mono">${s.gapRiskCaught}/${s.gapRisk}</td></tr>`; }).join("");
    $("srf-cmp").innerHTML = `<table><tr><th>Version</th><th>Excursions caught</th><th>Caught before risk</th><th>Median warning</th><th>False alarms</th><th>per 100 h</th><th>Gaps with a notice</th><th>Excursions in a gap caught</th></tr>${cmpRows}</table>`;
    $("srf-stats").innerHTML = `<div class="card"><div class="label">Excursions caught</div><div class="stat">${a.caught}/${a.risk}</div><div class="note">${a.inTime} before the product was at risk; median ${fmtW(a.median) || "n/a"}.</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat">${a.fa} <small>on ${a.faTraces} of ${a.n} traces</small></div><div class="note">${a.per100h.toFixed(1)} per 100 monitored hours (${a.hours} h in the set).</div></div>
      <div class="card"><div class="label">Connectivity gaps</div><div class="stat">${a.gapsNoticed}/${a.gaps} <small>noticed live</small></div><div class="note">${a.gapRiskCaught} of ${a.gapRisk} excursions that started in a gap caught after upload.</div></div>`;
    // Split by mode and season.
    const groups = [["Medical case", (p) => p.tr.mode === "Medical case"], ["Pallet", (p) => p.tr.mode === "Pallet"], ["Trailer", (p) => p.tr.mode === "Trailer"], ["Summer", (p) => p.tr.season === "Summer"], ["Winter", (p) => p.tr.season === "Winter"]];
    $("srf-split").innerHTML = `<table><tr><th>Split</th><th>Traces</th><th>Caught</th><th>Median warning</th><th>False alarms</th><th>per 100 h</th></tr>${groups.map(([g, f]) => { const s = sc.sum(sc.per.filter(f)); return `<tr><td>${g}</td><td class="mono">${s.n}</td><td class="mono">${s.caught}/${s.risk}</td><td class="mono">${fmtW(s.median)}</td><td class="mono">${s.fa}</td><td class="mono">${s.per100h.toFixed(1)}</td></tr>`; }).join("")}</table>`;
    // Trace list.
    $("srf-list").innerHTML = `<table><tr><th>Trace</th><th>Mode</th><th>Profile</th><th>Season</th><th>Planted</th><th>Label</th><th>This version</th></tr>${sc.per.map((p) => {
      const tr = p.tr; const kinds = [...new Set(tr.events.map((e) => KIND[e.k]))].join(", ") || "nothing";
      const label = tr.risk ? `<span class="pill bad">at risk ${clock(tr, tr.risk.start)}-${clock(tr, tr.risk.end)}</span>` : '<span class="pill good">not at risk</span>';
      const res = (tr.risk ? (p.caught ? `<span class="pill ${p.warn >= 0 ? "good" : "warn"}">caught, ${fmtW(p.warn)}</span>` : '<span class="pill bad">missed</span>') : "") + (p.fa.length ? ` <span class="pill bad">${p.fa.length} false alarm${p.fa.length > 1 ? "s" : ""}</span>` : !tr.risk ? ' <span class="pill good">quiet</span>' : "");
      return `<tr data-t="${tr.id}" style="cursor:pointer${tr.id === SEL ? ";background:var(--accent-soft)" : ""}"><td class="mono">${tr.id}</td><td>${tr.mode}</td><td class="small">${tr.P.name}</td><td>${tr.season}</td><td class="small">${esc(kinds)}</td><td>${label}</td><td>${res}</td></tr>`;
    }).join("")}</table>`;
    const p = sc.per.find((q) => q.tr.id === SEL);
    $("srf-chart").innerHTML = `<div class="label">${p.tr.id} · ${p.tr.mode} · ${p.tr.P.name} · ${p.tr.season} · starts ${clock(p.tr, 0)} · ${esc(p.tr.story)}</div>${chart(p)}<div class="small note">Product peak ${p.tr.peak.toFixed(1)} °C. ${p.tr.risk ? `At risk ${clock(p.tr, p.tr.risk.start)}-${clock(p.tr, p.tr.risk.end)}.` : "Never at risk."} Alerts from this version: ${p.alerts.length ? p.alerts.map((t) => clock(p.tr, t)).join(", ") : "none"}${p.notices.length ? `; gap notices ${p.notices.map((t) => clock(p.tr, t)).join(", ")}` : ""}.</div>`;
    if (CUR !== "__own") $("srf-ta").value = "{\n" + Object.entries(outs).map(([k, v]) => ` "${k}": ${JSON.stringify(v)}`).join(",\n") + "\n}";
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("srf-tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { CUR = b.getAttribute("data-n"); render(); } };
    $("srf-list").onclick = (e) => { const t = e.target.closest("[data-t]"); if (t) { SEL = t.getAttribute("data-t"); render(); } };
    ["srf-band", "srf-delay", "srf-hor", "srf-gap", "srf-est", "srf-spike"].forEach((id) => ($(id).oninput = $(id).onchange = () => { CUR = "__custom"; render(); }));
    $("srf-go").onclick = () => {
      try {
        const d = JSON.parse($("srf-ta").value); const o = {};
        for (const [k, v] of Object.entries(d)) { if (!DATA.some((t) => t.id === k)) throw new Error(`unknown trace ${k}`); const al = Array.isArray(v) ? v : v.alerts; if (!Array.isArray(al) || al.some((x) => typeof x !== "number")) throw new Error(`${k}: give a list of alert minutes`); o[k] = { alerts: al, ends: Array.isArray(v.ends) ? v.ends : undefined, notices: Array.isArray(v.notices) ? v.notices : [] }; }
        OWN = o; CUR = "__own"; $("srf-msg").textContent = "Scored your alerts."; render();
      } catch (err) { $("srf-msg").textContent = "Could not read these alerts: " + err.message; }
    };
    $("srf-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ note: "Synthetic tracker traces with planted events; readings every 2 min; t in minutes from trace start; arrive = minute the reading reached the server", traces: DATA.map((t) => ({ id: t.id, mode: t.mode, profile: t.P.name, season: t.season, start_hour: t.start, planted: t.events.map((e) => KIND[e.k]), at_risk: t.risk, readings: t.readings })) })], { type: "application/json" })); a.download = "surfact-excursion-test-set.json"; a.click(); };
    render();
  });
})();
