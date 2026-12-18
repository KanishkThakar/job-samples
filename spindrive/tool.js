/* Bearing diagnostics alert backtest (demo). A year of synthetic daily summaries from the controllers of six
   machines (speed, load, 1x rotor orbit amplitude, rotor position offset) with faults and harmless changes planted
   on purpose. Each alert rule is replayed week by week using only data available at the time, and scored on missed
   faults, false alarms and warning lead time; a tuning check shows what happens when a threshold is tuned on the
   machines it is judged on. Machines, numbers and limits are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DAYS = 364, WEEKS = 52;
  const median = (a) => { const s = a.slice().sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

  // Machines: U = 1x orbit amplitude at rated speed and half load (um); events are what the planted story is.
  const MACHINES = [
    { id: "TB-11", kind: "turbo blower", U: 22, s: 0.86, L: 0.5, seed: 11, events: [{ type: "imbalance growth", day: 196, fault: true }] },
    { id: "TB-12", kind: "turbo blower", U: 20, s: 0.84, L: 0.5, seed: 12, events: [{ type: "sensor drift", day: 140, fault: true }] },
    { id: "C-21", kind: "compressor", U: 26, s: 0.80, L: 0.55, seed: 21, events: [{ type: "operating-point change", day: 175, fault: false }] },
    { id: "C-22", kind: "compressor", U: 24, s: 0.82, L: 0.45, seed: 22, events: [{ type: "load step", day: 120, fault: false }, { type: "imbalance step", day: 260, fault: true }] },
    { id: "F-31", kind: "flywheel", U: 26, s: 0.80, L: 0.4, seed: 31, events: [] },
    { id: "TB-13", kind: "turbo blower", U: 16, s: 0.80, L: 0.5, seed: 13, events: [{ type: "slow imbalance growth", day: 70, fault: true }, { type: "operating-point change", day: 150, fault: false, to: 0.72 }] },
  ];
  const CRIT_UNBAL = 2.0, CRIT_DRIFT = 8;   // a fault is "critical" once unbalance is 2x its start, or the position sensor has drifted 8 um

  function simulate(m) {
    const r = rng(m.seed * 7919); const d = [];
    let crit = null; const ev = (t) => m.events.find((e) => e.type === t);
    for (let t = 0; t < DAYS; t++) {
      let s = m.s, L = m.L, u = 1, drift = 0, mode = "normal";
      if (m.kind === "flywheel") s = 0.62 + 0.36 * r();          // daily mean speed swings with charge and discharge
      const op = ev("operating-point change"); if (op && t >= op.day) { s = op.to || 0.95; mode = "speed setpoint " + s; }
      const ls = ev("load step"); if (ls && t >= ls.day) { L = 0.72; mode = "process load 72 %"; }
      const ig = ev("imbalance growth"); if (ig && t >= ig.day) u = 1 + 0.011 * (t - ig.day);
      const sg = ev("slow imbalance growth"); if (sg && t >= sg.day) u = 1 + 0.0042 * (t - sg.day);
      const st = ev("imbalance step"); if (st && t >= st.day) u = 1.55 + 0.012 * (t - st.day);
      const sd = ev("sensor drift"); if (sd && t >= sd.day) drift = 0.07 * (t - sd.day);
      s = Math.min(1, s * (1 + 0.012 * gauss(r))); L = Math.max(0.05, L * (1 + 0.05 * gauss(r)));
      const res = 1 + 0.25 * Math.exp(-Math.pow((s - 0.93) / 0.04, 2));            // a structural mode near 93 % speed
      const vib = m.U * u * s * s * res * (1 + 0.4 * (L - 0.5)) * (1 + 0.07 * gauss(r));
      const off = 1.2 + drift + 0.45 * gauss(r);
      if (crit === null && (u >= CRIT_UNBAL || drift >= CRIT_DRIFT)) crit = t;
      d.push({ t, s, L, vib, off, u, drift, mode });
    }
    const f = m.events.find((e) => e.fault);
    return { m, d, fault: f ? { type: f.type, onset: f.day, crit } : null, benign: m.events.filter((e) => !e.fault) };
  }
  const FLEET = MACHINES.map(simulate);

  // Rule 1, the baseline: fixed limits on the last week's maximum 1x orbit and position offset.
  function fixedRule(P) {
    return (hist) => { const w = hist.slice(-7); const v = Math.max(...w.map((x) => x.vib)), o = Math.max(...w.map((x) => Math.abs(x.off))); return v > P.vlim ? `1x orbit ${v.toFixed(1)} µm > ${P.vlim}` : o > P.olim ? `offset ${o.toFixed(1)} µm > ${P.olim}` : ""; };
  }
  // Rule 2: normalise the orbit by operating point (speed squared, load), compare with a reference frozen over the
  // first 4 weeks after the last operating-point change, and watch the position offset against the same reference.
  function normRule(P) {
    return (hist) => {
      const norm = (x) => x.vib / (x.s * x.s * (1 + 0.4 * (x.L - 0.5)));
      let start = 0; // the last change of speed or load setpoint in the controller log so far
      for (let t = 1; t < hist.length; t++) if (hist[t].mode !== hist[t - 1].mode) start = t;
      if (hist.length - start < 35) return "";                                  // still learning the new reference
      const ref = hist.slice(start, start + 28), w = hist.slice(-7);
      const ratio = mean(w.map(norm)) / mean(ref.map(norm)), doff = median(w.map((x) => x.off)) - median(ref.map((x) => x.off));
      return ratio > P.ratio ? `normalised orbit ${ratio.toFixed(2)}× reference` : Math.abs(doff) > P.doff ? `offset moved ${doff.toFixed(1)} µm from reference` : "";
    };
  }
  function replay(sim, rule) {
    const weeks = [];
    for (let w = 4; w < WEEKS; w++) { const end = 7 * (w + 1); const msg = rule(sim.d.slice(0, end)); weeks.push({ w, end, msg }); }   // only days before 'end'
    return weeks;
  }
  function score(sims, ruleFn) {
    const per = sims.map((sim) => {
      const weeks = replay(sim, ruleFn); const f = sim.fault;
      const alerts = weeks.filter((x) => x.msg);
      let falseEp = 0, falseWk = 0, prev = false;
      weeks.forEach((x) => { const isFalse = x.msg && (!f || x.end <= f.onset); if (isFalse) falseWk++; if (isFalse && !prev) falseEp++; prev = isFalse; });
      let lead = null, detected = false, quiet = 0;
      if (f) { const first = alerts.find((x) => x.end > f.onset); if (first && (f.crit === null || first.end <= f.crit)) { detected = true; lead = f.crit === null ? null : f.crit - first.end; quiet = weeks.filter((x) => x.end > first.end && (f.crit === null || x.end <= f.crit) && !x.msg).length; } }
      return { sim, weeks, falseEp, falseWk, detected, lead, quiet, missed: !!f && !detected };
    });
    const faults = per.filter((p) => p.sim.fault), leads = per.filter((p) => p.lead !== null).map((p) => p.lead);
    return { per, faults: faults.length, detected: faults.filter((p) => p.detected).length, missed: faults.filter((p) => p.missed).length, falseEp: per.reduce((a, p) => a + p.falseEp, 0), falseWk: per.reduce((a, p) => a + p.falseWk, 0), medLead: leads.length ? median(leads) : null };
  }
  // Tuning check: pick each rule's main threshold to maximise (2 x detected - false alarm episodes) on one set of machines.
  const objective = (s) => 2 * s.detected - s.falseEp;
  function tune(sims, make, grid) { let best = null; for (const g of grid) { const s = score(sims, make(g)); const o = objective(s); if (!best || o > best.o) best = { g, o, s }; } return best; }

  const COL = { fixed: "#c08a2c", norm: "#2f5bea" };
  function chart(sim, sf, sn, P) {
    const W = 660, H = 250, L = 40, R = 10, x = (t) => L + (t / DAYS) * (W - L - R);
    const v = sim.d.map((q) => q.vib), o = sim.d.map((q) => q.off), vmax = Math.max(P.vlim * 1.15, ...v), omax = Math.max(P.olim * 1.2, ...o.map(Math.abs));
    const y1 = (val) => 14 + (1 - val / vmax) * 110, y2 = (val) => 150 + (1 - (val + 2) / (omax + 2)) * 60;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Orbit, offset and alerts for ${sim.m.id}">`;
    if (sim.fault) s += `<rect x="${x(sim.fault.onset)}" y="8" width="${x(DAYS) - x(sim.fault.onset)}" height="${H - 24}" fill="#fbe7e5"/>${sim.fault.crit !== null ? `<line x1="${x(sim.fault.crit)}" x2="${x(sim.fault.crit)}" y1="8" y2="${H - 16}" stroke="#b3261e" stroke-width="1.5"/><text x="${x(sim.fault.crit) + 3}" y="20" font-size="10" fill="#b3261e">critical</text>` : ""}`;
    sim.benign.forEach((e) => { s += `<line x1="${x(e.day)}" x2="${x(e.day)}" y1="8" y2="${H - 16}" stroke="#5d6170" stroke-dasharray="4 3"/><text x="${x(e.day) + 3}" y="32" font-size="10" fill="#5d6170">${esc(e.type)}</text>`; });
    const line = (arr, y, col) => `<path d="${arr.map((val, t) => `${t ? "L" : "M"}${x(t).toFixed(1)},${y(val).toFixed(1)}`).join("")}" fill="none" stroke="${col}" stroke-width="1.2"/>`;
    s += line(v, y1, "#17181c") + `<line x1="${L}" x2="${W - R}" y1="${y1(P.vlim)}" y2="${y1(P.vlim)}" stroke="${COL.fixed}" stroke-dasharray="5 3"/>`;
    s += line(o, y2, "#5a9b78") + `<line x1="${L}" x2="${W - R}" y1="${y2(P.olim)}" y2="${y2(P.olim)}" stroke="${COL.fixed}" stroke-dasharray="5 3"/>`;
    s += `<text x="${L - 4}" y="${y1(vmax) + 8}" font-size="10" text-anchor="end" fill="#5d6170">${vmax.toFixed(0)}</text><text x="${L - 4}" y="${y1(0)}" font-size="10" text-anchor="end" fill="#5d6170">0</text><text x="${L + 4}" y="${y1(vmax) + 20}" font-size="10" fill="#17181c">1x orbit, µm</text><text x="${L + 4}" y="146" font-size="10" fill="#5a9b78">position offset, µm</text>`;
    [[sf, COL.fixed, 222], [sn, COL.norm, 234]].forEach(([sc, col, yy]) => sc.weeks.forEach((w) => { if (w.msg) s += `<rect x="${x(w.end - 7)}" y="${yy}" width="${x(7) - x(0) - 1}" height="9" fill="${col}"><title>week ${w.w + 1}: ${esc(w.msg)}</title></rect>`; }));
    for (let m = 0; m <= 12; m += 3) s += `<text x="${x(m * 30.3)}" y="${H - 2}" font-size="10" text-anchor="middle" fill="#5d6170">${m ? "day " + Math.round(m * 30.3) : "day 0"}</text>`;
    return s + `</svg><div class="row small note" style="gap:14px"><span><b style="color:${COL.fixed}">■</b> fixed-limit alerts (row 1)</span><span><b style="color:${COL.norm}">■</b> normalised-rule alerts (row 2)</span><span><b style="color:#b3261e">▮</b> fault period</span><span>dashed: harmless change</span></div>`;
  }

  const $ = (id) => document.getElementById(id);
  let sel = 0;
  function params() { return { vlim: +$("spd-vlim").value, olim: +$("spd-olim").value, ratio: +$("spd-ratio").value, doff: +$("spd-doff").value }; }
  function render() {
    const P = params(); $("spd-vlim-v").textContent = P.vlim; $("spd-olim-v").textContent = P.olim; $("spd-ratio-v").textContent = P.ratio.toFixed(2); $("spd-doff-v").textContent = P.doff;
    const sf = score(FLEET, fixedRule(P)), sn = score(FLEET, normRule(P));
    const card = (name, s, col) => `<div class="card"><div class="label" style="color:${col}">${name}</div><div class="stat">${s.detected}/${s.faults} <small>faults warned before critical</small></div><div class="small" style="margin-top:6px">Missed: <b>${s.missed}</b> · False alarm episodes: <b>${s.falseEp}</b> (${s.falseWk} weeks) · Median lead time: <b>${s.medLead === null ? "n/a" : Math.round(s.medLead) + " days"}</b></div></div>`;
    $("spd-score").innerHTML = card("Fixed limits (baseline)", sf, COL.fixed) + card("Operating-point normalised rule", sn, COL.norm);
    const cell = (p) => p.sim.fault ? (p.detected ? `<span class="pill good">warned</span> ${p.lead === null ? "" : Math.round(p.lead) + " d ahead"}${p.quiet ? ` <span class="pill warn">then quiet ${p.quiet} wk</span>` : ""}` : '<span class="pill bad">missed</span>') : '<span class="note">no fault</span>';
    $("spd-table").innerHTML = `<table><tr><th>Machine</th><th>Planted</th><th>Fixed limits</th><th>False alarms</th><th>Normalised rule</th><th>False alarms</th></tr>${FLEET.map((sim, i) => `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${sim.m.id}</b> <span class="note small">${sim.m.kind}</span></td><td class="small">${sim.m.events.length ? sim.m.events.map((e) => `${esc(e.type)} from day ${e.day}${e.fault ? (sim.fault.crit !== null ? `, critical day ${sim.fault.crit}` : ", never critical") : " (harmless)"}`).join("; ") : "nothing (healthy)"}</td><td class="small">${cell(sf.per[i])}</td><td class="mono">${sf.per[i].falseEp}</td><td class="small">${cell(sn.per[i])}</td><td class="mono">${sn.per[i].falseEp}</td></tr>`).join("")}</table>`;
    document.querySelectorAll("#spd-table tr[data-i]").forEach((tr) => (tr.onclick = () => { sel = +tr.dataset.i; render(); }));
    $("spd-chart").innerHTML = `<div class="label">${esc(FLEET[sel].m.id)}: daily controller summaries and weekly alerts (click a row above to switch)</div>` + chart(FLEET[sel], sf.per[sel], sn.per[sel], P);
    $("spd-tune").innerHTML = tuneTable();
  }
  let tuneCache = null;
  function tuneTable() {
    if (tuneCache) return tuneCache;
    const P0 = params(); const A = FLEET.slice(0, 3), B = FLEET.slice(3);
    const rows = [["Fixed limits, 1x orbit limit (µm)", (g) => fixedRule({ ...P0, vlim: g }), [14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36]], ["Normalised rule, ratio limit", (g) => normRule({ ...P0, ratio: g }), [1.15, 1.2, 1.25, 1.3, 1.35, 1.4, 1.5, 1.6, 1.7, 1.8]]];
    const fmt = (s) => `${s.detected}/${s.faults} warned, ${s.falseEp} false`;
    tuneCache = `<table><tr><th>Rule</th><th>Tuned and judged on all six machines</th><th>Tuned on 3, judged on the other 3 (both ways, summed)</th></tr>${rows.map(([n, make, grid]) => {
      const all = tune(FLEET, make, grid); const ab = tune(A, make, grid), ba = tune(B, make, grid); const onB = score(B, make(ab.g)), onA = score(A, make(ba.g));
      return `<tr><td>${n}</td><td class="small">limit ${all.g}: ${fmt(all.s)}</td><td class="small">limits ${ab.g} and ${ba.g}: ${onB.detected + onA.detected}/${onB.faults + onA.faults} warned, ${onB.falseEp + onA.falseEp} false</td></tr>`;
    }).join("")}</table><div class="note small" style="margin-top:6px">Objective for tuning: 2 points per fault warned before it turns critical, minus 1 per false alarm episode. Machines ${A.map((s) => s.m.id).join(", ")} form one half and ${B.map((s) => s.m.id).join(", ")} the other. The other sliders stay at their default values for this table.</div>`;
    return tuneCache;
  }
  window.addEventListener("DOMContentLoaded", () => { ["spd-vlim", "spd-olim", "spd-ratio", "spd-doff"].forEach((id) => ($(id).oninput = render)); render(); });
})();
