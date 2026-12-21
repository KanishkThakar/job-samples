/* CAM reconciliation audit rule test set (demo). Eight invented commercial leases, each with a year-end CAM
   reconciliation statement built by an invented landlord method, with hard cases planted on purpose: a management fee
   base that includes excluded costs, a capital replacement billed as an operating repair, a premises remeasured by
   amendment, a controllable-expense cap run from the wrong base year, a gross-up in a fully occupied year, a lawful
   gross-up, an amended building area that the statement already uses, and a plain clean statement. Each statement is
   marked by hand with the right findings, the clause behind each and the tenant amount in exact cents. Every rule
   release is a set of behaviours; the script reports missed overcharges, false flags, wrong amounts and wrong
   citations. Every tenant, landlord, lease, clause and amount is invented; the lease and reconciliation rules are
   simplified placeholders, not legal or accounting advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Exact money: integer cents, half-up rounding of a non-negative ratio a*b/c.
  const mulDiv = (a, b, c) => { const A = BigInt(a) * BigInt(b), C = BigInt(c); return Number((2n * A + C) / (2n * C)); };
  const capLimit = (base, bp, years) => { const num = BigInt(base) * (10000n + BigInt(bp)) ** BigInt(years), den = 10000n ** BigInt(years); return Number((2n * num + den) / (2n * den)); };
  const D = (s) => Math.round(Number(s) * 100); // "$" figure written in the data -> cents (two decimals at most)

  // Category flags (placeholder definitions used by every lease in the set).
  const CAT = { cleaning: { ctrl: true, variable: true }, landscaping: { ctrl: true }, security: { ctrl: true }, utilities: { variable: true }, repairs: { ctrl: true }, parking: { ctrl: true }, snow: {}, taxes: {}, insurance: {} };
  const FEE_EXCL = ["taxes", "insurance"]; // fee base excludes these and capital costs
  const GROSS_TO = 95, CAP_BP = 500, FEE_BP = 400, MIN_FINDING = 100, THRESHOLD = D(25000);
  const SEC = { area: "Lease §3.2", fee: "Lease §4.3(a)", grossup: "Lease §5.4", cap: "Lease §6.2", capital: "Lease §7.5" };
  const RULES = [["fee", "Management fee base"], ["capital", "Capital items in operating costs"], ["cap", "Controllable-expense cap"], ["grossup", "Gross-up"], ["area", "Pro-rata share"]];
  const RULE_NAME = Object.fromEntries(RULES);

  const L = (desc, cat, amt, gl) => ({ desc, cat, amt: D(amt), gl: gl || "operating" });
  // ll: how the invented landlord built the statement (where each error is planted).
  const FILES = [
    { id: "C1", trap: "fee base with excluded costs", tenant: "Quillmere Bakery LLC", landlord: "Harrowgate Retail Partners LP", property: "Fernbrook Commons, Unit 12", year: 2026, occ: 97,
      area: { t: 5400, b: 112000 }, hist: { 2024: D(205000), 2025: D(214800) }, capBase: 2024,
      amend: [{ sec: "Amendment 1 §2", topic: "fee", text: "Restates §4.3(a): fee of 4% on operating costs, excluding real estate taxes, insurance and capital costs." }],
      lines: [L("Common area cleaning", "cleaning", "96400"), L("Landscaping", "landscaping", "38250"), L("Security patrol", "security", "61800"), L("Common area electricity", "utilities", "44615.20"), L("Repairs and maintenance", "repairs", "22980.40"), L("Snow and ice removal", "snow", "14200"), L("Real estate taxes", "taxes", "188450"), L("Property insurance", "insurance", "41300")],
      ll: { feeExcl: [], capBase: 2024, area: { t: 5400, b: 112000 } },
      gold: [{ rule: "fee", sec: "Amendment 1 §2", line: 11, amt: 44309 }] },
    { id: "C2", trap: "capital item in operating costs", tenant: "Larkhollow Optics Inc", landlord: "Westmarch Property Holdings LLC", property: "Tamberly Plaza, Suite 4", year: 2026, occ: 96,
      area: { t: 4200, b: 76800 }, hist: { 2024: D(200000), 2025: D(206000) }, capBase: 2024, amend: [],
      lines: [L("Common area cleaning", "cleaning", "72150"), L("Landscaping", "landscaping", "24600"), L("Security patrol", "security", "48900"), L("Common area electricity", "utilities", "39402.75"), L("Repairs and maintenance", "repairs", "41870"), L("Roof membrane replacement", "repairs", "18400", "capital"), L("Parking lot sweeping", "parking", "9840"), L("Real estate taxes", "taxes", "142300"), L("Property insurance", "insurance", "33950")],
      ll: { feeExcl: FEE_EXCL, capBase: 2024, area: { t: 4200, b: 76800 } },
      gold: [{ rule: "capital", sec: "Lease §7.5", line: 6, amt: 100625 }, { rule: "fee", sec: "Lease §4.3(a)", line: 12, amt: 4025 }] },
    { id: "C3", trap: "remeasured premises", tenant: "Pellory Dental Group PC", landlord: "Brackenridge Realty Trust", property: "Ashgrove Medical Court, Suite 210", year: 2026, occ: 95,
      area: { t: 5200, b: 98500 }, hist: { 2024: D(160000), 2025: D(165200) }, capBase: 2024,
      amend: [{ sec: "Amendment 2 §1", topic: "area", set: { t: 4950 }, text: "Premises remeasured at 4,950 rentable square feet from 1 January 2025." }],
      lines: [L("Common area cleaning", "cleaning", "88300"), L("Landscaping", "landscaping", "21450"), L("Security patrol", "security", "39750"), L("Common area electricity", "utilities", "51208.60"), L("Repairs and maintenance", "repairs", "19640.80"), L("Snow and ice removal", "snow", "11900"), L("Real estate taxes", "taxes", "161200"), L("Property insurance", "insurance", "37850")],
      ll: { feeExcl: FEE_EXCL, capBase: 2024, area: { t: 5200, b: 98500 } },
      gold: [{ rule: "area", sec: "Amendment 2 §1", line: 13, amt: 111825 }] },
    { id: "C4", trap: "cap on the wrong base year", tenant: "Orvelle Fitness LLC", landlord: "Danlyle Commercial LP", property: "Crestmoor Square, Unit 3", year: 2026, occ: 98,
      area: { t: 6100, b: 118400 }, hist: { 2024: D(210000), 2025: D(236500) }, capBase: 2024,
      amend: [{ sec: "Amendment 1 §4", topic: "cap", text: "Renewal term: the controllable-expense cap in §6.2 continues with 2024 as the base year." }],
      lines: [L("Common area cleaning", "cleaning", "104800"), L("Landscaping", "landscaping", "46200"), L("Security patrol", "security", "72400"), L("Common area electricity", "utilities", "58930.40"), L("Repairs and maintenance", "repairs", "23970"), L("Parking lot sweeping", "parking", "14630"), L("Real estate taxes", "taxes", "205600"), L("Property insurance", "insurance", "48750")],
      ll: { feeExcl: FEE_EXCL, capBase: 2025, area: { t: 6100, b: 118400 } },
      gold: [{ rule: "cap", sec: "Amendment 1 §4", line: 10, amt: 86554 }] },
    { id: "C5", trap: "gross-up in full occupancy", tenant: "Tessaline Books LLC", landlord: "Gilchrist Hollow Partners LLC", property: "Marrow Lane Shops, Unit 7", year: 2026, occ: 100,
      area: { t: 2800, b: 61500 }, hist: { 2024: D(125000), 2025: D(129900) }, capBase: 2024, amend: [],
      lines: [L("Common area cleaning", "cleaning", "64250"), L("Landscaping", "landscaping", "18900"), L("Security patrol", "security", "33600"), L("Common area electricity", "utilities", "36744.80"), L("Repairs and maintenance", "repairs", "16220"), L("Snow and ice removal", "snow", "9450"), L("Real estate taxes", "taxes", "118700"), L("Property insurance", "insurance", "27300")],
      ll: { feeExcl: FEE_EXCL, capBase: 2024, area: { t: 2800, b: 61500 }, grossOcc: 88 },
      gold: [{ rule: "grossup", sec: "Lease §5.4", line: 9, amt: 36576 }] },
    { id: "C6", trap: "lawful gross-up", tenant: "Fenwhistle Pet Supply Co", landlord: "Ostrander Bay Holdings LLC", property: "Quarrytown Center, Unit 15", year: 2026, occ: 82,
      area: { t: 3300, b: 70200 }, hist: { 2024: D(118000), 2025: D(121400) }, capBase: 2024, amend: [],
      lines: [L("Common area cleaning", "cleaning", "58700"), L("Landscaping", "landscaping", "20350"), L("Security patrol", "security", "30900"), L("Common area electricity", "utilities", "42180.50"), L("Repairs and maintenance", "repairs", "14875"), L("Snow and ice removal", "snow", "12600"), L("Real estate taxes", "taxes", "109400"), L("Property insurance", "insurance", "25650")],
      ll: { feeExcl: FEE_EXCL, capBase: 2024, area: { t: 3300, b: 70200 } },
      gold: [] },
    { id: "C7", trap: "amended building area, applied right", tenant: "Sorrelby Print and Copy LLC", landlord: "Thornbury Lane Properties LP", property: "Kestrel Point, Unit 9", year: 2026, occ: 99,
      area: { t: 3600, b: 86000 }, hist: { 2024: D(158000), 2025: D(162700) }, capBase: 2024,
      amend: [{ sec: "Amendment 1 §1", topic: "area", set: { b: 82400 }, text: "Building remeasured at 82,400 rentable square feet from 1 January 2026." }],
      lines: [L("Common area cleaning", "cleaning", "70300"), L("Landscaping", "landscaping", "26800"), L("Security patrol", "security", "44150"), L("Common area electricity", "utilities", "40615.90"), L("Repairs and maintenance", "repairs", "17330"), L("Parking lot sweeping", "parking", "8920"), L("Real estate taxes", "taxes", "131900"), L("Property insurance", "insurance", "30450")],
      ll: { feeExcl: FEE_EXCL, capBase: 2024, area: { t: 3600, b: 82400 } },
      gold: [] },
    { id: "C8", trap: "clean statement", tenant: "Marlowfield Tea House LLC", landlord: "Calloway Ridge Retail LLC", property: "Birchend Village, Unit 2", year: 2026, occ: 96,
      area: { t: 2400, b: 54000 }, hist: { 2024: D(106000), 2025: D(109300) }, capBase: 2024, amend: [],
      lines: [L("Common area cleaning", "cleaning", "52400"), L("Landscaping", "landscaping", "17750"), L("Security patrol", "security", "28300"), L("Common area electricity", "utilities", "31206.45"), L("Repairs and maintenance", "repairs", "12980"), L("Snow and ice removal", "snow", "8600"), L("Real estate taxes", "taxes", "96450"), L("Property insurance", "insurance", "22800")],
      ll: { feeExcl: FEE_EXCL, capBase: 2024, area: { t: 2400, b: 54000 } },
      gold: [] },
  ];

  // The invented landlord method: builds the reconciliation statement (with any planted error) from the lines.
  function statement(f) {
    const ln = f.lines.map((x, i) => Object.assign({ line: i + 1 }, x)), n = ln.length;
    const sum = (xs) => xs.reduce((t, x) => t + x.amt, 0);
    const V = sum(ln.filter((x) => CAT[x.cat].variable)), occUsed = f.ll.grossOcc || f.occ;
    const grossup = occUsed < GROSS_TO ? mulDiv(V, GROSS_TO - occUsed, occUsed) : 0;
    const C = sum(ln.filter((x) => CAT[x.cat].ctrl)), limit = capLimit(f.hist[f.ll.capBase], CAP_BP, f.year - f.ll.capBase), capAdj = Math.min(0, limit - C);
    const feeBase = sum(ln.filter((x) => !f.ll.feeExcl.includes(x.cat))), fee = mulDiv(feeBase, FEE_BP, 10000);
    const pool = sum(ln) + grossup + capAdj + fee, a = f.ll.area, charge = mulDiv(pool, a.t, a.b);
    return { ln, V, occUsed, grossup, C, limit, capAdj, feeBase, fee, pool, area: a, charge,
      L: { grossup: n + 1, cap: n + 2, fee: n + 3, pool: n + 4, share: n + 5, charge: n + 6 } };
  }

  // Releases as behaviours. Custom starts from Rules v2 so its remaining mistakes can be fixed by hand.
  const VERSIONS = {
    "Rules v1": { feeBase: "lease", capital: "threshold", area: "original", capBase: "statement", grossup: "occupancy", cite: "base" },
    "Rules v2": { feeBase: "lease", capital: "ledger", area: "amended", capBase: "statement", grossup: "any", cite: "governing" },
  };
  const OPTIONS = {
    feeBase: [["statement", "recompute the fee on the base printed on the statement"], ["lease", "rebuild the fee base from the lease exclusions"]],
    capital: [["threshold", "repair lines of $25,000 or more are capital"], ["ledger", "general ledger class decides capital"]],
    area: [["original", "areas from the original lease"], ["amended", "areas from the latest amendment"]],
    capBase: [["statement", "cap base year printed on the statement"], ["lease", "cap base year from the governing clause"]],
    grossup: [["ignore", "gross-up not checked"], ["any", "flag any gross-up"], ["occupancy", "recompute gross-up from actual occupancy"]],
    cite: [["base", "cite the original lease section"], ["governing", "cite the governing clause (amendment if any)"]],
  };
  const LABEL = { feeBase: "Management fee base", capital: "Capital items", area: "Rentable area", capBase: "Cap base year", grossup: "Gross-up", cite: "Citations" };
  let custom = Object.assign({}, VERSIONS["Rules v2"]);

  // The rule engine: reads the lease abstract and the statement, returns findings in tenant cents.
  function audit(f, cfg) {
    const S = statement(f), out = [], gov = (topic) => { const a = f.amend.filter((x) => x.topic === topic).pop(); return a ? a.sec : SEC[topic]; };
    const cite = (topic) => (cfg.cite === "governing" ? gov(topic) : SEC[topic]);
    const share = (amt) => mulDiv(amt, S.area.t, S.area.b);
    const capitalLines = S.ln.filter((x) => (cfg.capital === "ledger" ? x.gl === "capital" : x.cat === "repairs" && x.amt >= THRESHOLD));
    const bld = []; // building-level overcharges
    capitalLines.forEach((x) => bld.push({ rule: "capital", line: x.line, b: x.amt }));
    // Cap: compare the statement's capped controllables with the limit from the base year this release trusts.
    const baseYear = cfg.capBase === "lease" ? f.capBase : f.ll.capBase, limit = capLimit(f.hist[baseYear], CAP_BP, f.year - baseYear);
    const capOver = Math.min(S.C, S.limit) - Math.min(S.C, limit); if (capOver > 0) bld.push({ rule: "cap", line: S.L.cap, b: capOver });
    // Gross-up.
    if (cfg.grossup === "any" && S.grossup > 0) bld.push({ rule: "grossup", line: S.L.grossup, b: S.grossup });
    if (cfg.grossup === "occupancy") { const right = f.occ < GROSS_TO ? mulDiv(S.V, GROSS_TO - f.occ, f.occ) : 0; if (S.grossup - right > 0) bld.push({ rule: "grossup", line: S.L.grossup, b: S.grossup - right }); }
    // Management fee.
    const feeBase = cfg.feeBase === "statement" ? S.feeBase : S.ln.filter((x) => !FEE_EXCL.includes(x.cat) && !capitalLines.includes(x)).reduce((t, x) => t + x.amt, 0);
    const feeRight = mulDiv(feeBase, FEE_BP, 10000); if (S.fee - feeRight > 0) bld.push({ rule: "fee", line: S.L.fee, b: S.fee - feeRight });
    bld.forEach((x) => out.push({ rule: x.rule, line: x.line, b: x.b, amt: share(x.b), sec: cite(x.rule) }));
    // Pro-rata share on the corrected pool.
    let area = Object.assign({}, f.area); if (cfg.area === "amended") f.amend.filter((a) => a.topic === "area").forEach((a) => Object.assign(area, a.set));
    const fixedPool = S.pool - bld.reduce((t, x) => t + x.b, 0), right = mulDiv(fixedPool, area.t, area.b), areaOver = share(fixedPool) - right;
    if (areaOver > 0) out.push({ rule: "area", line: S.L.share, b: null, amt: areaOver, sec: cite("area") });
    const findings = out.filter((x) => x.amt >= MIN_FINDING);
    return { S, findings, recomputed: right, area, total: findings.reduce((t, x) => t + x.amt, 0) };
  }

  function runAll(cfg) {
    const res = FILES.map((f) => {
      const A = audit(f, cfg), key = (x) => x.rule + "@" + x.line, got = new Map(A.findings.map((x) => [key(x), x])), want = new Map(f.gold.map((x) => [key(x), x]));
      const missed = f.gold.filter((g) => !got.has(key(g))), falseFlags = A.findings.filter((x) => !want.has(key(x)));
      const wrongAmt = A.findings.filter((x) => want.has(key(x)) && want.get(key(x)).amt !== x.amt), wrongCite = A.findings.filter((x) => want.has(key(x)) && want.get(key(x)).sec !== x.sec);
      return { f, A, missed, falseFlags, wrongAmt, wrongCite, ok: !missed.length && !falseFlags.length && !wrongAmt.length && !wrongCite.length };
    });
    const n = (k) => res.reduce((t, x) => t + x[k].length, 0), files = (k) => res.filter((x) => x[k].length).length;
    const missedCents = res.reduce((t, x) => t + x.missed.reduce((u, g) => u + g.amt, 0), 0), falseCents = res.reduce((t, x) => t + x.falseFlags.reduce((u, g) => u + g.amt, 0), 0);
    return { res, missed: n("missed"), falseFlags: n("falseFlags"), wrongAmt: n("wrongAmt"), wrongCite: n("wrongCite"), missedCents, falseCents, passed: res.filter((x) => x.ok).length, files };
  }

  // Rendering.
  let ver = "Rules v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const usd = (c) => (c < 0 ? "-$" : "$") + (Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = (v) => v.toLocaleString("en-US");
  const pct = (t, b) => (t / b * 100).toFixed(4) + "%";
  function stmtTable(f, S) {
    const r = (line, desc, amt, extra) => `<tr><td class="mono">${line}</td><td>${desc}</td><td class="mono" style="text-align:right">${amt}</td>${extra !== undefined ? `<td class="small note">${extra}</td>` : "<td></td>"}</tr>`;
    return `<div class="tablewrap"><table><thead><tr><th>Line</th><th>Item</th><th style="text-align:right">Amount</th><th>Ledger</th></tr></thead><tbody>
      ${S.ln.map((x) => r(x.line, esc(x.desc), usd(x.amt), x.gl === "capital" ? '<span class="pill warn">capital</span>' : "operating")).join("")}
      ${r(S.L.grossup, `Gross-up adjustment (occupancy ${S.occUsed}% used)`, usd(S.grossup), "")}
      ${r(S.L.cap, `Controllable cap adjustment (base year ${f.ll.capBase}, limit ${usd(S.limit)})`, usd(S.capAdj), "")}
      ${r(S.L.fee, `Management fee, 4% of ${usd(S.feeBase)}`, usd(S.fee), "")}
      ${r(S.L.pool, "<b>Total CAM pool</b>", `<b>${usd(S.pool)}</b>`, "")}
      ${r(S.L.share, `Tenant share ${num(S.area.t)} / ${num(S.area.b)} RSF`, pct(S.area.t, S.area.b), "")}
      ${r(S.L.charge, "<b>Tenant CAM charge</b>", `<b>${usd(S.charge)}</b>`, "")}</tbody></table></div>`;
  }
  function leaseCard(f) {
    const items = [[SEC.area, `Premises ${num(f.area.t)} RSF in a building of ${num(f.area.b)} RSF; share = premises / building.`],
      [SEC.fee, "Management fee of 4% of operating costs."], [SEC.grossup, `Variable costs (cleaning, electricity) grossed up to ${GROSS_TO}% occupancy when actual occupancy is below ${GROSS_TO}%.`],
      [SEC.cap, `Controllable costs (cleaning, landscaping, security, repairs, parking) may not exceed the ${f.capBase} amount grown 5% a year, compounding.`],
      [SEC.capital, "Capital replacements are excluded from operating costs."]];
    return `<ul class="small" style="margin:4px 0;padding-left:18px">${items.map(([s, t]) => `<li><b>${s}</b> ${esc(t)}</li>`).join("")}${f.amend.map((a) => `<li><b>${a.sec}</b> ${esc(a.text)}</li>`).join("")}</ul>
      <div class="note small">Past statements: controllable costs ${Object.entries(f.hist).map(([y, v]) => `${y} ${usd(v)}`).join(", ")}. Occupancy ${f.year}: ${f.occ}%.</div>`;
  }
  const findingRow = (x, status, cls, note) => `<tr><td>${RULE_NAME[x.rule]}</td><td class="mono">${esc(x.sec)} · Statement line ${x.line}</td><td class="mono" style="text-align:right">+${usd(x.amt)}</td><td><span class="pill ${cls}">${status}</span>${note ? ` <span class="small note">${note}</span>` : ""}</td></tr>`;
  function render() {
    $("cmq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("cmq-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(cfgOf(ver)), B = runAll(VERSIONS["Rules v1"]), N = FILES.length;
    const stat = (v, l, sub) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}${sub ? ` <span class="mono">${sub}</span>` : ""}</div></div>`;
    $("cmq-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${R.passed === N ? "good" : "warn"})">${R.passed}<small> / ${N}</small></div><div class="small note">statements audited exactly right</div></div>`
      + stat(R.missed, R.missed === 1 ? "missed overcharge" : "missed overcharges", `(${usd(R.missedCents)})`) + stat(R.falseFlags, R.falseFlags === 1 ? "false flag" : "false flags", `(${usd(R.falseCents)})`)
      + stat(R.wrongAmt, R.wrongAmt === 1 ? "finding with a wrong amount" : "findings with a wrong amount") + stat(R.wrongCite, R.wrongCite === 1 ? "wrong citation" : "wrong citations");
    if (ver === "Rules v1") $("cmq-reg").textContent = "Rules v1 is the baseline. A statement passes when the findings match the hand-marked ones exactly: same rule, statement line, clause and amount to the cent.";
    else {
      const fixed = R.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.f.id), broke = R.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.f.id);
      $("cmq-reg").innerHTML = `Against Rules v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(FILES.map((f) => f.trap))];
    $("cmq-traps").innerHTML = `<div class="label">Statements passed, by planted case</div>` + traps.map((t) => {
      const xs = R.res.filter((x) => x.f.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:230px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("cmq-list").innerHTML = R.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const f = x.f, A = x.A, key = (y) => y.rule + "@" + y.line, want = new Map(f.gold.map((g) => [key(g), g]));
      const rows = A.findings.map((y) => { const g = want.get(key(y));
        if (!g) return findingRow(y, "false flag", "bad", "");
        const notes = []; if (g.amt !== y.amt) notes.push(`expected ${usd(g.amt)}`); if (g.sec !== y.sec) notes.push(`expected ${esc(g.sec)}`);
        return findingRow(y, notes.length ? (g.amt !== y.amt ? "wrong amount" : "wrong citation") : "matches", notes.length ? "warn" : "good", notes.join("; ")); })
        .concat(x.missed.map((g) => findingRow(g, "missed", "bad", "not found by this release"))).join("");
      const flagged = new Set(A.findings.map((y) => y.rule)).size;
      const gTotal = f.gold.reduce((t, g) => t + g.amt, 0);
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${f.id} · ${esc(f.tenant)} · ${esc(f.property)}</b><span><span class="pill info">${f.trap}</span> ${x.ok ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'}</span></div>
        <div class="meta">Landlord: ${esc(f.landlord)} · reconciliation year ${f.year} · ${RULES.length - flagged} of ${RULES.length} rules clear, ${flagged} flagged</div>
        <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Rule</th><th>Citation</th><th style="text-align:right">Tenant overcharge</th><th>Against the hand-marked findings</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="small note">No findings, and none expected.</td></tr>'}</tbody></table></div>
        <div class="note small" style="margin-top:4px">Hand-marked overcharge ${usd(gTotal)} · this release finds ${usd(A.total)} · tenant billed ${usd(A.S.charge)}, recomputed by this release ${usd(A.recomputed)}, difference ${usd(A.S.charge - A.recomputed)}${A.S.charge - A.recomputed !== A.total ? ` (${usd(A.S.charge - A.recomputed - A.total)} is cent rounding or items under $1.00)` : ""}.</div>
        <details style="margin-top:6px"><summary class="small">Lease abstract and reconciliation statement</summary><div class="grid2" style="margin-top:6px"><div><div class="label">Lease abstract (invented)</div>${leaseCard(f)}</div><div><div class="label">Statement ${f.year} (invented)</div>${stmtTable(f, A.S)}</div></div></details></div>`;
    }).join("") || '<p class="note">Every statement passes for this release.</p>';
  }
  function renderStatic() {
    $("cmq-custom").innerHTML = `<div class="label">Build your own rule release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="cmq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("cmq-method").innerHTML = `<div class="label">Placeholder rules every release applies</div><ul class="small" style="margin:4px 0 0;padding-left:18px">
      <li>Money is held in whole cents; every product and share is rounded half up to the cent once.</li>
      <li>Fee base: operating lines minus real estate taxes, insurance and capital lines, before gross-up and cap.</li>
      <li>Gross-up: variable costs times (95 minus occupancy) over occupancy, only when occupancy is below 95%.</li>
      <li>Cap: the statement's controllable total may not exceed the base-year amount times 1.05 per year since the base year.</li>
      <li>Each building-level overcharge is turned into the tenant's amount at the share the statement billed; the share finding compares the corrected pool at the billed and the governing area. Findings under $1.00 are dropped.</li></ul>
      <p class="note" style="margin:8px 0 0">Simplified placeholders, not legal or accounting advice.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("cmq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("cmq-filter").onchange = () => { onlyBad = $("cmq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("cmq-c-" + k).onchange = () => { custom[k] = $("cmq-c-" + k).value; render(); }));
    render();
  });
})();
