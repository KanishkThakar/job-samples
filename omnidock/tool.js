/* Listing data check (demo). Three invented brand catalogues in messy spreadsheet layouts, two invented marketplaces
   with their own category trees and required fields, five countries with their VAT rates, and a checker that
   parses each catalogue and blocks every listing with a wrong category, a missing attribute or title, a bad EAN or
   a wrong VAT class. Planted problems are listed separately so the checker itself can be scored.
   Brands, marketplaces, category IDs and products are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // GTIN-13 check digit. Every EAN here starts with 200, a prefix kept for in-store use, so none can be a real product.
  const check13 = (d12) => (10 - [...d12].reduce((s, c, i) => s + (+c) * (i % 2 ? 3 : 1), 0) % 10) % 10;
  const ean = (d12, bad) => d12 + ((check13(d12) + (bad ? 3 : 0)) % 10);
  const MKT = {
    MA: { name: "Marketplace A (invented)", tree: { 9100: "Electronics > Phones", 9101: "Electronics > Phone accessories > Cases", 9102: "Electronics > Phone accessories > Power banks", 9201: "Books > Paperbacks", 9301: "Fashion > Knitwear" },
      leaf: { phone_case: 9101, power_bank: 9102, book: 9201, knit_sweater: 9301 } },
    MB: { name: "Marketplace B (invented)", tree: { 9810: "Mobile > Phones", 9811: "Mobile > Cases and covers", 9812: "Mobile > Chargers and power", 9820: "Media > Books", 9833: "Clothing > Sweaters and cardigans" },
      leaf: { phone_case: 9811, power_bank: 9812, book: 9820, knit_sweater: 9833 } },
  };
  // Standard and reduced (books) VAT rates in percent.
  const VAT = { DE: { standard: 19, reduced: 7 }, FR: { standard: 20, reduced: 5.5 }, IT: { standard: 22, reduced: 4 }, ES: { standard: 21, reduced: 4 }, PL: { standard: 23, reduced: 5 } };
  const LANG = { DE: "de", FR: "fr", IT: "it", ES: "es", PL: "pl" };
  const LABEL = { weee_reg: "WEEE registration number", fibre: "fibre composition", eu_contact: "EU contact", compatible_model: "compatible model", capacity_mah: "capacity (mAh)" };
  // Invented field rules.
  const REQ = { phone_case: ["brand", "colour", "material", "compatible_model"], power_bank: ["brand", "capacity_mah"], book: ["author", "language", "format"], knit_sweater: ["brand", "colour", "size", "fibre"] };
  const COUNTRY_REQ = { DE: { power_bank: ["weee_reg"] } };
  const MKT_REQ = { MB: (type) => (type === "book" ? [] : ["eu_contact"]) };
  const TYPE_WORDS = [[/^(handyhülle|phone case|case)$/, "phone_case"], [/^(powerbank|power bank)$/, "power_bank"], [/^(taschenbuch|paperback|book)$/, "book"], [/^(pullover|sweater|jumper|cardigan)$/, "knit_sweater"]];
  const HEAD = [[/^(artikelnr|sku|style)$/, "sku"], [/^(ean|gtin|barcode)$/, "ean"], [/^(produktart|product type|type)$/, "type"], [/^(kategorie|category) (ma|mb)$/, (m) => "cat_" + m[2]],
    [/^(titel|title) (de|fr|it|es|pl)$/, (m) => "title_" + m[2]], [/^(marke|brand)$/, "brand"], [/^(farbe|colour|color)$/, "colour"], [/^material$/, "material"], [/^kompatibel mit$/, "compatible_model"],
    [/^kapazität mah$/, "capacity_mah"], [/^weee reg nr$/, "weee_reg"], [/^(eu kontakt|eu contact)$/, "eu_contact"], [/^author$/, "author"], [/^(language|sprache)$/, "language"], [/^format$/, "format"],
    [/^(fibre composition|material composition)$/, "fibre"], [/^(größe|size)$/, "size"], [/^(nettopreis|net price eur|price net)$/, "net_price"], [/^(mwst klasse|vat|vat class)$/, "vat_class"]];
  const normHead = (h) => h.toLowerCase().replace(/[^a-z0-9äöüß]+/g, " ").trim();
  const headKey = (h) => { const n = normHead(h); for (const [re, k] of HEAD) { const m = n.match(re); if (m) return typeof k === "function" ? k(m) : k; } return null; };

  const RAW = {
    "Vellorin Mobile": `Produktliste Vellorin Mobile, Stand 02.11.2026

Artikelnr;EAN;Produktart;Kategorie MA;Titel DE;Titel FR;Marke;Farbe;Material;Kompatibel mit;Kapazität (mAh);WEEE-Reg.-Nr.;Nettopreis;MwSt-Klasse
VM-100;${ean("200140000100")};Handyhülle;9100;Silikonhülle Nachtblau;Coque silicone bleu nuit;Vellorin;Nachtblau;Silikon;Phone X9 (invented);;;12,90;Normal
VM-101;${ean("200140000101")};Handyhülle;9101;Klapphülle Leder;Étui folio cuir;Vellorin;Braun;Leder;Phone X9 (invented);;;24,50;Normal
VM-102;${ean("200140000102")};Ladekabel;;USB-C Kabel 2 m;Câble USB-C 2 m;Vellorin;Weiß;;;;;6,90;Normal
VM-200;${ean("200140000200")};Powerbank;9102;Powerbank 10.000 mAh;;Vellorin;Schwarz;;;10000;;19,90;Normal
VM-201;${ean("200140000201", true)};Powerbank;9102;Powerbank 20.000 mAh;Batterie externe 20 000 mAh;Vellorin;Schwarz;;;20000;DE 99000001;29,90;Normal`,
    "Quillmere Press": `SKU,GTIN,Format,Product type,Category MB,Title (IT),Title (ES),Author,Language,Net price EUR,VAT
QP-01,${ean("200250000001")},Paperback,book,9820,"Il faro del nord","El faro del norte","Rossi, Anna",it,11.50,reduced
QP-02,${ean("200250000002")},Paperback,book,9820,"Sale e vento","Sal y viento","Marin, Teo",es,13.00,standard
QP-03,${ean("200250000003")},Paperback,book,9820,"Ventidue inverni","Veintidós inviernos","Duarte, Lia",,12.00,reduced
QP-04,${ean("200250000004")},Paperback,book,9201,"Mappe di carta","Mapas de papel","Okafor, Ben",it,10.50,reduced`,
    "Tessaline Knit": [
      ["Style", "Size", "EAN", "Type", "Category MA", "Category MB", "Title_PL", "Title_DE", "Brand", "Colour", "Fibre composition", "EU contact", "Price net", "VAT"],
      ["TK-SW1", "S", ean("200360000011"), "Sweater", "9301", "9833", "", "Pullover mit Zopfmuster", "Tessaline", "Ecru", "100% merino wool", "contact@tessaline.example", "49,90 €", "standard"],
      ["", "M", ean("200360000012", true), "", "", "", "", "", "", "", "", "", "", ""],
      ["", "L", ean("200360000013"), "", "", "", "", "", "", "", "", "", "", ""],
      ["TK-SW2", "M", ean("200360000021"), "Cardigan", "9301", "", "Kardigan z kieszeniami", "Strickjacke mit Taschen", "Tessaline", "Moss", "", "", "59,90 €", "standard"],
      ["", "L", ean("200360000022"), "", "", "", "", "", "", "", "", "", "", ""],
    ].map((r) => r.join("\t")).join("\n") + "\n\nExport from sheet 'AW26'. Blank cells repeat the cell above (merged in the original sheet).",
  };
  const TARGETS = { "Vellorin Mobile": [["MA", "DE"], ["MA", "FR"]], "Quillmere Press": [["MB", "IT"], ["MB", "ES"]], "Tessaline Knit": [["MA", "PL"], ["MB", "DE"]] };
  const COLS = [["MA", "DE"], ["MA", "FR"], ["MA", "PL"], ["MB", "DE"], ["MB", "IT"], ["MB", "ES"]];

  // Planted problems, written down by hand when the catalogues were made (the checker never reads this list).
  const PLANT = [["VM-100", "*", "wrong_category"], ["VM-102", "*", "unknown_type"], ["VM-200", "MA DE", "missing:weee_reg"], ["VM-200", "MA FR", "missing:title_fr"], ["VM-201", "*", "bad_ean"],
    ["QP-02", "*", "vat_class"], ["QP-03", "*", "missing:language"], ["QP-04", "*", "category_not_in_tree"],
    ["TK-SW1-S", "MA PL", "missing:title_pl"], ["TK-SW1-M", "MA PL", "missing:title_pl"], ["TK-SW1-L", "MA PL", "missing:title_pl"], ["TK-SW1-M", "*", "bad_ean"],
    ["TK-SW2-M", "*", "missing:fibre"], ["TK-SW2-L", "*", "missing:fibre"], ["TK-SW2-M", "MB DE", "missing:eu_contact"], ["TK-SW2-L", "MB DE", "missing:eu_contact"], ["TK-SW2-M", "MB DE", "no_category"], ["TK-SW2-L", "MB DE", "no_category"]];
  const brandOf = (sku) => (sku.startsWith("VM") ? "Vellorin Mobile" : sku.startsWith("QP") ? "Quillmere Press" : "Tessaline Knit");
  const GOLD = new Set(PLANT.flatMap(([sku, tg, code]) => (tg === "*" ? TARGETS[brandOf(sku)].map((t) => t.join(" ")) : [tg]).map((t) => `${sku}|${t}|${code}`)));

  // Parser for messy layouts: finds the delimiter and header row, reads quoted cells, decimal commas and merged cells.
  function splitLine(line, d) { const out = []; let cur = "", q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === d) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out.map((s) => s.trim()); }
  function parse(text, o = {}) {
    const lines = text.replace(/\r/g, "").split("\n"); let d = null, hi = -1;
    for (let i = 0; i < lines.length && hi < 0; i++) for (const c of [";", "\t", ","]) { const cells = splitLine(lines[i], c); if (cells.length >= 4 && cells.some((x) => headKey(x) === "sku")) { d = c; hi = i; break; } }
    if (hi < 0) return { error: "No header row with an SKU, Artikelnr or Style column found.", rows: [] };
    const heads = splitLine(lines[hi], d), keys = heads.map(headKey), ignored = heads.filter((h, i) => !keys[i] && h);
    const rows = []; let prev = null, decComma = false;
    for (let i = hi + 1; i < lines.length; i++) {
      const cells = splitLine(lines[i], d); if (cells.length < Math.min(4, keys.length)) continue;
      const r = {}; keys.forEach((k, j) => { if (k) r[k] = cells[j] || ""; });
      if (!r.sku && prev) { if (o.noMerged) continue; for (const k of keys) if (k && !r[k] && k !== "size" && k !== "ean") r[k] = prev[k]; }
      else if (!r.sku) continue; else prev = r;
      rows.push(r);
    }
    for (const r of rows) {
      if (r.size && keys.includes("size") && !r.sku.endsWith("-" + r.size)) r.sku = r.sku + "-" + r.size;
      let s = String(r.net_price || "").replace(/[€\s]/g, ""); if (/,\d{1,2}$/.test(s)) { decComma = true; s = s.replace(/\./g, "").replace(",", "."); } r.net = s ? parseFloat(s) : NaN;
      const tv = String(r.type || "").toLowerCase().trim(); r.ptype = (TYPE_WORDS.find(([re]) => re.test(tv)) || [])[1] || null;
      const vc = String(r.vat_class || "").toLowerCase().trim(); r.vat = /^(standard|normal)$/.test(vc) ? "standard" : /^(reduced|ermäßigt|reduziert)$/.test(vc) ? "reduced" : vc ? "unknown" : "";
    }
    return { delim: d === "\t" ? "tab" : d, headerLine: hi + 1, ignored, decComma, rows };
  }

  // The checker. Options switch off checks to model a weaker release.
  function checkListing(p, mkt, cc, o = {}) {
    const iss = [], add = (code, msg) => iss.push({ code, msg }), M = MKT[mkt];
    if (!/^\d{13}$/.test(p.ean || "")) add("bad_ean", `EAN "${p.ean}" is not 13 digits`);
    else if (!o.eanLengthOnly && +p.ean[12] !== check13(p.ean.slice(0, 12))) add("bad_ean", `EAN ${p.ean} fails its check digit (should end in ${check13(p.ean.slice(0, 12))})`);
    if (!p.ptype) { add("unknown_type", `product type "${p.type}" maps to no category on either marketplace`); return iss; }
    const cat = p["cat_" + mkt.toLowerCase()];
    if (!cat) add("no_category", `no ${mkt} category given`);
    else if (o.anyTree ? !(MKT.MA.tree[cat] || MKT.MB.tree[cat]) : !M.tree[cat]) add("category_not_in_tree", `category ${cat} is not in ${mkt}'s tree${MKT[mkt === "MA" ? "MB" : "MA"].tree[cat] ? ` (it is ${mkt === "MA" ? "MB" : "MA"}'s ID for ${MKT[mkt === "MA" ? "MB" : "MA"].tree[cat]})` : ""}`);
    else if (!o.anyTree && +cat !== M.leaf[p.ptype]) add("wrong_category", `category ${cat} is "${M.tree[cat]}", should be ${M.leaf[p.ptype]} "${M.tree[M.leaf[p.ptype]]}"`);
    const need = REQ[p.ptype].concat(o.globalOnly ? [] : ((COUNTRY_REQ[cc] || {})[p.ptype] || []).concat(MKT_REQ[mkt] ? MKT_REQ[mkt](p.ptype) : []));
    for (const k of need) if (!String(p[k] || "").trim()) add("missing:" + k, `missing ${LABEL[k] || k}`);
    if (o.anyTitle) { if (!Object.keys(p).some((k) => k.startsWith("title_") && p[k])) add("missing:title_" + LANG[cc], "no title in any language"); }
    else if (!p["title_" + LANG[cc]]) add("missing:title_" + LANG[cc], `no title_${LANG[cc]} for the ${cc} listing`);
    if (isNaN(p.net)) add("missing_price", "no readable net price");
    if (!p.vat) add("missing_vat", "no VAT class");
    else if (!o.vatPresenceOnly) { const want = p.ptype === "book" ? "reduced" : "standard"; if (p.vat !== want) add("vat_class", `VAT class "${p.vat_class}" but ${p.ptype === "book" ? "books" : "this product"} take the ${want} rate in ${cc} (${VAT[cc][want]}%, not ${VAT[cc][p.vat] || "?"}%)`); }
    return iss;
  }
  const CHECKERS = {
    "Reference checker": {},
    "Feed check v1 (synthetic)": { eanLengthOnly: true, anyTree: true, globalOnly: true, anyTitle: true, vatPresenceOnly: true, noMerged: true },
  };
  function runAll(raws, o) {
    const parsed = {}, listings = [];
    for (const b of Object.keys(TARGETS)) {
      const ps = parse(raws[b], o); parsed[b] = ps;
      for (const p of ps.rows) for (const [m, cc] of TARGETS[b]) {
        const rate = VAT[cc][p.vat === "reduced" ? "reduced" : "standard"];
        listings.push({ brand: b, sku: p.sku, mkt: m, cc, gross: isNaN(p.net) ? null : Math.round(p.net * (1 + rate / 100) * 100) / 100, rate, issues: checkListing(p, m, cc, o) });
      }
    }
    const found = new Set(listings.flatMap((l) => l.issues.map((i) => `${l.sku}|${l.mkt} ${l.cc}|${i.code}`)));
    const missed = [...GOLD].filter((k) => !found.has(k)), extra = [...found].filter((k) => !GOLD.has(k));
    return { parsed, listings, found, missed, extra };
  }

  const $ = (id) => document.getElementById("od-" + id);
  const raws = { ...RAW }; let brand = Object.keys(RAW)[0];
  function tabs() { $("tabs").innerHTML = Object.keys(RAW).map((b) => `<button class="${b === brand ? "on" : ""}" data-b="${esc(b)}">${esc(b)}</button>`).join(""); $("tabs").querySelectorAll("button").forEach((x) => (x.onclick = () => { raws[brand] = $("raw").value; brand = x.dataset.b; $("raw").value = raws[brand]; tabs(); })); }
  function render() {
    raws[brand] = $("raw").value;
    const rel = $("rel").value, o = CHECKERS[rel], R = runAll(raws, o), ref = rel === "Reference checker" ? R : runAll(raws, {});
    const blocked = R.listings.filter((l) => l.issues.length), refBlocked = ref.listings.filter((l) => l.issues.length);
    $("parse").innerHTML = `<div class="tablewrap" style="margin-bottom:14px"><table><tr><th>Catalogue</th><th>Layout found</th><th>Rows read</th><th>Columns ignored</th></tr>${Object.entries(R.parsed).map(([b, p]) => `<tr><td><b>${esc(b)}</b></td><td class="small">${p.error ? `<span class="err">${esc(p.error)}</span>` : `${p.delim === "tab" ? "tab" : `"${esc(p.delim)}"`}-separated, header on line ${p.headerLine}${p.decComma ? ", decimal commas" : ""}`}</td><td class="mono">${p.rows.length}</td><td class="small">${p.ignored && p.ignored.length ? p.ignored.map(esc).join(", ") : "none"}</td></tr>`).join("")}</table></div>`;
    const skus = [...new Set(ref.listings.map((l) => l.sku))];
    const cell = (sku, m, cc) => { const l = R.listings.find((x) => x.sku === sku && x.mkt === m && x.cc === cc), lr = ref.listings.find((x) => x.sku === sku && x.mkt === m && x.cc === cc); if (!lr) return '<td class="note">·</td>'; if (!l) return '<td><span class="pill warn">not checked</span></td>'; return `<td>${l.issues.length ? `<span class="pill bad">${l.issues.length} issue${l.issues.length > 1 ? "s" : ""}</span>` : '<span class="pill good">ready</span>'}${l.gross != null ? `<div class="note mono" style="font-size:12px">€${l.gross.toFixed(2)} at ${l.rate}%</div>` : ""}</td>`; };
    const nList = ref.listings.length, checked = R.listings.length;
    $("out").innerHTML = `<div class="grid3"><div class="card"><div class="label">Listings blocked</div><div class="stat">${blocked.length}<small> of ${checked} checked</small></div><div class="note">${nList - checked ? `${nList - checked} of ${nList} listings were never checked.` : `All ${nList} listings checked.`}</div></div>
      <div class="card"><div class="label">Planted problems found</div><div class="stat" style="color:${R.missed.length ? "var(--bad)" : "var(--good)"}">${GOLD.size - R.missed.length}/${GOLD.size}</div><div class="note">Each is one problem on one listing in one country.</div></div>
      <div class="card"><div class="label">Flags with no planted problem</div><div class="stat" style="color:${R.extra.length ? "var(--bad)" : "var(--good)"}">${R.extra.length}</div><div class="note">${rel === "Reference checker" ? "The reference checker should be at 0." : `The reference checker blocks ${refBlocked.length} listings.`}</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>SKU</th>${COLS.map(([m, cc]) => `<th>${m} ${cc}</th>`).join("")}</tr>${skus.map((s) => `<tr><td class="mono small"><b>${esc(s)}</b></td>${COLS.map(([m, cc]) => cell(s, m, cc)).join("")}</tr>`).join("")}</table></div>
      <div class="note" style="margin-top:6px">Gross price is net price plus the VAT rate for the country and the class the catalogue gives.</div>
      <div class="label" style="margin-top:16px">Why listings are blocked (${esc(rel)})</div>${blocked.map((l) => `<div class="case fail small"><b class="mono">${esc(l.sku)}</b> <span class="pill info">${l.mkt} ${l.cc}</span> ${l.issues.map((i) => esc(i.msg)).join("; ")}</div>`).join("") || '<p class="note">None.</p>'}
      ${R.missed.length ? `<div class="label" style="margin-top:16px">Planted problems this checker misses</div>${R.missed.map((k) => `<div class="case small"><span class="pill bad">missed</span> <span class="mono">${esc(k.replace(/\|/g, " · "))}</span></div>`).join("")}` : ""}
      ${R.extra.length ? `<div class="label" style="margin-top:16px">Flags with no planted problem</div>${R.extra.map((k) => `<div class="case small"><span class="pill warn">extra</span> <span class="mono">${esc(k.replace(/\|/g, " · "))}</span></div>`).join("")}` : ""}`;
    return R;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("rel").innerHTML = Object.keys(CHECKERS).map((n) => `<option>${esc(n)}</option>`).join(""); $("rel").value = "Reference checker";
    $("raw").value = raws[brand]; tabs();
    $("rules").innerHTML = `<div class="grid2" style="margin-top:10px">${Object.entries(MKT).map(([k, m]) => `<div class="card small"><div class="label">${esc(m.name)}</div>${Object.entries(m.tree).map(([id, p]) => `<div><span class="mono">${id}</span> ${esc(p)}${Object.values(m.leaf).includes(+id) ? "" : ' <span class="note">(not a leaf for any product here)</span>'}</div>`).join("")}${k === "MB" ? '<div class="note" style="margin-top:6px">Also requires an EU contact on every non-book listing.</div>' : ""}</div>`).join("")}</div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>Product type</th><th>Required fields</th></tr>${Object.entries(REQ).map(([t, r]) => `<tr><td class="mono small">${t}</td><td class="small">${r.join(", ")}${t === "power_bank" ? "; in DE also weee_reg" : ""}; a title in the language of each country</td></tr>`).join("")}</table></div>
      <div class="tablewrap" style="margin-top:12px"><table><tr><th>VAT %</th>${Object.keys(VAT).map((c) => `<th>${c}</th>`).join("")}</tr><tr><td>Standard</td>${Object.values(VAT).map((v) => `<td class="mono">${v.standard}</td>`).join("")}</tr><tr><td>Reduced (books)</td>${Object.values(VAT).map((v) => `<td class="mono">${v.reduced}</td>`).join("")}</tr></table></div>`;
    $("run").onclick = render; $("rel").onchange = render;
    $("reset").onclick = () => { raws[brand] = RAW[brand]; $("raw").value = RAW[brand]; render(); };
    render();
  });
})();
