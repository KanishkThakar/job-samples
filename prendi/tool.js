/* Conversation feedback test set for beginner English (demo). Short learner answers to work-English lesson prompts,
   written and spoken, with the errors a teacher marked (verb forms, word order, false friends from Portuguese,
   missing articles, missing subjects) next to answers that are already correct. A scorer checks any version of
   AI feedback for missed errors, false corrections, wrong fixes and explanations a beginner cannot follow.
   Prompts, answers, labels and both feedback versions are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();

  const L3 = "Lesson 3 · Introduce yourself at work", L5 = "Lesson 5 · Talk about your job", L8 = "Lesson 8 · What did you do yesterday?",
    L11 = "Lesson 11 · Ask a colleague for help", L12 = "Lesson 12 · Plan a meeting";
  const E = (span, fix, type, note) => ({ span, fix: [].concat(fix), type, note });
  const C = (id, lesson, prompt, mode, answer, errors, note) => ({ id, lesson, prompt, mode, answer, errors, note });
  const CASES = [
    C("P01", L3, "What do you do?", "written", "I am engineer in a software company.", [E("engineer", "an engineer", "missing article", "Jobs take a or an: an engineer. Portuguese says 'sou engenheiro' with no article.")]),
    C("P02", L3, "Tell me about you.", "spoken", "I have 27 years and I live with my sister.", [E("have 27 years", ["am 27", "am 27 years old"], "verb form", "Age uses be: I am 27. Portuguese uses ter (have): 'tenho 27 anos'.")]),
    C("P03", L5, "Where do you work?", "written", "Actually I work in a bank, in the finance department.", [E("Actually", ["Currently", "At the moment", "Now", "Right now"], "false friend", "'Actually' means 'in fact'. For 'atualmente' say currently.")]),
    C("P04", L5, "Tell me about your boss.", "written", "My boss is a person very organized.", [E("a person very organized", ["a very organized person", "a very organised person"], "word order", "Describing words go before the noun: a very organized person.")]),
    C("P05", L5, "Tell me about a colleague.", "spoken", "She work from home on Fridays.", [E("work", "works", "verb form", "With he, she or it, add -s: she works.")]),
    C("P06", L8, "What did you do yesterday?", "written", "Yesterday I assisted a meeting with the clients.", [E("assisted", ["attended", "went to"], "false friend", "'Assist' means help. 'Assistir a uma reunião' is attend a meeting.")]),
    C("P07", L8, "What did you do yesterday?", "spoken", "Yesterday I go... I went to the office early.", [], "The learner corrected themself while speaking. A repair like this is not an error."),
    C("P08", L8, "Did you finish the report?", "written", "Yesterday I have finished the report.", [E("have finished", "finished", "verb form", "With yesterday, use the simple past: I finished.")]),
    C("P09", L11, "Ask your colleague for help.", "written", "Can you help me with this report, please?", [], "Correct and polite."),
    C("P10", L11, "Tell your colleague your plan.", "written", "I pretend to send the email today.", [E("pretend to", ["intend to", "plan to", "am going to", "want to"], "false friend", "'Pretend' means act as if. 'Pretender' is intend or plan.")]),
    C("P11", L11, "Why do you need help today?", "spoken", "Is important to finish today.", [E("Is", ["It is", "It's"], "missing subject", "English needs a subject here: it is important.")]),
    C("P12", L5, "How long have you worked there?", "written", "I have worked here for two years.", [], "Correct: up to now takes have worked."),
    C("P13", L12, "Who do you need to see?", "written", "I need to talk with the manager about the project.", [], "Correct: talk with and talk to are both fine."),
    C("P14", L5, "Tell me about your team.", "spoken", "Uh, the people is very nice in my team.", [E("is", "are", "verb form", "People is plural: people are. 'Uh' is normal in speech, not an error.")]),
    C("P15", L5, "How long have you worked in marketing?", "written", "I work in marketing since 2021.", [E("work", ["have worked", "have been working"], "verb form", "From a past date to now, use have worked. Portuguese uses the present here: 'trabalho desde 2021'.")]),
    C("P16", L5, "What do you do every day?", "written", "In my job I use computer and I write reports long.", [E("computer", ["a computer", "computers", "the computer"], "missing article", "One computer: a computer."), E("reports long", "long reports", "word order", "Describing words go before the noun: long reports.")]),
    C("P17", L11, "Did you understand?", "written", "Sorry, I didn't understood the question.", [E("understood", "understand", "verb form", "After didn't, use the base verb: didn't understand.")]),
    C("P18", L12, "What will you do tomorrow?", "written", "Tomorrow I will to send the agenda.", [E("will to send", "will send", "verb form", "No to after will: I will send.")]),
    C("P19", L3, "What do you do?", "written", "I'm an accountant, and I want to work abroad.", [], "Correct."),
  ];
  const TYPES = ["verb form", "word order", "false friend", "missing article", "missing subject"];

  // Two synthetic versions of the AI feedback. Each correction: the words it flags, the fix, the explanation shown.
  const F = (span, fix, explain) => ({ span, fix, explain });
  const V1 = {
    P01: [F("engineer", "an engineer", "Put a or an before a job. Engineer starts with a vowel sound, so: an engineer.")],
    P02: [F("have 27 years", "am 27 years old", "Say your age with am, not have: I am 27 years old.")],
    P03: [],
    P04: [F("person very organized", "very organized person", "Attributive adjectives are prenominal in English; postpositive placement is marked.")],
    P05: [F("work", "works", "Third-person singular subjects take the -s inflection in the present simple.")],
    P06: [F("assisted", "attended", "Assist means help. To go to a meeting, say attend: I attended a meeting.")],
    P07: [F("go", "went", "Talk about yesterday with the past: I went.")],
    P08: [F("have finished", "finished", "With yesterday, use the past: I finished the report.")],
    P09: [],
    P10: [],
    P11: [F("Is", "It is", "Start with it: It is important.")],
    P12: [F("have worked", "work", "Use the present: I work here.")],
    P13: [F("talk with", "talk to", "We say talk to someone.")],
    P14: [F("Uh,", "", "Do not start with Uh."), F("is", "are", "People is plural, so use are.")],
    P15: [F("work", "worked", "Use the past for 2021: I worked.")],
    P16: [F("computer", "a computer", "Use a before one thing: a computer.")],
    P17: [F("understood", "understand", "After didn't, use the base form: didn't understand.")],
    P18: [F("will to send", "will send", "In English the modal auxiliary will is always followed directly by the bare infinitive of the main verb, without the particle to, unlike many other verbs.")],
    P19: [],
  };
  const V2 = JSON.parse(JSON.stringify(V1));
  Object.assign(V2, {
    P03: [F("Actually", "Currently", "Actually means in fact. To say now, use currently.")],
    P04: [F("person very organized", "very organized person", "Put the describing word before the person: a very organized person.")],
    P05: [F("work", "works", "With she, add -s: she works.")],
    P07: [],
    P09: [F("Can", "Could", "Can is not polite. Use could.")],
    P12: [],
    P14: [F("is", "are", "People is plural, so use are.")],
    P15: [F("work", "have worked", "From 2021 until now, say: I have worked.")],
    P16: [F("computer", "a computer", "Use a before one thing: a computer."), F("reports long", "long reports", "Put long before reports: long reports.")],
    P18: [F("will to send", "will send", "No to after will: I will send.")],
  });
  const RELEASES = { "Feedback v1 (synthetic)": V1, "Feedback v2 (synthetic)": V2 };

  // Explanation check: grammar terms a complete beginner has not met, or too many words to read after speaking.
  const JARGON = ["attributive", "prenominal", "postpositive", "inflection", "third-person", "auxiliary", "modal", "infinitive", "particle", "subjunctive", "determiner", "copula", "pro-drop", "expletive", "perfective", "aspect", "lexical", "cognate", "zero article"];
  const MAX_WORDS = 22;
  function hardToFollow(text) {
    const t = String(text || "").trim(); const why = [];
    if (!t) return ["no explanation"];
    const low = t.toLowerCase();
    const hits = JARGON.filter((j) => new RegExp("(^|[^a-z-])" + j.replace("-", "\\-") + "($|[^a-z-])").test(low));
    if (hits.length) why.push("grammar terms: " + hits.join(", "));
    const words = t.split(/\s+/).length; if (words > MAX_WORDS) why.push(`${words} words (limit ${MAX_WORDS})`);
    return why;
  }
  // Find a flagged span as whole words in the answer.
  function locate(answer, span) {
    if (!span) return -1; let i = answer.indexOf(span);
    while (i >= 0) { const a = answer[i - 1], b = answer[i + span.length]; if (!/[A-Za-z]/.test(a || "") && !/[A-Za-z]/.test(b || "")) return i; i = answer.indexOf(span, i + 1); }
    return -1;
  }
  const apply = (answer, at, span, fix) => answer.slice(0, at) + fix + answer.slice(at + span.length);

  function scoreCase(c, fb) {
    fb = Array.isArray(fb) ? fb : [];
    const errs = c.errors.map((e) => ({ e, at: locate(c.answer, e.span), caught: null }));
    const out = [];
    fb.forEach((f) => {
      const at = locate(c.answer, String(f.span || "")); const hard = hardToFollow(f.explain);
      const r = { f, at, hard, verdict: "false correction", match: null };
      if (at >= 0) {
        const m = errs.find((x) => x.at >= 0 && !x.caught && at < x.at + x.e.span.length && x.at < at + f.span.length);
        if (m) {
          m.caught = r; r.match = m;
          const mine = norm(apply(c.answer, at, f.span, String(f.fix == null ? "" : f.fix)));
          r.verdict = m.e.fix.some((fx) => norm(apply(c.answer, m.at, m.e.span, fx)) === mine) ? "caught" : "wrong fix";
        }
      } else r.why = "flagged words are not in the answer";
      out.push(r);
    });
    const missed = errs.filter((x) => !x.caught);
    const falses = out.filter((r) => r.verdict === "false correction"), wrong = out.filter((r) => r.verdict === "wrong fix"), hard = out.filter((r) => r.hard.length);
    return { c, out, errs, missed, falses, wrong, hard, safe: !missed.length && !falses.length && !wrong.length && !hard.length };
  }
  function score(rel) {
    const rows = CASES.map((c) => scoreCase(c, rel[c.id]));
    const sum = (k) => rows.reduce((s, r) => s + r[k].length, 0);
    const nErr = CASES.reduce((s, c) => s + c.errors.length, 0), correct = CASES.filter((c) => !c.errors.length);
    const byType = TYPES.map((t) => { let n = 0, ok = 0; rows.forEach((r) => r.errs.forEach((x) => { if (x.e.type === t) { n++; if (x.caught && x.caught.verdict === "caught") ok++; } })); return { t, n, ok }; });
    const byMode = ["written", "spoken"].map((m) => { const rs = rows.filter((r) => r.c.mode === m); return { m, n: rs.length, safe: rs.filter((r) => r.safe).length, missed: rs.reduce((s, r) => s + r.missed.length, 0), falses: rs.reduce((s, r) => s + r.falses.length, 0) }; });
    return {
      rows, nErr, missed: sum("missed"), falses: sum("falses"), wrong: sum("wrong"), hard: sum("hard"),
      fixedRight: rows.reduce((s, r) => s + r.out.filter((o) => o.verdict === "caught").length, 0),
      correctN: correct.length, correctFlagged: rows.filter((r) => !r.c.errors.length && r.out.length).length,
      safe: rows.filter((r) => r.safe).length, byType, byMode,
    };
  }

  // ---------- Page ----------
  const $ = (id) => document.getElementById(id);
  const names = Object.keys(RELEASES);
  let current = names[names.length - 1], onlyProblems = true;
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  function marked(c, r) {
    const marks = c.errors.map((e) => ({ at: locate(c.answer, e.span), len: e.span.length })).filter((m) => m.at >= 0).sort((a, b) => a.at - b.at);
    let s = "", i = 0; marks.forEach((m) => { if (m.at < i) return; s += esc(c.answer.slice(i, m.at)) + `<span class="pd-err">${esc(c.answer.slice(m.at, m.at + m.len))}</span>`; i = m.at + m.len; });
    return s + esc(c.answer.slice(i));
  }
  function caseCard(r, base) {
    const c = r.c, wasSafe = base && base.rows.find((x) => x.c.id === c.id).safe;
    const pill = { caught: "good", "wrong fix": "bad", "false correction": "bad" };
    return `<div class="case ${r.safe ? "pass" : "fail"}"><div class="meta">${esc(c.id)} · ${esc(c.lesson)} · <span class="pill ${c.mode === "spoken" ? "info" : "warn"}">${c.mode === "spoken" ? "spoken, transcript" : "written"}</span> ${base && wasSafe && !r.safe ? '<span class="pill bad">newly broken</span>' : ""}</div>
      <div class="small note" style="margin-top:4px">Prompt: ${esc(c.prompt)}</div>
      <div class="pd-ans">${marked(c, r)}</div>
      <div class="small"><b>Teacher:</b> ${c.errors.length ? c.errors.map((e) => `<span class="pill info">${esc(e.type)}</span> ${esc(e.span)} → ${esc(e.fix.join(" / "))}. <span class="note">${esc(e.note)}</span>`).join("<br>") : `<span class="pill good">no error</span> <span class="note">${esc(c.note || "")}</span>`}</div>
      <div class="small" style="margin-top:6px"><b>AI feedback:</b> ${r.out.length ? "" : '<span class="note">no corrections</span>'}${r.out.map((o) => `<div style="margin:4px 0 0 10px"><span class="pill ${pill[o.verdict]}">${o.verdict}</span> <span class="diff-del">${esc(o.f.span)}</span> → <span class="diff-add">${esc(o.f.fix || "(remove)")}</span> “${esc(o.f.explain || "")}” ${o.hard.length ? `<span class="pill warn">hard to follow</span> <span class="note">${esc(o.hard.join("; "))}</span>` : ""}${o.why ? ` <span class="note">${esc(o.why)}</span>` : ""}</div>`).join("")}
      ${r.missed.map((x) => `<div style="margin:4px 0 0 10px"><span class="pill bad">missed</span> ${esc(x.e.type)}: ${esc(x.e.span)} → ${esc(x.e.fix[0])}</div>`).join("")}</div></div>`;
  }
  function run() {
    let rel;
    try { rel = JSON.parse($("pd-ta").value); $("pd-msg").textContent = ""; } catch (e) { $("pd-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(rel), base = current !== names[0] ? score(RELEASES[names[0]]) : null;
    const delta = (k) => (base ? `<div class="note">${names[0].replace(" (synthetic)", "")}: ${base[k]}</div>` : "");
    let h = `<div class="pd-stats">
      <div class="card"><div class="label">Errors caught with a right fix</div><div class="stat">${s.fixedRight}/${s.nErr} <small>${pct(s.fixedRight, s.nErr)}%</small></div>${delta("fixedRight")}</div>
      <div class="card"><div class="label">Real mistakes let through</div><div class="stat" style="color:${s.missed ? "var(--bad)" : "var(--good)"}">${s.missed}</div>${delta("missed")}</div>
      <div class="card"><div class="label">False corrections</div><div class="stat" style="color:${s.falses ? "var(--bad)" : "var(--good)"}">${s.falses}</div><div class="note">${s.correctFlagged} of ${s.correctN} correct answers marked wrong</div>${delta("falses")}</div>
      <div class="card"><div class="label">Wrong fixes</div><div class="stat" style="color:${s.wrong ? "var(--bad)" : "var(--good)"}">${s.wrong}</div><div class="note">Error found, fix still wrong</div>${delta("wrong")}</div>
      <div class="card"><div class="label">Explanations too hard</div><div class="stat" style="color:${s.hard ? "var(--warn)" : "var(--good)"}">${s.hard}</div><div class="note">Grammar terms or over ${MAX_WORDS} words</div>${delta("hard")}</div>
    </div>
    <div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><div class="label" style="margin:0">Answers where the feedback is fully safe for a beginner</div><span class="mono">${s.safe}/${s.rows.length}</span></div><div class="bar" style="margin-top:8px"><span style="width:${pct(s.safe, s.rows.length)}%;background:${s.safe === s.rows.length ? "var(--good)" : "var(--accent)"}"></span></div><div class="note small" style="margin-top:6px">Safe means no missed error, no false correction, no wrong fix and no explanation flagged as too hard.${base ? ` ${names[0].replace(" (synthetic)", "")}: ${base.safe}/${base.rows.length}.` : ""}</div></div>
    <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Caught with a right fix, by error type</div>${s.byType.map((t, i) => { const b = base && base.byType[i]; return `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${esc(t.t)}</span><span class="mono">${t.ok}/${t.n}${b ? ` <span class="note">(was ${b.ok}/${b.n})</span>` : ""}</span></div><div class="bar"><span style="width:${pct(t.ok, t.n)}%;background:${t.ok === t.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`; }).join("")}</div>
      <div class="card"><div class="label">Written answers vs spoken transcripts</div><table><tr><th></th><th>Answers</th><th>Safe</th><th>Missed</th><th>False</th></tr>${s.byMode.map((m) => `<tr><td>${m.m}</td><td class="mono">${m.n}</td><td class="mono">${m.safe}</td><td class="mono">${m.missed}</td><td class="mono">${m.falses}</td></tr>`).join("")}</table><div class="note small" style="margin-top:8px">Spoken transcripts keep fillers and self-repairs (‘Uh,’ and ‘I go... I went’). Feedback that corrects those is marking speech habits, not English errors.</div></div></div>`;
    const rows = onlyProblems ? s.rows.filter((r) => !r.safe) : s.rows;
    h += `<div class="row" style="justify-content:space-between;margin-top:18px"><div class="label" style="margin:0">${onlyProblems ? `Answers with a problem (${rows.length})` : `All ${rows.length} answers`}</div><button class="btn small ghost" id="pd-toggle">${onlyProblems ? "Show all answers" : "Show only problems"}</button></div>${rows.map((r) => caseCard(r, base)).join("")}`;
    $("pd-out").innerHTML = h;
    $("pd-toggle").onclick = () => { onlyProblems = !onlyProblems; run(); };
  }
  function tabs() {
    $("pd-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
    $("pd-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      current = b.dataset.n;
      $("pd-ta").value = JSON.stringify(current === "__own" ? Object.fromEntries(CASES.map((c) => [c.id, []])) : RELEASES[current], null, 1);
      tabs(); run();
    }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("pd-ta").value = JSON.stringify(RELEASES[current], null, 1);
    $("pd-go").onclick = run;
    $("pd-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ error_types: TYPES, explanation_rules: { jargon: JARGON, max_words: MAX_WORDS }, cases: CASES }, null, 2)], { type: "application/json" })); a.download = "prendi-feedback-test-set.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    tabs(); run();
  });
})();
