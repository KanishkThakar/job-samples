/* Demonstration segmentation test set (demo). Nine synthetic machine-tending demonstrations (6-joint trajectories,
   gripper aperture and camera frame timestamps) with problems planted on purpose, the correct step boundaries, skill
   labels and send-back decisions, and a scorer for any segmenter's output: boundary timing, skill labels and the
   demonstrations it should have returned to the operator. Cell, stations, skills and numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DT = 1 / 30;                       // one joint sample per camera frame, 30 frames per second
  const SB_WINDOW = 0.3;                    // a gripper event needs camera frames within ±0.3 s to be checkable
  const SKILLS = ["reach", "grasp", "carry", "insert", "stack", "retreat", "press", "failed"];
  const COL = { reach: "#8fb3f0", grasp: "#2f5bea", carry: "#5a9b78", insert: "#c08a2c", stack: "#a15fb0", retreat: "#b9bcc6", press: "#d46a5a", failed: "#17181c" };

  // A synthetic cell: stations as 6-joint poses (rad). "pre" is the approach pose just above each station.
  const R0 = rng(4127);
  const pose = () => Array.from({ length: 6 }, () => +(-1.4 + 2.8 * R0()).toFixed(3));
  const ST = {};
  [["HOME", "home"], ["RACK", "blank rack"], ["LATHE", "lathe chuck"], ["LATHE_BTN", "lathe cycle-start button"], ["MILL", "mill vise"], ["MILL_BTN", "mill cycle-start button"], ["PALLET", "pallet"]]
    .forEach(([k, name]) => { const q = pose(); ST[k] = { key: k, name, q, pre: q.map((v, j) => +(v + (j === 1 || j === 2 ? 0.14 : 0)).toFixed(3)) }; });

  const mj = (x) => 10 * x ** 3 - 15 * x ** 4 + 6 * x ** 5; // minimum-jerk position profile
  // Build one demonstration step by step and record the hand-set boundaries and labels as we go.
  function build(id, seed, plan) {
    const r = rng(seed); let t = 0, q = ST.HOME.q.slice(), g = 0; const S = [], segs = [], events = []; let segStart = 0;
    const push = () => S.push({ t: +t.toFixed(4), q: q.slice(), g: +g.toFixed(3) });
    const move = (to, dur) => { const q0 = q.slice(), n = Math.round(dur / DT); for (let i = 1; i <= n; i++) { const s = mj(i / n); q = q0.map((v, j) => v + (to[j] - v) * s); t += DT; push(); } };
    const rest = (dur) => { const n = Math.round(dur / DT); for (let i = 0; i < n; i++) { t += DT; push(); } };
    const grip = (to, dur) => { const g0 = g, n = Math.round(dur / DT); for (let i = 1; i <= n; i++) { const prev = g; g = g0 + (to - g0) * (i / n); t += DT; push(); if ((g > 0.3) !== (prev > 0.3)) events.push({ at: +t.toFixed(3), kind: g > prev ? "close" : "open" }); } };
    const twitch = (amp) => { const q0 = q.slice(); move(q0.map((v, j) => v + (j < 3 ? amp : -amp / 2)), 0.25); move(q0, 0.25); };
    const seg = (skill, fn) => { fn(); const R = 0.35 + 0.15 * r(); const mid = t + R / 2; rest(R); segs.push({ skill, start: +segStart.toFixed(2), end: +mid.toFixed(2) }); segStart = mid; };
    const dur = (a, b) => a + (b - a) * r();
    const A = {
      reach: (X, o = {}) => seg("reach", () => { move(ST[X].pre, dur(1.6, 2.2)); if (o.twitch) { rest(0.2); twitch(o.twitch); } }),
      grasp: (X, o = {}) => seg("grasp", () => { move(ST[X].q, 0.7); grip(0.55, 0.3); if (o.slip) { rest(0.2); grip(0.12, 0.15); move(ST[X].q.map((v) => v + 0.04), 0.4); grip(0.55, 0.3); } }),
      failed: (X) => seg("failed", () => { move(ST[X].q, 0.7); grip(1.0, 0.3); move(ST[X].pre, 0.5); grip(0, 0.3); }),
      carry: (Y, o = {}) => seg("carry", () => { if (o.pause) { const from = q.slice(); move(from.map((v, j) => (v + ST[Y].pre[j]) / 2), dur(1.1, 1.4)); rest(o.pause); } move(ST[Y].pre, dur(1.2, 1.8)); if (o.twitch) { rest(0.2); twitch(o.twitch); } }),
      insert: (Y) => seg("insert", () => { move(ST[Y].q, 0.7); grip(0, 0.3); }),
      stack: (Y) => seg("stack", () => { move(ST[Y].q, 0.7); grip(0, 0.3); }),
      retreat: () => seg("retreat", () => move(ST.HOME.q, dur(1.5, 1.9))),
      press: (B) => seg("press", () => move(ST[B].q, dur(1.2, 1.5))),
    };
    rest(0.3); segStart = 0; plan(A);
    segs[segs.length - 1].end = +t.toFixed(2);
    return { id, S, segs, events };
  }
  // Smooth hand-tracking or teleoperation noise (slow sines), plus optional 5 Hz tremor.
  function addNoise(d, seed, amp, tremor) {
    const r = rng(seed); const w = Array.from({ length: 6 }, () => [0.3 + r(), 0.7 + r(), r() * 6.28, r() * 6.28]);
    d.S.forEach((s) => { s.q = s.q.map((v, j) => v + amp * (Math.sin(2 * Math.PI * w[j][0] * s.t + w[j][2]) + Math.sin(2 * Math.PI * w[j][1] * s.t + w[j][3])) / 2 + (tremor ? tremor * Math.sin(2 * Math.PI * 5 * s.t + j) : 0)); });
  }
  const DEMOS = [];
  function demo(meta, seed, plan, post) {
    const d = build(meta.id, seed, plan); Object.assign(d, meta);
    addNoise(d, seed + 1, meta.source === "hand" ? 0.006 : 0.002, meta.tremor || 0);
    d.frames = d.S.map((s) => s.t);
    if (post) post(d);
    if (meta.source === "hand") { const keep = new Set(d.frames); d.S = d.S.filter((s) => keep.has(s.t)); } // hand pose comes from the camera, so dropped frames drop joint samples too
    // Gold send-back decision, computed from the data: is any gripper event without camera frames around it?
    d.gaps = []; for (let i = 1; i < d.frames.length; i++) if (d.frames[i] - d.frames[i - 1] > 3.5 * DT) d.gaps.push([d.frames[i - 1], d.frames[i]]);
    d.blind = d.events.filter((e) => d.gaps.some(([a, b]) => a < e.at + SB_WINDOW && b > e.at - SB_WINDOW));
    d.sendBack = d.blind.length > 0;
    DEMOS.push(d);
  }
  const dropFrames = (d, a, b) => { d.frames = d.frames.filter((t) => t < a || t > b); };
  const ev = (d, k, n = 0) => d.events.filter((e) => e.kind === k)[n].at;

  demo({ id: "D1", task: "Load the lathe", source: "teleop", problem: "clean control" }, 11, (A) => { A.reach("RACK"); A.grasp("RACK"); A.carry("LATHE"); A.insert("LATHE"); A.retreat(); A.press("LATHE_BTN"); });
  demo({ id: "D2", task: "Unload the mill", source: "teleop", problem: "pause with a part in hand" }, 22, (A) => { A.reach("MILL"); A.grasp("MILL"); A.carry("PALLET", { pause: 1.4 }); A.stack("PALLET"); A.retreat(); });
  demo({ id: "D3", task: "Load the mill", source: "hand", problem: "re-grasp after a slip" }, 33, (A) => { A.reach("RACK"); A.grasp("RACK", { slip: true }); A.carry("MILL"); A.insert("MILL"); A.retreat(); A.press("MILL_BTN"); });
  demo({ id: "D4", task: "Carry a part from lathe to mill", source: "teleop", problem: "steps in a different order on the second machine" }, 44, (A) => { A.reach("LATHE"); A.grasp("LATHE"); A.carry("MILL"); A.insert("MILL"); A.press("MILL_BTN"); A.retreat(); });
  demo({ id: "D5", task: "Stack the pallet (two parts)", source: "teleop", problem: "teleoperation jitter", tremor: 0.0012 }, 55, (A) => { A.reach("RACK"); A.grasp("RACK"); A.carry("PALLET", { twitch: 0.05 }); A.stack("PALLET"); A.reach("RACK", { twitch: 0.05 }); A.grasp("RACK"); A.carry("PALLET"); A.stack("PALLET"); A.retreat(); });
  demo({ id: "D6", task: "Load the lathe", source: "hand", problem: "dropped frames as the gripper closes" }, 66, (A) => { A.reach("RACK"); A.grasp("RACK"); A.carry("LATHE"); A.insert("LATHE"); A.retreat(); A.press("LATHE_BTN"); }, (d) => { const c = ev(d, "close"); dropFrames(d, c - 0.25, c + 0.3); });
  demo({ id: "D7", task: "Unload the lathe", source: "teleop", problem: "failed grasp, then a retry" }, 77, (A) => { A.reach("LATHE"); A.failed("LATHE"); A.grasp("LATHE"); A.carry("PALLET"); A.stack("PALLET"); A.retreat(); });
  demo({ id: "D8", task: "Unload the mill", source: "hand", problem: "a few dropped frames mid-motion (should be kept)" }, 88, (A) => { A.reach("MILL"); A.grasp("MILL"); A.carry("PALLET"); A.stack("PALLET"); A.retreat(); }, (d) => { const s = d.segs; [[s[0], 0.45], [s[2], 0.4], [s[2], 0.7], [s[4], 0.5]].forEach(([g, f]) => { const a = g.start + f * (g.end - g.start); dropFrames(d, a, a + 0.12); }); });
  demo({ id: "D9", task: "Unload the lathe", source: "teleop", problem: "camera frames lost at the release" }, 99, (A) => { A.reach("LATHE"); A.grasp("LATHE"); A.carry("PALLET"); A.stack("PALLET"); A.retreat(); }, (d) => { const o = ev(d, "open"); dropFrames(d, o - 0.35, o + 0.2); });

  // Two synthetic segmenter releases, written as edits of the hand-set answer so each mistake is deliberate.
  const copy = (d) => d.segs.map((s) => ({ ...s }));
  const shift = (segs, dt, r) => { const o = segs.map((s) => ({ skill: s.skill, start: s.start, end: s.end })); for (let i = 0; i + 1 < o.length; i++) { o[i].end = o[i + 1].start = +(o[i].end + dt + (r ? 0.18 * (r() - 0.5) : 0)).toFixed(2); } return o; };
  const split = (segs, i, at, a, b) => { const s = segs[i]; segs.splice(i, 1, { skill: a || s.skill, start: s.start, end: +at.toFixed(2) }, { skill: b || s.skill, start: +at.toFixed(2), end: s.end }); return segs; };
  const D = (id) => DEMOS.find((d) => d.id === id);
  const V1 = {}, V2 = {};
  const rv = rng(2024); DEMOS.forEach((d) => { V1[d.id] = { send_back: false, segments: shift(copy(d), 0, rv) }; V2[d.id] = { send_back: false, segments: shift(copy(d), 0.17) }; }); // v1: small timing noise; v2: smoothing lag of 0.17 s
  { const s = D("D2").segs[2]; split(V1.D2.segments, 2, s.start + 0.5 * (s.end - s.start)); }              // pause cut the carry in two
  split(V1.D3.segments, 1, ev(D("D3"), "open") + 0.05); split(V2.D3.segments, 1, ev(D("D3"), "open") + 0.2);  // slip read as a new grasp (both)
  { const s = D("D5").segs; split(V1.D5.segments, 2, s[2].end - 0.45); split(V1.D5.segments, 5, s[4].end - 0.4, "reach", "reach"); } // jitter twitches read as new motions
  V1.D6.segments[1].end = +(V1.D6.segments[1].end + 0.45).toFixed(2); V1.D6.segments[2].start = V1.D6.segments[1].end; // boundary guessed across the frame gap
  V1.D7.segments[1].skill = "grasp";                                                                            // failed attempt kept as a real grasp
  V2.D4.segments[4].skill = "retreat"; V2.D4.segments[5].skill = "press";                                       // v2 snaps labels to the usual order
  V2.D6 = { send_back: true, segments: [] }; V2.D9 = { send_back: true, segments: [] };

  // Baseline computed live from the signals: cut at every pause and every gripper event, label by simple rules.
  function nearest(q) { let best = null, bd = 1e9; for (const k in ST) for (const p of [ST[k].q, ST[k].pre]) { const dd = Math.hypot(...p.map((v, j) => v - q[j])); if (dd < bd) { bd = dd; best = k; } } return best; }
  function baseline(d) {
    const S = d.S, still = S.map((s, i) => i > 0 && Math.hypot(...s.q.map((v, j) => v - S[i - 1].q[j])) / (s.t - S[i - 1].t) < 0.12);
    const cuts = []; let i = 1;
    while (i < S.length) { if (!still[i]) { i++; continue; } let k = i; while (k + 1 < S.length && still[k + 1]) k++; if (k - i + 1 >= 4 && i > 12 && k < S.length - 2) cuts.push((S[i].t + S[k].t) / 2); i = k + 1; }
    for (let j = 1; j < S.length; j++) if ((S[j].g > 0.3) !== (S[j - 1].g > 0.3) && !cuts.some((c) => Math.abs(c - S[j].t) < 0.45)) cuts.push(S[j].t);
    cuts.sort((a, b) => a - b);
    const bounds = [S[0].t, ...cuts, S[S.length - 1].t], segs = [];
    for (let b = 0; b + 1 < bounds.length; b++) {
      const a = bounds[b], z = bounds[b + 1], in_ = S.filter((s) => s.t >= a && s.t <= z); if (!in_.length) continue;
      const g0 = in_[0].g > 0.3, g1 = in_[in_.length - 1].g > 0.3, st = nearest(in_[in_.length - 1].q);
      const skill = !g0 && g1 ? "grasp" : g0 && !g1 ? (st === "PALLET" ? "stack" : "insert") : g1 ? "carry" : /BTN/.test(st) ? "press" : st === "HOME" ? "retreat" : "reach";
      segs.push({ skill, start: +a.toFixed(2), end: +z.toFixed(2) });
    }
    return { send_back: false, segments: segs };
  }
  const BASE = Object.fromEntries(DEMOS.map((d) => [d.id, baseline(d)]));
  const RELEASES = { "Segmenter v1 (synthetic)": V1, "Segmenter v2 (synthetic)": V2, "Baseline: cut at every pause and gripper event (computed)": BASE };

  // Scoring.
  function lev(a, b) { const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) m[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return m[a.length][b.length]; }
  function scoreDemo(d, out, tol) {
    const o = out && typeof out === "object" ? out : null; const sb = !!(o && o.send_back);
    const segs = o && Array.isArray(o.segments) ? o.segments.filter((s) => s && isFinite(+s.start) && isFinite(+s.end)).map((s) => ({ skill: String(s.skill || "").toLowerCase(), start: +s.start, end: +s.end })).sort((a, b) => a.start - b.start) : [];
    const gb = d.segs.slice(0, -1).map((s) => s.end), T = d.segs[d.segs.length - 1].end;
    const res = { d, sb, goldSb: d.sendBack, decisionOk: sb === d.sendBack, nGold: d.sendBack ? 0 : gb.length, matched: [], missed: [], extra: [], labelSec: 0, totalSec: d.sendBack ? 0 : T, seqDist: null, segs, noOutput: !o };
    if (d.sendBack || sb) { if (!d.sendBack) res.missed = gb.slice(); res.pass = res.decisionOk; return res; }
    const rb = segs.slice(0, -1).map((s) => s.end), pairs = [];
    gb.forEach((g, i) => rb.forEach((b, j) => { if (Math.abs(g - b) <= tol) pairs.push([Math.abs(g - b), i, j]); }));
    pairs.sort((a, b) => a[0] - b[0]); const ug = new Set(), ub = new Set();
    for (const [dd, i, j] of pairs) { if (ug.has(i) || ub.has(j)) continue; ug.add(i); ub.add(j); res.matched.push({ gold: gb[i], got: rb[j], err: dd }); }
    res.missed = gb.filter((_, i) => !ug.has(i)); res.extra = rb.filter((_, j) => !ub.has(j));
    const step = 0.02; let ok = 0, n = 0;
    for (let t = step / 2; t < T; t += step) { n++; const g = d.segs.find((s) => t >= s.start && t < s.end), r = segs.find((s) => t >= s.start && t < s.end); if (g && r && g.skill === r.skill) ok++; }
    res.labelSec = T * ok / n;
    res.seqDist = lev(d.segs.map((s) => s.skill), segs.map((s) => s.skill));
    res.pass = !res.missed.length && !res.extra.length && res.seqDist === 0;
    return res;
  }
  function scoreAll(rel, tol) {
    const rows = DEMOS.map((d) => scoreDemo(d, rel[d.id], tol));
    const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
    const m = sum((r) => r.matched.length), ng = sum((r) => r.nGold), nr = sum((r) => r.matched.length + r.extra.length);
    const P = nr ? m / nr : 0, Rc = ng ? m / ng : 0;
    return { rows, m, pass: rows.filter((r) => r.pass).length, P, R: Rc, F1: P + Rc ? 2 * P * Rc / (P + Rc) : 0, mae: m ? sum((r) => r.matched.reduce((a, x) => a + x.err, 0)) / m : 0, missed: sum((r) => r.missed.length), extra: sum((r) => r.extra.length),
      labelAcc: sum((r) => r.labelSec) / sum((r) => r.totalSec), caught: rows.filter((r) => r.goldSb && r.sb).length, nSb: rows.filter((r) => r.goldSb).length, falseSb: rows.filter((r) => !r.goldSb && r.sb).length };
  }

  // Drawing: joint speed, gripper aperture, camera frames, hand-set steps and the release's steps on one time axis.
  function plot(d, r) {
    const W = 900, L = 70, Rr = 10, T = d.segs[d.segs.length - 1].end, x = (t) => L + (t / T) * (W - L - Rr);
    const sp = d.S.map((s, i) => (i ? Math.hypot(...s.q.map((v, j) => v - d.S[i - 1].q[j])) / (s.t - d.S[i - 1].t) : 0)), mx = Math.max(...sp) * 1.05;
    const y1 = (v) => 10 + (1 - v / mx) * 70, y2 = (g) => 100 + (1 - g) * 36;
    const path = (arr, fy) => arr.map((v, i) => `${i && d.S[i].t - d.S[i - 1].t < 3.5 * DT ? "L" : "M"}${x(d.S[i].t).toFixed(1)},${fy(v).toFixed(1)}`).join("");
    let s = `<svg viewBox="0 0 ${W} 300" width="100%" role="img" aria-label="Demonstration ${d.id} timeline">`;
    const lab = (y, t) => `<text x="${L - 8}" y="${y}" font-size="11" text-anchor="end" fill="#5d6170">${t}</text>`;
    s += lab(48, "joint speed") + lab(122, "gripper") + lab(160, "camera") + lab(200, "hand-set") + lab(250, "release");
    s += `<path d="${path(sp, y1)}" fill="none" stroke="#2f5bea" stroke-width="1.4"/><path d="${path(d.S.map((q) => q.g), y2)}" fill="none" stroke="#5a9b78" stroke-width="1.6"/>`;
    s += `<rect x="${L}" y="152" width="${W - L - Rr}" height="12" fill="#e3f4ea"/>` + d.gaps.map(([a, b]) => `<rect x="${x(a)}" y="150" width="${Math.max(2, x(b) - x(a))}" height="16" fill="#b3261e"><title>no frames ${a.toFixed(2)} to ${b.toFixed(2)} s</title></rect>`).join("");
    d.events.forEach((e) => (s += `<line x1="${x(e.at)}" x2="${x(e.at)}" y1="96" y2="168" stroke="#5a9b78" stroke-dasharray="2 2"/>`));
    const band = (segs, y) => segs.map((g) => `<rect x="${x(g.start)}" y="${y}" width="${Math.max(1, x(Math.min(g.end, T)) - x(g.start))}" height="26" fill="${COL[g.skill] || "#ddd"}" stroke="#fff"><title>${esc(g.skill)} ${(+g.start).toFixed(2)} to ${(+g.end).toFixed(2)} s</title></rect>${x(Math.min(g.end, T)) - x(g.start) > 34 ? `<text x="${(x(g.start) + x(Math.min(g.end, T))) / 2}" y="${y + 17}" font-size="10.5" text-anchor="middle" fill="${g.skill === "failed" || g.skill === "grasp" ? "#fff" : "#17181c"}">${esc(g.skill)}</text>` : ""}`).join("");
    s += band(d.segs, 186);
    if (r.sb) s += `<rect x="${L}" y="236" width="${W - L - Rr}" height="26" fill="#fdf1d8"/><text x="${L + 8}" y="253" font-size="12" fill="#8a5a00">sent back to the operator</text>`; else s += band(r.segs, 236);
    r.matched.forEach((m) => (s += `<line x1="${x(m.got)}" x2="${x(m.got)}" y1="232" y2="266" stroke="#1f7a4d" stroke-width="2"/>`));
    r.extra.forEach((b) => (s += `<line x1="${x(b)}" x2="${x(b)}" y1="230" y2="268" stroke="#b3261e" stroke-width="2.5"/><text x="${x(b)}" y="279" font-size="10" text-anchor="middle" fill="#b3261e">extra</text>`));
    r.missed.forEach((b) => (s += `<line x1="${x(b)}" x2="${x(b)}" y1="182" y2="268" stroke="#8a5a00" stroke-width="2" stroke-dasharray="4 3"/><text x="${x(b)}" y="279" font-size="10" text-anchor="middle" fill="#8a5a00">missed</text>`));
    for (let t = 0; t <= T; t += 2) s += `<text x="${x(t)}" y="296" font-size="10" text-anchor="middle" fill="#5d6170">${t}s</text>`;
    return s + "</svg>" + `<div class="row small" style="gap:12px">${SKILLS.map((k) => `<span><span style="display:inline-block;width:11px;height:11px;background:${COL[k]};vertical-align:middle;border-radius:2px"></span> ${k}</span>`).join("")}<span class="note">Red on the camera row: frames missing. Dashed green: gripper closes or opens.</span></div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(RELEASES); let cur = names[0], rel = RELEASES[cur];
    $("bik-demo").innerHTML = DEMOS.map((d, i) => `<option value="${i}">${d.id} · ${esc(d.task)} · ${esc(d.problem)}</option>`).join("");
    const tabs = () => { $("bik-tabs").innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...$("bik-tabs").children].forEach((b) => (b.onclick = () => { cur = b.textContent; if (RELEASES[cur]) { rel = RELEASES[cur]; $("bik-ta").value = JSON.stringify(rel, null, 1); } else { $("bik-ta").value = JSON.stringify({ D1: { send_back: false, segments: [{ skill: "reach", start: 0, end: 2.4 }] } }, null, 1); $("bik-msg").textContent = "Edit the JSON, then press Score."; } tabs(); render(); })); };
    function render() {
      const tol = +$("bik-tol").value; $("bik-tol-v").textContent = tol.toFixed(2);
      const s = scoreAll(rel, tol), pc = (v) => (100 * v).toFixed(1) + "%";
      $("bik-sum").innerHTML = `<div class="grid3"><div class="card"><div class="label">Demonstrations fully right</div><div class="stat">${s.pass}/${DEMOS.length}</div><div class="note">Right send-back call, and for kept ones every boundary within ±${tol.toFixed(2)} s and the exact skill sequence.${rel !== V1 ? (() => { const b = scoreAll(V1, tol).rows; const fx = s.rows.filter((r, i) => r.pass && !b[i].pass).length, br = s.rows.filter((r, i) => !r.pass && b[i].pass); return ` Against v1: ${fx} fixed, ${br.length} newly broken${br.length ? " (" + br.map((r) => r.d.id).join(", ") + ")" : ""}.`; })() : ""}</div></div>
        <div class="card"><div class="label">Step boundaries</div><div class="stat">F1 ${s.F1.toFixed(2)}</div><div class="note">precision ${s.P.toFixed(2)} · recall ${s.R.toFixed(2)} · ${s.missed} missed (merged) · ${s.extra} extra (split) · ${s.m ? `mean timing error ${(1000 * s.mae).toFixed(0)} ms` : "no boundary within tolerance"}</div></div>
        <div class="card"><div class="label">Skill labels and send-backs</div><div class="stat">${pc(s.labelAcc)}</div><div class="note">of demonstration time carries the right skill label · sent back ${s.caught} of the ${s.nSb} that needed it · ${s.falseSb} kept one${s.falseSb === 1 ? "" : "s"} sent back by mistake</div></div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Demo</th><th>Planted problem</th><th>Send back?</th><th>Boundaries</th><th>Skill sequence</th><th></th></tr>${s.rows.map((r) => `<tr><td><b>${r.d.id}</b> <span class="note">${esc(r.d.task)} · ${r.d.source}</span></td><td class="small">${esc(r.d.problem)}</td>
          <td class="small">${r.goldSb ? "should: yes" : "should: no"} · ${r.sb ? "sent" : "kept"} ${r.decisionOk ? "" : '<span class="pill bad">wrong</span>'}</td>
          <td class="small mono">${r.goldSb ? "n/a" : `${r.matched.length}/${r.nGold}${r.missed.length ? ` · ${r.missed.length} missed` : ""}${r.extra.length ? ` · ${r.extra.length} extra` : ""}`}</td>
          <td class="small">${r.goldSb || r.sb ? "n/a" : r.seqDist === 0 ? "exact" : `${r.seqDist} edit${r.seqDist > 1 ? "s" : ""} · ${(100 * r.labelSec / r.totalSec).toFixed(0)}% of time right`}</td>
          <td>${r.pass ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'}</td></tr>`).join("")}</table></div>`;
      const d = DEMOS[+$("bik-demo").value], r = s.rows.find((x) => x.d === d);
      $("bik-plot").innerHTML = `<div class="card">${plot(d, r)}<div class="small" style="margin-top:8px">${d.sendBack ? `<span class="pill warn">should be sent back</span> no camera frames within ±${SB_WINDOW} s of the gripper ${d.blind.map((e) => `${e.kind === "close" ? "closing" : "opening"} at ${e.at.toFixed(2)} s`).join(", ")}, so the ${d.blind[0].kind === "close" ? "grasp" : "release"} cannot be checked.` : `<span class="pill info">keep</span> ${d.gaps.length ? `${d.gaps.length} short frame gap${d.gaps.length > 1 ? "s" : ""}, none near a gripper event.` : "every camera frame present."}`} Hand-set steps: ${d.segs.map((g) => `${g.skill} ${g.start.toFixed(2)}-${g.end.toFixed(2)} s`).join(", ")}.</div></div>`;
    }
    $("bik-ta").value = JSON.stringify(rel, null, 1);
    $("bik-go").onclick = () => { try { const v = JSON.parse($("bik-ta").value); if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("expected an object keyed by demo id"); rel = v; cur = "Paste my own"; $("bik-msg").textContent = ""; tabs(); render(); } catch (e) { $("bik-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    $("bik-tol").oninput = render; $("bik-demo").onchange = render;
    tabs(); render();
  });
})();
