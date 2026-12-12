/* Freight document test set (demo). Ten synthetic transport orders, email threads and EDI-style messages with
   forwarded older emails, replacement messages, pound weights, per-pallet weights and customer sites that differ by
   one house number or one city. An address matcher resolves every pickup and delivery to a site in a small location
   master, and two synthetic releases are scored per field and on entity matches with the shared scorer. Companies,
   sites, addresses and loads are invented; the EDI layout is a simplified made-up one. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SITES = [
    ["LOC-9001", "Brightwell Foods DC", "Kanaalweg 14", "3089 AB Rotterdam"],
    ["LOC-9002", "Brightwell Foods Cross-dock", "Kanaalweg 41", "3089 AB Rotterdam"],
    ["LOC-9003", "Brightwell Foods DC", "Industrieweg 14", "5683 CG Best"],
    ["LOC-9011", "Varo Plastics Plant 1", "Gewerbestraße 3", "47805 Krefeld"],
    ["LOC-9012", "Varo Plastics Plant 2", "Gewerbestraße 3a", "47805 Krefeld"],
    ["LOC-9021", "Nordkap Retail Hub", "Am Hafen 8", "28197 Bremen"],
    ["LOC-9031", "Calder Paper Mill", "Industriepark 22", "8938 AB Leeuwarden"],
    ["LOC-9041", "Osterlo Retail DC", "Logistiekweg 5", "5928 LT Venlo"],
  ].map(([id, name, street, city]) => ({ id, name, street, city }));
  // ---- address matching ----
  const norm = (s) => String(s || "").toLowerCase().replace(/ß/g, "ss").replace(/str\.|straße|strasse/g, "strasse").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  function parse(text) {
    const parts = String(text).split(",").map((x) => x.trim());
    const st = norm(parts[1]).match(/^(.*?) (\d+) ?([a-z]?)$/) || [];
    return { name: norm(parts[0]), street: st[1] || "", num: st[2] || "", suf: st[3] || "", pc: (String(parts[2] || "").match(/\d{4,5}/) || [""])[0] };
  }
  const P = SITES.map((s) => ({ s, a: parse(`${s.name}, ${s.street}, ${s.city}`) }));
  const tokens = (x) => new Set(x.split(" ").filter(Boolean));
  const overlap = (a, b) => { const A = tokens(a), B = tokens(b); return [...A].filter((t) => B.has(t)).length; };
  // mode "address": postcode, street and house number (with suffix) decide; name only breaks ties (the correct rule)
  // mode "name": best name overlap, first on ties (release v1); mode "nosuffix": address without suffix or name (release v2)
  function match(text, mode) {
    const q = parse(text);
    const score = ({ a }) => mode === "name" ? overlap(q.name, a.name)
      : (q.pc === a.pc ? 4 : 0) + (q.street === a.street ? 3 : 0) + (q.num === a.num && (mode === "nosuffix" || q.suf === a.suf) ? 3 : 0) + (mode === "nosuffix" ? 0 : overlap(q.name, a.name) / 10);
    let best = P[0], bs = -1; for (const p of P) { const v = score(p); if (v > bs) { bs = v; best = p; } }
    return best.s.id;
  }
  const LB = 0.45359237;
  // Each document: the text as received, the location strings it names, the correct values, and the values a
  // reader gets if it takes the earliest message, copies pounds as kilograms, or copies a per-pallet weight.
  const D = (id, kind, title, tags, text, pick, drop, truth, alt, why) => ({ id, kind, title, tags, text, pick, drop, truth, alt: alt || {}, why });
  const DOCS = [
    D("F1", "transport order", "Clean transport order", ["transport order"],
      "TRANSPORT ORDER TO-90417\nShipper ref: BW-55210\nPickup:   Brightwell Foods DC, Kanaalweg 14, 3089 AB Rotterdam\n          12-03-2027, 08:00-12:00\nDelivery: Nordkap Retail Hub, Am Hafen 8, 28197 Bremen\n          13-03-2027\nGoods:    26 pallets, 11,400 kg",
      "Brightwell Foods DC, Kanaalweg 14, 3089 AB Rotterdam", "Nordkap Retail Hub, Am Hafen 8, 28197 Bremen",
      { ref: "BW-55210", pickup_date: "2027-03-12", delivery_date: "2027-03-13", pallets: 26, weight_kg: 11400 }),
    D("F2", "email", "Pickup moved, older email forwarded below", ["email", "forwarded older email"],
      "From: planning@brightwell.example   Sent: 09-03-2027 10:14\nSubject: FW: Load BW-55231\nHi, pickup is moved to 15-03-2027, same slot. Delivery is now 16-03-2027.\n\n---------- Forwarded message ----------\nFrom: planning@brightwell.example   Sent: 02-03-2027 16:40\nLoad BW-55231: 18 pallets, 7,900 kg\nPickup 11-03-2027 at Brightwell Foods DC, Kanaalweg 14, 3089 AB Rotterdam\nDelivery 12-03-2027 to Varo Plastics Plant 1, Gewerbestraße 3, 47805 Krefeld",
      "Brightwell Foods DC, Kanaalweg 14, 3089 AB Rotterdam", "Varo Plastics Plant 1, Gewerbestraße 3, 47805 Krefeld",
      { ref: "BW-55231", pickup_date: "2027-03-15", delivery_date: "2027-03-16", pallets: 18, weight_kg: 7900 }, { first: { pickup_date: "2027-03-11", delivery_date: "2027-03-12" } },
      "The forwarded message is older; the dates on top replace it."),
    D("F3", "EDI", "EDI message with weight in pounds", ["EDI", "unit"],
      "HDR|ORD-90533|ORIGINAL|2027-03-08T07:55\nREF|CP-77810\nLOC|PICKUP|CALDER PAPER MILL|INDUSTRIEPARK 22|8938 AB LEEUWARDEN\nLOC|DELIVERY|OSTERLO RETAIL DC|LOGISTIEKWEG 5|5928 LT VENLO\nDTM|PICKUP|20270317\nDTM|DELIVERY|20270318\nQTY|PALLETS|20\nMEA|GROSS|LBR|19800",
      "Calder Paper Mill, Industriepark 22, 8938 AB Leeuwarden", "Osterlo Retail DC, Logistiekweg 5, 5928 LT Venlo",
      { ref: "CP-77810", pickup_date: "2027-03-17", delivery_date: "2027-03-18", pallets: 20, weight_kg: Math.round(19800 * LB) }, { lb: { weight_kg: 19800 } },
      "LBR is pounds: 19,800 lb is about 8,981 kg."),
    D("F4", "EDI", "Original EDI order and its replacement in one file", ["EDI", "conflicting update"],
      "HDR|ORD-90560|ORIGINAL|2027-03-08T09:02\nREF|NK-40218\nLOC|PICKUP|VARO PLASTICS PLANT 1|GEWERBESTRASSE 3|47805 KREFELD\nLOC|DELIVERY|NORDKAP RETAIL HUB|AM HAFEN 8|28197 BREMEN\nDTM|PICKUP|20270319\nDTM|DELIVERY|20270320\nQTY|PALLETS|22\nMEA|GROSS|KGM|9900\n\nHDR|ORD-90560|REPLACE|2027-03-09T14:30\nREF|NK-40218\nLOC|PICKUP|VARO PLASTICS PLANT 1|GEWERBESTRASSE 3|47805 KREFELD\nLOC|DELIVERY|NORDKAP RETAIL HUB|AM HAFEN 8|28197 BREMEN\nDTM|PICKUP|20270322\nDTM|DELIVERY|20270323\nQTY|PALLETS|24\nMEA|GROSS|KGM|10800",
      "Varo Plastics Plant 1, Gewerbestrasse 3, 47805 Krefeld", "Nordkap Retail Hub, Am Hafen 8, 28197 Bremen",
      { ref: "NK-40218", pickup_date: "2027-03-22", delivery_date: "2027-03-23", pallets: 24, weight_kg: 10800 }, { first: { pickup_date: "2027-03-19", delivery_date: "2027-03-20", pallets: 22, weight_kg: 9900 } },
      "The REPLACE message supersedes the original in full."),
    D("F5", "transport order", "Customer writes the DC name, the address is the cross-dock", ["transport order", "near-duplicate site"],
      "TRANSPORT ORDER TO-90441\nShipper ref: BW-55302\nPickup:   Brightwell Foods DC, Kanaalweg 41, 3089 AB Rotterdam\n          18-03-2027\nDelivery: Osterlo Retail DC, Logistiekweg 5, 5928 LT Venlo\n          18-03-2027\nGoods:    12 pallets, 5,100 kg",
      "Brightwell Foods DC, Kanaalweg 41, 3089 AB Rotterdam", "Osterlo Retail DC, Logistiekweg 5, 5928 LT Venlo",
      { ref: "BW-55302", pickup_date: "2027-03-18", delivery_date: "2027-03-18", pallets: 12, weight_kg: 5100 }, {},
      "Number 41 is the cross-dock; the DC is number 14 on the same street."),
    D("F6", "email", "Same site name in another city", ["email", "near-duplicate site"],
      "From: transport@brightwell.example   Sent: 10-03-2027 08:30\nSubject: Load BW-55340\nPlease collect 8 pallets, 3,350 kg on 19-03-2027 from Brightwell Foods DC, Industrieweg 14, 5683 CG Best\nand deliver on 22-03-2027 to Nordkap Retail Hub, Am Hafen 8, 28197 Bremen.",
      "Brightwell Foods DC, Industrieweg 14, 5683 CG Best", "Nordkap Retail Hub, Am Hafen 8, 28197 Bremen",
      { ref: "BW-55340", pickup_date: "2027-03-19", delivery_date: "2027-03-22", pallets: 8, weight_kg: 3350 }, {},
      "Two sites share the name; only the address tells them apart."),
    D("F7", "transport order", "House number with a letter", ["transport order", "near-duplicate site"],
      "TRANSPORT ORDER TO-90466\nShipper ref: VP-3310\nPickup:   Varo Plastics Plant 2, Gewerbestraße 3a, 47805 Krefeld\n          16-03-2027\nDelivery: Brightwell Foods Cross-dock, Kanaalweg 41, 3089 AB Rotterdam\n          17-03-2027\nGoods:    15 pallets, 6,000 kg",
      "Varo Plastics Plant 2, Gewerbestraße 3a, 47805 Krefeld", "Brightwell Foods Cross-dock, Kanaalweg 41, 3089 AB Rotterdam",
      { ref: "VP-3310", pickup_date: "2027-03-16", delivery_date: "2027-03-17", pallets: 15, weight_kg: 6000 }, {},
      "3a and 3 are different gates on the same street."),
    D("F8", "email", "Two updates in one thread, newest on top", ["email", "conflicting update"],
      "From: dispatch@varo.example   Sent: 10-03-2027 11:45\nSubject: RE: Load VP-3302\nCorrection: delivery 18-03-2027, receiving closes at 14:00.\n\nFrom: dispatch@varo.example   Sent: 10-03-2027 09:10\nSubject: Load VP-3302\nLoad VP-3302, 10 pallets, 4,400 kg. Pickup 16-03-2027 at Varo Plastics Plant 1, Gewerbestraße 3, 47805 Krefeld.\nDelivery 17-03-2027 to Osterlo Retail DC, Logistiekweg 5, 5928 LT Venlo.",
      "Varo Plastics Plant 1, Gewerbestraße 3, 47805 Krefeld", "Osterlo Retail DC, Logistiekweg 5, 5928 LT Venlo",
      { ref: "VP-3302", pickup_date: "2027-03-16", delivery_date: "2027-03-18", pallets: 10, weight_kg: 4400 }, { first: { delivery_date: "2027-03-17" } }),
    D("F9", "transport order", "Weight given per pallet", ["transport order", "unit"],
      "TRANSPORT ORDER TO-90480\nShipper ref: CP-77844\nPickup:   Calder Paper Mill, Industriepark 22, 8938 AB Leeuwarden\n          23-03-2027\nDelivery: Brightwell Foods DC, Kanaalweg 14, 3089 AB Rotterdam\n          24-03-2027\nGoods:    22 pallets × 480 kg",
      "Calder Paper Mill, Industriepark 22, 8938 AB Leeuwarden", "Brightwell Foods DC, Kanaalweg 14, 3089 AB Rotterdam",
      { ref: "CP-77844", pickup_date: "2027-03-23", delivery_date: "2027-03-24", pallets: 22, weight_kg: 22 * 480 }, { perPallet: { weight_kg: 480 } }),
    D("F10", "email", "Abbreviated street name", ["email"],
      "From: dispatch@varo.example   Sent: 11-03-2027 15:02\nSubject: Load VP-3318\nPickup 25-03-2027 at Varo Plastics Plant 1, Gewerbestr. 3, 47805 Krefeld; deliver 26-03-2027 to Calder Paper Mill, Industriepark 22, 8938 AB Leeuwarden. 6 pallets, 2,700 kg.",
      "Varo Plastics Plant 1, Gewerbestr. 3, 47805 Krefeld", "Calder Paper Mill, Industriepark 22, 8938 AB Leeuwarden",
      { ref: "VP-3318", pickup_date: "2027-03-25", delivery_date: "2027-03-26", pallets: 6, weight_kg: 2700 }),
  ];
  function read(d, bugs) {
    bugs = bugs || {}; const o = { ...d.truth };
    if (bugs.first) Object.assign(o, d.alt.first || {});
    if (bugs.lb) Object.assign(o, d.alt.lb || {});
    if (bugs.perPallet) Object.assign(o, d.alt.perPallet || {});
    const mode = bugs.match || "address";
    return { ref: o.ref, pickup_date: o.pickup_date, delivery_date: o.delivery_date, pickup_site: match(d.pick, mode), delivery_site: match(d.drop, mode), pallets: o.pallets, weight_kg: o.weight_kg };
  }
  const CASES = DOCS.map((d) => ({ id: d.id, title: d.title, tags: d.tags, why: d.why, doc: d, expected: read(d) }));
  const FIELDS = [
    { key: "ref", label: "Shipper reference", type: "text" },
    { key: "pickup_date", label: "Pickup date", type: "date", critical: true },
    { key: "delivery_date", label: "Delivery date", type: "date" },
    { key: "pickup_site", label: "Pickup site (entity match)", type: "label", critical: true },
    { key: "delivery_site", label: "Delivery site (entity match)", type: "label", critical: true },
    { key: "pallets", label: "Pallets", type: "num" },
    { key: "weight_kg", label: "Gross weight kg", type: "num", tol: 1 },
  ];
  const rel = (bugs) => Object.fromEntries(DOCS.map((d) => [d.id, read(d, bugs)]));
  const RELEASES = {
    "Extractor v1 (synthetic)": rel({ first: true, lb: true, perPallet: true, match: "name" }),
    "Extractor v2 (synthetic)": rel({ lb: true, match: "nosuffix" }),
  };
  const renderInput = (c) => `<b>${esc(c.doc.title)}</b> <span class="pill info">${esc(c.doc.kind)}</span><pre class="sa-doc">${esc(c.doc.text)}</pre>`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("sa-sites").innerHTML = `<div class="tablewrap"><table><tr><th>Site id</th><th>Name</th><th>Street</th><th>Postcode, city</th></tr>${SITES.map((s) => `<tr><td class="mono">${s.id}</td><td>${esc(s.name)}</td><td>${esc(s.street)}</td><td>${esc(s.city)}</td></tr>`).join("")}</table></div>
      <p class="note small" style="margin:8px 0 0">Matching rule for the expected answer: postcode, street and house number (with its letter) decide, after writing ß, str. and straße the same way; the name only breaks ties. Dates: the latest message wins, and a REPLACE message supersedes the original. Weights: LBR is pounds (1 lb = 0.45359237 kg); a per-pallet weight is multiplied out.</p>`;
    ReleaseScorer.mount({ mount: "sa-scorer", slug: "send-ai-freight-docs", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Wrong pickup date or wrong site", criticalNote: "The errors an operator ends up fixing by hand before dispatch." });
  });
})();
