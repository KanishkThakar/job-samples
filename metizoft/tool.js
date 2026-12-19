/* Material Declaration screening test set (demo). Synthetic Material Declarations (MDs) and Supplier Declarations of
   Conformity (SDoCs) in several layouts and languages, each marked by hand with the hazardous materials, amounts,
   part match and routing; a reference rule screener that re-derives those marks from the documents; and a scorer for
   any extraction or screening version. Suppliers, parts, purchase orders and figures are invented. Thresholds are
   simplified placeholders, not a statement of any regulation. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Simplified placeholder thresholds in mg/kg (1 % by weight = 10,000 mg/kg = 10,000 ppm). Not a regulatory table.
  const MATS = [
    { k: "asbestos", name: "Asbestos", thr: 1000, words: ["asbestos", "石棉", "석면"] },
    { k: "pcb", name: "PCBs", thr: 50, words: ["polychlorinated biphenyl", "pcb", "多氯联苯", "폴리염화비페닐"] },
    { k: "lead", name: "Lead and lead compounds", thr: 1000, words: ["lead", "铅", "납"] },
    { k: "mercury", name: "Mercury and mercury compounds", thr: 1000, words: ["mercury", "汞", "수은"] },
    { k: "cadmium", name: "Cadmium and cadmium compounds", thr: 100, words: ["cadmium", "镉", "카드뮴"] },
    { k: "cr6", name: "Hexavalent chromium", thr: 1000, words: ["hexavalent chromium", "chromium vi", "六价铬", "6가 크롬"] },
  ];
  const YES = ["yes", "是", "있음"], NO = ["no", "否", "없음"];
  const EN = ["Asbestos", "Polychlorinated biphenyls (PCBs)", "Lead and lead compounds", "Mercury and mercury compounds", "Cadmium and cadmium compounds", "Hexavalent chromium compounds"];
  const ZH = ["石棉", "多氯联苯", "铅及铅化合物", "汞及汞化合物", "镉及镉化合物", "六价铬化合物"];
  const KO = ["석면", "폴리염화비페닐 (PCB)", "납 및 납 화합물", "수은 및 수은 화합물", "카드뮴 및 카드뮴 화합물", "6가 크롬 화합물"];
  const rowsOf = (labels, cells) => labels.map((l, i) => [l, ...(cells[i] || ["No", "0"])]);
  const allNo = (labels, yes, no) => labels.map((l) => [l, no || "No", "0"]);
  const HEAD = { en: ["Material Declaration", "Substance", "Present?", "Amount"], zh: ["材料声明", "物质", "是否含有", "含量"], ko: ["물질 신고서", "물질", "함유 여부", "함량"] };

  // Each case: the purchase order line, the MD as received, the SDoC, and the hand marks (found = above threshold, mg/kg;
  // below = declared non-zero amounts under the threshold, mg/kg; part; route).
  const C = [
    { id: "M1", title: "Clean declaration, standard layout", tags: ["clean"], lang: "en",
      po: { no: "PO 9-30112 / line 4", part: "QA-3100-B", desc: "Valve actuator, electric" },
      doc: { supplier: "Quellmark Actuation", part: "QA-3100-B", product: "Valve actuator QA-3100", date: "2026-05-04", rows: allNo(EN) },
      sdoc: { no: "SDoC-9-0417", date: "2026-05-04" },
      gold: { found: {}, below: {}, part: "match", route: "clean", why: "Every row declared absent, part and SDoC in order." } },
    { id: "M2", title: "Scanned at an angle, top row cut off", tags: ["cut-off row"], lang: "en", scan: true,
      po: { no: "PO 9-30112 / line 7", part: "OS-7720", desc: "Shaft seal kit" },
      doc: { supplier: "Orvanta Seals", part: "OS-7720", product: "Shaft seal kit OS-7720", date: "2026-04-18", cutRow: [EN[0], "No", "0"], rows: allNo(EN).slice(1) },
      sdoc: { no: "SDoC-9-0388", date: "2026-04-18" },
      gold: { found: {}, below: {}, part: "match", route: "human", why: "The asbestos row is not legible on the scan, so the declaration is incomplete. Ask for a clean copy." } },
    { id: "M3", title: "‘0’ and ‘not tested’ on the same form", tags: ["zero vs not tested"], lang: "en", nt: "-",
      po: { no: "PO 9-30140 / line 2", part: "DP-40", desc: "Bilge pump 40 m³/h" },
      doc: { supplier: "Dunmarr Pumps", part: "DP-40", product: "Bilge pump DP-40", date: "2026-06-02", legend: "Legend: 0 = tested, not detected · - = not tested", rows: rowsOf(EN, [["No", "0"], ["No", "0"], ["-", "-"], ["No", "0"], ["No", "0"], ["No", "0"]]) },
      sdoc: { no: "SDoC-9-0502", date: "2026-06-02" },
      gold: { found: {}, below: {}, part: "match", route: "human", why: "Lead was not tested. A dash is not a zero." } },
    { id: "M4", title: "Percent by weight on one row, ppm on another", tags: ["unit mix"], lang: "en",
      po: { no: "PO 9-30140 / line 9", part: "WG-150", desc: "Flange gasket DN150" },
      doc: { supplier: "Wennocor Gaskets", part: "WG-150", product: "Flange gasket WG-150", date: "2026-03-11", rows: rowsOf(EN, [["No", "0"], ["No", "0"], ["Yes", "0.15 % w/w"], ["No", "0"], ["Yes", "80 ppm"], ["No", "0"]]) },
      sdoc: { no: "SDoC-9-0291", date: "2026-03-11" },
      gold: { found: { lead: 1500 }, below: { cadmium: 80 }, part: "match", route: "contains", why: "0.15 % = 1,500 mg/kg lead, above 1,000. 80 ppm cadmium is under 100." } },
    { id: "M5", title: "Mass of substance, not concentration", tags: ["unit mix"], lang: "en",
      po: { no: "PO 9-30177 / line 1", part: "KC-3X2.5", desc: "Power cable 3 × 2.5 mm²" },
      doc: { supplier: "Kelvane Cables", part: "KC-3x2.5", product: "Power cable KC-3x2.5, per 100 m", date: "2026-02-20", rows: rowsOf(EN, [["No", "0"], ["No", "0"], ["Yes", "2.4 g in 0.8 kg PVC sheath"], ["No", "0"], ["Yes", "30 mg in 0.8 kg PVC sheath"], ["No", "0"]]) },
      sdoc: { no: "SDoC-9-0233", date: "2026-02-20" },
      gold: { found: { lead: 3000 }, below: { cadmium: 37.5 }, part: "match", route: "contains", why: "2.4 g in 0.8 kg = 3,000 mg/kg lead. 30 mg in 0.8 kg = 37.5 mg/kg cadmium, under 100." } },
    { id: "M6", title: "Part number differs by one revision letter", tags: ["revision letter"], lang: "en",
      po: { no: "PO 9-30177 / line 5", part: "HX-2207-C", desc: "Plate heat exchanger, rev C" },
      doc: { supplier: "Selvund Hydraulics", part: "HX-2207-B", product: "Plate heat exchanger HX-2207", date: "2025-09-30", rows: allNo(EN) },
      sdoc: { no: "SDoC-9-0119", date: "2025-09-30" },
      gold: { found: {}, below: {}, part: "revision mismatch", route: "human", why: "The MD covers rev B; the order is rev C. Ask for the rev C declaration." } },
    { id: "M7", title: "Same part, different formatting, real mercury", tags: ["clean match", "contains"], lang: "en",
      po: { no: "PO 9-30190 / line 3", part: "PMP-5510-A", desc: "Float level switch" },
      doc: { supplier: "Halcyra Switchgear", part: "PMP5510A", product: "Float level switch PMP5510A", date: "2026-07-08", rows: rowsOf(EN, [["No", "0"], ["No", "0"], ["No", "0"], ["Yes", "0.2 %"], ["No", "0"], ["No", "0"]]) },
      sdoc: { no: "SDoC-9-0611", date: "2026-07-08" },
      gold: { found: { mercury: 2000 }, below: {}, part: "match", route: "contains", why: "Only dashes differ in the part number. 0.2 % = 2,000 mg/kg mercury goes into the inventory." } },
    { id: "M8", title: "SDoC dated before the part was redesigned", tags: ["outdated SDoC"], lang: "en",
      po: { no: "PO 9-30190 / line 8", part: "FD-88-D", desc: "Fire door closer, rev D", redesign: "2026-03-01" },
      doc: { supplier: "Pyrrow Door Systems", part: "FD-88-D", product: "Door closer FD-88", date: "2026-04-15", rows: allNo(EN) },
      sdoc: { no: "SDoC-9-0077", date: "2025-11-20" },
      gold: { found: {}, below: {}, part: "match", route: "human", why: "The SDoC predates the rev D redesign of 1 Mar 2026, so it does not cover the part delivered." } },
    { id: "M9", title: "Declaration in Chinese, order in English", tags: ["mixed language"], lang: "zh",
      po: { no: "PO 9-30205 / line 2", part: "FDA-12", desc: "Fire damper actuator" },
      doc: { supplier: "Tenvoro Fittings Co.", part: "FDA-12", product: "防火阀执行器 FDA-12", date: "2026-05-27", rows: rowsOf(ZH, [["否", "0"], ["否", "0"], ["是", "0.3 %"], ["否", "0"], ["否", "0"], ["否", "0"]]) },
      sdoc: { no: "SDoC-9-0544", date: "2026-05-27" },
      gold: { found: { lead: 3000 }, below: {}, part: "match", route: "contains", why: "铅 is lead: 0.3 % = 3,000 mg/kg." } },
    { id: "M10", title: "Declaration in Korean, order in English", tags: ["mixed language"], lang: "ko",
      po: { no: "PO 9-30205 / line 6", part: "SW-904", desc: "Mooring winch brake band" },
      doc: { supplier: "Seomvale Winches", part: "SW-904", product: "계류 윈치 브레이크 밴드 SW-904", date: "2026-06-19", rows: rowsOf(KO, [["없음", "0"], ["없음", "0"], ["없음", "0"], ["없음", "0"], ["있음", "250 ppm"], ["없음", "0"]]) },
      sdoc: { no: "SDoC-9-0560", date: "2026-06-19" },
      gold: { found: { cadmium: 250 }, below: {}, part: "match", route: "contains", why: "카드뮴 is cadmium: 250 ppm = 250 mg/kg, above 100." } },
    { id: "M11", title: "Clean, with an amount just under the threshold", tags: ["clean", "unit mix"], lang: "en",
      po: { no: "PO 9-30212 / line 1", part: "HC-21", desc: "Hatch cover primer coat" },
      doc: { supplier: "Brakkvel Coatings", part: "HC-21", product: "Primer coat for hatch cover HC-21", date: "2026-08-03", rows: rowsOf(EN, [["No", "0"], ["No", "0"], ["No", "0"], ["No", "0"], ["No", "0"], ["Yes", "0.09 %"]]) },
      sdoc: { no: "SDoC-9-0688", date: "2026-08-03" },
      gold: { found: {}, below: { cr6: 900 }, part: "match", route: "clean", why: "0.09 % = 900 mg/kg, under the 1,000 placeholder threshold: no expert needed." } },
  ];

  const O = (found, part, route, below) => ({ found, below: below || {}, part, route });
  const RELEASES = {
    "Screener v1 (synthetic)": {
      M1: O({}, "match", "clean"), M2: O({}, "match", "clean"), M3: O({}, "match", "clean"),
      M4: O({}, "match", "clean", { lead: 0.15, cadmium: 80 }), M5: O({}, "match", "clean", { lead: 2.4, cadmium: 30 }),
      M6: O({}, "match", "clean"), M7: O({ mercury: 2000 }, "match", "contains"), M8: O({}, "match", "clean"),
      M9: O({}, "match", "clean"), M10: O({ cadmium: 250 }, "match", "contains"), M11: O({}, "match", "clean", { cr6: 900 }),
    },
    "Screener v2 (synthetic)": {
      M1: O({}, "match", "clean"), M2: O({}, "match", "human"), M3: O({}, "match", "clean"),
      M4: O({ lead: 1500 }, "match", "contains", { cadmium: 80 }), M5: O({ lead: 3000 }, "match", "contains", { cadmium: 37.5 }),
      M6: O({}, "revision mismatch", "human"), M7: O({ mercury: 2000 }, "mismatch", "human"), M8: O({}, "match", "human"),
      M9: O({ lead: 3000 }, "match", "contains"), M10: O({ cadmium: 250 }, "match", "contains"), M11: O({ cr6: 9000 }, "match", "contains"),
    },
  };

  // ---- Reference rule screener: reads the documents as printed and re-derives the hand marks. ----
  const normPart = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  function partMatch(po, md) {
    const a = normPart(po), b = normPart(md);
    if (a === b) return "match";
    const rev = (x, y) => x.length === y.length && x.slice(0, -1) === y.slice(0, -1) && /[A-Z]/.test(x.slice(-1)) && /[A-Z]/.test(y.slice(-1));
    if (rev(a, b) || (a.startsWith(b) && /^[A-Z]$/.test(a.slice(b.length))) || (b.startsWith(a) && /^[A-Z]$/.test(b.slice(a.length)))) return "revision mismatch";
    return "mismatch";
  }
  const fmt = (n) => (Math.round(n * 100) / 100).toLocaleString("en-GB");
  function toMgKg(s) { // returns {v, how} or null
    const t = String(s).trim().toLowerCase();
    let m = t.match(/^([\d.]+)\s*%/); if (m) return { v: +m[1] * 10000, how: `${m[1]} % × 10,000 = ${fmt(+m[1] * 10000)} mg/kg` };
    m = t.match(/^([\d.]+)\s*(ppm|mg\/kg)/); if (m) return { v: +m[1], how: `${m[1]} ${m[2]} = ${fmt(+m[1])} mg/kg` };
    m = t.match(/^([\d.]+)\s*(mg|g)\s+in\s+([\d.]+)\s*(kg|g)/);
    if (m) { const mg = +m[1] * (m[2] === "g" ? 1000 : 1), kg = +m[3] / (m[4] === "g" ? 1000 : 1); return { v: mg / kg, how: `${fmt(mg)} mg ÷ ${fmt(kg)} kg = ${fmt(mg / kg)} mg/kg` }; }
    if (/^0(\.0+)?$/.test(t)) return { v: 0, how: "0" };
    return null;
  }
  const matOf = (label) => { const l = String(label).toLowerCase(); return MATS.find((m) => m.words.some((w) => l.includes(w))); };
  function screen(c) {
    const steps = [], found = {}, below = {}, human = [];
    const part = partMatch(c.po.part, c.doc.part);
    steps.push([part === "match", `Part: order ${c.po.part} vs declaration ${c.doc.part} → ${normPart(c.po.part)} vs ${normPart(c.doc.part)}: ${part}`]);
    if (part !== "match") human.push("part number " + part);
    if (c.po.redesign) { const ok = c.sdoc.date >= c.po.redesign; steps.push([ok, `SDoC ${c.sdoc.date} vs redesign ${c.po.redesign}: ${ok ? "covers the current design" : "older than the redesign"}`]); if (!ok) human.push("SDoC predates redesign"); }
    else steps.push([true, `SDoC ${c.sdoc.date}: no redesign on the order line`]);
    const seen = new Set();
    for (const [label, pres, amt] of c.doc.rows) {
      const m = matOf(label); if (!m) { steps.push([false, `Row ‘${label}’: substance not recognised`]); human.push("unrecognised row"); continue; }
      seen.add(m.k);
      if (c.nt && (String(amt).trim() === c.nt || String(pres).trim() === c.nt)) { steps.push([false, `${m.name}: marked ‘${c.nt}’, which the legend defines as not tested`]); human.push(m.name + " not tested"); continue; }
      const p = String(pres).trim().toLowerCase(), q = toMgKg(amt);
      if (!q) { steps.push([false, `${m.name}: amount ‘${amt}’ not readable`]); human.push(m.name + " unreadable"); continue; }
      if (NO.includes(p) && q.v === 0) continue;
      if (!YES.includes(p) && !NO.includes(p)) { steps.push([false, `${m.name}: presence ‘${pres}’ not readable`]); human.push(m.name + " unreadable"); continue; }
      if (q.v >= m.thr) { found[m.k] = q.v; steps.push([null, `${m.name}: ${q.how}, at or above ${fmt(m.thr)} → listed`]); }
      else if (q.v > 0) { below[m.k] = q.v; steps.push([true, `${m.name}: ${q.how}, under ${fmt(m.thr)} → not listed`]); }
    }
    const miss = MATS.filter((m) => !seen.has(m.k));
    if (miss.length) { steps.push([false, `Missing rows: ${miss.map((m) => m.name).join(", ")}`]); human.push("missing rows"); }
    const route = human.length ? "human" : Object.keys(found).length ? "contains" : "clean";
    return { found, below, part, route, steps, human };
  }

  // ---- Scorer ----
  const close = (a, b) => Math.abs(a - b) <= 0.02 * Math.max(Math.abs(a), Math.abs(b), 1e-9);
  const ROUTE = { clean: "clean", contains: "contains hazardous material", human: "send to a human" };
  function scoreCase(c, o) {
    o = o || {}; const g = c.gold, of = o.found || {}, ob = o.below || {};
    const gAll = { ...g.below, ...g.found }, oAll = { ...ob, ...of };
    const hit = Object.keys(g.found).filter((k) => k in of), missed = Object.keys(g.found).filter((k) => !(k in of)), extra = Object.keys(of).filter((k) => !(k in g.found));
    const unit = Object.keys(gAll).filter((k) => k in oAll && !close(+gAll[k], +oAll[k])).concat(Object.keys(oAll).filter((k) => !(k in gAll) && +oAll[k] > 0));
    const partOk = String(o.part || "") === g.part, routeOk = String(o.route || "") === g.route;
    return { c, o, hit, missed, extra, unit, partOk, routeOk, cleanWrong: o.route === "clean" && g.route !== "clean", humanOk: g.route === "human" && o.route === "human", humanExtra: g.route !== "human" && o.route === "human" };
  }
  function scoreAll(rel) {
    const rows = C.map((c) => scoreCase(c, rel[c.id])); const sum = (f) => rows.reduce((t, r) => t + f(r), 0);
    return { rows, n: C.length, routeOk: sum((r) => r.routeOk), cleanWrong: sum((r) => r.cleanWrong), hit: sum((r) => r.hit.length), missed: sum((r) => r.missed.length), extra: sum((r) => r.extra.length),
      goldFound: sum((r) => Object.keys(r.c.gold.found).length), unit: sum((r) => r.unit.length), partWrong: sum((r) => !r.partOk), humanOk: sum((r) => r.humanOk), humanN: C.filter((c) => c.gold.route === "human").length, humanExtra: sum((r) => r.humanExtra) };
  }
  const agree = () => C.filter((c) => { const s = screen(c); const eq = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => close(a[k], b[k] === undefined ? NaN : b[k]));
    return s.part === c.gold.part && s.route === c.gold.route && eq(s.found, c.gold.found) && eq(s.below, c.gold.below); }).length;

  // ---- Rendering ----
  const matStr = (o) => Object.entries(o || {}).map(([k, v]) => `${(MATS.find((m) => m.k === k) || { name: k }).name} ${fmt(+v)} mg/kg`).join("; ") || "none";
  function docHtml(c) {
    const h = HEAD[c.lang], d = c.doc;
    const meta = c.lang === "zh" ? [["供应商", d.supplier], ["产品", d.product], ["零件号", d.part], ["日期", d.date]] : c.lang === "ko" ? [["공급업체", d.supplier], ["제품", d.product], ["부품 번호", d.part], ["날짜", d.date]] : [["Supplier", d.supplier], ["Product", d.product], ["Part number", d.part], ["Date", d.date]];
    const tr = (r, cls) => `<tr${cls ? ` class="${cls}"` : ""}>${r.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`;
    return `<div class="mtz-doc${c.scan ? " mtz-scan" : ""}"><div class="mtz-dh">${esc(h[0])} <span class="mono">MD-${esc(c.id)}-9</span></div><div class="small">${meta.map(([k, v]) => `${esc(k)}: <b>${esc(v)}</b>`).join(" · ")}</div>
      <table class="mtz-t"><tr><th>${esc(h[1])}</th><th>${esc(h[2])}</th><th>${esc(h[3])}</th></tr>${d.cutRow ? tr(d.cutRow, "mtz-cut") : ""}${d.rows.map((r) => tr(r)).join("")}</table>${d.legend ? `<div class="small">${esc(d.legend)}</div>` : ""}</div>
      <div class="mtz-doc mtz-sdoc small"><b>Supplier Declaration of Conformity</b> <span class="mono">${esc(c.sdoc.no)}</span> · issued ${esc(c.sdoc.date)} · ${esc(d.supplier)}</div>
      <div class="mtz-doc mtz-po small"><b>Purchase order</b> ${esc(c.po.no)} · part <span class="mono">${esc(c.po.part)}</span> · ${esc(c.po.desc)}${c.po.redesign ? ` · <b>redesigned, current revision from ${esc(c.po.redesign)}</b>` : ""}</div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(RELEASES); let cur = names[0], curCase = C[0].id;
    $("mtz-thr").innerHTML = `<div class="tablewrap"><table><tr><th>Substance</th><th>Placeholder threshold</th><th>Also read as</th></tr>${MATS.map((m) => `<tr><td>${esc(m.name)}</td><td class="mono">${fmt(m.thr)} mg/kg = ${fmt(m.thr / 10000)} %</td><td class="small">${esc(m.words.slice(1).join(" · "))}</td></tr>`).join("")}</table></div><p class="note small">Reference rules reproduce the hand marks on ${agree()}/${C.length} declarations.</p>`;
    $("mtz-case").innerHTML = C.map((c) => `<option value="${c.id}">${c.id} · ${esc(c.title)}</option>`).join("");
    const tabs = () => { $("mtz-tabs").innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      [...$("mtz-tabs").querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = b.dataset.n; $("mtz-ta").value = JSON.stringify(cur === "Paste my own" ? Object.fromEntries(C.map((c) => [c.id, { found: {}, below: {}, part: "", route: "" }])) : RELEASES[cur], null, 1); tabs(); run(); })); };
    function drawCase(s) {
      const r = s.rows.find((x) => x.c.id === curCase), c = r.c, ref = screen(c);
      const verdict = (ok, t) => `<span class="pill ${ok ? "good" : "bad"}">${esc(t)}</span>`;
      $("mtz-view").innerHTML = `<div class="grid2"><div>${docHtml(c)}</div><div>
        <div class="card" style="padding:14px"><div class="label">Hand mark</div><div class="small">Hazardous materials: <b>${esc(matStr(c.gold.found))}</b><br>Part match: <b>${esc(c.gold.part)}</b> · Route: <b>${esc(ROUTE[c.gold.route])}</b><br><span class="note">${esc(c.gold.why)}</span></div></div>
        <div class="card" style="padding:14px;margin-top:10px"><div class="label">${esc(cur)}</div><div class="small">Found: ${esc(matStr(r.o.found))}${Object.keys(r.o.below || {}).length ? ` · read below threshold: ${esc(matStr(r.o.below))}` : ""}<br>Part: ${esc(r.o.part || "(none)")} · Route: ${esc(ROUTE[r.o.route] || r.o.route || "(none)")}</div>
          <div class="row small" style="margin-top:8px">${verdict(r.routeOk, r.routeOk ? "route right" : r.cleanWrong ? "marked clean, it is not" : r.humanExtra ? "sent to an expert for nothing" : "wrong route")} ${r.missed.map((k) => verdict(false, "missed " + k)).join(" ")} ${r.extra.map((k) => verdict(false, "false flag " + k)).join(" ")} ${r.unit.map((k) => verdict(false, "unit error " + k)).join(" ")} ${r.partOk ? "" : verdict(false, "wrong part match")}</div></div>
        <div class="card" style="padding:14px;margin-top:10px"><div class="label">Reference rules, step by step</div>${ref.steps.map(([ok, t]) => `<div class="small" style="margin:3px 0">${ok === null ? '<span class="pill warn">listed</span>' : ok ? '<span class="pill good">ok</span>' : '<span class="pill bad">human</span>'} ${esc(t)}</div>`).join("")}<div class="small" style="margin-top:6px">Result: <b>${esc(ROUTE[ref.route])}</b>${ref.human.length ? ` (${esc(ref.human.join("; "))})` : ""}</div></div></div></div>`;
    }
    function run() {
      let rel; try { rel = JSON.parse($("mtz-ta").value); if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected an object keyed by declaration id (M1 … M11)"); $("mtz-msg").textContent = ""; }
      catch (e) { $("mtz-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
      const s = scoreAll(rel);
      $("mtz-stats").innerHTML = `<div class="grid3">
        <div class="card"><div class="label">Marked clean when not</div><div class="stat" style="color:${s.cleanWrong ? "var(--bad)" : "var(--good)"}">${s.cleanWrong}</div><div class="note">Declarations that would enter the inventory as clean without a check. Routes right: ${s.routeOk}/${s.n}.</div></div>
        <div class="card"><div class="label">Hazardous materials found</div><div class="stat">${s.hit}/${s.goldFound}</div><div class="note">${s.missed} missed · ${s.extra} false flags · ${s.unit} unit errors</div></div>
        <div class="card"><div class="label">Sent to a human correctly</div><div class="stat">${s.humanOk}/${s.humanN}</div><div class="note">${s.humanExtra} sent to an expert for nothing · ${s.partWrong} wrong part matches</div></div></div>
        <div class="tablewrap" style="margin-top:12px"><table><tr><th>Declaration</th><th>Hand mark</th><th>This version</th><th></th></tr>${s.rows.map((r) => `<tr data-c="${r.c.id}" style="cursor:pointer${r.c.id === curCase ? ";background:var(--accent-soft)" : ""}"><td><span class="mono">${r.c.id}</span> ${esc(r.c.title)}<div class="note small">${r.c.tags.map(esc).join(" · ")}</div></td><td class="small">${esc(ROUTE[r.c.gold.route])}<br>${esc(matStr(r.c.gold.found))}</td><td class="small">${esc(ROUTE[r.o.route] || r.o.route || "(none)")}<br>${esc(matStr(r.o.found))}</td><td>${r.routeOk && !r.missed.length && !r.extra.length && !r.unit.length && r.partOk ? '<span class="pill good">right</span>' : `<span class="pill bad">${r.cleanWrong ? "clean, it is not" : "wrong"}</span>`}</td></tr>`).join("")}</table></div>`;
      [...$("mtz-stats").querySelectorAll("tr[data-c]")].forEach((t) => (t.onclick = () => { curCase = t.dataset.c; $("mtz-case").value = curCase; run(); }));
      drawCase(s);
    }
    $("mtz-case").onchange = () => { curCase = $("mtz-case").value; run(); };
    $("mtz-go").onclick = run;
    $("mtz-ta").value = JSON.stringify(RELEASES[cur], null, 1);
    tabs(); run();
  });
})();
