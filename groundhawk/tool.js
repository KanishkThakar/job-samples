/* As-built capture validation test set (demo). Fourteen synthetic open-trench captures on one invented worksite, each
   with position fixes, a 3D-scan summary per station (cable detections, trench edges, the surface the depth was measured
   from), the declared network elements and geotagged photos. Problems are planted on purpose; every capture carries a
   marked answer (valid, fix on site, or reject, with the reason) and a marked route. Validator builds run on the raw
   captures and are scored on problems caught before backfill, false alarms that stop the crew, and the position and depth
   error of what they would deliver. Trenches, cables, coordinates and limits are invented; all tolerances are simplified
   placeholders, not a utility-mapping standard. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

  // Simplified placeholder limits used by the scorer and the reference check. Not taken from any standard.
  const TOL = { pos: 0.30, depth: 0.10, step: 0.9, gap: 2.0, overlap: 0.7, near: 0.5, rough: 0.035, refAbove: 0.2, width: 2, lum: 40, sharp: 60 };
  const REASONS = { none: "No problem", duplicate: "Double-captured segment", fix_gap: "Gap in the fix", position_jump: "Position jump", depth_reference: "Wrong depth reference", merged_cables: "Merged parallel cables", photo_quality: "Dark or blurred photo" };
  const ACTION = { none: "Deliver", duplicate: "Reject the copy, keep the first capture", fix_gap: "Re-capture the stretch without a fix", position_jump: "Re-capture the stretch with a fresh fix", depth_reference: "Re-measure depth from the road surface", merged_cables: "Record each cable as its own element", photo_quality: "Retake the photo" };
  const CALLS = { valid: "Valid", fix: "Fix on site", reject: "Reject" };
  const ORDER = ["duplicate", "fix_gap", "position_jump", "depth_reference", "merged_cables", "photo_quality"];

  const FIBRE = { kind: "fibre duct, 40 mm", d: 0.04 }, POWER = { kind: "power duct, 110 mm", d: 0.11 }, LV = { kind: "low-voltage cable, 45 mm", d: 0.045 };
  const ph = (of, at, lum, sharp) => ({ of, at, lum, sharp });
  const STD_PH = (L) => [ph("trench overview", 2, 132, 260), ph("element at mid-trench", L / 2, 118, 210), ph("trench end", L - 2, 141, 240)];
  // Each capture: where it lies on the invented site grid (metres), the marked route, what the crew declared, and what was planted.
  const CAPS = [
    { id: "9101", where: "Footway along the invented ‘Tarnwick Way’, fibre duct", o: [100, 100], v: [[0, 0], [20, 0.3], [42, 0.2]], el: [FIBRE], call: "valid", reason: "none", plant: "Nothing planted. One fibre duct in a straight footway trench." },
    { id: "9102", where: "Verge beside the invented ‘Quillby Road’, shared trench", o: [100, 200], v: [[0, 0], [15, 0], [28, 4], [38, 10]], el: [POWER, FIBRE], el2: 0.35, call: "valid", reason: "none", plant: "Nothing planted. A power duct and a fibre duct 0.35 m apart, recorded as two elements." },
    { id: "9103", where: "Park path under tree cover, invented ‘Orrel Green’", o: [100, 300], v: [[0, 0], [45, 0]], el: [FIBRE], call: "fix", reason: "position_jump", plant: "For about 5 m under the trees the receiver holds a wrong fixed solution 1.1 m to the side. It still reports a fixed solution and a small accuracy estimate.", jump: [18, 23, 1.1] },
    { id: "9104", where: "Road edge, invented ‘Brannock Street’", o: [100, 400], v: [[0, 0], [40, 0]], el: [LV], call: "fix", reason: "depth_reference", plant: "The spoil heap sits on the right edge and depth was measured from the heap instead of the road surface, so every depth reads about 0.25 to 0.57 m too deep.", heap: true },
    { id: "9105", where: "Footway, invented ‘Velder Close’", o: [100, 500], v: [[0, 0], [12, 0], [36, -2]], el: [LV], call: "fix", reason: "merged_cables", plant: "Two low-voltage cables lie 0.10 m apart and were recorded as one element. The scan shows one blob about three cable diameters wide.", merged: 0.1 },
    { id: "9106", where: "Driveway crossing, invented ‘Hallow Mead’", o: [100, 600], v: [[0, 0], [30, 0]], el: [FIBRE], call: "fix", reason: "photo_quality", plant: "The photo of the element was taken in the shadow of a van and is too dark to read the duct marking.", photos: [ph("trench overview", 2, 128, 250), ph("element at mid-trench", 15, 21, 190), ph("trench end", 28, 137, 230)] },
    { id: "9107", where: "Cycle path, invented ‘Sennet Lane’", o: [100, 700], v: [[0, 0], [30, 0.5]], el: [FIBRE], call: "fix", reason: "photo_quality", plant: "The photo of the element was taken while walking and is motion-blurred: bright enough, too soft to read the cable type.", photos: [ph("trench overview", 2, 135, 245), ph("element at mid-trench", 15, 122, 34), ph("trench end", 28, 140, 255)] },
    { id: "9108", where: "Footway along ‘Tarnwick Way’ again, captured from the far end", o: [100, 100], v: [[0, 0], [20, 0.3], [42, 0.2]], rev: true, el: [FIBRE], call: "reject", reason: "duplicate", plant: "The same segment as 9101, captured a second time by a second crew walking from the other end." },
    { id: "9109", where: "Narrow alley, invented ‘Coltham Row’", o: [100, 800], v: [[0, 0], [44, 0]], el: [FIBRE], call: "fix", reason: "fix_gap", plant: "Between buildings the device lost its fix for about 7 m. Stations in that stretch have no position.", gap: [20, 27] },
    { id: "9110", where: "Footway at dusk, invented ‘Pellow Street’", o: [100, 900], v: [[0, 0], [33, 1]], el: [FIBRE], call: "valid", reason: "none", plant: "Nothing planted. Photos were taken at dusk: darker than usual but readable.", photos: [ph("trench overview", 2, 64, 210), ph("element at mid-trench", 16, 52, 180), ph("trench end", 31, 58, 200)] },
    { id: "9111", where: "Around a lamp post foundation, invented ‘Fenwold Avenue’", o: [100, 1000], v: [[0, 0], [20, 0], [20, -15]], el: [FIBRE], call: "valid", reason: "none", plant: "Unusual but correct: the trench turns 90 degrees around a foundation." },
    { id: "9112", where: "Road crossing, invented ‘Dremmet Road’", o: [100, 1100], v: [[0, 0], [36, 0]], el: [POWER], call: "valid", reason: "none", plant: "Unusual but correct: the duct drops to about 1.3 m under the carriageway between chainage 14 and 22 m.", dip: [14, 22, 1.3] },
    { id: "9113", where: "Reserve loop at a street cabinet, invented ‘Askel Yard’", o: [100, 1200], v: [[0, 0], [23, 0], [23, 0.45], [17, 0.45], [17, 0.9], [32, 0.9]], el: [FIBRE], call: "valid", reason: "none", plant: "Unusual but correct: a reserve loop beside a cabinet, so the route doubles back on itself within half a metre." },
    { id: "9114", where: "Sloping verge, invented ‘Hurlock Bank’", o: [100, 1300], v: [[0, 0], [38, 0]], el: [LV], call: "valid", reason: "none", plant: "Unusual but correct: the verge slopes across the trench, so one edge sits 0.30 m above the other along the whole route. Depth is measured from the mean of the two edges, which is right for a slope.", slope: 0.15 },
  ];

  // Geometry on polylines of [E, N].
  function poly(V, o) { const P = V.map(([x, y]) => [o[0] + x, o[1] + y]); const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return { P, L, len: L[L.length - 1] }; }
  function at(pl, s) {
    let i = 1; while (i < pl.P.length - 1 && pl.L[i] < s) i++;
    const a = pl.P[i - 1], b = pl.P[i], seg = pl.L[i] - pl.L[i - 1], u = Math.max(0, Math.min(1, (s - pl.L[i - 1]) / seg));
    const tx = (b[0] - a[0]) / seg, ty = (b[1] - a[1]) / seg;
    return { E: a[0] + u * (b[0] - a[0]), N: a[1] + u * (b[1] - a[1]), tx, ty };
  }
  function near(p, P) { // distance from point p to polyline P, and chainage of the nearest point
    let best = { d: Infinity, s: 0 }, acc = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
      const u = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
      const d = Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
      if (d < best.d) best = { d, s: acc + u * l };
      acc += l;
    }
    return best;
  }

  const surf = (s) => 14 + 0.012 * s + 0.02 * Math.sin(s / 5);
  const goldDepth = (C, s) => {
    let d = 0.7 + 0.03 * Math.sin(s / 7);
    if (C.dip) { const [a, b, deep] = C.dip, ramp = 2; const w = s < a - ramp || s > b + ramp ? 0 : s < a ? (s - a + ramp) / ramp : s > b ? (b + ramp - s) / ramp : 1; d += (deep - 0.7) * w; }
    return d;
  };

  // Generate one capture as the device would upload it, plus the truth the page keeps for charts and scoring.
  function gen(C) {
    const r = rng(Number(C.id) * 7919), pl = poly(C.v, C.o), st = [], truth = [];
    let s = 0, t = 0;
    while (s <= pl.len + 1e-9) {
      const ch = C.rev ? pl.len - s : s, p = at(pl, ch);
      let E = p.E + gauss(r) * 0.012, N = p.N + gauss(r) * 0.012, fix = "fixed", hAcc = +(0.015 + r() * 0.012).toFixed(3), sats = 16 + Math.floor(r() * 5);
      if (C.jump && ch >= C.jump[0] && ch <= C.jump[1]) { E += -p.ty * C.jump[2]; N += p.tx * C.jump[2]; hAcc = +(0.02 + r() * 0.01).toFixed(3); sats = 9 + Math.floor(r() * 3); }
      if (C.gap && ch >= C.gap[0] && ch <= C.gap[1]) { E = null; N = null; fix = "none"; hAcc = null; sats = 3 + Math.floor(r() * 2); }
      const S = surf(ch), gd = goldDepth(C, ch), top = S - gd;
      let eL = S + gauss(r) * 0.01, eR = S + gauss(r) * 0.01;
      if (C.slope) { eL += C.slope; eR -= C.slope; }
      if (C.heap) eR = S + 0.32 + 0.2 * Math.sin(ch * 0.9) ** 2 + gauss(r) * 0.04;
      const ref = C.heap ? eR : (eL + eR) / 2;
      const det = [];
      if (C.merged) det.push({ off: +(gauss(r) * 0.01).toFixed(3), z: +(top + gauss(r) * 0.008).toFixed(3), w: +(C.merged + C.el[0].d + gauss(r) * 0.006).toFixed(3) });
      else C.el.forEach((e, k) => det.push({ off: +((k ? C.el2 : 0) + gauss(r) * 0.01).toFixed(3), z: +(top - (k ? 0.05 : 0) + gauss(r) * 0.008).toFixed(3), w: +(e.d + gauss(r) * 0.005).toFixed(3) }));
      st.push({ t, E: E === null ? null : +E.toFixed(3), N: N === null ? null : +N.toFixed(3), fix, hAcc, sats, edgeL: +eL.toFixed(3), edgeR: +eR.toFixed(3), refZ: +ref.toFixed(3), det });
      truth.push({ ch, surf: S, gd });
      s += Math.max(0.3, Math.min(0.7, 0.5 + gauss(r) * 0.08)); t += 1;
    }
    const photos = (C.photos || STD_PH(pl.len)).map((p, i) => {
      const ch = C.rev ? pl.len - p.at : p.at, q = at(pl, ch);
      return { id: `P${i + 1}`, of: p.of, E: +q.E.toFixed(2), N: +q.N.toFixed(2), lum: p.lum, sharp: p.sharp };
    });
    const cap = { id: C.id, elements: C.el.map((e, k) => ({ id: `E${k + 1}`, kind: e.kind, d: e.d })), stations: st, photos };
    return { cap, truth, pl, gold: { call: C.call, reason: C.reason, route: pl.P } };
  }

  // Validators. Each reads one raw capture (plus the captures uploaded before it) and returns a call, a reason and the route it would deliver.
  function analyze(cap, earlier, opt) {
    const st = cap.stations, pos = st.filter((x) => x.E !== null), diag = {}, flags = {};
    const P = pos.map((x) => [x.E, x.N]);
    // Gap in the fix
    const noneShare = 1 - pos.length / st.length; diag.no_fix_share = +noneShare.toFixed(3);
    let maxHole = 0; for (let i = 1; i < P.length; i++) maxHole = Math.max(maxHole, Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    diag.largest_distance_between_fixes_m = +maxHole.toFixed(2);
    if (opt.gap === "share" && noneShare > 0.2) flags.fix_gap = true;
    if (opt.gap === "dist" && maxHole > TOL.gap) flags.fix_gap = true;
    // Position jump
    let maxStep = 0; for (let i = 1; i < st.length; i++) if (st[i].E !== null && st[i - 1].E !== null) maxStep = Math.max(maxStep, Math.hypot(st[i].E - st[i - 1].E, st[i].N - st[i - 1].N));
    diag.largest_step_between_stations_m = +maxStep.toFixed(2);
    diag.worst_hAcc_m = Math.max(...pos.map((x) => x.hAcc));
    if (opt.pos.includes("hacc") && pos.some((x) => x.fix !== "fixed" || x.hAcc > 0.1)) flags.position_jump = true;
    if (opt.pos.includes("step") && maxStep > TOL.step) flags.position_jump = true;
    if (opt.pos.includes("selfnear")) { // route comes back within 0.6 m of itself more than 5 m further along
      let back = false; const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      for (let i = 0; i < P.length && !back; i += 2) for (let j = i + 1; j < P.length; j++) if (cum[j] - cum[i] > 5 && Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]) < 0.6) { back = true; break; }
      diag.route_doubles_back = back; if (back) flags.position_jump = true;
    }
    // Depth reference
    const depth = st.map((x) => x.refZ - x.det[0].z);
    diag.depth_range_m = [+Math.min(...depth).toFixed(2), +Math.max(...depth).toFixed(2)];
    const diffLR = mean(st.map((x) => Math.abs(x.edgeL - x.edgeR)));
    const rough = (k) => sd(st.slice(1).map((x, i) => x[k] - st[i][k]));
    const hi = mean(st.map((x) => x.edgeL)) > mean(st.map((x) => x.edgeR)) ? "edgeL" : "edgeR", lo = hi === "edgeL" ? "edgeR" : "edgeL";
    const refAboveLow = mean(st.map((x) => x.refZ - x[lo]));
    diag.mean_edge_difference_m = +diffLR.toFixed(3); diag.high_edge_roughness_m = +rough(hi).toFixed(3); diag.reference_above_low_edge_m = +refAboveLow.toFixed(3);
    if (opt.depth === "range" && (Math.max(...depth) > 1.0 || Math.min(...depth) < 0.5)) flags.depth_reference = true;
    if (opt.depth === "edges" && diffLR > 0.25) flags.depth_reference = true;
    if (opt.depth === "heap" && refAboveLow > TOL.refAbove && rough(hi) > TOL.rough) flags.depth_reference = true;
    // Merged parallel cables
    const nDet = Math.round(mean(st.map((x) => x.det.length)));
    const ratio = Math.max(...cap.elements.map((e, k) => mean(st.map((x) => (x.det[k] ? x.det[k].w : 0))) / e.d));
    diag.detections_per_station = nDet; diag.widest_blob_vs_declared = +ratio.toFixed(2);
    if (opt.merge === "count" && nDet !== cap.elements.length) flags.merged_cables = true;
    if (opt.merge === "width" && (nDet !== cap.elements.length || ratio > TOL.width)) flags.merged_cables = true;
    // Photos
    const badPh = cap.photos.filter((p) => p.lum < opt.lum || p.sharp < opt.sharp);
    diag.photos_below_limits = badPh.map((p) => `${p.id} lum ${p.lum} sharp ${p.sharp}`);
    if (badPh.length) flags.photo_quality = true;
    // Double-captured segment
    let bestOv = 0, ovWith = null;
    for (const e of earlier) {
      const Q = e.stations.filter((x) => x.E !== null).map((x) => [x.E, x.N]);
      if (opt.dup === "ends") { const a = Q[0], b = Q[Q.length - 1]; if (Math.hypot(P[0][0] - a[0], P[0][1] - a[1]) < 1 && Math.hypot(P[P.length - 1][0] - b[0], P[P.length - 1][1] - b[1]) < 1) { bestOv = 1; ovWith = e.id; } }
      if (opt.dup === "overlap") { const f = P.filter((p) => near(p, Q).d < TOL.near).length / P.length; if (f > bestOv) { bestOv = f; ovWith = e.id; } }
    }
    diag.overlap_with_earlier = ovWith ? `${(bestOv * 100).toFixed(0)}% with ${ovWith}` : "none";
    if (bestOv > TOL.overlap) flags.duplicate = true;
    const reason = ORDER.find((k) => flags[k]) || "none";
    const route = st.filter((x, i) => x.E !== null && i % 2 === 0).map((x) => [x.E, x.N, +(x.refZ - x.det[0].z).toFixed(2)]);
    return { call: reason === "none" ? "valid" : reason === "duplicate" ? "reject" : "fix", reason, route, diag };
  }

  const BUILDS = {
    "Validator build A (synthetic)": { gap: "share", pos: ["hacc", "selfnear"], depth: "range", merge: "count", lum: 40, sharp: 0, dup: "ends",
      about: "Gap: more than 20% of stations without a fix. Position: trusts the receiver's fix status and accuracy estimate, and flags any route that comes back near itself. Depth: flags depths outside 0.5 to 1.0 m. Cables: one detection per declared element. Photos: brightness only. Duplicates: same start and end points as an earlier capture." },
    "Validator build B (synthetic)": { gap: "dist", pos: ["step"], depth: "edges", merge: "width", lum: 40, sharp: 30, dup: "overlap",
      about: "Fixes: gap as distance between fixes, position jump from the step between stations, depth reference from the two trench edges, blob width against the declared diameter, a blur check, and duplicates by route overlap in either direction. New: any capture whose two edges differ by more than 0.25 m on average is flagged as measured from the spoil heap, and the blur limit is set at 30." },
    "Reference check (this page)": { gap: "dist", pos: ["step"], depth: "heap", merge: "width", lum: TOL.lum, sharp: TOL.sharp, dup: "overlap",
      about: "The checks this page uses to show each marked answer can be read from the capture: distance between fixes, step between stations, a reference surface that sits above the lower edge where the higher edge is lumpy like a spoil heap, blob width, brightness 40 and sharpness 60, and route overlap with earlier captures." },
  };

  // Scorer: works on any build's JSON output, built in or pasted.
  function scoreCap(D, out) {
    const g = D.gold, res = { reasons: [], posErr: null, posMax: null, depErr: null, depMax: null, delivered: false };
    if (!out || typeof out !== "object") { res.call = "missing"; res.reason = "missing"; res.callOk = false; res.reasonOk = false; res.ok = false; res.reasons.push("no output for this capture"); return res; }
    res.call = String(out.call || "valid"); res.reason = String(out.reason || "none");
    res.callOk = res.call === g.call; res.reasonOk = res.reason === g.reason;
    if (!res.callOk) res.reasons.push(`call ‘${CALLS[res.call] || res.call}’, marked ‘${CALLS[g.call]}’`);
    else if (!res.reasonOk) res.reasons.push(`reason ‘${REASONS[res.reason] || res.reason}’, marked ‘${REASONS[g.reason]}’`);
    if (res.call === "valid") {
      res.delivered = true;
      const pts = Array.isArray(out.route) ? out.route.filter((p) => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1])) : [];
      if (!pts.length) { res.reasons.push("valid but no route delivered"); res.posOk = false; }
      else {
        const e = pts.map((p) => near(p, g.route)), de = pts.filter((p) => isFinite(p[2])).map((p, i) => Math.abs(p[2] - goldDepth(CAPS[D.idx], near(p, g.route).s)));
        res.posErr = mean(e.map((x) => x.d)); res.posMax = Math.max(...e.map((x) => x.d));
        res.depErr = de.length ? mean(de) : null; res.depMax = de.length ? Math.max(...de) : null;
        let hole = 0; for (let i = 1; i < pts.length; i++) hole = Math.max(hole, Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        res.hole = hole;
        res.posOk = res.posMax <= TOL.pos && (res.depMax === null || res.depMax <= TOL.depth) && hole <= TOL.gap;
        if (hole > TOL.gap) res.reasons.push(`delivered route has a ${hole.toFixed(1)} m hole with no points`);
        if (res.posMax > TOL.pos) res.reasons.push(`delivered route up to ${res.posMax.toFixed(2)} m off the marked route`);
        if (res.depMax !== null && res.depMax > TOL.depth) res.reasons.push(`delivered depth up to ${res.depMax.toFixed(2)} m off`);
      }
    }
    res.ok = res.callOk && res.reasonOk && res.posOk !== false;
    return res;
  }
  function score(outs) {
    const rows = CAPS.map((C, i) => ({ C, g: DATA[i].gold, s: scoreCap(DATA[i], outs[C.id]) }));
    const bad = rows.filter((r) => r.g.call !== "valid"), good = rows.filter((r) => r.g.call === "valid"), del = rows.filter((r) => r.s.delivered && r.s.posErr !== null);
    const dd = del.filter((r) => r.s.depErr !== null);
    return {
      rows, bad: bad.length, good: good.length,
      caught: bad.filter((r) => r.s.call === "fix" || r.s.call === "reject").length,
      caughtRight: bad.filter((r) => r.s.callOk && r.s.reasonOk).length,
      missed: bad.filter((r) => r.s.call === "valid"),
      falseAlarms: good.filter((r) => r.s.call === "fix" || r.s.call === "reject").length,
      missing: rows.filter((r) => r.s.call === "missing").length,
      pass: rows.filter((r) => r.s.ok).length,
      delivered: del.length, posMean: mean(del.map((r) => r.s.posErr)), posMax: del.length ? Math.max(...del.map((r) => r.s.posMax)) : 0,
      posOver: del.filter((r) => r.s.posMax > TOL.pos).length,
      depMean: mean(dd.map((r) => r.s.depErr)), depMax: dd.length ? Math.max(...dd.map((r) => r.s.depMax)) : 0,
    };
  }

  let DATA = null, RELEASES = {}, BASE = null;
  const st = { rel: null, cap: 0, chart: "plan" };
  const $ = (id) => document.getElementById(id);

  function ticks(lo, hi) { const raw = (hi - lo) / 5, m = Math.pow(10, Math.floor(Math.log10(raw))), stp = [1, 2, 5, 10].map((k) => k * m).find((k) => raw <= k); const out = []; for (let t = Math.ceil(lo / stp) * stp; t <= hi + 1e-9; t += stp) out.push(+t.toFixed(6)); return out; }
  function svgChart(series, o) {
    const W = 600, H = o.H || 320, L = 62, Rr = 14, Tt = 14, B = 44;
    const all = series.flatMap((s) => s.pts).filter((p) => isFinite(p[0]) && isFinite(p[1]));
    let x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1]));
    if (x1 === x0) x1 = x0 + 1; if (y1 === y0) y1 = y0 + 1;
    if (o.equal) { // same metres per pixel on both axes, with at least a few metres of height
      const kx = (W - L - Rr) / (x1 - x0), ky = (H - Tt - B) / (y1 - y0);
      if (ky > kx) { const c = (y0 + y1) / 2, half = (H - Tt - B) / kx / 2; y0 = c - half; y1 = c + half; } else { const c = (x0 + x1) / 2, half = (W - L - Rr) / ky / 2; x0 = c - half; x1 = c + half; }
    } else { const py = (y1 - y0) * 0.08; y0 -= py; y1 += py; }
    const X = (v) => L + (v - x0) / (x1 - x0) * (W - L - Rr), Y = (v) => (o.flipY ? Tt + (v - y0) / (y1 - y0) * (H - Tt - B) : Tt + (1 - (v - y0) / (y1 - y0)) * (H - Tt - B));
    let g = "";
    for (const t of ticks(y0, y1)) g += `<line x1="${L}" x2="${W - Rr}" y1="${Y(t)}" y2="${Y(t)}" stroke="#ecebe5"/><text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end" font-size="11" fill="#5d6170">${t}</text>`;
    for (const t of ticks(x0, x1)) g += `<line x1="${X(t)}" x2="${X(t)}" y1="${Tt}" y2="${H - B}" stroke="#f3f2ee"/><text x="${X(t)}" y="${H - B + 16}" text-anchor="middle" font-size="11" fill="#5d6170">${t}</text>`;
    g += `<text x="${(L + W - Rr) / 2}" y="${H - 8}" text-anchor="middle" font-size="12" fill="#17181c">${esc(o.xl)}</text><text x="14" y="${(Tt + H - B) / 2}" text-anchor="middle" font-size="12" fill="#17181c" transform="rotate(-90 14 ${(Tt + H - B) / 2})">${esc(o.yl)}</text>`;
    for (const s of series) {
      const segs = [[]]; for (const p of s.pts) { if (isFinite(p[0]) && isFinite(p[1])) segs[segs.length - 1].push(p); else if (segs[segs.length - 1].length) segs.push([]); }
      if (s.line !== false) for (const seg of segs) if (seg.length > 1) g += `<polyline fill="none" stroke="${s.color}" stroke-width="${s.w || 1.8}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ""} points="${seg.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(" ")}"/>`;
      if (s.dots) for (const p of s.pts) if (isFinite(p[0]) && isFinite(p[1])) g += `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="${s.r || 2.6}" fill="${p[2] || s.color}"/>`;
      if (s.marks) for (const m of s.marks) g += `<rect x="${(X(m[0]) - 5).toFixed(1)}" y="${(Y(m[1]) - 5).toFixed(1)}" width="10" height="10" fill="${s.color}" stroke="#17181c" stroke-width="0.8"/><text x="${(X(m[0]) + 8).toFixed(1)}" y="${(Y(m[1]) - 7).toFixed(1)}" font-size="11" fill="#17181c">${esc(m[2])}</text>`;
    }
    const leg = series.filter((s) => s.label).map((s) => `<span class="small" style="margin-right:14px"><span style="display:inline-block;width:14px;height:3px;background:${s.color};vertical-align:middle;margin-right:5px"></span>${esc(s.label)}</span>`).join("");
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.yl)} against ${esc(o.xl)}">${g}</svg><div>${leg}</div>`;
  }

  function renderChart() {
    const D = DATA[st.cap], cap = D.cap, out = RELEASES[st.rel][cap.id];
    let html = "";
    if (st.chart === "plan") {
      const e0 = Math.min(...D.pl.P.map((p) => p[0])), n0 = Math.min(...D.pl.P.map((p) => p[1]));
      const fixes = cap.stations.filter((x) => x.E !== null).map((x) => [x.E - e0, x.N - n0, x.sats < 12 ? "#b3261e" : "#2f5bea"]);
      const ser = [{ pts: D.pl.P.map((p) => [p[0] - e0, p[1] - n0]), color: "#9a9ca5", w: 5, label: "Marked route" }, { pts: fixes, color: "#2f5bea", line: false, dots: true, label: "Fixes (red: fewer than 12 satellites)" }];
      const lost = cap.stations.map((x, i) => (x.E === null ? i : -1)).filter((i) => i >= 0);
      if (lost.length) { const a = at(D.pl, D.truth[lost[0]].ch), b = at(D.pl, D.truth[lost[lost.length - 1]].ch); ser.push({ pts: [], color: "#8a5a00", label: "No fix", marks: [[a.E - e0, a.N - n0, `no fix from here (${lost.length} stations)`], [b.E - e0, b.N - n0, ""]] }); }
      ser.push({ pts: [], color: "#fdf1d8", label: "Photos", marks: cap.photos.map((p) => [p.E - e0, p.N - n0, p.id]) });
      if (out && out.call === "valid" && Array.isArray(out.route)) ser.push({ pts: out.route.map((p) => [p[0] - e0, p[1] - n0]), color: "#1f7a4d", w: 1.4, dash: "4 3", label: "Route this build delivers" });
      html = svgChart(ser, { xl: `East (m) from E ${e0} on the invented site grid`, yl: `North (m) from N ${n0}`, equal: true, H: 340 });
    } else if (st.chart === "depth") {
      const ser = [{ pts: D.truth.map((x) => [x.ch, x.gd]).sort((a, b) => a[0] - b[0]), color: "#9a9ca5", w: 4, label: "Marked depth" },
        { pts: cap.stations.map((x, i) => [D.truth[i].ch, x.refZ - x.det[0].z]).sort((a, b) => a[0] - b[0]), color: "#2f5bea", w: 1.5, label: "Depth as captured (reference surface minus cable top)" }];
      html = svgChart(ser, { xl: "Chainage along the marked route (m)", yl: "Depth to cable top (m), deeper is lower", flipY: true });
    } else if (st.chart === "edges") {
      const srt = (k) => cap.stations.map((x, i) => [D.truth[i].ch, typeof k === "function" ? k(x) : x[k]]).sort((a, b) => a[0] - b[0]);
      html = svgChart([{ pts: srt("edgeL"), color: "#1f7a4d", w: 1.4, label: "Left trench edge" }, { pts: srt("edgeR"), color: "#8a5a00", w: 1.4, label: "Right trench edge" },
        { pts: srt("refZ"), color: "#2f5bea", w: 2, dash: "5 3", label: "Surface the depth was measured from" }, { pts: srt((x) => x.det[0].z), color: "#b3261e", w: 1.6, label: "Cable top (first element)" }],
        { xl: "Chainage along the marked route (m)", yl: "Height on the invented site datum (m)" });
    } else {
      html = `<div class="label">Geotagged photos, drawn as their mean brightness</div><div class="row" style="gap:12px">` + cap.photos.map((p) => {
        const bad = p.lum < TOL.lum || p.sharp < TOL.sharp, g = Math.round(p.lum), blur = p.sharp < TOL.sharp ? "filter:blur(1.5px);" : "";
        return `<div style="width:170px"><div style="height:110px;border-radius:8px;border:1px solid #e3e1da;background:rgb(${g},${g},${Math.min(255, g + 8)});display:flex;align-items:center;justify-content:center"><span class="mono" style="${blur}color:${g > 110 ? "#17181c" : "#f7f6f2"};font-size:12px">${esc(p.id)} · ${esc(p.of)}</span></div>
          <div class="small">brightness ${p.lum} · sharpness ${p.sharp} ${bad ? '<span class="pill bad">below placeholder limit</span>' : '<span class="pill good">ok</span>'}</div></div>`;
      }).join("") + `</div><p class="small note">Brightness is the mean pixel value (0 to 255) and sharpness a variance-of-Laplacian style score, both invented numbers. Placeholder limits: brightness ${TOL.lum}, sharpness ${TOL.sharp}.</p>`;
    }
    $("ghk-chart").innerHTML = html;
  }

  function renderInfo() {
    const C = CAPS[st.cap], D = DATA[st.cap], out = RELEASES[st.rel][C.id], s = scoreCap(D, out);
    let h = `<div class="label">Capture ${esc(C.id)}</div><div class="small" style="margin-bottom:6px">${esc(C.where)} · ${D.cap.stations.length} stations · ${esc(D.cap.elements.map((e) => e.kind).join(" + "))}</div>
      <div class="small note" style="margin-bottom:8px">Planted: ${esc(C.plant)}</div>
      <div class="small"><b>Marked:</b> ${esc(CALLS[D.gold.call])}${D.gold.reason !== "none" ? ` · ${esc(REASONS[D.gold.reason])} · ${esc(ACTION[D.gold.reason])}` : ""}</div>`;
    if (out) h += `<div class="small"><b>${esc(st.rel)}:</b> ${esc(CALLS[out.call] || out.call)}${out.reason && out.reason !== "none" ? ` · ${esc(REASONS[out.reason] || out.reason)}` : ""}${s.posErr !== null ? ` · route error mean ${(s.posErr * 100).toFixed(1)} cm, max ${s.posMax.toFixed(2)} m` : ""}${s.depErr !== null ? ` · depth error max ${s.depMax.toFixed(2)} m` : ""}</div>`;
    h += `<div style="margin:8px 0">${s.ok ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'} ${s.reasons.map((x) => `<span class="small">${esc(x)}</span>`).join("; ")}</div>`;
    if (out && out.diag) h += `<div class="label" style="margin-top:10px">What this build measured</div><pre style="margin:0;font-size:12px">${esc(JSON.stringify(out.diag, null, 1))}</pre>`;
    if (BUILDS[st.rel]) h += `<div class="small note" style="margin-top:8px">${esc(BUILDS[st.rel].about)}</div>`;
    $("ghk-info").innerHTML = h;
  }

  function render() {
    $("ghk-tabs").innerHTML = Object.keys(RELEASES).map((k) => `<button class="${k === st.rel ? "on" : ""}" data-rel="${esc(k)}">${esc(k)}</button>`).join("");
    const S = score(RELEASES[st.rel]);
    const stat = (v, l, n) => `<div class="card"><div class="stat">${v}</div><div class="small">${l}</div>${n ? `<div class="small note">${n}</div>` : ""}</div>`;
    $("ghk-stats").innerHTML = [
      stat(`${S.caught}<small> / ${S.bad}</small>`, "problems caught before backfill", `${S.caughtRight} with the right call and reason`),
      stat(`${S.falseAlarms}<small> / ${S.good}</small>`, "false alarms that stop the crew", "on clean and unusual but correct captures"),
      stat(`${S.missed.length}`, "problems that would go into the records", (S.missed.length ? `captures ${S.missed.map((r) => r.C.id).join(", ")}` : "none") + (S.missing ? ` · ${S.missing} capture${S.missing === 1 ? "" : "s"} missing from this output` : "")),
      stat(`${(S.posMean * 100).toFixed(1)}<small> cm</small>`, "mean position error of delivered routes", `worst point ${S.posMax.toFixed(2)} m · ${S.posOver} of ${S.delivered} delivered captures over ${TOL.pos} m (placeholder)`),
      stat(`${(S.depMean * 100).toFixed(1)}<small> cm</small>`, "mean depth error of delivered routes", `worst point ${S.depMax.toFixed(2)} m · placeholder limit ${TOL.depth} m`),
      stat(`${S.pass}<small> / ${CAPS.length}</small>`, "captures fully right", "call, reason, and route within limits"),
    ].join("");
    const base = score(RELEASES[BASE]);
    const lost = (i) => st.rel !== BASE && base.rows[i].s.ok && !S.rows[i].s.ok;
    $("ghk-table").innerHTML = `<thead><tr><th>Capture</th><th>Marked</th><th>${esc(st.rel)}</th><th>Route error</th><th>Result</th></tr></thead><tbody>` +
      S.rows.map((r, i) => {
        const o = RELEASES[st.rel][r.C.id] || {};
        return `<tr data-i="${i}" style="cursor:pointer${i === st.cap ? ";background:#e8eefe" : ""}"><td class="mono">${r.C.id}</td><td class="small">${esc(CALLS[r.g.call])}${r.g.reason !== "none" ? ` · ${esc(REASONS[r.g.reason])}` : ""}</td>
          <td class="small">${esc(CALLS[o.call] || o.call || "missing")}${o.reason && o.reason !== "none" ? ` · ${esc(REASONS[o.reason] || o.reason)}` : ""}</td>
          <td class="small">${r.s.posErr === null ? '<span class="note">not delivered</span>' : `max ${r.s.posMax.toFixed(2)} m ${r.s.posMax > TOL.pos ? '<span class="pill bad">off</span>' : ""}`}</td>
          <td>${r.s.ok ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'}${lost(i) ? ' <span class="pill warn">regression</span>' : ""}</td></tr>`;
      }).join("") + "</tbody>";
    const regs = S.rows.filter((r, i) => lost(i)), fixed = S.rows.filter((r, i) => st.rel !== BASE && !base.rows[i].s.ok && r.s.ok);
    $("ghk-reg").innerHTML = st.rel === BASE ? `<span class="note">${esc(BASE)} is the baseline for regressions.</span>` :
      `Against ${esc(BASE)}: <b>${fixed.length}</b> capture${fixed.length === 1 ? "" : "s"} fixed${fixed.length ? ` (${fixed.map((r) => r.C.id).join(", ")})` : ""}, <b>${regs.length}</b> that used to pass and now fail${regs.length ? ` (${regs.map((r) => `${r.C.id}: ${r.s.reasons.join(", ")}`).join(" · ")})` : ""}.${S.missing ? ` ${S.missing} capture${S.missing === 1 ? " is" : "s are"} missing from this output and count as failed.` : ""}`;
    $("ghk-cap").value = String(st.cap);
    $("ghk-ctabs").innerHTML = [["plan", "Plan view"], ["depth", "Depth profile"], ["edges", "Trench edges and reference"], ["photos", "Photos"]].map(([k, l]) => `<button class="${k === st.chart ? "on" : ""}" data-c="${k}">${l}</button>`).join("");
    renderChart(); renderInfo();
  }

  function scorePasted() {
    $("ghk-err").textContent = "";
    let j; try { j = JSON.parse($("ghk-json").value); } catch (e) { $("ghk-err").textContent = "Not valid JSON: " + e.message; return; }
    if (!j || typeof j !== "object" || Array.isArray(j)) { $("ghk-err").textContent = "Expected an object keyed by capture id, e.g. {\"9101\": {...}}."; return; }
    if (!CAPS.some((C) => j[C.id])) { $("ghk-err").textContent = "No known capture ids found (9101 to 9114)."; return; }
    RELEASES["My build"] = j; st.rel = "My build"; render();
  }
  function showCap() {
    const D = DATA[st.cap], c = D.cap, slim = { id: c.id, elements: c.elements, stations: c.stations.slice(0, 3).concat([`… ${c.stations.length - 3} more stations`]), photos: c.photos };
    $("ghk-raw").textContent = JSON.stringify(slim, null, 1);
  }

  function init() {
    DATA = CAPS.map((C, i) => Object.assign(gen(C), { idx: i }));
    for (const [name, opt] of Object.entries(BUILDS)) { RELEASES[name] = {}; CAPS.forEach((C, i) => (RELEASES[name][C.id] = analyze(DATA[i].cap, DATA.slice(0, i).map((d) => d.cap), opt))); }
    BASE = Object.keys(BUILDS)[0]; st.rel = BASE;
    $("ghk-cap").innerHTML = CAPS.map((C, i) => `<option value="${i}">${C.id} · ${esc(C.where)}</option>`).join("");
    const strip = (o) => { const c = {}; for (const [k, v] of Object.entries(o)) c[k] = { call: v.call, reason: v.reason, route: v.route }; return c; };
    $("ghk-json").value = JSON.stringify(strip(RELEASES[BASE]));
    $("ghk-tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { st.rel = b.dataset.rel; render(); } };
    $("ghk-ctabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { st.chart = b.dataset.c; render(); } };
    $("ghk-table").onclick = (e) => { const tr = e.target.closest("tr[data-i]"); if (tr) { st.cap = +tr.dataset.i; render(); showCap(); } };
    $("ghk-cap").onchange = () => { st.cap = +$("ghk-cap").value; render(); showCap(); };
    $("ghk-score").onclick = scorePasted;
    render(); showCap();
  }
  window.addEventListener("DOMContentLoaded", init);
})();
