/* Site rule test set (demo). Nine synthetic parcels under two invented rulebooks that stand in for Austin and
   San Diego, the zoning, setbacks, buildable footprint and maximum units computed from the rulebook with the section
   that controls the unit count, and two synthetic site-answer releases scored field by field with the shared scorer.
   The rulebooks, sections and parcels are invented; none of the numbers are taken from either city's code.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // ---- two invented rulebooks (placeholders shaped like a zoning code) ----
  const BOOKS = {
    "TX-demo": { stands: "Austin", corner: { street_side: 15, sec: "TXD 3.1" }, substandard: { below: 2500, units: 1, sec: "TXD 3.4" },
      overlays: { CO: { name: "Corridor overlay", front: 5, bonus: 1.5, sec: "TXD 4.2" } },
      zones: { "R-A": { front: 25, side: 5, rear: 10, per: 1000, cap: 3, sec: "TXD 2.1" }, "R-B": { front: 15, side: 5, rear: 10, per: 800, cap: null, sec: "TXD 2.2" } } },
    "CA-demo": { stands: "San Diego", corner: { street_side: 10, sec: "CAD 2.3" }, split: { sec: "CAD 3.2" },
      overlays: { TPO: { name: "Transit priority overlay", bonus: 2, sec: "CAD 4.1" } },
      zones: { "SF-7": { front: 15, side: 4, rear: 13, per: 2500, cap: 2, sec: "CAD 1.1" }, "MF-29": { front: 10, side: 5, rear: 15, per: 1500, cap: null, sec: "CAD 1.4" } } },
  };
  // Parcels: rectangular lots, width along the street x depth. A split lot lists zones from the street back.
  const P = (id, book, zone, w, d, opts) => ({ id, book, zone, w, d, ...(opts || {}) });
  const PARCELS = [
    P("TX-901", "TX-demo", "R-A", 50, 120, { tags: ["clean"] }),
    P("TX-902", "TX-demo", "R-A", 60, 110, { corner: true, tags: ["corner lot"], why: "A corner lot has a street-side yard, wider than an interior side yard." }),
    P("TX-903", "TX-demo", "R-A", 30, 80, { tags: ["small lot"], why: "Density alone allows 2 units; the small-lot rule caps it at 1." }),
    P("TX-904", "TX-demo", "R-B", 70, 140, { overlay: "CO", tags: ["overlay"], why: "The overlay changes the front setback and the unit count, and its section controls." }),
    P("TX-905", "TX-demo", "R-B", 50, 100, { tags: ["clean"] }),
    P("CA-901", "CA-demo", "SF-7", 50, 100, { tags: ["clean"] }),
    P("CA-902", "CA-demo", "MF-29", 75, 120, { corner: true, tags: ["corner lot"], why: "This rulebook's street-side yard is 10 ft, not the 15 ft of the other one." }),
    P("CA-903", "CA-demo", "MF-29", 60, 150, { overlay: "TPO", tags: ["overlay"] }),
    P("CA-904", "CA-demo", ["SF-7", "MF-29"], 50, 140, { splitAt: 60, tags: ["split-zoned"], why: "Front setbacks follow the zone at the street, the rear setback the zone at the back, and units are counted per part." }),
  ];
  // ---- the rule engine; bugs make it stand in for a faulty release ----
  function answer(p, bugs) {
    bugs = bugs || {};
    const B = BOOKS[p.book], split = Array.isArray(p.zone) && !bugs.splitAsFront;
    const zs = Array.isArray(p.zone) ? p.zone : [p.zone], Z = B.zones[zs[0]], Zr = split ? B.zones[zs[zs.length - 1]] : Z;
    const area = p.w * p.d, ov = p.overlay && !bugs.noOverlay ? B.overlays[p.overlay] : null;
    let front = Z.front, side = Z.side, rear = Zr.rear, sec = Z.sec, units;
    if (ov && ov.front !== undefined) front = ov.front;
    const dens = (z, a) => { const u = Math.floor(a / z.per); return z.cap ? Math.min(z.cap, u) : u; };
    if (split) { units = dens(Z, p.w * p.splitAt) + dens(Zr, p.w * (p.d - p.splitAt)); sec = B.split.sec; }
    else units = dens(Z, area);
    if (ov && ov.bonus) { units = Math.floor(units * ov.bonus); if (!(bugs.citeBaseCO && p.overlay === "CO")) sec = ov.sec; }
    if (B.substandard && area < B.substandard.below && !bugs.noSubstandard) { units = Math.min(units, B.substandard.units); sec = B.substandard.sec; }
    const out = { zone: zs.join(" / "), front_ft: front, side_ft: side, rear_ft: rear };
    let ss = side;
    if (p.corner) { ss = bugs.cornerOtherBook ? BOOKS["TX-demo"].corner.street_side : B.corner.street_side; out.street_side_ft = ss; }
    out.buildable_sf = Math.max(0, (p.w - side - ss) * (p.d - front - rear));
    out.max_units = units; out.section = sec;
    return out;
  }
  const CASES = PARCELS.map((p) => ({ id: p.id, title: `${p.book} parcel, ${p.w} × ${p.d} ft${p.corner ? ", corner" : ""}${p.overlay ? ", " + BOOKS[p.book].overlays[p.overlay].name : ""}${Array.isArray(p.zone) ? ", split-zoned" : ""}`, tags: [p.book, ...p.tags], why: p.why, p, expected: answer(p) }));
  const FIELDS = [
    { key: "zone", label: "Zone", type: "label" },
    { key: "front_ft", label: "Front setback (ft)", type: "num" },
    { key: "side_ft", label: "Interior side setback (ft)", type: "num" },
    { key: "street_side_ft", label: "Street-side setback (ft)", type: "num" },
    { key: "rear_ft", label: "Rear setback (ft)", type: "num" },
    { key: "buildable_sf", label: "Buildable footprint (sq ft)", type: "num", tol: 1 },
    { key: "max_units", label: "Maximum units", type: "num", critical: true },
    { key: "section", label: "Controlling section", type: "label" },
  ];
  const rel = (bugs) => Object.fromEntries(PARCELS.map((p) => [p.id, answer(p, bugs)]));
  const RELEASES = {
    "Site answers v1 (synthetic)": rel({ noSubstandard: true, noOverlay: true, splitAsFront: true }),
    "Site answers v2 (synthetic)": rel({ noSubstandard: true, citeBaseCO: true, cornerOtherBook: true }),
  };
  // ---- drawing of one parcel: lot, setbacks, buildable envelope ----
  function lot(c) {
    const p = c.p, e = c.expected, S = Math.min(150 / p.w, 170 / p.d), W = p.w * S, D = p.d * S, ox = 30, oy = 18;
    const ss = e.street_side_ft !== undefined ? e.street_side_ft : e.side_ft;
    let s = `<svg viewBox="0 0 ${W + 70} ${D + 44}" width="${Math.round(W + 70)}" style="max-width:100%;float:right;margin:0 0 6px 12px" role="img" aria-label="Lot and buildable area">`;
    s += `<rect x="${ox}" y="${oy}" width="${W}" height="${D}" fill="#f4f3ee" stroke="#17181c"/>`;
    if (p.splitAt) s += `<line x1="${ox}" x2="${ox + W}" y1="${oy + D - p.splitAt * S}" y2="${oy + D - p.splitAt * S}" stroke="#8a5a00" stroke-dasharray="4 3"/><text x="${ox + W + 4}" y="${oy + D - p.splitAt * S - 4}" font-size="9" fill="#8a5a00">zone line</text>`;
    s += `<rect x="${ox + e.side_ft * S}" y="${oy + e.rear_ft * S}" width="${(p.w - e.side_ft - ss) * S}" height="${(p.d - e.front_ft - e.rear_ft) * S}" fill="#e8eefe" stroke="#2f5bea"/>`;
    s += `<text x="${ox + W / 2}" y="${oy + D + 14}" font-size="10" text-anchor="middle" fill="#5d6170">street · front ${e.front_ft} ft</text><text x="${ox + W / 2}" y="${oy - 6}" font-size="10" text-anchor="middle" fill="#5d6170">rear ${e.rear_ft} ft</text>`;
    if (p.corner) s += `<text x="${ox + W + 6}" y="${oy + D / 2}" font-size="10" fill="#5d6170" transform="rotate(90 ${ox + W + 6} ${oy + D / 2})" text-anchor="middle">side street · ${ss} ft</text>`;
    return s + `<text x="${ox + W / 2}" y="${oy + D / 2 + 4}" font-size="11" text-anchor="middle" fill="#2f5bea">${e.buildable_sf.toLocaleString("en-US")} sf</text></svg>`;
  }
  const renderInput = (c) => { const p = c.p, B = BOOKS[p.book]; return `${lot(c)}<b>${esc(c.id)}</b> · ${esc(c.title)}<div class="small">Lot area ${(p.w * p.d).toLocaleString("en-US")} sq ft · zone ${esc(Array.isArray(p.zone) ? p.zone.join(" (front " + p.splitAt + " ft) / ") + " (rest)" : p.zone)}${p.overlay ? " · " + esc(B.overlays[p.overlay].name) : ""}</div><div style="clear:both"></div>`; };
  window.addEventListener("DOMContentLoaded", () => {
    const zrow = (book, z, r) => `<tr><td>${book}</td><td class="mono">${z}</td><td class="mono">${r.front} / ${r.side} / ${r.rear}</td><td class="small">1 unit per ${r.per.toLocaleString("en-US")} sq ft${r.cap ? `, at most ${r.cap}` : ""}</td><td class="mono">${r.sec}</td></tr>`;
    document.getElementById("cd-rules").innerHTML = `<div class="tablewrap"><table><tr><th>Rulebook</th><th>Zone</th><th>Front / side / rear (ft)</th><th>Density</th><th>Section</th></tr>${Object.entries(BOOKS).flatMap(([b, B]) => Object.entries(B.zones).map(([z, r]) => zrow(b, z, r))).join("")}</table></div>
      <ul class="small" style="margin:10px 0 0;padding-left:18px"><li>TX-demo: a corner lot takes a ${BOOKS["TX-demo"].corner.street_side} ft street-side yard (TXD 3.1). A lot under 2,500 sq ft gets at most 1 unit (TXD 3.4). The Corridor overlay sets the front yard to 5 ft and multiplies units by 1.5, rounded down (TXD 4.2).</li>
      <li>CA-demo: a corner lot takes a ${BOOKS["CA-demo"].corner.street_side} ft street-side yard (CAD 2.3). The Transit priority overlay doubles units (CAD 4.1). On a split-zoned lot, front and side yards follow the zone at the street, the rear yard the zone at the back, and units are counted per zone part and added (CAD 3.2).</li>
      <li>Buildable footprint is the lot minus all setbacks. The controlling section is the last rule that changed the unit count.</li></ul>`;
    ReleaseScorer.mount({ mount: "cd-scorer", slug: "cedar-site-rules", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Wrong unit count", criticalNote: "The number that decides whether a site pencils." });
  });
})();
