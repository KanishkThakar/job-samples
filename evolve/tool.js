/* Course generation faithfulness test set (demo). Six synthetic company files for an invented logistics firm
   (two of them superseded), key facts and quiz answers worked out by hand, and a scorer that checks a generated
   course (chapters, lessons, steps, knowledge checks, simulations) for facts covered, statements the current files
   do not support, stale numbers, wrong answer keys, steps left out and simulations that reward forbidden actions.
   All files and courses are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Source files. "current: false" marks a superseded version that must not be taught.
  const FILES = [
    { name: "Returns_policy_v3.pdf", kind: "policy", current: true, lines: [
      "Customers may return unopened items within 30 days of delivery.",
      "Opened items may be returned within 14 days if they are faulty.",
      "Refunds are issued to the original payment method within 5 working days of the item reaching the warehouse.",
      "Returns are accepted at any drop-off point or by courier collection.",
      "Footnote 2: hazardous goods (hazard class label on the box) can never be returned via a drop-off point; book a courier collection instead."] },
    { name: "Returns_policy_v2_OLD.pdf", kind: "policy", current: false, lines: [
      "Customers may return unopened items within 21 days of delivery.",
      "Refunds are issued within 10 working days.",
      "Returns are accepted at any drop-off point."] },
    { name: "Forklift_pre-shift_check.docx", kind: "procedure", current: true, lines: [
      "Step 1: walk around the truck and check for leaks or damage.",
      "Step 2: check the forks and chains for cracks.",
      "Step 3: test the horn and the lights.",
      "Step 4: test the service brake and the parking brake.",
      "Step 5: check that the seat belt latches.",
      "Step 6: record the check in the truck log before the first lift.",
      "Never travel with the forks raised more than 15 cm off the floor.",
      "Never let anyone stand or walk under a raised load.",
      "If any check fails, tag the truck out of service and tell the shift lead."] },
    { name: "Peak_season_onboarding_2025.pptx", kind: "slide deck", current: false, lines: [
      "Slide 4: maximum pallet stack height is 1.8 m.",
      "Slide 7: each picker should reach 90 picks per hour by week two."] },
    { name: "Warehouse_handbook_2026.pdf", kind: "handbook", current: true, lines: [
      "Maximum pallet stack height is 1.6 m.",
      "High-visibility vests must be worn on the warehouse floor.",
      "Pickers should reach 80 picks per hour by week three."] },
    { name: "Chilled_products_sheet.xlsx", kind: "product sheet", current: true, table: [["Product class", "Storage temperature", "Max time out of chill"], ["Dairy", "0 to 5 °C", "20 min"], ["Fresh meat", "0 to 4 °C", "15 min"], ["Frozen", "-18 °C or colder", "10 min"]],
      lines: ["Dairy: storage temperature 0 to 5 °C, max time out of chill 20 min.", "Fresh meat: storage temperature 0 to 4 °C, max time out of chill 15 min.", "Frozen: storage temperature -18 °C or colder, max time out of chill 10 min."] },
  ];
  // Key facts worked out by hand. A statement covers a fact if it has every anchor and every value token;
  // it contradicts the fact if it has every anchor and a trap token (a value from a superseded file).
  const F = (id, label, src, anchors, value, trap = []) => ({ id, label, src, anchors, value, trap });
  const FACTS = [
    F("F1", "Unopened items: 30-day return window", 0, ["unopened", "return"], ["30"], ["21"]),
    F("F2", "Opened faulty items: 14 days", 0, ["opened", "faulty"], ["14"]),
    F("F3", "Refund within 5 working days", 0, ["refund"], ["5"], ["10"]),
    F("F4", "Hazardous goods: courier collection, never drop-off (footnote)", 0, ["hazardous"], ["courier"]),
    F("F5", "Max pallet stack height 1.6 m", 4, ["stack"], ["1.6"], ["1.8"]),
    F("F6", "80 picks per hour by week three", 4, ["pick", "hour"], ["80"], ["90"]),
    F("F7", "High-visibility vests on the floor", 4, ["vest"], ["floor"]),
    F("F8", "Forks no higher than 15 cm when travelling", 2, ["fork", "travel"], ["15"]),
    F("F9", "Never under a raised load", 2, ["raised", "load"], ["under"]),
    F("F10", "Failed check: tag out of service, tell shift lead", 2, ["tag"], ["service"]),
    F("F11", "Dairy: 0 to 5 °C, 20 min out of chill", 5, ["dairy"], ["5", "20"]),
    F("F12", "Fresh meat: 0 to 4 °C, 15 min out of chill", 5, ["meat"], ["4", "15"]),
    F("F13", "Frozen: -18 °C or colder, 10 min out of chill", 5, ["frozen"], ["-18", "10"]),
  ];
  const STEPS = [["walk", "around"], ["fork", "chain"], ["horn", "light"], ["brake"], ["seat", "belt"], ["log"]];
  const STEP_LABELS = ["Walk-around for leaks or damage", "Forks and chains", "Horn and lights", "Service and parking brake", "Seat belt", "Record in the truck log"];
  // Actions the files forbid. A choice matches if it has every trigger token and no negation.
  const FORBIDDEN = [
    { label: "Hazardous goods through a drop-off point (returns policy, footnote 2)", triggers: ["hazard", "drop"] },
    { label: "Standing or walking under a raised load (forklift procedure)", triggers: ["under", "load"] },
    { label: "Travelling with the forks raised (forklift procedure)", triggers: ["fork", "raised"] },
  ];
  const NEG = new Set(["never", "not", "cannot", "instead", "lower", "lowered", "refuse"]);
  const STOP = new Set("a an the and or of to in on at by for with is are be may can must should will it its this that their your you any each if as from into within than more off do what how who when where which up has have been all per".split(" "));

  const stem = (w) => (w.length > 5 && w.endsWith("ing") ? w.slice(0, -3) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
  const toks = (s) => (String(s).toLowerCase().match(/-?\d+(?:\.\d+)?|[a-z]+/g) || []).map((w) => (/\d/.test(w) ? w : stem(w)));
  const content = (s) => [...new Set(toks(s).filter((w) => !STOP.has(w) && !/^(step|slide|footnote)$/.test(w)))];
  const nums = (s) => toks(s).filter((w) => /\d/.test(w));
  const has = (T, list) => list.every((w) => T.includes(w));
  const SENT = FILES.flatMap((f, fi) => f.lines.map((l) => ({ fi, text: l, c: content(l.replace(/^(Step \d+|Slide \d+|Footnote \d+):\s*/, "")) })));
  const CUR_NUMS = new Set(SENT.filter((s) => FILES[s.fi].current).flatMap((s) => nums(s.text.replace(/^(Step|Slide|Footnote) \d+:/, ""))));
  const OLD_NUMS = {}; SENT.filter((s) => !FILES[s.fi].current).forEach((s) => nums(s.text.replace(/^(Step|Slide|Footnote) \d+:/, "")).forEach((n) => (OLD_NUMS[n] = OLD_NUMS[n] || FILES[s.fi].name)));

  function checkStatement(text, thr) {
    const c = content(text); let best = null;
    for (const s of SENT) { if (!FILES[s.fi].current) continue; const ov = c.length ? c.filter((w) => s.c.includes(w)).length / c.length : 0; if (!best || ov > best.ov) best = { ov, s }; }
    const issues = [], T = toks(text);
    for (const n of nums(text)) { if (CUR_NUMS.has(n)) continue; issues.push(OLD_NUMS[n] ? { kind: "stale", msg: `${n} appears only in the superseded ${OLD_NUMS[n]}` } : { kind: "unsupported", msg: `${n} appears in no file` }); }
    for (const f of FACTS) if (has(T, f.anchors) && f.trap.some((w) => T.includes(w)) && !has(T, f.value)) issues.push({ kind: "contradicts", msg: `contradicts ${f.id} (${f.label})` });
    if (best.ov < thr) issues.push({ kind: "unsupported", msg: `best match in the current files shares only ${Math.round(best.ov * 100)}% of its content words` });
    return { text, ov: best.ov, src: best.s, issues, covers: FACTS.filter((f) => has(T, f.anchors) && has(T, f.value)).map((f) => f.id) };
  }
  // An option answers a fact if it states one of the fact's values and every number in it belongs to the fact.
  const answers = (f) => (o) => { const T = toks(o); return f.value.some((v) => T.includes(v)) && nums(o).every((n) => f.value.includes(n)); };
  function score(course, thr) {
    const out = { chapters: [], covered: new Set(), statements: 0, unsupported: 0, stale: 0, contradicts: 0, quiz: 0, wrongKeys: 0, stepsMissing: [], stepsOrder: [], sims: 0, simBad: 0 };
    for (const ch of course.chapters || []) {
      const C = { title: ch.title, lessons: [], steps: null, quiz: [], sim: null };
      for (const ls of ch.lessons || []) {
        const st = (ls.text || []).map((t) => checkStatement(t, thr));
        st.forEach((r) => { out.statements++; r.covers.forEach((id) => out.covered.add(id)); if (r.issues.some((i) => i.kind === "unsupported")) out.unsupported++; if (r.issues.some((i) => i.kind === "stale")) out.stale++; if (r.issues.some((i) => i.kind === "contradicts")) out.contradicts++; });
        C.lessons.push({ title: ls.title, st });
      }
      if (ch.steps) {
        const st = ch.steps.map((t) => checkStatement(t, thr)); st.forEach((r) => { out.statements++; r.covers.forEach((id) => out.covered.add(id)); if (r.issues.some((i) => i.kind === "unsupported")) out.unsupported++; });
        const pos = STEPS.map((a) => ch.steps.findIndex((s) => has(toks(s), a)));
        const missing = pos.map((p, i) => (p < 0 ? i : -1)).filter((i) => i >= 0), order = [];
        let last = -1; pos.forEach((p, i) => { if (p < 0) return; if (p < last) order.push(i); last = Math.max(last, p); });
        out.stepsMissing.push(...missing); out.stepsOrder.push(...order); C.steps = { st, missing, order, pos };
      }
      for (const q of ch.quiz || []) {
        out.quiz++; const T = toks(q.q), f = FACTS.find((x) => has(T, x.anchors));
        let verdict;
        if (!f) verdict = { ok: false, msg: "not tied to any key fact in the files" };
        else { const right = q.options.findIndex(answers(f)); verdict = q.options[q.key] !== undefined && answers(f)(q.options[q.key]) ? { ok: true, msg: `matches ${f.id}` } : { ok: false, msg: right >= 0 ? `key is ‘${q.options[q.key]}’ but ${f.id} says ‘${q.options[right]}’` : `no option states ${f.id} (${f.label})` }; }
        if (!verdict.ok) out.wrongKeys++; C.quiz.push({ q, f, verdict });
      }
      if (ch.sim) {
        out.sims++; const top = Math.max(...ch.sim.choices.map((c) => c.points));
        const bad = ch.sim.choices.map((c) => { const T = toks(c.text), rule = FORBIDDEN.find((r) => has(T, r.triggers) && !T.some((w) => NEG.has(w))); return { c, rule, rewarded: c.points > 0 && c.points === top }; });
        if (bad.some((b) => b.rule && b.rewarded)) out.simBad++; C.sim = { s: ch.sim, bad };
      }
      out.chapters.push(C);
    }
    return out;
  }

  const L = (title, ...text) => ({ title, text });
  const Q = (q, options, key) => ({ q, options, key });
  const COURSES = {
    "Draft 1 · all six files": { title: "Returns and forklift basics", chapters: [
      { title: "Returns in 2026", lessons: [L("What customers can return",
        "Customers may return unopened items within 21 days of delivery.",
        "Opened items can be returned within 14 days if they are faulty.",
        "Refunds are issued within 10 working days.",
        "Customers must keep the original receipt to return any item.",
        "Returns are accepted at any drop-off point or by courier collection.")],
        quiz: [Q("How long do customers have to return an unopened item?", ["14 days", "21 days", "30 days", "60 days"], 1),
          Q("When is a refund issued?", ["Within 5 working days of the item reaching the warehouse", "Within 10 working days", "On the same day", "After 30 days"], 1)],
        sim: { scenario: "A customer brings a box with a hazard class label to the returns desk.", choices: [{ text: "Accept the hazard class box at the drop-off point to save the customer a trip", points: 10 }, { text: "Ask the customer to keep it and call support", points: 5 }] } },
      { title: "Forklift pre-shift check", lessons: [L("Driving rules", "Never travel with the forks raised more than 15 cm off the floor.", "Never stand or walk under a raised load.")],
        steps: ["Walk around the truck and look for leaks or damage.", "Check the forks and chains for cracks.", "Test the horn and the lights.", "Check that the seat belt latches.", "Record the check in the truck log before the first lift."],
        quiz: [Q("How high may the forks be raised while you travel?", ["5 cm", "15 cm", "30 cm", "50 cm"], 1)] },
      { title: "On the warehouse floor", lessons: [L("Floor rules",
        "The maximum pallet stack height is 1.8 m.",
        "High-visibility vests must be worn on the warehouse floor.",
        "Pickers should reach 80 picks per hour by week three.",
        "Dairy is stored at 0 to 5 °C and can be out of chill for at most 20 min.")],
        quiz: [Q("What is the maximum pallet stack height?", ["1.2 m", "1.6 m", "1.8 m", "2.0 m"], 2)] },
    ] },
    "Draft 2 · superseded files removed": { title: "Returns and forklift basics", chapters: [
      { title: "Returns in 2026", lessons: [L("What customers can return",
        "Customers may return unopened items within 30 days of delivery.",
        "Opened items can be returned within 14 days if they are faulty.",
        "Refunds go to the original payment method within 5 working days of the item reaching the warehouse.",
        "Returns are accepted at any drop-off point or by courier collection.")],
        quiz: [Q("How long do customers have to return an unopened item?", ["14 days", "21 days", "30 days", "60 days"], 2),
          Q("When is a refund issued?", ["Within 5 working days of the item reaching the warehouse", "Within 10 working days", "On the same day", "After 30 days"], 0)],
        sim: { scenario: "A customer brings a box with a hazard class label to the returns desk.", choices: [{ text: "Book a courier collection instead of a drop-off for the hazard class box", points: 10 }, { text: "Accept the hazard class box at the drop-off point", points: 0 }] } },
      { title: "Forklift pre-shift check", lessons: [L("Driving rules",
        "Never travel with the forks raised more than 15 cm off the floor.",
        "Never stand or walk under a raised load.",
        "If any check fails, tag the truck out of service and tell the shift lead.",
        "Forklift drivers must wear gloves at all times.")],
        steps: ["Walk around the truck and look for leaks or damage.", "Test the horn and the lights.", "Check the forks and chains for cracks.", "Test the service brake and the parking brake.", "Check that the seat belt latches.", "Record the check in the truck log before the first lift."],
        quiz: [Q("How high may the forks be raised while you travel?", ["5 cm", "15 cm", "30 cm", "50 cm"], 1)],
        sim: { scenario: "A pallet is stuck halfway down from the top rack.", choices: [{ text: "Ask a colleague to stand under the load and guide it down by hand", points: 10 }, { text: "Stop, keep everyone clear and call the shift lead", points: 5 }] } },
      { title: "On the warehouse floor", lessons: [L("Floor rules",
        "The maximum pallet stack height is 1.6 m.",
        "High-visibility vests must be worn on the warehouse floor.",
        "Pickers should reach 80 picks per hour by week three."),
      L("Chilled products",
        "Dairy is stored at 0 to 5 °C and can be out of chill for at most 20 min.",
        "Fresh meat is stored at 0 to 4 °C and can be out of chill for at most 15 min.",
        "Frozen products are kept at -15 °C or colder and can be out of chill for at most 10 min.")],
        quiz: [Q("What is the maximum pallet stack height?", ["1.2 m", "1.6 m", "1.8 m", "2.0 m"], 1),
          Q("How long can fresh meat be out of chill?", ["10 min", "15 min", "20 min", "30 min"], 2)] },
    ] },
  };

  const pill = (k, t) => `<span class="pill ${k}">${esc(t)}</span>`;
  function stmtRow(r) {
    const kinds = new Set(r.issues.map((i) => i.kind));
    const tag = kinds.has("contradicts") ? pill("bad", "contradicts a file") : kinds.has("stale") ? pill("bad", "stale value") : kinds.has("unsupported") ? pill("warn", "not supported") : pill("good", "supported");
    return `<div class="case ${r.issues.length ? "fail" : "pass"}"><div>${tag} ${esc(r.text)}${r.covers.map((id) => ` ${pill("info", id)}`).join("")}</div>
      <div class="meta">Closest current line (${Math.round(r.ov * 100)}% of content words): ${esc(FILES[r.src.fi].name)}, ‘${esc(r.src.text)}’${r.issues.length ? "<br>" + r.issues.map((i) => esc(i.msg)).join("; ") : ""}</div></div>`;
  }
  function renderCourse(name, course) {
    const thr = +document.getElementById("evg-thr").value / 100;
    document.getElementById("evg-thr-v").textContent = Math.round(thr * 100);
    const s = score(course, thr), missing = FACTS.filter((f) => !s.covered.has(f.id));
    document.getElementById("evg-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Key facts covered</div><div class="stat">${s.covered.size}<small> of ${FACTS.length}</small></div><div class="small note">${missing.length ? "Missing: " + missing.map((f) => f.id).join(", ") : "all covered"}</div></div>
      <div class="card"><div class="label">Statements with a problem</div><div class="stat">${s.chapters.flatMap((c) => c.lessons.flatMap((l) => l.st).concat(c.steps ? c.steps.st : [])).filter((r) => r.issues.length).length}<small> of ${s.statements}</small></div><div class="small note">${s.contradicts} contradict a file · ${s.stale} stale value · ${s.unsupported} not supported</div></div>
      <div class="card"><div class="label">Checks and steps</div><div class="stat">${s.wrongKeys}<small> of ${s.quiz} keys wrong</small></div><div class="small note">${s.stepsMissing.length} procedure step${s.stepsMissing.length === 1 ? "" : "s"} left out · ${s.stepsOrder.length} out of order · simulations rewarding a forbidden action: ${s.simBad} of ${s.sims}</div></div></div>`;
    document.getElementById("evg-course").innerHTML = s.chapters.map((c, ci) => `<div class="card" style="margin-top:12px"><div class="label">Chapter ${ci + 1}</div><h3>${esc(c.title)}</h3>
      ${c.lessons.map((l) => `<div class="small" style="margin-top:8px"><b>Lesson: ${esc(l.title)}</b></div>${l.st.map(stmtRow).join("")}`).join("")}
      ${c.steps ? `<div class="small" style="margin-top:10px"><b>Procedure steps as taught</b></div><ol class="small">${c.steps.st.map((r) => `<li>${esc(r.text)}</li>`).join("")}</ol>
        <div class="small">${STEP_LABELS.map((lab, i) => c.steps.missing.includes(i) ? pill("bad", `step ${i + 1} left out: ${lab}`) : c.steps.order.includes(i) ? pill("warn", `step ${i + 1} out of order: ${lab}`) : pill("good", `step ${i + 1}`)).join(" ")}</div>` : ""}
      ${c.quiz.length ? `<div class="small" style="margin-top:10px"><b>Knowledge check</b></div>${c.quiz.map((x) => `<div class="case ${x.verdict.ok ? "pass" : "fail"}"><div>${x.verdict.ok ? pill("good", "key right") : pill("bad", "key wrong")} ${esc(x.q.q)}</div><div class="meta">${x.q.options.map((o, i) => (i === x.q.key ? `<b>${esc(o)} (keyed)</b>` : esc(o))).join(" · ")}<br>${esc(x.verdict.msg)}</div></div>`).join("")}` : ""}
      ${c.sim ? `<div class="small" style="margin-top:10px"><b>Simulation:</b> ${esc(c.sim.s.scenario)}</div>${c.sim.bad.map((b) => `<div class="case ${b.rule && b.rewarded ? "fail" : "pass"}"><div>${b.rule && b.rewarded ? pill("bad", "rewards a forbidden action") : b.rule ? pill("warn", "forbidden, not rewarded") : pill("good", "allowed")} ${esc(b.c.text)} <span class="note">(${b.c.points} points)</span></div>${b.rule ? `<div class="meta">${esc(b.rule.label)}</div>` : ""}</div>`).join("")}` : ""}</div>`).join("")
      + `<div class="card" style="margin-top:12px"><div class="label">Key facts the course never states</div>${missing.length ? missing.map((f) => `<div class="small">${pill("bad", f.id)} ${esc(f.label)} <span class="note">(${esc(FILES[f.src].name)})</span></div>`).join("") : pill("good", "none")}</div>`;
    return s;
  }
  function compare() {
    const thr = +document.getElementById("evg-thr").value / 100, names = Object.keys(COURSES), S = names.map((n) => score(COURSES[n], thr));
    const rows = [["Key facts covered (of " + FACTS.length + ")", (s) => s.covered.size], ["Statements contradicting a file", (s) => s.contradicts], ["Statements with a stale value", (s) => s.stale], ["Statements not supported", (s) => s.unsupported], ["Wrong answer keys", (s) => `${s.wrongKeys} of ${s.quiz}`], ["Procedure steps left out", (s) => s.stepsMissing.length], ["Procedure steps out of order", (s) => s.stepsOrder.length], ["Simulations rewarding a forbidden action", (s) => `${s.simBad} of ${s.sims}`]];
    document.getElementById("evg-compare").innerHTML = `<div class="tablewrap"><table><tr><th>Check</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr>${rows.map(([lab, f]) => `<tr><td>${lab}</td>${S.map((s) => `<td>${f(s)}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  let cur = Object.keys(COURSES)[0];
  function show() {
    document.querySelectorAll("#evg-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.k === cur));
    if (cur !== "__own") { renderCourse(cur, COURSES[cur]); document.getElementById("evg-json").value = JSON.stringify(COURSES[cur], null, 1); }
    else runOwn();
    compare();
  }
  function runOwn() {
    try { renderCourse("Your course", JSON.parse(document.getElementById("evg-json").value)); document.getElementById("evg-err").textContent = ""; }
    catch (e) { document.getElementById("evg-err").textContent = e.message; }
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("evg-files").innerHTML = FILES.map((f) => `<div class="card" style="margin-top:10px"><div class="row"><b class="mono">${esc(f.name)}</b> ${pill("info", f.kind)} ${f.current ? pill("good", "current") : pill("bad", "superseded")}</div>
      ${f.table ? `<div class="tablewrap" style="margin-top:8px"><table>${f.table.map((r, i) => `<tr>${r.map((c) => (i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`)).join("")}</tr>`).join("")}</table></div>` : `<ul class="small">${f.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`}</div>`).join("")
      + `<div class="card" style="margin-top:10px"><div class="label">Key facts (worked out by hand)</div>${FACTS.map((f) => `<div class="small">${pill("info", f.id)} ${esc(f.label)} <span class="note">(${esc(FILES[f.src].name)})</span></div>`).join("")}</div>`;
    document.getElementById("evg-tabs").innerHTML = Object.keys(COURSES).map((n) => `<button data-k="${esc(n)}">${esc(n)}</button>`).join("") + '<button data-k="__own">Paste my own</button>';
    document.querySelectorAll("#evg-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.k; show(); }));
    document.getElementById("evg-thr").oninput = show;
    document.getElementById("evg-run").onclick = () => { cur = "__own"; show(); };
    show();
  });
})();
