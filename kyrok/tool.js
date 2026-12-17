/* Order entry test set (demo). Twelve invented pharma and chemical purchase order lines in the forms customers send
   (PDF, scanned fax, email body, Excel). The expected sales order fields are not typed in: they are derived from the
   order facts through an invented material master (base units and pack conversions), customer material numbers,
   ship-to partners and date rules (ISO calendar weeks, day-first dates, working days, Excel serial dates). Two synthetic
   versions are scored field by field with the shared release scorer, plus a table of which order types still need
   edits. Customers, materials and numbers are invented; material and partner numbers start with 9. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // ---------- invented master data ----------
  const MAT = {
    "900101": { name: "Sodium chloride Ph. Eur., 25 kg bag", base: "KG", conv: { BAG: 25, KG: 1 } },
    "900214": { name: "Isopropanol 99.9%, 160 kg drum", base: "KG", conv: { DR: 160, KG: 1 } },
    "900330": { name: "Citric acid anhydrous USP, 25 kg bag", base: "KG", conv: { BAG: 25, KG: 1 } },
    "900415": { name: "Purified water, bulk, 1,000 L IBC", base: "L", conv: { IBC: 1000, L: 1 } },
    "900522": { name: "Magnesium stearate Ph. Eur., 10 kg carton", base: "KG", conv: { CAR: 10, KG: 1 } },
    "900608": { name: "Acetone, 165 kg drum", base: "KG", conv: { DR: 165, KG: 1, T: 1000 } },
    "900719": { name: "Lactose monohydrate, 20 kg bag", base: "KG", conv: { BAG: 20, KG: 1 } },
    "900830": { name: "Hydrochloric acid 33%, 1,100 kg IBC", base: "KG", conv: { IBC: 1100, KG: 1, T: 1000 } },
  };
  const CUST = {
    "Veltrapharm GmbH": { no: "9100231", cmir: { "VP-NACL-25": "900101", "VP-LAC-20": "900719", "VP-MGS": "900522", "VP-AQ": "900415" }, ship: { default: "9200101", "werk 2": "9200102" }, shipNames: { "9200101": "Werk 1, goods receipt", "9200102": "Werk 2, sterile area goods receipt" } },
    "Orbena Chemie AG": { no: "9100458", cmir: { "OC-4471": "900830", "OC-2290": "900608" }, ship: { default: "9200210", "tank farm": "9200211" }, shipNames: { "9200210": "Main site", "9200211": "Tank farm" } },
    "Lindqvar Labs AB": { no: "9100712", cmir: { "LL-CIT": "900330", "LL-IPA": "900214" }, ship: { default: "9200330" }, shipNames: { "9200330": "Central warehouse" } },
  };
  // ---------- date rules ----------
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const isoWeekMonday = (y, w) => { const j4 = Date.UTC(y, 0, 4), d = (new Date(j4).getUTCDay() + 6) % 7; return iso(j4 - d * 864e5 + (w - 1) * 7 * 864e5); };
  const addWorkdays = (start, n) => { let t = Date.parse(start); while (n > 0) { t += 864e5; const d = new Date(t).getUTCDay(); if (d !== 0 && d !== 6) n--; } return iso(t); };
  const excelSerial = (n) => iso(Date.UTC(1899, 11, 30) + n * 864e5);
  function dateOf(spec) {
    if (spec.iso) return { v: spec.iso, how: `stated as ${spec.iso}` };
    if (spec.de) { const [d, m, y] = spec.de.split("."); return { v: `${y}-${m}-${d}`, how: `${spec.de} is day.month.year` }; }
    if (spec.cw) return { v: isoWeekMonday(spec.cw[0], spec.cw[1]), how: `KW ${pad(spec.cw[1])}/${spec.cw[0]} is ISO week ${spec.cw[1]}, which starts on Monday ${isoWeekMonday(spec.cw[0], spec.cw[1])}` };
    if (spec.workdays) return { v: addWorkdays(spec.workdays[0], spec.workdays[1]), how: `${spec.workdays[1]} working days after the order date ${spec.workdays[0]}, weekends skipped` };
    if (spec.serial) return { v: excelSerial(spec.serial), how: `Excel serial ${spec.serial} counts days from 1899-12-30` };
    if (spec.plus) return { v: iso(Date.parse(spec.plus[0]) + spec.plus[1] * 864e5), how: `${spec.plus[0]} moved ${spec.plus[1]} days later by the newest message` };
    return { v: "", how: "no date" };
  }
  // ---------- order lines: what the customer sent, and the facts behind it ----------
  const pdf = (h, rows, f) => `<div class="ky-doc"><div class="ky-h">${h}</div><table>${rows.map((r, i) => `<tr>${r.map((c) => (i ? `<td>${c}</td>` : `<th>${c}</th>`)).join("")}</tr>`).join("")}</table><div class="ky-f">${f}</div></div>`;
  const fax = (t) => `<pre class="ky-fax">${t}</pre>`;
  const mail = (h, t) => `<div class="ky-mail"><div class="ky-h">${h}</div>${t.split("\n").map((l) => `<div>${l || "&nbsp;"}</div>`).join("")}</div>`;
  const xl = (rows) => `<div class="ky-xl"><table>${rows.map((r, i) => `<tr><td class="ky-n">${i ? i : ""}</td>${r.map((c) => (i ? `<td>${c}</td>` : `<th>${c}</th>`)).join("")}</tr>`).join("")}</table></div>`;
  const O = (id, form, tags, title, cust, doc, f, why) => ({ id, form, tags: [form, ...tags], title, cust, doc, f, why });
  const VP_PDF = pdf("<b>Veltrapharm GmbH</b> · Bestellung 99-4471 · Datum 11.01.2027<br>Lieferadresse: Werk 2, Wareneingang Sterilbereich", [["Pos.", "Ihre Mat.-Nr.", "Bezeichnung", "Menge"], ["10", "VP-NaCl-25", "Natriumchlorid Ph. Eur.", "40 Sack à 25 kg"], ["20", "VP-LAC-20", "Lactose-Monohydrat", "600 kg"]],
    "Liefertermin: KW 07/2027 · Pos. 10: einheitliche Charge, Restlaufzeit mind. 24 Monate · Pro Charge ein CoA · Pos. 20 zusätzlich TSE/BSE-Erklärung");
  const OC_FAX = fax("ORBENA CHEMIE AG          FAX  +49 555 0142            11/01/27 09:12  P.1/1\n PURCHASE ORDER  99-8812          ORDER DATE 11.01.2027\n\n ITEM  YOUR REF   DESCRIPTION            QTY\n 10    0C-4471    HYDROCHL. ACID 33%     2 lBC\n 20    OC-2290    ACETONE                4 DRUMS\n\n ITEM 10: DELIVER 03.02.2027 TO TANK FARM, CoA REQUIRED\n ITEM 20: WITHIN 10 WORKING DAYS, MAIN SITE, MAX. 2 BATCHES,\n          CoA + CoC");
  const ORDERS = [
    O("K01", "PDF", ["calendar week", "pack size"], "PDF order, item 10: bags, calendar week, batch rules", "Veltrapharm GmbH", VP_PDF,
      { cmat: "VP-NACL-25", qty: 40, uom: "BAG", date: { cw: [2027, 7] }, ship: "werk 2", batch: ["single batch", "min shelf life 24 months"], certs: ["CoA"] }, "KW 07 is a calendar week; the date is the Monday of ISO week 7."),
    O("K02", "PDF", ["multi-item"], "Same PDF, item 20: extra certificate on this line only", "Veltrapharm GmbH", VP_PDF,
      { cmat: "VP-LAC-20", qty: 600, uom: "KG", date: { cw: [2027, 7] }, ship: "werk 2", batch: [], certs: ["CoA", "TSE/BSE statement"] }, "The TSE/BSE statement is asked for on item 20 only."),
    O("K03", "scanned fax", ["OCR noise", "day-first date"], "Fax item 10: OCR reads O as 0 and I as l", "Orbena Chemie AG", OC_FAX,
      { cmat: "OC-4471", qty: 2, uom: "IBC", date: { de: "03.02.2027" }, ship: "tank farm", batch: [], certs: ["CoA"] }, "0C-4471 is OC-4471; 03.02.2027 is 3 February."),
    O("K04", "scanned fax", ["working days", "pack size"], "Fax item 20: drums and a date in working days", "Orbena Chemie AG", OC_FAX,
      { cmat: "OC-2290", qty: 4, uom: "DR", date: { workdays: ["2027-01-11", 10] }, ship: "default", batch: ["max 2 batches"], certs: ["CoA", "CoC"] }, "Ten working days from Monday 11 January is Monday 25 January."),
    O("K05", "email body", ["free text"], "Free-text email with a shelf-life rule", "Lindqvar Labs AB",
      mail("From: purchasing@lindqvar.example · 12 Jan 2027 · Subject: citric acid", "Hi team,\nplease send 150 kg of citric acid anhydrous, USP (our ref LL-CIT) to our central warehouse.\nThe batch must have at least 18 months of shelf life left, CoA with the delivery as usual.\nWe need it by Feb 1st 2027.\nThanks, Purchasing"),
      { cmat: "LL-CIT", qty: 150, uom: "KG", date: { iso: "2027-02-01" }, ship: "default", batch: ["min shelf life 18 months"], certs: ["CoA"] }),
    O("K06", "email body", ["correction in thread"], "Email thread where the newest message changes quantity and date", "Lindqvar Labs AB",
      mail("From: purchasing@lindqvar.example · 14 Jan 2027 · Subject: RE: IPA order", "Correction to the order below: make it 5 drums instead of 3, and deliver one week later. Everything else the same.\n\n> 13 Jan 2027: Please deliver 3 drums of isopropanol 99.9% (LL-IPA) on 8 Feb 2027. CoA per batch."),
      { cmat: "LL-IPA", qty: 5, uom: "DR", date: { plus: ["2027-02-08", 7] }, ship: "default", batch: [], certs: ["CoA"] }, "The newest message in the thread overrides quantity and date."),
    O("K07", "email body", ["batch reference"], "Email asking for the same batch as last time", "Veltrapharm GmbH",
      mail("From: einkauf@veltrapharm.example · 15 Jan 2027 · Subject: Magnesiumstearat", "Hello,\nplease deliver 30 x 10 kg cartons of magnesium stearate (VP-MGS) to Werk 1 on 15.02.2027.\nIt has to be the same batch as our last delivery, batch 9M2231, because of our validation.\nCoA and CoC please."),
      { cmat: "VP-MGS", qty: 30, uom: "CAR", date: { de: "15.02.2027" }, ship: "default", batch: ["same batch as 9M2231"], certs: ["CoA", "CoC"] }, "A batch named by number is a hard requirement, not a remark."),
    O("K08", "Excel", ["tonnes"], "Excel order, row 1: quantity in tonnes", "Orbena Chemie AG",
      xl([["Material", "Qty", "Unit", "Delivery", "Ship-to", "Docs"], ["OC-4471", "1.1", "t", "2027-03-01", "Tank farm", "CoA"], ["OC-2290", "990", "kg", "2027-03-01", "Main site", "CoA"]]),
      { cmat: "OC-4471", qty: 1.1, uom: "T", date: { iso: "2027-03-01" }, ship: "tank farm", batch: [], certs: ["CoA"] }),
    O("K09", "Excel", ["ship-to per line"], "Excel order, row 2: a different ship-to on the same sheet", "Orbena Chemie AG",
      xl([["Material", "Qty", "Unit", "Delivery", "Ship-to", "Docs"], ["OC-4471", "1.1", "t", "2027-03-01", "Tank farm", "CoA"], ["OC-2290", "990", "kg", "2027-03-01", "Main site", "CoA"]]),
      { cmat: "OC-2290", qty: 990, uom: "KG", date: { iso: "2027-03-01" }, ship: "default", batch: [], certs: ["CoA"] }, "Each row has its own ship-to."),
    O("K10", "Excel", ["serial date"], "Excel order where the date cell lost its format", "Lindqvar Labs AB",
      xl([["Item", "Our ref", "Qty", "Unit", "Wanted", "Note"], ["1", "LL-IPA", "2", "drum", "46461", "CoA, single batch"]]),
      { cmat: "LL-IPA", qty: 2, uom: "DR", date: { serial: 46461 }, ship: "default", batch: ["single batch"], certs: ["CoA"] }, "46461 is an Excel date serial."),
    O("K11", "PDF", ["thousands separator"], "PDF order with a German thousands separator", "Veltrapharm GmbH",
      pdf("<b>Veltrapharm GmbH</b> · Bestellung 99-4502 · Datum 18.01.2027<br>Lieferadresse: Werk 2, Wareneingang Sterilbereich", [["Pos.", "Ihre Mat.-Nr.", "Bezeichnung", "Menge"], ["10", "VP-AQ", "Gereinigtes Wasser, lose", "1.000 Liter"]], "Liefertermin: bis spätestens 22.03.2027 · CoA"),
      { cmat: "VP-AQ", qty: 1000, uom: "L", date: { de: "22.03.2027" }, ship: "werk 2", batch: [], certs: ["CoA"] }, "1.000 is one thousand in German notation."),
    O("K12", "scanned fax", ["handwritten change", "calendar week"], "Faxed order with a handwritten date change", "Veltrapharm GmbH",
      fax("VELTRAPHARM GMBH   FAX +49 555 0187   19.01.2027\nBESTELLUNG 99-4519\n POS 10  VP-NaCl-25  NATRIUMCHLORID PH.EUR.  20 SACK\n LIEFERTERMIN: KW 10/2027      EINHEITLICHE CHARGE, CoA\n LIEFERADRESSE: WERK 1\n\n   [handwritten:]  KW 12 !! bitte ändern  -- 19/1"),
      { cmat: "VP-NACL-25", qty: 20, uom: "BAG", date: { cw: [2027, 12] }, ship: "default", batch: ["single batch"], certs: ["CoA"] }, "The handwritten note replaces KW 10 with KW 12."),
  ];
  // ---------- derive the expected sales order fields from the facts and master data ----------
  function derive(o) {
    const c = CUST[o.cust], f = o.f, mat = c.cmir[f.cmat], m = MAT[mat], d = dateOf(f.date), ship = c.ship[f.ship];
    const qty = Math.round(f.qty * m.conv[f.uom] * 1000) / 1000;
    return { expected: { material: mat, quantity: qty, unit: m.base, batch: f.batch, certs: f.certs, delivery_date: d.v, ship_to: ship },
      how: [`Customer ${c.no}: their ref ${f.cmat} is material ${mat} (${m.name})`, f.uom === m.base ? `${qty.toLocaleString("en-US")} ${m.base}, already in the base unit` : `${f.qty} ${f.uom} × ${m.conv[f.uom]} ${m.base} = ${qty.toLocaleString("en-US")} ${m.base}`, `Delivery date: ${d.how}`, `Ship-to ${ship} (${c.shipNames[ship]})`] };
  }
  const CASES = ORDERS.map((o) => { const d = derive(o); return { id: o.id, title: o.title, tags: o.tags, why: o.why, expected: d.expected, how: d.how, doc: o.doc, cust: o.cust }; });
  const FIELDS = [
    { key: "material", label: "Material", type: "text", critical: true },
    { key: "quantity", label: "Quantity", type: "num", tol: 0.001, critical: true },
    { key: "unit", label: "Unit", type: "label", critical: true },
    { key: "batch", label: "Batch requirements", type: "set", critical: true },
    { key: "certs", label: "Certificates", type: "set" },
    { key: "delivery_date", label: "Delivery date", type: "date", critical: true },
    { key: "ship_to", label: "Ship-to", type: "text", critical: true },
  ];
  // ---------- two synthetic versions ----------
  const base = () => Object.fromEntries(CASES.map((c) => [c.id, JSON.parse(JSON.stringify(c.expected))]));
  const V1 = base(), V2 = base();
  Object.assign(V1.K01, { delivery_date: "2027-02-12" });                  // week 7 counted from 1 January, not ISO
  Object.assign(V1.K02, { certs: ["CoA"] });                               // TSE/BSE statement dropped
  Object.assign(V1.K03, { material: "" });                                 // 0C-4471 not found in the customer's references
  Object.assign(V1.K04, { quantity: 4, unit: "DR", delivery_date: "2027-01-21" }); // drums not converted; calendar days
  Object.assign(V1.K06, { quantity: 480, delivery_date: "2027-02-08" });   // reads the quoted original, not the correction
  Object.assign(V1.K07, { batch: [] });                                    // batch number treated as a remark
  Object.assign(V1.K10, { delivery_date: "46461" });                       // serial left as text
  Object.assign(V1.K11, { quantity: 1 });                                  // 1.000 read as one
  Object.assign(V1.K12, { delivery_date: "2027-03-08" });                  // typed KW 10, handwritten change ignored
  Object.assign(V2.K12, { delivery_date: "2027-03-08" });                  // still ignores the handwritten change
  Object.assign(V2.K09, { ship_to: "9200211" });                           // new: copies row 1's ship-to to every row
  const RELEASES = { "Kyrok v1 (synthetic)": V1, "Kyrok v2 (synthetic)": V2 };

  // ---------- which order types still need edits ----------
  function editTable() {
    const forms = ["PDF", "scanned fax", "email body", "Excel"], names = Object.keys(RELEASES);
    const S = names.map((n) => window.ReleaseScorer.score({ cases: CASES, fields: FIELDS }, RELEASES[n]));
    const cell = (s, f) => { const rows = s.rows.filter((r) => r.c.tags[0] === f), ok = rows.filter((r) => r.pass).length, edits = rows.reduce((t, r) => t + r.fields.filter((x) => !x.skip && !x.ok).length, 0), crit = rows.filter((r) => r.criticalFail).length;
      return `<td><span class="pill ${ok === rows.length ? "good" : ok ? "warn" : "bad"}">${ok}/${rows.length} with no edits</span><div class="small note">${edits} field edit${edits === 1 ? "" : "s"}${crit ? `, <b style="color:var(--bad)">${crit} would ship wrong</b>` : ""}</div></td>`; };
    return `<table><tr><th>Order type</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr>${forms.map((f) => `<tr><td><b>${f}</b></td>${S.map((s) => cell(s, f)).join("")}</tr>`).join("")}<tr><td><b>All orders</b></td>${S.map((s) => `<td><b>${s.pass}/${s.n}</b> straight in</td>`).join("")}</tr></table>`;
  }
  const masterHtml = () => `<div class="grid2"><div><div class="label">Material master (invented)</div><table class="small">${Object.entries(MAT).map(([k, m]) => `<tr><td class="mono">${k}</td><td>${esc(m.name)}</td><td class="mono">${m.base}; ${Object.entries(m.conv).filter(([u]) => u !== m.base).map(([u, v]) => `1 ${u} = ${v} ${m.base}`).join(", ")}</td></tr>`).join("")}</table></div>
    <div><div class="label">Customers, their material references and ship-tos (invented)</div><table class="small">${Object.entries(CUST).map(([n, c]) => `<tr><td><b>${esc(n)}</b><div class="mono">${c.no}</div></td><td class="mono">${Object.entries(c.cmir).map(([a, b]) => `${a} → ${b}`).join("<br>")}</td><td>${Object.entries(c.shipNames).map(([a, b]) => `<span class="mono">${a}</span> ${esc(b)}`).join("<br>")}</td></tr>`).join("")}</table></div></div>`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ky-edits").innerHTML = editTable();
    document.getElementById("ky-master").innerHTML = masterHtml();
    window.ReleaseScorer.mount({
      mount: "ky-scorer", slug: "kyrok-order-entry", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.title)}</b> <span class="small note">· ${esc(c.cust)}</span>${c.doc}<div class="small note" style="margin-top:4px">How the expected fields were derived: ${c.how.map(esc).join(" · ")}</div>`,
      criticalLabel: "Would ship wrong", criticalNote: "Orders with a wrong material, quantity, unit, batch rule, date or ship-to that would go into SAP looking correct.",
    });
  });
})();
