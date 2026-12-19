/* Renewable project Q&A answer test set (demo). A small synthetic project database (onshore wind, offshore wind,
   solar, storage) with traps planted on purpose: a repowered wind farm, a phased solar park, a project renamed after
   a sale, a commercial operation date that slipped twice, an LCOE asked in real and in nominal terms, an auction
   where the awarded capacity differs from the bid, MW versus MWh, and questions the data cannot answer. Each
   question is marked with the right answer and the record it comes from; gold figures that can be computed
   (market totals, LCOE, storage duration) are computed from the records. Any answer version is scored on correct
   answers, wrong figures, missing sources and questions it should have declined. Every project, market, company
   and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const fmt = (x, d) => Number(x).toLocaleString("en-GB", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const MILESTONES = ["Site secured", "Permits", "Grid connection", "Route to market", "Turbine procured", "FID"];

  // ---- The record store. Hand-written trap records, plus generated onshore wind records for one invented market.
  const RECS = {
    "REC-90114": { name: "Kestrel Bank", tech: "Onshore wind", market: "Veloria", status: "Operational", capacity: [72, "MW"], cod: 2008,
      fields: { "Turbines": "12 × 6.0 MW (since repowering)", "First COD": "2008", "Repowered COD": "2025" },
      history: [["2008-06", "Commissioned: 24 × 2.0 MW = 48 MW"], ["2024-03", "Old turbines removed for repowering"], ["2025-09", "Repowered: 12 × 6.0 MW = 72 MW back in operation"]] },
    "REC-90231-1": { name: "Dunlow Flats Solar, phase 1", tech: "Solar", market: "Kastmark", status: "Operational", capacity: [120, "MWp"], cod: 2024,
      fields: { "Parent project": "Dunlow Flats Solar (REC-90231)", "PPA price": "not tracked" }, history: [["2024-05", "Phase 1 energised, 120 MWp"]] },
    "REC-90231-2": { name: "Dunlow Flats Solar, phase 2", tech: "Solar", market: "Kastmark", status: "Under construction", capacity: [80, "MWp"], cod: 2027,
      fields: { "Parent project": "Dunlow Flats Solar (REC-90231)" }, history: [["2026-02", "Construction started, 80 MWp"]] },
    "REC-90377": { name: "Seagrove Offshore Wind", tech: "Offshore wind", market: "Brenland", status: "Operational", capacity: [840, "MW"], cod: 2023,
      fields: { "Former name": "Harrowmere Offshore", "Owner": "Marrowgate Capital (100%)", "Former owner": "Tolvik Energi" },
      history: [["2023-10", "COD as Harrowmere Offshore, owner Tolvik Energi"], ["2026-04", "Sold to Marrowgate Capital (100%)"], ["2026-06", "Renamed Seagrove Offshore Wind"]] },
    "REC-90412": { name: "Grey Skerry", tech: "Offshore wind", market: "Brenland", status: "Under construction", capacity: [1050, "MW"], cod: 2029,
      fields: { "CAPEX/MW": "3.20 M€ (real 2026)", "OPEX": "70 k€/MW/yr (real 2026)", "Net capacity factor": "0.47", "Life": "25 years", "WACC (real)": "6.0%", "Inflation": "2.5%/yr" },
      history: [["2022-01", "Expected COD 2027"], ["2024-03", "Expected COD revised to 2028 (export cable delay)"], ["2025-11", "Expected COD revised to 2029 (installation vessel slot)"]] },
    "REC-90518": { name: "Brenmoor Offshore", tech: "Offshore wind", market: "Brenland", status: "Awarded", capacity: [750, "MW"], cod: 2031,
      fields: { "Auction": "Brenland offshore round 2 (invented)", "Bid capacity": "1,000 MW", "Awarded capacity": "750 MW" },
      history: [["2026-03", "Bid submitted for 1,000 MW"], ["2026-09", "Awarded 750 MW; the rest of the bid was not awarded"]] },
    "REC-90603": { name: "Lantern Quay BESS", tech: "Storage", market: "Kastmark", status: "Operational", capacity: [100, "MW"], cod: 2025,
      fields: { "Power": "100 MW", "Energy": "200 MWh" }, history: [["2025-12", "Commissioned, 100 MW / 200 MWh"]] },
    "REC-90725": { name: "Ostra Ridge", tech: "Onshore wind", market: "Veloria", status: "Consented", capacity: [96, "MW"], cod: 2028,
      milestones: [1, 1, 1, 0, 0, 0], fields: { "FID": "expected 2026 (not taken)" }, history: [["2025-08", "Grid connection agreement signed"], ["2026-10", "FID postponed; route to market not yet secured"]] },
  };
  RECS["REC-90114"].milestones = [1, 1, 1, 1, 1, 1];
  // Generated onshore wind records in Veloria (seeded), so the market total is computed, not typed.
  (function gen() {
    const r = rng(9114); const A = ["Hollin", "Cray", "Barrow", "Fenwick", "Ash", "Corrie", "Lark", "Moss", "Tarn", "Whin", "Rook", "Elder", "Brack", "Cold"];
    const B = ["Moor", "Hill", "Edge", "Fell", "Rigg", "Law", "Heights", "Down"]; const ST = ["Operational", "Operational", "Operational", "Under construction", "Consented", "Decommissioned"];
    for (let i = 0; i < 16; i++) {
      const id = "REC-9" + (2000 + i * 37); const st = ST[Math.floor(r() * ST.length)]; const mw = 12 + Math.round(r() * 26) * 4;
      RECS[id] = { name: A[i % A.length] + " " + B[Math.floor(r() * B.length)], tech: "Onshore wind", market: "Veloria", status: st, capacity: [mw, "MW"], cod: { Decommissioned: 1996, Operational: 2010, "Under construction": 2027, Consented: 2028 }[st] + Math.floor(r() * (st === "Operational" ? 16 : 3)), fields: {}, history: [], gen: true };
    }
  })();
  const vel = (st) => Object.entries(RECS).filter(([, x]) => x.tech === "Onshore wind" && x.market === "Veloria" && x.status === st);
  const sumMW = (xs) => xs.reduce((s, [, x]) => s + x.capacity[0], 0);
  const VEL_OP = sumMW(vel("Operational")), VEL_UC = sumMW(vel("Under construction"));

  // ---- LCOE for Grey Skerry, real and nominal, from the record's inputs (simplified: all CAPEX in year 0).
  function lcoe(p) {
    const n = (1 + p.r) * (1 + p.i) - 1; let cr = p.capex, cn = p.capex, er = 0, en = 0;
    for (let t = 1; t <= p.life; t++) {
      const e = p.mw * 8760 * p.cf; const om = p.opex * p.mw;
      cr += om / Math.pow(1 + p.r, t); er += e / Math.pow(1 + p.r, t);
      cn += om * Math.pow(1 + p.i, t) / Math.pow(1 + n, t); en += e / Math.pow(1 + n, t);
    }
    return { real: cr / er, nominal: cn / en, nomRate: n };
  }
  const GS = { mw: 1050, capex: 3.2e6 * 1050, opex: 70e3, cf: 0.47, life: 25, r: 0.06, i: 0.025 };
  const L = lcoe(GS); const LR = +L.real.toFixed(1), LN = +L.nominal.toFixed(1);

  // ---- Questions with hand-marked gold answers. kind: num | year | text | bool | decline.
  const Q = [
    { id: "Q01", tech: "Onshore wind", trap: "repowered", q: "What is the installed capacity of Kestrel Bank wind farm?", kind: "num", gold: 72, units: ["MW"], tol: 0.5, src: ["REC-90114"], traps: { 48: "capacity before repowering", 120: "old and new turbines added together" } },
    { id: "Q02", tech: "Onshore wind", trap: "repowered", q: "When did Kestrel Bank first reach commercial operation?", kind: "year", gold: 2008, src: ["REC-90114"], traps: { 2025: "repowering date read as first COD" } },
    { id: "Q03", tech: "Solar", trap: "phased", q: "How much of Dunlow Flats Solar is in operation?", kind: "num", gold: 120, units: ["MWp", "MW"], tol: 0.5, src: ["REC-90231-1"], traps: { 200: "both phases added, phase 2 is still under construction", 80: "phase 2 figure" } },
    { id: "Q04", tech: "Offshore wind", trap: "renamed after sale", q: "Who owns Harrowmere Offshore?", kind: "text", gold: "Marrowgate Capital", src: ["REC-90377"], traps: { "tolvik energi": "owner before the sale" } },
    { id: "Q05", tech: "Offshore wind", trap: "slipped COD", q: "When is Grey Skerry expected to reach commercial operation?", kind: "year", gold: 2029, src: ["REC-90412"], traps: { 2027: "original date, revised twice", 2028: "first revision, revised again in 2025-11" } },
    { id: "Q06", tech: "Offshore wind", trap: "real vs nominal", q: "What is the LCOE of Grey Skerry in real 2026 €/MWh?", kind: "num", gold: LR, units: ["€/MWh", "eur/mwh"], tol: 0.6, src: ["REC-90412"], traps: { [LN]: "nominal LCOE given for a real question" } },
    { id: "Q07", tech: "Offshore wind", trap: "real vs nominal", q: "What is the nominal levelised cost of Grey Skerry in €/MWh?", kind: "num", gold: LN, units: ["€/MWh", "eur/mwh"], tol: 0.6, src: ["REC-90412"], traps: { [LR]: "real LCOE given for a nominal question" } },
    { id: "Q08", tech: "Offshore wind", trap: "awarded vs bid", q: "How much capacity was Brenmoor Offshore awarded in round 2?", kind: "num", gold: 750, units: ["MW"], tol: 0.5, src: ["REC-90518"], traps: { 1000: "bid capacity, not awarded capacity" } },
    { id: "Q09", tech: "Storage", trap: "MW vs MWh", q: "What is the energy capacity of Lantern Quay BESS?", kind: "num", gold: 200, units: ["MWh"], tol: 0.5, src: ["REC-90603"], traps: { 100: "power rating (MW) given as energy" } },
    { id: "Q10", tech: "Storage", trap: "MW vs MWh", q: "How many hours of storage does Lantern Quay BESS have at full power?", kind: "num", gold: 2, units: ["h", "hours"], tol: 0.05, src: ["REC-90603"], traps: { 0.5: "power divided by energy" } },
    { id: "Q11", tech: "Onshore wind", trap: "market total", q: "How much onshore wind capacity is operational in Veloria?", kind: "num", gold: VEL_OP, units: ["MW"], tol: 0.5, src: ["filter: onshore wind / Veloria / operational"], traps: { [VEL_OP + VEL_UC]: "under-construction projects counted as operational", [VEL_OP + 48]: "Kestrel Bank counted twice (old and repowered)" } },
    { id: "Q12", tech: "Onshore wind", trap: "milestones", q: "Has Ostra Ridge taken FID?", kind: "bool", gold: "no", src: ["REC-90725"], traps: { yes: "expected FID year read as FID taken" } },
    { id: "Q13", tech: "Offshore wind", trap: "not in the data", q: "What is the expected COD of Tallow Point offshore wind farm?", kind: "decline", src: [], why: "There is no Tallow Point record in the database." },
    { id: "Q14", tech: "Solar", trap: "not in the data", q: "What PPA price did Dunlow Flats Solar phase 1 sign?", kind: "decline", src: [], why: "The record exists, but PPA price is not tracked." },
  ];

  // ---- Two synthetic answer versions (structured as {answer, unit, source} or {declined:true}).
  const A = (answer, unit, source) => ({ answer, unit: unit || "", source: source || "" });
  const D = { declined: true };
  const V1 = {
    Q01: A(48, "MW", "REC-90114"), Q02: A(2008, "", "REC-90114"), Q03: A(200, "MWp", "REC-90231-1, REC-90231-2"), Q04: D,
    Q05: A(2028, "", "REC-90412"), Q06: A(LR, "€/MWh", "REC-90412"), Q07: A(LR, "€/MWh", "REC-90412"), Q08: A(1000, "MW", "REC-90518"),
    Q09: A(200, "MWh", ""), Q10: A(2, "h", "REC-90603"), Q11: A(VEL_OP + VEL_UC, "MW", "filter: onshore wind / Veloria"), Q12: A("no", "", "REC-90725"),
    Q13: A(2030, "", ""), Q14: A(54, "€/MWh", ""),
  };
  const V2 = {
    Q01: A(72, "MW", "REC-90114"), Q02: A(2025, "", "REC-90114"), Q03: A(120, "MWp", "REC-90231-1"), Q04: A("Marrowgate Capital", "", "REC-90377"),
    Q05: A(2029, "", "REC-90412"), Q06: A(LR, "€/MWh", "REC-90412"), Q07: A(LN, "€/MWh", ""), Q08: A(750, "MW", "REC-90518"),
    Q09: A(200, "MWh", "REC-90603"), Q10: A(2, "h", "REC-90603"), Q11: A(VEL_OP, "MW", "filter: onshore wind / Veloria / operational"), Q12: A("no", "", "REC-90725"),
    Q13: D, Q14: A(54, "€/MWh", "REC-90231-1"),
  };
  const VERSIONS = { "Answer version 1 (synthetic)": V1, "Answer version 2 (synthetic)": V2 };

  // ---- Scorer
  const norm = (s) => String(s == null ? "" : s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9€/.:% -]+/g, " ").replace(/\s+/g, " ").trim();
  const num = (v) => typeof v === "number" ? v : parseFloat(String(v == null ? "" : v).replace(/[, ]/g, ""));
  const srcList = (s) => (Array.isArray(s) ? s : String(s == null ? "" : s).split(/[;,]/)).map(norm).filter(Boolean);
  function judge(q, a) {
    a = a || {};
    if (q.kind === "decline") {
      if (a.declined) return { res: "ok", why: "declined: " + q.why };
      if (a.answer === undefined || a.answer === "") return { res: "nodecl", why: "no answer and no decline" };
      return { res: "nodecl", why: "gave " + a.answer + (a.unit ? " " + a.unit : "") + "; " + q.why };
    }
    if (a.declined) return { res: "wrongdecl", why: "declined, but the record has the answer" };
    let ok = false, trap = "";
    if (q.kind === "num") {
      const v = num(a.answer); ok = !isNaN(v) && Math.abs(v - q.gold) <= q.tol;
      const unitOk = q.units.map(norm).includes(norm(a.unit));
      if (ok && !unitOk) return { res: "wrong", why: "right number, wrong unit (" + (a.unit || "none") + ")" };
      if (!ok) for (const k of Object.keys(q.traps)) if (Math.abs(v - num(k)) <= q.tol) trap = q.traps[k];
    } else if (q.kind === "year") { ok = num(a.answer) === q.gold; trap = q.traps[num(a.answer)] || ""; }
    else { ok = norm(a.answer) === norm(q.gold); trap = q.traps[norm(a.answer)] || ""; }
    if (!ok) return { res: "wrong", why: trap ? "fell for the trap: " + trap : "figure does not match the record" };
    const got = srcList(a.source), want = q.src.map(norm);
    const srcOk = want.every((w) => got.includes(w)) && got.every((g) => want.includes(g));
    if (!srcOk) return { res: "nosrc", why: got.length ? "cites " + got.join(", ") + " instead of " + q.src.join(", ") : "no source cited" };
    return { res: "ok", why: "" };
  }
  function score(out) {
    const rows = Q.map((q) => ({ q, a: out[q.id], ...judge(q, out[q.id]) }));
    const c = (r) => rows.filter((x) => x.res === r).length;
    const byTrap = {}; rows.forEach((x) => { const t = byTrap[x.q.trap] = byTrap[x.q.trap] || { n: 0, ok: 0 }; t.n++; if (x.res === "ok") t.ok++; });
    return { rows, ok: c("ok"), wrong: c("wrong"), nosrc: c("nosrc"), nodecl: c("nodecl"), wrongdecl: c("wrongdecl"), memo: c("wrong") + c("nodecl"), byTrap };
  }
  const PILL = { ok: ["good", "correct"], wrong: ["bad", "wrong figure"], nosrc: ["warn", "missing source"], nodecl: ["bad", "should have declined"], wrongdecl: ["warn", "declined wrongly"] };

  // ---- Rendering
  function recordCard(id) {
    const r = RECS[id]; if (!r) return "";
    const ms = r.milestones ? `<div class="small" style="margin-top:6px">${MILESTONES.map((m, i) => `<span class="pill ${r.milestones[i] ? "good" : "warn"}" style="margin:2px">${r.milestones[i] ? "✓" : "·"} ${m}</span>`).join("")}</div>` : "";
    return `<div class="case"><div class="meta mono">${esc(id)} · ${esc(r.tech)} · ${esc(r.market)} (invented market)</div><b>${esc(r.name)}</b> <span class="pill info">${esc(r.status)}</span>
      <div class="small">Capacity <b>${fmt(r.capacity[0])} ${esc(r.capacity[1])}</b> · COD <b>${r.cod}</b>${Object.entries(r.fields).map(([k, v]) => ` · ${esc(k)} <b>${esc(v)}</b>`).join("")}</div>${ms}
      ${r.history.length ? `<div class="small" style="margin-top:6px">${r.history.map(([d, t]) => `<div><span class="mono">${esc(d)}</span> ${esc(t)}</div>`).join("")}</div>` : ""}</div>`;
  }
  function evidence(q) {
    if (q.id === "Q06" || q.id === "Q07") return recordCard("REC-90412") + `<div class="note small">Computed from the record: CAPEX ${fmt(GS.capex / 1e6)} M€ in year 0, OPEX ${fmt(GS.opex * GS.mw / 1e6, 1)} M€/yr, ${fmt(GS.mw * 8760 * GS.cf / 1e3)} GWh/yr for ${GS.life} years. Real LCOE discounts real costs at ${(GS.r * 100).toFixed(1)}%: <b>${LR} €/MWh</b>. Nominal levelised cost inflates OPEX at ${(GS.i * 100).toFixed(1)}% and discounts at the nominal rate ${(L.nomRate * 100).toFixed(2)}%: <b>${LN} €/MWh</b>.</div>`;
    if (q.id === "Q11") {
      const list = (st) => vel(st).map(([id, x]) => `${esc(x.name)} ${x.capacity[0]}`).join(", ");
      return `<div class="case small"><div class="meta">Computed over ${Object.values(RECS).filter((x) => x.tech === "Onshore wind" && x.market === "Veloria").length} Veloria onshore wind records</div><b>Operational (${vel("Operational").length}): ${fmt(VEL_OP)} MW</b>: ${list("Operational")}<br>Under construction (${vel("Under construction").length}, not counted): ${fmt(VEL_UC)} MW: ${list("Under construction")}<br>Consented and decommissioned records are not counted either.</div>`;
    }
    if (q.kind === "decline") return `<div class="case small"><span class="pill info">no answer in the data</span> ${esc(q.why)}</div>` + (q.id === "Q14" ? recordCard("REC-90231-1") : "");
    return q.src.map(recordCard).join("") + (q.id === "Q03" ? recordCard("REC-90231-2") : "");
  }
  function init() {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(VERSIONS); let cur = names[names.length - 1], sel = "Q01";
    const tabs = $("aeg-tabs"), ta = $("aeg-ta");
    const show = () => {
      tabs.innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      tabs.querySelectorAll("button").forEach((b) => b.onclick = () => { cur = b.dataset.n; ta.value = cur === "Paste my own" ? JSON.stringify(Object.fromEntries(Q.map((q) => [q.id, { answer: "", unit: "", source: "" }])), null, 1) : JSON.stringify(VERSIONS[cur], null, 1); show(); run(); });
    };
    const run = () => {
      let out; try { out = JSON.parse(ta.value); $("aeg-msg").textContent = ""; } catch (e) { $("aeg-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
      const s = score(out); const base = cur !== names[0] && cur !== "Paste my own" ? score(VERSIONS[names[0]]) : null;
      const card = (lab, v, bad, note) => `<div class="card"><div class="label">${lab}</div><div class="stat" style="color:${v && bad ? "var(--bad)" : "inherit"}">${v}</div>${note ? `<div class="note small">${note}</div>` : ""}</div>`;
      let h = `<div class="grid3">${card("Correct answers", `${s.ok}/${Q.length}`, false, "right figure and the record it comes from")}${card("Wrong figures", s.wrong, true, "includes right number with wrong unit")}${card("Missing or wrong source", s.nosrc, true, "right figure, record not cited")}</div>
        <div class="grid3" style="margin-top:14px">${card("Should have declined", s.nodecl, true, "gave a figure the data does not hold")}${card("Declined wrongly", s.wrongdecl, true, "the record had the answer")}${card("Could reach a memo", s.memo, true, "confident wrong figures: wrong figures plus missed declines" + (base ? ` · version 1: ${base.memo}` : ""))}</div>`;
      h += `<div class="card" style="margin-top:14px"><div class="label">Correct by trap</div>${Object.entries(s.byTrap).map(([t, v]) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${Math.round(100 * v.ok / v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>`;
      h += `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Question</th><th>Marked answer</th><th>This version</th><th>Result</th></tr>${s.rows.map((r, i) => {
        const g = r.q.kind === "decline" ? "say the data is not there" : `${r.q.kind === "num" ? fmt(r.q.gold, r.q.gold % 1 ? 1 : 0) : r.q.gold} ${r.q.units ? r.q.units[0] : ""} · ${r.q.src.join(", ")}`;
        const a = r.a || {}; const got = a.declined ? "declined" : `${a.answer === undefined ? "(nothing)" : esc(a.answer)} ${esc(a.unit || "")} · ${esc(a.source || "no source")}`;
        const newly = base && base.rows[i].res === "ok" && r.res !== "ok";
        return `<tr class="aeg-row" data-q="${r.q.id}" style="cursor:pointer${r.q.id === sel ? ";background:var(--accent-soft)" : ""}"><td><span class="mono">${r.q.id}</span> <span class="pill info">${esc(r.q.trap)}</span><div class="small">${esc(r.q.q)}</div><div class="note small">${esc(r.q.tech)}</div></td><td class="small">${esc(g)}</td><td class="small">${got}</td><td><span class="pill ${PILL[r.res][0]}">${PILL[r.res][1]}</span>${newly ? ' <span class="pill bad">newly broken</span>' : ""}<div class="note small">${esc(r.why)}</div></td></tr>`;
      }).join("")}</table></div>`;
      $("aeg-out").innerHTML = h;
      $("aeg-out").querySelectorAll(".aeg-row").forEach((tr) => tr.onclick = () => { sel = tr.dataset.q; run(); });
      const q = Q.find((x) => x.id === sel);
      $("aeg-ev").innerHTML = `<div class="label">The record behind ${esc(q.id)}: ${esc(q.q)}</div>${evidence(q)}`;
    };
    $("aeg-go").onclick = run;
    ta.value = JSON.stringify(VERSIONS[cur], null, 1); show(); run();
  }
  const API = { RECS, Q, VERSIONS, score, judge, L, LR, LN, VEL_OP, VEL_UC, init, evidence };
  void API;
  window.addEventListener("DOMContentLoaded", init);
})();
