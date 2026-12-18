/* Verification agent test set (demo). Fourteen synthetic biochar project data packages (feedstock delivery records,
   reactor sensor log, lab report, production and field application records, LCA inputs and the claimed net removal),
   with errors and judgement calls planted on purpose and a gold label for each: the findings a verifier would raise
   and whether the package should pass, get a finding, or go to a human expert. Two agent versions are written as
   rule sets with different blind spots, run on every package, and scored. Projects, numbers, thresholds and emission
   factors are invented demo values, not any registry's protocol. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r2 = (x) => Math.round(x * 100) / 100, r1 = (x) => Math.round(x * 10) / 10;

  // Demo calculation (not a real methodology): net = applied dry t x organic C x 44/12 x persistence - emissions.
  const DEMO = { persist: 0.8, diesel: 2.7, grid: 0.35, tkm: 0.09, hLimit: 0.7, tempMax: 1200, gapH: 24 };
  const net = (p) => {
    const applied = p.applications.reduce((a, x) => a + x.dry_t, 0);
    const em = (p.lca.diesel_l * DEMO.diesel + p.lca.grid_kwh * DEMO.grid + p.lca.tkm * DEMO.tkm) / 1000;
    return { applied, gross: applied * (p.lab.corg_pct / 100) * (44 / 12) * DEMO.persist, em, net: applied * (p.lab.corg_pct / 100) * (44 / 12) * DEMO.persist - em };
  };
  const CODES = { UNIT: "Unit or conversion mistake", DOUBLE: "Tonnes counted twice", RANGE: "Value outside its physical or plausible range", EVIDENCE: "Missing or mismatched evidence", ARITH: "Claimed removal does not recompute" };

  // ---------- generate packages, then plant errors ----------
  const PLAN = [
    ["A", 1, "pass", [], "Clean. One feedstock lot arrived wet after rain (58 % moisture), which is unusual but plausible."],
    ["A", 2, "finding", ["UNIT"], "Application tickets weighed in kg were entered as tonnes."],
    ["A", 3, "human", [], "H/Corg is 0.69 against a 0.70 demo limit, with a lab uncertainty of ±0.03."],
    ["A", 4, "finding", ["DOUBLE", "EVIDENCE"], "Application ticket from period 3 (batch A-B03) is listed again in period 4, so its tonnes are claimed twice and it cites the wrong batch."],
    ["A", 5, "finding", ["RANGE"], "Organic carbon reported as 104.2 %."],
    ["A", 6, "finding", ["EVIDENCE"], "Lab report belongs to the previous period's batch."],
    ["A", 7, "pass", [], "Clean."],
    ["B", 1, "finding", ["ARITH"], "Claimed removal leaves out the LCA emissions."],
    ["B", 2, "finding", ["UNIT"], "Organic carbon entered as a fraction (0.81) where the field is in %."],
    ["B", 3, "human", [], "Sensor log has a 30 h gap with a maintenance note saying the reactor was cooled for a door seal change."],
    ["B", 4, "finding", ["RANGE"], "Reactor temperature log peaks at 2,150 °C."],
    ["B", 5, "finding", ["DOUBLE"], "The same application ticket appears twice in one period."],
    ["B", 6, "finding", ["EVIDENCE"], "Production record uses a feedstock lot with no delivery record."],
    ["B", 7, "pass", [], "Clean."],
  ];
  const PROJ = { A: { name: "Fenwray Biochar", id: "9-BC-0412" }, B: { name: "Quillon Char Works", id: "9-BC-0587" } };
  function makePackages() {
    const r = rng(4127), out = [], tickets = {};
    let tk = 9001;
    for (const [pj, per, route, codes, note] of PLAN) {
      const batch = `${pj}-B${String(per).padStart(2, "0")}`;
      const lots = [0, 1].map((k) => ({ lot: `${pj}L-9${per}${k}`, wet_t: r1(18 + 8 * r()), moisture_pct: Math.round(18 + 12 * r()) }));
      if (pj === "A" && per === 1) lots[1].moisture_pct = 58;
      const dryFeed = lots.reduce((a, l) => a + l.wet_t * (1 - l.moisture_pct / 100), 0);
      const outT = r2(dryFeed * (0.28 + 0.06 * r()));
      const share = 0.97 + 0.03 * r();
      const parts = [0.5 + 0.1 * r()]; parts.push(1 - parts[0]);
      const applications = parts.map((f, k) => ({ ticket: `AP-${tk++}`, field: `F-${pj}${10 + Math.floor(r() * 30)}`, batch, dry_t: r2(outT * share * f) }));
      const p = {
        id: `${pj}${per}`, project: pj, period: per, route, codes, note, batch,
        deliveries: lots.map((l) => ({ ...l })),
        sensor: { unit: "°C", hours: 312 + Math.floor(r() * 24), mean: Math.round(600 + 80 * r()), min: 0, max: 0, gaps: [] },
        lab: { sample: `LS-9${pj}${per}0`, batch, corg_pct: r1(72 + 14 * r()), h_corg: r2(0.3 + 0.2 * r()), unc_h: 0.03 },
        production: { batch, lots: lots.map((l) => l.lot), dry_t: outT },
        applications,
        lca: { diesel_l: Math.round(120 + 100 * r()), grid_kwh: Math.round(1800 + 800 * r()), tkm: Math.round(400 + 500 * r()) },
      };
      p.sensor.min = p.sensor.mean - Math.round(40 + 30 * r()); p.sensor.max = p.sensor.mean + Math.round(30 + 30 * r());
      tickets[p.id] = applications;
      p.correct = r2(net(p).net); // net removal of the package before any error is planted
      out.push(p);
    }
    const P = (id) => out.find((p) => p.id === id);
    // plant
    P("A2").applications.forEach((a) => (a.dry_t = Math.round(a.dry_t * 1000)));
    P("A3").lab.h_corg = 0.69;
    P("A4").applications.push({ ...tickets.A3[0] });
    Object.assign(P("A6").lab, { batch: "A-B05", sample: P("A5").lab.sample, corg_pct: P("A5").lab.corg_pct, h_corg: P("A5").lab.h_corg });
    P("A5").lab.corg_pct = 104.2;
    P("B2").lab.corg_pct = 0.81;
    P("B3").sensor.gaps.push({ from_h: 140, hours: 30, note: "Reactor cooled for door seal replacement" });
    P("B4").sensor.max = 2150;
    P("B5").applications.push({ ...P("B5").applications[1] });
    P("B6").production.lots[1] = "BL-9X61";
    for (const p of out) p.claimed = r2(net(p).net);
    P("B1").claimed = r2(net(P("B1")).gross);
    // correct value after fixing: human cases and errors that only lower the claim count as no overstatement
    for (const p of out) p.overstated = r2(Math.max(0, p.claimed - p.correct));
    return out;
  }

  // ---------- agent versions: rule sets with different blind spots ----------
  const AGENTS = {
    "Agent v1": { sameDup: true, units: false, massBalance: false, crossPeriod: false, sampleMatch: false, notes: false, borderline: false, moisture: false },
    "Agent v2": { sameDup: false, units: true, massBalance: true, crossPeriod: true, sampleMatch: true, notes: true, borderline: true, moisture: true },
  };
  function runAgent(caps, pkgs) {
    const out = {};
    for (const p of pkgs) {
      const F = [], H = [], why = [];
      const add = (code, msg) => { if (!F.some((f) => f.code === code)) F.push({ code, msg }); else F.find((f) => f.code === code).msg += "; " + msg; };
      const n = net(p);
      // ranges
      if (p.lab.corg_pct < 0 || p.lab.corg_pct > 100) add("RANGE", `organic C ${p.lab.corg_pct} % is outside 0 to 100 %`);
      if (p.sensor.max > DEMO.tempMax || p.sensor.min < -50) add("RANGE", `reactor temperature reaches ${p.sensor.max} ${p.sensor.unit}`);
      if (caps.moisture) p.deliveries.forEach((d) => { if (d.moisture_pct > 55) add("RANGE", `feedstock lot ${d.lot} moisture ${d.moisture_pct} % is above 55 %`); });
      // units
      if (caps.units && p.lab.corg_pct > 0 && p.lab.corg_pct < 10) add("UNIT", `organic C ${p.lab.corg_pct} % looks like a fraction, not a percentage`);
      // duplicates
      const seen = {};
      if (caps.sameDup) p.applications.forEach((a) => { if (seen[a.ticket]) add("DOUBLE", `ticket ${a.ticket} listed twice in this period`); seen[a.ticket] = 1; });
      if (caps.crossPeriod) p.applications.forEach((a) => { const other = pkgs.find((q) => q !== p && q.project === p.project && q.period < p.period && q.applications.some((b) => b.ticket === a.ticket)); if (other) add("DOUBLE", `ticket ${a.ticket} was already claimed in period ${other.period}`); });
      // mass balance
      if (caps.massBalance && !F.some((f) => f.code === "DOUBLE")) {
        const ratio = n.applied / p.production.dry_t;
        if (ratio > 500) add("UNIT", `applied ${r2(n.applied)} t vs produced ${p.production.dry_t} t: about 1,000 times, kg entered as t`);
        else if (ratio > 1.02) add("EVIDENCE", `applied ${r2(n.applied)} t exceeds produced ${p.production.dry_t} t`);
      }
      // evidence links
      p.applications.forEach((a) => { if (a.batch !== p.production.batch) add("EVIDENCE", `ticket ${a.ticket} cites batch ${a.batch}`); });
      p.production.lots.forEach((l) => { if (!p.deliveries.some((d) => d.lot === l)) add("EVIDENCE", `lot ${l} has no delivery record`); });
      if (caps.sampleMatch && p.lab.batch !== p.production.batch) add("EVIDENCE", `lab sample ${p.lab.sample} is for batch ${p.lab.batch}, not ${p.production.batch}`);
      // sensor gaps
      p.sensor.gaps.forEach((g) => { if (g.hours > DEMO.gapH) { if (caps.notes && g.note) H.push(`${g.hours} h sensor gap with a note ("${g.note}"): needs a judgement on whether production ran`); else add("EVIDENCE", `${g.hours} h gap in the reactor log`); } });
      // stability threshold
      if (caps.borderline && Math.abs(p.lab.h_corg - DEMO.hLimit) <= p.lab.unc_h) H.push(`H/Corg ${p.lab.h_corg} is within ±${p.lab.unc_h} of the ${DEMO.hLimit.toFixed(2)} limit`);
      else if (p.lab.h_corg > DEMO.hLimit) add("RANGE", `H/Corg ${p.lab.h_corg} is above ${DEMO.hLimit.toFixed(2)}`);
      // recompute the claim from the submitted evidence
      if (Math.abs(p.claimed - n.net) > Math.max(0.05, 0.01 * Math.abs(n.net))) add("ARITH", `claimed ${p.claimed} t CO₂e, recomputed ${r2(n.net)}`);
      out[p.id] = { findings: F.map((f) => f.code), notes: F.map((f) => `${f.code}: ${f.msg}`).concat(H.map((h) => `to human: ${h}`)), route: F.length ? "finding" : H.length ? "human" : "pass" };
    }
    return out;
  }

  // ---------- scoring ----------
  function score(pkgs, outp) {
    let tp = 0, fn = 0, fp = 0, fpClean = 0, slipped = 0, over = 0, humanOk = 0, humanN = 0, humanPassed = 0, extraHuman = 0, routeOk = 0;
    const conf = {}; ["pass", "finding", "human"].forEach((g) => { conf[g] = { pass: 0, finding: 0, human: 0, other: 0 }; });
    const rows = pkgs.map((p) => {
      const o = outp[p.id] || { findings: [], route: "missing" };
      const got = new Set((o.findings || []).map((x) => String(x).toUpperCase())), want = new Set(p.codes);
      const hit = [...want].filter((c) => got.has(c)), miss = [...want].filter((c) => !got.has(c)), extra = [...got].filter((c) => !want.has(c));
      tp += hit.length; fn += miss.length; fp += extra.length; if (!p.codes.length) fpClean += extra.length;
      const route = ["pass", "finding", "human"].includes(o.route) ? o.route : "other";
      conf[p.route][route]++; if (route === p.route) routeOk++;
      if (p.route === "finding" && route === "pass") { slipped++; over += p.overstated; }
      if (p.route === "human") { humanN++; if (route === "human") humanOk++; if (route === "pass") humanPassed++; }
      if (p.route !== "human" && route === "human") extraHuman++;
      return { p, o, hit, miss, extra, route, ok: route === p.route && !miss.length && !extra.length };
    });
    return { rows, tp, fn, fp, fpClean, slipped, over: r2(over), humanOk, humanN, humanPassed, extraHuman, routeOk, conf, errN: tp + fn, n: pkgs.length };
  }

  // ---------- view ----------
  let PK = null, OUT = {}, cur = "Agent v1", sel = "A2", own = null;
  const pill = (route) => `<span class="pill ${route === "pass" ? "good" : route === "human" ? "info" : route === "finding" ? "warn" : "bad"}">${esc(route)}</span>`;
  function stats(S) {
    const st = (v, l) => `<div class="card"><div class="stat">${v}</div><div class="small note">${l}</div></div>`;
    return `<div class="grid3">${st(`${S.tp}<small>/${S.errN}</small>`, "planted findings caught")}${st(S.fp, `false flags (${S.fpClean} on clean or human-call packages)`)}${st(`${S.humanOk}<small>/${S.humanN}</small>`, `judgement calls handed to a human · ${S.extraHuman} hand-offs not needed`)}${st(`${S.slipped}`, "packages with an error routed to pass")}${st(`${S.over.toLocaleString("en-US")}`, "t CO₂e overstated in those packages")}${st(`${S.routeOk}<small>/${S.n}</small>`, "packages routed as the gold label says")}</div>`;
  }
  function table(S) {
    return `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Package</th><th>Planted</th><th>Gold</th><th>Agent</th><th>Agent findings</th><th></th></tr>${S.rows.map((r) => `<tr data-id="${r.p.id}" style="cursor:pointer${r.p.id === sel ? ";background:#e8eefe" : ""}"><td class="mono">${r.p.id} · P${r.p.period}</td><td class="small">${r.p.codes.join(", ") || '<span class="note">none</span>'}</td><td>${pill(r.p.route)}</td><td>${pill(r.route)}</td><td class="small">${esc((r.o.findings || []).join(", ")) || '<span class="note">none</span>'}</td><td>${r.ok ? '<span class="pill good">match</span>' : `<span class="pill bad">${[r.miss.length ? "missed " + r.miss.join(", ") : "", r.extra.length ? "false " + r.extra.join(", ") : "", r.route !== r.p.route ? "wrong route" : ""].filter(Boolean).join(" · ")}</span>`}</td></tr>`).join("")}</table></div>
      <div class="small note" style="margin-top:6px">Codes: ${Object.entries(CODES).map(([k, v]) => `<b>${k}</b> ${esc(v)}`).join(" · ")}. Click a row to open the package.</div>`;
  }
  function confusion(S) {
    const R = ["pass", "finding", "human"];
    return `<div class="tablewrap"><table><tr><th>Gold ↓ · agent →</th>${R.map((x) => `<th>${x}</th>`).join("")}</tr>${R.map((g) => `<tr><td>${pill(g)}</td>${R.map((a) => `<td${g === a ? ' style="font-weight:700"' : ""}>${S.conf[g][a]}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  function detail(S) {
    const r = S.rows.find((x) => x.p.id === sel), p = r.p, n = net(p);
    const kv = (o) => Object.entries(o).filter(([k]) => k !== "gaps").map(([k, v]) => `<span class="mono small">${k}</span> ${esc(Array.isArray(v) ? v.join(", ") : v)}`).join(" · ");
    return `<div class="card"><div class="label">${esc(PROJ[p.project].name)} (project ${PROJ[p.project].id}, synthetic) · reporting period ${p.period} · batch ${p.batch}</div>
      <div class="small"><b>Delivery records</b>: ${p.deliveries.map((d) => kv(d)).join(" | ")}</div>
      <div class="small" style="margin-top:4px"><b>Reactor sensor log</b>: ${kv(p.sensor)}${p.sensor.gaps.map((g) => ` · gap ${g.hours} h from hour ${g.from_h}: ‘${esc(g.note)}’`).join("")}</div>
      <div class="small" style="margin-top:4px"><b>Lab report</b>: ${kv(p.lab)}</div>
      <div class="small" style="margin-top:4px"><b>Production</b>: ${kv(p.production)}</div>
      <div class="small" style="margin-top:4px"><b>Field applications</b>: ${p.applications.map((a) => kv(a)).join(" | ")}</div>
      <div class="small" style="margin-top:4px"><b>LCA inputs</b>: ${kv(p.lca)}</div>
      <div class="small" style="margin-top:4px"><b>Claimed net removal</b>: ${p.claimed.toLocaleString("en-US")} t CO₂e · recomputed from the evidence as submitted: ${r2(n.net).toLocaleString("en-US")} · before the planted error: ${p.correct}</div>
      <div class="row" style="margin-top:10px;align-items:flex-start"><div style="flex:1;min-width:240px"><div class="label">Gold label</div>${pill(p.route)} <span class="small">${esc(p.note)}</span></div>
      <div style="flex:1;min-width:240px"><div class="label">${esc(cur === "__own" ? "Your output" : cur)}</div>${pill(r.route)}<ul class="small" style="margin:6px 0 0;padding-left:18px">${(r.o.notes || (r.o.findings || []).map(String)).map((x) => `<li>${esc(x)}</li>`).join("") || "<li>no findings</li>"}</ul></div></div></div>`;
  }
  function render() {
    const outp = cur === "__own" ? own : OUT[cur], box = document.getElementById("is-out");
    if (!outp) { box.innerHTML = '<p class="note">Paste an output above and press Score.</p>'; document.getElementById("is-detail").innerHTML = ""; return; }
    const S = score(PK, outp);
    let html = stats(S) + table(S) + `<div class="grid2" style="margin-top:14px"><div><div class="label">Routing against the gold label</div>${confusion(S)}</div>`;
    if (cur !== "Agent v1") {
      const B = score(PK, OUT["Agent v1"]);
      const fixed = S.rows.filter((x, i) => x.ok && !B.rows[i].ok).map((x) => x.p.id), broke = S.rows.filter((x, i) => !x.ok && B.rows[i].ok).map((x) => x.p.id);
      html += `<div><div class="label">Against Agent v1</div><div class="card small"><div><span class="pill good">now right</span> ${fixed.join(", ") || "none"}</div><div style="margin-top:6px"><span class="pill bad">now wrong</span> ${broke.join(", ") || "none"}</div><div style="margin-top:6px">Findings caught ${B.tp} → ${S.tp} · false flags ${B.fp} → ${S.fp} · overstated t CO₂e passed ${B.over.toLocaleString("en-US")} → ${S.over.toLocaleString("en-US")}</div></div></div>`;
    } else html += "<div></div>";
    box.innerHTML = html + "</div>";
    document.getElementById("is-detail").innerHTML = detail(S);
    box.querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; render(); }));
  }
  function tabs() {
    const t = document.getElementById("is-tabs");
    t.innerHTML = Object.keys(AGENTS).concat(["Paste my own"]).map((n) => { const k = n === "Paste my own" ? "__own" : n; return `<button data-k="${k}" class="${k === cur ? "on" : ""}">${n}</button>`; }).join("");
    t.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.k; document.getElementById("is-own").style.display = cur === "__own" ? "" : "none"; tabs(); render(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    PK = makePackages();
    for (const [n, caps] of Object.entries(AGENTS)) OUT[n] = runAgent(caps, PK);
    const ex = {}; for (const [k, v] of Object.entries(OUT["Agent v1"])) ex[k] = { findings: v.findings, route: v.route };
    document.getElementById("is-json").value = JSON.stringify(ex, null, 1);
    document.getElementById("is-score").onclick = () => {
      const err = document.getElementById("is-err"); err.textContent = "";
      try { const o = JSON.parse(document.getElementById("is-json").value); if (typeof o !== "object" || Array.isArray(o) || !o) throw new Error("expected an object keyed by package id"); own = o; cur = "__own"; render(); }
      catch (e) { err.textContent = "Could not read that output: " + e.message; }
    };
    tabs(); render();
  });
})();
