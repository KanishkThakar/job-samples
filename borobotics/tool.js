/* Drilling telemetry checks for a bore-robot (demo). Six synthetic runs through three ground profiles, sampled
   every 10 s (depth counter, ROP, torque, thrust, pressure, inclination, power), with problems planted on purpose and
   labelled. A script flags the problems, rebuilds a clean per-metre borehole log and scores itself on events found and
   false alarms, split by problem type and ground type. All data is generated in the browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const median = (a) => { if (!a.length) return NaN; const b = Float64Array.from(a).sort(); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

  // ---- Synthetic machine and ground (all values invented for the demo) ----
  const DT = 10;          // seconds per telemetry sample
  const STROKE = 0.5;     // metres advanced per gripper stroke before the robot re-grips
  const REGRIP = 4;       // samples spent re-gripping (no rotation, no thrust)
  const RPM = 60;         // fixed rotation setpoint
  const SLIP_TOL = 0.05;  // m: depth change not explained by ROP that counts as a counter slip
  const GROUND = {
    loose: { cls: "loose", name: "Gravel and sand", rop: 9, torque: 400, thrust: 4, hammer: 0 },
    clay: { cls: "clay/marl", name: "Clay", rop: 6.5, torque: 560, thrust: 5.5, hammer: 0 },
    marl: { cls: "clay/marl", name: "Marl", rop: 4.5, torque: 600, thrust: 7, hammer: 0.8 },
    sand: { cls: "sandstone", name: "Sandstone", rop: 3, torque: 800, thrust: 9, hammer: 1.5 },
    gran: { cls: "granite", name: "Granite", rop: 1.2, torque: 1100, thrust: 12, hammer: 2 },
  };
  const CLASSES = ["loose", "clay/marl", "sandstone", "granite"];
  const CLS_COL = { loose: "#f4ead0", "clay/marl": "#eadfd3", sandstone: "#f3dcb9", granite: "#e0e0e8" };
  // layers: [ground, top (m), blend (m) over which properties change from the layer above, ROP lost per 100 m as the layer compacts]
  const PROFILES = {
    A: { name: "Gravel and sand over marl over sandstone", wt: 6, layers: [["loose", 0, 0], ["marl", 14, 0.3], ["sand", 45, 0.3]], bounds: [[14, 2], [45, 2]] },
    B: { name: "Clay over sandstone", wt: 3, layers: [["clay", 0, 0], ["sand", 22, 0.3, 0.25]], bounds: [[22, 2]] },
    C: { name: "Thin fill over weathered granite", wt: 10, layers: [["loose", 0, 0], ["gran", 8, 6]], bounds: [[11, 3.5]] },
  };
  function ground(P, d) {
    let i = 0; while (i + 1 < P.layers.length && d >= P.layers[i + 1][1]) i++;
    const [k, top, blend, trend] = P.layers[i]; let g = GROUND[k];
    if (trend) g = Object.assign({}, g, { rop: g.rop * (1 - (trend * (d - top)) / 100) });
    if (i > 0 && blend > 0 && d < top + blend) {
      const w = (d - top) / blend, q = GROUND[P.layers[i - 1][0]], mix = (a, b) => a + (b - a) * w;
      return { cls: g.cls, name: blend > 2 ? "Weathered " + g.name.toLowerCase() : g.name, rop: q.rop * Math.pow(g.rop / q.rop, w), torque: mix(q.torque, g.torque), thrust: mix(q.thrust, g.thrust), hammer: mix(q.hammer, g.hammer) };
    }
    return g;
  }

  // ---- Planted problems per run (the hand labels) ----
  const E = (type, at, o) => Object.assign({ type, at }, o);
  const RUNS = [
    { id: "GB-901", profile: "A", depth: 110, seed: 9101, base0: 0.15, events: [
      E("slip", 8, { size: 0.32 }), E("slip", 37, { size: -0.21 }), E("slip", 71, { size: 0.03 }),
      E("dropout", 20, { mode: "missing", k: 2 }), E("dropout", 64, { mode: "frozen", k: 6 }),
      E("obstacle", 10, { f: 2.4, k: 5, ratio: 0.35 }), E("obstacle", 52, { f: 2.1, k: 4, ratio: 0.45 }),
      E("stuck", 88, { f: 2.8, k: 18 }), E("wear", 80, { L: 30, drop: 0.4 })] },
    { id: "GB-902", profile: "A", depth: 95, seed: 9102, base0: 0.2, events: [
      E("slip", 24, { size: 0.45 }), E("slip", 58, { size: 0.12 }),
      E("dropout", 9, { mode: "zero", k: 3 }), E("dropout", 47, { mode: "missing", k: 1 }),
      E("obstacle", 30, { f: 1.6, k: 4, ratio: 0.5 }), E("obstacle", 66, { f: 2.8, k: 12, ratio: 0.3 }),
      E("stuck", 80, { f: 2.6, k: 7 }), E("deviation", 50, { rate: 0.08, L: 30 })] },
    { id: "GB-903", profile: "B", depth: 100, seed: 9103, base0: 0.1, events: [
      E("slip", 15, { size: -0.38 }), E("slip", 44, { size: 0.27 }), E("slip", 83, { size: 0.18 }),
      E("dropout", 30, { mode: "frozen", k: 3 }), E("dropout", 70, { mode: "zero", k: 4 }),
      E("obstacle", 18, { f: 2.2, k: 3, ratio: 0.4 }), E("obstacle", 61, { f: 2.5, k: 6, ratio: 0.25 }),
      E("wear", 72, { L: 28, drop: 0.45 })] },
    { id: "GB-904", profile: "B", depth: 85, seed: 9104, base0: 0.25, events: [
      E("slip", 12, { size: 0.22 }), E("slip", 63, { size: -0.15 }),
      E("dropout", 40, { mode: "missing", k: 3 }), E("dropout", 75, { mode: "frozen", k: 7 }),
      E("obstacle", 27, { f: 2.0, k: 5, ratio: 0.4 }), E("stuck", 55, { f: 2.7, k: 24 }),
      E("deviation", 35, { rate: 0.03, L: 35 })] },
    { id: "GB-905", profile: "C", depth: 60, seed: 9105, base0: 0.2, events: [
      E("slip", 5, { size: 0.3 }), E("slip", 33, { size: 0.2 }),
      E("dropout", 20, { mode: "missing", k: 2 }), E("dropout", 45, { mode: "zero", k: 2 }),
      E("obstacle", 4, { f: 2.3, k: 4, ratio: 0.3 }), E("obstacle", 26, { f: 2.0, k: 6, ratio: 0.5 }), E("obstacle", 50, { f: 2.6, k: 5, ratio: 0.2 }),
      E("deviation", 18, { rate: 0.1, L: 15 }), E("wear", 38, { L: 22, drop: 0.4 })] },
    { id: "GB-906", profile: "C", depth: 50, seed: 9106, base0: 0.15, events: [
      E("slip", 11, { size: 0.26 }), E("slip", 40, { size: -0.3 }),
      E("dropout", 25, { mode: "frozen", k: 5 }),
      E("obstacle", 35, { f: 2.2, k: 4, ratio: 0.35 }), E("stuck", 44, { f: 2.8, k: 15 })] },
  ];
  const TYPES = ["slip", "dropout", "obstacle", "stuck", "deviation", "wear"];
  const TYPE_NAME = { slip: "Depth counter slip", dropout: "Pressure dropout", obstacle: "Torque spike (obstacle)", stuck: "Stuck bit", deviation: "Slow deviation", wear: "Bit wear" };
  const TYPE_COL = { slip: "#7c3aed", dropout: "#0891b2", obstacle: "#d97706", stuck: "#b91c1c", deviation: "#2563eb", wear: "#4d7c0f" };

  // ---- Simulator: true state plus what the sensors report ----
  function simulate(run) {
    const P = PROFILES[run.profile], r = rng(run.seed);
    const lam = 18 + 12 * r(), ph = 2 * Math.PI * r(), amp = 0.05 + 0.03 * r(); // slow strength changes inside a layer
    const ev = run.events.map((e) => Object.assign({ state: "pending", left: e.k || 0 }, e));
    const S = { t: [], depth: [], rop: [], torque: [], thrust: [], press: [], incl: [], power: [], trueD: [], cls: [] };
    let d = 0, counter = 0, stroke = 0, regrip = 0, t = 0, lateral = 0, lastP = 30;
    while (d < run.depth) {
      const g = ground(P, d), hard = 1 + amp * Math.sin(2 * Math.PI * d / lam + ph);
      let wear = 1, wearTq = 1, inc = run.base0;
      for (const e of ev) {
        if (e.type === "wear" && d >= e.at) { const p = Math.min(1, (d - e.at) / e.L); wear = 1 - e.drop * p; wearTq = 1 + 0.12 * p; }
        if (e.type === "deviation" && d >= e.at) { const peak = e.rate * e.L; inc += Math.min(d - e.at, e.L) * e.rate - peak * Math.min(1, Math.max(0, d - e.at - e.L) / 10); }
      }
      let rop, tq, th, pw, drilling;
      if (regrip > 0) {
        drilling = false; rop = 0; tq = 30 + 10 * r(); th = 0.3 + 0.1 * r(); pw = 1.1 + 0.1 * r();
        if (regrip === REGRIP) for (const e of ev) if (e.type === "slip" && e.state === "pending" && d >= e.at) { counter += e.size; e.state = "done"; e.t0 = e.t1 = t; e.d = d; break; }
        regrip--;
      } else {
        drilling = true;
        rop = g.rop * wear / hard * (1 + 0.08 * gauss(r)); tq = g.torque * hard * wearTq * (1 + 0.06 * gauss(r)); th = g.thrust * (1 + 0.05 * gauss(r));
        for (const e of ev) {
          if ((e.type !== "obstacle" && e.type !== "stuck") || e.state === "done" || d < e.at) continue;
          if (e.state === "pending") { e.state = "active"; e.t0 = t; e.d = d; }
          if (e.type === "obstacle") { tq *= e.f; rop *= e.ratio; } else { tq = g.torque * e.f * (1 + 0.02 * gauss(r)); rop = g.rop * 0.01 * r(); }
          e.t1 = t; if (--e.left <= 0) e.state = "done";
          break;
        }
        rop = Math.max(0, rop);
        pw = (2 * Math.PI * RPM / 60 * tq / 1000 + g.hammer + 0.6) * (1 + 0.03 * gauss(r));
      }
      const dd = rop * DT / 3600; d += dd; counter += dd; lateral += Math.sin(inc * Math.PI / 180) * dd;
      if (drilling) { stroke += dd; if (stroke >= STROKE) { stroke = 0; regrip = REGRIP; } }
      // sensors
      let p = (drilling ? 22 + 2.2 * th : 12) + (d > P.wt ? 2.5 : 0) + 0.3 * gauss(r);
      p = Math.round(p * 100) / 100;
      for (const e of ev) {
        if (e.type !== "dropout" || e.state === "done" || d < e.at) continue;
        if (e.state === "pending") { e.state = "active"; e.t0 = t; e.d = d; e.hold = lastP; }
        p = e.mode === "missing" ? null : e.mode === "zero" ? 0 : e.hold;
        e.t1 = t; if (--e.left <= 0) e.state = "done";
        break;
      }
      if (p !== null && p !== 0) lastP = p;
      let im = inc + gauss(r) * (g.cls === "granite" ? 0.12 : 0.04);
      if (g.cls === "granite" && drilling && r() < 0.003) im += 1.5 + 2 * r(); // hammer shock on the inclinometer
      S.t.push(t); S.depth.push(Math.round(counter * 1000) / 1000); S.rop.push(drilling ? Math.round(rop * (1 + 0.03 * gauss(r)) * 100) / 100 : 0);
      S.torque.push(Math.round(tq)); S.thrust.push(Math.round(th * 100) / 100); S.press.push(p); S.incl.push(Math.round(im * 100) / 100);
      S.power.push(Math.round(pw * 100) / 100); S.trueD.push(d); S.cls.push(g.cls);
      t += DT;
    }
    const labels = ev.map((e) => {
      const L = { type: e.type, run: run.id };
      if (e.type === "deviation" || e.type === "wear") {
        L.d0 = e.at; L.d1 = e.type === "wear" ? d : Math.min(d, e.at + e.L + 10);
        L.t0 = S.t[S.trueD.findIndex((x) => x >= L.d0)]; const j = S.trueD.findIndex((x) => x >= L.d1); L.t1 = j < 0 ? t - DT : S.t[j];
        L.cls = ground(P, e.at).cls;
        L.note = e.type === "wear" ? `ROP falls by ${Math.round(e.drop * 100)}% over ${e.L} m` : `inclination rises ${e.rate}°/m for ${e.L} m, then is steered back`;
      } else {
        L.t0 = e.t0; L.t1 = e.t1; L.d0 = L.d1 = e.d; L.cls = ground(P, e.d).cls;
        L.note = e.type === "slip" ? `counter jumps ${e.size > 0 ? "+" : ""}${e.size} m during a re-grip` : e.type === "dropout" ? `pressure ${e.mode === "missing" ? "missing" : e.mode === "zero" ? "reads 0" : "frozen"} for ${e.k * DT} s`
          : e.type === "obstacle" ? `torque ×${e.f} for ${e.k * DT} s, ROP to ${Math.round(e.ratio * 100)}%` : `torque at limit, ROP near zero for ${e.k * DT} s`;
        if (e.t0 === undefined) L.note += " (not reached)";
      }
      return L;
    });
    return { run, P, S, labels, trueEnd: d, trueLateral: lateral, tEnd: t - DT };
  }

  // ---- Checks that do not depend on the sliders ----
  function analyse(sim) {
    const { S, P } = sim, n = S.t.length;
    const drill = S.thrust.map((x) => x > 1.5);
    // 1. Counter slips: depth change that the measured ROP does not explain.
    const slips = []; const cd = new Array(n); let off = 0; cd[0] = S.depth[0];
    for (let i = 1; i < n; i++) {
      const res = S.depth[i] - S.depth[i - 1] - (S.rop[i] * DT) / 3600;
      if (Math.abs(res) > SLIP_TOL) { off += res; slips.push({ type: "slip", i0: i, i1: i, t0: S.t[i], t1: S.t[i], d0: S.depth[i - 1], size: res, regrip: !drill[i], why: `depth counter moved ${res > 0 ? "+" : ""}${res.toFixed(2)} m in 10 s while measured ROP was ${S.rop[i]} m/h${!drill[i] ? " (re-gripping)" : ""}` }); }
      cd[i] = S.depth[i] - off;
    }
    // 2. Pressure dropouts: missing, zero, or the same value repeated five or more times.
    const drops = []; const pf = S.press.slice(); const bad = new Array(n).fill(false);
    for (let i = 0; i < n; i++) if (S.press[i] === null || S.press[i] <= 0.5) bad[i] = true;
    for (let i = 0; i < n;) { let j = i; while (j + 1 < n && S.press[j + 1] !== null && S.press[j + 1] === S.press[i]) j++; if (S.press[i] !== null && S.press[i] > 0.5 && j - i + 1 >= 5) for (let k = i + 1; k <= j; k++) bad[k] = true; i = j + 1; }
    for (let i = 0; i < n;) {
      if (!bad[i]) { i++; continue; }
      let j = i; while (j + 1 < n && bad[j + 1]) j++;
      const kind = S.press[i] === null ? "missing" : S.press[i] <= 0.5 ? "reads 0" : "frozen at " + S.press[i] + " bar";
      drops.push({ type: "dropout", i0: i, i1: j, t0: S.t[i], t1: S.t[j], d0: cd[i], why: `pressure ${kind} for ${(j - i + 1) * DT} s while torque and thrust kept reporting` });
      const a = i - 1, b = j + 1;
      for (let k = i; k <= j; k++) pf[k] = a >= 0 && b < n ? pf[a] + ((pf[b] - pf[a]) * (k - a)) / (b - a) : a >= 0 ? pf[a] : pf[b];
      i = j + 1;
    }
    // 3. Running medians of torque and ROP over the previous 60 drilling samples (10 minutes of drilling).
    const medT = new Array(n).fill(null), medR = new Array(n).fill(null); const wT = [], wR = [];
    for (let i = 0; i < n; i++) {
      if (wT.length >= 20) { medT[i] = median(wT); medR[i] = median(wR); }
      if (drill[i]) { wT.push(S.torque[i]); wR.push(S.rop[i]); if (wT.length > 60) { wT.shift(); wR.shift(); } }
    }
    // 4. Per-metre borehole log on the corrected depth.
    const M = Math.ceil(cd[n - 1]); const bins = Array.from({ length: M }, () => ({ rop: [], tq: [], th: [], inc: [], p: [], pw: [], filled: 0 }));
    for (let i = 0; i < n; i++) {
      const m = Math.min(M - 1, Math.max(0, Math.floor(cd[i]))); const b = bins[m];
      b.p.push(pf[i]); if (bad[i]) b.filled++;
      if (drill[i]) { b.rop.push(S.rop[i]); b.tq.push(S.torque[i]); b.th.push(S.thrust[i]); b.inc.push(S.incl[i]); b.pw.push(S.power[i]); }
    }
    const metres = bins.map((b, m) => ({ m, rop: median(b.rop), tq: median(b.tq), th: median(b.th), inc: median(b.inc), p: b.p.reduce((x, y) => x + y, 0) / b.p.length, pw: b.pw.reduce((x, y) => x + y, 0) / b.pw.length, filled: b.filled }));
    let lat = 0; for (const r of metres) { lat += Math.sin((r.inc * Math.PI) / 180) * Math.min(1, cd[n - 1] - r.m); r.lat = lat; }
    // 5. ROP steps between 3 m windows: a sudden change of ground, not wear.
    const R = metres.map((r) => r.rop), cand = [];
    for (let m = 3; m + 3 <= M; m++) { const L = median(R.slice(m - 3, m)), Rt = median(R.slice(m, m + 3)), q = Rt / L; if (q < 0.7 || q > 1 / 0.7) cand.push({ m, q }); }
    const steps = [];
    for (const c of cand) { const last = steps[steps.length - 1]; if (last && c.m - last.m <= 3 && (c.q < 1) === (last.q < 1)) { if (Math.abs(Math.log(c.q)) > Math.abs(Math.log(last.q))) { last.m = c.m; last.q = c.q; } } else steps.push({ m: c.m, q: c.q }); }
    // 6. Inside each segment, compare two shapes: a hinge (flat, then a steady decline) and a step (two levels).
    //    A step that fits clearly better is harder ground the 3 m windows missed; it splits the segment.
    const segs = () => { const c = [0].concat(steps.map((s) => s.m), [M]); return c.slice(0, -1).map((a, k) => ({ a: a + (k > 0 ? 2 : 0), b: c[k + 1] - (k + 2 < c.length ? 3 : 0) })); };
    let cands, again = true;
    while (again) {
      again = false; cands = [];
      for (const { a, b } of segs()) {
        if (b - a < 10) continue;
        const H = bestHinge(R, a, b), St = bestStep(R, a, b);
        if (St && St.sse < 0.7 * H.sse && (St.q < 0.8 || St.q > 1.25)) { steps.push({ m: St.s, q: St.q, late: true }); steps.sort((x, y) => x.m - y.m); again = true; break; }
        if (H.slope < 0) cands.push({ s: H.s, b, dec: (-H.slope * (b - 0.5 - H.s)) / H.c, f0: H.c, f1: H.c + H.slope * (b - 0.5 - H.s) });
      }
    }
    const boundFound = P.bounds.filter(([d, tol]) => steps.some((s) => Math.abs(s.m - d) <= tol)).length;
    return { sim, drill, cd, slips, drops, pf, medT, medR, metres, steps, cands, lat, boundFound };
  }

  // ---- Checks that depend on the sliders ----
  function detect(A, cfg) {
    const { S } = A.sim, n = S.t.length, out = A.slips.concat(A.drops);
    // Torque above factor x running median, grouped (re-grip samples are skipped, one quiet sample is bridged).
    let cur = null, gap = 0;
    const close = () => {
      if (cur && cur.idx.length >= 2) {
        const i0 = cur.idx[0], i1 = cur.idx[cur.idx.length - 1], dur = (cur.idx.length) * DT;
        const ratio = cur.idx.reduce((s, i) => s + S.rop[i], 0) / cur.idx.length / A.medR[i0];
        const peak = Math.max(...cur.idx.map((i) => S.torque[i] / A.medT[i]));
        const stuck = dur >= cfg.stuck && ratio < 0.15;
        out.push({ type: stuck ? "stuck" : "obstacle", i0, i1, t0: S.t[i0], t1: S.t[i1], d0: A.cd[i0], why: `torque up to ${peak.toFixed(1)}× running median for ${dur} s, ROP at ${Math.round(ratio * 100)}% of normal${stuck ? ": no progress, read as stuck" : ratio < 0.15 ? `: no progress but shorter than ${cfg.stuck} s, read as an obstacle` : ": progress continues, read as an obstacle"}` });
      }
      cur = null; gap = 0;
    };
    for (let i = 0; i < n; i++) {
      if (!A.drill[i] || A.medT[i] === null) continue;
      if (S.torque[i] > cfg.factor * A.medT[i]) { if (!cur) cur = { idx: [] }; cur.idx.push(i); gap = 0; }
      else if (cur) { if (++gap > 1) close(); }
    }
    close();
    const Ms = A.metres;
    // Deviation: per-metre median inclination above the limit for 3+ metres; onset extrapolated back to the baseline.
    const base = median(Ms.slice(0, 10).map((r) => r.inc));
    for (let m = 0; m < Ms.length;) {
      if (!(Ms[m].inc > cfg.incl)) { m++; continue; }
      let e = m; while (e + 1 < Ms.length && Ms[e + 1].inc > cfg.incl) e++;
      if (e - m + 1 >= 3) {
        const xs = [], ys = []; for (let k = Math.max(0, m - 2); k <= Math.min(e, m + 5); k++) { xs.push(k + 0.5); ys.push(Ms[k].inc); }
        const fit = linfit(xs, ys); let onset = m;
        if (fit.b > 0.005) onset = Math.max(0, Math.min(m, (base + 0.15 - fit.a) / fit.b));
        out.push({ type: "deviation", d0: onset, d1: e + 1, i0: idxAt(A, onset), i1: idxAt(A, e + 1), why: `inclination above ${cfg.incl.toFixed(1)}° from ${m} m to ${e + 1} m (peak ${Math.max(...Ms.slice(m, e + 1).map((r) => r.inc)).toFixed(2)}°); onset extrapolated to ${onset.toFixed(1)} m` });
      }
      m = e + 1;
    }
    // Wear: inside one ground segment, a hinge (flat then steady decline to the end) that loses at least the set share of ROP.
    for (const c of A.cands) if (c.dec * 100 >= cfg.wear) out.push({ type: "wear", d0: c.s, d1: c.b, i0: idxAt(A, c.s), i1: idxAt(A, c.b), why: `ROP fell steadily ${Math.round(c.dec * 100)}% (${c.f0.toFixed(1)} to ${c.f1.toFixed(1)} m/h) from ${c.s} m to ${c.b} m; a straight decline fits better than a step to harder ground` });
    for (const x of out) { x.run = A.sim.run.id; if (x.d0 === undefined) x.d0 = A.cd[x.i0]; x.cls = ground(A.sim.P, x.type === "deviation" || x.type === "wear" ? x.d0 : A.sim.S.trueD[x.i0]).cls; if (x.t0 === undefined) { x.t0 = S.t[x.i0]; x.t1 = S.t[x.i1]; } }
    return out;
  }
  function linfit(xs, ys) { const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n; let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; } const b = sxx ? sxy / sxx : 0; return { a: my - b * mx, b }; }
  // y = c for x < s, c + slope*(x - s) after: least squares for each breakpoint s, keep the best.
  function bestHinge(R, a, b) {
    let best = null;
    for (let s = a; s + 6 <= b; s++) {
      let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (let m = a; m < b; m++) { const u = Math.max(0, m + 0.5 - s); n++; sx += u; sy += R[m]; sxx += u * u; sxy += u * R[m]; }
      const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), c = (sy - slope * sx) / n;
      let sse = 0; for (let m = a; m < b; m++) sse += (R[m] - c - slope * Math.max(0, m + 0.5 - s)) ** 2;
      if (!best || sse < best.sse) best = { s, c, slope, sse };
    }
    return best;
  }
  // Two flat levels split at s (at least 3 m each side).
  function bestStep(R, a, b) {
    let best = null;
    for (let s = a + 3; s + 3 <= b; s++) {
      const L = R.slice(a, s), Rt = R.slice(s, b), ml = L.reduce((x, y) => x + y, 0) / L.length, mr = Rt.reduce((x, y) => x + y, 0) / Rt.length;
      const sse = L.reduce((x, y) => x + (y - ml) ** 2, 0) + Rt.reduce((x, y) => x + (y - mr) ** 2, 0);
      if (!best || sse < best.sse) best = { s, sse, q: mr / ml };
    }
    return best;
  }
  function idxAt(A, d) { const i = A.cd.findIndex((x) => x >= d); return i < 0 ? A.cd.length - 1 : i; }

  // ---- Scoring: a flag matches a label of the same type that overlaps it (time events get 30 s of slack;
  //      deviation and wear must also put the onset within 10 m) ----
  function match(labels, dets) {
    const used = new Set();
    for (const L of labels) L.hit = null;
    for (const D of dets) {
      D.label = null; D.wrongType = null;
      const byDepth = D.type === "deviation" || D.type === "wear";
      const ov = (L) => (byDepth ? D.d0 <= L.d1 && D.d1 >= L.d0 && Math.abs(D.d0 - L.d0) <= 10 : L.t0 !== undefined && D.t0 <= L.t1 + 30 && D.t1 >= L.t0 - 30);
      const L = labels.find((l) => !used.has(l) && l.type === D.type && ov(l));
      if (L) { used.add(L); L.hit = D; D.label = L; }
      else { const W = labels.find((l) => l.type !== D.type && (l.type === "stuck" || l.type === "obstacle") && (D.type === "stuck" || D.type === "obstacle") && ov(l)); if (W) D.wrongType = W.type; }
    }
  }
  function tally(labels, dets, key, keys) {
    const T = {}; for (const k of keys) T[k] = { n: 0, found: 0, fa: 0 };
    for (const L of labels) { T[L[key]].n++; if (L.hit) T[L[key]].found++; }
    for (const D of dets) if (!D.label) T[D[key]].fa++;
    return T;
  }

  // ---- UI ----
  const SIMS = [], BASE = []; let DETS = [], cur = 0, win = null;
  const $ = (id) => document.getElementById(id);
  const hm = (s) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
  function cfgNow() { return { factor: +$("gbw-f").value, stuck: +$("gbw-s").value, incl: +$("gbw-i").value, wear: +$("gbw-w").value }; }
  function recompute() {
    const cfg = cfgNow();
    $("gbw-f-v").textContent = cfg.factor.toFixed(1); $("gbw-s-v").textContent = cfg.stuck; $("gbw-i-v").textContent = cfg.incl.toFixed(1); $("gbw-w-v").textContent = cfg.wear;
    DETS = BASE.map((A) => { const d = detect(A, cfg); match(A.sim.labels, d); return d; });
    const labels = SIMS.flatMap((s) => s.labels), dets = DETS.flat();
    const found = labels.filter((l) => l.hit).length, fa = dets.filter((d) => !d.label).length;
    const rawErr = SIMS.map((s) => Math.abs(s.S.depth[s.S.depth.length - 1] - s.trueEnd)), corErr = BASE.map((A) => Math.abs(A.cd[A.cd.length - 1] - A.sim.trueEnd));
    const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    $("gbw-stats").innerHTML = `<div class="card"><div class="label">Planted problems found</div><div class="stat">${found}<small> / ${labels.length}</small></div><div class="small note">${Math.round((100 * found) / labels.length)}% across 6 runs</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat">${fa}</div><div class="small note">${dets.length ? Math.round((100 * (dets.length - fa)) / dets.length) : 100}% of ${dets.length} flags are real</div></div>
      <div class="card"><div class="label">Bottom depth error, mean</div><div class="stat">${(avg(corErr) * 100).toFixed(1)}<small> cm after correction</small></div><div class="small note">${(avg(rawErr) * 100).toFixed(1)} cm from the raw counter</div></div>`;
    const tbl = (title, T, keys, names) => `<table><tr><th>${title}</th><th>Planted</th><th>Found</th><th>Missed</th><th>False alarms</th></tr>${keys.map((k) => `<tr><td>${names ? `<span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${TYPE_COL[k]};margin-right:6px"></span>${names[k]}` : `<span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${CLS_COL[k]};border:1px solid #bbb;margin-right:6px"></span>${k}`}</td><td>${T[k].n}</td><td>${T[k].found}</td><td>${T[k].n - T[k].found ? `<span class="pill warn">${T[k].n - T[k].found}</span>` : 0}</td><td>${T[k].fa ? `<span class="pill bad">${T[k].fa}</span>` : 0}</td></tr>`).join("")}</table>`;
    $("gbw-bytype").innerHTML = tbl("Problem", tally(labels, dets, "type", TYPES), TYPES, TYPE_NAME);
    $("gbw-byground").innerHTML = tbl("Ground at the event", tally(labels, dets, "cls", CLASSES), CLASSES);
    renderRun();
  }
  function renderTabs() {
    $("gbw-tabs").innerHTML = SIMS.map((s, i) => `<button data-i="${i}" class="${i === cur ? "on" : ""}">${s.run.id} · ${s.run.profile}</button>`).join("");
    $("gbw-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = +b.dataset.i; win = null; renderTabs(); renderRun(); }));
  }
  function renderRun() {
    const A = BASE[cur], sim = A.sim, S = sim.S, dets = DETS[cur], n = S.t.length;
    const rawEnd = S.depth[n - 1], corEnd = A.cd[n - 1];
    $("gbw-runsum").innerHTML = `<b>${sim.run.id}</b> · ${esc(sim.P.name)} · water table at ${sim.P.wt} m · ${hm(sim.tEnd)} h of drilling, ${n} samples<br>
      Depth counter ends at <b>${rawEnd.toFixed(2)} m</b>; corrected for flagged slips <b>${corEnd.toFixed(2)} m</b>; true depth ${sim.trueEnd.toFixed(2)} m.
      Lateral offset at the bottom from the inclinometer: <b>${(A.lat * 100).toFixed(0)} cm</b> (true ${(sim.trueLateral * 100).toFixed(0)} cm, assuming one azimuth).
      ROP steps at layer changes: ${A.boundFound} of ${sim.P.bounds.length}.`;
    renderChart(A, dets);
    // Events: every label with its flag, then the false alarms.
    const rows = sim.labels.map((L) => ({ L, D: L.hit })).concat(dets.filter((D) => !D.label).map((D) => ({ L: null, D })));
    rows.sort((a, b) => (a.L || a.D).t0 - (b.L || b.D).t0);
    $("gbw-events").innerHTML = `<table><tr><th>Time</th><th>Depth</th><th>Ground</th><th>Label (planted)</th><th>Script</th><th></th></tr>${rows.map((x, k) => {
      const o = x.L || x.D, status = x.L ? (x.D ? '<span class="pill good">found</span>' : '<span class="pill warn">missed</span>') : `<span class="pill bad">${x.D.wrongType ? "wrong type" : "false alarm"}</span>`;
      const dep = o.d1 !== undefined && o.d1 !== o.d0 ? `${o.d0.toFixed(1)}–${o.d1.toFixed(1)} m` : `${(x.L ? o.d0 : x.D.d0).toFixed(1)} m`;
      return `<tr data-k="${k}" style="cursor:pointer"><td class="mono">${hm(o.t0)}</td><td class="mono">${dep}</td><td class="small">${o.cls}</td>
        <td class="small">${x.L ? `<b style="color:${TYPE_COL[x.L.type]}">${TYPE_NAME[x.L.type]}</b><br>${esc(x.L.note)}` : '<span class="note">nothing planted here</span>'}</td>
        <td class="small">${x.D ? `<b style="color:${TYPE_COL[x.D.type]}">${TYPE_NAME[x.D.type]}</b><br>${esc(x.D.why)}` : '<span class="note">not flagged</span>'}</td><td>${status}</td></tr>`;
    }).join("")}</table>`;
    $("gbw-events").querySelectorAll("tr[data-k]").forEach((tr) => (tr.onclick = () => { const x = rows[+tr.dataset.k], o = x.L || x.D; const t1 = Math.max(o.t1, x.D ? x.D.t1 : 0), t0 = Math.min(o.t0, x.D ? x.D.t0 : Infinity); const pad = Math.max(900, (t1 - t0) * 0.3); win = [Math.max(0, t0 - pad), Math.min(sim.tEnd, t1 + pad)]; renderChart(A, dets); }));
    // Clean per-metre log.
    const notes = A.metres.map(() => []);
    for (const D of dets) {
      if (D.type === "deviation" || D.type === "wear") { const m = Math.min(A.metres.length - 1, Math.floor(D.d0)); notes[m].push(D.type === "wear" ? "wear starts" : "deviation starts"); }
      else { const m = Math.min(A.metres.length - 1, Math.max(0, Math.floor(A.cd[D.i0]))); notes[m].push(D.type === "slip" ? `slip ${D.size > 0 ? "+" : ""}${D.size.toFixed(2)} m removed` : D.type === "dropout" ? `pressure gap filled (${(D.i1 - D.i0 + 1) * DT} s)` : D.type); }
    }
    for (const s of A.steps) notes[s.m].push(s.q < 1 ? "ROP step: harder ground" : "ROP step: softer ground");
    $("gbw-log").innerHTML = `<table><tr><th>Depth (m)</th><th>ROP m/h</th><th>Torque Nm</th><th>Thrust kN</th><th>Pressure bar</th><th>Incl °</th><th>Offset cm</th><th>Power kW</th><th>Checks</th></tr>${A.metres.map((r, m) => `<tr><td class="mono">${m}–${m + 1}</td><td class="mono">${r.rop.toFixed(2)}</td><td class="mono">${Math.round(r.tq)}</td><td class="mono">${r.th.toFixed(1)}</td><td class="mono">${r.p.toFixed(1)}</td><td class="mono">${r.inc.toFixed(2)}</td><td class="mono">${(r.lat * 100).toFixed(0)}</td><td class="mono">${r.pw.toFixed(2)}</td><td class="small">${esc(notes[m].join("; "))}</td></tr>`).join("")}</table>`;
  }
  function renderChart(A, dets) {
    const sim = A.sim, S = sim.S, n = S.t.length, w = win || [0, sim.tEnd];
    $("gbw-win").textContent = win ? `Showing ${hm(w[0])} to ${hm(w[1])} h. Click any row below to zoom to it.` : "Whole run. Click any row below to zoom to it.";
    const W = 900, X0 = 62, PW = W - X0 - 8, LH = 62, GAP = 10, top = 40;
    const tracks = [
      { name: "Depth m", get: (i) => S.depth[i], inv: true }, { name: "ROP m/h", get: (i) => S.rop[i], drill: true },
      { name: "Torque Nm", get: (i) => S.torque[i], drill: true }, { name: "Pressure bar", get: (i) => S.press[i], drill: true }, { name: "Incl °", get: (i) => S.incl[i] },
    ];
    const H = top + tracks.length * (LH + GAP) + 18, x = (t) => X0 + ((t - w[0]) / Math.max(1, w[1] - w[0])) * PW;
    const i0 = Math.max(0, Math.floor(w[0] / DT)), i1 = Math.min(n - 1, Math.ceil(w[1] / DT));
    let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;background:#fff;border:1px solid var(--line);border-radius:10px;margin:8px 0 14px" font-family="sans-serif" font-size="10">`;
    // ground bands
    let bs = i0;
    for (let i = i0 + 1; i <= i1 + 1; i++) if (i > i1 || S.cls[i] !== S.cls[bs]) { svg += `<rect x="${x(S.t[bs])}" y="${top}" width="${Math.max(0.5, x(S.t[Math.min(i, i1)]) - x(S.t[bs]))}" height="${tracks.length * (LH + GAP) - GAP}" fill="${CLS_COL[S.cls[bs]]}" opacity="0.7"/>`; bs = i; }
    // labels and flags lanes
    const lane = (items, y, txt) => { let s = `<text x="4" y="${y + 9}" fill="#555">${txt}</text>`; for (const o of items) { if (o.t1 < w[0] || o.t0 > w[1] || o.t0 === undefined) continue; const a = x(Math.max(o.t0, w[0])), b = x(Math.min(o.t1, w[1])); s += `<rect x="${a - 1.5}" y="${y}" width="${Math.max(3, b - a + 3)}" height="11" rx="2" fill="${TYPE_COL[o.type]}" opacity="${o.label === undefined || o.label ? 0.9 : 0.45}" ${o.label === null ? 'stroke="#b3261e" stroke-dasharray="2 1"' : ""}><title>${esc(TYPE_NAME[o.type])}</title></rect>`; } return s; };
    svg += lane(sim.labels, 6, "Planted") + lane(dets, 22, "Flagged");
    tracks.forEach((tr, k) => {
      const y0 = top + k * (LH + GAP); let lo = Infinity, hi = -Infinity;
      const skip = (i, v) => tr.drill && !A.drill[i] && !(k === 3 && (v === null || v <= 0.5)); // re-grip samples are left out of these tracks
      for (let i = i0; i <= i1; i++) { const v = tr.get(i); if (v === null || skip(i, v)) continue; if (v < lo) lo = v; if (v > hi) hi = v; }
      if (!(hi > lo)) { hi = lo + 1; }
      const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
      const y = (v) => (tr.inv ? y0 + ((v - lo) / (hi - lo)) * LH : y0 + LH - ((v - lo) / (hi - lo)) * LH);
      svg += `<rect x="${X0}" y="${y0}" width="${PW}" height="${LH}" fill="none" stroke="#ddd"/><text x="4" y="${y0 + 12}" fill="#333" font-weight="600">${tr.name}</text><text x="4" y="${y0 + 26}" fill="#777">${(tr.inv ? lo + pad : hi - pad).toFixed(tr.name === "Torque Nm" ? 0 : 1)}</text><text x="4" y="${y0 + LH - 3}" fill="#777">${(tr.inv ? hi - pad : lo + pad).toFixed(tr.name === "Torque Nm" ? 0 : 1)}</text>`;
      // min/max envelope per pixel column; missing samples drawn as red ticks
      const cols = new Map(); let miss = "";
      for (let i = i0; i <= i1; i++) { const v = tr.get(i), c = Math.round(x(S.t[i])); if (skip(i, v)) continue; if (v === null) { miss += `<line x1="${c}" x2="${c}" y1="${y0}" y2="${y0 + LH}" stroke="#b3261e"/>`; continue; } const e = cols.get(c); if (!e) cols.set(c, [v, v]); else { if (v < e[0]) e[0] = v; if (v > e[1]) e[1] = v; } }
      let d = ""; for (const [c, [a, b]] of cols) d += `M${c} ${y(a).toFixed(1)}V${(y(b) + (Math.abs(y(b) - y(a)) < 0.8 ? 0.8 : 0)).toFixed(1)}`;
      svg += `<path d="${d}" stroke="#1f2a44" stroke-width="1" fill="none"/>${miss}`;
    });
    const ty = top + tracks.length * (LH + GAP) + 6;
    for (let k = 0; k <= 6; k++) { const t = w[0] + ((w[1] - w[0]) * k) / 6; svg += `<text x="${x(t)}" y="${ty}" text-anchor="${k === 0 ? "start" : k === 6 ? "end" : "middle"}" fill="#666">${hm(t)}</text>`; }
    svg += `</svg>`;
    const legend = TYPES.map((t) => `<span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${TYPE_COL[t]};margin:0 4px 0 10px"></span>${TYPE_NAME[t]}`).join("") + CLASSES.map((c) => `<span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${CLS_COL[c]};border:1px solid #bbb;margin:0 4px 0 10px"></span>${c}`).join("");
    $("gbw-chart").innerHTML = svg + `<div class="small note">${legend}. Faded flags with a dashed red edge are false alarms. ROP, torque and pressure show drilling samples only (re-grip pauses hidden); red ticks are missing pressure readings.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("gbw-stats")) return;
    for (const run of RUNS) { const s = simulate(run); SIMS.push(s); BASE.push(analyse(s)); }
    ["gbw-f", "gbw-s", "gbw-i", "gbw-w"].forEach((id) => ($(id).oninput = recompute));
    $("gbw-full").onclick = () => { win = null; renderChart(BASE[cur], DETS[cur]); };
    renderTabs(); recompute();
  });
})();
