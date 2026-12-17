/* Geospatial answer test set (demo). Plain-language questions over a synthetic test area laid out like Swiss public
   layers (buildings, river network, flood and debris-flow hazard zones, land-use parcels) in LV95 metres. A reference
   GIS script computes every answer; two synthetic agent builds answer the same questions through their own code
   paths, with the projection, unit, overlap and layer slips that real pipelines make. All features are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- Synthetic layers (LV95 / EPSG:2056, metres) ----------
  const E0 = 2683000, N0 = 1247000, W = 2400, H = 2000;
  const R = rng(4127);
  const riverY = (x) => N0 + 930 + 170 * Math.sin((x - E0) / W * Math.PI * 1.6) + 45 * Math.sin((x - E0) / 260);
  const MAIN = []; for (let x = E0; x <= E0 + W; x += 100) MAIN.push([x, riverY(x)]);
  const TRIB = []; for (let y = N0 + H; y >= riverY(E0 + 1500) - 1; y -= 100) TRIB.push([E0 + 1500 + 55 * Math.sin((y - N0) / 230), Math.max(y, riverY(E0 + 1500))]);
  const band = (w) => MAIN.map(([x, y]) => [x, y + w]).concat(MAIN.slice().reverse().map(([x, y]) => [x, y - w]));
  const HAZ = { high: band(60), medium: band(150), low: band(260) };            // nested polygons; the highest level wins where they overlap
  const DEBRIS = [[E0 + 1290, N0 + 1880], [E0 + 1700, N0 + 1880], [E0 + 1760, N0 + 1480], [E0 + 1640, N0 + 1260], [E0 + 1360, N0 + 1260], [E0 + 1250, N0 + 1500]];
  const TYPES = ["residential", "residential", "residential", "commercial", "commercial", "industrial"];
  const BLD = [];
  for (let i = 0; i < 110; i++) {
    const nearRiver = i < 55, x = E0 + 40 + R() * (W - 80);
    const y = nearRiver ? riverY(x) + (R() - 0.5) * 2 * 300 : N0 + 40 + R() * (H - 80);
    BLD.push({ id: "B-" + (9001 + i), e: Math.round(x), n: Math.round(Math.min(N0 + H - 20, Math.max(N0 + 20, y))), type: TYPES[Math.floor(R() * TYPES.length)] });
  }
  for (let i = 0; i < 14; i++) BLD.push({ id: "B-" + (9111 + i), e: Math.round(E0 + 1500 + (R() - 0.5) * 700), n: Math.round(N0 + 1250 + R() * 680), type: TYPES[Math.floor(R() * TYPES.length)] });
  const FIRE = { id: "F-901", e: E0 + 820, n: N0 + 1240 };
  const USES = ["agriculture", "agriculture", "residential", "forest", "industrial", "mixed"];
  const COLS = 12, ROWS = 10, PW = W / COLS, PH = H / ROWS, V = [];
  for (let r = 0; r <= ROWS; r++) { V.push([]); for (let c = 0; c <= COLS; c++) { const edge = r === 0 || c === 0 || r === ROWS || c === COLS; V[r].push([E0 + c * PW + (edge ? 0 : (R() - 0.5) * 90), N0 + r * PH + (edge ? 0 : (R() - 0.5) * 90)]); } }
  const PARCELS = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) PARCELS.push({ id: "P-" + (9100 + r * COLS + c), use: USES[Math.floor(R() * USES.length)], ring: [V[r][c], V[r][c + 1], V[r + 1][c + 1], V[r + 1][c]].map((p) => p.map(Math.round)) });

  // ---------- Reference GIS script (planar geometry in LV95 metres) ----------
  const G = {
    inPoly(ring, x, y) { let ins = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins; } return ins; },
    segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); const qx = ax + t * dx, qy = ay + t * dy; return [Math.hypot(px - qx, py - qy), qx, qy]; },
    lineDist(line, x, y) { let best = [Infinity]; for (let i = 1; i < line.length; i++) { const d = G.segDist(x, y, line[i - 1][0], line[i - 1][1], line[i][0], line[i][1]); if (d[0] < best[0]) best = d; } return best; },
    area(ring) { let a = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]); return Math.abs(a) / 2; },
    level(x, y) { return G.inPoly(HAZ.high, x, y) ? "high" : G.inPoly(HAZ.medium, x, y) ? "medium" : G.inPoly(HAZ.low, x, y) ? "low" : "none"; },
    riverDist(x, y) { const a = G.lineDist(MAIN, x, y), b = G.lineDist(TRIB, x, y); return a[0] <= b[0] ? a.concat("main") : b.concat("tributary"); },
  };
  const parcelOf = (b) => PARCELS.find((p) => G.inPoly(p.ring, b.e, b.n));
  const centroid = (ring) => [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
  // Pick the probe buildings by rule, so the questions stay fixed for this seed.
  const Q3B = BLD.map((b) => ({ b, d: G.riverDist(b.e, b.n) })).filter((o) => o.d[3] === "tributary" && o.d[0] > 120 && o.d[0] < 420).sort((a, b) => b.d[0] - a.d[0])[0].b;
  const Q5B = BLD.find((b) => { const p = parcelOf(b); const nc = PARCELS.slice().sort((u, v) => { const cu = centroid(u.ring), cv = centroid(v.ring); return Math.hypot(cu[0] - b.e, cu[1] - b.n) - Math.hypot(cv[0] - b.e, cv[1] - b.n); })[0]; return p && nc !== p && nc.use !== p.use; });

  const L = { b: "buildings", r: "river_network", f: "flood_hazard_zones", d: "debris_flow_hazard_zones", p: "land_use_parcels" };
  const QUESTIONS = [
    { id: "Q1", q: "How many insured buildings sit inside the high flood hazard zone?", tags: ["assets in hazard zones"], unit: "count", layers: [L.b, L.f] },
    { id: "Q2", q: "How many buildings are within 100 m of a river?", tags: ["distances to rivers"], unit: "count", layers: [L.b, L.r] },
    { id: "Q3", q: `How far is building ${Q3B.id} from the nearest river, in metres?`, tags: ["distances to rivers"], unit: "m", layers: [L.b, L.r] },
    { id: "Q4", q: "What is the total area of agricultural parcels, in hectares?", tags: ["land use per parcel"], unit: "ha", layers: [L.p] },
    { id: "Q5", q: `What is the land use of the parcel that building ${Q5B.id} stands on?`, tags: ["land use per parcel"], unit: "class", layers: [L.b, L.p] },
    { id: "Q6", q: "How many buildings are in the medium flood hazard zone, where the highest level wins on overlap?", tags: ["assets in hazard zones"], unit: "count", layers: [L.b, L.f] },
    { id: "Q7", q: "How many commercial buildings sit inside the debris flow hazard zone?", tags: ["assets in hazard zones"], unit: "count", layers: [L.b, L.d] },
    { id: "Q8", q: `How many buildings are within 300 m of fire station ${FIRE.id}?`, tags: ["proximity"], unit: "count", layers: [L.b] },
  ];
  const REF = {
    Q1: () => ({ ids: BLD.filter((b) => G.level(b.e, b.n) === "high").map((b) => b.id) }),
    Q2: () => ({ ids: BLD.filter((b) => G.riverDist(b.e, b.n)[0] <= 100).map((b) => b.id) }),
    Q3: () => { const d = G.riverDist(Q3B.e, Q3B.n); return { value: +d[0].toFixed(1), ids: [Q3B.id], foot: [d[1], d[2]] }; },
    Q4: () => { const ps = PARCELS.filter((p) => p.use === "agriculture"); return { value: +(ps.reduce((s, p) => s + G.area(p.ring), 0) / 10000).toFixed(2), parcels: ps.map((p) => p.id) }; },
    Q5: () => { const p = parcelOf(Q5B); return { value: p.use, parcels: [p.id], ids: [Q5B.id] }; },
    Q6: () => ({ ids: BLD.filter((b) => G.level(b.e, b.n) === "medium").map((b) => b.id) }),
    Q7: () => ({ ids: BLD.filter((b) => b.type === "commercial" && G.inPoly(DEBRIS, b.e, b.n)).map((b) => b.id) }),
    Q8: () => ({ ids: BLD.filter((b) => Math.hypot(b.e - FIRE.e, b.n - FIRE.n) <= 300).map((b) => b.id) }),
  };

  // ---------- Two synthetic agent builds, each with its own code path ----------
  // LV95 -> WGS84, swisstopo's published approximate formulas (good to about a metre).
  function toWGS(e, n) {
    const y = (e - 2600000) / 1e6, x = (n - 1200000) / 1e6;
    const lon = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x * x - 0.0436 * y * y * y;
    const lat = 16.9023892 + 3.238272 * x - 0.270978 * y * y - 0.002528 * x * x - 0.0447 * y * y * x - 0.014 * x * x * x;
    return [lon * 100 / 36, lat * 100 / 36];
  }
  const DEG_M = 111320; // metres per degree of latitude, used here (wrongly) for longitude as well
  const degLine = (line) => line.map(([e, n]) => toWGS(e, n));
  const MAIN_D = degLine(MAIN), TRIB_D = degLine(TRIB);
  const degRiverDist = (b) => { const [lo, la] = toWGS(b.e, b.n); return Math.min(G.lineDist(MAIN_D, lo, la)[0], G.lineDist(TRIB_D, lo, la)[0]); };
  const bbox = (ring) => [Math.min(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[1]))];
  const HIGH_TILES = MAIN.slice(1).map(([x, y], i) => [[MAIN[i][0], MAIN[i][1] + 60], [x, y + 60], [x, y - 60], [MAIN[i][0], MAIN[i][1] - 60]]); // the high zone as indexed 100 m tiles
  const inBox = (bx, x, y) => x >= bx[0] && x <= bx[2] && y >= bx[1] && y <= bx[3];
  const LV = "EPSG:2056", WG = "EPSG:4326";
  const ans = (o, unit, crs, layers) => ({ value: o.value !== undefined ? o.value : o.ids.length, unit, crs, layers, ...o });
  const BUILD_A = {   // runs proximity in WGS84 degrees, ignores the overlap rule, picks the wrong hazard layer once
    Q1: () => ans(REF.Q1(), "count", LV, [L.b, L.f]),
    Q2: () => ans({ ids: BLD.filter((b) => degRiverDist(b) <= 0.001).map((b) => b.id) }, "count", WG, [L.b, L.r]),      // "100 m" buffer written as 0.001 degrees
    Q3: () => ans({ value: +(degRiverDist(Q3B) * DEG_M).toFixed(1), ids: [Q3B.id] }, "m", WG, [L.b, L.r]),                // flat degrees times 111 320 m
    Q4: () => { const ps = PARCELS.filter((p) => p.use === "agriculture"); return ans({ value: Math.round(ps.reduce((s, p) => s + G.area(p.ring), 0)), parcels: ps.map((p) => p.id) }, "m2", LV, [L.p]); },
    Q5: () => ans(REF.Q5(), "class", LV, [L.b, L.p]),
    Q6: () => ans({ ids: BLD.filter((b) => G.inPoly(HAZ.medium, b.e, b.n)).map((b) => b.id) }, "count", LV, [L.b, L.f]), // forgets that high overrides medium
    Q7: () => ans({ ids: BLD.filter((b) => b.type === "commercial" && G.level(b.e, b.n) !== "none").map((b) => b.id) }, "count", LV, [L.b, L.f]), // flood layer instead of debris flow
    Q8: () => ans(REF.Q8(), "count", LV, [L.b]),
  };
  const BUILD_B = {   // fixes the above, but a new spatial index returns bounding-box hits and a parcel lookup snaps to the nearest centroid
    Q1: () => { const boxes = HIGH_TILES.map(bbox); return ans({ ids: BLD.filter((b) => boxes.some((bx) => inBox(bx, b.e, b.n))).map((b) => b.id) }, "count", LV, [L.b, L.f]); }, // box hits, no exact test
    Q2: () => ans(REF.Q2(), "count", LV, [L.b, L.r]),
    Q3: () => ans(REF.Q3(), "m", LV, [L.b, L.r]),
    Q4: () => ans(REF.Q4(), "ha", LV, [L.p]),
    Q5: () => { const p = PARCELS.slice().sort((u, v) => { const cu = centroid(u.ring), cv = centroid(v.ring); return Math.hypot(cu[0] - Q5B.e, cu[1] - Q5B.n) - Math.hypot(cv[0] - Q5B.e, cv[1] - Q5B.n); })[0]; return ans({ value: p.use, parcels: [p.id], ids: [Q5B.id] }, "class", LV, [L.b, L.p]); },
    Q6: () => ans(REF.Q6(), "count", LV, [L.b, L.f]),
    Q7: () => ans(REF.Q7(), "count", LV, [L.b, L.d]),
    Q8: () => ans({ ids: BLD.filter((b) => Math.hypot(b.e - FIRE.e, b.n - FIRE.n) <= 300).map((b) => b.id) }, "count", LV, [L.b]),
  };
  const run = (impl) => Object.fromEntries(QUESTIONS.map((q) => [q.id, impl[q.id]()]));
  const REF_OUT = Object.fromEntries(QUESTIONS.map((q) => [q.id, ans(REF[q.id](), q.unit, LV, q.layers)]));
  const OUTS = { "GIA build A (synthetic)": run(BUILD_A), "GIA build B (synthetic)": run(BUILD_B) };
  const strip = (o) => ({ value: o.value, unit: o.unit, crs: o.crs, layers: o.layers });
  const CASES = QUESTIONS.map((q) => ({ id: q.id, title: q.q, tags: q.tags, expected: strip(REF_OUT[q.id]) }));
  const FIELDS = [
    { key: "value", label: "Answer value (1% tolerance)", type: "auto", tolPct: 1, critical: true },
    { key: "unit", label: "Unit", type: "label" },
    { key: "crs", label: "CRS the computation ran in", type: "label" },
    { key: "layers", label: "Layers cited", type: "set" },
  ];

  // ---------- Map ----------
  const SX = 600 / W, SY = 500 / H;
  const px = (e) => +((e - E0) * SX).toFixed(1), py = (n) => +((N0 + H - n) * SY).toFixed(1);
  const pts = (ring) => ring.map(([e, n]) => px(e) + "," + py(n)).join(" ");
  const COL = { agriculture: "#efe7c4", residential: "#f1dede", forest: "#d6ead2", industrial: "#e2e0ea", mixed: "#f3e6d8" };
  function map(qid, rel) {
    const ref = REF_OUT[qid], got = OUTS[rel] ? OUTS[rel][qid] : null;
    const R1 = new Set(ref.ids || []), R2 = new Set((got && got.ids) || []), P1 = new Set(ref.parcels || []), P2 = new Set((got && got.parcels) || []);
    let s = `<svg viewBox="0 0 600 500" style="width:100%;height:auto;background:#fbfaf6;border:1px solid var(--line);border-radius:10px" role="img" aria-label="Map of the synthetic test area">`;
    s += PARCELS.map((p) => `<polygon points="${pts(p.ring)}" fill="${COL[p.use]}" stroke="${P1.has(p.id) && P2.has(p.id) ? "#1f7a4d" : P1.has(p.id) ? "#1f7a4d" : P2.has(p.id) ? "#b3261e" : "#fff"}" stroke-width="${P1.has(p.id) || P2.has(p.id) ? 2 : 0.8}" ${P2.has(p.id) && !P1.has(p.id) ? 'stroke-dasharray="4 3"' : ""}><title>${p.id} · ${p.use}</title></polygon>`).join("");
    s += `<polygon points="${pts(HAZ.low)}" fill="#2f5bea" fill-opacity=".08"/><polygon points="${pts(HAZ.medium)}" fill="#2f5bea" fill-opacity=".12"/><polygon points="${pts(HAZ.high)}" fill="#2f5bea" fill-opacity=".2"/>`;
    s += `<polygon points="${pts(DEBRIS)}" fill="#8a5a00" fill-opacity=".14" stroke="#8a5a00" stroke-dasharray="5 4"/>`;
    if (qid === "Q2") s += [MAIN, TRIB].map((l) => `<polyline points="${pts(l)}" fill="none" stroke="#1f7a4d" stroke-opacity=".18" stroke-width="${200 * SX}" stroke-linejoin="round" stroke-linecap="round"/>`).join("");
    if (qid === "Q8") s += `<ellipse cx="${px(FIRE.e)}" cy="${py(FIRE.n)}" rx="${300 * SX}" ry="${300 * SY}" fill="#1f7a4d" fill-opacity=".1" stroke="#1f7a4d"/>`;
    s += [MAIN, TRIB].map((l) => `<polyline points="${pts(l)}" fill="none" stroke="#2f5bea" stroke-width="2.5"/>`).join("");
    if (qid === "Q3") s += `<line x1="${px(Q3B.e)}" y1="${py(Q3B.n)}" x2="${px(ref.foot[0])}" y2="${py(ref.foot[1])}" stroke="#1f7a4d" stroke-width="2"/>`;
    s += BLD.map((b) => { const a = R1.has(b.id), g = R2.has(b.id); const fill = a && g ? "#1f7a4d" : a ? "#fff" : g ? "#b3261e" : "#9aa0ad"; const st = a && !g ? "#1f7a4d" : g && !a ? "#b3261e" : "none";
      return `<circle cx="${px(b.e)}" cy="${py(b.n)}" r="${a || g ? 4.2 : 2.6}" fill="${fill}" stroke="${st}" stroke-width="2"><title>${b.id} · ${b.type} · E ${b.e} N ${b.n}</title></circle>`; }).join("");
    s += `<rect x="${px(FIRE.e) - 5}" y="${py(FIRE.n) - 5}" width="10" height="10" fill="#17181c"><title>${FIRE.id} fire station</title></rect>`;
    s += `<text x="8" y="492" font-size="11" fill="#5d6170">E ${E0}–${E0 + W} · N ${N0}–${N0 + H} · LV95, 1 px = 4 m</text></svg>`;
    const both = [...R1].filter((x) => R2.has(x)).length, miss = [...R1].filter((x) => !R2.has(x)), extra = [...R2].filter((x) => !R1.has(x));
    const sum = got ? `<div class="small" style="margin-top:8px"><b>Reference:</b> ${esc(ref.value)} ${esc(ref.unit)} in ${LV} from ${ref.layers.map((l) => `<code>${l}</code>`).join(" + ")} · <b>${esc(rel)}:</b> ${esc(got.value)} ${esc(got.unit)} in ${esc(got.crs)} from ${got.layers.map((l) => `<code>${esc(l)}</code>`).join(" + ")}</div>` +
      (ref.unit === "count" ? `<div class="small" style="margin-top:4px"><span class="pill good">${both} in both</span> <span class="pill warn">${miss.length} missed</span>${miss.length ? " " + miss.join(", ") : ""} <span class="pill bad">${extra.length} wrongly included</span>${extra.length ? " " + extra.join(", ") : ""}</div>` : "") : "";
    return s + sum;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const layerList = `<div class="note small">Layers: ${Object.values(L).map((l) => `<code>${l}</code>`).join(" ")}</div>`;
    ReleaseScorer.mount({
      mount: "ae-scorer", slug: "askearth-geo-answers", cases: CASES, fields: FIELDS, releases: Object.fromEntries(Object.entries(OUTS).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([q, o]) => [q, strip(o)]))])),
      renderInput: (c) => `<b>${esc(c.title)}</b>${layerList}`,
      criticalLabel: "Wrong number or class", criticalNote: "The value a user would act on is outside 1% of the reference script's answer.",
    });
    const qs = document.getElementById("ae-q"), rs = document.getElementById("ae-rel");
    qs.innerHTML = QUESTIONS.map((q) => `<option value="${q.id}">${q.id} · ${esc(q.q)}</option>`).join("");
    rs.innerHTML = Object.keys(OUTS).map((k) => `<option>${esc(k)}</option>`).join("");
    const draw = () => { document.getElementById("ae-map").innerHTML = map(qs.value, rs.value); };
    qs.onchange = draw; rs.onchange = draw; draw();
  });
})();
