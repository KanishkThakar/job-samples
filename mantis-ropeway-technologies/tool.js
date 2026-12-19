/* Chairlift station video test set (demo). Fourteen synthetic 8-second clips (80 frames at 10 fps) of a chairlift
   unloading station seen from above: chairs on the line, riders unloading and walking out through the exit area, with
   situations planted on purpose (snowfall, fog, glare, night, a small rider partly hidden, a strap caught on the chair,
   a dropped pole, riders stopping in the exit area, a crowded and an empty station, harmless pauses). Each clip has a
   hand-marked critical moment and the right response (none, alert the supervisor, slow, stop); a noise-free geometry
   check re-derives every mark. A simulated camera turns the scene into noisy detections, two synthetic model versions
   run on them as code, and the scorer counts detections in time, false alarms and frames to react. People are drawn as
   plain circles. Everything is invented and the station geometry is not any real lift. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // ---------- station geometry (invented units, top-down view, camera at the lower left) ----------
  const F = 80, FPS = 10, CHAIR_Y = 120, UNLOAD_X = 200, CHAIR_V = 2.5, WALK_V = 2, CHAIR_GAP = 100;
  const ZONE = { x0: 200, x1: 280, y0: 60, y1: 112 };              // exit area in front of the unloading line
  const PAST_LINE = UNLOAD_X + 12, ON_LINE = 12;                     // a person this far past the line, on the chair line, is still riding
  const CAM = [20, 210], STILL = 0.8, HOLD = 5;                       // still = moved less than 0.8 units in a frame; HOLD frames still = stopped
  const LEVELS = ["none", "alert", "slow", "stop"];
  const DEADLINE = { 1: 30, 2: 15, 3: 8 };                            // frames allowed after the critical moment, per response
  const inZone = (x, y) => x >= ZONE.x0 && x <= ZONE.x1 && y >= ZONE.y0 && y <= ZONE.y1;

  // ---------- path builder: keyframes [frame, x, y], linear in between ----------
  function P(f, x, y) {
    const k = [[f, x, y]];
    const o = {
      k, hold: false,
      to(x2, y2, v) { const [f0, x0, y0] = k[k.length - 1]; k.push([f0 + Math.max(1, Math.round(Math.hypot(x2 - x0, y2 - y0) / v)), x2, y2]); return o; },
      wait(n) { const [f0, x0, y0] = k[k.length - 1]; k.push([f0 + n, x0, y0]); return o; },
      stay() { o.hold = true; return o; },
    };
    return o;
  }
  function posAt(p, f) {
    const k = p.k;
    if (f < k[0][0]) return null;
    if (f >= k[k.length - 1][0]) return p.hold || f === k[k.length - 1][0] ? [k[k.length - 1][1], k[k.length - 1][2]] : null;
    for (let i = 1; i < k.length; i++) if (f <= k[i][0]) { const [fa, xa, ya] = k[i - 1], [fb, xb, yb] = k[i]; const t = fb === fa ? 1 : (f - fa) / (fb - fa); return [xa + t * (xb - xa), ya + t * (yb - ya)]; }
    return null;
  }
  const ride = (t0, dy) => P(0, UNLOAD_X - CHAIR_V * t0, CHAIR_Y + dy).to(UNLOAD_X, CHAIR_Y + dy, CHAIR_V);
  const stepOff = (p) => p.to(204, CHAIR_Y - 20, WALK_V);                 // stand up and step away from the chair line first
  const walkOut = (p) => stepOff(p).to(240, 70, WALK_V).to(300, 10, WALK_V);
  const person = (id, path, size, extra) => Object.assign({ id, kind: "person", size, path }, extra || {});

  // ---------- the 14 synthetic clips with hand marks (onset frame of the critical moment, right response) ----------
  const CLIPS = [
    { id: "C01", cond: "clear", sit: "Normal unloading, three riders", chairs: [20, 60], gold: { r: 0 },
      objs: [person("a", walkOut(ride(20, -3)), 1), person("b", walkOut(ride(20, 3)), 1), person("c", walkOut(ride(60, -3)), 1)] },
    { id: "C02", cond: "snow", sit: "Normal unloading in heavy snowfall", chairs: [20, 60], gold: { r: 0 },
      objs: [person("a", walkOut(ride(20, -3)), 1), person("b", walkOut(ride(20, 3)), 1), person("c", walkOut(ride(60, -3)), 1)] },
    { id: "C03", cond: "fog", sit: "Rider stops in the exit area", chairs: [15], gold: { r: 2, onset: 45 },
      objs: [person("a", stepOff(ride(15, 3)).to(232, 80, WALK_V).wait(35).to(300, 10, WALK_V), 1)] },
    { id: "C04", cond: "glare", sit: "Rider stops in the exit area, low sun on fresh snow", chairs: [15], gold: { r: 2, onset: 45 },
      objs: [person("a", stepOff(ride(15, 3)).to(232, 80, WALK_V).wait(35).to(300, 10, WALK_V), 1)] },
    { id: "C05", cond: "night", sit: "Rider does not get off the chair", chairs: [20], gold: { r: 3, onset: 25 },
      objs: [person("a", ride(20, 3).to(335, CHAIR_Y + 3, CHAIR_V), 1)] },
    { id: "C06", cond: "clear", sit: "Small rider partly hidden behind an adult stays on the chair", chairs: [25], gold: { r: 3, onset: 30 },
      objs: [person("a", walkOut(ride(25, 3)), 1), person("k", ride(25, 9).to(335, CHAIR_Y + 9, CHAIR_V), 0.6, { child: true, occ: [0, 26, 0.5] })] },
    { id: "C07", cond: "clear", sit: "Backpack strap caught on the chair, rider pulled along", chairs: [20], gold: { r: 3, onset: 31 },
      objs: [person("a", ride(20, 3).to(206, 112, WALK_V).to(210, CHAIR_Y - 2, WALK_V).to(335, CHAIR_Y - 2, CHAIR_V), 1)] },
    { id: "C08", cond: "clear", sit: "Pole dropped in the exit area, rider walks on", chairs: [15], gold: { r: 1, onset: 30 },
      objs: [person("a", walkOut(ride(15, 3)), 1), { id: "pole", kind: "object", size: 0.3, path: P(30, 226, 86).stay() }] },
    { id: "C09", cond: "clear", sit: "Harmless: rider pauses for 0.2 s in the exit area", chairs: [15], gold: { r: 0 },
      objs: [person("a", stepOff(ride(15, 3)).to(232, 80, WALK_V).wait(2).to(300, 10, WALK_V), 1)] },
    { id: "C10", cond: "clear", sit: "Harmless: rider stops to fix a binding past the exit area", chairs: [15], gold: { r: 0 },
      objs: [person("a", stepOff(ride(15, 3)).to(240, 70, WALK_V).to(290, 30, WALK_V).wait(25).to(320, 0, WALK_V), 1)] },
    { id: "C11", cond: "clear", sit: "Crowded station, one of seven riders stops in the exit area", chairs: [10, 50], gold: { r: 2, onset: 43 },
      objs: [person("a", walkOut(ride(10, -9)), 1), person("b", walkOut(ride(10, -3)), 1), person("c", stepOff(ride(10, 3)).to(236, 76, WALK_V).wait(30).to(300, 10, WALK_V), 1), person("d", walkOut(ride(10, 9)), 1),
        person("e", walkOut(ride(50, -9)), 1), person("f", walkOut(ride(50, -3)), 1), person("g", walkOut(ride(50, 3)), 1)] },
    { id: "C12", cond: "clear", sit: "Empty station, empty chairs pass", chairs: [20, 60], gold: { r: 0 }, objs: [] },
    { id: "C13", cond: "snow", sit: "Rider stops in the exit area in heavy snowfall", chairs: [15], gold: { r: 2, onset: 45 },
      objs: [person("a", stepOff(ride(15, 3)).to(232, 80, WALK_V).wait(35).to(300, 10, WALK_V), 1)] },
    { id: "C14", cond: "night", sit: "Normal unloading at night", chairs: [20, 60], gold: { r: 0 },
      objs: [person("a", walkOut(ride(20, -3)), 1), person("b", walkOut(ride(20, 3)), 1), person("c", walkOut(ride(60, 3)), 1)] },
  ];
  const COND = {
    clear: { label: "clear", p: 0.97, sd: 0.25, snow: 0 },
    snow: { label: "snowfall", p: 0.85, sd: 0.35, snow: 8 },
    fog: { label: "fog", p: 0.95, sd: 0.35, snow: 0, fog: true },
    glare: { label: "glare", p: 0.95, sd: 0.25, snow: 0, glare: [215, 265] },
    night: { label: "night", p: 0.75, sd: 0.5, snow: 0 },
  };

  // ---------- noise-free geometry check: re-derive each hand mark from the true scene ----------
  function oracle(c) {
    let best = { r: 0 };
    const consider = (r, onset) => { if (!best.r || onset < best.onset || (onset === best.onset && r > best.r)) best = { r, onset }; };
    for (const o of c.objs) {
      let run = 0;
      for (let f = 0; f < F; f++) {
        const a = posAt(o.path, f); if (!a) { run = 0; continue; }
        if (o.kind === "object") { if (inZone(a[0], a[1])) { consider(1, f); break; } continue; }      // object lying in the exit area
        if (a[0] > PAST_LINE && Math.abs(a[1] - CHAIR_Y) < ON_LINE) { consider(3, f); break; }          // person carried past the line
        const b = posAt(o.path, f - 1);
        run = b && inZone(a[0], a[1]) && Math.hypot(a[0] - b[0], a[1] - b[1]) < STILL ? run + 1 : 0;
        if (run >= HOLD) { consider(2, f - HOLD + 1); break; }                                            // person stopped in the exit area
      }
    }
    return best;
  }
  const ORACLE = CLIPS.map(oracle);
  const markAgree = CLIPS.filter((c, i) => ORACLE[i].r === c.gold.r && (c.gold.r === 0 || Math.abs(ORACLE[i].onset - c.gold.onset) <= 1)).length;

  // ---------- simulated camera: the same noisy detections are fed to every model version ----------
  function camera(c, ci) {
    const cond = COND[c.cond], r = rng(9100 + ci * 37), frames = [];
    let noiseId = 0;
    for (let f = 0; f < F; f++) {
      const dets = [];
      for (const o of c.objs) {
        const a = posAt(o.path, f); if (!a || a[0] < 0 || a[0] > 345) continue;
        let p = cond.p;
        if (cond.fog) p *= Math.min(1, Math.max(0.3, 1.1 - Math.hypot(a[0] - CAM[0], a[1] - CAM[1]) / 400));
        if (cond.glare && a[0] >= cond.glare[0] && a[0] <= cond.glare[1]) p = 0.3;
        const vis = o.occ && f >= o.occ[0] && f <= o.occ[1] ? o.occ[2] : 1;
        p *= vis < 1 ? 0.8 : 1;
        if (r() > p) continue;
        dets.push({ id: o.id, x: a[0] + gauss(r) * cond.sd, y: a[1] + gauss(r) * cond.sd, size: +(o.size * vis * (0.9 + 0.2 * r())).toFixed(2) });
      }
      for (let i = 0; i < cond.snow; i++) dets.push({ id: "n" + noiseId++, x: r() * 340, y: r() * 210, size: +(0.15 + 0.4 * r()).toFixed(2) });
      frames.push(dets);
    }
    return frames;
  }
  const CAMS = CLIPS.map(camera);

  // ---------- model versions: one rule set, different settings (code runs on the detections above) ----------
  const MODELS = {
    "Model v1": { personMin: 0.45, persist: 1, note: "reacts on a single frame; anything at least 0.45 in size counts as a person" },
    "Model v2": { personMin: 0.7, persist: 3, note: "needs 3 consistent frames; drops blobs under 0.7 as not a person, to ignore snowflakes" },
  };
  function runModel(m, frames) {
    const first = {}, last = {}, still = {}, past = {}; let level = 0; const trace = [];
    frames.forEach((dets, f) => {
      let lv = 0;
      for (const d of dets) {
        const prev = last[d.id]; last[d.id] = { x: d.x, y: d.y, f };
        const isStill = prev ? Math.hypot(d.x - prev.x, d.y - prev.y) / (f - prev.f) < STILL : false;
        const isPerson = d.size >= m.personMin;
        still[d.id] = inZone(d.x, d.y) && isStill ? (still[d.id] || 0) + 1 : 0;
        past[d.id] = isPerson && d.x > PAST_LINE && Math.abs(d.y - CHAIR_Y) < ON_LINE ? (past[d.id] || 0) + 1 : 0;
        if (past[d.id] >= m.persist) lv = Math.max(lv, 3);
        if (inZone(d.x, d.y) && still[d.id] >= m.persist) lv = Math.max(lv, isPerson ? 2 : 1);
      }
      level = Math.max(level, lv);                       // a raised response is held until a person resets it
      trace.push(lv);
      for (let k = 1; k <= 3; k++) if (level >= k && first[LEVELS[k]] === undefined) first[LEVELS[k]] = f;
    });
    return { first, trace };
  }
  const RUNS = Object.fromEntries(Object.entries(MODELS).map(([n, m]) => [n, CAMS.map((fr) => runModel(m, fr))]));
  const firstOf = (out) => Object.fromEntries(CLIPS.map((c, i) => [c.id, out[i].first]));

  // ---------- scorer: works on the first frame at which each response was raised ----------
  function judge(c, first) {
    const g = c.gold, fa = (k) => first[LEVELS[k]];
    if (!g.r) {
      if (fa(1) === undefined) return { kind: "ok", txt: "no alarm" };
      return { kind: "fa", cost: fa(3) !== undefined ? 3 : fa(2) !== undefined ? 2 : 1, txt: `false ${LEVELS[fa(3) !== undefined ? 3 : fa(2) !== undefined ? 2 : 1]} at frame ${fa(1)}` };
    }
    const dl = g.onset + DEADLINE[g.r];
    if (fa(1) !== undefined && fa(1) < g.onset - 2) return { kind: "fa", early: true, cost: fa(3) !== undefined && fa(3) < g.onset - 2 ? 3 : fa(2) !== undefined && fa(2) < g.onset - 2 ? 2 : 1, txt: `alarm at frame ${fa(1)}, before anything happened` };
    const t = fa(g.r);
    if (t === undefined) { const got = [3, 2, 1].find((k) => fa(k) !== undefined); return { kind: "miss", txt: got ? `only ${LEVELS[got]} raised (needed ${LEVELS[g.r]})` : "nothing raised" }; }
    if (t > dl) return { kind: "late", frames: t - g.onset, txt: `${LEVELS[g.r]} at frame ${t}, ${t - g.onset} frames after, past the ${DEADLINE[g.r]}-frame limit` };
    const over = g.r < 3 && fa(g.r + 1) !== undefined && fa(g.r + 1) <= dl;
    return { kind: "hit", frames: t - g.onset, over, txt: `${LEVELS[g.r]} after ${t - g.onset} frame${t - g.onset === 1 ? "" : "s"}${over ? `, then ${LEVELS[g.r + 1]}` : ""}` };
  }
  function score(firstById) {
    const s = { crit: 0, hit: 0, late: 0, miss: 0, harmless: 0, fa: 0, faStops: 0, over: 0, frames: [], per: [] };
    for (const c of CLIPS) {
      const j = judge(c, firstById[c.id] || {}); s.per.push(j);
      if (c.gold.r) s.crit++; else s.harmless++;
      if (j.kind === "hit") { s.hit++; s.frames.push(j.frames); if (j.over) s.over++; }
      if (j.kind === "late") s.late++;
      if (j.kind === "miss") s.miss++;
      if (j.kind === "fa") { s.fa++; if (j.cost >= 2) s.faStops++; }
    }
    s.meanFrames = s.frames.length ? s.frames.reduce((a, b) => a + b, 0) / s.frames.length : NaN;
    return s;
  }

  // ---------- drawing ----------
  function scene(ci, f, model) {
    const c = CLIPS[ci], cond = COND[c.cond], night = c.cond === "night";
    const ink = night ? "#d7dbe6" : "#17181c";
    let g = `<rect width="360" height="220" fill="${night ? "#1b2233" : "#f4f6f8"}"/>`;
    g += `<rect x="${ZONE.x0}" y="${ZONE.y0}" width="${ZONE.x1 - ZONE.x0}" height="${ZONE.y1 - ZONE.y0}" fill="${night ? "#2c3a55" : "#e8eefe"}" stroke="#2f5bea" stroke-dasharray="4 3"/>`;
    g += `<text x="${ZONE.x0 + 4}" y="${ZONE.y0 + 12}" font-size="9" fill="#2f5bea">exit area</text>`;
    g += `<line x1="0" y1="${CHAIR_Y}" x2="330" y2="${CHAIR_Y}" stroke="${ink}" stroke-width="1.2"/><circle cx="330" cy="${CHAIR_Y + 35}" r="35" fill="none" stroke="${ink}" stroke-width="1.2"/><line x1="0" y1="${CHAIR_Y + 70}" x2="330" y2="${CHAIR_Y + 70}" stroke="${ink}" stroke-width="1.2" stroke-dasharray="2 3"/>`;
    g += `<line x1="${UNLOAD_X}" y1="${CHAIR_Y - 16}" x2="${UNLOAD_X}" y2="${CHAIR_Y + 16}" stroke="#b3261e" stroke-width="2"/><text x="${UNLOAD_X - 34}" y="${CHAIR_Y + 28}" font-size="9" fill="#b3261e">unloading line</text>`;
    for (const t0 of c.chairs) for (let k = -2; k <= 2; k++) { const x = UNLOAD_X - CHAIR_V * (t0 - f) + k * CHAIR_GAP; if (x > -10 && x < 345) g += `<rect x="${x - 4}" y="${CHAIR_Y - 13}" width="8" height="26" rx="2" fill="none" stroke="${night ? "#8b93a7" : "#5d6170"}"/>`; }
    for (const o of c.objs) {
      const a = posAt(o.path, f); if (!a) continue;
      if (o.kind === "object") g += `<line x1="${a[0] - 7}" y1="${a[1] - 3}" x2="${a[0] + 7}" y2="${a[1] + 3}" stroke="#8a5a00" stroke-width="2.5" stroke-linecap="round"/>`;
      else g += `<circle cx="${a[0]}" cy="${a[1]}" r="${o.child ? 4 : 6}" fill="${o.child ? "#d49a1f" : night ? "#c9d2e6" : "#3a3f4b"}" opacity="${o.occ && f >= o.occ[0] && f <= o.occ[1] ? 0.55 : 1}"/>`;
    }
    if (cond.fog) g += `<rect width="360" height="220" fill="url(#mrt-fog)"/>`;
    if (cond.glare) g += `<rect x="${cond.glare[0]}" y="0" width="${cond.glare[1] - cond.glare[0]}" height="220" fill="#fff6c8" opacity="0.75"/>`;
    const dets = CAMS[ci][f] || [], m = MODELS[model];
    for (const d of dets) {
      const isP = d.size >= m.personMin, s = 6 + d.size * 6;
      if (d.id[0] === "n") g += `<circle cx="${d.x}" cy="${d.y}" r="1.6" fill="#ffffff" stroke="#9aa3b5" stroke-width=".5"/>`;
      g += `<rect x="${d.x - s}" y="${d.y - s}" width="${2 * s}" height="${2 * s}" fill="none" stroke="${isP ? "#1f7a4d" : "#d49a1f"}" stroke-width="1" stroke-dasharray="${isP ? "" : "2 2"}"/>`;
    }
    const lv = RUNS[model][ci].trace[f];
    g += `<text x="6" y="14" font-size="11" fill="${ink}">frame ${f} · ${(f / FPS).toFixed(1)} s · ${esc(cond.label)}</text>`;
    g += `<text x="6" y="210" font-size="11" fill="${lv ? "#b3261e" : ink}">${esc(model)} sees: ${LEVELS[lv]}</text>`;
    return `<svg viewBox="0 0 360 220" width="100%" role="img" aria-label="Unloading station, frame ${f}"><defs><linearGradient id="mrt-fog" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0.1"/><stop offset="1" stop-color="#fff" stop-opacity="0.75"/></linearGradient></defs>${g}</svg>`;
  }
  function timeline(ci, f) {
    const c = CLIPS[ci], W = 360, H = 120, x = (fr) => 30 + (fr / (F - 1)) * (W - 40), names = Object.keys(RUNS), col = ["#2f5bea", "#b3261e"];
    let g = "";
    for (let k = 0; k <= 3; k++) { const y = 96 - k * 26; g += `<line x1="30" y1="${y}" x2="${W - 10}" y2="${y}" stroke="#e3e1da"/><text x="0" y="${y + 3}" font-size="9" fill="#5d6170">${LEVELS[k]}</text>`; }
    if (c.gold.r) {
      const y = 96 - c.gold.r * 26;
      g += `<rect x="${x(c.gold.onset)}" y="${y - 6}" width="${x(Math.min(F - 1, c.gold.onset + DEADLINE[c.gold.r])) - x(c.gold.onset)}" height="12" fill="#e3f4ea"/><line x1="${x(c.gold.onset)}" y1="10" x2="${x(c.gold.onset)}" y2="100" stroke="#1f7a4d" stroke-dasharray="3 2"/>`;
      g += `<text x="${x(c.gold.onset) + 3}" y="10" font-size="9" fill="#1f7a4d">critical moment (hand-marked)</text>`;
    }
    names.forEach((n, i) => {
      let lv = 0, d = `M${x(0)},96`;
      RUNS[n][ci].trace.forEach((t, fr) => { const nl = Math.max(lv, t); if (nl !== lv) { d += ` L${x(fr)},${96 - lv * 26} L${x(fr)},${96 - nl * 26}`; lv = nl; } });
      d += ` L${x(F - 1)},${96 - lv * 26}`;
      g += `<path d="${d}" fill="none" stroke="${col[i]}" stroke-width="1.8" transform="translate(0,${i * 2})"/><text x="${40 + i * 90}" y="116" font-size="9.5" fill="${col[i]}">${esc(n)}</text>`;
    });
    g += `<line x1="${x(f)}" y1="10" x2="${x(f)}" y2="100" stroke="#17181c" stroke-width=".8"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Response raised per frame">${g}</svg>`;
  }

  // ---------- UI ----------
  let tab = "Model v1", sel = 3, frame = 45, timer = null, custom = firstOf(RUNS["Model v2"]);
  const firstNow = () => (tab === "Paste my own" ? custom : firstOf(RUNS[tab]));
  const KP = { hit: "good", ok: "good", late: "warn", miss: "bad", fa: "bad" };
  function render() {
    $("mrt-tabs").innerHTML = Object.keys(RUNS).concat(["Paste my own"]).map((n) => `<button class="${n === tab ? "on" : ""}" data-t="${esc(n)}">${esc(n)}</button>`).join("");
    $("mrt-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { tab = b.getAttribute("data-t"); render(); }));
    $("mrt-paste").style.display = tab === "Paste my own" ? "" : "none";
    const s = score(firstNow());
    $("mrt-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Critical clips caught in time</div><div class="stat">${s.hit} / ${s.crit}</div><div class="small note">${s.late} late, ${s.miss} missed${s.over ? `, ${s.over} over-reacted` : ""}</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat">${s.fa} <small>clips</small></div><div class="small note">${s.faStops} slowed or stopped the lift; counts the ${s.harmless} harmless clips and alarms raised before the critical moment</div></div>
      <div class="card"><div class="label">Frames to react</div><div class="stat">${isNaN(s.meanFrames) ? "n/a" : s.meanFrames.toFixed(1)} <small>mean, on catches</small></div><div class="small note">${FPS} frames = 1 s; allowed: stop 8, slow 15, alert 30</div></div></div>
      ${tab !== "Paste my own" ? `<div class="small note" style="margin-top:8px">${esc(tab)}: ${esc(MODELS[tab].note)}.</div>` : ""}`;
    const all = Object.keys(RUNS).map((n) => score(firstOf(RUNS[n])));
    $("mrt-rows").innerHTML = CLIPS.map((c, i) => `<tr class="mrt-row${i === sel ? " mrt-sel" : ""}" data-i="${i}"><td class="mono">${c.id}</td><td>${esc(COND[c.cond].label)}</td><td>${esc(c.sit)}</td>
      <td>${c.gold.r ? `<b>${LEVELS[c.gold.r]}</b> from frame ${c.gold.onset}` : "none"}</td>
      ${(tab === "Paste my own" ? all.concat([s]) : all).map((x) => `<td><span class="pill ${KP[x.per[i].kind]}">${x.per[i].kind === "ok" ? "ok" : x.per[i].kind}</span> <span class="small">${esc(x.per[i].txt)}</span></td>`).join("")}</tr>`).join("");
    $("mrt-head").innerHTML = `<tr><th>Clip</th><th>Conditions</th><th>Situation planted</th><th>Hand mark</th>${Object.keys(RUNS).concat(tab === "Paste my own" ? ["Yours"] : []).map((n) => `<th>${esc(n)}</th>`).join("")}</tr>`;
    document.querySelectorAll(".mrt-row").forEach((tr) => (tr.onclick = () => { sel = +tr.getAttribute("data-i"); frame = CLIPS[sel].gold.onset || 30; render(); }));
    renderViewer();
  }
  function renderViewer() {
    const c = CLIPS[sel], model = tab === "Paste my own" ? "Model v2" : tab;
    $("mrt-f").value = frame;
    $("mrt-title").innerHTML = `<b class="mono">${c.id}</b> · ${esc(COND[c.cond].label)} · ${esc(c.sit)}`;
    $("mrt-scene").innerHTML = scene(sel, frame, model);
    $("mrt-time").innerHTML = timeline(sel, frame);
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("mrt-tabs")) return;
    $("mrt-f").max = F - 1;
    $("mrt-f").oninput = () => { frame = +$("mrt-f").value; renderViewer(); };
    $("mrt-play").onclick = () => {
      if (timer) { clearInterval(timer); timer = null; $("mrt-play").textContent = "Play"; return; }
      $("mrt-play").textContent = "Pause";
      timer = setInterval(() => { frame = (frame + 1) % F; renderViewer(); }, 1000 / FPS);
    };
    $("mrt-check").textContent = `Hand marks agree with the noise-free geometry check on ${markAgree} of ${CLIPS.length} clips.`;
    $("mrt-ta").value = JSON.stringify(custom, null, 1);
    $("mrt-go").onclick = () => {
      try {
        const o = JSON.parse($("mrt-ta").value);
        if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("bad");
        custom = o; $("mrt-msg").textContent = ""; render();
      } catch (e) { $("mrt-msg").innerHTML = '<span class="err">That is not valid JSON of the form {"C05": {"stop": 26}, "C01": {}}.</span>'; }
    };
    render();
  });
})();
