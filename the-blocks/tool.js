/* Satellite takeoff test set (demo). Roofs, parking lots and driveways with reference outlines (standing in for survey
   drawings or careful manual tracing), tagged by tree cover, shadow, roof pitch, image age and curved edges. Two invented
   takeoff engines are real functions that measure what a satellite image shows: v1 follows the canopy edge, counts shadow
   as pavement and reports plan area for roofs; v2 fixes those but simplifies outlines. Each version is scored on area and
   perimeter error per condition, priced with a small invented cost catalog, and its worst cases are drawn for review.
   Every site, measurement and price is made up. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- Geometry (feet) ----------
  const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  const perim = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0);
  const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const edgeNormal = (p, i) => { const a = p[i], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; }; // inward for CCW
  const vertexNormal = (p, i) => { const n1 = edgeNormal(p, (i - 1 + p.length) % p.length), n2 = edgeNormal(p, i), x = n1[0] + n2[0], y = n1[1] + n2[1], L = Math.hypot(x, y) || 1; return [x / L, y / L]; };
  // Move one edge (both end points) or a run of vertices along the inward normal by d (negative d moves outward).
  function shift(p, spec, d) {
    const q = p.map((v) => v.slice());
    if (spec.edge !== undefined) { const n = edgeNormal(p, spec.edge); for (const i of [spec.edge, (spec.edge + 1) % p.length]) { q[i][0] += n[0] * d; q[i][1] += n[1] * d; } }
    else for (let i = spec.from; i <= spec.to; i++) { const n = vertexNormal(p, i); q[i][0] += n[0] * d; q[i][1] += n[1] * d; }
    return q;
  }
  function chord(p, spec) { // replace a run of vertices with a straight line between its neighbours
    const q = p.map((v) => v.slice()), a = p[spec.from - 1], b = p[spec.to + 1], k = spec.to - spec.from + 2;
    for (let i = spec.from; i <= spec.to; i++) { const t = (i - spec.from + 1) / k; q[i] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
    return q;
  }
  function dpOpen(pts, tol) {
    if (pts.length < 3) return pts;
    const a = pts[0], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
    let k = -1, dm = -1;
    for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / L; if (d > dm) { dm = d; k = i; } }
    if (dm <= tol) return [a, b];
    return dpOpen(pts.slice(0, k + 1), tol).slice(0, -1).concat(dpOpen(pts.slice(k), tol));
  }
  function dpClosed(p, tol) {
    let k = 0, dm = -1; p.forEach((v, i) => { const d = Math.hypot(v[0] - p[0][0], v[1] - p[0][1]); if (d > dm) { dm = d; k = i; } });
    const A = dpOpen(p.slice(0, k + 1), tol), B = dpOpen(p.slice(k).concat([p[0]]), tol);
    return A.slice(0, -1).concat(B.slice(0, -1));
  }
  function driveway(P0, P1, P2, w, n) { // quadratic Bezier centre line, constant width; right side forward then left side back (CCW)
    const R = [], Lf = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, c = [(1 - t) ** 2 * P0[0] + 2 * (1 - t) * t * P1[0] + t * t * P2[0], (1 - t) ** 2 * P0[1] + 2 * (1 - t) * t * P1[1] + t * t * P2[1]];
      const d = [2 * (1 - t) * (P1[0] - P0[0]) + 2 * t * (P2[0] - P1[0]), 2 * (1 - t) * (P1[1] - P0[1]) + 2 * t * (P2[1] - P1[1])], L = Math.hypot(d[0], d[1]);
      const nl = [-d[1] / L, d[0] / L]; R.push([c[0] - nl[0] * w / 2, c[1] - nl[1] * w / 2]); Lf.push([c[0] + nl[0] * w / 2, c[1] + nl[1] * w / 2]);
    }
    return R.concat(Lf.reverse());
  }
  const pitchFactor = (rise) => Math.sqrt(1 + (rise / 12) ** 2); // sloped area over plan area for a roof with one pitch

  // ---------- Test set ----------
  // ref: outline from the survey drawing or manual trace; img: what an older image shows, if different.
  // trees / shadow: which edge (or run of vertices) is hidden by canopy or lies next to a cast shadow, and how deep.
  const N = 14;
  const CASES = [
    { id: "R1", kind: "roof", title: "Gable house, 6/12", ref: rect(0, 0, 48, 32), rise: 6, tags: ["pitched roof", "clean"] },
    { id: "R2", kind: "roof", title: "Flat warehouse roof", ref: rect(0, 0, 120, 80), rise: 0, tags: ["clean"] },
    { id: "R3", kind: "roof", title: "L-shaped house, oak over the garage side", ref: [[0, 0], [52, 0], [52, 22], [24, 22], [24, 40], [0, 40]], rise: 4, trees: [{ edge: 1, d: 4 }], tags: ["pitched roof", "tree cover"] },
    { id: "R4", kind: "roof", title: "Cape with a maple over the back", ref: rect(0, 0, 40, 28), rise: 8, trees: [{ edge: 2, d: 6 }], tags: ["pitched roof", "tree cover"] },
    { id: "R5", kind: "roof", title: "T-shaped ranch, low sun", ref: [[0, 0], [60, 0], [60, 26], [40, 26], [40, 44], [20, 44], [20, 26], [0, 26]], rise: 6, shadow: [{ edge: 0, w: 5 }], tags: ["pitched roof", "shadow"] },
    { id: "R6", kind: "roof", title: "House with a rear addition built after the image", ref: [[0, 0], [36, 0], [36, 30], [26, 30], [26, 42], [12, 42], [12, 30], [0, 30]], img: rect(0, 0, 36, 30), rise: 5, tags: ["pitched roof", "old image"] },
    { id: "R7", kind: "roof", title: "Flat retail roof, new wing since the image", ref: [[0, 0], [120, 0], [120, 20], [90, 20], [90, 60], [0, 60]], img: rect(0, 0, 90, 60), rise: 0, tags: ["old image"] },
    { id: "R8", kind: "roof", title: "Steep L-shaped roof, 10/12", ref: [[0, 0], [44, 0], [44, 18], [20, 18], [20, 36], [0, 36]], rise: 10, tags: ["pitched roof", "clean"] },
    { id: "R9", kind: "roof", title: "Two sides under canopy, 7/12", ref: rect(0, 0, 44, 30), rise: 7, trees: [{ edge: 1, d: 5 }, { edge: 2, d: 4 }], tags: ["pitched roof", "tree cover"] },
    { id: "R10", kind: "roof", title: "Small steep roof, 12/12, long shadow", ref: rect(0, 0, 30, 24), rise: 12, shadow: [{ edge: 3, w: 4 }], tags: ["pitched roof", "shadow"] },
    { id: "P1", kind: "parking", title: "Open lot, no obstructions", ref: rect(0, 0, 180, 120), tags: ["clean"] },
    { id: "P2", kind: "parking", title: "Lot north of a two-storey building", ref: rect(0, 0, 150, 100), shadow: [{ edge: 0, w: 18 }], tags: ["shadow"] },
    { id: "P3", kind: "parking", title: "L-shaped lot with a tree line", ref: [[0, 0], [160, 0], [160, 60], [80, 60], [80, 110], [0, 110]], trees: [{ edge: 5, d: 8 }], tags: ["tree cover"] },
    { id: "P4", kind: "parking", title: "Lot with a bay paved after the image", ref: [[0, 0], [200, 0], [200, 90], [140, 90], [140, 130], [80, 130], [80, 90], [0, 90]], img: rect(0, 0, 200, 90), tags: ["old image"] },
    { id: "P5", kind: "parking", title: "Trees on one side, building shadow on another", ref: rect(0, 0, 160, 110), trees: [{ edge: 1, d: 10 }], shadow: [{ edge: 2, w: 12 }], tags: ["tree cover", "shadow"] },
    { id: "P6", kind: "parking", title: "Small staff lot", ref: rect(0, 0, 120, 70), tags: ["clean"] },
    { id: "D1", kind: "driveway", title: "Straight driveway", ref: rect(0, 0, 12, 60), tags: ["clean"] },
    { id: "D2", kind: "driveway", title: "Curved driveway", ref: driveway([0, 0], [34, 36], [12, 82], 12, N), tags: ["curved edge", "clean"] },
    { id: "D3", kind: "driveway", title: "Curved driveway under a tree", ref: driveway([0, 0], [-30, 40], [-6, 78], 12, N), trees: [{ from: N + 4, to: N + 9, d: 3.5 }], tags: ["curved edge", "tree cover"] },
    { id: "D4", kind: "driveway", title: "Curved driveway beside a hedge shadow", ref: driveway([0, 0], [40, 30], [30, 70], 11, N), shadow: [{ from: 3, to: 9, w: 3 }], tags: ["curved edge", "shadow"] },
    { id: "D5", kind: "driveway", title: "Straight driveway, apron widened since the image", ref: [[0, 0], [22, 0], [22, 12], [10, 12], [10, 45], [0, 45]], img: rect(0, 0, 10, 45), tags: ["old image"] },
    { id: "D6", kind: "driveway", title: "Wide driveway with a tight bend", ref: driveway([0, 0], [-64, 20], [-64, 64], 16, N), tags: ["curved edge", "clean"] },
  ];
  CASES.forEach((c) => {
    c.plan = area(c.ref); c.perimeter = perim(c.ref);
    c.area = c.kind === "roof" ? c.plan * pitchFactor(c.rise) : c.plan; // roofs: sloped surface area
  });

  // ---------- Two synthetic takeoff engines ----------
  // Both measure the outline the image shows (so an addition built after the image is missing for both).
  function engine(c, ver) {
    let p = (c.img || c.ref).map((v) => v.slice());
    for (const t of c.trees || []) {
      if (ver === 1) p = shift(p, t, t.d);                // follows the canopy edge, inside the true outline
      else if (t.from !== undefined) p = chord(p, t);     // v2 bridges the hidden part with a straight line
    }
    if (ver === 1) for (const s of c.shadow || []) p = shift(p, s, -s.w); // v1 reads the dark shadow strip as surface
    const r = rng(1000 * ver + c.id.charCodeAt(0) * 31 + +c.id.slice(1));
    p = p.map((v) => [v[0] + (r() - 0.5) * 0.6, v[1] + (r() - 0.5) * 0.6]); // tracing noise, up to 0.3 ft each way
    if (ver === 2) p = dpClosed(p, 2.5);                  // v2 simplifies outlines before export
    const plan = area(p);
    let a = plan;
    if (c.kind === "roof") a = ver === 1 ? plan : plan * pitchFactor(2 * Math.round(c.rise / 2)); // v1 reports plan area; v2 estimates pitch to the nearest even rise
    return { area_sqft: +a.toFixed(1), perimeter_ft: +perim(p).toFixed(1), outline: p.map((v) => [+v[0].toFixed(2), +v[1].toFixed(2)]) };
  }
  const RELEASES = { "Takeoff v1 (synthetic)": {}, "Takeoff v2 (synthetic)": {} };
  CASES.forEach((c) => { RELEASES["Takeoff v1 (synthetic)"][c.id] = engine(c, 1); RELEASES["Takeoff v2 (synthetic)"][c.id] = engine(c, 2); });

  // ---------- Invented cost catalog: how quantities flow into a bid ----------
  const CATALOG = {
    roof: { label: "Shingle roofing", area: 4.2, areaUnit: "per sq ft ($420 per square of 100 sq ft)", edge: 3.5, edgeLabel: "drip edge per ft" },
    parking: { label: "Sealcoat and restripe", area: 0.32, areaUnit: "per sq ft", edge: 2.0, edgeLabel: "curb paint per ft" },
    driveway: { label: "Concrete driveway", area: 9.0, areaUnit: "per sq ft", edge: 4.0, edgeLabel: "edging per ft" },
  };
  const price = (kind, a, p) => CATALOG[kind].area * a + CATALOG[kind].edge * p;

  function scoreRelease(out, tolA, tolP) {
    const rows = CASES.map((c) => {
      const o = out[c.id] || {}; const a = +o.area_sqft, p = +o.perimeter_ft;
      const ea = isFinite(a) ? (a - c.area) / c.area * 100 : NaN, ep = isFinite(p) ? (p - c.perimeter) / c.perimeter * 100 : NaN;
      const pass = isFinite(ea) && isFinite(ep) && Math.abs(ea) <= tolA && Math.abs(ep) <= tolP;
      const bid = isFinite(ea) && isFinite(ep) ? price(c.kind, a, p) - price(c.kind, c.area, c.perimeter) : NaN;
      const sev = isFinite(ea) && isFinite(ep) ? Math.max(Math.abs(ea) / tolA, Math.abs(ep) / tolP) : Infinity;
      return { c, o, ea, ep, pass, bid, sev };
    });
    const groups = {};
    const add = (k, r) => { (groups[k] = groups[k] || []).push(r); };
    rows.forEach((r) => { add("all", r); add(r.c.kind, r); r.c.tags.forEach((t) => add(t, r)); });
    return { rows, groups };
  }
  const median = (xs) => { const s = xs.filter(isFinite).slice().sort((a, b) => a - b); if (!s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const sgn = (v, d = 1) => (isFinite(v) ? (v > 0 ? "+" : "") + v.toFixed(d) : "n/a");
  const pctS = (v) => (isFinite(v) ? sgn(v) + "%" : "missing");
  const usd = (v) => (isFinite(v) ? (v < 0 ? "-$" : "+$") + Math.abs(Math.round(v)).toLocaleString("en-US") : "n/a");

  // ---------- Drawing ----------
  function draw(c, o) {
    const W = 420, H = 300, pad = 26, polys = [c.ref, c.img || c.ref, o && o.outline ? o.outline : c.ref];
    const xs = polys.flat().map((v) => v[0]).concat(), ys = polys.flat().map((v) => v[1]);
    for (const s of c.shadow || []) { const q = shift(c.img || c.ref, s, -s.w); q.forEach((v) => { xs.push(v[0]); ys.push(v[1]); }); }
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = Math.min((W - 2 * pad) / (x1 - x0 || 1), (H - 2 * pad) / (y1 - y0 || 1));
    const X = (v) => pad + (v[0] - x0) * k, Y = (v) => H - pad - (v[1] - y0) * k, path = (p) => p.map((v, i) => `${i ? "L" : "M"}${X(v).toFixed(1)},${Y(v).toFixed(1)}`).join("") + "Z";
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="background:#f3f2ec;border-radius:10px" role="img" aria-label="Reference outline against the takeoff outline">`;
    for (const sh of c.shadow || []) { const base = c.img || c.ref, q = shift(base, sh, -sh.w); s += `<path d="${path(q)}" fill="#8b93a7" fill-opacity=".28" stroke="none"/><path d="${path(base)}" fill="#f3f2ec"/>`; }
    s += `<path d="${path(c.ref)}" fill="#e3f4ea" stroke="#1f7a4d" stroke-width="2"/>`;
    if (c.img) s += `<path d="${path(c.img)}" fill="none" stroke="#8a5a00" stroke-width="1.5" stroke-dasharray="2 3"/>`;
    for (const t of c.trees || []) {
      const base = c.img || c.ref, idx = t.edge !== undefined ? [t.edge, (t.edge + 1) % base.length] : [t.from, t.to];
      const m = [(base[idx[0]][0] + base[idx[1]][0]) / 2, (base[idx[0]][1] + base[idx[1]][1]) / 2], span = Math.hypot(base[idx[1]][0] - base[idx[0]][0], base[idx[1]][1] - base[idx[0]][1]);
      const r = Math.max(t.d * 1.6, span * 0.45) * k; s += `<circle cx="${X(m)}" cy="${Y(m)}" r="${r.toFixed(1)}" fill="#3f7d4a" fill-opacity=".35"/>`;
    }
    if (o && o.outline) s += `<path d="${path(o.outline)}" fill="none" stroke="#2f5bea" stroke-width="2" stroke-dasharray="6 4"/>`;
    s += `<g font-size="11" fill="#5d6170"><text x="8" y="14">green: reference · blue dashed: takeoff${c.img ? " · brown dotted: outline in the image" : ""}${c.trees ? " · dark green: canopy" : ""}${c.shadow ? " · grey: cast shadow" : ""}</text></g>`;
    return s + "</svg>";
  }

  // ---------- UI ----------
  const names = Object.keys(RELEASES); let current = names[1], own = null, picked = null;
  const TAG_ORDER = ["all", "roof", "parking", "driveway", "clean", "tree cover", "shadow", "pitched roof", "old image", "curved edge"];
  function outputs() { return current === "__own" ? own || {} : RELEASES[current]; }
  function render() {
    const tolA = +document.getElementById("tb-ta").value, tolP = +document.getElementById("tb-tp").value;
    document.getElementById("tb-tav").textContent = tolA; document.getElementById("tb-tpv").textContent = tolP;
    document.getElementById("tb-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
    document.getElementById("tb-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; if (current === "__own" && !own) { try { own = JSON.parse(document.getElementById("tb-ta-own").value); } catch (e) { own = {}; } } document.getElementById("tb-own").style.display = current === "__own" ? "block" : "none"; picked = null; render(); }));
    const S = scoreRelease(outputs(), tolA, tolP), base = current !== names[0] ? scoreRelease(RELEASES[names[0]], tolA, tolP) : null;
    const all = S.groups.all, pass = all.filter((r) => r.pass).length, swing = all.reduce((a, r) => a + (isFinite(r.bid) ? Math.abs(r.bid) : 0), 0), net = all.reduce((a, r) => a + (isFinite(r.bid) ? r.bid : 0), 0);
    const worst = all.slice().sort((a, b) => b.sev - a.sev);
    const broke = base ? all.filter((r, i) => !r.pass && base.rows[i].pass) : [];
    document.getElementById("tb-stats").innerHTML = `
      <div class="card"><div class="label">Within tolerance</div><div class="stat">${pass}/${all.length}</div><div class="note">Area within ±${tolA}% and perimeter within ±${tolP}%.</div></div>
      <div class="card"><div class="label">Median area error</div><div class="stat">${median(all.map((r) => Math.abs(r.ea))).toFixed(1)}%</div><div class="note">Perimeter: ${median(all.map((r) => Math.abs(r.ep))).toFixed(1)}%</div></div>
      <div class="card"><div class="label">Bid swing from errors</div><div class="stat">$${Math.round(swing).toLocaleString("en-US")}</div><div class="note">Sum of absolute line-item differences at catalog prices; net ${usd(net)}.</div></div>
      <div class="card"><div class="label">${base ? "Against " + esc(names[0]) : "Baseline"}</div><div class="stat" style="color:${broke.length ? "var(--bad)" : "var(--good)"}">${base ? broke.length + " newly out" : "-"}</div><div class="note">${base ? broke.map((r) => r.c.id).join(", ") || "Nothing passed before and fails now." : "This is the first version."}</div></div>`;
    document.getElementById("tb-cond").innerHTML = `<table><tr><th>Condition</th><th>Cases</th><th>Within tolerance</th><th>Median area error</th><th>Median perimeter error</th><th>Bid swing</th></tr>${TAG_ORDER.filter((t) => S.groups[t]).map((t) => {
      const g = S.groups[t], ok = g.filter((r) => r.pass).length, ma = median(g.map((r) => r.ea)), mp = median(g.map((r) => r.ep)), sw = g.reduce((a, r) => a + (isFinite(r.bid) ? Math.abs(r.bid) : 0), 0);
      return `<tr${t === "all" ? ' style="font-weight:650"' : ""}><td>${esc(t)}</td><td class="mono">${g.length}</td><td><span class="pill ${ok === g.length ? "good" : ok / g.length >= 0.5 ? "warn" : "bad"}">${ok}/${g.length}</span></td><td class="mono">${pctS(ma)}</td><td class="mono">${pctS(mp)}</td><td class="mono">$${Math.round(sw).toLocaleString("en-US")}</td></tr>`;
    }).join("")}</table>`;
    const list = worst.filter((r) => !r.pass).slice(0, 6);
    if (!picked || !S.rows.find((r) => r.c.id === picked)) picked = (list[0] || worst[0]).c.id;
    document.getElementById("tb-worst").innerHTML = `<div class="label">${list.length ? "Worst cases for review" : "Every case is within tolerance"}</div>` + list.map((r) => `<div class="case fail" data-id="${r.c.id}" style="cursor:pointer${r.c.id === picked ? ";outline:2px solid var(--accent)" : ""}"><div class="meta">${r.c.id} · ${esc(r.c.kind)} · ${r.c.tags.map(esc).join(" · ")} ${base && base.rows[S.rows.indexOf(r)].pass ? '<span class="pill bad">newly out</span>' : ""}</div><div>${esc(r.c.title)}</div><div class="small mono">area ${pctS(r.ea)} · perimeter ${pctS(r.ep)} · bid ${usd(r.bid)}</div></div>`).join("");
    document.getElementById("tb-worst").querySelectorAll("[data-id]").forEach((d) => (d.onclick = () => { picked = d.dataset.id; render(); }));
    document.getElementById("tb-pick").innerHTML = CASES.map((c) => `<option value="${c.id}"${c.id === picked ? " selected" : ""}>${c.id} · ${esc(c.title)}</option>`).join("");
    const r = S.rows.find((x) => x.c.id === picked), c = r.c, cat = CATALOG[c.kind];
    document.getElementById("tb-view").innerHTML = `${draw(c, r.o)}
      <div class="tablewrap" style="margin-top:10px"><table><tr><th></th><th>Reference</th><th>Takeoff</th><th>Error</th></tr>
      <tr><td>${c.kind === "roof" ? "Roof surface area" : "Area"} (sq ft)</td><td class="mono">${c.area.toFixed(1)}</td><td class="mono">${isFinite(+r.o.area_sqft) ? (+r.o.area_sqft).toFixed(1) : "n/a"}</td><td class="mono">${pctS(r.ea)}</td></tr>
      <tr><td>Perimeter (ft)</td><td class="mono">${c.perimeter.toFixed(1)}</td><td class="mono">${isFinite(+r.o.perimeter_ft) ? (+r.o.perimeter_ft).toFixed(1) : "n/a"}</td><td class="mono">${pctS(r.ep)}</td></tr>
      <tr><td>${esc(cat.label)} line items</td><td class="mono">$${Math.round(price(c.kind, c.area, c.perimeter)).toLocaleString("en-US")}</td><td class="mono">${isFinite(r.bid) ? "$" + Math.round(price(c.kind, c.area, c.perimeter) + r.bid).toLocaleString("en-US") : "n/a"}</td><td class="mono">${usd(r.bid)}</td></tr></table></div>
      <div class="note small" style="margin-top:6px">${c.kind === "roof" ? `Plan area ${c.plan.toFixed(0)} sq ft × pitch factor ${pitchFactor(c.rise).toFixed(3)} for ${c.rise}/12. ` : ""}Invented prices: $${cat.area.toFixed(2)} ${esc(cat.areaUnit)}, $${cat.edge.toFixed(2)} ${esc(cat.edgeLabel)}.</div>`;
  }
  window.TB_TEST = { CASES, RELEASES, scoreRelease, engine, area, perim, median };
  window.addEventListener("DOMContentLoaded", () => {
    ["tb-ta", "tb-tp"].forEach((id) => (document.getElementById(id).oninput = render));
    document.getElementById("tb-pick").onchange = (e) => { picked = e.target.value; render(); };
    const ta = document.getElementById("tb-ta-own");
    ta.value = JSON.stringify(Object.fromEntries(CASES.map((c) => [c.id, { area_sqft: RELEASES[names[1]][c.id].area_sqft, perimeter_ft: RELEASES[names[1]][c.id].perimeter_ft }])), null, 1);
    document.getElementById("tb-go").onclick = () => { try { own = JSON.parse(ta.value); document.getElementById("tb-msg").textContent = ""; current = "__own"; render(); } catch (e) { document.getElementById("tb-msg").textContent = "That is not valid JSON: " + e.message; } };
    document.getElementById("tb-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(CASES.map((c) => ({ id: c.id, kind: c.kind, title: c.title, tags: c.tags, rise_per_12: c.rise, reference_outline_ft: c.ref, image_outline_ft: c.img || null, area_sqft: +c.area.toFixed(1), perimeter_ft: +c.perimeter.toFixed(1) })), null, 1)], { type: "application/json" })); a.download = "satellite-takeoff-test-set.json"; a.click(); };
    render();
  });
})();
