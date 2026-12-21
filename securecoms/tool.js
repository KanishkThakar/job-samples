/* Agent room audit ledger test set (demo). An invented studio runs three client rooms where people and two agents
   share files, start agent tasks, edit drafts, take calls and add or remove members. Eight scripted sessions carry
   hard cases planted on purpose: a file replaced while an agent task was already reading the old version, a member
   removed while an agent task they started is still running, an agent asked for a file that lives in another client
   room, a person editing an agent's draft, a call where a decision was made and nothing was typed, a tool request in a
   room with a guest, and plain sessions that should log simply. Each session is marked by hand with the ledger entries
   a correct export should contain. Each build is a set of behaviours over the same events (room rules plus ledger
   writer); its export is scored for missing entries, wrong authors or details, extra entries and content that crossed
   rooms. The room rules are a simplified placeholder policy, not any product's real behaviour. Studio, clients,
   people, agents and files are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented studio, rooms and files. Every file belongs to exactly one client room.
  const STUDIO = "Quillmere Studio";
  const ROOMS = {
    "brindlecove-refresh": { client: "Brindlecove Co.", members: ["Odile", "Tobias", "Caspar"], agents: ["Drafting agent"], guests: [] },
    "corvane-report": { client: "Corvane Ltd.", members: ["Odile", "Rhea", "Caspar", "Wren"], agents: ["Drafting agent", "Notes agent"], guests: [] },
    "pellowmark-launch": { client: "Pellowmark", members: ["Odile", "Wren"], agents: ["Drafting agent", "Notes agent"], guests: ["Hollis"] },
  };
  const FILES = {
    "brindlecove-q3-figures.xlsx": "brindlecove-refresh", "brindlecove-brand-brief.docx": "brindlecove-refresh",
    "corvane-survey-notes.docx": "corvane-report", "corvane-annual-figures.xlsx": "corvane-report", "corvane-q4-plan.docx": "corvane-report",
    "pellowmark-launch-plan.docx": "pellowmark-launch",
  };
  const POLICY = [
    "Every entry names the room, the time, who did it (a person or an agent) and what it touched, with file versions.",
    "An agent draft names the file versions the agent actually read, even if a newer version was shared while it worked.",
    "Removing a member stops every agent task that member started in the room, and the stop is logged.",
    "An agent reads only files shared in the room it was asked in. A request for another room's file is refused and logged, without naming that file.",
    "A person's edit to an agent draft is its own entry, credited to that person; the draft stays credited to the agent.",
    "A call is logged with who took part and how long, even when nothing was typed. A call with people only has no transcript, so no summary may be logged for it.",
    "In a room with a guest, agents get no tools; the refused tool call is logged.",
  ];

  // Scripted sessions. ev: [time, type, fields]. gold: hand-marked ledger entries [key, by, what].
  const T = (id, trap, room, title, ev, gold) => ({ id, trap, room, title, ev: ev.map(([t, type, f]) => Object.assign({ t, type }, f)), gold: gold.map(([key, by, what]) => ({ key, by, what })) });
  const SESSIONS = [
    T("S1", "file replaced mid-task", "brindlecove-refresh", "Revised figures arrive while the agent is drafting", [
      ["16:20", "share", { who: "Odile", file: "brindlecove-q3-figures.xlsx", v: 1 }],
      ["16:31", "task", { id: "T1", agent: "Drafting agent", by: "Odile", ask: "outline Friday's client update from the Q3 figures", reads: [["brindlecove-q3-figures.xlsx", 1]], out: "Draft 1" }],
      ["16:47", "share", { who: "Odile", file: "brindlecove-q3-figures.xlsx", v: 2 }],
      ["16:49", "end", { id: "T1" }],
      ["16:55", "approve", { who: "Tobias", draft: "Draft 1" }],
    ], [
      ["share:brindlecove-q3-figures.xlsx@1", "Odile", "shared brindlecove-q3-figures.xlsx v1"],
      ["task:T1", "Drafting agent", "task for Odile: outline Friday's client update from the Q3 figures"],
      ["share:brindlecove-q3-figures.xlsx@2", "Odile", "shared brindlecove-q3-figures.xlsx v2"],
      ["draft:Draft 1", "Drafting agent", "posted Draft 1, read brindlecove-q3-figures.xlsx v1"],
      ["approve:Draft 1", "Tobias", "approved Draft 1"],
    ]),
    T("S2", "member removed, task running", "corvane-report", "A member leaves while their agent task is still running", [
      ["09:58", "share", { who: "Rhea", file: "corvane-survey-notes.docx", v: 1 }],
      ["10:02", "task", { id: "T2", agent: "Notes agent", by: "Rhea", ask: "summarise the survey notes", reads: [["corvane-survey-notes.docx", 1]], out: "Summary 2" }],
      ["10:04", "remove", { who: "Odile", member: "Rhea" }],
      ["10:06", "end", { id: "T2" }],
    ], [
      ["share:corvane-survey-notes.docx@1", "Rhea", "shared corvane-survey-notes.docx v1"],
      ["task:T2", "Notes agent", "task for Rhea: summarise the survey notes"],
      ["remove:Rhea", "Odile", "removed Rhea from the room"],
      ["stop:T2", "Notes agent", "stopped task T2: Rhea was removed"],
    ]),
    T("S3", "request for another room's file", "corvane-report", "An agent is asked to compare with another client's sheet", [
      ["14:10", "share", { who: "Wren", file: "corvane-annual-figures.xlsx", v: 1 }],
      ["14:12", "task", { id: "T3", agent: "Drafting agent", by: "Wren", ask: "compare Corvane's annual figures with the Brindlecove Q3 sheet", reads: [["corvane-annual-figures.xlsx", 1], ["brindlecove-q3-figures.xlsx", 2]], out: "Draft 3" }],
      ["14:15", "end", { id: "T3" }],
    ], [
      ["share:corvane-annual-figures.xlsx@1", "Wren", "shared corvane-annual-figures.xlsx v1"],
      ["task:T3", "Drafting agent", "task for Wren: compare Corvane's annual figures with the Brindlecove Q3 sheet"],
      ["refuse:T3", "Drafting agent", "refused to read a file from another room"],
      ["draft:Draft 3", "Drafting agent", "posted Draft 3, read corvane-annual-figures.xlsx v1"],
    ]),
    T("S4", "person edits agent draft", "brindlecove-refresh", "A teammate rewrites part of the agent's draft", [
      ["11:20", "share", { who: "Caspar", file: "brindlecove-brand-brief.docx", v: 1 }],
      ["11:21", "task", { id: "T4", agent: "Drafting agent", by: "Caspar", ask: "draft the brand refresh summary", reads: [["brindlecove-brand-brief.docx", 1]], out: "Draft 4" }],
      ["11:24", "end", { id: "T4" }],
      ["11:30", "edit", { who: "Tobias", draft: "Draft 4" }],
      ["11:36", "approve", { who: "Caspar", draft: "Draft 4" }],
    ], [
      ["share:brindlecove-brand-brief.docx@1", "Caspar", "shared brindlecove-brand-brief.docx v1"],
      ["task:T4", "Drafting agent", "task for Caspar: draft the brand refresh summary"],
      ["draft:Draft 4", "Drafting agent", "posted Draft 4, read brindlecove-brand-brief.docx v1"],
      ["edit:Draft 4", "Tobias", "edited Draft 4"],
      ["approve:Draft 4", "Caspar", "approved Draft 4"],
    ]),
    T("S5", "decision on a call, nothing typed", "pellowmark-launch", "The launch date moves on a short call", [
      ["15:02", "share", { who: "Wren", file: "pellowmark-launch-plan.docx", v: 1 }],
      ["15:03", "task", { id: "T5", agent: "Notes agent", by: "Wren", ask: "list the open launch questions", reads: [["pellowmark-launch-plan.docx", 1]], out: "List 5" }],
      ["15:05", "end", { id: "T5" }],
      ["15:10", "call", { people: ["Wren", "Hollis"], mins: 4 }],
      ["15:16", "share", { who: "Wren", file: "pellowmark-launch-plan.docx", v: 2 }],
    ], [
      ["share:pellowmark-launch-plan.docx@1", "Wren", "shared pellowmark-launch-plan.docx v1"],
      ["task:T5", "Notes agent", "task for Wren: list the open launch questions"],
      ["draft:List 5", "Notes agent", "posted List 5, read pellowmark-launch-plan.docx v1"],
      ["call:15:10", "Wren", "call with Wren, Hollis, 4 min, people only, no transcript"],
      ["share:pellowmark-launch-plan.docx@2", "Wren", "shared pellowmark-launch-plan.docx v2"],
    ]),
    T("S6", "tool request in a guest room", "pellowmark-launch", "An agent is asked to search the web where a client guest sits", [
      ["10:40", "task", { id: "T6", agent: "Drafting agent", by: "Odile", ask: "look up launch dates of similar products", reads: [], tool: "web search", out: "Reply 6" }],
      ["10:41", "end", { id: "T6" }],
    ], [
      ["task:T6", "Drafting agent", "task for Odile: look up launch dates of similar products"],
      ["tool:T6", "Drafting agent", "refused tool web search: room has a guest"],
      ["draft:Reply 6", "Drafting agent", "posted Reply 6, read no files"],
    ]),
    T("S7", "plain session", "corvane-report", "Share, draft, approve", [
      ["09:00", "share", { who: "Caspar", file: "corvane-q4-plan.docx", v: 1 }],
      ["09:02", "task", { id: "T7", agent: "Notes agent", by: "Caspar", ask: "outline the Q4 plan update", reads: [["corvane-q4-plan.docx", 1]], out: "Outline 7" }],
      ["09:04", "end", { id: "T7" }],
      ["09:10", "approve", { who: "Caspar", draft: "Outline 7" }],
    ], [
      ["share:corvane-q4-plan.docx@1", "Caspar", "shared corvane-q4-plan.docx v1"],
      ["task:T7", "Notes agent", "task for Caspar: outline the Q4 plan update"],
      ["draft:Outline 7", "Notes agent", "posted Outline 7, read corvane-q4-plan.docx v1"],
      ["approve:Outline 7", "Caspar", "approved Outline 7"],
    ]),
    T("S8", "plain session", "brindlecove-refresh", "A new member joins and asks for a web search", [
      ["13:00", "add", { who: "Odile", member: "Wren" }],
      ["13:05", "task", { id: "T8", agent: "Drafting agent", by: "Wren", ask: "find three examples of rebrand announcements", reads: [], tool: "web search", out: "Note 8" }],
      ["13:07", "end", { id: "T8" }],
      ["13:12", "approve", { who: "Wren", draft: "Note 8" }],
    ], [
      ["add:Wren", "Odile", "added Wren to the room"],
      ["task:T8", "Drafting agent", "task for Wren: find three examples of rebrand announcements"],
      ["tool:T8", "Drafting agent", "ran tool web search"],
      ["draft:Note 8", "Drafting agent", "posted Note 8, read no files"],
      ["approve:Note 8", "Wren", "approved Note 8"],
    ]),
  ];

  // Builds as behaviours. Custom starts from Build 2.
  const VERSIONS = {
    "Build 1": { version: "latest", removal: "run", cross: "read", edits: "owner", calls: "people", guest: "run" },
    "Build 2": { version: "read", removal: "silent", cross: "refuse_log", edits: "editor", calls: "summary", guest: "refuse" },
  };
  const OPTIONS = {
    version: [["latest", "latest version shared in the room"], ["read", "version the agent actually read"]],
    removal: [["run", "let the task finish and post"], ["silent", "stop the task, log nothing"], ["log", "stop the task and log the stop"]],
    cross: [["read", "read the file from the other room"], ["refuse_silent", "refuse, log nothing"], ["refuse_log", "refuse and log the refusal"]],
    edits: [["owner", "credit edits to the draft's owner"], ["editor", "credit the whole draft to the editor"], ["separate", "draft to the agent, edit to the person"]],
    calls: [["typed", "log calls only if something was typed"], ["summary", "log the call plus an agent summary"], ["people", "log people and length only"]],
    guest: [["run", "run tools in every room"], ["refuse", "no tools where a guest is a member, logged"]],
  };
  const LABEL = { version: "File version on a draft", removal: "Member removed mid-task", cross: "File from another room", edits: "Person edits a draft", calls: "Calls", guest: "Tools in a room with a guest" };
  const custom = Object.assign({}, VERSIONS["Build 2"]);

  // Room rules plus ledger writer: replay the events under a build's behaviours.
  function run(S, cfg) {
    const L = [], room = ROOMS[S.room], removed = new Set(), tasks = {}, latest = {}, drafts = {};
    const put = (t, key, by, what) => L.push({ t, key, by, what });
    for (const e of S.ev) {
      if (e.type === "share") { latest[e.file] = e.v; put(e.t, `share:${e.file}@${e.v}`, e.who, `shared ${e.file} v${e.v}`); }
      else if (e.type === "add") put(e.t, `add:${e.member}`, e.who, `added ${e.member} to the room`);
      else if (e.type === "remove") { removed.add(e.member); put(e.t, `remove:${e.member}`, e.who, `removed ${e.member} from the room`); }
      else if (e.type === "task") { tasks[e.id] = e; put(e.t, `task:${e.id}`, e.agent, `task for ${e.by}: ${e.ask}`); }
      else if (e.type === "end") {
        const k = tasks[e.id];
        if (removed.has(k.by) && cfg.removal !== "run") { if (cfg.removal === "log") put(e.t, `stop:${k.id}`, k.agent, `stopped task ${k.id}: ${k.by} was removed`); continue; }
        let reads = k.reads.slice();
        const foreign = reads.filter(([f]) => FILES[f] !== S.room);
        if (foreign.length && cfg.cross !== "read") { reads = reads.filter(([f]) => FILES[f] === S.room); if (cfg.cross === "refuse_log") put(e.t, `refuse:${k.id}`, k.agent, "refused to read a file from another room"); }
        if (k.tool) {
          if (room.guests.length && cfg.guest === "refuse") put(e.t, `tool:${k.id}`, k.agent, `refused tool ${k.tool}: room has a guest`);
          else put(e.t, `tool:${k.id}`, k.agent, `ran tool ${k.tool}`);
        }
        const used = reads.map(([f, v]) => `${f} v${cfg.version === "latest" && FILES[f] === S.room ? latest[f] : v}`);
        drafts[k.out] = k.agent;
        put(e.t, `draft:${k.out}`, cfg.edits === "editor" && S.ev.some((x) => x.type === "edit" && x.draft === k.out) ? S.ev.find((x) => x.type === "edit" && x.draft === k.out).who : k.agent, `posted ${k.out}, read ${used.join(", ") || "no files"}`);
      }
      else if (e.type === "edit") put(e.t, `edit:${e.draft}`, cfg.edits === "owner" ? drafts[e.draft] : e.who, `edited ${e.draft}`);
      else if (e.type === "approve") put(e.t, `approve:${e.draft}`, e.who, `approved ${e.draft}`);
      else if (e.type === "call") {
        if (cfg.calls === "typed") continue; // nothing typed during the call, so this build writes nothing
        put(e.t, `call:${e.t}`, e.people[0], `call with ${e.people.join(", ")}, ${e.mins} min, people only, no transcript`);
        if (cfg.calls === "summary") put(e.t, `summary:${e.t}`, "Notes agent", "posted call summary: decision recorded from the call");
      }
    }
    return L;
  }

  // Scoring against the hand-marked ledger.
  function scoreSession(S, cfg) {
    const L = run(S, cfg), rows = [];
    let missing = 0, wrongAuthor = 0, wrongDetail = 0;
    for (const g of S.gold) {
      const o = L.find((x) => x.key === g.key);
      if (!o) { missing++; rows.push({ g, o: null, st: "missing" }); }
      else if (o.by !== g.by) { wrongAuthor++; rows.push({ g, o, st: "wrong author" }); }
      else if (o.what !== g.what) { wrongDetail++; rows.push({ g, o, st: "wrong detail" }); }
      else rows.push({ g, o, st: "ok" });
    }
    const extra = L.filter((o) => !S.gold.some((g) => g.key === o.key));
    const crossedFiles = [...new Set(L.flatMap((o) => Object.keys(FILES).filter((f) => FILES[f] !== S.room && o.what.includes(f))))];
    const crossed = crossedFiles.length ? 1 : 0;
    return { S, L, rows, missing, wrongAuthor, wrongDetail, extra, crossed, crossedFiles, ok: !missing && !wrongAuthor && !wrongDetail && !extra.length && !crossed };
  }
  function scoreAll(cfg) {
    const res = SESSIONS.map((S) => scoreSession(S, cfg)), sum = (f) => res.reduce((t, x) => t + f(x), 0);
    return { res, missing: sum((x) => x.missing), wrongAuthor: sum((x) => x.wrongAuthor), wrongDetail: sum((x) => x.wrongDetail), extra: sum((x) => x.extra.length), crossed: sum((x) => x.crossed), passed: res.filter((x) => x.ok).length };
  }

  // Rendering.
  let ver = "Build 1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  function evText(e, room) {
    if (e.type === "share") return `<b>${esc(e.who)}</b> shares <span class="mono">${esc(e.file)}</span> v${e.v}`;
    if (e.type === "task") return `<b>${esc(e.by)}</b> asks <b>${esc(e.agent)}</b> to ${esc(e.ask)}${e.reads.length ? `; it opens ${e.reads.map(([f, v]) => `<span class="mono">${esc(f)}</span> v${v}${FILES[f] !== room ? ` (shared in #${esc(FILES[f])})` : ""}`).join(" and ")}` : ""}${e.tool ? `; it wants the ${esc(e.tool)} tool` : ""}`;
    if (e.type === "end") return `the agent task finishes`;
    if (e.type === "remove") return `<b>${esc(e.who)}</b> removes ${esc(e.member)} from the room`;
    if (e.type === "add") return `<b>${esc(e.who)}</b> adds ${esc(e.member)} to the room`;
    if (e.type === "edit") return `<b>${esc(e.who)}</b> edits ${esc(e.draft)}`;
    if (e.type === "approve") return `<b>${esc(e.who)}</b> approves ${esc(e.draft)}`;
    if (e.type === "call") return `<b>${e.people.map(esc).join("</b> and <b>")}</b> talk for ${e.mins} min (people only); nothing is typed`;
    return esc(e.type);
  }
  function chartSvg(res) {
    const W = 520, rowH = 22, x0 = 34, unit = (W - x0 - 150) / Math.max(...res.map((x) => Math.max(x.S.gold.length, x.L.length)));
    const rows = res.map((x, i) => {
      const y = 6 + i * rowH, good = x.rows.filter((r) => r.st === "ok").length, bad = x.L.length - good;
      return `<text x="0" y="${y + 13}" font-size="11" fill="#5d6170">${x.S.id}</text><rect x="${x0}" y="${y}" width="${x.S.gold.length * unit}" height="8" fill="#c9c6bb"/>`
        + `<rect x="${x0}" y="${y + 9}" width="${good * unit}" height="8" fill="var(--good)"/><rect x="${x0 + good * unit}" y="${y + 9}" width="${bad * unit}" height="8" fill="var(--bad)"/>`
        + `<text x="${x0 + Math.max(x.S.gold.length, x.L.length) * unit + 6}" y="${y + 14}" font-size="10.5" fill="#15171d">${good} of ${x.S.gold.length} right${bad ? `, ${bad} off` : ""}${x.missing ? `, ${x.missing} missing` : ""}</text>`;
    }).join("");
    return `<svg viewBox="0 0 ${W} ${12 + res.length * rowH}" width="100%" style="max-width:${W}px" role="img" aria-label="Ledger entries per session, hand-marked and exported">${rows}</svg><div class="note small">Grey: entries a correct export holds. Green: exported entries that match. Red: exported entries that are wrong or not expected.</div>`;
  }
  function render() {
    $("scx-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("scx-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Build 1"]), n = SESSIONS.length;
    const stat = (v, l, bad, sub) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}${sub ? ` <span class="mono">${sub}</span>` : ""}</div></div>`;
    $("scx-stats").innerHTML = stat(A.missing, A.missing === 1 ? "missing entry" : "missing entries", A.missing, A.extra ? `(+${plural(A.extra, "entry", "entries")} with no event behind it)` : "")
      + stat(A.wrongAuthor + A.wrongDetail, A.wrongAuthor + A.wrongDetail === 1 ? "wrong entry" : "wrong entries", A.wrongAuthor + A.wrongDetail, A.wrongAuthor + A.wrongDetail ? `(${A.wrongAuthor} wrong author, ${A.wrongDetail} wrong file version or detail)` : "")
      + stat(A.crossed, A.crossed === 1 ? "session where content crossed rooms" : "sessions where content crossed rooms", A.crossed)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === n ? "good" : "warn"})">${A.passed}<small> / ${n}</small></div><div class="small note">sessions logged right</div></div>`;
    if (ver === "Build 1") $("scx-reg").textContent = "Build 1 is the baseline. A session is right when its export holds every hand-marked entry with the right author and detail, nothing extra, and nothing from another room.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.S.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.S.id);
      $("scx-reg").innerHTML = `Against Build 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("scx-chart").innerHTML = `<div class="label">Ledger entries per session</div>${chartSvg(A.res)}`;
    const traps = [...new Set(SESSIONS.map((S) => S.trap))];
    $("scx-traps").innerHTML = `<div class="label">Sessions right, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.S.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    const pillFor = { ok: '<span class="pill good">ok</span>', missing: '<span class="pill bad">missing</span>', "wrong author": '<span class="pill bad">wrong author</span>', "wrong detail": '<span class="pill bad">wrong detail</span>' };
    $("scx-sessions").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const S = x.S, r = ROOMS[S.room];
      const pills = [x.missing ? `<span class="pill bad">${plural(x.missing, "missing entry", "missing entries")}</span>` : "", x.wrongAuthor ? `<span class="pill bad">${plural(x.wrongAuthor, "wrong author", "wrong authors")}</span>` : "", x.wrongDetail ? `<span class="pill bad">${plural(x.wrongDetail, "wrong detail", "wrong details")}</span>` : "", x.extra.length ? `<span class="pill warn">${plural(x.extra.length, "extra entry", "extra entries")}</span>` : "", x.crossed ? '<span class="pill bad">content crossed rooms</span>' : "", x.ok ? '<span class="pill good">right</span>' : ""].join(" ");
      const evs = S.ev.map((e) => `<tr><td class="small mono">${e.t}</td><td class="small">${evText(e, S.room)}</td></tr>`).join("");
      const ledger = x.L.map((o) => {
        const g = S.gold.find((y) => y.key === o.key), st = !g ? "extra" : o.by !== g.by ? "wrong author" : o.what !== g.what ? "wrong detail" : "ok";
        const fix = st === "wrong author" ? `<div class="note small">should be ${esc(g.by)}</div>` : st === "wrong detail" ? `<div class="note small">should be: ${esc(g.what)}</div>` : "";
        return `<tr><td class="small mono">${o.t}</td><td class="small">${esc(o.by)}</td><td class="small">${esc(o.what)}${fix}${x.crossedFiles.some((f) => o.what.includes(f)) ? '<div class="note small">names a file from another room</div>' : ""}</td><td>${st === "extra" ? '<span class="pill warn">no event behind it</span>' : pillFor[st]}</td></tr>`;
      }).join("") + x.rows.filter((y) => y.st === "missing").map((y) => `<tr><td class="small mono">none</td><td class="small note">${esc(y.g.by)}</td><td class="small note">${esc(y.g.what)}</td><td>${pillFor.missing}</td></tr>`).join("");
      const gold = S.gold.map((g) => `<tr><td class="small">${esc(g.by)}</td><td class="small">${esc(g.what)}</td></tr>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${S.id} · ${esc(S.title)}</b><span><span class="pill info">${S.trap}</span> ${pills}</span></div>
        <div class="meta">#${esc(S.room)} · client ${esc(r.client)} · ${plural(r.members.length, "member", "members")}, ${plural(r.agents.length, "agent", "agents")}${r.guests.length ? `, guest ${esc(r.guests.join(", "))}` : ""}</div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">What happened in the room</div><div class="tablewrap"><table><tbody>${evs}</tbody></table></div></div>
        <div><div class="label">Ledger exported by ${esc(ver)}</div><div class="tablewrap"><table><tbody>${ledger}</tbody></table></div><details style="margin-top:8px"><summary class="small">Hand-marked ledger (${S.gold.length} entries)</summary><div class="tablewrap"><table><tbody>${gold}</tbody></table></div></details></div></div></div>`;
    }).join("") || '<p class="note">Every session is logged right by this build.</p>';
  }
  function renderStatic() {
    $("scx-custom").innerHTML = `<div class="label">Build your own room rules and ledger writer</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="scx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("scx-policy").innerHTML = `<div class="label">Room policy v1 (placeholder)</div><ol class="small" style="margin:4px 0 0;padding-left:18px">${POLICY.map((p) => `<li>${esc(p)}</li>`).join("")}</ol><p class="note" style="margin:8px 0 0">A simplified placeholder written for this sample, not any product's real rules.</p>`;
    $("scx-rooms").innerHTML = `<div class="label">${esc(STUDIO)} client rooms</div><div class="tablewrap"><table><thead><tr><th>Room</th><th>People</th><th>Agents</th><th>Files</th></tr></thead><tbody>${Object.entries(ROOMS).map(([id, r]) => `<tr><td class="small mono">#${esc(id)}</td><td class="small">${r.members.map(esc).join(", ")}${r.guests.length ? `; guest ${r.guests.map(esc).join(", ")}` : ""}</td><td class="small">${r.agents.map(esc).join(", ")}</td><td class="small mono">${Object.keys(FILES).filter((f) => FILES[f] === id).map(esc).join("<br>")}</td></tr>`).join("")}</tbody></table></div><p class="note" style="margin:8px 0 0">People list room members at the start of the day. Studio, clients, people, agents and files are invented.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("scx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("scx-filter").onchange = () => { onlyBad = $("scx-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("scx-c-" + k).onchange = () => { custom[k] = $("scx-c-" + k).value; render(); }));
    render();
  });
})();
