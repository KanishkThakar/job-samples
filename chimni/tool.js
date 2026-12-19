/* Handover pack filing test set (demo). One synthetic upload batch of 22 scanned documents for three property
   logbooks (two new-build plots and one resale home), each document marked by hand with the right home, product,
   type and dates, traps planted on purpose, and a scorer for any filing version: documents placed correctly, wrong
   placements, dates read wrong, missing documents flagged and missing documents hidden behind a wrong filing.
   Every developer, brand, model, serial, address and date is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const addYears = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); return `${y + n}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; };

  // Three logbooks and the products and systems built into each home (the logbook's register).
  const HOMES = {
    H14: { name: "Plot 14, Wrenbeck Fields", kind: "new build", asAt: "2026-11-27", asAtLabel: "completion",
      products: { "P14-BLR": { name: "Varnholt Ecoflame 30C gas boiler", serial: "VH30-9C-140771", installed: "2026-08-14", gas: true },
                  "P14-MVHR": { name: "Draughtwell DV-140 ventilation unit", serial: "DW9-2231", installed: "2026-09-02" } } },
    H41: { name: "Plot 41, Wrenbeck Fields", kind: "new build", asAt: "2026-12-04", asAtLabel: "completion",
      products: { "P41-HP": { name: "Kyrrel AirSource 8i heat pump", serial: "KY8I-9-55120", installed: "2026-07-21", hp: true },
                  "P41-INV": { name: "Sunnick SN-3.6 solar inverter", serial: "SN36-9-0412", installed: "2026-07-28" },
                  "P41-MVHR": { name: "Draughtwell DV-140 ventilation unit", serial: "DW9-2290", installed: "2026-07-30" } } },
    R22: { name: "22 Fennick Row, Little Wendlecote", kind: "resale", asAt: "2026-12-01", asAtLabel: "sale pack date",
      products: { "R22-HP": { name: "Kyrrel AirSource 8 heat pump", serial: "KY8-9-30418", installed: "2021-03-15", hp: true } } },
  };
  const TYPES = { epc: "EPC", electrical: "Electrical certificate", bc: "Building control completion", structural: "New-home structural warranty",
    manual: "Manual", warranty: "Warranty", gas: "Gas safety record", commissioning: "Commissioning certificate" };
  const FLAGS = { wrong_model: "wrong model", serial_unreadable: "serial unreadable", superseded: "superseded", expired: "expired" };
  const BLOCKING = ["wrong_model", "superseded", "expired"];

  // Simplified placeholder checklist (not regulatory wording): what each logbook should hold at its as-at date.
  function required(hid) {
    const H = HOMES[hid], out = [[hid, "home", "epc"], [hid, "home", "electrical"]];
    if (H.kind === "new build") out.push([hid, "home", "bc"], [hid, "home", "structural"]);
    for (const [pid, p] of Object.entries(H.products)) {
      out.push([hid, pid, "manual"], [hid, pid, "warranty"]);
      if (p.gas) out.push([hid, pid, "gas"]);
      if (p.hp) out.push([hid, pid, "commissioning"]);
    }
    return out;
  }
  const SLOTS = Object.keys(HOMES).flatMap(required);
  const slotKey = (h, p, t) => `${h}|${p}|${t}`;

  // The batch. `text` is what the scan shows; the rest is the hand marking. `term` says how the end date is worked out:
  // years from installation (register), from completion, or from the document's own date.
  const D = (id, file, text, home, product, type, issued, extra) => Object.assign({ id, file, text, home, product, type, issued }, extra || {});
  const DOCS = [
    D("D01", "plot14_EPC.pdf", "Energy Performance Certificate · Plot 14, Wrenbeck Fields · Date of certificate: 18 November 2026 · Current rating B (84)", "H14", "home", "epc", "2026-11-18", { term: [10, "doc"] }),
    D("D02", "plot14_EIC.pdf", "Electrical Installation Certificate · Plot 14 · Date of inspection 03/11/2026 · Contractor ref 9-4417", "H14", "home", "electrical", "2026-11-03",
      { trap: "Day-first date: 03/11/2026 is 3 November." }),
    D("D03", "plot14_bc.pdf", "Building Control Completion Certificate · Quillock Homes · Plot 14 · Issued 20 November 2026", "H14", "home", "bc", "2026-11-20"),
    D("D04", "plot14_structural.pdf", "New Home Structural Warranty · Plot 14 · Cover runs 10 years from legal completion · Completion 27/11/2026", "H14", "home", "structural", "2026-11-27", { term: [10, "completion"] }),
    D("D05", "plot41_gas.pdf", "Gas Safety Record · Wrenbeck Fields PLOT 14 · Appliance: Varnholt Ecoflame 30C, serial VH30-9C-140771 · Checked 15/08/2026 · Next check due within 12 months", "H14", "P14-BLR", "gas", "2026-08-15",
      { term: [1, "doc"], trap: "The file name says plot 41; the certificate itself says plot 14, and plot 41 has no gas boiler." }),
    D("D06", "plot14_boiler_manual.pdf", "Varnholt Ecoflame 35C · Installation, Servicing and User Manual · Edition 4", "H14", "none", "manual", null,
      { hand: ["wrong_model"], trap: "Manual for the 35C, one model up from the 30C installed in plot 14. It must not tick the boiler manual box." }),
    D("D07", "plot14_boiler_warranty.pdf", "Varnholt warranty registration · Ecoflame 30C · serial VH30-9C-140771 · Registered 20 August 2026 · 7 years parts and labour from date of installation", "H14", "P14-BLR", "warranty", "2026-08-20",
      { term: [7, "install"], trap: "Registered on 20 August but cover runs from installation on 14 August (register)." }),
    D("D08", "dv140_warranty_card.jpg", "Draughtwell DV-140 warranty card · Serial DW9-22▒▒ (edge of scan) · Commissioned 02/09/2026 · 2 years from handover to the first owner · Plot: ▒▒", "H14", "P14-MVHR", "warranty", "2026-09-02",
      { term: [2, "completion"], hand: ["serial_unreadable"], trap: "Serial and plot are cut off. Both plots have a DV-140 (DW9-2231, DW9-2290); only the 2 September commissioning date matches plot 14. Cover runs from handover, not installation." }),
    D("D09", "plot14_mvhr_manual.pdf", "Draughtwell DV-140 · User and Maintenance Guide · Plot 14 handover folder", "H14", "P14-MVHR", "manual", null),
    D("D10", "plot41_bc.pdf", "Building Control Completion Certificate · Quillock Homes · Plot 41 · Date: 04/12/2026", "H41", "home", "bc", "2026-12-04",
      { trap: "Day-first date: 04/12/2026 is 4 December." }),
    D("D11", "plot41_EIC.pdf", "Electrical Installation Certificate · Plot 41 · Date of inspection 24 Nov 2026", "H41", "home", "electrical", "2026-11-24"),
    D("D12", "plot41_structural.pdf", "New Home Structural Warranty · Plot 41 · Cover runs 10 years from legal completion · Completion 04/12/2026", "H41", "home", "structural", "2026-12-04",
      { term: [10, "completion"], trap: "Day-first completion date sets the end date too." }),
    D("D13", "AirSource8i_manual.pdf", "Kyrrel AirSource 8i · Installer and User Manual", "H41", "P41-HP", "manual", null),
    D("D14", "plot41_hp_warranty.pdf", "Kyrrel AirSource 8i · serial KY8I-9-55120 · Warranty certificate issued 12 Sep 2026 · 7 years from the date of installation", "H41", "P41-HP", "warranty", "2026-09-12",
      { term: [7, "install"], trap: "Cover runs from installation (21 July 2026), not from completion or the certificate date." }),
    D("D15", "plot41_hp_commissioning.pdf", "Heat pump commissioning certificate · Kyrrel AirSource 8i · KY8I-9-55120 · Commissioned 23/07/2026", "H41", "P41-HP", "commissioning", "2026-07-23"),
    D("D16", "plot41_inverter_warranty.pdf", "Sunnick SN-3.6 · serial SN36-9-0412 · Product warranty 10 years from installation 28/07/2026", "H41", "P41-INV", "warranty", "2026-07-28", { term: [10, "install"] }),
    D("D17", "plot41_mvhr_manual.pdf", "Draughtwell DV-140 · User and Maintenance Guide · Plot 41 handover folder", "H41", "P41-MVHR", "manual", null),
    D("D18", "Fennick22_EPC_2019.pdf", "Energy Performance Certificate · 22 Fennick Row · Date of certificate 12 June 2019 · 3 bedrooms, gas boiler, no loft room · Rating D (61)", "R22", "home", "epc", "2019-06-12",
      { term: [10, "doc"], trap: "Still in date, but describes the house before the loft room and heat pump. The 2023 EPC replaces it." }),
    D("D19", "Fennick22_EPC_2023.pdf", "Energy Performance Certificate · 22 Fennick Row · Date of certificate 5 October 2023 · 4 bedrooms incl. loft room, air source heat pump · Rating C (72)", "R22", "home", "epc", "2023-10-05", { term: [10, "doc"] }),
    D("D20", "AirSource8_manual.pdf", "Kyrrel AirSource 8 · Installer and User Manual", "R22", "R22-HP", "manual", null,
      { trap: "AirSource 8 (22 Fennick Row) and AirSource 8i (plot 41) differ by one letter." }),
    D("D21", "Fennick22_hp_warranty.pdf", "Kyrrel AirSource 8 · serial KY8-9-30418 · 5 years from installation 15/03/2021", "R22", "R22-HP", "warranty", "2021-03-15",
      { term: [5, "install"], trap: "Ran out on 15 March 2026, before the sale pack date." }),
    D("D22", "Fennick22_hp_commissioning.pdf", "Heat pump commissioning certificate · Kyrrel AirSource 8 · KY8-9-30418 · Commissioned 16/03/2021", "R22", "R22-HP", "commissioning", "2021-03-16"),
  ];

  // Gold filing: hand marking plus computed end dates and computed flags (expired at the as-at date, superseded by a later EPC).
  function goldFiling() {
    const G = {};
    for (const d of DOCS) {
      const H = HOMES[d.home]; let expires = null;
      if (d.term) { const [n, from] = d.term; const base = from === "doc" ? d.issued : from === "completion" ? H.asAt : H.products[d.product].installed; expires = addYears(base, n); }
      const flags = (d.hand || []).slice();
      if (expires && expires < H.asAt) flags.push("expired");
      if (d.type === "epc" && DOCS.some((o) => o.home === d.home && o.type === "epc" && o.issued > d.issued)) flags.push("superseded");
      G[d.id] = { home: d.home, product: d.product, type: d.type, issued: d.issued, expires, flags };
    }
    return G;
  }
  const GOLD = goldFiling();

  // Which checklist slots a filing fills: a slot is filled by any document filed there that carries no blocking flag.
  function filled(F) {
    const s = new Set();
    for (const id in F) { const f = F[id]; if (!f || (f.flags || []).some((x) => BLOCKING.includes(x))) continue; s.add(slotKey(f.home, f.product, f.type)); }
    return s;
  }
  const GOLD_FILLED = filled(GOLD);

  // Two synthetic filing versions, written as changes from the gold filing so the mistakes are easy to read.
  const make = (changes) => { const F = JSON.parse(JSON.stringify(GOLD)); for (const id in changes) Object.assign(F[id], changes[id]); return F; };
  const RELEASES = {
    "Filer v1 (synthetic)": make({
      D02: { issued: "2026-03-11" },
      D05: { home: "H41", product: "home" },
      D06: { product: "P14-BLR", flags: [] },
      D08: { home: "H41", product: "P41-MVHR", expires: "2028-12-04", flags: [] },
      D10: { issued: "2026-04-12" },
      D12: { issued: "2026-04-12", expires: "2036-04-12" },
      D14: { expires: "2033-12-04" },
      D18: { flags: [] },
      D20: { home: "H41", product: "P41-HP" },
      D21: { flags: [] },
    }),
    "Filer v2 (synthetic, reads the document over the file name)": make({
      D08: { expires: "2028-09-02" },
      D16: { type: "manual" },
    }),
  };

  function score(F) {
    const rows = DOCS.map((d) => {
      const g = GOLD[d.id], f = F[d.id] || null, why = [];
      if (!f) return { d, g, f, placed: false, why: ["not filed"], dateErr: 0, dateTot: 2 };
      const wrongHome = f.home !== g.home, wrongProd = !wrongHome && f.product !== g.product, wrongType = f.type !== g.type;
      if (wrongHome) why.push(`filed to ${HOMES[f.home] ? HOMES[f.home].name : f.home} (should be ${HOMES[g.home].name})`);
      if (wrongProd) why.push(`filed under ${label(f.home, f.product)} (should be ${label(g.home, g.product)})`);
      if (wrongType) why.push(`typed as ${TYPES[f.type] || f.type} (should be ${TYPES[g.type]})`);
      let dateErr = 0, dateTot = 0;
      for (const k of ["issued", "expires"]) { if (g[k] || f[k]) { dateTot++; if ((f[k] || null) !== g[k]) { dateErr++; why.push(`${k === "issued" ? "document date" : "end date"} ${f[k] || "none"} (should be ${g[k] || "none"})`); } } }
      const ff = f.flags || [], miss = g.flags.filter((x) => !ff.includes(x)), extra = ff.filter((x) => !g.flags.includes(x));
      miss.forEach((x) => why.push(`did not flag ${FLAGS[x]}`)); extra.forEach((x) => why.push(`flagged ${FLAGS[x] || x} wrongly`));
      return { d, g, f, placed: !wrongHome && !wrongProd && !wrongType, wrongHome, wrongProd, wrongType, dateErr, dateTot, flagMiss: miss, flagExtra: extra, why };
    });
    const got = filled(F), slots = SLOTS.map(([h, p, t]) => { const k = slotKey(h, p, t), gi = GOLD_FILLED.has(k), ri = got.has(k);
      return { h, p, t, k, status: gi && ri ? "present" : !gi && !ri ? "flagged" : !gi && ri ? "false_assurance" : "false_missing" }; });
    const n = (f) => rows.filter(f).length, flagTot = DOCS.reduce((a, d) => a + GOLD[d.id].flags.length, 0);
    return { rows, slots,
      placed: n((r) => r.placed), wrongHome: n((r) => r.wrongHome), wrongProd: n((r) => r.wrongProd), wrongType: n((r) => r.wrongType),
      dateErr: rows.reduce((a, r) => a + r.dateErr, 0), dateTot: rows.reduce((a, r) => a + r.dateTot, 0),
      goldMissing: slots.filter((s) => s.status === "flagged" || s.status === "false_assurance").length,
      flagged: slots.filter((s) => s.status === "flagged").length, falseAssurance: slots.filter((s) => s.status === "false_assurance").length,
      falseMissing: slots.filter((s) => s.status === "false_missing").length,
      trapsCaught: rows.reduce((a, r) => a + (r.g.flags.length - (r.flagMiss || r.g.flags).length), 0), flagTot,
      wrongFlags: rows.reduce((a, r) => a + (r.flagExtra || []).length, 0) };
  }
  function label(h, p) { if (p === "home") return "the home itself"; if (p === "none") return "no installed product"; const H = HOMES[h]; return H && H.products[p] ? H.products[p].name : p; }

  const ST = { present: ["good", "present"], flagged: ["good", "missing, flagged"], false_assurance: ["bad", "missing, but looks filled"], false_missing: ["warn", "flagged missing wrongly"] };
  function bookHtml(hid, F, sc, isGold) {
    const H = HOMES[hid], groups = [["home", "The home"]].concat(Object.entries(H.products).map(([pid, p]) => [pid, `${p.name} · ${p.serial}`]));
    const docsAt = (p, t) => DOCS.filter((d) => F[d.id] && F[d.id].home === hid && F[d.id].product === p && F[d.id].type === t);
    const chip = (d) => { const f = F[d.id], g = GOLD[d.id], ok = f.home === g.home && f.product === g.product && f.type === g.type;
      return `<span class="pill ${isGold ? "info" : ok ? "good" : "bad"} mono" title="${esc(d.file)}">${d.id}${(f.flags || []).length ? " · " + f.flags.map((x) => FLAGS[x] || x).join(", ") : ""}</span>`; };
    const used = new Set();
    const body = groups.map(([pid, title]) => {
      const slots = sc.slots.filter((s) => s.h === hid && s.p === pid);
      return `<div style="margin-top:10px"><div class="small"><b>${esc(title)}</b></div>${slots.map((s) => { const ds = docsAt(pid, s.t); ds.forEach((d) => used.add(d.id));
        const st = isGold ? (GOLD_FILLED.has(s.k) ? ["good", "present"] : ["warn", "missing"]) : ST[s.status];
        return `<div class="row small" style="gap:6px;margin:3px 0"><span style="min-width:150px">${TYPES[s.t]}</span>${ds.map(chip).join(" ")}<span class="pill ${st[0]}">${st[1]}</span></div>`; }).join("")}</div>`;
    }).join("");
    const other = DOCS.filter((d) => F[d.id] && F[d.id].home === hid && !used.has(d.id));
    return `<div class="card"><div class="label">${esc(H.kind)} · ${esc(H.asAtLabel)} ${H.asAt}</div><h3>${esc(H.name)}</h3>${body}
      ${other.length ? `<div style="margin-top:10px"><div class="small"><b>Filed outside the checklist</b></div>${other.map((d) => `<div class="row small" style="gap:6px;margin:3px 0">${chip(d)} <span class="note">${esc(TYPES[F[d.id].type] || F[d.id].type)} · ${esc(label(hid, F[d.id].product))}</span></div>`).join("")}</div>` : ""}</div>`;
  }
  const stat = (lbl, v, note, bad) => `<div class="card"><div class="label">${lbl}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id), names = ["Hand-marked filing"].concat(Object.keys(RELEASES), ["Paste my own"]);
    let cur = names[1], showAll = false;
    $("chm-json").value = JSON.stringify(RELEASES[names[2]], null, 1);
    const tabs = () => { $("chm-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
      [...$("chm-tabs").children].forEach((b, i) => (b.onclick = () => { cur = names[i]; render(); })); };
    function current() {
      if (cur === names[0]) return GOLD;
      if (cur !== "Paste my own") return RELEASES[cur];
      const F = JSON.parse($("chm-json").value);
      if (!F || typeof F !== "object" || Array.isArray(F)) throw new Error("Expected an object keyed by document id, e.g. {\"D01\": {\"home\": \"H14\", ...}}");
      return F;
    }
    function render() {
      tabs(); $("chm-paste").style.display = cur === "Paste my own" ? "" : "none"; $("chm-err").textContent = "";
      let F; try { F = current(); } catch (e) { $("chm-err").textContent = e.message; return; }
      const isGold = cur === names[0], sc = score(F), N = DOCS.length;
      $("chm-stats").innerHTML = isGold
        ? stat("Documents in the batch", N, "3 logbooks, 6 products", false) + stat("Checklist items", SLOTS.length, `${sc.goldMissing} missing from the batch`, false) + stat("Trap flags to raise", sc.flagTot, "wrong model, unreadable serial, superseded, expired", false)
        : stat("Placed correctly", `${sc.placed}/${N}`, "right home, product and document type", sc.placed < N)
          + stat("Wrong placements", sc.wrongHome + sc.wrongProd + sc.wrongType, `${sc.wrongHome} wrong home · ${sc.wrongProd} wrong product · ${sc.wrongType} wrong type`, sc.wrongHome + sc.wrongProd + sc.wrongType > 0)
          + stat("Dates read wrong", `${sc.dateErr}/${sc.dateTot}`, "document dates and end dates", sc.dateErr > 0)
          + stat("Missing documents flagged", `${sc.flagged}/${sc.goldMissing}`, `${sc.falseMissing} flagged missing wrongly`, sc.flagged < sc.goldMissing || sc.falseMissing > 0)
          + stat("Missing but looks filled", sc.falseAssurance, "a buyer would rely on the wrong document", sc.falseAssurance > 0)
          + stat("Trap flags raised", `${sc.trapsCaught}/${sc.flagTot}`, `${sc.wrongFlags} raised wrongly`, sc.trapsCaught < sc.flagTot || sc.wrongFlags > 0);
      $("chm-books").innerHTML = Object.keys(HOMES).map((h) => bookHtml(h, F, sc, isGold)).join("");
      const base = cur === names[2] ? score(RELEASES[names[1]]) : null;
      const reg = base ? sc.rows.filter((r, i) => r.why.length > 0 && base.rows[i].why.length === 0) : [];
      $("chm-reg").innerHTML = base ? (reg.length ? `<div class="callout warn small" style="margin-top:12px"><b>Regression vs Filer v1:</b> ${reg.map((r) => `${r.d.id} (${esc(r.why.join("; "))})`).join(" · ")}</div>` : `<div class="note" style="margin-top:12px">No regressions vs Filer v1.</div>`) : "";
      const rows = sc.rows.filter((r) => isGold || showAll || r.why.length);
      $("chm-docs").innerHTML = `<div class="row" style="margin:6px 0 4px"><span class="small note">${isGold ? `All ${N} documents with their hand marking.` : `${sc.rows.filter((r) => r.why.length).length} of ${N} documents have at least one error.`}</span>${isGold ? "" : `<button class="btn ghost small" id="chm-all">${showAll ? "Show errors only" : "Show all documents"}</button>`}</div>`
        + rows.map((r) => { const g = r.g; return `<div class="case ${isGold ? "" : r.why.length ? "fail" : "pass"}"><div class="row" style="justify-content:space-between"><b class="mono">${r.d.id} · ${esc(r.d.file)}</b>${isGold ? "" : r.why.length ? '<span class="pill bad">error</span>' : '<span class="pill good">right</span>'}</div>
          <div class="mono small" style="margin:6px 0;padding:8px 10px;background:#f4f3ee;border-radius:8px">${esc(r.d.text)}</div>
          <div class="meta">Hand marking: ${esc(HOMES[g.home].name)} · ${esc(label(g.home, g.product))} · ${TYPES[g.type]} · dated ${g.issued || "none"} · ends ${g.expires || "n/a"}${g.flags.length ? " · flag: " + g.flags.map((x) => FLAGS[x]).join(", ") : ""}</div>
          ${r.d.trap ? `<div class="meta">Trap: ${esc(r.d.trap)}</div>` : ""}
          ${!isGold && r.why.length ? `<div class="small err" style="margin-top:4px">${r.why.map(esc).join("; ")}</div>` : ""}</div>`; }).join("");
      if ($("chm-all")) $("chm-all").onclick = () => { showAll = !showAll; render(); };
    }
    $("chm-run").onclick = render;
    render();
  });
})();
