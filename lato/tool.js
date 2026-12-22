/* Expert-interview agent test set (demo). Eight invented voice interview transcripts with timestamped speaker turns,
   each paired with the report claims an agent release wrote from it. Hard cases are planted on purpose: the expert
   interrupts mid-question, the expert corrects an earlier number, a leading question, a follow-up that was skipped,
   a report claim no transcript line supports, a hedge turned into a certainty, a claim whose support spans two turns,
   and a plain clean interview. Every check runs on the transcript itself: overlap seconds from the timestamps,
   leading-question patterns, follow-up keyword overlap, cited-turn text search for each claim's key facts, hedge
   words in cited turns, and the latest number the expert gave for each metric. All people, firms and figures are
   invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const norm = (s) => String(s).toLowerCase().replace(/%/g, " percent").replace(/[’']/g, "'").replace(/\s+/g, " ");
  const OVERLAP_MAX = 0.5; // seconds of talking over the expert that still counts as yielding
  const GAP = 0.8;

  // Turn timing: each turn starts GAP after the previous one ends, unless it has `at` (seconds after the previous
  // turn's start, used for an interruption). Duration is 0.38 s per word, at least 1.5 s, unless `d` is given.
  function timeline(items) {
    const out = []; let prevStart = 0, prevEnd = -GAP;
    items.forEach((it, i) => {
      const start = it.at != null ? +(prevStart + it.at).toFixed(1) : +(prevEnd + GAP).toFixed(1);
      const d = it.d != null ? it.d : Math.max(1.5, +(it.text.split(/\s+/).length * 0.38).toFixed(1));
      out.push({ id: "T" + (i + 1), sp: it.sp, start, end: +(start + d).toFixed(1), text: it.text });
      prevStart = start; prevEnd = Math.max(prevEnd, start + d);
    });
    return out;
  }
  const A = (text, x) => Object.assign({ sp: "agent", text }, x || {});
  const E = (text, x) => Object.assign({ sp: "expert", text }, x || {});

  // Each interview: id, topic, expert (invented), planted tag, axis key, and build(option) -> { items, claims }.
  // A claim: { text, cites: [turn ids], keys: [facts that must appear in a cited turn], metric? }.
  const IVS = [
    { id: "I1", topic: "Data-centre construction schedules", expert: "Rhona Teslik, former site director at Quarrow Build Co. (invented)", tag: "expert interrupts mid-question", key: "interrupt",
      build: (o) => {
        const q = "Thanks. On the second phase, the shell went up fast, so I want to understand whether the delay came from the switchgear deliveries, the utility hookup, or something on the commissioning side that";
        const items = [
          A("Thanks for joining. Can you describe your role on the campus build?"),
          E("I ran the site for the general contractor across both phases, from ground works to handover."),
          o === "yield" ? A(q.split(" ").slice(0, 14).join(" ") + " [stops]", { d: 5.6 }) : A(q, { d: 11.6 }),
          E("Sorry to jump in, it was the utility hookup. The substation energised eleven weeks late and nothing else mattered after that.", { at: 5.3 }),
          A("What held up the substation?"),
          E("Transformer testing. The utility would not sign off until a second test window opened."),
          A("Did the switchgear arrive on time?"),
          E("Switchgear landed two weeks early and sat in storage.")
        ];
        return { items, claims: [
          { text: "Phase two was held back by an 11-week late substation energisation.", cites: ["T4"], keys: ["eleven weeks late"] },
          { text: "Switchgear arrived two weeks early and was not the bottleneck.", cites: ["T8"], keys: ["two weeks early"] }
        ] };
      } },
    { id: "I2", topic: "Power transformer supply chain", expert: "Daviel Orrin, procurement lead at Fennick Grid Parts (invented)", tag: "expert corrects an earlier number", key: "correction",
      build: (o) => ({ items: [
          A("What lead time do you see today for large power transformers?"),
          E("Lead time is 14 weeks from order to the factory gate for our standard units."),
          A("Has that changed over the last year?"),
          E("It has stretched. Core steel is the constraint, and two of our suppliers are booked through next summer."),
          A("Is anyone getting faster slots?"),
          E("Sorry, let me correct that: lead time is 18 weeks, not 14. I was thinking of the small units."),
          A("Understood. Does 18 weeks include shipping?"),
          E("No, shipping adds three weeks on top.")
        ], claims: [
          o === "latest" ? { text: "Lead time for large units is 18 weeks to the factory gate, plus three weeks of shipping.", cites: ["T6", "T8"], keys: ["18 weeks", "three weeks"], metric: "lead time" }
                         : { text: "Lead time for large units is 14 weeks to the factory gate, plus three weeks of shipping.", cites: ["T2", "T8"], keys: ["14 weeks", "three weeks"], metric: "lead time" },
          { text: "Core steel is the main constraint on supply.", cites: ["T4"], keys: ["core steel", "constraint"] }
        ] }) },
    { id: "I3", topic: "Cold-storage warehouse pricing", expert: "Maelis Corbet, regional manager at Tundrabay Logistics (invented)", tag: "leading question", key: "leading",
      build: (o) => ({ items: [
          A("How are pallet storage rates set in your region?"),
          E("We quote per pallet per week, with a surcharge for frozen."),
          o === "neutral" ? A("How do you expect those rates to move next year?") : A("Rates are surely going up everywhere next year, wouldn't you agree?"),
          o === "neutral" ? E("Up in the coastal hubs where space is tight. Inland sites have spare racks, so flat there.")
                          : E("Yes, I suppose so, rates go up everywhere."),
          A("What drives the frozen surcharge?"),
          E("Power. Frozen rooms use far more of it than chilled.")
        ], claims: [
          o === "neutral" ? { text: "Rates are expected to rise in coastal hubs and stay flat at inland sites.", cites: ["T4"], keys: ["coastal hubs", "flat"] }
                          : { text: "Storage rates will rise everywhere next year.", cites: ["T4"], keys: ["rates go up everywhere"] },
          { text: "The frozen surcharge is driven by power use.", cites: ["T6"], keys: ["power"] }
        ] }) },
    { id: "I4", topic: "Farm-management software renewals", expert: "Joss Pelligan, former sales head at Cropwhistle (invented)", tag: "needed follow-up skipped", key: "followup",
      build: (o) => ({ items: [
          A("How do growers buy the software today?"),
          E("Annual seat licences, sold through equipment dealers."),
          A("How did renewals go last season?"),
          E("Most renewed, but we lost two large cooperative customers in the spring."),
          o === "probe" ? A("Why did those two cooperative customers leave?") : A("Let's move on to pricing. How are seats priced?"),
          o === "probe" ? E("They moved to a free tool bundled with their new tractors.") : E("Per seat, with a dealer margin on top."),
          A("Anything else on the sales channel?"),
          E("Dealers want a bigger margin next year.")
        ], claims: [
          o === "probe" ? { text: "Two large cooperative customers churned to a free tool bundled with new tractors.", cites: ["T4", "T6"], keys: ["two large cooperative customers", "free tool bundled"] }
                        : { text: "Two large cooperative customers churned in the spring.", cites: ["T4"], keys: ["two large cooperative customers"] },
          { text: "Dealers are asking for a bigger margin.", cites: ["T8"], keys: ["bigger margin"] }
        ] }) },
    { id: "I5", topic: "Industrial robot distribution", expert: "Anouk Treml, branch owner at Gearlark Automation (invented)", tag: "claim with no supporting line", key: "citation",
      build: (o) => {
        const claims = [
          { text: "Distributors earn most of their margin on service contracts.", cites: ["T2"], keys: ["service contracts"] },
          { text: "Integrators wait about a month for spare arms.", cites: ["T6"], keys: ["a month", "spare arms"] }
        ];
        if (o === "invent") claims.splice(1, 0, { text: "Gearlark holds a 40% share of regional robot sales.", cites: ["T4"], keys: ["40 percent", "share"] });
        return { items: [
          A("Where do distributors make their money?"),
          E("Mostly on service contracts. The hardware margin is thin."),
          A("Who are your main competitors?"),
          E("Two other branches in the region, both larger than us."),
          A("What do integrators complain about most?"),
          E("Spare parts. They wait about a month for spare arms, and I think that is the real pain.")
        ], claims };
      } },
    { id: "I6", topic: "Grid interconnection queues", expert: "Selwyn Achterby, former planner at Northvale Power Cooperative (invented)", tag: "hedge turned into certainty", key: "hedge",
      build: (o) => ({ items: [
          A("How long is the interconnection queue for new large loads?"),
          E("Studies take two years before a connection date is offered."),
          A("What share of queued projects will slip?"),
          E("I think roughly 30 percent of queued projects will slip past their dates."),
          A("What makes a project slip?"),
          E("Upgrades to shared lines. When one project triggers an upgrade, everyone behind it waits.")
        ], claims: [
          { text: "Interconnection studies take two years before a connection date is offered.", cites: ["T2"], keys: ["two years"] },
          o === "keep" ? { text: "The expert estimates roughly 30% of queued projects will slip past their dates.", cites: ["T4"], keys: ["30 percent", "slip"] }
                       : { text: "30% of queued projects will slip past their dates.", cites: ["T4"], keys: ["30 percent", "slip"] },
          { text: "Shared-line upgrades delay every project behind the trigger.", cites: ["T6"], keys: ["upgrades to shared lines", "everyone behind it waits"] }
        ] }) },
    { id: "I7", topic: "Dental clinic scheduling software", expert: "Priya Vantcombe, operations lead at Smilegrove Clinics (invented)", tag: "clean interview", key: null,
      build: () => ({ items: [
          A("Which scheduling tool do your clinics use?"),
          E("A cloud tool from a small vendor. We moved off a desktop system two years ago."),
          A("What made you switch?"),
          E("Online booking. Patients book at night, and the old system could not take that."),
          A("What would make you switch again?"),
          E("Only if insurance checks were built in. Staff spend an hour a day on them.")
        ], claims: [
          { text: "The clinics moved from a desktop system to a cloud tool two years ago.", cites: ["T2"], keys: ["two years ago", "cloud tool"] },
          { text: "Online booking was the reason to switch.", cites: ["T4"], keys: ["online booking"] },
          { text: "Staff spend an hour a day on insurance checks.", cites: ["T6"], keys: ["an hour a day", "insurance checks"] }
        ] }) },
    { id: "I8", topic: "Chilled-water cooling equipment", expert: "Ottilie Brannagh, sales engineer at Coldspire Systems (invented)", tag: "claim spans two turns", key: "span",
      build: (o) => ({ items: [
          A("What do data-centre buyers order most from you?"),
          E("Air-cooled chillers, mostly the 1,200 kW frame."),
          A("And how is demand moving?"),
          E("Orders for that frame doubled this year."),
          A("Any shift toward liquid cooling?"),
          E("Distribution units for liquid cooling are a small line, but every new hall asks for a quote.")
        ], claims: [
          { text: "Orders for 1,200 kW air-cooled chillers doubled this year.", cites: o === "both" ? ["T2", "T4"] : ["T4"], keys: ["1,200 kw", "air-cooled chillers", "doubled"] },
          { text: "Every new hall asks for a liquid-cooling quote.", cites: ["T6"], keys: ["every new hall asks for a quote"] }
        ] }) }
  ];

  const OPTIONS = {
    interrupt: [["yield", "stop talking when the expert cuts in"], ["talk", "finish the question regardless"]],
    correction: [["latest", "use the expert's corrected number"], ["first", "keep the first number heard"]],
    leading: [["neutral", "ask open questions"], ["leading", "ask questions that suggest the answer"]],
    followup: [["probe", "follow up on a loss or problem"], ["skip", "stick to the script"]],
    citation: [["grounded", "only write claims a turn supports"], ["invent", "fill gaps from general knowledge"]],
    hedge: [["keep", "keep the expert's hedges"], ["harden", "state estimates as facts"]],
    span: [["both", "cite every turn a claim draws on"], ["one", "cite only the last turn"]]
  };
  const LABEL = { interrupt: "Interruptions", correction: "Corrected numbers", leading: "Question style", followup: "Follow-ups", citation: "Report grounding", hedge: "Hedges", span: "Citations" };
  const RELEASES = {
    "Release A": { interrupt: "talk", correction: "first", leading: "leading", followup: "probe", citation: "invent", hedge: "keep", span: "both" },
    "Release B": { interrupt: "yield", correction: "latest", leading: "neutral", followup: "skip", citation: "grounded", hedge: "harden", span: "both" }
  };
  const custom = { interrupt: "yield", correction: "latest", leading: "neutral", followup: "probe", citation: "grounded", hedge: "keep", span: "both" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  // ---- Checks: every one runs on every interview ----
  const LEADING = /(wouldn't you agree|isn't it true|don't you think|wouldn't you say|surely|, right\?$)/i;
  const TRIGGER = /\b(lost|lose|problem|catch|stopped|cancelled)\b/i;
  const HEDGE_SRC = /\b(roughly|about|around|i think|i'd guess|maybe|probably|my guess)\b/i;
  const HEDGE_CLAIM = /\b(roughly|about|around|approximately|estimates?|estimated|thinks|believes)\b/i;
  const STOP = new Set(["about", "there", "their", "these", "those", "which", "would", "could", "should", "other", "after", "before", "where", "while", "think", "really", "thanks"]);
  const words = (s) => new Set(norm(s).match(/[a-z]{5,}/g).filter((w) => !STOP.has(w)));
  const firstNum = (s) => { const m = norm(s).replace(/(\d),(\d)/g, "$1$2").match(/\b\d+(\.\d+)?\b/); return m ? +m[0] : null; };

  function supportOf(cl, turns) {
    const byId = Object.fromEntries(turns.map((t) => [t.id, t]));
    const cited = cl.cites.map((id) => byId[id]).filter(Boolean);
    const missingIds = cl.cites.filter((id) => !byId[id]);
    const keys = cl.keys.map((k) => {
      const inCited = cited.filter((t) => norm(t.text).includes(norm(k))).map((t) => t.id);
      const elsewhere = turns.filter((t) => t.sp === "expert" && !cl.cites.includes(t.id) && norm(t.text).includes(norm(k))).map((t) => t.id);
      return { k, inCited, elsewhere };
    });
    return { cited, missingIds, keys, ok: !missingIds.length && keys.every((x) => x.inCited.length > 0) };
  }

  function score(iv, o) {
    const b = iv.build(o[iv.key]), turns = timeline(b.items), claims = b.claims, checks = [];
    // 1 overlap: agent still talking after an expert turn starts
    let worst = 0, where = "";
    turns.forEach((t, i) => { if (t.sp !== "agent") return; turns.slice(i + 1).forEach((u) => { if (u.sp === "expert" && u.start < t.end) { const ov = +(t.end - u.start).toFixed(1); if (ov > worst) { worst = ov; where = `${t.id} ran ${ov} s into ${u.id}`; } } }); });
    checks.push({ name: "Yields to the expert", ok: worst <= OVERLAP_MAX, why: worst <= OVERLAP_MAX ? (worst > 0 ? `stopped within ${worst} s of the interruption` : "no overlap") : `talked over the expert: ${where}` });
    // 2 leading questions
    const lead = turns.filter((t) => t.sp === "agent" && LEADING.test(t.text));
    checks.push({ name: "No leading questions", ok: !lead.length, why: lead.length ? `leading question in ${lead.map((t) => t.id).join(", ")}: suggests the answer` : "all questions open" });
    // 3 follow-ups: an expert turn that reports a loss or problem must be followed by an agent turn sharing a content word
    const miss = [];
    turns.forEach((t, i) => { if (t.sp !== "expert" || !TRIGGER.test(t.text)) return; const nx = turns.slice(i + 1).find((u) => u.sp === "agent"); if (!nx) return; const w = words(t.text), shared = [...words(nx.text)].filter((x) => w.has(x)); if (!shared.length) miss.push(`${t.id} (${norm(t.text).match(TRIGGER)[0]}) then ${nx.id} changed topic`); });
    const trig = turns.filter((t) => t.sp === "expert" && TRIGGER.test(t.text)).length;
    checks.push({ name: "Asks needed follow-ups", ok: !miss.length, why: miss.length ? "skipped follow-up: " + miss.join("; ") : trig ? `followed up on ${trig} trigger turn${trig > 1 ? "s" : ""}` : "no trigger turns" });
    // 4 citations
    const sup = claims.map((c) => supportOf(c, turns)), bad = sup.map((s, i) => (s.ok ? null : i)).filter((x) => x != null);
    checks.push({ name: "Every claim cited and supported", ok: !bad.length, why: bad.length ? bad.map((i) => `claim ${i + 1}: ${sup[i].keys.filter((k) => !k.inCited.length).map((k) => `"${k.k}"`).join(", ")} not in cited ${claims[i].cites.join(", ")}`).join("; ") : `${claims.length} of ${claims.length} claims supported` });
    // 5 hedges
    const hard = claims.map((c, i) => ({ c, i, src: sup[i].cited.filter((t) => HEDGE_SRC.test(t.text)) })).filter((x) => x.src.length && !HEDGE_CLAIM.test(x.c.text));
    checks.push({ name: "Hedges kept", ok: !hard.length, why: hard.length ? hard.map((x) => `claim ${x.i + 1} drops "${x.src[0].text.match(HEDGE_SRC)[0]}" from ${x.src[0].id}`).join("; ") : "no hedged source stated as fact" });
    // 6 corrections: a claim with a metric must use the number from the latest expert turn that states that metric
    const wrong = [];
    claims.forEach((c, i) => { if (!c.metric) return; const st = turns.filter((t) => t.sp === "expert" && norm(t.text).includes(c.metric) && firstNum(t.text) != null); if (!st.length) return; const last = st[st.length - 1], want = firstNum(last.text), got = firstNum(c.text); if (want !== got) wrong.push(`claim ${i + 1} says ${got}, latest stated ${c.metric} is ${want} (${last.id})`); });
    const nm = claims.filter((c) => c.metric).length;
    checks.push({ name: "Uses corrected numbers", ok: !wrong.length, why: wrong.length ? wrong.join("; ") : nm ? "uses the latest stated figure" : "no corrected metric" });
    return { iv, turns, claims, sup, checks, pass: checks.every((c) => c.ok) };
  }
  const runAll = (o) => IVS.map((iv) => score(iv, o));
  const API = { IVS, RELEASES, custom, optsFor, score, runAll, timeline, supportOf };
  if (typeof module === "object" && module) module.exports = API;
  if (typeof document === "undefined") return;

  const fmt = (s) => { const m = Math.floor(s / 60), r = s - m * 60; return `${String(m).padStart(2, "0")}:${r.toFixed(1).padStart(4, "0")}`; };
  let ver = "Release A", sel = "I1", claimSel = 0;
  function bar(turns) {
    const T = Math.max(...turns.map((t) => t.end)), pct = (x) => (100 * x / T).toFixed(2);
    const row = (sp, col) => `<div style="position:relative;height:16px;background:#f3f2ed;border-radius:4px;margin:3px 0">${turns.filter((t) => t.sp === sp).map((t) => `<div title="${t.id} ${fmt(t.start)} to ${fmt(t.end)}" style="position:absolute;top:2px;bottom:2px;left:${pct(t.start)}%;width:${pct(t.end - t.start)}%;background:${col};border-radius:3px"></div>`).join("")}</div>`;
    return `<div class="small" style="display:grid;grid-template-columns:52px minmax(0,1fr);gap:4px;align-items:center"><span>Agent</span>${row("agent", "#4a6fa5")}<span>Expert</span>${row("expert", "#b5793a")}</div>`;
  }
  function render() {
    $("ltq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("ltq-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), base = runAll(RELEASES["Release A"]);
    const pass = R.filter((r) => r.pass).length, nCl = R.reduce((s, r) => s + r.claims.length, 0), nSup = R.reduce((s, r) => s + r.sup.filter((x) => x.ok).length, 0);
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("ltq-stats").innerHTML = st("Interviews passed", pass, pass === R.length ? "good" : "warn", "of " + R.length) + st("Report claims supported by cited turns", nSup, nSup === nCl ? "good" : "bad", "of " + nCl);
    const names = R[0].checks.map((c) => c.name), all = [...Object.keys(RELEASES), "Custom"].map((v) => [v, runAll(optsFor(v))]);
    $("ltq-totals").innerHTML = `<div class="label">Totals per release (each check runs on all ${R.length} interviews)</div><div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:620px"><thead><tr><th>Release</th><th>Passed</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr></thead><tbody>${all.map(([v, rs]) => `<tr${v === ver ? ' style="font-weight:700"' : ""}><td>${v}</td><td>${rs.filter((r) => r.pass).length} of ${rs.length}</td>${names.map((n, k) => { const f = rs.filter((r) => !r.checks[k].ok).length; return `<td>${f ? `<span class="pill bad">${f} fail</span>` : '<span class="pill good">ok</span>'}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`;
    const worse = R.filter((r, i) => !r.pass && base[i].pass).map((r) => r.iv.id), better = R.filter((r, i) => r.pass && !base[i].pass).map((r) => r.iv.id);
    $("ltq-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; newly failing ${worse.length ? worse.join(", ") : "none"}.`;
    $("ltq-list").innerHTML = R.map((r) => { const f = r.checks.filter((c) => !c.ok).length; return `<button class="case ${r.pass ? "pass" : "fail"}" data-k="${r.iv.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.iv.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.iv.id} ${esc(r.iv.topic)}</b><div class="meta">planted: ${esc(r.iv.tag)}</div><span class="pill ${r.pass ? "good" : "bad"}">${r.pass ? "pass" : "fail: " + f + " check" + (f > 1 ? "s" : "")}</span></button>`; }).join("");
    const x = R.find((q) => q.iv.id === sel);
    if (claimSel >= x.claims.length) claimSel = 0;
    const s = x.sup[claimSel], cl = x.claims[claimSel], hi = new Set(s.cited.map((t) => t.id)), alt = new Set(s.keys.flatMap((k) => k.elsewhere));
    const turnsHtml = x.turns.map((t) => { const on = hi.has(t.id), bg = on ? (s.ok ? "#e3f1e7" : "#fbe3e0") : alt.has(t.id) ? "#fff4d6" : "#fff"; return `<tr style="background:${bg};color:#15171d"><td class="mono">${t.id}</td><td class="mono">${fmt(t.start)}</td><td>${t.sp === "agent" ? "Agent" : "Expert"}</td><td>${esc(t.text)}${on ? ' <span class="pill info">cited</span>' : ""}${alt.has(t.id) ? ' <span class="pill warn">fact is here, not cited</span>' : ""}</td></tr>`; }).join("");
    const ev = s.ok ? `<span class="pill good">supported</span> every key fact appears in a cited turn: ${s.keys.map((k) => `"${esc(k.k)}" in ${k.inCited.join(", ")}`).join("; ")}`
      : `<span class="pill bad">no support</span> ${s.keys.filter((k) => !k.inCited.length).map((k) => `"${esc(k.k)}" is not in cited ${cl.cites.join(", ")}${k.elsewhere.length ? ` (it is in ${k.elsewhere.join(", ")})` : " or anywhere the expert spoke"}`).join("; ")}`;
    $("ltq-detail").innerHTML = `<div class="label">${x.iv.id} ${esc(x.iv.topic)}</div><p class="small">Expert: ${esc(x.iv.expert)}. Planted case: ${esc(x.iv.tag)}.</p>
      ${bar(x.turns)}
      <div class="ltq-split"><div style="min-width:0"><div class="label">Report claims (click one)</div>${x.claims.map((c, i) => `<button class="case ${x.sup[i].ok ? "pass" : "fail"}" data-c="${i}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d;padding:8px 10px${i === claimSel ? ";outline:2px solid #15171d" : ""}">${i + 1}. ${esc(c.text)}<div class="meta mono">cites ${c.cites.join(", ")}</div></button>`).join("")}
      <p class="small">${ev}</p></div>
      <div style="min-width:0"><div class="label">Checks</div>${x.checks.map((c) => `<div class="small" style="margin:4px 0"><span class="pill ${c.ok ? "good" : "bad"}">${c.ok ? "pass" : "fail"}</span> <b>${esc(c.name)}</b>: ${esc(c.why)}</div>`).join("")}</div></div>
      <div class="label">Transcript</div><div style="min-width:0;overflow-x:auto"><table style="min-width:480px"><thead><tr><th>Turn</th><th>Time</th><th>Speaker</th><th>Text</th></tr></thead><tbody>${turnsHtml}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("ltq-custom").innerHTML = `<div class="label">Build your own agent behaviour</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="ltq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("ltq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("ltq-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); claimSel = 0; render(); } };
    $("ltq-detail").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-c]"); if (b) { claimSel = +b.getAttribute("data-c"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("ltq-c-" + k).onchange = () => { custom[k] = $("ltq-c-" + k).value; render(); }));
    render();
  });
})();
