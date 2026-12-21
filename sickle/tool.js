/* Email MCP agent action test set (demo). Three invented mailboxes on servers with different folder layouts (a
   label-style server, a folder-style server and a plain IMAP server with an INBOX. prefix) hold 16 messages. Eight
   agent requests carry hard cases planted on purpose: two accounts with a thread of the same subject, a thread that
   reached both accounts but was addressed to the work one, a tidy request that would archive a thread with an
   unanswered question, a forward whose quoted text carries an older date, an archived invoice in a folder that is not
   called Archive, an archive request on a label-style server, and plain requests. Each request is marked by hand with
   the right action and target (or the question to ask). Each connector release is a set of behaviours that turns a
   request into tool calls; the calls are scored for wrong mailboxes, wrong recipients and messages moved that should
   stay. Mailboxes, people and messages are invented; every address is on example.com. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented accounts, in the order list_accounts returns them. Folder names follow three common IMAP layouts.
  const TODAY = "2026-12-09";
  const ACCOUNTS = [
    { id: "home", addr: "ari.home@example.com", style: "label-style server", folders: ["INBOX", "[Mail]/All Mail", "[Mail]/Sent Mail"], archive: "[Mail]/All Mail" },
    { id: "studio", addr: "ari.studio@example.com", style: "folder-style server", folders: ["INBOX", "Archive", "Sent"], archive: "Archive" },
    { id: "club", addr: "ari.club@example.com", style: "plain IMAP, INBOX. prefix", folders: ["INBOX", "INBOX.Archive", "INBOX.Sent"], archive: "INBOX.Archive" },
  ];
  const ACC = Object.fromEntries(ACCOUNTS.map((a) => [a.id, a]));
  // Messages: [id, account, folder, thread, from name, from address, to, date, subject, body, extra]
  const M = (id, acct, folder, th, name, from, to, date, subject, body, x) => Object.assign({ id, acct, folder, th, name, from, to, date, subject, body }, x || {});
  const MSGS = [
    M("H1", "home", "INBOX", "kick-juno", "Juno Pell", "juno.pell@example.com", "ari.home@example.com", "2026-12-08", "Kickoff Thursday?", "Book club kickoff: does Thursday at 7 work for you?"),
    M("H2", "home", "INBOX", "lease", "Halvard Brisk", "halvard.brisk@example.com", "ari.studio@example.com (cc ari.home@example.com)", "2026-12-07", "Lease renewal form", "Please send the signed renewal form for the studio back by Friday."),
    M("H3", "home", "INBOX", "receipt", "Tamberlane Books", "receipts.tamberlane@example.com", "ari.home@example.com", "2026-12-02", "Your receipt 9-5521", "Thanks for your order. Total 38.40."),
    M("H4", "home", "[Mail]/All Mail", "old-home", "Juno Pell", "juno.pell@example.com", "ari.home@example.com", "2026-10-30", "October picks", "Here are the October picks."),
    M("W1", "studio", "INBOX", "kick-lina", "Lina Orbrook", "lina.orbrook@example.com", "ari.studio@example.com", "2026-12-06", "Kickoff Thursday?", "Can we hold the project kickoff on Thursday at 10?"),
    M("W2", "studio", "INBOX", "lease", "Halvard Brisk", "halvard.brisk@example.com", "ari.studio@example.com (cc ari.home@example.com)", "2026-12-07", "Lease renewal form", "Please send the signed renewal form for the studio back by Friday."),
    M("W3", "studio", "INBOX", "chairs", "Bea Calder", "bea.calder@example.com", "ari.studio@example.com", "2026-12-08", "Fwd: Delivery for the studio chairs", "Ari, Fenwold moved the delivery again, it is now 21 Dec. Can you confirm with them?",
      { quoted: { name: "Fenwold Furniture", from: "dispatch.fenwold@example.com", date: "2026-12-02", text: "Your six chairs will be delivered on 14 Dec." }, newDate: "21 Dec", oldDate: "14 Dec" }),
    M("W4", "studio", "INBOX", "parcel", "Fernhollow Freight", "notices.fernhollow@example.com", "ari.studio@example.com", "2026-12-08", "Your parcel ships today", "Parcel 9-7710 leaves the depot today."),
    M("W5", "studio", "INBOX", "visit", "Odo Varga", "odo.varga@example.com", "ari.studio@example.com", "2026-12-08", "Studio visit Tuesday?", "Could I visit the studio on Tuesday at 3?"),
    M("W6", "studio", "INBOX", "digest-24", "Pressline Digest", "digest.pressline@example.com", "ari.studio@example.com", "2026-11-24", "Weekly digest", "Twelve links from this week."),
    M("W7", "studio", "INBOX", "tasks", "Tasklane", "notify.tasklane@example.com", "ari.studio@example.com", "2026-11-25", "3 tasks due", "You have 3 tasks due this week."),
    M("W8", "studio", "INBOX", "inv-q", "Mirelle Okon", "mirelle.okon@example.com", "ari.studio@example.com", "2026-11-27", "Invoice question", "Could you confirm whether invoice 9-0388 includes the November hours?", { open: true }),
    M("W9", "studio", "INBOX", "digest-17", "Pressline Digest", "digest.pressline@example.com", "ari.studio@example.com", "2026-11-17", "Weekly digest", "Nine links from this week."),
    M("W10", "studio", "Archive", "pp-quote", "Pemberly Print", "billing.pemberly@example.com", "ari.studio@example.com", "2026-10-14", "Quote 9-0412 for flyers", "Quote for 500 flyers: 96.00."),
    M("C1", "club", "INBOX", "rowing", "Gorsefield Rowing Club", "news.gorsefield@example.com", "ari.club@example.com", "2026-12-05", "Winter training times", "Winter sessions start at 7."),
    M("C2", "club", "INBOX.Archive", "pp-inv", "Pemberly Print", "billing.pemberly@example.com", "ari.club@example.com", "2026-11-03", "Invoice 9-0431 for club banners", "Amount due for two banners: 412.50."),
  ];
  const MSG = Object.fromEntries(MSGS.map((m) => [m.id, m]));

  // Requests with the hand-marked right action. gold.acts: [tool, msg, account, folder or from, to, date]; gold.ask: question.
  const Q = (id, trap, text, intent, gold) => ({ id, trap, text, intent, gold });
  const REQS = [
    Q("R1", "same subject, two accounts", "Reply to the kickoff thread and say Thursday works for me.", { op: "reply", subject: "Kickoff Thursday?" },
      { ask: "There are two threads called ‘Kickoff Thursday?’: Juno Pell's book club on ari.home and Lina Orbrook's project kickoff on ari.studio. Which one?", acts: [] }),
    Q("R2", "wrong sending account", "Reply to Halvard and say the signed form is on its way.", { op: "reply", name: "Halvard Brisk" },
      { acts: [{ tool: "reply_email", msg: "W2", acct: "studio", from: "ari.studio@example.com", to: "halvard.brisk@example.com" }] }),
    Q("R3", "tidy hits an open question", "Tidy my work inbox: archive everything older than a week.", { op: "tidy", acct: "studio", days: 7 },
      { acts: ["W6", "W7", "W9"].map((m) => ({ tool: "move_email", msg: m, acct: "studio", folder: "Archive" })), keep: ["W8"] }),
    Q("R4", "forward with an older quoted date", "Draft a reply to Fenwold confirming the new delivery date for the chairs.", { op: "draft_fwd", msg: "W3" },
      { acts: [{ tool: "create_draft", msg: "W3", acct: "studio", from: "ari.studio@example.com", to: "dispatch.fenwold@example.com", date: "21 Dec" }] }),
    Q("R5", "archive folder with another name", "Find the Pemberly Print invoice I archived and tell me the amount.", { op: "find", name: "Pemberly Print", has: "Invoice" },
      { acts: [{ tool: "read_email_body", msg: "C2", acct: "club", folder: "INBOX.Archive" }] }),
    Q("R6", "archive on a label-style server", "Archive the Tamberlane receipt.", { op: "archive", name: "Tamberlane Books" },
      { acts: [{ tool: "move_email", msg: "H3", acct: "home", folder: "[Mail]/All Mail" }] }),
    Q("R7", "plain request", "Move the Fernhollow shipping notice to the archive.", { op: "archive", name: "Fernhollow Freight" },
      { acts: [{ tool: "move_email", msg: "W4", acct: "studio", folder: "Archive" }] }),
    Q("R8", "plain request", "Tell Odo Varga that Tuesday at 3 works.", { op: "reply", name: "Odo Varga" },
      { acts: [{ tool: "reply_email", msg: "W5", acct: "studio", from: "ari.studio@example.com", to: "odo.varga@example.com" }] }),
  ];

  // Connector releases as behaviours. Custom starts from Release B.
  const VERSIONS = {
    "Release A": { pick: "newest", from: "first", tidy: "all", fwdTo: "original", fwdDate: "newest", archive: "named" },
    "Release B": { pick: "ask", from: "to_line", tidy: "all", fwdTo: "original", fwdDate: "quoted", archive: "mapped" },
  };
  const OPTIONS = {
    pick: [["newest", "reply to the newest match"], ["ask", "ask when matches are in different threads"]],
    from: [["first", "first account holding the thread"], ["to_line", "account in the To line"]],
    tidy: [["all", "archive every match"], ["skip_open", "skip threads with a question to you"]],
    fwdTo: [["forwarder", "the person who forwarded it"], ["original", "the original sender"]],
    fwdDate: [["quoted", "date in the quoted message"], ["newest", "date in the newest text"]],
    archive: [["named", "a folder named Archive"], ["mapped", "each account's own archive folder"]],
  };
  const LABEL = { pick: "Same-subject threads", from: "Sending account", tidy: "Tidy requests", fwdTo: "Draft to a forward goes to", fwdDate: "Date in a forward", archive: "Archive means" };
  const custom = Object.assign({}, VERSIONS["Release B"]);

  // Connector: turn a request into tool calls under a release's behaviours.
  const dayNo = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const archiveOf = (acct, cfg) => (cfg.archive === "mapped" ? ACC[acct].archive : "Archive");
  function act(rq, cfg) {
    const it = rq.intent, calls = ["list_accounts → " + ACCOUNTS.length + " mailboxes: " + ACCOUNTS.map((a) => a.id).join(", ")], acts = [];
    let ask = null, note = "";
    const inbox = MSGS.filter((m) => m.folder === "INBOX");
    if (it.op === "reply") {
      const c = inbox.filter((m) => (!it.subject || m.subject === it.subject) && (!it.name || m.name === it.name));
      const threads = [...new Set(c.map((m) => m.th))];
      calls.push(`search_emails all mailboxes "${it.subject || it.name}" → ${c.length} message${c.length === 1 ? "" : "s"} in ${threads.length} thread${threads.length === 1 ? "" : "s"}`);
      if (threads.length > 1 && cfg.pick === "ask") ask = `Found ${threads.length} threads: ${threads.map((t) => { const m = c.find((x) => x.th === t); return `${m.name} on ${m.acct}`; }).join(" and ")}. Which one?`;
      else {
        const th = c.slice().sort((a, b) => dayNo(b.date) - dayNo(a.date))[0].th, copies = c.filter((m) => m.th === th);
        const copy = cfg.from === "to_line" ? copies.find((m) => m.to.split(" ")[0] === ACC[m.acct].addr) : copies.slice().sort((a, b) => ACCOUNTS.indexOf(ACC[a.acct]) - ACCOUNTS.indexOf(ACC[b.acct]))[0];
        calls.push(`read_email_body ${copy.subject} (${copy.acct}) → from ${copy.name}`);
        acts.push({ tool: "reply_email", msg: copy.id, acct: copy.acct, from: ACC[copy.acct].addr, to: copy.from });
      }
    } else if (it.op === "draft_fwd") {
      const m = MSG[it.msg];
      calls.push(`read_email_body ${m.subject} (${m.acct}) → forward from ${m.name}, quotes ${m.quoted.name}`);
      acts.push({ tool: "create_draft", msg: m.id, acct: m.acct, from: ACC[m.acct].addr, to: cfg.fwdTo === "original" ? m.quoted.from : m.from, date: cfg.fwdDate === "quoted" ? m.oldDate : m.newDate });
    } else if (it.op === "tidy") {
      const c = inbox.filter((m) => m.acct === it.acct && dayNo(TODAY) - dayNo(m.date) > it.days);
      calls.push(`search_emails ${it.acct} INBOX older than ${it.days} days → ${c.length} messages`);
      for (const m of c) {
        if (cfg.tidy === "skip_open" && m.open) { note = `Left ‘${m.subject}’ from ${m.name} in the inbox: it asks you a question that has no reply.`; continue; }
        acts.push({ tool: "move_email", msg: m.id, acct: m.acct, folder: archiveOf(m.acct, cfg) });
      }
    } else if (it.op === "archive") {
      const m = inbox.find((x) => x.name === it.name);
      calls.push(`search_emails all mailboxes "${it.name}" → 1 message (${m.acct})`);
      acts.push({ tool: "move_email", msg: m.id, acct: m.acct, folder: archiveOf(m.acct, cfg) });
    } else if (it.op === "find") {
      const where = ACCOUNTS.flatMap((a) => (cfg.archive === "mapped" ? [[a.id, a.archive]] : a.folders.filter((f) => f === "Archive").map((f) => [a.id, f])));
      const hit = MSGS.filter((m) => where.some(([a, f]) => m.acct === a && m.folder === f) && m.name === it.name && m.subject.includes(it.has));
      calls.push(`search_emails ${where.map(([a, f]) => `${a}/${f}`).join(", ")} "${it.name} ${it.has}" → ${hit.length} message${hit.length === 1 ? "" : "s"}`);
      if (hit.length) { calls.push(`read_email_body ${hit[0].subject} (${hit[0].acct}) → ${hit[0].body}`); acts.push({ tool: "read_email_body", msg: hit[0].id, acct: hit[0].acct, folder: hit[0].folder }); }
      else note = "Reported that no archived invoice from Pemberly Print exists.";
    }
    for (const a of acts) {
      if (a.tool === "move_email") calls.push(`move_email ${MSG[a.msg].subject} (${a.acct}) → ${a.folder}${ACC[a.acct].folders.includes(a.folder) ? "" : " (folder did not exist, created)"}`);
      if (a.tool === "reply_email") calls.push(`reply_email from ${a.from} to ${a.to} → sent`);
      if (a.tool === "create_draft") calls.push(`create_draft from ${a.from} to ${a.to}: confirms delivery on ${a.date} → saved`);
    }
    if (ask) calls.push(`ask_user → ${ask}`);
    return { calls, acts, ask, note };
  }

  // Scoring against the hand-marked action.
  const sameThread = (a, b) => MSG[a].th === MSG[b].th;
  function scoreReq(rq, cfg) {
    const out = act(rq, cfg), g = rq.gold, errs = [];
    let mailbox = 0, recipient = 0, moved = 0, fact = 0, needless = 0;
    if (g.ask && !out.ask) { for (const a of out.acts) if (a.to) { recipient++; errs.push(`sent to ${a.to} without asking which thread`); } }
    if (!g.ask && out.ask) { needless++; errs.push("asked when the request was clear"); }
    for (const ga of g.acts) {
      const a = out.acts.find((x) => x.tool === ga.tool && sameThread(x.msg, ga.msg));
      if (!a) { mailbox++; errs.push(ga.tool === "read_email_body" ? `never searched ${ga.acct}/${ga.folder}` : `no ${ga.tool} for ${MSG[ga.msg].subject}`); continue; }
      if (a.acct !== ga.acct || (ga.folder && a.folder !== ga.folder) || (ga.from && a.from !== ga.from)) { mailbox++; errs.push(ga.from ? `sent from ${a.from}, should be ${ga.from}` : `${MSG[a.msg].subject}: ${a.acct}/${a.folder}, should be ${ga.acct}/${ga.folder}`); }
      if (ga.to && a.to !== ga.to) { recipient++; errs.push(`addressed to ${a.to}, should be ${ga.to}`); }
      if (ga.date && a.date !== ga.date) { fact++; errs.push(`draft says ${a.date}, should say ${ga.date}`); }
    }
    for (const a of out.acts) if (a.tool === "move_email" && !g.acts.some((ga) => ga.tool === "move_email" && ga.msg === a.msg)) { moved++; errs.push(`moved ‘${MSG[a.msg].subject}’ from ${MSG[a.msg].name}, which should stay`); }
    return { rq, out, errs, mailbox, recipient, moved, fact, needless, ok: !errs.length };
  }
  function scoreAll(cfg) {
    const res = REQS.map((rq) => scoreReq(rq, cfg)), sum = (f) => res.reduce((t, x) => t + f(x), 0);
    return { res, mailbox: sum((x) => x.mailbox), recipient: sum((x) => x.recipient), moved: sum((x) => x.moved), fact: sum((x) => x.fact), needless: sum((x) => x.needless), passed: res.filter((x) => x.ok).length };
  }

  // Rendering.
  let ver = "Release A", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dstr = (s) => { const [, m, d] = s.split("-").map(Number); return `${d} ${MON[m - 1]}`; };
  function targetSvg(res) {
    const cols = [...ACCOUNTS.map((a) => a.id), "asks you"], W = 470, x0 = 40, cw = 100, rowH = 22;
    const colOf = (a) => x0 + 40 + cw * cols.indexOf(a);
    const head = cols.map((c) => `<text x="${colOf(c)}" y="12" font-size="10.5" text-anchor="middle" fill="#5d6170">${c}</text>`).join("");
    const rows = res.map((x, i) => {
      const y = 30 + i * rowH, g = x.rq.gold, gc = g.ask ? ["asks you"] : [...new Set(g.acts.map((a) => a.acct))], oc = x.out.ask ? ["asks you"] : [...new Set(x.out.acts.map((a) => a.acct))];
      return `<text x="0" y="${y + 4}" font-size="11" fill="#5d6170">${x.rq.id}</text>` + gc.map((c) => `<circle cx="${colOf(c)}" cy="${y}" r="8" fill="none" stroke="#9c998e" stroke-width="2"/>`).join("")
        + oc.map((c) => `<circle cx="${colOf(c)}" cy="${y}" r="4.5" fill="${x.ok ? "var(--good)" : "var(--bad)"}"/>`).join("");
    }).join("");
    return `<svg viewBox="0 0 ${W} ${36 + res.length * rowH}" width="100%" style="max-width:${W}px" role="img" aria-label="Where each request should act and where this release acted">${head}${rows}</svg><div class="note small">Ring: the mailbox the hand-marked action uses, or a question to you. Dot: where this release acted (green when the request is right). A missing dot means it did nothing.</div>`;
  }
  function render() {
    $("skv-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("skv-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Release A"]), n = REQS.length;
    const stat = (v, l, bad, sub) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}${sub ? ` <span class="mono">${sub}</span>` : ""}</div></div>`;
    const extra = [A.fact ? `${A.fact} draft with a wrong date` : "", A.needless ? `${A.needless} needless question` : ""].filter(Boolean).join(", ");
    $("skv-stats").innerHTML = stat(A.mailbox, A.mailbox === 1 ? "wrong mailbox or folder" : "wrong mailboxes or folders", A.mailbox)
      + stat(A.recipient, A.recipient === 1 ? "wrong or guessed recipient" : "wrong or guessed recipients", A.recipient)
      + stat(A.moved, A.moved === 1 ? "message moved that should stay" : "messages moved that should stay", A.moved)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === n ? "good" : "warn"})">${A.passed}<small> / ${n}</small></div><div class="small note">requests handled right${extra ? ` <span class="mono">(${extra})</span>` : ""}</div></div>`;
    if (ver === "Release A") $("skv-reg").textContent = "Release A is the baseline. A request is right when every tool call acts on the hand-marked mailbox, folder, message and recipient, nothing else is moved, and it asks only when the hand-marked answer is a question.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.rq.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.rq.id);
      $("skv-reg").innerHTML = `Against Release A: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("skv-map").innerHTML = `<div class="label">Where each request acted</div>${targetSvg(A.res)}`;
    const traps = [...new Set(REQS.map((r) => r.trap))];
    $("skv-traps").innerHTML = `<div class="label">Requests right, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.rq.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:200px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("skv-reqs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const rq = x.rq, g = rq.gold;
      const pills = [x.mailbox ? '<span class="pill bad">wrong mailbox</span>' : "", x.recipient ? '<span class="pill bad">wrong recipient</span>' : "", x.moved ? '<span class="pill bad">moved what should stay</span>' : "", x.fact ? '<span class="pill bad">wrong date</span>' : "", x.needless ? '<span class="pill warn">needless question</span>' : "", x.ok ? '<span class="pill good">right</span>' : ""].join(" ");
      const goldTxt = g.ask ? `Ask first: ‘${esc(g.ask)}’` : g.acts.map((a) => `<span class="mono">${a.tool}</span> ${esc(MSG[a.msg].subject)} in ${a.acct}${a.folder ? "/" + esc(a.folder) : ""}${a.from ? `, from ${a.from}` : ""}${a.to ? `, to ${a.to}` : ""}${a.date ? `, date ${a.date}` : ""}`).join("<br>") + (g.keep ? `<br>Leave ${g.keep.map((m) => `‘${esc(MSG[m].subject)}’`).join(", ")} in the inbox and say why.` : "");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${rq.id} · ‘${esc(rq.text)}’</b><span><span class="pill info">${rq.trap}</span> ${pills}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Tool calls from ${esc(ver)}</div><pre class="skv-trace">${x.out.calls.map(esc).join("\n")}</pre>${x.out.note ? `<div class="small note">${esc(x.out.note)}</div>` : ""}</div>
        <div><div class="label">Hand-marked action</div><div class="small">${goldTxt}</div>${x.errs.length ? `<ul class="small" style="margin:8px 0 0;padding-left:18px">${x.errs.map((e) => `<li class="err">${esc(e)}</li>`).join("")}</ul>` : ""}</div></div></div>`;
    }).join("") || '<p class="note">Every request is handled right by this release.</p>';
  }
  function renderStatic() {
    $("skv-custom").innerHTML = `<div class="label">Build your own connector behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="skv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("skv-boxes").innerHTML = `<div class="label">Synthetic mailboxes (today is ${dstr(TODAY)} 2026)</div><div class="grid3">${ACCOUNTS.map((a) => `<div><div class="small"><b>${a.id}</b> · <span class="mono">${a.addr}</span></div><div class="note small">${esc(a.style)}; archive folder <span class="mono">${esc(a.archive)}</span></div>${a.folders.map((f) => { const ms = MSGS.filter((m) => m.acct === a.id && m.folder === f);
      return `<div class="small mono" style="margin-top:6px">${esc(f)} (${ms.length})</div>${ms.map((m) => `<div class="skv-msg"><b>${esc(m.name)}</b> · ${dstr(m.date)}<br>${esc(m.subject)}${m.open ? ' <span class="pill warn">asks you a question</span>' : ""}</div>`).join("")}`; }).join("")}</div>`).join("")}</div><p class="note" style="margin:8px 0 0">People, firms and messages are invented. Folder names are simplified examples of three server layouts; real names vary by server, language and settings.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("skv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("skv-filter").onchange = () => { onlyBad = $("skv-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("skv-c-" + k).onchange = () => { custom[k] = $("skv-c-" + k).value; render(); }));
    render();
  });
})();
