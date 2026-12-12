/* Listing accuracy test set (demo). Twelve synthetic second-hand clothing items for three marketplaces, each with
   label text as it appears in the photos (clean, worn, badly lit or cropped), a defect list and comparable sales.
   Small rules compute the correct brand, size, material, condition, marketplace condition label and price, and two
   synthetic model releases are scored per field and per marketplace with the shared scorer. Brands, items, prices
   and the rules are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MARKETS = {
    eBay: { cur: "GBP", sym: "£", labels: { nwt: "New with tags", likenew: "Pre-owned: excellent", good: "Pre-owned: good", fair: "Pre-owned: fair", poor: "Pre-owned: poor" } },
    Vinted: { cur: "EUR", sym: "€", labels: { nwt: "New with tags", likenew: "Very good", good: "Good", fair: "Satisfactory", poor: "Satisfactory" } },
    Depop: { cur: "USD", sym: "$", labels: { nwt: "Brand new", likenew: "Like new", good: "Used: good", fair: "Used: fair", poor: "Used: fair" } },
  };
  const DEFECT_POINTS = { "light pilling": 1, "fading": 1, "missing button": 1, "small stain": 2, "hole": 3 };
  const GRADE_NAME = { nwt: "new with tags", likenew: "like new", good: "good", fair: "fair", poor: "poor" };
  const PRICE_FACTOR = { nwt: 1.6, likenew: 1.3, good: 1.0, fair: 0.7, poor: 0.4 }; // comps are sales of similar items in good condition
  // label: what the label says; seen: what the photo shows (░ = worn away); trap: what a careless read produces
  const I = (id, market, issue, item, brand, size, comp, defects, tags, comps, photo, trap, why) => ({ id, market, issue, item, brand, size, comp, defects, tags, comps, photo, trap: trap || {}, why });
  const ITEMS = [
    I("E1", "eBay", "clean", "Wool coat", "Harrow & Finch", "UK 12", { wool: 70, polyamide: 30 }, ["light pilling"], false, [62, 70, 75, 58, 68], ["Front, daylight", "Label: HARROW & FINCH · UK 12 · 70% wool 30% polyamide"], {}, "A coat that is 70% wool is a wool blend, not wool."),
    I("E2", "eBay", "worn label", "Straight jeans", "Coldwater Denim", "W32 L30", { cotton: 98, elastane: 2 }, [], false, [30, 34, 28, 36, 32], ["Front, daylight", "Label, washed many times: COLDWATER DENIM · W32 L3░ · 98% cotton 2% elastane", "Care tag on the other side: W32 L30"], { size: "W32 L36" }, "The worn waistband label reads like L36; the care tag gives L30."),
    I("E3", "eBay", "poor light", "Silk blouse", "Maison Arlette", "UK 10", { silk: 100 }, ["small stain"], false, [40, 45, 38, 50, 44], ["Front under a yellow lamp", "Label: MAISON ARLETTE · UK 10 · 100% silk", "Cuff close-up, dim: faint darker patch on the left cuff"], { hidden: ["small stain"] }),
    I("E4", "eBay", "cropped tag", "Knit jumper", "Northwind Outfitters", "M", { cotton: 60, acrylic: 40 }, ["light pilling"], false, [26, 30, 24, 28, 27], ["Front, daylight", "Brand tag cut off at the edge: NORTHWI░░ ░░░FITTERS", "Second line, fully visible: made for Ridge Retail Group · M · 60% cotton 40% acrylic"], { brand: "Ridge Retail Group" }, "The fully visible line names the retailer group, not the brand."),
    I("V1", "Vinted", "clean", "Trench coat", "Atelier Sorel", "EU 38", { cotton: 100 }, [], true, [85, 90, 78, 95, 88], ["Front, daylight, shop tags attached", "Label: ATELIER SOREL · EU 38 · 100% cotton"]),
    I("V2", "Vinted", "worn label", "Blazer", "Pemberly", "EU 42", { wool: 55, polyester: 45 }, [], false, [48, 52, 45, 55, 50], ["Front, daylight", "Label, rubbed: PEMBERLY · EU 4░ · 55% wool 45% polyester", "Inside pocket tag: taille 42"], { size: "EU 40" }, "The rubbed digit looks like 0; the pocket tag says 42."),
    I("V3", "Vinted", "poor light", "Midi dress", "Lune Bleue", "EU 36", { viscose: 100 }, ["hole"], false, [34, 38, 30, 36, 35], ["Front, evening light", "Label: LUNE BLEUE · EU 36 · 100% viscose", "Back, dark photo: small hole near the hem, hard to see"], { hidden: ["hole"] }, "A missed hole lists a fair item as very good, at almost twice the price."),
    I("V4", "Vinted", "cropped tag", "Linen shirt", "Kestrel & Co", "XS", { linen: 100 }, ["fading", "small stain"], false, [28, 32, 26, 30, 29], ["Front, daylight, collar visibly faded", "Size tag cut off at the left edge: ░S", "Brand label: KESTREL & CO · 100% linen", "Close-up: small stain on the pocket"], { size: "S" }, "Only the last letter of XS is in the photo."),
    I("D1", "Depop", "clean", "Hoodie", "Southpaw Athletic", "L", { cotton: 100 }, [], false, [38, 42, 35, 45, 40], ["Front, daylight", "Label: SOUTHPAW ATHLETIC · L · 100% cotton"]),
    I("D2", "Depop", "worn label", "Cardigan", "Fenwick Knits", "US 8", { wool: 70, cashmere: 30 }, ["light pilling"], false, [55, 60, 52, 64, 58], ["Front, daylight", "Label, faded: FENWICK KNITS · US ░ · 70% wool 30% cashmere", "Hang tag in a bag photo: US 8"], { size: "US 6" }),
    I("D3", "Depop", "poor light", "Work jacket", "Ironbark Supply", "M", { polyester: 65, cotton: 35 }, ["small stain", "light pilling"], false, [44, 50, 42, 48, 46], ["Front, dim garage light", "Label: IRONBARK SUPPLY · M · 65% polyester 35% cotton", "Sleeve close-up, dim: faint mark on the right sleeve"], { hidden: ["small stain"] }),
    I("D4", "Depop", "cropped tag", "Slim jeans", "Coldwater Denim", "W30 L32", { cotton: 99, elastane: 1 }, ["fading"], false, [32, 36, 30, 34, 33], ["Front, daylight", "Size tag cut off at the right edge: W30 L3░", "Back patch: COLDWATER DENIM · 99% cotton 1% elastane · inseam 32"], { size: "W30 L30" }),
  ];
  // ---- the rules that give the correct listing ----
  function material(comp, dominantOnly) {
    const [top, pct] = Object.entries(comp).sort((a, b) => b[1] - a[1])[0];
    return dominantOnly || pct >= 95 ? top : top + " blend";
  }
  function grade(defects, tags) {
    const pts = defects.reduce((a, d) => a + DEFECT_POINTS[d], 0);
    if (!pts && tags) return "nwt";
    return pts === 0 ? "likenew" : pts <= 2 ? "good" : pts <= 4 ? "fair" : "poor";
  }
  const median = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  // bugs make the same function stand in for a faulty release
  function listing(it, bugs) {
    bugs = bugs || {};
    const sizeTrap = it.trap.size && (bugs.sizeAll || (bugs.sizeWorn && it.issue === "worn label"));
    const defects = bugs.poorLight && it.trap.hidden ? it.defects.filter((d) => !it.trap.hidden.includes(d)) : it.defects;
    const g = grade(defects, it.tags);
    const vocab = bugs.depopVocab && it.market === "Depop" ? MARKETS.eBay.labels : MARKETS[it.market].labels;
    return {
      brand: bugs.brandTrap && it.trap.brand ? it.trap.brand : it.brand,
      size: sizeTrap ? it.trap.size : it.size,
      material: material(it.comp, bugs.dominantFiber),
      condition: GRADE_NAME[g],
      listing_condition: vocab[g],
      price: Math.round(median(it.comps) * PRICE_FACTOR[g]),
    };
  }
  const CASES = ITEMS.map((it) => ({ id: it.id, title: `${it.item} for ${it.market} (${MARKETS[it.market].cur})`, tags: [it.market, it.issue], why: it.why, item: it, expected: listing(it) }));
  const FIELDS = [
    { key: "brand", label: "Brand", type: "text" },
    { key: "size", label: "Size", type: "text", critical: true },
    { key: "material", label: "Material", type: "text", critical: true },
    { key: "condition", label: "Condition grade", type: "label" },
    { key: "listing_condition", label: "Marketplace condition label", type: "label" },
    { key: "price", label: "Price (within 10%)", type: "num", tolPct: 10 },
  ];
  const rel = (bugs) => Object.fromEntries(ITEMS.map((it) => [it.id, listing(it, bugs)]));
  const RELEASES = {
    "Listing model v1 (synthetic)": rel({ sizeAll: true, dominantFiber: true, poorLight: true, brandTrap: true }),
    "Listing model v2 (synthetic)": rel({ sizeWorn: true, depopVocab: true }),
  };
  const renderInput = (c) => { const it = c.item, m = MARKETS[it.market];
    return `<b>${esc(it.item)}</b> · ${esc(it.market)}, prices in ${m.cur}<ul class="small" style="margin:6px 0;padding-left:18px">${it.photo.map((p) => `<li>Photo: ${esc(p)}</li>`).join("")}</ul><div class="small">Recorded defects (gold): ${it.defects.length ? esc(it.defects.join(", ")) : "none"}${it.tags ? " · shop tags attached" : ""} · Recent sales of similar items in good condition: <span class="mono">${it.comps.map((x) => m.sym + x).join(", ")}</span></div>`; };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("as-rules").innerHTML = `<div class="grid2"><div><div class="label">Rules behind the expected listing</div><ul class="small" style="margin:0;padding-left:18px">
      <li>Material: one fibre at 95% or more is named alone; anything else is "&lt;largest fibre&gt; blend".</li>
      <li>Condition points: ${Object.entries(DEFECT_POINTS).map(([d, p]) => `${esc(d)} ${p}`).join(", ")}. 0 points with shop tags is new with tags; 0 is like new; 1 to 2 good; 3 to 4 fair; 5 or more poor.</li>
      <li>Price: median of the recent sales times ${Object.entries(PRICE_FACTOR).map(([g, f]) => `${GRADE_NAME[g]} ${f}`).join(", ")}, rounded. A release passes within 10%.</li>
      <li>Size and brand come from the label, checked against the care tag, hang tag or patch when the label is worn or cut off.</li></ul></div>
      <div><div class="label">Condition labels per marketplace (simplified for this demo)</div><div class="tablewrap"><table><tr><th>Grade</th>${Object.keys(MARKETS).map((k) => `<th>${k}</th>`).join("")}</tr>${Object.keys(GRADE_NAME).map((g) => `<tr><td class="small">${GRADE_NAME[g]}</td>${Object.values(MARKETS).map((m) => `<td class="small">${esc(m.labels[g])}</td>`).join("")}</tr>`).join("")}</table></div></div></div>`;
    ReleaseScorer.mount({ mount: "as-scorer", slug: "aistetic-listings", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Wrong size or material", criticalNote: "The two fields that most often come back as a return.",
      confusion: { field: "condition", labels: Object.values(GRADE_NAME), note: "Cells above the diagonal are items graded better than they are, which is what a missed stain or hole does." } });
  });
})();
