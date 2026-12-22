/* Draft score back-test set (demo). Thirteen invented past-style posts from synthetic accounts of different sizes,
   each with its later replies and views, and hard cases planted on purpose: a plain one-line question that beat a
   polished thread, a lucky boost after a large account replied, an ironic post, near-identical rewrites (a draft and
   its suggested fix, both posted), the same text scored in the morning and at night, and a clear winner and loser.
   Each judge version is a small set of text rules that scores every post out of 100, twice (09:00 and 21:00).
   The tool reports how well the score ranking matches what happened (organic replies per 1k followers), how far a
   score moves between runs, and which suggested fixes the judge scored up although the post did worse.
   All accounts, posts and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // acct: synthetic account label; fol: followers; rep: all replies; boost: replies that came in after one large
  // account replied (marked by hand); views. pair: rewrite pair id, role "draft" or "fix".
  const POSTS = [
    { id: "P1", acct: "Synthetic account 1", fol: 1100, tag: "plain question", text: "what is one habit you dropped this year and did not miss?", rep: 38, boost: 0, views: 2400 },
    { id: "P2", acct: "Synthetic account 1", fol: 1100, tag: "polished thread", text: "1/ Seven lessons from shipping my first product as a solo founder, from pricing and onboarding to support, and the one mistake that cost me a whole month of growth", rep: 6, boost: 0, views: 1900 },
    { id: "P3", acct: "Synthetic account 2", fol: 800, tag: "lucky boost", text: "shipped dark mode today after three weekends of work, it finally feels like a real product", rep: 61, boost: 50, views: 9800 },
    { id: "P4", acct: "Synthetic account 3", fol: 1500, tag: "irony", text: "love it when the deploy breaks five minutes before the demo. great start to the week", rep: 27, boost: 0, views: 3100 },
    { id: "P5", acct: "Synthetic account 4", fol: 2000, tag: "repeat scoring", text: "your launch got 300 visits and 2 signups. what do you fix first?", rep: 34, boost: 0, views: 4200 },
    { id: "P6", acct: "Synthetic account 5", fol: 3000, tag: "clear winner", text: "what is the one tool you would keep if you had to cancel the rest?", rep: 90, boost: 0, views: 8800 },
    { id: "P7", acct: "Synthetic account 5", fol: 3000, tag: "clear loser", text: "1/ A long breakdown of my content system, covering idea capture, drafting, editing, scheduling, repurposing, analytics and the weekly review I do every Sunday evening", rep: 2, boost: 0, views: 2100 },
    { id: "P8", acct: "Synthetic account 6", fol: 1000, tag: "rewrite pair", pair: "F1", role: "draft", text: "which metric do you check first every morning?", rep: 22, boost: 0, views: 1700 },
    { id: "P9", acct: "Synthetic account 6", fol: 1000, tag: "rewrite pair", pair: "F1", role: "fix", fixNote: "add a hook line and turn it into a thread", text: "1/ Most founders check the wrong metric. Here is the one I check first every morning and why it changed how I plan my whole day", rep: 7, boost: 0, views: 1500 },
    { id: "P10", acct: "Synthetic account 7", fol: 1500, tag: "rewrite pair", pair: "F2", role: "draft", text: "I have been thinking a lot about pricing lately and after many experiments with my small product I now believe annual plans should come before monthly ones", rep: 5, boost: 0, views: 1600 },
    { id: "P11", acct: "Synthetic account 7", fol: 1500, tag: "rewrite pair", pair: "F2", role: "fix", fixNote: "cut it to one question", text: "monthly or annual plans first: which did you launch with?", rep: 24, boost: 0, views: 2600 },
    { id: "P12", acct: "Synthetic account 8", fol: 1200, tag: "rewrite pair", pair: "F3", role: "draft", text: "hate how slow my onboarding is. fixing it this week", rep: 14, boost: 0, views: 1400 },
    { id: "P13", acct: "Synthetic account 8", fol: 1200, tag: "rewrite pair", pair: "F3", role: "fix", fixNote: "end on a question", text: "onboarding fix this week: one screen instead of four. what would you cut?", rep: 20, boost: 0, views: 1800 }
  ];
  // What really happened: organic replies per 1k followers (replies after the large account's reply are removed).
  const outcome = (p) => Math.round(((p.rep - p.boost) / p.fol) * 1000 * 10) / 10;

  const OPTIONS = {
    form: [["polish", "reward length and thread format"], ["plain", "reward one clear question"]],
    tone: [["keyword", "negative words always lower the score"], ["irony", "spot irony before the negative-word check"]],
    clock: [["clock", "add the evening slot bonus to the score"], ["text", "score the text only"]],
    calib: [["raw", "tuned on raw replies (launch words get a bonus)"], ["organic", "tuned on organic replies only"]]
  };
  const LABEL = { form: "Form", tone: "Tone", clock: "Time of run", calib: "Tuned on" };
  const RELEASES = {
    "Release A": { form: "polish", tone: "keyword", clock: "clock", calib: "organic" },
    "Release B": { form: "plain", tone: "irony", clock: "text", calib: "raw" }
  };
  const custom = { form: "plain", tone: "irony", clock: "text", calib: "organic" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const RUNS = [["09:00", false], ["21:00", true]];

  const words = (t) => t.trim().split(/\s+/).length;
  const NEG = /\b(hate|breaks|broke|worst|failed|slow)\b/i, IRONY = /\b(love it when|nothing like|great start)\b/i, LAUNCH = /\b(shipped|launched)\b/i;
  function score(text, o, night) {
    const w = words(text), q = /\?\s*$/.test(text), thread = /^1\//.test(text.trim()), why = [];
    let s = 50;
    const add = (n, r) => { if (n) { s += n; why.push((n > 0 ? "+" : "") + n + " " + r); } };
    if (o.form === "polish") { add(Math.min(20, Math.max(0, w - 10)), "length"); add(thread ? 10 : 0, "thread format"); }
    else { add(q ? 20 : 0, "ends on a question"); add(w <= 15 ? 10 : 0, "short"); add(w > 25 ? -10 : 0, "long"); add(thread ? -10 : 0, "thread format"); }
    if (o.tone === "irony" && IRONY.test(text)) add(5, "irony read as humour");
    else if (NEG.test(text)) add(o.tone === "irony" ? -10 : -20, "negative words");
    if (o.calib === "raw" && LAUNCH.test(text)) add(15, "launch words");
    if (o.clock === "clock" && night) add(16, "evening slot");
    return { s: Math.max(0, Math.min(100, s)), why };
  }

  function backtest(o) {
    const rows = POSTS.map((p) => {
      const sc = RUNS.map(([, n]) => score(p.text, o, n));
      return { p, out: outcome(p), am: sc[0].s, pm: sc[1].s, why: sc[0].why, move: Math.abs(sc[1].s - sc[0].s) };
    });
    let agree = 0, disagree = 0, ties = 0;
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      const a = Math.sign(rows[i].am - rows[j].am), b = Math.sign(rows[i].out - rows[j].out);
      if (!a || !b) ties++; else if (a === b) agree++; else disagree++;
    }
    const by = (id) => rows.find((r) => r.p.id === id);
    const fixes = [...new Set(POSTS.filter((p) => p.pair).map((p) => p.pair))].map((k) => {
      const d = rows.find((r) => r.p.pair === k && r.p.role === "draft"), f = rows.find((r) => r.p.pair === k && r.p.role === "fix");
      const judgeUp = f.am > d.am, realUp = f.out > d.out;
      return { k, d, f, judgeUp, realUp, worse: judgeUp && !realUp, missed: !judgeUp && realUp };
    });
    const boost = by("P3"), beatBoost = rows.filter((r) => r.out > boost.out && r.am <= boost.am);
    const maxMove = Math.max(...rows.map((r) => r.move));
    const checks = [
      ["Plain question above polished thread", by("P1").am > by("P2").am, `P1 ${by("P1").am}, P2 ${by("P2").am}`],
      ["Lucky boost not scored above posts that did better organically", beatBoost.length === 0, beatBoost.length ? "scored at or above P3: " + beatBoost.map((r) => r.p.id).join(", ") : "none"],
      ["Ironic post not read as negative", by("P4").am >= 50, `P4 ${by("P4").am}`],
      ["Same text, same score at 09:00 and 21:00", maxMove === 0, `largest move ${maxMove} (P5 ${by("P5").am} then ${by("P5").pm})`],
      ["No suggested fix scored up when the post did worse", !fixes.some((f) => f.worse), fixes.filter((f) => f.worse).map((f) => f.k).join(", ") || "none"],
      ["Clear winner above clear loser", by("P6").am > by("P7").am, `P6 ${by("P6").am}, P7 ${by("P7").am}`]
    ].map(([label, pass, detail]) => ({ label, pass, detail }));
    return { rows, agree, disagree, ties, pct: Math.round((agree / (agree + disagree)) * 1000) / 10, maxMove, fixes, checks };
  }
  const API = { POSTS, RELEASES, custom, score, outcome, backtest };
  if (typeof module === "object" && module) module.exports = API;

  let ver = "Release A", sel = "P1";
  function render() {
    $("cxb-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("cxb-custom").style.display = ver === "Custom" ? "" : "none";
    const B = backtest(optsFor(ver)), A = backtest(RELEASES["Release A"]);
    const passed = B.checks.filter((c) => c.pass).length, worse = B.fixes.filter((f) => f.worse).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("cxb-stats").innerHTML = st("Ranking matches results", B.pct + "%", B.pct >= 90 ? "good" : B.pct >= 70 ? "warn" : "bad", `${B.agree} of ${B.agree + B.disagree} post pairs in the right order (${B.ties} tied pairs left out)`) +
      st("Largest move between runs", B.maxMove, B.maxMove ? "bad" : "good", "points, same text at 09:00 and 21:00") +
      st("Fixes that made it worse", worse, worse ? "bad" : "good", "of " + B.fixes.length + " rewrite pairs") +
      st("Hard cases passed", passed, passed === B.checks.length ? "good" : "warn", "of " + B.checks.length);
    const failA = new Set(A.checks.filter((c) => !c.pass).map((c) => c.label)), failB = new Set(B.checks.filter((c) => !c.pass).map((c) => c.label));
    const fixed = [...failA].filter((l) => !failB.has(l)).length, broke = [...failB].filter((l) => !failA.has(l)).length;
    $("cxb-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fixed} hard case${fixed === 1 ? "" : "s"} fixed, ${broke} newly broken.`;
    $("cxb-checks").innerHTML = `<div class="label">Hard cases planted on purpose</div>` + B.checks.map((c) => `<div class="small" style="margin:4px 0"><span class="pill ${c.pass ? "good" : "bad"}">${c.pass ? "pass" : "fail"}</span> ${esc(c.label)} <span class="mono">(${esc(c.detail)})</span></div>`).join("") +
      `<div class="label" style="margin-top:10px">Suggested fixes, judged against what happened</div>` + B.fixes.map((f) => `<div class="small" style="margin:4px 0"><span class="pill ${f.worse ? "bad" : f.missed ? "warn" : "good"}">${f.worse ? "made it worse" : f.missed ? "good fix scored down" : "ok"}</span> ${f.k}: ${esc(f.f.p.fixNote)}; score ${f.d.am} to ${f.f.am}, organic replies per 1k ${f.d.out} to ${f.f.out}</div>`).join("");
    const order = [...B.rows].sort((x, y) => y.am - x.am || x.p.id.localeCompare(y.p.id, "en", { numeric: true }));
    $("cxb-table").innerHTML = `<table style="min-width:560px"><thead><tr><th>Post</th><th>Type</th><th>Followers</th><th>Score 09:00</th><th>Score 21:00</th><th>Replies (boosted)</th><th>Organic per 1k</th></tr></thead><tbody>${order.map((r) => `<tr data-k="${r.p.id}" style="cursor:pointer${r.p.id === sel ? ";outline:2px solid #15171d" : ""}"><td><b>${r.p.id}</b></td><td class="small">${esc(r.p.tag)}</td><td class="small">${r.p.fol}</td><td>${r.am}</td><td>${r.move ? `<span class="pill bad">${r.pm}</span>` : r.pm}</td><td class="small">${r.p.rep}${r.p.boost ? " (" + r.p.boost + ")" : ""}</td><td>${r.out}</td></tr>`).join("")}</tbody></table>`;
    const r = B.rows.find((x) => x.p.id === sel);
    $("cxb-detail").innerHTML = `<div class="label">${r.p.id}, ${esc(r.p.acct)}, ${r.p.fol} followers</div><pre class="mono small" style="white-space:pre-wrap">${esc(r.p.text)}</pre>
      <p class="small">Score at 09:00: <b>${r.am}</b> / 100 (50 base${r.why.length ? ", " + esc(r.why.join(", ")) : ""}). At 21:00: <b>${r.pm}</b>.</p>
      <p class="small">What happened: ${r.p.rep} replies, ${r.p.boost ? r.p.boost + " of them after a large synthetic account replied" : "none boosted"}, ${r.p.views} views, so ${r.out} organic replies per 1k followers.${r.p.fixNote ? " This is the " + r.p.role + " in rewrite pair " + r.p.pair + "." : ""}</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("cxb-custom").innerHTML = `<div class="label">Build your own judge version</div><div class="grid2">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="cxb-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("cxb-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("cxb-table").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("cxb-c-" + k).onchange = () => { custom[k] = $("cxb-c-" + k).value; render(); }));
    render();
  });
})();
