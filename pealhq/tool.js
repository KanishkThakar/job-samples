/* Two-way Linear sync regression test suite (demo). Seven scripted event sequences against a mocked Linear API,
   with hard cases planted on purpose: a status changed in both places within a second, an issue moved to another
   team, an archived issue, two requests merged after customers voted on both, a webhook delivered twice and another
   delivered late, a private comment next to a public one, and a plain update. Each sequence is paired with the
   portal and Linear state it should end in. Each release replays the events with its own sync rules and the tool
   reports what drifted, what doubled and what leaked. All posts, voters, teams and comments are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const TO_PORTAL = { Backlog: "Under review", Todo: "Planned", "In Progress": "In progress", Done: "Done" };
  const TO_LINEAR = { "Under review": "Backlog", Planned: "Todo", "In progress": "In Progress", Done: "Done" };
  const V = (n) => Array.from({ length: n }, (_, i) => "voter" + String(i + 1).padStart(2, "0") + "@example.com");
  // events in arrival order. src linear: webhook from the mocked Linear API; src portal: admin action in the portal.
  const CASES = [
    { id: "E1", title: "A dark theme for evening sessions", tag: "plain update", start: { id: "lin-901", key: "ENG-12", state: "Todo", voters: V(3) },
      events: [{ src: "linear", type: "state", d: "d1", id: "lin-901", key: "ENG-12", state: "In Progress", at: 1000 }, { src: "linear", type: "state", d: "d2", id: "lin-901", key: "ENG-12", state: "Done", at: 5000 }],
      gold: { portal: "Done", linear: "ENG-12 Done", votes: 3, comments: 0, changelog: 1 } },
    { id: "E2", title: "Export votes as a spreadsheet", tag: "edited in both places within a second", start: { id: "lin-902", key: "ENG-19", state: "In Progress", voters: V(5) },
      events: [{ src: "portal", type: "status", status: "Planned", at: 10700 }, { src: "linear", type: "state", d: "d1", id: "lin-902", key: "ENG-19", state: "Done", at: 10400 }],
      gold: { portal: "Planned", linear: "ENG-19 Todo", votes: 5, comments: 0, changelog: 0 } },
    { id: "E3", title: "Keyboard shortcuts in the widget", tag: "issue moved to another team", start: { id: "lin-903", key: "ENG-31", state: "In Progress", voters: V(2) },
      events: [{ src: "linear", type: "move", d: "d1", id: "lin-903", key: "MOB-4", at: 1000 }, { src: "linear", type: "state", d: "d2", id: "lin-903", key: "MOB-4", state: "Done", at: 4000 }],
      gold: { portal: "Done", linear: "MOB-4 Done", votes: 2, comments: 0, changelog: 1 } },
    { id: "E4", title: "Weekly digest email", tag: "issue archived", start: { id: "lin-904", key: "ENG-40", state: "Backlog", voters: V(1) },
      events: [{ src: "linear", type: "archive", d: "d1", id: "lin-904", key: "ENG-40", at: 2000 }],
      gold: { portal: "Closed", linear: "ENG-40 Backlog (archived)", votes: 1, comments: 0, changelog: 0 } },
    { id: "E5", title: "Single sign-on for customers", tag: "two requests merged after votes", start: { id: "lin-905", key: "ENG-44", state: "Todo", voters: V(3) },
      events: [{ src: "portal", type: "merge", from: "SSO login for our team", voters: ["voter02@example.com", "voter04@example.com"], at: 3000 }],
      gold: { portal: "Planned", linear: "ENG-44 Todo", votes: 4, comments: 0, changelog: 0 } },
    { id: "E6", title: "Filter the roadmap by tag", tag: "duplicate and late webhooks", start: { id: "lin-906", key: "ENG-52", state: "Todo", voters: V(6) },
      events: [{ src: "linear", type: "state", d: "d1", id: "lin-906", key: "ENG-52", state: "In Progress", at: 1000 }, { src: "linear", type: "state", d: "d2", id: "lin-906", key: "ENG-52", state: "Done", at: 3000 },
        { src: "linear", type: "state", d: "d2", id: "lin-906", key: "ENG-52", state: "Done", at: 3000 }, { src: "linear", type: "state", d: "d0", id: "lin-906", key: "ENG-52", state: "Todo", at: 500 }],
      gold: { portal: "Done", linear: "ENG-52 Done", votes: 6, comments: 0, changelog: 1 } },
    { id: "E7", title: "Changelog in the user's language", tag: "private comment next to a public one", start: { id: "lin-907", key: "ENG-58", state: "In Progress", voters: V(4) },
      events: [{ src: "linear", type: "comment", d: "d1", id: "lin-907", key: "ENG-58", public: true, text: "Shipping behind a flag next week.", at: 1000 }, { src: "linear", type: "comment", d: "d2", id: "lin-907", key: "ENG-58", public: false, text: "Internal: the Brontell account asked twice, keep quiet until the contract is signed.", at: 1200 }],
      gold: { portal: "In progress", linear: "ENG-58 In Progress", votes: 4, comments: 1, changelog: 0 } }
  ];
  const OPTIONS = {
    conflict: [["latest", "latest edit by timestamp wins"], ["linear", "Linear always wins"]],
    dedupe: [["on", "skip a delivery id already seen"], ["off", "process every delivery"]],
    order: [["check", "skip a webhook older than the last one applied"], ["arrival", "apply webhooks in arrival order"]],
    move: [["id", "follow the issue by its id"], ["key", "follow the issue by its key"]],
    merge: [["union", "merge votes as a union of voters"], ["sum", "merge votes by adding the counts"]],
    comments: [["public", "sync only comments marked public"], ["all", "sync every comment"]]
  };
  const LABEL = { conflict: "Edits in both places", dedupe: "Duplicate webhooks", order: "Late webhooks", move: "Moved issues", merge: "Merged requests", comments: "Comments" };
  const REF = { conflict: "latest", dedupe: "on", order: "check", move: "id", merge: "union", comments: "public" };
  const RELEASES = {
    "Release A": { conflict: "latest", dedupe: "off", order: "arrival", move: "key", merge: "union", comments: "all" },
    "Release B": { conflict: "linear", dedupe: "on", order: "check", move: "id", merge: "sum", comments: "public" }
  };
  const custom = Object.assign({}, REF);
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function replay(c, o) {
    const s = c.start, voters = new Set(s.voters);
    const P = { status: TO_PORTAL[s.state], votes: voters.size, comments: [], changelog: 0, link: o.move === "id" ? s.id : s.key, editAt: -1 };
    const L = { key: s.key, state: s.state, archived: false, at: -1 };
    const seen = new Set(), log = [];
    let lastAt = -1;
    for (const e of c.events) {
      if (e.src === "portal") {
        if (e.type === "status") {
          P.status = e.status; P.editAt = e.at;
          if (e.at >= L.at) { L.state = TO_LINEAR[e.status]; L.at = e.at; }
          log.push(`portal: status set to ${e.status}, pushed to Linear`);
        } else if (e.type === "merge") {
          if (o.merge === "union") { e.voters.forEach((v) => voters.add(v)); P.votes = voters.size; } else P.votes += e.voters.length;
          log.push(`portal: "${e.from}" merged in, votes now ${P.votes}`);
        }
        continue;
      }
      // the mocked Linear API keeps the true state: the latest write by timestamp
      if (e.type === "state" && e.at >= L.at) { L.state = e.state; L.at = e.at; }
      if (e.type === "move") L.key = e.key;
      if (e.type === "archive") L.archived = true;
      if (o.dedupe === "on" && seen.has(e.d)) { log.push(`webhook ${e.d}: duplicate, skipped`); continue; }
      seen.add(e.d);
      if ((o.move === "id" ? e.id : e.key) !== P.link) { log.push(`webhook ${e.d}: no linked post for ${e.key}, ignored`); continue; }
      if (e.type === "state") {
        if (o.order === "check" && e.at < lastAt) { log.push(`webhook ${e.d}: older than the last applied, skipped`); continue; }
        lastAt = Math.max(lastAt, e.at);
        if (o.conflict === "latest" && P.editAt > e.at) { log.push(`webhook ${e.d}: portal edit is newer, skipped`); continue; }
        P.status = TO_PORTAL[e.state];
        if (e.state === "Done") P.changelog++;
        log.push(`webhook ${e.d}: portal status set to ${P.status}${e.state === "Done" ? ", changelog draft added" : ""}`);
      } else if (e.type === "archive") { P.status = "Closed"; log.push(`webhook ${e.d}: archived, portal status Closed`); }
      else if (e.type === "move") { log.push(`webhook ${e.d}: issue now ${e.key}`); }
      else if (e.type === "comment") {
        if (e.public || o.comments === "all") { P.comments.push(e); log.push(`webhook ${e.d}: comment shown on the portal`); }
        else log.push(`webhook ${e.d}: private comment kept in Linear`);
      }
    }
    return { portal: P.status, linear: L.key + " " + L.state + (L.archived ? " (archived)" : ""), votes: P.votes, comments: P.comments.length,
      leaked: P.comments.filter((x) => !x.public).length, changelog: P.changelog, shown: P.comments, log };
  }
  function grade(c, out) {
    const g = c.gold, issues = [];
    if (out.portal !== g.portal) issues.push({ cat: "drift", f: "portal", label: "Portal status" });
    if (out.linear !== g.linear) issues.push({ cat: "drift", f: "linear", label: "Linear issue" });
    if (out.votes !== g.votes) issues.push({ cat: out.votes > g.votes ? "double" : "drift", f: "votes", label: "Votes" });
    if (out.changelog !== g.changelog) issues.push({ cat: out.changelog > g.changelog && g.changelog > 0 ? "double" : "drift", f: "changelog", label: "Changelog drafts" });
    if (out.leaked) issues.push({ cat: "leak", f: "comments", label: "Private comment on the portal" });
    else if (out.comments !== g.comments) issues.push({ cat: out.comments > g.comments ? "double" : "drift", f: "comments", label: "Public comments" });
    return issues;
  }
  const runAll = (o) => CASES.map((c) => { const out = replay(c, o); return { c, out, issues: grade(c, out) }; });
  const API = { CASES, REF, RELEASES, replay, grade, runAll };
  if (typeof module === "object" && module) module.exports = API;

  const CAT = [["drift", "Drifted", "fields"], ["double", "Doubled", "fields"], ["leak", "Leaked", "private comments"]];
  const ROWS = [["portal", "Portal status"], ["linear", "Linear issue"], ["votes", "Votes"], ["comments", "Public comments"], ["changelog", "Changelog drafts"]];
  let ver = "Release A", sel = "E1";
  function draw() {
    $("pwj-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("pwj-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), I = R.flatMap((r) => r.issues), n = (k) => I.filter((i) => i.cat === k).length, ok = R.filter((r) => !r.issues.length).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("pwj-stats").innerHTML = st("Sequences ending in the right state", ok, ok === R.length ? "good" : "warn", "of " + R.length) + CAT.map(([k, l, s]) => st(l, n(k), n(k) ? "bad" : "good", s)).join("");
    const keys = (X) => new Set(X.flatMap((r) => r.issues.map((i) => r.c.id + "|" + i.f)));
    const was = keys(runAll(RELEASES["Release A"])), cur = keys(R), fx = [...was].filter((k) => !cur.has(k)).length, nw = [...cur].filter((k) => !was.has(k)).length;
    $("pwj-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fx} problem${fx === 1 ? "" : "s"} fixed, ${nw} new problem${nw === 1 ? "" : "s"}.`;
    $("pwj-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(r.c.title)}</b><div class="meta">${esc(r.c.tag)}</div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.length + " problem" + (r.issues.length > 1 ? "s" : "") : "state right"}</span></button>`).join("");
    const r = R.find((x) => x.c.id === sel), bad = new Map(r.issues.map((i) => [i.f, i]));
    const ev = (e) => (e.src === "portal" ? `${e.at} ms  portal ${e.type === "status" ? "status -> " + e.status : "merge \"" + e.from + "\" (" + e.voters.length + " voters)"}` : `${e.at} ms  webhook ${e.d} ${e.key} ${e.type}${e.state ? " -> " + e.state : ""}${e.type === "comment" ? (e.public ? " (public)" : " (private)") : ""}`);
    $("pwj-detail").innerHTML = `<div class="label">${r.c.id} ${esc(r.c.title)}, linked to ${esc(r.c.start.key)}, starts ${esc(r.c.start.state)} with ${r.c.start.voters.length} votes</div>
      <div class="pwj-side"><div><div class="small"><b>Events, in arrival order</b></div><pre class="mono small" style="white-space:pre-wrap">${esc(r.c.events.map(ev).join("\n"))}</pre></div>
      <div><div class="small"><b>What the sync did</b></div><pre class="mono small" style="white-space:pre-wrap">${esc(r.out.log.join("\n"))}</pre></div></div>
      <div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:440px"><thead><tr><th>End state</th><th>Should be</th><th>This release</th></tr></thead><tbody>${ROWS.map(([f, l]) => `<tr><td>${l}</td><td class="small">${esc(String(r.c.gold[f]))}</td><td class="small">${bad.has(f) ? `<span class="pill bad">${esc(String(r.out[f]))}</span>` : esc(String(r.out[f]))}</td></tr>`).join("")}</tbody></table></div>
      ${r.out.leaked ? `<p class="small"><span class="pill bad">Leaked</span> ${esc(r.out.shown.filter((x) => !x.public).map((x) => x.text).join(" "))}</p>` : ""}
      ${r.issues.length ? `<p class="small">${r.issues.map((i) => `<span class="pill bad">${esc(i.label)}: ${i.cat === "drift" ? "drifted" : i.cat === "double" ? "doubled" : "leaked"}</span>`).join(" ")}</p>` : '<p class="note">Portal and Linear both end in the expected state.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("pwj-custom").innerHTML = `<div class="label">Build your own sync rules</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="pwj-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("pwj-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; draw(); } };
    $("pwj-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); draw(); } };
    Object.keys(OPTIONS).forEach((k) => ($("pwj-c-" + k).onchange = () => { custom[k] = $("pwj-c-" + k).value; draw(); }));
    draw();
  });
})();
