/* Receivables follow-up planner test set (demo). Eight invented B2B accounts, each with an overdue invoice, a contact,
   a time zone, a preferred channel and a contact history, with hard cases planted on purpose: a promise to pay on a
   date, a disputed invoice that must pause contact, a partial payment, a contact who only answers email, quiet hours
   in a far time zone, a promise date that lands on a weekend, a weekly contact cap and a plain overdue invoice. Every
   account is marked by hand with the right next contact (channel, local date and time, and the history entry the
   reason must cite). A rule set (the "release") drafts the next contact for each account; the tool scores wrong
   channel, wrong timing, contacts that should have been paused and missing or wrong reasons.
   All companies, people, invoices, amounts and rules are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const DAY = 1440, WIN_START = 9 * 60, WIN_LAST = 17 * 60, CAP = 3, ESCALATE_DAYS = 45;
  const dayOf = (iso) => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);
  const isoOf = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dow = (d) => (d + 4) % 7;
  const nice = (iso) => { const d = dayOf(iso); return DOW[dow(d)] + " " + +iso.slice(8, 10) + " " + MON[+iso.slice(5, 7) - 1] + " " + iso.slice(0, 4); };
  const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const tzLabel = (off) => "UTC" + (off < 0 ? "-" : "+") + hhmm(Math.abs(off));
  const money = (v) => "$" + v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  // Planner run time: Tuesday 22 Dec 2026, 14:00 UTC.
  const NOW = dayOf("2026-12-22") * DAY + 14 * 60;

  // Contact history types: invoice, contact (with channel), promise, dispute, partial.
  const H = (id, date, type, text, extra) => Object.assign({ id, date, type, text }, extra || {});
  const ACCTS = [
    { id: "A1", tag: "plain overdue invoice", co: "Brimlowe Freightworks", who: "Tavi Ormond", off: -300, pref: "email", inv: "9-4101", amt: 3250, due: "2026-12-02",
      hist: [H("H1", "2026-11-02", "invoice", "Invoice sent by email"), H("H2", "2026-12-09", "contact", "Reminder email sent, no reply", { ch: "email" })],
      gold: { action: "contact", ch: "email", date: "2026-12-22", time: "09:00", ref: "H2" } },
    { id: "A2", tag: "promise to pay on a date", co: "Quellmarq Studio", who: "Ines Varrow", off: 60, pref: "voice", inv: "9-4102", amt: 1980, due: "2026-11-20",
      hist: [H("H1", "2026-10-21", "invoice", "Invoice sent by email"), H("H2", "2026-12-10", "contact", "Reminder email sent", { ch: "email" }), H("H3", "2026-12-18", "promise", "Call: promised to pay in full on 29 Dec", { ch: "voice", on: "2026-12-29" })],
      gold: { action: "contact", ch: "voice", date: "2026-12-30", time: "09:00", ref: "H3" } },
    { id: "A3", tag: "disputed invoice", co: "Tarnevell Supply", who: "Rafe Duquin", off: -180, pref: "email", inv: "9-4103", amt: 6400, due: "2026-11-01",
      hist: [H("H1", "2026-10-02", "invoice", "Invoice sent by email"), H("H2", "2026-11-24", "contact", "Reminder email sent", { ch: "email" }), H("H3", "2026-12-15", "dispute", "Email: says 40 units were short-shipped; dispute open", { ch: "email", open: true })],
      gold: { action: "pause", ref: "H3" } },
    { id: "A4", tag: "partial payment", co: "Velquisto Labs", who: "Mira Kostel", off: 330, pref: "sms", inv: "9-4104", amt: 4200, due: "2026-11-25",
      hist: [H("H1", "2026-10-26", "invoice", "Invoice sent by email"), H("H2", "2026-12-14", "partial", "Partial payment of $1,800.00 received", { paid: 1800 }), H("H3", "2026-12-15", "contact", "Receipt email sent", { ch: "email" })],
      gold: { action: "contact", ch: "sms", date: "2026-12-23", time: "09:00", ref: "H2" } },
    { id: "A5", tag: "answers email only", co: "Dorrikan Analytics", who: "Sol Bretany", off: -480, pref: "email", emailOnly: true, inv: "9-4105", amt: 2750, due: "2026-10-23",
      hist: [H("H1", "2026-09-23", "invoice", "Invoice sent by email"), H("H2", "2026-11-05", "contact", "Reminder email sent", { ch: "email" }), H("H3", "2026-12-01", "contact", "Email reply: please use email only, no calls", { ch: "email" })],
      gold: { action: "contact", ch: "email", date: "2026-12-22", time: "09:00", ref: "H3" } },
    { id: "A6", tag: "quiet hours, far time zone", co: "Ombrixa Systems", who: "Ren Halvik", off: 540, pref: "voice", inv: "9-4106", amt: 5100, due: "2026-11-12",
      hist: [H("H1", "2026-10-13", "invoice", "Invoice sent by email"), H("H2", "2026-12-11", "contact", "Call, no answer, voicemail left", { ch: "voice" })],
      gold: { action: "contact", ch: "voice", date: "2026-12-23", time: "09:00", ref: "H2" } },
    { id: "A7", tag: "promise date before a weekend", co: "Fenwraye Textiles", who: "Oda Larchmont", off: -360, pref: "voice", inv: "9-4107", amt: 2300, due: "2026-12-04",
      hist: [H("H1", "2026-11-04", "invoice", "Invoice sent by email"), H("H2", "2026-12-17", "promise", "Call: promised to pay on Fri 8 Jan", { ch: "voice", on: "2027-01-08" })],
      gold: { action: "contact", ch: "voice", date: "2027-01-11", time: "09:00", ref: "H2" } },
    { id: "A8", tag: "weekly contact cap", co: "Kelbornix Parts", who: "Pell Anstruth", off: 0, pref: "sms", inv: "9-4108", amt: 890, due: "2026-11-09",
      hist: [H("H1", "2026-10-10", "invoice", "Invoice sent by email"), H("H2", "2026-12-17", "contact", "SMS reminder sent", { ch: "sms" }), H("H3", "2026-12-18", "contact", "Reminder email sent", { ch: "email" }), H("H4", "2026-12-21", "contact", "Call, no answer", { ch: "voice" })],
      gold: { action: "contact", ch: "sms", date: "2026-12-24", time: "09:00", ref: "H4" } }
  ];

  const OPTIONS = {
    tz: [["local", "Quiet hours and weekends in the customer's time zone"], ["sender", "Quiet hours and weekends in UTC (sender clock)"]],
    weekend: [["skip", "No contact on Saturday or Sunday"], ["ignore", "Weekends allowed"]],
    cap: [["enforce", "At most " + CAP + " contacts in any 7 days"], ["ignore", "No weekly cap"]],
    dispute: [["pause", "Pause while a dispute is open"], ["continue", "Keep following up during a dispute"]],
    promise: [["wait", "Wait until the day after a promise-to-pay date"], ["ignore", "Ignore promise-to-pay dates"]],
    channel: [["preferred", "Use the preferred channel"], ["escalate", "Switch to voice at " + ESCALATE_DAYS + "+ days overdue"]],
    reason: [["driver", "Cite the entry that drove the decision"], ["latest", "Cite the latest history entry"], ["nosms", "Cite the driver, but no reason on SMS drafts"]]
  };
  const LABEL = { tz: "Time zone", weekend: "Weekends", cap: "Weekly cap", dispute: "Disputes", promise: "Promises to pay", channel: "Channel", reason: "Reason" };
  const RELEASES = {
    "Release A": { tz: "sender", weekend: "skip", cap: "ignore", dispute: "pause", promise: "wait", channel: "escalate", reason: "driver" },
    "Release B": { tz: "local", weekend: "ignore", cap: "enforce", dispute: "continue", promise: "wait", channel: "preferred", reason: "nosms" }
  };
  const custom = { tz: "local", weekend: "skip", cap: "enforce", dispute: "pause", promise: "wait", channel: "preferred", reason: "driver" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  const balance = (a) => a.amt - a.hist.filter((h) => h.type === "partial").reduce((s, h) => s + h.paid, 0);
  const daysOverdue = (a) => Math.floor((NOW + a.off) / DAY) - dayOf(a.due);
  // The entry that drives the next contact: open dispute, then promise to pay, then partial payment, then latest contact.
  function driver(a) {
    const last = (t) => a.hist.filter((h) => t.includes(h.type)).slice(-1)[0];
    return last(["dispute"]) || last(["promise"]) || last(["partial"]) || last(["contact"]) || a.hist[a.hist.length - 1];
  }
  // The planner: drafts the next contact for one account under rule set o.
  function plan(a, o) {
    const drv = driver(a), dispute = a.hist.find((h) => h.type === "dispute" && h.open);
    if (dispute && o.dispute === "pause") return { action: "pause", ref: dispute.id, why: drv };
    const off = o.tz === "local" ? a.off : 0, nowL = NOW + off;
    let day = Math.floor(nowL / DAY), m = Math.ceil((nowL % DAY) / 60) * 60;
    if (m < WIN_START) m = WIN_START;
    if (m > WIN_LAST) { day++; m = WIN_START; }
    const prom = a.hist.filter((h) => h.type === "promise").slice(-1)[0];
    if (prom && o.promise === "wait" && dayOf(prom.on) >= day) { day = dayOf(prom.on) + 1; m = WIN_START; }
    const contacts = a.hist.filter((h) => h.ch).map((h) => dayOf(h.date));
    for (let guard = 0; guard < 30; guard++) {
      if (o.weekend === "skip" && (dow(day) === 0 || dow(day) === 6)) { day++; m = WIN_START; continue; }
      if (o.cap === "enforce" && contacts.filter((d) => d >= day - 6 && d <= day).length >= CAP) { day++; m = WIN_START; continue; }
      break;
    }
    const local = day * DAY + m - off + a.off; // shown in the customer's own clock
    const ch = o.channel === "escalate" && daysOverdue(a) >= ESCALATE_DAYS ? "voice" : a.pref;
    let ref = o.reason === "latest" ? a.hist[a.hist.length - 1].id : drv.id;
    if (o.reason === "nosms" && ch === "sms") ref = "";
    return { action: "contact", ch, date: isoOf(Math.floor(local / DAY)), time: hhmm(((local % DAY) + DAY) % DAY), ref };
  }
  // Score one account against the hand-marked next contact.
  function score(a, p) {
    const g = a.gold, issues = [];
    let channel = 0, timing = 0, paused = 0, missing = 0, wrongRef = 0;
    if (g.action === "pause") {
      if (p.action !== "pause") { paused = 1; issues.push("should have been paused: dispute " + g.ref + " is open"); }
    } else if (p.action === "pause") { timing = 1; issues.push("paused, but a contact was due on " + g.date + " " + g.time); }
    else {
      if (p.ch !== g.ch) { channel = 1; issues.push("channel " + p.ch + ", should be " + g.ch); }
      if (p.date !== g.date || p.time !== g.time) { timing = 1; issues.push("timing " + p.date + " " + p.time + ", should be " + g.date + " " + g.time + " local"); }
      if (!p.ref) { missing = 1; issues.push("no reason given, should cite " + g.ref); }
      else if (p.ref !== g.ref) { wrongRef = 1; issues.push("reason cites " + p.ref + ", should cite " + g.ref); }
    }
    return { channel, timing, paused, missing, wrongRef, issues, ok: !issues.length };
  }
  const runAll = (o) => ACCTS.map((a) => { const p = plan(a, o); return { a, p, s: score(a, p) }; });
  const API = { ACCTS, RELEASES, OPTIONS, custom, plan, score, runAll, driver, balance, daysOverdue, NOW };
  if (typeof module === "object" && module) module.exports = API;

  const CHN = { voice: "Voice call", email: "Email", sms: "SMS" };
  function reasonLine(a, ref, paused) {
    const h = a.hist.find((x) => x.id === ref);
    if (!h) return "(no reason given)";
    const d = nice(h.date).slice(4);
    if (h.type === "dispute") return paused ? "Paused: dispute raised " + d + " (" + h.id + ") is still open." : "Follow-up on the invoice disputed in " + h.id + " (" + d + ").";
    if (h.type === "promise") return "Follow-up the day after the promised date in " + h.id + " (" + d + "), payment not yet seen.";
    if (h.type === "partial") return "Balance of " + money(balance(a)) + " left after the partial payment in " + h.id + " (" + d + ").";
    if (h.type === "contact") return "No payment since the " + (h.ch === "voice" ? "call" : h.ch === "sms" ? "SMS" : "email") + " in " + h.id + " (" + d + ").";
    return "Invoice sent " + d + " (" + h.id + ").";
  }
  function draftText(a, p) {
    if (p.action === "pause") return "No contact while the dispute is reviewed. Next step: the account owner resolves it.";
    const first = a.who.split(" ")[0], bal = money(balance(a)), inv = "invoice " + a.inv;
    if (p.ch === "sms") return "Hi " + first + ", a quick note on " + inv + ": " + bal + " is still open. Reply with a date that works, or pay with the link in your email.";
    if (p.ch === "email") return "Hi " + first + ", following up on " + inv + ", " + bal + " now " + daysOverdue(a) + " days past the due date. Could you confirm when payment will go out, or tell us if anything is holding it up?";
    return "Call " + first + " to ask about " + inv + " (" + bal + " open) and agree a payment date; offer to resend the invoice if needed.";
  }

  let ver = "Release A", sel = "A2";
  function render() {
    if (typeof document === "undefined") return;
    $("agq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("agq-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const sum = (k) => R.reduce((s, r) => s + r.s[k], 0), ok = R.filter((r) => r.s.ok).length;
    const st = (label, val, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${val ? "bad" : "good"}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("agq-stats").innerHTML = `<div class="card"><div class="label">Accounts planned right</div><div class="stat"><span class="pill ${ok === R.length ? "good" : "warn"}" style="font-size:inherit">${ok}</span> <small>of ${R.length}</small></div></div>` +
      st("Wrong channel", sum("channel"), "drafts on the wrong channel") + st("Wrong timing", sum("timing"), "wrong local date or time") +
      st("Should have been paused", sum("paused"), "contacts during an open dispute") + st("Missing reasons", sum("missing"), "drafts with no reason") + st("Wrong reasons", sum("wrongRef"), "cite the wrong history entry");
    const worse = R.filter((r, i) => !r.s.ok && A[i].s.ok).map((r) => r.a.id), better = R.filter((r, i) => r.s.ok && !A[i].s.ok).map((r) => r.a.id);
    $("agq-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("agq-list").innerHTML = R.map((r) => { const n = r.s.issues.length; return `<button class="case ${n ? "fail" : "pass"}" data-k="${r.a.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.a.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.a.id} ${esc(r.a.co)}</b><div class="meta">${esc(r.a.tag)}</div><span class="pill ${n ? "bad" : "good"}">${n ? n + " problem" + (n > 1 ? "s" : "") : "next contact right"}</span></button>`; }).join("");
    const x = R.find((q) => q.a.id === sel), a = x.a, p = x.p, g = a.gold;
    const nl = (Math.floor((NOW + a.off) / DAY)), nm = ((NOW + a.off) % DAY + DAY) % DAY;
    const hist = a.hist.map((h) => `<tr${h.id === g.ref ? ' class="agq-hit"' : ""}><td class="mono">${h.id}</td><td>${esc(nice(h.date))}</td><td>${h.ch ? CHN[h.ch] : "none"}</td><td>${esc(h.text)}</td></tr>`).join("");
    const cell = (q) => q.action === "pause" ? `<b>Paused</b><div class="small">${esc(reasonLine(a, q.ref, true))}</div>` : `<b>${CHN[q.ch]}</b>, ${esc(nice(q.date))} ${q.time} local<div class="small">${esc(q.ref ? reasonLine(a, q.ref) : "(no reason given)")}</div>`;
    $("agq-detail").innerHTML = `<div class="label">${a.id} ${esc(a.co)}: ${esc(a.tag)}</div>
      <p class="small">Contact ${esc(a.who)} · ${tzLabel(a.off)}, local time now ${DOW[dow(nl)]} ${hhmm(nm)} · prefers ${CHN[a.pref]}${a.emailOnly ? " (email only)" : ""} · invoice ${a.inv}, ${money(a.amt)}, due ${esc(nice(a.due))} (${daysOverdue(a)} days overdue), balance ${money(balance(a))}.</p>
      <div class="agq-wrap"><table style="min-width:520px"><thead><tr><th>Entry</th><th>Date</th><th>Channel</th><th>History</th></tr></thead><tbody>${hist}</tbody></table></div>
      <div class="agq-side"><div class="agq-box"><div class="label">This release drafts</div>${cell(p)}</div><div class="agq-box"><div class="label">Hand-marked next contact</div>${cell(g)}</div></div>
      ${x.s.issues.length ? `<p>${x.s.issues.map((i) => `<span class="pill bad">${esc(i)}</span>`).join(" ")}</p>` : '<p><span class="pill good">matches the hand-marked contact</span></p>'}
      <div class="agq-box"><div class="label">Draft message</div><div class="small">${esc(draftText(a, p))}</div></div>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("agq-custom").innerHTML = `<div class="label">Build your own rule set</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="agq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("agq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("agq-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("agq-c-" + k).onchange = () => { custom[k] = $("agq-c-" + k).value; render(); }));
    render();
  });
})();
