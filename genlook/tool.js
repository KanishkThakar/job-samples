/* Virtual try-on quality test set (demo). Twelve product and shopper pairs from an invented fashion store, with hard
   cases planted on purpose: striped tops on photos taken from above and below, garments on shopper photos taken in
   warm indoor light, a cropped jacket and a long coat, product photos shot on a mannequin with a size label or neck
   form showing, crossed arms that hide the waist, an odd pose that should still work, and a clean pair. No photos or
   likenesses of people are used: each shopper is an invented measurement profile plus a short description of the
   photo (light, camera tilt, pose), and each garment is an invented size chart, colour and pattern. Each try-on build
   is a set of settings that turns a pair into a structured try-on (size row, anchor point, rendered length, colour,
   stripe curve, leftover mannequin parts). The hand mark is computed with exact fit maths and every output is checked
   for colour shifts, pattern errors, wrong lengths and failed placements. All data is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Colour maths: sRGB transfer curve, linear sRGB to CIELAB (D65), CIE76 colour difference.
  const s2l = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const l2s = (v) => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
  const hexLin = (h) => [1, 3, 5].map((i) => s2l(parseInt(h.slice(i, i + 2), 16) / 255));
  const linHex = (c) => "#" + c.map((v) => Math.round(255 * l2s(v)).toString(16).padStart(2, "0")).join("");
  function lab(c) {
    const X = (0.4124564 * c[0] + 0.3575761 * c[1] + 0.1804375 * c[2]) / 0.95047, Y = 0.2126729 * c[0] + 0.7151522 * c[1] + 0.072175 * c[2], Z = (0.0193339 * c[0] + 0.119192 * c[1] + 0.9503041 * c[2]) / 1.08883;
    const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116), fx = f(X), fy = f(Y), fz = f(Z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  const dE = (p, q) => { const a = lab(p), b = lab(q); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };

  // Invented garments from an invented store. Size charts in cm: chest = garment chest circumference,
  // waist = garment waist (bottoms), len = length from the high point of the shoulder (tops, dresses, outerwear)
  // or from the waistband (bottoms). anchor: where the garment sits on the body.
  const SIZES = ["XS", "S", "M", "L", "XL"];
  const GARMENTS = {
    breton: { name: "Breton stripe tee", cat: "tee", colour: "#f1ece0", stripes: "horizontal navy stripes, 2 cm apart", photo: "flat lay", anchor: "shoulder", chart: { chest: [88, 94, 100, 106, 112], len: [64, 66, 68, 70, 72] } },
    knit: { name: "Oversized stripe knit", cat: "knit", colour: "#e7dfcf", stripes: "horizontal rust stripes, 3 cm apart", photo: "flat lay", anchor: "shoulder", chart: { chest: [112, 118, 124, 130, 136], len: [64, 65, 66, 67, 68] } },
    midi: { name: "Dark midi dress", cat: "dress", colour: "#1f2433", photo: "flat lay", anchor: "shoulder", chart: { chest: [84, 90, 96, 102, 108], len: [116, 118, 120, 122, 124] } },
    blouse: { name: "Cream satin blouse", cat: "blouse", colour: "#efe3cc", photo: "flat lay", anchor: "shoulder", chart: { chest: [90, 96, 102, 108, 114], len: [62, 63, 64, 65, 66] } },
    cropped: { name: "Cropped denim jacket", cat: "jacket", colour: "#5a7aa6", photo: "flat lay", anchor: "shoulder", chart: { chest: [92, 98, 104, 110, 116], len: [44, 45, 46, 47, 48] } },
    coat: { name: "Long wool coat", cat: "coat", colour: "#8a6f55", photo: "flat lay", anchor: "shoulder", chart: { chest: [100, 106, 112, 118, 124], len: [106, 108, 110, 112, 114] } },
    blazer: { name: "Tailored blazer", cat: "blazer", colour: "#2e3b35", photo: "on a mannequin, size label showing at the neck", mannequin: "size label", anchor: "shoulder", chart: { chest: [92, 98, 104, 110, 116], len: [70, 71, 72, 73, 74] } },
    shirtdress: { name: "Linen shirt dress", cat: "shirt dress", colour: "#c9b79c", photo: "on a mannequin, neck form showing", mannequin: "neck form", anchor: "shoulder", chart: { chest: [94, 100, 106, 112, 118], len: [100, 102, 104, 106, 108] } },
    skirt: { name: "Pleated midi skirt", cat: "skirt", colour: "#7a2e3a", photo: "flat lay", anchor: "waist", chart: { waist: [64, 70, 76, 82, 88], len: [70, 71, 72, 73, 74] } },
    trousers: { name: "Wide-leg trousers", cat: "trousers", colour: "#3d3a36", photo: "flat lay", anchor: "waist", chart: { waist: [64, 70, 76, 82, 88], len: [100, 102, 104, 106, 108] } },
    plain: { name: "Plain cotton tee", cat: "tee", colour: "#3a6b4f", photo: "flat lay", anchor: "shoulder", chart: { chest: [88, 94, 100, 106, 112], len: [64, 66, 68, 70, 72] } },
  };
  // Invented measurement profiles (cm). s2w, s2h, s2k: high point of the shoulder down to the waist, hip and knee.
  const PROFILES = {
    "Profile 9A": { height: 168, chest: 92, waist: 76, hip: 98, s2w: 42, s2h: 62, s2k: 93 },
    "Profile 9B": { height: 160, chest: 86, waist: 70, hip: 94, s2w: 40, s2h: 59, s2k: 88 },
    "Profile 9C": { height: 175, chest: 90, waist: 78, hip: 96, s2w: 45, s2h: 65, s2k: 97 },
    "Profile 9D": { height: 165, chest: 96, waist: 82, hip: 104, s2w: 41, s2h: 61, s2k: 91 },
    "Profile 9E": { height: 158, chest: 98, waist: 88, hip: 108, s2w: 39, s2h: 58, s2k: 87 },
    "Profile 9F": { height: 172, chest: 100, waist: 90, hip: 106, s2w: 44, s2h: 64, s2k: 95 },
  };
  // Shopper photo light: linear RGB multipliers. The warm bulb cast is a simplified placeholder.
  const LIGHTS = { daylight: { name: "daylight by a window", c: [1, 1, 1] }, warm: { name: "warm indoor bulb", c: [1, 0.78, 0.5] } };
  // Poses: where the forearms sit relative to the waist, and whether the waist line is visible.
  const POSES = { down: { name: "arms down", waistVisible: true, forearm: 0 }, crossed: { name: "arms crossed over the waist", waistVisible: false, forearm: -6 }, hips: { name: "hands on hips", waistVisible: true, forearm: 0 } };
  const TEMPLATE = { tee: 68, knit: 66, dress: 118, blouse: 64, jacket: 64, coat: 90, blazer: 72, "shirt dress": 104, skirt: 72, trousers: 104 };

  // tilt: camera pitch in degrees, positive when the phone is held above and looking down.
  const PAIRS = [
    { id: "GN01", tag: "stripes and prints", g: "breton", p: "Profile 9A", size: "M", light: "daylight", tilt: 20, pose: "down" },
    { id: "GN02", tag: "stripes and prints", g: "breton", p: "Profile 9B", size: "S", light: "daylight", tilt: -15, pose: "down" },
    { id: "GN03", tag: "stripes and prints", g: "knit", p: "Profile 9C", size: "M", light: "daylight", tilt: 25, pose: "down" },
    { id: "GN04", tag: "warm light", g: "midi", p: "Profile 9A", size: "M", light: "warm", tilt: 0, pose: "down" },
    { id: "GN05", tag: "warm light", g: "blouse", p: "Profile 9B", size: "S", light: "warm", tilt: 0, pose: "down" },
    { id: "GN06", tag: "cropped and long cuts", g: "cropped", p: "Profile 9C", size: "M", light: "daylight", tilt: 0, pose: "down" },
    { id: "GN07", tag: "cropped and long cuts", g: "coat", p: "Profile 9F", size: "L", light: "daylight", tilt: 0, pose: "down" },
    { id: "GN08", tag: "mannequin shots", g: "blazer", p: "Profile 9D", size: "M", light: "daylight", tilt: 0, pose: "down" },
    { id: "GN09", tag: "mannequin shots", g: "shirtdress", p: "Profile 9E", size: "S", light: "daylight", tilt: 0, pose: "down" },
    { id: "GN10", tag: "crossed arms and odd poses", g: "skirt", p: "Profile 9A", size: "M", light: "daylight", tilt: 0, pose: "crossed" },
    { id: "GN11", tag: "crossed arms and odd poses", g: "trousers", p: "Profile 9D", size: "L", light: "daylight", tilt: 0, pose: "hips" },
    { id: "GN12", tag: "clean pair", g: "plain", p: "Profile 9F", size: "L", light: "daylight", tilt: 0, pose: "down" },
  ];
  const TAGS = [...new Set(PAIRS.map((x) => x.tag))];
  const TOL = { colour: 5, sag: 1.5, len: 2, place: 2 };
  const rad = (d) => (d * Math.PI) / 180;

  // Hand mark, computed with exact fit maths.
  function handMark(x) {
    const G = GARMENTS[x.g], P = PROFILES[x.p], si = SIZES.indexOf(x.size);
    const anchor = G.anchor === "waist" ? P.s2w : 0, len = G.chart.len[si];
    const m = { anchor, len, hem: anchor + len, colour: hexLin(G.colour), noParts: true };
    // A horizontal stripe on a garment of circumference C, seen at camera pitch t, has its front arc sag C/(2π)·sin(t).
    if (G.stripes) m.sag = (G.chart.chest[si] / (2 * Math.PI)) * Math.sin(rad(x.tilt));
    if (G.chart.chest) m.ease = G.chart.chest[si] - P.chest; else m.ease = G.chart.waist[si] - P.waist;
    return m;
  }
  // Where a point lands relative to the nearest landmark.
  function lands(cm, P) {
    const L = [["shoulder point", 0], ["waist", P.s2w], ["hip", P.s2h], ["knee", P.s2k]].map(([n, v]) => [n, v, cm - v]).sort((a, b) => Math.abs(a[2]) - Math.abs(b[2]) || a[1] - b[1])[0];
    const d = Math.round(L[2] * 10) / 10;
    return d === 0 ? `at the ${L[0]}` : `${Math.abs(d)} cm ${d > 0 ? "below" : "above"} the ${L[0]}`;
  }

  // Try-on builds: settings that turn a pair into a structured try-on.
  const BUILDS = {
    "Try-on build 1": { len: "template", colour: "twice", curve: "abs", radius: "garment", parts: "keep", waist: "forearm" },
    "Try-on build 2": { len: "selected", colour: "once", curve: "signed", radius: "shopper", parts: "strip", waist: "forearm" },
  };
  const REF = { len: "selected", colour: "once", curve: "signed", radius: "garment", parts: "strip", waist: "flag" };
  const OPTIONS = {
    len: [["selected", "chart length of the selected size"], ["sample", "chart length of the sample size (M)"], ["template", "one template length per category"]],
    colour: [["once", "relight the garment to the photo once"], ["twice", "relight, then grade the whole image to the photo light"], ["none", "keep the product photo's light"]],
    curve: [["signed", "stripe curve follows the camera tilt"], ["abs", "stripe curve always bends down"]],
    radius: [["garment", "curve radius from the garment chest"], ["shopper", "curve radius from the shopper chest"]],
    parts: [["strip", "remove mannequin parts and labels"], ["keep", "keep the product photo as cut out"]],
    waist: [["flag", "waist hidden: ask for a new photo"], ["forearm", "waist hidden: use the forearm line"]],
  };
  const OPT_LABEL = { len: "Length", colour: "Colour", curve: "Stripe direction", radius: "Stripe radius", parts: "Mannequin parts", waist: "Hidden waist" };
  const custom = Object.assign({}, BUILDS["Try-on build 2"]);
  const cfgOf = (v) => (v === "Custom" ? custom : BUILDS[v]);

  function tryOn(x, cfg) {
    const G = GARMENTS[x.g], P = PROFILES[x.p], po = POSES[x.pose], si = SIZES.indexOf(x.size), cast = LIGHTS[x.light].c;
    const o = { artefacts: [], flagged: false };
    let waistAt = P.s2w;
    if (G.anchor === "waist" && !po.waistVisible) {
      if (cfg.waist === "flag") { o.flagged = true; return o; }
      waistAt = P.s2w + po.forearm;
    }
    o.anchor = G.anchor === "waist" ? waistAt : 0;
    o.len = cfg.len === "selected" ? G.chart.len[si] : cfg.len === "sample" ? G.chart.len[2] : TEMPLATE[G.cat];
    o.hem = o.anchor + o.len;
    const n = cfg.colour === "twice" ? 2 : cfg.colour === "once" ? 1 : 0;
    o.colourInPhoto = hexLin(G.colour).map((v, k) => Math.min(1, v * Math.pow(cast[k], n)));
    if (G.stripes) { const C = cfg.radius === "garment" ? G.chart.chest[si] : P.chest, t = cfg.curve === "abs" ? Math.abs(x.tilt) : x.tilt; o.sag = (C / (2 * Math.PI)) * Math.sin(rad(t)); }
    if (G.mannequin && cfg.parts === "keep") o.artefacts.push(G.mannequin);
    return o;
  }
  function check(x, o) {
    const m = handMark(x), cast = LIGHTS[x.light].c, r = { m, o };
    if (o.flagged) { r.flagged = true; r.ok = true; r.colour = r.pattern = r.length = r.place = r.parts = false; return r; }
    r.seen = o.colourInPhoto.map((v, k) => v / cast[k]); // remove the photo light once
    r.dE = dE(r.seen, m.colour); r.colour = r.dE > TOL.colour;
    if (m.sag !== undefined) { r.sagErr = Math.abs(o.sag - m.sag); r.pattern = r.sagErr > TOL.sag || (Math.abs(m.sag) > TOL.sag && Math.sign(o.sag) !== Math.sign(m.sag)); } else r.pattern = false;
    r.lenErr = o.len - m.len; r.length = Math.abs(r.lenErr) > TOL.len;
    r.placeErr = o.anchor - m.anchor; r.place = Math.abs(r.placeErr) > TOL.place;
    r.parts = o.artefacts.length > 0;
    r.ok = !r.colour && !r.pattern && !r.length && !r.place && !r.parts;
    return r;
  }
  function scoreAll(cfg) {
    const rows = PAIRS.map((x) => ({ x, c: check(x, tryOn(x, cfg)) })), n = (f) => rows.filter((r) => r.c[f]).length;
    return { rows, passed: rows.filter((r) => r.c.ok).length, colour: n("colour"), pattern: n("pattern"), length: n("length"), place: n("place"), parts: n("parts"), flagged: n("flagged") };
  }

  // Rendering.
  let ver = "Try-on build 1", onlyBad = false;
  const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const sgn = (v) => (v > 0 ? "+" : "") + f1(v);
  function ruler(x, c) {
    const P = PROFILES[x.p], m = c.m, o = c.o, k = 1.4, top = 14, end = Math.max(P.s2k, m.hem, o.hem || 0) + 12, h = top + end * k + 8, Y = (cm) => top + cm * k;
    const lm = [["shoulder point", 0], ["waist", P.s2w], ["hip", P.s2h], ["knee", P.s2k]].map(([n, v]) => `<line x1="8" x2="232" y1="${Y(v)}" y2="${Y(v)}" stroke="#c9c6bd" stroke-dasharray="3 3"/><text x="8" y="${Y(v) - 3}" font-size="10" fill="#5d6170">${n} ${v} cm</text>`).join("");
    const bar = (x0, a, b, col, lab) => `<rect x="${x0}" y="${Y(a)}" width="26" height="${Math.max(1, (b - a) * k)}" rx="3" fill="${col}"/><text x="${x0 + 13}" y="${top - 3}" font-size="10" text-anchor="middle" fill="#5d6170">${lab}</text>`;
    const out = o.flagged ? `<text x="200" y="${Y(P.s2w)}" font-size="10" text-anchor="middle" fill="#2f5bea">flagged</text>` : bar(187, o.anchor, o.hem, c.length || c.place ? "#b3261e" : "#1f7a4d", "build");
    return `<svg viewBox="0 0 240 ${h}" width="240" height="${h}" role="img" aria-label="Measurement ruler, hand mark and build output">${lm}${bar(150, m.anchor, m.hem, "#9aa0ad", "mark")}${out}</svg>`;
  }
  function arcs(c) {
    if (c.m.sag === undefined) return "";
    const k = 3, path = (s, col, dash) => `<path d="M10 30 Q80 ${30 + 2 * s * k} 150 30" fill="none" stroke="${col}" stroke-width="2.5"${dash ? ' stroke-dasharray="5 4"' : ""}/>`;
    return `<div class="label" style="margin-top:8px">Stripe across the chest</div><svg viewBox="0 0 160 62" width="160" height="62" role="img" aria-label="Stripe curve, hand mark and build output">${path(c.m.sag, "#9aa0ad", true)}${c.o.flagged ? "" : path(c.o.sag, c.pattern ? "#b3261e" : "#1f7a4d", false)}</svg><div class="note small">Dashed: hand mark. Solid: this build.</div>`;
  }
  function render() {
    $("gnf-tabs").innerHTML = [...Object.keys(BUILDS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("gnf-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(BUILDS["Try-on build 1"]), isBase = ver === "Try-on build 1";
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("gnf-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.passed === PAIRS.length ? "good" : "warn"})">${A.passed}<small> / ${PAIRS.length}</small></div><div class="small note">try-ons that match the product${A.flagged ? ` <span class="mono">(${A.flagged} flagged for a new photo)</span>` : ""}</div></div>`
      + stat(A.colour, "colour shifts (ΔE over 5)", A.colour) + stat(A.pattern, "pattern errors (stripe curve)", A.pattern)
      + stat(A.length, "wrong lengths (over 2 cm)", A.length) + stat(A.place, "failed placements (over 2 cm)", A.place) + stat(A.parts, "mannequin parts left in", A.parts);
    if (isBase) $("gnf-reg").textContent = "Try-on build 1 is the baseline. A pair passes when all five checks pass, or when the build asks for a new photo because the waist is hidden.";
    else {
      const fixed = A.rows.filter((r, i) => r.c.ok && !B.rows[i].c.ok).map((r) => r.x.id), broke = A.rows.filter((r, i) => !r.c.ok && B.rows[i].c.ok).map((r) => r.x.id);
      $("gnf-reg").innerHTML = `Against Try-on build 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("gnf-tags").innerHTML = `<div class="label">Pairs passing, by planted case</div>` + TAGS.map((t) => {
      const xs = A.rows.filter((r) => r.x.tag === t), p = xs.filter((r) => r.c.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("gnf-cases").innerHTML = A.rows.filter((r) => !onlyBad || !r.c.ok).map(({ x, c }) => {
      const G = GARMENTS[x.g], P = PROFILES[x.p], si = SIZES.indexOf(x.size), m = c.m, o = c.o, pill = (ok, good, bad) => `<span class="pill ${ok ? "good" : "bad"}">${ok ? good : bad}</span>`;
      const fit = G.chart.chest ? `garment chest ${G.chart.chest[si]} cm on a ${P.chest} cm chest (${m.ease} cm ease)` : `garment waist ${G.chart.waist[si]} cm on a ${P.waist} cm waist (${m.ease} cm ease)`;
      const markTxt = `${G.anchor === "waist" ? `waistband at the waist (${m.anchor} cm below the shoulder point)` : "hangs from the shoulder point"}, ${m.len} cm long, hem ${lands(m.hem, P)}`;
      let lines;
      if (o.flagged) lines = [`<span class="pill info">asked for a new photo</span> <span class="small">The waist is hidden by crossed arms, so this build does not guess where the waistband sits.</span>`];
      else {
        lines = [`${pill(!c.colour, "colour kept", "colour shifted")} <span class="mono small">ΔE ${f1(c.dE)} (limit ${TOL.colour})</span> <span class="gnf-sw" style="background:${G.colour}" title="product"></span><span class="gnf-sw" style="background:${linHex(c.seen)}" title="try-on, photo light removed"></span>`,
          `${pill(!c.length, "length kept", "wrong length")} <span class="mono small">${o.len} cm against ${m.len} cm (${sgn(c.lenErr)} cm); hem ${lands(o.hem, P)}</span>`,
          `${pill(!c.place, "placed right", "placed wrong")} <span class="mono small">anchor ${sgn(c.placeErr)} cm from the mark</span>`];
        if (m.sag !== undefined) lines.push(`${pill(!c.pattern, "stripes bend the right way", "stripes bend wrong")} <span class="mono small">curve ${sgn(o.sag)} cm against ${sgn(m.sag)} cm (limit ±${TOL.sag})</span>`);
        lines.push(o.artefacts.length ? `<span class="pill bad">mannequin parts left in</span> <span class="mono small">${esc(o.artefacts.join(", "))}</span>` : `<span class="pill good">no mannequin parts</span>`);
      }
      return `<div class="case ${c.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${x.id} · ${esc(G.name)}, size ${x.size}, on ${x.p}</b><span><span class="pill info">${x.tag}</span> ${c.ok ? '<span class="pill good">try-on matches the product</span>' : '<span class="pill bad">try-on misleads</span>'}</span></div>
        <div class="grid2" style="margin-top:8px"><div class="small">
          <div class="label">Pair (described, no images)</div>
          <div>Product photo: ${esc(G.photo)}${G.stripes ? ", " + esc(G.stripes) : ""}; colour <span class="mono">${G.colour}</span>.</div>
          <div>Shopper photo: ${LIGHTS[x.light].name}, camera ${x.tilt === 0 ? "level" : x.tilt > 0 ? `held above, tilted ${x.tilt}° down` : `held low, tilted ${-x.tilt}° up`}, ${POSES[x.pose].name}.</div>
          <div>Fit: ${fit}.</div>
          <div style="margin-top:6px"><span class="label">Hand mark</span> ${esc(markTxt)}${m.sag !== undefined ? `; stripe curve ${sgn(m.sag)} cm (positive bends down)` : ""}; colour ${G.colour} once the photo light is removed; no mannequin parts.</div>
          <div style="margin-top:8px;line-height:2">${lines.join("<br>")}</div>${arcs(c)}</div>
          <div>${ruler(x, c)}</div></div></div>`;
    }).join("") || '<p class="note">Every pair passes for this build.</p>';
  }
  function renderStatic() {
    $("gnf-custom").innerHTML = `<div class="label">Build your own try-on settings</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${OPT_LABEL[k]}<select id="gnf-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("gnf-builds").innerHTML = `<div class="label">Settings in each build</div><div class="tablewrap"><table><tr><th>Step</th>${Object.keys(BUILDS).map((b) => `<th>${b}</th>`).join("")}</tr>${Object.keys(OPTIONS).map((k) => `<tr><td>${OPT_LABEL[k]}</td>${Object.values(BUILDS).map((b) => `<td class="small">${esc(OPTIONS[k].find(([v]) => v === b[k])[1])}</td>`).join("")}</tr>`).join("")}</table></div>`;
    $("gnf-data").innerHTML = `<div class="label" style="margin-top:10px">Size charts (cm)</div><div class="tablewrap"><table><tr><th>Garment</th><th>Measure</th>${SIZES.map((s) => `<th>${s}</th>`).join("")}<th>Sits from</th></tr>${Object.values(GARMENTS).map((G) => Object.keys(G.chart).map((k, j) => `<tr>${j ? "<td></td>" : `<td>${esc(G.name)}</td>`}<td>${k === "len" ? "length" : k}</td>${G.chart[k].map((v) => `<td class="mono">${v}</td>`).join("")}<td>${j ? "" : G.anchor === "waist" ? "waist" : "shoulder point"}</td></tr>`).join("")).join("")}</table></div>
      <div class="label" style="margin-top:12px">Measurement profiles (cm)</div><div class="tablewrap"><table><tr><th>Profile</th><th>Height</th><th>Chest</th><th>Waist</th><th>Hip</th><th>Shoulder to waist</th><th>to hip</th><th>to knee</th></tr>${Object.entries(PROFILES).map(([n, P]) => `<tr><td>${n}</td>${[P.height, P.chest, P.waist, P.hip, P.s2w, P.s2h, P.s2k].map((v) => `<td class="mono">${v}</td>`).join("")}</tr>`).join("")}</table></div>
      <p class="note">Template lengths used by the template setting: ${Object.entries(TEMPLATE).map(([k, v]) => `${k} ${v} cm`).join(", ")}.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("gnf-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("gnf-filter").onchange = () => { onlyBad = $("gnf-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("gnf-c-" + k).onchange = () => { custom[k] = $("gnf-c-" + k).value; render(); }));
    render();
  });
})();
