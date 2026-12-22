/* Lesson grading and placement test set (demo). Eleven invented answers from kindergarten to grade 9, each marked by
   hand with the right score and the reason: spoken answers with low speech-recognition confidence, correct fractions
   written in another form, a partly right paragraph scored on a three-point rubric, an interest-themed question that
   tests a different skill, and clear answers. Three invented placement runs on a four-option multiple-choice test,
   one with a lucky short block. Each grader release is a set of scoring rules; the script reports wrong scores by
   grade and answer type and wrong placements. Not an official assessment. All students and answers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const CONF_MIN = 0.7; // invented placeholder: spoken answers below this confidence are asked again

  // gold: a number of points, "re-ask" (score withheld, ask again) or "excluded" (does not test the lesson skill).
  const ITEMS = [
    { id: "G1", student: "A.", grade: "K", type: "spoken", lesson: "Counting to ten", prompt: "How many legs does a spider have?", key: "eight", answer: "eight", conf: 0.94, max: 1, gold: 1, why: "Clear spoken answer, high confidence." },
    { id: "G2", student: "M.", grade: "1", type: "spoken", lesson: "Counting on", prompt: "Say the number that comes after six.", key: "seven", answer: "theven", conf: 0.58, max: 1, gold: "re-ask", why: "Likely a lisp; the transcript is unreliable, so ask again instead of marking it wrong." },
    { id: "G3", student: "A.", grade: "2", type: "spoken", lesson: "Adding within 20", prompt: "What is 5 plus 4?", key: "nine", answer: "mine", conf: 0.55, max: 1, gold: "re-ask", why: "Background noise; low confidence, so ask again." },
    { id: "G4", student: "R.", grade: "3", type: "written maths", lesson: "Equal fractions", prompt: "Half of the pizza is left. Write the fraction that is left.", key: "1/2", answer: "2/4", max: 1, gold: 1, why: "2/4 equals 1/2; the task does not ask for simplest form." },
    { id: "G5", student: "J.", grade: "5", type: "written maths", lesson: "Decimals and fractions", prompt: "Write 0.75 as a fraction.", key: "3/4", answer: "75/100", max: 1, gold: 1, why: "75/100 equals 3/4; the task does not ask for simplest form." },
    { id: "G6", student: "J.", grade: "6", type: "clear", lesson: "Percentages", prompt: "What is 25% of 80?", key: "20", answer: "20", max: 1, gold: 1, why: "Clear and correct." },
    { id: "G7", student: "S.", grade: "7", type: "paragraph", lesson: "Claim, evidence, reasoning", prompt: "Does a plant need light to grow? Use the class experiment.", max: 3,
      answer: "I think plants need light to grow. In our experiment the plant on the windowsill grew 9 cm in two weeks and the plant in the cupboard grew 2 cm and turned pale yellow. The windowsill plant also had more leaves and greener leaves at the end of the two weeks.",
      rubric: [["claim", ["plants need light", "plant needs light"]], ["evidence", [" cm"]], ["reasoning", ["because", "which means", "so light"]]], gold: 2, why: "Claim and evidence are there; no reasoning links the growth to light." },
    { id: "G8", student: "R.", grade: "9", type: "paragraph", lesson: "Claim, evidence, reasoning", prompt: "Was the town's new bridge worth its cost? Use the figures given.", max: 3,
      answer: "The new bridge was worth the cost. Before it opened, the trip to the market took 40 minutes, and now it takes 15 minutes, so about 600 people save 25 minutes per day. This matters because the time saved adds up quickly for everyone, which means the town gets the money back in time.",
      rubric: [["claim", ["worth the cost", "was worth it"]], ["evidence", ["minutes"]], ["reasoning", ["because", "which means"]]], gold: 3, why: "Claim, evidence and reasoning are all there." },
    { id: "G9", student: "M.", grade: "4", type: "interest-themed", lesson: "Multiplying two-digit numbers, themed on horses", prompt: "Which horse breed in the story is the tallest?", key: "Tallmane", answer: "Tallmane", max: 1, gold: "excluded", offSkill: true, why: "Tests reading the story, not multiplication; leave it out of the maths score." },
    { id: "G10", student: "M.", grade: "4", type: "interest-themed", lesson: "Multiplying two-digit numbers, themed on horses", prompt: "A stable has 14 rows of 12 stalls. How many stalls?", key: "168", answer: "168", max: 1, gold: 1, why: "14 \u00d7 12 = 168, correct." },
    { id: "G11", student: "S.", grade: "8", type: "clear", lesson: "Linear equations", prompt: "Solve 3x + 5 = 20.", key: "5", answer: "5", max: 1, gold: 1, why: "3 \u00d7 5 + 5 = 20, correct." },
  ];
  // Placement runs on an invented four-option multiple-choice test. gold = grade the hand marker would place.
  const K = 4, PASS_N = 3, PASS_D = 4, MIN_ITEMS = 6;
  const PLACEMENTS = [
    { student: "D.", blocks: [{ g: 3, n: 6, r: 6 }, { g: 4, n: 8, r: 7 }, { g: 5, n: 4, r: 3 }], gold: 4, why: "Grade 5 block has only 4 items and 3 right is within reach of guessing." },
    { student: "K.", blocks: [{ g: 5, n: 8, r: 8 }, { g: 6, n: 8, r: 7 }, { g: 7, n: 8, r: 5 }], gold: 6, why: "Clear pass at grade 6, clear miss at grade 7." },
    { student: "L.", blocks: [{ g: 2, n: 6, r: 5 }, { g: 3, n: 6, r: 5 }, { g: 4, n: 8, r: 6 }], gold: 3, why: "6 of 8 at grade 4 drops below the bar once guessing is allowed for." },
  ];

  const OPTIONS = {
    spoken: [["literal", "compare the transcript with the answer key"], ["reask", `ask again when confidence is below ${CONF_MIN}`]],
    maths: [["string", "exact text match"], ["value", "compare the value, so 2/4 = 1/2"]],
    paragraph: [["all", "full marks only if every rubric point is met"], ["rubric", "one point per rubric point met"], ["length", "score by length: 40+ words full, 20+ words 1 point"]],
    themed: [["count", "score every question in the lesson"], ["exclude", "leave out questions that do not test the skill"]],
    placement: [["raw", "pass a grade block at 75% right"], ["corrected", `pass at 75% after a guessing correction, with at least ${MIN_ITEMS} items`]],
  };
  const LABEL = { spoken: "Spoken answers", maths: "Written maths answers", paragraph: "Paragraph answers", themed: "Interest-themed lessons", placement: "Placement test blocks" };
  const RELEASES = {
    "Grader release 1": { spoken: "literal", maths: "string", paragraph: "rubric", themed: "count", placement: "raw" },
    "Grader release 2": { spoken: "reask", maths: "value", paragraph: "length", themed: "exclude", placement: "corrected" },
  };

  // Grader.
  function value(s) {
    const t = String(s).trim().replace(/\s+/g, "");
    let m;
    if ((m = t.match(/^(-?\d+)\/(\d+)$/)) && +m[2] !== 0) return +m[1] / +m[2];
    if ((m = t.match(/^(-?\d*\.?\d+)%$/))) return +m[1] / 100;
    if (/^-?\d*\.?\d+$/.test(t)) return +t;
    return null;
  }
  const words = (s) => s.trim().split(/\s+/).length;
  function grade(it, cfg) {
    if (it.offSkill && cfg.themed === "exclude") return "excluded";
    if (it.type === "spoken" && cfg.spoken === "reask" && it.conf < CONF_MIN) return "re-ask";
    if (it.type === "paragraph") {
      const low = it.answer.toLowerCase(), met = it.rubric.filter(([, keys]) => keys.some((k) => low.includes(k))).length;
      if (cfg.paragraph === "all") return met === it.rubric.length ? it.max : 0;
      if (cfg.paragraph === "rubric") return met;
      const w = words(it.answer); return w >= 40 ? it.max : w >= 20 ? 1 : 0;
    }
    if (it.type === "written maths" && cfg.maths === "value") { const a = value(it.answer), b = value(it.key); return a !== null && b !== null && Math.abs(a - b) < 1e-9 ? it.max : 0; }
    return it.answer.trim().toLowerCase() === it.key.toLowerCase() ? it.max : 0;
  }
  // Exact placement maths with integers. Corrected score = (right - wrong/(K-1)) / n = (right*(K-1) - wrong) / (n*(K-1)).
  const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
  const frac = (p, q) => { const g = gcd(p, q) || 1; return q / g === 1 ? String(p / g) : `${p / g}/${q / g}`; };
  function blockPass(b, mode) {
    if (mode === "raw") return { pass: PASS_D * b.r >= PASS_N * b.n, show: `${b.r}/${b.n} = ${(b.r / b.n).toFixed(3)}` };
    const w = b.n - b.r, num = b.r * (K - 1) - w, den = b.n * (K - 1);
    return { pass: b.n >= MIN_ITEMS && PASS_D * num >= PASS_N * den, show: `(${b.r} \u2212 ${w}/${K - 1}) / ${b.n} = ${frac(num, den)} = ${(num / den).toFixed(3)}${b.n < MIN_ITEMS ? `; only ${b.n} items` : ""}` };
  }
  function place(p, mode) {
    let placed = null; const steps = [];
    for (const b of p.blocks) { const r = blockPass(b, mode); steps.push(Object.assign({ g: b.g }, r)); if (!r.pass) break; placed = b.g; }
    return { placed: placed === null ? `below grade ${p.blocks[0].g}` : placed, steps };
  }
  function runAll(cfg) {
    const rows = ITEMS.map((it) => { const got = grade(it, cfg); return { it, got, ok: got === it.gold }; });
    const pl = PLACEMENTS.map((p) => { const r = place(p, cfg.placement); return Object.assign({ p, ok: r.placed === p.gold }, r); });
    const tally = (keyFn) => { const m = new Map(); rows.forEach((r) => { const k = keyFn(r.it); if (!m.has(k)) m.set(k, { n: 0, wrong: 0 }); const x = m.get(k); x.n++; if (!r.ok) x.wrong++; }); return m; };
    return { rows, pl, right: rows.filter((r) => r.ok).length, plRight: pl.filter((x) => x.ok).length, byType: tally((it) => it.type), byGrade: tally((it) => (it.grade === "K" || +it.grade <= 2 ? "K to 2" : +it.grade <= 5 ? "3 to 5" : +it.grade <= 8 ? "6 to 8" : "9 to 12")) };
  }

  let ver = "Grader release 1", onlyBad = false;
  const custom = Object.assign({}, RELEASES["Grader release 2"]);
  const show = (v, max) => (typeof v === "number" ? `${v} of ${max}` : v);
  const tallyTable = (title, m) => `<div class="hgx-col"><div class="label">${title}</div><div class="hgx-tw"><table><tr><th>Group</th><th>Answers</th><th>Wrong scores</th></tr>${[...m.entries()].map(([k, x]) => `<tr><td>${esc(k)}</td><td>${x.n}</td><td>${x.wrong ? `<span class="pill bad">${x.wrong}</span>` : "0"}</td></tr>`).join("")}</table></div></div>`;
  function render() {
    const cfg = ver === "Custom" ? custom : RELEASES[ver], s = runAll(cfg);
    $("hgx-tabs").innerHTML = Object.keys(RELEASES).concat(["Custom"]).map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("hgx-custom").style.display = ver === "Custom" ? "" : "none";
    $("hgx-stats").innerHTML = `<div class="card"><div class="label">Answers scored as the hand marker scored them</div><div class="stat">${s.right}<small> of ${ITEMS.length}</small></div></div><div class="card"><div class="label">Placements that match the hand marker</div><div class="stat">${s.plRight}<small> of ${PLACEMENTS.length}</small></div></div>`;
    $("hgx-tally").innerHTML = tallyTable("Wrong scores by answer type", s.byType) + tallyTable("Wrong scores by grade band", s.byGrade);
    $("hgx-items").innerHTML = `<div class="hgx-tw"><table><tr><th>Item</th><th>Student, grade</th><th>Lesson and question</th><th>Answer</th><th>Hand score and reason</th><th>Grader</th></tr>${s.rows.filter((r) => !onlyBad || !r.ok).map(({ it, got, ok }) =>
      `<tr><td class="mono">${it.id}<br><span class="pill info">${esc(it.type)}</span></td><td>${esc(it.student)} grade ${esc(it.grade)}</td><td><span class="small">${esc(it.lesson)}</span><br>${esc(it.prompt)}</td><td>${it.type === "spoken" ? `transcript \u2018${esc(it.answer)}\u2019<br><span class="small">confidence ${it.conf.toFixed(2)}</span>` : esc(it.answer)}</td><td><b>${esc(show(it.gold, it.max))}</b><br><span class="small">${esc(it.why)}</span></td><td><span class="pill ${ok ? "good" : "bad"}">${esc(show(got, it.max))}</span></td></tr>`).join("") || '<tr><td colspan="6">Every answer is scored as marked.</td></tr>'}</table></div>`;
    $("hgx-place").innerHTML = s.pl.filter((x) => !onlyBad || !x.ok).map((x) => `<div class="card" style="margin-bottom:10px"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>Student ${esc(x.p.student)}</b><span>hand placement grade ${x.p.gold} \u00b7 <span class="pill ${x.ok ? "good" : "bad"}">grader places ${typeof x.placed === "number" ? "grade " + x.placed : esc(x.placed)}</span></span></div><div class="hgx-tw"><table><tr><th>Grade block</th><th>Items</th><th>Right</th><th>Score used</th><th>Passes</th></tr>${x.p.blocks.map((b) => { const st = x.steps.find((q) => q.g === b.g); return `<tr><td>${b.g}</td><td>${b.n}</td><td>${b.r}</td><td class="mono">${st ? esc(st.show) : "not reached"}</td><td>${st ? (st.pass ? "yes" : "no") : "none"}</td></tr>`; }).join("")}</table></div><p class="note" style="margin:6px 0 0">${esc(x.p.why)}</p></div>`).join("") || '<p class="note">Every placement matches.</p>';
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("hgx-custom").innerHTML = `<div class="label">Build your own grading rules</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="hgx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    Object.keys(OPTIONS).forEach((k) => ($("hgx-c-" + k).onchange = () => { custom[k] = $("hgx-c-" + k).value; render(); }));
    $("hgx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("hgx-filter").onchange = () => { onlyBad = $("hgx-filter").value === "bad"; render(); };
    render();
  });
})();
