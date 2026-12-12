/* Store camera alert test set (demo). Twelve synthetic three-minute clips under different light, camera angle and
   crowd levels, reduced to what an annotator would label: people in the queue and staff at the counter every 2 s.
   Queue and unstaffed-counter events are computed from those labels by a fixed rule, two synthetic model releases
   produce counts with condition-dependent misses and double counts, the same rule turns their counts into alerts, and
   everything is scored per condition. All clips and numbers are generated; no video is involved.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const STEP = 2, LEN = 180, N = LEN / STEP, QUEUE_HOLD = 20, STAFF_HOLD = 30, TOL = 10;
  const K = (id, light, angle, crowd, peak, gap) => ({ id, light, angle, crowd, peak, gap });
  const CLIPS = [
    K("V01", "day", "front", "quiet", 3, null), K("V02", "day", "front", "busy", 8, null), K("V03", "day", "high", "busy", 9, null),
    K("V04", "day", "high", "quiet", 5, null), K("V05", "night", "front", "quiet", 3, null), K("V06", "night", "front", "busy", 8, null),
    K("V07", "night", "high", "busy", 9, [100, 150]), K("V08", "glare", "front", "busy", 8, null), K("V09", "glare", "front", "quiet", 4, [40, 96]),
    K("V10", "glare", "high", "busy", 9, null), K("V11", "night", "front", "quiet", 3, [60, 110]), K("V12", "day", "front", "busy", 7, [120, 170]),
  ];
  // Annotated truth per 2 s frame: queue length follows a rise and fall towards the clip's peak; staff is 1-2 except in a gap.
  function truth(clip, idx) {
    const r = rng(1000 + idx * 17); let q = 0; const qs = [], ss = [];
    for (let i = 0; i < N; i++) {
      const t = i * STEP, target = clip.peak * Math.pow(Math.sin(Math.PI * Math.min(1, t / (LEN * 0.9))), 0.7);
      if (q < target - 0.5 && r() < 0.55) q++; else if (q > target + 0.5 && r() < 0.55) q--; else if (r() < 0.12) q += r() < 0.5 ? -1 : 1;
      q = Math.max(0, q); qs.push(q);
      ss.push(clip.gap && t >= clip.gap[0] && t < clip.gap[1] ? 0 : t > 60 && t < 90 && clip.crowd === "busy" ? 2 : 1);
    }
    return { q: qs, s: ss };
  }
  // A synthetic model: each person is missed with a probability that depends on the conditions, and high cameras
  // sometimes count one person twice. v2 adds a 3-frame median filter.
  const RELEASES = {
    "Model v1 (synthetic)": { night: 0.25, glareStaff: 0.6, occl: 0.05, dup: 0.04, median: false },
    "Model v2 (synthetic)": { night: 0.08, glareStaff: 0.55, occl: 0.02, dup: 0.22, median: true },
  };
  function predict(clip, idx, tr, p, ri) {
    const r = rng(5000 + idx * 31 + ri * 977);
    const miss = (n, staff) => 0.03 + (clip.light === "night" ? p.night : 0) + (staff && clip.light === "glare" ? p.glareStaff : 0) + (!staff && n > 4 ? p.occl * (n - 4) : 0);
    const count = (n, staff) => { let c = 0; const m = Math.min(0.9, miss(n, staff)); for (let k = 0; k < n; k++) { if (r() >= m) c++; if (!staff && clip.angle === "high" && r() < p.dup) c++; } return c; };
    let q = tr.q.map((n) => count(n, false)), s = tr.s.map((n) => count(n, true));
    if (p.median) { const med = (a) => a.map((_, i) => { const w = a.slice(Math.max(0, i - 1), i + 2).sort((x, y) => x - y); return w[Math.floor(w.length / 2)]; }); q = med(q); s = med(s); }
    return { q, s };
  }
  // One rule for gold and for releases: a queue alert when the count stays at or above the threshold for 20 s,
  // an unstaffed alert when staff stays at 0 for 30 s. Each run fires once, at the moment the hold time is reached.
  function events(series, thr) {
    const out = [];
    const runs = (ok, hold, type) => { let start = null; series[type === "queue" ? "q" : "s"].forEach((v, i) => { const t = i * STEP; if (ok(v)) { if (start === null) start = t; if (t - start === hold) out.push({ type, t }); } else start = null; }); };
    runs((v) => v >= thr, QUEUE_HOLD, "queue"); runs((v) => v === 0, STAFF_HOLD, "unstaffed");
    return out;
  }
  function match(gold, pred) {
    const used = new Set(); let tp = 0;
    gold.forEach((g) => { const k = pred.findIndex((p, i) => !used.has(i) && p.type === g.type && Math.abs(p.t - g.t) <= TOL); if (k >= 0) { used.add(k); tp++; } });
    return { tp, fn: gold.length - tp, fp: pred.length - used.size };
  }
  function evaluate(thr) {
    const T = CLIPS.map((c, i) => truth(c, i));
    const res = {};
    Object.entries(RELEASES).forEach(([name, p], ri) => {
      res[name] = CLIPS.map((c, i) => {
        const pr = predict(c, i, T[i], p, ri), g = events(T[i], thr), e = events(pr, thr);
        const mae = pr.q.reduce((a, v, k) => a + Math.abs(v - T[i].q[k]), 0) / N;
        const byType = (ty) => match(g.filter((x) => x.type === ty), e.filter((x) => x.type === ty));
        return { clip: c, truth: T[i], pred: pr, gold: g, ev: e, mae, queue: byType("queue"), staff: byType("unstaffed") };
      });
    });
    return res;
  }
  const sum = (rows, f) => rows.reduce((a, r) => a + f(r), 0);
  const agg = (rows) => ({ mae: sum(rows, (r) => r.mae) / rows.length, qtp: sum(rows, (r) => r.queue.tp), qn: sum(rows, (r) => r.queue.tp + r.queue.fn), qfp: sum(rows, (r) => r.queue.fp), stp: sum(rows, (r) => r.staff.tp), sn: sum(rows, (r) => r.staff.tp + r.staff.fn), sfp: sum(rows, (r) => r.staff.fp) });
  const COND = [["light", ["day", "night", "glare"]], ["angle", ["front", "high"]], ["crowd", ["quiet", "busy"]]];
  const cell = (a) => `<td class="mono">${a.mae.toFixed(2)}</td><td class="mono">${a.qn ? `${a.qtp}/${a.qn}` : "-"}${a.qfp ? ` <span class="pill warn">+${a.qfp} false</span>` : ""}</td><td class="mono">${a.sn ? `${a.stp}/${a.sn}` : "-"}${a.sfp ? ` <span class="pill warn">+${a.sfp} false</span>` : ""}</td>`;
  function chart(row, thr) {
    const W = 640, H = 220, L = 34, R = 10, T = 10, B = 28, maxY = Math.max(10, ...row.truth.q, ...row.pred.q) + 1;
    const x = (t) => L + (t / (LEN - STEP)) * (W - L - R), y = (v) => T + (1 - v / maxY) * (H - T - B);
    const line = (a, c, w, dash) => `<path d="${a.map((v, i) => `${i ? "L" : "M"}${x(i * STEP).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="${c}" stroke-width="${w}"${dash ? ' stroke-dasharray="4 3"' : ""}/>`;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Queue length over the clip">`;
    for (let v = 0; v <= maxY; v += 2) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}</text>`;
    for (let t = 0; t <= LEN; t += 30) s += `<text x="${x(Math.min(t, LEN - STEP))}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${t}s</text>`;
    s += `<line x1="${L}" x2="${W - R}" y1="${y(thr)}" y2="${y(thr)}" stroke="#b3261e" stroke-dasharray="2 3"/>`;
    if (row.clip.gap) s += `<rect x="${x(row.clip.gap[0])}" y="${T}" width="${x(row.clip.gap[1]) - x(row.clip.gap[0])}" height="${H - T - B}" fill="#fdf1d8" opacity=".7"/>`;
    s += line(row.truth.q, "#17181c", 2.4) + line(row.pred.q, "#2f5bea", 1.8, true);
    row.gold.forEach((e) => (s += `<circle cx="${x(e.t)}" cy="${T + 6}" r="5" fill="${e.type === "queue" ? "#17181c" : "#8a5a00"}"/>`));
    row.ev.forEach((e) => (s += `<rect x="${x(e.t) - 4}" y="${T + 14}" width="8" height="8" fill="${e.type === "queue" ? "#2f5bea" : "#c08a2c"}"/>`));
    return s + "</svg>";
  }
  function run() {
    const thr = +document.getElementById("ty-thr").value; document.getElementById("ty-thr-v").textContent = thr;
    const res = evaluate(thr), names = Object.keys(res);
    const all = names.map((n) => agg(res[n]));
    document.getElementById("ty-sum").innerHTML = names.map((n, i) => `<div class="card"><div class="label">${esc(n)}</div><div class="stat">${all[i].qtp}/${all[i].qn} <small>queue alerts caught, ${all[i].qfp} false</small></div><div class="note">Unstaffed counter: ${all[i].stp}/${all[i].sn} caught, ${all[i].sfp} false. Mean queue count error ${all[i].mae.toFixed(2)} people per frame.</div></div>`).join("");
    let rows = "";
    COND.forEach(([k, vals]) => vals.forEach((v, j) => {
      const n = CLIPS.filter((c) => c[k] === v).length;
      rows += `<tr${j === 0 ? ' style="border-top:2px solid var(--line)"' : ""}><td>${j === 0 ? `<b>${k}</b> ` : ""}${v} <span class="note">(${n} clips)</span></td>${names.map((nm) => cell(agg(res[nm].filter((r) => r.clip[k] === v)))).join("")}</tr>`;
    }));
    document.getElementById("ty-cond").innerHTML = `<table><tr><th rowspan="2">Condition</th>${names.map((n) => `<th colspan="3">${esc(n)}</th>`).join("")}</tr><tr>${names.map(() => "<th>Count error</th><th>Queue alerts</th><th>Unstaffed</th>").join("")}</tr>${rows}</table>`;
    const ci = +document.getElementById("ty-clip").value, rn = document.getElementById("ty-rel").value;
    const row = res[rn][ci];
    document.getElementById("ty-chart").innerHTML = chart(row, thr) + `<div class="row small" style="gap:14px"><span><b style="color:#17181c">━</b> labelled queue</span><span><b style="color:#2f5bea">╍</b> release count</span><span>● gold alert</span><span>■ release alert</span><span style="color:#b3261e">┄ threshold</span>${row.clip.gap ? '<span style="background:#fdf1d8;padding:0 4px">counter unstaffed</span>' : ""}</div>`
      + `<div class="note" style="margin-top:6px">${row.clip.id}: ${row.clip.light}, ${row.clip.angle} camera, ${row.clip.crowd}. Gold events: ${row.gold.map((e) => `${e.type} at ${e.t}s`).join(", ") || "none"}. Release events: ${row.ev.map((e) => `${e.type} at ${e.t}s`).join(", ") || "none"}. Count error ${row.mae.toFixed(2)}.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const clip = document.getElementById("ty-clip"), rel = document.getElementById("ty-rel");
    clip.innerHTML = CLIPS.map((c, i) => `<option value="${i}">${c.id} · ${c.light} · ${c.angle} · ${c.crowd}</option>`).join(""); clip.value = "6";
    rel.innerHTML = Object.keys(RELEASES).map((n) => `<option>${esc(n)}</option>`).join(""); rel.value = Object.keys(RELEASES)[1];
    ["ty-thr", "ty-clip", "ty-rel"].forEach((id) => (document.getElementById(id).oninput = run));
    run();
  });
})();
