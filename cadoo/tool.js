/* Rep counting test set (demo). Thirty synthetic workout clips, stood in for by the pose signal a tracker would
   extract (depth of each rep, or hip sag for planks), across camera angle, distance and lighting, each with the
   judge's labels: which reps were full, which were half, and how long a plank was held. Two synthetic counter
   versions run on the signals and are scored on count error, false reps, missed reps and hold-time error.
   No real video or people. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const FPS = 30;
  const EX = {
    pushups: { dur: [1.2, 2.2], best: "side" }, situps: { dur: [1.5, 2.4], best: "side" }, squats: { dur: [1.8, 2.8], best: "side" },
    pullups: { dur: [2.0, 3.2], best: "front" }, dips: { dur: [1.6, 2.5], best: "side" }, planks: { plank: true, best: "side" },
  };
  // Five recording conditions per exercise; "best" is the facing the exercise should be filmed from.
  const CONDS = [["best", "near", "bright"], ["45°", "far", "bright"], ["other", "near", "dim"], ["best", "far", "backlit"], ["best", "near", "dim"]];
  const SLOPPY = { "pushups-4": 1, "squats-1": 1 };   // sets where most reps are half reps

  function makeClip(ex, ci, R) {
    const E = EX[ex], [a, dist, light] = CONDS[ci];
    const angle = a === "best" ? E.best : a === "other" ? (E.best === "side" ? "front" : "side") : a;
    const gain = angle === E.best ? 1 : angle === "45°" ? 0.85 : 0.45;               // foreshortening when filmed off-axis
    const sigma = 0.025 + (dist === "far" ? 0.03 : 0) + (light === "dim" ? 0.05 : light === "backlit" ? 0.035 : 0);
    const reps = [], truth = []; let t = 1.0;
    let sig;
    if (E.plank) {
      const hold = 14 + R() * 30, end = 1 + hold + 5 + R() * 4, n = Math.round(end * FPS); sig = new Array(n);
      const wob = [1 + hold * (0.3 + R() * 0.2), 1 + hold * (0.7 + R() * 0.15)];
      for (let i = 0; i < n; i++) { const s = i / FPS; let h = s < 1 ? 0.75 : s < 1 + hold ? 0.06 : 0.82; if (wob.some((w) => s >= w && s < w + 0.3)) h = 0.3; sig[i] = h + (R() - 0.5) * 2 * sigma; }
      truth.push({ hold: +hold.toFixed(2), start: 1, drop: 1 + hold });
    } else {
      const sloppy = SLOPPY[ex + "-" + ci], nReps = 8 + Math.floor(R() * 7);
      for (let k = 0; k < nReps; k++) {
        const half = R() < (sloppy ? 0.7 : 0.2), depth = half ? 0.4 + R() * 0.22 : 0.9 + R() * 0.15, d = E.dur[0] + R() * (E.dur[1] - E.dur[0]);
        reps.push({ start: t, end: t + d, depth, full: !half }); t += d + 0.2 + R() * 0.9;
      }
      const n = Math.round((t + 1.5) * FPS); sig = new Array(n);
      for (let i = 0; i < n; i++) { const s = i / FPS, r = reps.find((x) => s >= x.start && s < x.end); const p = r ? r.depth * Math.sin((Math.PI * (s - r.start)) / (r.end - r.start)) ** 2 : 0; sig[i] = gain * p + (R() - 0.5) * 2 * sigma; }
    }
    if (light === "backlit") for (let k = 0; k < 3; k++) { const s0 = Math.floor(R() * (sig.length - 30)), len = Math.floor((0.4 + R() * 0.5) * FPS); for (let i = s0; i < Math.min(sig.length, s0 + len); i++) sig[i] = null; }   // tracking lost
    return { ex, angle, dist, light, sig, reps, plank: truth[0] || null };
  }
  const CLIPS = [];
  Object.keys(EX).forEach((ex, ei) => CONDS.forEach((_, ci) => { const c = makeClip(ex, ci, rng(500 + ei * 31 + ci * 7)); c.id = "C-" + (901 + CLIPS.length); CLIPS.push(c); }));

  // ---------- Two synthetic counter versions ----------
  function counterV1(c) {   // fixed thresholds, raw signal, a lost frame reads as the top position; plank timer runs while anyone is tracked
    if (c.plank) { const s = c.sig; let st = -1, last = -1; s.forEach((v, i) => { if (v != null && v < 0.2 && st < 0) st = i; if (v != null) last = i; }); return { hold: +((last - st) / FPS).toFixed(2), reps: [] }; }
    const reps = []; let down = false, peak = 0, at = 0;
    c.sig.forEach((v0, i) => { const v = v0 == null ? 0 : v0; if (!down && v > 0.5) { down = true; peak = v; at = i; } else if (down) { if (v > peak) { peak = v; at = i; } if (v < 0.15) { down = false; reps.push({ t: at / FPS, form: 1, credited: true }); } } });
    return { reps };
  }
  function counterV2(c) {   // fills lost frames, smooths, calibrates full depth from the clip, credits reps by form
    const s = c.sig.slice(); let lastV = 0; for (let i = 0; i < s.length; i++) { if (s[i] == null) { let j = i; while (j < s.length && s[j] == null) j++; const nx = j < s.length ? s[j] : lastV; for (let k = i; k < j; k++) s[k] = c.plank ? null : lastV + ((nx - lastV) * (k - i + 1)) / (j - i + 1); i = j - 1; } else lastV = s[i]; }
    if (c.plank) {   // stop once the hip line is off for half a second; a lost frame counts as off (the regression)
      let st = -1, off = 0, stop = s.length - 1;
      for (let i = 0; i < s.length; i++) { const v = s[i]; if (st < 0) { if (v != null && v < 0.2) st = i; continue; } if (v == null || v > 0.4) { off++; if (off >= 0.5 * FPS) { stop = i - off + 1; break; } } else off = 0; }
      return { hold: +((stop - st) / FPS).toFixed(2), reps: [] };
    }
    const w = 3, sm = s.map((_, i) => { let a = 0, n = 0; for (let k = i - w; k <= i + w; k++) if (k >= 0 && k < s.length) { a += s[k]; n++; } return a / n; });
    const cycles = []; let down = false, peak = 0, at = 0;
    sm.forEach((v, i) => { if (!down && v > 0.3) { down = true; peak = v; at = i; } else if (down) { if (v > peak) { peak = v; at = i; } if (v < 0.12) { down = false; cycles.push({ t: at / FPS, peak }); } } });
    const sorted = cycles.map((x) => x.peak).sort((a, b) => a - b), full = sorted.length ? sorted[Math.floor(0.8 * (sorted.length - 1))] : 1;   // "full depth" = 80th percentile of this clip's peaks
    return { reps: cycles.map((x) => ({ t: x.t, form: +(x.peak / full).toFixed(2), credited: x.peak / full >= 0.8 })) };
  }
  const VERSIONS = { "Counter v1 (synthetic)": counterV1, "Counter v2 (synthetic)": counterV2 };

  function scoreClip(c, out) {
    if (c.plank) { const err = +(out.hold - c.plank.hold).toFixed(2); return { judge: c.plank.hold, got: out.hold, err, abs: Math.abs(err) }; }
    const fulls = c.reps.filter((r) => r.full), used = new Set(); let tp = 0;
    const cred = out.reps.filter((r) => r.credited);
    cred.forEach((r) => { const k = fulls.findIndex((f, i) => !used.has(i) && r.t >= f.start - 0.15 && r.t <= f.end + 0.15); if (k >= 0) { used.add(k); tp++; r.ok = true; } else r.ok = false; });
    return { judge: fulls.length, half: c.reps.length - fulls.length, attempted: out.reps.length, got: cred.length, tp, fp: cred.length - tp, miss: fulls.length - tp, err: cred.length - fulls.length, abs: Math.abs(cred.length - fulls.length) };
  }
  function evaluate(name) { return CLIPS.map((c) => { const out = VERSIONS[name](c); return { c, out, s: scoreClip(c, out) }; }); }
  const RESULTS = Object.fromEntries(Object.keys(VERSIONS).map((n) => [n, evaluate(n)]));
  function group(rows, keyFn) {
    const g = {};
    rows.forEach((r) => { const k = keyFn(r.c); const x = (g[k] = g[k] || { clips: 0, judge: 0, got: 0, fp: 0, miss: 0, abs: 0, pl: 0, plAbs: 0 }); x.clips++; if (r.c.plank) { x.pl++; x.plAbs += r.s.abs; } else { x.judge += r.s.judge; x.got += r.s.got; x.fp += r.s.fp; x.miss += r.s.miss; x.abs += r.s.abs; } });
    return g;
  }

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  let cur = Object.keys(VERSIONS)[1];
  const tbl = (g, first) => `<div class="tablewrap"><table><tr><th>${first}</th><th>Clips</th><th>Judge reps</th><th>Credited</th><th>False reps</th><th>Missed reps</th><th>Mean count error</th><th>Plank hold error</th></tr>${Object.entries(g).map(([k, x]) => { const rc = x.clips - x.pl;
    return `<tr><td><b>${esc(k)}</b></td><td>${x.clips}</td><td>${rc ? x.judge : "–"}</td><td>${rc ? x.got : "–"}</td><td>${rc ? `<span class="pill ${x.fp ? "bad" : "good"}">${x.fp}</span>` : "–"}</td><td>${rc ? `<span class="pill ${x.miss ? "warn" : "good"}">${x.miss}</span>` : "–"}</td><td class="mono">${rc ? (x.abs / rc).toFixed(2) : "–"}</td><td class="mono">${x.pl ? (x.plAbs / x.pl).toFixed(1) + " s" : "–"}</td></tr>`; }).join("")}</table></div>`;
  function render() {
    const rows = RESULTS[cur], names = Object.keys(VERSIONS), base = cur !== names[0] ? RESULTS[names[0]] : null;
    const rep = rows.filter((r) => !r.c.plank), pl = rows.filter((r) => r.c.plank);
    const fp = rep.reduce((a, r) => a + r.s.fp, 0), miss = rep.reduce((a, r) => a + r.s.miss, 0), judge = rep.reduce((a, r) => a + r.s.judge, 0), exact = rep.filter((r) => r.s.err === 0).length;
    const plAbs = pl.reduce((a, r) => a + r.s.abs, 0) / pl.length;
    const worse = base ? rows.filter((r, i) => r.s.abs > base[i].s.abs + (r.c.plank ? 1 : 0)) : [];
    $("cd-out").innerHTML = `<div class="grid3"><div class="card"><div class="label">Rep clips counted exactly</div><div class="stat">${exact}/${rep.length}</div><div class="note">${judge} full reps by the judge across ${rep.length} clips</div></div>
      <div class="card"><div class="label">False reps · missed reps</div><div class="stat"><span style="color:${fp ? "var(--bad)" : "var(--good)"}">${fp}</span> · <span style="color:${miss ? "var(--warn)" : "var(--good)"}">${miss}</span></div><div class="note">A false rep pays for a rep the judge did not give.</div></div>
      <div class="card"><div class="label">Plank hold error</div><div class="stat">${plAbs.toFixed(1)} <small>s mean, ${pl.length} clips</small></div><div class="note">${base ? `${worse.length} clip${worse.length === 1 ? "" : "s"} worse than ${esc(names[0])}: ${worse.map((r) => r.c.id).join(", ") || "none"}` : "Pick v2 to compare."}</div></div></div>
      <div class="label" style="margin-top:14px">By exercise</div>${tbl(group(rows, (c) => c.ex), "Exercise")}
      <div class="grid3" style="margin-top:14px"><div><div class="label">By camera angle</div>${tblMini(group(rows, (c) => c.angle === EX[c.ex].best ? "recommended facing" : c.angle === "45°" ? "45°" : "wrong facing"))}</div><div><div class="label">By distance</div>${tblMini(group(rows, (c) => c.dist))}</div><div><div class="label">By lighting</div>${tblMini(group(rows, (c) => c.light))}</div></div>`;
    $("cd-clip").innerHTML = CLIPS.map((c, i) => { const s = rows[i].s; return `<option value="${i}">${c.id} · ${c.ex} · ${c.angle}, ${c.dist}, ${c.light} · ${c.plank ? `hold ${s.judge}s vs ${s.got}s` : `judge ${s.judge}, credited ${s.got}`}</option>`; }).join("");
    $("cd-clip").value = String(sel); drawClip();
  }
  const tblMini = (g) => `<div class="tablewrap"><table><tr><th></th><th>False</th><th>Missed</th><th>Hold err</th></tr>${Object.entries(g).map(([k, x]) => `<tr><td class="small">${esc(k)}</td><td>${x.fp}</td><td>${x.miss}</td><td class="mono small">${x.pl ? (x.plAbs / x.pl).toFixed(1) + "s" : "–"}</td></tr>`).join("")}</table></div>`;
  let sel = 0;
  function drawClip() {
    sel = +$("cd-clip").value || 0; const r = RESULTS[cur][sel], c = r.c, n = c.sig.length, Wd = 900, Hd = 200, X = (i) => ((i / n) * Wd).toFixed(1), Y = (v) => (Hd - 20 - Math.max(-0.1, Math.min(1.2, v)) * 140).toFixed(1);
    let svg = `<svg viewBox="0 0 ${Wd} ${Hd}" style="width:100%;height:auto;background:#fbfaf6;border:1px solid var(--line);border-radius:10px" role="img" aria-label="Pose signal of the clip">`;
    if (c.plank) { svg += `<rect x="${X(c.plank.start * FPS)}" y="8" width="${(X(c.plank.drop * FPS) - X(c.plank.start * FPS)).toFixed(1)}" height="${Hd - 28}" fill="#1f7a4d" fill-opacity=".1"/>`;
      const st = c.plank.start; svg += `<line x1="${X(st * FPS)}" x2="${X((st + r.out.hold) * FPS)}" y1="14" y2="14" stroke="#b3261e" stroke-width="4"/><text x="${X(st * FPS)}" y="30" font-size="11" fill="#b3261e">counter: ${r.out.hold}s</text><text x="${X(c.plank.start * FPS) + 4}" y="${Hd - 26}" font-size="11" fill="#1f7a4d">judge: ${c.plank.hold}s</text>`; }
    else c.reps.forEach((p) => (svg += `<rect x="${X(p.start * FPS)}" y="8" width="${(X(p.end * FPS) - X(p.start * FPS)).toFixed(1)}" height="${Hd - 28}" fill="${p.full ? "#1f7a4d" : "#8a5a00"}" fill-opacity="${p.full ? 0.1 : 0.16}"><title>${p.full ? "full rep" : "half rep"} · depth ${p.depth.toFixed(2)}</title></rect>`));
    let d = "", pen = false; c.sig.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? "L" : "M"}${X(i)},${Y(v)}`; pen = true; });
    svg += `<path d="${d}" fill="none" stroke="#2f5bea" stroke-width="1.2"/>`;
    c.sig.forEach((v, i) => { if (v == null && (i === 0 || c.sig[i - 1] != null)) svg += `<text x="${X(i)}" y="${Hd - 6}" font-size="10" fill="#b3261e">lost</text>`; });
    r.out.reps.forEach((p) => (svg += `<line x1="${X(p.t * FPS)}" x2="${X(p.t * FPS)}" y1="10" y2="${Hd - 20}" stroke="${!p.credited ? "#9aa0ad" : p.ok ? "#1f7a4d" : "#b3261e"}" stroke-width="2" ${p.credited ? "" : 'stroke-dasharray="3 3"'}><title>${p.credited ? (p.ok ? "credited, matches a judged full rep" : "credited, false rep") : "attempted, not credited"} · form ${p.form}</title></line>`));
    svg += `<text x="6" y="${Hd - 6}" font-size="10" fill="#5d6170">${(n / FPS).toFixed(1)} s · ${c.plank ? "hip sag" : "rep depth"} signal</text></svg>`;
    const s = r.s;
    $("cd-view").innerHTML = svg + `<div class="small" style="margin-top:6px">${c.plank ? `Judge hold <b>${s.judge} s</b> · counter <b>${s.got} s</b> · error ${s.err > 0 ? "+" : ""}${s.err} s` : `Judge: <b>${s.judge}</b> full, ${s.half} half · counter: ${s.attempted} attempted, <b>${s.got}</b> credited · <span class="pill ${s.fp ? "bad" : "good"}">${s.fp} false</span> <span class="pill ${s.miss ? "warn" : "good"}">${s.miss} missed</span>`}</div>
      <div class="note small">Green bands: full reps (or the plank hold) as judged. Amber bands: half reps. Vertical lines: credited reps (green matched, red false); dashed grey: attempted but not credited.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const tabs = $("cd-ver"), names = Object.keys(VERSIONS);
    const drawTabs = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join(""); tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; drawTabs(); render(); })); };
    $("cd-clip").onchange = drawClip;
    drawTabs(); render();
  });
})();
