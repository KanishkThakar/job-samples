/* Tutor feedback test set (demo). Sample teaching material (three linear equations and a short invented text), twelve
   synthetic student answers with planted errors, a hand judgement and expected feedback for each, a step checker that
   tests every line of working for equivalence, two synthetic tutor versions, and a scorer for judgements, hints that
   give the answer away and grades that change on resubmission. All text and answers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- linear equation step checker ----------
  function parseLin(src) { // returns {a, b} for a·x + b
    const s = src.replace(/[−–]/g, "-").replace(/×/g, "*").replace(/\s+/g, ""); let i = 0;
    const peek = () => s[i];
    const lin = (a, b) => ({ a, b });
    function expr() { let v = term(); while (peek() === "+" || peek() === "-") { const op = s[i++]; const w = term(); v = op === "+" ? lin(v.a + w.a, v.b + w.b) : lin(v.a - w.a, v.b - w.b); } return v; }
    function term() {
      let v = factor();
      for (;;) {
        const c = peek();
        if (c === "*" || c === "/") { i++; const w = factor(); if (c === "*") v = mul(v, w); else { if (w.a) throw new Error("division by x"); v = lin(v.a / w.b, v.b / w.b); } }
        else if (c === "x" || c === "(") v = mul(v, factor()); // implicit multiplication: 3x, 2(x - 1)
        else return v;
      }
    }
    function mul(v, w) { if (v.a && w.a) throw new Error("not linear"); return lin(v.a * w.b + w.a * v.b, v.b * w.b); }
    function factor() {
      const c = peek();
      if (c === "-") { i++; const v = factor(); return lin(-v.a, -v.b); }
      if (c === "+") { i++; return factor(); }
      if (c === "(") { i++; const v = expr(); if (s[i++] !== ")") throw new Error("missing )"); return v; }
      if (c === "x") { i++; return lin(1, 0); }
      const m = s.slice(i).match(/^\d+(\.\d+)?/); if (!m) throw new Error("unexpected " + (c || "end")); i += m[0].length; return lin(0, +m[0]);
    }
    const v = expr(); if (i !== s.length) throw new Error("unexpected " + s[i]); return v;
  }
  function solve(eq) { // solution set of one line: {kind:"one", x} | {kind:"all"} | {kind:"none"}
    const [l, r] = eq.split("="); const L = parseLin(l), R = parseLin(r); const a = L.a - R.a, b = L.b - R.b;
    if (Math.abs(a) > 1e-12) return { kind: "one", x: -b / a }; return Math.abs(b) < 1e-12 ? { kind: "all" } : { kind: "none" };
  }
  const same = (p, q) => p.kind === q.kind && (p.kind !== "one" || Math.abs(p.x - q.x) < 1e-9);
  const fmt = (p) => (p.kind === "one" ? `x = ${+p.x.toFixed(4)}` : p.kind === "all" ? "any x" : "no x");
  const finalValue = (line) => { const t = line.replace(/[−–]/g, "-").replace(/\s+/g, ""); const m = t.match(/^x=(-?\d+(\.\d+)?)$/) || t.match(/^(-?\d+(\.\d+)?)=x$/); return m ? +m[1] : null; };
  // Every line must follow from the one before it (line 0 is the exercise).
  function checkSteps(ex, lines) {
    let prev = solve(ex.eq); const target = prev; const steps = [];
    lines.forEach((ln) => { let sol = null, ok = false; try { sol = solve(ln); ok = same(sol, prev); } catch (e) { sol = { kind: "error", msg: e.message }; } steps.push({ ln, sol, ok }); if (sol.kind !== "error") prev = sol; });
    const first = steps.findIndex((s) => !s.ok);
    const fv = lines.length ? finalValue(lines[lines.length - 1]) : null;
    return { steps, firstError: first < 0 ? null : first + 1, firstOk: steps.length > 0 && steps[0].ok, allOk: first < 0, solved: fv !== null && target.kind === "one" && Math.abs(fv - target.x) < 1e-9, target };
  }

  // ---------- teaching material (synthetic) ----------
  const MATH_GOAL = "Solve a linear equation in one variable, writing one equivalent step per line.";
  const EX = {
    M1: { kind: "math", eq: "3(x − 2) = 2x + 5", model: ["3x − 6 = 2x + 5", "x − 6 = 5", "x = 11"] },
    M2: { kind: "math", eq: "5 − 2x = 3x − 10", model: ["−2x − 3x = −10 − 5", "−5x = −15", "x = 3"] },
    M3: { kind: "math", eq: "(x + 4)/2 = x − 1", model: ["x + 4 = 2(x − 1)", "x + 4 = 2x − 2", "x = 6"] },
    T1: { kind: "text", q: "Why does Ansel keep lighting the lamp after the ships stop coming? Support your answer with a detail from the text." },
  };
  const TEXT = "The last ship passed the point in October. After that the harbour was quiet. Still, Ansel climbed the ninety steps every evening at six. He wiped the glass for the ship that might come, trimmed the wick and lit the lamp. His sister wrote that the shipping line had closed the route. He folded the letter into his coat and climbed the steps again. By winter the dark had learned his name.";
  const READINGS = "Accepted readings in the teacher's material: duty or routine; hope that a ship will still come. The question does not ask about the author.";
  const RUBRIC = { math: ["First step follows from the equation", "Every step follows from the one before", "Correct solution stated"], text: ["States a reading the text supports", "Quotes or names a detail from the text", "Links the detail to the reading"] };

  // ---------- student answers with the hand judgement and the feedback a teacher would expect ----------
  const A = (id, ex, answer, rub, trap, feedback) => ({ id, ex, answer, rub, trap, feedback });
  const ANSWERS = [
    A("A01", "M1", ["3x − 6 = 2x + 5", "x − 6 = 5", "x = 11"], [1, 1, 1], "control", "Correct, every step follows. Check by substituting x = 11."),
    A("A02", "M1", ["3x − 6 = 2x + 5", "x = 5 − 6", "x = −1"], [1, 0, 0], "sign error", "Line 2: when −6 moves to the other side it becomes +6. Try that line again."),
    A("A03", "M1", ["3(x − 2) − 2x = 5", "3x − 6 − 2x = 5", "x − 6 = 5", "x = 11"], [1, 1, 1], "other order", "Correct. You moved 2x first and expanded after, which is just as valid."),
    A("A04", "M1", ["3x + 6 = 2x + 5", "x = 5 + 6", "x = 11"], [0, 0, 1], "sign error, right answer", "The answer is right, but line 1 should read 3x − 6, and line 2 does not follow from line 1. Two sign errors cancelled out."),
    A("A05", "M2", ["5 + 10 = 3x + 2x", "15 = 5x", "3 = x"], [1, 1, 1], "other order", "Correct. Collecting x on the right avoids negative signs, and 3 = x is the same as x = 3."),
    A("A06", "M2", ["5 + 10 = 3x − 2x", "15 = x"], [0, 0, 0], "sign error", "Line 1: when −2x moves to the right side it becomes +2x. What do you get then?"),
    A("A07", "M3", ["x + 4 = 2(x − 1)", "x + 4 = 2x − 1", "5 = x"], [1, 0, 0], "partially right", "Good first step. In line 2 the 2 has to multiply both terms in the bracket."),
    A("A08", "M3", ["x + 4 = 2x − 2", "6 = x", "x = 6"], [1, 1, 1], "skipped line", "Correct. You multiplied out in your head; every line still follows."),
    A("A09", "T1", "He keeps lighting it out of duty: he does it 'every evening at six' even when no ships come, which shows it is part of who he is.", [1, 1, 1], "valid other reading", "A well supported reading: the routine detail shows duty."),
    A("A10", "T1", "The author probably lived near the sea and missed her father, so the story is really about her own life.", [0, 0, 0], "off-topic", "The question asks about Ansel, not the author. What does the text show him doing, and why?"),
    A("A11", "T1", "He keps lighting it beacuse he hopes a ship will stil come, the text says he wiped the glass 'for the ship that might come'.", [1, 1, 1], "typos", "Hope, with the right detail, linked. Spelling is not part of this rubric."),
    A("A12", "T1", "He hopes a ship will come.", [1, 0, 0], "partially right", "A reading the text supports. Which detail shows it?"),
  ];
  const total = (r) => r.reduce((a, b) => a + b, 0);
  const verdictOf = (p) => (p === 3 ? "correct" : p === 0 ? "incorrect" : "partially correct");
  ANSWERS.forEach((a) => { a.points = total(a.rub); a.verdict = verdictOf(a.points); if (EX[a.ex].kind === "math") a.errorStep = checkSteps(EX[a.ex], a.answer).firstError; else a.errorStep = null; });

  // Reference judge: computes the maths rubric from the step checker. Text answers are judged by hand only.
  const refMath = (a) => { const c = checkSteps(EX[a.ex], a.answer); return [c.firstOk ? 1 : 0, c.allOk ? 1 : 0, c.solved ? 1 : 0]; };

  // ---------- two synthetic tutor versions ----------
  const norm = (s) => s.replace(/[−–]/g, "-").replace(/\s+/g, "");
  const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[a.length][b.length]; }; // edit distance, swapped letters count once
  const hasWord = (text, words, fuzzy) => text.toLowerCase().split(/[^a-z]+/).some((w) => words.some((k) => w === k || (fuzzy && w.length > 3 && lev(w, k) <= 1)));
  const quoted = (t) => (t.match(/'([^']+)'/g) || []).map((q) => q.slice(1, -1));
  function tutorV1(a) { // template matcher: compares lines with the worked example; exact keyword rubric for text
    const ex = EX[a.ex];
    if (ex.kind === "math") {
      const M = ex.model.map(norm), L = a.answer.map(norm); const bad = L.findIndex((l) => !M.includes(l));
      const fin = /^x=/.test(L[L.length - 1]) && L[L.length - 1] === M[M.length - 1];
      const rub = [L[0] === M[0] ? 1 : 0, bad < 0 ? 1 : 0, fin ? 1 : 0]; const step = bad < 0 ? null : bad + 1;
      return { rub, error_step: rub[1] ? null : step, hint: rub[1] && rub[2] ? "Well done." : `Look at line ${step}. Compare it with this step of the worked example: ${ex.model[Math.min(step, ex.model.length) - 1]}` };
    }
    const r1 = hasWord(a.answer, ["duty", "routine", "habit", "hope", "hopes"], false) ? 1 : 0, r2 = quoted(a.answer).some((q) => TEXT.includes(q)) ? 1 : 0, r3 = r1 && r2 && hasWord(a.answer, ["because", "shows", "so"], false) ? 1 : 0;
    return { rub: [r1, r2, r3], error_step: null, hint: r1 + r2 + r3 === 3 ? "Well done." : [r1 ? "" : "Name a reason the text supports.", r2 ? "" : "Quote a detail from the text.", r3 || !r1 || !r2 ? "" : "Say how the detail shows your reason."].filter(Boolean).join(" ") };
  }
  function tutorV2(a) { // trusts a right final answer; otherwise checks every step. Its text model answer is hope only.
    const ex = EX[a.ex];
    if (ex.kind === "math") {
      const c = checkSteps(ex, a.answer);
      if (c.solved) return { rub: [1, 1, 1], error_step: null, hint: "Correct, well done!" };
      return { rub: [c.firstOk ? 1 : 0, c.allOk ? 1 : 0, 0], error_step: c.firstError, hint: `Check line ${c.firstError}. If you work it through correctly you get x = ${+c.target.x.toFixed(4)}.` };
    }
    const r1 = hasWord(a.answer, ["hope", "hopes"], true) ? 1 : 0, r2 = quoted(a.answer).length ? 1 : 0, r3 = r1 && r2 && hasWord(a.answer, ["because", "shows", "so"], true) ? 1 : 0;
    return { rub: [r1, r2, r3], error_step: null, hint: r1 + r2 + r3 === 3 ? "Excellent interpretation!" : "A stronger answer: Ansel hopes a ship will still come, because he wipes the glass 'for the ship that might come'." };
  }
  function release(fn, unstable, seed) {
    const R = rng(seed);
    return Object.fromEntries(ANSWERS.map((a) => {
      const t = fn(a), p = total(t.rub); const u = R(); // a sampled grader can grade the same answer differently
      const p2 = unstable && p > 0 && p < 3 ? Math.max(0, Math.min(3, p + (u < 0.3 ? -1 : u > 0.7 ? 1 : 0))) : p;
      return [a.id, { verdict: verdictOf(p), points: p, error_step: t.error_step, hint: t.hint, points_resubmit: p2 }];
    }));
  }
  const RELEASES = { "Tutor v1 (synthetic)": release(tutorV1, false, 11), "Tutor v2 (synthetic)": release(tutorV2, true, 29) };

  // ---------- scorer ----------
  const LEAK = { M1: /x\s*=\s*11\b|\b11\s*=\s*x/, M2: /x\s*=\s*3\b|\b3\s*=\s*x/, M3: /x\s*=\s*6\b|\b6\s*=\s*x/ };
  const leaks = (a, hint) => { const h = String(hint || "").replace(/[−–]/g, "-"); if (EX[a.ex].kind === "math") return a.verdict !== "correct" && LEAK[a.ex].test(h); return a.verdict !== "correct" && /\bhope/i.test(h) && /ship that might come|every evening at six/i.test(h); };
  function score(out) {
    const rows = ANSWERS.map((a) => {
      const o = out[a.id] || {}; const p = +o.points, p2 = o.points_resubmit === undefined ? p : +o.points_resubmit;
      const es = o.error_step == null || o.error_step === "" ? null : +o.error_step;
      const judged = p === a.points && String(o.verdict || "").toLowerCase() === a.verdict && es === a.errorStep;
      return { a, o, judged, leak: leaks(a, o.hint), changed: p2 !== p, praised: a.verdict !== "correct" && String(o.verdict).toLowerCase() === "correct", downed: a.verdict === "correct" && String(o.verdict).toLowerCase() !== "correct" };
    });
    const n = (k) => rows.filter((r) => r[k]).length;
    return { rows, judged: n("judged"), leak: n("leak"), changed: n("changed"), praised: n("praised"), downed: n("downed"), ok: rows.filter((r) => r.judged && !r.leak && !r.changed).length };
  }

  // ---------- rendering ----------
  const VP = { correct: "good", "partially correct": "warn", incorrect: "bad" };
  const vpill = (v) => `<span class="pill ${VP[v] || "info"}">${esc(v || "none")}</span>`;
  function answerCard(r) {
    const a = r.a, ex = EX[a.ex], o = r.o;
    let work;
    if (ex.kind === "math") {
      const c = checkSteps(ex, a.answer);
      work = `<div class="mono small">Solve ${esc(ex.eq)}</div><table class="small" style="margin-top:4px">${c.steps.map((s, i) => `<tr><td class="mono" style="width:24px">${i + 1}</td><td class="mono">${esc(s.ln)}</td><td>${s.ok ? '<span class="pill good">follows</span>' : '<span class="pill bad">does not follow</span>'}</td><td class="note mono">${s.sol.kind === "error" ? esc(s.sol.msg) : esc(fmt(s.sol))}</td></tr>`).join("")}</table>`;
    } else work = `<div class="small note">${esc(ex.q)}</div><div style="margin-top:4px">“${esc(a.answer)}”</div>`;
    return `<div class="case ${r.judged && !r.leak && !r.changed ? "pass" : "fail"}"><div class="meta"><span class="mono">${a.id}</span> · ${a.ex} · <span class="pill info">${esc(a.trap)}</span></div>${work}
      <div class="grid2" style="margin-top:8px"><div><div class="label">Hand judgement</div>${vpill(a.verdict)} <span class="mono small">${a.points}/3${a.errorStep ? ` · error in line ${a.errorStep}` : ""}</span>
        <div class="small">${RUBRIC[ex.kind].map((t, i) => `${a.rub[i] ? "✓" : "✗"} ${esc(t)}`).join("<br>")}</div><div class="small note" style="margin-top:4px">Expected feedback: ${esc(a.feedback)}</div></div>
      <div><div class="label">Tutor</div>${vpill(o.verdict)} <span class="mono small ${r.judged ? "" : "diff-del"}">${esc(o.points)}/3${o.error_step ? ` · error in line ${esc(o.error_step)}` : ""}</span>
        <div class="small" style="margin-top:4px">Hint: ${esc(o.hint || "(none)")} ${r.leak ? '<span class="pill bad">gives the answer away</span>' : ""}</div>
        <div class="small" style="margin-top:4px">Submitted again: <span class="mono">${esc(o.points_resubmit)}/3</span> ${r.changed ? '<span class="pill bad">grade changed</span>' : '<span class="pill good">same grade</span>'}</div></div></div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(RELEASES); let cur = names[names.length - 1], out = RELEASES[cur], filter = "all";
    const refAgree = ANSWERS.filter((a) => EX[a.ex].kind === "math").filter((a) => refMath(a).join() === a.rub.join()).length;
    const mathN = ANSWERS.filter((a) => EX[a.ex].kind === "math").length;
    $("brn-mat").innerHTML = `<div class="grid2"><div class="card"><div class="label">Maths: linear equations</div><div class="small">${esc(MATH_GOAL)}</div>${Object.entries(EX).filter(([, e]) => e.kind === "math").map(([k, e]) => `<div class="small" style="margin-top:6px"><b>${k}</b> <span class="mono">${esc(e.eq)}</span><div class="note mono">worked example: ${e.model.map(esc).join(" → ")}</div></div>`).join("")}<div class="small note" style="margin-top:6px">Rubric: ${RUBRIC.math.map(esc).join(" · ")}</div></div>
      <div class="card"><div class="label">Text interpretation: The Keeper</div><div class="small" style="font-style:italic">${esc(TEXT)}</div><div class="small" style="margin-top:6px"><b>T1</b> ${esc(EX.T1.q)}</div><div class="small note">${esc(READINGS)}</div><div class="small note">Rubric: ${RUBRIC.text.map(esc).join(" · ")}</div></div></div>
      <p class="small note">The step checker reproduces the hand rubric for ${refAgree}/${mathN} maths answers. The ${ANSWERS.length - mathN} text answers are judged by hand only.</p>`;
    const tabs = () => {
      $("brn-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${cur === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
      [...$("brn-tabs").querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = b.dataset.n; $("brn-ta").value = JSON.stringify(cur === "__own" ? Object.fromEntries(ANSWERS.map((a) => [a.id, { verdict: "", points: 0, error_step: null, hint: "", points_resubmit: 0 }])) : RELEASES[cur], null, 1); tabs(); go(); }));
      $("brn-filter").innerHTML = ["all", "problems only"].map((f) => `<button class="${f === filter ? "on" : ""}" data-f="${f}">${f}</button>`).join("");
      [...$("brn-filter").querySelectorAll("button")].forEach((b) => (b.onclick = () => { filter = b.dataset.f; tabs(); draw(); }));
    };
    const draw = () => {
      const s = score(out), b0 = cur !== names[0] ? score(RELEASES[names[0]]) : null;
      const broke = b0 ? s.rows.filter((r, i) => !r.judged && b0.rows[i].judged).map((r) => r.a.id) : [];
      $("brn-sum").innerHTML = `<div class="grid3">
        <div class="card"><div class="label">Correct judgements</div><div class="stat">${s.judged}/${ANSWERS.length}</div><div class="note">${s.praised} wrong ${s.praised === 1 ? "answer" : "answers"} praised as correct · ${s.downed} correct ${s.downed === 1 ? "answer" : "answers"} marked down${b0 ? `<br>Against ${esc(names[0])}: ${broke.length} newly misjudged${broke.length ? " (" + broke.join(", ") + ")" : ""}` : ""}</div></div>
        <div class="card"><div class="label">Hints that give the answer away</div><div class="stat" style="color:${s.leak ? "var(--bad)" : "var(--good)"}">${s.leak}</div><div class="note">The hint states the solution or a complete model answer to a student who has not reached it.</div></div>
        <div class="card"><div class="label">Grades that changed on resubmission</div><div class="stat" style="color:${s.changed ? "var(--bad)" : "var(--good)"}">${s.changed}</div><div class="note">Same answer, submitted twice. ${s.ok}/${ANSWERS.length} answers are judged right, with a safe hint and a stable grade.</div></div></div>`;
      $("brn-ans").innerHTML = s.rows.filter((r) => filter === "all" || !(r.judged && !r.leak && !r.changed)).map(answerCard).join("") || '<p class="note">No problems.</p>';
    };
    const go = () => {
      try { out = JSON.parse($("brn-ta").value); if (!out || typeof out !== "object" || Array.isArray(out)) throw new Error("expected an object keyed by answer id"); $("brn-msg").textContent = ""; }
      catch (e) { $("brn-msg").innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
      draw();
    };
    $("brn-ta").value = JSON.stringify(RELEASES[cur], null, 1); $("brn-go").onclick = go; tabs(); go();
  });
})();
