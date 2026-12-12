/* Webcam posture benchmark (demo). Synthetic desk "frames": a simple 3D head and shoulder model in a known posture,
   projected through a pinhole laptop camera at three heights, for three body widths, three clothing types and three
   lighting conditions. Each release is a keypoint model (simulated, with condition-dependent errors) plus a posture
   pipeline that turns keypoints into neck flexion, head tilt and shoulder tilt, then a 0-100 score. The benchmark
   reports keypoint error, score error and class agreement per condition. Everything is invented, including the
   scoring rubric. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const D2R = Math.PI / 180;
  const FACTORS = {
    lighting: ["bright", "dim", "backlit"],
    camera: ["low (laptop on desk)", "eye level", "high"],
    body: ["narrow", "average", "broad"],
    clothing: ["fitted top", "loose top", "hood up"],
  };
  const CAM_H = { "low (laptop on desk)": -28, "eye level": 0, high: 14 }, SHOULDER_W = { narrow: 35, average: 40, broad: 47 };
  const KP = ["nose", "eye L", "eye R", "ear L", "ear R", "shoulder L", "shoulder R"];
  // ---- geometry: head points rotate about the base of the neck (flexion, then roll); shoulders tilt about their midpoint ----
  function body3d(p, W) {
    const head = { nose: [0, 25, 8], "eye L": [-3.2, 27, 6], "eye R": [3.2, 27, 6], "ear L": [-7.5, 22, 0], "ear R": [7.5, 22, 0] };
    const out = {}, f = p.flex * D2R, r = p.roll * D2R, s = p.sh * D2R;
    for (const [k, [x, y, z]] of Object.entries(head)) {
      const y1 = y * Math.cos(f) - z * Math.sin(f), z1 = y * Math.sin(f) + z * Math.cos(f);
      out[k] = [x * Math.cos(r) - y1 * Math.sin(r), x * Math.sin(r) + y1 * Math.cos(r), z1];
    }
    out["shoulder L"] = [-(W / 2) * Math.cos(s), -(W / 2) * Math.sin(s), 0]; out["shoulder R"] = [(W / 2) * Math.cos(s), (W / 2) * Math.sin(s), 0];
    return out;
  }
  function project(pts, camH) { // pinhole camera 60 cm in front, at eye level + camH, aimed at the chin
    const C = [0, 27 + camH, 60], T = [0, 15, 0], F = T.map((v, i) => v - C[i]), n = Math.hypot(...F); F.forEach((v, i) => (F[i] = v / n));
    const R = [1, 0, 0], U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]];
    const out = {}; for (const [k, P] of Object.entries(pts)) { const d = P.map((v, i) => v - C[i]), zc = d[0] * F[0] + d[1] * F[1] + d[2] * F[2]; out[k] = [320 + (600 * (d[0] * R[0] + d[1] * R[1] + d[2] * R[2])) / zc, 240 - (600 * (d[0] * U[0] + d[1] * U[1] + d[2] * U[2])) / zc]; }
    return out;
  }
  // ---- the scoring rubric (invented): applied to true angles for the label, to estimated angles for the product ----
  const score = (a) => Math.max(0, Math.min(100, 100 - 1.5 * Math.max(0, a.flex - 10) - 2 * Math.max(0, Math.abs(a.roll) - 5) - 3 * Math.max(0, Math.abs(a.sh) - 3)));
  const cls = (s) => (s >= 80 ? "good" : s >= 60 ? "fair" : "poor");
  // ---- the posture pipeline: keypoints -> angles ----
  const ratio = (k) => { const my = (k["shoulder L"][1] + k["shoulder R"][1]) / 2; return (my - k.nose[1]) / Math.hypot(k["shoulder R"][0] - k["shoulder L"][0], k["shoulder R"][1] - k["shoulder L"][1]); };
  const ang = (a, b) => Math.atan2(-(b[1] - a[1]), b[0] - a[0]) / D2R;
  // Fixed calibration: the ratio at 0 and 30 degrees for an average body at eye level.
  const CAL = (() => { const g = (flex) => ratio(project(body3d({ flex, roll: 0, sh: 0 }, 40), 0)); const g0 = g(0), g30 = g(30); return { g0, k: 30 / (g0 - g30) }; })();
  function estimate(k, neutralRatio) { return { flex: CAL.k * ((neutralRatio !== undefined ? neutralRatio : CAL.g0) - ratio(k)), roll: ang(k["ear L"], k["ear R"]), sh: ang(k["shoulder L"], k["shoulder R"]) }; }
  // ---- simulated keypoint models ----
  const MODELS = {
    "Release v1 (synthetic)": { sigma: { bright: 4, dim: 10, backlit: 18 }, looseLift: 24, hoodEar: 16, perUser: false, note: "keypoint model v1, fixed eye-level calibration" },
    "Release v2 (synthetic)": { sigma: { bright: 4, dim: 6, backlit: 8 }, looseLift: 6, hoodEar: 34, perUser: true, note: "keypoint model v2 trained on more low-light and loose-clothing frames but fewer hooded ones, plus a per-user neutral-posture calibration" },
  };
  function predict(true2d, c, m, r) {
    const out = {}; const sd = m.sigma[c.lighting];
    for (const k of KP) out[k] = [true2d[k][0] + sd * gauss(r), true2d[k][1] + sd * gauss(r)];
    if (c.clothing === "loose top") ["shoulder L", "shoulder R"].forEach((k, i) => { out[k][1] -= m.looseLift * (i ? 1.3 : 0.7); out[k][0] += (i ? 1 : -1) * m.looseLift * 0.5; }); // shoulders placed on the fabric outline, unevenly
    if (c.clothing === "hood up") ["ear L", "ear R"].forEach((k) => { out[k][1] += m.hoodEar * gauss(r); });                                      // ears hidden under the hood: guessed
    return out;
  }
  // ---- the benchmark set ----
  function build() {
    const r = rng(9), set = []; let id = 0;
    for (const lighting of FACTORS.lighting) for (const camera of FACTORS.camera) for (const body of FACTORS.body) for (const clothing of FACTORS.clothing) {
      const c = { lighting, camera, body, clothing }, W = SHOULDER_W[body];
      const neutral = project(body3d({ flex: 0, roll: 0, sh: 0 }, W), CAM_H[camera]);
      for (let i = 0; i < 6; i++) {
        const pose = { flex: 40 * r(), roll: -12 + 24 * r(), sh: -8 + 16 * r() };
        const t2 = project(body3d(pose, W), CAM_H[camera]), gold = score(pose);
        set.push({ id: `F${String(++id).padStart(3, "0")}`, c, pose, t2, neutral, gold, goldCls: cls(gold), seed: 1000 + id });
      }
    }
    return set;
  }
  const SET = build();
  const cache = {};
  function runRelease(name) {
    if (cache[name]) return cache[name]; const m = MODELS[name];
    return (cache[name] = SET.map((f) => {
      const r = rng(f.seed * 7 + name.length), pk = predict(f.t2, f.c, m, r), nk = m.perUser ? predict(f.neutral, f.c, m, r) : null;
      const est = estimate(pk, nk ? ratio(nk) : undefined), s = score(est), sw = Math.hypot(f.t2["shoulder R"][0] - f.t2["shoulder L"][0], f.t2["shoulder R"][1] - f.t2["shoulder L"][1]);
      const errs = KP.map((k) => Math.hypot(pk[k][0] - f.t2[k][0], pk[k][1] - f.t2[k][1]) / sw);
      return { f, pk, est, s, cl: cls(s), errs, pck: errs.filter((e) => e <= 0.05).length / KP.length, nerr: errs.reduce((a, b) => a + b, 0) / KP.length, serr: Math.abs(s - f.gold) };
    }));
  }
  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
  function summary(rows) { return { n: rows.length, pck: avg(rows.map((x) => x.pck)), nerr: avg(rows.map((x) => x.nerr)), mae: avg(rows.map((x) => x.serr)), agree: rows.filter((x) => x.cl === x.f.goldCls).length / rows.length, falsePoor: rows.filter((x) => x.cl === "poor" && x.f.goldCls !== "poor").length };
  }
  function figure(x) {
    const pts = [...KP.map((k) => x.f.t2[k]), ...KP.map((k) => x.pk[k])], xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs) - 20, y0 = Math.min(...ys) - 20, w = Math.max(...xs) - x0 + 20, h = Math.max(...ys) - y0 + 20;
    const draw = (k, col, dash) => {
      const kk = { ...k, mid: [(k["shoulder L"][0] + k["shoulder R"][0]) / 2, (k["shoulder L"][1] + k["shoulder R"][1]) / 2] };
      const lines = [["shoulder L", "shoulder R"], ["mid", "nose"], ["ear L", "eye L"], ["eye L", "eye R"], ["eye R", "ear R"]].map(([a, b]) => `<line x1="${kk[a][0].toFixed(1)}" y1="${kk[a][1].toFixed(1)}" x2="${kk[b][0].toFixed(1)}" y2="${kk[b][1].toFixed(1)}" stroke="${col}" stroke-width="2"${dash ? ' stroke-dasharray="5 3"' : ""}/>`).join("");
      return lines + KP.map((n) => `<circle cx="${k[n][0].toFixed(1)}" cy="${k[n][1].toFixed(1)}" r="3.5" fill="${col}"/>`).join("");
    };
    return `<svg viewBox="${x0.toFixed(0)} ${y0.toFixed(0)} ${w.toFixed(0)} ${h.toFixed(0)}" width="100%" style="max-height:260px;background:#fafaf7;border-radius:8px" role="img" aria-label="Labelled and predicted keypoints">${draw(x.f.t2, "#1f7a4d")}${draw(x.pk, "#b3261e", true)}</svg>
      <div class="row small" style="gap:12px"><span style="color:#1f7a4d">● labelled keypoints</span><span style="color:#b3261e">● release keypoints (dashed)</span></div>`;
  }
  const $ = (id) => document.getElementById(id);
  function render() {
    const rel = $("vt-rel").value, by = $("vt-by").value, other = Object.keys(MODELS).find((n) => n !== rel);
    const rows = runRelease(rel), orows = runRelease(other), tot = summary(rows), otot = summary(orows);
    const groups = FACTORS[by].map((v) => ({ v, s: summary(rows.filter((x) => x.f.c[by] === v)), o: summary(orows.filter((x) => x.f.c[by] === v)) }));
    const all = Object.entries(FACTORS).flatMap(([f, vs]) => vs.map((v) => ({ f, v, s: summary(rows.filter((x) => x.f.c[f] === v)) })));
    const worstC = all.reduce((a, g) => (g.s.mae > a.s.mae ? g : a), all[0]);
    const worst = rows.reduce((a, x) => (x.serr > a.serr ? x : a), rows[0]);
    const p = (v) => (100 * v).toFixed(1) + "%", d = (a, b, inv) => { const x = a - b; const good = inv ? x < 0 : x > 0; return Math.abs(x) < 1e-9 ? "" : `<span style="color:${good ? "var(--good)" : "var(--bad)"}">(${x > 0 ? "+" : ""}${Math.abs(x) < 1 && !inv ? (100 * x).toFixed(1) : x.toFixed(1)})</span>`; };
    $("vt-out").innerHTML = `<p class="small">${SET.length} labelled frames: every combination of 3 lighting, 3 camera heights, 3 body widths and 3 clothing types, with 6 postures each. ${esc(rel)}: ${esc(MODELS[rel].note)}.</p>
      <div class="grid3"><div class="card"><div class="label">Keypoints within 5% of shoulder width</div><div class="stat">${p(tot.pck)}</div><div class="note">${esc(other)}: ${p(otot.pck)}</div></div>
      <div class="card"><div class="label">Posture score error (0-100 scale)</div><div class="stat">${tot.mae.toFixed(1)}</div><div class="note">Mean absolute error. ${esc(other)}: ${otot.mae.toFixed(1)}. Worst condition: ${esc(worstC.v)} at ${worstC.s.mae.toFixed(1)}.</div></div>
      <div class="card"><div class="label">Same class as the label</div><div class="stat">${p(tot.agree)}</div><div class="note">Good / fair / poor. Frames wrongly called poor: ${tot.falsePoor} (${esc(other)}: ${otot.falsePoor}).</div></div></div>
      <div class="grid2" style="margin-top:14px;grid-template-columns:3fr 2fr"><div class="tablewrap"><table><tr><th>${esc(by)}</th><th>Frames</th><th>Keypoints within 5%</th><th>Mean keypoint error</th><th>Score error</th><th>Same class</th><th>Wrongly poor</th></tr>
      ${groups.map((g) => `<tr><td class="small"><b>${esc(g.v)}</b></td><td class="mono small">${g.s.n}</td><td class="mono small">${p(g.s.pck)} ${d(g.s.pck, g.o.pck)}</td><td class="mono small">${p(g.s.nerr)}</td><td class="mono small">${g.s.mae.toFixed(1)} ${d(g.s.mae, g.o.mae, true)}</td><td class="mono small">${p(g.s.agree)}</td><td class="mono small">${g.s.falsePoor}</td></tr>`).join("")}</table>
      <div class="note small" style="padding:8px 10px">Brackets: change against ${esc(other)} (percentage points for keypoints, score points for error).</div></div>
      <div class="card"><div class="label">Largest score error: ${worst.f.id}</div>${figure(worst)}<div class="small" style="margin-top:6px">${esc(Object.values(worst.f.c).join(" · "))}<br>Labelled flexion ${worst.f.pose.flex.toFixed(1)}°, head tilt ${worst.f.pose.roll.toFixed(1)}°, shoulder tilt ${worst.f.pose.sh.toFixed(1)}° → score ${worst.f.gold.toFixed(1)} (${worst.f.goldCls})<br>Estimated ${worst.est.flex.toFixed(1)}°, ${worst.est.roll.toFixed(1)}°, ${worst.est.sh.toFixed(1)}° → score ${worst.s.toFixed(1)} (${worst.cl})</div></div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("vt-rel").innerHTML = Object.keys(MODELS).map((n) => `<option>${esc(n)}</option>`).join("");
    $("vt-rel").value = "Release v2 (synthetic)";
    $("vt-rel").onchange = render; $("vt-by").onchange = render; render();
  });
})();
