/* Fault location test set (demo). A synthetic radial 20 kV overhead feeder with line agents, 17 hand-labelled events
   with traps planted on purpose, two locator versions that run in the browser, and a scorer for correct section,
   distance error, false alarms and what happens when one line agent is offline. Network, events and weather are
   invented; conductor values are placeholders. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // ---- Network: one radial feeder, impedances in ohm and ohm per km (placeholder values of a plausible order) ----
  const VPN = 20000 / Math.sqrt(3);                 // phase-to-neutral voltage of a 20 kV feeder
  const ZS = { r: 0.5, x: 2.0 };                    // source impedance behind the feeder breaker
  const COND = { "FeAl 99": { r: 0.34, x: 0.36 }, "FeAl 62": { r: 0.54, x: 0.38 }, "FeAl 31": { r: 1.07, x: 0.40 } };
  const PICKUP_A = 300, I0_PICKUP_A = 5;            // line agent trigger levels: phase current and residual current
  const SEC = {
    S1: { parent: null, len: 5, cond: "FeAl 99", agent: "LA1", ang: 0 },
    S2: { parent: "S1", len: 6, cond: "FeAl 99", agent: "LA2", ang: 0 },
    S3: { parent: "S1", len: 7, cond: "FeAl 62", agent: "LA3", ang: 55 },
    S4: { parent: "S2", len: 5, cond: "FeAl 62", agent: null, ang: 0 },
    S5: { parent: "S2", len: 8, cond: "FeAl 31", agent: "LA5", ang: -50 },
    S6: { parent: "S4", len: 9, cond: "FeAl 31", agent: null, ang: 0 },
    S7: { parent: "S4", len: 6, cond: "FeAl 31", agent: "LA7", ang: 50 },
    S8: { parent: "S3", len: 4, cond: "FeAl 62", agent: "LA8", ang: 0, tie: true }, // fed from the neighbouring feeder unless NO1 is closed
  };
  const IDS = Object.keys(SEC), AGENTS = IDS.map((s) => SEC[s].agent).filter(Boolean);
  const topology = (sw) => IDS.filter((s) => !SEC[s].tie || sw === "NO1 closed");
  const pathOf = (s) => { const p = []; for (let c = s; c; c = SEC[c].parent) p.unshift(c); return p; };
  function upstream(s) { // impedance and length of everything between the source and the start of section s
    let r = ZS.r, x = ZS.x, km = 0;
    for (const c of pathOf(s).slice(0, -1)) { const z = COND[SEC[c].cond]; r += z.r * SEC[c].len; x += z.x * SEC[c].len; km += SEC[c].len; }
    return { r, x, km };
  }
  const kmAt = (s, pos) => upstream(s).km + pos;

  // ---- Events: the truth is set by hand; the measurements are computed from it ----
  // kind SC = short circuit (rf = fault resistance, ohm), EF = earth fault, LIGHT = lightning transient, LOAD / COLD = load change.
  const SPECS = [
    { id: "E01", time: "2026-09-02 03:14", tag: "plain", kind: "SC", sec: "S2", pos: 3.0, rf: 0.5, reclose: false, w: [6, 0] },
    { id: "E02", time: "2026-09-05 22:40", tag: "fault resistance (tree leaning on line)", kind: "SC", sec: "S5", pos: 5.5, rf: 4.0, reclose: false, w: [12, 0] },
    { id: "E03", time: "2026-09-09 01:12", tag: "self-clearing (branch in wind)", kind: "SC", sec: "S7", pos: 2.5, rf: 1.0, reclose: true, w: [19, 0] },
    { id: "E04", time: "2026-09-12 16:03", tag: "distant lightning transient", kind: "LIGHT", hit: ["LA1", "LA2", "LA3", "LA5"], w: [8, 9, 4.2] },
    { id: "E05", time: "2026-09-18 10:25", tag: "switching state changed", kind: "SC", sec: "S8", pos: 2.0, rf: 0.5, reclose: false, sw: "NO1 closed", w: [5, 0] },
    { id: "E06", time: "2026-09-23 04:02", tag: "two faults on the same day", kind: "SC", sec: "S3", pos: 4.0, rf: 0.8, reclose: false, w: [16, 0] },
    { id: "E07", time: "2026-09-23 04:44", tag: "two faults on the same day", kind: "SC", sec: "S6", pos: 6.0, rf: 1.0, reclose: false, w: [17, 0] },
    { id: "E08", time: "2026-09-27 23:51", tag: "time-stamp error (LA7 clock +34 ms)", kind: "SC", sec: "S7", pos: 4.0, rf: 0.5, reclose: false, clk: { LA7: 34 }, w: [9, 0] },
    { id: "E09", time: "2026-10-01 05:30", tag: "branches with similar signatures", kind: "SC", sec: "S6", pos: 3.4, rf: 0.3, reclose: false, w: [7, 0] },
    { id: "E10", time: "2026-10-04 17:45", tag: "normal load change", kind: "LOAD", before: 150, after: 262, w: [3, 0] },
    { id: "E11", time: "2026-10-08 13:10", tag: "earth fault", kind: "EF", sec: "S3", pos: 2.0, i0: 22, w: [10, 0] },
    { id: "E12", time: "2026-10-12 02:20", tag: "long rural line", kind: "SC", sec: "S6", pos: 8.2, rf: 0.5, reclose: false, w: [11, 0] },
    { id: "E13", time: "2026-10-15 08:00", tag: "earth fault", kind: "EF", sec: "S5", pos: 6.0, i0: 18, w: [6, 0] },
    { id: "E14", time: "2026-10-19 19:05", tag: "plain", kind: "SC", sec: "S4", pos: 1.0, rf: 0.2, reclose: false, w: [4, 0] },
    { id: "E15", time: "2026-10-22 15:31", tag: "lightning that did hit the line", kind: "SC", sec: "S1", pos: 3.0, rf: 0.2, reclose: false, w: [14, 14, 0.3] },
    { id: "E16", time: "2026-10-22 19:40", tag: "normal load change", kind: "COLD", hit: ["LA1", "LA2", "LA3"], w: [6, 0] },
    { id: "E17", time: "2026-10-26 06:48", tag: "self-clearing (bird)", kind: "SC", sec: "S2", pos: 1.5, rf: 2.0, reclose: true, w: [5, 0] },
  ];
  function makeEvents() {
    const r = rng(7041), evs = [], truth = {};
    for (const s of SPECS) {
      const sw = s.sw || "normal", ev = { id: s.id, time: s.time, switching: sw, weather: { wind_ms: s.w[0], strikes_10km: s.w[1] || 0, ...(s.w[2] != null ? { nearest_strike_km: s.w[2] } : {}) }, online: AGENTS.slice(), agents: [] };
      const clk = s.clk || {};
      if (s.kind === "SC") {
        const u = upstream(s.sec), z = COND[SEC[s.sec].cond], R = u.r + z.r * s.pos + s.rf, X = u.x + z.x * s.pos, I = VPN / Math.hypot(R, X);
        ev.breaker = s.reclose ? "trip, reclose ok" : "trip, reclose failed, lockout";
        ev.head = { R_ohm: +(R * (1 + 0.004 * gauss(r))).toFixed(3), X_ohm: +(X * (1 + 0.004 * gauss(r))).toFixed(3), I_A: Math.round(I) };
        for (const c of pathOf(s.sec)) if (SEC[c].agent) ev.agents.push({ id: SEC[c].agent, t_ms: +(1 + 2 * r() + (clk[SEC[c].agent] || 0)).toFixed(1), I_A: Math.round(I * (1 + 0.02 * gauss(r))), I0_A: 0, dur_ms: Math.round(90 + 20 * r()) });
        truth[s.id] = { type: s.reclose ? "SC self-clearing" : "SC permanent", section: s.sec, pos: s.pos, km: kmAt(s.sec, s.pos) };
      } else if (s.kind === "EF") {
        ev.breaker = "trip, earth-fault protection";
        for (const c of pathOf(s.sec)) if (SEC[c].agent) ev.agents.push({ id: SEC[c].agent, t_ms: +(1 + 2 * r()).toFixed(1), I_A: Math.round(140 + 20 * r()), I0_A: +(s.i0 * (1 + 0.05 * gauss(r))).toFixed(1), dur_ms: 400 });
        truth[s.id] = { type: "earth fault", section: s.sec, pos: s.pos, km: kmAt(s.sec, s.pos) };
      } else {
        ev.breaker = "no trip";
        if (s.kind === "LIGHT") for (const a of s.hit) ev.agents.push({ id: a, t_ms: +(1 + 2 * r()).toFixed(1), I_A: Math.round(800 + 700 * r()), I0_A: 0, dur_ms: +(0.5 + 0.4 * r()).toFixed(1) });
        if (s.kind === "COLD") { ev.head_current = { before_A: 0, after_A: 455, note: "re-energised after repair" }; for (const a of s.hit) ev.agents.push({ id: a, t_ms: +(1 + 2 * r()).toFixed(1), I_A: Math.round(420 + 30 * r()), I0_A: 0, dur_ms: 9000 }); }
        if (s.kind === "LOAD") ev.head_current = { before_A: s.before, after_A: s.after, ramp_s: 4 };
        truth[s.id] = { type: "no fault" };
      }
      evs.push(ev);
    }
    return { evs, truth };
  }

  // ---- Locator versions: one engine, settings that differ the way two real releases might ----
  const VERSIONS = {
    "v1.0": { dist: "magnitude", switching: false, negatives: false, respectOnline: false, windowMs: 20, dedupeMin: 60, noTrip: "alarm", loadStep: 1.5, shortReclose: false,
      about: "Distance from |Z| at the feeder head, normal switching map only, only uses agents that saw fault current, 20 ms time window, merges alarms within 60 min, alarms on any agent burst or a 50% load step." },
    "v1.1": { dist: "reactance", switching: true, negatives: true, respectOnline: false, windowMs: 50, dedupeMin: 0, noTrip: "rules", loadStep: 0, shortReclose: true,
      about: "Distance from reactance (ignores fault resistance), reads the switching state, also uses agents that stayed silent, 50 ms window, no merging, no alarm without a breaker trip. New rule: a trip that recloses with a burst under 150 ms is treated as a transient." },
  };
  function distOn(s, head, method) { // km from the start of section s at which the measured impedance would be reached
    const u = upstream(s), z = COND[SEC[s].cond];
    if (method === "reactance") return (head.X_ohm - u.x) / z.x;
    const M = Math.hypot(head.R_ohm, head.X_ohm), a = z.r * z.r + z.x * z.x, b = 2 * (u.r * z.r + u.x * z.x), c = u.r * u.r + u.x * u.x - M * M;
    return (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
  }
  function runOne(ev, cfg) {
    const assoc = ev.agents.filter((a) => Math.abs(a.t_ms) <= cfg.windowMs);
    const out = (o) => ({ alarm: false, type: "no fault", section: null, km: null, candidates: [], note: "", ...o });
    if (ev.breaker === "no trip") {
      if (cfg.noTrip === "rules") {
        if (!assoc.length) return out({ note: "no trip, no agent burst" });
        if (Math.max(...assoc.map((a) => a.dur_ms)) < 5) return out({ note: "no trip, bursts under 5 ms: transient" });
        return out({ note: "no trip, long burst without trip: load" });
      }
      const step = ev.head_current && ev.head_current.before_A > 0 ? ev.head_current.after_A / ev.head_current.before_A : ev.head_current ? Infinity : 0;
      if (!assoc.length && !(cfg.loadStep && step > cfg.loadStep)) return out({ note: "nothing above trigger" });
      const loc = section(ev, assoc, cfg, null);
      return out({ alarm: true, type: "SC self-clearing", section: loc.section, km: null, candidates: loc.candidates, note: assoc.length ? "agent burst without trip" : `load step x${step.toFixed(2)}` });
    }
    const ef = assoc.some((a) => a.I0_A > I0_PICKUP_A) && assoc.every((a) => a.I_A < PICKUP_A);
    const type = ef ? "earth fault" : /reclose ok/.test(ev.breaker) ? "SC self-clearing" : "SC permanent";
    if (cfg.shortReclose && type === "SC self-clearing" && assoc.length && Math.max(...assoc.map((a) => a.dur_ms)) < 150) return out({ note: "reclose ok, burst under 150 ms: treated as transient" });
    const loc = section(ev, assoc, cfg, ef ? null : ev.head);
    return out({ alarm: true, type, ...loc });
  }
  function section(ev, assoc, cfg, head) {
    const topo = topology(cfg.switching ? ev.switching : "normal");
    const known = new Set(topo.map((s) => SEC[s].agent).filter(Boolean));
    const trig = new Set(assoc.filter((a) => a.I_A > PICKUP_A || a.I0_A > I0_PICKUP_A).map((a) => a.id).filter((id) => known.has(id)));
    const silent = cfg.negatives ? new Set([...known].filter((id) => !trig.has(id) && (!cfg.respectOnline || ev.online.includes(id)))) : new Set();
    const consistent = (neg) => topo.filter((s) => { const pa = pathOf(s).map((c) => SEC[c].agent).filter(Boolean); return pa.every((a) => !neg.has(a)) && [...trig].every((a) => pa.includes(a)); });
    let cands = consistent(silent), note = "";
    if (!cands.length) { cands = consistent(new Set()); note = "agents disagree; ignored silent agents"; }
    if (!head) { // no impedance: earth fault or no-trip burst, pick the most upstream consistent section
      cands.sort((a, b) => upstream(a).km - upstream(b).km);
      return { section: cands[0], km: null, candidates: cands, note: note || "section from agents only" };
    }
    const est = cands.map((s) => ({ s, p: distOn(s, head, cfg.dist) })), L = (s) => SEC[s].len;
    let feas = est.filter((e) => e.p >= -0.15 && e.p <= L(e.s) + 0.15);
    if (!feas.length) { // nothing fits: take the least overshoot and clamp to the section end
      const over = (e) => (e.p < 0 ? -e.p : e.p > L(e.s) ? e.p - L(e.s) : 0);
      est.sort((a, b) => over(a) - over(b)); feas = est.slice(0, 1); note = (note ? note + "; " : "") + "estimate outside every candidate section, clamped";
    }
    feas.sort((a, b) => Math.abs(a.p - L(a.s) / 2) - Math.abs(b.p - L(b.s) / 2)); // tie-break: closest to mid-section
    const best = feas[0], p = Math.min(L(best.s), Math.max(0, best.p));
    return { section: best.s, km: +(upstream(best.s).km + p).toFixed(2), candidates: feas.map((e) => e.s), note: note || (feas.length > 1 ? `ambiguous: ${feas.map((e) => e.s).join(" or ")}` : "") };
  }
  const minutes = (t) => Date.UTC(+t.slice(0, 4), +t.slice(5, 7) - 1, +t.slice(8, 10), +t.slice(11, 13), +t.slice(14, 16)) / 60000;
  function runVersion(evs, cfg, drop) {
    const res = {}; let last = null;
    for (const e0 of evs) {
      const ev = drop ? { ...e0, agents: e0.agents.filter((a) => a.id !== drop), online: e0.online.filter((a) => a !== drop) } : e0;
      let o = runOne(ev, cfg);
      if (o.alarm && cfg.dedupeMin && last && minutes(ev.time) - minutes(last.time) <= cfg.dedupeMin) o = { ...last.o, note: `merged into ${last.id} (${minutes(ev.time) - minutes(last.time)} min earlier)` };
      else if (o.alarm) last = { id: ev.id, time: ev.time, o };
      res[ev.id] = o;
    }
    return res;
  }

  // ---- Scorer ----
  function score(evs, truth, outs) {
    const rows = [], tags = {}; let nFault = 0, secOk = 0, missed = 0, nNo = 0, fa = 0, typeOk = 0, dSum = 0, dN = 0, dMax = 0, nSC = 0;
    for (const ev of evs) {
      const t = truth[ev.id], o = outs[ev.id] || { alarm: false, type: "no fault" }, why = [];
      let d = null;
      if (t.type === "no fault") { nNo++; if (o.alarm) { fa++; why.push("false alarm"); } }
      else {
        nFault++;
        if (!o.alarm) { missed++; why.push("missed fault"); }
        else if (o.section === t.section) secOk++;
        else why.push(`wrong section (${o.section || "none"})`);
        if (/^SC/.test(t.type)) { nSC++; if (o.alarm && o.km != null && isFinite(+o.km)) { d = Math.abs(+o.km - t.km); dSum += d; dN++; dMax = Math.max(dMax, d); } }
      }
      if ((o.type || "no fault") === t.type) typeOk++; else if (o.alarm || t.type !== "no fault") why.push(`type ${o.type || "none"}`);
      const pass = !why.length, tag = SPECS.find((s) => s.id === ev.id).tag;
      tags[tag] = tags[tag] || [0, 0]; tags[tag][0] += pass ? 1 : 0; tags[tag][1] += 1;
      rows.push({ id: ev.id, t, o, d, pass, why });
    }
    return { rows, tags, nFault, secOk, missed, nNo, fa, typeOk, n: evs.length, meanD: dN ? dSum / dN : null, dMax, dN, nSC };
  }
  function dropTest(evs, truth, cfg) {
    return AGENTS.map((a) => { const sc = score(evs, truth, runVersion(evs, cfg, a)); return { agent: a, secOk: sc.secOk, nFault: sc.nFault, fa: sc.fa }; });
  }

  // ---- Rendering ----
  const K = 22, ORIGIN = [34, 150];
  function geometry() {
    const g = {};
    for (const s of IDS) { const st = SEC[s].parent ? g[SEC[s].parent].b : ORIGIN, a = SEC[s].ang * Math.PI / 180; g[s] = { a: st, b: [st[0] + SEC[s].len * K * Math.cos(a), st[1] + SEC[s].len * K * Math.sin(a)] }; }
    return g;
  }
  const G = geometry();
  const at = (s, pos) => { const g = G[s], f = Math.max(0, Math.min(1, pos / SEC[s].len)); return [g.a[0] + f * (g.b[0] - g.a[0]), g.a[1] + f * (g.b[1] - g.a[1])]; };
  function mapSvg(ev, t, o) {
    const topo = topology(ev.switching), trig = new Set(ev.agents.map((a) => a.id));
    let s = `<svg viewBox="0 0 640 300" width="100%" role="img" aria-label="Synthetic feeder map with true and estimated fault position">`;
    s += `<rect x="${ORIGIN[0] - 22}" y="${ORIGIN[1] - 12}" width="22" height="24" rx="3" fill="#15171d"/><text x="${ORIGIN[0] - 11}" y="${ORIGIN[1] + 30}" font-size="10" text-anchor="middle" fill="#666">station</text>`;
    for (const id of IDS) {
      const g = G[id], on = topo.includes(id), m = at(id, SEC[id].len / 2), thin = SEC[id].cond === "FeAl 31";
      s += `<line x1="${g.a[0].toFixed(1)}" y1="${g.a[1].toFixed(1)}" x2="${g.b[0].toFixed(1)}" y2="${g.b[1].toFixed(1)}" stroke="${on ? "#3b4252" : "#c4c4c4"}" stroke-width="${thin ? 2 : 3.5}" ${on ? "" : 'stroke-dasharray="5 4"'}/>`;
      s += `<text x="${(m[0] + (SEC[id].ang ? 10 : 0)).toFixed(1)}" y="${(m[1] - 7).toFixed(1)}" font-size="11" font-weight="700" fill="${on ? "#3b4252" : "#aaa"}">${id}</text>`;
      if (SEC[id].agent) { const p = at(id, 0.45); s += `<rect x="${(p[0] - 5).toFixed(1)}" y="${(p[1] - 5).toFixed(1)}" width="10" height="10" fill="${trig.has(SEC[id].agent) ? "#e07b00" : "#fff"}" stroke="#e07b00" stroke-width="1.5"/><text x="${(p[0] + 2).toFixed(1)}" y="${(p[1] + 17).toFixed(1)}" font-size="9" fill="#a05800">${SEC[id].agent}</text>`; }
    }
    const d = G.S8.a; s += `<circle cx="${d[0].toFixed(1)}" cy="${d[1].toFixed(1)}" r="5" fill="${ev.switching === "NO1 closed" ? "#3b4252" : "#fff"}" stroke="#3b4252" stroke-width="1.5"/><text x="${(d[0] - 8).toFixed(1)}" y="${(d[1] + 18).toFixed(1)}" font-size="9" fill="#555">NO1 ${ev.switching === "NO1 closed" ? "closed" : "open"}</text>`;
    if (t.section) { const p = at(t.section, t.pos); s += `<path d="M${p[0]},${p[1] - 9} L${p[0] + 3},${p[1] - 3} L${p[0] + 9},${p[1] - 3} L${p[0] + 4},${p[1] + 2} L${p[0] + 6},${p[1] + 9} L${p[0]},${p[1] + 5} L${p[0] - 6},${p[1] + 9} L${p[0] - 4},${p[1] + 2} L${p[0] - 9},${p[1] - 3} L${p[0] - 3},${p[1] - 3} Z" fill="#c0392b"/>`; }
    if (o && o.alarm && o.section && SEC[o.section]) { const pos = o.km != null ? +o.km - upstream(o.section).km : SEC[o.section].len / 2, p = at(o.section, pos); s += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="10" fill="none" stroke="#2563eb" stroke-width="2.5" ${o.km == null ? 'stroke-dasharray="3 3"' : ""}/>`; }
    s += `</svg><div class="row small note" style="gap:14px"><span><span style="color:#c0392b">★</span> true fault</span><span><span style="color:#2563eb">◯</span> version's estimate (dashed: section only)</span><span><span style="display:inline-block;width:9px;height:9px;background:#e07b00"></span> agent reported</span><span>thin line: FeAl 31, dashed: not fed by this feeder</span></div>`;
    return s;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const { evs, truth } = makeEvents();
    const outs = {}, scores = {}, drops = {};
    for (const v in VERSIONS) { outs[v] = runVersion(evs, VERSIONS[v]); scores[v] = score(evs, truth, outs[v]); drops[v] = dropTest(evs, truth, VERSIONS[v]); }
    let cur = "v1.1", sel = "E08";
    const $ = (id) => document.getElementById(id);
    const fmtT = (t) => t.type === "no fault" ? "no fault" : `${t.type} · ${t.section} @ ${t.km.toFixed(1)} km`;
    const fmtO = (o) => !o ? "no output" : !o.alarm ? `no alarm` : `${esc(o.type)} · ${esc(o.section || "?")}${o.km != null ? ` @ ${(+o.km).toFixed(1)} km` : ""}`;
    function render() {
      const sc = scores[cur], v = VERSIONS[cur];
      $("exr-tabs").innerHTML = Object.keys(scores).map((k) => `<button data-v="${k}" class="${k === cur ? "on" : ""}">${esc(k)}</button>`).join("");
      $("exr-about").textContent = v ? v.about : "Your pasted output, scored against the same hand labels. The one-agent-offline test needs a locator to re-run, so it is not available here.";
      const stat = (big, small, label) => `<div class="card"><div class="label">${label}</div><div class="stat">${big} <small>${small}</small></div></div>`;
      const dr = drops[cur], drMean = dr ? dr.reduce((a, b) => a + b.secOk, 0) / dr.length : null;
      $("exr-stats").innerHTML = stat(sc.secOk, `of ${sc.nFault} faults`, "Correct section") + stat(sc.meanD == null ? "n/a" : sc.meanD.toFixed(2), `km mean, ${sc.dN} of ${sc.nSC} short circuits located`, "Distance error")
        + stat(sc.fa, `of ${sc.nNo} no-fault events`, "False alarms") + stat(sc.missed, `of ${sc.nFault} faults`, "Missed faults")
        + stat(sc.typeOk, `of ${sc.n} events`, "Fault type right") + (drMean == null ? stat("n/a", "needs a locator to re-run", "One agent offline") : stat(drMean.toFixed(1), `of ${sc.nFault} sections right, mean over ${dr.length} agents`, "One agent offline"));
      $("exr-events").innerHTML = `<table><tr><th>Event</th><th>Trap</th><th>Hand label</th><th>${esc(cur)} says</th><th>Dist. err</th><th>Verdict</th></tr>${sc.rows.map((r) => `<tr data-e="${r.id}" style="cursor:pointer${r.id === sel ? ";background:#f3f1ea" : ""}"><td class="mono">${r.id}<div class="note small">${esc(evs.find((e) => e.id === r.id).time)}</div></td><td class="small">${esc(SPECS.find((s) => s.id === r.id).tag)}</td><td class="small">${esc(fmtT(r.t))}</td><td class="small">${fmtO(r.o)}${r.o && r.o.note ? `<div class="note small">${esc(r.o.note)}</div>` : ""}</td><td class="mono small">${r.d == null ? "" : r.d.toFixed(2) + " km"}</td><td>${r.pass ? '<span class="pill good">pass</span>' : `<span class="pill bad">fail</span><div class="small note">${esc(r.why.join("; "))}</div>`}</td></tr>`).join("")}</table>`;
      const vs = Object.keys(scores);
      $("exr-tags").innerHTML = `<div class="label">Pass rate by trap</div><div class="tablewrap"><table><tr><th>Trap</th>${vs.map((k) => `<th>${esc(k)}</th>`).join("")}</tr>${Object.keys(scores[vs[0]].tags).map((tg) => `<tr><td class="small">${esc(tg)}</td>${vs.map((k) => { const [p, n] = scores[k].tags[tg]; return `<td><span class="pill ${p === n ? "good" : p ? "warn" : "bad"}">${p}/${n}</span></td>`; }).join("")}</tr>`).join("")}</table></div>`;
      const dv = Object.keys(drops);
      $("exr-drop").innerHTML = `<div class="label">Correct sections with one agent offline</div><div class="tablewrap"><table><tr><th>Offline</th>${dv.map((k) => `<th>${esc(k)}</th>`).join("")}</tr><tr><td class="small">none</td>${dv.map((k) => `<td class="mono">${scores[k].secOk}/${scores[k].nFault}</td>`).join("")}</tr>${AGENTS.map((a, i) => `<tr><td class="small">${a} (${IDS.find((s) => SEC[s].agent === a)})</td>${dv.map((k) => { const x = drops[k][i]; return `<td class="mono">${x.secOk}/${x.nFault}${x.secOk < scores[k].secOk ? ` <span class="pill bad">−${scores[k].secOk - x.secOk}</span>` : ""}</td>`; }).join("")}</tr>`).join("")}</table></div><p class="note small">The offline agent is removed from the reports and from the heartbeat list. Neither version checks the heartbeat list, which is what a fix would add.</p>`;
      const ev = evs.find((e) => e.id === sel), r = sc.rows.find((x) => x.id === sel);
      $("exr-map").innerHTML = mapSvg(ev, truth[sel], r.o);
      $("exr-detail").innerHTML = `<div class="row" style="justify-content:space-between"><b class="mono">${sel}</b>${r.pass ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'}</div><div class="small" style="margin:6px 0">Hand label: <b>${esc(fmtT(truth[sel]))}</b><br>${esc(cur)}: <b>${fmtO(r.o)}</b>${r.o && r.o.candidates && r.o.candidates.length > 1 ? ` · candidates ${esc(r.o.candidates.join(", "))}` : ""}</div><div class="label" style="margin-top:10px">Raw event record</div><pre style="max-height:260px;margin:0;font-size:12px">${esc(JSON.stringify(ev, null, 1))}</pre>`;
    }
    $("exr-tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { cur = b.dataset.v; render(); } };
    $("exr-events").onclick = (e) => { const tr = e.target.closest("tr[data-e]"); if (tr) { sel = tr.dataset.e; render(); } };
    const slim = (o) => { const m = {}; for (const k in o) m[k] = { alarm: o[k].alarm, type: o[k].type, section: o[k].section, km: o[k].km }; return m; };
    $("exr-ta").value = JSON.stringify(slim(outs["v1.1"]), null, 1);
    $("exr-score").onclick = () => {
      try { const j = JSON.parse($("exr-ta").value); if (!j || typeof j !== "object") throw new Error("expected an object keyed by event id"); outs["My JSON"] = j; scores["My JSON"] = score(evs, truth, j); cur = "My JSON"; $("exr-err").textContent = ""; render(); }
      catch (err) { $("exr-err").textContent = err.message; }
    };
    render();
  });
})();
