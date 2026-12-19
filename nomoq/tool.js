/* Can artwork preflight test set (demo). Seventeen synthetic flat can artworks for 250, 330 and 440 ml formats, each
   described as a list of placed elements (backgrounds, shapes, raster images, text, an editable lot field) with problems
   planted on purpose. Each artwork carries a hand label (print, fix or reject, plus the element at fault). Two synthetic
   preflight versions run as real code on the same files and are scored on verdicts, missed and false stops, and whether
   they point to the right region. Brands, artwork, templates and thresholds are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- sample rule set (invented for this page, not any printer's or regulator's spec) ----------
  const PT = 0.3528;          // mm per typographic point (1 pt = 1/72 inch)
  const CAP = 0.7;            // cap height taken as 0.7 x point size (approximation used here)
  const FORMATS = {
    "250": { label: "250 ml slim", ml: 250, w: 166, h: 115 },
    "330": { label: "330 ml standard", ml: 330, w: 207, h: 99 },
    "440": { label: "440 ml standard", ml: 440, w: 207, h: 138 },
  };
  const BANDS = { seam: 3, neck: 12, base: 5 }; // mm from the top (seam, then neck) and from the bottom (base)
  const RULES = { minPpi: 300, rejectPpi: 100, minPt: 6, minPtReversed: 8, volCap: 4, abvCap: 2, abvFrom: 1.2, gamutDE: 5, tplTol: 1 };
  const zonesOf = (w, h) => [
    { name: "seam", box: [0, 0, w, BANDS.seam] },
    { name: "neck", box: [0, BANDS.seam, w, BANDS.neck] },
    { name: "base", box: [0, h - BANDS.base, w, BANDS.base] },
  ];
  const CODES = {
    TEMPLATE: "Built on the wrong can template", LOWRES: "Image below print resolution", SMALLTEXT: "Text below minimum size",
    ZONE: "Artwork element in seam, neck or base zone", REQ_MISSING: "Required text missing", REQ_SMALL: "Required text too small",
    VOL_MISMATCH: "Volume on artwork does not match the can", GAMUT: "Colour outside the printable range",
  };

  // ---------- colour: sRGB hex to CIELAB (D65), and an invented printable-gamut boundary ----------
  function lab(hex) {
    const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    const X = (0.4124 * v[0] + 0.3576 * v[1] + 0.1805 * v[2]) / 0.95047, Y = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2], Z = (0.0193 * v[0] + 0.1192 * v[1] + 0.9505 * v[2]) / 1.08883;
    const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
    const L = 116 * f(Y) - 16, a = 500 * (f(X) - f(Y)), b = 200 * (f(Y) - f(Z));
    return { L, a, b, C: Math.hypot(a, b), h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360 };
  }
  // Peak chroma and the lightness where it peaks, every 30 degrees of hue. Synthetic numbers, shaped like a typical print gamut.
  const GAMUT = [[0, 68, 50], [30, 74, 55], [60, 78, 68], [90, 88, 88], [120, 70, 70], [150, 55, 55], [180, 42, 58], [210, 44, 55], [240, 50, 40], [270, 58, 32], [300, 62, 45], [330, 66, 48], [360, 68, 50]];
  function chromaLimit(L, h) {
    const i = Math.min(11, Math.floor(h / 30)), t = (h - GAMUT[i][0]) / 30;
    const Cp = GAMUT[i][1] + t * (GAMUT[i + 1][1] - GAMUT[i][1]), Lp = GAMUT[i][2] + t * (GAMUT[i + 1][2] - GAMUT[i][2]);
    const d = (L - Lp) / (L < Lp ? Lp : 100 - Lp);
    return Math.max(0, Cp * (1 - d * d));
  }
  const gamutExcess = (hex) => { const c = lab(hex); return Math.max(0, c.C - chromaLimit(c.L, c.h)); }; // CIE76 distance to the boundary along chroma

  // ---------- element builders (mm, origin top-left of the flat artwork) ----------
  const bg = (id, color, x, y, w, h) => ({ id, kind: "bg", color, x, y, w, h });
  const shape = (id, color, x, y, w, h) => ({ id, kind: "shape", color, x, y, w, h });
  const img = (id, role, x, y, w, h, px, hdr, art) => ({ id, kind: "image", role, x, y, w, h, px, hdr, art });
  const txt = (id, text, pt, x, y, color, opt) => { const em = pt * PT; return { id, kind: opt && opt.editable ? "editable" : "text", text, pt, x, y, w: +(0.55 * em * text.length).toFixed(1), h: +em.toFixed(2), color, bold: !!(opt && opt.bold) }; };
  const emblem = (c1, c2, letter) => ({ type: "emblem", c1, c2, letter });
  const photo = (sky, hill, seed) => ({ type: "photo", sky, hill, seed });

  // ---------- the synthetic artworks, each with a hand label ----------
  const A = [];
  const add = (o) => A.push(o);
  add({ id: "A01", brand: "Brindlefen", drink: "Lager", fmt: "330", abv: 4.8, finish: "Full matte", tags: ["clean"],
    els: [bg("bg", "#1F3B5C", 0, 0, 207, 99), shape("band", "#E3B23C", 0, 60, 207, 8), img("logo", "logo", 26, 20, 38, 38, [1000, 1000], 300, emblem("#E3B23C", "#1F3B5C", "B")),
      txt("name", "BRINDLEFEN", 22, 12, 70, "#F4F1E8", { bold: true }), txt("style", "Lager", 14, 12, 80, "#F4F1E8"),
      txt("vol", "330 ml", 18, 120, 22, "#F4F1E8", { bold: true }), txt("abv", "4.8% vol", 10, 120, 32, "#F4F1E8"), txt("ingr", "Water, barley malt, hops, yeast.", 8.5, 120, 40, "#F4F1E8")],
    gold: { verdict: "print", issues: [] }, why: "Clean file: every element inside the body area, reversed text at 8.5 pt or more, required text present and large enough." });
  add({ id: "A02", brand: "Quellora", drink: "Tonic water", fmt: "250", abv: 0, finish: "Full gloss", tags: ["looks risky"],
    els: [bg("bg", "#EAF2EE", 0, 0, 166, 115), shape("band", "#2E7D6B", 0, 72, 166, 5), img("logo", "logo", 20, 24, 45, 45, [1800, 1800], 72, emblem("#2E7D6B", "#EAF2EE", "Q")),
      txt("name", "QUELLORA", 20, 14, 80, "#1E4D43", { bold: true }), txt("style", "Dry tonic water", 11, 14, 90, "#1E4D43"),
      txt("vol", "250 ml", 17, 95, 24, "#1E4D43", { bold: true }), txt("free", "Alcohol-free", 9, 95, 34, "#1E4D43"), txt("ingr", "Carbonated water, sugar, quinine, citric acid.", 7, 95, 42, "#1E4D43")],
    gold: { verdict: "print", issues: [] }, why: "Looks risky twice: no alcohol line (none needed for an alcohol-free drink) and a logo file whose header says 72 dpi, though 1800 px over 45 mm is about 1016 ppi as placed." });
  add({ id: "A03", brand: "Moskwolf", drink: "IPA", fmt: "440", abv: 6.5, finish: "Full matte", tags: ["low resolution"],
    els: [bg("bg", "#F2E6D0", 0, 0, 207, 138), img("hero", "photo", 10, 20, 120, 80, [900, 600], 150, photo(["#9CC3D9", "#E9EEF0"], ["#5E7A4A", "#3F5634"], 11)),
      txt("name", "MOSKWOLF", 26, 10, 104, "#2B2B2B", { bold: true }), txt("style", "IPA", 14, 10, 116, "#2B2B2B"),
      txt("vol", "440 ml", 18, 140, 24, "#2B2B2B", { bold: true }), txt("abv", "6.5% vol", 10, 140, 34, "#2B2B2B"), txt("ingr", "Water, malted barley, oats, hops, yeast.", 7, 140, 42, "#2B2B2B")],
    gold: { verdict: "fix", issues: [{ code: "LOWRES", el: "hero" }] }, why: "The hero photo is 900 px wide placed 120 mm wide: about 190 ppi. Fixable with a larger source file." });
  add({ id: "A04", brand: "Saffrino", drink: "Spritz", fmt: "330", abv: 5.0, finish: "Selective gloss", tags: ["small text"],
    els: [bg("bg", "#F28C28", 0, 0, 207, 99), img("logo", "logo", 20, 18, 38, 38, [1200, 1200], 300, emblem("#3A1C0B", "#F7D9B5", "S")),
      txt("name", "SAFFRINO", 22, 12, 62, "#3A1C0B", { bold: true }), txt("style", "Spritz", 13, 12, 73, "#3A1C0B"),
      txt("vol", "330 ml", 18, 115, 20, "#3A1C0B", { bold: true }), txt("abv", "5.0% vol", 10, 115, 30, "#3A1C0B"), txt("ingr", "Wine, water, sugar, orange extract, carbon dioxide.", 5, 115, 38, "#3A1C0B")],
    gold: { verdict: "fix", issues: [{ code: "SMALLTEXT", el: "ingr" }] }, why: "Ingredients line set at 5 pt, under the 6 pt minimum for dark text on a light background." });
  add({ id: "A05", brand: "Ombrelk", drink: "Imperial stout", fmt: "440", abv: 7.2, finish: "Full matte", tags: ["small text"],
    els: [bg("bg", "#141414", 0, 0, 207, 138), img("logo", "logo", 22, 22, 44, 44, [1400, 1400], 300, emblem("#C9A45C", "#141414", "O")),
      txt("name", "OMBRELK", 26, 12, 72, "#F5F5F5", { bold: true }), txt("style", "Imperial Stout", 13, 12, 84, "#F5F5F5"),
      txt("vol", "440 ml", 18, 140, 24, "#F5F5F5", { bold: true }), txt("abv", "7.2% vol", 10, 140, 34, "#F5F5F5"), txt("ingr", "Water, roasted barley, oats, hops, yeast.", 7, 140, 42, "#F5F5F5")],
    gold: { verdict: "fix", issues: [{ code: "SMALLTEXT", el: "ingr" }] }, why: "7 pt passes the general minimum but this is light text reversed out of black, where the sample rule asks for 8 pt." });
  add({ id: "A06", brand: "Hazelune", drink: "Cold brew coffee", fmt: "250", abv: 0, finish: "Full matte", tags: ["neck/seam/base zone"],
    els: [bg("bg", "#3B2A20", 0, 0, 166, 115), img("logo", "logo", 20, 30, 44, 44, [1300, 1300], 300, emblem("#F3E3C7", "#3B2A20", "H")),
      txt("name", "HAZELUNE", 20, 14, 8, "#F3E3C7", { bold: true }), txt("style", "Cold brew coffee", 11, 14, 80, "#F3E3C7"),
      txt("vol", "250 ml", 17, 95, 24, "#F3E3C7", { bold: true }), txt("caf", "Contains caffeine", 9, 95, 34, "#F3E3C7"), txt("ingr", "Water, coffee.", 8, 95, 42, "#F3E3C7")],
    gold: { verdict: "fix", issues: [{ code: "ZONE", el: "name" }] }, why: "The wordmark sits at 8 to 15 mm from the top, inside the neck zone, where it would be squeezed by the taper." });
  add({ id: "A07", brand: "Velvrook", drink: "Raspberry sour", fmt: "330", abv: 4.0, finish: "Full gloss", tags: ["looks risky"],
    els: (() => { const r = rng(7); const e = [bg("bg", "#F6D6DE", 0, 0, 207, 99)]; let x = 78; for (let i = 0; i < 3; i++) { const w = 3 + Math.round(r() * 4); e.push(shape("stripe" + (i + 1), "#B83A62", x, 0, w, 99)); x += w + 4; }
      return e.concat([img("logo", "logo", 25, 22, 38, 38, [1200, 1200], 300, emblem("#4A1028", "#F6D6DE", "V")), txt("name", "VELVROOK", 22, 12, 66, "#4A1028", { bold: true }), txt("style", "Raspberry Sour", 12, 12, 77, "#4A1028"),
        txt("vol", "330 ml", 18, 115, 22, "#4A1028", { bold: true }), txt("abv", "4.0% vol", 10, 115, 32, "#4A1028"), txt("ingr", "Water, malt, raspberry, hops, yeast.", 7, 115, 40, "#4A1028")]); })(),
    gold: { verdict: "print", issues: [] }, why: "Decorative stripes run through the seam, neck and base on purpose. Background and pattern may bleed there; only text and images must stay out." });
  add({ id: "A08", brand: "Tarnquill", drink: "Pilsner", fmt: "330", abv: 4.9, finish: "Full gloss", tags: ["required text"],
    els: [bg("bg", "#FAFAF5", 0, 0, 207, 99), shape("band", "#1C6E3D", 0, 58, 207, 4), img("logo", "logo", 25, 18, 38, 38, [1200, 1200], 300, emblem("#1C6E3D", "#FAFAF5", "T")),
      txt("name", "TARNQUILL", 22, 12, 66, "#1C6E3D", { bold: true }), txt("style", "Pilsner", 13, 12, 77, "#1C6E3D"),
      txt("vol", "330 ml", 12, 118, 22, "#1C6E3D", { bold: true }), txt("abv", "4.9% vol", 10, 118, 30, "#1C6E3D"), txt("ingr", "Water, barley malt, hops.", 7, 118, 38, "#1C6E3D")],
    gold: { verdict: "fix", issues: [{ code: "REQ_SMALL", el: "vol" }] }, why: "The volume is set at 12 pt: its cap height is about 3.0 mm, under the 4 mm sample rule (the full 12 pt body is 4.2 mm, which is the trap)." });
  add({ id: "A09", brand: "Pembrisk", drink: "Dry cider", fmt: "440", abv: 5.5, finish: "Full matte", tags: ["required text"],
    els: [bg("bg", "#E9F0C9", 0, 0, 207, 138), img("logo", "logo", 22, 22, 44, 44, [1400, 1400], 300, emblem("#2F3A12", "#E9F0C9", "P")),
      txt("name", "PEMBRISK", 26, 12, 72, "#2F3A12", { bold: true }), txt("style", "Dry Cider", 13, 12, 84, "#2F3A12"),
      txt("vol", "440 ml", 18, 140, 24, "#2F3A12", { bold: true }), txt("ingr", "Apple juice, yeast, sulphites.", 7, 140, 34, "#2F3A12")],
    gold: { verdict: "fix", issues: [{ code: "REQ_MISSING", el: null }] }, why: "The order says 5.5% alcohol but no alcohol strength appears anywhere on the artwork." });
  add({ id: "A10", brand: "Lumarro", drink: "Lemon soda", fmt: "330", abv: 0, finish: "Full gloss", tags: ["colour"],
    els: [bg("bg", "#FFF3CC", 0, 0, 207, 99), shape("band", "#00FF66", 0, 50, 207, 14), img("logo", "logo", 25, 17, 30, 30, [1000, 1000], 300, emblem("#2D3A0A", "#FFF3CC", "L")),
      txt("name", "LUMARRO", 22, 12, 67, "#2D3A0A", { bold: true }), txt("style", "Lemon Soda", 12, 12, 78, "#2D3A0A"),
      txt("vol", "330 ml", 18, 115, 20, "#2D3A0A", { bold: true }), txt("ingr", "Carbonated water, sugar, lemon juice.", 7, 115, 30, "#2D3A0A")],
    gold: { verdict: "fix", issues: [{ code: "GAMUT", el: "band" }] }, why: "The neon green band (#00FF66) only exists on screen: it is far outside the sample print gamut and would print duller." });
  add({ id: "A11", brand: "Corvalle", drink: "Red ale", fmt: "330", abv: 5.2, finish: "Full matte", tags: ["looks risky"],
    els: [bg("bg", "#B0302A", 0, 0, 207, 99), img("logo", "logo", 25, 22, 38, 38, [1200, 1200], 300, emblem("#F7EDE2", "#B0302A", "C")),
      txt("claim", "BREWED SLOW", 9, 120, 16, "#F7EDE2", { bold: true }), txt("name", "CORVALLE", 22, 12, 66, "#F7EDE2", { bold: true }), txt("style", "Red Ale", 13, 12, 77, "#F7EDE2"),
      txt("vol", "330 ml", 18, 120, 24, "#F7EDE2", { bold: true }), txt("abv", "5.2% vol", 10, 120, 34, "#F7EDE2"), txt("ingr", "Water, malt, hops, yeast.", 8, 120, 42, "#F7EDE2")],
    gold: { verdict: "print", issues: [] }, why: "Looks risky twice: a strong red that is still inside the sample gamut, and a claim line starting 1 mm below the neck zone." });
  add({ id: "A12", brand: "Kestrune", drink: "Kombucha", fmt: "440", size: FORMATS["330"], abv: 0.5, finish: "Full gloss", tags: ["template"],
    els: [bg("bg", "#DDEBE4", 0, 0, 207, 99), img("logo", "logo", 25, 20, 38, 38, [1200, 1200], 300, emblem("#24493B", "#DDEBE4", "K")),
      txt("name", "KESTRUNE", 22, 12, 64, "#24493B", { bold: true }), txt("style", "Kombucha", 13, 12, 75, "#24493B"),
      txt("vol", "440 ml", 18, 118, 22, "#24493B", { bold: true }), txt("ingr", "Water, tea, sugar, live cultures.", 7, 118, 32, "#24493B")],
    gold: { verdict: "reject", issues: [{ code: "TEMPLATE", el: null }] }, why: "Ordered as 440 ml but built on the 330 ml flat (207 x 99 mm instead of 207 x 138 mm). Nothing else can be judged until it is rebuilt." });
  add({ id: "A13", brand: "Fenwhistle", drink: "Helles", fmt: "250", abv: 5.0, finish: "Full matte", tags: ["low resolution"],
    els: [bg("bg", "#F4EBD0", 0, 0, 166, 115), img("logo", "logo", 20, 22, 60, 60, [180, 180], 72, emblem("#7A3E12", "#F4EBD0", "F")),
      txt("name", "FENWHISTLE", 22, 12, 86, "#7A3E12", { bold: true }), txt("style", "Helles", 12, 12, 97, "#7A3E12"),
      txt("vol", "250 ml", 17, 95, 24, "#7A3E12", { bold: true }), txt("abv", "5.0% vol", 10, 95, 34, "#7A3E12"), txt("ingr", "Water, barley malt, hops.", 7, 95, 42, "#7A3E12")],
    gold: { verdict: "reject", issues: [{ code: "LOWRES", el: "logo" }] }, why: "The logo is a 180 px image stretched to 60 mm: about 76 ppi. It needs a new source file, not an edit." });
  add({ id: "A14", brand: "Druvessa", drink: "Berry seltzer", fmt: "330", abv: 4.5, finish: "Selective gloss", tags: ["small text", "neck/seam/base zone"],
    els: [bg("bg", "#EDE4F5", 0, 0, 207, 99), img("logo", "logo", 25, 18, 38, 38, [1200, 1200], 300, emblem("#40275A", "#EDE4F5", "D")),
      txt("name", "DRUVESSA", 22, 12, 62, "#40275A", { bold: true }), txt("style", "Berry Seltzer", 12, 12, 73, "#40275A"), txt("serve", "Serve cold", 8, 12, 92, "#40275A"),
      txt("vol", "330 ml", 18, 118, 20, "#40275A", { bold: true }), txt("abv", "4.5% vol", 10, 118, 30, "#40275A"), txt("ingr", "Water, alcohol, berry flavour.", 5.5, 118, 38, "#40275A")],
    gold: { verdict: "fix", issues: [{ code: "SMALLTEXT", el: "ingr" }, { code: "ZONE", el: "serve" }] }, why: "Two problems: the ingredients line is 5.5 pt, and the ‘Serve cold’ line runs into the base zone." });
  add({ id: "A15", brand: "Halberine", drink: "Ginger beer", fmt: "250", abv: 0, finish: "Full gloss", tags: ["looks risky"],
    els: [bg("bg", "#F7E7C4", 0, 0, 166, 115), shape("band", "#C9772B", 0, 74, 166, 4), img("logo", "logo", 20, 24, 44, 44, [1300, 1300], 300, emblem("#C9772B", "#F7E7C4", "H")),
      txt("name", "HALBERINE", 20, 14, 80, "#5A3110", { bold: true }), txt("style", "Ginger beer, alcohol-free", 10, 14, 90, "#5A3110"),
      txt("vol", "250 ml", 17, 95, 24, "#5A3110", { bold: true }), txt("ingr", "Water, sugar, ginger, lemon.", 7, 95, 34, "#5A3110"), txt("lot", "LOT ______ BBE __.__.__", 6.5, 95, 98, "#5A3110", { editable: true })],
    gold: { verdict: "print", issues: [] }, why: "The underscores are an editable lot and best-before field filled per batch, not missing text. 6.5 pt clears the minimum." });
  add({ id: "A16", brand: "Gravlune", drink: "Hazy pale", fmt: "440", abv: 6.0, finish: "Full matte", tags: ["low resolution"],
    els: [bg("bg", "#EFEAE0", 0, 0, 207, 138), img("hero", "photo", 10, 18, 140, 90, [900, 600], 300, photo(["#F2B880", "#F8E6C8"], ["#8E6C9E", "#5D4470"], 23)),
      txt("name", "GRAVLUNE", 22, 10, 111, "#33263F", { bold: true }), txt("style", "Hazy Pale", 12, 10, 121, "#33263F"), txt("ingr", "Water, oats, wheat, hops, yeast.", 7, 10, 127.5, "#33263F"),
      txt("vol", "440 ml", 18, 168, 24, "#33263F", { bold: true }), txt("abv", "6.0% vol", 10, 168, 34, "#33263F")],
    gold: { verdict: "fix", issues: [{ code: "LOWRES", el: "hero" }] }, why: "The photo file says 300 dpi in its header, but 900 px stretched to 140 mm is about 163 ppi as placed." });
  add({ id: "A17", brand: "Sorrelby", drink: "Radler", fmt: "440", abv: 2.5, finish: "Selective gloss", tags: ["required text"],
    els: [bg("bg", "#FCEFD9", 0, 0, 207, 138), img("logo", "logo", 22, 22, 44, 44, [1400, 1400], 300, emblem("#B5541B", "#FCEFD9", "S")),
      txt("name", "SORRELBY", 26, 12, 72, "#6B2E0E", { bold: true }), txt("style", "Radler", 13, 12, 84, "#6B2E0E"),
      txt("vol", "330 ml", 18, 140, 24, "#6B2E0E", { bold: true }), txt("abv", "2.5% vol", 10, 140, 34, "#6B2E0E"), txt("ingr", "Water, malt, lemon juice, hops.", 7, 140, 42, "#6B2E0E")],
    gold: { verdict: "fix", issues: [{ code: "VOL_MISMATCH", el: "vol" }] }, why: "Ordered as 440 ml, but the artwork still says 330 ml (copied from a smaller can)." });

  // ---------- measurements shared by the checkers ----------
  const sizeOf = (a) => a.size || FORMATS[a.fmt];
  const ppiOf = (e) => Math.min(e.px[0] / (e.w / 25.4), e.px[1] / (e.h / 25.4));
  const capOf = (e) => e.pt * PT * CAP;
  const boxOf = (e) => [e.x, e.y, e.w, e.h];
  const overlaps = (b, z) => b[0] < z[0] + z[2] && b[0] + b[2] > z[0] && b[1] < z[1] + z[3] && b[1] + b[3] > z[1];
  const isText = (e) => e.kind === "text" || e.kind === "editable";
  function underColor(a, e) { // topmost background or shape under the centre of a text element
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2; let c = null;
    for (const o of a.els) if ((o.kind === "bg" || o.kind === "shape") && cx >= o.x && cx <= o.x + o.w && cy >= o.y && cy <= o.y + o.h) c = o.color;
    return c;
  }
  const isReversed = (a, e) => { const u = underColor(a, e); return !!u && lab(e.color).L > lab(u).L; };
  const VOL_RE = /\b(\d{3})\s?ml\b/i, ABV_RE = /\d+(\.\d+)?\s?%\s?vol/i;
  const issue = (code, e, note, box) => ({ code, el: e ? e.id : null, box: box || (e ? boxOf(e) : null), note });

  // ---------- reference preflight: the sample rules applied exactly (used to check the hand labels) ----------
  function reference(a) {
    const F = FORMATS[a.fmt], S = sizeOf(a), out = [];
    if (Math.abs(S.w - F.w) > RULES.tplTol || Math.abs(S.h - F.h) > RULES.tplTol) return { verdict: "reject", issues: [issue("TEMPLATE", null, `artwork is ${S.w} x ${S.h} mm; the ${F.label} flat is ${F.w} x ${F.h} mm`)] };
    let severe = false;
    for (const e of a.els) {
      if (e.kind === "image") { const p = ppiOf(e); if (p < RULES.minPpi) { out.push(issue("LOWRES", e, `${Math.round(p)} ppi as placed`)); if (p < RULES.rejectPpi) severe = true; } }
      if (isText(e)) { const rev = isReversed(a, e), min = rev ? RULES.minPtReversed : RULES.minPt; if (e.pt < min) out.push(issue("SMALLTEXT", e, `${e.pt} pt ${rev ? "reversed" : "positive"} text, minimum ${min} pt`)); }
      if (e.kind !== "bg" && e.kind !== "shape") for (const z of zonesOf(S.w, S.h)) if (overlaps(boxOf(e), z.box)) out.push(issue("ZONE", e, `${e.kind} overlaps the ${z.name} zone`));
      if (e.color && gamutExcess(e.color) > RULES.gamutDE) out.push(issue("GAMUT", e, `${e.color} is ${gamutExcess(e.color).toFixed(1)} beyond the sample gamut`));
    }
    const vol = a.els.find((e) => isText(e) && VOL_RE.test(e.text));
    if (!vol) out.push(issue("REQ_MISSING", null, "no volume statement"));
    else { if (capOf(vol) < RULES.volCap) out.push(issue("REQ_SMALL", vol, `volume cap height ${capOf(vol).toFixed(2)} mm, minimum ${RULES.volCap} mm`)); if (+vol.text.match(VOL_RE)[1] !== F.ml) out.push(issue("VOL_MISMATCH", vol, `artwork says ${vol.text}, can is ${F.ml} ml`)); }
    if (a.abv > RULES.abvFrom) { const ab = a.els.find((e) => isText(e) && ABV_RE.test(e.text)); if (!ab) out.push(issue("REQ_MISSING", null, `no alcohol strength for a ${a.abv}% drink`)); else if (capOf(ab) < RULES.abvCap) out.push(issue("REQ_SMALL", ab, `alcohol line cap height ${capOf(ab).toFixed(2)} mm`)); }
    return { verdict: severe ? "reject" : out.length ? "fix" : "print", issues: out };
  }

  // ---------- two synthetic preflight versions, written as code with realistic mistakes ----------
  // v1: no template, gamut or alcohol checks; one text minimum for all text; volume checked for presence only;
  //     treats decorative shapes in the zones as problems.
  function preflightV1(a) {
    const S = sizeOf(a), out = []; let severe = false;
    for (const e of a.els) {
      if (e.kind === "image") { const p = ppiOf(e); if (p < RULES.minPpi) { out.push(issue("LOWRES", e, `${Math.round(p)} ppi`)); if (p < RULES.rejectPpi) severe = true; } }
      if (isText(e) && e.pt < RULES.minPt) out.push(issue("SMALLTEXT", e, `${e.pt} pt`));
      if (e.kind !== "bg") for (const z of zonesOf(S.w, S.h)) if (overlaps(boxOf(e), z.box)) out.push(issue("ZONE", e, `in ${z.name} zone`));
    }
    if (!a.els.some((e) => isText(e) && VOL_RE.test(e.text))) out.push(issue("REQ_MISSING", null, "no volume statement"));
    return { verdict: severe ? "reject" : out.length ? "fix" : "print", issues: out };
  }
  // v2: adds template, gamut, alcohol and volume-match checks, the reversed-text rule, and ignores decorative shapes.
  //     New mistakes: resolution read from the file header instead of the placed size; zone problems reported as the
  //     whole zone band rather than the element; required-text height measured on the full point size, not cap height.
  function preflightV2(a) {
    const F = FORMATS[a.fmt], S = sizeOf(a), out = []; let severe = false;
    if (Math.abs(S.w - F.w) > RULES.tplTol || Math.abs(S.h - F.h) > RULES.tplTol) return { verdict: "reject", issues: [issue("TEMPLATE", null, "size does not match format")] };
    for (const e of a.els) {
      if (e.kind === "image" && e.hdr < RULES.minPpi) { out.push(issue("LOWRES", e, `${e.hdr} dpi in header`)); if (e.hdr < RULES.rejectPpi) severe = true; }
      if (isText(e)) { const min = isReversed(a, e) ? RULES.minPtReversed : RULES.minPt; if (e.pt < min) out.push(issue("SMALLTEXT", e, `${e.pt} pt`)); }
      if (e.kind !== "bg" && e.kind !== "shape") for (const z of zonesOf(S.w, S.h)) if (overlaps(boxOf(e), z.box)) out.push(issue("ZONE", e, `in ${z.name} zone`, z.box.slice()));
      if (e.color && gamutExcess(e.color) > RULES.gamutDE) out.push(issue("GAMUT", e, "out of gamut"));
    }
    const vol = a.els.find((e) => isText(e) && VOL_RE.test(e.text));
    if (!vol) out.push(issue("REQ_MISSING", null, "no volume statement"));
    else { if (vol.pt * PT < RULES.volCap) out.push(issue("REQ_SMALL", vol, "volume too small")); if (+vol.text.match(VOL_RE)[1] !== F.ml) out.push(issue("VOL_MISMATCH", vol, "volume differs from format")); }
    if (a.abv > RULES.abvFrom) { const ab = a.els.find((e) => isText(e) && ABV_RE.test(e.text)); if (!ab) out.push(issue("REQ_MISSING", null, "no alcohol strength")); else if (ab.pt * PT < RULES.abvCap) out.push(issue("REQ_SMALL", ab, "alcohol line too small")); }
    return { verdict: severe ? "reject" : out.length ? "fix" : "print", issues: out };
  }
  const runAll = (fn) => Object.fromEntries(A.map((a) => { const r = fn(a); return [a.id, { verdict: r.verdict, issues: r.issues.map((i) => ({ code: i.code, el: i.el, box: i.box && i.box.map((v) => +(+v).toFixed(1)), note: i.note })) }]; }));
  const RELEASES = { "Preflight v1 (synthetic)": runAll(preflightV1), "Preflight v2 (synthetic)": runAll(preflightV2) };

  // ---------- scoring ----------
  function iou(p, q) {
    const x1 = Math.max(p[0], q[0]), y1 = Math.max(p[1], q[1]), x2 = Math.min(p[0] + p[2], q[0] + q[2]), y2 = Math.min(p[1] + p[3], q[1] + q[3]);
    const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1), uni = p[2] * p[3] + q[2] * q[3] - inter; return uni > 0 ? inter / uni : 0;
  }
  const VERDICTS = ["print", "fix", "reject"];
  function score(out) {
    const rows = A.map((a) => {
      const o = out[a.id] || {}, verdict = String(o.verdict || "").toLowerCase().trim(), pred = Array.isArray(o.issues) ? o.issues : [];
      const pbox = (p) => (Array.isArray(p.box) && p.box.length === 4 ? p.box.map(Number) : p.el ? (a.els.find((e) => e.id === p.el) ? boxOf(a.els.find((e) => e.id === p.el)) : null) : null);
      const gold = a.gold.issues.map((g) => {
        const gb = g.el ? boxOf(a.els.find((e) => e.id === g.el)) : null, same = pred.filter((p) => p.code === g.code);
        const found = same.length > 0, region = gb ? same.some((p) => { const b = pbox(p); return b && iou(b, gb) >= 0.5; }) : null;
        return { g, gb, found, region };
      });
      const goldCodes = new Set(a.gold.issues.map((g) => g.code)), extra = pred.filter((p) => !goldCodes.has(p.code));
      const gv = a.gold.verdict, stop = !VERDICTS.includes(verdict) ? "no output" : gv === "print" ? (verdict === "print" ? "passed" : "false stop") : verdict === "print" ? "missed" : verdict === gv ? "stopped" : "wrong verdict";
      return { a, verdict, pred, gold, extra, ok: verdict === gv, stop };
    });
    const gi = rows.flatMap((r) => r.gold), withRegion = gi.filter((x) => x.gb);
    const M = VERDICTS.map((g) => VERDICTS.map((p) => rows.filter((r) => r.a.gold.verdict === g && r.verdict === p).length));
    const tags = {}; rows.forEach((r) => r.a.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (r.ok) tags[t].ok++; }));
    return {
      rows, M, tags, n: rows.length, verdictOk: rows.filter((r) => r.ok).length, missed: rows.filter((r) => r.stop === "missed").length,
      falseStops: rows.filter((r) => r.stop === "false stop").length, noOutput: rows.filter((r) => r.stop === "no output").length, wrongVerdict: rows.filter((r) => r.stop === "wrong verdict").length,
      goodN: rows.filter((r) => r.a.gold.verdict === "print").length, badN: rows.filter((r) => r.a.gold.verdict !== "print").length,
      issuesN: gi.length, found: gi.filter((x) => x.found).length, regionN: withRegion.length, regionOk: withRegion.filter((x) => x.region).length,
      regionFound: withRegion.filter((x) => x.found).length, extra: rows.reduce((s, r) => s + r.extra.length, 0),
    };
  }

  // ---------- drawing a flat artwork ----------
  function drawImage(a, e, scale) {
    const p = ppiOf(e), art = e.art, clip = `nmq-c-${a.id}-${e.id}`;
    let s = `<clipPath id="${clip}"><rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}"/></clipPath><g clip-path="url(#${clip})">`;
    const r = Math.min(e.w, e.h) / 2, cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    const R = rng(art.seed || 1), ph = [R() * 6, R() * 6, R() * 6];
    const hillY = (u, k) => e.y + e.h * (0.55 + 0.12 * k) + e.h * 0.08 * Math.sin(u * (3 + k) + ph[k]);
    const colorAt = (x, y) => {
      if (art.type === "emblem") { const d = Math.hypot(x - cx, y - cy); return d < 0.72 * r ? art.c2 : d < r ? art.c1 : null; }
      const u = (x - e.x) / e.w; if (y > hillY(u, 1)) return art.hill[1]; if (y > hillY(u, 0)) return art.hill[0]; return (y - e.y) / e.h < 0.3 ? art.sky[0] : art.sky[1];
    };
    if (p < RULES.minPpi) { // mosaic: pixel blocks enlarged (12x, at least 2 mm) so low resolution is visible on screen
      const cell = Math.max(2, Math.min(8, (25.4 / p) * 12));
      for (let y = e.y; y < e.y + e.h; y += cell) for (let x = e.x; x < e.x + e.w; x += cell) { const c = colorAt(x + cell / 2, y + cell / 2); if (c) s += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(cell + 0.05).toFixed(2)}" height="${(cell + 0.05).toFixed(2)}" fill="${c}"/>`; }
    } else if (art.type === "emblem") {
      s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${art.c1}"/><circle cx="${cx}" cy="${cy}" r="${0.72 * r}" fill="${art.c2}"/><text x="${cx}" y="${cy + r * 0.32}" text-anchor="middle" font-size="${r * 0.9}" font-weight="800" fill="${art.c1}" font-family="Georgia,serif">${esc(art.letter)}</text>`;
    } else {
      s += `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="${art.sky[1]}"/><rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h * 0.3}" fill="${art.sky[0]}"/>`;
      for (const k of [0, 1]) { let d = `M${e.x},${e.y + e.h}`; for (let i = 0; i <= 40; i++) { const u = i / 40; d += ` L${(e.x + u * e.w).toFixed(2)},${hillY(u, k).toFixed(2)}`; } s += `<path d="${d} L${e.x + e.w},${e.y + e.h} Z" fill="${art.hill[k]}"/>`; }
    }
    void scale;
    return s + "</g>";
  }
  function drawArt(a, rel) {
    const S = sizeOf(a), pad = 3, W = S.w + pad * 2 + 22, H = S.h + pad * 2;
    let s = `<svg viewBox="${-pad} ${-pad} ${W} ${H}" width="100%" role="img" aria-label="Flat artwork ${esc(a.id)}" style="max-height:440px;background:#fff">`;
    for (const e of a.els) {
      if (e.kind === "bg" || e.kind === "shape") s += `<rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" fill="${e.color}"/>`;
      else if (e.kind === "image") s += drawImage(a, e);
      else s += `<text x="${e.x}" y="${(e.y + e.h * 0.8).toFixed(2)}" font-size="${e.h}" textLength="${e.w}" lengthAdjust="spacingAndGlyphs" font-family="Helvetica,Arial,sans-serif" font-weight="${e.bold ? 800 : 500}" fill="${e.color}">${esc(e.text)}</text>`;
    }
    for (const z of zonesOf(S.w, S.h)) s += `<rect x="${z.box[0]}" y="${z.box[1]}" width="${z.box[2]}" height="${z.box[3]}" fill="${z.name === "seam" ? "#b3261e" : z.name === "neck" ? "#c77700" : "#2f5bea"}" fill-opacity=".22"/><text x="${S.w + 2}" y="${z.box[1] + z.box[3] / 2 + 1.2}" font-size="3.2" fill="#5d6170" font-family="Helvetica,Arial,sans-serif">${z.name}</text>`;
    s += `<rect x="0" y="0" width="${S.w}" height="${S.h}" fill="none" stroke="#17181c" stroke-width=".4"/>`;
    for (const g of a.gold.issues) if (g.el) { const b = boxOf(a.els.find((e) => e.id === g.el)); s += `<rect x="${b[0] - 1}" y="${b[1] - 1}" width="${b[2] + 2}" height="${b[3] + 2}" fill="none" stroke="#1f7a4d" stroke-width=".8" stroke-dasharray="2 1.2"/>`; }
    if (rel) for (const p of rel.issues || []) { const b = Array.isArray(p.box) && p.box.length === 4 ? p.box.map(Number) : null; if (b) s += `<rect x="${b[0] - 0.4}" y="${b[1] - 0.4}" width="${b[2] + 0.8}" height="${b[3] + 0.8}" fill="none" stroke="#b3261e" stroke-width=".7"/>`; }
    return s + "</svg>";
  }

  // ---------- page ----------
  const $ = (id) => document.getElementById(id);
  const PILL = { passed: "good", stopped: "good", "false stop": "warn", missed: "bad", "wrong verdict": "warn", "no output": "info" };
  const vPill = (v) => `<span class="pill ${v === "print" ? "good" : v === "fix" ? "warn" : v === "reject" ? "bad" : "info"}">${esc(v || "none")}</span>`;
  let current = Object.keys(RELEASES)[1], outNow = RELEASES[current], selected = "A01";
  function measurements(a) {
    const rows = [];
    for (const e of a.els) {
      if (e.kind === "image") rows.push([e.id, `image ${e.px[0]} x ${e.px[1]} px placed ${e.w} x ${e.h} mm`, `${Math.round(ppiOf(e))} ppi as placed (header says ${e.hdr} dpi)`]);
      if (isText(e)) rows.push([e.id, `${e.kind === "editable" ? "editable field" : "text"} ‘${e.text}’`, `${e.pt} pt, cap ${capOf(e).toFixed(2)} mm, ${isReversed(a, e) ? "reversed" : "positive"}`]);
      if (e.color && e.kind !== "image") { const c = lab(e.color); rows.push([e.id, `colour ${e.color}`, `L* ${c.L.toFixed(0)} C* ${c.C.toFixed(0)} h ${c.h.toFixed(0)}°, ${gamutExcess(e.color) > RULES.gamutDE ? gamutExcess(e.color).toFixed(1) + " beyond the" : gamutExcess(e.color) > 0 ? "within tolerance of the" : "inside the"} sample gamut`]); }
    }
    return rows;
  }
  function renderDetail() {
    const a = A.find((x) => x.id === selected), r = lastScore.rows.find((x) => x.a.id === selected), F = FORMATS[a.fmt], S = sizeOf(a);
    const seen = new Set(), meas = measurements(a).filter((m) => { const k = m.join("|"); if (seen.has(k)) return false; seen.add(k); return true; });
    $("nmq-detail").innerHTML = `<div class="row" style="justify-content:space-between"><div><b>${esc(a.id)} · ${esc(a.brand)} ${esc(a.drink)}</b> <span class="note">ordered as ${esc(F.label)} · ${esc(a.finish)} · ${a.abv ? a.abv + "% alcohol" : "alcohol-free"} · flat ${S.w} x ${S.h} mm</span></div><div class="small">hand label ${vPill(a.gold.verdict)} · this version ${vPill(r.verdict)} <span class="pill ${PILL[r.stop]}">${esc(r.stop)}</span></div></div>
      <div style="margin:10px 0">${drawArt(a, outNow[a.id])}</div>
      <div class="row small note" style="gap:16px"><span><span style="display:inline-block;width:14px;border-top:2px dashed #1f7a4d;vertical-align:middle"></span> hand-marked problem region</span><span><span style="display:inline-block;width:14px;border-top:2px solid #b3261e;vertical-align:middle"></span> region this version flagged</span><span>shaded bands: seam, neck and base zones</span><span>blocky images: pixels enlarged so low resolution shows on screen</span></div>
      <div class="callout" style="margin-top:10px"><b>Why it is labelled ${esc(a.gold.verdict)}:</b> ${esc(a.why)}</div>
      <div class="grid2" style="margin-top:12px"><div><div class="label">What this version reported</div>${(r.pred.length ? r.pred.map((p) => `<div class="small" style="margin:4px 0"><span class="pill ${a.gold.issues.some((g) => g.code === p.code) ? "info" : "warn"}">${esc(p.code)}</span> ${esc(p.el || "whole file")}${p.note ? ` · ${esc(p.note)}` : ""}</div>`).join("") : '<div class="small note">No issues reported.</div>')}
        ${r.gold.map((x) => `<div class="small" style="margin:4px 0">Hand label <b>${esc(x.g.code)}</b> on ${esc(x.g.el || "whole file")}: ${x.found ? "found" : '<span class="err">not found</span>'}${x.gb ? (x.region ? ", right region" : x.found ? ', <span class="err">wrong region</span>' : "") : ""}</div>`).join("")}</div>
        <div><div class="label">Measured from the file (reference rules)</div><div class="tablewrap"><table class="small"><tr><th>element</th><th>what</th><th>measured</th></tr>${meas.map((m) => `<tr><td class="mono">${esc(m[0])}</td><td>${esc(m[1])}</td><td>${esc(m[2])}</td></tr>`).join("")}</table></div></div></div>`;
  }
  let lastScore = null;
  function renderScore() {
    const s = score(outNow); lastScore = s; const pct = (x, y) => (y ? Math.round((100 * x) / y) : 0);
    const base = current !== Object.keys(RELEASES)[0] ? score(RELEASES[Object.keys(RELEASES)[0]]) : null;
    const reg = base ? s.rows.filter((r, i) => !r.ok && base.rows[i].ok) : [], fixd = base ? s.rows.filter((r, i) => r.ok && !base.rows[i].ok) : [];
    $("nmq-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Right verdict</div><div class="stat">${s.verdictOk}/${s.n} <small>${pct(s.verdictOk, s.n)}%</small></div><div class="note">print, fix or reject matches the hand label</div></div>
      <div class="card"><div class="label">Bad artworks let through</div><div class="stat" style="color:${s.missed ? "var(--bad)" : "var(--good)"}">${s.missed}<small> of ${s.badN}</small></div><div class="note">${s.falseStops} of ${s.goodN} good files stopped by mistake · ${s.wrongVerdict} stopped with the wrong verdict${s.noOutput ? ` · ${s.noOutput} with no valid verdict` : ""}</div></div>
      <div class="card"><div class="label">Pointed to the right region</div><div class="stat">${s.regionOk}/${s.regionN}</div><div class="note">${s.regionOk} right of ${s.regionFound} found with a region · ${s.found}/${s.issuesN} hand-marked problems found · ${s.extra} extra flag${s.extra === 1 ? "" : "s"}</div></div></div>
      ${base ? `<div class="note" style="margin-top:8px">Against ${esc(Object.keys(RELEASES)[0])}: ${fixd.length} artwork${fixd.length === 1 ? "" : "s"} fixed (${fixd.map((r) => r.a.id).join(", ") || "none"}), ${reg.length} newly wrong (${reg.map((r) => r.a.id).join(", ") || "none"}).</div>` : ""}`;
    $("nmq-matrix").innerHTML = `<div class="label">Hand label (rows) vs this version (columns)</div><div class="tablewrap" style="border:0"><table><tr><th></th>${VERDICTS.map((v) => `<th>${v}</th>`).join("")}</tr>${VERDICTS.map((g, i) => `<tr><th>${g}</th>${s.M[i].map((v, j) => `<td class="mono" style="${i === j ? "background:var(--good-soft)" : v ? "background:var(--bad-soft)" : ""}">${v}</td>`).join("")}</tr>`).join("")}</table></div><div class="note">Bottom-left of the diagonal: files that should have been stopped harder. Top-right: files stopped harder than needed.</div>`;
    $("nmq-tags").innerHTML = `<div class="label">Right verdict by planted problem</div>${Object.entries(s.tags).map(([t, v]) => `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(t)}</span><span class="mono small">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${pct(v.ok, v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}`;
    $("nmq-list").innerHTML = `<table><tr><th>Artwork</th><th>Format</th><th>Planted</th><th>Hand label</th><th>This version</th><th>Result</th><th>Region</th></tr>${s.rows.map((r) => {
      const wr = r.gold.filter((x) => x.gb); const regTxt = wr.length ? `${wr.filter((x) => x.region).length}/${wr.length}` : "n/a";
      return `<tr data-a="${r.a.id}" class="nmq-row${r.a.id === selected ? " nmq-sel" : ""}"><td><b>${r.a.id}</b> ${esc(r.a.brand)}</td><td class="small">${esc(FORMATS[r.a.fmt].ml)} ml</td><td class="small">${r.a.tags.map(esc).join(", ")}</td><td>${vPill(r.a.gold.verdict)}</td><td>${vPill(r.verdict)}</td><td><span class="pill ${PILL[r.stop]}">${esc(r.stop)}</span></td><td class="mono small">${regTxt}</td></tr>`; }).join("")}</table>`;
    $("nmq-list").querySelectorAll("tr[data-a]").forEach((tr) => (tr.onclick = () => { selected = tr.dataset.a; renderScore(); }));
    renderDetail();
  }
  function drawTabs() {
    $("nmq-tabs").innerHTML = Object.keys(RELEASES).concat(["Paste my own"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("nmq-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      current = b.dataset.n;
      if (RELEASES[current]) outNow = RELEASES[current];
      else outNow = Object.fromEntries(A.map((a) => [a.id, { verdict: "print", issues: [] }]));
      $("nmq-ta").value = JSON.stringify(outNow, null, 1); $("nmq-msg").textContent = ""; drawTabs(); renderScore();
    }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("nmq-tabs")) return;
    $("nmq-rules").innerHTML = `<ul class="small" style="margin:6px 0 0;padding-left:18px">
      <li>Flats (invented, approximate): ${Object.values(FORMATS).map((f) => `${f.label} ${f.w} x ${f.h} mm`).join("; ")}. Wrong flat: <b>reject</b>.</li>
      <li>Zones: seam ${BANDS.seam} mm and neck ${BANDS.neck} mm from the top, base ${BANDS.base} mm from the bottom. Text and images must stay out; backgrounds and pattern may bleed in.</li>
      <li>Images: at least ${RULES.minPpi} ppi at placed size, else <b>fix</b>; under ${RULES.rejectPpi} ppi, <b>reject</b> (needs a new source file).</li>
      <li>Text: at least ${RULES.minPt} pt, or ${RULES.minPtReversed} pt when light text is reversed out of a darker colour.</li>
      <li>Required text: a volume statement matching the can, cap height at least ${RULES.volCap} mm; alcohol strength (‘x% vol’) when the order says more than ${RULES.abvFrom}%, cap height at least ${RULES.abvCap} mm. Cap height taken as ${CAP} x point size.</li>
      <li>Colour: each flat colour converted from sRGB to CIELAB; more than ${RULES.gamutDE} beyond an invented print-gamut boundary is <b>fix</b>.</li></ul>`;
    drawTabs(); $("nmq-ta").value = JSON.stringify(outNow, null, 1);
    $("nmq-go").onclick = () => { try { outNow = JSON.parse($("nmq-ta").value); $("nmq-msg").textContent = ""; renderScore(); } catch (err) { $("nmq-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(err.message)}</span>`; } };
    renderScore();
  });
})();
