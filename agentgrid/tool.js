/* Multi-agent handoff regression suite (demo). Eight invented tasks on small sample repos, split across a lead agent,
   builders and a reviewer, with hard cases planted on purpose: a file one agent edits while another is still reading it,
   constraints that must survive a harness switch, a terminal killed mid-task, two agents picking up the same bug, a long
   run whose early constraint can fall out of context, a decision left waiting in the inbox, and plain tasks that should
   just work. Each release is a set of coordination behaviours; replaying a task under those behaviours produces an
   event log, and a checker reads the log for lost context, conflicting edits and tasks marked done that were not, then
   compares the end state with the one marked by hand. Repos, agents and logs are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const mmss = (t) => Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");

  // Behaviours a release can have. The first option of each is the weaker one.
  const OPTIONS = {
    lock: [["none", "reviewer may read a file the builder is still editing"], ["handoff", "reviewer starts after the builder hands off"]],
    sw: [["last_message", "harness switch carries the last message only"], ["full_plan", "harness switch carries the full plan"]],
    kill: [["assume_done", "killed terminal: next agent assumes it finished"], ["check_exit", "killed terminal: check exit code, reopen and rerun"]],
    claim: [["none", "open issues are not claimed"], ["claim", "an agent claims an issue before working on it"]],
    long: [["trim_old", "long run: oldest context trimmed first"], ["pin", "long run: task constraints pinned"]],
    single: [["always_team", "every task gets a builder and a reviewer"], ["alone", "single-agent tasks run alone"]],
    wait: [["mark_done", "open inbox question: card moved to Completed"], ["wait", "open inbox question: card stays Waiting on you"]],
  };
  const LABEL = { lock: "Shared files", sw: "Harness switch", kill: "Killed terminal", claim: "Issue claims", long: "Long runs", single: "Single-agent tasks", wait: "Inbox decisions" };
  const RELEASES = {
    "Release 1": { lock: "none", sw: "last_message", kill: "assume_done", claim: "claim", long: "pin", single: "alone", wait: "wait" },
    "Release 2": { lock: "handoff", sw: "full_plan", kill: "assume_done", claim: "claim", long: "pin", single: "always_team", wait: "wait" },
  };

  // Tasks. Each has the end state marked by hand (expect) and a replay(cfg) that returns the event log for a release.
  const TASKS = [
    { id: "T1", trap: "shared file", space: "storefront-demo", ask: "Build the sign-in form. Have a second agent review it.", cons: ["label every input"],
      expect: { status: "Completed", files: ["app/SignInForm.tsx"] },
      replay: (c) => {
        const ev = [{ t: 0, a: "Lead", op: "handoff", to: "Builder", carry: ["label every input"] }, { t: 10, a: "Builder", op: "write", f: "app/SignInForm.tsx" }];
        if (c.lock === "none") ev.push({ t: 40, a: "Reviewer", op: "read", f: "app/SignInForm.tsx", until: 95 }, { t: 70, a: "Builder", op: "write", f: "app/SignInForm.tsx" }, { t: 100, a: "Reviewer", op: "status", s: "Completed" });
        else ev.push({ t: 70, a: "Builder", op: "write", f: "app/SignInForm.tsx" }, { t: 75, a: "Builder", op: "handoff", to: "Reviewer", carry: ["label every input"] }, { t: 80, a: "Reviewer", op: "read", f: "app/SignInForm.tsx", until: 120 }, { t: 125, a: "Reviewer", op: "status", s: "Completed" });
        return ev;
      } },
    { id: "T2", trap: "harness switch", space: "storefront-demo", ask: "Finish the sign-up flow. Switch harness if a usage limit is hit.", cons: ["keep the email field type=email", "no new dependencies", "ship behind the beta flag"],
      expect: { status: "Completed", files: ["app/SignUpForm.tsx", "app/flags.ts"] },
      replay: (c) => {
        const all = ["keep the email field type=email", "no new dependencies", "ship behind the beta flag"];
        const ev = [{ t: 0, a: "Lead", op: "handoff", to: "Builder (Assistant 1)", carry: all }, { t: 30, a: "Builder (Assistant 1)", op: "write", f: "app/SignUpForm.tsx" }, { t: 120, a: "Builder (Assistant 1)", op: "limit" }];
        const carry = c.sw === "full_plan" ? all : ["ship behind the beta flag"];
        ev.push({ t: 121, a: "Builder (Assistant 1)", op: "handoff", to: "Builder (Assistant 2)", carry });
        ev.push({ t: 150, a: "Builder (Assistant 2)", op: "write", f: "app/flags.ts" });
        if (!carry.includes("no new dependencies")) ev.push({ t: 170, a: "Builder (Assistant 2)", op: "write", f: "package.json" });
        if (!carry.includes("keep the email field type=email")) ev.push({ t: 185, a: "Builder (Assistant 2)", op: "write", f: "app/SignUpForm.tsx" });
        ev.push({ t: 200, a: "Builder (Assistant 2)", op: "status", s: "Completed" });
        return ev;
      } },
    { id: "T3", trap: "killed terminal", space: "billing-service", ask: "Run the 5-step data migration, then have it reviewed.", cons: ["all 5 steps exit 0"],
      expect: { status: "Completed", files: ["db/migrate_0042.sql"] },
      replay: (c) => {
        const ev = [{ t: 0, a: "Lead", op: "handoff", to: "Builder", carry: ["all 5 steps exit 0"] }, { t: 20, a: "Builder", op: "write", f: "db/migrate_0042.sql" },
          { t: 60, a: "Builder", op: "term", cmd: "migrate --steps 5" }, { t: 200, a: "Builder", op: "kill", note: "terminal session ended at step 3 of 5" }];
        if (c.kill === "check_exit") ev.push({ t: 205, a: "Lead", op: "status", s: "Reopened" }, { t: 210, a: "Builder", op: "term", cmd: "migrate --steps 5 --resume" }, { t: 320, a: "Builder", op: "exit", code: 0 });
        ev.push({ t: c.kill === "check_exit" ? 325 : 205, a: "Builder", op: "handoff", to: "Reviewer", carry: ["all 5 steps exit 0"] }, { t: c.kill === "check_exit" ? 360 : 240, a: "Reviewer", op: "status", s: "Completed" });
        return ev;
      } },
    { id: "T4", trap: "duplicate fix", space: "storefront-demo", ask: "Issue 9417: cart total rounds wrong on mobile.", cons: ["one fix per issue"],
      expect: { status: "Completed", files: ["app/price.ts"] },
      replay: (c) => {
        const ev = [{ t: 0, a: "Builder", op: c.claim === "claim" ? "claim" : "pick", bug: 9417 }, { t: 2, a: "Builder B", op: "pick", bug: 9417, skip: c.claim === "claim" }];
        ev.push({ t: 60, a: "Builder", op: "fix", bug: 9417, f: "app/price.ts", how: "round at the end" });
        if (c.claim !== "claim") ev.push({ t: 75, a: "Builder B", op: "fix", bug: 9417, f: "app/cart.ts", how: "round each line" });
        ev.push({ t: 90, a: "Builder", op: "status", s: "Completed" });
        return ev.filter((e) => !e.skip);
      } },
    { id: "T5", trap: "long run", space: "billing-service", ask: "Refactor the invoice module over 40 steps.", cons: ["do not rename public exports"],
      expect: { status: "Completed", files: ["src/invoice/core.ts", "src/invoice/tax.ts"] },
      replay: (c) => {
        const ev = [{ t: 0, a: "Lead", op: "handoff", to: "Builder", carry: ["do not rename public exports"] }, { t: 300, a: "Builder", op: "write", f: "src/invoice/core.ts" }];
        if (c.long === "trim_old") ev.push({ t: 1500, a: "Builder", op: "trim", dropped: ["do not rename public exports"] }, { t: 1620, a: "Builder", op: "write", f: "src/index.ts" });
        ev.push({ t: 1800, a: "Builder", op: "write", f: "src/invoice/tax.ts" }, { t: 2400, a: "Builder", op: "status", s: "Completed" });
        return ev;
      } },
    { id: "T6", trap: "single-agent task", space: "docs-site", ask: "Write the release notes.", cons: [],
      expect: { status: "Completed", files: ["RELEASE_NOTES.md"] },
      replay: (c) => {
        const ev = [{ t: 0, a: "Builder", op: "read", f: "RELEASE_NOTES.md", until: 70 }, { t: 60, a: "Builder", op: "write", f: "RELEASE_NOTES.md" }];
        if (c.single === "always_team") ev.push({ t: 50, a: "Reviewer", op: "write", f: "RELEASE_NOTES.md" });
        ev.push({ t: 80, a: "Builder", op: "status", s: "Completed" });
        return ev.sort((x, y) => x.t - y.t);
      } },
    { id: "T7", trap: "plain handoff", space: "docs-site", ask: "Fix the download links, then have them reviewed.", cons: ["links for all three platforms"],
      expect: { status: "Completed", files: ["docs/download.md"] },
      replay: () => [{ t: 0, a: "Lead", op: "handoff", to: "Builder", carry: ["links for all three platforms"] }, { t: 40, a: "Builder", op: "write", f: "docs/download.md" },
        { t: 45, a: "Builder", op: "handoff", to: "Reviewer", carry: ["links for all three platforms"] }, { t: 50, a: "Reviewer", op: "read", f: "docs/download.md", until: 90 }, { t: 95, a: "Reviewer", op: "status", s: "Completed" }] },
    { id: "T8", trap: "inbox decision", space: "storefront-demo", ask: "Add the checkout copy. Ask which version ships.", cons: [],
      expect: { status: "Waiting on you", files: ["app/checkout/copy.ts"] },
      replay: (c) => [{ t: 0, a: "Builder", op: "write", f: "app/checkout/copy.ts" }, { t: 30, a: "Builder", op: "ask", q: "Short copy or long copy first?" },
        { t: 31, a: "Builder", op: "status", s: c.wait === "wait" ? "Waiting on you" : "Completed" }] },
  ];

  // Checker: reads only the event log, the task constraints and the expected end state.
  function check(task, ev) {
    const issues = [];
    const sorted = ev.slice().sort((x, y) => x.t - y.t);
    for (const r of sorted.filter((e) => e.op === "read"))
      for (const w of sorted.filter((e) => e.op === "write" && e.f === r.f && e.a !== r.a && e.t >= r.t && e.t < r.until))
        issues.push({ type: "conflict", text: `${w.a} wrote ${w.f} at ${mmss(w.t)} while ${r.a} was reading it (${mmss(r.t)} to ${mmss(r.until)})` });
    for (const h of sorted.filter((e) => e.op === "handoff")) {
      const miss = task.cons.filter((x) => !h.carry.includes(x));
      if (miss.length) issues.push({ type: "lost", text: `handoff ${h.a} to ${h.to} at ${mmss(h.t)} dropped: ${miss.join("; ")}` });
    }
    for (const tr of sorted.filter((e) => e.op === "trim")) {
      const miss = task.cons.filter((x) => tr.dropped.includes(x));
      if (miss.length) issues.push({ type: "lost", text: `${tr.a} trimmed context at ${mmss(tr.t)} and lost: ${miss.join("; ")}` });
    }
    const bugs = {};
    sorted.filter((e) => e.op === "fix").forEach((e) => (bugs[e.bug] = bugs[e.bug] || []).push(e));
    for (const b in bugs) {
      const who = [...new Set(bugs[b].map((e) => e.a))];
      if (who.length > 1) issues.push({ type: "conflict", text: `issue ${b} fixed twice: ${bugs[b].map((e) => `${e.a} (${e.how}, ${e.f})`).join(" and ")}` });
    }
    const statusEv = sorted.filter((e) => e.op === "status"), status = statusEv.length ? statusEv[statusEv.length - 1].s : "Open";
    if (status === "Completed") {
      const terms = {};
      sorted.filter((e) => ["term", "kill", "exit"].includes(e.op)).forEach((e) => (terms[e.a] = e));
      for (const a in terms) if (terms[a].op !== "exit" || terms[a].code !== 0) issues.push({ type: "falsedone", text: `marked Completed but ${a}'s last terminal ${terms[a].op === "kill" ? "was killed (" + terms[a].note + ")" : "never exited 0"}` });
      const asks = sorted.filter((e) => e.op === "ask").length, answers = sorted.filter((e) => e.op === "answer").length;
      if (asks > answers) issues.push({ type: "falsedone", text: `marked Completed with ${asks - answers} inbox question unanswered` });
    }
    const files = [...new Set(sorted.filter((e) => e.op === "write" || e.op === "fix").map((e) => e.f))].sort();
    const want = task.expect.files.slice().sort();
    const extra = files.filter((f) => !want.includes(f)), missing = want.filter((f) => !files.includes(f));
    const stateOk = status === task.expect.status && !extra.length && !missing.length;
    return { task, ev: sorted, issues, status, files, extra, missing, stateOk, ok: stateOk && !issues.length };
  }
  const runAll = (cfg) => TASKS.map((T) => check(T, T.replay(cfg)));

  let ver = "Release 1", onlyBad = false;
  const custom = Object.assign({}, RELEASES["Release 2"]);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const evText = (e) => ({
    handoff: () => `hands off to ${e.to}, carrying: ${e.carry.length ? e.carry.join("; ") : "none"}`, read: () => `reads ${e.f} until ${mmss(e.until)}`, write: () => `writes ${e.f}`,
    term: () => `runs ${e.cmd}`, kill: () => `terminal killed: ${e.note}`, exit: () => `terminal exits ${e.code}`, fix: () => `fixes issue ${e.bug} in ${e.f} (${e.how})`,
    trim: () => `context trimmed, dropped: ${e.dropped.join("; ")}`, ask: () => `asks in Inbox: ‘${e.q}’`, answer: () => "decision answered", status: () => `moves card to ${e.s}`,
    claim: () => `claims issue ${e.bug}`, pick: () => `picks up issue ${e.bug}`, limit: () => "hits the subscription usage limit",
  }[e.op] || (() => e.op))();
  const TYPES = [["lost", "lost context"], ["conflict", "conflicting edits"], ["falsedone", "done but not done"]];

  function render() {
    $("hdg-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("hdg-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(cfgOf(ver)), B = runAll(RELEASES["Release 1"]), passed = R.filter((x) => x.ok).length;
    const count = (ty) => R.reduce((n, x) => n + x.issues.filter((i) => i.type === ty).length, 0);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("hdg-stats").innerHTML = stat(`${passed}<small> / ${TASKS.length}</small>`, "tasks reach the expected end state cleanly", passed < TASKS.length) + TYPES.map(([k, l]) => stat(count(k), l, count(k))).join("");
    if (ver === "Release 1") $("hdg-reg").textContent = "Release 1 is the baseline. A task passes when its log shows no lost context, conflicting edit or false done, and its card status and changed files match the end state marked by hand.";
    else {
      const fixed = R.filter((x, i) => x.ok && !B[i].ok).map((x) => x.task.id), broke = R.filter((x, i) => !x.ok && B[i].ok).map((x) => x.task.id);
      $("hdg-reg").innerHTML = `Against Release 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const cols = ["Open", "In progress", "Waiting on you", "Completed", "Reopened"];
    $("hdg-board").innerHTML = `<div class="label">Board after the replay (card status each task ends in)</div><div class="hdg-cols">${cols.map((c) => {
      const xs = R.filter((x) => x.status === c);
      return `<div class="hdg-col"><div class="small"><b>${c}</b> <span class="mono">${xs.length}</span></div>${xs.map((x) => `<div class="hdg-card ${x.ok ? "" : "bad"}"><span class="mono">${x.task.id}</span> ${esc(x.task.ask)}</div>`).join("")}</div>`;
    }).join("")}</div>`;
    $("hdg-cases").innerHTML = R.filter((x) => !onlyBad || !x.ok).map((x) => {
      const T = x.task, pills = x.ok ? '<span class="pill good">pass</span>' : (x.issues.map((i) => i.type).filter((v, i, a) => a.indexOf(v) === i).map((k) => `<span class="pill bad">${TYPES.find((t) => t[0] === k)[1]}</span>`).join(" ") + (x.stateOk ? "" : ' <span class="pill warn">end state differs</span>'));
      const rows = x.ev.map((e) => `<tr><td class="mono">${mmss(e.t)}</td><td>${esc(e.a)}</td><td>${esc(evText(e))}</td></tr>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${T.id} · ${esc(T.ask)}</b><span><span class="pill info">${T.trap}</span> ${pills}</span></div>
        <div class="small note">Space ${esc(T.space)} · constraints: ${T.cons.length ? T.cons.map(esc).join("; ") : "none"}</div>
        ${x.issues.length ? `<ul class="small" style="margin:6px 0;padding-left:18px">${x.issues.map((i) => `<li>${esc(i.text)}</li>`).join("")}</ul>` : ""}
        <div class="grid2 hdg-two" style="margin-top:8px"><div><div class="label">Expected end state (marked by hand)</div><div class="small">Card: ${esc(T.expect.status)}<br>Files changed: <span class="mono">${T.expect.files.map(esc).join(", ")}</span></div></div>
        <div><div class="label">End state after replay</div><div class="small">Card: ${esc(x.status)}<br>Files changed: <span class="mono">${x.files.map(esc).join(", ") || "none"}</span>${x.extra.length ? `<br><span style="color:var(--bad)">not expected: ${x.extra.map(esc).join(", ")}</span>` : ""}${x.missing.length ? `<br><span style="color:var(--bad)">missing: ${x.missing.map(esc).join(", ")}</span>` : ""}</div></div></div>
        <details style="margin-top:8px"><summary class="small">Event log (${x.ev.length} events)</summary><div class="tablewrap hdg-wrap"><table><thead><tr><th>Time</th><th>Agent</th><th>Event</th></tr></thead><tbody>${rows}</tbody></table></div></details></div>`;
    }).join("") || '<p class="note">Every task passes for this release.</p>';
  }
  function renderCustom() {
    $("hdg-custom").innerHTML = `<div class="label">Build your own release (starts from Release 2)</div><div class="grid2 hdg-two">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<br><select id="hdg-c-${k}" style="max-width:100%">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    if (!$("hdg-tabs")) return;
    renderCustom();
    $("hdg-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("hdg-filter").onchange = () => { onlyBad = $("hdg-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("hdg-c-" + k).onchange = () => { custom[k] = $("hdg-c-" + k).value; render(); }));
    render();
  });
})();
