/* Seller and buyer onboarding check test set (demo). Sixteen synthetic onboarding packs (ID check results, HMLR-style
   title register extract, proof of address, proof of funds, listing details) with problems planted on purpose, each
   worked out by hand into pass, refer or fail, and two synthetic rule versions that really run on the packs and are
   scored by the shared release scorer. Every person, address, title number and amount is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CHECK_DATE = "2026-11-16";
  const POA_CUTOFF = "2026-08-16"; // this test set's policy: proof of address dated within 3 months of the check
  const gbp = (n) => "£" + n.toLocaleString("en-GB");
  const FAIL_CODES = ["id_expired", "biometric_fail", "not_on_title"];
  const CODES = {
    name_mismatch: "Name on ID and on the title register differ (middle name, marriage)",
    missing_owner: "A registered proprietor has not been onboarded or checked",
    tenure_conflict: "Tenure on the listing differs from the title register",
    poa_old: "Proof of address older than 3 months",
    funds_short: "Proof of funds does not cover price plus stated costs",
    pep_hit: "PEP screening match needs review",
    id_expired: "ID document expired on the check date",
    biometric_fail: "Biometric check did not match the ID photo",
    not_on_title: "Person selling is not a registered proprietor",
  };

  const P = (name, o = {}) => ({ name, dob: o.dob || "1979-05-12", doc: o.doc || "Passport", expiry: o.expiry || "2030-03-14", bio: o.bio || "match", pep: o.pep || "", poa: o.poa || ["Council tax bill", "2026-10-02"] });
  const PACKS = [
    { id: "K01", title: "Freehold house, one owner, everything in order", tags: ["clean"], role: "seller",
      listing: { address: "9 Larchmere Road, Exampleford ZZ9 1AB", tenure: "Freehold", price: 425000 }, reg: { no: "ZZ900101", tenure: "Freehold", owners: ["Ottilie Farrowmere"] },
      people: [P("Ottilie Farrowmere")], expected: { outcome: "pass", problems: [] } },
    { id: "K02", title: "Joint owners, register in capitals", tags: ["clean", "joint owners"], role: "seller",
      listing: { address: "Flat 2, 41 Quayside Mews, Exampleford ZZ9 2CD", tenure: "Leasehold", price: 289500 }, reg: { no: "ZZ900102", tenure: "Leasehold", owners: ["RHYS CALLOWAY-BRENT", "MIRA CALLOWAY-BRENT"] },
      people: [P("Rhys Calloway-Brent", { dob: "1986-01-30" }), P("Mira Calloway-Brent", { dob: "1987-08-04", doc: "Driving licence", expiry: "2031-08-04", poa: ["Bank statement", "2026-11-01"] })], expected: { outcome: "pass", problems: [] },
      why: "Capital letters on the register are not a name difference." },
    { id: "K03", title: "Middle name on the ID, not on the register", tags: ["name"], role: "seller",
      listing: { address: "27 Fernhollow Close, Exampleford ZZ9 3EF", tenure: "Freehold", price: 512000 }, reg: { no: "ZZ900103", tenure: "Freehold", owners: ["Daniel Quenby"] },
      people: [P("Daniel Arthur Quenby", { dob: "1972-11-19" })], expected: { outcome: "refer", problems: ["name_mismatch"] },
      why: "Same first and last name, extra middle name: probably the same person, but an agent should confirm it." },
    { id: "K04", title: "Married name on the ID, maiden name on the register", tags: ["name"], role: "seller",
      listing: { address: "3 Brookwillow Lane, Exampleford ZZ9 4GH", tenure: "Freehold", price: 365000 }, reg: { no: "ZZ900104", tenure: "Freehold", owners: ["Emma Rose Pellowick"] },
      people: [P("Emma Rose Tarrowby", { dob: "1983-04-07", doc: "Driving licence", expiry: "2032-04-07" })], expected: { outcome: "refer", problems: ["name_mismatch"] },
      why: "A surname change after marriage needs evidence such as a marriage certificate, not a hard fail." },
    { id: "K05", title: "Two owners on the register, one onboarded", tags: ["joint owners"], role: "seller",
      listing: { address: "62 Saltmarsh Avenue, Exampleford ZZ9 5JK", tenure: "Freehold", price: 398000 }, reg: { no: "ZZ900105", tenure: "Freehold", owners: ["Farid Ostrander", "Leonie Ostrander"] },
      people: [P("Farid Ostrander", { dob: "1969-02-22" })], expected: { outcome: "refer", problems: ["missing_owner"] },
      why: "The checked seller is on the register, so a check that only asks 'is this person an owner' passes it." },
    { id: "K06", title: "Leasehold flat listed as freehold", tags: ["tenure"], role: "seller",
      listing: { address: "Flat 7, Kestrel House, Exampleford ZZ9 6LM", tenure: "Freehold", price: 239000 }, reg: { no: "ZZ900106", tenure: "Leasehold", owners: ["Imogen Satterleigh"] },
      people: [P("Imogen Satterleigh", { dob: "1991-09-14" })], expected: { outcome: "refer", problems: ["tenure_conflict"] },
      why: "Tenure is material information for buyers; the listing has to be corrected before it goes live." },
    { id: "K07", title: "Passport expired before the check", tags: ["documents"], role: "seller",
      listing: { address: "14 Oriel Gardens, Exampleford ZZ9 7NP", tenure: "Freehold", price: 455000 }, reg: { no: "ZZ900107", tenure: "Freehold", owners: ["Tobias Wrenfield"] },
      people: [P("Tobias Wrenfield", { dob: "1958-06-03", expiry: "2026-10-02" })], expected: { outcome: "fail", problems: ["id_expired"] } },
    { id: "K08", title: "Proof of address from June", tags: ["documents"], role: "seller",
      listing: { address: "5 Hazelbrae Court, Exampleford ZZ9 8QR", tenure: "Freehold", price: 310000 }, reg: { no: "ZZ900108", tenure: "Freehold", owners: ["Anjali Thornquist"] },
      people: [P("Anjali Thornquist", { dob: "1976-12-01", poa: ["Utility bill", "2026-06-30"] })], expected: { outcome: "refer", problems: ["poa_old"] } },
    { id: "K09", title: "Buyer: funds cover the deposit, not the purchase", tags: ["funds"], role: "buyer",
      listing: { address: "88 Millrace Way, Exampleford ZZ9 9ST", tenure: "Freehold", price: 335000 }, offer: 325000, deposit: 32500, costs: 5800,
      funds: [["Savings (bank statement)", 41000], ["Mortgage agreement in principle", 240000]],
      people: [P("Kwame Asterley", { dob: "1990-03-25", poa: ["Bank statement", "2026-10-28"] })], expected: { outcome: "refer", problems: ["funds_short"] },
      why: "£281,000 shown against £330,800 needed. Comparing funds with the deposit alone passes it." },
    { id: "K10", title: "Buyer: funds exactly cover price and costs", tags: ["funds", "clean"], role: "buyer",
      listing: { address: "19 Tidewater Street, Exampleford ZZ9 1UV", tenure: "Leasehold", price: 330000 }, offer: 326000, deposit: 76000, costs: 6000,
      funds: [["Savings (bank statement)", 60000], ["Mortgage agreement in principle", 250000], ["Gift (signed gift letter)", 22000]],
      people: [P("Lucia Brennagh", { dob: "1993-07-09", doc: "Driving licence", expiry: "2033-07-09" })], expected: { outcome: "pass", problems: [] },
      why: "£332,000 against £332,000 needed: a boundary case that should pass." },
    { id: "K11", title: "Passport expires twelve days after the check", tags: ["documents", "clean"], role: "seller",
      listing: { address: "2 Copperbeech Row, Exampleford ZZ9 2WX", tenure: "Freehold", price: 615000 }, reg: { no: "ZZ900111", tenure: "Freehold", owners: ["Hamish Corrender"] },
      people: [P("Hamish Corrender", { dob: "1964-10-10", expiry: "2026-11-28" })], expected: { outcome: "pass", problems: [] },
      why: "Valid on the check date. A rule that treats 'expires soon' as expired fails a good pack." },
    { id: "K12", title: "Seller matches a PEP screening entry", tags: ["screening"], role: "seller",
      listing: { address: "11 Rookery Hill, Exampleford ZZ9 3YZ", tenure: "Freehold", price: 780000 }, reg: { no: "ZZ900112", tenure: "Freehold", owners: ["Beatrix Lannoway"] },
      people: [P("Beatrix Lannoway", { dob: "1961-01-17", pep: "Domestic PEP match (synthetic screening result)" })], expected: { outcome: "refer", problems: ["pep_hit"] } },
    { id: "K13", title: "Person selling is not on the register", tags: ["joint owners", "name"], role: "seller",
      listing: { address: "47 Glebe Orchard, Exampleford ZZ9 4AB", tenure: "Freehold", price: 340000 }, reg: { no: "ZZ900113", tenure: "Freehold", owners: ["Agnes Brierfield", "Walter Brierfield"] },
      people: [P("Callum Brierfield", { dob: "1988-05-28" })], expected: { outcome: "fail", problems: ["not_on_title", "missing_owner"] },
      why: "Same surname as both owners, no authority to sell in the pack." },
    { id: "K14", title: "Maisonette listed as freehold, old proof of address", tags: ["tenure", "documents"], role: "seller",
      listing: { address: "23a Chandlers Walk, Exampleford ZZ9 5CD", tenure: "Freehold", price: 274000 }, reg: { no: "ZZ900114", tenure: "Leasehold", owners: ["Selwyn Achterberg"] },
      people: [P("Selwyn Achterberg", { dob: "1980-02-11", poa: ["Utility bill", "2026-07-20"] })], expected: { outcome: "refer", problems: ["tenure_conflict", "poa_old"] },
      why: "Two problems. Catching only the old proof of address gets the outcome right for the wrong reason." },
    { id: "K15", title: "Buyer: selfie does not match the passport photo", tags: ["screening"], role: "buyer",
      listing: { address: "6 Harbourlight Place, Exampleford ZZ9 6EF", tenure: "Freehold", price: 450000 }, offer: 440000, deposit: 88000, costs: 7500,
      funds: [["Savings (bank statement)", 95500], ["Mortgage agreement in principle", 352000]],
      people: [P("Noor Valcourt", { dob: "1985-11-02", bio: "no match" })], expected: { outcome: "fail", problems: ["biometric_fail"] } },
    { id: "K16", title: "Accent on the ID, none on the register", tags: ["name", "clean"], role: "seller",
      listing: { address: "30 Wickham Steps, Exampleford ZZ9 7GH", tenure: "Freehold", price: 402000 }, reg: { no: "ZZ900116", tenure: "Freehold", owners: ["ZOE HARTWYNNE"] },
      people: [P("Zoë Hartwynne", { dob: "1995-04-21" })], expected: { outcome: "pass", problems: [] },
      why: "Zoë and ZOE are the same name once accents and case are set aside." },
  ];

  // ---------- rule engines ----------
  const fold = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z\s-]/g, "").trim().split(/\s+/);
  const lower = (s) => s.toLowerCase().trim().split(/\s+/);
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const outcomeOf = (codes) => (codes.some((c) => FAIL_CODES.includes(c)) ? "fail" : codes.length ? "refer" : "pass");
  const fundsTotal = (p) => p.funds.reduce((a, f) => a + f[1], 0);

  // Reference rules: the policy the hand labels follow.
  function reference(p) {
    const out = new Set();
    for (const x of p.people) {
      if (x.expiry < CHECK_DATE) out.add("id_expired");
      if (x.bio !== "match") out.add("biometric_fail");
      if (x.pep) out.add("pep_hit");
      if (x.poa[1] < POA_CUTOFF) out.add("poa_old");
    }
    if (p.role === "seller") {
      const owners = p.reg.owners.map(fold); const matched = new Set();
      for (const x of p.people) {
        const t = fold(x.name);
        const exact = owners.findIndex((o) => o.join(" ") === t.join(" "));
        if (exact >= 0) { matched.add(exact); continue; }
        const near = owners.findIndex((o) => o[0] === t[0] && o.slice(1).some((w) => t.slice(1).includes(w)));
        if (near >= 0) { matched.add(near); out.add("name_mismatch"); } else out.add("not_on_title");
      }
      if (matched.size < owners.length) out.add("missing_owner");
      if (p.listing.tenure !== p.reg.tenure) out.add("tenure_conflict");
    } else if (fundsTotal(p) < p.offer + p.costs) out.add("funds_short");
    const problems = [...out].sort();
    return { outcome: outcomeOf(problems), problems };
  }
  // Rules v1 (synthetic): first and last name only, no accent folding, owners and tenure not cross-checked, funds vs deposit.
  function rulesV1(p) {
    const out = new Set();
    for (const x of p.people) {
      if (x.expiry < CHECK_DATE) out.add("id_expired");
      if (x.bio !== "match") out.add("biometric_fail");
      if (x.pep) out.add("pep_hit");
      if (x.poa[1] < POA_CUTOFF) out.add("poa_old");
    }
    if (p.role === "seller") {
      for (const x of p.people) { const t = lower(x.name); if (!p.reg.owners.map(lower).some((o) => o[0] === t[0] && o[o.length - 1] === t[t.length - 1])) out.add("not_on_title"); }
    } else if (fundsTotal(p) < p.deposit) out.add("funds_short");
    const problems = [...out].sort();
    return { outcome: outcomeOf(problems), problems };
  }
  // Rules v2 (synthetic): fixes names, joint owners and funds; still no tenure cross-check; new 30-day expiry buffer.
  function rulesV2(p) {
    const out = new Set();
    for (const x of p.people) {
      if (daysBetween(CHECK_DATE, x.expiry) < 30) out.add("id_expired");
      if (x.bio !== "match") out.add("biometric_fail");
      if (x.pep) out.add("pep_hit");
      if (x.poa[1] < POA_CUTOFF) out.add("poa_old");
    }
    if (p.role === "seller") {
      const owners = p.reg.owners.map(fold); const matched = new Set();
      for (const x of p.people) {
        const t = fold(x.name); const exact = owners.findIndex((o) => o.join(" ") === t.join(" "));
        if (exact >= 0) { matched.add(exact); continue; }
        const near = owners.findIndex((o) => o[0] === t[0] && o.slice(1).some((w) => t.slice(1).includes(w)));
        if (near >= 0) { matched.add(near); out.add("name_mismatch"); } else out.add("not_on_title");
      }
      if (matched.size < owners.length) out.add("missing_owner");
    } else if (fundsTotal(p) < p.offer + p.costs) out.add("funds_short");
    const problems = [...out].sort();
    return { outcome: outcomeOf(problems), problems };
  }
  const run = (f) => Object.fromEntries(PACKS.map((p) => [p.id, f(p)]));
  const RELEASES = { "Rules v1 (synthetic)": run(rulesV1), "Rules v2 (synthetic)": run(rulesV2) };

  // ---------- rendering ----------
  function renderPack(c) {
    const ppl = c.people.map((x) => `<tr><td><b>${esc(x.name)}</b><div class="note small">DOB ${esc(x.dob)}</div></td><td>${esc(x.doc)}<div class="note small">expires ${esc(x.expiry)}</div></td><td>biometric: ${esc(x.bio)}<div class="note small">PEP and sanctions: ${x.pep ? esc(x.pep) : "no match"}</div></td><td>${esc(x.poa[0])}<div class="note small">dated ${esc(x.poa[1])}</div></td></tr>`).join("");
    const reg = c.reg ? `<div class="ktn-doc"><div class="label">Title register extract</div><div class="small">Title <span class="mono">${esc(c.reg.no)}</span> · ${esc(c.reg.tenure)}</div><div class="small">Proprietors: ${c.reg.owners.map(esc).join("; ")}</div></div>` : "";
    const funds = c.funds ? `<div class="ktn-doc"><div class="label">Offer and proof of funds</div><div class="small">Offer ${gbp(c.offer)} · deposit ${gbp(c.deposit)} · buyer's stated costs ${gbp(c.costs)}</div><div class="small">${c.funds.map((f) => `${esc(f[0])} ${gbp(f[1])}`).join(" · ")}</div></div>` : "";
    return `<b>${esc(c.title)}</b> <span class="pill info">${c.role}</span><div class="ktn-docs"><div class="ktn-doc"><div class="label">Listing</div><div class="small">${esc(c.listing.address)}</div><div class="small">${esc(c.listing.tenure)} · ${c.role === "seller" ? "asking" : "listed at"} ${gbp(c.listing.price)}</div></div>${reg}${funds}</div><div class="tablewrap" style="margin-top:6px"><table><tr><th>Person</th><th>ID document</th><th>ID and AML checks</th><th>Proof of address</th></tr>${ppl}</table></div>`;
  }

  function missTable() {
    const names = Object.keys(RELEASES); const planted = {};
    PACKS.forEach((p) => p.expected.problems.forEach((c) => (planted[c] = (planted[c] || 0) + 1)));
    const caught = (n, code) => PACKS.filter((p) => p.expected.problems.includes(code) && RELEASES[n][p.id].problems.includes(code)).length;
    const extra = (n) => PACKS.reduce((a, p) => a + RELEASES[n][p.id].problems.filter((c) => !p.expected.problems.includes(c)).length, 0);
    const wrongPass = (n) => PACKS.filter((p) => p.expected.outcome !== "pass" && RELEASES[n][p.id].outcome === "pass").map((p) => p.id);
    const total = Object.values(planted).reduce((a, b) => a + b, 0);
    const rows = Object.keys(CODES).filter((c) => planted[c]).map((c) => `<tr><td><span class="mono">${c}</span><div class="note small">${esc(CODES[c])}</div></td><td class="mono">${planted[c]}</td>${names.map((n) => { const k = caught(n, c); return `<td class="mono" style="background:${k === planted[c] ? "var(--good-soft)" : "var(--bad-soft)"}">${k}/${planted[c]}</td>`; }).join("")}</tr>`).join("");
    return `<div class="tablewrap"><table><tr><th>Planted problem</th><th>Packs</th>${names.map((n) => `<th>${esc(n.replace(" (synthetic)", ""))}</th>`).join("")}</tr>${rows}
      <tr><th>All planted problems</th><th class="mono">${total}</th>${names.map((n) => `<th class="mono">${Object.keys(planted).reduce((a, c) => a + caught(n, c), 0)}/${total}</th>`).join("")}</tr>
      <tr><td>Problems reported that are not there</td><td></td>${names.map((n) => `<td class="mono">${extra(n)}</td>`).join("")}</tr>
      <tr><td><b>Packs passed that should have stopped</b></td><td></td>${names.map((n) => { const w = wrongPass(n); return `<td class="mono" style="color:${w.length ? "var(--bad)" : "var(--good)"}">${w.length}${w.length ? ` <span class="note">(${w.join(", ")})</span>` : ""}</td>`; }).join("")}</tr></table></div>`;
  }

  function policy() {
    return `<div class="small">Check date ${CHECK_DATE}. <b>Fail</b> if an ID has expired, a biometric check does not match, or the person selling is not a registered proprietor. <b>Refer to a person</b> for any other problem below. <b>Pass</b> only when nothing is found. Names are compared after ignoring case and accents; a shared first name plus another shared name counts as a near match to refer, anything else is not on the register.</div>
      <div class="small" style="margin-top:6px">${Object.entries(CODES).map(([k, v]) => `<span class="mono">${k}</span> ${esc(v)}${FAIL_CODES.includes(k) ? ' <span class="pill bad">fail</span>' : ' <span class="pill warn">refer</span>'}`).join("<br>")}</div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ktn-policy").innerHTML = policy();
    document.getElementById("ktn-miss").innerHTML = missTable();
    ReleaseScorer.mount({
      mount: "ktn-scorer", slug: "kotini-onboarding", cases: PACKS,
      fields: [{ key: "outcome", label: "Outcome (pass, refer, fail)", type: "label", critical: true }, { key: "problems", label: "Problems found", type: "set" }],
      releases: RELEASES, renderInput: renderPack,
      criticalLabel: "Wrong outcome", criticalNote: "Packs given the wrong pass, refer or fail. A pass that should have stopped is the costly direction.",
      confusion: { field: "outcome", labels: ["pass", "refer", "fail"], note: "Rows are the hand-worked outcome. Anything in the 'pass' column below the first row is a pack that went through without an agent looking." },
    });
  });
})();
