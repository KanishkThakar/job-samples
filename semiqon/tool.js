/* Quantum dot characterization data test set (demo). Twelve synthetic double quantum dot devices, each with charge
   stability diagrams (plunger P1 against plunger P2, read by a sensor dot) on two sweeps and two cooldowns, and gate
   leakage sweeps per cooldown. Problems are planted on purpose; every device carries marked transition lines (from the
   model that generated it) and a marked call (pass, fail or re-measure, with the reason). Analysis builds run on the raw
   maps and are scored on transition lines found, artefacts rejected and devices graded correctly. Devices, maps and
   numbers are invented; the physics is a simplified constant-interaction model and every limit is a placeholder, not a
   device specification. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const median = (a) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

  const N = 60, V0 = 400, DV = 5;                  // 60 x 60 pixels, plungers swept 400 to 695 mV in 5 mV steps
  const GATES = ["P1", "P2", "B1", "B2", "B3"];   // two plungers, three barriers
  // Simplified placeholder limits, not taken from any device specification.
  const TOL = { k: 4.5, unreadable: 0.3, jump: 4, upsteps: 5, pairWin: 8, pairAmp: 0.25, pairs: 4, sensorRatio: 0.5, drift: 2, spacing: 0.15, shift: 3, leak: 50, lineHit: 0.6 };
  const REASONS = { none: "No problem", leakage: "Gate leakage", cooldown_change: "Cooldown-to-cooldown change", charge_jump: "Charge jump", sensor_loss: "Sensor sensitivity loss", drift: "Drift between sweeps", unreadable: "Map unreadable", telegraph: "Telegraph noise (rejected)" };
  const CALLS = { pass: "Pass", fail: "Fail", remeasure: "Re-measure" };
  const ORDER = ["leakage", "cooldown_change", "charge_jump", "sensor_loss", "drift", "unreadable", "telegraph"];
  const CALL_OF = { none: "pass", telegraph: "pass", leakage: "fail", cooldown_change: "fail", charge_jump: "remeasure", sensor_loss: "remeasure", drift: "remeasure", unreadable: "remeasure" };

  // Device model: lever arms a (1/mV), cross terms, interdot coupling c, sensor step per electron d1, d2, offsets o.
  const base = { a11: 1 / 60, a12: 0.25 / 60, a21: 0.22 / 55, a22: 1 / 55, c: 0.2, d1: 0.08, d2: 0.06, o1: -7.6, o2: -8.2, bgx: 0.0015, bgy: -0.001 };
  const DEV = [
    { id: "9201", die: "invented wafer W9-17, die D03", call: "pass", reason: "none", plant: "Nothing planted. A clean double dot honeycomb on both sweeps and both cooldowns." },
    { id: "9202", die: "invented wafer W9-17, die D11", call: "pass", reason: "none", plant: "Nothing planted. A second clean device with slightly different lever arms.", m: { a11: 1 / 64, a22: 1 / 52, o1: -7.1, o2: -8.6 } },
    { id: "9203", die: "invented wafer W9-17, die D07", call: "remeasure", reason: "charge_jump", plant: "A charge jump between rows 30 and 31 of the first sweep: every dot 1 line above it is shifted by about 5 pixels.", jump: [31, 0.45] },
    { id: "9204", die: "invented wafer W9-21, die D02", call: "pass", reason: "telegraph", plant: "Telegraph noise from a charge trap near the sensor in rows 18 to 44: the signal switches down and back up, which looks like extra transitions. The device itself is good; the switches must be rejected, not counted.", tele: [18, 44, 0.07, 0.06] },
    { id: "9205", die: "invented wafer W9-21, die D05", call: "remeasure", reason: "sensor_loss", plant: "The sensor dot loses sensitivity towards high P2: above row 30 the step per electron falls to 12% at the top of the map, so lines fade out. The dots are fine; the sensor needs retuning.", sens: [30, 0.12] },
    { id: "9206", die: "invented wafer W9-21, die D09", call: "remeasure", reason: "drift", plant: "The second sweep of the same gates is shifted by 15 mV in P1 and 10 mV in P2: the device drifted between sweeps.", drift: [15, 10] },
    { id: "9207", die: "invented wafer W9-24, die D04", call: "fail", reason: "leakage", plant: "Barrier B2 leaks only after the thermal cycle: clean on cooldown 1, several hundred pA at the top of the sweep on cooldown 2.", leak: "B2" },
    { id: "9208", die: "invented wafer W9-24, die D08", call: "fail", reason: "cooldown_change", plant: "On cooldown 2 dot 1 forms differently: its lever arm is 40% larger, so its lines sit about 30% closer together. The device does not behave the same way twice.", cd2: { a11: 1.4 / 60 } },
    { id: "9209", die: "invented wafer W9-24, die D12", call: "pass", reason: "none", plant: "Unusual but good: strong interdot coupling and a sensor much closer to dot 2, so interdot lines show up and moving an electron from dot 2 to dot 1 makes the signal step up.", m: { c: 0.5, d1: 0.05, d2: 0.15 } },
    { id: "9210", die: "invented wafer W9-30, die D01", call: "pass", reason: "none", plant: "Unusual but good: on cooldown 2 the whole honeycomb moves by a few pixels (offset charges rearranged), but the spacing and shape of the lines are unchanged.", cd2: { o1: -7.6 + 0.35, o2: -8.2 + 0.25 } },
    { id: "9211", die: "invented wafer W9-30, die D06", call: "pass", reason: "none", plant: "Unusual but good: the few-electron regime, so the lower-left of the map is empty and only a few lines of each dot appear.", m: { o1: -10.2, o2: -10.9 } },
    { id: "9212", die: "invented wafer W9-30, die D10", call: "pass", reason: "none", plant: "Unusual but good: strong cross-coupling from P1 to the sensor puts a steep background slope under the whole map. The transitions are clear once the slope is removed.", m: { bgx: -0.04 } },
  ];

  // Ground state of the double dot at one gate point (constant-interaction style energy).
  function occ(p, P1, P2) {
    const x1 = p.a11 * P1 + p.a12 * P2 + p.o1, x2 = p.a21 * P1 + p.a22 * P2 + p.o2;
    let best = null;
    for (let n1 = Math.max(0, Math.round(x1) - 3); n1 <= Math.round(x1) + 3; n1++) for (let n2 = Math.max(0, Math.round(x2) - 3); n2 <= Math.round(x2) + 3; n2++) {
      if (n1 < 0 || n2 < 0) continue;
      const u = (n1 - x1) ** 2 + (n2 - x2) ** 2 + 2 * p.c * (n1 - x1) * (n2 - x2);
      if (!best || u < best.u - 1e-12) best = { u, n1, n2 };
    }
    return [best.n1, best.n2];
  }
  // One map: sensor signal S[i][j] with i along P2 (slow axis, rows) and j along P1 (fast axis), plus the occupation behind it.
  function map(p, r, o) {
    const S = [], n = [];
    let tState = 0;
    for (let i = 0; i < N; i++) {
      const Srow = [], nrow = [];
      const pp = o.jump && i >= o.jump[0] ? Object.assign({}, p, { o1: p.o1 + o.jump[1] }) : p;
      const sens = o.sens && i > o.sens[0] ? 1 - (1 - o.sens[1]) * (i - o.sens[0]) / (N - 1 - o.sens[0]) : 1;
      for (let j = 0; j < N; j++) {
        const P1 = V0 + DV * j + (o.dV1 || 0), P2 = V0 + DV * i + (o.dV2 || 0), [n1, n2] = occ(pp, P1, P2);
        let s = 1 + p.bgx * j + p.bgy * i - sens * (p.d1 * n1 + p.d2 * n2) + gauss(r) * 0.006;
        if (o.tele && i >= o.tele[0] && i <= o.tele[1]) { if (r() < o.tele[3]) tState = 1 - tState; s -= tState * o.tele[2]; } else tState = 0;
        Srow.push(+s.toFixed(4)); nrow.push([n1, n2]);
      }
      S.push(Srow); n.push(nrow);
    }
    return { S, n };
  }
  function leakSweep(r, leaky) {
    const V = [], I = {};
    for (let v = 0; v <= 1000; v += 50) V.push(v);
    for (const g of GATES) I[g] = V.map((v) => +(gauss(r) * 2 + (g === leaky ? 600 * Math.exp((v - 1000) / 150) : 0)).toFixed(1));
    return { V, I };
  }
  // Marked transitions of the first sweep on cooldown 1: every fast-axis pixel pair where the dot occupation changes.
  function marks(n, jumpRow) {
    const lines = {}, other = new Set();
    for (let i = 0; i < N; i++) for (let j = 0; j < N - 1; j++) {
      const [a1, a2] = n[i][j], [b1, b2] = n[i][j + 1];
      if (a1 === b1 && a2 === b2) continue;
      let key = null;
      if (b1 === a1 + 1 && b2 === a2) key = `dot 1, ${a1}→${b1}`;
      else if (b2 === a2 + 1 && b1 === a1) key = `dot 2, ${a2}→${b2}`;
      if (key) (lines[key] = lines[key] || []).push([i, j]); else other.add(i * N + j);
    }
    return { lines, other };
  }

  function gen(D) {
    const r = rng(Number(D.id) * 7919), p = Object.assign({}, base, D.m || {});
    const p2 = Object.assign({}, p, { o1: p.o1 + gauss(r) * 0.03, o2: p.o2 + gauss(r) * 0.03 }, D.cd2 || {});
    const m1 = map(p, r, { jump: D.jump, tele: D.tele, sens: D.sens });
    const m2 = map(p, r, D.drift ? { dV1: D.drift[0], dV2: D.drift[1] } : {});
    const m3 = map(p2, r, {});
    const meas = { id: D.id, maps: { "cd1-s1": m1.S, "cd1-s2": m2.S, "cd2-s1": m3.S }, leakage: { cd1: leakSweep(r, null), cd2: leakSweep(r, D.leak || null) } };
    const mk = marks(m1.n);
    return { meas, occ: m1.n, gold: { call: D.call, reason: D.reason, lines: mk.lines, other: mk.other } };
  }

  // Analysis builds. Each reads one device's raw maps and leakage sweeps and returns a call, a reason, the transitions it found on the first map, and what it measured.
  function detect(S, opt) {
    const g = [];
    for (let i = 0; i < N; i++) { const row = []; for (let j = 0; j < N - 1; j++) row.push(S[i][j + 1] - S[i][j]); g.push(row); }
    if (opt.bg) for (const row of g) { const m = median(row); for (let j = 0; j < row.length; j++) row[j] -= m; }
    let thr = opt.thrAbs;
    if (!thr) { const all = g.flat(), m = median(all); thr = TOL.k * 1.4826 * median(all.map((v) => Math.abs(v - m))); }
    const down = [], up = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N - 1; j++) { if (g[i][j] < -thr) down.push({ i, j, a: -g[i][j] }); else if (g[i][j] > thr) up.push({ i, j, a: g[i][j] }); }
    return { down, up, thr };
  }
  const key = (t) => t.i * N + t.j;
  function shiftBest(A, B, R) { // best (dx, dy) aligning detection set B onto A
    const sa = new Set(A.map(key)); let best = { dx: 0, dy: 0, hit: -1 };
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      let hit = 0; for (const t of B) { const i = t.i - dy, j = t.j - dx; if (i >= 0 && i < N && j >= 0 && j < N && sa.has(i * N + j)) hit++; }
      if (hit > best.hit || (hit === best.hit && Math.abs(dx) + Math.abs(dy) < Math.abs(best.dx) + Math.abs(best.dy))) best = { dx, dy, hit };
    }
    return best;
  }
  function spacing(down) { // dominant spacing of transitions along the fast axis, from the averaged autocorrelation of each row
    const ac = new Array(30).fill(0);
    for (let i = 0; i < N; i++) { const v = new Array(N).fill(0); down.filter((t) => t.i === i).forEach((t) => (v[t.j] = 1)); for (let L = 1; L < 30; L++) for (let j = 0; j + L < N; j++) ac[L] += v[j] * v[j + L]; }
    let bestL = 0; for (let L = 4; L < 30; L++) if (ac[L] > (ac[bestL] || 0)) bestL = L;
    return bestL;
  }
  function analyze(meas, opt) {
    const flags = {}, diag = {};
    const d1 = detect(meas.maps["cd1-s1"], opt);
    let down = d1.down;
    diag.threshold = +d1.thr.toFixed(4);
    diag.up_steps = d1.up.length;
    // Telegraph noise
    if (opt.tele === "upsteps" && d1.up.length >= TOL.upsteps) {
      flags.telegraph = true; const drop = new Set();
      for (const u of d1.up) for (const t of down) if (t.i === u.i && t.j < u.j && t.j >= u.j - TOL.pairWin) drop.add(key(t));
      down = down.filter((t) => !drop.has(key(t))); diag.removed_as_telegraph = drop.size;
    }
    if (opt.tele === "pairs") {
      const drop = new Set(); let pairs = 0;
      const upKey = new Set(d1.up.map(key)), lined = (u) => [-1, 1].some((di) => [-2, -1, 0, 1, 2].some((dj) => upKey.has((u.i + di) * N + u.j + dj)));
      diag.up_steps_on_a_line = d1.up.filter(lined).length;
      for (const u of d1.up.filter((x) => !lined(x))) { const c = down.filter((t) => t.i === u.i && t.j < u.j && t.j >= u.j - TOL.pairWin && Math.abs(t.a - u.a) / Math.max(t.a, u.a) < TOL.pairAmp && !drop.has(key(t))).sort((a, b) => b.j - a.j)[0]; if (c) { drop.add(key(c)); pairs++; } }
      diag.matched_down_up_pairs = pairs;
      if (pairs >= TOL.pairs) { flags.telegraph = true; down = down.filter((t) => !drop.has(key(t))); diag.removed_as_telegraph = drop.size; }
    }
    diag.transitions_found = down.length;
    const share = down.length / (N * (N - 1)); diag.share_of_pixels_flagged = +share.toFixed(3);
    if (share > TOL.unreadable) flags.unreadable = true;
    // Charge jump: the shift that best lines up one row's transitions with the row below jumps by several pixels at once
    if (opt.jump) {
      let worst = { row: null, d: 0 };
      for (let i = 1; i < N; i++) {
        const a = new Set(down.filter((t) => t.i === i - 1).map((t) => t.j)), b = down.filter((t) => t.i === i).map((t) => t.j);
        if (a.size < 3 || b.length < 3) continue;
        let best = { s: 0, hit: -1 };
        for (let s = -6; s <= 6; s++) { const hit = b.filter((j) => a.has(j - s) || a.has(j - s - 1) || a.has(j - s + 1)).length; if (hit > best.hit || (hit === best.hit && Math.abs(s) < Math.abs(best.s))) best = { s, hit }; }
        if (best.hit >= 0.6 * Math.min(a.size, b.length) && Math.abs(best.s) > Math.abs(worst.d)) worst = { row: i, d: best.s };
      }
      diag.largest_row_to_row_shift_px = worst.d; diag.at_row = worst.row;
      if (Math.abs(worst.d) >= TOL.jump) flags.charge_jump = true;
    }
    // Sensor sensitivity: transitions per row in the top third against the bottom third
    if (opt.sensor) {
      const lo = down.filter((t) => t.i < 20).length, hi = down.filter((t) => t.i >= 40).length;
      diag.top_vs_bottom_third = lo ? +(hi / lo).toFixed(2) : null;
      if (lo && hi / lo < TOL.sensorRatio) flags.sensor_loss = true;
    }
    // Drift between two sweeps of the same gates
    const d2 = detect(meas.maps["cd1-s2"], opt).down;
    if (opt.drift) { const s = shiftBest(down, d2, 5); diag.sweep2_shift_px = [s.dx, s.dy]; if (Math.abs(s.dx) + Math.abs(s.dy) >= TOL.drift) flags.drift = true; }
    // Cooldown 1 against cooldown 2
    const d3 = detect(meas.maps["cd2-s1"], opt).down;
    if (opt.cool === "shift") { const s = shiftBest(d1.down, d3, 6); diag.cooldown2_shift_px = [s.dx, s.dy]; if (Math.abs(s.dx) + Math.abs(s.dy) >= TOL.shift) flags.cooldown_change = true; }
    if (opt.cool === "spacing") { const a = spacing(d1.down), b = spacing(d3); diag.dot1_spacing_px = [a, b]; if (a && Math.abs(b - a) / a > TOL.spacing) flags.cooldown_change = true; }
    // Gate leakage
    const leakMax = (cd) => Math.max(...GATES.map((gname) => Math.max(...meas.leakage[cd].I[gname].map(Math.abs))));
    diag.max_leakage_pA = { cd1: leakMax("cd1"), cd2: leakMax("cd2") };
    if (leakMax("cd1") > TOL.leak || (opt.leak === "all" && leakMax("cd2") > TOL.leak)) flags.leakage = true;
    const reason = ORDER.find((k) => flags[k]) || "none";
    return { call: CALL_OF[reason], reason, transitions: down.map((t) => [t.i, t.j]), diag };
  }

  const BUILDS = {
    "Analysis build A (synthetic)": { bg: false, thrAbs: 0.03, tele: "none", jump: false, sensor: false, drift: false, cool: "shift", leak: "cd1",
      about: "Transitions: fast-axis steps larger than a fixed 0.03, no background removal. Grading: leakage on cooldown 1 only, and a fail if the cooldown 2 map is shifted by 3 pixels or more. No checks for charge jumps, telegraph noise, sensor sensitivity or drift between sweeps." },
    "Analysis build B (synthetic)": { bg: true, tele: "upsteps", jump: true, sensor: true, drift: true, cool: "spacing", leak: "all",
      about: "Fixes: background slope removed row by row, a threshold set from the noise, a row-to-row shift check for charge jumps, a top-versus-bottom count for sensor sensitivity, a sweep-to-sweep shift for drift, line spacing (not position) between cooldowns, and leakage on every cooldown. New: any map with 5 or more up-steps is called telegraph noise, and every down-step up to 8 pixels before an up-step is deleted." },
    "Reference check (this page)": { bg: true, tele: "pairs", jump: true, sensor: true, drift: true, cool: "spacing", leak: "all",
      about: "The checks this page uses to show each marked answer can be read from the data: as build B, but telegraph noise is only a down-step followed within 8 pixels by an up-step of about the same size, at least 4 times, where the up-step does not continue a line through the rows above or below. Real interdot up-steps line up from row to row and are kept." },
  };

  // Scorer: works on any build's JSON output, built in or pasted.
  function scoreDev(G, out) {
    const res = { reasons: [], lines: 0, linesFound: 0, det: 0, spurious: 0, missedLines: [] };
    const names = Object.keys(G.gold.lines); res.lines = names.length;
    if (!out || typeof out !== "object") { res.call = "missing"; res.reason = "missing"; res.callOk = res.reasonOk = res.ok = false; res.reasons.push("no output for this device"); return res; }
    res.call = String(out.call || "pass"); res.reason = String(out.reason || "none");
    res.callOk = res.call === G.gold.call; res.reasonOk = res.reason === G.gold.reason;
    if (!res.callOk) res.reasons.push(`call ‘${CALLS[res.call] || res.call}’, marked ‘${CALLS[G.gold.call]}’`);
    if (!res.reasonOk) res.reasons.push(`reason ‘${REASONS[res.reason] || res.reason}’, marked ‘${REASONS[G.gold.reason]}’`);
    const T = Array.isArray(out.transitions) ? out.transitions.filter((t) => Array.isArray(t) && isFinite(t[0]) && isFinite(t[1])) : [];
    const has = new Set(T.map((t) => t[0] * N + t[1])), near = (i, j, set) => { for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (set.has((i + di) * N + j + dj)) return true; return false; };
    for (const nm of names) { const px = G.gold.lines[nm], hit = px.filter(([i, j]) => near(i, j, has)).length; if (hit / px.length >= TOL.lineHit) res.linesFound++; else res.missedLines.push(nm); }
    const allowed = new Set(G.gold.other); for (const nm of names) for (const [i, j] of G.gold.lines[nm]) allowed.add(i * N + j);
    res.det = T.length; res.spurious = T.filter(([i, j]) => !near(i, j, allowed)).length;
    res.ok = res.callOk && res.reasonOk;
    return res;
  }
  function score(outs) {
    const rows = DEV.map((D, i) => ({ D, s: scoreDev(DATA[i], outs[D.id]) }));
    const ART = ["charge_jump", "telegraph", "sensor_loss", "drift"];
    const art = rows.filter((r) => ART.includes(r.D.reason));
    const sum = (k) => rows.reduce((a, r) => a + r.s[k], 0);
    return {
      rows, lines: sum("lines"), linesFound: sum("linesFound"), det: sum("det"), spurious: sum("spurious"),
      artOk: art.filter((r) => r.s.reason === r.D.reason).length, art: art.length,
      callOk: rows.filter((r) => r.s.callOk).length,
      goodLookBad: rows.filter((r) => r.D.call === "pass" && r.s.call !== "pass" && r.s.call !== "missing"),
      weakOut: rows.filter((r) => r.D.call === "fail" && r.s.call === "pass"),
      pass: rows.filter((r) => r.s.ok).length, missing: rows.filter((r) => r.s.call === "missing").length,
    };
  }

  let DATA = null, RELEASES = {}, BASE = null;
  const st = { rel: null, dev: 0, view: "trans", map: "cd1-s1" };
  const $ = (id) => document.getElementById(id);

  function heat(S, over) {
    const C = 6, L = 46, B = 40, W = L + N * C + 10, H = N * C + B + 8;
    const flat = S.flat(), lo = Math.min(...flat), hi = Math.max(...flat);
    let g = "";
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const v = (S[i][j] - lo) / (hi - lo || 1), c = (a, b) => Math.round(a + (b - a) * v);
      g += `<rect x="${L + j * C}" y="${(N - 1 - i) * C + 4}" width="${C}" height="${C}" fill="rgb(${c(21, 232)},${c(23, 238)},${c(29, 254)})"/>`;
    }
    for (const o of over || []) for (const [i, j] of o.pts) g += `<rect x="${L + j * C + C / 2 + 0.5}" y="${(N - 1 - i) * C + 4 + 1}" width="${C - 2}" height="${C - 2}" fill="${o.color}" ${o.op ? `fill-opacity="${o.op}"` : ""}/>`;
    for (let k = 0; k <= N; k += 10) {
      g += `<text x="${L + k * C}" y="${N * C + 20}" text-anchor="middle" font-size="11" fill="#5d6170">${V0 + DV * k}</text>`;
      g += `<text x="${L - 5}" y="${(N - k) * C + 8}" text-anchor="end" font-size="11" fill="#5d6170">${V0 + DV * k}</text>`;
    }
    g += `<text x="${L + N * C / 2}" y="${N * C + 36}" text-anchor="middle" font-size="12" fill="#17181c">P1 (mV), fast axis</text><text x="12" y="${N * C / 2}" text-anchor="middle" font-size="12" fill="#17181c" transform="rotate(-90 12 ${N * C / 2})">P2 (mV)</text>`;
    const leg = (over || []).map((o) => `<span class="small" style="margin-right:14px"><span style="display:inline-block;width:10px;height:10px;background:${o.color};vertical-align:middle;margin-right:5px"></span>${esc(o.label)}</span>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Charge stability diagram">${g}</svg><div>${leg}</div>`;
  }
  function lineChart(L) {
    const W = 600, H = 300, Lm = 56, Rr = 12, T = 12, B = 42, V = L.V, all = GATES.flatMap((gn) => L.I[gn]);
    const y0 = Math.min(-10, ...all), y1 = Math.max(TOL.leak * 1.5, ...all);
    const X = (v) => Lm + v / 1000 * (W - Lm - Rr), Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const COL = { P1: "#2f5bea", P2: "#1f7a4d", B1: "#8a5a00", B2: "#b3261e", B3: "#5d6170" };
    let g = "";
    const stp = [10, 20, 50, 100, 200, 500].find((s) => (y1 - y0) / s <= 7);
    for (let t = Math.ceil(y0 / stp) * stp; t <= y1; t += stp) g += `<line x1="${Lm}" x2="${W - Rr}" y1="${Y(t)}" y2="${Y(t)}" stroke="#ecebe5"/><text x="${Lm - 6}" y="${Y(t) + 4}" text-anchor="end" font-size="11" fill="#5d6170">${t}</text>`;
    for (let v = 0; v <= 1000; v += 200) g += `<text x="${X(v)}" y="${H - B + 16}" text-anchor="middle" font-size="11" fill="#5d6170">${v}</text>`;
    g += `<line x1="${Lm}" x2="${W - Rr}" y1="${Y(TOL.leak)}" y2="${Y(TOL.leak)}" stroke="#b3261e" stroke-dasharray="5 4"/><text x="${W - Rr}" y="${Y(TOL.leak) - 4}" text-anchor="end" font-size="11" fill="#b3261e">placeholder limit ${TOL.leak} pA</text>`;
    for (const gn of GATES) g += `<polyline fill="none" stroke="${COL[gn]}" stroke-width="1.8" points="${V.map((v, k) => `${X(v).toFixed(1)},${Y(L.I[gn][k]).toFixed(1)}`).join(" ")}"/>`;
    g += `<text x="${(Lm + W - Rr) / 2}" y="${H - 8}" text-anchor="middle" font-size="12" fill="#17181c">Gate voltage (mV), other gates grounded</text><text x="14" y="${(T + H - B) / 2}" text-anchor="middle" font-size="12" fill="#17181c" transform="rotate(-90 14 ${(T + H - B) / 2})">Leakage current (pA)</text>`;
    const leg = GATES.map((gn) => `<span class="small" style="margin-right:12px"><span style="display:inline-block;width:14px;height:3px;background:${COL[gn]};vertical-align:middle;margin-right:5px"></span>${gn}</span>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gate leakage sweeps">${g}</svg><div>${leg}</div>`;
  }

  function renderChart() {
    const G = DATA[st.dev], out = RELEASES[st.rel][DEV[st.dev].id];
    let html = "";
    if (st.view === "map") html = heat(G.meas.maps[st.map]);
    else if (st.view === "trans") {
      const gold = Object.values(G.gold.lines).flat(), T = out && Array.isArray(out.transitions) ? out.transitions : [];
      const allowed = new Set(G.gold.other); gold.forEach(([i, j]) => allowed.add(i * N + j));
      const ok = (i, j) => { for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (allowed.has((i + di) * N + j + dj)) return true; return false; };
      html = heat(G.meas.maps["cd1-s1"], [{ pts: gold, color: "#f7f6f2", op: 0.85, label: "Marked transitions" }, { pts: T.filter(([i, j]) => ok(i, j)), color: "#2f5bea", label: "Found by this build" }, { pts: T.filter(([i, j]) => !ok(i, j)), color: "#b3261e", label: "Spurious (no marked transition within 1 pixel)" }]);
    } else {
      html = `<div class="label">Cooldown 1</div>${lineChart(G.meas.leakage.cd1)}<div class="label" style="margin-top:10px">Cooldown 2, after a thermal cycle</div>${lineChart(G.meas.leakage.cd2)}`;
    }
    $("sqn-chart").innerHTML = html;
  }
  function renderInfo() {
    const D = DEV[st.dev], G = DATA[st.dev], out = RELEASES[st.rel][D.id], s = scoreDev(G, out);
    const d1 = Object.keys(G.gold.lines).filter((k) => k.startsWith("dot 1")).length, d2 = Object.keys(G.gold.lines).filter((k) => k.startsWith("dot 2")).length;
    let h = `<div class="label">Device ${esc(D.id)}</div><div class="small" style="margin-bottom:6px">Double dot, ${esc(D.die)} · first map has ${d1} dot 1 lines and ${d2} dot 2 lines marked</div>
      <div class="small note" style="margin-bottom:8px">Planted: ${esc(D.plant)}</div>
      <div class="small"><b>Marked:</b> ${esc(CALLS[D.call])}${D.reason !== "none" ? ` · ${esc(REASONS[D.reason])}` : ""}</div>`;
    if (out) h += `<div class="small"><b>${esc(st.rel)}:</b> ${esc(CALLS[out.call] || out.call)}${out.reason && out.reason !== "none" ? ` · ${esc(REASONS[out.reason] || out.reason)}` : ""} · ${s.linesFound} of ${s.lines} lines found · ${s.spurious} spurious of ${s.det} transitions</div>`;
    h += `<div style="margin:8px 0">${s.ok ? '<span class="pill good">graded right</span>' : '<span class="pill bad">graded wrong</span>'} ${s.reasons.map((x) => `<span class="small">${esc(x)}</span>`).join("; ")}</div>`;
    if (s.missedLines.length) h += `<div class="small note">Lines not found: ${esc(s.missedLines.join(" · "))}</div>`;
    if (out && out.diag) h += `<div class="label" style="margin-top:10px">What this build measured</div><pre style="margin:0;font-size:12px">${esc(JSON.stringify(out.diag, null, 1))}</pre>`;
    if (BUILDS[st.rel]) h += `<div class="small note" style="margin-top:8px">${esc(BUILDS[st.rel].about)}</div>`;
    $("sqn-info").innerHTML = h;
  }
  function render() {
    $("sqn-tabs").innerHTML = Object.keys(RELEASES).map((k) => `<button class="${k === st.rel ? "on" : ""}" data-rel="${esc(k)}">${esc(k)}</button>`).join("");
    const S = score(RELEASES[st.rel]);
    const stat = (v, l, n) => `<div class="card"><div class="stat">${v}</div><div class="small">${l}</div>${n ? `<div class="small note">${n}</div>` : ""}</div>`;
    $("sqn-stats").innerHTML = [
      stat(`${S.linesFound}<small> / ${S.lines}</small>`, "marked transition lines found", `on the first map of every device · ${S.spurious} spurious of ${S.det} transitions reported`),
      stat(`${S.artOk}<small> / ${S.art}</small>`, "artefacts named and rejected", "charge jump, telegraph noise, sensor loss, drift"),
      stat(`${S.callOk}<small> / ${DEV.length}</small>`, "devices graded with the right call", `${S.pass} with the right reason too`),
      stat(`${S.goodLookBad.length}`, "good devices made to look bad", S.goodLookBad.length ? `devices ${S.goodLookBad.map((r) => r.D.id).join(", ")}` : "none"),
      stat(`${S.weakOut.length}`, "failing devices passed", S.weakOut.length ? `devices ${S.weakOut.map((r) => r.D.id).join(", ")}` : "none"),
      stat(`${S.det ? ((100 * S.spurious) / S.det).toFixed(1) : "0.0"}<small>%</small>`, "of reported transitions are spurious", (S.missing ? `${S.missing} device${S.missing === 1 ? "" : "s"} missing from this output · ` : "") + "no marked transition within 1 pixel"),
    ].join("");
    const base = score(RELEASES[BASE]);
    const lost = (i) => st.rel !== BASE && base.rows[i].s.ok && !S.rows[i].s.ok;
    $("sqn-table").innerHTML = `<thead><tr><th>Device</th><th>Marked</th><th>${esc(st.rel)}</th><th>Lines found</th><th>Spurious</th><th>Result</th></tr></thead><tbody>` +
      S.rows.map((r, i) => {
        const o = RELEASES[st.rel][r.D.id] || {};
        return `<tr data-i="${i}" style="cursor:pointer${i === st.dev ? ";background:#e8eefe" : ""}"><td class="mono">${r.D.id}</td><td class="small">${esc(CALLS[r.D.call])}${r.D.reason !== "none" ? ` · ${esc(REASONS[r.D.reason])}` : ""}</td>
          <td class="small">${esc(CALLS[o.call] || o.call || "missing")}${o.reason && o.reason !== "none" ? ` · ${esc(REASONS[o.reason] || o.reason)}` : ""}</td>
          <td class="small">${r.s.linesFound} / ${r.s.lines}</td><td class="small">${r.s.spurious}${r.s.det ? ` of ${r.s.det}` : ""}</td>
          <td>${r.s.ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'}${lost(i) ? ' <span class="pill warn">regression</span>' : ""}</td></tr>`;
      }).join("") + "</tbody>";
    const regs = S.rows.filter((r, i) => lost(i)), fixed = S.rows.filter((r, i) => st.rel !== BASE && !base.rows[i].s.ok && r.s.ok);
    $("sqn-reg").innerHTML = st.rel === BASE ? `<span class="note">${esc(BASE)} is the baseline for regressions.</span>` :
      `Against ${esc(BASE)}: <b>${fixed.length}</b> device${fixed.length === 1 ? "" : "s"} now graded right (${fixed.map((r) => r.D.id).join(", ") || "none"}), <b>${regs.length}</b> that used to be right and now are not${regs.length ? ` (${regs.map((r) => `${r.D.id}: ${r.s.reasons.join(", ")}`).join(" · ")})` : ""}.`;
    $("sqn-dev").value = String(st.dev);
    $("sqn-vtabs").innerHTML = [["trans", "Transitions on the first map"], ["map", "Sensor signal"], ["leak", "Gate leakage"]].map(([k, l]) => `<button class="${k === st.view ? "on" : ""}" data-v="${k}">${l}</button>`).join("");
    $("sqn-map").disabled = st.view !== "map";
    renderChart(); renderInfo();
  }
  function scorePasted() {
    $("sqn-err").textContent = "";
    let j; try { j = JSON.parse($("sqn-json").value); } catch (e) { $("sqn-err").textContent = "Not valid JSON: " + e.message; return; }
    if (!j || typeof j !== "object" || Array.isArray(j)) { $("sqn-err").textContent = "Expected an object keyed by device id, e.g. {\"9201\": {...}}."; return; }
    if (!DEV.some((D) => j[D.id])) { $("sqn-err").textContent = "No known device ids found (9201 to 9212)."; return; }
    RELEASES["My analysis"] = j; st.rel = "My analysis"; render();
  }

  function init() {
    DATA = DEV.map(gen);
    for (const [name, opt] of Object.entries(BUILDS)) { RELEASES[name] = {}; DEV.forEach((D, i) => (RELEASES[name][D.id] = analyze(DATA[i].meas, opt))); }
    BASE = Object.keys(BUILDS)[0]; st.rel = BASE;
    $("sqn-dev").innerHTML = DEV.map((D, i) => `<option value="${i}">${D.id} · ${esc(D.die)}</option>`).join("");
    $("sqn-map").innerHTML = [["cd1-s1", "Cooldown 1, sweep 1"], ["cd1-s2", "Cooldown 1, sweep 2"], ["cd2-s1", "Cooldown 2, sweep 1"]].map(([k, l]) => `<option value="${k}">${l}</option>`).join("");
    const strip = (o) => { const c = {}; for (const [k, v] of Object.entries(o)) c[k] = { call: v.call, reason: v.reason, transitions: v.transitions }; return c; };
    $("sqn-json").value = JSON.stringify(strip(RELEASES[Object.keys(BUILDS)[1]]));
    $("sqn-tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { st.rel = b.dataset.rel; render(); } };
    $("sqn-vtabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { st.view = b.dataset.v; render(); } };
    $("sqn-table").onclick = (e) => { const tr = e.target.closest("tr[data-i]"); if (tr) { st.dev = +tr.dataset.i; render(); } };
    $("sqn-dev").onchange = () => { st.dev = +$("sqn-dev").value; render(); };
    $("sqn-map").onchange = () => { st.map = $("sqn-map").value; render(); };
    $("sqn-score").onclick = scorePasted;
    render();
  }
  window.addEventListener("DOMContentLoaded", init);
})();
