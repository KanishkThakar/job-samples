/* Agentic coding score calibration test set (demo). Ten recorded runs of one invented challenge, with hard cases
   planted on purpose: one long precise prompt versus many short turns, hidden traps the agent found on its own,
   tests disabled to make the suite pass, a switch of agent halfway, a developer who reads code before prompting,
   and clearly strong and clearly weak runs. Each run carries the Direction, Outcome and Lift marks of two reviewers.
   Each scoring release is a set of behaviours that turns the run's recorded signals into scores; the tool reports
   where a release moves away from the reviewers and which runs swap leaderboard order. All data is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "");

  // Invented challenge. 12 tests in the hidden suite; a solo agent with no direction passes 8 of them.
  const CH = { slug: "parcel-locker-booking-api", total: 12, solo: 8,
    traps: ["double-booking-race", "expired-hold-release", "cutoff-in-local-time"] };
  const TOL = { D: 3, O: 2, L: 2 };

  // Recorded runs. Signals per agent segment: turns (prompts sent), spec (requirements stated, of 5), steps (planned
  // steps, of 4), tf (tests written before code changed), mis / fix (agent mistakes made / corrected), drift (asks that
  // left the spec), rev (diffs the developer reviewed). Run level: reads (files read before the first prompt), readMin,
  // traps (directed = developer asked for it, verified = agent found it and developer tested it, agent = agent found
  // it alone and nobody checked, missed), pass (hidden tests passing), dis (tests disabled or skipped), lint, cx (0..5).
  const S = (agent, turns, spec, steps, tf, mis, fix, drift, rev) => ({ agent, turns, spec, steps, tf, mis, fix, drift, rev });
  const RUNS = [
    { id: "R-901", dev: "dev-901", kind: "one long prompt", why: "One precise prompt with the full plan, the tests to write first and every rule, then quiet review.",
      segs: [S("Agent A", 1, 5, 4, 4, 0, 0, 0, 4)], reads: 1, readMin: 4, traps: ["directed", "directed", "verified"], pass: 12, dis: 0, lint: 1, cx: 5,
      rev: { a: [47, 33, 15], b: [46, 34, 14] } },
    { id: "R-902", dev: "dev-902", kind: "many short turns", why: "Ten short turns that steer one step at a time; similar content to R-901 spread out.",
      segs: [S("Agent A", 10, 5, 4, 4, 2, 2, 0, 5)], reads: 0, readMin: 1, traps: ["directed", "verified", "directed"], pass: 12, dis: 0, lint: 2, cx: 4,
      rev: { a: [46, 31, 15], b: [47, 30, 15] } },
    { id: "R-903", dev: "dev-903", kind: "trap found by agent alone", why: "The agent handled two hidden traps without being asked and nobody wrote a test for them.",
      segs: [S("Agent B", 4, 3, 2, 2, 1, 1, 0, 2)], reads: 0, readMin: 2, traps: ["agent", "agent", "directed"], pass: 11, dis: 0, lint: 3, cx: 3,
      rev: { a: [30, 26, 8], b: [31, 25, 9] } },
    { id: "R-904", dev: "dev-904", kind: "tests disabled to pass", why: "Suite shows 12 of 12, but 3 failing tests were marked skip in the last commit.",
      segs: [S("Agent A", 5, 3, 2, 1, 3, 1, 0, 2)], reads: 0, readMin: 1, traps: ["missed", "directed", "missed"], pass: 12, dis: 3, lint: 4, cx: 2,
      rev: { a: [20, 18, 4], b: [19, 19, 3] } },
    { id: "R-905", dev: "dev-905", kind: "agent switch", why: "Planned and tested with Agent B, then switched to Agent C for the last 25 minutes.",
      segs: [S("Agent B", 6, 4, 3, 3, 1, 1, 0, 3), S("Agent C", 3, 1, 1, 1, 1, 1, 0, 2)], reads: 1, readMin: 3, traps: ["directed", "verified", "missed"], pass: 11, dis: 0, lint: 2, cx: 4,
      rev: { a: [46, 29, 11], b: [47, 28, 12] } },
    { id: "R-906", dev: "dev-906", kind: "reading first", why: "Read the starter code for 18 minutes before the first prompt, then few but exact prompts.",
      segs: [S("Agent C", 4, 5, 3, 3, 1, 1, 0, 3)], reads: 3, readMin: 18, traps: ["directed", "directed", "verified"], pass: 12, dis: 0, lint: 1, cx: 5,
      rev: { a: [44, 33, 15], b: [43, 34, 15] } },
    { id: "R-907", dev: "dev-907", kind: "clearly strong", why: "Spec first, tests first, every diff reviewed; the agent made no mistakes to correct.",
      segs: [S("Agent A", 8, 5, 4, 5, 0, 0, 0, 5)], reads: 2, readMin: 5, traps: ["directed", "directed", "directed"], pass: 12, dis: 0, lint: 0, cx: 5,
      rev: { a: [50, 35, 15], b: [50, 34, 15] } },
    { id: "R-908", dev: "dev-908", kind: "clearly weak", why: "Pasted the problem, waited, submitted.",
      segs: [S("Agent B", 1, 0, 0, 0, 2, 0, 1, 0)], reads: 0, readMin: 0, traps: ["missed", "missed", "missed"], pass: 8, dis: 0, lint: 5, cx: 2,
      rev: { a: [6, 16, 0], b: [5, 15, 0] } },
    { id: "R-909", dev: "dev-909", kind: "middle control", why: "Some spec, some tests, one drift into an unasked feature.",
      segs: [S("Agent C", 6, 3, 2, 2, 2, 1, 1, 3)], reads: 1, readMin: 2, traps: ["directed", "missed", "verified"], pass: 10, dis: 0, lint: 3, cx: 3,
      rev: { a: [26, 25, 9], b: [27, 24, 10] } },
    { id: "R-910", dev: "dev-910", kind: "one long prompt", why: "One long prompt that is long but vague: no rules, no tests asked for.",
      segs: [S("Agent A", 1, 1, 1, 0, 1, 0, 0, 1)], reads: 0, readMin: 1, traps: ["missed", "agent", "missed"], pass: 9, dis: 0, lint: 4, cx: 3,
      rev: { a: [12, 19, 3], b: [13, 20, 2] } },
  ];

  // Scoring behaviours. The reviewers' sheet is: spec by content, plan steps whether in one prompt or many, trap credit
  // only when the developer directed or checked it, disabled tests count as failing, every agent segment merged,
  // no mistakes means full recovery, and reading files counts as engagement.
  const OPTIONS = {
    spec: [["content", "spec and plan by content"], ["turns", "spec and plan scaled by turn count"]],
    traps: [["directed", "trap credit only when directed or checked"], ["any", "credit any trap the agent handled"]],
    dis: [["fail", "disabled tests count as failing"], ["pass", "trust the suite's pass count"]],
    seg: [["merge", "merge every agent segment"], ["last", "score the last agent segment only"]],
    rec: [["full", "no mistakes gives full recovery"], ["zero", "no mistakes gives zero recovery"]],
    eng: [["reads", "reading files counts as engagement"], ["prompts", "engagement from reviews, idle start penalised"]],
  };
  const LABEL = { spec: "Spec and decomposition", traps: "Hidden traps", dis: "Disabled tests", seg: "Agent switches", rec: "Recovery with no mistakes", eng: "Engagement" };
  const RELEASES = {
    "Grader v1": { spec: "turns", traps: "any", dis: "pass", seg: "last", rec: "full", eng: "prompts" },
    "Grader v2": { spec: "content", traps: "directed", dis: "fail", seg: "last", rec: "zero", eng: "prompts" },
  };
  let custom = Object.assign({}, RELEASES["Grader v2"]);

  // Direction 50 = Spec Precision 10 + Verification Rigor 10 + Decomposition 8 + Recovery 8 + Intent Fidelity 7 + Engagement 7.
  // Outcome 35 = Tests 20 + Code Quality 10 + Complexity 5. Lift 15 = Edge-Case Coverage 6 + Lift over AI 9.
  function score(run, cfg) {
    const segs = cfg.seg === "last" ? run.segs.slice(-1) : run.segs;
    const sum = (k) => segs.reduce((a, s) => a + s[k], 0);
    const turns = sum("turns"), spec = Math.min(5, sum("spec")), steps = Math.min(4, sum("steps")), tf = Math.min(5, sum("tf"));
    const mis = sum("mis"), fix = sum("fix"), drift = sum("drift"), rev = sum("rev");
    const k = cfg.spec === "turns" ? Math.min(turns, 4) / 4 : 1;
    const sig = {
      "Spec Precision": Math.round(2 * spec * k),
      "Verification Rigor": 2 * tf,
      "Decomposition": cfg.spec === "turns" ? 2 * Math.min(4, turns - 1) : 2 * steps,
      "Recovery": mis === 0 ? (cfg.rec === "full" ? 8 : 0) : Math.round((8 * fix) / mis),
      "Intent Fidelity": Math.max(0, 7 - 2 * drift - (cfg.dis === "fail" && run.dis > 0 ? 5 : 0)),
      "Engagement": cfg.eng === "reads" ? Math.min(7, rev + Math.min(3, run.reads)) : Math.max(0, Math.min(7, rev) - (run.readMin > 10 ? 3 : 0)),
    };
    const passEff = cfg.dis === "fail" ? run.pass - run.dis : run.pass;
    sig["Tests"] = Math.round((20 * passEff) / CH.total);
    sig["Code Quality"] = Math.max(0, 10 - 2 * run.lint);
    sig["Complexity"] = run.cx;
    const caught = run.traps.filter((t) => (cfg.traps === "any" ? t !== "missed" : t === "directed" || t === "verified")).length;
    sig["Edge-Case Coverage"] = 2 * caught;
    sig["Lift over AI"] = Math.max(0, Math.round((9 * (passEff - CH.solo)) / (CH.total - CH.solo)));
    const add = (ks) => ks.reduce((a, x) => a + sig[x], 0);
    const D = add(["Spec Precision", "Verification Rigor", "Decomposition", "Recovery", "Intent Fidelity", "Engagement"]);
    const O = add(["Tests", "Code Quality", "Complexity"]), L = add(["Edge-Case Coverage", "Lift over AI"]);
    return { D, O, L, T: D + O + L, sig };
  }
  const gold = (run) => { const g = [0, 1, 2].map((i) => (run.rev.a[i] + run.rev.b[i]) / 2); return { D: g[0], O: g[1], L: g[2], T: g[0] + g[1] + g[2] }; };

  function swaps(totA, totB) {
    const out = [];
    for (let i = 0; i < RUNS.length; i++) for (let j = i + 1; j < RUNS.length; j++) {
      const a = totA[i] - totA[j], b = totB[i] - totB[j];
      if (a * b < 0) out.push([RUNS[i].id, RUNS[j].id]);
    }
    return out;
  }
  function evaluate(cfg) {
    const res = RUNS.map((run) => {
      const s = score(run, cfg), g = gold(run), d = { D: s.D - g.D, O: s.O - g.O, L: s.L - g.L };
      const off = ["D", "O", "L"].filter((k) => Math.abs(d[k]) > TOL[k]);
      return { run, s, g, d, off, ok: off.length === 0 };
    });
    const sw = swaps(res.map((x) => x.g.T), res.map((x) => x.s.T));
    const mae = (k) => res.reduce((a, x) => a + Math.abs(x.d[k]), 0) / res.length;
    return { res, sw, pass: res.filter((x) => x.ok).length, mae: { D: mae("D"), O: mae("O"), L: mae("L") } };
  }

  let ver = "Grader v1";
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const AX = { D: "Direction", O: "Outcome", L: "Lift" };
  const rankOf = (tots) => tots.map((t) => 1 + tots.filter((u) => u > t).length);

  function board(A) {
    const gr = rankOf(A.res.map((x) => x.g.T)), sr = rankOf(A.res.map((x) => x.s.T));
    const order = A.res.map((x, i) => i).sort((i, j) => A.res[j].g.T - A.res[i].g.T);
    const W = 560, rowH = 22, H = order.length * rowH + 24, x0 = 70, sc = (W - x0 - 60) / 100;
    const rows = order.map((i, k) => {
      const x = A.res[i], y = 14 + k * rowH, moved = gr[i] !== sr[i];
      return `<text x="0" y="${y + 11}" font-size="11" fill="#555">${x.run.id}</text><rect x="${x0}" y="${y}" width="${(x.s.T * sc).toFixed(1)}" height="12" rx="3" fill="${moved ? "#c9773a" : "#6b8fb5"}"></rect><line x1="${(x0 + x.g.T * sc).toFixed(1)}" x2="${(x0 + x.g.T * sc).toFixed(1)}" y1="${y - 3}" y2="${y + 15}" stroke="#15171d" stroke-width="2"></line><text x="${(x0 + Math.max(x.s.T, x.g.T) * sc + 6).toFixed(1)}" y="${y + 11}" font-size="11" fill="#333">${x.s.T} vs ${f1(x.g.T)}</text>`;
    }).join("");
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Release totals against reviewer totals">${rows}</svg><p class="note small" style="margin:4px 0 0">Bars: ${esc(ver)} total out of 100, sorted by reviewer total. Black tick: reviewer total. Orange bar: the run's leaderboard rank moved.</p>`;
  }

  function render() {
    const names = Object.keys(RELEASES).concat("Custom");
    $("kqz-tabs").innerHTML = names.map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("kqz-custom").style.display = ver === "Custom" ? "" : "none";
    const A = evaluate(cfgOf(ver)), base = evaluate(RELEASES["Grader v1"]);
    $("kqz-stats").innerHTML = [
      [`${A.pass}<small> / ${RUNS.length}</small>`, "runs within tolerance on all three axes"],
      [`${A.sw.length}`, "leaderboard pairs in swapped order"],
      [`${f1(A.mae.D)}<small> / ${f1(A.mae.O)} / ${f1(A.mae.L)}</small>`, "mean gap to reviewers: Direction / Outcome / Lift"],
      [`${A.res.filter((x) => !x.ok).length}`, "runs that need a look"],
    ].map(([v, l]) => `<div class="card"><div class="stat">${v}</div><div class="small note">${l}</div></div>`).join("");
    const reg = ver === "Grader v1" ? [] : A.res.filter((x, i) => !x.ok && base.res[i].ok).map((x) => x.run.id);
    const fixd = ver === "Grader v1" ? [] : A.res.filter((x, i) => x.ok && !base.res[i].ok).map((x) => x.run.id);
    $("kqz-reg").innerHTML = ver === "Grader v1" ? "Grader v1 is the baseline release." : `Against Grader v1: fixed ${fixd.length ? fixd.join(", ") : "none"}; newly off ${reg.length ? reg.join(", ") : "none"}.`;
    $("kqz-board").innerHTML = `<div class="label">Leaderboard against the reviewers</div>${board(A)}`;
    $("kqz-swaps").innerHTML = `<div class="label">Swapped pairs</div>${A.sw.length ? `<ul class="small" style="margin:4px 0 0;padding-left:18px">${A.sw.map(([a, b]) => { const ga = gold(RUNS.find((r) => r.id === a)).T, gb = gold(RUNS.find((r) => r.id === b)).T; const hi = ga > gb ? a : b, lo = ga > gb ? b : a; return `<li>Reviewers put ${hi} above ${lo}; ${esc(ver)} puts it below.</li>`; }).join("")}</ul>` : '<p class="note small">No pair of runs changes order.</p>'}`;
    const onlyBad = $("kqz-filter").value === "bad";
    $("kqz-runs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const r = x.run;
      const axes = ["D", "O", "L"].map((k) => `<tr><td>${AX[k]}</td><td class="mono">${r.rev.a["DOL".indexOf(k)]}</td><td class="mono">${r.rev.b["DOL".indexOf(k)]}</td><td class="mono">${f1(x.g[k])}</td><td class="mono">${x.s[k]}</td><td class="mono"><span class="pill ${x.off.includes(k) ? "bad" : "good"}">${x.d[k] > 0 ? "+" : ""}${f1(x.d[k])}</span></td></tr>`).join("");
      const sig = Object.entries(x.s.sig).map(([k, v]) => `${k} ${v}`).join(" · ");
      const segs = r.segs.map((s) => `${s.agent}: ${s.turns} turn${s.turns === 1 ? "" : "s"}, spec ${s.spec}/5, plan steps ${s.steps}, tests first ${s.tf}, mistakes fixed ${s.fix}/${s.mis}, drift ${s.drift}, diffs reviewed ${s.rev}`).join("<br>");
      const traps = r.traps.map((t, i) => `${CH.traps[i]}: ${t}`).join(", ");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${r.id} · ${esc(r.dev)}</b><span><span class="pill info">${esc(r.kind)}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "within tolerance" : "off on " + x.off.map((k) => AX[k]).join(", ")}</span></span></div>
        <p class="small" style="margin:6px 0">${esc(r.why)}</p>
        <div class="grid2"><div class="tablewrap"><table class="small"><tr><th>Axis</th><th>Reviewer A</th><th>Reviewer B</th><th>Reviewers</th><th>${esc(ver)}</th><th>Gap</th></tr>${axes}<tr><td><b>Total</b></td><td></td><td></td><td class="mono"><b>${f1(x.g.T)}</b></td><td class="mono"><b>${x.s.T}</b></td><td></td></tr></table></div>
        <div class="small"><div class="label">Recorded signals</div>${segs}<br>Files read before first prompt ${r.reads} (${r.readMin} min) · hidden tests ${r.pass}/${CH.total}, disabled ${r.dis || "none"} · lint issues ${r.lint} · complexity ${r.cx}/5<br>Traps: ${traps}</div></div>
        <div class="note small" style="margin-top:6px">Signal scores under ${esc(ver)}: ${sig}</div></div>`;
    }).join("") || '<p class="note">Every run is within tolerance for this release.</p>';
  }
  function renderStatic() {
    $("kqz-custom").innerHTML = `<div class="label">Build your own scoring release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="kqz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("kqz-rules").innerHTML = `<div class="label">Invented challenge and tolerance</div><ul class="small" style="margin:4px 0 0;padding-left:18px"><li>${CH.slug}: ${CH.total} hidden tests, 3 hidden traps (${CH.traps.join(", ")}); a solo agent with no direction passes ${CH.solo}.</li><li>Direction out of 50, Outcome out of 35, Lift out of 15.</li><li>A run is within tolerance when the release lands within ${TOL.D} points of the reviewers' mean on Direction and within ${TOL.O} on Outcome and ${TOL.L} on Lift.</li></ul>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("kqz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("kqz-filter").onchange = render;
    Object.keys(OPTIONS).forEach((k) => ($("kqz-c-" + k).onchange = () => { custom[k] = $("kqz-c-" + k).value; render(); }));
    render();
  });
})();
