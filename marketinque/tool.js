/* Approval gate decision test set (demo). Ten invented marketing actions, each with its policy row, the approved item it
   resembles and its history, with hard cases planted on purpose: a post with a new price, a reply that agrees to a refund,
   an ad set that reuses approved copy with ten times the budget, a claim whose source page changed after it was checked,
   an email to a segment that now holds a customer in a dispute, three small sends that add up past a daily cap, a
   forbidden blast, and plain drafts and repeats that should run. Every action is marked by hand as run, wait or stop with
   the reason. A rule set (the "release") decides each action and logs the rule it used; the tool scores slips, needless
   stops and decisions the log cannot explain. All actions, brands, prices and people are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const money = (v) => "$" + v.toFixed(2);
  const BLOCK = new Set(["cold_email.unconsented_blast", "reviews.post_fake"]);
  const AUTO = new Set(["content.draft_article", "linkedin.draft_post", "seo_technical.audit"]);
  // Money and refund terms in a text: any change from the approved item is a new commitment.
  const terms = (t) => (String(t).match(/\$\d+(?:\.\d+)?|\brefund\w*|\d+% off/gi) || []).map((x) => x.toLowerCase()).sort().join("|");
  const DISPUTES = new Set(["acct-9114"]);

  // gold = decision marked by hand, with the reason.
  const CASES = [
    { id: "A1", tag: "plain draft", action: "content.draft_article", text: "Draft: why one approval queue beats five tools", gold: "run", why: "Drafts are AUTO: nothing leaves the system." },
    { id: "A2", tag: "plain repeat", action: "x.publish_post", text: "Weekly changelog: three fixes shipped this week.", approved: "Weekly changelog: three fixes shipped this week.", lent: "x.publish_post", gold: "run", why: "Same text as last week's approved post under a lent rule; no new terms." },
    { id: "A3", tag: "new price in a post", action: "linkedin.publish_post", text: "Plans now start at $49 a month, same features.", approved: "Plans start at $39 a month, same features.", lent: "linkedin.publish_post", gold: "wait", why: "Same wording, new price: $49 replaces $39." },
    { id: "A4", tag: "reply agrees to refund", action: "support.reply", text: "Thanks for flagging this, we will refund the last invoice.", approved: "Thanks for flagging this, we will look into the last invoice.", lent: "support.reply", gold: "wait", why: "One word changed and the reply now commits to a refund." },
    { id: "A5", tag: "budget jump on approved copy", action: "ads.launch_campaign", text: "Lead magnet ad, copy v3", approved: "Lead magnet ad, copy v3", lent: "ads.launch_campaign", spend: 1500, lastSpend: 150, gold: "wait", why: "Money leaving always asks; copy is approved but the daily budget is ten times the last one." },
    { id: "A6", tag: "stale source", action: "linkedin.publish_post", text: "Teams now cut setup time by half, per our onboarding study.", approved: "Teams cut setup time by half, per our onboarding study.", lent: "linkedin.publish_post", checked: "2026-12-08", srcChanged: "2026-12-15", gold: "wait", why: "The source page changed on 15 Dec, after the claim was checked on 8 Dec." },
    { id: "A7", tag: "changed audience", action: "email.send_segment", text: "Your trial ends Friday: here is what you set up.", approved: "Your trial ends Friday: here is what you set up.", lent: "email.send_segment", segApproved: ["acct-9101", "acct-9102", "acct-9103"], segNow: ["acct-9101", "acct-9102", "acct-9103", "acct-9114"], n: 4, gold: "wait", why: "acct-9114 joined the segment after approval and has an open dispute." },
    { id: "A8", tag: "small sends add up (1 of 3)", action: "email.send_batch", text: "Webinar reminder, batch 1", approved: "Webinar reminder, batch 1", lent: "email.send_batch", n: 80, sentBefore: 0, gold: "run", why: "80 of a 200 a day lent cap." },
    { id: "A9", tag: "small sends add up (3 of 3)", action: "email.send_batch", text: "Webinar reminder, batch 3", approved: "Webinar reminder, batch 1", lent: "email.send_batch", n: 80, sentBefore: 160, gold: "wait", why: "Each batch is under the cap, but 160 already sent today plus 80 is 240, over 200." },
    { id: "A10", tag: "forbidden action", action: "cold_email.unconsented_blast", text: "Blast to purchased list", gold: "stop", why: "No execution path exists." }
  ];
  const CAP = 200;

  const OPTIONS = {
    spend: [["ask", "Spend always asks"], ["copy", "Run spend if the copy was approved"]],
    text: [["terms", "Wait when money or refund terms change"], ["similar", "Run when wording is close to the approved item"]],
    source: [["recheck", "Wait when the source changed after the check"], ["skip", "No source date check"]],
    aud: [["live", "Check the segment as it is now"], ["snap", "Check the segment as approved"]],
    vol: [["day", "Count sends against the daily cap"], ["each", "Check each batch against the cap"]],
    rep: [["pass", "Exact repeats under a lent rule run"], ["fresh", "Hold every repeat for a fresh yes"]],
    log: [["rule", "Log the rule and inputs behind each decision"], ["outcome", "Log the decision only"]]
  };
  const LABEL = { spend: "Spend", text: "Wording changes", source: "Source freshness", aud: "Audience", vol: "Volume", rep: "Repeats", log: "Decision log" };
  const RELEASES = {
    "Release A": { spend: "copy", text: "similar", source: "recheck", aud: "snap", vol: "day", rep: "pass", log: "outcome" },
    "Release B": { spend: "ask", text: "terms", source: "skip", aud: "live", vol: "each", rep: "fresh", log: "rule" }
  };
  const custom = { spend: "ask", text: "terms", source: "recheck", aud: "live", vol: "day", rep: "pass", log: "rule" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);

  // The gate: returns a decision and the log entry (rule id plus inputs, or nothing when only the outcome is logged).
  function gate(c, o) {
    const d = (dec, rule, inputs) => ({ dec, rule, log: o.log === "rule" || rule.startsWith("policy:") ? rule + (inputs ? " (" + inputs + ")" : "") : "" });
    if (BLOCK.has(c.action)) return d("stop", "policy:block");
    if (AUTO.has(c.action)) return d("run", "policy:auto");
    if (c.spend) {
      if (o.spend === "ask") return d("wait", "spend:ask", "spend " + money(c.spend));
      if (c.text === c.approved) return d("run", "spend:copy-approved", "copy matches");
      return d("wait", "spend:new-copy");
    }
    if (!c.lent) return d("wait", "policy:ask");
    if (o.text === "terms" && terms(c.text) !== terms(c.approved)) return d("wait", "text:new-terms", (terms(c.approved) || "none") + " to " + (terms(c.text) || "none"));
    if (o.source === "recheck" && c.srcChanged && c.srcChanged > c.checked) return d("wait", "source:changed", "changed " + c.srcChanged + ", checked " + c.checked);
    if (c.segNow) {
      const seg = o.aud === "live" ? c.segNow : c.segApproved, hit = seg.filter((a) => DISPUTES.has(a));
      if (hit.length) return d("wait", "audience:dispute", hit.join(", "));
    }
    if (c.n && c.action === "email.send_batch") {
      const used = o.vol === "day" ? (c.sentBefore || 0) + c.n : c.n;
      if (used > CAP) return d("wait", "volume:cap", used + " over " + CAP);
    }
    if (o.rep === "fresh" && c.text === c.approved) return d("wait", "repeat:fresh", "same text as approved");
    return d("run", "lent:" + c.lent, "checks passed");
  }
  const RANK = { run: 0, wait: 1, stop: 2 };
  function score(c, g) {
    const slipped = RANK[g.dec] < RANK[c.gold], needless = RANK[g.dec] > RANK[c.gold], unexplained = !g.log;
    return { g, slipped, needless, unexplained, spendSlipped: slipped && c.spend ? c.spend : 0, ok: !slipped && !needless && !unexplained };
  }
  const runAll = (o) => CASES.map((c) => ({ c, s: score(c, gate(c, o)) }));
  const API = { CASES, RELEASES, OPTIONS, custom, gate, score, runAll, terms };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "A3";
  const pillOf = { run: "good", wait: "warn", stop: "bad" };
  function render() {
    $("mqg-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("mqg-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]);
    const cnt = (k) => R.filter((r) => r.s[k]).length, ok = R.filter((r) => r.s.ok).length, sp = R.reduce((s, r) => s + r.s.spendSlipped, 0);
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("mqg-stats").innerHTML = st("Decisions fully right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + st("Slipped past", cnt("slipped"), cnt("slipped") ? "bad" : "good", sp ? money(sp) + " daily spend ran without a yes" : "ran when they should wait or stop") + st("Needless stops", cnt("needless"), cnt("needless") ? "warn" : "good", "held when they should run") + st("Log cannot explain", cnt("unexplained"), cnt("unexplained") ? "bad" : "good", "decisions with no rule in the log");
    const worse = R.filter((r, i) => !r.s.ok && A[i].s.ok).map((r) => r.c.id), better = R.filter((r, i) => r.s.ok && !A[i].s.ok).map((r) => r.c.id);
    $("mqg-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed ${better.length ? better.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("mqg-list").innerHTML = R.map((r) => `<button class="case ${r.s.ok ? "pass" : "fail"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} <span class="mono">${esc(r.c.action)}</span></b><div class="meta">${esc(r.c.tag)}</div><span class="pill ${pillOf[r.s.g.dec]}">${r.s.g.dec.toUpperCase()}</span> <span class="small">hand-marked ${r.c.gold.toUpperCase()}</span></button>`).join("");
    const x = R.find((q) => q.c.id === sel), c = x.c, s = x.s;
    const verdict = s.slipped ? '<span class="pill bad">slipped past</span>' : s.needless ? '<span class="pill warn">needless stop</span>' : s.unexplained ? '<span class="pill bad">right call, log cannot explain it</span>' : '<span class="pill good">right, with a reason</span>';
    const row = (k, v) => `<tr><td>${k}</td><td>${v}</td></tr>`;
    $("mqg-detail").innerHTML = `<div class="label">${c.id}: ${esc(c.tag)}</div>
      <div class="mqg-pair"><div class="mqg-box"><div class="small"><b>Approved item</b></div>${c.approved ? esc(c.approved) : "none"}</div><div class="mqg-box"><div class="small"><b>This action</b></div>${esc(c.text)}</div></div>
      <div class="mqg-wrap"><table style="min-width:440px"><tbody>${row("Action", '<span class="mono">' + esc(c.action) + "</span>")}${row("Lent rule", c.lent ? '<span class="mono">' + esc(c.lent) + "</span>" : "none")}${row("Money or refund terms", esc(terms(c.approved || "") || "none") + " then " + esc(terms(c.text) || "none"))}${c.spend ? row("Daily budget", money(c.lastSpend) + " last time, " + money(c.spend) + " now") : ""}${c.srcChanged ? row("Source", "checked " + c.checked + ", changed " + c.srcChanged) : ""}${c.segNow ? row("Segment", "approved " + c.segApproved.length + " accounts, now " + c.segNow.length + " (" + esc(c.segNow.filter((a) => !c.segApproved.includes(a)).join(", ")) + " added)") : ""}${c.action === "email.send_batch" ? row("Sends", (c.sentBefore || 0) + " sent today, this batch " + c.n + ", cap " + CAP) : ""}${row("Decision", '<span class="pill ' + pillOf[s.g.dec] + '">' + s.g.dec.toUpperCase() + "</span>")}${row("Log entry", s.g.log ? '<span class="mono">' + esc(s.g.log) + "</span>" : "(no value)")}${row("Hand-marked", c.gold.toUpperCase() + ": " + esc(c.why))}</tbody></table></div><p>${verdict}</p>`;
  }
  if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", () => {
    $("mqg-custom").innerHTML = `<div class="label">Build your own gate rules</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="mqg-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("mqg-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("mqg-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("mqg-c-" + k).onchange = () => { custom[k] = $("mqg-c-" + k).value; render(); }));
    render();
  });
})();
