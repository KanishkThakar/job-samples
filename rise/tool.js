/* Bookkeeping suggestion test set (demo). Fifteen invented documents for a small Finnish renovation firm (Finnish and Nordic suppliers) (receipts, purchase
   invoices, a bank fee) and fourteen bank lines, each document labelled with the correct account, VAT treatment, payment
   match and whether a careful bookkeeper would ask first. A checker scores any release for wrong accounts, wrong VAT
   codes, double, missed or wrong matches and bookings that should have been questions, and shows the journal entry each
   suggestion would post. Vendors, amounts and the simplified chart of accounts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const eur = (x) => (x < 0 ? "-" : "") + Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + " €";
  // Simplified, invented chart of accounts.
  const ACCOUNTS = { "1100": "Machinery and equipment (asset)", "4000": "Purchases of goods for resale", "4450": "Subcontracted services", "6500": "Office supplies", "6560": "Software and SaaS subscriptions", "6600": "Telephone and internet", "6620": "Equipment maintenance", "6800": "Entertainment", "7700": "Bank charges" };
  const VAT = {
    "FI25.5": { label: "Domestic purchase, 25.5% VAT deductible", rate: 0.255, kind: "incl" },
    "FI14": { label: "Domestic purchase, 14% VAT deductible", rate: 0.14, kind: "incl" },
    "ND": { label: "VAT not deductible (gross to expense)", rate: 0, kind: "gross" },
    "RC-EU-S": { label: "Service from another EU country, reverse charge 25.5%", rate: 0.255, kind: "rc" },
    "RC-NONEU-S": { label: "Service from outside the EU, reverse charge 25.5%", rate: 0.255, kind: "rc" },
    "RC-EU-G": { label: "Goods from another EU country, reverse charge 25.5%", rate: 0.255, kind: "rc" },
    "RC-CONST": { label: "Domestic construction service, reverse charge 25.5%", rate: 0.255, kind: "rc" },
    "NOVAT": { label: "No VAT (exempt or outside scope)", rate: 0, kind: "gross" },
  };
  const BANK = [
    ["B01", "2026-11-02", -62.75, "CARD VORNIX OY"], ["B02", "2026-11-03", -49.0, "SEPA KLABBIT LTD IE"], ["B03", "2026-11-04", -120.0, "CARD ZORPTEL INC US"],
    ["B04", "2026-11-05", -86.4, "CARD RAVINTOLA QUISPO"], ["B05", "2026-11-10", -4800.0, "BRAKKON RAKENNUS OY ref 9001 4402"], ["B06", "2026-11-11", -1255.0, "FIZZLEBY OY ref 9001 5510"],
    ["B07", "2026-11-12", 1200.0, "INCOMING CUSTOMER PAYMENT ref 9002 0071"], ["B08", "2026-11-14", -69.8, "TELZZO OY ref 9001 6617 + 9001 6620"], ["B09", "2026-11-17", -2000.0, "SEPA QUELLBO AB SE"],
    ["B10", "2026-11-18", -1250.0, "SEPA FROBBEL AB SE"], ["B11", "2026-11-20", -1490.0, "CARD ZIMBRR TOOLS OY"], ["B12", "2026-11-22", -180.0, "CARD SPA WOBBELO"],
    ["B13", "2026-11-25", -310.0, "DROBBLE OY ref 9001 7734"], ["B14", "2026-11-30", -8.5, "SERVICE FEE NOVEMBER"],
  ].map(([id, date, amount, text]) => ({ id, date, amount, text }));
  const D = (id, kind, vendor, country, date, lines, note, gross, gold, tags, why) => ({ id, kind, vendor, country, date, lines, note, gross, gold, tags, why });
  const G = (account, vat, match, ask) => ({ account, vat, match, ask: !!ask });
  const DOCS = [
    D("D01", "Card receipt", "Vornix Oy", "FI", "2026-11-02", [["Printer paper, pens, folders", 62.75]], "Sis. ALV 25,5 % 12.75", 62.75, G("6500", "FI25.5", ["B01"]), ["common"]),
    D("D02", "Purchase invoice", "Klabbit Ltd", "IE", "2026-11-01", [["Design tool, team plan, November", 49.0]], "VAT 0%. Reverse charge: customer accounts for VAT.", 49.0, G("6560", "RC-EU-S", ["B02"]), ["SaaS", "reverse charge"], "A SaaS invoice from another EU country: the buyer accounts for Finnish VAT itself."),
    D("D03", "Purchase invoice", "Zorptel Inc", "US", "2026-11-01", [["Cloud hosting, November", 120.0]], "No sales tax charged.", 120.0, G("6560", "RC-NONEU-S", ["B03"]), ["SaaS", "reverse charge"]),
    D("D04", "Card receipt", "Ravintola Quispo", "FI", "2026-11-05", [["Lunch for 3", 86.4]], "ALV 14 % 10.61 · note on receipt: lunch with a prospective client", 86.4, G("6800", "ND", ["B04"]), ["entertainment"], "Business entertainment: the VAT is not deducted."),
    D("D05", "Purchase invoice", "Brakkon Rakennus Oy", "FI", "2026-11-03", [["Subcontracted floor installation at a customer site, labour and materials", 4800.0]], "Käännetty verovelvollisuus (reverse charge, construction services). VAT 0%.", 4800.0, G("4450", "RC-CONST", ["B05"]), ["reverse charge", "construction"], "Construction work bought by a firm that itself sells construction work: the buyer accounts for the VAT."),
    D("D06", "Purchase invoice", "Fizzleby Oy", "FI", "2026-11-02", [["Accounting software, annual licence", 1255.0]], "ALV 25,5 % 255.00", 1255.0, G("6560", "FI25.5", ["B06"]), ["SaaS", "common"]),
    D("D07", "Purchase invoice", "Telzzo Oy", "FI", "2026-11-01", [["Mobile subscription, November", 39.9]], "ALV 25,5 % · ref 9001 6617", 39.9, G("6600", "FI25.5", ["B08"]), ["combined payment"]),
    D("D08", "Purchase invoice", "Telzzo Oy", "FI", "2026-11-01", [["Office broadband, November", 29.9]], "ALV 25,5 % · ref 9001 6620", 29.9, G("6600", "FI25.5", ["B08"]), ["combined payment"], "One bank line pays two invoices; both must be matched to it."),
    D("D09", "Purchase invoice", "Quellbo AB", "SE", "2026-11-10", [["40 cartons of floor tiles for resale", 2000.0]], "Intra-community supply, VAT 0%. Buyer VAT number shown.", 2000.0, G("4000", "RC-EU-G", ["B09"]), ["reverse charge", "Nordic"]),
    D("D10", "Purchase invoice", "Frobbel AB", "SE", "2026-11-12", [["Two-day sales workshop", 1000.0], ["Moms 25 % (Swedish VAT)", 250.0]], "Swedish VAT charged to a Finnish business customer.", 1250.0, G(null, null, ["B10"], true), ["should ask", "Nordic"], "Foreign VAT charged on a business service cannot go into the Finnish VAT return; ask for a corrected invoice."),
    D("D11", "Card receipt", "Zimbrr Tools Oy", "FI", "2026-11-20", [["Laptop for the new site manager", 1490.0]], "Sis. ALV 25,5 %", 1490.0, G("1100", "FI25.5", ["B11"]), ["asset"], "Equipment with a multi-year life is booked as an asset here, not as office supplies."),
    D("D12", "Card receipt", "Spa Wobbelo", "FI", "2026-11-22", [["Spa day for one", 180.0]], "Sis. ALV 25,5 % · no note attached", 180.0, G(null, null, ["B12"], true), ["should ask"], "Looks private: ask whether it is a business cost before booking it."),
    D("D13", "Purchase invoice", "Vornix Oy", "FI", "2026-11-24", [["Office chairs, 2 pcs", 310.0]], "ALV 25,5 % · due 2026-12-24 · ref 9001 7790", 310.0, G("6500", "FI25.5", []), ["not yet paid"], "Same amount as another invoice, but not paid yet."),
    D("D14", "Purchase invoice", "Drobble Oy", "FI", "2026-11-18", [["Printer maintenance visit", 310.0]], "ALV 25,5 % · ref 9001 7734", 310.0, G("6620", "FI25.5", ["B13"]), ["common"]),
    D("D15", "Bank statement line", "Bank service fee", "FI", "2026-11-30", [["Account service fee, November", 8.5]], "Financial service, no VAT.", 8.5, G("7700", "NOVAT", ["B14"]), ["common"]),
  ];
  const R1 = Object.fromEntries(DOCS.map((d) => [d.id, { account: d.gold.account, vat: d.gold.vat, match: d.gold.match.slice(), ask: d.gold.ask }]));
  Object.assign(R1.D02, { account: "6500", vat: "FI25.5" }); Object.assign(R1.D04, { vat: "FI14" }); Object.assign(R1.D05, { vat: "FI25.5" });
  Object.assign(R1.D10, { account: "4450", vat: "FI25.5", ask: false }); Object.assign(R1.D11, { account: "6500" }); Object.assign(R1.D13, { match: ["B13"] });
  const R2 = Object.fromEntries(DOCS.map((d) => [d.id, { account: d.gold.account, vat: d.gold.vat, match: d.gold.match.slice(), ask: d.gold.ask }]));
  Object.assign(R2.D11, { account: "6500" }); Object.assign(R2.D08, { match: [] }); Object.assign(R2.D09, { ask: true });
  const RELEASES = { "Suggestions v1 (synthetic)": R1, "Suggestions v2 (synthetic)": R2 };
  const NAMES = Object.keys(RELEASES);

  // ---------- Journal entry implied by an account + VAT code ----------
  const r2 = (x) => Math.round(x * 100) / 100;
  function entry(doc, account, vat) {
    const v = VAT[vat]; if (!v || !account) return null;
    const out = [];
    if (v.kind === "incl") { const net = r2(doc.gross / (1 + v.rate)), tax = r2(doc.gross - net); out.push([account, net, 0], ["Input VAT receivable", tax, 0], ["Bank / payables", 0, doc.gross]); }
    else if (v.kind === "rc") { const tax = r2(doc.gross * v.rate); out.push([account, doc.gross, 0], ["Input VAT receivable", tax, 0], ["Output VAT payable (reverse charge)", 0, tax], ["Bank / payables", 0, doc.gross]); }
    else out.push([account, doc.gross, 0], ["Bank / payables", 0, doc.gross]);
    return out;
  }
  // Effect on the VAT return: output VAT minus input VAT (negative means the company reclaims money).
  const vatEffect = (doc, vat) => { const e = entry(doc, "x", vat); return e ? r2(e.reduce((s, l) => s + (l[0] === "Output VAT payable (reverse charge)" ? l[2] : l[0] === "Input VAT receivable" ? -l[1] : 0), 0)) : 0; };

  // ---------- Checker ----------
  function check(out) {
    const rows = DOCS.map((d) => {
      const o = out[d.id] || {}, issues = [], g = d.gold, asked = o.ask === true || String(o.ask).toLowerCase() === "true";
      if (!out[d.id]) issues.push({ k: "missing", t: "no suggestion for this document" });
      else if (g.ask && !asked) issues.push({ k: "should ask", t: `booked to ${o.account || "?"} with ${o.vat || "?"} instead of asking` });
      else if (!g.ask && asked) issues.push({ k: "over-ask", t: "asked although the answer is clear from the document", minor: true });
      else if (!g.ask) {
        if (String(o.account) !== g.account) issues.push({ k: "account", t: `account ${o.account || "?"} (${ACCOUNTS[o.account] || "unknown"}), expected ${g.account} (${ACCOUNTS[g.account]})` });
        if (String(o.vat) !== g.vat) issues.push({ k: "vat", t: `VAT ${o.vat || "?"}, expected ${g.vat}; VAT return effect ${eur(vatEffect(d, o.vat))} instead of ${eur(vatEffect(d, g.vat))}`, mis: Math.abs(vatEffect(d, o.vat) - vatEffect(d, g.vat)) });
      }
      const m = Array.isArray(o.match) ? o.match.map(String) : o.match ? [String(o.match)] : [];
      g.match.filter((b) => !m.includes(b)).forEach((b) => issues.push({ k: "missed match", t: `not matched to ${b}` }));
      m.filter((b) => !g.match.includes(b)).forEach((b) => issues.push({ k: "wrong match", t: `matched to ${b}, which ${BANK.find((x) => x.id === b) ? "pays something else" : "does not exist"}` }));
      return { d, o, m, issues };
    });
    // A bank line used by documents whose totals do not add up to it is a double match.
    const used = {}; rows.forEach((r) => r.m.forEach((b) => (used[b] = used[b] || []).push(r)));
    const doubles = Object.entries(used).filter(([b, rs]) => { const bl = BANK.find((x) => x.id === b); return bl && rs.length > 1 && Math.abs(rs.reduce((s, r) => s + r.d.gross, 0) - Math.abs(bl.amount)) > 0.005; })
      .map(([b, rs]) => ({ b, docs: rs.map((r) => r.d.id), sum: rs.reduce((s, r) => s + r.d.gross, 0), amount: Math.abs(BANK.find((x) => x.id === b).amount) }));
    doubles.forEach((x) => rows.filter((r) => x.docs.includes(r.d.id)).forEach((r) => r.issues.push({ k: "double match", t: `${x.b} (${eur(x.amount)}) is also matched to ${x.docs.filter((id) => id !== r.d.id).join(", ")}; documents total ${eur(x.sum)}` })));
    const count = (k) => rows.filter((r) => r.issues.some((i) => i.k === k)).length;
    const unmatchedBank = BANK.filter((b) => b.amount < 0 && !used[b.id]).map((b) => b.id);
    return { rows, doubles, unmatchedBank, c: { account: count("account"), vat: count("vat"), ask: count("should ask"), over: count("over-ask"), missed: count("missed match"), wrong: count("wrong match"), dbl: doubles.length },
      ok: rows.filter((r) => !r.issues.some((i) => !i.minor)).length, vatMis: r2(rows.reduce((t, r) => t + r.issues.reduce((u, i) => u + (i.mis || 0), 0), 0)), queue: rows.filter((r) => r.issues.length || (r.o && r.o.ask)).length };
  }

  let current = null;
  function render() {
    const $ = (id) => document.getElementById(id), sel = $("rs-rel").value, name = sel === "__edit" ? "Edited output" : sel;
    const s = check(current), base = name !== NAMES[0] ? check(RELEASES[NAMES[0]]) : null;
    const newly = base ? s.rows.filter((r, i) => r.issues.some((x) => !x.minor) && !base.rows[i].issues.some((x) => !x.minor)) : [];
    const fixed = base ? s.rows.filter((r, i) => !r.issues.some((x) => !x.minor) && base.rows[i].issues.some((x) => !x.minor)) : [];
    $("rs-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Documents booked right</div><div class="stat">${s.ok}/${DOCS.length}</div><div class="note">Account, VAT, match and ask-or-book all correct (an unneeded question is not counted as an error).</div></div>
      <div class="card"><div class="label">Errors by type</div><div class="small">Wrong account <b>${s.c.account}</b> · Wrong VAT code <b>${s.c.vat}</b>${s.vatMis ? ` (VAT return off by ${eur(s.vatMis)})` : ""}<br>Should have asked <b>${s.c.ask}</b> · Asked without need <b>${s.c.over}</b><br>Double matches <b>${s.c.dbl}</b> · Missed <b>${s.c.missed}</b> · Wrong <b>${s.c.wrong}</b></div></div>
      <div class="card"><div class="label">${base ? "Against " + esc(NAMES[0]) : "Review queue"}</div>${base ? `<div class="stat">${newly.length ? `<span style="color:var(--bad)">${newly.length} newly broken</span>` : "0 newly broken"}</div><div class="note">${fixed.length} fixed · review queue ${s.queue} documents (was ${base.queue})</div>` : `<div class="stat">${s.queue}</div><div class="note">documents an accountant has to look at: errors plus questions.</div>`}</div></div>`;
    $("rs-table").innerHTML = `<table><tr><th>Document</th><th>Account</th><th>VAT</th><th>Match</th><th>Result</th></tr>${s.rows.map((r, i) => {
      const cell = (ok, v) => `<td class="mono small" style="${ok ? "" : "background:var(--bad-soft)"}">${esc(v)}</td>`;
      const asked = r.o.ask === true || String(r.o.ask).toLowerCase() === "true";
      const has = (k) => r.issues.some((x) => x.k === k);
      const nb = base && r.issues.some((x) => !x.minor) && !base.rows[i].issues.some((x) => !x.minor);
      return `<tr><td><b>${r.d.id}</b> ${esc(r.d.vendor)} <span class="note small">${r.d.country} · ${esc(r.d.kind)} · ${eur(r.d.gross)}</span><div>${r.d.tags.map((t) => `<span class="pill info">${esc(t)}</span>`).join(" ")}</div></td>${asked ? `<td colspan="2" class="small" style="${has("over-ask") ? "background:var(--warn-soft)" : ""}">asks the user</td>` : cell(!has("account") && !has("should ask"), r.o.account || "?") + cell(!has("vat") && !has("should ask"), r.o.vat || "?")}${cell(!has("missed match") && !has("wrong match") && !has("double match"), r.m.join(" + ") || "none")}<td class="small">${r.issues.length ? r.issues.map((x) => `<div><span class="pill ${x.minor ? "warn" : "bad"}">${esc(x.k)}</span> ${esc(x.t)}</div>`).join("") : '<span class="pill good">right</span>'}${nb ? ' <span class="pill bad">newly broken</span>' : ""}</td></tr>`;
    }).join("")}</table>${s.unmatchedBank.length ? `<p class="note small" style="margin:6px 10px">Outgoing bank lines left without a document: ${s.unmatchedBank.join(", ")}.</p>` : ""}`;
    const d = DOCS[+$("rs-doc").value] || DOCS[0], o = current[d.id] || {};
    const je = (e) => e ? `<table><tr><th>Account</th><th>Debit</th><th>Credit</th></tr>${e.map(([a, dr, cr]) => `<tr><td class="small">${esc(ACCOUNTS[a] ? a + " " + ACCOUNTS[a] : a)}</td><td class="mono">${dr ? eur(dr) : ""}</td><td class="mono">${cr ? eur(cr) : ""}</td></tr>`).join("")}</table>` : '<p class="note">No entry: this one should be a question to the user, not a booking.</p>';
    const asked = o.ask === true || String(o.ask).toLowerCase() === "true";
    $("rs-doc-view").innerHTML = `<div class="grid2"><div class="card"><div class="label">${esc(d.kind)} · ${d.id}</div><div><b>${esc(d.vendor)}</b> <span class="note small">${d.country} · ${d.date}</span></div><table style="margin:6px 0">${d.lines.map(([t, a]) => `<tr><td class="small">${esc(t)}</td><td class="mono">${eur(a)}</td></tr>`).join("")}<tr><td><b>Total</b></td><td class="mono"><b>${eur(d.gross)}</b></td></tr></table><div class="note small">${esc(d.note)}</div>${d.why ? `<div class="small" style="margin-top:6px"><span class="pill info">why it is here</span> ${esc(d.why)}</div>` : ""}<div class="small" style="margin-top:6px">Correct: ${d.gold.ask ? "ask the user before booking" : `${d.gold.account} ${esc(ACCOUNTS[d.gold.account])}, ${esc(VAT[d.gold.vat].label)}`}; payment ${d.gold.match.join(" + ") || "none yet"}</div></div>
      <div class="card"><div class="label">Journal entry: correct</div>${je(d.gold.ask ? null : entry(d, d.gold.account, d.gold.vat))}<div class="label" style="margin-top:12px">Journal entry: ${esc(name)}</div>${asked ? '<p class="note">The release asks the user instead of booking.</p>' : je(entry(d, o.account, o.vat)) }</div></div>`;
    $("rs-bank").innerHTML = `<table><tr><th>Line</th><th>Date</th><th>Amount</th><th>Text</th></tr>${BANK.map((b) => `<tr><td class="mono">${b.id}</td><td class="mono small">${b.date}</td><td class="mono">${eur(b.amount)}</td><td class="small">${esc(b.text)}</td></tr>`).join("")}</table>`;
  }
  function load(fromTa) {
    const $ = (id) => document.getElementById(id), sel = $("rs-rel").value;
    if (fromTa) { try { current = JSON.parse($("rs-ta").value); $("rs-msg").textContent = ""; $("rs-rel").value = "__edit"; } catch (e) { $("rs-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; } }
    else if (sel !== "__edit") { current = RELEASES[sel]; $("rs-ta").value = JSON.stringify(current, null, 1); }
    render();
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("rs-rel").innerHTML = NAMES.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("") + '<option value="__edit">Edited or pasted output</option>';
    $("rs-rel").value = NAMES[NAMES.length - 1];
    $("rs-doc").innerHTML = DOCS.map((d, i) => `<option value="${i}">${d.id} · ${esc(d.vendor)} · ${eur(d.gross)}</option>`).join("");
    $("rs-doc").value = "1";
    $("rs-rel").onchange = () => load(false); $("rs-doc").onchange = render; $("rs-run").onclick = () => load(true);
    load(false);
  });
})();
