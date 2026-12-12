/* Practice record check set (demo). Three small synthetic spreadsheets from a doula practice (clients, visits,
   payments) with a re-typed client, two clients who share a name, a changed surname, a missing birth date, a visit with
   no date, a duplicated visit row, a part payment and a payment nobody can match. A reconciler works out what should
   happen to every row (create, merge, import or skip), which client it belongs to and which flag it needs, and two
   synthetic import releases are scored row by row with the shared scorer. Names, dates and amounts are invented;
   phone numbers use the 555-01xx range. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CLIENTS = [
    { id: "R1", name: "Amara Lind", dob: "1994-05-12", phone: "555-0101", due: "2027-04-20", tags: ["clean"] },
    { id: "R2", name: "amara lind ", dob: "1994-05-12", phone: "(555) 0101", due: "2027-04-20", tags: ["duplicate client"], why: "The same client typed again with different case, a trailing space and another phone format." },
    { id: "R3", name: "Bea Castell", dob: "1990-11-02", phone: "555-0102", due: "2027-05-02", tags: ["clean"] },
    { id: "R4", name: "Bea Castell", dob: "1988-03-17", phone: "555-0109", due: "2027-03-28", tags: ["same name, different client"], why: "Same name, different birth date and phone: two people." },
    { id: "R5", name: "Cleo Marsh", dob: "1996-07-30", phone: "555-0103", due: "2027-02-11", tags: ["clean"] },
    { id: "R6", name: "Cleo Marsh-Ward", dob: "1996-07-30", phone: "555 0103", due: "2027-02-11", tags: ["duplicate client"], why: "New surname, same birth date and phone." },
    { id: "R7", name: "Dina Rowe", dob: "", phone: "555-0104", due: "2027-02-01", tags: ["missing birth date"] },
  ];
  const VISITS = [
    { id: "V1", client: "Amara Lind", dob: "1994-05-12", date: "2027-02-03", type: "prenatal visit", fee: 120, tags: ["clean"] },
    { id: "V2", client: "Amara Lind", dob: "1994-05-12", date: "", type: "prenatal visit", fee: 120, tags: ["missing date"], why: "Dropping it loses a billable visit; it should come in with a flag." },
    { id: "V3", client: "Bea Castell", dob: "1988-03-17", date: "2027-02-08", type: "prenatal visit", fee: 150, tags: ["same name, different client"] },
    { id: "V4", client: "Cleo Marsh-Ward", dob: "1996-07-30", date: "2027-02-10", type: "birth support", fee: 1200, tags: ["duplicate client"] },
    { id: "V5", client: "Dina Rowe", dob: "", date: "2027-02-14", type: "postpartum visit", fee: 150, tags: ["clean"] },
    { id: "V6", client: "Amara Lind", dob: "1994-05-12", date: "2027-02-03", type: "prenatal visit", fee: 120, tags: ["duplicate visit"], why: "A copied row: importing it bills the same visit twice." },
  ];
  const PAYMENTS = [
    { id: "P1", payer: "Amara Lind", date: "2027-02-05", amount: 120, ref: "V1", tags: ["clean"] },
    { id: "P2", payer: "Cleo Marsh", date: "2027-02-12", amount: 1100, ref: "V4", tags: ["mismatched amount"], why: "Paid 1,100 against a 1,200 fee: someone has to follow up." },
    { id: "P3", payer: "B. Castell", date: "2027-02-20", amount: 150, ref: "V3", tags: ["same name, different client"] },
    { id: "P4", payer: "Dina Rowe", date: "2027-02-16", amount: 150, ref: "", tags: ["no reference"] },
    { id: "P5", payer: "E. Faro", date: "2027-02-18", amount: 200, ref: "", tags: ["unmatched payment"], why: "No client or visit fits; it must be held, not attached to someone." },
    { id: "P6", payer: "Amara Lind", date: "2027-02-25", amount: 120, ref: "V2", tags: ["missing date"] },
  ];
  const nm = (s) => String(s || "").toLowerCase().trim().replace(/\s+/g, " ");
  const ph = (s) => String(s || "").replace(/\D/g, "");
  // ---- the reconciler; bugs make it stand in for a faulty import release ----
  function reconcile(bugs) {
    bugs = bugs || {}; const out = {}, people = [];
    for (const r of CLIENTS) {
      const same = (p) => bugs.nameOnly ? p.names.has(nm(r.name))
        : r.dob ? p.dob === r.dob && (p.phones.has(ph(r.phone)) || p.names.has(nm(r.name))) : p.phones.has(ph(r.phone)) && p.names.has(nm(r.name));
      const p = people.find(same);
      const flag = !r.dob && !bugs.noDobFlag ? "missing dob" : "none";
      if (p) { p.names.add(nm(r.name)); p.phones.add(ph(r.phone)); out[r.id] = { action: "merge", client: p.id, flag }; }
      else { people.push({ id: "C-" + r.id, dob: r.dob, names: new Set([nm(r.name)]), phones: new Set([ph(r.phone)]) }); out[r.id] = { action: "create", client: "C-" + r.id, flag }; }
    }
    const find = (name, dob) => (bugs.nameOnly || !dob ? people.find((p) => p.names.has(nm(name))) : people.find((p) => p.names.has(nm(name)) && p.dob === dob)) || null;
    const seen = new Set(), visitOf = {};
    for (const v of VISITS) {
      const p = find(v.client, v.dob), key = p && v.date ? `${p.id}|${v.date}|${v.type}` : null;
      visitOf[v.id] = { client: p ? p.id : "none", fee: v.fee };
      if (!v.date) out[v.id] = bugs.dropMissingDate ? { action: "skip", client: p ? p.id : "none", flag: "none" } : { action: "import", client: p ? p.id : "none", flag: "missing date" };
      else if (key && seen.has(key) && !bugs.noVisitDedupe) out[v.id] = { action: "skip", client: p.id, flag: "duplicate visit" };
      else out[v.id] = { action: "import", client: p ? p.id : "none", flag: "none" };
      if (key) seen.add(key);
    }
    const paid = new Set();
    for (const pay of PAYMENTS) {
      let vid = pay.ref && visitOf[pay.ref] ? pay.ref : null;
      if (!vid) { const p = find(pay.payer, ""); vid = p ? Object.keys(visitOf).find((id) => visitOf[id].client === p.id && visitOf[id].fee === pay.amount && !paid.has(id) && out[id].action === "import") : null; }
      if (!vid) { out[pay.id] = { action: "import", client: "none", flag: "unmatched payment" }; continue; }
      paid.add(vid);
      out[pay.id] = { action: "import", client: visitOf[vid].client, flag: visitOf[vid].fee !== pay.amount && !bugs.noAmountCheck ? "amount mismatch" : "none" };
    }
    return out;
  }
  const GOLD = reconcile();
  const ROWS = [...CLIENTS.map((r) => ({ ...r, sheet: "clients" })), ...VISITS.map((r) => ({ ...r, sheet: "visits" })), ...PAYMENTS.map((r) => ({ ...r, sheet: "payments" }))];
  const CASES = ROWS.map((r) => ({ id: r.id, title: `${r.sheet} row ${r.id}`, tags: [r.sheet + " sheet", ...r.tags], why: r.why, row: r, expected: GOLD[r.id] }));
  const FIELDS = [
    { key: "action", label: "What happens to the row", type: "label", critical: true },
    { key: "client", label: "Client it belongs to", type: "label", critical: true },
    { key: "flag", label: "Flag for review", type: "label" },
  ];
  const RELEASES = {
    "Import v1 (synthetic)": reconcile({ nameOnly: true, dropMissingDate: true, noAmountCheck: true, noDobFlag: true }),
    "Import v2 (synthetic)": reconcile({ noAmountCheck: true, noVisitDedupe: true }),
  };
  const COLS = { clients: ["name", "dob", "phone", "due"], visits: ["client", "dob", "date", "type", "fee"], payments: ["payer", "date", "amount", "ref"] };
  const HEAD = { name: "Name", dob: "Birth date", phone: "Phone", due: "Due date", client: "Client", date: "Date", type: "Type", fee: "Fee", payer: "Payer", amount: "Amount", ref: "Visit ref" };
  const cell = (v) => (v === "" ? '<span class="pill warn">blank</span>' : esc(JSON.stringify(v).replace(/^"|"$/g, "").replace(/ $/, "␣")));
  const sheet = (name, rows) => `<div class="label" style="margin-top:8px">${name} sheet</div><div class="tablewrap"><table><tr><th>Row</th>${COLS[name].map((c) => `<th>${HEAD[c]}</th>`).join("")}</tr>${rows.map((r) => `<tr><td class="mono small">${r.id}</td>${COLS[name].map((c) => `<td class="small">${cell(r[c])}</td>`).join("")}</tr>`).join("")}</table></div>`;
  const renderInput = (c) => `<span class="small">${COLS[c.row.sheet].map((k) => `${HEAD[k]}: <b>${cell(c.row[k])}</b>`).join(" · ")}</span>`;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ok-sheets").innerHTML = sheet("clients", CLIENTS) + sheet("visits", VISITS) + sheet("payments", PAYMENTS)
      + `<ul class="small" style="margin:10px 0 0;padding-left:18px"><li>Clients: two rows are one person when the birth dates match and either the phone digits or the name (ignoring case and spaces) match; with no birth date, both must match. A merged row keeps the first row's client id and is flagged if its birth date is missing.</li><li>Visits: linked by name and birth date; a visit with no date is imported and flagged; a row with the same client, date and type as an earlier one is skipped as a duplicate.</li><li>Payments: linked through the visit reference, or by payer and amount when there is none; a payment below or above the fee is flagged; one with no match is imported with no client and flagged.</li></ul>
      <p class="note small">Scoring: a wrong action is a dropped or double-imported row, a wrong client is a wrong merge or link, and a wrong flag of “none” is a problem left unflagged.</p>`;
    ReleaseScorer.mount({ mount: "ok-scorer", slug: "okkanti-import-check", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Rows dropped or merged wrongly", criticalNote: "Wrong action or wrong client: the rows that turn into a missed visit or an unpaid claim.",
      confusion: { field: "flag", labels: ["none", "missing dob", "missing date", "duplicate visit", "amount mismatch", "unmatched payment"], note: "Off-diagonal cells in the “none” column are problems the import left unflagged." } });
  });
})();
