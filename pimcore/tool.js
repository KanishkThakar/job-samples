/* Product data import and channel export test set (demo). Two invented supplier files (one German-format CSV with a
   comma as the decimal mark, one US-format CSV), a small product tree with variants that inherit from their parent
   objects, localized names with language fallback, a list of product images with colour metadata, and three invented
   channels that each want a different language and weight unit. Every exported record is marked by hand with the
   right title, price, weight and image per channel. Each import and export release is a set of behaviours; the page
   runs the files through it and reports wrong values, broken inheritance and mismatched assets. All products,
   suppliers, channels and channel specs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented supplier files. The German file uses ';' between fields, '.' for thousands and ',' for decimals.
  const FILES = [
    { name: "quellmoor_2026-12.csv", supplier: "Quellmoor Outdoor", locale: "de-DE", sep: ";", text: [
      "sku;parent;colour;price_eur;weight_g;name_de;name_en;name_fr;name_fr_CA",
      "RF-TENT;;;1.249,00;3.850;Rindleford Zelt 3P;Rindleford 3-person tent;Tente Rindleford 3 places;Tente Rindleford 3 places",
      "LW-BOTTLE;;;24;410;Lowfen Trinkflasche;Lowfen water bottle;Gourde Lowfen;",
      "KN-STOVE;;;64;380;Kindrel Gaskocher;Kindrel gas stove;;",
      "VB-LAMP;;;39;120;Vellbrisk Stirnlampe;Vellbrisk head torch;Lampe frontale Vellbrisk;Lampe frontale Vellbrisk"].join("\n") },
    { name: "tallowbeck_2026-12.csv", supplier: "Tallowbeck Supply", locale: "en-US", sep: ",", text: [
      "sku,parent,colour,price_eur,weight_g,name_en,name_fr,name_fr_CA,name_de",
      'QK-KAYAK,,,"1,389.00","13,900",Quistral touring kayak,Kayak de randonnée Quistral,Kayak de randonnée Quistral,Quistral Tourenkajak',
      "TR-BOOT,,,189.95,1240,Trellstep hiking boot,Chaussure Trellstep,Chaussure de randonnée Trellstep,Trellstep Wanderschuh",
      "TR-BOOT-OAK,TR-BOOT,OAK,174.95,,,,,",
      "TR-BOOT-SLT,TR-BOOT,SLT,,1180,,,,",
      "TR-BOOT-SLT-42,TR-BOOT-SLT,SLT,,,,,,",
      "TR-BOOT-BL,TR-BOOT,BL,,,,,,",
      "TR-BOOT-BLK,TR-BOOT,BLK,,,,,,",
      "CM-WAGON,,,149.00,6240,Corrimere camp wagon,Chariot de camping Corrimere,Chariot de camping Corrimere,Corrimere Bollerwagen"].join("\n") },
  ];
  // Invented image list, in upload order. Metadata says which product family and colour each image belongs to.
  const ASSETS = [
    { file: "RF-TENT_main.jpg", family: "RF-TENT", colour: "", role: "main" }, { file: "TR-BOOT_family.jpg", family: "TR-BOOT", colour: "", role: "mood" },
    { file: "TR-BOOT-OAK_main.jpg", family: "TR-BOOT", colour: "OAK", role: "main" }, { file: "TR-BOOT-BLK_main.jpg", family: "TR-BOOT", colour: "BLK", role: "main" },
    { file: "TR-BOOT-BL_main.jpg", family: "TR-BOOT", colour: "BL", role: "main" }, { file: "TR-BOOT-SLT_main.jpg", family: "TR-BOOT", colour: "SLT", role: "main" },
    { file: "LW-BOTTLE_main.jpg", family: "LW-BOTTLE", colour: "", role: "main" }, { file: "KN-STOVE_main.jpg", family: "KN-STOVE", colour: "", role: "main" },
    { file: "VB-LAMP_main.jpg", family: "VB-LAMP", colour: "", role: "main" }, { file: "QK-KAYAK_main.jpg", family: "QK-KAYAK", colour: "", role: "main" },
    { file: "CM-WAGON_main.jpg", family: "CM-WAGON", colour: "", role: "main" },
  ];
  // Invented channels. Their specs are placeholders made up for this page, not any real shop's or marketplace's rules.
  const CHANNELS = [
    { id: "nvm", name: "Nordvale Market", chain: ["de", "en"], unit: "kg", spec: "German title (else English), weight in kg with 2 decimals" },
    { id: "lan", name: "Lanternway", chain: ["en"], unit: "lb", spec: "English title, weight in lb with 1 decimal" },
    { id: "peb", name: "Pebblecart", chain: ["fr_CA", "fr", "en"], unit: "kg", spec: "Canadian French title, else French, else English; weight in kg with 2 decimals" },
  ];
  const FIELDS = ["title", "price", "weight", "image"], FIELD_LABEL = { title: "Title", price: "Price (EUR)", weight: "Weight", image: "Image" };
  const INHERITED = ["price_eur", "weight_g", "name_de", "name_en", "name_fr", "name_fr_CA"];

  // Hand-marked right values per exported record and channel: [title, price, weight, image].
  const EXPECT = {
    "RF-TENT": { trap: "locale number format", why: "German file: 1.249,00 is 1249.00 euros and 3.850 is 3850 grams.",
      nvm: ["Rindleford Zelt 3P", "1249.00", "3.85 kg", "RF-TENT_main.jpg"], lan: ["Rindleford 3-person tent", "1249.00", "8.5 lb", "RF-TENT_main.jpg"], peb: ["Tente Rindleford 3 places", "1249.00", "3.85 kg", "RF-TENT_main.jpg"] },
    "QK-KAYAK": { trap: "locale number format", why: "US file: 1,389.00 is 1389.00 euros and 13,900 is 13900 grams.",
      nvm: ["Quistral Tourenkajak", "1389.00", "13.90 kg", "QK-KAYAK_main.jpg"], lan: ["Quistral touring kayak", "1389.00", "30.6 lb", "QK-KAYAK_main.jpg"], peb: ["Kayak de randonnée Quistral", "1389.00", "13.90 kg", "QK-KAYAK_main.jpg"] },
    "TR-BOOT-OAK": { trap: "inheritance override", why: "The Oak variant sets its own price, 174.95, which must win over the parent's 189.95.",
      nvm: ["Trellstep Wanderschuh", "174.95", "1.24 kg", "TR-BOOT-OAK_main.jpg"], lan: ["Trellstep hiking boot", "174.95", "2.7 lb", "TR-BOOT-OAK_main.jpg"], peb: ["Chaussure de randonnée Trellstep", "174.95", "1.24 kg", "TR-BOOT-OAK_main.jpg"] },
    "TR-BOOT-SLT-42": { trap: "inheritance override", why: "Size 42 has no weight of its own; it inherits 1180 g from the Slate variant, not 1240 g from the boot family.",
      nvm: ["Trellstep Wanderschuh", "189.95", "1.18 kg", "TR-BOOT-SLT_main.jpg"], lan: ["Trellstep hiking boot", "189.95", "2.6 lb", "TR-BOOT-SLT_main.jpg"], peb: ["Chaussure de randonnée Trellstep", "189.95", "1.18 kg", "TR-BOOT-SLT_main.jpg"] },
    "LW-BOTTLE": { trap: "missing translation", why: "No Canadian French name, so Pebblecart falls back to French, not English or German.",
      nvm: ["Lowfen Trinkflasche", "24.00", "0.41 kg", "LW-BOTTLE_main.jpg"], lan: ["Lowfen water bottle", "24.00", "0.9 lb", "LW-BOTTLE_main.jpg"], peb: ["Gourde Lowfen", "24.00", "0.41 kg", "LW-BOTTLE_main.jpg"] },
    "KN-STOVE": { trap: "missing translation", why: "No French name at all, so Pebblecart falls back to English, not to the German column that comes first in the file.",
      nvm: ["Kindrel Gaskocher", "64.00", "0.38 kg", "KN-STOVE_main.jpg"], lan: ["Kindrel gas stove", "64.00", "0.8 lb", "KN-STOVE_main.jpg"], peb: ["Kindrel gas stove", "64.00", "0.38 kg", "KN-STOVE_main.jpg"] },
    "TR-BOOT-BL": { trap: "mislinked variant image", why: "The blue image is TR-BOOT-BL_main.jpg. TR-BOOT-BLK_main.jpg also starts with TR-BOOT-BL and was uploaded first.",
      nvm: ["Trellstep Wanderschuh", "189.95", "1.24 kg", "TR-BOOT-BL_main.jpg"], lan: ["Trellstep hiking boot", "189.95", "2.7 lb", "TR-BOOT-BL_main.jpg"], peb: ["Chaussure de randonnée Trellstep", "189.95", "1.24 kg", "TR-BOOT-BL_main.jpg"] },
    "CM-WAGON": { trap: "unit conversion", why: "6240 g is 6.24 kg and 13.757 lb, so 13.8 lb. Using 2.2 lb per kg gives 13.728, shown as 13.7.",
      nvm: ["Corrimere Bollerwagen", "149.00", "6.24 kg", "CM-WAGON_main.jpg"], lan: ["Corrimere camp wagon", "149.00", "13.8 lb", "CM-WAGON_main.jpg"], peb: ["Chariot de camping Corrimere", "149.00", "6.24 kg", "CM-WAGON_main.jpg"] },
    "TR-BOOT-BLK": { trap: "clean record", why: "Inherits everything from the boot family and has its own image.",
      nvm: ["Trellstep Wanderschuh", "189.95", "1.24 kg", "TR-BOOT-BLK_main.jpg"], lan: ["Trellstep hiking boot", "189.95", "2.7 lb", "TR-BOOT-BLK_main.jpg"], peb: ["Chaussure de randonnée Trellstep", "189.95", "1.24 kg", "TR-BOOT-BLK_main.jpg"] },
    "VB-LAMP": { trap: "clean record", why: "A simple product with every language filled in.",
      nvm: ["Vellbrisk Stirnlampe", "39.00", "0.12 kg", "VB-LAMP_main.jpg"], lan: ["Vellbrisk head torch", "39.00", "0.3 lb", "VB-LAMP_main.jpg"], peb: ["Lampe frontale Vellbrisk", "39.00", "0.12 kg", "VB-LAMP_main.jpg"] },
  };
  const ORDER = Object.keys(EXPECT);

  // Releases as behaviours. Custom starts from Import r12 so its remaining mistakes can be fixed by hand.
  const CORRECT = { locale: "file", inherit: "nearest", fallback: "chain", assets: "metadata", units: "exact" };
  const VERSIONS = {
    "Import r11": { locale: "en_all", inherit: "parent_first", fallback: "skip_region", assets: "prefix", units: "approx" },
    "Import r12": { locale: "file", inherit: "root_first", fallback: "chain", assets: "metadata", units: "approx" },
  };
  const OPTIONS = {
    locale: [["file", "use each file's declared locale"], ["en_all", "read every file as US format"], ["de_all", "read every file as German format"]],
    inherit: [["nearest", "own value, else nearest parent that has one"], ["parent_first", "parent's stored value wins over the variant's"], ["root_first", "own value, else the top product's value"]],
    fallback: [["chain", "fr_CA, then fr, then en"], ["skip_region", "fr_CA, then straight to en"], ["first_filled", "first filled name column in the file"]],
    assets: [["metadata", "match image family and colour metadata"], ["prefix", "first file name that starts with the SKU"]],
    units: [["exact", "1 lb = 453.59237 g"], ["approx", "1 kg = 2.2 lb"]],
  };
  const LABEL = { locale: "Number format on import", inherit: "Variant inheritance", fallback: "Missing translation", assets: "Variant images", units: "Unit conversion" };
  let custom = Object.assign({}, VERSIONS["Import r12"]);

  // Import: parse each file with the locale the behaviour picks.
  function splitLine(line, sep) {
    const out = []; let cur = "", q = false;
    for (const ch of line) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ""; } else cur += ch; }
    out.push(cur); return out;
  }
  function num(raw, loc) {
    const s = raw.trim(); if (!s) return null;
    const t = loc === "de-DE" ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    const n = Number(t); return Number.isFinite(n) ? n : null;
  }
  function load(cfg) {
    const objs = {};
    FILES.forEach((f) => {
      const lines = f.text.split("\n"), cols = splitLine(lines[0], f.sep), loc = cfg.locale === "file" ? f.locale : cfg.locale === "en_all" ? "en-US" : "de-DE";
      lines.slice(1).forEach((line, i) => {
        const cells = splitLine(line, f.sep), raw = Object.fromEntries(cols.map((c, j) => [c, cells[j] || ""]));
        const vals = { price_eur: num(raw.price_eur, loc), weight_g: num(raw.weight_g, loc) };
        cols.filter((c) => c.indexOf("name_") === 0).forEach((c) => (vals[c] = raw[c].trim() || null));
        objs[raw.sku] = { sku: raw.sku, parent: raw.parent || null, colour: raw.colour, file: f, line: i + 2, raw, vals, nameCols: cols.filter((c) => c.indexOf("name_") === 0), readAs: loc };
      });
    });
    return objs;
  }
  const chainOf = (objs, o) => { const c = [o]; while (c[c.length - 1].parent) c.push(objs[c[c.length - 1].parent]); return c; };
  function resolve(objs, o, field, mode) {
    const c = chainOf(objs, o), has = (x) => x.vals[field] !== null && x.vals[field] !== undefined, hit = (x) => (x ? { v: x.vals[field], from: x.sku } : { v: null, from: null });
    if (mode === "parent_first") return hit(c.slice(1).find(has) || (has(o) ? o : null));
    if (mode === "root_first") return hit(has(o) ? o : has(c[c.length - 1]) ? c[c.length - 1] : null);
    return hit(c.find(has));
  }
  function titleFor(names, o, ch, mode) {
    let order = ch.chain;
    if (mode === "skip_region") order = [ch.chain[0], "en"];
    if (mode === "first_filled") order = [ch.chain[0]].concat(o.nameCols.map((c) => c.slice(5)));
    for (const l of order) if (names[l]) return { v: names[l], lang: l };
    return { v: null, lang: null };
  }
  function imageFor(objs, o, mode) {
    const root = chainOf(objs, o).pop(), colour = o.colour;
    if (mode === "prefix") { const p = colour ? root.sku + "-" + colour : root.sku, a = ASSETS.find((x) => x.file.indexOf(p) === 0); return a ? a.file : null; }
    const a = ASSETS.find((x) => x.role === "main" && x.family === root.sku && x.colour === colour); return a ? a.file : null;
  }
  const r2 = (x) => Math.round(x * 100) / 100;
  function weightFor(g, unit, mode) {
    if (g === null) return null;
    if (unit === "kg") return (Math.round(g / 10) / 100).toFixed(2) + " kg";
    const tenths = mode === "approx" ? Math.round(g * 0.022) : Math.round((g * 10) / 453.59237);
    return (tenths / 10).toFixed(1) + " lb";
  }
  function exportAll(cfg) {
    const objs = load(cfg), out = {};
    ORDER.forEach((sku) => {
      const o = objs[sku], res = Object.fromEntries(INHERITED.map((f) => [f, resolve(objs, o, f, cfg.inherit)]));
      const names = { de: res.name_de.v, en: res.name_en.v, fr: res.name_fr.v, fr_CA: res.name_fr_CA.v }, img = imageFor(objs, o, cfg.assets);
      const per = {};
      CHANNELS.forEach((ch) => {
        const t = titleFor(names, o, ch, cfg.fallback), p = res.price_eur.v;
        per[ch.id] = { vals: [t.v, p === null ? null : r2(p).toFixed(2), weightFor(res.weight_g.v, ch.unit, cfg.units), img], lang: t.lang };
      });
      out[sku] = { o, res, per };
    });
    return out;
  }

  // Scoring against the hand-marked values; inheritance is checked against the object each field should come from.
  function scoreAll(cfg) {
    const got = exportAll(cfg), ref = exportAll(CORRECT);
    const recs = ORDER.map((sku) => {
      const E = EXPECT[sku], g = got[sku], cells = {};
      let wrong = 0;
      CHANNELS.forEach((ch) => { cells[ch.id] = FIELDS.map((f, i) => { const ok = g.per[ch.id].vals[i] === E[ch.id][i]; if (!ok) wrong++; return { v: g.per[ch.id].vals[i], exp: E[ch.id][i], ok }; }); });
      const brokenFields = INHERITED.filter((f) => g.res[f].from !== ref[sku].res[f].from);
      const imgWrong = g.per.nvm.vals[3] !== E.nvm[3];
      return { sku, E, g, cells, wrong, brokenFields, imgWrong, ok: wrong === 0 };
    });
    const sum = (f) => recs.reduce((t, r) => t + f(r), 0);
    return { recs, wrong: sum((r) => r.wrong), broken: sum((r) => r.brokenFields.length), assets: sum((r) => (r.imgWrong ? 1 : 0)), passed: sum((r) => (r.ok ? 1 : 0)), total: ORDER.length * CHANNELS.length * FIELDS.length };
  }

  // Rendering.
  let ver = "Import r11", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const show = (v) => (v === null || v === undefined || v === "" ? '<span class="note">(no value)</span>' : esc(v));
  function caseHtml(r) {
    const o = r.g.o, chain = chainOf(load(cfgOf(ver)), o).map((x) => x.sku);
    const src = chain.map((s) => { const x = load(cfgOf(ver))[s]; return `<div class="small mono">${esc(x.file.name)} line ${x.line}: ${esc(x.file.text.split("\n")[x.line - 1])}</div>`; }).join("");
    const resolved = ["price_eur", "weight_g"].map((f) => { const x = r.g.res[f], bad = r.brokenFields.indexOf(f) >= 0;
      return `<span class="pill ${bad ? "bad" : "info"}">${f} = ${x.v === null ? "(no value)" : esc(x.v)} from ${esc(x.from || "none")}</span>`; }).join(" ");
    const rows = CHANNELS.map((ch) => `<tr><td class="small"><b>${esc(ch.name)}</b></td>${r.cells[ch.id].map((c) => `<td class="small${c.ok ? "" : " pqv-bad"}">${show(c.v)}${c.ok ? "" : `<div class="pqv-exp">right: ${esc(c.exp)}</div>`}</td>`).join("")}</tr>`).join("");
    const pills = [r.ok ? '<span class="pill good">right on every channel</span>' : `<span class="pill bad">${r.wrong} wrong value${r.wrong === 1 ? "" : "s"}</span>`,
      r.brokenFields.length ? `<span class="pill bad">broken inheritance: ${r.brokenFields.join(", ")}</span>` : "", r.imgWrong ? '<span class="pill bad">mismatched image</span>' : ""].join(" ");
    return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b class="mono">${esc(r.sku)}</b><span><span class="pill info">${esc(r.E.trap)}</span> ${pills}</span></div>
      <div class="note small" style="margin:4px 0">${esc(r.E.why)}</div>
      <details><summary class="small">Source rows (object first, then its parents) and resolved values</summary><div style="margin-top:6px">${src}</div><div style="margin-top:6px">${resolved}</div><div class="small note" style="margin-top:4px">Read as ${esc(o.readAs)}.</div></details>
      <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Channel</th>${FIELDS.map((f) => `<th>${FIELD_LABEL[f]}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  function render() {
    $("pqv-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("pqv-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Import r11"]);
    const stat = (v, l, bad, extra) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}${extra || ""}</div><div class="small note">${l}</div></div>`;
    $("pqv-stats").innerHTML = stat(A.wrong, `wrong exported value${A.wrong === 1 ? "" : "s"} <span class="mono">(of ${A.total})</span>`, A.wrong)
      + stat(A.broken, `field${A.broken === 1 ? "" : "s"} inherited from the wrong object`, A.broken)
      + stat(A.assets, `record${A.assets === 1 ? "" : "s"} with a mismatched image`, A.assets)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === ORDER.length ? "good" : "warn"})">${A.passed}<small> / ${ORDER.length}</small></div><div class="small note">records right on all ${CHANNELS.length} channels</div></div>`;
    if (ver === "Import r11") $("pqv-reg").textContent = "Import r11 is the baseline. A record passes when its title, price, weight and image match the hand-marked value on every channel.";
    else {
      const fixed = A.recs.filter((x, i) => x.ok && !B.recs[i].ok).map((x) => x.sku), broke = A.recs.filter((x, i) => !x.ok && B.recs[i].ok).map((x) => x.sku);
      $("pqv-reg").innerHTML = `Against Import r11: fixes <b>${esc(fixed.join(", ") || "none")}</b>; regresses <b>${esc(broke.join(", ") || "none")}</b>.`;
    }
    const traps = [...new Set(ORDER.map((s) => EXPECT[s].trap))];
    $("pqv-traps").innerHTML = `<div class="label">Records passed, by planted case</div>` + traps.map((t) => {
      const xs = A.recs.filter((x) => x.E.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("pqv-cases").innerHTML = A.recs.filter((x) => !onlyBad || !x.ok).map(caseHtml).join("") || '<p class="note">Every record is right on every channel for this release.</p>';
  }
  function renderStatic() {
    $("pqv-custom").innerHTML = `<div class="label">Build your own release behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="pqv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("pqv-channels").innerHTML = `<div class="label">Channel specs (invented placeholders)</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${CHANNELS.map((c) => `<li><b>${esc(c.name)}</b>: ${esc(c.spec)}.</li>`).join("")}<li>Every channel gets the same euro list price with 2 decimals and the variant's main image.</li><li>Inheritance runs first, then language fallback.</li></ul><p class="note" style="margin:8px 0 0">Made-up channels, not real retailer or marketplace rules.</p>`;
    const assetRows = ASSETS.map((a, i) => [i + 1, a.file, a.family, a.colour || "none", a.role]);
    $("pqv-data").innerHTML = FILES.map((f) => `<div style="margin-top:10px"><div class="label">${esc(f.name)} · ${esc(f.supplier)} (invented) · declared locale ${esc(f.locale)}</div><pre class="mono small pqv-pre">${esc(f.text)}</pre></div>`).join("")
      + `<div style="margin-top:10px"><div class="label">Image list in upload order (invented)</div><div class="tablewrap"><table><thead><tr><th>#</th><th>File</th><th>Family</th><th>Colour</th><th>Role</th></tr></thead><tbody>${assetRows.map((r) => `<tr>${r.map((v) => `<td class="small mono">${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("pqv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("pqv-filter").onchange = () => { onlyBad = $("pqv-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("pqv-c-" + k).onchange = () => { custom[k] = $("pqv-c-" + k).value; render(); }));
    render();
  });
})();
