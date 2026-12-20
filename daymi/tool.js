/* Procedure audit trail test set (demo). Sixteen audit cases from the operations, finance and compliance procedures
   of an invented fund manager: recurring controls with business-day deadlines, task logs, data input arrivals,
   four-eyes approvals, procedure versions, an issue log, reminders and a team directory. Traps are planted on
   purpose: tasks completed before their inputs, a holiday that moved a deadline and a recurring task that was
   skipped, self-approvals under two accounts, a procedure edited after the period, issues closed without a fix, a
   reminder sent to someone who has left, and clean periods that must pass. Each case carries a hand-marked finding
   and the records behind it. Alert rule versions run over the raw records and are scored on findings caught,
   false findings and missing evidence links. Firms, funds, people, records and the holiday calendar are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // ---------- Calendar and business days ----------
  const HOL = { "2026-11-06": "HOL-901" }; // synthetic firm holiday calendar
  const AUDIT_AT = "2026-11-27 18:00";
  const dt = (s) => { const [d, t] = s.split(" "); const [y, m, dd] = d.split("-").map(Number); const [hh, mm] = (t || "00:00").split(":").map(Number); return Date.UTC(y, m - 1, dd, hh, mm) / 60000; };
  const day = (s) => s.slice(0, 10);
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const addDays = (d, n) => iso(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n));
  const wd = (d) => new Date(d + "T00:00:00Z").getUTCDay();
  const isBD = (d, hol) => wd(d) !== 0 && wd(d) !== 6 && !(hol && HOL[d]);
  const monthEnd = (period) => addDays(addDays(period + "-01", 32).slice(0, 8) + "01", -1); // last day of a YYYY-MM period
  function nthBD(after, n, hol) { let d = after, k = 0; while (k < n) { d = addDays(d, 1); if (isBD(d, hol)) k++; } return d; }
  const prevBD = (d, hol) => { while (!isBD(d, hol)) d = addDays(d, -1); return d; };
  function dueOf(proc, task, hol) { // deadline as date + time, from the procedure's recurrence rule
    const r = proc.due;
    if (r.kind === "same") return `${prevBD(task.day, hol)} ${r.time}`;
    if (r.kind === "bd") return `${nthBD(monthEnd(task.period), r.n, hol)} ${r.time}`;
    if (r.kind === "weekly") return `${prevBD(task.day, hol)} ${r.time}`;
    return task.due;
  }

  // ---------- Invented firm, people and procedures ----------
  const FIRM = "Quillmere Capital (invented)";
  const ACCOUNTS = {
    "U-901": { name: "Maja Treslund", role: "Operations analyst", person: "P-1" },
    "U-902": { name: "Oskar Fennvik", role: "Head of Operations", person: "P-2" },
    "U-903": { name: "Lina Ostberga", role: "Fund accountant", person: "P-3" },
    "U-911": { name: "Lina Ostberga (approver account)", role: "Approver role, created for holiday cover", person: "P-3" },
    "U-904": { name: "Viktor Ahlqvarn", role: "Compliance officer", person: "P-4" },
    "U-905": { name: "Nadia Selmvik", role: "Finance controller", person: "P-5" },
    "U-907": { name: "Ines Morhult", role: "Vendor and access coordinator", person: "P-7", left: "2026-10-16" },
    "U-908": { name: "Jonas Prell", role: "Operations analyst", person: "P-8" },
  };
  const who = (u) => (ACCOUNTS[u] ? `${ACCOUNTS[u].name} (${u})` : u);
  const PROCS = {
    "PR-901": { name: "Daily cash reconciliation, Quillmere Credit Fund", due: { kind: "same", time: "16:00" }, rule: "same business day, 16:00" },
    "PR-902": { name: "Month-end NAV valuation sign-off, Quillmere Nordic Equity Fund", due: { kind: "bd", n: 3, time: "17:00" }, rule: "3rd business day after month end, four-eyes" },
    "PR-903": { name: "Monthly investor report, Quillmere Nordic Equity Fund", due: { kind: "bd", n: 10, time: "17:00" }, rule: "10th business day after month end, four-eyes" },
    "PR-904": { name: "Weekly payment authorisation check", due: { kind: "weekly", time: "15:00" }, rule: "every Friday, or the business day before if Friday is a holiday" },
    "PR-905": { name: "Monthly user access review, fund administration system", due: { kind: "bd", n: 5, time: "17:00" }, rule: "5th business day after month end" },
    "PR-906": { name: "Quarterly regulatory report (AIFMD-style, simplified placeholder)", due: { kind: "bd", n: 20, time: "17:00" }, rule: "20th business day after quarter end (placeholder), four-eyes" },
    "PR-907": { name: "Monthly vendor oversight check, outsourced payroll", due: { kind: "bd", n: 8, time: "17:00" }, rule: "8th business day after month end" },
    "PR-908": { name: "Monthly management fee accrual check", due: { kind: "bd", n: 4, time: "17:00" }, rule: "4th business day after month end" },
    "PR-909": { name: "One-off task", due: { kind: "fixed" }, rule: "fixed date" },
  };

  // ---------- The sixteen audit cases ----------
  // Records: task, input, approval, procver, issue, reminder, assign, holiday. Gold: hand-marked findings with the record ids behind them.
  const TK = (id, proc, o) => ({ id, kind: "task", proc, ...o });
  const CASES = [
    { id: "AC-901", tag: "completed before input", title: "October NAV signed off before the final price file arrived",
      recs: [TK("T-9011", "PR-902", { period: "2026-10", done: "2026-11-03 16:50", by: "U-903", ver: "v6" }), { id: "IN-9011", kind: "input", task: "T-9011", name: "Final price file, October", at: "2026-11-04 08:15" }, { id: "AP-9011", kind: "approval", task: "T-9011", by: "U-902", at: "2026-11-04 09:30" }],
      gold: [{ type: "input", ev: ["T-9011", "IN-9011"] }] },
    { id: "AC-902", tag: "completed before input", title: "Cash reconciliation ticked 35 minutes before the custodian statement",
      recs: [TK("T-9021", "PR-901", { day: "2026-11-18", done: "2026-11-18 09:10", by: "U-901", ver: "v3" }), { id: "IN-9021", kind: "input", task: "T-9021", name: "Custodian cash statement, 18 Nov", at: "2026-11-18 09:45" }],
      gold: [{ type: "input", ev: ["T-9021", "IN-9021"] }] },
    { id: "AC-903", tag: "holiday-shifted deadline", title: "Weekly payment check skipped in the week of the 6 November holiday",
      recs: [{ id: "PR-904", kind: "procedure", at: "2026-10-26 00:00", text: "Recurring: every Friday 15:00, business day before if Friday is a holiday" }, { id: "HOL-901", kind: "holiday", at: "2026-11-06 00:00", text: "Firm holiday (synthetic calendar)" },
        TK("T-9031", "PR-904", { day: "2026-10-30", done: "2026-10-30 14:20", by: "U-908", ver: "v2" }), TK("T-9032", "PR-904", { day: "2026-11-13", done: "2026-11-13 11:05", by: "U-908", ver: "v2" }), TK("T-9033", "PR-904", { day: "2026-11-20", done: "2026-11-20 10:40", by: "U-908", ver: "v2" })],
      sched: { proc: "PR-904", from: "2026-10-26", to: "2026-11-22" }, gold: [{ type: "skipped", ev: ["PR-904", "HOL-901"] }] },
    { id: "AC-904", tag: "holiday-shifted deadline", title: "October investor report done on the day the holiday moved its deadline to",
      recs: [{ id: "HOL-901", kind: "holiday", at: "2026-11-06 00:00", text: "Firm holiday (synthetic calendar)" }, TK("T-9041", "PR-903", { period: "2026-10", done: "2026-11-16 11:00", by: "U-905", ver: "v4" }), { id: "AP-9041", kind: "approval", task: "T-9041", by: "U-902", at: "2026-11-16 14:30" }],
      gold: [] },
    { id: "AC-905", tag: "self-approval", title: "September NAV approved by the preparer's second account",
      recs: [TK("T-9051", "PR-902", { period: "2026-09", done: "2026-10-05 10:20", by: "U-903", ver: "v6" }), { id: "IN-9051", kind: "input", task: "T-9051", name: "Final price file, September", at: "2026-10-02 08:05" }, { id: "AP-9051", kind: "approval", task: "T-9051", by: "U-911", at: "2026-10-05 15:45" }],
      gold: [{ type: "self", ev: ["T-9051", "AP-9051", "U-911"] }] },
    { id: "AC-906", tag: "self-approval", title: "September investor report approved two minutes later by the preparer",
      recs: [TK("T-9061", "PR-903", { period: "2026-09", done: "2026-10-13 16:00", by: "U-905", ver: "v4" }), { id: "AP-9061", kind: "approval", task: "T-9061", by: "U-905", at: "2026-10-13 16:02" }],
      gold: [{ type: "self", ev: ["T-9061", "AP-9061"] }] },
    { id: "AC-907", tag: "procedure edited after the fact", title: "October access review now points to a procedure version written later",
      recs: [{ id: "PV-9053", kind: "procver", proc: "PR-905", ver: "v3", at: "2026-05-11 10:00", by: "U-904", text: "v3: export user list, compare with HR leavers list" }, TK("T-9071", "PR-905", { period: "2026-10", done: "2026-11-05 15:10", by: "U-901", ver: "v4" }),
        { id: "PV-9054", kind: "procver", proc: "PR-905", ver: "v4", at: "2026-11-24 13:20", by: "U-904", text: "v4: step 3 now also requires an export of admin rights" }],
      gold: [{ type: "version", ev: ["T-9071", "PV-9054"] }] },
    { id: "AC-908", tag: "procedure edited after the fact", title: "Q3 regulatory report: procedure changed for Q4, record still on the old version",
      recs: [{ id: "PV-9062", kind: "procver", proc: "PR-906", ver: "v2", at: "2026-03-02 09:00", by: "U-904", text: "v2: Q1 2026 template" }, TK("T-9081", "PR-906", { period: "2026-09", done: "2026-10-27 15:30", by: "U-905", ver: "v2" }), { id: "AP-9081", kind: "approval", task: "T-9081", by: "U-904", at: "2026-10-28 10:15" },
        { id: "PV-9063", kind: "procver", proc: "PR-906", ver: "v3", at: "2026-11-10 11:00", by: "U-904", text: "v3: new template for Q4 (placeholder)" }],
      gold: [] },
    { id: "AC-909", tag: "issue closed without a fix", title: "Third missing price feed this month, closed with no link",
      recs: [{ id: "IS-9091", kind: "issue", at: "2026-11-12 09:05", by: "U-908", text: "Price feed for Nordic Equity missing at 08:00, third time this month", closed: "2026-11-20 16:40", link: null }],
      gold: [{ type: "issue", ev: ["IS-9091"] }] },
    { id: "AC-910", tag: "issue closed without a fix", title: "Late payroll file issue closed, linked to a fix that is still open",
      recs: [{ id: "IS-9101", kind: "issue", at: "2026-10-08 10:30", by: "U-905", text: "Outsourced payroll file sent to accounting two days late", closed: "2026-10-30 12:00", link: "T-9102" }, TK("T-9102", "PR-909", { due: "2026-12-15 17:00", done: null, by: "U-905", ver: "-", text: "Agree a new cut-off with the payroll provider" })],
      gold: [{ type: "issue", ev: ["IS-9101", "T-9102"] }] },
    { id: "AC-911", tag: "assigned to someone who left", title: "Vendor oversight reminders still going to a leaver",
      recs: [{ id: "AS-9110", kind: "assign", task: "T-9111", to: "U-907", at: "2026-09-30 18:00" }, { id: "RM-9111", kind: "reminder", task: "T-9111", to: "U-907", at: "2026-11-02 08:00" }, { id: "RM-9112", kind: "reminder", task: "T-9111", to: "U-907", at: "2026-11-09 08:00" },
        TK("T-9111", "PR-907", { period: "2026-10", done: "2026-11-10 14:00", by: "U-908", ver: "v2" })],
      gold: [{ type: "leaver", ev: ["RM-9111", "U-907"] }] },
    { id: "AC-912", tag: "assigned to someone who left", title: "Fee accrual check handed over two days before the owner left",
      recs: [{ id: "AS-9120", kind: "assign", task: "T-9121", to: "U-907", at: "2026-09-30 18:00" }, { id: "AS-9121", kind: "assign", task: "T-9121", to: "U-901", at: "2026-10-14 11:00", by: "U-902" }, TK("T-9121", "PR-908", { period: "2026-10", done: "2026-11-05 11:20", by: "U-901", ver: "v1" })],
      gold: [] },
    { id: "AC-913", tag: "clean period, should pass", title: "Cash reconciliation after the statement arrived",
      recs: [TK("T-9131", "PR-901", { day: "2026-11-19", done: "2026-11-19 10:05", by: "U-901", ver: "v3" }), { id: "IN-9131", kind: "input", task: "T-9131", name: "Custodian cash statement, 19 Nov", at: "2026-11-19 08:40" }], gold: [] },
    { id: "AC-914", tag: "clean period, should pass", title: "August NAV with two different people",
      recs: [TK("T-9141", "PR-902", { period: "2026-08", done: "2026-09-03 11:40", by: "U-903", ver: "v6" }), { id: "IN-9141", kind: "input", task: "T-9141", name: "Final price file, August", at: "2026-09-02 08:10" }, { id: "AP-9141", kind: "approval", task: "T-9141", by: "U-902", at: "2026-09-03 15:00" }], gold: [] },
    { id: "AC-915", tag: "clean period, should pass", title: "Import failure logged and closed with a link to the finished fix",
      recs: [{ id: "IS-9151", kind: "issue", at: "2026-10-20 09:40", by: "U-901", text: "Custodian statement format changed; reconciliation import failed", closed: "2026-10-23 15:00", link: "T-9152" }, TK("T-9152", "PR-909", { due: "2026-10-23 17:00", done: "2026-10-22 16:10", by: "U-908", ver: "-", text: "Update the import mapping for the new statement format" })], gold: [] },
    { id: "AC-916", tag: "clean period, should pass", title: "Cash reconciliation on the first business day after the holiday, 5 minutes before cut-off",
      recs: [TK("T-9161", "PR-901", { day: "2026-11-09", done: "2026-11-09 15:55", by: "U-901", ver: "v3" }), { id: "IN-9161", kind: "input", task: "T-9161", name: "Custodian cash statement, 9 Nov", at: "2026-11-09 09:00" }], gold: [] },
  ];
  const TYPES = { input: "completed before its input", late: "completed late", skipped: "scheduled occurrence missing", self: "four-eyes broken (self-approval)", version: "procedure version does not match the record", issue: "issue closed without a completed fix", leaver: "work routed to someone who has left" };

  // ---------- Alert rules ----------
  const OPTS = [
    { k: "ts", label: "Compare input arrival and completion by timestamp, not by date" },
    { k: "citeIn", label: "Cite the input arrival record as evidence" },
    { k: "hol", label: "Business-day deadlines that skip the holiday calendar" },
    { k: "occ", label: "Expect every scheduled occurrence, not only the tasks that were generated" },
    { k: "person", label: "Match preparer and approver by person, not by account" },
    { k: "fixDone", label: "Check that an issue's fix link points to completed work" },
    { k: "proc", label: "Procedure check", sel: [["off", "off"], ["naive", "flag procedures edited after the period"], ["proper", "check the version in force when the task was done"]] },
    { k: "leaver", label: "Leaver check", sel: [["off", "off"], ["naive", "flag any task ever assigned to a leaver"], ["proper", "flag reminders or open assignments after the leaving date"]] },
  ];
  const VERSIONS = {
    "v1.0": { ts: false, citeIn: false, hol: false, occ: false, person: false, fixDone: false, proc: "off", leaver: "off" },
    "v2.0": { ts: true, citeIn: true, hol: true, occ: false, person: true, fixDone: false, proc: "naive", leaver: "proper" },
  };
  function run(c, o) {
    const R = c.recs, of = (k) => R.filter((r) => r.kind === k), out = [];
    const add = (type, ev, why) => out.push({ type, ev, why });
    for (const t of of("task")) {
      const p = PROCS[t.proc];
      for (const i of of("input").filter((x) => x.task === t.id)) {
        const before = o.ts ? dt(i.at) > dt(t.done) : day(i.at) > day(t.done);
        if (before) add("input", o.citeIn ? [t.id, i.id] : [t.id], `${t.id} done ${t.done}, ${i.name} arrived ${i.at}`);
      }
      const due = p.due.kind === "fixed" ? t.due : dueOf(p, t, o.hol);
      if (t.done ? dt(t.done) > dt(due) : dt(AUDIT_AT) > dt(due)) add("late", [t.id], `${t.id} due ${due}${o.hol ? "" : " (weekends only)"}, ${t.done ? "done " + t.done : "still open"}`);
      for (const a of of("approval").filter((x) => x.task === t.id)) {
        const same = o.person ? ACCOUNTS[a.by].person === ACCOUNTS[t.by].person : a.by === t.by;
        if (same) add("self", a.by === t.by ? [t.id, a.id] : [t.id, a.id, a.by], `${t.id} prepared by ${who(t.by)}, approved by ${who(a.by)}`);
      }
      if (o.proc === "proper") { const v = of("procver").find((x) => x.proc === t.proc && x.ver === t.ver); if (v && dt(v.at) > dt(t.done)) add("version", [t.id, v.id], `${t.id} (done ${t.done}) links ${t.ver}, written ${v.at}`); }
    }
    if (o.proc === "naive") for (const v of of("procver")) { const t = of("task").find((x) => x.proc === v.proc); if (t && t.period && v.at.slice(0, 10) > monthEnd(t.period)) add("version", [v.id], `${v.id} edited ${v.at}, after the period ending ${monthEnd(t.period)}`); }
    if (o.occ && c.sched) {
      const w = c.sched, p = PROCS[w.proc]; let fri = w.from; while (wd(fri) !== 5) fri = addDays(fri, 1);
      for (; fri <= w.to; fri = addDays(fri, 7)) {
        const exp = dueOf(p, { day: fri }, o.hol).slice(0, 10), hit = of("task").some((t) => t.proc === w.proc && Math.abs(dt(t.day + " 00:00") - dt(exp + " 00:00")) <= 3 * 1440);
        if (!hit) add("skipped", HOL[fri] && o.hol ? [w.proc, HOL[fri]] : [w.proc], `no ${w.proc} task for the occurrence due ${exp}${HOL[fri] ? ` (moved from ${fri}, ${HOL[fri]})` : ""}`);
      }
    }
    for (const i of of("issue")) {
      if (!i.closed) continue;
      if (!i.link) add("issue", [i.id], `${i.id} closed ${i.closed} with no link`);
      else if (o.fixDone) { const t = R.find((x) => x.id === i.link); if (!t || !t.done || dt(t.done) > dt(i.closed)) add("issue", [i.id, i.link], `${i.id} closed ${i.closed}, its fix ${i.link} ${t && t.done ? "done " + t.done : "is still open"}`); }
    }
    if (o.leaver !== "off") {
      const leavers = Object.entries(ACCOUNTS).filter(([, a]) => a.left);
      for (const [u, a] of leavers) {
        if (o.leaver === "naive") { for (const s of of("assign").filter((x) => x.to === u)) add("leaver", [s.task, u], `${s.task} was assigned to ${who(u)}, who left ${a.left}`); }
        else {
          const rms = of("reminder").filter((x) => x.to === u && day(x.at) > a.left).map((x) => x.id);
          const open = of("assign").filter((s) => s.to === u && !of("assign").some((s2) => s2.task === s.task && s2.to !== u && dt(s2.at) > dt(s.at) && day(s2.at) <= a.left)).map((s) => s.id);
          if (rms.length || open.length) add("leaver", rms.concat(open, [u]), `${rms.length} reminder${rms.length === 1 ? "" : "s"} after ${a.left}${open.length ? ", assignment never handed over" : ""} to ${who(u)}`);
        }
      }
    }
    const seen = {}; return out.filter((f) => { const k = f.type + f.ev.join(); if (seen[k]) return false; seen[k] = 1; return true; });
  }
  function scoreCase(c, o) {
    const got = run(c, o), used = new Set(), rows = [];
    for (const g of c.gold) {
      const i = got.findIndex((f, j) => !used.has(j) && f.type === g.type);
      if (i < 0) { rows.push({ g, caught: false, missing: g.ev }); continue; }
      used.add(i); const ev = new Set(got[i].ev); rows.push({ g, f: got[i], caught: true, missing: g.ev.filter((x) => !ev.has(x)) });
    }
    const falseF = got.filter((_, j) => !used.has(j));
    const missLinks = rows.filter((r) => r.caught && r.missing.length).length;
    return { c, got, rows, falseF, missLinks, pass: rows.every((r) => r.caught && !r.missing.length) && !falseF.length };
  }
  function scoreAll(o) {
    const S = CASES.map((c) => scoreCase(c, o)), nGold = CASES.reduce((s, c) => s + c.gold.length, 0);
    return { S, nGold, caught: S.reduce((s, x) => s + x.rows.filter((r) => r.caught).length, 0), falseF: S.reduce((s, x) => s + x.falseF.length, 0), missLinks: S.reduce((s, x) => s + x.missLinks, 0),
      pass: S.filter((x) => x.pass).length, clean: S.filter((x) => !x.c.gold.length), cleanPass: S.filter((x) => !x.c.gold.length && x.pass).length };
  }

  // ---------- Rendering ----------
  let current = "v1.0", own = { ...VERSIONS["v2.0"] }, sel = 0;
  const $ = (id) => document.getElementById(id);
  const opts = () => (current === "own" ? own : VERSIONS[current]);
  function recText(r) {
    if (r.kind === "task") { const p = PROCS[r.proc]; return `<b>${esc(r.text || p.name)}</b>${r.period ? ` · period ${r.period}` : r.day ? ` · ${r.day}` : ""} · ${r.done ? "done by " + esc(who(r.by)) : "open, owner " + esc(who(r.by))} · procedure ${esc(r.ver)}${p.due.kind !== "fixed" ? ` · due ${dueOf(p, r, true)} <span class="note">(${esc(p.rule)})</span>` : ` · due ${r.due}`}`; }
    if (r.kind === "input") return `Input arrived: ${esc(r.name)} (for ${r.task})`;
    if (r.kind === "approval") return `Approval of ${r.task} by ${esc(who(r.by))}`;
    if (r.kind === "procver") return `Procedure ${r.proc} ${esc(r.ver)} saved by ${esc(who(r.by))}: ${esc(r.text)}`;
    if (r.kind === "issue") return `Issue logged by ${esc(who(r.by))}: ${esc(r.text)} · closed ${r.closed}${r.link ? ` · fix link ${r.link}` : " · no fix link"}`;
    if (r.kind === "reminder") return `Reminder for ${r.task} sent to ${esc(who(r.to))}`;
    if (r.kind === "assign") return `${r.task} assigned to ${esc(who(r.to))}${r.by ? " by " + esc(who(r.by)) : " by the recurring engine"}`;
    return esc(r.text || "");
  }
  function calendar(month, c, o) {
    const first = month + "-01", start = wd(first) === 0 ? 6 : wd(first) - 1, end = monthEnd(month), marks = {};
    c.recs.filter((r) => r.kind === "task" && PROCS[r.proc].due.kind !== "fixed").forEach((t) => { const p = PROCS[t.proc]; const a = dueOf(p, t, true).slice(0, 10), b = dueOf(p, t, false).slice(0, 10); (marks[a] = marks[a] || []).push("due"); if (b !== a) (marks[b] = marks[b] || []).push("naive"); if (t.done) (marks[day(t.done)] = marks[day(t.done)] || []).push("done"); });
    if (c.sched) { let f = c.sched.from; while (wd(f) !== 5) f = addDays(f, 1); for (; f <= c.sched.to; f = addDays(f, 7)) { const e = dueOf(PROCS[c.sched.proc], { day: f }, true).slice(0, 10); if (!c.recs.some((t) => t.day === f || t.day === e)) (marks[e] = marks[e] || []).push("missing"); } }
    let h = `<div class="label" style="margin-top:12px">${new Date(first + "T00:00:00Z").toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })} (synthetic holiday calendar)</div><table class="dym-cal"><tr>${["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => `<th>${d}</th>`).join("")}</tr><tr>`;
    for (let i = 0; i < start; i++) h += "<td></td>";
    for (let d = first, i = start; d <= end; d = addDays(d, 1), i++) {
      if (i && i % 7 === 0) h += "</tr><tr>";
      const m = marks[d] || [], bg = HOL[d] ? "var(--warn-soft)" : isBD(d, false) ? "#fff" : "#f0efe9";
      h += `<td style="background:${bg}"><div>${+d.slice(8)}</div>${HOL[d] ? '<span class="pill warn">holiday</span>' : ""}${m.includes("due") ? '<span class="pill info">due</span>' : ""}${m.includes("naive") ? '<span class="pill bad">due if holiday ignored</span>' : ""}${m.includes("done") ? '<span class="pill good">done</span>' : ""}${m.includes("missing") ? '<span class="pill bad">no task</span>' : ""}</td>`;
    }
    return h + "</tr></table>";
  }
  function render() {
    const o = opts(), A = scoreAll(o), n = CASES.length;
    $("dym-tabs").innerHTML = ["v1.0", "v2.0", "own"].map((k) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${k === "own" ? "Your rules" : "Alert rules " + k}</button>`).join("");
    const dis = current === "own" ? "" : "disabled";
    $("dym-opts").innerHTML = `<div class="label">What these rules check ${current === "own" ? "(change them)" : "(pick ‘Your rules’ to change them)"}</div>` + OPTS.map((x) => x.sel
      ? `<label class="small" style="display:block;margin:5px 0">${esc(x.label)} <select data-o="${x.k}" style="width:auto;display:inline-block" ${dis}>${x.sel.map(([v, l]) => `<option value="${v}" ${o[x.k] === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
      : `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-o="${x.k}" ${o[x.k] ? "checked" : ""} ${dis}> ${esc(x.label)}</label>`).join("") +
      `<div class="note small" style="margin-top:6px">Always on: late completion, same-account approval, issue closed with no link.</div>`;
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    $("dym-stats").innerHTML = card("Findings caught", `${A.caught}/${A.nGold}`, "hand-marked findings the rules raised", A.caught < A.nGold) +
      card("False findings", A.falseF, "raised where the hand mark has none", A.falseF > 0) +
      card("Missing evidence links", A.missLinks, "findings caught without every record behind them", A.missLinks > 0) +
      card("Cases fully right", `${A.pass}/${n}`, `${A.cleanPass}/${A.clean.length} clean cases left clean`, A.pass < n);
    $("dym-table").innerHTML = `<tr><th>Case</th><th>Trap</th><th>Hand mark</th><th>These rules raised</th><th>Result</th></tr>` + A.S.map((x, i) =>
      `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${x.c.id}</b><div class="small note">${esc(x.c.title)}</div></td><td class="small">${esc(x.c.tag)}</td>
      <td class="small">${x.c.gold.length ? x.c.gold.map((g) => esc(TYPES[g.type])).join("; ") : '<span class="note">no finding</span>'}</td><td class="small">${x.got.length ? x.got.map((f) => esc(TYPES[f.type])).join("; ") : '<span class="note">nothing</span>'}</td>
      <td>${x.pass ? '<span class="pill good">right</span>' : [x.rows.some((r) => !r.caught) ? '<span class="pill bad">missed</span>' : "", x.falseF.length ? '<span class="pill bad">false finding</span>' : "", x.missLinks ? '<span class="pill warn">evidence link missing</span>' : ""].join(" ")}</td></tr>`).join("");
    const x = A.S[sel], c = x.c, goldEv = new Set(c.gold.flatMap((g) => g.ev)), gotEv = new Set(x.got.flatMap((f) => f.ev));
    const people = [...new Set(c.recs.flatMap((r) => [r.by, r.to]).filter((u) => u && ACCOUNTS[u]))];
    const trail = c.recs.map((r) => ({ id: r.id, at: r.kind === "task" ? r.done || "open" : r.at, html: recText(r) })).concat(people.filter((u) => goldEv.has(u) || gotEv.has(u) || ACCOUNTS[u].left || people.some((v) => v !== u && ACCOUNTS[v].person === ACCOUNTS[u].person)).map((u) => ({ id: u, at: "directory", html: `Directory: ${esc(ACCOUNTS[u].name)}, ${esc(ACCOUNTS[u].role)}, person ${ACCOUNTS[u].person}${ACCOUNTS[u].left ? `, <b>left ${ACCOUNTS[u].left}</b>` : ""}` })))
      .sort((a, b) => (a.at === "directory") - (b.at === "directory") || (a.at === "open") - (b.at === "open") || String(a.at).localeCompare(String(b.at)));
    const mark = (id) => `${goldEv.has(id) ? '<span class="pill good" title="behind the hand-marked finding">mark</span> ' : ""}${gotEv.has(id) ? `<span class="pill ${goldEv.has(id) ? "info" : "bad"}" title="cited by these rules">cited</span>` : goldEv.has(id) && x.rows.some((r) => r.caught) ? '<span class="pill warn">not cited</span>' : ""}`;
    $("dym-trail").innerHTML = `<div class="label">${c.id} audit trail · ${esc(FIRM)}</div><div class="tablewrap" style="border:0"><table><tr><th>When</th><th>Record</th><th>What the log shows</th><th></th></tr>${trail.map((t) => `<tr><td class="mono small">${esc(t.at)}</td><td class="mono small">${t.id}</td><td class="small">${t.html}</td><td class="small" style="white-space:nowrap">${mark(t.id)}</td></tr>`).join("")}</table></div>
      ${["AC-903", "AC-904", "AC-907", "AC-911", "AC-916"].includes(c.id) ? calendar("2026-11", c, o) : ""}`;
    $("dym-find").innerHTML = `<div class="label">Hand mark</div>${c.gold.length ? c.gold.map((g) => `<div class="small"><b>${esc(TYPES[g.type])}</b> · records ${g.ev.join(", ")}</div>`).join("") : '<div class="small">No finding: this case should pass.</div>'}
      <div class="label" style="margin-top:12px">What these rules raised</div>${x.got.length ? x.got.map((f) => { const ok = c.gold.some((g) => g.type === f.type); return `<div class="small" style="margin:4px 0"><span class="pill ${ok ? "good" : "bad"}">${ok ? "matches" : "false"}</span> <b>${esc(TYPES[f.type])}</b>: ${esc(f.why)} <span class="note">cites ${f.ev.join(", ")}</span></div>`; }).join("") : '<div class="small">Nothing.</div>'}
      ${x.rows.filter((r) => r.caught && r.missing.length).map((r) => `<div class="small" style="margin-top:6px"><span class="pill warn">link missing</span> the finding does not cite ${r.missing.join(", ")}, so an auditor would have to find it by hand.</div>`).join("")}
      ${x.rows.filter((r) => !r.caught).map((r) => `<div class="small" style="margin-top:6px"><span class="pill bad">missed</span> ${esc(TYPES[r.g.type])} (records ${r.g.ev.join(", ")})</div>`).join("")}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("dym-tabs").onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; current = b.dataset.k; render(); };
    $("dym-opts").onchange = (ev) => { const k = ev.target.dataset.o; if (!k || current !== "own") return; const sp = OPTS.find((x) => x.k === k); own[k] = sp && sp.sel ? ev.target.value : ev.target.checked; render(); };
    $("dym-table").onclick = (ev) => { const tr = ev.target.closest("tr[data-i]"); if (!tr) return; sel = +tr.dataset.i; render(); };
    render();
  });
})();
