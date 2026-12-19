/* Anchor drag alarm test set (demo). Ten invented anchoring nights, 22:00 to 06:00, one GPS fix every 15 seconds,
   each with a situation planted on purpose (a wide swing when the wind turns with the tide, chain snatching in gusts,
   GPS jumps under cliffs, a slow drag in soft mud, crossed chains, an anchor that drags and re-sets, a squall
   break-out, calm nights that should stay silent). Every minute carries a label (holding, dragging or re-set) taken
   from the simulator's known anchor position. Detection versions see only the fixes and the crew's setup (drop
   point, depth, chain out, antenna position) and are scored on drags caught, time to alarm, false alarms per night,
   ringing after a re-set and re-sets flagged.
   Geometry: the chain is a real catenary (suspended length s = sqrt(D^2 + 2Da) with a = H/w, horizontal span
   (L - s) + a*asinh(s/a), or 2a*asinh(sqrt(L^2 - D^2)/(2a)) once the whole chain is lifted). Wind load is the plain
   drag formula 0.5*rho*CdA*V^2 with invented windage. Chain weights are approximate; any scope rule of thumb is a
   simplified placeholder, not seamanship advice. Vessels, anchorages, tracks and figures are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const median = (a) => { if (!a.length) return NaN; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const $ = (id) => document.getElementById(id);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const pad = (n) => String(n).padStart(2, "0");
  const clock = (m) => { const t = (22 * 60 + Math.round(m)) % 1440; return pad(Math.floor(t / 60)) + ":" + pad(t % 60); };

  // ---------------------------------------------------------------- constants (physical facts) and night length
  const KN = 0.514444, RHO_AIR = 1.225, G = 9.81, SUB = 1 - 1025 / 7850; // knot in m/s, air density, gravity, steel in sea water
  const MIN = 480, FPM = 4, DT = 15, SHACKLE = 27.5; // 8 h night, 4 fixes a minute, 15 s apart; one shackle = 15 fathoms

  // ---------------------------------------------------------------- chain geometry (elastic stretch ignored)
  const reach = (L, D) => (L > D ? Math.sqrt(L * L - D * D) : 0); // taut, straight chain: the most the bow can be from the anchor
  // H horizontal load (N), w submerged chain weight (N/m), L chain out (m), D height of bow roller above the seabed (m).
  function catenary(H, w, L, D) {
    if (L <= D) return { x: 0, s: L, ground: 0, lifted: true, a: 0, angle: 90, u1: 0 };
    if (H <= 1e-9) return { x: L - D, s: D, ground: L - D, lifted: false, a: 0, angle: 0, u1: 0 };
    const a = H / w, s = Math.sqrt(D * D + 2 * D * a);
    if (s < L) return { x: L - s + a * Math.asinh(s / a), s, ground: L - s, lifted: false, a, angle: 0, u1: 0 };
    const h = Math.asinh(Math.sqrt(L * L - D * D) / (2 * a)), X = 2 * a * h, u1 = Math.atanh(D / L) - h; // u1 > 0: chain pulls up on the anchor
    return { x: X, s: L, ground: 0, lifted: true, a, angle: (Math.atan(Math.sinh(u1)) * 180) / Math.PI, u1 };
  }
  const windLoad = (cdA, kn) => 0.5 * RHO_AIR * cdA * (kn * KN) ** 2;

  // ---------------------------------------------------------------- vessels and nights (all invented)
  const VES = {
    lumen: { name: "Lumenwake", type: "Sailing yacht", loa: 12.2, bowH: 1.2, antOff: 6.0, cdA: 6, chain: "10 mm", kg: 2.3 },
    orvessa: { name: "Orvessa Blue", type: "Motor superyacht", loa: 38, bowH: 3.0, antOff: 14, cdA: 60, chain: "16 mm", kg: 5.8 },
    tarn: { name: "Tarnfjell", type: "Sailing yacht", loa: 11.0, bowH: 1.1, antOff: 9.5, cdA: 5.5, chain: "10 mm", kg: 2.3 },
    pell: { name: "Pelloria", type: "Sailing catamaran", loa: 14.0, bowH: 1.4, antOff: 7.0, cdA: 14, chain: "12 mm", kg: 3.2 },
    kest: { name: "Kestrova", type: "Fishing vessel", loa: 24, bowH: 3.0, antOff: 9.0, cdA: 30, chain: "16 mm", kg: 5.8 },
    bris: { name: "Brisaline", type: "Sailing yacht", loa: 13.1, bowH: 1.3, antOff: 11.5, cdA: 6.5, chain: "10 mm", kg: 2.3 },
    vant: { name: "Vantelle", type: "Motor yacht", loa: 22, bowH: 2.5, antOff: 8.0, cdA: 22, chain: "13 mm", kg: 3.8 },
    quor: { name: "Quorrin Star", type: "Coaster (general cargo)", loa: 89, bowH: 8.0, antOff: 70, cdA: 280, chain: "54 mm", kg: 64 },
    tess: { name: "Tessaly Moor", type: "Coaster (general cargo)", loa: 82, bowH: 7.5, antOff: 64, cdA: 250, chain: "50 mm", kg: 55 },
    salt: { name: "Saltrill", type: "Sailing yacht", loa: 10.0, bowH: 1.0, antOff: 8.5, cdA: 5, chain: "8 mm", kg: 1.4 },
  };
  // wind: [minute, knots, direction the push comes FROM in degrees] keyframes, linear in between (wind and tide folded into one push).
  // gust: [mean minutes between gusts, extra knots, seconds]. sheer: [degrees of sheer in steady wind, extra degrees per gust knot, period min].
  // drags: [start minute, minutes (to the end if 0), metres per minute, re-sets after?]. cross: [start, end, pivot offset x, y, chain held by the crossing].
  // jumps: [minute, seconds (minutes for a drift), dx, dy, "step" (held) or "drift" (out and back)].
  const NIGHTS = [
    { id: "N01", place: "Calvessa Cove", v: "lumen", depth: 6, L: 35, trap: "Calm night", tag: "calm", seed: 101,
      what: "Light wind veering slowly through 50°. Nothing happens; the alarm should stay silent all night.",
      wind: [[0, 9, 200], [240, 7, 225], [480, 6, 250]], gust: [20, 4, 30], sheer: [9, 0.6, 5], drags: [], jumps: [], cross: null },
    { id: "N02", place: "Port Nirelle anchorage", v: "orvessa", depth: 14, L: 75, trap: "Wind turns with the tide", tag: "swing", seed: 202,
      what: "The push swings through nearly 200° between 00:30 and 02:10 as the tide turns under a dying breeze. The boat ends up on the far side of the anchor.",
      wind: [[0, 14, 40], [150, 12, 60], [200, 8, 130], [250, 11, 220], [480, 13, 235]], gust: [25, 4, 30], sheer: [6, 0.3, 6], drags: [], jumps: [], cross: null },
    { id: "N03", place: "Brannick Sound", v: "tarn", depth: 8, L: 32, trap: "Chain snatching in gusts", tag: "snatch", seed: 303,
      what: "18 kn with gusts up to about 40 kn all night. The boat sheers hard in each gust and the chain lifts clear of the seabed, then settles. The anchor holds.",
      wind: [[0, 18, 250], [480, 19, 265]], gust: [5, 16, 50], sheer: [6, 0.7, 3], drags: [], jumps: [], cross: null },
    { id: "N04", place: "Skerrow Bay, under the cliffs", v: "pell", depth: 5, L: 30, trap: "GPS jumps near land", tag: "gps", seed: 404,
      what: "Satellite signals bounce off the cliff face: seven short position jumps of 45 to 70 m, and one slow multipath drift that walks the fix about 35 m away and back over ten minutes. The boat never moves.",
      wind: [[0, 11, 300], [480, 10, 310]], gust: [18, 5, 30], sheer: [8, 0.5, 4], drags: [],
      jumps: [[38, 30, 42, -18, "step"], [96, 15, -55, 20, "step"], [151, 45, 30, 52, "step"], [207, 15, 68, 5, "step"], [262, 30, -36, -40, "step"], [318, 15, 20, 61, "step"], [371, 30, -48, 33, "step"], [415, 10, 8, -34, "drift"]], cross: null },
    { id: "N05", place: "Mudhaven Reach", v: "kest", depth: 10, L: 60, trap: "Slow drag in soft mud", tag: "slow", seed: 505,
      what: "From 01:30 the anchor ploughs through soft mud at about 0.6 m a minute and never re-sets. No single minute looks alarming.",
      wind: [[0, 16, 20], [480, 19, 30]], gust: [12, 6, 40], sheer: [4, 0.3, 6], drags: [[210, 0, 0.6, false]], jumps: [], cross: null },
    { id: "N06", place: "Fennick Pool", v: "bris", depth: 7, L: 40, trap: "Crossed chains", tag: "cross", seed: 606,
      what: "At 00:50 a neighbouring boat's chain slips across this one: in half a minute the boat jumps sideways and swings round the crossing point on a shorter length. At 03:20 the chains come free. This anchor never moves.",
      wind: [[0, 12, 150], [480, 13, 165]], gust: [15, 5, 30], sheer: [6, 0.3, 5], drags: [], jumps: [], cross: [170, 320, -14, 9, 12] },
    { id: "N07", place: "Ostrel Roads", v: "vant", depth: 9, L: 50, trap: "Drag, then the anchor re-sets", tag: "reset", seed: 707,
      what: "26 to 28 kn, gusting to about 39 kn. At 02:10 the anchor breaks out and drags about 60 m in seven and a half minutes, then bites again and holds for the rest of the night.",
      wind: [[0, 26, 230], [480, 28, 240]], gust: [8, 10, 45], sheer: [5, 0.25, 5], drags: [[250, 7.5, 8, true]], jumps: [], cross: null },
    { id: "N08", place: "Varrowen Roads", v: "quor", depth: 22, L: 6 * SHACKLE, trap: "Squall break-out", tag: "squall", seed: 808,
      what: "6 shackles out. A squall arrives at 02:40, 30 to 34 kn with gusts to about 40 kn; at 03:00 the anchor breaks out, drags about 75 m in 25 minutes, then re-sets.",
      wind: [[0, 12, 200], [278, 13, 205], [282, 34, 230], [360, 30, 235], [400, 18, 230], [480, 14, 225]], gust: [10, 8, 60], sheer: [2.5, 0.08, 12], drags: [[300, 25, 3, true]], jumps: [], cross: null },
    { id: "N09", place: "Halvane Roads", v: "tess", depth: 18, L: 5 * SHACKLE, trap: "Calm night, big ship", tag: "calm", seed: 909,
      what: "5 shackles out in light air and a weak tide; the push veers 30° overnight. The alarm should stay silent.",
      wind: [[0, 8, 90], [480, 7, 120]], gust: [30, 3, 40], sheer: [3, 0.1, 12], drags: [], jumps: [], cross: null },
    { id: "N10", place: "Pirran Cove", v: "salt", depth: 5, L: 25, trap: "Swing pulls the anchor out", tag: "reset", seed: 1010,
      what: "A front passes: the wind backs 160° between 23:20 and 00:00. Pulled from the new side, the anchor breaks out at 00:05, drags about 30 m in seven and a half minutes and re-sets.",
      wind: [[0, 15, 200], [80, 16, 195], [120, 22, 35], [480, 18, 25]], gust: [9, 8, 40], sheer: [6, 0.4, 4], drags: [[125, 7.5, 4, true]], jumps: [], cross: null },
  ];

  // ---------------------------------------------------------------- simulator (truth stays in here)
  function windAt(N, t) {
    const k = N.wind; let i = 0; while (i < k.length - 2 && t >= k[i + 1][0]) i++;
    const [t0, s0, d0] = k[i], [t1, s1, d1] = k[i + 1], f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1)));
    let dd = d1 - d0; if (dd > 180) dd -= 360; if (dd < -180) dd += 360;
    return { kn: s0 + (s1 - s0) * f, dir: d0 + dd * f };
  }
  function simulate(N) {
    const r = rng(N.seed), V = VES[N.v], D = N.depth + V.bowH, w = V.kg * G * SUB;
    const gusts = []; for (let t = N.gust[0] * r(); t < MIN; t += -Math.log(1 - r() + 1e-12) * N.gust[0]) gusts.push({ t, amp: N.gust[1] * (0.5 + r()), dur: N.gust[2] * (0.6 + 0.8 * r()) });
    const gustAt = (t) => { let g = 0; for (const q of gusts) { const s = (t - q.t) * 60; if (s < 0 || s > q.dur * 1.6) continue; g = Math.max(g, q.amp * (s < 8 ? s / 8 : Math.exp(-(s - 8) / (q.dur * 0.5)))); } return g; };
    const ph = 2 * Math.PI * r();
    const anchor = { x: 0, y: 0 }, fixes = [], truth = [], gold = Array(MIN).fill("h");
    const w0 = windAt(N, 0), th0 = ((w0.dir + 180) * Math.PI) / 180;
    const drop = { x: V.antOff * Math.sin(th0) + 1.5 * gauss(r), y: V.antOff * Math.cos(th0) + 1.5 * gauss(r) }; // antenna position when the anchor went down
    let d = catenary(windLoad(V.cdA, w0.kn), w, N.L, D).x, ex = 0, ey = 0, lift = 0;
    for (let i = 0; i < MIN * FPM; i++) {
      const t = i / FPM, m = Math.floor(t), wd = windAt(N, t), g = gustAt(t), kn = wd.kn + g;
      for (const [s0, dur, sp] of N.drags) { const end = dur ? s0 + dur : MIN; if (t >= s0 && t < end) { const th = ((wd.dir + 180) * Math.PI) / 180; anchor.x += sp * (DT / 60) * Math.sin(th); anchor.y += sp * (DT / 60) * Math.cos(th); } }
      let pivot = { x: anchor.x, y: anchor.y }, Le = N.L;
      if (N.cross) { const [cs, ce, ox, oy, cut] = N.cross, k = Math.max(0, Math.min(1, (t - cs) / 0.5, (ce - t) / 0.5)); pivot = { x: anchor.x + ox * k, y: anchor.y + oy * k }; Le = N.L - cut * k; }
      const c = catenary(windLoad(V.cdA, kn), w, Le, D); if (c.lifted && c.u1 > 0) lift++;
      d += (c.x - d) * (1 - Math.exp(-DT / 25));
      const sheer = (N.sheer[0] + N.sheer[1] * g) * Math.sin((2 * Math.PI * t) / N.sheer[2] + ph);
      const th = ((wd.dir + 180 + sheer) * Math.PI) / 180, R = d + V.antOff;
      ex = 0.9 * ex + 0.5 * gauss(r); ey = 0.9 * ey + 0.5 * gauss(r);
      let jx = 0, jy = 0;
      for (const [jm, sec, dx, dy, kind] of N.jumps) { const u = (t - jm) * 60; if (kind === "step" && u >= 0 && u < sec) { jx += dx; jy += dy; } if (kind === "drift" && u >= 0 && u < sec * 60) { const f = 1 - Math.abs(2 * u / (sec * 60) - 1); jx += dx * f; jy += dy * f; } }
      fixes.push({ x: +(pivot.x + R * Math.sin(th) + ex + 0.6 * gauss(r) + jx).toFixed(2), y: +(pivot.y + R * Math.cos(th) + ey + 0.6 * gauss(r) + jy).toFixed(2) });
      if (i % FPM === 0) truth.push({ x: anchor.x, y: anchor.y, d, kn });
    }
    const eps = [];
    for (const [s0, dur, sp, resets] of N.drags) { const s = Math.floor(s0), e = dur ? Math.ceil(s0 + dur) : MIN; for (let m = s; m < e; m++) gold[m] = "d"; if (resets) for (let m = e; m < MIN; m++) gold[m] = "r"; eps.push({ start: s, end: e, speed: sp, extent: sp * ((dur || MIN - s0)), resets }); }
    return { fixes, truth, gold: gold.join(""), eps, setup: { L: N.L, depth: N.depth, bowH: V.bowH, antOff: V.antOff, drop }, liftShare: lift / (MIN * FPM), w, D };
  }

  // ---------------------------------------------------------------- detection versions: they see fixes + setup only
  // v1: circle of radius "chain out" around the position where the alarm was armed (the first fix), plus a speed
  // rule (more than 8 m between fixes 30 s apart). One fix is enough to ring. No idea of a re-set.
  function detV1(fixes, S) {
    const c = fixes[0], out = [];
    for (let m = 0; m < MIN; m++) {
      let ring = false;
      for (let k = m * FPM; k < (m + 1) * FPM; k++) { if (dist(fixes[k], c) > S.L) ring = true; if (k >= 2 && dist(fixes[k], fixes[k - 2]) > 8) ring = true; }
      out.push(ring ? "d" : "h");
    }
    return { states: out.join(""), circles: [{ x: c.x, y: c.y, R: S.L, from: 0, label: "v1: chain out around the armed position" }] };
  }
  // v2: circle around the drop point sized from the geometry (taut reach + antenna offset + margin). Fixes that
  // imply more than 1.5 m/s are dropped; each minute is the median of what is left. Rings after `persist` minutes
  // outside AND the distance (3-minute mean) growing by at least `minSpeed` m/min over 10 minutes. Recognises a re-set when the
  // position stops moving and re-centres the circle by how far the boat moved.
  const V2 = { margin: 10, persist: 3, minSpeed: 1.5, gate: 1.5 };
  function detV2(fixes, S, P) {
    P = Object.assign({}, V2, P || {});
    const acc = []; let last = fixes[0], rej = 0;
    fixes.forEach((f, k) => { if (k === 0 || dist(f, last) <= P.gate * DT * (rej + 1) || rej >= 3) { acc.push(k); last = f; rej = 0; } else rej++; });
    const mp = []; let a = 0;
    for (let m = 0; m < MIN; m++) { const xs = [], ys = []; while (a < acc.length && acc[a] < (m + 1) * FPM) { if (acc[a] >= m * FPM) { xs.push(fixes[acc[a]].x); ys.push(fixes[acc[a]].y); } a++; } mp.push(xs.length ? { x: median(xs), y: median(ys) } : mp[m - 1] || fixes[0]); }
    const mean = (s, e) => { let x = 0, y = 0, n = 0; for (let m = Math.max(0, s); m < e; m++) { x += mp[m].x; y += mp[m].y; n++; } return n ? { x: x / n, y: y / n } : mp[Math.max(0, e - 1)]; };
    const R = reach(S.L, S.depth + S.bowH) + S.antOff + P.margin;
    let c = { x: S.drop.x, y: S.drop.y }, state = "h", base = "h", outRun = 0, inRun = 0, onset = -1, pre = null;
    const out = [], r = [], circles = [{ x: c.x, y: c.y, R, from: 0, label: "v2: reach + antenna + margin around the drop point" }];
    for (let m = 0; m < MIN; m++) {
      r[m] = dist(mp[m], c);
      if (r[m] > R) { outRun++; inRun = 0; } else { inRun++; outRun = 0; }
      const rm = (k) => (dist(mp[k], c) + dist(mp[k - 1], c) + dist(mp[k - 2], c)) / 3; // 3-minute mean distance
      const speed = m >= 12 ? (rm(m) - rm(m - 10)) / 10 : 0;
      if (state !== "d") {
        if (outRun >= P.persist && speed >= P.minSpeed) { state = "d"; onset = m; pre = mean(m - P.persist - 30, m - P.persist - 10); }
      } else if (inRun >= 3) state = base;
      else if (m - onset >= 15 && dist(mean(m - 15, m - 7), mean(m - 7, m + 1)) < 3) {
        const post = mean(m - 7, m + 1); c = { x: c.x + post.x - pre.x, y: c.y + post.y - pre.y }; state = base = "r";
        circles.push({ x: c.x, y: c.y, R, from: m, label: "v2: re-centred after the re-set" });
      }
      out.push(state);
    }
    return { states: out.join(""), circles, mp, r, R };
  }

  // ---------------------------------------------------------------- scoring against the per-minute labels
  const GRACE = 10;
  function scoreNight(sim, states) {
    const eps = sim.eps.map((e) => {
      let tta = null; for (let m = e.start; m < Math.min(MIN, e.end + GRACE); m++) if (states[m] === "d") { tta = m - e.start; break; }
      let flag = null; if (e.resets) for (let m = e.end; m < Math.min(MIN, e.end + 30); m++) if (states[m] === "r") { flag = m - e.end; break; }
      return { ...e, caught: tta !== null, tta, flag };
    });
    let fa = 0, faMin = [], ring = 0;
    for (let m = 0; m < MIN; m++) {
      if (states[m] === "d" && (m === 0 || states[m - 1] !== "d")) { const ok = sim.eps.some((e) => m >= e.start - 2 && m < e.end + GRACE); if (!ok) { fa++; faMin.push(m); } }
      if (states[m] === "d" && sim.gold[m] === "r" && sim.eps.some((e) => e.resets && m >= e.end + GRACE)) ring++;
    }
    const alarmMin = [...states].filter((c) => c === "d").length;
    return { eps, fa, faMin, ring, alarmMin, silent: !sim.eps.length ? fa === 0 : null };
  }
  function scoreAll(sims, statesFor) {
    const per = sims.map((s, i) => scoreNight(s, statesFor(i)));
    const eps = per.flatMap((p) => p.eps), caught = eps.filter((e) => e.caught), resets = eps.filter((e) => e.resets);
    const silentN = per.filter((p) => p.silent !== null);
    return { per, drags: eps.length, caught: caught.length, tta: median(caught.map((e) => e.tta)), ttaList: caught.map((e) => e.tta),
      fa: per.reduce((s, p) => s + p.fa, 0), faNight: per.reduce((s, p) => s + p.fa, 0) / per.length, silentOk: silentN.filter((p) => p.silent).length, silentN: silentN.length,
      ring: per.reduce((s, p) => s + p.ring, 0), resets: resets.length, flagged: resets.filter((e) => e.flag !== null).length };
  }

  // ---------------------------------------------------------------- page state
  const SIMS = NIGHTS.map(simulate);
  const RUNS = { v1: SIMS.map((s) => detV1(s.fixes, s.setup)), v2: SIMS.map((s) => detV2(s.fixes, s.setup)) };
  const st = { v: "v2", sel: 0, tune: { margin: 10, persist: 3, minSpeed: 0.3, gate: 1.5 }, pasted: null };
  const LABEL = { v1: "v1 · fixed circle", v2: "v2 · anchor-centred", tuned: "v2 tuned (your settings)", own: "Pasted output" };
  function runTuned() { RUNS.tuned = SIMS.map((s) => detV2(s.fixes, s.setup, st.tune)); }
  const versions = () => ["v1", "v2", "tuned"].concat(st.pasted ? ["own"] : []);
  const statesOf = (v, i) => (v === "own" ? st.pasted[NIGHTS[i].id] : RUNS[v][i].states);
  const COL = { h: "#cfd3dc", d: "#b3261e", r: "#c08a2c" };

  function cell(sim, sc) {
    if (!sim.eps.length) return sc.fa ? `<span class="pill bad">${sc.fa} false alarm${sc.fa > 1 ? "s" : ""}</span>` : '<span class="pill good">silent</span>';
    const parts = sc.eps.map((e) => (e.caught ? `<span class="pill ${e.tta <= 10 ? "good" : "warn"}">caught +${e.tta} min</span>` : '<span class="pill bad">missed</span>'));
    if (sc.fa) parts.push(`<span class="pill bad">${sc.fa} false</span>`);
    if (sc.ring) parts.push(`<span class="pill warn">rings ${sc.ring} min after re-set</span>`);
    if (sc.eps.some((e) => e.resets)) parts.push(sc.eps.some((e) => e.flag !== null) ? '<span class="pill info">re-set flagged</span>' : "");
    return parts.join(" ");
  }
  function goldText(sim) { return sim.eps.length ? sim.eps.map((e) => `dragging ${clock(e.start)} to ${e.end >= MIN ? "06:00" : clock(e.end)}, ${e.speed} m/min, ${Math.round(e.extent)} m${e.resets ? ", then re-set" : ", no re-set"}`).join("; ") : "holding all night"; }

  function render() {
    if (st.v === "tuned") runTuned(); if (!RUNS.tuned) runTuned();
    $("sot-tabs").innerHTML = versions().map((v) => `<button data-v="${v}" class="${st.v === v ? "on" : ""}">${esc(LABEL[v])}</button>`).join("");
    $("sot-tunebox").style.display = st.v === "tuned" ? "" : "none";
    const T = st.tune; $("sot-mv").textContent = T.margin; $("sot-pv").textContent = T.persist; $("sot-sv").textContent = T.minSpeed.toFixed(1);
    const sc = {}; versions().forEach((v) => (sc[v] = scoreAll(SIMS, (i) => statesOf(v, i))));
    const S = sc[st.v];
    $("sot-vnote").innerHTML = { v1: "Circle of radius equal to the chain out, centred where the alarm was armed; also rings when two fixes 30 s apart are more than 8 m apart. One fix is enough.", v2: "Circle centred on the drop point, sized from depth, chain and antenna position (taut reach + antenna offset + 10 m). Drops fixes implying more than 1.5 m/s, takes the median per minute, rings after 3 minutes outside if the distance is growing by 1.5 m/min or more, and re-centres after a re-set.", tuned: "The v2 logic with your margin, persistence and minimum drag speed. Starts with the speed floor lowered to 0.3 m/min.", own: "Your pasted per-minute states, scored the same way." }[st.v];
    const stat = (lab, val, sub) => `<div class="card"><div class="label">${lab}</div><div class="stat">${val}</div><div class="note">${sub}</div></div>`;
    $("sot-stats").innerHTML = stat("Drags caught", `${S.caught}/${S.drags}`, `median time to alarm ${isFinite(S.tta) ? S.tta + " min" : "n/a"} (${S.ttaList.join(", ") || "none"})`) +
      stat("False alarms per night", S.faNight.toFixed(1), `${S.fa} in ${NIGHTS.length} nights · ${S.silentOk}/${S.silentN} silent nights kept silent`) +
      stat("After a re-set", `${S.flagged}/${S.resets}`, `re-sets flagged within 30 min · ${S.ring} min of ringing after the anchor had re-set`);
    const B = sc.v1;
    if (st.v !== "v1") {
      const msg = [];
      SIMS.forEach((s, i) => { const a = B.per[i], b = S.per[i];
        a.eps.forEach((e, k) => { if (e.caught && !b.eps[k].caught) msg.push(`<span class="pill bad">regression</span> ${NIGHTS[i].id} ${esc(NIGHTS[i].trap)}: v1 caught the drag, this version misses it`); if (!e.caught && b.eps[k].caught) msg.push(`<span class="pill good">fixed</span> ${NIGHTS[i].id} ${esc(NIGHTS[i].trap)}: drag now caught`); });
        if (a.fa && !b.fa) msg.push(`<span class="pill good">fixed</span> ${NIGHTS[i].id} ${esc(NIGHTS[i].trap)}: ${a.fa} false alarm${a.fa > 1 ? "s" : ""} gone`);
        if (b.fa > a.fa) msg.push(`<span class="pill bad">new false alarms</span> ${NIGHTS[i].id} ${esc(NIGHTS[i].trap)}: ${b.fa} vs ${a.fa}`);
        if (a.fa && b.fa && b.fa <= a.fa) msg.push(`<span class="pill warn">still fails</span> ${NIGHTS[i].id} ${esc(NIGHTS[i].trap)}: ${b.fa} false alarm${b.fa > 1 ? "s" : ""} (v1: ${a.fa})`);
      });
      $("sot-reg").innerHTML = msg.length ? "Against v1: " + msg.join(" &nbsp; ") : "Same results as v1.";
    } else $("sot-reg").innerHTML = "v1 is the baseline the other versions are compared against.";
    const vs = versions();
    $("sot-table").innerHTML = `<thead><tr><th>Night</th><th>Vessel · scope</th><th>Planted situation</th><th>Per-minute labels</th>${vs.map((v) => `<th${v === st.v ? ' style="color:var(--ink)"' : ""}>${esc(LABEL[v].split(" · ")[0])}</th>`).join("")}</tr></thead><tbody>` +
      SIMS.map((s, i) => { const N = NIGHTS[i], V = VES[N.v]; return `<tr data-i="${i}" style="cursor:pointer${i === st.sel ? ";background:var(--accent-soft)" : ""}"><td class="mono">${N.id}</td><td class="small">${esc(V.name)}<br><span class="note">${esc(V.type)}, ${N.L} m in ${N.depth} m (${(N.L / (N.depth + V.bowH)).toFixed(1)}:1)</span></td><td class="small">${esc(N.trap)}</td><td class="small note">${esc(goldText(s))}</td>${vs.map((v) => `<td class="small">${cell(s, sc[v].per[i])}</td>`).join("")}</tr>`; }).join("") + "</tbody>";
    $("sot-night").innerHTML = NIGHTS.map((N, i) => `<option value="${i}"${i === st.sel ? " selected" : ""}>${N.id} · ${esc(N.place)} · ${esc(N.trap)}</option>`).join("");
    drawNight(sc);
  }

  function drawNight(sc) {
    const i = st.sel, N = NIGHTS[i], s = SIMS[i], V = VES[N.v], v2 = RUNS.v2[i], v1 = RUNS.v1[i], cur = st.v === "own" ? null : RUNS[st.v][i];
    // plan view, metres east/north of the true anchor
    const circ = v1.circles.concat(cur && st.v !== "v1" ? cur.circles : v2.circles);
    const pts = s.fixes.filter((_, k) => k % 2 === 0);
    let xs = pts.map((p) => p.x).concat(circ.flatMap((c) => [c.x - c.R, c.x + c.R])), ys = pts.map((p) => p.y).concat(circ.flatMap((c) => [c.y - c.R, c.y + c.R]));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), span = Math.max(x1 - x0, y1 - y0) * 1.06, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, W = 360;
    const X = (x) => W / 2 + ((x - cx) / span) * W, Y = (y) => W / 2 - ((y - cy) / span) * W, sR = (R) => (R / span) * W;
    let g = `<svg viewBox="0 0 ${W} ${W}" role="img" aria-label="Plan view of the synthetic GPS track for ${esc(N.id)}"><rect width="${W}" height="${W}" fill="#f4f7fb"/>`;
    circ.forEach((c, k) => (g += `<circle cx="${X(c.x).toFixed(1)}" cy="${Y(c.y).toFixed(1)}" r="${sR(c.R).toFixed(1)}" fill="none" stroke="${k === 0 ? "#8b93a7" : "#2f5bea"}" stroke-width="1.4" stroke-dasharray="${k === 0 ? "5 4" : k > 1 ? "2 3" : "none"}"/>`));
    pts.forEach((p, k) => (g += `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="1.1" fill="${COL[s.gold[Math.floor((2 * k) / FPM)]]}"/>`));
    const a0 = s.truth[0], a1 = s.truth[MIN - 1];
    g += `<path d="M${X(a0.x)},${Y(a0.y)}L${X(a1.x)},${Y(a1.y)}" stroke="#17181c" stroke-width="2"/><text x="${X(a0.x) - 5}" y="${Y(a0.y) + 5}" font-size="15">⚓</text>`;
    if (dist(a0, a1) > 1) g += `<circle cx="${X(a1.x)}" cy="${Y(a1.y)}" r="4" fill="#17181c"/>`;
    g += `<path d="M${X(s.setup.drop.x) - 5},${Y(s.setup.drop.y)}h10M${X(s.setup.drop.x)},${Y(s.setup.drop.y) - 5}v10" stroke="#2f5bea" stroke-width="2"/>`;
    const bar = [5, 10, 20, 50, 100].find((b) => sR(b) > 40) || 200;
    g += `<path d="M12,${W - 14}h${sR(bar)}" stroke="#17181c" stroke-width="2"/><text x="12" y="${W - 20}" font-size="11" fill="#5d6170">${bar} m</text><text x="${W - 14}" y="18" font-size="12" text-anchor="middle" fill="#5d6170">N↑</text></svg>`;
    $("sot-plan").innerHTML = `<div class="label">${esc(N.id)} plan view · GPS fixes coloured by label</div>${g}<div class="small note"><span style="color:#8b93a7">dashed</span>: v1 circle · <span style="color:#2f5bea">solid</span>: v2 circle (dotted after a re-centre) · <b>+</b> drop point · ⚓ true anchor${dist(a0, a1) > 1 ? " (line: where it dragged to)" : ""} · dots: <span style="color:${COL.h}">holding</span>, <span style="color:${COL.d}">dragging</span>, <span style="color:${COL.r}">re-set</span></div>`;
    // info
    const D = N.depth + V.bowH, c0 = catenary(windLoad(V.cdA, s.truth[0].kn), s.w, N.L, D), rch = reach(N.L, D);
    $("sot-info").innerHTML = `<div class="label">${esc(N.place)} · ${esc(N.trap)}</div><h3>${esc(V.name)} <span class="note" style="font-weight:400">${esc(V.type)}, ${V.loa} m</span></h3>
      <p class="small" style="margin:6px 0">${esc(N.what)}</p>
      <div class="tablewrap" style="margin:8px 0"><table><tbody>
      <tr><td class="small">Depth + bow roller height</td><td class="mono">${N.depth} + ${V.bowH} = ${D.toFixed(1)} m</td></tr>
      <tr><td class="small">Chain out (${esc(V.chain)}, about ${V.kg} kg/m)</td><td class="mono">${N.L.toFixed(1)} m · scope ${(N.L / D).toFixed(1)}:1</td></tr>
      <tr><td class="small">Taut reach, bow to anchor</td><td class="mono">${rch.toFixed(1)} m</td></tr>
      <tr><td class="small">Antenna aft of the bow roller</td><td class="mono">${V.antOff} m → swing radius ${(rch + V.antOff).toFixed(1)} m</td></tr>
      <tr><td class="small">Bow to anchor at 22:00 (${s.truth[0].kn.toFixed(0)} kn)</td><td class="mono">${c0.x.toFixed(1)} m, ${c0.ground.toFixed(1)} m of chain on the seabed</td></tr>
      <tr><td class="small">Share of fixes with the chain lifting the anchor</td><td class="mono">${(100 * s.liftShare).toFixed(1)}%</td></tr>
      </tbody></table></div>
      <div class="small"><b>Labels:</b> ${esc(goldText(s))}.</div>`;
    // timeline
    const T = 640, H = 150, L0 = 64, R0 = 22, mp = v2.mp, rr = mp.map((p) => dist(p, s.setup.drop)), top = Math.max(...rr, v2.R) * 1.08;
    const tx = (m) => L0 + (m / MIN) * (T - L0 - R0), ty = (v) => 22 + (1 - v / top) * (H - 42);
    let tl = `<svg viewBox="0 0 ${T} ${H + 18 * (versions().length + 1) + 8}" role="img" aria-label="Distance from the drop point over the night, with labels and each version's alarms">`;
    for (let k = 0; k <= 4; k++) { const v = (top * k) / 4; tl += `<line x1="${L0}" x2="${T - R0}" y1="${ty(v)}" y2="${ty(v)}" stroke="#ecebe5"/><text x="${L0 - 5}" y="${ty(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v.toFixed(0)}</text>`; }
    tl += `<line x1="${L0}" x2="${T - R0}" y1="${ty(v2.R)}" y2="${ty(v2.R)}" stroke="#2f5bea" stroke-dasharray="4 3"/><text x="${T - R0}" y="${ty(v2.R) - 3}" font-size="10" text-anchor="end" fill="#2f5bea">v2 radius ${v2.R.toFixed(0)} m</text>`;
    tl += `<path d="${rr.map((v, m) => `${m ? "L" : "M"}${tx(m).toFixed(1)},${ty(v).toFixed(1)}`).join("")}" fill="none" stroke="#17181c" stroke-width="1.3"/>`;
    for (let h = 0; h <= 8; h += 2) tl += `<text x="${tx(h * 60)}" y="${H - 6}" font-size="10" text-anchor="middle" fill="#5d6170">${clock(h * 60)}</text>`;
    tl += `<text x="4" y="12" font-size="10" fill="#5d6170">m from drop point</text>`;
    const rows = [["labels", s.gold]].concat(versions().map((v) => [LABEL[v].split(" · ")[0], statesOf(v, i)]));
    rows.forEach(([lab, str], k) => { const y = H + 18 * k; tl += `<text x="${L0 - 5}" y="${y + 11}" font-size="10" text-anchor="end" fill="#5d6170">${esc(lab.replace(" (your settings)", ""))}</text>`; let run = 0; for (let m = 1; m <= MIN; m++) if (m === MIN || str[m] !== str[run]) { if (str[run] !== "h") tl += `<rect x="${tx(run).toFixed(1)}" y="${y}" width="${Math.max(1, tx(m) - tx(run)).toFixed(1)}" height="13" fill="${COL[str[run]]}"/>`; run = m; } tl += `<rect x="${L0}" y="${y}" width="${T - L0 - R0}" height="13" fill="none" stroke="#e3e1da"/>`; });
    $("sot-time").innerHTML = `<div class="label">${esc(N.id)} over the night · v2's minute positions and each version's states (red: alarm, amber: re-set)</div>${tl}</svg>`;
  }

  // ---------------------------------------------------------------- scope and swing calculator
  function scope() {
    const D = +$("sot-cd").value + +$("sot-cb").value, L = +$("sot-cl").value, kg = +$("sot-ck").value, cdA = +$("sot-ca").value, kn = +$("sot-cw").value, off = +$("sot-co").value;
    ["cd", "cb", "cl", "ck", "ca", "cw", "co"].forEach((k) => ($("sot-" + k + "v").textContent = $("sot-" + k).value));
    const w = kg * G * SUB, H = windLoad(cdA, kn), c = catenary(H, w, L, D), rch = reach(L, D);
    const W = 420, Hh = 170, sc = Math.min((W - 40) / Math.max(rch, 1), (Hh - 30) / D), ox = 20, oy = Hh - 14;
    let path = "";
    if (L > D) {
      if (!c.lifted) { const xt = c.ground, n = 40; path = `M${ox},${oy}L${ox + xt * sc},${oy}`; for (let k = 1; k <= n; k++) { const xx = (c.a * Math.asinh(c.s / c.a) * k) / n; path += `L${(ox + (xt + xx) * sc).toFixed(1)},${(oy - c.a * (Math.cosh(xx / c.a) - 1) * sc).toFixed(1)}`; } }
      else { const n = 50; path = `M${ox},${oy}`; for (let k = 1; k <= n; k++) { const xx = (c.x * k) / n; path += `L${(ox + xx * sc).toFixed(1)},${(oy - c.a * (Math.cosh(xx / c.a + c.u1) - Math.cosh(c.u1)) * sc).toFixed(1)}`; } }
    }
    const bx = ox + c.x * sc, by = oy - D * sc;
    const svg = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Side view of the chain catenary"><rect width="${W}" height="${Hh}" fill="#f4f7fb"/><path d="M0,${oy}H${W}" stroke="#8a5a00" stroke-width="2"/><path d="M0,${by}H${W}" stroke="#2f5bea" stroke-dasharray="4 3"/><path d="${path}" fill="none" stroke="#17181c" stroke-width="2"/><path d="M${ox + rch * sc},${oy}V${by}" stroke="#b3261e" stroke-dasharray="2 3"/><text x="${ox - 6}" y="${oy + 12}" font-size="13">⚓</text><circle cx="${bx}" cy="${by}" r="4" fill="#2f5bea"/><text x="${bx + 6}" y="${by - 4}" font-size="10" fill="#2f5bea">bow roller</text><text x="${ox + rch * sc - 3}" y="${oy - 4}" font-size="10" text-anchor="end" fill="#b3261e">taut reach</text></svg>`;
    $("sot-cat").innerHTML = svg + `<div class="grid3" style="margin-top:10px">
      <div><div class="label">Wind load</div><span class="mono">${(H / 1000).toFixed(2)} kN</span></div>
      <div><div class="label">Scope</div><span class="mono">${(L / D).toFixed(1)}:1</span></div>
      <div><div class="label">Chain on seabed</div><span class="mono">${L > D ? c.ground.toFixed(1) : "0.0"} m</span></div>
      <div><div class="label">Bow to anchor now</div><span class="mono">${c.x.toFixed(1)} m</span></div>
      <div><div class="label">Taut reach</div><span class="mono">${rch.toFixed(1)} m</span></div>
      <div><div class="label">Swing circle at the antenna</div><span class="mono">${(rch + off).toFixed(1)} m radius</span></div></div>
      <p class="small" style="margin:8px 0 0">${L <= D ? '<span class="pill bad">chain shorter than the depth</span>' : c.lifted ? `<span class="pill ${c.angle > 0.5 ? "bad" : "warn"}">whole chain off the seabed</span> it leaves the anchor ${c.angle.toFixed(1)}° above horizontal, so the pull starts to lift the shank.` : '<span class="pill good">chain lying on the seabed</span> the pull at the anchor is horizontal.'} ${L / D < 5 ? '<span class="pill warn">under 5:1</span> (a common rule of thumb, used here only as a simplified placeholder)' : ""}</p>`;
  }
  function loadScope(i) {
    const N = NIGHTS[i], V = VES[N.v], set = (k, v) => { const e = $("sot-" + k); e.max = Math.max(+e.max, v); e.value = v; };
    set("cd", N.depth); set("cb", V.bowH); set("cl", +N.L.toFixed(1)); set("ck", V.kg); set("ca", V.cdA); set("cw", Math.round(windAt(N, 0).kn)); set("co", V.antOff); scope();
  }

  function init() {
    $("sot-tabs").onclick = (e) => { const t = e.target.closest("button"); if (t) { st.v = t.dataset.v; render(); } };
    $("sot-table").onclick = (e) => { const t = e.target.closest("tr[data-i]"); if (t) { st.sel = +t.dataset.i; loadScope(st.sel); render(); } };
    $("sot-night").onchange = (e) => { st.sel = +e.target.value; loadScope(st.sel); render(); };
    [["sot-m", "margin"], ["sot-p", "persist"], ["sot-s", "minSpeed"]].forEach(([id, k]) => ($(id).oninput = (e) => { st.tune[k] = +e.target.value; render(); }));
    ["cd", "cb", "cl", "ck", "ca", "cw", "co"].forEach((k) => ($("sot-" + k).oninput = scope));
    $("sot-json").value = JSON.stringify(Object.fromEntries(NIGHTS.map((N, i) => [N.id, RUNS.v2[i].states])), null, 1);
    $("sot-score").onclick = () => {
      try {
        const j = JSON.parse($("sot-json").value), out = {}, warn = [];
        NIGHTS.forEach((N) => { let s = j[N.id]; if (typeof s !== "string") { warn.push(`${N.id} missing, scored as all holding`); s = ""; } s = s.replace(/[^hdr]/g, ""); if (s.length !== MIN && j[N.id] !== undefined) warn.push(`${N.id} has ${s.length} states, expected ${MIN}`); out[N.id] = (s + "h".repeat(MIN)).slice(0, MIN); });
        st.pasted = out; st.v = "own"; $("sot-err").textContent = warn.join("; "); render();
      } catch (err) { $("sot-err").textContent = "That is not valid JSON: " + err.message; }
    };
    loadScope(st.sel); render();
  }
  window.addEventListener("DOMContentLoaded", init);
})();
