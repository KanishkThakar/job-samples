/* Estimate draft math test set (demo). Seven invented jobs, each with measured takeoff quantities and a small price
   book, with hard cases planted on purpose: carpet measured in square feet but priced per square yard, a waste factor
   that belongs on flooring and not on labour, two offices that share a framed wall, a bathroom in a tax zone that
   taxes materials only, a quantity changed after the draft, and plain jobs that should price simply. Every job has a
   hand-checked answer (line items, subtotal, markup, tax, total, deposit). Each assistant release is a set of drafting
   behaviours; the tool drafts every job and reports wrong lines, wrong totals and totals that do not add up.
   Jobs, prices and tax zones are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Price book (invented). Prices in cents per price unit. kind: material or labour.
  const BOOK = {
    "PNT-M": { desc: "Wall paint, two coats", unit: "SF", price: 42, kind: "material" },
    "PNT-L": { desc: "Paint labour", unit: "SF", price: 110, kind: "labour" },
    "CPT-M": { desc: "Carpet, cut pile", unit: "SY", price: 3850, kind: "material" },
    "PAD-M": { desc: "Carpet pad", unit: "SY", price: 630, kind: "material" },
    "CPT-L": { desc: "Carpet install labour", unit: "SF", price: 125, kind: "labour" },
    "LVP-M": { desc: "Luxury vinyl plank", unit: "SF", price: 320, kind: "material" },
    "LVP-L": { desc: "LVP install labour", unit: "SF", price: 210, kind: "labour" },
    "FRM-M": { desc: "Partition framing, studs and track", unit: "LF", price: 1400, kind: "material" },
    "FRM-L": { desc: "Framing labour", unit: "LF", price: 950, kind: "labour" },
    "DR-M": { desc: "Interior door, prehung", unit: "EA", price: 21000, kind: "material" },
    "DR-L": { desc: "Door hanging labour", unit: "EA", price: 8500, kind: "labour" },
    "TIL-M": { desc: "Porcelain floor tile", unit: "SF", price: 675, kind: "material" },
    "TIL-L": { desc: "Tile setting labour", unit: "SF", price: 800, kind: "labour" },
    "VAN-M": { desc: "Vanity with top", unit: "EA", price: 64000, kind: "material" },
    "PLB-L": { desc: "Plumbing labour", unit: "HR", price: 9500, kind: "labour" },
    "BSE-M": { desc: "Baseboard, primed MDF", unit: "LF", price: 235, kind: "material" },
    "BSE-L": { desc: "Baseboard install labour", unit: "LF", price: 180, kind: "labour" },
  };
  // Invented tax zones. Simplified placeholders, not real tax rules. Rates in basis points.
  const ZONES = { A: { name: "Zone A (placeholder)", bp: 650, scope: "all", note: "taxes materials and labour at 6.5%" },
    B: { name: "Zone B (placeholder)", bp: 825, scope: "materials", note: "taxes materials only, at 8.25%" } };
  const MARKUP_BP = 1200, DEPOSIT_BP = 3000;

  // Jobs: measured quantities from the takeoff, lines that draw on them, waste on named lines, tax zone.
  const JOBS = [
    { id: "J1", name: "Ashgrove flat repaint", trap: "plain job", zone: "A", meas: { walls: { q: 1240, u: "SF" } },
      lines: [["PNT-M", "walls"], ["PNT-L", "walls"]] },
    { id: "J2", name: "Corbel Street bedroom carpet", trap: "unit mismatch", zone: "A", meas: { floor: { q: 432, u: "SF" } },
      lines: [["CPT-M", "floor"], ["PAD-M", "floor"], ["CPT-L", "floor"]] },
    { id: "J3", name: "Dunmore kitchen LVP", trap: "waste factor", zone: "A", meas: { floor: { q: 640, u: "SF" } }, waste: { pct: 10, on: ["LVP-M"] },
      lines: [["LVP-M", "floor"], ["LVP-L", "floor"]] },
    { id: "J4", name: "Elvaston office fit-out", trap: "shared wall", zone: "A",
      meas: { walls: { u: "LF", rooms: [["Office A", 44], ["Office B", 44]], shared: 10 }, doors: { q: 2, u: "EA" } },
      lines: [["FRM-M", "walls"], ["FRM-L", "walls"], ["DR-M", "doors"], ["DR-L", "doors"]] },
    { id: "J5", name: "Fairlop bathroom refresh", trap: "materials-only tax", zone: "B", meas: { floor: { q: 96, u: "SF" }, vanity: { q: 1, u: "EA" }, plumb: { q: 6, u: "HR" } },
      lines: [["TIL-M", "floor"], ["TIL-L", "floor"], ["VAN-M", "vanity"], ["PLB-L", "plumb"]] },
    { id: "J6", name: "Glenrock hallway tile", trap: "late quantity change", zone: "A", meas: { floor: { q: 180, u: "SF" } }, change: { key: "floor", to: 204 },
      lines: [["TIL-M", "floor"], ["TIL-L", "floor"]] },
    { id: "J7", name: "Hartwell trim and doors", trap: "plain job", zone: "A", meas: { base: { q: 186, u: "LF" }, doors: { q: 3, u: "EA" } },
      lines: [["BSE-M", "base"], ["BSE-L", "base"], ["DR-L", "doors"]] },
  ];

  const OPTIONS = {
    units: [["as_measured", "use the measured number as is"], ["convert", "convert to the price unit"]],
    waste: [["all_lines", "apply the job's waste to every line"], ["materials_only", "apply waste only where the price book says"]],
    walls: [["per_room", "add up each room's perimeter"], ["dedupe", "count a shared wall once"]],
    tax: [["all", "tax every line"], ["per_rule", "follow the job's tax zone"]],
    change: [["edited_line", "update the edited line only"], ["recompute", "update every linked line and total"]],
  };
  const LABEL = { units: "Units", waste: "Waste factor", walls: "Shared walls", tax: "Tax", change: "Late changes" };
  const RELEASES = {
    "Build 41": { units: "as_measured", waste: "all_lines", walls: "per_room", tax: "per_rule", change: "edited_line" },
    "Build 42": { units: "convert", waste: "materials_only", walls: "dedupe", tax: "all", change: "recompute" },
  };
  const CORRECT = { units: "convert", waste: "materials_only", walls: "dedupe", tax: "per_rule", change: "recompute" };
  let custom = Object.assign({}, RELEASES["Build 42"]);

  // Exact money: amounts are whole cents; a fraction num/den is rounded half up.
  const rnd = (num, den) => Math.floor((2 * num + den) / (2 * den));
  const CONV = { "SF>SY": 9 };
  function measured(job, key, cfg, late) {
    const m = job.meas[key];
    if (late && job.change && job.change.key === key) return job.change.to;
    if (m.rooms) { const s = m.rooms.reduce((t, r) => t + r[1], 0); return cfg.walls === "dedupe" ? s - m.shared : s; }
    return m.q;
  }
  function priceLines(job, cfg, lateFor) {
    return job.lines.map(([code, key], i) => {
      const it = BOOK[code], m = job.meas[key], q = measured(job, key, cfg, lateFor(i, key));
      const conv = cfg.units === "convert" ? CONV[`${m.u}>${it.unit}`] || 1 : 1;
      const w = job.waste && (cfg.waste === "all_lines" || job.waste.on.includes(code)) ? job.waste.pct : 0;
      const amount = rnd(q * (100 + w) * it.price, 100 * conv);
      return { code, it, key, measQ: q, measU: m.u, w, qty: (q * (100 + w)) / (100 * conv), amount };
    });
  }
  function totals(job, lines, cfg) {
    const zone = ZONES[job.zone], scope = cfg.tax === "all" ? "all" : zone.scope;
    const sub = lines.reduce((t, l) => t + l.amount, 0), base = lines.filter((l) => scope === "all" || l.it.kind === "material").reduce((t, l) => t + l.amount, 0);
    const markup = rnd(sub * MARKUP_BP, 10000), tax = rnd(base * zone.bp, 10000), total = sub + markup + tax;
    return { sub, markup, tax, total, deposit: rnd(total * DEPOSIT_BP, 10000), taxBase: base };
  }
  // A draft: the release prices the job; if a quantity changes after the draft, the release applies the change.
  function draft(job, cfg) {
    if (!job.change) { const lines = priceLines(job, cfg, () => false); return { lines, tot: totals(job, lines, cfg) }; }
    if (cfg.change === "recompute") { const lines = priceLines(job, cfg, () => true); return { lines, tot: totals(job, lines, cfg) }; }
    const before = priceLines(job, cfg, () => false), first = job.lines.findIndex((l) => l[1] === job.change.key);
    const lines = priceLines(job, cfg, (i) => i === first);
    return { lines, tot: totals(job, before, cfg) }; // totals stay as drafted
  }
  function score(job, cfg) {
    const g = draft(job, CORRECT), d = draft(job, cfg), issues = [];
    d.lines.forEach((l, i) => { const gl = g.lines[i]; if (l.amount !== gl.amount) issues.push(`${l.code}: ${money(l.amount)} for ${qfmt(l.qty)} ${l.it.unit}, should be ${money(gl.amount)} for ${qfmt(gl.qty)} ${l.it.unit}`); });
    const wrongLines = d.lines.filter((l, i) => l.amount !== g.lines[i].amount).length;
    const shown = totals(job, d.lines, cfg), addsUp = ["sub", "markup", "tax", "total", "deposit"].every((k) => shown[k] === d.tot[k]);
    if (!addsUp) issues.push(`shown total ${money(d.tot.total)} does not match its own lines, which add up to ${money(shown.total)}`);
    if (d.tot.tax !== g.tot.tax) issues.push(`tax ${money(d.tot.tax)}, should be ${money(g.tot.tax)}`);
    const totalOk = d.tot.total === g.tot.total; if (!totalOk) issues.push(`total ${money(d.tot.total)}, should be ${money(g.tot.total)}`);
    return { job, g, d, wrongLines, addsUp, totalOk, diff: d.tot.total - g.tot.total, issues, ok: issues.length === 0 };
  }
  function scoreAll(cfg) {
    const res = JOBS.map((j) => score(j, cfg));
    return { res, wrongLines: res.reduce((t, x) => t + x.wrongLines, 0), wrongTotals: res.filter((x) => !x.totalOk).length, notAdding: res.filter((x) => !x.addsUp).length,
      off: res.reduce((t, x) => t + Math.abs(x.diff), 0), passed: res.filter((x) => x.ok).length };
  }

  // Rendering.
  const money = (c) => (c === null || c === undefined ? "none" : (c < 0 ? "-$" : "$") + (Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const qfmt = (q) => q.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const $ = (id) => document.getElementById(id);
  let rel = "Build 41", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  function measText(job) {
    return Object.entries(job.meas).map(([k, m]) => m.rooms ? `${k}: ${m.rooms.map((r) => `${r[0]} perimeter ${r[1]} LF`).join(", ")}; shared wall ${m.shared} LF`
      : `${k}: ${m.q} ${m.u}${job.change && job.change.key === k ? `, changed to ${job.change.to} ${m.u} after the draft` : ""}`).join(" · ");
  }
  function render() {
    $("cem-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("cem-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Build 41"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("cem-stats").innerHTML = stat(A.wrongLines, "wrong line items", A.wrongLines) + stat(A.wrongTotals, "wrong job totals", A.wrongTotals) + stat(A.notAdding, "totals that do not add up", A.notAdding)
      + stat(money(A.off), "billed wrong, summed over jobs", A.off) + `<div class="card"><div class="stat" style="color:var(--${A.passed === JOBS.length ? "good" : "warn"})">${A.passed}<small> / ${JOBS.length}</small></div><div class="small note">jobs drafted right</div></div>`;
    if (rel === "Build 41") $("cem-reg").textContent = "Build 41 is the baseline. A job passes when every line amount, the tax and the total match the hand-checked answer to the cent and the shown totals add up from the shown lines.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.job.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.job.id);
      $("cem-reg").innerHTML = `Against Build 41: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(JOBS.map((j) => j.trap))];
    $("cem-traps").innerHTML = `<div class="label">Jobs passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.job.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:180px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("cem-jobs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const j = x.job, rows = x.d.lines.map((l, i) => { const gl = x.g.lines[i], bad = l.amount !== gl.amount;
        return `<tr><td class="small mono">${l.code}</td><td class="small">${esc(l.it.desc)}${l.w ? ` <span class="note">(+${l.w}% waste)</span>` : ""}</td><td class="small mono">${qfmt(l.qty)} ${l.it.unit}</td><td class="small mono">${money(l.it.price)}</td><td class="small mono"${bad ? ' style="color:var(--bad)"' : ""}>${money(l.amount)}</td><td class="small mono">${money(gl.amount)}</td></tr>`; }).join("");
      const t = (k, l) => `<tr><td colspan="4" class="small" style="text-align:right">${l}</td><td class="small mono"${x.d.tot[k] !== x.g.tot[k] ? ' style="color:var(--bad)"' : ""}>${money(x.d.tot[k])}</td><td class="small mono">${money(x.g.tot[k])}</td></tr>`;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${j.id} · ${esc(j.name)}</b><span><span class="pill info">${j.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "pass" : x.diff ? (x.diff > 0 ? "over" : "under") + " by " + money(Math.abs(x.diff)) : "does not add up"}</span></span></div>
        <div class="small note" style="margin-top:4px">Measured: ${esc(measText(j))} · Tax: ${esc(ZONES[j.zone].name)}, ${ZONES[j.zone].note}</div>
        <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Item</th><th>Line</th><th>Qty</th><th>Unit price</th><th>Draft</th><th>Hand-checked</th></tr></thead><tbody>${rows}
        ${t("sub", "Subtotal")}${t("markup", "Markup 12%")}${t("tax", "Tax")}${t("total", "Total")}${t("deposit", "Deposit 30%")}</tbody></table></div>
        ${x.issues.length ? `<ul class="small err" style="margin:8px 0 0;padding-left:18px">${x.issues.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : ""}</div>`;
    }).join("") || '<p class="note">Every job passes for this release.</p>';
  }
  function renderStatic() {
    $("cem-custom").innerHTML = `<div class="label">Build your own release behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="cem-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("cem-book").innerHTML = `<div class="tablewrap"><table><thead><tr><th>Item</th><th>Description</th><th>Unit</th><th>Price</th><th>Kind</th></tr></thead><tbody>${Object.entries(BOOK).map(([k, b]) => `<tr><td class="small mono">${k}</td><td class="small">${esc(b.desc)}</td><td class="small">${b.unit}</td><td class="small mono">${money(b.price)}</td><td class="small">${b.kind}</td></tr>`).join("")}</tbody></table></div><p class="note small">Markup 12% on the subtotal; tax on line amounts before markup, by zone; deposit 30% of the total; each amount rounded half up to the cent. All invented placeholder rules.</p>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("cem-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("cem-filter").onchange = () => { onlyBad = $("cem-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("cem-c-" + k).onchange = () => { custom[k] = $("cem-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { JOBS, RELEASES, CORRECT, draft, scoreAll };
})();
