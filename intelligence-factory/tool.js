/* Demonstration data check (demo). 36 synthetic grasp episodes (two camera timestamp streams, per-frame sharpness,
   gripper width, outcome label) with planted frame drops, camera desync, blur and mislabelled outcomes, a checker
   that flags bad episodes from the signals alone, and a held-out evaluation that trains a toy grasp policy on all,
   checker-kept or truly clean episodes and compares success on seen and new scenes. Everything is generated in the
   browser from a fixed seed. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const FPS = 30, P = 1000 / FPS, N = 120, GRASP = [44, 54], TOL = 6, SPEED = 0.12; // ms per frame, frames, grasp window, mm tolerance, hand speed mm/ms
  const OBJECTS = [{ name: "connector housing", width: 24, ideal: 4 }, { name: "drive caddy", width: 52, ideal: -6 }, { name: "cable spool", width: 38, ideal: 0 }];
  const TYPES = { frame_drop: "Frame drop", desync: "Camera desync", blur: "Blur", mislabel: "Mislabelled outcome" };
  // Planted problems by episode index, with severity: dropped frames, desync ms, blurred share, or the true outcome.
  const PLANT = {
    2: { frame_drop: 5 }, 5: { desync: 70 }, 8: { mislabel: "fail_as_success" }, 11: { blur: 0.45 }, 13: { frame_drop: 1 }, 16: { desync: 18 },
    17: { mislabel: "fail_as_success", blur: 0.38 }, 20: { desync: 110 }, 23: { frame_drop: 8 }, 26: { mislabel: "success_as_fail" }, 29: { blur: 0.5 },
    31: { desync: 45, frame_drop: 3 }, 34: { mislabel: "fail_as_success" },
  };

  const OBJ_ORDER = (() => { const r = rng(77), o = Array.from({ length: 36 }, (_, i) => i % 3); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; })(); // 12 episodes per object, shuffled
  function makeEpisode(i) {
    const r = rng(9100 + i), pl = PLANT[i] || {}, obj = OBJECTS[OBJ_ORDER[i]], scene = "S" + (1 + Math.floor(i / 6));
    let success = r() < 0.82; if (pl.mislabel === "fail_as_success") success = false; if (pl.mislabel === "success_as_fail") success = true;
    const label = pl.mislabel ? (success ? "failure" : "success") : success ? "success" : "failure";
    // Each frame carries its hardware counter k and a timestamp t in ms.
    let cam0 = Array.from({ length: N }, (_, k) => ({ k, t: k * P + (r() - 0.5) * 3 }));
    const off = pl.desync || (r() - 0.5) * 6; let cam1 = cam0.map((f) => ({ k: f.k, t: f.t + off + (r() - 0.5) * 2 }));
    let dropAt = -1; if (pl.frame_drop) { dropAt = 30 + Math.floor(r() * 50); const k = pl.frame_drop; if (i % 2) cam0 = cam0.filter((_, j) => j < dropAt || j >= dropAt + k); else cam1 = cam1.filter((_, j) => j < dropAt || j >= dropAt + k); }
    const sharp = Array.from({ length: N }, (_, k) => 110 + 14 * gauss(r) - (k >= 46 && k < 52 ? 40 : 0));
    if (pl.blur) { const L = Math.round(pl.blur * N), a = Math.floor(r() * (N - L)); for (let k = a; k < a + L; k++) sharp[k] = 28 + 14 * r(); }
    const hold = success ? obj.width + (r() - 0.5) : 2 + r();
    const width = Array.from({ length: N }, (_, k) => +(k < GRASP[0] ? 85 : k < GRASP[1] ? 85 + (hold - 85) * (k - GRASP[0]) / (GRASP[1] - GRASP[0]) : hold + (r() - 0.5) * 0.4).toFixed(1));
    const trueOff = success ? obj.ideal + 1.8 * gauss(r) : obj.ideal + (r() < 0.5 ? -1 : 1) * (8 + 6 * r());
    let err = 0; // what the recorded grasp offset gets wrong because of the planted problem
    if (pl.desync) err += SPEED * pl.desync;
    if (pl.frame_drop && dropAt <= GRASP[1] && dropAt + pl.frame_drop >= GRASP[0]) err += 1.2 * pl.frame_drop;
    if (pl.blur) err += 4 * gauss(r);
    return { id: "E" + String(i + 1).padStart(2, "0"), i, scene, obj, label, success, planted: Object.keys(pl), sev: pl, cam0, cam1, sharp, width, recorded: trueOff + err, trueOff };
  }
  const EPISODES = Array.from({ length: 36 }, (_, i) => makeEpisode(i));

  // Checker: looks only at the signals and the label, never at what was planted.
  const maxRun = (fs) => { let m = 0; for (let j = 1; j < fs.length; j++) m = Math.max(m, fs[j].k - fs[j - 1].k - 1); return m; }; // longest run of missing counters
  function offsetMs(a, b) { const tb = new Map(b.map((f) => [f.k, f.t])); const d = a.filter((f) => tb.has(f.k)).map((f) => Math.abs(tb.get(f.k) - f.t)).sort((x, y) => x - y); return d.length ? d[Math.floor(d.length / 2)] : 0; } // median gap between frames with the same counter
  function checkEpisode(e, th) {
    const m = { drop: Math.max(maxRun(e.cam0), maxRun(e.cam1)), desync: offsetMs(e.cam0, e.cam1), blur: e.sharp.filter((v) => v < 60).length / e.sharp.length, endWidth: e.width[N - 1] };
    const flags = [];
    if (m.drop >= th.drop) flags.push("frame_drop");
    if (m.desync >= th.desync) flags.push("desync");
    if (m.blur >= th.blur) flags.push("blur");
    if ((e.label === "success" && m.endWidth < 5) || (e.label === "failure" && m.endWidth >= 10)) flags.push("mislabel");
    return { m, flags };
  }

  // Held-out evaluation: a toy policy learns one grasp offset per object (mean of episodes labelled success).
  const SCENE_BIAS = { S1: 0.4, S2: -0.6, S3: 0.2, S4: -0.3, S5: 0.7, S6: -0.2, S7: 2.6, S8: -2.9 }; // mm; S7 and S8 are new scenes (synthetic lighting and camera shift)
  function train(eps) { return OBJECTS.map((o) => { const xs = eps.filter((e) => e.obj === o && e.label === "success").map((e) => e.recorded); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }); }
  function evalPolicy(pol, scenes) {
    const r = rng(4242); let ok = 0, n = 0;
    for (const s of scenes) OBJECTS.forEach((o, j) => { for (let k = 0; k < 300; k++) { const x = pol[j] + SCENE_BIAS[s] + 2.5 * gauss(r); if (Math.abs(x - o.ideal) < TOL) ok++; n++; } });
    return ok / n;
  }
  const SEEN = ["S1", "S2", "S3", "S4", "S5", "S6"], NEW = ["S7", "S8"];

  function svg(e, th) {
    const W = 640, L = 70, R = 10, x = (ms) => L + (ms / (N * P)) * (W - L - R), xi = (k) => x(k * P);
    let s = `<svg viewBox="0 0 ${W} 250" width="100%" role="img" aria-label="Episode signals">`;
    const lab = (y, t) => `<text x="${L - 8}" y="${y}" font-size="11" text-anchor="end" fill="#5d6170">${t}</text>`;
    [[e.cam0, 18, "camera 1"], [e.cam1, 40, "camera 2"]].forEach(([ts, y, name]) => {
      s += lab(y + 4, name); ts.forEach((f) => (s += `<line x1="${x(f.t).toFixed(1)}" x2="${x(f.t).toFixed(1)}" y1="${y - 7}" y2="${y + 7}" stroke="#2f5bea" stroke-width="1"/>`));
      for (let j = 1; j < ts.length; j++) if (ts[j].k - ts[j - 1].k > 1) s += `<rect x="${x(ts[j - 1].t) + 1}" y="${y - 8}" width="${Math.max(2, x(ts[j].t) - x(ts[j - 1].t) - 2)}" height="16" fill="#fbe7e5" stroke="#b3261e"/>`;
    });
    const y1 = (v) => 140 - (v / 150) * 75; s += lab(104, "sharpness");
    s += `<line x1="${L}" x2="${W - R}" y1="${y1(60)}" y2="${y1(60)}" stroke="#b3261e" stroke-dasharray="4 3"/><path d="${e.sharp.map((v, k) => `${k ? "L" : "M"}${xi(k).toFixed(1)},${y1(v).toFixed(1)}`).join("")}" fill="none" stroke="#8a5a00" stroke-width="1.4"/>`;
    const y2 = (v) => 240 - (v / 90) * 85; s += lab(200, "gripper mm");
    s += `<path d="${e.width.map((v, k) => `${k ? "L" : "M"}${xi(k).toFixed(1)},${y2(v).toFixed(1)}`).join("")}" fill="none" stroke="#1f7a4d" stroke-width="1.8"/><text x="${W - R}" y="${y2(e.width[N - 1]) - 4}" font-size="11" text-anchor="end" fill="#1f7a4d">ends at ${e.width[N - 1]} mm</text>`;
    return s + "</svg>";
  }

  function run() {
    const th = { drop: +document.getElementById("if-drop").value, desync: +document.getElementById("if-desync").value, blur: +document.getElementById("if-blur").value / 100 };
    document.getElementById("if-drop-v").textContent = th.drop; document.getElementById("if-desync-v").textContent = th.desync; document.getElementById("if-blur-v").textContent = Math.round(th.blur * 100);
    const res = EPISODES.map((e) => ({ e, ...checkEpisode(e, th) }));
    const perType = Object.keys(TYPES).map((t) => { const pl = res.filter((r) => r.e.planted.includes(t)), fl = res.filter((r) => r.flags.includes(t)), tp = fl.filter((r) => r.e.planted.includes(t)).length; return { t, planted: pl.length, flagged: fl.length, tp, missed: pl.filter((r) => !r.flags.includes(t)).map((r) => r.e.id), extra: fl.filter((r) => !r.e.planted.includes(t)).map((r) => r.e.id) }; });
    const bad = res.filter((r) => r.e.planted.length), kept = res.filter((r) => !r.flags.length).map((r) => r.e), keptBad = kept.filter((e) => e.planted.length).length;
    const rows = [["All 36 episodes", EPISODES], [`Kept by the checker (${kept.length})`, kept], [`Truly clean only (${EPISODES.length - bad.length}, needs the planted labels)`, EPISODES.filter((e) => !e.planted.length)]];
    const evals = rows.map(([n, eps]) => { const pol = train(eps); return { n, pol, seen: evalPolicy(pol, SEEN), nw: evalPolicy(pol, NEW) }; });
    const pc = (v) => (100 * v).toFixed(1) + "%";
    document.getElementById("if-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Bad episodes caught</div><div class="stat">${bad.filter((r) => r.flags.length).length}/${bad.length}</div><div class="note">episodes with at least one planted problem that the checker flags</div></div>
      <div class="card"><div class="label">Clean episodes flagged</div><div class="stat" style="color:${res.filter((r) => !r.e.planted.length && r.flags.length).length ? "var(--bad)" : "var(--good)"}">${res.filter((r) => !r.e.planted.length && r.flags.length).length}/${EPISODES.length - bad.length}</div><div class="note">training data thrown away for nothing</div></div>
      <div class="card"><div class="label">Bad episodes left in training</div><div class="stat" style="color:${keptBad ? "var(--bad)" : "var(--good)"}">${keptBad}</div><div class="note">of the ${kept.length} episodes the checker keeps</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Problem</th><th>Planted</th><th>Flagged</th><th>Recall</th><th>Precision</th><th>Missed</th><th>False flags</th></tr>${perType.map((p) => `<tr><td>${TYPES[p.t]}</td><td class="mono">${p.planted}</td><td class="mono">${p.flagged}</td><td class="mono">${p.planted ? Math.round(100 * p.tp / p.planted) + "%" : "n/a"}</td><td class="mono">${p.flagged ? Math.round(100 * p.tp / p.flagged) + "%" : "n/a"}</td><td class="small mono">${p.missed.join(", ")}</td><td class="small mono">${p.extra.join(", ")}</td></tr>`).join("")}</table></div>
      <div class="card" style="margin-top:14px"><div class="label">Held-out grasp success of a toy policy, by training set</div><div class="tablewrap" style="border:0"><table><tr><th>Trained on</th><th>Seen scenes S1-S6</th><th>New scenes S7-S8</th><th>Learned offsets (mm)</th></tr>${evals.map((v) => `<tr><td>${esc(v.n)}</td><td class="mono">${pc(v.seen)}</td><td class="mono">${pc(v.nw)}</td><td class="small mono">${v.pol.map((p) => p.toFixed(1)).join(" / ")}</td></tr>`).join("")}</table></div>
      <div class="note small">Ideal offsets are ${OBJECTS.map((o) => `${o.ideal} mm (${o.name})`).join(", ")}; a grasp succeeds within ±${TOL} mm. Each cell is ${300} simulated grasps per object and scene with the same random draws for every row.</div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Episode</th><th>Scene · object</th><th>Label</th><th>Planted</th><th>Checker flags</th><th>Signals</th></tr>${res.map((r) => { const hit = r.e.planted.every((t) => r.flags.includes(t)) && r.flags.every((t) => r.e.planted.includes(t));
        return `<tr><td class="mono">${r.e.id}</td><td class="small">${r.e.scene} · ${esc(r.e.obj.name)}</td><td><span class="pill ${r.e.label === "success" ? "good" : "warn"}">${r.e.label}</span></td><td>${r.e.planted.map((t) => `<span class="pill info">${TYPES[t]}</span>`).join(" ") || '<span class="note small">none</span>'}</td><td>${r.flags.map((t) => `<span class="pill ${r.e.planted.includes(t) ? "bad" : "warn"}">${TYPES[t]}</span>`).join(" ") || (hit ? '<span class="pill good">clean</span>' : '<span class="note small">nothing</span>')}</td><td class="small mono">gap ${r.m.drop} · Δ${r.m.desync.toFixed(0)} ms · blur ${Math.round(100 * r.m.blur)}% · end ${r.m.endWidth} mm</td></tr>`; }).join("")}</table></div>`;
    const sel = document.getElementById("if-ep"), e = EPISODES[+sel.value || 0], c = checkEpisode(e, th);
    document.getElementById("if-svg").innerHTML = `<div class="small" style="margin-bottom:4px"><b>${e.id}</b> · ${e.scene} · ${esc(e.obj.name)} · labelled <b>${e.label}</b> · planted: ${e.planted.map((t) => TYPES[t] + (t === "desync" ? ` ${e.sev[t]} ms` : t === "frame_drop" ? ` ${e.sev[t]} frame${e.sev[t] > 1 ? "s" : ""}` : t === "blur" ? ` ${Math.round(100 * e.sev[t])}% of frames` : "")).join(", ") || "none"} · flagged: ${c.flags.map((t) => TYPES[t]).join(", ") || "none"}</div>${svg(e, th)}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const sel = document.getElementById("if-ep");
    sel.innerHTML = EPISODES.map((e, i) => `<option value="${i}">${e.id} · ${e.scene} · ${esc(e.obj.name)}${e.planted.length ? " · " + e.planted.map((t) => TYPES[t]).join(" + ") : ""}</option>`).join("");
    sel.value = "31";
    ["if-drop", "if-desync", "if-blur", "if-ep"].forEach((id) => (document.getElementById(id).oninput = run));
    sel.onchange = run; run();
  });
})();
