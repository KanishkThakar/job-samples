/* Spatial audio render regression test set (demo). Eight small invented 3D scenes (devices placed around a listening
   position) with hard cases planted on purpose: a fast Emitter fly-by, two Samplers on one spot, a scene scaled by 2,
   a Soundwall room with a long reverb tail, dense gain automation on a Ticker, a slow orbit and two plain static scenes.
   Each scene has hand-marked checkpoints (level, apparent position, propagation delay) and a reference render made by
   a simple free-field model: inverse distance law, constant-power stereo panning, delay r / c with c = 343 m/s, and an
   exponential reverb decay after the last event. Each build is a set of engine behaviours that renders the same scenes;
   the script compares every render with the reference and the hand marks and reports level jumps, position drift,
   clicks, timing shifts and cut tails. Scenes, builds and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const C = 343, BLK = 0.01, FLOOR = -80; // speed of sound in air at about 20 C (m/s); block = 480 samples at 48 kHz
  const THR = { level: 1, az: 5, click: 0.05, clickDelay: 1, delay: 1 }; // pass limits: dB, degrees, channel gain, ms, ms
  const db = (p) => (p > 0 ? Math.max(FLOOR, 10 * Math.log10(p)) : FLOOR); // power to dB
  const D2R = Math.PI / 180;

  // Gain automation for the Ticker in S7: [time s, gain dB], linear in dB between points.
  const AUTO = [[0, 0], [0.15, -12], [0.2, 0], [0.4, -6], [0.45, -18], [0.6, -3], [0.65, 0], [0.9, -15], [0.95, -2], [1.2, -9], [1.25, 0], [1.5, -12], [1.55, -4], [1.8, -10], [2.0, 0]];
  function autoDb(pts, t) {
    if (!pts) return 0;
    if (t <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [t0, v0] = pts[i - 1], [t1, v1] = pts[i]; return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0); }
    return pts[pts.length - 1][1];
  }

  // Scenes. Listener at the origin facing +y; x is to the right; metres. Every source plays an uncorrelated signal at
  // 0 dB at its reference distance r0. Marks were worked out by hand from the same formulas (see the harness notes).
  const SCENES = [
    { id: "S1", trap: "simple static scene", name: "One Sampler, front left", dur: 2.0,
      src: [{ dev: "Sampler", label: "pad loop", r0: 1, at: () => [-1, Math.sqrt(3)] }],
      marks: [{ t: 0.505, s: 0, lvl: -6.02, az: -30, dly: 5.83 }] },
    { id: "S2", trap: "simple static scene", name: "Sampler and Ticker either side", dur: 2.0,
      src: [{ dev: "Sampler", label: "string bed", r0: 1, at: () => [3 * Math.sin(60 * D2R), 3 * Math.cos(60 * D2R)] },
            { dev: "Ticker", label: "hat pattern", r0: 1, at: () => [-1.5 * Math.sin(45 * D2R), 1.5 * Math.cos(45 * D2R)] }],
      marks: [{ t: 1.005, s: 0, lvl: -2.55, az: 60, dly: 8.75 }, { t: 1.005, s: 1, lvl: -2.55, az: -45, dly: 4.37 }] },
    { id: "S3", trap: "fast-moving source", name: "Emitter fly-by at 40 m/s", dur: 1.0,
      src: [{ dev: "Emitter", label: "metal hit", r0: 1, at: (t) => [-20 + 40 * t, 1.5] }],
      marks: [{ t: 0.505, s: 0, lvl: -3.6, az: 7.6, dly: 4.41 }, { t: 0.555, s: 0, lvl: -8.51, az: 55.71, dly: 7.76 }, { t: 0.905, s: 0, lvl: -24.23, az: 84.71, dly: 47.43 }] },
    { id: "S4", trap: "overlapping sources", name: "Two Samplers on one spot", dur: 2.0,
      src: [{ dev: "Sampler", label: "rain bed", r0: 1, at: () => [0, 3] }, { dev: "Sampler", label: "crowd bed", r0: 1, at: () => [0, 3] }],
      marks: [{ t: 1.005, s: 0, lvl: -6.53, az: 0, dly: 8.75 }] },
    { id: "S5", trap: "rescaled room", name: "Room scaled by 2, distance settings scaled too", dur: 2.0, scale: 2,
      src: [{ dev: "Sampler", label: "piano", r0: 1, at: () => [1.5, 2] }, { dev: "Ambience", label: "room tone", r0: 1, at: () => [-1, 0.5] }],
      marks: [{ t: 1.005, s: 0, lvl: -0.18, az: 36.87, dly: 14.58 }, { t: 1.005, s: 1, lvl: -0.18, az: -63.43, dly: 6.52 }] },
    { id: "S6", trap: "long reverb tail", name: "Soundwall room, RT60 2.4 s", dur: 1.0, rt60: 2.4,
      src: [{ dev: "Sampler", label: "snare", r0: 1, at: () => [0.8, 2.4] }],
      marks: [{ t: 0.505, s: 0, lvl: -8.06, az: 18.43, dly: 7.38 }, { t: 2.205, s: -1, lvl: -38.19 }, { t: 3.395, s: -1, lvl: -67.94 }] },
    { id: "S7", trap: "dense automation", name: "Ticker with 15 gain points in 2 s", dur: 2.0, auto: AUTO,
      src: [{ dev: "Ticker", label: "click track", r0: 1, at: () => [0, 2] }],
      marks: [{ t: 0.195, s: 0, lvl: -7.22, az: 0, dly: 5.83 }, { t: 1.005, s: 0, lvl: -9.56, az: 0, dly: 5.83 }, { t: 1.525, s: 0, lvl: -14.02, az: 0, dly: 5.83 }] },
    { id: "S8", trap: "simple moving source", name: "Sampler orbiting at 3 m, one turn in 4 s", dur: 4.0,
      src: [{ dev: "Sampler", label: "shaker", r0: 1, at: (t) => [3 * Math.sin((Math.PI * t) / 2), 3 * Math.cos((Math.PI * t) / 2)] }],
      marks: [{ t: 0.505, s: 0, lvl: -9.54, az: 45.45, dly: 8.75 }, { t: 2.505, s: 0, lvl: -9.54, az: -45.45, dly: 8.75 }] },
  ];

  // Engine behaviours. A build is one choice per row; the first option of each row is the correct one.
  const OPTIONS = {
    pos: [["every", "every 10 ms block"], ["hold4", "every 4th block (40 ms), no interpolation"]],
    coloc: [["separate", "mixed as separate uncorrelated voices"], ["merge", "merged into one voice, amplitudes added"]],
    r0: [["scale", "scales with the scene"], ["fixed", "stays in metres"]],
    tail: [["60", "when the tail is 60 dB down"], ["1s", "1.0 s after the last event"]],
    auto: [["now", "read for the block being rendered"], ["late", "read one block late"]],
    pan: [["cp", "constant power (-3 dB centre)"], ["lin", "linear (-6 dB centre)"]],
  };
  const LABEL = { pos: "Source positions update", coloc: "Sources on one spot are", r0: "Reference distance on scene scale", tail: "Output recorder stops", auto: "Automation is", pan: "Pan law" };
  const REF = { pos: "every", coloc: "separate", r0: "scale", tail: "60", auto: "now", pan: "cp" };
  const VERSIONS = {
    "Build 9.1.0": Object.assign({}, REF, { pos: "hold4", coloc: "merge", tail: "1s" }),
    "Build 9.2.0": Object.assign({}, REF, { coloc: "merge", auto: "late" }),
  };
  const custom = Object.assign({}, VERSIONS["Build 9.1.0"]);

  function panGains(p, law) {
    if (law === "lin") return [(1 - p) / 2, (1 + p) / 2];
    const th = ((p + 1) * Math.PI) / 4; return [Math.cos(th), Math.sin(th)];
  }
  // Apparent azimuth read back from a stem's two channel gains, using the reference (constant-power) pan law.
  // Front-folded: a source behind the listener reads as its mirror image in front, as with any stereo pan.
  function apparentAz(gl, gr) {
    if (gl <= 0 && gr <= 0) return null;
    const p = (4 / Math.PI) * Math.atan2(gr, gl) - 1;
    return Math.asin(Math.max(-1, Math.min(1, p))) / D2R;
  }

  // Render one scene with one set of behaviours, block by block.
  function render(S, o) {
    const scale = S.scale || 1, r0k = o.r0 === "scale" ? scale : 1, off = S.dur;
    const end = S.rt60 ? (o.tail === "60" ? off + S.rt60 : off + 1.0) : off;
    const n = Math.round(end / BLK), nPlay = Math.round(off / BLK);
    const stems = S.src.map(() => ({ gl: [], gr: [], dly: [] })), PL = [], PR = [];
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) * BLK;
      if (k >= nPlay) { // reverb tail: energy falls 60 dB over RT60
        const f = Math.pow(10, (-6 * (t - off)) / S.rt60); PL.push(PL[nPlay - 1] * f); PR.push(PR[nPlay - 1] * f); continue;
      }
      const tPos = o.pos === "hold4" ? (4 * Math.floor(k / 4) + 0.5) * BLK : t;
      const tAuto = o.auto === "late" ? t - BLK : t, ag = Math.pow(10, autoDb(S.auto, tAuto) / 20);
      const groups = new Map();
      S.src.forEach((s, i) => {
        const [x0, y0] = s.at(tPos), x = x0 * scale, y = y0 * scale, r = Math.hypot(x, y), r0 = s.r0 * r0k;
        const g = (r <= r0 ? 1 : r0 / r) * ag, [pl, pr] = panGains(Math.sin(Math.atan2(x, y)), o.pan);
        stems[i].gl.push(g * pl); stems[i].gr.push(g * pr); stems[i].dly.push((1000 * r) / C);
        const key = o.coloc === "merge" ? x.toFixed(3) + "," + y.toFixed(3) : "v" + i;
        if (!groups.has(key)) groups.set(key, [0, 0]);
        const G = groups.get(key); G[0] += g * pl; G[1] += g * pr;
      });
      let pL = 0, pR = 0; groups.forEach(([a, b]) => { pL += a * a; pR += b * b; }); // voices in a group add in amplitude, groups add in power
      PL.push(pL); PR.push(pR);
    }
    return { n, nPlay, end, stems, mix: PL.map((v, k) => db(v + PR[k])), tailEnd: S.rt60 ? (-60 * (end - off)) / S.rt60 : null };
  }

  // Compare a build's render with the reference render and the hand marks.
  function compare(S, R, B) {
    const m = Math.min(R.nPlay, B.nPlay);
    const err = (L) => { let s = 0, c = 0; for (let k = 0; k < m; k++) { const j = k + L; if (j < 0 || j >= B.nPlay) continue; s += Math.abs(B.mix[j] - R.mix[k]); c++; } return c ? s / c : Infinity; };
    let lag = 0, best = err(0);
    for (let L = -5; L <= 5; L++) { const e = err(L); if (e < best - 1e-9) { best = e; lag = L; } }
    if (lag !== 0 && !(err(0) > 0.05 && best < 0.5 * err(0))) lag = 0; // only call it a shift when realigning removes most of the error
    let lvl = 0, lvlAt = 0;
    for (let k = 0; k < Math.min(R.n, B.n); k++) { const j = k + lag; if (j < 0 || j >= B.n) continue; const d = B.mix[j] - R.mix[k]; if (Math.abs(d) > Math.abs(lvl)) { lvl = d; lvlAt = k; } }
    let az = 0, azAt = 0, dly = 0, clicks = [];
    S.src.forEach((s, i) => {
      const r = R.stems[i], b = B.stems[i];
      for (let k = 0; k < m; k++) {
        const j = k + lag; if (j < 0 || j >= B.nPlay) continue;
        const ar = apparentAz(r.gl[k], r.gr[k]), ab = apparentAz(b.gl[j], b.gr[j]);
        if (ar !== null && ab !== null && Math.abs(ab - ar) > Math.abs(az)) { az = ab - ar; azAt = k; }
        if (Math.abs(b.dly[k] - r.dly[k]) > Math.abs(dly)) dly = b.dly[k] - r.dly[k];
        if (k === 0 || j < 1) continue;
        const jump = ["gl", "gr"].some((ch) => Math.abs(b[ch][j] - b[ch][j - 1]) - Math.abs(r[ch][k] - r[ch][k - 1]) > THR.click)
          || Math.abs(b.dly[j] - b.dly[j - 1]) - Math.abs(r.dly[k] - r.dly[k - 1]) > THR.clickDelay;
        if (jump && !clicks.includes(k)) clicks.push(k);
      }
    });
    const marks = S.marks.map((M) => {
      const kk = Math.round(M.t / BLK - 0.5), at = (X) => (kk < X.n ? X : null);
      const val = (X) => { if (!at(X)) return null; const v = { lvl: X.mix[kk] };
        if (M.s >= 0 && kk < X.nPlay) { v.az = apparentAz(X.stems[M.s].gl[kk], X.stems[M.s].gr[kk]); v.dly = X.stems[M.s].dly[kk]; } return v; };
      const ok = (v) => !!v && Math.abs(v.lvl - M.lvl) <= THR.level && (M.az === undefined || Math.abs(v.az - M.az) <= THR.az) && (M.dly === undefined || Math.abs(v.dly - M.dly) <= THR.delay);
      const rv = val(R), bv = val(B);
      return { M, rv, bv, refOk: ok(rv), ok: ok(bv) };
    });
    const tailCut = S.rt60 ? B.tailEnd > -60 + 1e-9 : false;
    const f = { level: Math.abs(lvl) > THR.level, drift: Math.abs(az) > THR.az, click: clicks.length > 0, timing: lag !== 0 || Math.abs(dly) > THR.delay, tail: tailCut, marks: marks.some((x) => !x.ok) };
    return { S, R, B, lag, lvl, lvlAt, az, azAt, dly, clicks: clicks.sort((a, b) => a - b), marks, f, ok: !Object.values(f).some(Boolean) };
  }
  const refCache = new Map();
  const refOf = (S) => { if (!refCache.has(S.id)) refCache.set(S.id, render(S, REF)); return refCache.get(S.id); };
  function scoreAll(o) {
    const res = SCENES.map((S) => compare(S, refOf(S), render(S, o)));
    const n = (k) => res.filter((x) => x.f[k]).length;
    return { res, passed: res.filter((x) => x.ok).length, level: n("level"), drift: n("drift"), click: n("click"), clicks: res.reduce((t, x) => t + x.clicks.length, 0), timing: n("timing"), tail: n("tail"),
      marksMet: res.reduce((t, x) => t + x.marks.filter((y) => y.ok).length, 0), marksAll: res.reduce((t, x) => t + x.marks.length, 0),
      refMarks: res.reduce((t, x) => t + x.marks.filter((y) => y.refOk).length, 0) };
  }

  // Rendering.
  let ver = "Build 9.1.0", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const f2 = (v, d) => (v === null || v === undefined || !isFinite(v) ? "(no value)" : (Math.abs(v) < 0.5 * Math.pow(10, -(d === undefined ? 2 : d)) ? 0 : v).toFixed(d === undefined ? 2 : d));
  const sgn = (v, d) => (v > 0 ? "+" : "") + f2(v, d);
  function mapSvg(x) {
    const S = x.S, sc = S.scale || 1, pts = [], W = 170, H = 150;
    S.src.forEach((s, i) => { const P = []; for (let t = 0; t <= S.dur + 1e-9; t += S.dur / 40) { const [a, b] = s.at(t); P.push([a * sc, b * sc]); } pts.push(P); });
    const ext = Math.max(4, ...pts.flat().map(([a, b]) => Math.max(Math.abs(a), Math.abs(b)))), k = 62 / ext;
    const X = (a) => W / 2 + a * k, Y = (b) => H / 2 - b * k;
    const paths = pts.map((P, i) => (P.every((q) => q[0] === P[0][0] && q[1] === P[0][1])
      ? `<circle cx="${X(P[0][0]).toFixed(1)}" cy="${Y(P[0][1]).toFixed(1)}" r="${5 - i}" fill="${i ? "none" : "#2f5bea"}" stroke="#2f5bea" stroke-width="2"/>`
      : `<polyline points="${P.map(([a, b]) => X(a).toFixed(1) + "," + Y(b).toFixed(1)).join(" ")}" fill="none" stroke="#2f5bea" stroke-width="1.6"/><circle cx="${X(P[P.length - 1][0]).toFixed(1)}" cy="${Y(P[P.length - 1][1]).toFixed(1)}" r="3" fill="#2f5bea"/>`)).join("");
    const ring = S.src[0].r0 * sc * k;
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Top-down map of ${esc(S.id)}"><rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="8" fill="#fbfaf7" stroke="#e3e1da"/>
      <circle cx="${W / 2}" cy="${H / 2}" r="${ring.toFixed(1)}" fill="none" stroke="#c9c6bb" stroke-dasharray="3 3"/><polygon points="${W / 2},${H / 2 - 7} ${W / 2 - 5},${H / 2 + 5} ${W / 2 + 5},${H / 2 + 5}" fill="#17181c"/>${paths}
      <text x="6" y="${H - 6}" font-size="9" fill="#5d6170">listener faces up · dashed ring r0 · ${ext.toFixed(0)} m to edge</text></svg>`;
  }
  function levelSvg(x) {
    const R = x.R, B = x.B, n = Math.max(R.n, B.n), W = 520, H = 150, top = Math.ceil(Math.max(...R.mix, ...B.mix) / 6) * 6, bot = Math.max(FLOOR, Math.min(-30, Math.floor(Math.min(...R.mix, ...B.mix) / 6) * 6));
    const X = (k) => 34 + ((k + 0.5) / n) * (W - 44), Y = (v) => 10 + ((top - Math.max(bot, v)) / (top - bot)) * (H - 34);
    const line = (M, col, w) => `<polyline points="${M.map((v, k) => X(k).toFixed(1) + "," + Y(v).toFixed(1)).join(" ")}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
    const grid = [top, (top + bot) / 2, bot].map((v) => `<line x1="34" x2="${W - 10}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ecebe5"/><text x="30" y="${Y(v) + 3}" font-size="9" text-anchor="end" fill="#5d6170">${v.toFixed(0)}</text>`).join("");
    const clicks = x.clicks.map((k) => `<line x1="${X(k)}" x2="${X(k)}" y1="10" y2="${H - 24}" stroke="#b3261e" stroke-width="1" stroke-dasharray="2 2"/>`).join("");
    const marks = x.marks.map((y) => `<circle cx="${X(Math.round(y.M.t / BLK - 0.5))}" cy="${Y(y.M.lvl)}" r="3.5" fill="none" stroke="#17181c" stroke-width="1.4"/>`).join("");
    const endB = B.n < R.n ? `<line x1="${X(B.n - 0.5)}" x2="${X(B.n - 0.5)}" y1="10" y2="${H - 24}" stroke="#8a5a00" stroke-width="1.5"/><text x="${X(B.n - 0.5) + 3}" y="20" font-size="9" fill="#8a5a00">build file ends</text>` : "";
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px" role="img" aria-label="Mix level over time, reference and build">${grid}${line(R.mix, "#c9c6bb", 3)}${line(B.mix, x.f.level || x.f.timing ? "#b3261e" : "#1f7a4d", 1.4)}${clicks}${marks}${endB}
      <text x="34" y="${H - 8}" font-size="9" fill="#5d6170">0 s</text><text x="${W - 10}" y="${H - 8}" font-size="9" text-anchor="end" fill="#5d6170">${(n * BLK).toFixed(2)} s · mix level dB (0 dB = one source at r0)</text></svg>`;
  }
  const CHECKS = [["level", "level jump"], ["drift", "position drift"], ["click", "click"], ["timing", "timing shift"], ["tail", "tail cut"], ["marks", "hand mark missed"]];
  function detail(x) {
    const parts = [];
    parts.push(Math.abs(x.lvl) < 0.005 ? `No level error${x.lag ? ` once the ${Math.abs(x.lag) * 10} ms shift is removed` : ""}.` : `Largest level error ${sgn(x.lvl)} dB at ${f2((x.lvlAt + 0.5) * BLK)} s${x.lag ? `, measured after removing a ${Math.abs(x.lag) * 10} ms shift` : ""}.`);
    parts.push(Math.abs(x.az) < 0.05 && Math.abs(x.dly) < 0.005 ? "No position or delay error." : `Largest position error ${sgn(x.az, 1)}° at ${f2((x.azAt + 0.5) * BLK)} s; largest propagation delay error ${sgn(x.dly)} ms.`);
    parts.push(x.clicks.length ? `${x.clicks.length} click${x.clicks.length === 1 ? "" : "s"}: unmatched gain or delay jumps at ${x.clicks.slice(0, 6).map((k) => f2(k * BLK)).join(", ")}${x.clicks.length > 6 ? " ..." : ""} s.` : "No unmatched gain or delay jumps.");
    parts.push(x.lag ? `Mix envelope is ${x.lag > 0 ? "late" : "early"} by ${Math.abs(x.lag) * 10} ms.` : "Mix envelope lines up with the reference.");
    if (x.S.rt60) parts.push(`File ends at ${f2(x.B.end)} s; the tail is ${f2(-x.B.tailEnd, 1)} dB down there (reference ${f2(x.R.end)} s, ${f2(-x.R.tailEnd, 1)} dB).`);
    return parts.join(" ");
  }
  function markTable(x) {
    const cell = (v, M) => (v ? `${f2(v.lvl)} dB${M.az !== undefined ? ` · ${v.az === undefined ? "none" : f2(v.az, 1) + "°"} · ${v.dly === undefined ? "none" : f2(v.dly) + " ms"}` : ""}` : "(no value): file already ended");
    return `<div class="tablewrap"><table><thead><tr><th>t (s)</th><th>Hand mark</th><th>Reference render</th><th>This build</th><th></th></tr></thead><tbody>${x.marks.map((y) => `<tr><td class="small mono">${y.M.t.toFixed(3)}</td>
      <td class="small">${f2(y.M.lvl)} dB${y.M.az !== undefined ? ` · ${f2(y.M.az, 1)}° · ${f2(y.M.dly)} ms <span class="note">(${esc(x.S.src[y.M.s].label)})</span>` : ' <span class="note">(mix, tail)</span>'}</td>
      <td class="small">${cell(y.rv, y.M)}</td><td class="small">${cell(y.bv, y.M)}</td><td>${y.ok ? '<span class="pill good">met</span>' : '<span class="pill bad">missed</span>'}</td></tr>`).join("")}</tbody></table></div>`;
  }
  function render_() {
    $("sqv-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("sqv-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), base = ver === "Build 9.1.0" ? null : scoreAll(VERSIONS["Build 9.1.0"]);
    const stat = (v, l, bad, tot) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}${tot ? `<small> / ${tot}</small>` : ""}</div><div class="small note">${l}</div></div>`;
    $("sqv-stats").innerHTML = stat(A.passed, "scenes pass every check", A.passed < SCENES.length, SCENES.length) + stat(A.level, A.level === 1 ? "scene with a level jump" : "scenes with a level jump", A.level)
      + stat(A.drift, A.drift === 1 ? "scene with position drift" : "scenes with position drift", A.drift) + stat(A.clicks, A.clicks === 1 ? "click" : "clicks", A.clicks)
      + stat(A.timing, A.timing === 1 ? "scene with a timing shift" : "scenes with a timing shift", A.timing) + stat(A.tail, A.tail === 1 ? "export with a cut tail" : "exports with a cut tail", A.tail);
    const refNote = `Reference render meets ${A.refMarks} of ${A.marksAll} hand marks; this build meets ${A.marksMet}.`;
    if (!base) $("sqv-reg").textContent = `Build 9.1.0 is the baseline. ${refNote}`;
    else {
      const fixed = A.res.filter((x, i) => x.ok && !base.res[i].ok).map((x) => x.S.id), broke = A.res.filter((x, i) => !x.ok && base.res[i].ok).map((x) => x.S.id);
      $("sqv-reg").innerHTML = `Against Build 9.1.0: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>. ${refNote}`;
    }
    $("sqv-matrix").innerHTML = `<div class="tablewrap"><table><thead><tr><th>Scene</th><th>Planted case</th>${CHECKS.map((c) => `<th>${c[1]}</th>`).join("")}</tr></thead><tbody>${A.res.map((x) => `<tr><td class="small"><b>${x.S.id}</b></td><td class="small">${x.S.trap}</td>${CHECKS.map((c) => `<td>${x.f[c[0]] ? '<span class="pill bad">yes</span>' : '<span class="pill good">no</span>'}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    $("sqv-scenes").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const pills = CHECKS.filter((c) => x.f[c[0]]).map((c) => `<span class="pill bad">${c[1]}</span>`).join(" ") || '<span class="pill good">pass</span>';
      const devs = x.S.src.map((s) => `${s.dev} ‘${esc(s.label)}’`).join(", ");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${x.S.id} · ${esc(x.S.name)}</b><span><span class="pill info">${x.S.trap}</span> ${pills}</span></div>
        <div class="small note">${devs}${x.S.scale ? ` · scene scale ×${x.S.scale}` : ""}${x.S.rt60 ? ` · reverb RT60 ${x.S.rt60} s` : ""}${x.S.auto ? ` · ${x.S.auto.length} automation points` : ""}</div>
        <div class="row" style="align-items:flex-start;margin-top:8px;gap:14px"><div>${mapSvg(x)}</div><div style="flex:1;min-width:260px">${levelSvg(x)}<div class="note small">Grey: reference render. Line: this build. Circles: hand marks. Red dashes: clicks.</div></div></div>
        <p class="small" style="margin:8px 0">${detail(x)}</p>${markTable(x)}</div>`;
    }).join("") || '<p class="note">Every scene passes for this build.</p>';
  }
  function renderStatic() {
    $("sqv-custom").innerHTML = `<div class="label">Build your own engine behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="sqv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div><p class="note small" style="margin:8px 0 0">The first option in each list matches the reference model.</p>`;
    $("sqv-model").innerHTML = `<div class="label">Reference model and pass limits</div><ul class="small" style="margin:4px 0 0;padding-left:18px">
      <li>Gain = r0 / r beyond the reference distance r0, 1 inside it: -6.02 dB per doubling of distance.</li>
      <li>Pan p = sin(azimuth); constant power: left = cos θ, right = sin θ, θ = (p + 1)·π/4, so left² + right² = 1.</li>
      <li>Propagation delay = r / 343 m/s. Uncorrelated sources add in power (two equal ones: +3.01 dB).</li>
      <li>Reverb tail energy falls 60 dB over RT60; the recorded file must run until it is 60 dB down.</li>
      <li>Fail when level is off by more than ${THR.level} dB, apparent position by more than ${THR.az}°, delay by more than ${THR.delay} ms, or a channel gain jumps ${THR.click} (or delay ${THR.clickDelay} ms) more between blocks than in the reference.</li></ul>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("sqv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render_(); } };
    $("sqv-filter").onchange = () => { onlyBad = $("sqv-filter").value === "bad"; render_(); };
    Object.keys(OPTIONS).forEach((k) => ($("sqv-c-" + k).onchange = () => { custom[k] = $("sqv-c-" + k).value; render_(); }));
    render_();
  });
})();
