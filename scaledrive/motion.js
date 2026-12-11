/* Held-out motion prediction eval (demo). Synthetic pedestrian tracks split by scene type, three predictors,
   error by scene type (ADE/FDE over 3 s), and the near misses that matter for a robot: a person enters the robot's
   lane and the prediction said they would not. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const HZ = 5, OBS = 2 * HZ, FUT = 3 * HZ, LANE = 0.75; // 5 Hz, observe 2 s, predict 3 s, robot lane |y| < 0.75 m
  const SCENES = ["open walk", "crowded", "sudden stop", "carrying a load", "occluded history"];
  function track(type, r) {
    let x = -4 + 2 * r(), y = (r() < 0.5 ? -1 : 1) * (1.2 + 2 * r()), sp = type === "carrying a load" ? 0.6 + 0.3 * r() : 1.1 + 0.5 * r();
    let hd = Math.atan2(-Math.sign(y) * (0.2 + 0.5 * r()), 1);
    const stopAt = OBS + 2 + Math.floor(r() * 6), turnAt = OBS + Math.floor(r() * 5), turn = (r() < 0.5 ? -1 : 1) * (0.5 + 0.6 * r());
    const pts = [];
    for (let k = 0; k < OBS + FUT; k++) {
      if (type === "crowded" && k === turnAt) hd += turn;
      let v = sp; if (type === "sudden stop" && k >= stopAt) v = 0;
      const wob = type === "carrying a load" ? 0.06 * Math.sin(k * 1.7) : 0;
      x += (v * Math.cos(hd)) / HZ + gauss(r) * 0.02; y += (v * Math.sin(hd)) / HZ + gauss(r) * 0.02 + wob;
      pts.push([x, y]);
    }
    if (type === "occluded history") for (let k = 3; k < 7; k++) pts[k] = null; // detector lost the person for 0.8 s
    return pts;
  }
  const DATA = []; { const r = rng(2026); SCENES.forEach((s) => { for (let i = 0; i < 40; i++) DATA.push({ id: `${s.split(" ")[0]}-${i + 1}`, scene: s, pts: track(s, r) }); }); }
  // predictors: observed history (with possible gaps) -> FUT future points
  const lastTwo = (h) => { const k = h.map((p, i) => (p ? i : -1)).filter((i) => i >= 0); const a = k[k.length - 1], b = k[k.length - 2]; return { p: h[a], v: [(h[a][0] - h[b][0]) * HZ / (a - b), (h[a][1] - h[b][1]) * HZ / (a - b)] }; };
  const PRED = {
    "Stay put": (h) => { const { p } = lastTwo(h); return Array(FUT).fill(p); },
    "Constant velocity": (h) => { const { p, v } = lastTwo(h); return Array.from({ length: FUT }, (_, k) => [p[0] + v[0] * (k + 1) / HZ, p[1] + v[1] * (k + 1) / HZ]); },
    "Damped velocity": (h, damp) => { const { p, v } = lastTwo(h); let x = p[0], y = p[1], f = 1; return Array.from({ length: FUT }, () => { f *= damp; x += v[0] * f / HZ; y += v[1] * f / HZ; return [x, y]; }); },
  };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const inLane = (seq) => seq.some((p) => Math.abs(p[1]) < LANE && p[0] > -1 && p[0] < 6);
  function evaluate(damp) {
    const res = {};
    for (const [name, f] of Object.entries(PRED)) {
      const by = {}; const misses = [];
      for (const t of DATA) {
        const h = t.pts.slice(0, OBS), fut = t.pts.slice(OBS), pr = f(h, damp);
        const ade = fut.reduce((s, p, k) => s + dist(p, pr[k]), 0) / FUT, fde = dist(fut[FUT - 1], pr[FUT - 1]);
        (by[t.scene] = by[t.scene] || []).push([ade, fde]);
        if (inLane(fut) && !inLane(pr)) misses.push(t);
      }
      res[name] = { by, misses };
    }
    return res;
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  function plot(t, damp) {
    const W = 300, H = 170, sx = (x) => 20 + (x + 6) * 20, sy = (y) => H / 2 - y * 20;
    const h = t.pts.slice(0, OBS), fut = t.pts.slice(OBS), pr = PRED["Constant velocity"](h), pd = PRED["Damped velocity"](h, damp);
    const line = (seq, c, dash) => `<polyline fill="none" stroke="${c}" stroke-width="2" ${dash ? 'stroke-dasharray="4 3"' : ""} points="${seq.filter(Boolean).map((p) => `${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(" ")}"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:340px;background:#fff;border:1px solid var(--line);border-radius:8px"><rect x="0" y="${sy(LANE)}" width="${W}" height="${2 * LANE * 20}" fill="#fbe7e5"/><text x="6" y="${sy(0) + 4}" font-size="9" fill="#b3261e">robot lane</text>${line(h, "#17181c")}${line(fut, "#1f7a4d")}${line(pr, "#b3261e", true)}${line(pd, "#2f5bea", true)}</svg><div class="note small">${esc(t.id)}: black observed, green truth, red dashed constant velocity, blue dashed damped</div>`;
  }
  function draw() {
    const damp = +document.getElementById("sd-d").value; document.getElementById("sd-dv").textContent = damp.toFixed(2);
    const R = evaluate(damp), names = Object.keys(R);
    const rows = SCENES.map((s) => `<tr><td>${s}</td>${names.map((n) => { const v = R[n].by[s]; return `<td class="mono">${mean(v.map((x) => x[0])).toFixed(2)} / ${mean(v.map((x) => x[1])).toFixed(2)}</td>`; }).join("")}</tr>`).join("");
    const cv = R["Damped velocity"].misses;
    document.getElementById("sd-out").innerHTML = `<div class="tablewrap" style="margin-top:12px"><table><tr><th>Scene type (40 tracks each)</th>${names.map((n) => `<th>${n}<div class="note">ADE / FDE, m</div></th>`).join("")}</tr>${rows}
      <tr><td><b>Near misses</b> <span class="note">enters the lane, predicted not to</span></td>${names.map((n) => `<td><span class="pill ${R[n].misses.length ? "bad" : "good"}">${R[n].misses.length}</span></td>`).join("")}</tr></table></div>
      <div class="label" style="margin-top:14px">Near misses by scene · constant velocity: ${SCENES.map((s) => `${s} ${R["Constant velocity"].misses.filter((t) => t.scene === s).length}`).join(" · ")}</div>
      <div class="label">Near misses by scene · damped (${damp.toFixed(2)}): ${SCENES.map((s) => `${s} ${cv.filter((t) => t.scene === s).length}`).join(" · ")}</div>
      <div class="grid2">${cv.slice(0, 2).map((t) => `<div>${plot(t, damp)}</div>`).join("") || '<p class="note">None at this setting.</p>'}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => { document.getElementById("sd-d").oninput = draw; draw(); });
})();
