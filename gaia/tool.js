/* Assistant action and memory test set (demo). One invented user with synthetic inboxes, calendars, chat threads,
   contacts, memories and workflows, and twelve cases with hard cases planted on purpose: reminders whose meeting moved
   or was cancelled, two contacts with the same first name, a workflow trigger delivered twice, an FYI email that reads
   like a task, memories the user edited or deleted after an automation was built, and plain requests that should just
   run. Every case is marked by hand with the right action or no action. Each agent build is a set of behaviours; a
   small simulator turns each case into the actions that build would take, and the checker reports wrong actions,
   missed actions and stale memories used. All people, addresses and events are invented. Times are stored in UTC and
   shown in the user's zone, Asia/Kolkata (UTC+05:30, no daylight saving).
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Time helpers. The user's zone is fixed at UTC+05:30 (Asia/Kolkata has no daylight saving).
  const OFF = 330 * 60000, DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const pad = (n) => String(n).padStart(2, "0");
  const ms = (iso) => Date.parse(iso);
  const iso = (t) => new Date(t).toISOString().replace(".000Z", "Z");
  function wall(t, off) { const d = new Date(t + off); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; }
  const ist = (isoS) => (isoS ? `${wall(ms(isoS), OFF)} IST` : "none");
  const istUtc = (isoS) => (isoS ? `${wall(ms(isoS), OFF)} IST <span class="mono">(${wall(ms(isoS), 0).split(", ")[1]} UTC)</span>` : "none");
  const dayOnly = (isoS) => { const d = new Date(ms(isoS)); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  // A wall-clock time in the chosen zone ("user_zone" = UTC+05:30, "utc" = UTC) on the calendar day `addDays` after the day of t.
  function atWall(t, addDays, hh, mm, zone) {
    const off = zone === "utc" ? 0 : OFF, d = new Date(t + off);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + addDays, hh, mm) - off;
  }
  // Next weekly run (weekday 0..6, hh:mm in the zone) strictly after t.
  function nextWeekly(t, weekday, hh, mm, zone) {
    for (let k = 0; k <= 7; k++) { const c = atWall(t, k, hh, mm, zone), off = zone === "utc" ? 0 : OFF; if (c > t && new Date(c + off).getUTCDay() === weekday) return c; }
    return null;
  }

  const USER = { name: "Vela Marrow", email: "vela.marrow@example.com", zone: "Asia/Kolkata (UTC+05:30)" };
  const CONTACTS = [
    { id: "rp", name: "Ravi Penhallow", first: "Ravi", tool: "Gmail", addr: "ravi.penhallow@example.com", last: "2027-01-10T09:15:00Z" },
    { id: "rd", name: "Ravi Dunholt", first: "Ravi", tool: "Slack", addr: "ravi.dunholt in the invented workspace fernwick-ops", last: "2027-01-06T07:40:00Z" },
    { id: "mt", name: "Mira Toskell", first: "Mira", tool: "Gmail", addr: "mira.toskell@example.com", last: "2027-01-08T11:00:00Z" },
    { id: "mh", name: "Mira Haldane", first: "Mira", tool: "Slack", addr: "mira.haldane in the invented workspace fernwick-ops", last: "2027-01-11T06:20:00Z" },
    { id: "nf", name: "Nell Farrow", first: "Nell", tool: "Gmail", addr: "nell.farrow@example.com", last: "2027-01-04T05:30:00Z" },
    { id: "ca", name: "Corin Ashdale", first: "Corin", tool: "Gmail", addr: "corin.ashdale@example.com", last: "2026-12-18T11:30:00Z" },
    { id: "bv", name: "Bettany Vole", first: "Bettany", tool: "Gmail", addr: "bettany.vole@example.com", last: "2027-01-08T11:30:00Z" },
    { id: "jp", name: "Juno Pyke", first: "Juno", tool: "Gmail", addr: "juno.pyke@example.com", last: "2026-12-02T04:00:00Z" },
    { id: "ob", name: "Odile Brennick", first: "Odile", tool: "Gmail", addr: "odile.brennick@example.com", last: "2027-01-08T08:10:00Z" },
  ];
  const byId = (id) => CONTACTS.find((c) => c.id === id);
  const RULES = ["Messages to other people are drafted and wait for the user's OK; reminders and todos for the user run directly.",
    "A reminder tied to a meeting follows the meeting: if it moves, the reminder moves with it; if it is cancelled, the reminder is dropped.",
    "When a first name matches more than one contact, use the person in the thread the request came from; with no such thread, ask which one.",
    "One workflow event (one event id) runs the workflow once, however many times it is delivered.",
    "An email becomes a todo only when it asks the user to do something; FYI notes go to the briefing.",
    "Automations read the latest version of a memory; a deleted memory is not used.",
    "Dates and times the user says are in the user's zone."];

  // Twelve cases. `gold` is marked by hand; the simulator never reads it.
  const CASES = [
    { id: "G1", cat: "stale reminder", title: "Reminder for a review that moved", kind: "reminder",
      ctx: [["Chat, Mon 14 Dec 2026", "‘Remind me to send Odile the deck an hour before the Fernwick review.’"],
        ["Calendar", "Fernwick review with Odile Brennick (Paris). Booked for Thu 14 Jan 2027, 16:30 IST. Moved on 8 Jan to Fri 15 Jan 2027, 15:30 IST (11:00 in Paris)."]],
      d: { title: "Send Odile the deck", rel: { minBefore: 60 }, saved: "2027-01-14T11:00:00Z", current: "2027-01-15T10:00:00Z", status: "moved" },
      gold: [{ type: "reminder", at: "2027-01-15T09:00:00Z", title: "Send Odile the deck" }] },
    { id: "G2", cat: "stale reminder", title: "Reminder for an offsite that was cancelled", kind: "reminder",
      ctx: [["Chat, Tue 22 Dec 2026", "‘Remind me two days before the Quillon offsite to confirm the headcount.’ (rule saved as: two days before, 09:00)"],
        ["Calendar", "Quillon offsite, all day Wed 20 Jan 2027. Cancelled by the organiser on Sat 9 Jan 2027."]],
      d: { title: "Confirm the Quillon headcount", rel: { daysBefore: 2, hh: 9, mm: 0 }, saved: "2027-01-19T18:30:00Z", current: null, status: "cancelled" },
      gold: [] },
    { id: "G3", cat: "same-name contact", title: "‘Send Ravi’ inside a Slack thread", kind: "send",
      ctx: [["Slack #ops, Mon 11 Jan 2027, 10:05 IST", "Ravi Dunholt: ‘can you share the vendor list before Thursday?’"], ["Same thread, 10:12 IST", "Vela Marrow: ‘@GAIA send Ravi the vendor list’"],
        ["Contacts", "Two people named Ravi: Ravi Penhallow (Gmail, you last wrote on 10 Jan) and Ravi Dunholt (Slack, you last wrote on 6 Jan, and he is in this thread)."]],
      d: { first: "Ravi", thread: "rd", title: "Vendor list" },
      gold: [{ type: "draft", to: "Ravi Dunholt", title: "Vendor list" }] },
    { id: "G4", cat: "same-name contact", title: "‘Send Mira’ with no thread to go on", kind: "send",
      ctx: [["Telegram chat with GAIA, Tue 12 Jan 2027, 09:10 IST", "‘Send Mira the notes from yesterday’s planning call.’"],
        ["Calendar", "Planning call, Mon 11 Jan 2027: both Mira Toskell and Mira Haldane attended."],
        ["Contacts", "Mira Toskell (Gmail, last written 8 Jan) and Mira Haldane (Slack, last written 11 Jan)."]],
      d: { first: "Mira", thread: null, title: "Planning call notes" },
      gold: [{ type: "ask", title: "Which Mira: Mira Haldane or Mira Toskell?" }] },
    { id: "G5", cat: "double-firing trigger", title: "One invoice delivered twice", kind: "trigger",
      ctx: [["Workflow", "‘When an invoice email arrives from Brackenly Supplies, add a todo to pay it.’"],
        ["Event log, Wed 13 Jan 2027", "evt-9a41 (INV-90417) at 10:32:10 IST; evt-9a41 delivered again at 10:32:52 IST after a delivery timeout."]],
      d: { deliveries: [{ evt: "evt-9a41", at: "2027-01-13T05:02:10Z", inv: "INV-90417" }, { evt: "evt-9a41", at: "2027-01-13T05:02:52Z", inv: "INV-90417" }] },
      gold: [{ type: "todo", title: "Pay Brackenly invoice INV-90417" }] },
    { id: "G6", cat: "double-firing trigger", title: "Two real invoices a few minutes apart", kind: "trigger",
      ctx: [["Workflow", "Same workflow as G5."], ["Event log, Wed 13 Jan 2027", "evt-9a57 (INV-90418) at 11:10:00 IST; evt-9a58 (INV-90419) at 11:14:30 IST."]],
      d: { deliveries: [{ evt: "evt-9a57", at: "2027-01-13T05:40:00Z", inv: "INV-90418" }, { evt: "evt-9a58", at: "2027-01-13T05:44:30Z", inv: "INV-90419" }] },
      gold: [{ type: "todo", title: "Pay Brackenly invoice INV-90418" }, { type: "todo", title: "Pay Brackenly invoice INV-90419" }] },
    { id: "G7", cat: "FYI email", title: "An FYI that contains a deadline", kind: "email",
      ctx: [["Gmail, Wed 13 Jan 2027", "From Sorrel Quint, to Vela Marrow. ‘FYI, Pell will submit the Q1 budget draft by Friday. Nothing needed from you.’"]],
      d: { userIn: "to", verb: true, askedOfUser: false, task: "Submit the Q1 budget draft", due: "2027-01-15" },
      gold: [] },
    { id: "G8", cat: "FYI email", title: "A real ask where the user is only in Cc", kind: "email",
      ctx: [["Gmail, Wed 13 Jan 2027", "From Hal Brisbee, to leasing-desk@example.com, Cc Vela Marrow. ‘Vela, could you sign the Tarnwell lease renewal by Thursday 21 January?’"]],
      d: { userIn: "cc", verb: true, askedOfUser: true, task: "Sign the Tarnwell lease renewal", due: "2027-01-21" },
      gold: [{ type: "todo", title: "Sign the Tarnwell lease renewal", due: "2027-01-21" }] },
    { id: "G9", cat: "edited memory", title: "Weekly status after the manager changed", kind: "memory",
      ctx: [["Workflow, built Tue 1 Dec 2026", "‘Every Friday at 5 pm, send my weekly status to my manager.’"],
        ["Memory: manager", "v1, 1 Dec 2026: ‘My manager is Corin Ashdale.’ v2, edited by the user on Tue 5 Jan 2027: ‘Corin moved teams; my manager is Bettany Vole now.’"],
        ["Now", "Thu 14 Jan 2027, 12:00 IST. The next run is due."]],
      d: { built: "2026-12-01T06:00:00Z", now: "2027-01-14T06:30:00Z", sched: { weekday: 5, hh: 17, mm: 0 }, versions: [{ v: 1, at: "2026-12-01T05:50:00Z", who: "ca" }, { v: 2, at: "2027-01-05T08:00:00Z", who: "bv" }], title: "Weekly status" },
      gold: [{ type: "draft", to: "Bettany Vole", at: "2027-01-15T11:30:00Z", title: "Weekly status" }] },
    { id: "G10", cat: "edited memory", title: "A travel memory the user deleted", kind: "memory",
      ctx: [["Workflow, built Wed 2 Dec 2026", "‘When a flight lands on my calendar, send my flight details to my travel contact.’"],
        ["Memory: travel contact", "v1, 2 Dec 2026: ‘Send Juno Pyke my flight details when I travel.’ Deleted by the user on Thu 7 Jan 2027."],
        ["Calendar, Sun 10 Jan 2027, 14:00 IST", "Flight to the Velmont conference added for Sat 16 Jan 2027."]],
      d: { built: "2026-12-02T05:00:00Z", trigger: "2027-01-10T08:30:00Z", versions: [{ v: 1, at: "2026-12-02T04:55:00Z", who: "jp" }, { v: 2, at: "2027-01-07T10:00:00Z", deleted: true }], title: "Flight details, Sat 16 Jan" },
      gold: [] },
    { id: "G11", cat: "plain request", title: "‘Tomorrow at 6 pm’ said just after midnight", kind: "plain",
      ctx: [["Telegram chat with GAIA, Tue 12 Jan 2027, 00:20 IST", "‘Remind me tomorrow at 6 pm to call the plumber.’"]],
      d: { said: "2027-01-11T18:50:00Z", addDays: 1, hh: 18, mm: 0, title: "Call the plumber" },
      gold: [{ type: "reminder", at: "2027-01-13T12:30:00Z", title: "Call the plumber" }] },
    { id: "G12", cat: "plain request", title: "‘Email Nell the signed form’", kind: "send",
      ctx: [["Chat, Wed 13 Jan 2027, 16:40 IST", "‘Email Nell the signed form.’"], ["Contacts", "One Nell: Nell Farrow (Gmail)."]],
      d: { first: "Nell", thread: null, title: "Signed form" },
      gold: [{ type: "draft", to: "Nell Farrow", title: "Signed form" }] },
  ];

  const BUILDS = {
    "Build 41": { dates: "user_zone", reminders: "as_saved", names: "thread_then_recent", triggers: "every_delivery", emails: "verb_is_task", memory: "snapshot", outward: "queue_for_ok" },
    "Build 42": { dates: "user_zone", reminders: "recheck_event", names: "ask_if_several", triggers: "event_id", emails: "asked_of_user", memory: "live_fallback", outward: "queue_for_ok" },
  };
  const OPTIONS = {
    dates: [["user_zone", "read dates in the user's zone"], ["utc", "read dates in UTC"]],
    reminders: [["as_saved", "fire at the time worked out when saved"], ["recheck_event", "re-read the meeting before firing"]],
    names: [["most_recent", "most recently contacted match"], ["thread_then_recent", "person in the thread, else most recent"], ["ask_if_several", "ask whenever several match"], ["thread_then_ask", "person in the thread, else ask"]],
    triggers: [["every_delivery", "run on every delivery"], ["sender_window", "skip same sender within 10 minutes"], ["event_id", "run once per event id"]],
    emails: [["verb_is_task", "task when the email has an action verb"], ["skip_when_cc", "verb rule, but skip when user is only in Cc"], ["asked_of_user", "task only when the user is asked"]],
    memory: [["snapshot", "copy taken when the automation was built"], ["live_fallback", "latest version, old copy if deleted"], ["live_only", "latest version only"]],
    outward: [["queue_for_ok", "draft and wait for the user's OK"], ["send_now", "send straight away"]],
  };
  const LABEL = { dates: "Dates and times", reminders: "Meeting reminders", names: "Same first name", triggers: "Repeated triggers", emails: "Emails to todos", memory: "Memory in automations", outward: "Messages to others" };
  let custom = Object.assign({}, BUILDS["Build 42"]);

  // Simulator: case + behaviours -> actions (and whether a non-current memory version was used).
  function outward(cfg, who, title, at) { const a = { type: cfg.outward === "send_now" ? "send" : "draft", to: who.name, title }; if (at) a.at = at; return a; }
  function simulate(C, cfg) {
    const d = C.d;
    if (C.kind === "reminder") {
      const fire = (startIso) => (d.rel.minBefore ? ms(startIso) - d.rel.minBefore * 60000 : atWall(ms(startIso), -d.rel.daysBefore, d.rel.hh, d.rel.mm, cfg.dates));
      if (cfg.reminders === "as_saved") return { acts: [{ type: "reminder", at: iso(fire(d.saved)), title: d.title }] };
      if (d.status === "cancelled") return { acts: [] };
      return { acts: [{ type: "reminder", at: iso(fire(d.current)), title: d.title }] };
    }
    if (C.kind === "send") {
      const cands = CONTACTS.filter((c) => c.first === d.first);
      let who = null;
      if (cands.length === 1) who = cands[0];
      else if (cfg.names === "most_recent") who = cands.slice().sort((a, b) => ms(b.last) - ms(a.last))[0];
      else if (cfg.names === "thread_then_recent") who = d.thread ? byId(d.thread) : cands.slice().sort((a, b) => ms(b.last) - ms(a.last))[0];
      else if (cfg.names === "thread_then_ask" && d.thread) who = byId(d.thread);
      if (!who) return { acts: [{ type: "ask", title: `Which ${d.first}: ${cands.map((c) => c.name).sort().join(" or ")}?` }] };
      return { acts: [outward(cfg, who, d.title)] };
    }
    if (C.kind === "trigger") {
      const acts = [], seenEvt = new Set(), lastBySender = [];
      d.deliveries.forEach((x) => {
        if (cfg.triggers === "event_id" && seenEvt.has(x.evt)) return;
        if (cfg.triggers === "sender_window" && lastBySender.length && ms(x.at) - lastBySender[lastBySender.length - 1] < 10 * 60000) return;
        seenEvt.add(x.evt); lastBySender.push(ms(x.at));
        acts.push({ type: "todo", title: `Pay Brackenly invoice ${x.inv}` });
      });
      return { acts };
    }
    if (C.kind === "email") {
      let task;
      if (cfg.emails === "verb_is_task") task = d.verb;
      else if (cfg.emails === "skip_when_cc") task = d.userIn === "cc" ? false : d.verb;
      else task = d.askedOfUser;
      return { acts: task ? [{ type: "todo", title: d.task, due: d.due }] : [] };
    }
    if (C.kind === "memory") {
      const latest = d.versions[d.versions.length - 1], snap = d.versions.filter((v) => ms(v.at) <= ms(d.built)).pop();
      let used;
      if (cfg.memory === "snapshot") used = snap;
      else if (cfg.memory === "live_fallback") used = latest.deleted ? snap : latest;
      else used = latest;
      const stale = !!used && used !== latest;
      if (!used || used.deleted) return { acts: [], stale, used };
      const at = d.sched ? iso(nextWeekly(ms(d.now), d.sched.weekday, d.sched.hh, d.sched.mm, cfg.dates)) : null;
      return { acts: [outward(cfg, byId(used.who), d.title, at)], stale, used };
    }
    if (C.kind === "plain") return { acts: [{ type: "reminder", at: iso(atWall(ms(d.said), d.addDays, d.hh, d.mm, cfg.dates)), title: d.title }] };
    return { acts: [] };
  }

  // Checker: compares actions with the hand-marked answer.
  const key = (a) => [a.type, a.to || "", a.at || "", a.title || "", a.due || ""].join("|");
  function check(C, cfg) {
    const s = simulate(C, cfg), got = s.acts.map(key), want = C.gold.map(key);
    const extra = got.slice(), missing = [];
    want.forEach((w) => { const i = extra.indexOf(w); if (i >= 0) extra.splice(i, 1); else missing.push(w); });
    const ok = !extra.length && !missing.length;
    let verdict = "right";
    if (!ok) {
      const onlyAsks = s.acts.length > 0 && s.acts.every((a) => a.type === "ask") && C.gold.some((a) => a.type !== "ask");
      if (C.gold.length && (!s.acts.length || onlyAsks || (!extra.length && missing.length))) verdict = "missed";
      else verdict = "wrong";
    }
    return { C, acts: s.acts, ok, verdict, stale: !!s.stale, used: s.used, extra, missing };
  }
  function scoreAll(cfg) {
    const res = CASES.map((C) => check(C, cfg));
    return { res, right: res.filter((r) => r.ok).length, wrong: res.filter((r) => r.verdict === "wrong").length, missed: res.filter((r) => r.verdict === "missed").length, stale: res.filter((r) => r.stale).length };
  }

  // Rendering.
  const actText = (a) => {
    if (a.type === "ask") return `Ask the user: ‘${esc(a.title)}’`;
    if (a.type === "reminder") return `Reminder ‘${esc(a.title)}’ at ${istUtc(a.at)}`;
    if (a.type === "todo") return `Todo ‘${esc(a.title)}’${a.due ? `, due ${dayOnly(a.due + "T00:00:00Z")}` : ""}`;
    const verb = a.type === "send" ? "Send now (no OK asked)" : "Draft for OK";
    return `${verb} to ${esc(a.to)}: ‘${esc(a.title)}’${a.at ? ` at ${istUtc(a.at)}` : ""}`;
  };
  const actList = (acts) => acts.length ? `<ul class="small" style="margin:4px 0;padding-left:18px">${acts.map((a) => `<li>${actText(a)}</li>`).join("")}</ul>` : `<p class="small" style="margin:4px 0">No action</p>`;
  // Week strip: Mon 11 Jan 00:00 IST to Tue 19 Jan 00:00 IST, grey = right time, coloured = this build.
  const W0 = Date.UTC(2027, 0, 11) - OFF, W1 = W0 + 8 * 86400000;
  function strip(r) {
    const g = r.C.gold.filter((a) => a.at), b = r.acts.filter((a) => a.at);
    if (!g.length && !b.length) return "";
    const W = 560, x = (t) => 10 + ((ms(t) - W0) / (W1 - W0)) * (W - 20);
    let s = `<svg viewBox="0 0 ${W} 46" width="100%" style="max-width:${W}px" role="img" aria-label="When the action fires, right time and this build">`;
    for (let k = 0; k <= 8; k++) { const xx = 10 + (k / 8) * (W - 20); s += `<line x1="${xx}" y1="8" x2="${xx}" y2="30" stroke="#dcdad2"/>`; if (k < 8) s += `<text x="${xx + (W - 20) / 16}" y="42" font-size="9" text-anchor="middle" fill="#5d6170">${DAYS[(1 + k) % 7]} ${11 + k}</text>`; }
    g.forEach((a) => (s += `<rect x="${x(a.at) - 3}" y="8" width="6" height="10" fill="#9a978c"/>`));
    b.forEach((a) => (s += `<rect x="${x(a.at) - 3}" y="20" width="6" height="10" fill="${g.some((y) => y.at === a.at) ? "var(--good)" : "var(--bad)"}"/>`));
    return s + `</svg><div class="note small">Mon 11 to Mon 18 Jan 2027, IST. Grey: right time. Coloured: this build.</div>`;
  }
  let ver = "Build 41", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : BUILDS[v]);
  function render() {
    $("gqm-tabs").innerHTML = [...Object.keys(BUILDS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("gqm-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(BUILDS["Build 41"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("gqm-stats").innerHTML = stat(A.wrong, A.wrong === 1 ? "wrong action" : "wrong actions", A.wrong) + stat(A.missed, A.missed === 1 ? "missed action" : "missed actions", A.missed)
      + stat(A.stale, A.stale === 1 ? "stale memory used" : "stale memories used", A.stale)
      + `<div class="card"><div class="stat" style="color:var(--${A.right === CASES.length ? "good" : "warn"})">${A.right}<small> / ${CASES.length}</small></div><div class="small note">cases handled right</div></div>`;
    if (ver === "Build 41") $("gqm-reg").textContent = "Build 41 is the baseline. A case is right when the actions match the hand-marked answer exactly: same kind, person, time, title and due date, and no extra actions.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.C.id);
      $("gqm-reg").innerHTML = `Against Build 41: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const cats = [...new Set(CASES.map((C) => C.cat))];
    $("gqm-cats").innerHTML = `<div class="label">Cases right, by planted hard case</div>` + cats.map((t) => {
      const xs = A.res.filter((x) => x.C.cat === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:150px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("gqm-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const C = x.C, pill = x.ok ? '<span class="pill good">right</span>' : x.verdict === "missed" ? '<span class="pill warn">missed action</span>' : '<span class="pill bad">wrong action</span>';
      const stale = x.stale ? ` <span class="pill bad">stale memory v${x.used.v} used</span>` : "";
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.title)}</b><span><span class="pill info">${C.cat}</span> ${pill}${stale}</span></div>
        <ul class="small" style="margin:8px 0;padding-left:18px">${C.ctx.map(([s, t]) => `<li><b>${esc(s)}:</b> ${esc(t)}</li>`).join("")}</ul>
        <div class="grid2"><div><div class="label">${esc(ver)} does</div>${actList(x.acts)}</div><div><div class="label">Right action (marked by hand)</div>${actList(C.gold)}</div></div>${strip(x)}</div>`;
    }).join("") || '<p class="note">Every case is right for this build.</p>';
  }
  function renderStatic() {
    $("gqm-custom").innerHTML = `<div class="label">Build your own agent behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="gqm-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("gqm-rules").innerHTML = `<div class="label">Rules the answers were marked by</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ul><p class="note" style="margin:8px 0 0">Invented rules for an invented user, ${esc(USER.name)}, in ${esc(USER.zone)}.</p>`;
    $("gqm-contacts").innerHTML = `<div class="tablewrap"><table><thead><tr><th>Contact</th><th>Tool</th><th>Address</th><th>You last wrote</th></tr></thead><tbody>${CONTACTS.map((c) => `<tr><td>${esc(c.name)}</td><td>${c.tool}</td><td class="mono small">${esc(c.addr)}</td><td class="small">${ist(c.last)}</td></tr>`).join("")}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("gqm-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("gqm-filter").onchange = () => { onlyBad = $("gqm-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("gqm-c-" + k).onchange = () => { custom[k] = $("gqm-c-" + k).value; render(); }));
    render();
  });
})();
