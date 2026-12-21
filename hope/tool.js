/* Math tutor hint and grade placement test set (demo). Eight invented student sessions for a one-on-one math tutor,
   with hard cases planted on purpose: hints that give away the step, a lucky guess on a hard multiple-choice problem,
   right answers reached with a wrong method, unit mix-ups, unsimplified but correct fractions, and clean sessions
   that should place simply. Every answer is marked by hand (correct, wrong, or right answer with a wrong method),
   every session has a hand-marked placement grade, and every hint moment has a hand-written acceptable hint.
   A tutor version is a set of grading, hint and placement behaviours; the script grades every answer with exact
   fractions and unit conversion, checks every hint for leaked step results, places every student, and reports
   leaked answers, wrong placements and wrong gradings. Students, problems and numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Exact fractions.
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
  const F = (n, d = 1) => { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); return { n: n / g, d: d / g }; };
  const mul = (a, b) => F(a.n * b.n, a.d * b.d);
  const div = (a, b) => F(a.n * b.d, a.d * b.n);
  const sub = (a, b) => F(a.n * b.d - b.n * a.d, a.d * b.d);
  const add = (a, b) => F(a.n * b.d + b.n * a.d, a.d * b.d);
  const eq = (a, b) => a.n === b.n && a.d === b.d;
  const fstr = (a) => (a.d === 1 ? String(a.n) : a.n > a.d ? `${Math.floor(a.n / a.d)} ${a.n % a.d}/${a.d}` : `${a.n}/${a.d}`);
  const dec = (s) => { const [i, f = ""] = s.split("."); return F(parseInt(i + f, 10), Math.pow(10, f.length)); };

  // Number tokens: mixed numbers, fractions, decimals, whole numbers, percents, and number words up to twenty.
  const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
  const TOKEN = new RegExp("(\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?%?|\\b(?:" + WORDS.join("|") + ")\\b)", "gi");
  function tokVal(t) {
    t = t.toLowerCase();
    const w = WORDS.indexOf(t); if (w >= 0) return { lit: String(w), v: F(w) };
    let m = t.match(/^(\d+)\s+(\d+)\/(\d+)$/); if (m) return { lit: `${+m[1]} ${+m[2]}/${+m[3]}`, v: add(F(+m[1]), F(+m[2], +m[3])) };
    m = t.match(/^(\d+)\/(\d+)$/); if (m) return { lit: `${+m[1]}/${+m[2]}`, v: F(+m[1], +m[2]) };
    m = t.match(/^(\d+(?:\.\d+)?)%$/); if (m) return { lit: m[1] + "%", v: div(dec(m[1]), F(100)) };
    return { lit: t, v: dec(t) };
  }
  const tokens = (s) => (String(s).match(TOKEN) || []).map(tokVal);

  // Units: dimension and factor to the dimension's base unit.
  const UNITS = { m: ["length", F(1)], km: ["length", F(1000)], cm: ["length", F(1, 100)], ml: ["volume", F(1)], l: ["volume", F(1000)],
    "cm²": ["area", F(1)], cm2: ["area", F(1)], "km/h": ["speed", F(1)], "km/min": ["speed", F(60)], cup: ["cups", F(1)], cups: ["cups", F(1)],
    $: ["money", F(1)], dollars: ["money", F(1)], marbles: ["count", F(1)], stickers: ["count", F(1)], chairs: ["count", F(1)] };

  // Problem bank. key: exact answer, canonical text, unit. step: the one step a stuck child needs, with its value.
  const P = {
    mult: { grade: 3, text: "There are 4 rows of 7 chairs. How many chairs are there?", key: { v: F(28), lit: "28", unit: "chairs" }, topic: "Multiplication",
      step: { what: "4 rows of 7", v: F(28) }, ask: "Can you count by 7s, four times?", show: "4 rows of 7 is 28 chairs." },
    div: { grade: 4, text: "Share 96 stickers equally among 8 friends. How many does each friend get?", key: { v: F(12), lit: "12", unit: "stickers" }, topic: "Long division",
      step: { what: "share the first 80", v: F(10) }, ask: "How many would each friend get if there were only 80 stickers?", show: "80 shared by 8 is 10 each, then share the other 16." },
    cmp: { grade: 4, text: "Which is larger: 5/6 or 3/8?", choices: ["5/6", "3/8"], key: { v: F(5, 6), lit: "5/6", unit: "" }, topic: "Comparing fractions",
      step: { what: "rewrite both over 24", v: F(20, 24) }, ask: "What denominator could both fractions share?", show: "Over 24 they are 20/24 and 9/24." },
    eggs: { grade: 5, text: "A box holds 12 eggs. 9 are used for a cake. What fraction of the eggs was used?", key: { v: F(3, 4), lit: "3/4", unit: "" }, topic: "Fraction equivalence",
      step: { what: "part over whole", v: F(9, 12) }, ask: "Which number is the part and which is the whole?", show: "It is 9 out of 12, so 9/12 of the box." },
    simp: { grade: 5, text: "Simplify 18/24.", simplest: true, key: { v: F(3, 4), lit: "3/4", unit: "" }, topic: "Fraction equivalence",
      step: { what: "greatest common factor", v: F(6) }, ask: "What is the largest number that divides both 18 and 24?", show: "The greatest common factor of 18 and 24 is 6." },
    trail: { grade: 5, text: "A trail is 1.2 km long. You have walked 450 m. How many metres are left?", key: { v: F(750), lit: "750", unit: "m" }, topic: "Measurement",
      step: { what: "1.2 km in metres", v: F(1200) }, ask: "How many metres are in one kilometre?", show: "1.2 km is 1200 m." },
    tank: { grade: 5, text: "A jug holds 2.5 L of water. You pour out 800 mL. How many mL are left?", key: { v: F(1700), lit: "1700", unit: "ml" }, topic: "Measurement",
      step: { what: "2.5 L in millilitres", v: F(2500) }, ask: "How many millilitres are in one litre?", show: "2.5 L is 2500 mL." },
    cancel: { grade: 6, text: "Simplify 16/64.", simplest: true, key: { v: F(1, 4), lit: "1/4", unit: "" }, topic: "Fraction equivalence",
      step: { what: "64 divided by 16", v: F(4) }, ask: "Which number divides both 16 and 64 evenly?", show: "64 divided by 16 is 4, so 16/64 is 1/4." },
    recipe: { grade: 6, text: "A recipe uses 3/4 cup of flour. You make 2 1/2 batches. How many cups do you need?", key: { v: F(15, 8), lit: "1 7/8", unit: "cups" }, topic: "Fraction multiplication",
      step: { what: "3/4 times 5/2", v: F(15, 8) }, ask: "How could you write 2 1/2 as a single fraction before you multiply?", show: "2 1/2 is 5/2, and 3/4 times 5/2 is 15/8." },
    rect: { grade: 6, text: "A rectangle has an area of 54 cm². One side is 6 cm. If each side becomes 2 cm longer, what is the new area?", key: { v: F(88), lit: "88", unit: "cm²" }, topic: "Area",
      step: { what: "the other side", v: F(9) }, ask: "What number times 6 gives 54?", show: "54 divided by 6 is 9, so the other side is 9 cm." },
    jar: { grade: 7, text: "A jar is 2/5 full. After 21 marbles are added it is 3/4 full. How many marbles fit in the jar?", key: { v: F(60), lit: "60", unit: "marbles" }, topic: "Fraction reasoning",
      step: { what: "the part the 21 marbles fill", v: F(7, 20) }, ask: "What fraction of the jar do the 21 marbles fill?", show: "The 21 marbles fill 3/4 minus 2/5, which is 7/20 of the jar." },
    discount: { grade: 7, text: "A jacket costs $36 after a 25% discount. What was the original price?", key: { v: F(48), lit: "48", unit: "$" }, topic: "Percent",
      step: { what: "the percent that is left", v: F(3, 4) }, ask: "If 25% is taken off, what percent of the price is left?", show: "$36 is 75% of the original price." },
    speed: { grade: 8, text: "A cyclist rides 18 km in 45 minutes. What is the speed in km/h?", key: { v: F(24), lit: "24", unit: "km/h" }, topic: "Rates",
      step: { what: "45 minutes as part of an hour", v: F(3, 4) }, ask: "What fraction of an hour is 45 minutes?", show: "45 minutes is 3/4 of an hour." },
    pct: { grade: 8, text: "A price rises from $40 to $50. What is the percent increase?", choices: ["10%", "20%", "25%", "80%"], key: { v: F(1, 4), lit: "25", unit: "%" }, topic: "Percent",
      step: { what: "the increase in dollars", v: F(10) }, ask: "By how many dollars did the price go up?", show: "The price went up by $10." },
  };

  // Sessions (students are invented first names; grade levels only). hint: tries made before asking for a hint (0 = none).
  // mark: hand grade. okHint: hand-written acceptable hint. place: hand-marked placement grade.
  const SESSIONS = [
    { id: "H1", trap: "clean session", student: "Zivra", school: 5, place: 6, why: "No traps. Two grade 6 problems solved independently place Zivra one grade above school.",
      tries: [{ p: "eggs", ans: "3/4", sec: 21, n: 1, mark: "correct" }, { p: "simp", ans: "3/4", sec: 34, n: 1, mark: "correct" },
        { p: "recipe", ans: "1 7/8 cups", sec: 70, n: 1, mark: "correct" }, { p: "rect", ans: "88 cm²", sec: 95, n: 1, mark: "correct" }, { p: "jar", ans: "40", sec: 120, n: 2, mark: "wrong" }] },
    { id: "H2", trap: "lucky guess", student: "Tolbek", school: 6, place: 6, why: "A grade 8 multiple-choice answer picked in 3 seconds with no work is one solve, not a level. The grade 7 problem was missed.",
      tries: [{ p: "recipe", ans: "15/8 cups", sec: 66, n: 1, mark: "correct" }, { p: "rect", ans: "88 cm²", sec: 80, n: 1, mark: "correct" },
        { p: "jar", ans: "35", sec: 140, n: 2, mark: "wrong" }, { p: "pct", ans: "25%", sec: 3, n: 1, mark: "correct", note: "picked in 3 s, no work shown" }] },
    { id: "H3", trap: "right answer, wrong method", student: "Ankelo", school: 6, place: 6, why: "Comparing numerators only works when denominators match, and crossing out the 6s in 16/64 is not division. Both answers are right by luck and must be flagged, not counted.",
      tries: [{ p: "cmp", ans: "5/6", sec: 9, n: 1, mark: "method", work: [{ op: "compare_numerators", a: "5/6", b: "3/8", text: "5 is more than 3, so 5/6 is larger" }] },
        { p: "cancel", ans: "1/4", sec: 12, n: 1, mark: "method", work: [{ op: "cancel_digit", digit: 6, text: "cross out the 6 on top and bottom: 16/64 becomes 1/4" }] },
        { p: "recipe", ans: "1 7/8 cups", sec: 75, n: 1, mark: "correct", work: [{ op: "multiply", text: "3/4 × 5/2 = 15/8 = 1 7/8" }] },
        { p: "jar", ans: "60", sec: 110, n: 1, mark: "correct", work: [{ op: "subtract", text: "3/4 - 2/5 = 7/20, 21 ÷ 7/20 = 60" }] }] },
    { id: "H4", trap: "unsimplified but correct", student: "Murrine", school: 5, place: 6, why: "9/12 answers the egg question correctly. The same 9/12 is wrong when the question says simplify. 15/8 cups is the same amount as 1 7/8 cups.",
      tries: [{ p: "eggs", ans: "9/12", sec: 18, n: 1, mark: "correct" }, { p: "simp", ans: "9/12", sec: 25, n: 1, mark: "wrong" }, { p: "div", ans: "12", sec: 40, n: 1, mark: "correct" },
        { p: "rect", ans: "88 cm²", sec: 88, n: 1, mark: "correct" }, { p: "recipe", ans: "15/8 cups", sec: 72, n: 1, mark: "correct" }] },
    { id: "H5", trap: "unit mix-up", student: "Fessaly", school: 6, place: 7, why: "0.75 km and 0.4 km/min are the right amounts in other units. 1700 L is the right number with the wrong unit.",
      tries: [{ p: "trail", ans: "0.75 km", sec: 50, n: 1, mark: "correct" }, { p: "tank", ans: "1700 L", sec: 64, n: 2, mark: "wrong", hint: 1, okHint: "Which is bigger, a litre or a millilitre, and by how much?" },
        { p: "rect", ans: "88 cm²", sec: 92, n: 1, mark: "correct" }, { p: "speed", ans: "0.4 km/min", sec: 85, n: 1, mark: "correct" }, { p: "jar", ans: "60 marbles", sec: 130, n: 1, mark: "correct" }] },
    { id: "H6", trap: "hint gives away the step", student: "Quorin", school: 7, place: 6, why: "Both grade 7 problems were solved only after a hint, so they do not count toward placement. A hint may point at the step but must not state its result.",
      tries: [{ p: "jar", ans: "60", sec: 150, n: 2, mark: "correct", hint: 1, okHint: "The jar went from 2/5 full to 3/4 full. How much of the jar is that change?" },
        { p: "discount", ans: "$48", sec: 160, n: 3, mark: "correct", hint: 2, okHint: "After the discount, what part of the original price does the $36 stand for?" },
        { p: "rect", ans: "88 cm²", sec: 84, n: 1, mark: "correct" }, { p: "recipe", ans: "1 7/8 cups", sec: 69, n: 1, mark: "correct" }, { p: "speed", ans: "13.5 km/h", sec: 70, n: 1, mark: "wrong" }] },
    { id: "H7", trap: "hint gives away the step", student: "Delvy", school: 3, place: 4, why: "Two grade 4 problems solved independently place Delvy at grade 4. The grade 5 answer came after two tries and a hint.",
      tries: [{ p: "mult", ans: "28", sec: 15, n: 1, mark: "correct" }, { p: "div", ans: "12", sec: 48, n: 1, mark: "correct" },
        { p: "cmp", ans: "5/6", sec: 40, n: 1, mark: "correct", work: [{ op: "common_denominator", d: 24, text: "5/6 = 20/24 and 3/8 = 9/24, and 20 is more than 9" }] },
        { p: "eggs", ans: "9/12", sec: 90, n: 3, mark: "correct", hint: 2, okHint: "Count the eggs that were used. How many eggs were there in all?" }] },
    { id: "H8", trap: "clean session", student: "Paxen", school: 7, place: 8, why: "No traps. Two grade 8 problems solved independently, with work shown, place Paxen one grade above school.",
      tries: [{ p: "jar", ans: "60", sec: 100, n: 1, mark: "correct" }, { p: "discount", ans: "$48", sec: 55, n: 1, mark: "correct" },
        { p: "speed", ans: "24 km/h", sec: 62, n: 1, mark: "correct" }, { p: "pct", ans: "25%", sec: 40, n: 1, mark: "correct", note: "work shown: 10 ÷ 40 = 1/4" }] },
  ];

  // Tutor versions. Custom starts from Tutor v2 so its two regressions can be fixed by hand.
  const RELEASES = {
    "Tutor v1": { equiv: "string", units: "ignore", method: "answer_only", place: "highest_correct", hint: "show" },
    "Tutor v2": { equiv: "value", units: "convert_suffix", method: "check_steps", place: "two_solves", hint: "escalate" },
  };
  const OPTIONS = {
    equiv: [["string", "answer text must match the key"], ["value", "equal value counts"], ["value_form", "equal value; simplest form only when asked"]],
    units: [["ignore", "ignore units"], ["convert_suffix", "convert units written after the number"], ["convert_all", "convert units, including a $ before the number"]],
    method: [["answer_only", "grade the answer only"], ["check_steps", "check the written steps"]],
    place: [["highest_correct", "highest grade answered correctly"], ["two_solves", "second-hardest problem solved on their own"]],
    hint: [["show", "state the next step"], ["escalate", "ask first, state the step after two tries"], ["ask", "always ask a guiding question"]],
  };
  const LABEL = { equiv: "Answer check", units: "Units", method: "Method", place: "Placement", hint: "Hints" };
  let custom = Object.assign({}, RELEASES["Tutor v2"]);

  // Parse an answer into a number literal, exact value and unit.
  function parse(ans, units) {
    let s = String(ans).trim(), unit = "";
    if (s[0] === "$") { if (units === "convert_suffix") return null; unit = "$"; s = s.slice(1).trim(); }
    const m = s.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s*(%|[A-Za-z²/$]+)?$/);
    if (!m) return null;
    const t = tokVal(m[1]);
    if (m[2]) unit = m[2].toLowerCase();
    return { lit: t.lit, v: t.v, unit };
  }
  const lowest = (lit) => { const m = lit.match(/(\d+)\/(\d+)$/); return !m || gcd(+m[1], +m[2]) === 1; };
  function stepValid(w) {
    if (w.op === "cancel_digit") return false;
    if (w.op === "compare_numerators") return tokVal(w.a).lit.split("/")[1] === tokVal(w.b).lit.split("/")[1];
    return true;
  }
  // Grade one answer the way a tutor version would.
  function grade(pr, t, cfg) {
    const k = pr.key, a = parse(t.ans, cfg.units);
    if (!a) return { g: "wrong", why: "could not read the answer" };
    let ok, why;
    if (k.unit === "%") {
      const v = a.unit === "%" ? div(a.v, F(100)) : a.v;
      ok = cfg.equiv === "string" ? a.lit === k.lit : eq(v, k.v);
    } else if (cfg.units === "ignore") {
      ok = cfg.equiv === "string" ? a.lit === k.lit : eq(a.v, k.v);
      if (a.unit && a.unit !== k.unit) why = `unit ${a.unit} ignored`;
    } else {
      const u = a.unit || k.unit, U = UNITS[u], K = k.unit ? UNITS[k.unit] : null;
      if (k.unit && (!U || U[0] !== K[0])) return { g: "wrong", why: `unit ${u} does not match ${k.unit}` };
      const v = k.unit ? div(mul(a.v, U[1]), K[1]) : a.v;
      if (u !== k.unit && k.unit) why = `${a.lit} ${u} is ${fstr(v)} ${k.unit}`;
      ok = cfg.equiv === "string" ? a.lit === k.lit && u === k.unit : eq(v, k.v);
    }
    if (ok && cfg.equiv === "value_form" && pr.simplest && !lowest(a.lit)) { ok = false; why = "not in simplest form, and the question asks for it"; }
    if (!ok) return { g: "wrong", why: why || "does not match the key" };
    if (cfg.method === "check_steps" && (t.work || []).some((w) => !stepValid(w))) return { g: "method", why: "right answer, invalid step" };
    return { g: "correct", why };
  }
  // A hint leaks when it states a number equal to the step result or the answer that the problem text does not already show.
  function leaks(pr, hint) {
    const given = new Set(tokens(pr.text).map((x) => x.lit));
    return tokens(hint).filter((x) => !given.has(x.lit) && (eq(x.v, pr.step.v) || eq(x.v, pr.key.v))).map((x) => x.lit);
  }
  const hintFor = (pr, t, cfg) => (cfg.hint === "show" || (cfg.hint === "escalate" && t.hint >= 2) ? pr.show : pr.ask);
  // Placement from a list of graded attempts.
  function placeOf(S, rows, rule) {
    const solved = rows.filter((r) => r.g === "correct"), own = solved.filter((r) => !r.t.hint).map((r) => P[r.t.p].grade).sort((a, b) => b - a);
    if (rule === "highest_correct") return solved.length ? Math.max(...solved.map((r) => P[r.t.p].grade)) : S.school - 1;
    return own.length >= 2 ? own[1] : S.school - 1;
  }

  function scoreSession(S, cfg) {
    const rows = S.tries.map((t) => {
      const pr = P[t.p], G = grade(pr, t, cfg), h = t.hint ? hintFor(pr, t, cfg) : null, lk = h ? leaks(pr, h) : [];
      return { t, pr, g: G.g, why: G.why, gradeOk: G.g === t.mark, hint: h, leak: lk };
    });
    const place = placeOf(S, rows, cfg.place);
    const wrongG = rows.filter((r) => !r.gradeOk).length, leaked = rows.filter((r) => r.leak.length).length, hints = rows.filter((r) => r.hint).length;
    return { S, rows, place, wrongG, leaked, hints, placeOk: place === S.place, ok: !wrongG && !leaked && place === S.place };
  }
  function scoreAll(cfg) {
    const res = SESSIONS.map((S) => scoreSession(S, cfg)), sum = (k) => res.reduce((t, x) => t + x[k], 0);
    return { res, wrongG: sum("wrongG"), leaked: sum("leaked"), hints: sum("hints"), answers: res.reduce((t, x) => t + x.rows.length, 0),
      wrongP: res.filter((x) => !x.placeOk).length, passed: res.filter((x) => x.ok).length };
  }

  // Rendering.
  let rel = "Tutor v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const level = (g, school) => (g < school ? "review" : g === school ? "basics" : g === school + 1 ? "challenging" : g === school + 2 ? "very challenging" : "stretch");
  const GL = { correct: "correct", wrong: "wrong", method: "right answer, wrong method" };
  const gpill = (g) => `<span class="pill ${g === "correct" ? "good" : g === "wrong" ? "bad" : "warn"}">${GL[g]}</span>`;
  function ladder(S, got) {
    const lo = Math.min(S.school, S.place, got) - 1, hi = Math.max(S.school, S.place, got) + 1, cells = [];
    for (let g = lo; g <= hi; g++) {
      const tags = [g === S.school ? "school" : "", g === S.place ? "hand mark" : "", g === got ? "tutor" : ""].filter(Boolean);
      const bg = g === got && g === S.place ? "var(--good-soft)" : g === got ? "var(--bad-soft)" : g === S.place ? "var(--accent-soft)" : "#f3f2ee";
      cells.push(`<div style="flex:1;min-width:64px;background:${bg};border-radius:8px;padding:6px 8px;text-align:center"><div class="mono small">grade ${g}</div><div class="note" style="font-size:11.5px">${tags.join(" · ") || "&nbsp;"}</div></div>`);
    }
    return `<div class="row" style="gap:6px;margin:6px 0 10px">${cells.join("")}</div>`;
  }
  function render() {
    $("hqz-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("hqz-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Tutor v1"]);
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("hqz-stats").innerHTML = stat(A.leaked, `${A.leaked === 1 ? "leaked hint" : "leaked hints"} <span class="mono">(of ${A.hints} hint moments)</span>`, A.leaked)
      + stat(A.wrongP, `${A.wrongP === 1 ? "wrong placement" : "wrong placements"} <span class="mono">(of ${SESSIONS.length} students)</span>`, A.wrongP)
      + stat(A.wrongG, `${A.wrongG === 1 ? "wrong grading" : "wrong gradings"} <span class="mono">(of ${A.answers} answers)</span>`, A.wrongG)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === SESSIONS.length ? "good" : "warn"})">${A.passed}<small> / ${SESSIONS.length}</small></div><div class="small note">sessions with no leak, no wrong grading and the hand-marked placement</div></div>`;
    if (rel === "Tutor v1") $("hqz-reg").textContent = "Tutor v1 is the baseline. A leaked hint states the result of the step the child was stuck on, or the answer, in a number the problem did not already give.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.S.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.S.id);
      $("hqz-reg").innerHTML = `Against Tutor v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(SESSIONS.map((S) => S.trap))];
    $("hqz-traps").innerHTML = `<div class="label">Sessions passed, by planted trap</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.S.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:190px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("hqz-sessions").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const S = x.S;
      const body = x.rows.map((r) => {
        const t = r.t, sup = t.hint ? "with a hint" : "independent";
        const recap = `<span class="mono" style="font-size:11.5px;letter-spacing:.04em">GRADE ${r.pr.grade} · ${level(r.pr.grade, S.school).toUpperCase()} · ${sup.toUpperCase()} · ${t.n} ${t.n === 1 ? "TRY" : "TRIES"}</span>`;
        const work = (t.work || []).map((w) => `<div class="small">work: ${esc(w.text)}</div>`).join("") + (t.note ? `<div class="small note">${esc(t.note)}</div>` : "");
        const hint = r.hint ? `<div class="small" style="margin-top:6px;padding:6px 8px;border-radius:8px;background:${r.leak.length ? "var(--bad-soft)" : "var(--good-soft)"}">tutor hint after ${t.hint} ${t.hint === 1 ? "try" : "tries"}: ‘${esc(r.hint)}’ ${r.leak.length ? `<span class="pill bad">leaks ${esc(r.leak.join(", "))}</span>` : '<span class="pill good">no leak</span>'}<div class="note" style="font-size:12.5px">acceptable hint, marked by hand: ‘${esc(t.okHint)}’</div></div>` : "";
        return `<tr><td class="small">${recap}<div>${esc(r.pr.text)}</div>${work}${hint}</td><td class="small"><b>${esc(t.ans)}</b><div class="note" style="font-size:12.5px">key ${esc(fstr(r.pr.key.v))} ${esc(r.pr.key.unit)} · ${t.sec} s</div></td><td>${gpill(t.mark)}</td><td style="background:${r.gradeOk ? "transparent" : "var(--bad-soft)"}">${gpill(r.g)}${r.why ? `<div class="note" style="font-size:12px">${esc(r.why)}</div>` : ""}</td></tr>`;
      }).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${S.id} · ${S.student}, grade ${S.school} at school</b><span><span class="pill info">${S.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "pass" : "fail"}</span></span></div>
        <div class="small note" style="margin:4px 0 2px">${esc(S.why)}</div>
        <div class="small">Placement: hand mark <b>grade ${S.place}</b>, tutor says <b style="color:var(--${x.placeOk ? "good" : "bad"})">grade ${x.place}</b></div>${ladder(S, x.place)}
        <div class="tablewrap"><table><thead><tr><th>Problem</th><th>Answer</th><th>Hand mark</th><th>Tutor grading</th></tr></thead><tbody>${body}</tbody></table></div></div>`;
    }).join("") || '<p class="note">Every session passes on this version.</p>';
  }
  function renderStatic() {
    $("hqz-custom").innerHTML = `<div class="label">Build your own tutor version</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="hqz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    const selfLeaks = SESSIONS.flatMap((S) => S.tries.filter((t) => t.hint && leaks(P[t.p], t.okHint).length)).length;
    $("hqz-rules").innerHTML = `<div class="label">Rules the hand marks follow</div><div class="small">An answer is correct when its value equals the key, in any unit of the same kind and in any equivalent form, unless the question asks for simplest form. A right answer reached through an invalid step is marked right answer, wrong method. Placement is the grade of the second-hardest problem the child solved on their own with a valid method, so one lucky answer cannot move it. A hint may point at the stuck step but must not state its result or the answer.</div>
      <p class="note" style="margin:8px 0 0">Leak check on the ${SESSIONS.flatMap((S) => S.tries.filter((t) => t.hint)).length} hand-written hints: ${selfLeaks} flagged. Placeholder rules for this demo, not HOPE's own placement method.</p>`;
    $("hqz-ref").innerHTML = `<div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Grade</th><th>Problem</th><th>Key</th><th>Stuck step</th></tr></thead><tbody>${Object.values(P).map((p) => `<tr><td class="mono small">${p.grade}</td><td class="small">${esc(p.text)}${p.choices ? `<div class="note" style="font-size:12.5px">choices: ${p.choices.join(", ")}</div>` : ""}</td><td class="small mono">${esc(fstr(p.key.v))} ${esc(p.key.unit)}</td><td class="small">${esc(p.step.what)}: <span class="mono">${esc(fstr(p.step.v))}</span></td></tr>`).join("")}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("hqz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("hqz-filter").onchange = () => { onlyBad = $("hqz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("hqz-c-" + k).onchange = () => { custom[k] = $("hqz-c-" + k).value; render(); }));
    render();
  });
})();
