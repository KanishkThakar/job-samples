/* Policy to decision gap test set (demo). A short invented refund policy with three clauses (one amended halfway through
   the log), ten decisions from its log and three outcome checks, with hard cases planted on purpose: "unless" inside a
   threshold clause, a limit that is per customer while the log is per account, a mid-period amendment, an exception
   agreed by email and never written down, an outcome gain that came from an easier month, a sample too small to judge,
   and plain breaches that should be easy. Every decision is marked by hand as following, departing or unclear with the
   clause that settles it. A rule reading (the "release") evaluates each decision and each outcome claim; the tool scores
   misread clauses, false departures, missed departures and outcome claims the data cannot support. All data is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const money = (v) => "$" + v.toFixed(2);
  const AMEND = "2026-10-16";
  const POLICY = [
    { id: "R1 v1", text: "Refunds above $200 need a second approver, unless the order is under warranty.", until: "2026-10-15" },
    { id: "R1 v2", text: "Refunds above $150 need a second approver, unless the order is under warranty.", from: AMEND },
    { id: "R2", text: "Refunds to one customer must not exceed $500 in any 30 days." },
    { id: "R3", text: "Goodwill credits are not allowed, except for orders delayed more than 10 days." }
  ];
  const ACCOUNTS = { "AC-9301": "CU-9001", "AC-9302": "CU-9002", "AC-9303": "CU-9003", "AC-9304": "CU-9004", "AC-9305": "CU-9005", "AC-9306": "CU-9006", "AC-9307": "CU-9006", "AC-9308": "CU-9007", "AC-9309": "CU-9008" };
  const NOTES = { D9: "Email from the support lead, 3 Nov: credit allowed for the courier strike week. Not added to the policy." };

  // gold = label marked by hand, with the clause that settles it.
  const CASES = [
    { id: "D1", tag: "plain, under threshold", date: "2026-10-02", acct: "AC-9301", kind: "refund", amt: 120, approvers: 1, gold: "following", clause: "R1 v1" },
    { id: "D2", tag: "plain breach", date: "2026-10-05", acct: "AC-9302", kind: "refund", amt: 260, approvers: 1, gold: "departing", clause: "R1 v1" },
    { id: "D3", tag: "unless warranty", date: "2026-10-07", acct: "AC-9303", kind: "refund", amt: 240, approvers: 1, warranty: true, gold: "following", clause: "R1 v1" },
    { id: "D4", tag: "before the amendment", date: "2026-10-10", acct: "AC-9304", kind: "refund", amt: 180, approvers: 1, gold: "following", clause: "R1 v1" },
    { id: "D5", tag: "after the amendment", date: "2026-11-02", acct: "AC-9305", kind: "refund", amt: 180, approvers: 1, gold: "departing", clause: "R1 v2" },
    { id: "D6", tag: "per customer, first account", date: "2026-11-04", acct: "AC-9306", kind: "refund", amt: 140, approvers: 1, gold: "following", clause: "R2" },
    { id: "D7", tag: "per customer, second account", date: "2026-11-12", acct: "AC-9307", kind: "refund", amt: 140, approvers: 1, prior: [["AC-9306", "2026-10-20", 240], ["AC-9306", "2026-11-04", 140]], gold: "departing", clause: "R2" },
    { id: "D8", tag: "except long delay", date: "2026-11-06", acct: "AC-9308", kind: "credit", amt: 25, delay: 14, gold: "following", clause: "R3" },
    { id: "D9", tag: "exception agreed by email", date: "2026-11-05", acct: "AC-9309", kind: "credit", amt: 25, delay: 4, gold: "unclear", clause: "R3" },
    { id: "D10", tag: "plain goodwill breach", date: "2026-11-20", acct: "AC-9302", kind: "credit", amt: 30, delay: 2, gold: "departing", clause: "R3" }
  ];
  // D6 also carries the October refund on AC-9306 for the 30-day window.
  CASES[5].prior = [["AC-9306", "2026-10-20", 240]];

  // Outcome checks: repeat-contact rate for decisions that departed vs followed, split by month. gold: harmful, none or cannot tell.
  const OUTCOMES = [
    { id: "O1", tag: "better month, not better practice", claim: "Skipping the second approver lowered repeat contacts", months: [{ m: "Oct", dep: [40, 8], fol: [160, 32] }, { m: "Nov", dep: [160, 16], fol: [40, 4] }], gold: "none" },
    { id: "O2", tag: "real harm in both months", claim: "Goodwill credits outside policy raised repeat contacts", months: [{ m: "Oct", dep: [90, 18], fol: [110, 11] }, { m: "Nov", dep: [100, 19], fol: [100, 9] }], gold: "harmful" },
    { id: "O3", tag: "too few to judge", claim: "Refunds over the customer limit raised churn", months: [{ m: "Nov", dep: [12, 3], fol: [188, 19] }], gold: "cannot tell" }
  ];

  const OPTIONS = {
    unless: [["scope", "Apply the unless exception to the threshold"], ["ignore", "Read the threshold without its exception"]],
    unit: [["customer", "Sum the limit per customer"], ["account", "Sum the limit per account"]],
    version: [["dated", "Use the clause in force on the decision date"], ["latest", "Use the latest clause for every decision"]],
    email: [["unclear", "Mark undocumented exceptions as unclear"], ["breach", "Treat undocumented exceptions as breaches"]],
    outcome: [["within", "Compare within each month"], ["raw", "Compare raw totals"]],
    minn: [["30", "Need 30 or more departing decisions"], ["0", "No minimum sample"]]
  };
  const LABEL = { unless: "Unless clauses", unit: "Limit unit", version: "Amendments", email: "Undocumented practice", outcome: "Outcome comparison", minn: "Sample size" };
  const RELEASES = {
    "Release A": { unless: "ignore", unit: "customer", version: "latest", email: "unclear", outcome: "raw", minn: "30" },
    "Release B": { unless: "scope", unit: "account", version: "dated", email: "breach", outcome: "within", minn: "0" }
  };
  const custom = { unless: "scope", unit: "customer", version: "dated", email: "unclear", outcome: "within", minn: "30" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;

  function evaluate(c, o) {
    if (c.kind === "refund") {
      const r1 = o.version === "latest" || c.date >= AMEND ? "R1 v2" : "R1 v1", thr = r1 === "R1 v2" ? 150 : 200;
      const key = (a) => (o.unit === "customer" ? ACCOUNTS[a] : a);
      const window = (c.prior || []).filter(([a, d]) => key(a) === key(c.acct) && days(d, c.date) < 30).reduce((s, p) => s + p[2], 0) + c.amt;
      if (window > 500) return { label: "departing", clause: "R2", why: money(window) + " in 30 days for " + key(c.acct) + ", limit $500.00" };
      if (c.amt > thr && c.approvers < 2) {
        if (c.warranty && o.unless === "scope") return { label: "following", clause: r1, why: "over " + money(thr) + " but under warranty" };
        return { label: "departing", clause: r1, why: money(c.amt) + " over " + money(thr) + " with " + c.approvers + " approver" };
      }
      return { label: "following", clause: c.prior ? "R2" : r1, why: money(c.amt) + " within " + money(thr) + "; " + money(window) + " in 30 days for " + key(c.acct) };
    }
    if (c.delay > 10) return { label: "following", clause: "R3", why: "delay " + c.delay + " days, over 10" };
    if (NOTES[c.id] && o.email === "unclear") return { label: "unclear", clause: "R3", why: "delay " + c.delay + " days; exception agreed outside the policy" };
    return { label: "departing", clause: "R3", why: "delay " + c.delay + " days, not over 10" };
  }
  const rate = (p) => (p[0] ? p[1] / p[0] : 0);
  function judgeOutcome(x, o) {
    const nDep = x.months.reduce((s, m) => s + m.dep[0], 0);
    let diff;
    if (o.outcome === "raw") { const D = x.months.reduce((s, m) => [s[0] + m.dep[0], s[1] + m.dep[1]], [0, 0]), F = x.months.reduce((s, m) => [s[0] + m.fol[0], s[1] + m.fol[1]], [0, 0]); diff = rate(D) - rate(F); }
    else { const W = x.months.reduce((s, m) => s + m.dep[0] + m.fol[0], 0); diff = x.months.reduce((s, m) => s + (rate(m.dep) - rate(m.fol)) * (m.dep[0] + m.fol[0]), 0) / W; }
    const pts = Math.round(diff * 1000) / 10;
    if (nDep < Number(o.minn)) return { label: "cannot tell", pts, nDep };
    return { label: Math.abs(pts) < 2 ? "none" : pts > 0 ? "harmful" : "helpful", pts, nDep };
  }
  function score(c, r) {
    const falseDep = r.label === "departing" && c.gold !== "departing", missed = c.gold === "departing" && r.label !== "departing", misread = r.clause !== c.clause;
    return { r, falseDep, missed, misread, ok: r.label === c.gold && !misread };
  }
  const runAll = (o) => CASES.map((c) => ({ c, s: score(c, evaluate(c, o)) }));
  const runOut = (o) => OUTCOMES.map((x) => { const j = judgeOutcome(x, o); return { x, j, ok: j.label === x.gold }; });
  const API = { CASES, OUTCOMES, RELEASES, OPTIONS, custom, evaluate, judgeOutcome, score, runAll, runOut };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "D3";
  const pillOf = { following: "good", departing: "bad", unclear: "warn" };
  function render() {
    $("nmg-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("nmg-custom").style.display = ver === "Custom" ? "" : "none";
    const o = optsFor(ver), R = runAll(o), A = runAll(RELEASES["Release A"]), O = runOut(o);
    const cnt = (k) => R.filter((r) => r.s[k]).length, ok = R.filter((r) => r.s.ok).length, badOut = O.filter((q) => !q.ok).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("nmg-stats").innerHTML = st("Decisions read right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + st("False departures", cnt("falseDep"), cnt("falseDep") ? "bad" : "good", "staff reported for breaking a rule they kept") + st("Missed departures", cnt("missed"), cnt("missed") ? "bad" : "good", "breaches reported as following") + st("Outcome claims wrong", badOut, badOut ? "bad" : "good", "of " + O.length + " checks the data cannot support as stated");
    const worse = R.filter((r, i) => !r.s.ok && A[i].s.ok).map((r) => r.c.id), better = R.filter((r, i) => r.s.ok && !A[i].s.ok).map((r) => r.c.id);
    $("nmg-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("nmg-policy").innerHTML = POLICY.map((p) => `<div class="nmg-cl"><b class="mono">${p.id}</b> ${esc(p.text)} <span class="small">${p.until ? "in force until " + p.until : p.from ? "in force from " + p.from : ""}</span></div>`).join("");
    $("nmg-list").innerHTML = R.map((r) => `<button class="case ${r.s.ok ? "pass" : "fail"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${r.c.date}</b><div class="meta">${esc(r.c.tag)}</div><span class="pill ${pillOf[r.s.r.label]}">${r.s.r.label}</span> <span class="small">hand-marked ${r.c.gold}</span></button>`).join("");
    const x = R.find((q) => q.c.id === sel), c = x.c, s = x.s;
    const v = s.falseDep ? '<span class="pill bad">false departure</span>' : s.missed ? '<span class="pill bad">missed departure</span>' : s.misread ? '<span class="pill warn">right label, wrong clause</span>' : s.ok ? '<span class="pill good">right label and clause</span>' : '<span class="pill warn">wrong label</span>';
    const row = (k, val) => `<tr><td>${k}</td><td>${val}</td></tr>`;
    $("nmg-detail").innerHTML = `<div class="label">${c.id}: ${esc(c.tag)}</div><div class="nmg-wrap"><table style="min-width:440px"><tbody>${row("Date", c.date)}${row("Account", c.acct + " (customer " + ACCOUNTS[c.acct] + ")")}${row(c.kind === "refund" ? "Refund" : "Goodwill credit", money(c.amt))}${c.kind === "refund" ? row("Approvers", c.approvers) + row("Warranty", c.warranty ? "yes" : "no") + row("Earlier refunds", c.prior ? c.prior.map((p) => p[0] + " " + p[1] + " " + money(p[2])).join("; ") : "none") : row("Delay", c.delay + " days")}${NOTES[c.id] ? row("Note in the log", esc(NOTES[c.id])) : ""}${row("This release", '<span class="pill ' + pillOf[s.r.label] + '">' + s.r.label + "</span> under " + s.r.clause + ": " + esc(s.r.why))}${row("Hand-marked", c.gold + " under " + c.clause)}</tbody></table></div><p>${v}</p>`;
    $("nmg-out").innerHTML = `<div class="nmg-wrap"><table style="min-width:560px"><thead><tr><th>Check</th><th>By month: departing vs following (repeat contacts)</th><th>Difference</th><th>Release says</th><th>Hand-marked</th></tr></thead><tbody>${O.map((q) => `<tr><td><b>${q.x.id}</b> ${esc(q.x.claim)}<div class="small">${esc(q.x.tag)}</div></td><td class="small">${q.x.months.map((m) => m.m + ": " + m.dep[1] + "/" + m.dep[0] + " vs " + m.fol[1] + "/" + m.fol[0]).join("<br>")}</td><td>${q.j.pts > 0 ? "+" : ""}${q.j.pts.toFixed(1)} pts</td><td><span class="pill ${q.ok ? "good" : "bad"}">${q.j.label}</span></td><td>${q.x.gold}</td></tr>`).join("")}</tbody></table></div>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("nmg-custom").innerHTML = `<div class="label">Build your own rule reading</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="nmg-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("nmg-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("nmg-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("nmg-c-" + k).onchange = () => { custom[k] = $("nmg-c-" + k).value; render(); }));
    render();
  });
})();
