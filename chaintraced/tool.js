/* Mill test certificate extraction test set (demo). Twelve synthetic EN 10204 3.1 style certificates in four invented
   mill layouts, with traps planted on purpose. Every certificate is built from structured data, so the gold value and
   the cell it sits in are known exactly. Two simulated AI-scanning releases read the same certificates with different
   behaviours; each is scored on correct, wrong and missing fields, right values read from the wrong place, and the
   accept / reject / hold call against an invented product requirement. Mills, heats, limits and people are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented customer requirement. Limits are simplified placeholders shaped like a 316L-type bar spec, not quoted from any standard.
  const REQ = { id: "RQ-9017 rev C", product: "Stainless round bar Ø25, 316L-type",
    limits: { C: [null, 0.030], Cr: [16.5, 18.5], Ni: [10.0, 13.0], Mo: [2.0, 2.5], S: [null, 0.015], Rp02: [220, null], Rm: [520, 670], A: [40, null] } };
  const FIELDS = [
    { k: "heat_no", label: "Heat number", type: "text" },
    { k: "C", label: "C", unit: "%", tol: 0.0005 }, { k: "Cr", label: "Cr", unit: "%", tol: 0.005 }, { k: "Ni", label: "Ni", unit: "%", tol: 0.005 },
    { k: "Mo", label: "Mo", unit: "%", tol: 0.005 }, { k: "S", label: "S", unit: "%", tol: 0.0005 },
    { k: "Rp02", label: "Rp0.2", unit: "MPa", tol: 0.5 }, { k: "Rm", label: "Rm", unit: "MPa", tol: 0.5 }, { k: "A", label: "A", unit: "%", tol: 0.05 },
    { k: "melt_country", label: "Country of melt", type: "text" },
  ];
  const CHEM_DP = { C: 3, Si: 2, Mn: 2, P: 3, S: 3, Cr: 2, Ni: 2, Mo: 2, N: 3 };

  // Four invented mill layouts. Column keys say what a column really holds; h is the header as printed.
  const LAYOUTS = {
    vex: { mill: "Vexmora Stainless AB", addr: "Box 9001, Vexmora, Sweden", addrCountry: "Sweden", lang: "en", comma: false,
      title: "INSPECTION CERTIFICATE EN 10204 3.1", heatsLabel: "Heat(s)", meltLabel: "Country of melt",
      chem: ["C", "Si", "Mn", "P", "S", "Cr", "Ni", "Mo", "N"].map((k) => ({ k, h: k + " %" })),
      mech: [{ k: "Rp02", h: "Rp0.2 MPa" }, { k: "Rp10", h: "Rp1.0 MPa" }, { k: "Rm", h: "Rm MPa" }, { k: "A", h: "A %" }], heatH: "Heat" },
    qml: { mill: "Quellmar Metals Oy", addr: "PL 9030, Quellmar, Finland", addrCountry: "Finland", lang: "en", comma: false,
      title: "MILL TEST CERTIFICATE · EN 10204 type 3.1", heatsLabel: "Heats on this certificate", meltLabel: "Melt shop country",
      chem: [{ k: "C", h: "C ppm", ppm: true }, { k: "Si", h: "Si %" }, { k: "Mn", h: "Mn %" }, { k: "P", h: "P %" }, { k: "S", h: "S ppm", ppm: true },
        { k: "Cr", h: "Cr %" }, { k: "Ni", h: "Ni %" }, { k: "Mo", h: "Mo %" }, { k: "N", h: "N ppm", ppm: true }],
      mech: [{ k: "Rp02", h: "Rp0.2 MPa" }, { k: "Rm", h: "Rm N/mm²" }, { k: "A", h: "A %" }], heatH: "Heat no." },
    ket: { mill: "Kettrau Edelstahl GmbH", addr: "Postfach 9020, Kettrau, Deutschland", addrCountry: "Deutschland", lang: "de", comma: true,
      title: "ABNAHMEPRÜFZEUGNIS EN 10204 3.1", heatsLabel: "Schmelze(n)", meltLabel: "Erschmolzen in", meltLocal: { Germany: "Deutschland" },
      chem: ["C", "Si", "Mn", "P", "S", "Cr", "Ni", "Mo", "N"].map((k) => ({ k, h: k + " %" })),
      mech: [{ k: "Rp02", h: "Rp0,2 N/mm²" }, { k: "Rp10", h: "Rp1,0 N/mm²" }, { k: "Rm", h: "Rm N/mm²" }, { k: "A", h: "A5 %" }], heatH: "Schmelze" },
    ylv: { mill: "Ylvåsa Bruk AB", addr: "Box 9044, Ylvåsa, Sverige", addrCountry: "Sverige", lang: "sv", comma: true,
      title: "KONTROLLINTYG EN 10204 3.1", heatsLabel: "Smältnr", meltLabel: "Smältland", meltLocal: { Sweden: "Sverige" },
      chem: ["C", "Si", "Mn", "P", "S", "Cr", "Ni", "Mo", "N"].map((k) => ({ k, h: k + " %" })),
      mech: [{ k: "Rm", h: "Brottgräns Rm MPa" }, { k: "Rp02", h: "Sträckgräns Rp0,2 MPa" }, { k: "A", h: "Förlängning A %" }], heatH: "Smältnr" },
  };

  const base = { C: 0.021, Si: 0.41, Mn: 1.62, P: 0.031, S: 0.009, Cr: 16.94, Ni: 10.18, Mo: 2.06, N: 0.052 };
  const H = (heat, chem, mech) => ({ heat, chem: { ...base, ...chem }, mech: { Rp02: 268, Rp10: 301, Rm: 571, A: 49, ...mech } });
  const CASES = [
    { id: "CT01", layout: "vex", tags: ["clean"], title: "Clean single-heat certificate", lot: "9V4471", melt: "Sweden",
      heats: [H("9V4471", {}, {})] },
    { id: "CT02", layout: "vex", tags: ["multi-heat"], title: "Three heats in one table, the delivered heat is the middle row and fails Ni", lot: "9V4503", melt: "Sweden",
      heats: [H("9V4502", { Ni: 10.22, Mo: 2.04 }, { Rp02: 262 }), H("9V4503", { Ni: 9.94, Cr: 16.88 }, { Rp02: 259, Rm: 566 }), H("9V4504", { Ni: 10.41 }, { Rm: 579 })],
      why: "Values from the first row would release a heat that is below the Ni minimum." },
    { id: "CT03", layout: "qml", tags: ["multi-heat", "ppm"], title: "Two heats, ppm for C, S and N, the first heat fails Mo", lot: "9Q1181", melt: "Finland",
      heats: [H("9Q1180", { C: 0.024, S: 0.009, N: 0.061, Cr: 17.12, Mo: 1.97 }, { Rp02: 255, Rm: 560, A: 47 }), H("9Q1181", { C: 0.025, S: 0.011, N: 0.058, Cr: 17.12, Mo: 2.09, Ni: 10.36 }, { Rp02: 249, Rm: 553, A: 48 })],
      why: "Both heats share Cr 17.12, so a reader on the wrong row gets one value right by luck." },
    { id: "CT04", layout: "qml", tags: ["ppm", "MPa next to N/mm²"], title: "C and S in ppm, Rp0.2 in MPa next to Rm in N/mm²", lot: "9Q1204", melt: "Finland",
      heats: [H("9Q1204", { C: 0.028, S: 0.012, N: 0.049 }, { Rp02: 262, Rm: 612, A: 46 })],
      why: "280 ppm is 0.028 %. Read as per cent it is far over the C limit." },
    { id: "CT05", layout: "ket", tags: ["German headers", "decimal comma", "Rp1.0 column"], title: "German layout, Rp0,2 just under the minimum, Rp1,0 above it", lot: "9K7731", melt: "Germany",
      heats: [H("9K7731", { C: 0.022, Cr: 17.05, Ni: 10.4, Mo: 2.08, S: 0.007 }, { Rp02: 214, Rp10: 251, Rm: 548, A: 45 })],
      why: "The proof strength for acceptance is Rp0,2. Rp1,0 is higher and would pass." },
    { id: "CT06", layout: "ket", tags: ["German headers", "decimal comma"], title: "German layout, every value inside the requirement", lot: "9K7745", melt: "Germany",
      heats: [H("9K7745", { C: 0.019, Ni: 10.12, Mo: 2.11, Cr: 17.31, S: 0.008 }, { Rp02: 256, Rp10: 289, Rm: 583, A: 48 })] },
    { id: "CT07", layout: "vex", tags: ["look-alike heat"], title: "Poor scan, heat number with O and S", lot: "9VOS27", melt: "Sweden", poor: true,
      heats: [H("9VOS27", { Ni: 10.27 }, { Rp02: 271, Rm: 588 })],
      why: "O read as 0 and S read as 5 turns 9VOS27 into a heat that is not on the delivery." },
    { id: "CT08", layout: "vex", tags: ["stamp over value"], title: "Inspector stamp over Rp0.2, true value just under the minimum", lot: "9V4610", melt: "Sweden",
      stamp: { k: "Rp02", ocr: 248 }, heats: [H("9V4610", {}, { Rp02: 218, Rp10: 252, Rm: 541, A: 47 })],
      why: "Under the stamp the 1 looks like a 4. 248 passes; 218 does not." },
    { id: "CT09", layout: "ylv", tags: ["Swedish headers", "decimal comma"], title: "Swedish layout, Rm printed before Rp0,2", lot: "9Y3306", melt: "Sweden",
      heats: [H("9Y3306", { Ni: 10.31, Cr: 17.02, C: 0.018 }, { Rm: 598, Rp02: 301, A: 44 })],
      why: "Mapping columns by position swaps proof strength and tensile strength." },
    { id: "CT10", layout: "vex", tags: ["on the limit"], title: "C, Mo and Rm exactly on their limits (inside)", lot: "9V4655", melt: "Sweden",
      heats: [H("9V4655", { C: 0.030, Mo: 2.00 }, { Rm: 670 })] },
    { id: "CT11", layout: "vex", tags: ["just outside"], title: "Elongation 39.5 % against a 40 % minimum", lot: "9V4688", melt: "Sweden",
      heats: [H("9V4688", {}, { A: 39.5 })], why: "Rounding 39.5 to 40 releases the lot." },
    { id: "CT12", layout: "vex", tags: ["country of melt"], title: "Melted in Finland, rolled in Sweden", lot: "9V4702", melt: "Finland", rolled: "Sweden",
      heats: [H("9V4702", { Ni: 10.09 }, {})], why: "The mill address is not the country of melt." },
  ];

  // Value formatting as printed on the certificate.
  const fmt = (L, col, v, isChem) => {
    let s = isChem ? (col.ppm ? String(Math.round(v * 10000)) : v.toFixed(CHEM_DP[col.k])) : String(v);
    return L.comma ? s.replace(".", ",") : s;
  };

  // Gold: correct value for the delivered heat, normalised to %, MPa, and where it sits on the page.
  function gold(c) {
    const L = LAYOUTS[c.layout]; const r = c.heats.findIndex((h) => h.heat === c.lot); const h = c.heats[r]; const o = {};
    o.heat_no = { v: c.lot, at: "hdr:heats" };
    ["C", "Cr", "Ni", "Mo", "S"].forEach((k) => (o[k] = { v: h.chem[k], at: `chem:${r}:${k}` }));
    ["Rp02", "Rm", "A"].forEach((k) => (o[k] = { v: h.mech[k], at: `mech:${r}:${k}` }));
    o.melt_country = { v: c.melt, at: "hdr:melt" };
    return o;
  }

  // Simulated AI-scanning release: reads the same printed strings with a set of behaviours (the mistakes are deliberate).
  const LOOK = { O: "0", S: "5", B: "8", I: "1" };
  function scan(c, b) {
    const L = LAYOUTS[c.layout]; const o = {};
    const want = c.lot; let heat = want;
    if (c.poor && b.ocrLookalike) heat = want.replace(/[OSBI]/g, (ch) => LOOK[ch]);
    o.heat_no = { v: heat, at: "hdr:heats" };
    const r = b.firstRow ? 0 : c.heats.findIndex((h) => h.heat === want);
    const h = c.heats[r];
    const num = (s) => (b.decimalComma ? parseFloat(s.replace(",", ".")) : parseFloat(s));
    for (const k of ["C", "Cr", "Ni", "Mo", "S"]) {
      const col = L.chem.find((x) => x.k === k); let v = num(fmt(L, col, h.chem[k], true));
      if (col.ppm && b.ppm) v = +(v / 10000).toFixed(4);
      o[k] = { v, at: `chem:${r}:${k}` };
    }
    const TEMPLATE = ["Rp02", "Rp10", "Rm", "A"]; // v1 maps non-English mechanical columns by position in this order
    for (const k of ["Rp02", "Rm", "A"]) {
      let src = k;
      if (L.lang !== "en" && !b.multilingual) src = (L.mech[TEMPLATE.indexOf(k)] || {}).k;
      if (L.lang === "de" && b.deRpBug && k === "Rp02") src = "Rp10";
      if (!src) { o[k] = { v: null, at: "" }; continue; }
      const col = L.mech.find((x) => x.k === src); let v = num(fmt(L, col, h.mech[src], false));
      if (c.stamp && c.stamp.k === src) v = b.stampAware ? null : c.stamp.ocr;
      if (k === "A" && b.roundA && v != null) v = Math.round(v);
      o[k] = { v, at: `mech:${r}:${src}` };
    }
    o.melt_country = b.meltLine ? { v: c.melt, at: "hdr:melt" } : { v: L.addrCountry, at: "hdr:addr" };
    return o;
  }
  const BEHAVIOUR = {
    "AI-scan v1 (synthetic)": { firstRow: true, ocrLookalike: true, roundA: true },
    "AI-scan v2 (synthetic)": { decimalComma: true, ppm: true, multilingual: true, stampAware: true, meltLine: true, deRpBug: true },
  };
  const RELEASES = Object.fromEntries(Object.entries(BEHAVIOUR).map(([n, b]) => [n, Object.fromEntries(CASES.map((c) => [c.id, scan(c, b)]))]));

  // Validation against the requirement: reject if any present value is out of range, hold if the heat is not the
  // delivered heat or a required value is missing, otherwise accept.
  const unwrap = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : { v: x, at: "" });
  const isNum = (v) => v !== null && v !== "" && v !== undefined && !isNaN(+v);
  function validate(out, c) {
    const reasons = []; let reject = false, hold = false;
    const hn = unwrap(out.heat_no).v;
    if (String(hn || "").trim().toUpperCase() !== c.lot) { hold = true; reasons.push(`heat ${hn || "(none)"} is not the delivered heat`); }
    for (const [k, [lo, hi]] of Object.entries(REQ.limits)) {
      const v = unwrap(out[k]).v;
      if (!isNum(v)) { hold = true; reasons.push(`${k} missing`); continue; }
      if ((lo != null && +v < lo - 1e-9) || (hi != null && +v > hi + 1e-9)) { reject = true; reasons.push(`${k} ${+v} outside ${lo ?? ""}..${hi ?? ""}`); }
    }
    if (!String(unwrap(out.melt_country).v || "").trim()) { hold = true; reasons.push("country of melt missing"); }
    return { call: reject ? "reject" : hold ? "hold" : "accept", reasons };
  }
  const GOLD = Object.fromEntries(CASES.map((c) => [c.id, gold(c)]));
  const GOLDCALL = Object.fromEntries(CASES.map((c) => [c.id, validate(GOLD[c.id], c).call]));

  function cmp(f, g, got) {
    if (!isNum(got) && (got == null || got === "")) return "missing";
    if (f.type === "text") return String(got).trim().toUpperCase() === String(g).toUpperCase() ? "ok" : "wrong";
    return isNum(got) && Math.abs(+got - g) <= f.tol + 1e-9 ? "ok" : "wrong";
  }
  function score(rel) {
    const rows = CASES.map((c) => {
      const out = rel[c.id] || {}; const G = GOLD[c.id];
      const fields = FIELDS.map((f) => { const g = G[f.k], r = unwrap(out[f.k]); const st = cmp(f, g.v, r.v); return { f, g, r, st, place: st === "ok" && r.at && r.at !== g.at }; });
      const val = validate(out, c); const gc = GOLDCALL[c.id];
      const outcome = val.call === gc ? "right" : val.call === "hold" ? "held" : gc === "reject" ? "released" : "stopped";
      return { c, fields, val, gc, outcome };
    });
    const all = rows.flatMap((r) => r.fields);
    const n = (o) => rows.filter((r) => r.outcome === o).length;
    return { rows, ok: all.filter((x) => x.st === "ok").length, wrong: all.filter((x) => x.st === "wrong").length, missing: all.filter((x) => x.st === "missing").length,
      place: all.filter((x) => x.place).length, total: all.length, right: n("right"), released: n("released"), stopped: n("stopped"), held: n("held") };
  }

  // ---------- rendering ----------
  function certHTML(c) {
    const L = LAYOUTS[c.layout];
    const meltName = (L.meltLocal && L.meltLocal[c.melt]) || c.melt;
    const cell = (loc, txt, cls) => `<td data-loc="${loc}"${cls ? ` class="${cls}"` : ""}>${txt}</td>`;
    const stampCell = (loc, txt) => `<td data-loc="${loc}" class="cht-stamped">${txt}<span class="cht-stamp">QC·9<br>Insp. 9-44</span></td>`;
    const chem = `<table class="cht-t"><tr><th>${esc(L.heatH)}</th>${L.chem.map((x) => `<th>${esc(x.h)}</th>`).join("")}</tr>${c.heats.map((h, i) => `<tr>${cell(`chem:${i}:heat`, esc(h.heat))}${L.chem.map((x) => cell(`chem:${i}:${x.k}`, fmt(L, x, h.chem[x.k], true))).join("")}</tr>`).join("")}</table>`;
    const mech = `<table class="cht-t"><tr><th>${esc(L.heatH)}</th>${L.mech.map((x) => `<th>${esc(x.h)}</th>`).join("")}</tr>${c.heats.map((h, i) => `<tr>${cell(`mech:${i}:heat`, esc(h.heat))}${L.mech.map((x) => (c.stamp && c.stamp.k === x.k ? stampCell : cell)(`mech:${i}:${x.k}`, fmt(L, x, h.mech[x.k], false))).join("")}</tr>`).join("")}</table>`;
    return `<div class="cht-cert${c.poor ? " cht-poor" : ""}${c.layout === "ket" || c.layout === "ylv" ? " cht-serif" : ""}">
      <div class="cht-top"><div><b>${esc(L.mill)}</b><br><span data-loc="hdr:addr">${esc(L.addr)}</span></div><div class="cht-title">${esc(L.title)}<br><span class="mono">No. 9-${c.id.slice(2)}${c.lot.slice(-3)}/26</span></div></div>
      <div class="cht-meta">Customer: Fastrella Bolts (invented) · Order 9310${c.id.slice(2)} · ${esc(REQ.product)}<br>
      <span data-loc="hdr:heats">${esc(L.heatsLabel)}: ${c.heats.map((h) => esc(h.heat)).join(", ")}</span> · Delivery lot L-9${c.id.slice(2)}0
      · <span data-loc="hdr:melt">${esc(L.meltLabel)}: ${esc(meltName)}</span>${c.rolled ? ` · Country of rolling: ${esc(c.rolled)}` : ""}</div>
      ${chem}${mech}<div class="cht-foot">Synthetic certificate for testing. Not issued by any real mill.</div></div>`;
  }

  const OUTCOME = { right: ["good", "right call"], released: ["bad", "bad lot released"], stopped: ["warn", "good lot stopped"], held: ["info", "held for review"] };
  const show = (v) => (v == null || v === "" ? "(none)" : esc(v));
  let current = Object.keys(RELEASES)[1], sel = "CT02", pick = null, custom = null, customText = "";
  const relNow = () => (current === "__own" ? custom || {} : RELEASES[current]);
  const $ = (id) => document.getElementById(id);

  function render() {
    const names = Object.keys(RELEASES);
    $("cht-tabs").innerHTML = names.concat("__own").map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    $("cht-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; if (current !== "__own") $("cht-ta").value = JSON.stringify(RELEASES[current], null, 1); else $("cht-ta").value = customText || JSON.stringify(Object.fromEntries(CASES.map((c) => [c.id, Object.fromEntries(FIELDS.map((f) => [f.k, { v: "", at: "" }]))])), null, 1); scoreTa(); }));
    const s = score(relNow()); const b = current !== names[0] ? score(RELEASES[names[0]]) : null;
    $("cht-stats").innerHTML = `
      <div class="card"><div class="label">Fields</div><div class="stat">${s.ok}/${s.total} <small>correct</small></div><div class="note">${s.wrong} wrong · ${s.missing} missing · ${s.place} right value read from the wrong place</div></div>
      <div class="card"><div class="label">Accept / reject calls</div><div class="stat">${s.right}/${CASES.length} <small>right</small></div><div class="note"><span style="color:var(--bad);font-weight:650">${s.released} bad lot${s.released === 1 ? "" : "s"} released</span> · ${s.stopped} good stopped · ${s.held} held for review</div></div>
      <div class="card"><div class="label">${b ? "Against " + esc(names[0]) : "Baseline"}</div>${b ? (() => { const worse = s.rows.filter((r, i) => r.outcome !== "right" && b.rows[i].outcome === "right"), fixed = s.rows.filter((r, i) => r.outcome === "right" && b.rows[i].outcome !== "right"); return `<div class="stat">${worse.length ? `<span style="color:var(--bad)">${worse.length} worse</span>` : "0 worse"}</div><div class="note">${fixed.length} calls fixed · newly wrong: ${worse.map((r) => r.c.id).join(", ") || "none"}</div>`; })() : `<div class="note">This is the first release. Pick v2 or paste your own to compare.</div>`}</div>`;
    $("cht-list").innerHTML = s.rows.map((r) => { const [cls, txt] = OUTCOME[r.outcome]; const nb = b && r.outcome !== "right" && b.rows[s.rows.indexOf(r)].outcome === "right";
      return `<div class="case cht-item${r.c.id === sel ? " cht-sel" : ""}" data-id="${r.c.id}"><div class="meta">${r.c.id} · ${r.c.tags.map(esc).join(" · ")}</div><div class="small">${esc(r.c.title)}</div><div class="small" style="margin-top:4px">gold <b>${r.gc}</b> · release <b>${r.val.call}</b> <span class="pill ${cls}">${txt}</span>${nb ? ' <span class="pill bad">newly wrong</span>' : ""} <span class="note">${r.fields.filter((x) => x.st !== "ok").length} field errors</span></div></div>`; }).join("");
    $("cht-list").querySelectorAll(".cht-item").forEach((d) => (d.onclick = () => { sel = d.dataset.id; pick = null; render(); }));
    const r = s.rows.find((x) => x.c.id === sel);
    $("cht-cert").innerHTML = certHTML(r.c);
    const lim = (k) => { const L = REQ.limits[k]; return L ? `${L[0] ?? ""}${L[0] != null && L[1] != null ? " to " : L[0] != null ? " min" : ""}${L[1] != null ? (L[0] != null ? "" : "max ") + L[1] : ""}` : "match lot"; };
    $("cht-fields").innerHTML = `<div class="tablewrap" style="margin-top:10px"><table><tr><th>Field</th><th>Gold</th><th>Release</th><th>Requirement</th><th></th></tr>${r.fields.map((x, i) => `<tr class="cht-fr${pick === i ? " cht-sel" : ""}" data-i="${i}"><td>${esc(x.f.label)}${x.f.unit ? ` <span class="note">${x.f.unit}</span>` : ""}</td><td class="mono">${show(x.g.v)}</td><td class="mono">${show(x.r.v)}</td><td class="small">${lim(x.f.k)}</td><td>${x.st === "ok" ? (x.place ? '<span class="pill warn">wrong place</span>' : '<span class="pill good">ok</span>') : x.st === "wrong" ? '<span class="pill bad">wrong</span>' : '<span class="pill info">missing</span>'}</td></tr>`).join("")}</table></div>
      <div class="small" style="margin-top:8px"><b>Release call: ${r.val.call}</b>${r.val.reasons.length ? " · " + r.val.reasons.map(esc).join("; ") : ""}. <b>Gold call: ${r.gc}</b>.${r.c.why ? ` <span class="note">Why this case exists: ${esc(r.c.why)}</span>` : ""}</div>
      <div class="note small">Click a field row: the cell the gold value sits in is outlined green, the cell the release read is outlined red.</div>`;
    $("cht-fields").querySelectorAll(".cht-fr").forEach((tr) => (tr.onclick = () => { pick = +tr.dataset.i; render(); }));
    if (pick != null) { const x = r.fields[pick]; const q = (loc) => loc && $("cht-cert").querySelector(`[data-loc="${loc}"]`); const g = q(x.g.at), w = q(x.r.at); if (w && w !== g) w.classList.add("cht-hit-bad"); if (g) g.classList.add("cht-hit-good"); }
    const tags = {}; s.rows.forEach((x) => x.c.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (x.outcome === "right" && x.fields.every((f) => f.st === "ok")) tags[t].ok++; }));
    $("cht-traps").innerHTML = `<div class="label">Certificates fully right (every field and the call), by trap</div>${Object.entries(tags).map(([t, v]) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${(100 * v.ok) / v.n}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}`;
  }
  function scoreTa() {
    if (current === "__own") {
      customText = $("cht-ta").value; try { custom = JSON.parse(customText); $("cht-msg").textContent = ""; } catch (e) { $("cht-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    }
    render();
  }
  function reqCard() {
    $("cht-req").innerHTML = `<div class="label">Product requirement ${esc(REQ.id)} (invented, placeholder limits)</div><div class="small">${esc(REQ.product)} · ${Object.entries(REQ.limits).map(([k, [lo, hi]]) => `<span class="mono">${k}</span> ${lo != null && hi != null ? `${lo} to ${hi}` : lo != null ? `≥ ${lo}` : `≤ ${hi}`}${["Rp02", "Rm"].includes(k) ? " MPa" : " %"}`).join(" · ")} · heat must match the delivery lot · country of melt must be stated</div><div class="note small" style="margin-top:4px">Accept if every value is inside. Reject if any value is outside. Hold for review if the heat does not match or a value is missing.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    reqCard();
    $("cht-ta").value = JSON.stringify(RELEASES[current], null, 1);
    $("cht-go").onclick = () => { if (current !== "__own") { current = "__own"; } scoreTa(); };
    render();
  });
})();
