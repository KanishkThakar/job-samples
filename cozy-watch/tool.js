/* GitHub notification state test set (demo). Seven recorded pull request histories in invented repositories, with
   hard cases planted on purpose: an approval made stale by a new push, a required check that was skipped, a CI run
   re-started after a failure, a mention inside a resolved thread, a review requested from a team the viewer belongs to,
   and plain PRs that should show simply. Every step of every history is marked by hand with the panel line a correct
   panel should show. Each release is a set of state rules that replays the events; its panel is compared step by step
   and scored for wrong states, missed mentions and stale CI results. Repositories, people and events are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // The viewer of the panel and the teams they belong to (invented).
  const ME = "rowan-vale", MY_TEAMS = ["quillmarsh/web-core"];

  // Recorded histories. Each expected row is the hand-marked panel after that event: [state, CI, waiting on me (1/0), mentions].
  const PRS = [
    { id: "quillmarsh/ledgerkit #9412", title: "Fix rounding in invoice totals", tag: "dismissed approval", checks: ["build"], ev: [
      [{ t: "ci", check: "build", s: "pass" }, ["Waiting for review", "passed", 0, 0]],
      [{ t: "req", who: "jun-okafor" }, ["Waiting for review", "passed", 0, 0]],
      [{ t: "rev", by: "jun-okafor", s: "approved" }, ["Approved", "passed", 0, 0]],
      [{ t: "push" }, ["Waiting on CI", "waiting", 0, 0]],
      [{ t: "ci", check: "build", s: "running" }, ["Waiting on CI", "waiting", 0, 0]],
      [{ t: "ci", check: "build", s: "pass" }, ["Waiting for review", "passed", 0, 0]]] },
    { id: "quillmarsh/ledgerkit #9415", title: "Bump date parser to the new major", tag: "skipped required check", checks: ["build", "e2e"], ev: [
      [{ t: "ci", check: "build", s: "pass" }, ["Waiting on CI", "waiting", 0, 0]],
      [{ t: "ci", check: "e2e", s: "skipped" }, ["Waiting on CI", "waiting", 0, 0]],
      [{ t: "req", who: ME }, ["Waiting on CI", "waiting", 1, 0]],
      [{ t: "rev", by: "lin-brask", s: "approved" }, ["Waiting on CI", "waiting", 1, 0]]] },
    { id: "quillmarsh/pinewheel #9418", title: "Cache avatar thumbnails", tag: "re-run CI", checks: ["build"], ev: [
      [{ t: "ci", check: "build", s: "fail" }, ["Needs fix", "failed", 0, 0]],
      [{ t: "ci", check: "build", s: "running" }, ["Waiting on CI", "waiting", 0, 0]],
      [{ t: "ci", check: "build", s: "pass" }, ["Waiting for review", "passed", 0, 0]],
      [{ t: "rev", by: "jun-okafor", s: "approved" }, ["Approved", "passed", 0, 0]]] },
    { id: "quillmarsh/pinewheel #9421", title: "Move settings to a side sheet", tag: "mention in resolved thread", checks: ["build"], ev: [
      [{ t: "ci", check: "build", s: "pass" }, ["Waiting for review", "passed", 0, 0]],
      [{ t: "mention", by: "lin-brask", resolved: false }, ["Waiting for review", "passed", 0, 1]],
      [{ t: "mention", by: "jun-okafor", resolved: true }, ["Waiting for review", "passed", 0, 2]],
      [{ t: "rev", by: "lin-brask", s: "changes" }, ["Needs fix", "passed", 0, 2]]] },
    { id: "quillmarsh/pinewheel #9424", title: "Add empty state to the search page", tag: "team review request", checks: ["build"], ev: [
      [{ t: "ci", check: "build", s: "pass" }, ["Waiting for review", "passed", 0, 0]],
      [{ t: "req", who: "team:quillmarsh/web-core" }, ["Waiting for review", "passed", 1, 0]],
      [{ t: "rev", by: ME, s: "approved" }, ["Approved", "passed", 0, 0]]] },
    { id: "quillmarsh/ledgerkit #9427", title: "Fix typo in the export dialog", tag: "plain", checks: ["build"], ev: [
      [{ t: "ci", check: "build", s: "pass" }, ["Waiting for review", "passed", 0, 0]],
      [{ t: "req", who: ME }, ["Waiting for review", "passed", 1, 0]],
      [{ t: "rev", by: ME, s: "approved" }, ["Approved", "passed", 0, 0]],
      [{ t: "merge" }, ["Merged", "passed", 0, 0]]] },
    { id: "quillmarsh/ledgerkit #9430", title: "Split the billing service config", tag: "plain", checks: ["build"], ev: [
      [{ t: "ci", check: "build", s: "pass" }, ["Waiting for review", "passed", 0, 0]],
      [{ t: "rev", by: "lin-brask", s: "changes" }, ["Needs fix", "passed", 0, 0]],
      [{ t: "push" }, ["Needs fix", "waiting", 0, 0]],
      [{ t: "ci", check: "build", s: "pass" }, ["Needs fix", "passed", 0, 0]],
      [{ t: "rev", by: "lin-brask", s: "approved" }, ["Approved", "passed", 0, 0]]] },
  ];

  // State rules a release can get wrong. All false = the rules the hand marks follow.
  const RULES = {
    keepStale: "Keeps an approval after a new push",
    skippedPass: "Counts a skipped required check as passing",
    firstRun: "Keeps the first finished CI result, ignores re-runs",
    dropResolved: "Ignores mentions inside resolved threads",
    ignoreTeam: "Ignores review requests sent to the viewer's team",
  };
  const RELEASES = {
    "Release 1": { keepStale: true, skippedPass: true, firstRun: true, dropResolved: true, ignoreTeam: false },
    "Release 2": { keepStale: false, skippedPass: true, firstRun: false, dropResolved: false, ignoreTeam: true },
  };
  const custom = { keepStale: true, skippedPass: true, firstRun: true, dropResolved: true, ignoreTeam: true };

  // Replays events up to step k with rule set R and returns the panel line.
  function panel(pr, k, R) {
    let lastPush = -1, merged = false, mentions = 0; const reqs = [], revs = [];
    const evs = pr.ev.slice(0, k + 1).map((e) => e[0]);
    evs.forEach((e, i) => {
      if (e.t === "push") lastPush = i;
      if (e.t === "merge") merged = true;
      if (e.t === "mention" && !(R.dropResolved && e.resolved)) mentions++;
      if (e.t === "req") reqs.push({ i, who: e.who });
      if (e.t === "rev") revs.push({ i, by: e.by, s: e.s });
    });
    const st = pr.checks.map((c) => {
      const runs = evs.map((e, i) => ({ e, i })).filter((x) => x.e.t === "ci" && x.e.check === c && x.i > lastPush).map((x) => x.e.s);
      if (!runs.length) return "pending";
      if (R.firstRun) { const fin = runs.find((s) => s !== "running"); if (fin) return fin; }
      return runs[runs.length - 1];
    }).map((s) => (s === "skipped" && R.skippedPass ? "pass" : s));
    const ci = st.includes("fail") ? "failed" : st.every((s) => s === "pass") ? "passed" : "waiting";
    const latest = {}; revs.forEach((r) => { if (r.s !== "commented") latest[r.by] = r; });
    const vals = Object.values(latest);
    const changes = vals.some((r) => r.s === "changes"), approvals = vals.filter((r) => r.s === "approved" && (R.keepStale || r.i > lastPush)).length;
    const forMe = (who) => who === ME || (!R.ignoreTeam && who.startsWith("team:") && MY_TEAMS.includes(who.slice(5)));
    const lastReq = reqs.filter((q) => forMe(q.who)).map((q) => q.i).pop();
    const onMe = !merged && lastReq !== undefined && !revs.some((r) => r.by === ME && r.i > lastReq) ? 1 : 0;
    const state = merged ? "Merged" : changes || ci === "failed" ? "Needs fix" : ci !== "passed" ? "Waiting on CI" : approvals ? "Approved" : "Waiting for review";
    return [state, ci, onMe, mentions];
  }

  function score(R) {
    let steps = 0, wrong = 0, missed = 0, stale = 0, passed = 0; const fails = [];
    PRS.forEach((pr) => pr.ev.forEach((e, k) => {
      steps++; const g = e[1], p = panel(pr, k, R), why = [];
      if (p[0] !== g[0] || p[2] !== g[2]) { wrong++; why.push(p[0] !== g[0] ? `shows ${p[0]}, should be ${g[0]}` : p[2] ? "shows a review waiting on you that is not" : "hides a review waiting on you"); }
      if (p[3] < g[3]) { missed += g[3] - p[3]; why.push(`${g[3] - p[3]} mention${g[3] - p[3] === 1 ? "" : "s"} missed`); }
      if (p[1] !== g[1]) { stale++; why.push(`CI ${p[1]}, should be ${g[1]}`); }
      if (!why.length) passed++; else fails.push({ pr, k, why });
    }));
    return { steps, wrong, missed, stale, passed, fails };
  }

  const $ = (id) => document.getElementById(id);
  let ver = "Release 1", onlyBad = false;
  const rulesOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const evText = (e) => e.t === "ci" ? `CI ${e.check}: ${e.s}` : e.t === "req" ? `review requested from ${e.who.replace("team:", "team ")}` : e.t === "rev" ? `${e.by} ${e.s === "changes" ? "requested changes" : e.s}` : e.t === "push" ? "new commits pushed" : e.t === "merge" ? "merged" : `@${ME} mentioned by ${e.by}${e.resolved ? " in a resolved thread" : ""}`;
  const pillOf = (s) => `<span class="pill ${s === "Approved" || s === "Merged" ? "good" : s === "Needs fix" ? "bad" : s === "Waiting on CI" ? "warn" : "info"}">${s}</span>`;
  const line = (p) => `${pillOf(p[0])} <span class="small">CI ${p[1]}${p[2] ? " · waiting on you" : ""}${p[3] ? ` · ${p[3]} mention${p[3] === 1 ? "" : "s"}` : ""}</span>`;

  function render() {
    $("czw-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("czw-custom").style.display = ver === "Custom" ? "" : "none";
    const R = rulesOf(ver), S = score(R), base = ver === "Release 1" ? null : score(RELEASES["Release 1"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("czw-stats").innerHTML = stat(S.wrong, S.wrong === 1 ? "wrong state" : "wrong states") + stat(S.missed, S.missed === 1 ? "missed mention" : "missed mentions") + stat(S.stale, S.stale === 1 ? "stale CI result" : "stale CI results")
      + `<div class="card"><div class="stat">${S.passed}<small> / ${S.steps}</small></div><div class="small note">steps correct</div></div>`;
    $("czw-reg").innerHTML = `Rules in ${esc(ver)}: ${Object.keys(RULES).filter((k) => R[k]).map((k) => esc(RULES[k].charAt(0).toLowerCase() + RULES[k].slice(1))).join("; ") || "none of the planted mistakes"}.` + (base ? ` Against Release 1: ${S.fails.filter((f) => !base.fails.some((b) => b.pr === f.pr && b.k === f.k)).length} newly failing steps, ${base.fails.filter((b) => !S.fails.some((f) => f.pr === b.pr && f.k === b.k)).length} fixed.` : "");
    $("czw-prs").innerHTML = PRS.map((pr) => {
      const rows = pr.ev.map((e, k) => { const p = panel(pr, k, R), f = S.fails.find((x) => x.pr === pr && x.k === k); return { k, e, p, f }; }).filter((r) => !onlyBad || r.f);
      if (!rows.length) return "";
      return `<div class="card" style="margin-bottom:12px"><div class="row" style="justify-content:space-between"><b>${esc(pr.id)}</b><span class="pill info">${esc(pr.tag)}</span></div><div class="small note">${esc(pr.title)} · required checks: ${pr.checks.join(", ")}</div><div class="tablewrap"><table><thead><tr><th>Step</th><th>Event</th><th>Hand-marked panel</th><th>${esc(ver)} panel</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr><td class="mono small">${r.k + 1}</td><td class="small">${esc(evText(r.e[0]))}</td><td>${line(r.e[1])}</td><td>${line(r.p)}</td><td class="small">${r.f ? `<span class="pill bad">fail</span> ${esc(r.f.why.join("; "))}` : '<span class="pill good">ok</span>'}</td></tr>`).join("")}</tbody></table></div></div>`;
    }).join("") || '<p class="note">Every step passes for this release.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("czw-custom").innerHTML = `<div class="label">Turn planted mistakes on or off</div>${Object.keys(RULES).map((k) => `<label class="small" style="display:block"><input type="checkbox" id="czw-c-${k}"${custom[k] ? " checked" : ""}> ${esc(RULES[k])}</label>`).join("")}`;
    $("czw-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("czw-filter").onchange = () => { onlyBad = $("czw-filter").value === "bad"; render(); };
    Object.keys(RULES).forEach((k) => ($("czw-c-" + k).onchange = () => { custom[k] = $("czw-c-" + k).checked; render(); }));
    render();
  });
})();
