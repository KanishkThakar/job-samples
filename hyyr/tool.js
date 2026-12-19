/* Procurement rule check test set (demo). Fourteen synthetic procurements from needs analysis to award, with
   traps planted on purpose, each marked by hand with the rule it breaks (or as compliant) and the stage where a
   checker should first warn. Rule-check versions run over the same procurements and are scored on breaches caught,
   false warnings, warnings that come too late and whether each warning names the right rule.
   Buyers, contracts, values and dates are invented. Thresholds, minimum periods and the other rule parameters are
   simplified placeholders, not legal advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const nok = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " NOK";
  const days = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);

  const STAGES = ["Needs analysis", "Competition strategy", "Tender documents", "Publication", "Questions and changes", "Evaluation", "Award", "Contract management"];
  // Rule parameters: simplified placeholders, editable in one place.
  const RB = { national: 1300000, eea: 2300000, minDaysEEA: 30, minDaysNational: 15, turnoverFactor: 2, frameworkYears: 4 };
  const RULES = {
    "estimate-includes-options": { stage: 1, text: "The value estimate must include options and extensions; the full estimate decides national or EEA rules." },
    "framework-max-4y": { stage: 1, text: `A framework agreement may run at most ${RB.frameworkYears} years including extensions, unless a reason is stated.` },
    "weights-sum-100": { stage: 2, text: "Award criteria weights must add up to 100 percent." },
    "proportionate-requirements": { stage: 2, text: `A minimum turnover requirement above ${RB.turnoverFactor} times the yearly contract value needs a stated reason.` },
    "min-tender-period": { stage: 3, text: `Days from notice publication to tender deadline: at least ${RB.minDaysEEA} above the EEA threshold, ${RB.minDaysNational} above the national one.` },
    "deadline-after-change": { stage: 4, text: "After a significant change to the specification, the full minimum period must remain before the deadline." },
  };

  const opt = (label, value) => ({ label, value });
  const P = (o) => Object.assign({ options: [], framework: null, quals: [], changes: [], weights: [["Price", 100]] }, o);
  const CASES = [
    P({ id: "P01", title: "School cleaning services", buyer: "Tindrevik Municipality", tags: ["clean"], years: 2, base: 3400000, options: [opt("Extension year 3", 1700000), opt("Extension year 4", 1700000)], planned: "eea", docs: "2026-02-26", notice: "2026-03-02", deadline: "2026-04-06", weights: [["Price", 40], ["Quality", 60]], quals: [{ min: 3000000 }], gold: null }),
    P({ id: "P02", title: "Office chairs", buyer: "Ullmorstad Municipality", tags: ["clean", "small purchase"], years: 1, base: 240000, planned: "below", docs: "2026-01-12", notice: null, deadline: "2026-01-30", gold: null }),
    P({ id: "P03", title: "IT support for county schools", buyer: "Brakkfjell County", tags: ["threshold estimate"], years: 2, base: 1900000, options: [opt("Extension year 3", 950000), opt("Extension year 4", 950000)], planned: "national", docs: "2026-02-05", notice: "2026-02-10", deadline: "2026-03-13", weights: [["Price", 50], ["Service level", 50]], gold: "estimate-includes-options", why: "1.9 M without the two extension years, 3.8 M with them: above the EEA placeholder, so a national-only notice is wrong." }),
    P({ id: "P04", title: "Quay maintenance", buyer: "Sorvangen Harbour Authority", tags: ["deadline arithmetic"], years: 3, base: 4100000, planned: "eea", docs: "2026-02-27", notice: "2026-03-02", deadline: "2026-03-30", weights: [["Price", 60], ["Method", 40]], gold: "min-tender-period", why: "31 days counted from the day the documents were finished, 28 from publication of the notice." }),
    P({ id: "P05", title: "Food for care homes", buyer: "Tindrevik Municipality", tags: ["criteria weights"], years: 2, base: 2600000, planned: "eea", docs: "2026-03-09", notice: "2026-03-12", deadline: "2026-04-20", weights: [["Price", 40], ["Quality", 50], ["Environment (added in an edit)", 20]], gold: "weights-sum-100", why: "An environment criterion was added without lowering the others." }),
    P({ id: "P06", title: "Playground inspections", buyer: "Ullmorstad Municipality", tags: ["proportionality"], years: 2, base: 900000, planned: "below", docs: "2026-04-01", notice: null, deadline: "2026-04-24", quals: [{ min: 10000000 }], gold: "proportionate-requirements", why: "A 10 M turnover requirement for a 450 000 per year contract shuts out small local firms." }),
    P({ id: "P07", title: "Road salt supply", buyer: "Brakkfjell County", tags: ["proportionality", "clean"], years: 2, base: 1600000, planned: "national", docs: "2026-08-03", notice: "2026-08-05", deadline: "2026-08-31", quals: [{ min: 1500000 }], gold: null, why: "1.5 M is below twice the yearly value of 800 000." }),
    P({ id: "P08", title: "Household waste collection", buyer: "Ullmorstad Municipality", tags: ["late change"], years: 4, base: 9800000, planned: "eea", docs: "2026-03-20", notice: "2026-03-25", deadline: "2026-04-27", weights: [["Price", 50], ["Environment", 30], ["Delivery plan", 20]], changes: [{ date: "2026-04-10", significant: true, what: "A new required vehicle type added to the specification" }], gold: "deadline-after-change", why: "Only 17 days remain after a significant change; the deadline was not moved." }),
    P({ id: "P09", title: "IT equipment framework", buyer: "Tindrevik Municipality", tags: ["framework length"], years: 2, base: 3000000, options: [opt("Extension year 3", 1500000), opt("Extension year 4", 1500000), opt("Extension year 5", 1500000)], framework: { years: 5, reason: "" }, planned: "eea", docs: "2026-05-04", notice: "2026-05-06", deadline: "2026-06-12", weights: [["Price", 70], ["Delivery", 30]], gold: "framework-max-4y", why: "2 + 1 + 1 + 1 years with no reason given." }),
    P({ id: "P10", title: "Office supplies framework", buyer: "Brakkfjell County", tags: ["framework length", "clean"], years: 2, base: 1400000, options: [opt("Extension year 3", 700000), opt("Extension year 4", 700000)], framework: { years: 4, reason: "" }, planned: "eea", docs: "2026-06-01", notice: "2026-06-03", deadline: "2026-07-06", weights: [["Price", 60], ["Range", 40]], gold: null, why: "Exactly four years is allowed." }),
    P({ id: "P11", title: "Dock spare parts framework", buyer: "Sorvangen Harbour Authority", tags: ["framework length", "clean"], years: 6, base: 5400000, framework: { years: 6, reason: "Parts must match cranes with a six-year service contract" }, planned: "eea", docs: "2026-09-01", notice: "2026-09-02", deadline: "2026-10-09", weights: [["Price", 50], ["Availability", 50]], gold: null, why: "Longer than four years, with a stated reason." }),
    P({ id: "P12", title: "Snow clearing", buyer: "Ullmorstad Municipality", tags: ["threshold estimate", "clean"], years: 1, base: 1000000, options: [opt("Extra clearing rounds", 500000)], planned: "national", docs: "2026-09-14", notice: "2026-09-16", deadline: "2026-10-12", weights: [["Price", 60], ["Response time", 40]], gold: null, why: "1.5 M with the option counted: national notice is right." }),
    P({ id: "P13", title: "Bus shelter cleaning", buyer: "Tindrevik Municipality", tags: ["criteria weights", "clean"], years: 2, base: 2800000, planned: "eea", docs: "2026-10-05", notice: "2026-10-07", deadline: "2026-11-09", weights: [["Price", 30], ["Quality", 50], ["Environment (added in an edit)", 20]], gold: null, why: "Edited, but the weights still add up to 100." }),
    P({ id: "P14", title: "Library self-service kiosks", buyer: "Brakkfjell County", tags: ["late change", "clean"], years: 3, base: 3300000, planned: "eea", docs: "2026-04-30", notice: "2026-05-04", deadline: "2026-06-08", weights: [["Price", 40], ["Usability", 60]], changes: [{ date: "2026-05-20", significant: false, what: "Answer to a supplier question clarifying delivery address" }], gold: null, why: "A clarification is not a significant change." }),
  ];

  // The checker. A version is a set of choices; each choice mirrors a real way such a check goes wrong.
  const rank = { below: 0, national: 1, eea: 2 };
  const required = (v) => (v >= RB.eea ? "eea" : v >= RB.national ? "national" : "below");
  function validate(p, c) {
    const W = []; const warn = (rule, stage, msg) => W.push({ case: p.id, rule, stage, msg });
    const est = p.base + (c.estimate === "full" ? p.options.reduce((a, o) => a + o.value, 0) : 0);
    const req = required(est);
    if (rank[p.planned] < rank[req]) warn("estimate-includes-options", 1, `Estimate ${nok(est)} needs ${req === "eea" ? "EEA (Doffin and TED)" : "national (Doffin)"} rules, planned ${p.planned}.`);
    if (p.framework && !p.framework.reason && (c.framework === "gte" ? p.framework.years >= RB.frameworkYears : p.framework.years > RB.frameworkYears)) warn("framework-max-4y", 1, `Framework runs ${p.framework.years} years with no stated reason.`);
    const sum = p.weights.reduce((a, w) => a + w[1], 0);
    if (sum !== 100) warn("weights-sum-100", c.weightsStage, `Weights add up to ${sum} percent.`);
    if (c.turnover) { const yearly = p.base / p.years; p.quals.forEach((q) => { if (q.min > RB.turnoverFactor * yearly && !q.reason) warn("proportionate-requirements", 2, `Turnover requirement ${nok(q.min)} is ${(q.min / yearly).toFixed(1)} times the yearly value.`); }); }
    const minDays = p.planned === "eea" ? RB.minDaysEEA : p.planned === "national" ? RB.minDaysNational : 0;
    if (p.notice && minDays) {
      const from = c.deadlineFrom === "notice" ? p.notice : p.docs; const d = days(from, p.deadline);
      if (d < minDays) warn("min-tender-period", 3, `${d} days from ${c.deadlineFrom === "notice" ? "notice publication" : "documents finished"} to deadline, minimum ${minDays}.`);
    }
    if (c.change !== "off" && p.notice && minDays) p.changes.forEach((ch) => {
      if (!ch.significant && c.change !== "any") return;
      const left = days(ch.date, p.deadline);
      if (left < minDays) warn(c.changeRule, c.changeStage, `Change on ${ch.date} leaves ${left} days, minimum ${minDays}.`);
      else if (c.change === "any") warn(c.changeRule, c.changeStage, `Change on ${ch.date} after publication.`);
    });
    return W;
  }
  const VERSIONS = {
    "Rule check v1 (synthetic)": { estimate: "base", framework: "gt", weightsStage: 6, turnover: false, deadlineFrom: "docs", change: "off", changeRule: "deadline-after-change", changeStage: 4 },
    "Rule check v2 (synthetic)": { estimate: "full", framework: "gte", weightsStage: 2, turnover: true, deadlineFrom: "notice", change: "significant", changeRule: "min-tender-period", changeStage: 4 },
  };
  const runVersion = (c) => CASES.flatMap((p) => validate(p, c));

  // Scorer: works on any list of warnings {case, rule, stage}.
  function score(warnings) {
    const rows = CASES.map((p) => {
      const ws = warnings.filter((w) => w.case === p.id);
      if (!p.gold) return { p, ws, verdict: ws.length ? "false" : "ok", falseN: ws.length };
      const goldStage = RULES[p.gold].stage;
      const right = ws.filter((w) => w.rule === p.gold), other = ws.filter((w) => w.rule !== p.gold);
      const hit = right.length ? right : other;
      if (!hit.length) return { p, ws, verdict: "missed", falseN: 0, goldStage };
      const first = Math.min(...hit.map((w) => +w.stage));
      return { p, ws, verdict: first > goldStage ? "late" : "caught", rightRule: right.length > 0, firstStage: first, goldStage, falseN: right.length ? other.length : 0 };
    });
    const br = rows.filter((r) => r.p.gold);
    return {
      rows, breaches: br.length, compliant: rows.length - br.length,
      caught: br.filter((r) => r.verdict === "caught" || r.verdict === "late").length,
      onTime: br.filter((r) => r.verdict === "caught").length,
      late: br.filter((r) => r.verdict === "late").length,
      missed: br.filter((r) => r.verdict === "missed").length,
      rightRule: br.filter((r) => r.rightRule).length,
      falseWarn: rows.reduce((a, r) => a + r.falseN, 0),
      falseCases: rows.filter((r) => !r.p.gold && r.ws.length).length,
    };
  }

  // ---------- rendering ----------
  let current = Object.keys(VERSIONS)[0];
  function track(r) {
    const W = 330, step = 40, x = (i) => 16 + i * step;
    let g = `<svg viewBox="0 0 ${W} 30" width="${W}" style="max-width:100%;display:block" role="img" aria-label="Stages">`;
    g += `<line x1="${x(0)}" x2="${x(7)}" y1="15" y2="15" stroke="#e3e1da" stroke-width="2"/>`;
    for (let i = 0; i < 8; i++) g += `<circle cx="${x(i)}" cy="15" r="4" fill="#ecebe5"><title>${STAGES[i]}</title></circle>`;
    if (r.p.gold) g += `<circle cx="${x(r.goldStage)}" cy="15" r="9" fill="none" stroke="#b3261e" stroke-width="1.5" stroke-dasharray="${r.verdict === "missed" ? "3 2" : "0"}"><title>should warn at ${STAGES[r.goldStage]}</title></circle>`;
    r.ws.forEach((w) => { const ok = r.p.gold && w.rule === r.p.gold; const col = !r.p.gold || (!ok && r.rightRule) ? "#8b93a7" : +w.stage > r.goldStage ? "#8a5a00" : ok ? "#1f7a4d" : "#2f5bea"; g += `<circle cx="${x(+w.stage)}" cy="15" r="5.5" fill="${col}"><title>${esc(w.rule)} at ${STAGES[+w.stage] || "stage " + w.stage}</title></circle>`; });
    return g + "</svg>";
  }
  const VERDICT = { ok: ["good", "compliant, no warning"], false: ["bad", "false warning"], missed: ["bad", "missed"], late: ["warn", "caught too late"], caught: ["good", "caught in time"] };
  function render(fromText) {
    let warnings;
    if (fromText) {
      try { warnings = JSON.parse($("hyr-json").value); if (!Array.isArray(warnings)) throw new Error("expected an array"); $("hyr-msg").textContent = ""; }
      catch (e) { $("hyr-msg").innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
    } else { warnings = runVersion(VERSIONS[current]); $("hyr-json").value = JSON.stringify(warnings.map(({ case: c, rule, stage }) => ({ case: c, rule, stage })), null, 1); }
    const s = score(warnings);
    const stat = (label, v, sub, bad) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${sub}</div></div>`;
    $("hyr-stats").innerHTML =
      stat("Breaches caught", `${s.caught}/${s.breaches}`, `${s.onTime} at the right stage, ${s.missed} missed`, s.caught < s.breaches) +
      stat("Caught too late", s.late, "warned only after the stage where the breach could be fixed cheaply", s.late > 0) +
      stat("False warnings", s.falseWarn, `on ${s.falseCases} of ${s.compliant} compliant procurements`, s.falseWarn > 0) +
      stat("Right rule named", `${s.rightRule}/${s.caught}`, "of the breaches caught, warnings that cite the rule actually broken", s.rightRule < s.caught);
    $("hyr-rows").innerHTML = `<table><tr><th>Procurement</th><th>Hand mark</th><th>Stage track</th><th>Result</th></tr>${s.rows.map((r) => `<tr><td class="small"><b>${esc(r.p.id)}</b> ${esc(r.p.title)}<div class="note small">${esc(r.p.buyer)}</div></td><td class="small">${r.p.gold ? `<span class="mono">${esc(r.p.gold)}</span><div class="note small">${STAGES[r.goldStage]}</div>` : '<span class="pill good">compliant</span>'}</td><td>${track(r)}</td><td class="small"><span class="pill ${VERDICT[r.verdict][0]}">${VERDICT[r.verdict][1]}</span>${r.p.gold && r.verdict !== "missed" && !r.rightRule ? ' <span class="pill warn">wrong rule</span>' : ""}${r.ws.map((w) => `<div class="note small">${esc(w.rule)}${w.msg ? ": " + esc(w.msg) : ""}</div>`).join("")}</td></tr>`).join("")}</table><div class="note small" style="margin-top:6px">Track: the eight stages from needs analysis to contract management. Red ring: where the breach should be caught. Dots: warnings (green in time, brown late, blue wrong rule, grey false).</div>`;
    const p = CASES[+$("hyr-case").value] || CASES[0];
    const est = p.base + p.options.reduce((a, o) => a + o.value, 0);
    const line = (k, v) => `<tr><td class="note small" style="width:40%">${k}</td><td class="small">${v}</td></tr>`;
    $("hyr-detail").innerHTML = `<table>
      ${line("Needs analysis", `${esc(p.title)} for ${esc(p.buyer)}, ${p.years} year${p.years > 1 ? "s" : ""}${p.framework ? `, framework agreement of ${p.framework.years} years${p.framework.reason ? ` (reason: ${esc(p.framework.reason)})` : ""}` : ""}`)}
      ${line("Competition strategy", `Base ${nok(p.base)}${p.options.map((o) => ` + ${esc(o.label)} ${nok(o.value)}`).join("")}<br><b>Full estimate ${nok(est)}</b> · planned: ${{ below: "below national threshold, no notice", national: "national rules (Doffin)", eea: "EEA rules (Doffin and TED)" }[p.planned]}`)}
      ${line("Tender documents", `Award criteria: ${p.weights.map((w) => `${esc(w[0])} ${w[1]}%`).join(", ")}${p.quals.map((q) => `<br>Minimum yearly turnover ${nok(q.min)}`).join("")}<br>Documents finished ${p.docs}`)}
      ${line("Publication", p.notice ? `Notice ${p.notice}, tender deadline ${p.deadline} (${days(p.notice, p.deadline)} days)` : `No notice (direct request), deadline ${p.deadline}`)}
      ${line("Questions and changes", p.changes.length ? p.changes.map((c) => `${c.date}: ${esc(c.what)} (${c.significant ? "significant" : "clarification"})`).join("<br>") : "none")}
      ${line("Hand mark", p.gold ? `<span class="mono">${esc(p.gold)}</span>: ${esc(RULES[p.gold].text)}` : "compliant")}
    </table>${p.why ? `<div class="note small" style="margin-top:6px">${esc(p.why)}</div>` : ""}`;
  }
  function drawTabs() {
    $("hyr-tabs").innerHTML = Object.keys(VERSIONS).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("hyr-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; drawTabs(); render(false); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("hyr-case").innerHTML = CASES.map((p, i) => `<option value="${i}">${esc(p.id + " " + p.title)}</option>`).join("");
    $("hyr-case").value = "7";
    $("hyr-rules").innerHTML = Object.entries(RULES).map(([k, r]) => `<div class="small" style="margin:4px 0"><span class="mono">${esc(k)}</span> <span class="note">(${STAGES[r.stage]})</span> ${esc(r.text)}</div>`).join("") + `<div class="note small">Thresholds used: national ${nok(RB.national)}, EEA ${nok(RB.eea)}. All values here are simplified placeholders.</div>`;
    $("hyr-case").onchange = () => render(true);
    $("hyr-score").onclick = () => render(true);
    drawTabs(); render(false);
  });
  void { CASES, VERSIONS, validate, runVersion, score, days };
})();
