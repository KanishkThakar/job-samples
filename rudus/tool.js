/* Concrete takeoff test set (demo). Two synthetic foundation plan sheets drawn as SVG from their geometry, gold
   quantities (cubic yards) computed from that same geometry for every footing, wall, pad, column and slab, and a
   scorer that matches a takeoff release's elements by type and location and reports missed elements, extra
   elements and quantity error per element type. Plans and releases are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const CF = 27; // cubic feet per cubic yard

  // Geometry helpers for axis-aligned polygons listed counter-clockwise (x right, y up, feet).
  const area = (P) => Math.abs(P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  const unitNormal = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); return [-dy / L, dx / L]; }; // left of a->b = inside for CCW
  const offset = (P, d) => P.map((p, i) => { const a = P[(i - 1 + P.length) % P.length], b = P[(i + 1) % P.length]; const n1 = unitNormal(a, p), n2 = unitNormal(p, b); return [p[0] + d * (n1[0] + n2[0]), p[1] + d * (n1[1] + n2[1])]; });
  const edges = (P) => P.map((p, i) => [p, P[(i + 1) % P.length]]);
  const len = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const mid = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

  // Sheet specs: outer face of the perimeter wall, wall and footing sizes, pads with columns, slab, interior walls.
  const SHEETS = [
    { id: "S-901", name: "Rectangular building, slab on grade", outer: [[0, 0], [40, 0], [40, 28], [0, 28]],
      wall: { t: 8 / 12, h: 4 }, footing: { w: 2, d: 1 }, slab: 4 / 12,
      pads: [{ x: 14, y: 14, w: 4, d: 1, col: 1, colH: 10 }, { x: 26, y: 14, w: 4, d: 1, col: 1, colH: 10 }], inner: [] },
    { id: "S-902", name: "L-shaped building with an interior bearing wall", outer: [[0, 0], [48, 0], [48, 22], [28, 22], [28, 36], [0, 36]],
      wall: { t: 10 / 12, h: 3.5 }, footing: { w: 2.5, d: 1 }, slab: 5 / 12,
      pads: [{ x: 21, y: 18, w: 5, d: 1.25, col: 14 / 12, colH: 12 }, { x: 34, y: 11, w: 5, d: 1.25, col: 14 / 12, colH: 12 }, { x: 41, y: 11, w: 5, d: 1.25, col: 14 / 12, colH: 12 }],
      inner: [{ x: 14, t: 8 / 12, h: 3.5, fw: 2, fd: 1 }] },
  ];

  // Gold takeoff, computed from the geometry. Walls and strip footings use the centreline method (exact for
  // square corners). Slabs are the area inside the wall faces, less the interior wall footprint. No other deductions.
  function takeoff(S) {
    const el = []; const t = S.wall.t, cl = offset(S.outer, t / 2), inner = offset(S.outer, t);
    edges(cl).forEach((e, i) => {
      el.push({ type: "wall", id: `${S.id}-W${i + 1}`, c: mid(e), n: unitNormal(e[0], e[1]), len: len(e), cy: (len(e) * t * S.wall.h) / CF });
      el.push({ type: "footing", id: `${S.id}-F${i + 1}`, c: mid(e), len: len(e), cy: (len(e) * S.footing.w * S.footing.d) / CF });
    });
    let slabArea = area(inner);
    const ys = S.outer.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
    S.inner.forEach((w, i) => {
      const wl = y1 - y0 - 2 * t, fl = y1 - y0 - 2 * (t / 2 + S.footing.w / 2), c = [w.x, (y0 + y1) / 2];
      el.push({ type: "wall", id: `${S.id}-IW${i + 1}`, c, n: [1, 0], len: wl, cy: (wl * w.t * w.h) / CF });
      el.push({ type: "footing", id: `${S.id}-IF${i + 1}`, c, len: fl, cy: (fl * w.fw * w.fd) / CF });
      slabArea -= wl * w.t;
    });
    S.pads.forEach((p, i) => {
      el.push({ type: "pad", id: `${S.id}-P${i + 1}`, c: [p.x, p.y], cy: (p.w * p.w * p.d) / CF });
      el.push({ type: "column", id: `${S.id}-C${i + 1}`, c: [p.x, p.y], cy: (p.col * p.col * p.colH) / CF });
    });
    const ctr = inner.reduce((a, p) => [a[0] + p[0] / inner.length, a[1] + p[1] / inner.length], [0, 0]);
    el.push({ type: "slab", id: `${S.id}-SL`, c: ctr, area: slabArea, cy: (slabArea * S.slab) / CF });
    el.forEach((e) => (e.sheet = S.id));
    return { cl, inner, el };
  }
  const GEO = Object.fromEntries(SHEETS.map((S) => [S.id, takeoff(S)]));
  const GOLD = SHEETS.flatMap((S) => GEO[S.id].el);
  const TYPES = ["footing", "wall", "pad", "column", "slab"];

  // Match release elements to gold: same sheet and type, nearest unmatched gold within 3 ft (a slab matches its sheet's slab).
  function score(rel) {
    const pairs = [];
    rel.forEach((r, ri) => GOLD.forEach((g, gi) => { if (r.sheet === g.sheet && String(r.type).toLowerCase() === g.type) { const d = g.type === "slab" ? 0 : Math.hypot(+r.x - g.c[0], +r.y - g.c[1]); if (d <= 3) pairs.push({ ri, gi, d }); } }));
    pairs.sort((a, b) => a.d - b.d); const ug = new Map(), ur = new Set();
    pairs.forEach((p) => { if (!ug.has(p.gi) && !ur.has(p.ri)) { ug.set(p.gi, p.ri); ur.add(p.ri); } });
    const matched = [...ug].map(([gi, ri]) => ({ g: GOLD[gi], r: rel[ri], err: (+rel[ri].cy - GOLD[gi].cy) / GOLD[gi].cy }));
    const missed = GOLD.filter((g, gi) => !ug.has(gi)), extra = rel.filter((r, ri) => !ur.has(ri));
    const perType = TYPES.map((ty) => { const g = GOLD.filter((x) => x.type === ty), m = matched.filter((x) => x.g.type === ty), ex = extra.filter((x) => String(x.type).toLowerCase() === ty);
      const goldCy = g.reduce((a, x) => a + x.cy, 0), relCy = m.reduce((a, x) => a + +x.r.cy, 0) + ex.reduce((a, x) => a + +x.cy, 0);
      return { ty, n: g.length, found: m.length, missed: g.length - m.length, extra: ex.length, goldCy, relCy, totErr: (relCy - goldCy) / goldCy, mape: m.length ? m.reduce((a, x) => a + Math.abs(x.err), 0) / m.length : null }; });
    const goldCy = GOLD.reduce((a, x) => a + x.cy, 0), relCy = rel.reduce((a, x) => a + (+x.cy || 0), 0);
    return { matched, missed, extra, perType, goldCy, relCy, bad: matched.filter((m) => Math.abs(m.err) > 0.05) };
  }

  // Two synthetic releases: small measuring noise on every element, plus the mistakes described in the tabs.
  function release(seed, edit) {
    const r = rng(seed); const out = [];
    GOLD.forEach((g) => { const e = { sheet: g.sheet, type: g.type, x: +(g.c[0] + (r() - 0.5)).toFixed(1), y: +(g.c[1] + (r() - 0.5)).toFixed(1), cy: +(g.cy * (1 + (r() - 0.5) * 0.03)).toFixed(2) }; const k = edit(g, e); if (k !== null) out.push(k || e); });
    return out;
  }
  const S2 = SHEETS[1];
  const V1 = release(901, (g, e) => {
    if (g.sheet === "S-902" && (g.type === "pad" || g.id.endsWith("-IF1"))) return null;                  // hidden dashed lines not read
    if (g.sheet === "S-902" && g.type === "column") return { ...e, cy: +((S2.pads[0].col ** 2 * 10) / CF).toFixed(2) }; // general 10 ft height used
  });
  const V2 = release(902, (g, e) => {
    if (g.id === "S-901-C2") return null;                                                                    // column under a grid bubble missed
    if (g.id === "S-902-SL") return { ...e, cy: +((area(S2.outer) * S2.slab) / CF).toFixed(2) };              // slab taken to the outside face
    if (g.id === "S-902-W3") return { ...e, cy: +(e.cy * 0.5).toFixed(2), x: +(e.x - 5).toFixed(1) };        // W3 split at a grid line into two halves ...
  });
  const w3 = GOLD.find((g) => g.id === "S-902-W3"); V2.push({ sheet: "S-902", type: "wall", x: +(w3.c[0] + 5).toFixed(1), y: +w3.c[1].toFixed(1), cy: +(w3.cy * 0.5 + 0.4).toFixed(2) }); // ... the second half, with the corner counted again ...
  V2.push({ sheet: "S-902", type: "wall", x: +w3.c[0].toFixed(1), y: +w3.c[1].toFixed(1), cy: +w3.cy.toFixed(2) }); // ... and W3 again as a whole wall
  const RELEASES = { "Takeoff v1 (synthetic)": V1, "Takeoff v2 (synthetic)": V2 };

  // Drawing: walls solid, footings and pads dashed (below grade), columns filled, slab hatched.
  function draw(S, sc) {
    const G = GEO[S.id], xs = S.outer.map((p) => p[0]), ys = S.outer.map((p) => p[1]), maxX = Math.max(...xs), maxY = Math.max(...ys);
    const k = 11, m = 40, W = maxX * k + 2 * m, H = maxY * k + 2 * m, X = (x) => m + x * k, Y = (y) => m + (maxY - y) * k;
    const poly = (P) => P.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("") + "Z";
    const fo = offset(G.cl, -S.footing.w / 2), fi = offset(G.cl, S.footing.w / 2);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Foundation plan ${S.id}"><defs><pattern id="rd-h-${S.id}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#d8d4c8" stroke-width="1"/></pattern></defs>`;
    s += `<path d="${poly(G.inner)}" fill="url(#rd-h-${S.id})"/>`;
    s += `<path d="${poly(fo)}${poly(fi)}" fill="none" stroke="#6b7080" stroke-dasharray="5 4" stroke-width="1"/>`;
    s += `<path d="${poly(S.outer)}${poly(G.inner)}" fill="#3a3d46" fill-rule="evenodd"/>`;
    const y0 = Math.min(...ys), y1 = maxY;
    S.inner.forEach((w) => { const ft = S.wall.t; s += `<rect x="${X(w.x - w.fw / 2)}" y="${Y(y1 - ft / 2 - S.footing.w / 2)}" width="${w.fw * k}" height="${(y1 - y0 - 2 * (ft / 2 + S.footing.w / 2)) * k}" fill="none" stroke="#6b7080" stroke-dasharray="5 4"/><rect x="${X(w.x - w.t / 2)}" y="${Y(y1 - ft)}" width="${w.t * k}" height="${(y1 - y0 - 2 * ft) * k}" fill="#3a3d46"/>`; });
    S.pads.forEach((p) => { s += `<rect x="${X(p.x - p.w / 2)}" y="${Y(p.y + p.w / 2)}" width="${p.w * k}" height="${p.w * k}" fill="none" stroke="#6b7080" stroke-dasharray="5 4"/><rect x="${X(p.x - p.col / 2)}" y="${Y(p.y + p.col / 2)}" width="${p.col * k}" height="${p.col * k}" fill="#17181c"/>`; });
    s += `<text x="${X(maxX / 2)}" y="${m - 14}" font-size="12" text-anchor="middle" fill="#5d6170">${maxX}'-0" outside face</text><text x="${m - 14}" y="${Y(maxY / 2)}" font-size="12" text-anchor="middle" fill="#5d6170" transform="rotate(-90 ${m - 14} ${Y(maxY / 2)})">${maxY}'-0"</text>`;
    G.el.forEach((e) => { if (e.type === "wall" || e.type === "pad" || e.type === "slab") { const p = e.type === "wall" ? [e.c[0] + 2.6 * e.n[0], e.c[1] + 2.6 * e.n[1]] : e.c; s += `<text x="${X(p[0])}" y="${Y(p[1]) + (e.type === "pad" ? 22 + (S.id === "S-902" ? 6 : 0) : 4)}" font-size="10" text-anchor="middle" fill="#2f5bea">${e.id.replace(S.id + "-", "")}</text>`; } });
    if (sc) {
      sc.matched.filter((x) => x.g.sheet === S.id).forEach((x) => (s += `<circle cx="${X(+x.r.x)}" cy="${Y(+x.r.y)}" r="5" fill="${Math.abs(x.err) > 0.05 ? "#8a5a00" : "#1f7a4d"}" opacity=".85"><title>${x.g.id}: ${(+x.r.cy).toFixed(2)} CY vs ${x.g.cy.toFixed(2)} CY</title></circle>`));
      sc.missed.filter((g) => g.sheet === S.id).forEach((g) => (s += `<circle cx="${X(g.c[0])}" cy="${Y(g.c[1])}" r="11" fill="none" stroke="#b3261e" stroke-width="2.5"><title>missed ${g.id}</title></circle>`));
      sc.extra.filter((r) => r.sheet === S.id).forEach((r) => (s += `<path d="M${X(+r.x) - 6},${Y(+r.y) - 6}L${X(+r.x) + 6},${Y(+r.y) + 6}M${X(+r.x) + 6},${Y(+r.y) - 6}L${X(+r.x) - 6},${Y(+r.y) + 6}" stroke="#b3261e" stroke-width="2.5"><title>extra ${esc(r.type)}</title></path>`));
    }
    return s + "</svg>";
  }

  const lines = (arr) => "[\n" + arr.map((x) => " " + JSON.stringify(x)).join(",\n") + "\n]";
  const f2 = (x) => x.toFixed(2), sgn = (x) => (x > 0 ? "+" : "") + (100 * x).toFixed(1) + "%";
  function render() {
    const $ = (s) => document.querySelector(s);
    const names = Object.keys(RELEASES); let cur = names[0], sheet = SHEETS[0].id, last = null;
    $("#rd-gold").innerHTML = `<div class="tablewrap"><table><tr><th>Element</th><th>Type</th><th>Centre (ft)</th><th>Length / area</th><th>Gold CY</th></tr>${GOLD.map((g) => `<tr><td class="mono">${g.id}</td><td>${g.type}</td><td class="mono">${f2(g.c[0])}, ${f2(g.c[1])}</td><td class="mono">${g.len ? f2(g.len) + " ft" : g.area ? f2(g.area) + " sq ft" : ""}</td><td class="mono">${f2(g.cy)}</td></tr>`).join("")}</table></div>`;
    const stabs = $("#rd-sheets"), tabs = $("#rd-tabs"), ta = $("#rd-ta"), out = $("#rd-out");
    const drawSheet = () => { stabs.innerHTML = SHEETS.map((S) => `<button class="${S.id === sheet ? "on" : ""}" data-s="${S.id}">${S.id} · ${esc(S.name)}</button>`).join(""); [...stabs.children].forEach((b) => (b.onclick = () => { sheet = b.dataset.s; drawSheet(); }));
      const S = SHEETS.find((x) => x.id === sheet); $("#rd-plan").innerHTML = draw(S, last) + `<div class="note small">Walls ${Math.round(S.wall.t * 12)}" thick × ${S.wall.h}' high on ${S.footing.w * 12}" × ${S.footing.d * 12}" strip footings · pads ${S.pads.map((p) => `${p.w}'×${p.w}'×${p.d * 12}"`)[0]} · columns ${Math.round(S.pads[0].col * 12)}" square × ${S.pads[0].colH}' · slab ${Math.round(S.slab * 12)}"${S.inner.length ? ` · interior wall ${S.inner[0].t * 12}" on a ${S.inner[0].fw * 12}" footing` : ""}. Green: found · amber: found, quantity off by more than 5% · red ring: missed · red cross: extra.</div>`; };
    const show = () => { tabs.innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = cur === "Paste my own" ? JSON.stringify([{ sheet: "S-901", type: "slab", x: 20, y: 14, cy: 0 }], null, 1) : lines(RELEASES[cur]); show(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (!Array.isArray(rel)) throw new Error("expected a JSON array of elements"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = score(rel); last = s; drawSheet();
      out.innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Missed elements</div><div class="stat" style="color:${s.missed.length ? "var(--bad)" : "var(--good)"}">${s.missed.length} <small>of ${GOLD.length}</small></div><div class="note">${s.missed.map((g) => g.id).join(", ") || "none"}</div></div>
        <div class="card"><div class="label">Extra elements</div><div class="stat" style="color:${s.extra.length ? "var(--bad)" : "var(--good)"}">${s.extra.length}</div><div class="note">Counted with no matching element on the plan.</div></div>
        <div class="card"><div class="label">Total concrete</div><div class="stat">${f2(s.relCy)} <small>CY vs ${f2(s.goldCy)}</small></div><div class="note">${sgn((s.relCy - s.goldCy) / s.goldCy)} on the bid quantity.</div></div></div>
        <div class="tablewrap" style="margin-top:14px"><table><tr><th>Type</th><th>Found</th><th>Missed</th><th>Extra</th><th>Gold CY</th><th>Release CY</th><th>Total error</th><th>Mean error per found element</th></tr>${s.perType.map((p) => `<tr><td>${p.ty}</td><td class="mono">${p.found}/${p.n}</td><td class="mono">${p.missed || ""}</td><td class="mono">${p.extra || ""}</td><td class="mono">${f2(p.goldCy)}</td><td class="mono">${f2(p.relCy)}</td><td><span class="pill ${Math.abs(p.totErr) <= 0.03 ? "good" : Math.abs(p.totErr) <= 0.1 ? "warn" : "bad"}">${sgn(p.totErr)}</span></td><td class="mono">${p.mape == null ? "" : (100 * p.mape).toFixed(1) + "%"}</td></tr>`).join("")}</table></div>
        ${s.bad.length ? `<div class="note small" style="margin-top:8px">Found but off by more than 5%: ${s.bad.map((x) => `${x.g.id} (${sgn(x.err)})`).join(", ")}</div>` : ""}`;
    };
    ta.value = lines(RELEASES[cur]); show(); run(); $("#rd-go").onclick = run;
  }
  window.addEventListener("DOMContentLoaded", render);
})();
