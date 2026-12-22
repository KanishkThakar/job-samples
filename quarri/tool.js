/* Timber unit and grade reconciliation test set (demo). An invented mill's December loads, each with log scale
   readings, a contract, and sales tally lines, with hard cases planted on purpose: competing log scales, nominal sizes
   sold as actual, green tally sold dry, a regrade at the planer, a board-feet tally next to cubic metres, a split
   ticket, a late ticket, and a plain load that should be easy. The true volume, grade and margin come from the
   all-correct mapping. Each release is a set of mapping rules; the tool runs every load through it step by step and
   reports what does not reconcile, by how much and the first step that went wrong. All figures are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const r2 = (v) => Math.round(v * 100) / 100;
  const money = (v) => (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const BF_M3 = 0.00235974; // one board foot in cubic metres
  const NOMINAL = { "2x4": (1.5 * 3.5) / (2 * 4), "2x6": (1.5 * 5.5) / (2 * 6) }; // actual over nominal cross-section
  const SHRINK = 0.93; // invented green to kiln-dried volume factor
  const PRICE = { Select: 520, "No.1": 410, "No.2": 330 }; // invented $ per m3 by grade
  const LOG_COST = 92, PROC_COST = 41; // invented $ per m3 of logs bought and processed
  const PERIOD_END = "2026-12-31";

  const T = (ticket, date, qty, unit, basis, state, grade, extra) => Object.assign({ ticket, date, qty, unit, basis, state, grade }, extra || {});
  const CASES = [
    { id: "L1", tag: "plain load", sawn: "2026-12-03", scale: { seller: 52.0, buyer: 52.0 }, contract: "seller", lines: [T("T101", "2026-12-08", 24.6, "m3", "actual", "dry", "No.1")] },
    { id: "L2", tag: "competing log scales", sawn: "2026-12-05", scale: { seller: 38.6, buyer: 38.1 }, contract: "buyer", lines: [T("T201", "2026-12-11", 18.4, "m3", "actual", "dry", "No.2")] },
    { id: "L3", tag: "nominal sold as actual", sawn: "2026-12-07", scale: { seller: 41.0, buyer: 40.7 }, contract: "seller", lines: [T("T301", "2026-12-14", 28.0, "m3", "nominal", "dry", "No.1", { size: "2x6" })] },
    { id: "L4", tag: "green tally, sold dry", sawn: "2026-12-09", scale: { seller: 40.0, buyer: 40.0 }, contract: "seller", lines: [T("T401", "2026-12-18", 22.0, "m3", "actual", "green", "No.1")] },
    { id: "L5", tag: "regrade at the planer", sawn: "2026-12-10", scale: { seller: 39.5, buyer: 39.2 }, contract: "seller", lines: [T("T501", "2026-12-17", 12.0, "m3", "actual", "dry", "Select", { planer: "No.1" }), T("T501", "2026-12-17", 9.5, "m3", "actual", "dry", "No.1")] },
    { id: "L6", tag: "board feet at site B", sawn: "2026-12-12", scale: { seller: 30.0, buyer: 30.0 }, contract: "seller", lines: [T("T601", "2026-12-19", 8900, "bf", "nominal", "dry", "No.2", { size: "2x4" })] },
    { id: "L7", tag: "split ticket", sawn: "2026-12-15", scale: { seller: 37.0, buyer: 36.8 }, contract: "seller", lines: [T("T701", "2026-12-20", 11.2, "m3", "actual", "dry", "No.2"), T("T702", "2026-12-22", 9.8, "m3", "actual", "dry", "No.2")] },
    { id: "L8", tag: "late ticket", sawn: "2026-12-29", scale: { seller: 35.5, buyer: 35.5 }, contract: "seller", lines: [T("T801", "2027-01-04", 19.6, "m3", "actual", "dry", "No.1")] }
  ];

  const OPTIONS = {
    late: [["load", "Book a ticket to the month the load was sawn"], ["ticket", "Book a ticket to its own date (drop after 31 Dec)"]],
    split: [["all", "Merge every ticket for the load"], ["first", "Keep only the first ticket per load"]],
    scale: [["contract", "Use the log scale the contract names"], ["seller", "Always use the seller's scale"]],
    units: [["convert", "Convert board feet to m3 (x 0.00235974)"], ["asm3", "Read every tally as m3"]],
    size: [["actual", "Convert nominal sizes to actual"], ["nominal", "Take nominal volume as actual"]],
    shrink: [["apply", "Shrink green tally to dry (x 0.93)"], ["ignore", "No shrinkage"]],
    grade: [["planer", "Price at the planer grade"], ["green", "Price at the green chain grade"]]
  };
  const LABEL = { late: "Late tickets", split: "Split tickets", scale: "Log scale", units: "Mixed units", size: "Nominal sizes", shrink: "Moisture shrinkage", grade: "Regrades" };
  const STEPS = ["tickets", "scale", "units", "size", "shrink", "grade"];
  const STEP_LABEL = { tickets: "ticket matching", scale: "log scale", units: "unit conversion", size: "nominal to actual", shrink: "moisture shrinkage", grade: "grade and price" };
  const GOLD_OPTS = { late: "load", split: "all", scale: "contract", units: "convert", size: "actual", shrink: "apply", grade: "planer" };
  const RELEASES = {
    "Release A": { late: "ticket", split: "all", scale: "seller", units: "convert", size: "nominal", shrink: "apply", grade: "green" },
    "Release B": { late: "ticket", split: "first", scale: "contract", units: "convert", size: "actual", shrink: "apply", grade: "planer" }
  };
  const custom = Object.assign({}, GOLD_OPTS);
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  // The mapping, step by step. Every step's output is kept so a wrong one can be found.
  function run(c, o) {
    const tr = {};
    let lines = c.lines;
    if (o.late === "ticket") lines = lines.filter((l) => l.date <= PERIOD_END);
    if (o.split === "first") { const f = c.lines[0].ticket; lines = lines.filter((l) => l.ticket === f); }
    tr.tickets = [...new Set(lines.map((l) => l.ticket))].join(", ") || "none";
    const logs = o.scale === "contract" ? c.scale[c.contract] : c.scale.seller;
    tr.scale = r2(logs);
    let v = lines.map((l) => (l.unit === "bf" && o.units === "convert" ? l.qty * BF_M3 : l.qty));
    tr.units = r2(v.reduce((s, x) => s + x, 0));
    v = v.map((x, i) => (lines[i].basis === "nominal" && o.size === "actual" ? x * NOMINAL[lines[i].size] : x));
    tr.size = r2(v.reduce((s, x) => s + x, 0));
    v = v.map((x, i) => (lines[i].state === "green" && o.shrink === "apply" ? x * SHRINK : x));
    tr.shrink = r2(v.reduce((s, x) => s + x, 0));
    const grades = lines.map((l) => (o.grade === "planer" && l.planer ? l.planer : l.grade));
    const revenue = v.reduce((s, x, i) => s + x * PRICE[grades[i]], 0);
    tr.grade = r2(revenue);
    const cost = logs * (LOG_COST + PROC_COST);
    return { tr, volume: tr.shrink, grade: [...new Set(grades)].join(" + ") || "none", revenue: r2(revenue), cost: r2(cost), margin: r2(revenue - cost) };
  }
  function check(c, o) {
    const g = run(c, GOLD_OPTS), r = run(c, o);
    const bad = STEPS.find((s) => r.tr[s] !== g.tr[s]);
    return { g, r, step: bad || null, dVol: r2(r.volume - g.volume), dMargin: r2(r.margin - g.margin), ok: !bad && r.grade === g.grade && r.margin === g.margin };
  }
  const runAll = (o) => CASES.map((c) => ({ c, k: check(c, o) }));
  if (typeof module === "object" && module) module.exports = { CASES, RELEASES, OPTIONS, GOLD_OPTS, run, check, runAll, STEPS, BF_M3, NOMINAL, SHRINK, PRICE, LOG_COST, PROC_COST };

  let ver = "Release A", sel = "L1";
  const fmtStep = (s, x) => (s === "tickets" ? esc(x) : s === "grade" ? money(x) : x.toFixed(2) + " m3");
  function render() {
    $("qmy-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("qmy-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const ok = R.filter((x) => x.k.ok).length;
    const absM = r2(R.reduce((s, x) => s + Math.abs(x.k.dMargin), 0)), absV = r2(R.reduce((s, x) => s + Math.abs(x.k.dVol), 0));
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("qmy-stats").innerHTML = st("Loads that reconcile", ok, ok === R.length ? "good" : "warn", "of " + R.length) + st("Margin off", money(absM), absM ? "bad" : "good", "sum of absolute gaps") + st("Volume off", absV.toFixed(2) + " m3", absV ? "bad" : "good", "sum of absolute gaps") + st("Steps that broke", R.filter((x) => x.k.step).length, R.some((x) => x.k.step) ? "bad" : "good", "loads with a wrong step");
    const worse = R.filter((x, i) => !x.k.ok && A[i].k.ok).map((x) => x.c.id), better = R.filter((x, i) => x.k.ok && !A[i].k.ok).map((x) => x.c.id);
    $("qmy-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("qmy-list").innerHTML = R.map((x) => `<button class="case ${x.k.ok ? "pass" : "fail"}" data-k="${x.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${x.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${x.c.id}</b> ${esc(x.c.tag)}<div class="meta">${x.k.ok ? "reconciles" : "breaks at " + STEP_LABEL[x.k.step] + ", margin off " + money(x.k.dMargin)}</div><span class="pill ${x.k.ok ? "good" : "bad"}">${x.k.ok ? "ok" : "check"}</span></button>`).join("");
    const x = R.find((q) => q.c.id === sel), c = x.c, k = x.k;
    const lineRows = c.lines.map((l) => `<tr><td class="mono">${l.ticket}</td><td>${l.date}</td><td>${l.qty} ${l.unit}</td><td>${l.basis}${l.size ? " " + l.size : ""}</td><td>${l.state}</td><td>${l.grade}${l.planer ? " (planer: " + l.planer + ")" : ""}</td></tr>`).join("");
    const stepRows = STEPS.map((s) => { const same = k.r.tr[s] === k.g.tr[s]; return `<tr><td>${STEP_LABEL[s]}</td><td>${fmtStep(s, k.r.tr[s])}</td><td>${fmtStep(s, k.g.tr[s])}</td><td><span class="pill ${same ? "good" : "bad"}">${same ? "matches" : s === k.step ? "first wrong step" : "differs"}</span></td></tr>`; }).join("");
    $("qmy-detail").innerHTML = `<div class="label">${c.id}: ${esc(c.tag)}</div><p class="small">Sawn ${c.sawn}. Log scale: seller ${c.scale.seller.toFixed(1)} m3, buyer ${c.scale.buyer.toFixed(1)} m3; contract uses the ${c.contract}'s scale.</p>
      <div class="qmy-wrap"><table style="min-width:520px"><thead><tr><th>Ticket</th><th>Date</th><th>Tally</th><th>Size basis</th><th>Moisture</th><th>Grade</th></tr></thead><tbody>${lineRows}</tbody></table></div>
      <div class="qmy-wrap" style="margin-top:10px"><table style="min-width:520px"><thead><tr><th>Step</th><th>This release</th><th>True</th><th></th></tr></thead><tbody>${stepRows}</tbody></table></div>
      <p class="small">Sold volume ${k.r.volume.toFixed(2)} m3 (true ${k.g.volume.toFixed(2)}), grade ${esc(k.r.grade)} (true ${esc(k.g.grade)}), margin ${money(k.r.margin)} (true ${money(k.g.margin)}, gap ${money(k.dMargin)}). Margin = sales at grade price minus logs at ${money(LOG_COST + PROC_COST)} per m3 bought and processed.</p>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("qmy-custom").innerHTML = `<div class="label">Build your own mapping</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="qmy-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("qmy-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("qmy-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("qmy-c-" + k).onchange = () => { custom[k] = $("qmy-c-" + k).value; render(); }));
    render();
  });
})();
