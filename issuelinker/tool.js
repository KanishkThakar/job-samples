/* Two-way sync regression suite (demo). Eight invented cases, each a linked pair of records: a support ticket in a
   CRM and an engineering issue in an issue tracker. Each case replays timed events (notes, replies, edits on both
   sides, status changes, a custom workflow status, an issue moved to another team, a close from a commit message, a
   rate-limited burst) through a small sync engine, then compares the final state on both sides with a hand-marked
   expected state. Release settings change how the engine behaves. All records are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const LAG = 3; // seconds between a change on one side and the sync call to the other side

  // Tracker status to CRM ticket stage. Anything not listed is a custom workflow status.
  const STAGE = { "Todo": "Waiting on engineering", "In Progress": "Waiting on engineering", "Done": "Closed", "Canceled": "Closed" };
  const base = (tickets, issue, comments) => ({ tickets: tickets.map((id) => ({ id, stage: "Waiting on engineering", link: issue })), issues: [{ key: issue, status: "Todo" }], comments: comments || [] });

  const CASES = [
    { id: "C1", tag: "plain one-way update", title: "A note on the ticket reaches the issue", init: base(["T-9301"], "ENG-901"),
      events: [{ t: 5, type: "comment", side: "crm", ticket: "T-9301", cid: "n1", text: "Customer sees the error on every login." }],
      expect: { tickets: { "T-9301": { stage: "Waiting on engineering", comments: [["n1", "Customer sees the error on every login."]] } }, issues: { "ENG-901": { status: "Todo", comments: [["n1", "Customer sees the error on every login."]] } }, notified: 0 } },
    { id: "C2", tag: "plain one-way update", title: "A reply and a status change on the issue reach the ticket", init: base(["T-9302"], "ENG-902"),
      events: [{ t: 5, type: "comment", side: "trk", issue: "ENG-902", cid: "r1", text: "Fix is in review." }, { t: 8, type: "status", issue: "ENG-902", status: "In Progress", actor: "person" }],
      expect: { tickets: { "T-9302": { stage: "Waiting on engineering", comments: [["r1", "Fix is in review."]] } }, issues: { "ENG-902": { status: "In Progress", comments: [["r1", "Fix is in review."]] } }, notified: 0 } },
    { id: "C3", tag: "edits on both sides", title: "The same note is edited on both sides two seconds apart", init: base(["T-9303"], "ENG-903", [["n1", "Export fails for files over 5 MB."]]),
      events: [{ t: 10, type: "comment", side: "crm", ticket: "T-9303", cid: "n1", text: "Export fails for files over 5 MB on the web app." }, { t: 12, type: "comment", side: "trk", issue: "ENG-903", cid: "n1", text: "Export fails for files over 5 MB; fix in progress." }],
      expect: { tickets: { "T-9303": { stage: "Waiting on engineering", comments: [["n1", "Export fails for files over 5 MB; fix in progress."]] } }, issues: { "ENG-903": { status: "Todo", comments: [["n1", "Export fails for files over 5 MB; fix in progress."]] } }, notified: 0 } },
    { id: "C4", tag: "custom status", title: "The issue moves to a custom workflow status, In QA", init: base(["T-9304"], "ENG-904"),
      events: [{ t: 5, type: "status", issue: "ENG-904", status: "In QA", actor: "person" }],
      expect: { tickets: { "T-9304": { stage: "Waiting on engineering", comments: [] } }, issues: { "ENG-904": { status: "In QA", comments: [] } }, notified: 0 } },
    { id: "C5", tag: "issue moved", title: "The issue moves to another team, then support adds a note", init: base(["T-9305"], "ENG-905"),
      events: [{ t: 5, type: "move", issue: "ENG-905", to: "PLT-41" }, { t: 10, type: "comment", side: "crm", ticket: "T-9305", cid: "n1", text: "Customer can reproduce it on the tablet app." }],
      expect: { tickets: { "T-9305": { stage: "Waiting on engineering", comments: [["n1", "Customer can reproduce it on the tablet app."]] } }, issues: { "PLT-41": { status: "Todo", comments: [["n1", "Customer can reproduce it on the tablet app."]] } }, notified: 0 } },
    { id: "C6", tag: "closed by commit", title: "A commit message \u2018fixes ENG-906\u2019 closes the issue", init: base(["T-9306"], "ENG-906"),
      events: [{ t: 5, type: "status", issue: "ENG-906", status: "Done", actor: "commit" }],
      expect: { tickets: { "T-9306": { stage: "Closed", comments: [] } }, issues: { "ENG-906": { status: "Done", comments: [] } }, notified: 1 } },
    { id: "C7", tag: "rate limit and retry", title: "Three notes in a burst hit a rate limit; one write lands before the error", init: base(["T-9307"], "ENG-907"),
      limit: { from: 20, to: 30, landed: ["n2"] },
      events: [{ t: 18, type: "comment", side: "crm", ticket: "T-9307", cid: "n1", text: "Second customer reports it." }, { t: 19, type: "comment", side: "crm", ticket: "T-9307", cid: "n2", text: "Log file attached on the ticket." }, { t: 20, type: "comment", side: "crm", ticket: "T-9307", cid: "n3", text: "Workaround: clear the cache." }],
      expect: { tickets: { "T-9307": { stage: "Waiting on engineering", comments: [["n1", "Second customer reports it."], ["n2", "Log file attached on the ticket."], ["n3", "Workaround: clear the cache."]] } }, issues: { "ENG-907": { status: "Todo", comments: [["n1", "Second customer reports it."], ["n2", "Log file attached on the ticket."], ["n3", "Workaround: clear the cache."]] } }, notified: 0 } },
    { id: "C8", tag: "plain one-way update", title: "Two tickets linked to one issue; the issue is done", init: base(["T-9308", "T-9309"], "ENG-908"),
      events: [{ t: 5, type: "status", issue: "ENG-908", status: "Done", actor: "person" }],
      expect: { tickets: { "T-9308": { stage: "Closed", comments: [] }, "T-9309": { stage: "Closed", comments: [] } }, issues: { "ENG-908": { status: "Done", comments: [] } }, notified: 2 } },
  ];

  const OPTIONS = {
    conflict: [["arrival", "apply each sync in arrival order"], ["latest", "keep the latest edit by timestamp"]],
    unknown: [["closed", "treat it as done and close the ticket"], ["hold", "leave the ticket stage as it is"]],
    link: [["key", "the issue key, such as ENG-905"], ["uid", "a stable internal issue id"]],
    actor: [["people", "only changes made by people"], ["all", "every change, including commits"]],
    retry: [["none", "drop the failed calls"], ["nokey", "resend every call once the limit clears"], ["idem", "resend with an idempotency key"]],
  };
  const LABEL = { conflict: "Edits to one note on both sides", unknown: "Unmapped tracker status", link: "Link stored by", actor: "Status changes synced", retry: "Calls refused by a rate limit" };
  const RELEASES = {
    "Release 1": { conflict: "arrival", unknown: "closed", link: "uid", actor: "people", retry: "idem" },
    "Release 2": { conflict: "latest", unknown: "hold", link: "uid", actor: "all", retry: "nokey" },
  };

  // The sync engine.
  function simulate(c, cfg) {
    let uidSeq = 0, newKey = 950;
    const tickets = {}, issues = [], log = [];
    c.init.issues.forEach((i) => issues.push({ uid: ++uidSeq, key: i.key, status: i.status, comments: [] }));
    c.init.tickets.forEach((t) => (tickets[t.id] = { stage: t.stage, comments: [], ref: cfg.link === "uid" ? issues.find((i) => i.key === t.link).uid : t.link }));
    c.init.comments.forEach(([cid, text]) => { Object.values(tickets).forEach((t) => t.comments.push({ cid, text, ts: 0 })); issues.forEach((i) => i.comments.push({ cid, text, ts: 0 })); });
    let notified = 0, seq = 0;
    const queue = c.events.map((e) => Object.assign({ seq: seq++ }, e));
    const push = (op) => queue.push(Object.assign({ seq: seq++ }, op));
    const findIssue = (ref) => issues.find((i) => (cfg.link === "uid" ? i.uid === ref : i.key === ref));
    const write = (list, cid, text, ts, dup) => {
      const ex = list.find((x) => x.cid === cid);
      if (ex && !dup) { if (cfg.conflict === "arrival" || ts >= ex.ts) { ex.text = text; ex.ts = ts; } }
      else list.push({ cid, text, ts });
    };
    const linked = (issue) => Object.keys(tickets).filter((id) => findIssue(tickets[id].ref) === issue);
    while (queue.length) {
      queue.sort((a, b) => a.t - b.t || a.seq - b.seq);
      const e = queue.shift();
      if (e.type === "comment" && e.side === "crm") { write(tickets[e.ticket].comments, e.cid, e.text, e.t); push({ t: e.t + LAG, type: "toTrk", ticket: e.ticket, cid: e.cid, text: e.text, ts: e.t }); log.push(`${e.t}s CRM note ${e.cid} on ${e.ticket}`); }
      else if (e.type === "comment" && e.side === "trk") { const i = issues.find((x) => x.key === e.issue); write(i.comments, e.cid, e.text, e.t); linked(i).forEach((tid) => push({ t: e.t + LAG, type: "toCrm", ticket: tid, cid: e.cid, text: e.text, ts: e.t })); log.push(`${e.t}s tracker comment ${e.cid} on ${e.issue}`); }
      else if (e.type === "move") { issues.find((x) => x.key === e.issue).key = e.to; log.push(`${e.t}s ${e.issue} moved to another team as ${e.to}`); }
      else if (e.type === "status") {
        const i = issues.find((x) => x.key === e.issue); i.status = e.status; log.push(`${e.t}s ${e.issue} set to ${e.status} by ${e.actor === "commit" ? "a commit message" : "a person"}`);
        if (e.actor === "person" || cfg.actor === "all") linked(i).forEach((tid) => push({ t: e.t + LAG, type: "stage", ticket: tid, status: e.status }));
      } else if (e.type === "toCrm") write(tickets[e.ticket].comments, e.cid, e.text, e.ts);
      else if (e.type === "stage") {
        const tk = tickets[e.ticket], st = STAGE[e.status] || (cfg.unknown === "closed" ? "Closed" : tk.stage);
        if (st === "Closed" && tk.stage !== "Closed") notified++;
        tk.stage = st;
      } else if (e.type === "toTrk") {
        const L = c.limit, limited = L && e.t >= L.from && e.t <= L.to && !e.retry;
        let i = findIssue(tickets[e.ticket].ref);
        if (!i) { i = { uid: ++uidSeq, key: "ENG-" + newKey++, status: "Todo", comments: [] }; issues.push(i); tickets[e.ticket].ref = cfg.link === "uid" ? i.uid : i.key; log.push(`${e.t}s no issue found for the stored link; a new issue ${i.key} was created`); }
        if (limited) {
          if (L.landed.includes(e.cid)) write(i.comments, e.cid, e.text, e.ts);
          log.push(`${e.t}s sync of ${e.cid} refused with a rate-limit error${L.landed.includes(e.cid) ? " after the write had landed" : ""}`);
          if (cfg.retry !== "none") push(Object.assign({}, e, { t: L.to + 1, retry: true }));
        } else if (e.retry && cfg.retry === "idem") { if (!i.comments.some((x) => x.cid === e.cid)) write(i.comments, e.cid, e.text, e.ts); }
        else write(i.comments, e.cid, e.text, e.ts, !!e.retry);
      }
    }
    return { tickets, issues, notified, log };
  }

  function compare(c, r) {
    const out = [];
    const cmp = (where, got, want) => {
      want.forEach(([cid, text]) => {
        const g = got.filter((x) => x.cid === cid);
        if (!g.length) out.push({ type: "lost", d: `${where}: note ${cid} is missing` });
        else if (g[0].text !== text) out.push({ type: "diverged", d: `${where}: note ${cid} shows \u2018${g[0].text}\u2019` });
        if (g.length > 1) out.push({ type: "duplicate", d: `${where}: note ${cid} appears ${g.length} times` });
      });
    };
    Object.entries(c.expect.tickets).forEach(([id, w]) => {
      const t = r.tickets[id];
      if (t.stage !== w.stage) out.push({ type: "status", d: `ticket ${id} is at ${t.stage}, expected ${w.stage}` });
      cmp("ticket " + id, t.comments, w.comments);
    });
    const wantIssues = Object.keys(c.expect.issues);
    if (r.issues.length > wantIssues.length) out.push({ type: "duplicate", d: `${r.issues.length} issues exist, expected ${wantIssues.length}` });
    Object.entries(c.expect.issues).forEach(([key, w]) => {
      const i = r.issues.find((x) => x.key === key);
      if (i.status !== w.status) out.push({ type: "status", d: `issue ${key} is ${i.status}, expected ${w.status}` });
      cmp("issue " + key, i.comments, w.comments);
    });
    if (r.notified !== c.expect.notified) out.push({ type: "told", d: `customers told the fix shipped: ${r.notified}, expected ${c.expect.notified}` });
    return out;
  }
  const TYPE = { lost: "Lost notes", diverged: "Notes that differ by side", status: "Wrong statuses", duplicate: "Duplicates", told: "Customer updates wrong" };
  function runAll(cfg) {
    const rows = CASES.map((c) => { const r = simulate(c, cfg); return { c, r, issues: compare(c, r) }; });
    const byType = {}; Object.keys(TYPE).forEach((k) => (byType[k] = 0));
    rows.forEach((x) => x.issues.forEach((i) => byType[i.type]++));
    return { rows, pass: rows.filter((x) => !x.issues.length).length, byType };
  }

  let ver = "Release 1", onlyBad = false;
  const custom = Object.assign({}, RELEASES["Release 2"]);
  const side = (title, lines) => `<div class="isx-col"><div class="label">${title}</div>${lines.map((l) => `<div class="small mono" style="margin:3px 0">${esc(l)}</div>`).join("")}</div>`;
  const notes = (list) => (list.length ? list.map(([cid, text]) => `  ${cid}: ${text}`) : ["  no notes"]);
  function render() {
    const cfg = ver === "Custom" ? custom : RELEASES[ver], s = runAll(cfg), b = runAll(RELEASES["Release 1"]);
    $("isx-tabs").innerHTML = Object.keys(RELEASES).concat(["Custom"]).map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("isx-custom").style.display = ver === "Custom" ? "" : "none";
    $("isx-cfg").innerHTML = `<div class="label">Settings in ${esc(ver)}</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${Object.keys(OPTIONS).map((k) => `<li>${LABEL[k]}: ${esc(OPTIONS[k].find((o) => o[0] === cfg[k])[1])}</li>`).join("")}</ul>`;
    $("isx-stats").innerHTML = `<div class="card"><div class="label">Cases with the expected final state</div><div class="stat">${s.pass}<small> of ${CASES.length}</small></div></div>` + Object.keys(TYPE).map((k) => `<div class="card"><div class="label">${TYPE[k]}</div><div class="stat">${s.byType[k]}</div></div>`).join("");
    const fixed = s.rows.filter((x, i) => !x.issues.length && b.rows[i].issues.length).map((x) => x.c.id), broke = s.rows.filter((x, i) => x.issues.length && !b.rows[i].issues.length).map((x) => x.c.id);
    $("isx-reg").textContent = ver === "Release 1" ? "Baseline release: later releases are compared with it." : `Compared with Release 1: fixed ${fixed.join(", ") || "none"}; newly failing ${broke.join(", ") || "none"}.`;
    $("isx-list").innerHTML = s.rows.filter((x) => !onlyBad || x.issues.length).map(({ c, r, issues }) => {
      const want = [].concat(...Object.entries(c.expect.tickets).map(([id, w]) => [`CRM ticket ${id}: ${w.stage}`].concat(notes(w.comments))), ...Object.entries(c.expect.issues).map(([k, w]) => [`Tracker issue ${k}: ${w.status}`].concat(notes(w.comments))), [`Customers told: ${c.expect.notified}`]);
      const got = [].concat(...Object.entries(r.tickets).map(([id, t]) => [`CRM ticket ${id}: ${t.stage}`].concat(notes(t.comments.map((x) => [x.cid, x.text])))), ...r.issues.map((i) => [`Tracker issue ${i.key}: ${i.status}`].concat(notes(i.comments.map((x) => [x.cid, x.text])))), [`Customers told: ${r.notified}`]);
      return `<div class="card case" style="margin-bottom:12px"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${c.id} \u00b7 ${esc(c.title)}</b><span><span class="pill info">${esc(c.tag)}</span> <span class="pill ${issues.length ? "bad" : "good"}">${issues.length ? "fails" : "passes"}</span></span></div>
        <details style="margin-top:6px"><summary class="small">Event log (${r.log.length} entries)</summary>${r.log.map((l) => `<div class="small mono">${esc(l)}</div>`).join("")}</details>
        <div class="isx-sbs">${side("Expected final state", want)}${side("Final state after sync", got)}</div>
        ${issues.length ? `<ul class="small" style="margin:8px 0 0;padding-left:18px">${issues.map((i) => `<li><span class="pill bad">${TYPE[i.type]}</span> ${esc(i.d)}</li>`).join("")}</ul>` : ""}</div>`;
    }).join("") || '<p class="note">Every case ends in the expected state.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("isx-custom").innerHTML = `<div class="label">Build your own sync settings</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="isx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    Object.keys(OPTIONS).forEach((k) => ($("isx-c-" + k).onchange = () => { custom[k] = $("isx-c-" + k).value; render(); }));
    $("isx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("isx-filter").onchange = () => { onlyBad = $("isx-filter").value === "bad"; render(); };
    render();
  });
})();
