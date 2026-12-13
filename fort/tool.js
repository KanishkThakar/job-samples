/* Set detection test set (demo). Eight synthetic wrist motion sessions (3-axis acceleration at 20 Hz) with labelled
   exercise, set boundaries and rep counts, covering partial reps, a rest-pause set, a superset, machine vs free weight,
   watch positions and tempos. Two synthetic detector releases run on the signals; a scorer matches their sets to the
   labels and counts wrong exercises, rep count error, and merged, split, missed and extra sets.
   Signals, exercises and detectors are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const FS = 20;
  // Exercise templates: main direction of the rep on the watch axes (x, y, z), off-axis wobble (g), nominal period (s), amplitude (g).
  const EX = {
    squat: { name: "Goblet squat", dir: [0.15, 0.2, 1], wob: 0.03, P: 3.0, A: 0.45, col: "#2f5bea" },
    bench: { name: "Dumbbell bench press", dir: [1, 0.25, 0.2], wob: 0.12, P: 2.4, A: 0.5, col: "#c08a2c" },
    machine: { name: "Machine chest press", dir: [1, 0.25, 0.2], wob: 0.01, P: 2.4, A: 0.5, col: "#a15fb0" },
    curl: { name: "Biceps curl", dir: [0.2, 1, 0.3], wob: 0.05, P: 2.0, A: 0.6, col: "#1f7a4d" },
    pulldown: { name: "Lat pulldown", dir: [0.7, 0.15, 0.7], wob: 0.02, P: 2.8, A: 0.5, col: "#b3261e" },
  };
  const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
  // Session scripts. Set options: reps, P (tempo), partial (last k reps at 35% amplitude), pauses {afterRep: seconds}, flip (watch on inside of wrist), dir (override, watch high on forearm).
  const S = (id, title, tags, why, blocks) => ({ id, title, tags, why, blocks });
  const SESSIONS = [
    S("S1", "Straight sets, clean", ["clean"], "The control: if this fails, nothing else matters.", [["rest", 20], ["squat", { reps: 10 }], ["rest", 90], ["squat", { reps: 10 }], ["rest", 90], ["curl", { reps: 12 }], ["rest", 30]]),
    S("S2", "Partial reps at the end of each set", ["partial reps"], "Labels count a partial rep as a rep.", [["rest", 20], ["bench", { reps: 10, partial: 3 }], ["rest", 90], ["bench", { reps: 8, partial: 2 }], ["rest", 30]]),
    S("S3", "Rest-pause set (8 + 4 + 3 reps with 15 s pauses)", ["rest-pause"], "One set with two short pauses inside it.", [["rest", 20], ["machine", { reps: 15, pauses: { 8: 15, 12: 15 } }], ["rest", 120], ["machine", { reps: 10 }], ["rest", 30]]),
    S("S4", "Superset: curls and pulldowns, switching every minute", ["superset"], "Four sets with 12 s walks between stations.", [["rest", 20], ["curl", { reps: 12 }], ["rest", 12], ["pulldown", { reps: 10 }], ["rest", 12], ["curl", { reps: 12 }], ["rest", 12], ["pulldown", { reps: 10 }], ["rest", 30]]),
    S("S5", "Machine press next to a dumbbell press", ["machine vs free"], "Same path at the wrist; only the free weight wobbles.", [["rest", 20], ["machine", { reps: 10 }], ["rest", 90], ["bench", { reps: 10 }], ["rest", 90], ["machine", { reps: 10 }], ["rest", 30]]),
    S("S6", "Watch worn high on the forearm", ["wrist position"], "The curl's motion at the watch looks like a pulldown in this synthetic data.", [["rest", 20], ["curl", { reps: 12, dir: [0.65, 0.35, 0.6] }], ["rest", 90], ["pulldown", { reps: 10 }], ["rest", 30]]),
    S("S7", "Watch on the inside of the wrist", ["wrist position"], "x and y axes are flipped in sign.", [["rest", 20], ["curl", { reps: 12, flip: true }], ["rest", 90], ["bench", { reps: 10, flip: true }], ["rest", 30]]),
    S("S8", "Slow squats (5 s reps) and fast curls (1.1 s reps)", ["tempo"], "Slow reps have a small acceleration; fast reps a large one.", [["rest", 20], ["squat", { reps: 6, P: 5.0 }], ["rest", 90], ["curl", { reps: 15, P: 1.1 }], ["rest", 30]]),
  ];
  // Signal: each rep is one -cos cycle along the exercise direction; amplitude scales with (nominal period / period)^2, as acceleration does.
  function build(sess, seed) {
    const r = rng(seed); const ax = [[], [], []]; const gold = []; let t = 0;
    const push = (v) => { for (let k = 0; k < 3; k++) ax[k].push(v[k] + 0.02 * gauss(r)); };
    for (const [kind, o] of sess.blocks) {
      if (kind === "rest") { const n = Math.round(o * FS); for (let i = 0; i < n; i++) push([0, 0, 0]); t += o; continue; }
      const e = EX[kind], P = o.P || e.P, A = e.A * Math.pow(e.P / P, 2); let d = unit(o.dir || e.dir); if (o.flip) d = [-d[0], -d[1], d[2]];
      const ph = [r() * 6.28, r() * 6.28, r() * 6.28], start = t;
      for (let k = 1; k <= o.reps; k++) {
        const amp = A * (o.partial && k > o.reps - o.partial ? 0.35 : 1) * (0.92 + 0.16 * r());
        const n = Math.round(P * FS);
        for (let i = 0; i < n; i++) { const tt = i / n, ts = (ax[0].length) / FS, s = -Math.cos(2 * Math.PI * tt) * amp;
          push([0, 1, 2].map((j) => s * d[j] + e.wob * (Math.sin(2 * Math.PI * 3.3 * ts + ph[j]) + 0.7 * Math.sin(2 * Math.PI * 4.1 * ts + 2 * ph[j])))); }
        t += n / FS;
        if (o.pauses && o.pauses[k]) { const m = Math.round(o.pauses[k] * FS); for (let i = 0; i < m; i++) push([0, 0, 0]); t += o.pauses[k]; }
      }
      gold.push({ start: +start.toFixed(1), end: +t.toFixed(1), exercise: kind, reps: o.reps });
    }
    return { ax, gold, dur: t };
  }
  const DATA = SESSIONS.map((s, i) => ({ ...s, ...build(s, 101 + i * 17) }));

  // Detector. Both releases share this code; their settings differ.
  const ma = (x, w) => { const out = new Array(x.length); let s = 0; const h = Math.floor(w / 2); const c = [0]; for (let i = 0; i < x.length; i++) c.push(c[i] + x[i]); for (let i = 0; i < x.length; i++) { const a = Math.max(0, i - h), b = Math.min(x.length, i + h + 1); out[i] = (c[b] - c[a]) / (b - a); } void s; return out; };
  function envelope(ax) { const p = ax[0].map((_, i) => ax[0][i] ** 2 + ax[1][i] ** 2 + ax[2][i] ** 2); return ma(p, FS).map(Math.sqrt); }
  function countReps(x, cfg) {
    const xs = ma(x, Math.max(1, Math.round(cfg.smooth * FS))); const mx = Math.max(...xs.map(Math.abs));
    if (cfg.count === "peaks") { // positive peaks above a share of the largest, at least minSep apart
      const pk = []; for (let i = 1; i < xs.length - 1; i++) if (xs[i] > xs[i - 1] && xs[i] >= xs[i + 1] && xs[i] > cfg.thr * mx) { if (pk.length && i - pk[pk.length - 1] < cfg.minSep * FS) { if (xs[i] > xs[pk[pk.length - 1]]) pk[pk.length - 1] = i; } else pk.push(i); }
      return pk.length;
    }
    let st = 0, pos = 0, neg = 0; // hysteresis: count excursions above +thr and below -thr, reps = the smaller count (sign-proof)
    for (const v of xs) { if (v > cfg.thr * mx && st !== 1) { st = 1; pos++; } else if (v < -cfg.thr * mx && st !== -1) { st = -1; neg++; } }
    return Math.min(pos, neg);
  }
  function classify(seg, cfg) {
    const rms = seg.map((x) => { const m = x.reduce((a, b) => a + b, 0) / x.length; return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / x.length); });
    const v = unit(rms); let best = null, bs = -2;
    for (const [k, e] of Object.entries(EX)) { const u = unit(e.dir).map(Math.abs); const s = u[0] * v[0] + u[1] * v[1] + u[2] * v[2]; if (s > bs + 1e-9) { bs = s; best = k; } }
    let wobble = null;
    if (cfg.useWobble) { const res = seg.map((x) => { const sm = ma(x, 5); return x.map((y, i) => y - sm[i]); }); const rr = Math.sqrt(res.flat().reduce((a, b) => a + b * b, 0) / res[0].length); wobble = rr / Math.hypot(...rms);
      if (best === "bench" || best === "machine") best = wobble > cfg.wobThr ? "bench" : "machine"; }
    return { exercise: best, wobble };
  }
  function detect(d, cfg) {
    const env = envelope(d.ax); const sorted = env.slice().sort((a, b) => a - b); const floor = sorted[Math.floor(0.2 * sorted.length)];
    const thr = cfg.adaptive ? Math.max(0.06, 2.5 * floor) : cfg.thr0;
    let runs = []; let s = -1;
    env.forEach((v, i) => { if (v > thr && s < 0) s = i; if ((v <= thr || i === env.length - 1) && s >= 0) { runs.push([s, i]); s = -1; } });
    const merged = []; for (const r of runs) { const last = merged[merged.length - 1]; if (last && (r[0] - last[1]) / FS < cfg.gap) last[1] = r[1]; else merged.push(r.slice()); }
    return merged.filter((r) => (r[1] - r[0]) / FS >= 5).map(([a, b]) => {
      const seg = d.ax.map((x) => x.slice(a, b)); const rms = seg.map((x) => Math.sqrt(x.reduce((p, q) => p + q * q, 0) / x.length));
      const k = rms.indexOf(Math.max(...rms)); const c = classify(seg, cfg);
      return { start: +(a / FS + 0.5).toFixed(1), end: +(b / FS - 0.5).toFixed(1), exercise: c.exercise, reps: countReps(seg[k], cfg) };
    });
  }
  const CFG = {
    "Detector v1 (synthetic)": { thr0: 0.2, gap: 20, smooth: 1.0, count: "peaks", thr: 0.55, minSep: 0.9, useWobble: false },
    "Detector v2 (synthetic)": { adaptive: true, gap: 8, smooth: 0.25, count: "hyst", thr: 0.25, useWobble: true, wobThr: 0.14 },
  };
  const RELEASES = Object.fromEntries(Object.entries(CFG).map(([n, c]) => [n, Object.fromEntries(DATA.map((d) => [d.id, detect(d, c)]))]));

  // Scorer: matches predicted sets to labelled sets by time overlap; shares nothing with the detector.
  const ov = (a, b) => Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
  function scoreSession(gold, pred) {
    pred = (pred || []).filter((p) => p && isFinite(+p.start) && isFinite(+p.end) && +p.end > +p.start).map((p) => ({ ...p, start: +p.start, end: +p.end }));
    const touch = (g, p) => { const o = ov(g, p); return o >= 0.5 * (g.end - g.start) || o >= 0.5 * (p.end - p.start); };
    const G = gold.map((g) => ({ g, ps: pred.filter((p) => touch(g, p)) }));
    const P = pred.map((p) => ({ p, gs: gold.filter((g) => touch(g, p)) }));
    const rows = G.map(({ g, ps }) => {
      if (!ps.length) return { g, status: "missed" };
      if (ps.length > 1) return { g, status: "split", note: `${ps.length} sets: ${ps.map((p) => p.reps).join(" + ")} reps` };
      const p = ps[0], n = P.find((x) => x.p === p).gs.length;
      if (n > 1) return { g, status: "merged", note: `merged with ${n - 1} other set${n > 2 ? "s" : ""} (${p.exercise}, ${p.reps} reps)` };
      const exOk = p.exercise === g.exercise, repErr = (+p.reps || 0) - g.reps;
      return { g, p, status: exOk && repErr === 0 ? "right" : "matched", exOk, repErr };
    });
    return { rows, extra: P.filter((x) => !x.gs.length).map((x) => x.p) };
  }
  function scoreAll(rel) {
    const per = DATA.map((d) => ({ d, ...scoreSession(d.gold, rel[d.id]) }));
    const all = per.flatMap((x) => x.rows); const m = all.filter((r) => r.p);
    return { per, n: all.length, right: all.filter((r) => r.status === "right").length, wrongEx: m.filter((r) => !r.exOk).length,
      repOff: m.filter((r) => r.repErr).length, mae: m.length ? m.reduce((a, r) => a + Math.abs(r.repErr), 0) / m.length : 0, matched: m.length,
      merged: all.filter((r) => r.status === "merged").length, split: all.filter((r) => r.status === "split").length, missed: all.filter((r) => r.status === "missed").length, extra: per.reduce((a, x) => a + x.extra.length, 0) };
  }

  const PILL = { right: "good", matched: "warn", merged: "bad", split: "bad", missed: "bad" };
  function rowText(r) {
    if (r.status === "right") return "right";
    if (r.status === "matched") return [!r.exOk ? `labelled ${EX[r.p.exercise] ? EX[r.p.exercise].name : esc(r.p.exercise)}` : "", r.repErr ? `${r.repErr > 0 ? "+" : ""}${r.repErr} reps` : ""].filter(Boolean).join(", ");
    return r.status + (r.note ? ": " + esc(r.note) : "");
  }
  function chart(d, pred) {
    const env = envelope(d.ax), W = 760, H = 150, L = 8, R = 8, x = (t) => L + (t / d.dur) * (W - L - R);
    const mx = Math.max(...env); let path = ""; for (let i = 0; i < env.length; i += 5) path += `${i ? "L" : "M"}${x(i / FS).toFixed(1)},${(78 - 70 * env[i] / mx).toFixed(1)}`;
    const bar = (s, y, dash) => `<rect x="${x(s.start)}" y="${y}" width="${Math.max(2, x(s.end) - x(s.start))}" height="22" rx="4" fill="${(EX[s.exercise] || { col: "#888" }).col}" opacity="${dash ? 0.55 : 0.85}"/><text x="${x(s.start) + 3}" y="${y + 15}" font-size="11" fill="#fff">${esc(String(s.exercise).slice(0, 5))} ${esc(s.reps)}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Motion energy with labelled and detected sets"><path d="${path}" fill="none" stroke="#8b93a7" stroke-width="1.2"/>
      <text x="${L}" y="${96}" font-size="10" fill="#5d6170">labelled</text>${d.gold.map((g) => bar(g, 98)).join("")}
      <text x="${L}" y="${134}" font-size="10" fill="#5d6170">release</text>${(pred || []).filter((p) => isFinite(+p.start)).map((p) => bar(p, 124, true)).join("")}</svg>`;
  }
  let cur = Object.keys(RELEASES)[1], sel = "S3", own = null;
  const relOut = () => (cur === "__own" ? own || {} : RELEASES[cur]);
  function render() {
    const rel = relOut(), sc = scoreAll(rel);
    document.getElementById("ft-tabs").innerHTML = Object.keys(RELEASES).concat(["__own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    document.querySelectorAll("#ft-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur === "__own" && !own) own = JSON.parse(JSON.stringify(RELEASES[Object.keys(RELEASES)[0]])); document.getElementById("ft-ta").value = JSON.stringify(relOut(), null, 1); render(); }));
    const card = (l, v, n, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${n}</div></div>`;
    document.getElementById("ft-stats").innerHTML = `<div class="grid3">${card("Sets fully right", `${sc.right}/${sc.n}`, "Found once, right exercise, exact reps.", sc.right < sc.n)}
      ${card("Wrong exercise", sc.wrongEx, `Of ${sc.matched} sets matched one to one.`, sc.wrongEx)}
      ${card("Rep count error", `${sc.mae.toFixed(2)} <small>reps per set</small>`, `${sc.repOff} matched set${sc.repOff === 1 ? "" : "s"} off by one or more.`, sc.repOff)}
      ${card("Merged sets", sc.merged, "Labelled sets swallowed into one detected set.", sc.merged)}
      ${card("Split sets", sc.split, "One labelled set cut into several.", sc.split)}
      ${card("Missed / extra", `${sc.missed} / ${sc.extra}`, "No detected set at all / a detected set with no labelled set.", sc.missed + sc.extra)}</div>`;
    document.getElementById("ft-table").innerHTML = `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Session</th><th>Hard case</th><th>Labelled sets</th><th>Result per labelled set</th></tr>${sc.per.map((x) => `<tr style="cursor:pointer${x.d.id === sel ? ";background:var(--accent-soft)" : ""}" data-s="${x.d.id}"><td><b>${x.d.id}</b> ${esc(x.d.title)}</td><td>${x.d.tags.map((t) => `<span class="pill info">${esc(t)}</span>`).join(" ")}</td><td class="small">${x.d.gold.map((g) => `${EX[g.exercise].name} ×${g.reps}`).join("<br>")}</td><td class="small">${x.rows.map((r) => `<span class="pill ${PILL[r.status]}">${rowText(r)}</span>`).join("<br>")}${x.extra.length ? `<br><span class="pill bad">${x.extra.length} extra set${x.extra.length > 1 ? "s" : ""}</span>` : ""}</td></tr>`).join("")}</table></div>`;
    document.querySelectorAll("#ft-table tr[data-s]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.s; render(); }));
    const d = DATA.find((x) => x.id === sel);
    document.getElementById("ft-chart").innerHTML = `<div class="label">${d.id}: ${esc(d.title)} (${Math.round(d.dur)} s)</div><div class="note small">${esc(d.why)} Grey line: motion energy at the wrist. Top bars: labels. Bottom bars: ${cur === "__own" ? "your release" : esc(cur)}.</div>${chart(d, rel[d.id])}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ft-ta").value = JSON.stringify(relOut(), null, 1);
    document.getElementById("ft-go").onclick = () => { try { own = JSON.parse(document.getElementById("ft-ta").value); cur = "__own"; document.getElementById("ft-msg").textContent = ""; render(); } catch (e) { document.getElementById("ft-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    document.getElementById("ft-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(DATA.map((d) => ({ id: d.id, title: d.title, tags: d.tags, hz: FS, sets: d.gold, x: d.ax[0].map((v) => +v.toFixed(3)), y: d.ax[1].map((v) => +v.toFixed(3)), z: d.ax[2].map((v) => +v.toFixed(3)) })))], { type: "application/json" })); a.download = "fort-set-detection-test-set.json"; a.click(); };
    render();
  });
})();
