/* 3D mockup artwork placement test set (demo). Products are modelled as flat print layouts (panels, seams and folds
   in cm), designs as placed artwork with an opaque area, a soft shadow, a stroke width and an ink colour. A reference
   placement gives where the artwork must sit and how it must look; two synthetic renderer releases are scored.
   All products, designs and colours are invented geometry. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Flat layouts in cm. Faces are rectangles; seams and folds are segments where faces meet or panels are joined.
  const TORSO = [{ id: "left side", x: 0, y: 0, w: 8, h: 72 }, { id: "front", x: 8, y: 0, w: 52, h: 72 }, { id: "right side", x: 60, y: 0, w: 8, h: 72 }, { id: "back", x: 68, y: 0, w: 52, h: 72 }];
  const SIDE_SEAMS = [{ x1: 8, y1: 0, x2: 8, y2: 72 }, { x1: 60, y1: 0, x2: 60, y2: 72 }, { x1: 68, y1: 0, x2: 68, y2: 72 }];
  const PRODUCTS = {
    tee: { name: "Crew-neck T-shirt", faces: TORSO, seams: SIDE_SEAMS },
    hoodie: { name: "Pullover hoodie", faces: TORSO, seams: SIDE_SEAMS.concat([{ x1: 16, y1: 48, x2: 52, y2: 48, label: "pocket seam" }]) },
    box: { name: "Mailer box", faces: [{ id: "left flap", x: 0, y: 0, w: 8, h: 22 }, { id: "top", x: 8, y: 0, w: 30, h: 22 }, { id: "right flap", x: 38, y: 0, w: 8, h: 22 }, { id: "front", x: 8, y: 22, w: 30, h: 8 }],
      seams: [{ x1: 8, y1: 0, x2: 8, y2: 22 }, { x1: 38, y1: 0, x2: 38, y2: 22 }, { x1: 8, y1: 22, x2: 38, y2: 22 }] },
  };

  // Colour: sRGB to CIELAB (D65) and Delta E 1976.
  const lin = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  function lab(rgb) {
    const [r, g, b] = rgb, X = 0.4124 * r + 0.3576 * g + 0.1805 * b, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = 0.0193 * r + 0.1192 * g + 0.9505 * b;
    const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116), fx = f(X / 0.95047), fy = f(Y), fz = f(Z / 1.08883);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  const luminance = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];

  // Renderer: bug switches model the faults of each synthetic release.
  function place(c, bug) {
    bug = bug || {};
    const P = PRODUCTS[c.product], F = P.faces.find((f) => f.id === c.face);
    const tx = F.x + F.w / 2 + (c.dx || 0), ty = F.y + F.h / 2 + (c.dy || 0);
    const shift = bug.centreCanvas ? (c.shadow || 0) / 2 : 0; // centring the whole canvas pushes the opaque art up
    let r = { x1: tx - c.w / 2, y1: ty - c.h / 2 - shift, x2: tx + c.w / 2, y2: ty + c.h / 2 - shift };
    if (c.clip && !bug.noClip) r = { x1: Math.max(r.x1, F.x), y1: Math.max(r.y1, F.y), x2: Math.min(r.x2, F.x + F.w), y2: Math.min(r.y2, F.y + F.h) };
    const faces = P.faces.filter((f) => Math.min(r.x2, f.x + f.w) > Math.max(r.x1, f.x) && Math.min(r.y2, f.y + f.h) > Math.max(r.y1, f.y)).map((f) => f.id);
    const seams = P.seams.filter((s) => (s.x1 === s.x2 ? s.x1 > r.x1 && s.x1 < r.x2 && Math.min(r.y2, s.y2) > Math.max(r.y1, s.y1) : s.y1 > r.y1 && s.y1 < r.y2 && Math.min(r.x2, s.x2) > Math.max(r.x1, s.x1))).length;
    const ss = bug.noSupersample ? 1 : 4, px = c.stroke / 10 * c.pxPerCm;
    const ink = lin(c.ink), garment = lin(c.garment), dark = luminance(garment) < 0.18;
    let out = ink.slice();
    if (dark && bug.noUnderbase) out = out.map((v, i) => v * garment[i]);
    if (bug.noWhiteBalance) out = out.map((v, i) => v * c.light[i]);
    return { rect: r, out: { faces, seams_crossed: seams, centre_offset_cm: +(shift).toFixed(2), line_breaks: px * ss < 1, colour_dE: +dE(ink, out).toFixed(2) }, px, dark };
  }

  const NEUTRAL = [1, 1, 1], WARM = [1, 0.93, 0.8];
  const DESIGNS = [
    { id: "m01", tags: ["simple centred"], title: "Centred logo on a white T-shirt front", product: "tee", face: "front", w: 20, h: 20, stroke: 3, pxPerCm: 12, ink: "#1F4E8C", garment: "#F7F7F5", light: NEUTRAL },
    { id: "m02", tags: ["seam and fold crossings"], title: "Artwork across the hoodie pocket seam", product: "hoodie", face: "front", dy: 10, w: 30, h: 24, stroke: 2, pxPerCm: 12, ink: "#2E7D4F", garment: "#D9D9D6", light: NEUTRAL },
    { id: "m03", tags: ["seam and fold crossings"], title: "Wide chest print meant to run over both side seams", product: "tee", face: "front", w: 64, h: 14, stroke: 2, pxPerCm: 10, ink: "#B23A48", garment: "#F7F7F5", light: WARM },
    { id: "m04", tags: ["seam and fold crossings"], title: "Box artwork running over the top to front fold", product: "box", face: "top", dy: 6, w: 20, h: 16, stroke: 1.5, pxPerCm: 20, ink: "#E07A1F", garment: "#C8A97E", light: NEUTRAL },
    { id: "m05", tags: ["transparent edges"], title: "Transparent PNG with a 4 cm soft shadow, centred", product: "tee", face: "front", w: 18, h: 18, shadow: 4, stroke: 2, pxPerCm: 12, ink: "#3B3B98", garment: "#F7F7F5", light: NEUTRAL },
    { id: "m06", tags: ["thin lines"], title: "Line drawing with 0.5 mm strokes at preview size", product: "tee", face: "front", w: 24, h: 30, stroke: 0.5, pxPerCm: 14, ink: "#202020", garment: "#F7F7F5", light: NEUTRAL },
    { id: "m07", tags: ["back-only placement"], title: "Back print 56 cm wide, back only", product: "hoodie", face: "back", w: 56, h: 30, clip: true, stroke: 2, pxPerCm: 10, ink: "#5A2A82", garment: "#D9D9D6", light: NEUTRAL },
    { id: "m08", tags: ["dark garments"], title: "Red print on a black hoodie, studio light", product: "hoodie", face: "front", dy: -8, w: 22, h: 12, stroke: 2, pxPerCm: 12, ink: "#C8102E", garment: "#1A1A1C", light: NEUTRAL },
    { id: "m09", tags: ["dark garments"], title: "Yellow print on a black T-shirt, warm scene light", product: "tee", face: "front", w: 24, h: 24, stroke: 2, pxPerCm: 12, ink: "#F2C230", garment: "#141414", light: WARM },
    { id: "m10", tags: ["simple centred"], title: "Centred logo on a mailer box top", product: "box", face: "top", w: 12, h: 8, stroke: 2, pxPerCm: 20, ink: "#0F5257", garment: "#C8A97E", light: NEUTRAL },
    { id: "m11", tags: ["back-only placement", "simple centred"], title: "Small back print that fits the back panel", product: "tee", face: "back", w: 30, h: 36, clip: true, stroke: 2, pxPerCm: 10, ink: "#1F4E8C", garment: "#F7F7F5", light: WARM },
  ];
  const GOLD = Object.fromEntries(DESIGNS.map((c) => [c.id, place(c)]));
  const CASES = DESIGNS.map((c) => ({ id: c.id, title: c.title, tags: c.tags, d: c, expected: GOLD[c.id].out }));
  const FIELDS = [
    { key: "faces", label: "Panels covered", type: "set", critical: true },
    { key: "seams_crossed", label: "Seams or folds crossed", type: "num" },
    { key: "centre_offset_cm", label: "Centre offset (cm)", type: "num", tol: 0.05 },
    { key: "line_breaks", label: "Thin lines break up", type: "bool" },
    { key: "colour_dE", label: "Colour shift (Delta E)", type: "num", tol: 2, critical: true },
  ];
  const rel = (bug) => Object.fromEntries(DESIGNS.map((c) => [c.id, place(c, bug).out]));
  const RELEASES = {
    "Mockup renderer release A (synthetic)": rel({ centreCanvas: true, noClip: true, noSupersample: true, noWhiteBalance: true }),
    "Mockup renderer release B (synthetic)": rel({ noUnderbase: true }),
  };

  function layoutSvg(c) {
    const P = PRODUCTS[c.product], s = c.product === "box" ? 6 : 2.4;
    const minX = Math.min.apply(null, P.faces.map((f) => f.x)), maxX = Math.max.apply(null, P.faces.map((f) => f.x + f.w)), maxY = Math.max.apply(null, P.faces.map((f) => f.y + f.h));
    const W = (maxX - minX) * s + 2, H = maxY * s + 2, X = (v) => (v - minX) * s + 1, Y = (v) => v * s + 1;
    const g = GOLD[c.id].rect;
    let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Flat layout with the expected artwork area">`;
    P.faces.forEach((f) => (svg += `<rect x="${X(f.x)}" y="${Y(f.y)}" width="${f.w * s}" height="${f.h * s}" fill="${c.garment}" stroke="#888" stroke-width="0.6"/><text x="${X(f.x) + 3}" y="${Y(f.y) + 10}" font-size="8" fill="${luminance(lin(c.garment)) < 0.18 ? "#dddddd" : "#333333"}">${esc(f.id)}</text>`));
    P.seams.forEach((m) => (svg += `<line x1="${X(m.x1)}" y1="${Y(m.y1)}" x2="${X(m.x2)}" y2="${Y(m.y2)}" stroke="#d04020" stroke-width="1.2" stroke-dasharray="3 2"/>`));
    svg += `<rect x="${X(Math.max(g.x1, minX))}" y="${Y(Math.max(g.y1, 0))}" width="${(Math.min(g.x2, maxX) - Math.max(g.x1, minX)) * s}" height="${(Math.min(g.y2, maxY) - Math.max(g.y1, 0)) * s}" fill="${c.ink}" fill-opacity="0.75" stroke="#000" stroke-width="0.8"/>`;
    return svg + "</svg>";
  }
  const renderInput = (c) => { const d = c.d, g = GOLD[c.id];
    return `<div class="small"><b>${esc(PRODUCTS[d.product].name)}</b>, placed on the ${esc(d.face)} panel · artwork ${d.w} x ${d.h} cm${d.shadow ? `, plus a ${d.shadow} cm soft shadow` : ""}${d.clip ? " · placement: this panel only" : ""} · stroke ${d.stroke} mm = ${g.px.toFixed(2)} px at ${d.pxPerCm} px/cm · ink <span class="mono">${d.ink}</span> on <span class="mono">${d.garment}</span>${g.dark ? " (dark, needs an underbase)" : ""} · scene light ${d.light === WARM ? "warm" : "neutral"}</div>
      <div style="margin:6px 0">${layoutSvg(d)}</div><div class="small note">Expected artwork area on the flat layout; dashed lines are seams and folds.</div>`; };

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("amk-rules").innerHTML = `<ul class="small" style="margin:0;padding-left:18px">
      <li>Centring uses the opaque part of the artwork, not the transparent canvas around a soft shadow.</li>
      <li>A placement marked for one panel is clipped to that panel and never wraps onto the next one.</li>
      <li>A stroke must stay continuous at preview size: the reference renders at 4 samples per pixel, so a stroke of at least 0.25 px survives.</li>
      <li>The preview should match the print file: colour shift is Delta E 1976 in CIELAB (D65) between the ink and the rendered colour, accepted up to 2. Dark garments (relative luminance under 0.18) get a white underbase; the scene light is white-balanced out.</li></ul>`;
    ReleaseScorer.mount({ mount: "amk-scorer", slug: "amosmind-mockup-placement", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Wrong panels or wrong colour", criticalNote: "The two faults most likely to make a preview disagree with the printed product." });
  });
})();
