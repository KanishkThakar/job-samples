/* Certificate eligibility checks (demo). A synthetic buyer request (sites, reporting year, excluded technologies,
   commissioning limit, label needs) and 14 synthetic trades in Guarantees of Origin, REGOs and I-RECs. Each trade is
   checked against the request and an example claim rule set: market boundary, instrument type, vintage window,
   technology, plant age, label, certificate count, double counting across trades and cancellation details. The page
   writes an eligibility note per trade and shows how much of each site's consumption the eligible volume covers.
   The boundary table and rule parameters are example settings, not an official reading of any claim standard.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = (n) => Math.round(n).toLocaleString("en-US");

  // Example market boundaries: where certificates may come from for consumption in each country, and which instrument.
  const BOUNDARIES = {
    "Europe (EU, EEA, Switzerland)": { countries: ["Germany", "Netherlands", "Norway", "Sweden", "Finland", "Spain", "Denmark", "France", "Switzerland"], instrument: "GO" },
    "Great Britain": { countries: ["United Kingdom"], instrument: "REGO" },
    "India": { countries: ["India"], instrument: "I-REC" },
    "Vietnam": { countries: ["Vietnam"], instrument: "I-REC" },
  };
  const boundaryOf = (c) => Object.keys(BOUNDARIES).find((b) => BOUNDARIES[b].countries.includes(c)) || null;

  const BUYER = "Norvexa Foods (fictional)";
  const SITES = {
    Germany: { mwh: 15000, label: true }, Netherlands: { mwh: 8000, label: false }, Norway: { mwh: 4000, label: false },
    "United Kingdom": { mwh: 6000, label: false }, India: { mwh: 3000, label: false },
  };
  const TECHS = ["Wind", "Solar", "Hydro", "Biomass"];

  // Synthetic trades. `planted` lists the rules each one is built to break under the default request.
  const C = (country, from, to, who) => ({ status: "cancelled", beneficiary: who || BUYER, country, from, to });
  const TRADES = [
    { id: "T-9001", seller: "Fjordvia Power (fictional)", inst: "GO", issued: "Norway", tech: "Hydro", plant: "Lysvatn 9 hydro (fictional)", comm: 2016, prod: ["2026-01", "2026-06"], mwh: 5000, label: false, site: "Netherlands", serial: ["NO-9-000100001", 5000], cancel: C("Netherlands", "2026-01", "2026-12"), planted: [] },
    { id: "T-9002", seller: "Windarra Trading (fictional)", inst: "GO", issued: "Germany", tech: "Wind", plant: "Heidwald wind park (fictional)", comm: 2019, prod: ["2026-03", "2026-09"], mwh: 8000, label: true, site: "Germany", serial: ["DE-9-000400001", 8000], cancel: C("Germany", "2026-01", "2026-12"), planted: [] },
    { id: "T-9003", seller: "Solvika Energy (fictional)", inst: "GO", issued: "Sweden", tech: "Solar", plant: "Solvika solar 2 (fictional)", comm: 2022, prod: ["2025-04", "2025-09"], mwh: 2000, label: false, site: "Netherlands", serial: ["SE-9-000700001", 2000], cancel: C("Netherlands", "2026-01", "2026-12"), planted: ["R3"] },
    { id: "T-9004", seller: "Mekora Renewables (fictional)", inst: "I-REC", issued: "Vietnam", tech: "Solar", plant: "Mekora solar farm (fictional)", comm: 2021, prod: ["2026-01", "2026-12"], mwh: 1500, label: false, site: "India", serial: ["VN-9-001200001", 1500], cancel: C("India", "2026-01", "2026-12"), planted: ["R1"] },
    { id: "T-9005", seller: "Kotiveto Bioenergy (fictional)", inst: "GO", issued: "Finland", tech: "Biomass", plant: "Kotiveto CHP (fictional)", comm: 2018, prod: ["2026-01", "2026-04"], mwh: 3000, label: false, site: "Netherlands", serial: ["FI-9-000300001", 3000], cancel: C("Netherlands", "2026-01", "2026-12"), planted: ["R4"] },
    { id: "T-9006", seller: "Ribeval Hydro (fictional)", inst: "GO", issued: "Spain", tech: "Hydro", plant: "Ribeval dam (fictional)", comm: 1962, prod: ["2026-02", "2026-07"], mwh: 4000, label: false, site: "Norway", serial: ["ES-9-000900001", 4000], cancel: C("Norway", "2026-01", "2026-12"), planted: ["R5"] },
    { id: "T-9007", seller: "Polderwind (fictional)", inst: "GO", issued: "Netherlands", tech: "Wind", plant: "Polderwind 4 (fictional)", comm: 2020, prod: ["2026-01", "2026-06"], mwh: 2000, label: false, site: "Germany", serial: ["NL-9-000500001", 2000], cancel: C("Germany", "2026-01", "2026-12"), planted: ["R6"] },
    { id: "T-9008", seller: "Brackenmoor Wind (fictional)", inst: "REGO", issued: "United Kingdom", tech: "Wind", plant: "Brackenmoor onshore (fictional)", comm: 2014, prod: ["2026-04", "2026-11"], mwh: 4500, label: false, site: "United Kingdom", serial: ["GB-9-000600001", 4500], cancel: C("United Kingdom", "2026-01", "2026-12"), planted: [] },
    { id: "T-9009", seller: "Solbakke Trading (fictional)", inst: "GO", issued: "Denmark", tech: "Solar", plant: "Solbakke PV (fictional)", comm: 2021, prod: ["2026-05", "2026-08"], mwh: 1500, label: false, site: "United Kingdom", serial: ["DK-9-000800001", 1500], cancel: C("United Kingdom", "2026-01", "2026-12"), planted: ["R1", "R2"] },
    { id: "T-9010", seller: "Fjordvia Power (fictional)", inst: "GO", issued: "Norway", tech: "Hydro", plant: "Lysvatn 9 hydro (fictional)", comm: 2016, prod: ["2026-07", "2026-09"], mwh: 3000, label: true, site: "Germany", serial: ["NO-9-000200001", 3000], cancel: C("Germany", "2026-01", "2026-12"), planted: ["R8"] },
    { id: "T-9011", seller: "Nordlysa Brokers (fictional)", inst: "GO", issued: "Norway", tech: "Hydro", plant: "Lysvatn 9 hydro (fictional)", comm: 2016, prod: ["2026-08", "2026-09"], mwh: 1000, label: false, site: "Norway", serial: ["NO-9-000202501", 1000], cancel: C("Norway", "2026-01", "2026-12"), planted: ["R8"] },
    { id: "T-9012", seller: "Ventaroc Energy (fictional)", inst: "GO", issued: "France", tech: "Wind", plant: "Ventaroc ridge (fictional)", comm: 2018, prod: ["2026-01", "2026-05"], mwh: 2500, label: false, site: "Netherlands", serial: ["FR-9-001000001", 2400], cancel: C("Netherlands", "2026-01", "2026-12"), planted: ["R7"] },
    { id: "T-9013", seller: "Suryavan Green (fictional)", inst: "I-REC", issued: "India", tech: "Solar", plant: "Suryavan solar 3 (fictional)", comm: 2023, prod: ["2026-01", "2026-09"], mwh: 3000, label: false, site: "India", serial: ["IN-9-001100001", 3000], cancel: { status: "not yet cancelled" }, planted: ["R9"] },
    { id: "T-9014", seller: "Sonnfeld Power (fictional)", inst: "GO", issued: "Germany", tech: "Solar", plant: "Sonnfeld PV (fictional)", comm: 2020, prod: ["2026-04", "2026-09"], mwh: 1000, label: false, site: "Netherlands", serial: ["DE-9-000450001", 1000], cancel: C("Netherlands", "2026-01", "2026-12", "Norvexa Food Trading (fictional)"), planted: ["R9"] },
  ];

  const RULES = {
    R1: "Market boundary", R2: "Instrument type", R3: "Vintage window", R4: "Technology", R5: "Commissioning date",
    R6: "Label", R7: "Certificate count", R8: "No double counting", R9: "Cancellation for this buyer",
  };
  const mIdx = (ym) => { const [y, m] = ym.split("-").map(Number); return y * 12 + (m - 1); };
  const ymOf = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
  const serialRange = (t) => { const m = t.serial[0].match(/^(.*-)(\d+)$/); const start = +m[2]; return { reg: m[1], start, end: start + t.serial[1] - 1 }; };

  function evaluate(req) {
    const ranges = TRADES.map((t) => ({ t, ...serialRange(t) }));
    const out = TRADES.map((t) => {
      const res = []; const add = (id, ok, why, pending) => res.push({ id, ok, why, pending: !!pending });
      const site = SITES[t.site]; const bSite = boundaryOf(t.site), bIss = boundaryOf(t.issued);
      add("R1", bSite && bSite === bIss, bSite === bIss ? `issued in ${t.issued}, consumed in ${t.site}: both in ${bSite}` : `issued in ${t.issued} (${bIss || "no listed boundary"}), consumed in ${t.site} (${bSite})`);
      const want = bSite ? BOUNDARIES[bSite].instrument : "?";
      add("R2", t.inst === want, t.inst === want ? `${t.inst} is the instrument for ${bSite}` : `${t.inst} given, ${want} expected for consumption in ${bSite}`);
      const lo = mIdx(`${req.year}-01`) - req.tol, hi = mIdx(`${req.year}-12`) + req.tol;
      const okV = mIdx(t.prod[0]) >= lo && mIdx(t.prod[1]) <= hi;
      add("R3", okV, `produced ${t.prod[0]} to ${t.prod[1]}; window for reporting year ${req.year} is ${ymOf(lo)} to ${ymOf(hi)}`);
      add("R4", !req.excluded.includes(t.tech), req.excluded.includes(t.tech) ? `${t.tech} is excluded in the request` : `${t.tech} is allowed`);
      const age = req.year - t.comm;
      add("R5", !req.ageLimit || age <= req.ageLimit, `plant commissioned ${t.comm}, ${age} years before ${req.year}${req.ageLimit ? `; limit ${req.ageLimit} years` : "; no limit set"}`);
      const needL = req.labelSites.includes(t.site);
      add("R6", !needL || t.label, needL ? (t.label ? "label required for this site and present" : `the ${t.site} site requires an independent eco-label; this trade has none`) : "no label required for this site");
      add("R7", t.serial[1] === t.mwh, t.serial[1] === t.mwh ? `${fmt(t.mwh)} certificates for ${fmt(t.mwh)} MWh` : `serial range holds ${fmt(t.serial[1])} certificates but the trade is for ${fmt(t.mwh)} MWh`);
      const me = ranges.find((r) => r.t === t); const clash = ranges.filter((r) => r.t !== t && r.reg === me.reg && r.start <= me.end && me.start <= r.end);
      add("R8", !clash.length, clash.length ? `serials ${t.serial[0]} onward overlap ${clash.map((c) => c.t.id).join(", ")}` : "serial range used by no other trade");
      const c = t.cancel;
      if (c.status !== "cancelled") add("R9", false, "certificates not yet cancelled; ask the seller for the cancellation statement", true);
      else {
        const probs = [];
        if (c.beneficiary !== BUYER) probs.push(`beneficiary is ‘${c.beneficiary}’, not ‘${BUYER}’`);
        if (c.country !== t.site) probs.push(`cancelled for ${c.country}, site is ${t.site}`);
        if (!(mIdx(c.from) >= mIdx(`${req.year}-01`) && mIdx(c.to) <= mIdx(`${req.year}-12`))) probs.push(`consumption period ${c.from} to ${c.to} is outside ${req.year}`);
        add("R9", !probs.length, probs.length ? probs.join("; ") : `cancelled for ${BUYER}, ${c.country}, ${c.from} to ${c.to}`);
      }
      const fails = res.filter((r) => !r.ok && !r.pending), pend = res.filter((r) => r.pending);
      return { t, res, fails, verdict: fails.length ? "not eligible" : pend.length ? "pending" : "eligible" };
    });
    const cover = {}; for (const s of Object.keys(SITES)) cover[s] = { need: SITES[s].mwh, ok: 0, pend: 0, bad: 0 };
    for (const o of out) cover[o.t.site][o.verdict === "eligible" ? "ok" : o.verdict === "pending" ? "pend" : "bad"] += o.t.mwh;
    return { out, cover };
  }

  function note(o, req) {
    const t = o.t;
    return [`ELIGIBILITY NOTE  ${t.id}  (synthetic demo data)`,
      `Buyer: ${BUYER}   Reporting year: ${req.year}   Site: ${t.site}`,
      `Trade: ${fmt(t.mwh)} MWh ${t.inst}, ${t.tech}, issued in ${t.issued}, plant ${t.plant}, seller ${t.seller}`,
      `Serials: ${t.serial[0]} (+${fmt(t.serial[1] - 1)})`,
      `Verdict: ${o.verdict.toUpperCase()}`, "",
      ...o.res.map((r) => `[${r.ok ? "PASS" : r.pending ? "OPEN" : "FAIL"}] ${r.id} ${RULES[r.id]}: ${r.why}`), "",
      `Rule settings: vintage tolerance ${req.tol} month(s), commissioning limit ${req.ageLimit ? req.ageLimit + " years" : "none"}, excluded: ${req.excluded.join(", ") || "none"}, label required at: ${req.labelSites.join(", ") || "none"}.`,
      "Example rule set for a demo. Check against the claim criteria in force for the reporting year."].join("\n");
  }

  const DEFAULT = { year: 2026, tol: 3, ageLimit: 15, excluded: ["Biomass"], labelSites: ["Germany"] };
  const state = { req: JSON.parse(JSON.stringify(DEFAULT)), sel: "T-9001", filter: "all" };

  function selfTest() {
    const { out } = evaluate(DEFAULT); let planted = 0, hit = 0, extra = 0;
    for (const o of out) { const ids = o.res.filter((r) => !r.ok).map((r) => r.id); planted += o.t.planted.length; hit += o.t.planted.filter((p) => ids.includes(p)).length; extra += ids.filter((x) => !o.t.planted.includes(x)).length; }
    return { planted, hit, extra };
  }

  const vp = (v) => `<span class="pill ${v === "eligible" ? "good" : v === "pending" ? "warn" : "bad"}">${v}</span>`;
  function render() {
    const req = state.req; const E = evaluate(req);
    document.getElementById("gph-req").innerHTML = `<div class="label">Buyer request (synthetic): ${esc(BUYER)}</div>
      <div class="row small" style="gap:14px;margin:6px 0">
        <label>Reporting year <select id="gph-year" style="width:auto">${[2025, 2026, 2027].map((y) => `<option ${y === req.year ? "selected" : ""}>${y}</option>`).join("")}</select></label>
        <label>Vintage tolerance <select id="gph-tol" style="width:auto">${[0, 3, 6].map((m) => `<option value="${m}" ${m === req.tol ? "selected" : ""}>${m} months</option>`).join("")}</select></label>
        <label>Plant age limit <select id="gph-age" style="width:auto">${[0, 10, 15, 20].map((a) => `<option value="${a}" ${a === req.ageLimit ? "selected" : ""}>${a ? a + " years" : "none"}</option>`).join("")}</select></label></div>
      <div class="row small" style="gap:12px">Excluded: ${TECHS.map((x) => `<label><input type="checkbox" data-ex="${x}" ${req.excluded.includes(x) ? "checked" : ""}> ${x}</label>`).join(" ")}
        <span style="margin-left:8px">Label required at: ${Object.keys(SITES).map((s) => `<label><input type="checkbox" data-lab="${esc(s)}" ${req.labelSites.includes(s) ? "checked" : ""}> ${esc(s)}</label>`).join(" ")}</span></div>`;
    const cnt = (v) => E.out.filter((o) => o.verdict === v).length; const vol = (v) => E.out.filter((o) => o.verdict === v).reduce((a, o) => a + o.t.mwh, 0);
    const need = Object.values(SITES).reduce((a, s) => a + s.mwh, 0); const covered = Object.values(E.cover).reduce((a, c) => a + Math.min(c.need, c.ok), 0);
    document.getElementById("gph-cards").innerHTML = `<div class="card"><div class="label">Trades eligible</div><div class="stat">${cnt("eligible")}<small> of ${E.out.length} · ${fmt(vol("eligible"))} MWh</small></div></div>
      <div class="card"><div class="label">Not eligible / pending</div><div class="stat">${cnt("not eligible")}<small> / ${cnt("pending")} · ${fmt(vol("not eligible"))} / ${fmt(vol("pending"))} MWh</small></div></div>
      <div class="card"><div class="label">Consumption covered by eligible volume</div><div class="stat">${Math.round((100 * covered) / need)}<small>% of ${fmt(need)} MWh</small></div></div>`;
    document.getElementById("gph-cover").innerHTML = `<div class="label">Coverage per site</div>` + Object.entries(E.cover).map(([s, c]) => {
      const w = (x) => Math.min(100, (100 * x) / c.need);
      return `<div class="small" style="margin:6px 0"><div class="row" style="justify-content:space-between"><span>${esc(s)}${SITES[s].label ? ' <span class="pill info">label</span>' : ""}</span><span class="mono">${fmt(c.ok)} / ${fmt(c.need)} MWh</span></div>
        <div class="bar" style="display:flex"><span style="width:${w(c.ok)}%;background:var(--good)"></span><span style="width:${Math.max(0, Math.min(100 - w(c.ok), w(c.pend)))}%;background:#e0b552"></span></div></div>`;
    }).join("") + '<div class="note small">Green: eligible volume. Amber: pending cancellation proof.</div>';
    const T = selfTest();
    document.getElementById("gph-self").innerHTML = `Self-test with the default request: the checks find <b>${T.hit} of ${T.planted}</b> planted problems with <b>${T.extra}</b> extra flag${T.extra === 1 ? "" : "s"}.`;
    document.getElementById("gph-tabs").innerHTML = ["all", "eligible", "not eligible", "pending"].map((f) => `<button data-f="${f}" class="${f === state.filter ? "on" : ""}">${f}</button>`).join("");
    const list = E.out.filter((o) => state.filter === "all" || o.verdict === state.filter);
    document.getElementById("gph-table").innerHTML = `<table><thead><tr><th>Trade</th><th>Certificate</th><th>Site</th><th>MWh</th>${Object.keys(RULES).map((r) => `<th title="${RULES[r]}">${r}</th>`).join("")}<th>Verdict</th></tr></thead><tbody>${list.map((o) => `<tr data-t="${o.t.id}" style="cursor:pointer;${o.t.id === state.sel ? "background:var(--accent-soft)" : ""}"><td class="mono small">${o.t.id}</td><td class="small">${o.t.inst} · ${o.t.tech} · ${esc(o.t.issued)} · ${o.t.prod[0]}</td><td class="small">${esc(o.t.site)}</td><td class="small">${fmt(o.t.mwh)}</td>${o.res.map((r) => `<td title="${esc(r.why)}">${r.ok ? '<span class="pill good">✓</span>' : r.pending ? '<span class="pill warn">?</span>' : '<span class="pill bad">✗</span>'}</td>`).join("")}<td>${vp(o.verdict)}</td></tr>`).join("")}</tbody></table>`;
    const o = E.out.find((x) => x.t.id === state.sel) || E.out[0];
    document.getElementById("gph-note").textContent = note(o, req);
  }

  window.addEventListener("DOMContentLoaded", () => {
    const root = document.getElementById("gph-root");
    root.addEventListener("change", (e) => {
      const el = e.target; const r = state.req;
      if (el.id === "gph-year") r.year = +el.value; else if (el.id === "gph-tol") r.tol = +el.value; else if (el.id === "gph-age") r.ageLimit = +el.value;
      else if (el.dataset.ex) r.excluded = TECHS.filter((x) => (x === el.dataset.ex ? el.checked : r.excluded.includes(x)));
      else if (el.dataset.lab) r.labelSites = Object.keys(SITES).filter((s) => (s === el.dataset.lab ? el.checked : r.labelSites.includes(s)));
      else return;
      render();
    });
    root.addEventListener("click", (e) => {
      const f = e.target.closest("[data-f]"); if (f) { state.filter = f.dataset.f; render(); return; }
      const t = e.target.closest("[data-t]"); if (t) { state.sel = t.dataset.t; render(); }
    });
    document.getElementById("gph-reset").onclick = () => { state.req = JSON.parse(JSON.stringify(DEFAULT)); render(); };
    document.getElementById("gph-dl").onclick = () => {
      const E = evaluate(state.req); const txt = E.out.map((o) => note(o, state.req)).join("\n\n" + "-".repeat(60) + "\n\n");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/plain" })); a.download = "eligibility_notes.txt"; a.click();
    };
    render();
  });
})();
