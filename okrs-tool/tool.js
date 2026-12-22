/* OKR quality check test set (demo). Nine invented OKR sets from different team types at an invented 120-person
   company, drafted for the next cycle, with hard cases planted on purpose: key results that are really tasks, a metric
   with no baseline, objectives copied from last quarter with new numbers, key results that pull against another team's,
   a target already met on day one, and well-formed sets that should pass. Each set is marked by hand with what a good
   review would flag. Each AI review release is a set of check behaviours; the script runs it over every set and
   reports missed problems and false alarms. All teams, numbers and releases are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const show = (v) => (v === null || v === undefined ? "none" : String(v));

  // kr: [id, text, metric, direction, baseline, target, current on day one]
  const K = (id, text, metric, dir, b, t, c) => ({ id, text, metric, dir, baseline: b, target: t, current: c });
  const SETS = [
    { id: "S1", team: "Support", type: "Service team", objective: "Make support faster for every customer",
      last: { objective: "Cut churn caused by onboarding gaps", metrics: ["Onboarding churn (%)"] },
      krs: [K("KR1", "Cut median first response time from 9 h to 4 h", "First response time, median (hours)", "down", 9, 4, 8.5),
            K("KR2", "Raise CSAT from 82 to 88", "CSAT score", "up", 82, 88, 82)], hand: [], note: "Well-formed: should pass." },
    { id: "S2", team: "Product", type: "Product team", objective: "Make new accounts reach first value sooner",
      last: { objective: "Rebuild the billing page", metrics: ["Billing page errors per week"] },
      krs: [K("KR1", "Launch the onboarding checklist", null, "up", null, null, null),
            K("KR2", "Roll out tooltips on every setup screen", null, "up", null, null, null),
            K("KR3", "Raise 7-day activation from 31% to 40%", "7-day activation (%)", "up", 31, 40, 31)], hand: ["task:KR1", "task:KR2"], note: "Two key results are a task list." },
    { id: "S3", team: "Sales", type: "Revenue team", objective: "Grow the mid-market pipeline", last: null,
      krs: [K("KR1", "Build qualified pipeline to INR 120 lakh", "Qualified pipeline (INR lakh)", "up", null, 120, null),
            K("KR2", "Lift demo-to-close rate from 18% to 24%", "Demo-to-close rate (%)", "up", 18, 24, 18)], hand: ["nobaseline:KR1"], note: "A metric with no baseline." },
    { id: "S4", team: "Marketing", type: "Revenue team", objective: "Grow organic sign-ups from content",
      last: { objective: "Grow organic sign-ups from content", metrics: ["Organic sign-ups per month", "Content-led demo requests per month"] },
      krs: [K("KR1", "Grow organic sign-ups from 400 to 520 a month", "Organic sign-ups per month", "up", 400, 520, 400),
            K("KR2", "Grow content-led demo requests from 30 to 45 a month", "Content-led demo requests per month", "up", 30, 45, 30)], hand: ["copied"], note: "Copied word for word from last quarter, new numbers." },
    { id: "S5", team: "Finance", type: "Back-office team", objective: "Close the books faster, every month",
      last: { objective: "close the books faster every month.", metrics: ["Days to close"] },
      krs: [K("KR1", "Cut days to close from 9 to 6", "Days to close", "down", 9, 6, 9)], hand: ["copied"], note: "Copied with only case and punctuation changed." },
    { id: "S6", team: "Engineering", type: "Platform team", objective: "Make every release safer",
      last: { objective: "Halve the time to restore service", metrics: ["Time to restore (minutes)"] },
      krs: [K("KR1", "Move from 8 to 4 larger, fully tested releases a month", "Releases per month", "down", 8, 4, 8),
            K("KR2", "Cut failed releases from 3 to 1 a month", "Failed releases per month", "down", 3, 1, 3)], hand: ["conflict:KR1"], note: "Pulls against the Growth team's release count." },
    { id: "S7", team: "Growth", type: "Product team", objective: "Learn faster from shipped experiments", last: null,
      krs: [K("KR1", "Raise releases from 8 to 16 a month", "Releases per month", "up", 8, 16, 8),
            K("KR2", "Run 12 pricing-page experiments, up from 4", "Experiments run", "up", 4, 12, 4)], hand: ["conflict:KR1"], note: "Pulls against the Engineering team's release count." },
    { id: "S8", team: "People", type: "Back-office team", objective: "Staff the platform team",
      last: { objective: "Hire the data team", metrics: ["Data engineers hired"] },
      krs: [K("KR1", "Hire 3 platform engineers", "Platform engineers hired", "up", 0, 3, 3),
            K("KR2", "Raise offer acceptance from 60% to 75%", "Offer acceptance (%)", "up", 60, 75, 60)], hand: ["sandbag:KR1"], note: "All three offers were signed before the cycle began." },
    { id: "S9", team: "Design", type: "Product team", objective: "Make the setup flow easy to finish",
      last: { objective: "Refresh the brand library", metrics: ["Components updated"] },
      krs: [K("KR1", "Raise usability task success from 70% to 76%", "Usability task success (%)", "up", 70, 76, 70),
            K("KR2", "Cut setup drop-off from 40% to 30%", "Setup drop-off (%)", "down", 40, 30, 40)], hand: [], note: "Well-formed with a modest target: should pass." },
  ];

  const OPTIONS = {
    task: [["verbs", "Flag key results that start with launch, ship, hold or write"], ["metric", "Flag any key result with no metric"]],
    baseline: [["ignore", "Do not check baselines"], ["require", "Flag a metric with no baseline"]],
    copied: [["exact", "Same objective text, character for character"], ["normalized", "Same words after case and punctuation, same metrics"]],
    conflict: [["within", "Compare key results inside one team"], ["cross", "Compare key results across all teams"]],
    sandbag: [["off", "Do not compare with day-one values"], ["on", "Flag a target already met on day one"]],
    stretch: [["off", "No target-size rule"], ["10pct", "Flag targets under 10% better than baseline"]],
  };
  const LABEL = { task: "Task lists", baseline: "Baselines", copied: "Copied objectives", conflict: "Cross-team conflicts", sandbag: "Targets already met", stretch: "Target size" };
  const RELEASES = {
    "Release 1": { task: "verbs", baseline: "ignore", copied: "exact", conflict: "within", sandbag: "off", stretch: "off" },
    "Release 2": { task: "metric", baseline: "require", copied: "normalized", conflict: "within", sandbag: "on", stretch: "10pct" },
  };
  const custom = { task: "metric", baseline: "require", copied: "normalized", conflict: "cross", sandbag: "on", stretch: "off" };
  const FLAGNAME = { task: "task, not a result", nobaseline: "no baseline", copied: "copied from last quarter", conflict: "conflicts with another team", sandbag: "already met on day one", weak: "target too small" };

  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).join(" ");
  function review(set, cfg) {
    const f = [];
    set.krs.forEach((k) => {
      const isTask = cfg.task === "metric" ? k.metric === null : /^(launch|ship|hold|write)\b/i.test(k.text);
      if (isTask) f.push("task:" + k.id);
      if (k.metric === null) return;
      if (cfg.baseline === "require" && k.baseline === null) f.push("nobaseline:" + k.id);
      const pool = cfg.conflict === "cross" ? SETS.filter((s) => s.id !== set.id) : [set];
      if (pool.some((s) => s.krs.some((o) => o !== k && o.metric === k.metric && o.dir !== k.dir))) f.push("conflict:" + k.id);
      if (cfg.sandbag === "on" && k.current !== null && (k.dir === "up" ? k.current >= k.target : k.current <= k.target)) f.push("sandbag:" + k.id);
      if (cfg.stretch === "10pct" && k.baseline) { if (Math.abs(k.target - k.baseline) / k.baseline < 0.1) f.push("weak:" + k.id); }
    });
    if (set.last) {
      const same = cfg.copied === "exact" ? set.objective === set.last.objective : norm(set.objective) === norm(set.last.objective);
      const metrics = set.krs.map((k) => k.metric).join("|") === set.last.metrics.join("|");
      if (same && metrics) f.push("copied");
    }
    return f;
  }
  function run(cfg) {
    const res = SETS.map((s) => {
      const got = review(s, cfg), missed = s.hand.filter((x) => !got.includes(x)), fa = got.filter((x) => !s.hand.includes(x));
      return { s, got, missed, fa, ok: !missed.length && !fa.length };
    });
    return { res, pass: res.filter((r) => r.ok).length, missed: res.reduce((a, r) => a + r.missed.length, 0), fa: res.reduce((a, r) => a + r.fa.length, 0), planted: SETS.reduce((a, s) => a + s.hand.length, 0) };
  }
  const fl = (x) => { const [k, kr] = x.split(":"); return FLAGNAME[k] + (kr ? " (" + kr + ")" : ""); };

  let ver = "Release 1", onlyBad = false;
  function render() {
    const cfg = ver === "Custom" ? custom : RELEASES[ver];
    $("oqk-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("oqk-custom").style.display = ver === "Custom" ? "" : "none";
    const A = run(cfg), base = run(RELEASES["Release 1"]);
    $("oqk-stats").innerHTML = [["Sets passed", `${A.pass}<small> / ${SETS.length}</small>`], ["Missed problems", `${A.missed}<small> / ${A.planted}</small>`], ["False alarms", String(A.fa)], ["Flags raised", String(A.res.reduce((a, r) => a + r.got.length, 0))]]
      .map(([l, v]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div></div>`).join("");
    const reg = ver === "Release 1" ? [] : A.res.filter((r, i) => !r.ok && base.res[i].ok).map((r) => r.s.id);
    $("oqk-reg").textContent = ver === "Release 1" ? "Release 1 is the baseline for regressions." : reg.length ? `Sets that passed on Release 1 and fail here: ${reg.join(", ")}.` : "No set that passed on Release 1 fails here.";
    $("oqk-sets").innerHTML = A.res.filter((r) => !onlyBad || !r.ok).map((r) => {
      const s = r.s, rows = s.krs.map((k) => `<tr><td class="mono">${k.id}</td><td>${esc(k.text)}</td><td>${esc(show(k.metric))}</td><td>${k.metric ? k.dir : "none"}</td><td class="mono">${show(k.baseline)}</td><td class="mono">${show(k.target)}</td><td class="mono">${show(k.current)}</td></tr>`).join("");
      const pills = r.ok ? '<span class="pill good">matches the hand marks</span>' : r.missed.map((x) => `<span class="pill bad">missed: ${esc(fl(x))}</span>`).join(" ") + " " + r.fa.map((x) => `<span class="pill warn">false alarm: ${esc(fl(x))}</span>`).join(" ");
      return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${s.id} · ${esc(s.team)} · ‘${esc(s.objective)}’</b><span>${pills}</span></div>
        <div class="meta">${esc(s.type)}. Last quarter: ${s.last ? "‘" + esc(s.last.objective) + "’" : "none (new team)"}. ${esc(s.note)}</div>
        <div class="oqk-wrap"><table class="oqk-t"><thead><tr><th>KR</th><th>Key result</th><th>Metric</th><th>Direction</th><th>Baseline</th><th>Target</th><th>Day one</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="grid2 small" style="margin-top:6px"><div><span class="label">Hand marks</span> ${s.hand.length ? s.hand.map(fl).map(esc).join("; ") : "none"}</div><div><span class="label">${esc(ver)} flagged</span> ${r.got.length ? r.got.map(fl).map(esc).join("; ") : "none"}</div></div></div>`;
    }).join("") || '<p class="note">Every set matches the hand marks for this release.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("oqk-custom").innerHTML = `<div class="label">Build your own review behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="oqk-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("oqk-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("oqk-filter").onchange = () => { onlyBad = $("oqk-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("oqk-c-" + k).onchange = () => { custom[k] = $("oqk-c-" + k).value; render(); }));
    render();
  });
})();
