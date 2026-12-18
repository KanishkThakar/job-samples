/* Financial records extraction test set (demo). Fifteen synthetic household documents (mortgage and bank statements,
   life and home insurance, a savings bond, a pension letter, a property valuation) in different layouts, each labelled
   with the fields that matter, and two synthetic engine releases scored field by field with the shared ReleaseScorer.
   A findings step then derives the gaps, risks and deadlines an adviser would flag (rate above a reference rate,
   protection gap, due within the horizon, cover expired, valuation out of date) from the gold fields and from each
   release, and lists missed findings and false alarms. Households, providers, people and figures are invented;
   account and policy numbers start with 9. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ASOF = "2027-03-01";
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const money = (x) => "$" + Number(x).toLocaleString("en-US", { maximumFractionDigits: 0 });
  const nice = (iso) => { const d = new Date(iso + "T00:00:00Z"); return `${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]} ${d.getUTCFullYear()}`; };

  // ---------- Document layouts ----------
  const table = (head, rows, foot) => `<div class="et-doc"><div class="et-h">${head}</div><table>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>${foot ? `<div class="et-f">${foot}</div>` : ""}</div>`;
  const kv = (head, pairs, foot) => `<div class="et-doc"><div class="et-h">${head}</div><dl>${pairs.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>${foot ? `<div class="et-f">${foot}</div>` : ""}</div>`;
  const letter = (head, paras) => `<div class="et-doc et-letter"><div class="et-h">${head}</div>${paras.map((p) => `<p>${p}</p>`).join("")}</div>`;
  const cols = (head, left, right, foot) => `<div class="et-doc"><div class="et-h">${head}</div><div class="et-cols"><div>${left}</div><div>${right}</div></div>${foot ? `<div class="et-f">${foot}</div>` : ""}</div>`;

  // ---------- The test set: 15 documents from 5 households ----------
  const C = (id, hh, title, tags, doc, expected, why) => ({ id, hh, title, tags, doc, expected, why });
  const CASES = [
    C("D01", "H9101", "Annual mortgage statement, table layout", ["mortgage", "clean"],
      table("<b>Vexmoor Bank</b> · Annual mortgage statement · 1 Jan 2026 to 31 Dec 2026<br>Account 9-4471-0832 · Borrowers T. Arnesk and P. Arnesk",
        [["", "Amount"], ["Opening balance 1 Jan 2026", "$291,840.17"], ["Payments received (12)", "-$23,820.00"], ["Interest charged", "+$16,592.23"], ["<b>Closing balance 31 Dec 2026</b>", "<b>$284,612.40</b>"]],
        "Your rate: 5.60% fixed until 28 May 2027, then the standard variable rate. Monthly payment $1,985.00."),
      { doc_type: "mortgage statement", provider: "Vexmoor Bank", amount: 284612.4, rate: 5.6, key_date: "2027-05-28", as_at: "2026-12-31" }),
    C("D02", "H9101", "Decreasing term life cover, policy schedule", ["life", "original vs current"],
      kv("<b>Ostwick Life</b> · Policy schedule · Decreasing term assurance", [["Policy", "9-LT-20418"], ["Lives assured", "T. Arnesk, P. Arnesk (joint, first death)"], ["Start / end", "1 Jun 2017 / 31 May 2032"], ["Initial sum assured", "$300,000"], ["Sum assured at anniversary 1 Jun 2026", "$118,400"], ["Premium", "$21.80 per month"]],
        "The sum assured falls each year in line with a repayment mortgage."),
      { doc_type: "life insurance", provider: "Ostwick Life", amount: 118400, key_date: "2032-05-31", premium_annual: 261.6 },
      "The initial sum assured is printed above the current one; only the current one is cover in force."),
    C("D03", "H9101", "Home insurance renewal letter with two policy years", ["home insurance", "policy year"],
      letter("<b>Qarrow Insurance</b> · 20 Feb 2027 · Policy 9-HQ-55102", ["Dear P. Arnesk, your home insurance renews soon.", "Last year's policy ran from 14 Apr 2025 to 13 Apr 2026 (premium $642.00). Your current policy runs from 14 Apr 2026 to <b>13 Apr 2027</b>.", "If you do nothing, we will renew it with buildings cover of $410,000 for an annual premium of $688.20, the same as you pay this year."]),
      { doc_type: "home insurance", provider: "Qarrow Insurance", amount: 410000, key_date: "2027-04-13", premium_annual: 688.2 },
      "The end date of last year's policy is printed first."),
    C("D04", "H9102", "Older mortgage statement, variable rate", ["mortgage", "old statement"],
      kv("<b>Pellarin Mutual</b> · Mortgage statement", [["Account", "9-PM-80127"], ["Statement as at", "30 Jun 2024"], ["Balance", "$208,740.00"], ["Rate", "5.95% variable"]]),
      { doc_type: "mortgage statement", provider: "Pellarin Mutual", amount: 208740, rate: 5.95, as_at: "2024-06-30" }),
    C("D05", "H9102", "Newer mortgage statement after a remortgage", ["mortgage", "date trap"],
      kv("<b>Pellarin Mutual</b> · Mortgage statement", [["Account", "9-PM-80127 (opened 12 Mar 2019)"], ["Statement as at", "30 Jun 2026"], ["Balance", "$193,905.12"], ["Rate", "4.35% fixed until 30 Sep 2029"], ["Previous rate", "5.95% variable"]]),
      { doc_type: "mortgage statement", provider: "Pellarin Mutual", amount: 193905.12, rate: 4.35, key_date: "2029-09-30", as_at: "2026-06-30" },
      "If the account-opened date is read as the statement date, the 2024 statement looks newer and its old rate is used."),
    C("D06", "H9102", "Level term life cover", ["life", "clean"],
      kv("<b>Ostwick Life</b> · Policy schedule · Level term assurance", [["Policy", "9-LT-29960"], ["Life assured", "R. Duvenko"], ["Sum assured", "$250,000"], ["Cover ends", "31 Oct 2038"], ["Annual premium", "$310.00"]]),
      { doc_type: "life insurance", provider: "Ostwick Life", amount: 250000, key_date: "2038-10-31", premium_annual: 310 }),
    C("D07", "H9102", "Fixed-term bond certificate, two columns", ["bond", "start vs maturity"],
      cols("<b>Tolvane Savings</b> · Fixed-term bond certificate · 9-TS-0442", "Start date<br><b>19 Mar 2024</b><br><br>Deposit<br><b>$92,000.00</b>", "Maturity date<br><b>19 Mar 2027</b><br><br>Fixed rate<br><b>4.10% AER</b>", "At maturity the funds move to an easy-access account unless you tell us otherwise."),
      { doc_type: "savings bond", provider: "Tolvane Savings", amount: 92000, rate: 4.1, key_date: "2027-03-19" },
      "The start date sits in the same position as the maturity date, one column to the left."),
    C("D08", "H9103", "Annual mortgage statement, table layout", ["mortgage", "clean"],
      table("<b>Vexmoor Bank</b> · Annual mortgage statement · 1 Jan 2026 to 31 Dec 2026<br>Account 9-4471-5519 · Borrower L. Quellby-Orne",
        [["", "Amount"], ["Opening balance 1 Jan 2026", "$352,004.61"], ["Payments received (12)", "-$25,560.00"], ["Interest charged", "+$18,766.27"], ["<b>Closing balance 31 Dec 2026</b>", "<b>$345,210.88</b>"]],
        "Your rate: 5.45% fixed until 15 Aug 2028."),
      { doc_type: "mortgage statement", provider: "Vexmoor Bank", amount: 345210.88, rate: 5.45, key_date: "2028-08-15", as_at: "2026-12-31" }),
    C("D09", "H9103", "Home insurance schedule with a small death benefit", ["home insurance", "type trap"],
      kv("<b>Qarrow Insurance</b> · Home insurance schedule", [["Policy", "9-HQ-61873"], ["Buildings sum insured", "$520,000"], ["Policy ends", "2 Sep 2027"], ["Premium", "$49.90 per month"], ["Included", "Accidental death benefit $10,000 (home emergencies only)"]]),
      { doc_type: "home insurance", provider: "Qarrow Insurance", amount: 520000, key_date: "2027-09-02", premium_annual: 598.8 },
      "A home policy with a death benefit line is not life cover for the mortgage."),
    C("D10", "H9103", "Cover letter enclosing an old valuation report", ["valuation", "letter date vs valuation date"],
      letter("<b>Haskby Valuers</b> · 2 Feb 2026", ["Dear L. Quellby-Orne, as requested we enclose a copy of our report on 9 Fernock Row.", "<i>Enclosure:</i> Valuation report. Date of inspection and valuation: <b>14 Oct 2014</b>. Market value: <b>$512,000</b>."]),
      { doc_type: "property valuation", provider: "Haskby Valuers", amount: 512000, as_at: "2014-10-14" },
      "The letter is recent; the value is twelve years old."),
    C("D11", "H9104", "Annual pension letter with a projection", ["pension", "current vs projected"],
      letter("<b>Ferrandel Pensions</b> · Annual statement · Plan 9-FP-71830", ["Your fund value on 5 Apr 2026 was <b>$148,320.55</b>.", "If you keep paying in and retire at 67, your fund could be worth $402,000 in today's money. This is not guaranteed."]),
      { doc_type: "pension", provider: "Ferrandel Pensions", amount: 148320.55, as_at: "2026-04-05" }),
    C("D12", "H9104", "Mortgage statement with day/month/year dates", ["mortgage", "date format"],
      table("<b>Marlowfen Bank</b> · Mortgage statement · Account 9-MB-30554<br><i>All dates are shown as DD/MM/YYYY</i>",
        [["Statement date", "31/12/2026"], ["Balance", "$176,430.00"], ["Fixed rate", "3.89%"], ["Fixed rate ends", "12/04/2027"]]),
      { doc_type: "mortgage statement", provider: "Marlowfen Bank", amount: 176430, rate: 3.89, key_date: "2027-04-12", as_at: "2026-12-31" },
      "12/04/2027 is 12 April here, and the statement says so."),
    C("D13", "H9104", "Life policy status letter: lapsed", ["life", "lapsed"],
      letter("<b>Ostwick Life</b> · 3 Dec 2026 · Policy 9-LT-33571", ["Dear S. Pelloran, your level term policy (sum assured $400,000, original end date 30 Jun 2045) has lapsed.", "Premiums have not been paid since September 2026, so <b>cover ended on 30 Nov 2026</b>. You can apply to reinstate it within 60 days."]),
      { doc_type: "life insurance", provider: "Ostwick Life", amount: 400000, key_date: "2026-11-30" },
      "The original end date is still printed, but the cover is no longer in force."),
    C("D14", "H9105", "Current account statement, opening and closing", ["bank statement", "clean"],
      table("<b>Quillfield Bank</b> · Current account 9-QB-11206 · January 2027", [["1 Jan 2027", "Opening balance", "$21,004.10"], ["", "Money in", "$6,240.00"], ["", "Money out", "-$8,823.55"], ["31 Jan 2027", "<b>Closing balance</b>", "<b>$18,420.55</b>"]], "Credit interest 0.10% AER · Arranged overdraft limit $2,000"),
      { doc_type: "bank statement", provider: "Quillfield Bank", amount: 18420.55, rate: 0.1, as_at: "2027-01-31" }),
    C("D15", "H9105", "Home insurance with a monthly premium", ["home insurance", "monthly vs annual"],
      kv("<b>Qarrow Insurance</b> · Home insurance schedule", [["Policy", "9-HQ-70391"], ["Buildings sum insured", "$295,000"], ["Policy ends", "2 Jun 2027"], ["Premium", "$38.50 per month by direct debit"]]),
      { doc_type: "home insurance", provider: "Qarrow Insurance", amount: 295000, key_date: "2027-06-02", premium_annual: 462 }),
  ];
  const HH = { H9101: "Household 9101 (T. and P. Arnesk)", H9102: "Household 9102 (R. Duvenko)", H9103: "Household 9103 (L. Quellby-Orne)", H9104: "Household 9104 (S. Pelloran)", H9105: "Household 9105 (E. Tarnwick)" };
  const FIELDS = [
    { key: "doc_type", label: "Document type", type: "label" },
    { key: "provider", label: "Provider", type: "text" },
    { key: "amount", label: "Amount (balance, cover, value)", type: "num", tol: 0.5, critical: true },
    { key: "rate", label: "Rate (%)", type: "num", tol: 0.005 },
    { key: "key_date", label: "Renewal, maturity or rate-end date", type: "date", critical: true },
    { key: "as_at", label: "As-at date of the figure", type: "date", critical: true },
    { key: "premium_annual", label: "Annual premium", type: "num", tol: 0.5 },
  ];

  // ---------- Two synthetic engine releases ----------
  const gold = Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const V1 = JSON.parse(JSON.stringify(gold)), V2 = JSON.parse(JSON.stringify(gold));
  Object.assign(V1.D02, { amount: 300000 }); Object.assign(V1.D03, { key_date: "2026-04-13" }); Object.assign(V1.D05, { as_at: "2019-03-12" });
  Object.assign(V1.D10, { as_at: "2026-02-02" }); Object.assign(V1.D11, { amount: 402000 }); Object.assign(V1.D12, { key_date: "2027-12-04" }); Object.assign(V1.D15, { premium_annual: 38.5 });
  Object.assign(V2.D13, { key_date: "2045-06-30" }); Object.assign(V2.D15, { premium_annual: 38.5 });
  const RELEASES = { "Engine v1 (synthetic)": V1, "Engine v2 (synthetic)": V2 };

  // ---------- Findings derived from extracted fields ----------
  function findings(out, opt) {
    const F = [], byHH = {};
    for (const c of CASES) (byHH[c.hh] = byHH[c.hh] || []).push({ id: c.id, ...(out[c.id] || {}) });
    for (const [hh, docs] of Object.entries(byHH)) {
      const norm = (t) => String(t || "").toLowerCase();
      const morts = docs.filter((d) => norm(d.doc_type) === "mortgage statement");
      const latest = {}; for (const m of morts) { const k = norm(m.provider); if (!latest[k] || String(m.as_at) > String(latest[k].as_at)) latest[k] = m; }
      for (const m of Object.values(latest)) if (+m.rate >= opt.market + opt.margin) F.push({ key: `rate|${m.id}`, hh, type: "Rate above reference", text: `${m.provider} ${(+m.rate).toFixed(2)}% vs reference ${opt.market.toFixed(2)}% on ${money(m.amount)} (statement ${m.id})` });
      const bal = Object.values(latest).reduce((a, m) => a + (+m.amount || 0), 0);
      const cover = docs.filter((d) => norm(d.doc_type) === "life insurance" && String(d.key_date) >= ASOF).reduce((a, d) => a + (+d.amount || 0), 0);
      if (bal > 0 && cover < 0.5 * bal) F.push({ key: `gap|${hh}`, hh, type: "Protection gap", text: `life cover in force ${money(cover)} against mortgages of ${money(bal)}` });
      for (const d of docs) {
        if (!d.key_date || !/^\d{4}-\d\d-\d\d$/.test(d.key_date)) continue;
        const n = days(ASOF, d.key_date);
        if (n > 0 && n <= opt.horizon) F.push({ key: `due|${d.id}`, hh, type: "Due soon", text: `${d.provider} ${/mortgage/.test(norm(d.doc_type)) ? "fixed rate ends" : /bond/.test(norm(d.doc_type)) ? "bond matures" : /insurance/.test(norm(d.doc_type)) ? norm(d.doc_type) + " ends" : norm(d.doc_type) + " date"} ${nice(d.key_date)}, in ${n} days (${d.id})` });
        if (n <= 0 && /insurance/.test(norm(d.doc_type))) F.push({ key: `expired|${d.id}`, hh, type: "Cover expired", text: `${d.doc_type} with ${d.provider} ended ${nice(d.key_date)} (${d.id})` });
      }
      for (const d of docs) if (norm(d.doc_type) === "property valuation" && d.as_at && days(d.as_at, ASOF) > 365.25 * opt.staleYears) F.push({ key: `stale|${d.id}`, hh, type: "Valuation out of date", text: `${money(d.amount)} valued ${nice(d.as_at)}, ${(days(d.as_at, ASOF) / 365.25).toFixed(1)} years ago (${d.id})` });
    }
    return F;
  }
  function compareFindings(out, opt) {
    const G = findings(gold, opt), R = findings(out, opt), gk = new Set(G.map((f) => f.key)), rk = new Set(R.map((f) => f.key));
    return { G, R, hit: G.filter((f) => rk.has(f.key)), missed: G.filter((f) => !rk.has(f.key)), fa: R.filter((f) => !gk.has(f.key)) };
  }

  // ---------- Rendering of the findings panel ----------
  let relName = Object.keys(RELEASES)[0];
  function renderFindings() {
    const opt = { market: +document.getElementById("et-mkt").value, margin: 0.75, horizon: +document.getElementById("et-hz").value, staleYears: 3 };
    document.getElementById("et-mkt-v").textContent = opt.market.toFixed(2); document.getElementById("et-hz-v").textContent = opt.horizon;
    document.getElementById("et-rel").innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === relName ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.querySelectorAll("#et-rel button").forEach((b) => (b.onclick = () => { relName = b.dataset.n; renderFindings(); }));
    const all = Object.fromEntries(Object.entries(RELEASES).map(([n, o]) => [n, compareFindings(o, opt)])), s = all[relName];
    document.getElementById("et-fstats").innerHTML = `
      <div class="card"><div class="label">Findings an adviser would flag</div><div class="stat">${s.G.length}</div><div class="note">Derived from the gold fields as of ${nice(ASOF)}.</div></div>
      <div class="card"><div class="label">Caught by ${esc(relName.replace(" (synthetic)", ""))}</div><div class="stat">${s.hit.length}/${s.G.length}</div><div class="note">${Object.entries(all).map(([n, x]) => `${esc(n.replace(" (synthetic)", ""))}: ${x.hit.length} caught, ${x.missed.length} missed, ${x.fa.length} false`).join("<br>")}</div></div>
      <div class="card"><div class="label">False alarms</div><div class="stat" style="color:${s.fa.length ? "var(--bad)" : "var(--good)"}">${s.fa.length}</div><div class="note">Findings that a relationship manager would chase for nothing.</div></div>`;
    document.getElementById("et-hh").innerHTML = Object.entries(HH).map(([hh, name]) => {
      const rows = s.G.filter((f) => f.hh === hh).map((f) => ({ f, st: s.missed.includes(f) ? "missed" : "caught" })).concat(s.fa.filter((f) => f.hh === hh).map((f) => ({ f, st: "false alarm" })));
      return `<div class="case ${rows.some((r) => r.st !== "caught") ? "fail" : "pass"}"><div class="meta">${esc(name)} · documents ${CASES.filter((c) => c.hh === hh).map((c) => c.id).join(", ")}</div>${rows.length ? rows.map((r) => `<div class="small" style="margin-top:4px"><span class="pill ${r.st === "caught" ? "good" : r.st === "missed" ? "bad" : "warn"}">${r.st}</span> <b>${esc(r.f.type)}</b>: ${esc(r.f.text)}</div>`).join("") : '<div class="small note">Nothing to flag, and nothing flagged.</div>'}</div>`;
    }).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    ReleaseScorer.mount({
      mount: "et-scorer", slug: "eterny-records", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.title)}</b> <span class="note small">${esc(HH[c.hh])}</span>${c.doc}`,
      criticalLabel: "Wrong amount or date", criticalNote: "Amounts and dates drive every finding: what is at stake, and when to act.",
      confusion: { field: "doc_type", labels: ["mortgage statement", "life insurance", "home insurance", "savings bond", "pension", "property valuation", "bank statement"], note: "A document typed wrongly drops out of the household picture." },
    });
    ["et-mkt", "et-hz"].forEach((id) => (document.getElementById(id).oninput = renderFindings));
    renderFindings();
  });
})();
