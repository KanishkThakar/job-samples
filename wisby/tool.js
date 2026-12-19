/* Label artwork preflight (demo). Ten synthetic can and bottle label files, drawn in code, with problems planted on
   purpose and a hand-made list of the real problems in each. The preflight reads only what a file holds (sizes,
   placed images and their pixels, text objects, colours, layers) and the order (product, market, finishes), marks
   the region of every problem on the artwork and is scored against the hand-made list. A raster path checks an
   uploaded PNG or JPG in the browser. Breweries, beers, die-cut sizes and market rules are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const PT = 25.4 / 72; // mm per point
  // Demo die-cut table (trim size in mm). Invented for this page, not any supplier's real sizes.
  const DIE = {
    "Metal can 330ml": { w: 208, h: 96, kind: "can", ml: 330 }, "Metal can 440ml": { w: 208, h: 128, kind: "can", ml: 440 }, "Metal can 500ml": { w: 208, h: 150, kind: "can", ml: 500 },
    "Bottle 275ml": { w: 80, h: 70, kind: "bottle", ml: 275 }, "Bottle 330ml": { w: 90, h: 80, kind: "bottle", ml: 330 },
  };
  const BLEED = 2, SEAM = 10; // mm of art past the trim; width of the overlap at the end of a can wrap
  // Synthetic market rule packs: which warning text a market needs on top of name, volume and % vol.
  const MARKETS = { A: { label: "Market A (synthetic rules): pregnancy warning required", warn: /pregnan/i }, B: { label: "Market B (synthetic rules): no extra warning", warn: null } };

  // ---------- synthetic label files ----------
  const T = (id, text, x, y, w, h, pt, extra) => ({ id, type: "text", text, x, y, w, h, pt, cmyk: [0, 0, 0, 100], fill: "#17181c", ...extra });
  function canFile(product, brand, beer, style, abv, seed) {
    const d = DIE[product], W = d.w, H = d.h, ih = Math.round(H * 0.45), ppi = 320;
    const ny = 8 + ih + 4;
    return { product, trim: { w: W, h: H }, seed, objects: [
      { id: "bg", type: "shape", x: -BLEED, y: -BLEED, w: W + 2 * BLEED, h: H + 2 * BLEED, cmyk: [8, 0, 28, 0], fill: "#ecf3cf" },
      { id: "art", type: "image", art: "peaks", x: 60, y: 8, w: 88, h: ih, px: [Math.round(88 / 25.4 * ppi), Math.round(ih / 25.4 * ppi)], space: "CMYK" },
      T("name", beer.toUpperCase(), 62, ny, 84, 11, 24, { anchor: "middle" }),
      T("style", style, 80, ny + 13, 48, 5, 9, { anchor: "middle" }),
      T("abv", abv, 72, ny + 20, 26, 5, 9),
      T("vol", d.ml / 10 + " cl", 112, ny + 20, 22, 5, 9),
      T("ingr", "Ingredients: water, barley malt, oats, hops, yeast.", 8, 10, 40, 24, 7, { wrap: 1 }),
      T("warn", "Not suitable during pregnancy. Drink responsibly.", 8, 38, 40, 10, 7, { wrap: 1 }),
      T("brew", brand + ". Invented brewery for this demo.", 158, 10, 36, 16, 7, { wrap: 1, cmyk: [40, 30, 30, 100] }),
    ] };
  }
  function bottleFile(product, brand, beer, abv, seed) {
    const d = DIE[product], W = d.w, H = d.h, ih = Math.round(H * 0.34), ppi = 330;
    return { product, trim: { w: W, h: H }, seed, objects: [
      { id: "bg", type: "shape", x: -BLEED, y: -BLEED, w: W + 2 * BLEED, h: H + 2 * BLEED, cmyk: [0, 12, 30, 0], fill: "#f8e6c8" },
      { id: "art", type: "image", art: "hops", x: 10, y: 5, w: W - 20, h: ih, px: [Math.round((W - 20) / 25.4 * ppi), Math.round(ih / 25.4 * ppi)], space: "CMYK" },
      T("name", beer.toUpperCase(), 8, 6 + ih + 2, W - 16, 8, 17, { anchor: "middle" }),
      T("abv", abv, 10, H * 0.62, 24, 5, 8.5),
      T("vol", d.ml / 10 + " cl", W - 32, H * 0.62, 22, 5, 8.5),
      T("ingr", "Ingredients: water, malted barley, wheat, hops, yeast.", 10, H * 0.71, W - 20, 7, 6.8, { wrap: 1 }),
      T("warn", "Not suitable during pregnancy.", 10, H * 0.82, W - 20, 4, 6.8),
      T("brew", brand, 10, H * 0.88, W - 20, 4, 7),
    ] };
  }
  const obj = (f, id) => f.objects.find((o) => o.id === id);
  const drop = (f, id) => { f.objects = f.objects.filter((o) => o.id !== id); return f; };
  function buildFiles() {
    const F = [];
    const add = (id, title, f, order, gold, note) => F.push({ id, title, ...f, ...order, gold, note });
    let f;
    f = canFile("Metal can 440ml", "Quillfen Brewing", "Lantern Moth", "Hazy pale ale", "6,5 % vol", 11);
    f.objects.push({ id: "mask", type: "layer", name: "white mask", x: -BLEED, y: -BLEED, w: 212, h: 132 });
    add("L1", "Can 440 ml, clean file", f, { market: "A", material: "clear film", finishes: ["white mask", "matte laminate"] }, [], "A control file: 44 cl, a comma decimal in 6,5 % vol and a white mask layer for clear film are all correct.");
    f = canFile("Metal can 330ml", "Mobrask Ales", "Slow Ferry", "Amber lager", "4.8 % vol", 12);
    Object.assign(obj(f, "art"), { px: [420, 300] });
    add("L2", "Can 330 ml, hero image at screen resolution", f, { market: "B", material: "white paper", finishes: ["gloss laminate"] }, [["res", "art"]], "The hero picture was exported for a web page.");
    f = canFile("Metal can 440ml", "Tundrel Brew Co", "Copper Owl", "Brown ale", "5.6 % vol", 13);
    add("L3", "Can 500 ml order, 440 ml artwork", f, { product: "Metal can 500ml", market: "B", material: "white paper", finishes: ["matte laminate"] }, [["dims", "file"], ["volume", "file"]], "The artwork from last year's 440 ml run was resent for a 500 ml order.");
    f = canFile("Metal can 440ml", "Hazelgrot Brewhouse", "Paper Lanterns", "Saison", "6.2 % vol", 14);
    Object.assign(obj(f, "brew"), { x: 170, w: 30 }); Object.assign(obj(f, "warn"), { x: 1.5 });
    add("L4", "Can 440 ml, text in the seam and the margin", f, { market: "A", material: "white paper", finishes: ["matte laminate"] }, [["seam", "brew"], ["safe", "warn"]], "The brewery line runs into the wrap overlap; the warning sits 1.5 mm from the cut.");
    f = bottleFile("Bottle 330ml", "Vexbrook", "Quiet Harbour", "5.0 % vol", 15);
    drop(f, "abv"); Object.assign(obj(f, "ingr"), { pt: 4.5 });
    add("L5", "Bottle 330 ml, no alcohol strength, tiny ingredients", f, { market: "B", material: "white paper", finishes: [] }, [["abv", "file"], ["small", "ingr"]], "The strength line was deleted with an old sticker area; the ingredients were shrunk to fit.");
    f = bottleFile("Bottle 275ml", "Sprocketfjell", "Night Ladder", "7.1 % vol", 16);
    Object.assign(obj(f, "bg"), { x: 0, y: 0, w: 80, h: 70 }); Object.assign(obj(f, "ingr"), { pt: 6.9 });
    f.objects.push({ id: "logo", type: "image", art: "sun", x: 58, y: 54, w: 12, h: 8, px: [160, 106], space: "RGB" });
    add("L6", "Bottle 275 ml, no bleed, RGB logo", f, { market: "A", material: "white paper", finishes: [] }, [["bleed", "file"], ["colour", "logo"]], "The background stops at the cut line and the logo was placed as an RGB file. The 6.9 pt ingredients are fine at 1.27 mm x-height.");
    f = canFile("Metal can 330ml", "Zorvik Brew Co", "Static Garden", "Sour ale", "4.2 % vol", 17);
    drop(f, "warn"); Object.assign(obj(f, "name"), { cmyk: [100, 100, 100, 100] });
    add("L7", "Can 330 ml, no warning, four-colour black name", f, { market: "A", material: "white paper", finishes: ["gloss laminate"] }, [["warning", "file"], ["colour", "name"]], "Market A needs a pregnancy warning; the name is set in 100/100/100/100 black. The brewery line in a 40/30/30/100 rich black is fine.");
    f = canFile("Metal can 440ml", "Plinkwater", "Long Division", "Double IPA", "8.0 % vol", 18);
    Object.assign(obj(f, "abv"), { type: "outline" }); Object.assign(obj(f, "vol"), { x: 8, y: 54 });
    add("L8", "Can 440 ml, volume on the back panel, strength as outlines", f, { market: "A", material: "white paper", finishes: ["matte laminate"] }, [["fov", "file"]], "The volume moved to the back panel, out of view of the name. The strength line is correct but was converted to outlines, so it is no longer text in the file.");
    f = canFile("Metal can 500ml", "Ottermoor", "Glass Orchard", "Fruited sour", "5.4 % vol", 19);
    drop(f, "ingr"); f.objects.push({ id: "ingrimg", type: "image", art: "badge", baked: "Ingredients: water, barley malt, wheat, raspberry, hops, yeast.", bakedPt: 3.6, x: 8, y: 10, w: 40, h: 12, px: [520, 156], space: "CMYK" });
    add("L9", "Can 500 ml on clear film, no white mask, ingredients baked into a picture", f, { market: "B", material: "clear film", finishes: ["white mask", "matte laminate"] }, [["finish", "file"], ["small", "ingrimg"]], "Clear film was ordered with a white mask but the file has no mask layer. The ingredients are part of a picture, at about 0.66 mm x-height.");
    f = bottleFile("Bottle 330ml", "Quillfen Brewing", "Winter Static", "9.5 % vol", 20);
    Object.assign(obj(f, "art"), { px: [2000, 760] }); Object.assign(obj(f, "brew"), { x: 3.2, w: 40 });
    f.objects.push({ id: "varn", type: "layer", name: "varnish", x: 10, y: 5, w: 70, h: 27 });
    add("L10", "Bottle 330 ml, clean file", f, { market: "A", material: "white paper", finishes: ["sandpaper varnish"] }, [], "A second control: a 715 ppi picture placed small, a brewery line 3.2 mm from the cut and a varnish layer the order asks for.");
    return F;
  }

  // ---------- the preflight (reads the file and the order, never the hand-made list) ----------
  const xh = (o) => o.pt * PT * (o.xr || 0.52); // x-height in mm, assuming a sans face with x-height 0.52 of the point size
  const VOL = /(\d+(?:[.,]\d+)?)\s?(ml|cl|l)\b/i, ABV = /\d+(?:[.,]\d)?\s?%\s?vol\b/i;
  const toMl = (m) => +m[1].replace(",", ".") * { ml: 1, cl: 10, l: 1000 }[m[2].toLowerCase()];
  const box = (o) => ({ x: o.x, y: o.y, w: o.w, h: o.h });
  function preflight(file, th) {
    const out = [], add = (check, objId, region, msg) => out.push({ check, obj: objId, region, msg });
    const W = file.trim.w, H = file.trim.h, die = DIE[file.product], whole = { x: 0, y: 0, w: W, h: H };
    const isCan = die ? die.kind === "can" : W > 150;
    if (!die) add("dims", "file", whole, `no die-cut on record for "${file.product}"`);
    else if (Math.abs(W - die.w) > 0.5 || Math.abs(H - die.h) > 0.5) add("dims", "file", whole, `trim is ${W} × ${H} mm; the ${file.product} die-cut is ${die.w} × ${die.h} mm`);
    const art = file.objects.filter((o) => o.type !== "layer");
    const ext = { left: -Math.min(...art.map((o) => o.x)), top: -Math.min(...art.map((o) => o.y)), right: Math.max(...art.map((o) => o.x + o.w)) - W, bottom: Math.max(...art.map((o) => o.y + o.h)) - H };
    const short = Object.entries(ext).filter(([, v]) => v < BLEED - 0.01);
    if (short.length) add("bleed", "file", short.map(([s]) => ({ left: { x: -BLEED, y: -BLEED, w: BLEED, h: H + 2 * BLEED }, right: { x: W, y: -BLEED, w: BLEED, h: H + 2 * BLEED }, top: { x: -BLEED, y: -BLEED, w: W + 2 * BLEED, h: BLEED }, bottom: { x: -BLEED, y: H, w: W + 2 * BLEED, h: BLEED } }[s])), `art stops short of the ${BLEED} mm bleed on: ${short.map(([s, v]) => `${s} (${Math.max(0, v).toFixed(1)} mm)`).join(", ")}`);
    for (const o of art) {
      if (o.type === "image") {
        const ppi = Math.min(o.px[0] / (o.w / 25.4), o.px[1] / (o.h / 25.4));
        if (ppi < th.ppi) add("res", o.id, box(o), `${o.px[0]} × ${o.px[1]} px placed at ${o.w} × ${o.h} mm is ${Math.round(ppi)} ppi (minimum ${th.ppi})`);
      }
      if (o.space === "RGB") add("colour", o.id, box(o), "RGB object in a CMYK print file; it will be converted and can shift");
      else if (o.cmyk) { const tac = o.cmyk.reduce((a, b) => a + b, 0); if (tac > th.tac) add("colour", o.id, box(o), `total ink ${tac}% (C${o.cmyk[0]} M${o.cmyk[1]} Y${o.cmyk[2]} K${o.cmyk[3]}) is over the ${th.tac}% profile limit`); }
      if (o.type !== "text") continue;
      const s = th.safe;
      if (o.x < s || o.y < s || o.x + o.w > W - s || o.y + o.h > H - s) {
        const gap = Math.min(o.x, o.y, W - o.x - o.w, H - o.y - o.h);
        add("safe", o.id, box(o), `text ${gap.toFixed(1)} mm from the cut line (keep ${s} mm clear)`);
      }
      if (isCan && o.x + o.w > W - SEAM) add("seam", o.id, { x: Math.max(o.x, W - SEAM), y: o.y, w: o.x + o.w - Math.max(o.x, W - SEAM), h: o.h }, `text runs ${(o.x + o.w - (W - SEAM)).toFixed(1)} mm into the ${SEAM} mm wrap overlap`);
      if (xh(o) < th.xh) add("small", o.id, box(o), `${o.pt} pt is about ${xh(o).toFixed(2)} mm x-height (minimum ${th.xh} mm)`);
    }
    const texts = art.filter((o) => o.type === "text");
    const volT = texts.find((t) => VOL.test(t.text)), abvT = texts.find((t) => ABV.test(t.text));
    if (!volT) add("volume", "file", whole, "no net volume (ml, cl or l) found in the text");
    else if (die && toMl(volT.text.match(VOL)) !== die.ml) add("volume", "file", box(volT), `label says ${toMl(volT.text.match(VOL))} ml; the order is ${die.ml} ml`);
    if (!abvT) add("abv", "file", whole, "no alcohol strength written as \"x % vol\" found in the text");
    const rule = MARKETS[file.market];
    if (rule && rule.warn && !texts.some((t) => rule.warn.test(t.text))) add("warning", "file", whole, `${file.market === "A" ? "Market A" : "this market"} needs a pregnancy warning; none found in the text`);
    if (isCan && texts.length) {
      const name = texts.slice().sort((a, b) => b.pt - a.pt)[0], three = [name, volT, abvT].filter(Boolean), cx = three.map((t) => t.x + t.w / 2);
      const spread = Math.max(...cx) - Math.min(...cx);
      if (spread > W / 3) { const x0 = Math.min(...three.map((t) => t.x)), y0 = Math.min(...three.map((t) => t.y)); add("fov", "file", { x: x0, y: y0, w: Math.max(...three.map((t) => t.x + t.w)) - x0, h: Math.max(...three.map((t) => t.y + t.h)) - y0 }, `${three.length === 3 ? "name, volume and % vol" : "the name and the " + (volT ? "volume" : "% vol")} are ${spread.toFixed(0)} mm apart around the can; one view is about ${(W / 3).toFixed(0)} mm`); }
    }
    const layers = file.objects.filter((o) => o.type === "layer").map((o) => o.name.toLowerCase()), fin = (file.finishes || []).map((x) => x.toLowerCase());
    if (fin.includes("white mask") && !layers.includes("white mask")) add("finish", "file", whole, `order has "white mask" on ${file.material || "this material"}; the file has no white mask layer`);
    if (layers.includes("varnish") && !fin.some((x) => /varnish/.test(x))) add("finish", "file", box(file.objects.find((o) => o.name === "varnish")), "file has a varnish layer the order does not include");
    return out;
  }
  const CHECKS = { dims: "Size vs ordered container", bleed: "Bleed", res: "Image resolution", safe: "Text inside the cut margin", seam: "Text in the can seam", small: "Text too small to read", volume: "Net volume", abv: "Alcohol strength (% vol)", warning: "Required warning", fov: "Name, volume, % vol in one view", colour: "Colour outside the print profile", finish: "Finishing layers vs order" };
  function scoreAll(files, th) {
    const per = Object.fromEntries(Object.keys(CHECKS).map((k) => [k, { gold: 0, tp: 0, fp: 0 }])), rows = [];
    let tp = 0, fp = 0, gold = 0;
    for (const f of files) {
      const found = preflight(f, th), g = new Set(f.gold.map(([c, o]) => c + "|" + o)), got = new Set(found.map((x) => x.check + "|" + x.obj));
      f.gold.forEach(([c]) => per[c].gold++);
      got.forEach((k) => { const c = k.split("|")[0]; if (g.has(k)) { per[c].tp++; tp++; } else { per[c].fp++; fp++; } });
      gold += g.size; rows.push({ id: f.id, found, hit: [...got].filter((k) => g.has(k)), fa: [...got].filter((k) => !g.has(k)), miss: [...g].filter((k) => !got.has(k)) });
    }
    return { tp, fp, gold, per, rows };
  }

  // ---------- drawing the synthetic artwork ----------
  function artSvg(o, seed) {
    const r = rng(seed), clip = `clip-${o.id}-${seed}`;
    let g = `<clipPath id="${clip}"><rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}"/></clipPath><g clip-path="url(#${clip})">`;
    if (o.art === "peaks") {
      g += `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="#f4c27a"/><circle cx="${o.x + o.w * 0.7}" cy="${o.y + o.h * 0.35}" r="${o.h * 0.16}" fill="#fff4d6"/>`;
      ["#6b8f71", "#3f6650", "#22392f"].forEach((c, k) => { let pts = `${o.x},${o.y + o.h}`; for (let i = 0; i <= 8; i++) pts += ` ${o.x + (o.w * i) / 8},${o.y + o.h * (0.35 + 0.18 * k + 0.25 * r())}`; g += `<polygon points="${pts} ${o.x + o.w},${o.y + o.h}" fill="${c}"/>`; });
    } else if (o.art === "hops") {
      g += `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="#dfe9c6"/>`;
      for (let i = 0; i < 9; i++) { const cx = o.x + o.w * (0.08 + 0.84 * r()), cy = o.y + o.h * (0.15 + 0.7 * r()), rr = o.h * (0.12 + 0.12 * r()); g += `<ellipse cx="${cx}" cy="${cy}" rx="${rr * 0.75}" ry="${rr}" fill="#7fa650" stroke="#4d6b2e" stroke-width=".4"/>`; }
    } else if (o.art === "sun") {
      g += `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="#00c8ff"/><circle cx="${o.x + o.w / 2}" cy="${o.y + o.h / 2}" r="${o.h * 0.35}" fill="#7a00ff"/>`;
    } else if (o.art === "badge") {
      g += `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="#fff" stroke="#999" stroke-width=".2"/><text x="${o.x + 1}" y="${o.y + 3}" font-size="${o.bakedPt * PT}" font-family="Helvetica,Arial,sans-serif" fill="#333">${esc(o.baked)}</text>`;
    }
    return g + "</g>";
  }
  function textSvg(o) {
    const fs = o.pt * PT, words = o.text.split(" "), lines = [];
    if (o.wrap) { let cur = ""; const per = o.w / (fs * 0.5); for (const w of words) { if ((cur + " " + w).trim().length > per && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); } lines.push(cur); } else lines.push(o.text);
    const x = o.anchor === "middle" ? o.x + o.w / 2 : o.x;
    return `<text x="${x}" y="${o.y + fs}" font-size="${fs}" font-family="Helvetica,Arial,sans-serif" font-weight="${o.pt > 15 ? 800 : 400}" fill="${o.fill}" text-anchor="${o.anchor === "middle" ? "middle" : "start"}">${lines.map((l, i) => `<tspan x="${x}" dy="${i ? fs * 1.2 : 0}">${esc(l)}</tspan>`).join("")}</text>`;
  }
  function labelSvg(f, findings) {
    const W = f.trim.w, H = f.trim.h, m = 9, die = DIE[f.product], isCan = die ? die.kind === "can" : W > 150;
    let s = `<svg viewBox="${-m} ${-m} ${W + 2 * m} ${H + 2 * m}" width="100%" role="img" aria-label="Synthetic label artwork" style="background:#f2f1ec;border-radius:8px"><defs><pattern id="wsb-hatch" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="2" stroke="#8a5a00" stroke-width=".35"/></pattern></defs>`;
    for (const o of f.objects) {
      if (o.type === "shape") s += `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${o.fill}"/>`;
      else if (o.type === "image") s += artSvg(o, (f.seed || 1) * 31 + o.id.length);
      else if (o.type === "text" || o.type === "outline") s += textSvg(o);
    }
    s += `<rect x="${-BLEED}" y="${-BLEED}" width="${W + 2 * BLEED}" height="${H + 2 * BLEED}" fill="none" stroke="#b3261e" stroke-width=".25" stroke-dasharray="1 1"/>`;
    s += `<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#17181c" stroke-width=".35"/>`;
    s += `<rect x="${state.th.safe}" y="${state.th.safe}" width="${W - 2 * state.th.safe}" height="${H - 2 * state.th.safe}" fill="none" stroke="#2f5bea" stroke-width=".25" stroke-dasharray="1.5 1"/>`;
    if (isCan) s += `<rect x="${W - SEAM}" y="0" width="${SEAM}" height="${H}" fill="url(#wsb-hatch)" opacity=".55"/><text x="${W - SEAM / 2}" y="${H + 5.5}" font-size="3" text-anchor="middle" fill="#8a5a00">seam</text>`;
    findings.forEach((x, i) => {
      const regs = Array.isArray(x.region) ? x.region : [x.region];
      regs.forEach((g) => { s += `<rect x="${g.x - 0.6}" y="${g.y - 0.6}" width="${g.w + 1.2}" height="${g.h + 1.2}" fill="rgba(179,38,30,.10)" stroke="#b3261e" stroke-width=".6" rx=".8"/>`; });
      const g = regs[0], cx = Math.min(W + m - 3, Math.max(-m + 3, g.x + 1.5 + (i % 3) * 5)), cy = Math.max(-m + 3, g.y - 1.5);
      s += `<circle cx="${cx}" cy="${cy}" r="2.6" fill="#b3261e"/><text x="${cx}" y="${cy + 1.1}" font-size="3.2" text-anchor="middle" fill="#fff" font-weight="700">${i + 1}</text>`;
    });
    return s + "</svg>";
  }

  // ---------- raster path for an uploaded PNG or JPG ----------
  // img = {data, width, height} (RGBA, analysis size); natural = [w, h] of the file in pixels.
  function analyseRaster(img, natural, product, th) {
    const die = DIE[product], out = [], W = img.width, H = img.height, A = img.data;
    const full = [die.w + 2 * BLEED, die.h + 2 * BLEED], ar = natural[0] / natural[1];
    const off1 = Math.abs(ar - full[0] / full[1]) / (full[0] / full[1]), off2 = Math.abs(ar - die.w / die.h) / (die.w / die.h);
    let mm, hasBleed = true;
    if (Math.min(off1, off2) < 0.01 && off1 <= off2) mm = full; else if (Math.min(off1, off2) < 0.01) { mm = [die.w, die.h]; hasBleed = false; } else { mm = full; out.push({ check: "dims", msg: `image is ${natural[0]} × ${natural[1]} px (ratio ${ar.toFixed(3)}); the ${product} die-cut with bleed is ${full[0]} × ${full[1]} mm (ratio ${(full[0] / full[1]).toFixed(3)})`, cells: [] }); }
    if (!hasBleed) out.push({ check: "bleed", msg: `proportions match the trim size without the ${BLEED} mm bleed, so the art has no bleed`, cells: [] });
    const ppi = natural[0] / (mm[0] / 25.4);
    if (ppi < th.ppi) out.push({ check: "res", msg: `${natural[0]} px across ${mm[0]} mm is ${Math.round(ppi)} ppi (minimum ${th.ppi})`, cells: [] });
    const pxmm = W / mm[0], off = hasBleed ? BLEED : 0, lum = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) lum[i] = 0.299 * A[4 * i] + 0.587 * A[4 * i + 1] + 0.114 * A[4 * i + 2];
    const edge = (x, y) => x < 1 || y < 1 || x >= W - 1 || y >= H - 1 ? 0 : Math.abs(lum[y * W + x + 1] - lum[y * W + x - 1]) + Math.abs(lum[(y + 1) * W + x] - lum[(y - 1) * W + x]);
    // Cells of about 8 mm along the band between the cut line and the safe line (and the seam on cans).
    const cellMm = 8, cells = [], tr = (v) => (v + off) * pxmm, TW = die.w, TH = die.h, s = th.safe;
    for (let x = 0; x < TW; x += cellMm) { cells.push([x, 0, Math.min(cellMm, TW - x), s]); cells.push([x, TH - s, Math.min(cellMm, TW - x), s]); }
    for (let y = s; y < TH - s; y += cellMm) { cells.push([0, y, s, Math.min(cellMm, TH - s - y)]); cells.push([TW - s, y, s, Math.min(cellMm, TH - s - y)]); }
    if (die.kind === "can") for (let y = 0; y < TH; y += cellMm) cells.push([TW - SEAM, y, SEAM - s, Math.min(cellMm, TH - y), "seam"]);
    const busy = [];
    for (const c of cells) {
      let n = 0, hit = 0;
      for (let y = Math.floor(tr(c[1])); y < Math.ceil(tr(c[1] + c[3])); y++) for (let x = Math.floor(tr(c[0])); x < Math.ceil(tr(c[0] + c[2])); x++) { n++; if (edge(x, y) > 90) hit++; }
      if (n && hit / n > 0.04) busy.push({ x: c[0], y: c[1], w: c[2], h: c[3], seam: !!c[4], d: hit / n });
    }
    const bs = busy.filter((b) => !b.seam), bm = busy.filter((b) => b.seam);
    if (bs.length) out.push({ check: "safe", msg: `${bs.length} spot${bs.length > 1 ? "s" : ""} with sharp detail (text, lines or logos) inside the ${s} mm margin`, cells: bs });
    if (bm.length) out.push({ check: "seam", msg: `${bm.length} spot${bm.length > 1 ? "s" : ""} with sharp detail in the ${SEAM} mm wrap overlap`, cells: bm });
    // Very saturated greens, blues and violets: a rough flag for RGB colours that CMYK presses usually cannot match.
    const g = [], step = 10;
    for (let y0 = 0; y0 < TH; y0 += step) for (let x0 = 0; x0 < TW; x0 += step) {
      let n = 0, hot = 0;
      for (let y = Math.floor(tr(y0)); y < Math.min(H, Math.ceil(tr(y0 + step))); y++) for (let x = Math.floor(tr(x0)); x < Math.min(W, Math.ceil(tr(x0 + step))); x++) {
        const i = 4 * (y * W + x), R = A[i], G = A[i + 1], B = A[i + 2], mx = Math.max(R, G, B), mn = Math.min(R, G, B); n++;
        if (mx < 190 || (mx - mn) / mx < 0.85) continue;
        let hue = mx === R ? 60 * (((G - B) / (mx - mn)) % 6) : mx === G ? 60 * ((B - R) / (mx - mn) + 2) : 60 * ((R - G) / (mx - mn) + 4); if (hue < 0) hue += 360;
        if (hue >= 90 && hue < 300) hot++;
      }
      if (n && hot / n > 0.02) g.push({ x: x0, y: y0, w: Math.min(step, TW - x0), h: Math.min(step, TH - y0), d: hot / n });
    }
    if (g.length) out.push({ check: "colour", msg: `${g.length} area${g.length > 1 ? "s" : ""} of very saturated green, blue or violet that will likely shift in CMYK`, cells: g });
    return { out, ppi, mm, hasBleed, off };
  }

  // ---------- page ----------
  const state = { files: null, cur: 0, th: { ppi: 300, safe: 3, xh: 1.2, tac: 300 }, edited: null };
  const $ = (id) => document.getElementById(id);
  function readTh() { state.th = { ppi: +$("wsb-ppi").value, safe: +$("wsb-safe").value, xh: +$("wsb-xh").value, tac: +$("wsb-tac").value }; $("wsb-ppi-v").textContent = state.th.ppi; $("wsb-safe-v").textContent = state.th.safe; $("wsb-xh-v").textContent = state.th.xh.toFixed(1); $("wsb-tac-v").textContent = state.th.tac; }
  function showFile() {
    const base = state.files[state.cur], f = state.edited || base, found = preflight(f, state.th);
    const g = state.edited ? null : new Set(base.gold.map(([c, o]) => c + "|" + o)), got = new Set(found.map((x) => x.check + "|" + x.obj));
    $("wsb-tabs").innerHTML = state.files.map((x, i) => `<button data-i="${i}" class="${i === state.cur ? "on" : ""}">${x.id}</button>`).join("");
    document.querySelectorAll("#wsb-tabs button").forEach((b) => (b.onclick = () => { state.cur = +b.dataset.i; state.edited = null; $("wsb-json").value = JSON.stringify(strip(state.files[state.cur]), null, 1); showFile(); }));
    $("wsb-art").innerHTML = `<div class="label">${esc(base.id)} · ${esc(base.title)}${state.edited ? " (edited)" : ""}</div>${labelSvg(f, found)}<div class="small note" style="margin-top:6px">Solid line: cut. Red dashes: ${BLEED} mm bleed. Blue dashes: ${state.th.safe} mm safe margin.${DIE[f.product] && DIE[f.product].kind === "can" ? ` Hatched: ${SEAM} mm wrap overlap.` : ""}</div>`;
    const tag = (x) => !g ? "" : g.has(x.check + "|" + x.obj) ? '<span class="pill good">real problem</span>' : '<span class="pill warn">false alarm</span>';
    const missed = g ? [...g].filter((k) => !got.has(k)) : [];
    $("wsb-find").innerHTML = `<div class="card"><div class="label">Order</div><div class="small">${esc(f.product)} · ${esc(f.material || "")}${(f.finishes || []).length ? " · " + f.finishes.map(esc).join(" + ") : ""}<br>${esc((MARKETS[f.market] || { label: "unknown market" }).label)}<br>File trim ${f.trim.w} × ${f.trim.h} mm</div></div>
      <div class="label" style="margin-top:12px">Preflight: ${found.length} finding${found.length === 1 ? "" : "s"}</div>${found.length ? found.map((x, i) => `<div class="case ${g && !g.has(x.check + "|" + x.obj) ? "" : "fail"}"><span class="pill bad">${i + 1}</span> <b>${esc(CHECKS[x.check])}</b> ${tag(x)}<div class="small">${x.obj === "file" ? "" : `<span class="mono">${esc(x.obj)}</span> · `}${esc(x.msg)}</div></div>`).join("") : '<span class="pill good">every check passes</span>'}
      ${missed.map((k) => `<div class="case"><span class="pill bad">missed</span> <b>${esc(CHECKS[k.split("|")[0]])}</b> <span class="mono small">${esc(k.split("|")[1])}</span></div>`).join("")}
      ${g ? `<p class="small note" style="margin-top:8px">Checked by hand: ${esc(base.note)}</p>` : ""}`;
    showScore();
  }
  const strip = (f) => ({ product: f.product, market: f.market, material: f.material, finishes: f.finishes, trim: f.trim, objects: f.objects });
  function showScore() {
    const sc = scoreAll(state.files, state.th);
    $("wsb-score").innerHTML = `<div class="grid3"><div class="card"><div class="stat">${sc.tp}/${sc.gold}</div><div class="note">hand-marked problems found</div></div><div class="card"><div class="stat">${sc.fp}</div><div class="note">false alarms</div></div><div class="card"><div class="stat">${sc.gold - sc.tp}</div><div class="note">missed</div></div></div>
      <div class="tablewrap" style="margin-top:10px"><table><tr><th>Check</th><th>Hand-marked</th><th>Found</th><th>False alarms</th></tr>${Object.entries(sc.per).map(([k, v]) => `<tr><td>${esc(CHECKS[k])}</td><td>${v.gold}</td><td>${v.tp}</td><td>${v.fp ? `<span class="pill warn">${v.fp}</span>` : 0}</td></tr>`).join("")}</table></div>
      <p class="small note">${sc.rows.filter((r) => r.miss.length || r.fa.length).map((r) => `${r.id}: ${r.miss.map((k) => "missed " + k).concat(r.fa.map((k) => "false alarm " + k)).join(", ")}`).join(" · ") || "No misses and no false alarms at these settings."}</p>`;
  }
  function onUpload(file) {
    const prod = $("wsb-uprod").value, rd = new FileReader();
    rd.onload = () => { const im = new Image(); im.onload = () => {
      const scale = Math.min(1, 900 / im.naturalWidth), cv = $("wsb-canvas"), ctx = cv.getContext("2d");
      cv.width = Math.round(im.naturalWidth * scale); cv.height = Math.round(im.naturalHeight * scale); ctx.drawImage(im, 0, 0, cv.width, cv.height);
      const res = analyseRaster(ctx.getImageData(0, 0, cv.width, cv.height), [im.naturalWidth, im.naturalHeight], prod, state.th), px = cv.width / res.mm[0];
      ctx.lineWidth = 2;
      res.out.forEach((f) => f.cells.forEach((c) => { ctx.strokeStyle = f.check === "colour" ? "#8a5a00" : "#b3261e"; ctx.fillStyle = f.check === "colour" ? "rgba(138,90,0,.18)" : "rgba(179,38,30,.18)"; ctx.fillRect((c.x + res.off) * px, (c.y + res.off) * px, c.w * px, c.h * px); ctx.strokeRect((c.x + res.off) * px, (c.y + res.off) * px, c.w * px, c.h * px); }));
      ctx.strokeStyle = "#2f5bea"; ctx.setLineDash([6, 4]); ctx.strokeRect(res.off * px, res.off * px, DIE[prod].w * px, DIE[prod].h * px); ctx.setLineDash([]);
      $("wsb-uout").innerHTML = `<div class="small">${im.naturalWidth} × ${im.naturalHeight} px read as ${res.mm[0]} × ${res.mm[1]} mm (${res.hasBleed ? "trim plus bleed" : "trim only"}), ${Math.round(res.ppi)} ppi.</div>${res.out.length ? res.out.map((f) => `<div class="case fail"><b>${esc(CHECKS[f.check])}</b><div class="small">${esc(f.msg)}</div></div>`).join("") : '<span class="pill good">no raster problems found</span>'}<p class="small note">A flat picture has no text objects, so volume, % vol, warning and x-height checks need the print PDF; this path only checks size, resolution, detail near the cut and seam, and very saturated colours.</p>`;
    }; im.src = rd.result; };
    rd.readAsDataURL(file);
  }
  window.addEventListener("DOMContentLoaded", () => {
    state.files = buildFiles(); readTh();
    ["wsb-ppi", "wsb-safe", "wsb-xh", "wsb-tac"].forEach((id) => ($(id).oninput = () => { readTh(); showFile(); }));
    $("wsb-json").value = JSON.stringify(strip(state.files[0]), null, 1);
    $("wsb-run").onclick = () => { try { const j = JSON.parse($("wsb-json").value); if (!j.trim || !Array.isArray(j.objects)) throw new Error("needs trim {w, h} and an objects array"); state.edited = { ...j, id: "edited", title: "edited" }; $("wsb-jerr").textContent = ""; showFile(); } catch (e) { $("wsb-jerr").textContent = e.message; } };
    $("wsb-reset").onclick = () => { state.edited = null; $("wsb-json").value = JSON.stringify(strip(state.files[state.cur]), null, 1); $("wsb-jerr").textContent = ""; showFile(); };
    $("wsb-uprod").innerHTML = Object.keys(DIE).map((k) => `<option>${k}</option>`).join("");
    $("wsb-file").onchange = (e) => e.target.files[0] && onUpload(e.target.files[0]);
    showFile();
  });
})();
