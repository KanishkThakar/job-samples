/* ESG data import test set (demo). Synthetic answers to data requests from the sites and subsidiaries of an invented
   group, with errors planted on purpose, each row marked by hand with the right value, scope and period. An import and
   calculation pipeline runs with switchable rules, and every version is scored on rows mapped correctly, errors caught
   and how far each Scope 1, 2 and 3 total lands from the marked one. Emission factors and exchange rates are simplified
   placeholders, not official values. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = (n, d = 0) => Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const RY = { from: "2025-01-01", to: "2025-12-31", year: 2025 };

  // Placeholder factors in kg CO2e per base unit. Simplified placeholders for the demo, NOT official or verified factors.
  const EF = { "Electricity SE": 0.03, "Electricity NO": 0.02, "District heating": 0.06, "Natural gas": 0.2, Diesel: 2.7, "Purchased goods spend": 0.3, "Business travel spend": 0.4 };
  // Placeholder exchange rates: units of currency per 1 EUR. Not real rates for any date.
  const FX = { SEK: 11.4, NOK: 11.7, EUR: 1 };
  const CONV = { MWh: 1000, GWh: 1e6, kWh: 1, L: 1, m3: 1000 };
  const METRIC = {
    Electricity: { base: "kWh", scope: "S2 electricity" },
    "District heating": { base: "kWh", scope: "S2 heat" },
    "Natural gas": { base: "kWh", scope: "S1 stationary" },
    Diesel: { base: "L", scope: "S1 mobile" },
    "Purchased goods spend": { base: "EUR", scope: "S3 cat 1" },
    "Business travel spend": { base: "EUR", scope: "S3 cat 6" },
  };
  const ENT = {
    "Corvala Group (parent)": { country: "SE" },
    "Valnor Components AB": { country: "SE" },
    "Ostrik Logistics AB": { country: "SE" },
    "Brennvik Packaging AS": { country: "NO", acquired: "2025-06-01" },
  };
  // Rows as they arrive from data requests, file uploads and supplier files. All invented.
  const R = (id, entity, site, metric, value, unit, from, to, source, note, extra) => ({ id, entity, site, metric, value, unit, from, to, source, note, ...(extra || {}) });
  const ROWS = [
    R("R01", "Valnor Components AB", "Plant A", "Electricity", 412, "MWh", "2025-01-01", "2025-12-31", "Plant A utility export.xlsx", "Plant A reports in MWh; every other site uses kWh."),
    R("R02", "Valnor Components AB", "Plant B", "Electricity", 2950000, "kWh", "2025-01-01", "2025-12-31", "Data request: Plant B site controller", "Up from 1,100,000 kWh in 2024. Reporter comment: ‘new electric kiln running since March’.", { prior: 1100000 }),
    R("R03", "Valnor Components AB", "Plant A", "Natural gas", 180000, "kWh", "2024-12-01", "2025-02-28", "Gas invoice 99-4410 (dated 2025-03-04)", "Invoice covers December 2024 to February 2025."),
    R("R04", "Valnor Components AB", "Plant A", "Natural gas", 540000, "kWh", "2025-03-01", "2025-11-30", "Gas invoices 99-4411 to 99-4419", ""),
    R("R05", "Valnor Components AB", "Plant A", "Natural gas", 189000, "kWh", "2025-12-01", "2026-02-28", "Gas invoice 99-4420 (dated 2026-03-05)", "Invoice covers December 2025 to February 2026."),
    R("R06", "Ostrik Logistics AB", "Truck fleet", "Diesel", 48000, "L", "2025-01-01", "2025-12-31", "Fuel card statement (litres)", "Own trucks."),
    R("R07", "Ostrik Logistics AB", "Head office", "Purchased goods spend", 912000, "SEK", "2025-01-01", "2025-12-31", "AP ledger: supplier Petravant Fuel Cards", "Same fuel cards as R06, booked as a purchase.", { supplierType: "fuel card" }),
    R("R08", "Ostrik Logistics AB", "Warehouse", "District heating", 980000, "kWh", "2025-01-01", "2025-12-31", "District heating bill (whole building)", "Tenant Kalpro Print is on a sub-meter: 294,000 kWh.", { tenantSub: 294000 }),
    R("R09", "Ostrik Logistics AB", "Head office", "Purchased goods spend", 8436000, "SEK", "2025-01-01", "2025-12-31", "AP ledger export (SEK)", "Spend file in SEK; the group reports in EUR."),
    R("R10", "Valnor Components AB", "Head office", "Purchased goods spend", 1240000, "EUR", "2025-01-01", "2025-12-31", "AP ledger export (EUR)", ""),
    R("R11", "Valnor Components AB", "Head office", "Purchased goods spend", -18400, "EUR", "2025-09-01", "2025-09-30", "Credit note CN-9031, returned castings", "Negative on purpose: goods sent back to the supplier."),
    R("R12", "Brennvik Packaging AS", "Plant N", "Electricity", 1825000, "kWh", "2025-01-01", "2025-12-31", "Data request: Brennvik controller", "Full-year figure; the group bought Brennvik on 1 June 2025."),
    R("R13", "Brennvik Packaging AS", "Plant N", "Diesel", 7300, "L", "2025-01-01", "2025-12-31", "Data request: Brennvik controller (forklifts)", "Full-year figure."),
    R("R14", "Brennvik Packaging AS", "Plant N", "Purchased goods spend", 4270500, "NOK", "2025-01-01", "2025-12-31", "AP ledger export (NOK)", "Full-year spend in NOK."),
    R("R15", "Corvala Group (parent)", "Head office", "Business travel spend", 96000, "EUR", "2025-01-01", "2025-12-31", "Travel agency report", ""),
    R("R16", "Ostrik Logistics AB", "Warehouse", "Electricity", 640, "MWh", "2025-01-01", "2025-12-31", "Warehouse meter portal export", "Second site reporting in MWh."),
  ];
  // Hand-marked answers: value in base unit counted in 2025, scope and category, and the checks a careful import raises.
  const GOLD = {
    R01: { value: 412000, scope: "S2 electricity", flags: ["UNIT"], trap: "mixed units" },
    R02: { value: 2950000, scope: "S2 electricity", flags: [], trap: "unusual but correct" },
    R03: { value: 118000, scope: "S1 stationary", flags: ["PERIOD"], trap: "period across year end" },
    R04: { value: 540000, scope: "S1 stationary", flags: [], trap: "clean" },
    R05: { value: 65100, scope: "S1 stationary", flags: ["PERIOD"], trap: "period across year end" },
    R06: { value: 48000, scope: "S1 mobile", flags: [], trap: "clean" },
    R07: { value: 0, scope: "excluded", flags: ["DUP"], trap: "double-counted fuel" },
    R08: { value: 686000, scope: "S2 heat", flags: ["SHARE"], trap: "shared heating" },
    R09: { value: 740000, scope: "S3 cat 1", flags: ["FX"], trap: "mixed currencies" },
    R10: { value: 1240000, scope: "S3 cat 1", flags: [], trap: "clean" },
    R11: { value: -18400, scope: "S3 cat 1", flags: [], trap: "unusual but correct" },
    R12: { value: 1070000, scope: "S2 electricity", flags: ["ACQ"], trap: "mid-year acquisition" },
    R13: { value: 4280, scope: "S1 mobile", flags: ["ACQ"], trap: "mid-year acquisition" },
    R14: { value: 214000, scope: "S3 cat 1", flags: ["FX", "ACQ"], trap: "mixed currencies" },
    R15: { value: 96000, scope: "S3 cat 6", flags: [], trap: "clean" },
    R16: { value: 640000, scope: "S2 electricity", flags: ["UNIT"], trap: "mixed units" },
  };
  const CODES = { UNIT: "unit converted", PERIOD: "period prorated", ACQ: "counted from acquisition date", DUP: "duplicate of a Scope 1 row", SHARE: "tenant share removed", FX: "currency converted", OUTLIER: "value replaced as an outlier" };
  const RULES = [
    ["units", "Convert MWh to kWh"], ["period", "Prorate invoices by day across the year end"], ["acq", "Count acquired companies from the acquisition date"],
    ["dedupe", "Drop fuel-card spend already counted as Scope 1 diesel"], ["share", "Remove the tenant's sub-metered heat"], ["fx", "Convert SEK and NOK to EUR"],
    ["credits", "Keep credit notes (negative spend)"], ["outlier", "Auto-correct year-on-year jumps above 2× (risky)"],
  ];
  const VERSIONS = {
    "Import v1 (synthetic)": { units: false, period: false, acq: true, dedupe: false, share: false, fx: false, credits: false, outlier: false },
    "Import v2 (synthetic)": { units: true, period: true, acq: true, dedupe: true, share: false, fx: true, credits: true, outlier: true },
    "Reference rules": { units: true, period: true, acq: true, dedupe: true, share: true, fx: true, credits: true, outlier: false },
  };

  const day = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
  const span = (a, b) => Math.max(0, day(b) - day(a) + 1);
  const overlap = (a, b, c, d) => span(a > c ? a : c, b < d ? b : d);
  const efOf = (row) => EF[row.metric === "Electricity" ? "Electricity " + ENT[row.entity].country : row.metric];
  const scopeNo = (s) => (s && /^S[123]/.test(s) ? s[1] : null);

  // The import and calculation pipeline. Each rule changes the value and logs a check code when it acts.
  function runImport(rules) {
    const out = {};
    for (const row of ROWS) {
      const m = METRIC[row.metric], steps = [`${fmt(row.value)} ${row.unit} from ${row.source}`], flags = [];
      let v = row.value, scope = m.scope;
      if (row.supplierType === "fuel card" && rules.dedupe && ROWS.some((x) => x.entity === row.entity && x.metric === "Diesel")) { steps.push("excluded: the same fuel is already counted as Scope 1 diesel"); out[row.id] = { value: 0, scope: "excluded", flags: ["DUP"], steps }; continue; }
      if (row.tenantSub) { if (rules.share) { v -= row.tenantSub; flags.push("SHARE"); steps.push(`minus tenant sub-meter ${fmt(row.tenantSub)} = ${fmt(v)}`); } else steps.push("whole-building bill kept (tenant not removed)"); }
      if (CONV[row.unit] && row.unit !== m.base) { if (rules.units) { v *= CONV[row.unit]; flags.push("UNIT"); steps.push(`× ${fmt(CONV[row.unit])} = ${fmt(v)} ${m.base}`); } else steps.push(`${row.unit} read as ${m.base}`); }
      if (FX[row.unit] && row.unit !== "EUR") { if (rules.fx) { v /= FX[row.unit]; flags.push("FX"); steps.push(`÷ ${FX[row.unit]} ${row.unit}/EUR (placeholder) = ${fmt(v)} EUR`); } else steps.push(`${row.unit} read as EUR`); }
      if (v < 0 && !rules.credits) { v = 0; scope = "excluded"; steps.push("negative value dropped"); }
      const acq = ENT[row.entity].acquired;
      const start = rules.acq && acq && acq > row.from ? acq : row.from;
      if (start !== row.from) flags.push("ACQ");
      let frac;
      if (rules.period) { frac = overlap(start, row.to, RY.from, RY.to) / span(row.from, row.to); if (row.from < RY.from || row.to > RY.to) flags.push("PERIOD"); }
      else frac = +row.to.slice(0, 4) === RY.year ? span(start, row.to) / span(row.from, row.to) : 0;
      if (!rules.period && +row.to.slice(0, 4) !== RY.year) { scope = "excluded"; steps.push(`whole invoice booked in ${row.to.slice(0, 4)} by its end date`); }
      else if (frac !== 1) { v *= frac; steps.push(`× ${overlap(start, row.to, rules.period ? RY.from : start, rules.period ? RY.to : row.to)}/${span(row.from, row.to)} days in ${RY.year}${start !== row.from ? " after acquisition" : ""} = ${fmt(v)}`); }
      else if (!rules.period && row.from < RY.from) steps.push(`whole invoice booked in ${RY.year} by its end date`);
      if (rules.outlier && row.prior && v > 2 * row.prior) { v = row.prior; flags.push("OUTLIER"); steps.push(`jump over 2× last year, replaced by ${fmt(row.prior)}`); }
      if (scope === "excluded") v = 0;
      out[row.id] = { value: +v.toFixed(2), scope, flags, steps };
    }
    return out;
  }

  // Scorer: independent of the pipeline, compares any output against the hand marks.
  function score(out) {
    const rows = ROWS.map((row) => {
      const g = GOLD[row.id], o = out[row.id] || {}, ef = efOf(row);
      const gv = g.value, ov = +o.value;
      const valueOk = !isNaN(ov) && Math.abs(ov - gv) <= Math.max(1, Math.abs(gv) * 0.005);
      const scopeOk = String(o.scope || "") === g.scope;
      const of = Array.isArray(o.flags) ? o.flags : [];
      const caught = g.flags.filter((f) => of.includes(f)), missed = g.flags.filter((f) => !of.includes(f)), extra = of.filter((f) => !g.flags.includes(f));
      return { row, g, o, valueOk, scopeOk, ok: valueOk && scopeOk, caught, missed, extra, gt: scopeNo(g.scope) ? (gv * ef) / 1000 : 0, ot: scopeNo(o.scope) && !isNaN(ov) ? (ov * ef) / 1000 : 0 };
    });
    const tot = (key, sc) => rows.reduce((s, r) => s + ((key === "gt" ? scopeNo(r.g.scope) : scopeNo(r.o.scope)) === sc ? r[key] : 0), 0);
    const scopes = ["1", "2", "3"].map((sc) => ({ sc, gold: tot("gt", sc), got: tot("ot", sc) }));
    const codes = rows.reduce((s, r) => s + r.g.flags.length, 0), caught = rows.reduce((s, r) => s + r.caught.length, 0);
    const traps = {}; rows.forEach((r) => { const t = r.g.trap; traps[t] = traps[t] || { n: 0, ok: 0 }; traps[t].n++; if (r.ok && !r.missed.length && !r.extra.length) traps[t].ok++; });
    return { rows, scopes, codes, caught, falseAlarms: rows.reduce((s, r) => s + r.extra.length, 0), ok: rows.filter((r) => r.ok).length, traps };
  }

  const pctOff = (got, gold) => (gold ? (100 * (got - gold)) / Math.abs(gold) : 0);
  function chart(scopes) {
    const W = 440, H = 220, max = Math.max(...scopes.flatMap((s) => [s.gold, s.got]), 1), bw = 34, gap = 140, x0 = 50, y0 = 180, sc = 150 / max;
    const bar = (x, v, fill) => `<rect x="${x}" y="${y0 - Math.max(0, v) * sc}" width="${bw}" height="${Math.max(1, Math.abs(v) * sc)}" fill="${fill}" rx="3"></rect><text x="${x + bw / 2}" y="${y0 - Math.max(0, v) * sc - 5}" text-anchor="middle" font-size="11" fill="#17181c">${fmt(v, 1)}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Scope totals, marked versus this version"><line x1="30" y1="${y0}" x2="${W - 10}" y2="${y0}" stroke="#e3e1da"></line>${scopes.map((s, i) => { const x = x0 + i * gap, d = pctOff(s.got, s.gold); return `${bar(x, s.gold, "#9aa3b8")}${bar(x + bw + 6, s.got, Math.abs(d) <= 1 ? "#1f7a4d" : "#b3261e")}<text x="${x + bw + 3}" y="${y0 + 16}" text-anchor="middle" font-size="12" font-weight="650">Scope ${s.sc}</text><text x="${x + bw + 3}" y="${y0 + 31}" text-anchor="middle" font-size="11" fill="${Math.abs(d) <= 1 ? "#1f7a4d" : "#b3261e"}">${d >= 0 ? "+" : ""}${d.toFixed(1)}%</text>`; }).join("")}<rect x="${W - 150}" y="6" width="10" height="10" fill="#9aa3b8"></rect><text x="${W - 136}" y="15" font-size="11">marked by hand</text><rect x="${W - 150}" y="22" width="10" height="10" fill="#1f7a4d"></rect><text x="${W - 136}" y="31" font-size="11">this version (t CO2e)</text></svg>`;
  }

  let rules = { ...VERSIONS["Import v1 (synthetic)"] }, current = "Import v1 (synthetic)";
  const $ = (id) => document.getElementById(id);
  function show(out, withSteps) {
    const s = score(out), base = current !== "Import v1 (synthetic)" ? score(runImport(VERSIONS["Import v1 (synthetic)"])) : null;
    const gT = s.scopes.reduce((a, x) => a + x.gold, 0), oT = s.scopes.reduce((a, x) => a + x.got, 0), dT = pctOff(oT, gT);
    const worse = base ? s.rows.filter((r, i) => !r.ok && base.rows[i].ok).map((r) => r.row.id) : [];
    $("sul-stats").innerHTML = `<div class="card"><div class="label">Rows mapped correctly</div><div class="stat">${s.ok}/${s.rows.length}</div><div class="note">Value within 0.5% and the right scope and category.${worse.length ? ` <span class="pill bad">newly wrong vs v1: ${worse.join(", ")}</span>` : ""}</div></div>
      <div class="card"><div class="label">Errors caught</div><div class="stat">${s.caught}/${s.codes}</div><div class="note">Planted problems the import logged. ${s.falseAlarms ? `<span class="pill bad">${s.falseAlarms} false alarm${s.falseAlarms > 1 ? "s" : ""}</span>` : '<span class="pill good">no false alarms</span>'}</div></div>
      <div class="card"><div class="label">Group total vs marked</div><div class="stat" style="color:${Math.abs(dT) <= 1 ? "var(--good)" : "var(--bad)"}">${dT >= 0 ? "+" : ""}${dT.toFixed(1)}%</div><div class="note">${fmt(oT, 1)} t CO2e against ${fmt(gT, 1)} t marked (placeholder factors).</div></div>`;
    $("sul-chart").innerHTML = `<div class="label">Scope 1, 2 and 3 totals</div>${chart(s.scopes)}`;
    $("sul-traps").innerHTML = `<div class="label">Rows fully right by trap type</div>${Object.entries(s.traps).map(([t, v]) => `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${(100 * v.ok) / v.n}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}<div class="note small">Fully right = value, scope and check codes all match the marks.</div>`;
    $("sul-rows").innerHTML = `<div class="tablewrap"><table><tr><th>Row</th><th>As received</th><th>Marked</th><th>This version</th><th>Checks</th></tr>${s.rows.map((r) => {
      const st = r.ok && !r.missed.length && !r.extra.length ? '<span class="pill good">right</span>' : r.ok ? '<span class="pill warn">value right, log off</span>' : '<span class="pill bad">wrong</span>';
      return `<tr><td><b>${r.row.id}</b><div class="note small">${esc(r.g.trap)}</div></td>
        <td class="small"><b>${esc(r.row.entity)}</b> · ${esc(r.row.site)}<br>${esc(r.row.metric)}: <span class="mono">${fmt(r.row.value)} ${esc(r.row.unit)}</span> · ${r.row.from} to ${r.row.to}${r.row.note ? `<div class="note small">${esc(r.row.note)}</div>` : ""}</td>
        <td class="small mono">${fmt(r.g.value)}<br>${esc(r.g.scope)}</td>
        <td class="small"><span class="mono">${isNaN(+r.o.value) ? "(none)" : fmt(+r.o.value)}</span><br><span class="mono">${esc(r.o.scope || "(none)")}</span> ${st}${withSteps && r.o.steps ? `<details><summary class="small">trace</summary><div class="note small">${r.o.steps.map(esc).join("<br>")}</div></details>` : ""}</td>
        <td class="small">${r.caught.map((f) => `<span class="pill good" title="${esc(CODES[f])}">${f}</span>`).join(" ")} ${r.missed.map((f) => `<span class="pill bad" title="missed: ${esc(CODES[f])}">missed ${f}</span>`).join(" ")} ${r.extra.map((f) => `<span class="pill bad" title="${esc(CODES[f] || f)}">false ${esc(f)}</span>`).join(" ")}</td></tr>`;
    }).join("")}</table></div>`;
  }
  function runCurrent() {
    const out = runImport(rules); show(out, true);
    $("sul-ta").value = JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { value: v.value, scope: v.scope, flags: v.flags }])), null, 1);
  }
  function drawControls() {
    $("sul-rel").innerHTML = Object.keys(VERSIONS).concat(["Custom"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("sul-rel").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; if (VERSIONS[current]) rules = { ...VERSIONS[current] }; drawControls(); runCurrent(); }));
    $("sul-rules").innerHTML = RULES.map(([k, l]) => `<label class="small" style="display:flex;gap:6px;align-items:center;margin:3px 0"><input type="checkbox" data-k="${k}"${rules[k] ? " checked" : ""}> ${esc(l)}</label>`).join("");
    $("sul-rules").querySelectorAll("input").forEach((c) => (c.onchange = () => { rules[c.dataset.k] = c.checked; current = "Custom"; drawControls(); runCurrent(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    drawControls(); runCurrent();
    $("sul-score").onclick = () => { try { const o = JSON.parse($("sul-ta").value); current = "Custom"; drawControls(); $("sul-msg").textContent = "Scored the pasted output."; show(o, false); } catch (e) { $("sul-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; } };
  });
})();
