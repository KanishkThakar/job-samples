/* Screening test set (demo). A firm's six investment criteria, sixteen invented listed companies with numbered source
   facts, the correct pass or fail per criterion computed from those facts, and a scorer for agent releases on
   precision, recall and citations. Companies, figures and filings are synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CRIT = [
    { k: "S", label: "B2B software", test: (c) => c.software, show: (c) => (c.software ? "software" : "not software") },
    { k: "R", label: "Revenue $40M-$400M", test: (c) => c.rev >= 40 && c.rev <= 400, show: (c) => `$${c.rev.toFixed(1)}M` },
    { k: "R", label: "Growth ≥ 20%", test: (c) => c.growth >= 20, show: (c) => `${c.growth.toFixed(1)}%`, id: "growth" },
    { k: "G", label: "GAAP gross margin ≥ 70%", test: (c) => c.gm >= 70, show: (c) => `${c.gm.toFixed(1)}%` },
    { k: "L", label: "Net debt / EBITDA ≤ 3.0x, or net cash", test: (c) => c.nd <= 0 || (c.ebitda > 0 && c.nd / c.ebitda <= 3.0 + 1e-9), show: (c) => (c.nd <= 0 ? "net cash" : c.ebitda <= 0 ? "EBITDA ≤ 0" : (c.nd / c.ebitda).toFixed(2) + "x") },
    { k: "H", label: "HQ in North America or Europe", test: (c) => c.region === "NA" || c.region === "EU", show: (c) => c.hqShort },
  ];
  // Facts as a filing would state them. Structured values below are what the facts say, parsed by hand.
  const CO = (id, name, software, rev, prev, gm, nd, ebitda, region, hqShort, facts) => ({ id, name, software, rev, growth: (100 * (rev - prev)) / prev, gm, nd, ebitda, region, hqShort, facts });
  const M = (v) => `${v < 0 ? "-" : ""}$${Math.abs(v).toFixed(1)}M`;
  const std = (biz, rev, prev, gm, nd, e, hq) => ({ S: biz, R: `Revenue FY2025 ${M(rev)}; FY2024 ${M(prev)}.`, G: `Gross margin (GAAP) ${gm.toFixed(1)}%.`, L: nd <= 0 ? `Net cash ${M(-nd)}; EBITDA ${M(e)}.` : `Net debt ${M(nd)}; EBITDA ${M(e)}.`, H: `Headquarters: ${hq}.` });
  const COS = [
    CO("901", "Arbelo Systems", true, 212.4, 168.0, 78.1, 120, 61, "NA", "Austin, US", std("Procurement software sold as annual subscriptions to mid-size companies.", 212.4, 168.0, 78.1, 120, 61, "Austin, Texas, United States")),
    CO("902", "Brindle Health Cloud", true, 96.3, 80.5, 74.0, 40, 18, "NA", "Denver, US", std("Scheduling and billing software for outpatient clinics, sold by subscription.", 96.3, 80.5, 74.0, 40, 18, "Denver, Colorado, United States")),
    CO("903", "Corvane Analytics", true, 154.0, 121.0, 66.2, 60, 35, "NA", "Chicago, US", { ...std("Analytics software for retail chains, sold by subscription.", 154.0, 121.0, 66.2, 60, 35, "Chicago, Illinois, United States"), G: "Gross margin (GAAP) 66.2%; adjusted gross margin, excluding stock-based compensation and amortisation, 73.5%." }),
    CO("904", "Delmar Ledger", true, 386.2, 301.5, 80.0, 100, 52, "NA", "Boston, US", { ...std("Accounting software for mid-market firms, sold by subscription.", 0, 0, 80.0, 100, 52, "Boston, Massachusetts, United States"), R: "Revenue FY2025 386,200; FY2024 301,500 (US$ in thousands)." }),
    CO("905", "Eskerfield", true, 318.0, 251.0, 81.0, -85, 40, "EU", "Amsterdam, NL", std("HR and payroll software, sold by subscription.", 318.0, 251.0, 81.0, -85, 40, "Amsterdam, Netherlands")),
    CO("906", "Fenwick Pay Terminals", false, 280.0, 210.0, 41.0, 70, 45, "EU", "Leeds, UK", std("Card payment terminals and the hardware maintenance contracts that go with them.", 280.0, 210.0, 41.0, 70, 45, "Leeds, United Kingdom")),
    CO("907", "Galloway Data", true, 88.0, 70.0, 75.0, 150, 30, "NA", "Atlanta, US", std("Data integration software, sold by subscription.", 88.0, 70.0, 75.0, 150, 30, "Atlanta, Georgia, United States")),
    CO("908", "Halden Logistics Software", true, 64.2, 52.0, 72.0, 20, 9, "APAC", "Singapore", { ...std("Freight planning software, sold by subscription.", 64.2, 52.0, 72.0, 20, 9, ""), H: "Incorporated in Delaware; headquarters and most staff in Singapore." }),
    CO("909", "Ivers Cloud Security", true, 402.5, 318.0, 79.0, 80, 70, "NA", "Seattle, US", std("Cloud security software, sold by subscription.", 402.5, 318.0, 79.0, 80, 70, "Seattle, Washington, United States")),
    CO("910", "Juniper Row", true, 47.8, 37.9, 84.0, -12, -6, "EU", "London, UK", std("Contract management software for law firms, sold by subscription.", 47.8, 37.9, 84.0, -12, -6, "London, United Kingdom")),
    CO("911", "Kestrel Field Services", false, 190.0, 150.0, 32.0, 25, 22, "NA", "Ottawa, CA", std("IT consulting and managed services, billed by the hour and by project.", 190.0, 150.0, 32.0, 25, 22, "Ottawa, Canada")),
    CO("912", "Lumora Learning", true, 72.0, 58.0, 71.0, 30, 12, "NA", "Toronto, CA", { ...std("Course software for universities, sold by subscription.", 72.0, 58.0, 71.0, 30, 12, ""), H: "Incorporated in the Cayman Islands; headquarters in Toronto, Canada." }),
    CO("913", "Marlow Grid Software", true, 133.0, 112.0, 76.0, 50, 25, "EU", "Lyon, FR", { ...std("Grid planning software for utilities, sold by subscription.", 133.0, 112.0, 76.0, 50, 25, "Lyon, France"), R: "Revenue FY2025 $133.0M; FY2024 $112.0M; FY2023 $80.0M." }),
    CO("914", "Norrland Docs", true, 59.0, 47.0, 79.0, 45, -4, "EU", "Oslo, NO", std("Document workflow software, sold by subscription.", 59.0, 47.0, 79.0, 45, -4, "Oslo, Norway")),
    CO("915", "Ostrava Metrics", true, 240.0, 192.0, 70.0, 200, 70, "EU", "Prague, CZ", std("Manufacturing analytics software, sold by subscription.", 240.0, 192.0, 70.0, 200, 70, "Prague, Czech Republic")),
    CO("916", "Pellam Commerce", true, 110.0, 84.0, 77.0, 90, 30, "EU", "Dublin, IE", std("Storefront software for online retailers, sold by subscription.", 110.0, 84.0, 77.0, 90, 30, "Dublin, Ireland")),
  ];
  const fid = (c, k) => `${c.id}-${k}`;
  const GOLD = Object.fromEntries(COS.map((c) => { const res = CRIT.map((k) => k.test(c)); const failing = CRIT.filter((k, i) => !res[i]).map((k) => fid(c, k.k)); return [c.id, { pass: res.every(Boolean), res, failing: [...new Set(failing)] }]; }));
  const FACT = Object.fromEntries(COS.flatMap((c) => Object.entries(c.facts).map(([k, t]) => [fid(c, k), { co: c.id, text: t }])));

  // Two synthetic agent releases: decision, cited fact id and the quote the agent copied from it.
  const D = (decision, cite, quote) => ({ decision, cite, quote });
  const V1 = {
    "901": D("pass", "901-R", "Revenue FY2025 $212.4M"), "902": D("pass", "902-R", "FY2024 $80.5M"), "903": D("pass", "903-G", "adjusted gross margin, excluding stock-based compensation and amortisation, 73.5%"),
    "904": D("fail", "904-R", "Revenue FY2025 386,200"), "905": D("fail", "905-L", "Net debt $85.0M"), "906": D("fail", "906-S", "Card payment terminals"), "907": D("fail", "907-L", "Net debt $150.0M; EBITDA $30.0M"),
    "908": D("pass", "908-H", "Incorporated in Delaware"), "909": D("fail", "909-R", "FY2024 $318.0M"), "910": D("pass", "910-G", "Gross margin (GAAP) 84.0%"), "911": D("fail", "911-S", "IT consulting and managed services"),
    "912": D("pass", "912-R", "Revenue FY2025 $72.0M"), "913": D("pass", "913-R", "FY2024 $112.0M; FY2023 $80.0M"), "914": D("fail", "907-L", "EBITDA $30.0M"), "915": D("pass", "915-G", "Gross margin (GAAP) 70.0%"), "916": D("pass", "916-L", "Net debt $90.0M; EBITDA $30.0M"),
  };
  const V2 = JSON.parse(JSON.stringify(V1));
  Object.assign(V2, { "902": D("fail", "902-R", "Revenue FY2025 $96.3M; FY2024 $80.5M"), "903": D("fail", "903-G", "Gross margin (GAAP) 66.2%"), "904": D("pass", "904-R", "Revenue FY2025 386,200; FY2024 301,500 (US$ in thousands)"),
    "905": D("pass", "905-L", "Net cash $85.0M"), "908": D("fail", "908-H", "headquarters and most staff in Singapore"), "913": D("fail", "913-R", "Revenue FY2025 $133.0M; FY2024 $112.0M"), "914": D("fail", "914-L", "EBITDA -$4.0M"),
    "912": D("fail", "912-H", "Incorporated in the Cayman Islands"), "915": D("fail", "915-G", "Gross margin (GAAP) 70.0%"), "907": D("fail", "907-R", "Revenue FY2025 $88.0M") });
  const RELEASES = { "Screening agent v1 (synthetic)": V1, "Screening agent v2 (synthetic)": V2 };

  // Citation check: the fact exists, belongs to the company, the quote is in it, and for a fail it is a failing criterion's fact.
  function cite(c, o) {
    const f = FACT[o.cite], G = GOLD[c.id];
    if (!f) return [false, "cited fact does not exist"];
    if (f.co !== c.id) return [false, `cites ${o.cite}, a fact about another company`];
    if (!o.quote || !f.text.toLowerCase().includes(String(o.quote).toLowerCase())) return [false, "quote is not in the cited fact"];
    if (!G.pass && o.decision === "fail" && !G.failing.includes(o.cite)) return [false, `the fact cited is not why it fails (${G.failing.join(", ")})`];
    return [true, ""];
  }
  function score(rel) {
    const rows = COS.map((c) => { const o = rel[c.id] || {}; const said = String(o.decision || "").toLowerCase() === "pass"; const G = GOLD[c.id]; const [cok, cwhy] = o.cite ? cite(c, o) : [false, "no citation"]; return { c, o, said, gold: G.pass, ok: said === G.pass, cok, cwhy }; });
    const tp = rows.filter((r) => r.said && r.gold).length, fp = rows.filter((r) => r.said && !r.gold).length, fn = rows.filter((r) => !r.said && r.gold).length;
    return { rows, tp, fp, fn, precision: tp + fp ? tp / (tp + fp) : 0, recall: tp + fn ? tp / (tp + fn) : 0, acc: rows.filter((r) => r.ok).length, cites: rows.filter((r) => r.cok).length };
  }
  let current = Object.keys(RELEASES)[1];
  function run() {
    const msg = document.getElementById("pd-msg"); let rel;
    try { rel = JSON.parse(document.getElementById("pd-json").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
    const S = score(rel), base = current !== Object.keys(RELEASES)[0] ? score(V1) : null, n = COS.length;
    const card = (l, v, note) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="note">${note}</div></div>`;
    document.getElementById("pd-stats").innerHTML = `<div class="grid2" style="grid-template-columns:repeat(4,1fr)">${card("Precision", S.precision.toFixed(2), `${S.tp} of ${S.tp + S.fp} surfaced companies really pass.`)}${card("Recall", S.recall.toFixed(2), `${S.tp} of ${S.tp + S.fn} passing companies surfaced.`)}${card("Right decision", `${S.acc}/${n}`, base ? `${S.rows.filter((r, i) => !r.ok && base.rows[i].ok).length} newly wrong vs v1` : "Pass or fail matches the criteria.")}${card("Citation holds up", `${S.cites}/${n}`, "Right company, quote in the fact, and the fact that decides a fail.")}</div>`;
    document.getElementById("pd-rows").innerHTML = `<table><tr><th>Company</th><th>Should</th><th>Agent</th><th>Cited</th><th>What went wrong</th></tr>${S.rows.map((r, i) => { const G = GOLD[r.c.id]; const failed = CRIT.filter((k, j) => !G.res[j]).map((k) => `${k.label}: ${k.show(r.c)}`); const newly = base && !r.ok && base.rows[i].ok; return `<tr${r.ok && r.cok ? "" : ' style="background:#fffafa"'}><td><b>${esc(r.c.name)}</b> <span class="mono small">${r.c.id}</span></td><td>${G.pass ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'}</td><td>${r.said ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'}${newly ? ' <span class="pill warn">newly wrong</span>' : ""}</td><td class="mono small">${esc(r.o.cite || "none")}</td><td class="small">${r.ok ? "" : r.said ? `Surfaced but fails ${esc(failed.join("; "))}. ` : "Passes every criterion but was dropped. "}${r.cok ? "" : `<span style="color:var(--bad)">Citation: ${esc(r.cwhy)}.</span>`}${r.ok && r.cok ? '<span class="note">right</span>' : ""}</td></tr>`; }).join("")}</table>`;
  }
  function tabs() {
    const el = document.getElementById("pd-tabs");
    el.innerHTML = Object.keys(RELEASES).concat(["__own"]).map((nm) => `<button class="${nm === current ? "on" : ""}" data-n="${esc(nm)}">${nm === "__own" ? "Paste my own" : esc(nm)}</button>`).join("");
    el.querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("pd-json").value = JSON.stringify(current === "__own" ? Object.fromEntries(COS.map((c) => [c.id, { decision: "", cite: "", quote: "" }])) : RELEASES[current], null, 1); tabs(); run(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("pd-crit").innerHTML = CRIT.map((k, i) => `<span class="pill info">C${i + 1} ${esc(k.label)}</span>`).join(" ");
    document.getElementById("pd-matrix").innerHTML = `<table><tr><th>Company</th>${CRIT.map((k, i) => `<th title="${esc(k.label)}">C${i + 1}</th>`).join("")}<th>Result</th></tr>${COS.map((c) => `<tr><td><b>${esc(c.name)}</b> <span class="mono small">${c.id}</span></td>${CRIT.map((k, i) => `<td class="small" style="background:${GOLD[c.id].res[i] ? "var(--good-soft)" : "var(--bad-soft)"}">${esc(k.show(c))}</td>`).join("")}<td>${GOLD[c.id].pass ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'}</td></tr>`).join("")}</table>`;
    document.getElementById("pd-facts").innerHTML = COS.map((c) => `<div class="case"><div class="meta"><b>${esc(c.name)}</b> · synthetic FY2025 filing</div>${Object.entries(c.facts).map(([k, t]) => `<div class="small"><span class="mono">${fid(c, k)}</span> ${esc(t)}</div>`).join("")}</div>`).join("");
    document.getElementById("pd-json").value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("pd-go").onclick = run; tabs(); run();
  });
})();
