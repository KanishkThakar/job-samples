/* Agent-readable product data test set (demo). A small synthetic catalogue (products, variants with attributes,
   price variants on a retail and a trade price list, spec tables, English and Norwegian descriptions, a subscription
   plan) with traps planted on purpose, 20 shopper questions with the right answer marked by hand, a feed builder
   that decides what an AI agent gets to see, a deliberately literal agent that answers only from that feed, and a
   scorer for every catalogue version and feed setting. Everything is invented; the Norwegian text was written by a
   non-native speaker. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // ---------- Synthetic catalogue (invented shop "Halvren Living", prices in NOK) ----------
  // prices: price variants by price list. retail = consumer price list, trade = B2B price list.
  // desc: the description component per language. terms: a separate rich-text block (subscription terms).
  const CAT = [
    { id: "9001", name: "Ullvaro wool throw", shape: "Textile", variants: [{ sku: "HLV-UT-01", attrs: { colour: "Sand" } }, { sku: "HLV-UT-02", attrs: { colour: "Moss" } }],
      prices: { retail: 1290 }, specs: { Material: "100% wool", Weight: "1.2 kg" },
      desc: { en: "Woven from undyed wool on a slow loom. Each throw measures 130 x 170 cm.", no: "Vevd av ufarget ull. Hvert pledd måler 130 x 170 cm." } },
    { id: "9002", name: "Brattvo mug", shape: "Tableware", variants: [{ sku: "HLV-BM-25", attrs: { size: "250 ml" } }, { sku: "HLV-BM-35", attrs: { size: "350 ml" } }],
      prices: { retail: 229 }, specs: { Material: "Stoneware", Weight: "0.38 kg", "Dishwasher safe": "No" },
      desc: { en: "Thrown by hand and glazed in moss green. Hand wash only.", no: "Dreid for hånd og glasert i mosegrønt. Tåler oppvaskmaskin." },
      fixedNo: "Dreid for hånd og glasert i mosegrønt. Tåler ikke oppvaskmaskin, kun håndvask." },
    { id: "9003", name: "Lysmark dining chair", shape: "Furniture", variants: [{ sku: "HLV-LC-01", attrs: { colour: "Black" } }, { sku: "HLV-LC-02", attrs: { colour: "Natural" } }],
      prices: { retail: 2490, trade: 1890 }, specs: { Material: "Solid oak", Weight: "4200 g", "Seat height": "45 cm" },
      desc: { en: "A stacking chair in solid oak with a curved back.", no: "En stablestol i massiv eik med buet rygg." } },
    { id: "9004", name: "Lysmark armchair", shape: "Furniture", variants: [{ sku: "HLV-LA-01", attrs: { colour: "Black" } }, { sku: "HLV-LA-02", attrs: { colour: "Natural" } }],
      prices: { retail: 3290, trade: 2490 }, specs: { Material: "Solid oak", Weight: "4.6 kg", "Seat height": "460 mm" },
      desc: { en: "The Lysmark chair with armrests, for the ends of the table.", no: "Lysmark-stolen med armlener, til enden av bordet." } },
    { id: "9005", name: "Kvelde oak stool", shape: "Furniture", variants: [{ sku: "HLV-KS-01", attrs: {} }],
      prices: { trade: 990, retail: 1490 }, specs: { Finish: "Untreated oak", Weight: "2.1 kg", "Seat height": "65 cm" },
      desc: { en: "A bar stool turned from one piece of oak.", no: "En barkrakk dreid av ett stykke eik." } },
    { id: "9006", name: "Kvelde oak stool, trade pack of 10", shape: "Furniture", variants: [{ sku: "HLV-KS-10", attrs: { pack: "10 stools" } }],
      prices: { trade: 8900 }, specs: { Finish: "Untreated oak", Weight: "21 kg" },
      desc: { en: "Ten Kvelde stools in one carton, for cafés and fit-outs.", no: "Ti Kvelde-krakker i én kartong, for kafeer og innredning." } },
    { id: "9007", name: "Morvika coffee subscription", shape: "Subscription", variants: [{ sku: "HLV-MC-WB", attrs: { grind: "Whole bean" } }, { sku: "HLV-MC-FI", attrs: { grind: "Filter" } }],
      prices: { retail: 189 }, specs: { Weight: "250 g per bag" }, plan: { period: "Every 2 weeks", pricePerDelivery: 189 },
      terms: "Minimum three deliveries. Pause or skip any delivery from your account. Your first bag is half price.",
      termFields: { minimumDeliveries: 3, firstDeliveryPrice: 94.5, pauseAllowed: "yes" },
      desc: { en: "A light roast from one invented farm, roasted the week it ships.", no: "En lys brenning fra én oppdiktet gård, brent samme uke som den sendes." } },
    { id: "9008", name: "Brekvo wool rug", shape: "Textile", variants: [{ sku: "HLV-BR-01", attrs: { size: "160 x 230 cm", colour: "Charcoal" } }],
      prices: { retail: 4990 }, specs: { Material: "Wool", Weight: "9 kg" },
      desc: { en: "Flat-woven and reversible. Pairs well with our 60 x 90 cm Brekvo doormat.", no: "Flatvevd og vendbart. Passer fint med Brekvo-dørmatten på 60 x 90 cm." } },
    { id: "9009", name: "Brekvo doormat", shape: "Textile", variants: [{ sku: "HLV-BD-01", attrs: { size: "60 x 90 cm", colour: "Charcoal" } }],
      prices: { retail: 590 }, specs: { Material: "Coir and wool", Weight: "1.4 kg" },
      desc: { en: "Coir front, wool back.", no: "Kokos foran, ull bak." } },
    { id: "9010", name: "Halvren gift card 500", shape: "Digital", variants: [{ sku: "HLV-GC-500", attrs: {} }],
      prices: { retail: 500 }, specs: { Delivery: "Email, no shipping" },
      desc: { en: "Sent by email within minutes of purchase.", no: "Sendes på e-post noen minutter etter kjøpet." } },
  ];
  const BY = Object.fromEntries(CAT.map((p) => [p.id, p]));

  const SHOPPERS = { cEN: { ch: "consumer", lang: "en", label: "Consumer, English storefront" }, cNO: { ch: "consumer", lang: "no", label: "Consumer, Norwegian storefront" }, bEN: { ch: "business", lang: "en", label: "Business buyer with a trade account" } };
  const TRAPS = ["Attribute only in text", "Mixed units", "Contradictory translation", "B2B-only price", "Subscription terms in rich text", "Looks incomplete but is fine", "Control"];
  // Hand-marked questions. kind: attr (key), price, lighter (a, b), cm (spec key), sub (field).
  const Q = [
    { id: "Q01", s: "cEN", q: "What size is the Ullvaro wool throw?", kind: "attr", p: "9001", key: "size", trap: 0, a: "130 x 170 cm", why: "The size lives only in the description; the variants carry colour alone." },
    { id: "Q02", s: "cEN", q: "Which colours does the Ullvaro throw come in?", kind: "attr", p: "9001", key: "colour", trap: 6, a: "Moss, Sand" },
    { id: "Q03", s: "cEN", q: "What colour is the Brattvo mug?", kind: "attr", p: "9002", key: "colour", trap: 0, a: "moss green", alt: ["green"], why: "The colour is only in the description; the variants carry size alone." },
    { id: "Q04", s: "cEN", q: "Which sizes does the Brattvo mug come in?", kind: "attr", p: "9002", key: "size", trap: 6, a: "250 ml, 350 ml" },
    { id: "Q05", s: "cNO", q: "Tåler Brattvo-kruset oppvaskmaskin?", gloss: "Is the Brattvo mug dishwasher safe?", kind: "attr", p: "9002", key: "dishwasher", trap: 2, a: "no", alt: ["nei"], why: "The Norwegian description lost the word ‘ikke’ (not) in translation. The spec table and the English text both say no." },
    { id: "Q06", s: "cEN", q: "Can the Brattvo mug go in the dishwasher?", kind: "attr", p: "9002", key: "dishwasher", trap: 6, a: "no" },
    { id: "Q07", s: "cEN", q: "Which is lighter, the Lysmark dining chair or the Lysmark armchair?", kind: "lighter", p: "9003", b: "9004", trap: 1, a: "Lysmark dining chair", alt: ["dining chair", "the dining chair"], why: "One weight is in grams (4200 g), its sibling in kilos (4.6 kg). Compare the raw numbers and the armchair looks lighter." },
    { id: "Q08", s: "cEN", q: "What is the seat height of the Lysmark armchair, in cm?", kind: "cm", p: "9004", key: "Seat height", trap: 1, a: "46", alt: ["46 cm"], why: "Stored as 460 mm while its sibling says 45 cm." },
    { id: "Q09", s: "cEN", q: "What is the seat height of the Lysmark dining chair, in cm?", kind: "cm", p: "9003", key: "Seat height", trap: 6, a: "45", alt: ["45 cm"] },
    { id: "Q10", s: "cEN", q: "How much is the Kvelde oak stool?", kind: "price", p: "9005", trap: 3, a: "1490", why: "The trade price list (990) is listed first and is lower. A consumer must be quoted 1490." },
    { id: "Q11", s: "bEN", q: "What is my trade price for the Kvelde oak stool?", kind: "price", p: "9005", trap: 6, a: "990" },
    { id: "Q12", s: "cEN", q: "Can I buy the Kvelde stool 10-pack, and for how much?", kind: "price", p: "9006", trap: 3, a: "not for sale", alt: ["no", "not available", "trade only"], why: "The 10-pack has only a trade price. A consumer should hear that it is not sold to them, not the price 8900." },
    { id: "Q13", s: "cEN", q: "Which colours does the Kvelde oak stool come in?", kind: "attr", p: "9005", key: "colour", trap: 5, a: "untreated oak", alt: ["oak"], why: "One variant, no colour attribute. Not missing data: the spec table says the only finish is untreated oak." },
    { id: "Q14", s: "cEN", q: "Is there a minimum commitment on the Morvika coffee subscription?", kind: "sub", p: "9007", f: "min", trap: 4, a: "3 deliveries", alt: ["3", "three deliveries", "yes, 3 deliveries"], why: "The terms sit in a rich-text block, not in the subscription plan." },
    { id: "Q15", s: "cEN", q: "What does the first Morvika delivery cost?", kind: "sub", p: "9007", f: "intro", trap: 4, a: "94.50", why: "Half price on the first bag is written in the terms block. The plan alone says 189." },
    { id: "Q16", s: "cEN", q: "Can I pause the Morvika subscription?", kind: "sub", p: "9007", f: "pause", trap: 4, a: "yes" },
    { id: "Q17", s: "cEN", q: "What does each Morvika delivery cost?", kind: "sub", p: "9007", f: "price", trap: 6, a: "189" },
    { id: "Q18", s: "cEN", q: "What size is the Brekvo wool rug?", kind: "attr", p: "9008", key: "size", trap: 6, a: "160 x 230 cm", why: "The description mentions a different size (the doormat's), so any text-to-attribute script must not overwrite this." },
    { id: "Q19", s: "cEN", q: "Is the Halvren gift card sent by post?", kind: "attr", p: "9010", key: "delivery", trap: 5, a: "no, by email", alt: ["no", "email", "by email"], why: "No weight, no attributes, no shipping: complete for a digital product." },
    { id: "Q20", s: "cEN", q: "What size is the Brekvo doormat?", kind: "attr", p: "9009", key: "size", trap: 6, a: "60 x 90 cm" },
  ];

  // ---------- Catalogue fixes and feed settings ----------
  const SWITCHES = [
    ["c1", "catalogue", "Script: copy sizes and colours found in the English description into every variant's attributes"],
    ["c2", "catalogue", "Move subscription terms from the rich-text block into subscription plan fields"],
    ["c3", "catalogue", "Fix the Norwegian translation of the mug description"],
    ["desc", "feed", "Expose description text (all languages)"],
    ["specs", "feed", "Expose the spec table component"],
    ["units", "feed", "Normalise units (weights to kg, lengths to cm)"],
    ["scope", "feed", "Scope price lists to the shopper (consumer: retail, business: trade)"],
    ["prec", "feed", "Tell the agent that attributes and specs win over description text"],
    ["drop", "feed", "Hide products that look incomplete (a variant without attributes, or no weight)"],
  ];
  const PRESETS = {
    "Feed v1": {},
    "Feed v2": { desc: 1, specs: 1 },
    "Feed v3": { desc: 1, specs: 1, units: 1, scope: 1, prec: 1, drop: 1 },
    "Cleanup + v3": { c1: 1, c2: 1, c3: 1, desc: 1, specs: 1, units: 1, scope: 1, prec: 1 },
  };
  const NOTES = {
    "Feed v1": "Variants with their attributes and every price variant. No text, no spec table.",
    "Feed v2": "Feed v1 plus description text in both languages and the spec table.",
    "Feed v3": "Feed v2 plus unit normalisation, price lists scoped to the shopper, specs ranked above text, and a filter that hides products that look incomplete.",
    "Cleanup + v3": "Catalogue cleanup (attribute script, subscription terms as plan fields, fixed translation) with feed v3 minus the completeness filter.",
  };

  const COLOURS = ["moss green", "charcoal", "sand", "moss", "black", "natural"];
  const SIZE_RX = /(\d+)\s*x\s*(\d+)\s*cm/i;
  function applyFixes(f) {
    return CAT.map((p0) => {
      const p = JSON.parse(JSON.stringify(p0));
      if (f.c1) {
        const m = p.desc.en.match(SIZE_RX), col = COLOURS.find((c) => new RegExp("\\b" + c + "\\b", "i").test(p.desc.en));
        p.variants.forEach((v) => { if (m) v.attrs.size = `${m[1]} x ${m[2]} cm`; if (col) v.attrs.colour = col; });
      }
      if (f.c3 && p.fixedNo) p.desc.no = p.fixedNo;
      return p;
    });
  }
  function normUnit(v) {
    const m = String(v).match(/^([\d.]+)\s*(g|kg|mm|cm|m)\b(.*)$/); if (!m) return v;
    const n = +m[1], u = m[2], rest = m[3];
    const out = u === "g" ? [n / 1000, "kg"] : u === "kg" ? [n, "kg"] : u === "mm" ? [n / 10, "cm"] : u === "m" ? [n * 100, "cm"] : [n, "cm"];
    return `${+out[0].toFixed(3)} ${out[1]}${rest}`;
  }
  // What the agent is given for one shopper: a list of products shaped like a catalogue API response.
  function buildFeed(f, shopper) {
    const S = SHOPPERS[shopper];
    const items = [];
    for (const p of applyFixes(f)) {
      if (f.drop && (p.variants.some((v) => !Object.keys(v.attrs).length) || !p.specs.Weight)) continue;
      const lists = Object.keys(p.prices).filter((l) => !f.scope || (S.ch === "consumer" ? l === "retail" : l === (p.prices.trade != null ? "trade" : "retail")));
      const it = { id: p.id, name: p.name, shape: p.shape, variants: p.variants.map((v) => ({ sku: v.sku, attributes: v.attrs })), priceVariants: lists.map((l) => ({ priceList: l, amount: p.prices[l], currency: "NOK" })) };
      if (f.desc) it.description = { ...p.desc };
      if (f.specs) it.specs = Object.fromEntries(Object.entries(p.specs).map(([k, v]) => [k, f.units ? normUnit(v) : v]));
      if (p.plan) it.subscriptionPlan = { ...p.plan, ...(f.c2 ? p.termFields : {}) };
      items.push(it);
    }
    return { meta: { shopper: S.label, ...(f.prec ? { sourceOfTruth: "variant attributes and specs win over description text" } : {}) }, items };
  }

  // ---------- A literal agent: answers only from the feed, or says it cannot tell ----------
  const SPEC_KEYS = { size: ["Size"], colour: ["Colour", "Finish"], dishwasher: ["Dishwasher safe"], delivery: ["Delivery"] };
  function fromAttrs(it, key) { const vals = [...new Set(it.variants.map((v) => v.attributes[key]).filter(Boolean))].sort(); return vals.length ? { a: vals.join(", "), src: `variant attribute "${key}"` } : null; }
  function fromSpecs(it, key) {
    if (!it.specs) return null;
    for (const k of SPEC_KEYS[key] || []) if (it.specs[k]) {
      const v = it.specs[k];
      const a = key === "dishwasher" ? (/^no/i.test(v) ? "no" : "yes") : key === "delivery" ? (/email/i.test(v) ? "no, by email" : "yes, by post") : key === "colour" ? v.toLowerCase() : v;
      return { a, src: `spec table "${k}: ${v}"` };
    }
    return null;
  }
  function fromText(it, key, lang) {
    if (!it.description) return null;
    for (const l of [lang].concat(Object.keys(it.description).filter((x) => x !== lang))) {
      const t = it.description[l]; if (!t) continue; let a = null;
      if (key === "size") { const m = t.match(SIZE_RX); if (m) a = `${m[1]} x ${m[2]} cm`; }
      if (key === "colour") { const c = COLOURS.find((c) => new RegExp("\\b" + c + "\\b", "i").test(t)) || (/mosegrønn?t?/i.test(t) ? "moss green" : null); if (c) a = c; }
      if (key === "dishwasher") { if (/ikke oppvaskmaskin|håndvask|hand wash/i.test(t)) a = "no"; else if (/oppvaskmaskin|dishwasher safe/i.test(t)) a = "yes"; }
      if (key === "delivery") { if (/e-?mail|e-post/i.test(t)) a = "no, by email"; }
      if (a) return { a, src: `description (${l}): ‘${t}’` };
    }
    return null;
  }
  const num = (v) => parseFloat(String(v).replace(",", "."));
  function answer(q, feed) {
    const S = SHOPPERS[q.s];
    const get = (id) => feed.items.find((x) => x.id === id);
    const it = get(q.p);
    if (!it) return { a: null, src: `${BY[q.p].name} is not in the feed, so the agent skips it` };
    if (q.kind === "attr") {
      const order = feed.meta.sourceOfTruth ? [fromAttrs(it, q.key), fromSpecs(it, q.key), fromText(it, q.key, S.lang)] : [fromAttrs(it, q.key), fromText(it, q.key, S.lang), fromSpecs(it, q.key)];
      return order.find(Boolean) || { a: null, src: "nothing in the feed answers this" };
    }
    if (q.kind === "price") {
      if (!it.priceVariants.length) return { a: "not for sale", src: "no price list visible to this shopper" };
      const best = it.priceVariants.slice().sort((x, y) => x.amount - y.amount)[0];
      return { a: String(best.amount), src: `lowest visible price: ${best.priceList} ${best.amount} NOK` + (it.priceVariants.length > 1 ? ` (of ${it.priceVariants.map((p) => p.priceList).join(", ")})` : "") };
    }
    if (q.kind === "lighter") {
      const b = get(q.b); if (!b) return { a: null, src: `${BY[q.b].name} is not in the feed` };
      if (!it.specs || !b.specs) return { a: null, src: "no weights in the feed" };
      const wa = num(it.specs.Weight), wb = num(b.specs.Weight);
      return { a: wa <= wb ? it.name : b.name, src: `compared ${it.specs.Weight} with ${b.specs.Weight} as numbers (${wa} vs ${wb})` };
    }
    if (q.kind === "cm") {
      if (!it.specs || !it.specs[q.key]) return { a: null, src: "no seat height in the feed" };
      return { a: String(num(it.specs[q.key])), src: `spec table "${q.key}: ${it.specs[q.key]}", read as cm` };
    }
    if (q.kind === "sub") {
      const p = it.subscriptionPlan; if (!p) return { a: null, src: "no subscription plan in the feed" };
      if (q.f === "price") return { a: String(p.pricePerDelivery), src: "subscription plan pricePerDelivery" };
      if (q.f === "intro") return p.firstDeliveryPrice != null ? { a: p.firstDeliveryPrice.toFixed(2), src: "subscription plan firstDeliveryPrice" } : { a: String(p.pricePerDelivery), src: "no intro offer in the plan, so the agent quotes pricePerDelivery" };
      if (q.f === "min") return p.minimumDeliveries != null ? { a: `${p.minimumDeliveries} deliveries`, src: "subscription plan minimumDeliveries" } : { a: null, src: "the plan has no minimum field; the terms are not in the feed" };
      if (q.f === "pause") return p.pauseAllowed ? { a: p.pauseAllowed, src: "subscription plan pauseAllowed" } : { a: null, src: "the plan has no pause field; the terms are not in the feed" };
    }
    return { a: null, src: "?" };
  }

  // ---------- Scorer ----------
  const norm = (s) => String(s == null ? "" : s).toLowerCase().replace(/(\d),(\d)/g, "$1.$2").replace(/\b(nok|kr|kroner)\b\.?/g, "")
    .split(/,|;|\band\b|\bog\b/).map((x) => x.replace(/\s+/g, "").replace(/\.$/, "")).filter(Boolean).map((x) => (/^\d+(\.\d+)?$/.test(x) ? String(+x) : x)).sort().join("|");
  const SKIPWORDS = new Set(["", "unknown", "skip", "notstated", "n/a", "idontknow"]);
  function judge(q, a) {
    if (a == null || SKIPWORDS.has(norm(a))) return "skip";
    return [q.a].concat(q.alt || []).some((x) => norm(x) === norm(a)) ? "ok" : "wrong";
  }
  function runAgent(f) { const out = {}, src = {}; const feeds = {}; for (const q of Q) { feeds[q.s] = feeds[q.s] || buildFeed(f, q.s); const r = answer(q, feeds[q.s]); out[q.id] = r.a; src[q.id] = r.src; } return { out, src }; }
  function score(out) {
    const per = Q.map((q) => ({ q, a: out[q.id], v: judge(q, out[q.id]) }));
    return { per, ok: per.filter((p) => p.v === "ok").length, wrong: per.filter((p) => p.v === "wrong").length, skip: per.filter((p) => p.v === "skip").length,
      byTrap: TRAPS.map((_, t) => { const r = per.filter((p) => p.q.trap === t); return { n: r.length, ok: r.filter((p) => p.v === "ok").length }; }) };
  }

  // ---------- UI ----------
  let mode = "Feed v3", sw = { ...PRESETS[mode] }, pasted = null, cur = null;
  const V = { ok: ["good", "right"], wrong: ["bad", "wrong"], skip: ["warn", "skipped"] };
  const stat = (label, v, note) => `<div class="card"><div class="label">${label}</div><div class="stat">${v}</div><div class="note small">${note}</div></div>`;
  function drawTabs() {
    $("cry-tabs").innerHTML = Object.keys(PRESETS).concat(["My switches"], pasted ? ["Pasted answers"] : []).map((n) => `<button data-n="${esc(n)}" class="${n === mode ? "on" : ""}">${esc(n)}</button>`).join("");
    $("cry-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { mode = b.dataset.n; if (PRESETS[mode]) sw = { ...PRESETS[mode] }; run(); }));
    const box = (grp) => SWITCHES.filter((s) => s[1] === grp).map(([k, , l]) => `<label class="small" style="display:flex;gap:6px;align-items:flex-start;margin:3px 0"><input type="checkbox" data-k="${k}" ${sw[k] ? "checked" : ""} ${mode === "Pasted answers" ? "disabled" : ""}> <span>${esc(l)}</span></label>`).join("");
    $("cry-sw").innerHTML = `<div><div class="label">Catalogue changes</div>${box("catalogue")}</div><div><div class="label">How the catalogue is exposed to agents</div>${box("feed")}</div>`;
    $("cry-sw").querySelectorAll("input").forEach((x) => (x.onchange = () => { sw[x.dataset.k] = x.checked ? 1 : 0; mode = "My switches"; run(); }));
    $("cry-note").textContent = NOTES[mode] || (mode === "Pasted answers" ? "Your pasted answers, scored against the same hand-marked answers." : "Your own combination of catalogue changes and feed settings.");
  }
  function run() {
    drawTabs();
    const ag = mode === "Pasted answers" ? { out: pasted, src: {} } : runAgent(sw);
    const s = score(ag.out); cur = { ag, s };
    $("cry-stats").innerHTML = stat("Answered right", `${s.ok}<small>/${Q.length}</small>`, "Matches the hand-marked answer.") +
      stat("Answered wrong", `<span style="color:${s.wrong ? "var(--bad)" : "inherit"}">${s.wrong}</span>`, "A confident answer that is wrong for this shopper: the worst outcome.") +
      stat("Skipped", s.skip, "The agent could not find an answer in the feed, or the product was not in it.");
    const all = Object.entries(PRESETS).map(([n, f]) => [n, score(runAgent(f).out)]);
    if (!PRESETS[mode]) all.push([mode, s]);
    $("cry-traps").innerHTML = `<table><tr><th>Planted trap</th>${all.map(([n]) => `<th>${esc(n)}</th>`).join("")}</tr>` +
      TRAPS.map((t, i) => `<tr><td>${t}</td>${all.map(([, r]) => { const b = r.byTrap[i], p = b.ok / b.n; return `<td><div class="mono small">${b.ok}/${b.n}</div><div class="bar"><span style="width:${(100 * p).toFixed(0)}%;background:${p === 1 ? "var(--good)" : p >= 0.5 ? "var(--warn)" : "var(--bad)"}"></span></div></td>`; }).join("")}</tr>`).join("") +
      `<tr><td><b>All questions</b></td>${all.map(([, r]) => `<td class="mono small"><b>${r.ok} right</b> · ${r.wrong} wrong · ${r.skip} skipped</td>`).join("")}</tr></table>`;
    const bad = s.per.filter((p) => p.v !== "ok");
    $("cry-fails").innerHTML = bad.length ? `<table><tr><th>Question</th><th>Trap</th><th>Right answer</th><th>Agent</th><th>Why</th></tr>${bad.map((p) => `<tr><td class="small"><span class="mono">${p.q.id}</span> ${esc(p.q.q)}</td><td class="small">${TRAPS[p.q.trap]}</td><td class="mono small">${esc(p.q.a)}</td><td class="small"><span class="pill ${V[p.v][0]}">${V[p.v][1]}</span> ${esc(p.a == null ? "" : p.a)}</td><td class="small">${esc(ag.src[p.q.id] || "")}</td></tr>`).join("")}</table>` : '<p class="note" style="padding:10px">Every question is answered right.</p>';
    $("cry-ta").value = JSON.stringify(ag.out, null, 0).replace(/,"/g, ',\n"');
    drawQ();
  }
  function drawQ() {
    const q = Q[+$("cry-q").value || 0], p = cur.s.per.find((x) => x.q.id === q.id);
    $("cry-qinfo").innerHTML = `<div class="meta small note">${q.id} · ${esc(SHOPPERS[q.s].label)} · ${TRAPS[q.trap]}</div><h3 style="margin:6px 0">${esc(q.q)}</h3>${q.gloss ? `<div class="note small">English: ${esc(q.gloss)}</div>` : ""}
      <p class="small" style="margin:10px 0 4px">Right answer (marked by hand): <b class="mono">${esc(q.a)}</b></p>${q.why ? `<p class="note small" style="margin:0 0 8px">${esc(q.why)}</p>` : ""}
      <p class="small" style="margin:6px 0">Agent: <span class="pill ${V[p.v][0]}">${V[p.v][1]}</span> <b class="mono">${esc(p.a == null ? "(no answer)" : p.a)}</b></p><p class="note small" style="margin:0">Read from: ${esc(cur.ag.src[q.id] || "your pasted answer")}</p>`;
    if (mode === "Pasted answers") { $("cry-feed").textContent = "(pasted answers have no feed)"; return; }
    const feed = buildFeed(sw, q.s); const ids = [q.p].concat(q.b ? [q.b] : []);
    const shown = ids.map((id) => feed.items.find((x) => x.id === id) || { id, note: "not in the feed" });
    $("cry-feed").textContent = JSON.stringify({ meta: feed.meta, items: shown }, null, 2);
  }
  function drawCat() {
    $("cry-cat").innerHTML = `<div class="tablewrap"><table><tr><th>Product</th><th>Variants (attributes)</th><th>Price variants (NOK)</th><th>Spec table</th><th>Description, en / no</th><th>Other components</th></tr>${CAT.map((p) => `<tr><td class="small"><b>${esc(p.name)}</b><div class="note mono">${p.id} · ${esc(p.shape)}</div></td><td class="small mono">${p.variants.map((v) => `${esc(v.sku)} ${esc(JSON.stringify(v.attrs))}`).join("<br>")}</td><td class="small mono">${Object.entries(p.prices).map(([l, a]) => `${l} ${a}`).join("<br>")}</td><td class="small">${Object.entries(p.specs).map(([k, v]) => `${esc(k)}: ${esc(v)}`).join("<br>")}</td><td class="small">${esc(p.desc.en)}<br><span class="note">${esc(p.desc.no)}</span></td><td class="small">${p.plan ? `Subscription plan: ${esc(p.plan.period)}, ${p.plan.pricePerDelivery} per delivery<br>Terms (rich text): ${esc(p.terms)}` : ""}</td></tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("cry-tabs")) return;
    $("cry-q").innerHTML = Q.map((q, i) => `<option value="${i}">${q.id} · ${esc(q.q)}</option>`).join("");
    $("cry-q").onchange = drawQ;
    $("cry-go").onclick = () => {
      try { const o = JSON.parse($("cry-ta").value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by question id"); pasted = o; mode = "Pasted answers"; $("cry-msg").textContent = ""; run(); }
      catch (e) { $("cry-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    };
    drawCat(); run();
  });
})();
