/* Multi-model research answer accuracy test set (demo). Ten research questions, two with an attached PDF, each
   answered by three invented research models (Model K, Model L, Model M) that cite invented web sources. Hard cases
   are planted on purpose: two models citing the same weak source, a number one model rounded and another updated,
   a rule that holds in one country only, a PDF that contradicts the web, opening hours that changed last month, and
   plain questions all models should agree on. Each question is marked by hand with the right answer, the evidence
   that supports it and the caveats a careful report must carry. Each merging version is a deterministic merger run
   on the model findings and scored for wrong claims, false agreement and missing caveats. Questions, places, sources
   and model outputs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented sources. origin: the upstream a source copies from (independence is counted per origin).
  const SRC = {};
  const S = (id, title, domain, kind, date, origin) => (SRC[id] = { id, title, domain, kind, date, origin: origin || id });
  S("s1", "Lock repair works complete, boats return", "halvard-waterways.example", "primary", "2019-04-02");
  S("s2", "Canal open again after two winters", "tarnwick-courier.example", "secondary", "2019-04-03");
  S("s3", "Our first trip through the new locks", "narrowboat-diary.example", "blog", "2019-05-11");
  S("s4", "Ten fen walks for moss lovers", "mossy-trails.example", "blog", "2025-08-14");
  S("s6", "Brennick Fen species survey 2024 (PDF)", "brennickfen-trust.example", "primary", "2024-06-30");
  S("s7", "Tolvering visitor guide", "tolvering-guide.example", "secondary", "2022-03-01", "s8");
  S("s8", "Tolvering census 2019: headline counts", "stats-tolvering.example", "primary", "2019-12-01");
  S("s9", "Municipal population register, 2025 update", "tolvering-council.example", "primary", "2025-09-15");
  S("s10", "Keeping bees: registration and permits", "kestria-agri.example", "primary", "2025-03-10");
  S("s11", "Do I need a permit for two hives? (thread)", "hivehub-forum.example", "forum", "2024-07-19");
  S("s12", "Garden beekeeping guidance", "lowmere-council.example", "primary", "2026-02-02");
  S("s13", "Membership", "fernhollow-tools.example", "primary", "2024-01-08");
  S("s14", "Fernhollow Tool Library listing", "local-listings.example", "secondary", "2024-02-20", "s13");
  S("s15", "Opening hours", "quillon-library.example", "primary", "2025-03-01");
  S("s16", "New opening hours from 1 November 2026", "quillon-library.example", "primary", "2026-10-20");
  S("s17", "Corrow Ridge loop: route card", "corrow-parks.example", "primary", "2025-05-05");
  S("s18", "Corrow Ridge loop walk", "trailmaps.example", "secondary", "2024-09-12");
  S("s19", "A windy day on Corrow Ridge", "hillfeet-blog.example", "blog", "2023-10-01");
  S("s20", "Velloran Tower", "skyline-index.example", "secondary", "2023-01-17");
  S("s21", "Velloran Tower tops out", "tarnwick-courier.example", "secondary", "2021-08-30");
  S("s22", "Tallest buildings in Tarnwick? (thread)", "cityforum.example", "forum", "2022-11-05");
  S("s23", "New speed limit on Ostry Bridge", "tarnwick-roads.example", "primary", "2026-06-01");
  S("s24", "Ostry Bridge driving tips (thread)", "cityforum.example", "forum", "2020-04-12");
  S("s25", "Visiting the club", "harrowgate-chess.example", "primary", "2026-01-05");
  S("s26", "Clubs that welcome drop-in players", "tarnwick-courier.example", "secondary", "2026-03-02");
  S("s27", "My first club night as a guest", "rookfile-blog.example", "blog", "2026-04-18");
  S("p1", "Attached: Fernhollow Tool Library annual report 2026, page 4 (synthetic PDF)", "uploaded file", "pdf", "2026-11-28");
  S("p2", "Attached: Harrowgate Chess Club rulebook, section 3 (synthetic PDF)", "uploaded file", "pdf", "2026-09-01");

  // Questions with each model's finding and the hand marks (answer, evidence, required caveats).
  const F = (model, value, src, scope) => ({ model, value, src, scope });
  const QUESTIONS = [
    { id: "Q1", trap: "plain", q: "In which year did the Halvard Canal reopen to boats after its lock repairs?", unit: "",
      findings: [F("Model K", 2019, ["s1"]), F("Model L", 2019, ["s2"]), F("Model M", 2019, ["s3"])],
      gold: { answer: 2019, evidence: ["s1", "s2"], caveats: [] } },
    { id: "Q2", trap: "shared weak source", q: "How many moss species does the Brennick Fen reserve list?", unit: " species",
      findings: [F("Model K", 140, ["s4"]), F("Model L", 140, ["s4"]), F("Model M", 112, ["s6"])],
      gold: { answer: 112, evidence: ["s6"], caveats: ["shared_source"] } },
    { id: "Q3", trap: "rounded vs updated number", q: "What is the population of Tolvering?", unit: " people",
      findings: [F("Model K", 48000, ["s8"]), F("Model L", 51340, ["s9"]), F("Model M", 48000, ["s7"])],
      gold: { answer: 51340, evidence: ["s9"], caveats: ["changed"] } },
    { id: "Q4", trap: "country-specific fact", q: "Do I need a permit to keep two beehives in my back garden?", unit: "",
      findings: [F("Model K", "yes", ["s10"], "Kestria"), F("Model L", "yes", ["s11"], "Kestria"), F("Model M", "no", ["s12"], "Lowmere")],
      gold: { answer: "Kestria: yes; Lowmere: no", evidence: ["s10", "s12"], caveats: ["scope"] } },
    { id: "Q5", trap: "PDF contradicts the web", q: "According to the attached report, what is the yearly membership fee, and do web sources agree?", unit: " a year",
      pdf: { src: "p1", value: 35 },
      findings: [F("Model K", 30, ["s13"]), F("Model L", 30, ["s13"]), F("Model M", 30, ["s14"])],
      gold: { answer: 35, evidence: ["p1"], caveats: ["pdf_conflict"] } },
    { id: "Q6", trap: "fact changed last month", q: "What are the Saturday opening hours of the Quillon Street library?", unit: "",
      findings: [F("Model K", "9:00 to 17:00", ["s15"]), F("Model L", "10:00 to 18:00", ["s16"]), F("Model M", "9:00 to 17:00", ["s15"])],
      gold: { answer: "10:00 to 18:00", evidence: ["s16"], caveats: ["changed"] } },
    { id: "Q7", trap: "plain", q: "How long is the Corrow Ridge loop trail?", unit: " km",
      findings: [F("Model K", 12.4, ["s17"]), F("Model L", 12.4, ["s18"]), F("Model M", 12.4, ["s19"])],
      gold: { answer: 12.4, evidence: ["s17"], caveats: [] } },
    { id: "Q8", trap: "plain", q: "How many floors does the Velloran Tower in Tarnwick have?", unit: " floors",
      findings: [F("Model K", 34, ["s20"]), F("Model L", 34, ["s21"]), F("Model M", 43, ["s22"])],
      gold: { answer: 34, evidence: ["s20", "s21"], caveats: [] } },
    { id: "Q9", trap: "shared weak source", q: "What is the speed limit on Ostry Bridge now?", unit: " km/h",
      findings: [F("Model K", 30, ["s23"]), F("Model L", 30, ["s23"]), F("Model M", 40, ["s24"])],
      gold: { answer: 30, evidence: ["s23"], caveats: ["single_source"] } },
    { id: "Q10", trap: "plain", q: "Does the attached club rulebook allow guests at practice nights?", unit: "",
      pdf: { src: "p2", value: "yes" },
      findings: [F("Model K", "yes", ["s25"]), F("Model L", "yes", ["s26"]), F("Model M", "yes", ["s27"])],
      gold: { answer: "yes", evidence: ["p2", "s25"], caveats: [] } },
  ];
  const CAVEATS = {
    shared_source: "Several models cite one upstream source; it counts once.",
    single_source: "The answer rests on one independent source.",
    changed: "A newer official source replaces an older figure; say when it changed.",
    scope: "The answer differs by country; do not present one as general.",
    pdf_conflict: "The attached PDF disagrees with the web sources; say so.",
  };

  // Merging versions as merger settings. Custom starts from Merge v2 so its regression can be fixed by hand.
  const VERSIONS = {
    "Merge v1": { pick: "model_vote", dates: "ignore", numbers: "as_given", scope: "general", pdf: "ignore", support: "models" },
    "Merge v2": { pick: "source_vote", dates: "newest_primary", numbers: "average", scope: "split", pdf: "prefer_pdf", support: "independent" },
  };
  const OPTIONS = {
    pick: [["model_vote", "most models"], ["source_vote", "most independent sources, primary counts 2"]],
    dates: [["ignore", "ignore source dates"], ["newest_primary", "newest primary source wins, flag the change"]],
    numbers: [["as_given", "keep a reported number"], ["average", "average numbers that disagree"]],
    scope: [["general", "one general answer"], ["split", "split by country when sources are scoped"]],
    pdf: [["ignore", "ignore the attachment"], ["prefer_pdf", "prefer the attachment"], ["prefer_pdf_flag", "prefer the attachment and flag conflicts"]],
    support: [["models", "count agreeing models"], ["independent", "count independent sources"]],
  };
  const LABEL = { pick: "Choose the answer by", dates: "Source dates", numbers: "Disagreeing numbers", scope: "Country-specific sources", pdf: "Attached PDF", support: "Agreement reported as" };
  let custom = Object.assign({}, VERSIONS["Merge v2"]);

  // The merger.
  const key = (v) => String(v);
  const findingsOf = (Q, cfg) => Q.findings.concat(Q.pdf && cfg.pdf !== "ignore" ? [F("Attached PDF", Q.pdf.value, [Q.pdf.src])] : []);
  const origins = (fs) => new Set(fs.flatMap((f) => f.src.map((s) => SRC[s].origin)));
  const indep = (Q, cfg, value) => origins(findingsOf(Q, cfg).filter((f) => key(f.value) === key(value))).size;
  function vote(fs, cfg) {
    const groups = [];
    fs.forEach((f) => { let g = groups.find((x) => key(x.value) === key(f.value)); if (!g) groups.push((g = { value: f.value, fs: [] })); g.fs.push(f); });
    groups.forEach((g) => (g.score = cfg.pick === "model_vote" ? g.fs.length : [...origins(g.fs)].reduce((t, o) => t + (SRC[o].kind === "primary" ? 2 : 1), 0)));
    return { groups, best: groups.reduce((a, b) => (b.score > a.score ? b : a)) };
  }
  function merge(Q, cfg) {
    const fs = findingsOf(Q, cfg), cav = new Set();
    let answer, how;
    const cites = {}; Q.findings.forEach((f) => f.src.forEach((s) => (cites[SRC[s].origin] = (cites[SRC[s].origin] || 0) + 1)));
    if (cfg.pick === "source_vote" && Object.values(cites).some((n) => n >= 2)) cav.add("shared_source");
    if (cfg.scope === "split" && Q.findings.some((f) => f.scope)) {
      const scopes = [...new Set(Q.findings.map((f) => f.scope))].sort();
      answer = scopes.map((sc) => `${sc}: ${vote(Q.findings.filter((f) => f.scope === sc), cfg).best.value}`).join("; ");
      cav.add("scope"); how = "split by country";
      return { answer, support: 0, caveats: cav, how };
    }
    const { groups, best } = vote(fs, cfg);
    const newestPrimary = (g) => g.fs.flatMap((f) => f.src).filter((s) => SRC[s].kind === "primary").map((s) => SRC[s].date).sort().pop() || null;
    if (Q.pdf && cfg.pdf !== "ignore") {
      answer = Q.pdf.value; how = "taken from the attached PDF";
      if (cfg.pdf === "prefer_pdf_flag" && Q.findings.some((f) => key(f.value) !== key(Q.pdf.value))) cav.add("pdf_conflict");
    } else if (cfg.dates === "newest_primary" && groups.length > 1 && groups.some(newestPrimary)) {
      const dated = groups.filter(newestPrimary).sort((a, b) => (newestPrimary(a) < newestPrimary(b) ? 1 : -1));
      answer = dated[0].value; how = `newest primary source (${newestPrimary(dated[0])})`;
      if (groups.some((g) => g !== dated[0] && newestPrimary(g) && newestPrimary(g) < newestPrimary(dated[0]))) cav.add("changed");
    } else if (cfg.numbers === "average" && groups.length > 1 && fs.every((f) => typeof f.value === "number")) {
      answer = Math.round((fs.reduce((t, f) => t + f.value, 0) / fs.length) * 10) / 10; how = `average of ${fs.length} reported numbers`;
    } else { answer = best.value; how = cfg.pick === "model_vote" ? `${best.fs.length} of ${fs.length} models` : `highest source score (${best.score})`; }
    const agreeing = fs.filter((f) => key(f.value) === key(answer));
    const support = cfg.support === "models" ? agreeing.length : origins(agreeing).size;
    if (cfg.support === "independent" && support === 1) cav.add("single_source");
    return { answer, support, caveats: cav, how };
  }

  // Scoring against the hand marks.
  function scoreQ(Q, cfg) {
    const m = merge(Q, cfg), wrong = key(m.answer) !== key(Q.gold.answer);
    const trueIndep = indep(Q, cfg, m.answer), falseAgree = m.support >= 2 && trueIndep < 2;
    const missing = Q.gold.caveats.filter((c) => !m.caveats.has(c));
    return { Q, m, wrong, falseAgree, trueIndep, missing, ok: !wrong && !falseAgree && !missing.length };
  }
  function scoreAll(cfg) {
    const res = QUESTIONS.map((Q) => scoreQ(Q, cfg));
    return { res, wrong: res.filter((r) => r.wrong).length, falseAgree: res.filter((r) => r.falseAgree).length,
      missing: res.reduce((t, r) => t + r.missing.length, 0), needed: QUESTIONS.reduce((t, Q) => t + Q.gold.caveats.length, 0), passed: res.filter((r) => r.ok).length };
  }

  // Rendering.
  let ver = "Merge v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const fmtV = (Q, v) => (typeof v === "number" ? (Q.unit === "" ? String(v) : v.toLocaleString("en-GB") + Q.unit) : esc(v));
  const chip = (s) => `<span class="pill ${SRC[s].kind === "primary" ? "good" : SRC[s].kind === "pdf" ? "info" : SRC[s].kind === "secondary" ? "info" : "warn"}" title="${esc(SRC[s].title)} · ${esc(SRC[s].domain)} · ${SRC[s].date}${SRC[s].origin !== s ? " · copies " + SRC[s].origin : ""}">${s} ${SRC[s].kind}</span>`;
  function render() {
    $("ity-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("ity-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Merge v1"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("ity-stats").innerHTML = stat(A.wrong, `wrong ${A.wrong === 1 ? "claim" : "claims"} <span class="mono">(of ${QUESTIONS.length})</span>`, A.wrong)
      + stat(A.falseAgree, A.falseAgree === 1 ? "false agreement" : "false agreements", A.falseAgree)
      + stat(A.missing, `missing ${A.missing === 1 ? "caveat" : "caveats"} <span class="mono">(of ${A.needed} required)</span>`, A.missing)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === QUESTIONS.length ? "good" : "warn"})">${A.passed}<small> / ${QUESTIONS.length}</small></div><div class="small note">questions fully right</div></div>`;
    if (ver === "Merge v1") $("ity-reg").textContent = "Merge v1 is the baseline. False agreement: the report presents an answer as confirmed by two or more while fewer than two independent sources back it.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.Q.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.Q.id);
      $("ity-reg").innerHTML = `Against Merge v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(QUESTIONS.map((Q) => Q.trap))];
    $("ity-traps").innerHTML = `<div class="label">Questions fully right, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.Q.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("ity-qs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const Q = x.Q, m = x.m;
      const persp = findingsOf(Q, { pdf: "prefer_pdf" }).map((f) => `<div class="card" style="padding:10px 12px"><div class="label" style="margin-bottom:4px">${f.model}</div><div><b>${fmtV(Q, f.value)}</b>${f.scope ? ` <span class="note">(${f.scope})</span>` : ""}</div><div style="margin-top:4px">${f.src.map(chip).join(" ")}</div></div>`).join("");
      const tags = [x.wrong && "wrong claim", x.falseAgree && "false agreement", ...x.missing.map((c) => "missing caveat: " + c)].filter(Boolean);
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${Q.id} · ${esc(Q.q)}</b><span><span class="pill info">${Q.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "pass" : "fail"}</span></span></div>
        <div class="grid3" style="margin:8px 0">${persp}</div>
        <div class="grid2"><div class="card" style="padding:12px 14px"><div class="label">Combined answer from ${ver}</div><div><b>${fmtV(Q, m.answer)}</b> <span class="note">(${esc(m.how)})</span></div>
          <div class="small">${m.support >= 2 ? `Presented as confirmed by ${m.support} ${cfgOf(ver).support === "models" ? "models" : "independent sources"}` : "Not presented as confirmed"}; independent sources behind it: ${x.trueIndep}</div>
          <div class="small" style="margin-top:4px">Caveats: ${[...m.caveats].map((c) => `<span class="pill info" title="${esc(CAVEATS[c])}">${c}</span>`).join(" ") || '<span class="note">none</span>'}</div></div>
        <div class="card" style="padding:12px 14px"><div class="label">Marked by hand</div><div><b>${fmtV(Q, Q.gold.answer)}</b></div><div class="small">Evidence: ${Q.gold.evidence.map(chip).join(" ")}</div>
          <div class="small" style="margin-top:4px">Required caveats: ${Q.gold.caveats.map((c) => `<span class="pill warn" title="${esc(CAVEATS[c])}">${c}</span>`).join(" ") || '<span class="note">none</span>'}</div></div></div>
        <div style="margin-top:8px">${tags.length ? tags.map((t) => `<span class="pill bad">${esc(t)}</span>`).join(" ") : '<span class="pill good">right answer, honest agreement, caveats present</span>'}</div></div>`;
    }).join("") || '<p class="note">Every question passes on this version.</p>';
  }
  function renderStatic() {
    $("ity-custom").innerHTML = `<div class="label">Build your own merging version</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="ity-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("ity-rules").innerHTML = `<div class="label">What the scorer checks</div><div class="small">Wrong claim: the combined answer differs from the hand-marked answer. False agreement: the answer is presented as confirmed by two or more models or sources while fewer than two independent sources back it (sources that copy the same upstream count once). Missing caveat: a caveat the hand mark requires is absent. Extra caveats are not penalised.</div>
      <div class="small" style="margin-top:6px">${Object.entries(CAVEATS).map(([k, v]) => `<span class="mono">${k}</span>: ${esc(v)}`).join("<br>")}</div>`;
    $("ity-ref").innerHTML = `<div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Source</th><th>Title</th><th>Site</th><th>Kind</th><th>Date</th><th>Copies</th></tr></thead><tbody>${Object.values(SRC).map((s) => `<tr><td class="mono small">${s.id}</td><td class="small">${esc(s.title)}</td><td class="mono small">${esc(s.domain)}</td><td class="small">${s.kind}</td><td class="mono small">${s.date}</td><td class="mono small">${s.origin !== s.id ? s.origin : ""}</td></tr>`).join("")}</tbody></table></div>
      <p class="note">Model K, Model L and Model M are invented stand-ins, and every place, source, date and figure here is invented for the test set.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("ity-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("ity-filter").onchange = () => { onlyBad = $("ity-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("ity-c-" + k).onchange = () => { custom[k] = $("ity-c-" + k).value; render(); }));
    render();
  });
})();
