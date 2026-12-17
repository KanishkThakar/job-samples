/* Quote request matching test set (demo). Synthetic free-text test requests across packaging, medical devices,
   polymers, construction materials and pharmaceuticals, each labelled with the standards a correct test plan needs
   (with accepted alternatives) and the constraints a site must meet. Two rule-based matchers run on the request text
   and are scored on correct standards, missed tests, wrong extra standards and wrong site suggestions. Requests,
   labels and sites are invented; standard codes are public standards used as illustrative labels.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const STD = {
    "EN 1186": "Overall migration, plastics", "EN 13130": "Specific migration, plastics", "NIAS GC-MS": "NIAS screening", "PAA LC-MS": "Primary aromatic amines",
    "MOSH/MOAH": "Mineral oil hydrocarbons", "EN 1230": "Sensory, paper and board", "DIN 10955": "Sensory, any food contact material",
    "ISO 1182": "Non-combustibility", "ISO 1716": "Gross heat of combustion", "EN 13823": "Single burning item (SBI)", "ISO 11925-2": "Ignitability, single flame",
    "EN 13501-1": "Euroclass classification report", "EN 12667": "Thermal resistance, guarded hot plate",
    "ISO 10993-5": "Cytotoxicity", "ISO 10993-10": "Skin sensitization", "ISO 10993-23": "Irritation", "ISO 10993-11": "Systemic toxicity",
    "ISO 18562-2": "Breathing gas: particulates", "ISO 18562-3": "Breathing gas: VOCs",
    "ASTM F1980": "Accelerated aging", "ASTM F88": "Seal strength", "ASTM F2096": "Package integrity, bubble leak", "ASTM F1929": "Package integrity, dye penetration",
    "ISO 1133": "Melt flow rate", "ISO 3451": "Ash content", "ISO 527-2": "Tensile properties", "ISO 4892-2": "Weathering, xenon arc", "ISO 4892-3": "Weathering, fluorescent UV",
    "ISO 11357": "DSC", "FTIR-ATR": "FTIR identification",
    "ICH Q3D": "Elemental impurities (ICP-MS)", "Ph. Eur. 2.6.1": "Sterility", "USP <71>": "Sterility", "Ph. Eur. 2.6.14": "Bacterial endotoxins", "USP <85>": "Bacterial endotoxins",
    "ICH Q1A": "Stability study", "ISTA 3A": "Parcel transit simulation", "ASTM D4169": "Distribution testing",
  };
  // Synthetic site network. offers: code -> 1 if the method is ISO 17025 accredited at that site, 0 if offered without accreditation.
  const SITES = [
    { id: "Kelvasto FI", days: 10, offers: { "EN 1186": 1, "EN 13130": 1, "NIAS GC-MS": 0, "MOSH/MOAH": 1, "EN 1230": 0, "DIN 10955": 0 } },
    { id: "Morvane DE", days: 14, offers: { "EN 1186": 1, "EN 13130": 1, "NIAS GC-MS": 1, "PAA LC-MS": 1, "MOSH/MOAH": 1, "DIN 10955": 1 } },
    { id: "Flamory SE", days: 25, offers: { "ISO 1182": 1, "ISO 1716": 1, "EN 13823": 1, "ISO 11925-2": 1, "EN 13501-1": 1 } },
    { id: "Tessvik PL", days: 12, offers: { "ISO 1182": 1, "ISO 1716": 1, "ISO 11925-2": 1, "EN 12667": 1, "EN 13823": 0 } },
    { id: "Quorvel NL", days: 30, glp: true, offers: { "ISO 10993-5": 1, "ISO 10993-10": 1, "ISO 10993-23": 1, "ISO 10993-11": 1, "ISO 18562-2": 1, "ISO 18562-3": 1 } },
    { id: "Oprilo US", days: 9, offers: { "ISO 10993-5": 1, "ISO 10993-10": 1, "ISO 10993-23": 1, "ICH Q3D": 1, "USP <71>": 1, "USP <85>": 1, "ICH Q1A": 0, "ISTA 3A": 1, "ASTM D4169": 1 } },
    { id: "Pakstrom DK", days: 15, offers: { "ASTM F1980": 1, "ASTM F88": 1, "ASTM F2096": 1, "ASTM F1929": 1, "ISTA 3A": 1, "ASTM D4169": 1 } },
    { id: "Zelvori FI", days: 7, offers: { "ISO 1133": 1, "ISO 527-2": 1, "ISO 4892-2": 0, "ISO 4892-3": 0, "ISO 11357": 1, "FTIR-ATR": 0 } },
    { id: "Ulvenko UK", days: 12, offers: { "ISO 1133": 1, "ISO 3451": 1, "ISO 527-2": 1, "ISO 4892-2": 1, "FTIR-ATR": 1, "ISO 11357": 1 } },
    { id: "Krandel IE", days: 18, gmp: true, offers: { "ICH Q3D": 1, "Ph. Eur. 2.6.1": 1, "Ph. Eur. 2.6.14": 1, "USP <71>": 1, "USP <85>": 1, "ICH Q1A": 1 } },
  ];
  // Each request: the four answers from a quote request form, the slots a correct plan fills (any code in a slot is right),
  // which slot is critical, and site constraints (acc = accredited method required, glp, gmp).
  const C = (id, ind, trap, needs, material, samples, recurring, slots, req, why) => ({ id, ind, trap, needs, material, samples, recurring, slots, req, why });
  const CASES = [
    C("R01", "Packaging", "food contact", "We need migration testing for a new food contact laminate used for ready-meal lids. The food side layer is PE and the meal is heated in the microwave. Market is the EU and the report must come from an accredited lab.", "PET/PE laminate film, 48 µm", "3 rolls", "Yes, each new supplier batch, about 4 a year", [["EN 1186"], ["EN 13130"], ["NIAS GC-MS"]], { acc: true }, "A plastic food contact layer needs overall and specific migration, and the plan has to cover NIAS."),
    C("R02", "Packaging", "recycled", "Thermoformed trays with 50% recycled PET content for fresh meat. We need EU compliance testing for the trays.", "rPET tray, clear", "20 trays", "No", [["EN 1186"], ["EN 13130"], ["NIAS GC-MS"], ["PAA LC-MS"]], { acc: true }, "Recycled plastic adds a primary aromatic amine screen."),
    C("R03", "Packaging", "material type", "Folding cartons made from recycled board for rice and pasta. A retailer says the rice tastes of cardboard. What should we test?", "Recycled paperboard, printed outside", "10 cartons", "No", [["MOSH/MOAH"], ["EN 1230", "DIN 10955"]], {}, "EN 1186 is written for plastics. Recycled board needs mineral oil analysis, and the taste complaint needs a sensory test."),
    C("R04", "Construction", "named test only", "Please quote ISO 1182 on our facade panel. We are aiming for A2-s1,d0 for the EU market.", "Aluminium composite panel, mineral-filled core, 4 mm", "Enough for a full classification", "No", [["ISO 1182", "ISO 1716"], ["EN 13823"], ["EN 13501-1"]], { acc: true }, "The customer names one test, but an A2 class also needs the SBI test and a classification report."),
    C("R05", "Construction", "two goals", "Stone wool insulation slab. We want Euroclass A1 and a declared thermal conductivity for the datasheet.", "Stone wool, 100 mm, 140 kg/m³", "6 slabs", "Yes, yearly", [["ISO 1182"], ["ISO 1716"], ["EN 13501-1"], ["EN 12667"]], { acc: true }, "Two goals in one sentence; the thermal test is easy to drop."),
    C("R06", "Construction", "class wording", "Fire-retardant treated pine acoustic ceiling panels. Target class B-s1,d0.", "Slatted pine panel on felt, 22 mm", "Full SBI set", "No", [["EN 13823"], ["ISO 11925-2"], ["EN 13501-1"]], { acc: true }, "Class B needs SBI plus the small flame test."),
    C("R07", "Medical devices", "GLP", "Single-use ECG electrode with adhesive hydrogel, worn on intact skin for up to 24 hours. Biocompatibility tests for an EU MDR submission, under GLP.", "Electrode, hydrogel and foam backing", "60 electrodes", "No", [["ISO 10993-5"], ["ISO 10993-10"], ["ISO 10993-23"]], { acc: true, glp: true }, "Short surface contact on intact skin: cytotoxicity, sensitization, irritation, at a GLP site."),
    C("R08", "Medical devices", "three asks", "Sterile barrier pouch, film and spunbonded polyolefin, for a single-use catheter. We claim 3 years shelf life and need accelerated aging, seal strength and package integrity testing.", "Sealed pouches, EO sterilised", "120 pouches", "No", [["ASTM F1980"], ["ASTM F88"], ["ASTM F2096", "ASTM F1929"]], { acc: true }, "Three asks; integrity is the one that gets missed."),
    C("R09", "Medical devices", "GLP", "Nasal cannula for home oxygen therapy, PVC tubing. Which tests for the breathing gas pathway and patient contact? GLP study needed.", "Cannula with 2 m tubing", "40 sets", "No", [["ISO 18562-2"], ["ISO 18562-3"], ["ISO 10993-5"], ["ISO 10993-10"], ["ISO 10993-23"]], { acc: true, glp: true }, "Gas pathway tests come from a different series than contact tests."),
    C("R10", "Polymers", "keyword trap", "Incoming QC for glass-fibre reinforced PA66 granulate: melt flow, ash content and tensile strength per batch, accredited methods please.", "PA66 GF30 granulate", "2 kg per batch", "Yes, monthly, 2 batches", [["ISO 1133"], ["ISO 3451"], ["ISO 527-2"]], { acc: true }, "'glass' here is glass fibre in a polymer, not a glass bottle."),
    C("R11", "Polymers", "method part", "Outdoor PP garden chair. We want 1000 h xenon arc ageing and tensile testing before and after.", "Moulded PP chair, cut bars", "1 chair plus bars", "No", [["ISO 4892-2"], ["ISO 527-2"]], {}, "Xenon arc is part 2 of ISO 4892; part 3 is fluorescent UV."),
    C("R12", "Polymers", "open question", "White specks keep appearing in our LDPE film. Can you identify what they are?", "LDPE film with specks", "5 film pieces", "No", [["FTIR-ATR"], ["ISO 11357"]], {}, "Identification usually pairs spectroscopy with a thermal check."),
    C("R13", "Pharmaceuticals", "GMP", "Elemental impurities for a film-coated oral tablet per ICH Q3D. Work must be done under GMP.", "Tablets, 500 mg", "200 tablets", "Yes, per batch", [["ICH Q3D"]], { gmp: true }, "The method is common; the GMP site is the hard part."),
    C("R14", "Pharmaceuticals", "GMP", "Release testing for an injectable solution in vials: sterility and bacterial endotoxins, EU and US markets, GMP.", "Glass vials, 10 ml", "40 vials", "Yes, per batch", [["Ph. Eur. 2.6.1", "USP <71>"], ["Ph. Eur. 2.6.14", "USP <85>"]], { gmp: true }, "Either pharmacopoeia chapter is accepted here; GMP is required."),
    C("R15", "Pharmaceuticals", "GMP", "Stability study for a new tablet at 25 °C/60% RH and 40 °C/75% RH for 6 months, GMP.", "Tablets in blister", "600 tablets", "No", [["ICH Q1A"]], { gmp: true }, "Simple standard, strict site."),
    C("R16", "Packaging", "named standard", "E-commerce shipper with six glass bottles of olive oil. A US retailer requires ISTA 3A.", "Corrugated shipper with inserts", "5 packed shippers", "No", [["ISTA 3A"]], {}, "The retailer names the procedure; a second distribution standard is extra cost."),
  ];
  // Rule-based matchers. Each rule: [regex on the whole request text, codes to add]. Explicit codes in the text are always added.
  const RULES = {
    "Matcher v1 (synthetic)": { strict: false, rules: [
      [/food|meal|tray|lid/, /\bpe\b|pet|plastic|laminate|tray/, ["EN 1186", "EN 13130"]], [/board|carton|paper/, null, ["EN 1186"]], [/\ba1\b/, null, ["ISO 1182", "ISO 1716"]],
      [/b-s1|class b/, null, ["ISO 11925-2"]], [/skin|electrode/, null, ["ISO 10993-5", "ISO 10993-10", "ISO 10993-23"]], [/cannula|oxygen|breathing/, null, ["ISO 10993-5", "ISO 10993-10", "ISO 10993-23"]],
      [/shelf life|aging|ageing/, /pouch|sterile barrier/, ["ASTM F1980"]], [/seal strength/, null, ["ASTM F88"]], [/melt flow/, null, ["ISO 1133"]], [/tensile/, null, ["ISO 527-2"]], [/\bash\b/, null, ["ISO 3451"]],
      [/xenon/, null, ["ISO 4892-3"]], [/identify|specks|contamination/, null, ["FTIR-ATR"]], [/elemental impurities/, null, ["ICH Q3D"]], [/sterility/, null, ["USP <71>"]], [/endotoxin/, null, ["USP <85>"]],
      [/stability/, null, ["ICH Q1A"]], [/e-commerce|shipper|transport/, null, ["ASTM D4169"]],
    ] },
    "Matcher v2 (synthetic)": { strict: true, rules: [
      [/food|meal|tray|lid/, /\bpe\b|pet|plastic|laminate|tray/, ["EN 1186", "EN 13130", "NIAS GC-MS"]], [/recycled/, /pet|plastic|\bpp\b|\bpe\b/, ["PAA LC-MS"]],
      [/recycled/, /board|carton|paper/, ["MOSH/MOAH"]], [/taste|odou?r/, /board|carton|paper/, ["EN 1230"]], [/\ba1\b/, null, ["ISO 1182", "ISO 1716", "EN 13501-1"]],
      [/\ba2\b/, null, ["EN 13823", "EN 13501-1"]], [/b-s1|class b/, null, ["EN 13823", "ISO 11925-2", "EN 13501-1"]], [/skin|electrode/, null, ["ISO 10993-5", "ISO 10993-10", "ISO 10993-23"]],
      [/cannula|oxygen|breathing/, null, ["ISO 18562-2", "ISO 18562-3", "ISO 10993-5", "ISO 10993-10", "ISO 10993-23"]], [/shelf life|aging|ageing/, /pouch|sterile barrier/, ["ASTM F1980"]], [/seal strength/, null, ["ASTM F88"]],
      [/melt flow/, null, ["ISO 1133"]], [/tensile/, null, ["ISO 527-2"]], [/\bash\b/, null, ["ISO 3451"]], [/xenon/, null, ["ISO 4892-2"]], [/identify|specks|contamination/, null, ["FTIR-ATR"]],
      [/elemental impurities/, null, ["ICH Q3D"]], [/sterility/, null, ["Ph. Eur. 2.6.1"]], [/endotoxin/, null, ["Ph. Eur. 2.6.14"]], [/stability/, null, ["ICH Q1A"]], [/glass/, null, ["ISTA 3A"]],
    ] },
  };
  const text = (c) => [c.needs, c.material, c.samples, c.recurring].join(" \n ").toLowerCase();
  const norm = (s) => String(s || "").trim().toUpperCase().replace(/^EN\s+ISO\s+/, "ISO ").replace(/\s+/g, " ");
  // Site choice: the fastest site that offers the code; the strict policy also requires accreditation and GMP when asked (not GLP).
  function pickSite(code, c, strict) {
    const ok = SITES.filter((s) => code in s.offers && (!strict || ((!c.req.acc || s.offers[code] === 1) && (!c.req.gmp || s.gmp))));
    return ok.sort((a, b) => a.days - b.days)[0];
  }
  function runMatcher(name) {
    const R = RULES[name]; const out = {};
    for (const c of CASES) {
      const t = text(c); const set = new Set();
      Object.keys(STD).forEach((k) => { if (t.includes(k.toLowerCase())) set.add(k); });
      for (const [a, b, codes] of R.rules) if (a.test(t) && (!b || b.test(t))) codes.forEach((k) => set.add(k));
      const standards = [...set]; const sites = {};
      standards.forEach((k) => { const s = pickSite(k, c, R.strict); if (s) sites[k] = s.id; });
      out[c.id] = { standards, sites };
    }
    return out;
  }
  // Gold: suitable sites for a slot are the sites that offer one of its codes and meet every constraint of the request.
  const suitable = (c, slot) => SITES.filter((s) => slot.some((k) => k in s.offers && (!c.req.acc || s.offers[k] === 1)) && (!c.req.gmp || s.gmp) && (!c.req.glp || s.glp)).map((s) => s.id);
  function score(out) {
    const rows = CASES.map((c) => {
      const o = out[c.id] || {}; const got = (o.standards || []).map(norm); const sites = {}; Object.entries(o.sites || {}).forEach(([k, v]) => (sites[norm(k)] = String(v).trim()));
      const slots = c.slots.map((slot) => {
        const hit = slot.find((k) => got.includes(norm(k))); const ok = suitable(c, slot);
        const site = hit ? sites[norm(hit)] : undefined; const siteOk = hit ? site !== undefined && ok.includes(site) : null;
        const siteWhy = !hit ? "" : site === undefined ? "no site given" : !SITES.some((s) => s.id === site) ? "unknown site" : !(hit in SITES.find((s) => s.id === site).offers) ? "site does not run this test" : ok.includes(site) ? "" : c.req.glp && !SITES.find((s) => s.id === site).glp ? "site is not GLP" : c.req.gmp && !SITES.find((s) => s.id === site).gmp ? "site is not GMP" : "method not accredited at this site";
        return { slot, hit, ok, site, siteOk, siteWhy };
      });
      const allowed = new Set(c.slots.flat().map(norm)); const extra = got.filter((k) => !allowed.has(k));
      const missed = slots.filter((s) => !s.hit); const wrongSites = slots.filter((s) => s.hit && !s.siteOk);
      return { c, slots, extra, missed, wrongSites, nGot: got.length, pass: !missed.length && !extra.length && !wrongSites.length };
    });
    const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
    return { rows, pass: sum((r) => (r.pass ? 1 : 0)), slots: sum((r) => r.slots.length), found: sum((r) => r.slots.length - r.missed.length), missed: sum((r) => r.missed.length),
      extra: sum((r) => r.extra.length), suggested: sum((r) => r.nGot), siteN: sum((r) => r.slots.filter((s) => s.hit).length), siteBad: sum((r) => r.wrongSites.length), withMiss: sum((r) => (r.missed.length ? 1 : 0)) };
  }
  const RELEASES = Object.fromEntries(Object.keys(RULES).map((n) => [n, runMatcher(n)]));
  const NAMES = Object.keys(RELEASES);
  let current = NAMES[1], own = null, onlyFail = false;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  function render() {
    const out = current === "__own" ? own : RELEASES[current]; if (!out) return;
    const s = score(out); const base = current !== NAMES[0] ? score(RELEASES[NAMES[0]]) : null;
    const newly = base ? s.rows.filter((r, i) => !r.pass && base.rows[i].pass).map((r) => r.c.id) : [];
    const fixed = base ? s.rows.filter((r, i) => r.pass && !base.rows[i].pass).map((r) => r.c.id) : [];
    const card = (l, v, n) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="note">${n}</div></div>`;
    let h = `<div class="grid3">${card("Requests fully right", `${s.pass}/${CASES.length}`, "Every needed test found, nothing extra, every site suitable.")}
      ${card("Missed tests", `<span style="color:${s.missed ? "var(--bad)" : "var(--good)"}">${s.missed}</span> <small>of ${s.slots}</small>`, `${s.withMiss} request${s.withMiss === 1 ? "" : "s"} would be quoted without a test the plan needs.`)}
      ${card("Wrong site suggestions", `<span style="color:${s.siteBad ? "var(--bad)" : "var(--good)"}">${s.siteBad}</span> <small>of ${s.siteN}</small>`, `Plus ${s.extra} wrong extra standard${s.extra === 1 ? "" : "s"} out of ${s.suggested} suggested.`)}</div>`;
    if (base) h += `<div class="note" style="margin-top:8px">Against ${esc(NAMES[0])}: ${fixed.length} request${fixed.length === 1 ? "" : "s"} fixed (${fixed.join(", ") || "none"}), ${newly.length} newly broken ${newly.length ? `<span class="pill bad">${newly.join(", ")}</span>` : ""}.</div>`;
    const inds = [...new Set(CASES.map((c) => c.ind))];
    h += `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Industry</th><th>Requests</th><th>Fully right</th><th>Tests found</th><th>Missed</th><th>Wrong extra</th><th>Wrong site</th></tr>${inds.map((ind) => {
      const rs = s.rows.filter((r) => r.c.ind === ind); const n = (f) => rs.reduce((a, r) => a + f(r), 0); const sl = n((r) => r.slots.length), fo = n((r) => r.slots.length - r.missed.length);
      return `<tr><td>${ind}</td><td class="mono">${rs.length}</td><td class="mono">${n((r) => (r.pass ? 1 : 0))}</td><td><div class="bar" style="width:120px;display:inline-block;vertical-align:middle"><span style="width:${pct(fo, sl)}%;background:${fo === sl ? "var(--good)" : "var(--accent)"}"></span></div> <span class="mono small">${fo}/${sl}</span></td><td class="mono">${n((r) => r.missed.length)}</td><td class="mono">${n((r) => r.extra.length)}</td><td class="mono">${n((r) => r.wrongSites.length)}</td></tr>`;
    }).join("")}</table></div>`;
    const rows = s.rows.filter((r) => !onlyFail || !r.pass);
    h += `<div class="row" style="justify-content:space-between;margin:16px 0 4px"><div class="label" style="margin:0">Requests, as they arrived, with the matcher's plan</div><label class="small"><input type="checkbox" id="ml-fail" ${onlyFail ? "checked" : ""}> Only requests with a problem</label></div>`;
    h += rows.map((r) => {
      const isNew = newly.includes(r.c.id);
      return `<div class="case ${r.pass ? "pass" : "fail"}"><div class="meta">${r.c.id} · ${r.c.ind} · ${esc(r.c.trap)} ${r.c.req.acc ? '<span class="pill info">accredited</span>' : ""} ${r.c.req.glp ? '<span class="pill info">GLP</span>' : ""} ${r.c.req.gmp ? '<span class="pill info">GMP</span>' : ""} ${r.pass ? '<span class="pill good">right</span>' : '<span class="pill bad">problem</span>'} ${isNew ? '<span class="pill bad">newly broken</span>' : ""}</div>
        <div class="grid2" style="margin-top:6px"><div class="small"><div><b>Testing needs:</b> ${esc(r.c.needs)}</div><div><b>Sample material:</b> ${esc(r.c.material)} · <b>Samples:</b> ${esc(r.c.samples)} · <b>Recurring:</b> ${esc(r.c.recurring)}</div></div>
        <div class="small">${r.slots.map((x) => `<div>${x.hit ? `<span class="pill good">found</span> <span class="mono">${esc(x.hit)}</span> at ${x.siteOk ? `<span class="pill good">${esc(x.site)}</span>` : `<span class="pill bad">${esc(x.site || "no site")}</span> <span class="note">${esc(x.siteWhy)}; suitable: ${esc(x.ok.join(", ") || "none")}</span>`}` : `<span class="pill bad">missed</span> <span class="mono">${esc(x.slot.join(" or "))}</span> <span class="note">${esc(STD[x.slot[0]] || "")}</span>`}</div>`).join("")}
        ${r.extra.map((k) => `<div><span class="pill warn">extra</span> <span class="mono">${esc(k)}</span> <span class="note">${esc(STD[k] || "not in the catalogue")}</span></div>`).join("")}</div></div>
        <div class="note small" style="margin-top:4px">Why this case exists: ${esc(r.c.why)}</div></div>`;
    }).join("");
    document.getElementById("ml-out").innerHTML = h;
    document.getElementById("ml-fail").onchange = (e) => { onlyFail = e.target.checked; render(); };
  }
  function tabs() {
    document.getElementById("ml-tabs").innerHTML = NAMES.concat(["__own"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    document.querySelectorAll("#ml-tabs button").forEach((b) => (b.onclick = () => {
      current = b.dataset.n; const ta = document.getElementById("ml-ta");
      ta.value = JSON.stringify(current === "__own" ? (own || Object.fromEntries(CASES.map((c) => [c.id, { standards: [], sites: {} }]))) : RELEASES[current], null, 1);
      if (current === "__own" && !own) own = JSON.parse(ta.value); tabs(); render();
    }));
  }
  function sitesTable() {
    const codes = Object.keys(STD);
    document.getElementById("ml-sites").innerHTML = `<div class="tablewrap"><table><tr><th>Site (synthetic)</th><th>Days</th><th>GLP</th><th>GMP</th><th>Methods (bold = accredited)</th></tr>${SITES.map((s) => `<tr><td>${esc(s.id)}</td><td class="mono">${s.days}</td><td>${s.glp ? "yes" : ""}</td><td>${s.gmp ? "yes" : ""}</td><td class="small">${codes.filter((k) => k in s.offers).map((k) => (s.offers[k] ? `<b>${esc(k)}</b>` : esc(k))).join(" · ")}</td></tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    tabs(); sitesTable();
    const ta = document.getElementById("ml-ta"); ta.value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("ml-go").onclick = () => {
      const msg = document.getElementById("ml-msg");
      try { const v = JSON.parse(ta.value); msg.textContent = ""; if (current === "__own") own = v; else { RELEASES[current] = v; } render(); } catch (e) { msg.innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; }
    };
    document.getElementById("ml-dl").onclick = () => {
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ sites: SITES, cases: CASES.map((c) => ({ ...c, suitable_sites: c.slots.map((sl) => suitable(c, sl)) })) }, null, 2)], { type: "application/json" }));
      a.download = "measurlabs-request-matching-test-set.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    render();
  });
})();
