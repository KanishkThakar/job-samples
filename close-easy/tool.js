/* Pre-appointment information checks (demo). Reads what directors submitted against a firm's request list and
   flags missing items, documents for the wrong company, totals that do not reconcile across documents and bank
   statements outside the requested period, then writes a per-case summary and one chase email. Six synthetic
   cases with planted issues; the checker is scored against them. Companies, numbers and amounts are invented
   (company numbers start with 99). By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const gbp = (n) => (n < 0 ? "-" : "") + "£" + Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mlabel = (m) => MON[+m.slice(5) - 1] + " " + m.slice(0, 4);
  const months = (a, b) => { const out = []; let [y, m] = a.split("-").map(Number); const [Y, M] = b.split("-").map(Number); while (y < Y || (y === Y && m <= M)) { out.push(`${y}-${String(m).padStart(2, "0")}`); m++; if (m > 12) { m = 1; y++; } } return out; };
  const REQ_FROM = "2025-12", REQ_TO = "2026-11";
  const REQUESTS = [
    { id: "R1", type: "bank", text: `Bank statements for every account, ${mlabel(REQ_FROM)} to ${mlabel(REQ_TO)}` },
    { id: "R2", type: "creditors", text: "Creditor list with balances" },
    { id: "R3", type: "assets", text: "Asset list, including cash at bank" },
    { id: "R4", type: "accounts", text: "Last filed accounts" },
    { id: "R5", type: "soa", text: "Statement of affairs questionnaire (directors' estimated totals and list of bank accounts)" },
    { id: "R6", type: "hmrc", text: "Latest HMRC statement of liabilities" },
  ];
  // d(type, label, data, override) where override can set the company name (co) or number (no) printed on the document.
  const d = (type, label, data, over) => ({ type, label, data: data || {}, ...(over || {}) });
  const bank = (acct, from, to, closing, over) => d("bank", `Statements ${acct}, ${mlabel(from)} to ${mlabel(to)}`, { acct, from, to, closing }, over);
  const CASES = [
    { name: "Quorvel Fabrications Ltd", number: "99031457", note: "Clean file with two traps for a checker: the accounts print the name in full capitals with LIMITED, and the creditor list adds up 40p away from the director's rounded estimate.",
      docs: [bank("****9101", "2025-12", "2026-11", 2310.18), bank("****9102", "2025-12", "2026-11", 15040.0),
        d("creditors", "Creditor list", { lines: [["Brakko Steel Supplies", 18420.15], ["Tellwyn Leasing", 9600.0], ["Fenmora Utilities", 1210.25], ["HMRC (VAT and PAYE)", 12640.0]] }),
        d("assets", "Asset list", { lines: [["Cash at bank", 17350.18], ["Plant and machinery (estimate)", 22000.0], ["Trade debtors", 6400.0]] }),
        d("accounts", "Filed accounts, year to 31 Mar 2026", {}, { co: "QUORVEL FABRICATIONS LIMITED" }),
        d("soa", "Statement of affairs questionnaire", { creditors: 41870, assets: 45750.18, accounts: ["****9101", "****9102"] }),
        d("hmrc", "HMRC statement of liabilities", { balance: 12640.0 })],
      planted: [] },
    { name: "Zentrook Catering Ltd", number: "99207718", note: "The accounts belong to a sister company, and the savings account stops in May.",
      docs: [bank("****4410", "2025-12", "2026-11", 820.4), bank("****4411", "2025-12", "2026-05", 5000.0),
        d("creditors", "Creditor list", { lines: [["Quibbo Foods", 7310.0], ["Marrowind Linen Hire", 1460.5], ["HMRC (VAT and PAYE)", 8822.0]] }),
        d("assets", "Asset list", { lines: [["Cash at bank", 5820.4], ["Kitchen equipment (estimate)", 9500.0]] }),
        d("accounts", "Filed accounts, year to 30 Sep 2025", {}, { co: "Zentrook Events Ltd", no: "99207719" }),
        d("soa", "Statement of affairs questionnaire", { creditors: 17592.5, assets: 15320.4, accounts: ["****4410", "****4411"] }),
        d("hmrc", "HMRC statement of liabilities", { balance: 8822.0 })],
      planted: ["entity:4", "gap:****4411"] },
    { name: "Plimbask Print Ltd", number: "99150263", note: "Creditor totals and the HMRC figure disagree across documents, and one account was sent for 2024 instead of the requested year.",
      docs: [bank("****7720", "2025-12", "2026-11", 1288.9), bank("****7721", "2024-03", "2024-08", 3015.0),
        d("creditors", "Creditor list", { lines: [["Druvex Paper Mills", 30115.55], ["Holtsy Ink Co", 6420.0], ["Gallenby Property (rent)", 35275.0], ["HMRC (VAT and PAYE)", 12400.0]] }),
        d("assets", "Asset list", { lines: [["Cash at bank", 1288.9], ["Printing presses (estimate)", 41000.0]] }),
        d("accounts", "Filed accounts, year to 31 Dec 2025", {}),
        d("soa", "Statement of affairs questionnaire", { creditors: 91700, assets: 42288.9, accounts: ["****7720", "****7721"] }),
        d("hmrc", "HMRC statement of liabilities", { balance: 18950.2 })],
      planted: ["recon:creditors", "recon:hmrc", "period:1", "gap:****7721"] },
    { name: "Drovemark Haulage Ltd", number: "99388104", note: "Two requested items never arrived.",
      docs: [bank("****3051", "2025-12", "2026-11", 410.0),
        d("creditors", "Creditor list", { lines: [["Spenwick Fuel Cards", 22870.0], ["Ardolo Truck Finance", 64000.0], ["HMRC (VAT and PAYE)", 15300.0]] }),
        d("accounts", "Filed accounts, year to 31 Mar 2026", {}),
        d("soa", "Statement of affairs questionnaire", { creditors: 102170, assets: 58410, accounts: ["****3051"] })],
      planted: ["missing:R3", "missing:R6"] },
    { name: "Venkly Studio Ltd", number: "99472630", note: "The creditor list carries a mistyped company number, and cash at bank on the asset list is not what the statements end on.",
      docs: [bank("****6630", "2025-12", "2026-11", 1045.67), bank("****6631", "2025-12", "2026-11", 0),
        d("creditors", "Creditor list", { lines: [["Orrimax Cameras (hire)", 4300.0], ["Pelloway Studios (rent)", 9000.0], ["HMRC (VAT and PAYE)", 3780.0]] }, { no: "99476230" }),
        d("assets", "Asset list", { lines: [["Cash at bank", 3120.0], ["Camera and lighting kit (estimate)", 11800.0], ["Trade debtors", 2250.0]] }),
        d("accounts", "Filed accounts, year to 31 Jul 2026", {}),
        d("soa", "Statement of affairs questionnaire", { creditors: 17080, assets: 14970, accounts: ["****6630", "****6631"] }),
        d("hmrc", "HMRC statement of liabilities", { balance: 3780.0 })],
      planted: ["entity:2", "recon:cash", "recon:assets"] },
    { name: "Ostrabel Garden Supplies Ltd", number: "99510947", note: "The asset list was prepared for the holding company. One statement starts before the requested period, which is fine.",
      docs: [bank("****2208", "2025-10", "2026-11", 6402.33),
        d("creditors", "Creditor list", { lines: [["Wendrick Seeds", 5510.0], ["Collumbe Pots and Planters", 3205.75], ["HMRC (VAT and PAYE)", 4115.0]] }),
        d("assets", "Asset list", { lines: [["Cash at bank", 6402.33], ["Stock (estimate)", 8800.0], ["Van (estimate)", 7500.0]] }, { co: "Ostrabel Garden Supplies (Holdings) Ltd" }),
        d("accounts", "Filed accounts, year to 31 Jan 2026", {}),
        d("soa", "Statement of affairs questionnaire", { creditors: 12830.75, assets: 22702.33, accounts: ["****2208"] }),
        d("hmrc", "HMRC statement of liabilities", { balance: 4115.0 })],
      planted: ["entity:2"] },
  ];
  const normName = (s) => String(s).toLowerCase().replace(/\blimited\b/g, "ltd").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const sum = (lines) => Math.round(lines.reduce((a, l) => a + l[1], 0) * 100) / 100;
  const ranges = (ms) => { const out = []; for (const m of ms) { const last = out[out.length - 1]; if (last && months(last[1], m).length === 2) last[1] = m; else out.push([m, m]); } return out.map(([a, b]) => (a === b ? mlabel(a) : `${mlabel(a)} to ${mlabel(b)}`)).join(", "); };

  // The checker. Returns issues to chase or query, checks that passed, and checks that could not run.
  function check(c, tol) {
    const issues = [], passed = [], skipped = [];
    const docs = c.docs.map((x, i) => ({ ...x, i, co: x.co || c.name, no: x.no || c.number }));
    const valid = [];
    for (const x of docs) {
      if (x.no !== c.number) issues.push({ key: `entity:${x.i}`, kind: "resend", text: `${x.label} shows company number ${x.no}; this case is ${c.number}${normName(x.co) !== normName(c.name) ? ` and the name on it is ${x.co}` : ""}. Excluded from the checks below until resent.` });
      else if (normName(x.co) !== normName(c.name)) issues.push({ key: `entity:${x.i}`, kind: "resend", text: `${x.label} is in the name of ${x.co}, not ${c.name}. Excluded from the checks below until resent.` });
      else valid.push(x);
    }
    const of = (t) => valid.filter((x) => x.type === t);
    for (const r of REQUESTS) if (!docs.some((x) => x.type === r.type)) issues.push({ key: `missing:${r.id}`, kind: "missing", text: `Not received: ${r.text}.` });
    if (REQUESTS.every((r) => docs.some((x) => x.type === r.type))) passed.push("Every item on the request list has at least one document.");
    // Bank statements: period and coverage per declared account.
    const want = months(REQ_FROM, REQ_TO), soa = of("soa")[0];
    const accts = soa ? soa.data.accounts : [...new Set(of("bank").map((x) => x.data.acct))];
    const cover = {};
    for (const x of of("bank")) {
      const inside = months(x.data.from, x.data.to).filter((m) => want.includes(m));
      if (!inside.length) { issues.push({ key: `period:${x.i}`, kind: "resend", text: `${x.label} is outside the requested period (${mlabel(REQ_FROM)} to ${mlabel(REQ_TO)}).` }); continue; }
      (cover[x.data.acct] = cover[x.data.acct] || new Set()); inside.forEach((m) => cover[x.data.acct].add(m));
    }
    for (const a of accts) {
      const gap = want.filter((m) => !(cover[a] && cover[a].has(m)));
      if (gap.length) issues.push({ key: `gap:${a}`, kind: "missing", text: `No statements for account ${a} covering ${ranges(gap)}.` });
      else passed.push(`Account ${a}: statements cover all ${want.length} requested months.`);
    }
    // Reconciliations across documents.
    const cr = of("creditors")[0], as = of("assets")[0], hm = of("hmrc")[0];
    const recon = (key, what, a, aName, b, bName) => {
      const diff = Math.round((a - b) * 100) / 100;
      if (Math.abs(diff) > tol) issues.push({ key, kind: "query", text: `${what}: ${aName} ${gbp(a)} against ${bName} ${gbp(b)}, a difference of ${gbp(Math.abs(diff))}.`, diff });
      else passed.push(`${what}: ${aName} and ${bName} agree${diff ? ` within ${gbp(tol)} (difference ${gbp(Math.abs(diff))})` : ""}.`);
    };
    if (cr && soa) recon("recon:creditors", "Creditor total", sum(cr.data.lines), "creditor list", soa.data.creditors, "questionnaire estimate"); else skipped.push("Creditor total: needs a valid creditor list and questionnaire.");
    const hmLine = cr && cr.data.lines.find((l) => /^HMRC/.test(l[0]));
    if (hmLine && hm) recon("recon:hmrc", "HMRC balance", hmLine[1], "creditor list", hm.data.balance, "HMRC statement"); else skipped.push("HMRC balance: needs a valid creditor list with an HMRC line and an HMRC statement.");
    if (as && soa) recon("recon:assets", "Asset total", sum(as.data.lines), "asset list", soa.data.assets, "questionnaire estimate"); else skipped.push("Asset total: needs a valid asset list and questionnaire.");
    const cashLine = as && as.data.lines.find((l) => /^Cash at bank/.test(l[0]));
    const closing = accts.map((a) => of("bank").filter((x) => x.data.acct === a && x.data.to === REQ_TO)[0]);
    if (cashLine && closing.every(Boolean)) recon("recon:cash", "Cash at bank", cashLine[1], "asset list", sum(closing.map((x) => [0, x.data.closing])), `closing balances at ${mlabel(REQ_TO)}`);
    else skipped.push(`Cash at bank: needs a valid asset list and a statement ending ${mlabel(REQ_TO)} for every account.`);
    return { issues, passed, skipped };
  }

  function email(c, r) {
    const ask = r.issues.filter((x) => x.kind !== "query"), q = r.issues.filter((x) => x.kind === "query");
    if (!r.issues.length) return `No chase needed for ${c.name} (${c.number}). Everything requested is in and reconciles.`;
    let s = `Subject: ${c.name} (${c.number}): information still needed\n\nHello,\n\nThank you for the documents. To finish the pre-appointment work we need the following in one reply:\n\n`;
    let n = 0;
    ask.forEach((x) => (s += `${++n}. ${x.text.replace(/ Excluded from the checks below until resent\./, " Please send the version for " + c.name + ".")}\n`));
    if (q.length) { s += `\nPlease also explain or correct these differences:\n\n`; q.forEach((x) => (s += `${++n}. ${x.text}\n`)); }
    return s + `\nKind regards,\nCase manager`;
  }

  function render() {
    const tol = +document.getElementById("ce-tol").value, sel = +document.getElementById("ce-case").value;
    document.getElementById("ce-tol-v").textContent = gbp(tol);
    let found = 0, planted = 0, extra = 0;
    const rows = CASES.map((c, i) => {
      const r = check(c, tol), keys = r.issues.map((x) => x.key);
      const hit = c.planted.filter((k) => keys.includes(k)).length, fp = keys.filter((k) => !c.planted.includes(k)).length;
      found += hit; planted += c.planted.length; extra += fp;
      return `<tr${i === sel ? ' style="background:var(--accent-soft)"' : ""}><td class="mono">CE-0${i + 1}</td><td>${esc(c.name)}</td><td>${c.docs.length}</td><td>${r.issues.length ? `<span class="pill warn">${r.issues.length} to chase</span>` : '<span class="pill good">ready</span>'}</td><td>${hit}/${c.planted.length}${fp ? ` <span class="pill bad">${fp} not planted</span>` : ""}</td></tr>`;
    }).join("");
    document.getElementById("ce-port").innerHTML = `<div class="grid3" style="margin-bottom:14px">
      <div class="card"><div class="label">Planted issues found</div><div class="stat">${found}/${planted}</div><div class="note">Across ${CASES.length} synthetic cases.</div></div>
      <div class="card"><div class="label">Flags that were not planted</div><div class="stat" style="color:${extra ? "var(--bad)" : "var(--good)"}">${extra}</div><div class="note">Set the tolerance to £0.00 to see the 40p rounding in CE-01 become a false flag.</div></div>
      <div class="card"><div class="label">Cases ready to proceed</div><div class="stat">${CASES.filter((c) => !check(c, tol).issues.length).length}/${CASES.length}</div><div class="note">No missing, wrong or unreconciled items.</div></div></div>
      <div class="tablewrap"><table><tr><th>Case</th><th>Company</th><th>Docs</th><th>Status</th><th>Planted issues found</th></tr>${rows}</table></div>`;
    const c = CASES[sel], r = check(c, tol);
    const docRow = (x, i) => { const co = x.co || c.name, no = x.no || c.number; const bad = no !== c.number || normName(co) !== normName(c.name);
      const extraTxt = x.type === "bank" ? `closing ${gbp(x.data.closing)}` : x.type === "creditors" || x.type === "assets" ? `${x.data.lines.length} lines, total ${gbp(sum(x.data.lines))}` : x.type === "soa" ? `creditors ${gbp(x.data.creditors)}, assets ${gbp(x.data.assets)}` : x.type === "hmrc" ? `balance ${gbp(x.data.balance)}` : "";
      return `<tr><td class="mono">D${i + 1}</td><td>${esc(x.label)}<div class="small note">${esc(extraTxt)}</div></td><td class="small"${bad ? ' style="color:var(--bad)"' : ""}>${esc(co)}<br><span class="mono">${esc(no)}</span></td></tr>`; };
    const pill = { missing: '<span class="pill bad">missing</span>', resend: '<span class="pill bad">resend</span>', query: '<span class="pill warn">query</span>' };
    document.getElementById("ce-docs").innerHTML = `<div class="label">What the director sent for ${esc(c.name)} · ${c.number}</div><div class="tablewrap"><table><tr><th></th><th>Document</th><th>Name and number on it</th></tr>${c.docs.map(docRow).join("")}</table></div><p class="small note">${esc(c.note)}</p>`;
    document.getElementById("ce-sum").innerHTML = `<div class="card"><div class="label">Case summary</div>
      ${r.issues.length ? r.issues.map((x) => `<div class="small" style="margin:6px 0">${pill[x.kind]} ${esc(x.text)}</div>`).join("") : '<div class="small"><span class="pill good">ready</span> Nothing to chase.</div>'}
      ${r.skipped.length ? `<div class="label" style="margin-top:12px">Could not check yet</div>${r.skipped.map((t) => `<div class="small note">${esc(t)}</div>`).join("")}` : ""}
      <details style="margin-top:12px"><summary class="small">${r.passed.length} checks passed</summary>${r.passed.map((t) => `<div class="small note">${esc(t)}</div>`).join("")}</details></div>`;
    document.getElementById("ce-mail").textContent = email(c, r);
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ce-case").innerHTML = CASES.map((c, i) => `<option value="${i}">CE-0${i + 1} · ${esc(c.name)}</option>`).join("");
    ["ce-case", "ce-tol"].forEach((id) => (document.getElementById(id).oninput = render));
    render();
  });
})();
