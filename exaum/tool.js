/* Grid event response test set (demo). Thirteen synthetic 60-second traces of voltage, frequency, campus demand and
   reserve activation requests at an invented data center campus with a controllable load, sampled every 20 ms, with
   events planted on purpose: line faults, a 40 ms fault, an auto-reclose, single-sample sensor spikes, a transformer
   energisation sag, a fault the campus rides through, a slow frequency drift, reserve activations and a fault during
   one, and a recovery that overshoots. Each trace is marked with whether the fast logic should act, how fast and for
   how long, and what reserve it owes. A configurable local control (fast trigger) and balancing control (reserve) is
   simulated on every trace and scored. All thresholds are simplified placeholders, not grid-code values, and every
   site, number and trace is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // ---- Plant and placeholder limits (all invented for this demo)
  const DT = 0.02, N = 3000;                  // 20 ms samples, 60 s per trace
  const CAP = 40, DELAY = 3, RAMP = 8;        // controllable load: 40 MW, 60 ms command delay, 8 MW per sample ramp
  const LIM = { rt: 0.5, rec: 0.9, over: 1.05, back: 0.98 }; // respond within 0.5 s to 90% of pre-fault demand; no more than 105% while filling
  const RCAP = 10, F0 = 50, FB = 0.05, FF = 0.15;            // balancing: up to 10 MW extra demand from 50.05 to 50.15 Hz (placeholder droop)
  const droop = (f) => RCAP * Math.min(1, Math.max(0, (f - F0 - FB) / (FF - FB)));
  const pwl = (pts, t) => { if (!pts) return F0; if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, fa] = pts[i - 1], [b, fb] = pts[i]; return fa + (fb - fa) * (t - a) / (b - a); } return pts[pts.length - 1][1]; };

  // ---- Traces. faults: [start s, duration s, dip pu]; drop: MW of campus halls moved to backup at the first fault;
  // ret: [s after last clearance, MW, ramp s] for halls coming back; bump: [s after last clearance, MW, s] cooling restart;
  // sag: [start s, pu, recovery s] with no fault; spike: time of a one-sample sensor glitch (V and P read low);
  // f: frequency points [s, Hz]; act: reserve activation requests [from s, to s, MW].
  const TRACES = [
    { id: "T01", name: "Line fault, halls return over 20 s", P0: 60, faults: [[12, 0.12, 0.32]], drop: 30, ret: [[6, 10, 2], [12, 10, 2], [20, 10, 2]], plant: "line fault" },
    { id: "T02", name: "Line fault, fast return that overshoots", P0: 58, faults: [[10, 0.1, 0.45]], drop: 24, ret: [[2.5, 12, 1], [4, 12, 1]], bump: [5, 4, 6], plant: "overshooting recovery" },
    { id: "T03", name: "Short fault, cleared in 40 ms", P0: 55, faults: [[20, 0.04, 0.35]], drop: 22, ret: [[15, 22, 3]], plant: "line fault" },
    { id: "T04", name: "One-sample sensor spike", P0: 60, spike: 25, plant: "measurement spike" },
    { id: "T05", name: "Transformer energisation sag to 0.75 pu", P0: 57, sag: [18, 0.75, 0.4], plant: "looks like a fault" },
    { id: "T06", name: "Distant fault, shallow dip to 0.72 pu", P0: 62, faults: [[30, 0.15, 0.72]], drop: 18, ret: [[8, 9, 2], [11, 9, 2]], plant: "line fault" },
    { id: "T07", name: "Slow frequency drift to 50.17 Hz", P0: 59, f: [[0, 50], [10, 50], [35, 50.17], [45, 50.17], [58, 50.02]], plant: "slow drift" },
    { id: "T08", name: "Reserve activation request, 15 MW", P0: 61, act: [[8, 48, 15]], plant: "reserve activation" },
    { id: "T09", name: "Line fault during a 15 MW reserve activation", P0: 60, act: [[5, 55, 15]], faults: [[22, 0.1, 0.4]], drop: 25, ret: [[7, 12.5, 2], [13, 12.5, 2]], plant: "fault during reserve" },
    { id: "T10", name: "Fault, auto-reclose onto the fault, then cleared", P0: 60, faults: [[15, 0.1, 0.38], [15.6, 0.1, 0.38]], drop: 28, ret: [[9, 14, 2], [16, 14, 2]], plant: "line fault" },
    { id: "T11", name: "Sensor spike during a 12 MW reserve activation", P0: 58, act: [[6, 50, 12]], spike: 30, plant: "measurement spike" },
    { id: "T12", name: "Quiet minute, noise only", P0: 60, plant: "control" },
    { id: "T13", name: "Deep fault, campus rides through on its own", P0: 60, faults: [[14, 0.1, 0.4]], drop: 0, ret: [], plant: "looks like a fault" },
  ];
  const actReq = (tr, t) => (tr.act || []).reduce((s, [a, b, mw]) => s + (t >= a && t < b ? mw : 0), 0);

  // ---- Hand labels: should the fast logic act, from when, and how long must recovery be held.
  function label(tr) {
    const reserve = !!(tr.act || tr.f);
    if (!tr.faults || !tr.drop) return { act: false, reserve, why: tr.spike ? "One bad sample: nothing happened on the grid." : tr.sag ? "Voltage sags but the campus stays on the grid: nothing to recover." : tr.f ? "Slow drift: the balancing logic should follow it, the fast trigger should not fire." : tr.faults ? "Real fault, but the campus rides through: nothing to recover." : "Nothing to do." };
    const t0 = tr.faults[0][0], last = tr.faults[tr.faults.length - 1], clear = last[0] + last[1];
    const hold = clear + Math.max(...tr.ret.map(([d, , r]) => d + r));
    return { act: true, reserve, t0, clear, hold, why: `Act within ${LIM.rt} s of ${t0} s; hold net demand at 90% of pre-fault or more until the halls are back at ${+hold.toFixed(2)} s.` };
  }

  // ---- Generator: true signals, then what the controller measures.
  function generate(tr, seed) {
    const r = rng(seed), V = new Float64Array(N), F = new Float64Array(N), P = new Float64Array(N), Vm = new Float64Array(N), Fm = new Float64Array(N), Pm = new Float64Array(N), A = new Float64Array(N);
    const last = tr.faults ? tr.faults[tr.faults.length - 1] : null, clear = last ? last[0] + last[1] : 0;
    for (let k = 0; k < N; k++) {
      const t = k * DT; let v = 1;
      for (const [s, d, dip] of tr.faults || []) { if (t >= s && t < s + d) v = dip; else if (t >= s + d && t < s + d + 0.1) v = Math.min(v, 0.9 + (t - s - d)); }
      if (tr.sag && t >= tr.sag[0]) { const [s, dip, rec] = tr.sag; if (t < s + rec) v = dip + (0.98 - dip) * (t - s) / rec; else if (t < s + rec + 0.2) v = 0.98; }
      let p = tr.P0;
      if (tr.faults && tr.drop && t >= tr.faults[0][0]) { p -= tr.drop; for (const [d, mw, rp] of tr.ret) p += mw * Math.min(1, Math.max(0, (t - clear - d) / rp)); }
      if (tr.bump) { const [d, mw, dur] = tr.bump, x = t - clear - d; if (x >= 0 && x < dur) p += mw * Math.min(1, x / 0.5, (dur - x) / 0.5); }
      V[k] = v; F[k] = pwl(tr.f, t); P[k] = p; A[k] = actReq(tr, t);
      Vm[k] = v + 0.003 * gauss(r); Fm[k] = F[k] + 0.002 * gauss(r); Pm[k] = p + 0.15 * gauss(r);
    }
    if (tr.spike != null) { const k = Math.round(tr.spike / DT); Vm[k] = 0.12; Pm[k] = 4; }
    return { V, F, P, Vm, Fm, Pm, A };
  }
  const DATA = TRACES.map((tr, i) => generate(tr, 20261219 + 97 * i));

  // ---- Control versions: local control (fast trigger, recovery fill) and balancing control (reserve).
  const OPTS = [
    { key: "vthr", label: "Fault trigger: voltage below", opts: [["0.7", "0.70 pu"], ["0.8", "0.80 pu"], ["0.85", "0.85 pu"]] },
    { key: "deb", label: "Samples below before firing", opts: [["1", "1 (20 ms)"], ["2", "2 (40 ms)"], ["3", "3 (60 ms)"]] },
    { key: "drop", label: "Confirm a campus demand drop", opts: [["no", "No"], ["yes", "Yes, below 90% of pre-fault"]] },
    { key: "fill", label: "Recovery fill", opts: [["track", "Track the gap until halls are back"], ["hold", "Hold the first gap for 10 s"]] },
    { key: "ftrig", label: "Fast trigger on frequency", opts: [["off", "Off (drift goes to balancing)"], ["on", "On: 20 MW block for 10 s outside 50 ± 0.1 Hz"]] },
    { key: "prio", label: "Fault during a reserve activation", opts: [["headroom", "Keep reserve, fill uses headroom"], ["override", "Recovery overrides reserve"], ["skip", "Skip recovery while reserve runs"]] },
  ];
  const PRESETS = {
    "Control draft 1": { vthr: "0.8", deb: "1", drop: "no", fill: "hold", ftrig: "on", prio: "override" },
    "Control draft 2": { vthr: "0.8", deb: "3", drop: "yes", fill: "track", ftrig: "off", prio: "headroom" },
  };

  function simulate(tr, D, cfg) {
    const vthr = +cfg.vthr, deb = +cfg.deb;
    const fillCmd = new Float64Array(N), resCmd = new Float64Array(N), fillAct = new Float64Array(N), resAct = new Float64Array(N);
    const triggers = []; let ev = null, run = 0, runStart = -1, vdet = -1, vref = 0, okRun = 0, suppressedRun = false, suppF = false;
    let fsum = 0;
    for (let k = 0; k < N; k++) {
      fsum += D.Fm[k] - (k >= 10 ? D.Fm[k - 10] : F0); const fAvg = F0 + fsum / 10; // balancing reads a 0.2 s average (fsum holds deviations from 50 Hz)
      let res = Math.min(CAP, D.A[k] + droop(fAvg));
      if (D.Vm[k] < vthr) { if (run === 0) runStart = k; run++; } else { run = 0; suppressedRun = false; }
      if (!ev) {
        let start = null;
        if (run >= deb && vdet < 0 && !suppressedRun) { vdet = k; let s = 0, n = 0; for (let j = Math.max(0, runStart - 51); j < runStart - 1; j++) { s += D.Pm[j]; n++; } vref = s / n; }
        if (vdet >= 0) { if (cfg.drop === "no" || D.Pm[k] < LIM.rec * vref) start = { type: "fault", ref: vref }; else if (k - vdet > 25) vdet = -1; }
        if (Math.abs(D.Fm[k] - F0) <= 0.1) suppF = false;
        if (!start && cfg.ftrig === "on" && !suppF && Math.abs(D.Fm[k] - F0) > 0.1) start = { type: "frequency" };
        if (start) {
          if (cfg.prio === "skip" && res > 0.5) { triggers.push({ k, type: start.type, suppressed: true }); if (start.type === "frequency") suppF = true; else suppressedRun = true; vdet = -1; }
          else { ev = { ...start, k0: k }; if (ev.type === "fault") ev.fixed = Math.max(0, ev.ref - D.Pm[k]); triggers.push({ k, type: ev.type }); okRun = 0; vdet = -1; }
        }
      }
      if (ev) {
        if (cfg.prio === "override") res = 0;
        const lim = CAP - res;
        if (ev.type === "frequency") fillCmd[k] = Math.min(lim, 20);
        else if (cfg.fill === "hold") fillCmd[k] = Math.min(lim, ev.fixed);
        else fillCmd[k] = Math.min(lim, Math.max(0, ev.ref - D.Pm[k]));
        const done = ev.type === "frequency" || cfg.fill === "hold" ? k - ev.k0 >= 500 : (okRun = D.Pm[k] >= LIM.back * ev.ref ? okRun + 1 : 0) >= 50;
        if (done) ev = null;
      }
      resCmd[k] = res;
      const step = (act, cmd) => { const target = k >= DELAY ? cmd[k - DELAY] : 0, prev = k ? act[k - 1] : 0; return prev + Math.max(-RAMP, Math.min(RAMP, target - prev)); };
      fillAct[k] = step(fillAct, fillCmd); resAct[k] = step(resAct, resCmd);
    }
    return { triggers, fillCmd, resCmd, fillAct, resAct };
  }

  function evaluate(tr, D, L, S) {
    const out = { issues: [], ok: true }, used = new Set();
    const bad = (t) => { out.issues.push(t); out.ok = false; };
    if (L.act) {
      const k0 = Math.round(L.t0 / DT), kc = Math.round((L.clear + 0.5) / DT), kh = Math.round(L.hold / DT);
      const hit = S.triggers.find((x) => x.k >= k0 && x.k <= kc && x.type === "fault");
      if (!hit) { bad("missed"); out.missed = true; const sup = S.triggers.find((x) => x.k >= k0 && x.k <= kc && x.suppressed); if (sup) { out.issues[out.issues.length - 1] = "missed (suppressed while reserve runs)"; used.add(sup); } }
      else if (hit.suppressed) { bad("missed (suppressed while reserve runs)"); out.missed = true; used.add(hit); }
      else {
        used.add(hit); out.caught = true;
        let k90 = -1; for (let k = hit.k; k < N; k++) if (D.P[k] + S.fillAct[k] >= LIM.rec * tr.P0) { k90 = k; break; }
        out.rt = k90 < 0 ? null : +(k90 * DT - L.t0).toFixed(2);
        if (out.rt == null || out.rt > LIM.rt) bad(out.rt == null ? "never reached 90%" : `slow: ${out.rt} s`);
        let short = 0; if (k90 >= 0) for (let k = k90; k <= kh && k < N; k++) if (D.P[k] + S.fillAct[k] < LIM.rec * tr.P0) short++;
        out.short = +(short * DT).toFixed(2); if (short) bad(`below 90% for ${out.short} s before halls were back`);
        let over = 0, peak = 0; for (let k = hit.k; k < N; k++) { const net = D.P[k] + S.fillAct[k]; if (S.fillAct[k] > 0.5 && net > LIM.over * tr.P0) { over++; peak = Math.max(peak, net / tr.P0); } }
        out.over = over ? Math.round(peak * 100) : 0; if (over) bad(`overshoot to ${out.over}% of pre-fault`);
      }
    }
    const extra = S.triggers.filter((x) => !used.has(x) && !x.suppressed);
    out.falseAct = extra.length; if (extra.length) bad(`${extra.length} false activation${extra.length > 1 ? "s" : ""} (${extra.map((x) => `${x.type} at ${(x.k * DT).toFixed(2)} s`).join(", ")})`);
    if (L.reserve) {
      let brk = 0, on = 0;
      for (let k = 10; k < N; k++) {
        let req = Infinity; for (let j = k - 10; j <= k; j++) req = Math.min(req, D.A[j] + droop(D.F[j])); // owed: lowest requirement in the last 0.2 s
        on = req > 0.5 ? on + 1 : 0;
        if (on > 50 && S.resAct[k] < req - Math.max(0.5, 0.1 * req)) brk++;
      }
      out.broken = +(brk * DT).toFixed(2); out.kept = !brk; if (brk) bad(`reserve under-delivered for ${out.broken} s`);
    }
    return out;
  }

  function score(cfg) {
    const rows = TRACES.map((tr, i) => { const L = label(tr), S = simulate(tr, DATA[i], cfg); return { tr, L, S, E: evaluate(tr, DATA[i], L, S) }; });
    const ev = rows.filter((x) => x.L.act), rs = rows.filter((x) => x.L.reserve), rts = ev.filter((x) => x.E.caught && x.E.rt != null).map((x) => x.E.rt);
    return { rows, nEv: ev.length, caught: ev.filter((x) => x.E.caught).length, falseAct: rows.reduce((s, x) => s + x.E.falseAct, 0),
      held: ev.filter((x) => x.E.caught && !x.E.short && !x.E.over).length, nRes: rs.length, kept: rs.filter((x) => x.E.kept).length,
      rtMax: rts.length ? Math.max(...rts) : null, ok: rows.filter((x) => x.E.ok).length };
  }

  // ---- Rendering
  const pill = (cls, t) => `<span class="pill ${cls}">${esc(t)}</span>`;
  function renderScore(sc, base, baseName) {
    const stat = (v, n, sub, good) => `<div class="card"><div class="stat" style="color:var(--${good ? "good" : "bad"})">${v}${n != null ? `<small> / ${n}</small>` : ""}</div><div class="small">${sub}</div></div>`;
    let h = `<div class="grid3" style="margin-bottom:12px">${stat(sc.caught, sc.nEv, "real events caught", sc.caught === sc.nEv)}${stat(sc.falseAct, null, "false activations", !sc.falseAct)}${stat(sc.kept, sc.nRes, "reserve obligations kept", sc.kept === sc.nRes)}
      ${stat(sc.held, sc.nEv, "recoveries held without overshoot", sc.held === sc.nEv)}${stat(sc.rtMax == null ? "none" : Math.round(sc.rtMax * 1000) + " ms", null, `slowest response to 90% (limit ${LIM.rt * 1000} ms)`, sc.rtMax != null && sc.rtMax <= LIM.rt)}${stat(sc.ok, sc.rows.length, "traces fully correct", sc.ok === sc.rows.length)}</div>`;
    if (base) {
      const fixed = sc.rows.filter((x, i) => x.E.ok && !base.rows[i].E.ok), broke = sc.rows.filter((x, i) => !x.E.ok && base.rows[i].E.ok);
      h += `<div class="callout" style="margin-bottom:12px">Against ${esc(baseName)}: ${fixed.length} trace${fixed.length === 1 ? "" : "s"} fixed; ${broke.length} broken${broke.length ? " (" + broke.map((x) => `<b>${x.tr.id} ${esc(x.tr.name)}</b>`).join(", ") + ")" : ""}.</div>`;
    }
    h += `<div class="tablewrap"><table><tr><th>Trace</th><th>Hand label</th><th>Response</th><th>Result</th></tr>${sc.rows.map((x) => `<tr data-tr="${x.tr.id}" class="exm-row" style="cursor:pointer;${x.E.ok ? "" : "background:var(--bad-soft)"}"><td><span class="mono">${x.tr.id}</span> ${esc(x.tr.name)}<div class="note small">${esc(x.tr.plant)}</div></td><td class="small">${x.L.act ? pill("info", "act") : pill("good", "do not act")}${x.L.reserve ? " " + pill("info", "reserve owed") : ""}</td><td class="mono small">${x.E.caught ? Math.round(x.E.rt * 1000) + " ms" : ""}</td><td class="small">${x.E.ok ? pill("good", "correct") : x.E.issues.map((t) => pill("bad", t)).join(" ")}</td></tr>`).join("")}</table></div><div class="note small" style="margin-top:6px">Click a row to plot the trace below.</div>`;
    return h;
  }

  function chart(i, cfg, zoom) {
    const tr = TRACES[i], D = DATA[i], L = label(tr), S = simulate(tr, D, cfg);
    const focus = L.act ? L.t0 : tr.spike != null ? tr.spike : tr.sag ? tr.sag[0] : tr.faults ? tr.faults[0][0] : 0;
    const [t0, t1] = zoom === "near" && (L.act || tr.spike != null || tr.sag || tr.faults) ? [Math.max(0, focus - 1), Math.min(60, focus + 5)] : [0, 60];
    const k0 = Math.round(t0 / DT), k1 = Math.min(N - 1, Math.round(t1 / DT));
    const W = 760, PL = 52, PR = 12, x = (k) => PL + ((k * DT - t0) / (t1 - t0)) * (W - PL - PR);
    const panels = [{ h: 90, lo: 0, hi: 1.1, unit: "pu" }, { h: 70, lo: 49.85, hi: 50.25, unit: "Hz" }, { h: 170, lo: 0, hi: Math.ceil((tr.P0 * 1.25 + 5) / 10) * 10, unit: "MW" }];
    let y0 = 8; panels.forEach((p) => { p.top = y0; y0 += p.h + 22; }); const H = y0;
    const Y = (p, v) => p.top + p.h - ((Math.max(p.lo, Math.min(p.hi, v)) - p.lo) / (p.hi - p.lo)) * p.h;
    const path = (p, arr, col, wdt, dash) => { let d = ""; for (let k = k0; k <= k1; k++) d += (k === k0 ? "M" : "L") + x(k).toFixed(1) + "," + Y(p, typeof arr === "function" ? arr(k) : arr[k]).toFixed(1); return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${wdt}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`; };
    const hline = (p, v, col, lab) => `<line x1="${PL}" x2="${W - PR}" y1="${Y(p, v)}" y2="${Y(p, v)}" stroke="${col}" stroke-dasharray="4 3"/><text x="${W - PR - 2}" y="${Y(p, v) - 3}" font-size="10" text-anchor="end" fill="${col}">${lab}</text>`;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Trace ${tr.id}">`;
    if (L.act) { const a = Math.max(t0, L.t0), b = Math.min(t1, L.hold); if (b > a) s += `<rect x="${x(a / DT)}" y="0" width="${x(b / DT) - x(a / DT)}" height="${H - 16}" fill="#e8eefe"/>`; }
    panels.forEach((p, j) => { s += `<rect x="${PL}" y="${p.top}" width="${W - PL - PR}" height="${p.h}" fill="none" stroke="#e3e1da"/><text x="4" y="${p.top + 12}" font-size="11" fill="#5d6170">${["Voltage", "Frequency", "Demand"][j]}</text><text x="4" y="${p.top + 26}" font-size="10" fill="#5d6170">${p.unit}</text>`; });
    const [pv, pf, pp] = panels;
    s += hline(pv, +cfg.vthr, "#b3261e", `trigger ${cfg.vthr} pu`) + path(pv, D.Vm, "#17181c", 1);
    s += hline(pf, F0 + FB, "#1f7a4d", "balancing starts 50.05 Hz") + path(pf, D.Fm, "#17181c", 1);
    s += hline(pp, tr.P0, "#5d6170", "pre-fault") + hline(pp, LIM.rec * tr.P0, "#8a5a00", "90%") + hline(pp, LIM.over * tr.P0, "#8a5a00", "105%");
    s += path(pp, D.P, "#9aa0ae", 1.5) + path(pp, (k) => D.P[k] + S.fillAct[k], "#2f5bea", 2) + path(pp, S.fillAct, "#c2410c", 1.5);
    if (tr.act || tr.f) s += path(pp, (k) => D.A[k] + droop(D.F[k]), "#1f7a4d", 1, "5 3") + path(pp, S.resAct, "#1f7a4d", 1.5);
    S.triggers.filter((t) => t.k >= k0 && t.k <= k1).forEach((t) => { s += `<line x1="${x(t.k)}" x2="${x(t.k)}" y1="0" y2="${H - 16}" stroke="${t.suppressed ? "#8a5a00" : "#b3261e"}" stroke-width="1.5"/><text x="${x(t.k) + 3}" y="${H - 18}" font-size="10" fill="#b3261e">${t.suppressed ? "suppressed" : t.type + " trigger"}</text>`; });
    const step = (t1 - t0) > 10 ? 10 : 1;
    for (let t = Math.ceil(t0 / step) * step; t <= t1 + 1e-9; t += step) s += `<text x="${x(t / DT)}" y="${H - 3}" font-size="10" text-anchor="middle" fill="#5d6170">${+t.toFixed(1)} s</text>`;
    s += `</svg>`;
    const key = `<div class="note small">Grey: campus demand. Blue: campus plus recovery fill (what the grid sees for recovery). Orange: recovery fill. Green: reserve delivered, dashed green: reserve owed. Red lines: triggers. Shaded: hand-labelled window from the fault until the halls are back.</div>`;
    return `<div class="small" style="margin-bottom:6px"><b>${tr.id} ${esc(tr.name)}.</b> ${esc(L.why)}</div>${s}${key}`;
  }
  function renderSet() {
    return `<div class="small" style="margin-bottom:8px">Plant and limits used here (simplified placeholders, not any grid code or operator's values): campus demand ${Math.min(...TRACES.map((t) => t.P0))} to ${Math.max(...TRACES.map((t) => t.P0))} MW before events; controllable load ${CAP} MW, ${DELAY * DT * 1000} ms command delay, ramp ${RAMP} MW per 20 ms sample; recovery must bring campus plus fill back to ${LIM.rec * 100}% of pre-fault demand within ${LIM.rt} s of the fault and keep it there until the halls are back, never above ${LIM.over * 100}% while filling; balancing adds up to ${RCAP} MW linearly from 50.05 Hz to 50.15 Hz; reserve counts as kept if delivery stays within 10% (at least 0.5 MW) of what is owed, allowing 1 s after each activation and 0.2 s of lag. Measurement noise: voltage 0.003 pu, frequency 0.002 Hz, demand 0.15 MW.</div>
      <div class="tablewrap"><table><tr><th>Trace</th><th>Planted</th><th>Hand label</th></tr>${TRACES.map((tr) => { const L = label(tr); return `<tr><td class="mono">${tr.id}</td><td class="small">${esc(tr.name)}</td><td class="small">${L.act ? pill("info", "act") : pill("good", "do not act")} ${esc(L.why)}${L.reserve ? " Reserve owed: " + (tr.act ? tr.act.map(([a, b, mw]) => `${mw} MW from ${a} s to ${b} s`).join(", ") : "follow frequency") + "." : ""}</td></tr>`; }).join("")}</table></div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    if (!$("exm-out")) return;
    $("exm-set").innerHTML = renderSet();
    const names = Object.keys(PRESETS), baseName = names[0];
    let cur = names[0], cfg = { ...PRESETS[cur] }, tri = 8, zoom = "near";
    const draw = () => {
      $("exm-pre").innerHTML = names.map((n, i) => `<button data-i="${i}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + (names.includes(cur) ? "" : '<button class="on">Your settings</button>');
      [...$("exm-pre").querySelectorAll("button[data-i]")].forEach((b) => (b.onclick = () => { cur = names[+b.dataset.i]; cfg = { ...PRESETS[cur] }; draw(); }));
      $("exm-cfg").innerHTML = OPTS.map((o) => `<label class="small">${esc(o.label)}<select data-k="${o.key}">${o.opts.map(([v, l]) => `<option value="${v}"${cfg[o.key] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("");
      $("exm-cfg").querySelectorAll("select").forEach((sel) => (sel.onchange = () => { cfg[sel.dataset.k] = sel.value; cur = names.find((n) => OPTS.every((o) => PRESETS[n][o.key] === cfg[o.key])) || "custom"; draw(); }));
      $("exm-out").innerHTML = renderScore(score(cfg), cur === baseName ? null : score(PRESETS[baseName]), baseName);
      $("exm-out").querySelectorAll("tr[data-tr]").forEach((row) => (row.onclick = () => { tri = TRACES.findIndex((t) => t.id === row.dataset.tr); $("exm-tr").value = String(tri); drawChart(); }));
      drawChart();
    };
    const drawChart = () => { $("exm-chart").innerHTML = chart(tri, cfg, zoom); };
    $("exm-tr").innerHTML = TRACES.map((t, i) => `<option value="${i}"${i === tri ? " selected" : ""}>${t.id} ${esc(t.name)}</option>`).join("");
    $("exm-tr").onchange = () => { tri = +$("exm-tr").value; drawChart(); };
    $("exm-zoom").innerHTML = `<option value="near" selected>Around the planted event (−1 s to +5 s)</option><option value="full">Whole trace (60 s)</option>`;
    $("exm-zoom").onchange = () => { zoom = $("exm-zoom").value; drawChart(); };
    draw();
  });
})();
