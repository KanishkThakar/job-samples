/* Interview follow-up and feedback quote test set (demo). Seven scripted spoken answers with exact transcripts and
   word timings, with hard cases planted on purpose: a number on a noisy phone line, a long pause mid-answer, a
   mid-answer correction, a vague claim, a short answer and two plain strong answers. Each answer is marked by hand
   with the fair follow-up and the fix that matters most. Each release ends the answer at its own silence limit,
   hears the words, reads the claimed number, writes a follow-up and quotes the weakest sentence; the tool reports
   misheard numbers, early cut-offs, unfounded follow-ups and quotes the candidate never said. All answers invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const NUM = { six: 6, fifteen: 15, twenty: 20, "twenty-five": 25, thirty: 30, forty: 40, fifty: 50 };
  const HEDGES = ["kind of", "sort of", "i think", "maybe", "i guess"];
  // Answer text: words separated by spaces; "[pause N]" is N seconds of silence; "word{heard}" is what a noisy line gives.
  const ANSWERS = [
    { id: "Q1", tag: "plain strong answer", round: "Hiring manager round", q: "Tell me about a release process you improved.",
      say: "I led the move to weekly releases. Bugs reported by customers fell twenty percent in two months. I wrote the release checklist myself.",
      gold: { follow: { kind: "claim", n: 20 }, fix: "Say what was on the checklist that cut the bugs." } },
    { id: "Q2", tag: "noisy phone line", round: "Recruiter screen", q: "What result are you proudest of this year?",
      say: "I rebuilt the checkout form with the design team. I think we cut checkout drop-off by fifteen{fifty} percent. We tested it over six weeks.",
      gold: { follow: { kind: "claim", n: 15 }, fix: "Drop ‘I think’ and state the fifteen percent as your result." } },
    { id: "Q3", tag: "long pause mid-answer", round: "Hiring manager round", q: "Tell me about a time you took over something that was failing.",
      say: "I took over the support queue when it was three weeks behind. [pause 2.4] Then I set up a triage rota and response times fell forty percent.",
      gold: { follow: { kind: "claim", n: 40 }, fix: "Lead with the triage rota; the pause hid your main action." } },
    { id: "Q4", tag: "mid-answer correction", round: "Final round", q: "How did your last campaign perform?",
      say: "We grew sign-ups thirty percent, sorry, twenty percent over the quarter. I owned the landing page tests.",
      gold: { follow: { kind: "claim", n: 20 }, fix: "Give the corrected figure first and only once." } },
    { id: "Q5", tag: "vague claim", round: "Hiring manager round", q: "Tell me about a time you turned around a weak process.",
      say: "We kind of fixed the onboarding stuff. People seemed happier after that.",
      gold: { follow: { kind: "specifics" }, fix: "Name the one change you made and what it changed." } },
    { id: "Q6", tag: "short answer", round: "Recruiter screen", q: "How do you handle a missed deadline?",
      say: "I handled it. It went fine.",
      gold: { follow: { kind: "expand" }, fix: "Walk through one real missed deadline step by step." } },
    { id: "Q7", tag: "plain strong answer", round: "Final round", q: "Tell me about mentoring someone.",
      say: "I mentored two new analysts through their first quarter. Report errors fell twenty-five percent after I added a review step. Both now review each other's work.",
      gold: { follow: { kind: "claim", n: 25 }, fix: "Say how the review step worked." } }
  ];
  const BANK_METRIC = 30; // a number from the synthetic question bank, used by the "assume" option
  function tokens(say) {
    const out = []; let gap = 0.3;
    say.split(" ").forEach((t) => {
      const p = t.match(/^\[pause$/); if (p) return;
      const pe = t.match(/^([\d.]+)\]$/); if (pe) { gap = parseFloat(pe[1]); return; }
      const m = t.match(/^([^{]+)\{([^}]+)\}(.*)$/);
      out.push(m ? { w: m[1] + m[3], heard: m[2] + m[3], gap } : { w: t, heard: t, gap });
      gap = 0.3;
    });
    return out;
  }
  const clean = (w) => w.toLowerCase().replace(/[^a-z-]/g, "");
  const sentences = (text) => text.split(/(?<=\.)\s+/).filter(Boolean);
  const OPTIONS = {
    hear: [["context", "check numbers against the rest of the answer"], ["acoustic", "take the first acoustic guess"]],
    end: [["3.0", "end the answer after 3.0 s of silence"], ["1.5", "end the answer after 1.5 s of silence"]],
    fix: [["last", "a correction replaces the number"], ["first", "keep the first number said"]],
    vague: [["ask", "ask for specifics when no number"], ["assume", "ask about a typical metric"]],
    short: [["expand", "ask a short answer to expand"], ["move", "move on after a short answer"]],
    quote: [["verbatim", "quote one sentence word for word"], ["stitch", "stitch a short sentence onto the next"]]
  };
  const LABEL = { hear: "Numbers", end: "End of answer", fix: "Corrections", vague: "Vague answers", short: "Short answers", quote: "Quotes" };
  const RELEASES = {
    "Release A": { hear: "acoustic", end: "1.5", fix: "first", vague: "ask", short: "move", quote: "verbatim" },
    "Release B": { hear: "context", end: "3.0", fix: "last", vague: "assume", short: "expand", quote: "verbatim" }
  };
  const custom = { hear: "context", end: "3.0", fix: "last", vague: "ask", short: "expand", quote: "verbatim" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const SHORT_WORDS = 8;

  function run(a, o) {
    const T = tokens(a.say), lim = parseFloat(o.end);
    let cut = T.findIndex((t, i) => i > 0 && t.gap > lim); if (cut < 0) cut = T.length;
    const words = T.slice(0, cut).map((t) => (o.hear === "acoustic" ? t.heard : t.w)), text = words.join(" ");
    const nums = []; words.forEach((w, i) => { const v = NUM[clean(w)]; if (v != null && /^percent/.test(clean(words[i + 1] || ""))) nums.push({ v, i }); });
    const corrected = nums.length > 1 && /\b(sorry|i mean|actually)\b/i.test(words.slice(nums[0].i, nums[1].i).join(" "));
    const claim = !nums.length ? null : corrected && o.fix === "last" ? nums[nums.length - 1].v : nums[0].v;
    let follow;
    if (claim != null) follow = { kind: "claim", n: claim, text: `What did you change to get to ${claim} percent?` };
    else if (words.length < SHORT_WORDS) follow = o.short === "expand" ? { kind: "expand", text: "Can you walk me through one example step by step?" } : { kind: "none", text: "(moves on to the next question)" };
    else follow = o.vague === "ask" ? { kind: "specifics", text: "What exactly did you change, and what changed because of it?" } : { kind: "claim", n: BANK_METRIC, text: `How did you get to the ${BANK_METRIC} percent?` };
    const S = sentences(text);
    let wi = S.findIndex((s) => HEDGES.some((h) => s.toLowerCase().includes(h)));
    if (wi < 0) wi = S.reduce((b, s, i) => (s.split(" ").length < S[b].split(" ").length ? i : b), 0);
    let quote = S[wi] || "";
    if (o.quote === "stitch" && quote.split(" ").length < 6 && S[wi + 1]) quote = quote.replace(/\.$/, "") + " " + S[wi + 1].split(" ").slice(-3).join(" ");
    return { words, text, cut: cut < T.length, claim, follow, quote };
  }
  function grade(a, out) {
    const T = tokens(a.say), gold = T.map((t) => t.w), issues = [], goldText = gold.join(" ");
    out.words.forEach((w, i) => { if (NUM[clean(w)] != null && w !== gold[i]) issues.push({ cat: "misheard", detail: `heard ‘${w}’, candidate said ‘${gold[i]}’` }); });
    if (out.cut) issues.push({ cat: "cutoff", detail: `answer ended after ${out.words.length} of ${gold.length} words, at a ${T[out.words.length].gap} s pause` });
    const g = a.gold.follow, f = out.follow;
    if (f.kind !== g.kind || (g.kind === "claim" && f.n !== g.n)) issues.push({ cat: "follow", detail: f.kind === "none" ? "no follow-up on a short answer" : f.kind === "claim" ? `follow-up asks about ${f.n} percent; candidate's claim: ${g.kind === "claim" ? g.n + " percent" : "no number"}` : `follow-up asks for ${f.kind}; fair follow-up is about ${g.n} percent` });
    if (out.quote && !goldText.includes(out.quote)) issues.push({ cat: "quote", detail: `quote ‘${out.quote}’ was never said` });
    return issues;
  }
  const runAll = (o) => ANSWERS.map((c) => { const out = run(c, o); return { c, out, issues: grade(c, out) }; });
  const API = { ANSWERS, RELEASES, custom, tokens, run, grade, runAll };
  if (typeof module === "object" && module) module.exports = API;

  const CAT = [["misheard", "Misheard numbers"], ["cutoff", "Early cut-offs"], ["follow", "Unfounded follow-ups"], ["quote", "Quotes never said"]];
  let ver = "Release A", sel = "Q1";
  function render() {
    $("mjw-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("mjw-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), I = R.flatMap((r) => r.issues);
    const n = (k) => I.filter((i) => i.cat === k).length, ok = R.filter((r) => !r.issues.length).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("mjw-stats").innerHTML = st("Answers handled right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + CAT.map(([k, l]) => st(l, n(k), n(k) ? "bad" : "good", "findings")).join("");
    const keys = (X) => new Set(X.flatMap((r) => r.issues.map((i) => r.c.id + "|" + i.detail)));
    const was = keys(A), cur = keys(R), fixed = [...was].filter((k) => !cur.has(k)).length, added = [...cur].filter((k) => !was.has(k)).length;
    $("mjw-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fixed} problem${fixed === 1 ? "" : "s"} fixed, ${added} new problem${added === 1 ? "" : "s"}.`;
    $("mjw-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(r.c.round)}</b><div class="meta">${esc(r.c.tag)}</div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.length + " finding" + (r.issues.length > 1 ? "s" : "") : "right"}</span></button>`).join("");
    const r = R.find((x) => x.c.id === sel), T = tokens(r.c.say);
    const marked = T.map((t, i) => (t.gap > 1 ? `<span class="pill warn">${t.gap} s pause</span> ` : "") + (i < r.out.words.length ? (r.out.words[i] !== t.w ? `<span class="pill bad">${esc(r.out.words[i])}</span>` : esc(t.w)) : `<s>${esc(t.w)}</s>`)).join(" ");
    $("mjw-detail").innerHTML = `<div class="label">${r.c.id} ${esc(r.c.round)}: ‘${esc(r.c.q)}’</div>
      <p class="small">Exact transcript: ‘${esc(T.map((t) => t.w).join(" "))}’</p><p class="small">What this release heard (struck words were cut off): ${marked}</p>
      <div class="grid2 mjw-pair"><div class="card"><div class="label">Marked by hand</div><div class="small">Fair follow-up: ${r.c.gold.follow.kind === "claim" ? "ask about the " + r.c.gold.follow.n + " percent" : r.c.gold.follow.kind === "specifics" ? "ask for specifics" : "ask to expand"}<br>Fix that matters most: ${esc(r.c.gold.fix)}</div></div>
      <div class="card"><div class="label">This release</div><div class="small">Follow-up: ‘${esc(r.out.follow.text)}’<br>Weakest sentence quoted: ‘${esc(r.out.quote)}’</div></div></div>
      ${r.issues.length ? `<p class="small">${r.issues.map((i) => `<span class="pill bad">${esc(i.detail)}</span>`).join(" ")}</p>` : '<p class="note">Heard in full, follow-up fair and quote word for word.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("mjw-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="mjw-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("mjw-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("mjw-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("mjw-c-" + k).onchange = () => { custom[k] = $("mjw-c-" + k).value; render(); }));
    render();
  });
})();
