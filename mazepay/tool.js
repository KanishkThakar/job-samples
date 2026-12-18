/* Supplier onboarding data test set (demo). Synthetic purchase requests, invoices, registration extracts and bank
   letters from eight European countries with errors planted on purpose, the record a buyer would approve for each,
   two synthetic extraction and matching pipelines that really run on the documents, field-by-field scoring, and a
   pre-ERP gate (IBAN mod-97, VAT and BIC formats, duplicate and bank-change checks) that shows which wrong records
   would still reach the ERP. Every supplier, number and bank code is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---- Public formats (ISO 13616 IBAN, ISO 9362 BIC, EU VAT number shapes) ----
  const IBAN_LEN = { DK: 18, SE: 24, DE: 22, NL: 18, FI: 18, FR: 27, AT: 20, BE: 16 };
  const VAT_RE = { DK: /^DK\d{8}$/, SE: /^SE\d{10}01$/, DE: /^DE\d{9}$/, NL: /^NL\d{9}B\d{2}$/, FI: /^FI\d{8}$/, FR: /^FR[0-9A-Z]{2}\d{9}$/, AT: /^ATU\d{8}$/, BE: /^BE[01]\d{9}$/ };
  const COUNTRY = { DK: "Denmark", SE: "Sweden", DE: "Germany", NL: "Netherlands", FI: "Finland", FR: "France", AT: "Austria", BE: "Belgium" };
  const norm = (s) => String(s == null ? "" : s).toUpperCase().replace(/[\s.\-]/g, "");
  function mod97(s) { let r = 0; for (const ch of s) { const v = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch; for (const d of v) r = (r * 10 + +d) % 97; } return r; }
  const makeIBAN = (cc, bban) => { const k = 98 - mod97(bban + cc + "00"); return cc + String(k).padStart(2, "0") + bban; };
  const ibanOK = (x) => { const s = norm(x); return /^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(s) && IBAN_LEN[s.slice(0, 2)] === s.length && mod97(s.slice(4) + s.slice(0, 4)) === 1; };
  const bicOK = (x) => /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(norm(x));
  const vatOK = (x) => { const s = norm(x); const re = VAT_RE[s.slice(0, 2)]; return !!re && re.test(s); };
  const vatCountry = (x) => norm(x).slice(0, 2);
  const spaced = (iban) => norm(iban).replace(/(.{4})/g, "$1 ").trim();
  const typo = (iban, pos) => { const s = norm(iban); const d = s[pos]; return s.slice(0, pos) + String((+d + 3) % 10) + s.slice(pos + 1); };

  // ---- Synthetic ERP vendor master (what is already there) ----
  const MASTER = [
    { id: "V-90011", legal: "Kvistholm Tryk ApS", cc: "DK", vat: "DK99110011", iban: makeIBAN("DK", "99910000110011"), bic: "ZZKVDKKK" },
    { id: "V-90012", legal: "Bramvik Catering AB", cc: "SE", vat: "SE999012345601", iban: makeIBAN("SE", "99900000000090012345"), bic: "ZZBRSESS" },
    { id: "V-90013", legal: "Ostrander Messebau GmbH", cc: "DE", vat: "DE999013000", iban: makeIBAN("DE", "999900010000090013"), bic: "ZZOSDEFF" },
    { id: "V-90014", legal: "Velmora Facility B.V.", cc: "NL", vat: "NL999014000B01", iban: makeIBAN("NL", "ZZVF0009014000"), bic: "ZZVFNL2A" },
    { id: "V-90015", legal: "Tuulikko Siivous Oy", cc: "FI", vat: "FI99901500", iban: makeIBAN("FI", "99900000901500"), bic: "ZZTUFIHH" },
  ];
  const M = Object.fromEntries(MASTER.map((m) => [m.id, m]));

  // ---- Cases: the documents a requester and supplier send in, and the record a buyer would approve ----
  const I = {
    feld: makeIBAN("DE", "999900020000100001"), hall: makeIBAN("AT", "9990000000903300"), zand: makeIBAN("NL", "ZZZG0009104000"),
    revo: makeIBAN("FI", "99900000905551"), vand: makeIBAN("BE", "999000071234"), bram: makeIBAN("FI", "99900000908808"),
    ostNew: makeIBAN("DE", "999900030000090013"), mara: makeIBAN("FR", "99990000010000091020399"), hoek: makeIBAN("NL", "ZZHL0009011220"),
    kall: makeIBAN("FI", "99900000907774"), nebb: makeIBAN("DK", "99910000130013"),
  };
  const G = (decision, vendor_id, legal_name, country, vat, iban, bic, issues) => ({ decision, vendor_id, legal_name, country, vat, iban, bic, issues });
  const CASES = [
    { id: "S01", title: "Clean request from a German tool supplier", tags: ["clean"],
      req: { name: "Feldkamp Werkzeug GmbH", country: "DE", vat: "DE999100001", iban: spaced(I.feld), bic: "ZZFWDEMM" },
      inv: { name: "Feldkamp Werkzeug GmbH", country: "DE", vat: "DE 999 100 001", iban: spaced(I.feld), bic: "ZZFWDEMM" },
      expected: G("create", "", "Feldkamp Werkzeug GmbH", "DE", "DE999100001", I.feld, "ZZFWDEMM", []) },
    { id: "S02", title: "Existing supplier requested under its trading name", tags: ["duplicate"],
      req: { name: "PrintKvist", country: "DK", vat: "", iban: "", bic: "" },
      inv: { name: "PrintKvist", legal: "Kvistholm Tryk ApS", country: "DK", vat: "DK 99 11 00 11", iban: spaced(M["V-90011"].iban), bic: "ZZKVDKKK" },
      expected: G("link", "V-90011", "Kvistholm Tryk ApS", "DK", "DK99110011", M["V-90011"].iban, "ZZKVDKKK", ["duplicate supplier"]),
      why: "The same supplier entered twice under a trading name and a legal name." },
    { id: "S03", title: "Austrian supplier, form left on the default country", tags: ["VAT and country"],
      req: { name: "Hallgruber Eventtechnik GmbH", country: "DE", vat: "ATU99903300", iban: spaced(I.hall), bic: "ZZHGATWW" },
      inv: { name: "Hallgruber Eventtechnik GmbH", country: "AT", vat: "ATU 9990 3300", iban: spaced(I.hall), bic: "ZZHGATWW" },
      expected: G("create", "", "Hallgruber Eventtechnik GmbH", "AT", "ATU99903300", I.hall, "ZZHGATWW", ["country mismatch"]),
      why: "A VAT number that does not match the country on the form." },
    { id: "S04", title: "IBAN copied from the invoice PDF with one digit wrong", tags: ["bank details"],
      req: { name: "Zandvliet Groen B.V.", country: "NL", vat: "NL999104000B01", iban: "", bic: "" },
      inv: { name: "Zandvliet Groen B.V.", country: "NL", vat: "NL999104000B01", iban: spaced(typo(I.zand, 12)), bic: "ZZZGNL2A" },
      letter: { iban: spaced(I.zand), bic: "ZZZGNL2A" },
      expected: G("create", "", "Zandvliet Groen B.V.", "NL", "NL999104000B01", I.zand, "ZZZGNL2A", ["iban checksum"]),
      why: "One wrong digit stays in the ERP until a payment bounces; the bank letter has the right number." },
    { id: "S05", title: "IBAN and BIC pasted into each other's fields", tags: ["bank details"],
      req: { name: "Revonlahti Media Oy", country: "FI", vat: "FI99905551", iban: "ZZRMFIHH", bic: spaced(I.revo) },
      inv: { name: "Revonlahti Media Oy", country: "FI", vat: "FI99905551", iban: "", bic: "", note: "Bank details as given in your supplier form." },
      expected: G("create", "", "Revonlahti Media Oy", "FI", "FI99905551", I.revo, "ZZRMFIHH", ["swapped bank fields"]) },
    { id: "S06", title: "Swedish supplier gives a bankgiro number and no IBAN", tags: ["missing field"],
      req: { name: "Ekvall Snickeri AB", country: "SE", vat: "", iban: "", bic: "" },
      inv: { name: "Ekvall Snickeri AB", country: "SE", vat: "SE999060606101", iban: "", bic: "", note: "Pay to bankgiro 999-0606." },
      expected: G("hold", "", "Ekvall Snickeri AB", "SE", "SE999060606101", "", "", ["missing iban"]),
      why: "A mandatory field is missing; the buyer asks the supplier before anything goes to the ERP." },
    { id: "S07", title: "Belgian VAT number written with dots", tags: ["format"],
      req: { name: "Vanderbeke Drukwerk BV", country: "BE", vat: "BE 0999.071.234", iban: spaced(I.vand), bic: "ZZVDBEBB" },
      inv: { name: "Vanderbeke Drukwerk BV", country: "BE", vat: "BE 0999.071.234", iban: spaced(I.vand), bic: "ZZVDBEBB" },
      expected: G("create", "", "Vanderbeke Drukwerk BV", "BE", "BE0999071234", I.vand, "ZZVDBEBB", []) },
    { id: "S08", title: "Similar name, different supplier in another country", tags: ["duplicate"],
      req: { name: "Bramvik Catering Oy", country: "FI", vat: "FI99908808", iban: spaced(I.bram), bic: "ZZBCFIHH" },
      inv: { name: "Bramvik Catering Oy", country: "FI", vat: "FI99908808", iban: spaced(I.bram), bic: "ZZBCFIHH" },
      expected: G("create", "", "Bramvik Catering Oy", "FI", "FI99908808", I.bram, "ZZBCFIHH", []),
      why: "Merging this into Bramvik Catering AB (V-90012) would pay a Finnish invoice into a Swedish account." },
    { id: "S09", title: "Known supplier, invoice shows a new bank account", tags: ["duplicate", "bank details"],
      req: { name: "Ostrander Messebau GmbH", country: "DE", vat: "", iban: "", bic: "" },
      inv: { name: "Ostrander Messebau GmbH", country: "DE", vat: "DE999013000", iban: spaced(I.ostNew), bic: "ZZOSDEFF", note: "Please note our new bank account." },
      expected: G("hold", "V-90013", "Ostrander Messebau GmbH", "DE", "DE999013000", M["V-90013"].iban, "ZZOSDEFF", ["duplicate supplier", "bank change"]),
      why: "A bank change on an invoice is held and confirmed with the supplier; the account on file stays until then." },
    { id: "S10", title: "BIC from another country on the request", tags: ["bank details"],
      req: { name: "Maraval Nettoyage SAS", country: "FR", vat: "FR99999102030", iban: spaced(I.mara), bic: "ZZMNDEFF" },
      inv: { name: "Maraval Nettoyage SAS", country: "FR", vat: "FR 99 999102030", iban: spaced(I.mara), bic: "" },
      letter: { iban: spaced(I.mara), bic: "ZZMNFRPP" },
      expected: G("create", "", "Maraval Nettoyage SAS", "FR", "FR99999102030", I.mara, "ZZMNFRPP", ["bic country mismatch"]) },
    { id: "S11", title: "Chamber of Commerce number typed into the VAT field", tags: ["VAT and country"],
      req: { name: "Hoekstrom Logistiek B.V.", country: "NL", vat: "99901122", iban: spaced(I.hoek), bic: "ZZHLNL2A" },
      inv: { name: "Hoekstrom Logistiek B.V.", country: "NL", vat: "NL999011220B01", iban: spaced(I.hoek), bic: "ZZHLNL2A", note: "KvK 99901122" },
      expected: G("create", "", "Hoekstrom Logistiek B.V.", "NL", "NL999011220B01", I.hoek, "ZZHLNL2A", ["vat format"]) },
    { id: "S12", title: "Finnish business ID only, no VAT number printed", tags: ["format"],
      req: { name: "Kallioranta Design Oy", country: "FI", vat: "", iban: spaced(I.kall), bic: "ZZKDFIHH" },
      inv: { name: "Kallioranta Design Oy", country: "FI", vat: "", busId: "9990777-4", iban: spaced(I.kall), bic: "ZZKDFIHH" },
      expected: G("create", "", "Kallioranta Design Oy", "FI", "FI99907774", I.kall, "ZZKDFIHH", []),
      why: "A Finnish VAT number is FI plus the business ID without the hyphen." },
    { id: "S13", title: "New supplier known by its trading name", tags: ["format"],
      req: { name: "Studio Nebbe", country: "DK", vat: "DK99130013", iban: spaced(I.nebb), bic: "ZZNBDKKK" },
      inv: { name: "Studio Nebbe", country: "DK", vat: "DK99130013", iban: spaced(I.nebb), bic: "ZZNBDKKK" },
      reg: { name: "Nebbeholt Design ApS", id: "DK99130013" },
      expected: G("create", "", "Nebbeholt Design ApS", "DK", "DK99130013", I.nebb, "ZZNBDKKK", []),
      why: "The legal name comes from the registration extract, not from the letterhead." },
  ];
  const FIELDS = [
    { key: "decision", label: "Decision", type: "label", critical: true },
    { key: "vendor_id", label: "Existing vendor id", type: "text" },
    { key: "legal_name", label: "Legal name", type: "text" },
    { key: "country", label: "Country", type: "label" },
    { key: "vat", label: "VAT number", type: "text" },
    { key: "iban", label: "IBAN", type: "text", critical: true },
    { key: "bic", label: "BIC", type: "text" },
    { key: "issues", label: "Issues flagged", type: "set" },
  ];

  // ---- Two synthetic pipelines that read the documents above ----
  const legalCore = (s) => String(s).toLowerCase().replace(/\b(gmbh|apS|ab|oy|b\.?v\.?|bv|sas)\b/gi, "").replace(/[^a-z0-9]+/g, " ").trim();
  // v1: trusts the purchase request form, invoice only as a fallback; matches the vendor master on the exact name.
  function pipelineV1(c) {
    const name = c.req.name, country = c.req.country, vat = norm(c.req.vat || c.inv.vat), iban = norm(c.inv.iban || c.req.iban), bic = norm(c.req.bic || c.inv.bic);
    const issues = []; const hit = MASTER.find((m) => m.legal.toLowerCase() === name.toLowerCase());
    if (hit) issues.push("duplicate supplier");
    if (!iban) issues.push("missing iban"); else if (!ibanOK(iban)) issues.push("iban checksum");
    if (!vat) issues.push("missing vat"); else if (!vatOK(vat)) issues.push("vat format");
    const hold = !iban || !vat || !ibanOK(iban) || !vatOK(vat);
    return { decision: hold ? "hold" : hit ? "link" : "create", vendor_id: hit ? hit.id : "", legal_name: name, country, vat, iban, bic, issues };
  }
  // v2: reads registration extract, bank letter and invoice first, keeps the IBAN that passes mod-97, undoes swapped
  // fields, derives a Finnish VAT number from the business ID, matches on VAT, IBAN or the name without legal form,
  // and copies the master record when it links.
  function pipelineV2(c) {
    const issues = []; let reqIban = norm(c.req.iban), reqBic = norm(c.req.bic);
    if (reqIban && bicOK(reqIban) && ibanOK(reqBic)) { [reqIban, reqBic] = [reqBic, reqIban]; issues.push("swapped bank fields"); }
    const cands = [c.letter && c.letter.iban, c.inv.iban, reqIban].map(norm).filter(Boolean);
    const iban = cands.find(ibanOK) || ""; if (cands.some((x) => !ibanOK(x))) issues.push("iban checksum");
    let vat = norm(c.inv.vat); if (!vat && c.inv.busId) vat = "FI" + c.inv.busId.replace("-", "");
    if (!vat) vat = norm(c.req.vat);
    if (c.req.vat && !vatOK(c.req.vat)) issues.push("vat format");
    const country = vatOK(vat) ? vatCountry(vat) : c.inv.country;
    if (c.req.country && c.req.country !== country) issues.push("country mismatch");
    const bic = norm(bicOK(reqBic) ? reqBic : (c.letter && c.letter.bic) || c.inv.bic);
    const legal = (c.reg && c.reg.name) || c.inv.legal || c.inv.name;
    const hit = MASTER.find((m) => m.vat === vat || (iban && m.iban === iban) || legalCore(m.legal) === legalCore(legal));
    if (!iban) issues.push("missing iban");
    if (hit) return { decision: "link", vendor_id: hit.id, legal_name: hit.legal, country: hit.cc, vat: hit.vat, iban: hit.iban, bic: hit.bic, issues: issues.concat("duplicate supplier") };
    return { decision: !iban || !vatOK(vat) ? "hold" : "create", vendor_id: "", legal_name: legal, country, vat, iban: iban, bic: iban ? bic : "", issues };
  }
  const RELEASES = {
    "Pipeline v1: form first, exact-name match (synthetic)": Object.fromEntries(CASES.map((c) => [c.id, pipelineV1(c)])),
    "Pipeline v2: documents first, fuzzy match (synthetic)": Object.fromEntries(CASES.map((c) => [c.id, pipelineV2(c)])),
  };

  // ---- Pre-ERP gate: rules only, no labels. Runs on every record a pipeline would post (create or link). ----
  function gate(o) {
    const errs = []; if (!o || o.decision === "hold") return errs;
    ["legal_name", "country", "vat", "iban", "bic"].forEach((k) => { if (!o[k]) errs.push(`${k} is empty`); });
    const iban = norm(o.iban), vat = norm(o.vat), bic = norm(o.bic);
    if (iban && !ibanOK(iban)) errs.push("IBAN fails the length or mod-97 check");
    if (iban && iban.slice(0, 2) !== o.country) errs.push(`IBAN country ${iban.slice(0, 2)} is not ${o.country}`);
    if (vat && !vatOK(vat)) errs.push(`VAT number ${vat} has no valid EU shape`);
    else if (vat && vatCountry(vat) !== o.country) errs.push(`VAT prefix ${vatCountry(vat)} is not ${o.country}`);
    if (bic && !bicOK(bic)) errs.push("BIC is not 8 or 11 characters of the right kind");
    else if (bic && iban && bic.slice(4, 6) !== iban.slice(0, 2)) errs.push(`BIC country ${bic.slice(4, 6)} differs from IBAN country ${iban.slice(0, 2)}`);
    if (o.decision === "create") { const d = MASTER.find((m) => m.vat === vat || m.iban === iban); if (d) errs.push(`same VAT or IBAN as existing vendor ${d.id}`); }
    if (o.decision === "link") { const m = M[o.vendor_id]; if (!m) errs.push(`vendor ${o.vendor_id} does not exist`); else { if (m.vat !== vat) errs.push(`VAT differs from ${m.id} on file`); if (m.iban !== iban) errs.push(`IBAN differs from ${m.id} on file: bank change needs a callback`); } }
    return errs;
  }
  function gateSummary(out) {
    const R = { posted: 0, held: 0, blocked: 0, wrongPosted: [], blockedList: [], wrongHeld: 0 };
    CASES.forEach((c) => {
      const o = out[c.id]; const sc = window.ReleaseScorer ? window.ReleaseScorer.score({ cases: [c], fields: FIELDS }, { [c.id]: o }) : null;
      const right = sc ? sc.pass === 1 : true;
      if (!o || o.decision === "hold") { R.held++; if (!right) R.wrongHeld++; return; }
      const e = gate(o); if (e.length) { R.blocked++; R.blockedList.push([c.id, e]); return; }
      R.posted++; if (!right) R.wrongPosted.push(c.id);
    });
    return R;
  }
  function renderGate() {
    const rows = [["Buyer labels (gold)", Object.fromEntries(CASES.map((c) => [c.id, c.expected]))]].concat(Object.entries(RELEASES));
    const S = rows.map(([n, out]) => [n, gateSummary(out)]);
    document.getElementById("mzp-gate").innerHTML = `<div class="label">Pre-ERP gate: format, checksum, duplicate and bank-change rules on every record a pipeline would post</div>
      <div class="tablewrap"><table><tr><th>Source</th><th>Posted to ERP</th><th>Blocked by the gate</th><th>Held for the buyer</th><th>Wrong but posted anyway</th></tr>
      ${S.map(([n, s]) => `<tr><td>${esc(n)}</td><td class="mono">${s.posted}</td><td class="mono">${s.blocked}</td><td class="mono">${s.held}${s.wrongHeld ? ` <span class="note">(${s.wrongHeld} wrongly)</span>` : ""}</td><td>${s.wrongPosted.length ? `<span class="pill bad">${s.wrongPosted.length}</span> <span class="mono small">${s.wrongPosted.join(", ")}</span>` : '<span class="pill good">0</span>'}</td></tr>`).join("")}</table></div>
      <details style="margin:8px 0 18px"><summary class="small">What the gate blocked, per pipeline</summary>${S.slice(1).map(([n, s]) => `<div class="small" style="margin-top:8px"><b>${esc(n)}</b>${s.blockedList.map(([id, e]) => `<div><span class="mono">${id}</span>: ${e.map(esc).join("; ")}</div>`).join("") || "<div>nothing</div>"}</div>`).join("")}</details>`;
  }

  const doc = (title, rows) => `<div class="case" style="margin:0"><div class="meta">${title}</div>${rows.filter(([, v]) => v).map(([k, v]) => `<div class="small"><span class="note">${k}</span> <span class="mono">${esc(v)}</span></div>`).join("") || '<div class="small note">(empty)</div>'}</div>`;
  const renderInput = (c) => `<b>${esc(c.title)}</b><div class="grid2" style="margin-top:6px">
    ${doc("Purchase request form", [["Supplier", c.req.name], ["Country", c.req.country && COUNTRY[c.req.country]], ["VAT no.", c.req.vat], ["IBAN", c.req.iban], ["BIC", c.req.bic]])}
    ${doc("Invoice (text from PDF)", [["Seller", c.inv.name], ["Legal entity", c.inv.legal], ["Country", COUNTRY[c.inv.country]], ["VAT no.", c.inv.vat], ["Business ID", c.inv.busId], ["IBAN", c.inv.iban], ["BIC", c.inv.bic], ["Note", c.inv.note]])}
    ${c.reg ? doc("Registration extract", [["Legal name", c.reg.name], ["Number", c.reg.id]]) : ""}${c.letter ? doc("Bank confirmation letter", [["IBAN", c.letter.iban], ["BIC", c.letter.bic]]) : ""}</div>`;

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("mzp-master").innerHTML = `<div class="label">Synthetic ERP vendor master the requests are matched against</div><div class="tablewrap"><table><tr><th>Vendor</th><th>Legal name</th><th>Country</th><th>VAT</th><th>IBAN</th><th>BIC</th></tr>${MASTER.map((m) => `<tr><td class="mono">${m.id}</td><td>${esc(m.legal)}</td><td>${m.cc}</td><td class="mono small">${m.vat}</td><td class="mono small">${spaced(m.iban)}</td><td class="mono small">${m.bic}</td></tr>`).join("")}</table></div>`;
    renderGate();
    window.ReleaseScorer.mount({
      mount: "mzp-scorer", slug: "mazepay-supplier-onboarding", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Wrong decision or IBAN", criticalNote: "A wrong create, link or hold, or a wrong account number, is what reaches the ERP and the payment run.",
      confusion: { field: "decision", labels: ["create", "link", "hold"], note: "Rows are the buyer's decision, columns the pipeline's." },
    });
  });
})();
