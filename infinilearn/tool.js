/* Math item bank checker (demo). A generated test set of multiple-choice items tagged by grade and skill, with worked
   answers, and a checker that reads each item's stem as a student sees it, works out the answer with exact fractions,
   and flags wrong keys, missing or doubled correct answers, duplicate choices, word problems that go negative and
   items placed below the grade their maths needs. The grade map is a simplified synthetic one, not a published
   standard. Items are generated from a fixed seed. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // ---- exact fractions ----
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
  const Q = (n, d = 1) => { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); return { n: n / g, d: d / g }; };
  const add = (a, b) => Q(a.n * b.d + b.n * a.d, a.d * b.d), sub = (a, b) => Q(a.n * b.d - b.n * a.d, a.d * b.d);
  const mul = (a, b) => Q(a.n * b.n, a.d * b.d), div = (a, b) => Q(a.n * b.d, a.d * b.n);
  const eq = (a, b) => a.n === b.n && a.d === b.d;
  const MINUS = "−";
  const fmtQ = (q) => (q.n < 0 ? MINUS : "") + (q.d === 1 ? Math.abs(q.n) : `${Math.abs(q.n)}/${q.d}`);
  const fmtDec = (q, places) => (q.n < 0 ? MINUS : "") + (Math.abs(q.n) / q.d).toFixed(places);
  // ---- parsing what the student sees ----
  function tokens(s) {
    const out = [], re = /\s*(\d+\/\d+|\d+\.\d+|\d+|[+−\-×*÷()])/y; let m; s = s.trim();
    while (re.lastIndex < s.length) { m = re.exec(s); if (!m) throw new Error(`cannot read "${s.slice(re.lastIndex)}"`); out.push(m[1]); }
    return out;
  }
  // Recursive descent; returns { v, kind: int|frac|dec, grade } where grade is the lowest grade the expression needs.
  function evalExpr(s) {
    const t = tokens(s); let i = 0; let neg = false;
    const atom = () => {
      const k = t[i++];
      if (k === "(") { const r = sum(); if (t[i++] !== ")") throw new Error("missing )"); return r; }
      if (k === MINUS || k === "-") { const r = atom(); neg = true; return { ...r, v: Q(-r.v.n, r.v.d) }; }
      if (/^\d+\/\d+$/.test(k)) { const [a, b] = k.split("/").map(Number); return { v: Q(a, b), kind: "frac", grade: 0, den: b }; }
      if (/^\d+\.\d+$/.test(k)) { const p = k.split(".")[1].length; return { v: Q(Math.round(+k * 10 ** p), 10 ** p), kind: "dec", grade: 0 }; }
      if (/^\d+$/.test(k)) return { v: Q(+k), kind: "int", grade: 0 };
      throw new Error(`unexpected "${k}"`);
    };
    const kindOf = (a, b) => (a.kind === "frac" || b.kind === "frac" ? "frac" : a.kind === "dec" || b.kind === "dec" ? "dec" : "int");
    const bin = (a, op, b) => {
      let v, g;
      if (op === "+" || op === "-" || op === MINUS) {
        v = op === "+" ? add(a.v, b.v) : sub(a.v, b.v);
        if (a.kind === "frac" && b.kind === "frac") g = a.den && b.den && a.den === b.den ? 4 : 5;
        else if (kindOf(a, b) !== "int") g = 5;
        else { const m = Math.max(Math.abs(a.v.n), Math.abs(b.v.n), Math.abs(v.n)); g = m <= 20 ? 1 : m <= 100 ? 2 : 3; }
      } else if (op === "×" || op === "*") {
        v = mul(a.v, b.v); const k = [a.kind, b.kind];
        g = k.includes("dec") ? 5 : k[0] === "frac" && k[1] === "frac" ? 5 : k.includes("frac") ? 4 : Math.max(Math.abs(a.v.n), Math.abs(b.v.n)) < 10 ? 3 : 4;
      } else { v = div(a.v, b.v); g = a.kind === "frac" || b.kind === "frac" ? 6 : v.d === 1 ? 3 : 5; }
      return { v, kind: v.d === 1 && kindOf(a, b) === "int" ? "int" : kindOf(a, b), grade: Math.max(a.grade, b.grade, g), den: v.d };
    };
    const prod = () => { let a = atom(); while (["×", "*", "÷"].includes(t[i])) { const op = t[i++]; a = bin(a, op, atom()); } return a; };
    const sum = () => { let a = prod(); while (["+", "-", MINUS].includes(t[i])) { const op = t[i++]; a = bin(a, op, prod()); } return a; };
    const r = sum(); if (i < t.length) throw new Error(`left over "${t.slice(i).join(" ")}"`);
    if (neg || r.v.n < 0) r.grade = Math.max(r.grade, 7);
    return r;
  }
  function readChoice(c) {
    const s = String(c).trim().replace(/−/g, "-"); let m;
    if ((m = s.match(/^(\d+)\s*R\s*(\d+)$/i))) return { q: +m[1], r: +m[2] };
    if ((m = s.match(/^(-?)(\d+)\s+(\d+)\/(\d+)$/))) { const v = add(Q(+m[2]), Q(+m[3], +m[4])); return m[1] ? Q(-v.n, v.d) : v; }
    if ((m = s.match(/^(-?\d+)\/(\d+)$/))) return Q(+m[1], +m[2]);
    if ((m = s.match(/^(-?)(\d+)\.(\d+)$/))) { const p = m[3].length; return Q((m[1] ? -1 : 1) * Math.round(+(m[2] + "." + m[3]) * 10 ** p), 10 ** p); }
    if ((m = s.match(/^-?\d+$/))) return Q(+s);
    return null;
  }
  const same = (a, b) => a && b && ("q" in a ? "q" in b && a.q === b.q && a.r === b.r : "n" in b && eq(Q(a.n, a.d), Q(b.n, b.d)));
  // Stem templates the checker understands. Each returns { answer, grade, count? }.
  const READERS = [
    { re: /^What is (\d+) ÷ (\d+), with a remainder\?$/, f: (m) => ({ answer: { q: Math.floor(m[1] / m[2]), r: m[1] % m[2] }, grade: 4 }) },
    { re: /^\w+ shares (\d+) \w+ equally among (\d+) friends\. How many does each friend get, and how many are left over\?$/, f: (m) => ({ answer: { q: Math.floor(m[1] / m[2]), r: m[1] % m[2] }, grade: 4 }) },
    { re: /^\w+ has (\d+) \w+ and gives away (\d+)\. How many are left\?$/, f: (m) => { const v = m[1] - m[2]; return { answer: Q(v), grade: v < 0 ? 0 : Math.max(m[1], m[2]) <= 20 ? 1 : 2, count: true }; } },
    { re: /^Which fraction is equal to (\d+\/\d+)\?$/, f: (m) => ({ answer: evalExpr(m[1]).v, grade: 4, equiv: m[1] }) },
    { re: /^What is (.+)\?$/, f: (m) => { const r = evalExpr(m[1]); return { answer: r.v, grade: r.grade }; } },
  ];
  function check(item) {
    const issues = []; let rd = null;
    for (const R of READERS) { const m = String(item.stem).match(R.re); if (m) { try { rd = R.f(m); } catch (e) { issues.push({ type: "cannot read", msg: e.message }); return { issues }; } break; } }
    if (!rd) return { issues: [{ type: "cannot read", msg: "stem does not match any template the checker knows" }] };
    const vals = (item.choices || []).map(readChoice);
    vals.forEach((v, i) => { if (!v) issues.push({ type: "cannot read", msg: `choice "${item.choices[i]}"` }); });
    const right = vals.map((v, i) => (same(v, rd.answer) && (!rd.equiv || item.choices[i] !== rd.equiv) ? i : -1)).filter((i) => i >= 0);
    const show = (a) => ("q" in a ? `${a.q} R${a.r}` : fmtQ(a));
    if (rd.count && rd.answer.n < 0) issues.push({ type: "count goes negative", msg: `the answer would be ${show(rd.answer)} things` });
    if (!right.length) issues.push({ type: "no correct choice", msg: `the answer is ${show(rd.answer)}, which is not among the choices` });
    else if (right.length > 1) issues.push({ type: "two correct choices", msg: `${right.map((i) => `"${item.choices[i]}"`).join(" and ")} are both right` });
    if (right.length && !right.includes(item.key)) issues.push({ type: "wrong key", msg: `key is "${item.choices[item.key]}", the answer is "${item.choices[right[0]]}"` });
    for (let i = 0; i < vals.length; i++) for (let j = i + 1; j < vals.length; j++) if (same(vals[i], vals[j]) && !(right.includes(i) && right.includes(j))) issues.push({ type: "duplicate choices", msg: `"${item.choices[i]}" and "${item.choices[j]}" are the same value` });
    if (rd.grade > item.grade) issues.push({ type: "above its grade", msg: `tagged grade ${item.grade}, but the maths needs grade ${rd.grade}` });
    return { issues, grade: rd.grade, answer: show(rd.answer) };
  }
  // ---- the generated test set (every item correct by construction) ----
  const NAMES = ["Mia", "Ravi", "Zoe", "Arjun", "Lena", "Omar"], THINGS = ["stickers", "marbles", "cards", "shells"];
  function build() {
    const r = rng(20261213), ri = (a, b) => a + Math.floor(r() * (b - a + 1)), pick = (xs) => xs[Math.floor(r() * xs.length)];
    const fr = (n, d) => fmtQ(Q(n, d));
    const SK = [
      ["Add within 20", 1, () => { const a = ri(3, 11), b = ri(2, 20 - a); return { stem: `What is ${a} + ${b}?`, ans: Q(a + b), wrong: [Q(a + b + 1), Q(a + b - 1), Q(Math.abs(a - b))], work: `${a} + ${b} = ${a + b}` }; }],
      ["Subtract within 100", 2, () => { const a = ri(42, 95), b = ri(13, a - 12); return { stem: `What is ${a} ${MINUS} ${b}?`, ans: Q(a - b), wrong: [Q(a - b + 10), Q(a - b - 1), Q(Math.abs(Math.floor(a / 10) - Math.floor(b / 10)) * 10 + Math.abs((a % 10) - (b % 10)))], work: `${a} ${MINUS} ${b} = ${a - b}` }; }],
      ["Word problem: take away", 2, () => { const a = ri(25, 60), b = ri(8, a - 9); return { stem: `${pick(NAMES)} has ${a} ${pick(THINGS)} and gives away ${b}. How many are left?`, ans: Q(a - b), wrong: [Q(a + b), Q(a - b + 1), Q(a - b - 10)], work: `${a} ${MINUS} ${b} = ${a - b}` }; }],
      ["Add within 1000", 3, () => { const a = ri(140, 480), b = ri(150, 470); return { stem: `What is ${a} + ${b}?`, ans: Q(a + b), wrong: [Q(a + b - 100), Q(a + b + 10), Q(a + b - 1)], work: `${a} + ${b} = ${a + b}` }; }],
      ["Multiplication facts", 3, () => { const a = ri(3, 9), b = ri(4, 9); return { stem: `What is ${a} × ${b}?`, ans: Q(a * b), wrong: [Q(a * b + a), Q(a + b), Q(a * b - b)], work: `${a} × ${b} = ${a * b}` }; }],
      ["Multi-digit multiplication", 4, () => { const a = ri(12, 48), b = ri(11, 29); return { stem: `What is ${a} × ${b}?`, ans: Q(a * b), wrong: [Q(a * (b % 10) + Math.floor(a * Math.floor(b / 10))), Q(a * b + 10), Q(a * b - a)], work: `${a} × ${b} = ${a} × ${Math.floor(b / 10) * 10} + ${a} × ${b % 10} = ${a * Math.floor(b / 10) * 10} + ${a * (b % 10)} = ${a * b}` }; }],
      ["Division with remainder", 4, () => { const b = ri(3, 9), q = ri(3, 9), rem = ri(1, b - 1), a = b * q + rem; return { stem: `What is ${a} ÷ ${b}, with a remainder?`, ans: { q, r: rem }, wrong: [{ q, r: rem + 1 }, { q: q + 1, r: rem }, { q: q - 1, r: rem + b }], work: `${b} × ${q} = ${b * q}, ${a} ${MINUS} ${b * q} = ${rem}, so ${q} R${rem}` }; }],
      ["Word problem: share with remainder", 4, () => { const b = ri(3, 6), q = ri(4, 8), rem = ri(1, b - 1), a = b * q + rem; return { stem: `${pick(NAMES)} shares ${a} ${pick(THINGS)} equally among ${b} friends. How many does each friend get, and how many are left over?`, ans: { q, r: rem }, wrong: [{ q: q + 1, r: 0 }, { q, r: rem + 1 }, { q: q - 1, r: rem }], work: `${b} × ${q} = ${b * q}, ${a} ${MINUS} ${b * q} = ${rem}, so ${q} each and ${rem} left over` }; }],
      ["Equivalent fractions", 4, () => { const d = pick([3, 4, 5, 6]), n = ri(1, d - 1), k = ri(2, 3), base = Q(n, d), shown = `${base.n * k}/${base.d * k}`; return { stem: `Which fraction is equal to ${shown}?`, ans: base, wrong: [{ n: base.n + 1, d: base.d + 1 }, { n: base.n * k, d: base.d * (k + 1) }, { n: base.n, d: base.d * k }], work: `${shown} = (${base.n * k} ÷ ${k})/(${base.d * k} ÷ ${k}) = ${fmtQ(base)}`, raw: true }; }],
      ["Add fractions, same denominator", 4, () => { const d = pick([5, 7, 8, 9]), a = ri(1, d - 3), b = ri(1, d - a - 1); return { stem: `What is ${a}/${d} + ${b}/${d}?`, ans: Q(a + b, d), wrong: [Q(a + b, 2 * d), Q(a + b + 1, d), Q(a * b, d)], work: `${a}/${d} + ${b}/${d} = ${a + b}/${d}${gcd(a + b, d) > 1 ? " = " + fr(a + b, d) : ""}`, raw: true }; }],
      ["Fraction times whole number", 4, () => { const d = pick([3, 4, 5]), n = ri(1, d - 1), w = d * ri(2, 4); return { stem: `What is ${n}/${d} × ${w}?`, ans: Q(n * w, d), wrong: [Q(n * w), Q(n, d * w), Q(w / d)], work: `${n}/${d} × ${w} = ${n * w}/${d} = ${fr(n * w, d)}` }; }],
      ["Add fractions, different denominators", 5, () => { const [d1, d2] = pick([[4, 6], [3, 4], [2, 5], [6, 8], [3, 5]]), a = ri(1, d1 - 1), b = ri(1, d2 - 1), L = (d1 * d2) / gcd(d1, d2); return { stem: `What is ${a}/${d1} + ${b}/${d2}?`, ans: add(Q(a, d1), Q(b, d2)), wrong: [Q(a + b, d1 + d2), Q(a + b, L), Q(a * b, d1 * d2)], work: `${a}/${d1} + ${b}/${d2} = ${(a * L) / d1}/${L} + ${(b * L) / d2}/${L} = ${fmtQ(add(Q(a, d1), Q(b, d2)))}` }; }],
      ["Add decimals", 5, () => { const a = ri(105, 480); let b = ri(11, 95); if (b % 10 === 0) b += 1; const A = Q(a, 100), B = Q(b, 10); return { stem: `What is ${(a / 100).toFixed(2)} + ${(b / 10).toFixed(1)}?`, ans: add(A, B), wrong: [add(A, Q(b, 100)), add(A, add(B, Q(1, 10))), add(A, sub(B, Q(1, 1)))], work: `${(a / 100).toFixed(2)} + ${(b / 10).toFixed(2)} = ${fmtDec(add(A, B), 2)}`, dec: 2 }; }],
      ["Multiply fractions", 5, () => { const a = ri(1, 4), b = ri(a + 1, 7), c = ri(1, 4), d = ri(c + 1, 9); return { stem: `What is ${a}/${b} × ${c}/${d}?`, ans: mul(Q(a, b), Q(c, d)), wrong: [Q(a + c, b + d), Q(a * d, b * c), Q(a * c, b + d)], work: `${a}/${b} × ${c}/${d} = ${a * c}/${b * d}${gcd(a * c, b * d) > 1 ? " = " + fr(a * c, b * d) : ""}` }; }],
      ["Divide fractions", 6, () => { const a = ri(1, 4), b = ri(a + 1, 6), c = ri(1, 3), d = ri(c + 1, 5); return { stem: `What is ${a}/${b} ÷ ${c}/${d}?`, ans: div(Q(a, b), Q(c, d)), wrong: [mul(Q(a, b), Q(c, d)), Q(b * c, a * d), Q(b * d, a * c)], work: `${a}/${b} ÷ ${c}/${d} = ${a}/${b} × ${d}/${c} = ${fmtQ(div(Q(a, b), Q(c, d)))}` }; }],
      ["Add and subtract integers", 7, () => { const a = ri(3, 15), b = ri(4, 18); return { stem: `What is ${MINUS}${a} + ${b}?`, ans: Q(b - a), wrong: [Q(a - b), Q(-(a + b)), Q(a + b)], work: `${MINUS}${a} + ${b} = ${b} ${MINUS} ${a} = ${fmtQ(Q(b - a))}` }; }],
      ["Add negative fractions", 7, () => { const d = pick([4, 6, 8]), a = ri(1, d - 1), b = ri(1, d - 1), x = Q(a, d), y = Q(ri(1, 5), pick([2, 3])); return { stem: `What is ${MINUS}${fmtQ(x)} + ${fmtQ(y)}?`, ans: add(Q(-x.n, x.d), y), wrong: [add(x, y), Q(-(x.n + y.n), x.d + y.d), sub(Q(-x.n, x.d), y)], work: `${MINUS}${fmtQ(x)} + ${fmtQ(y)} = ${fmtQ(add(Q(-x.n, x.d), y))}` }; }],
    ];
    const items = []; let id = 9001;
    for (const [skill, grade, make] of SK) for (let k = 0; k < 2; k++) {
      let it, tries = 0;
      do { it = make(); tries++; } while (tries < 50 && (it.wrong.some((w) => same(w, it.ans)) || it.wrong.some((w, i) => it.wrong.some((x, j) => j < i && same(w, x)))));
      const show = (v) => ("q" in v ? `${v.q} R${v.r}` : it.dec ? fmtDec(v, it.dec) : v === it.ans || !it.raw ? fmtQ(v) : `${v.n}/${v.d}`);
      const opts = [it.ans, ...it.wrong].map(show), key0 = Math.floor(r() * 4);
      [opts[0], opts[key0]] = [opts[key0], opts[0]];
      items.push({ id: "M" + id++, grade, skill, stem: it.stem, choices: opts, key: key0, worked: it.work });
    }
    return items;
  }
  const GOLD = build();
  const byId = (bank, id) => bank.find((x) => x.id === id);
  const firstOf = (skill, n = 0) => GOLD.filter((x) => x.skill === skill)[n].id;
  // ---- two synthetic bank releases with planted problems ----
  function mutate(plan) {
    const bank = JSON.parse(JSON.stringify(GOLD)), planted = [];
    for (const [id, type, f] of plan) { f(byId(bank, id)); planted.push({ id, type }); }
    return { bank, planted };
  }
  const wrongKey = (it) => { it.key = (it.key + 1) % it.choices.length; };
  const P = {
    divKey: [firstOf("Division with remainder"), "wrong key", wrongKey],
    intKey: [firstOf("Add and subtract integers", 1), "wrong key", wrongKey],
    equiv: [firstOf("Equivalent fractions"), "two correct choices", (it) => { const right = readChoice(it.choices[it.key]); const j = (it.key + 2) % 4; it.choices[j] = `${right.n * 4}/${right.d * 4}`; }],
    dup: [firstOf("Add decimals", 1), "duplicate choices", (it) => { const w = [0, 1, 2, 3].filter((i) => i !== it.key); it.choices[w[1]] = it.choices[w[0]]; }],
    negG3: [firstOf("Add negative fractions"), "above its grade", (it) => { it.grade = 3; }],
    unlikeG3: [firstOf("Add fractions, different denominators", 1), "above its grade", (it) => { it.grade = 3; }],
    swap: [firstOf("Word problem: take away"), "count goes negative", (it) => { it.stem = it.stem.replace(/has (\d+) (\w+) and gives away (\d+)/, (_, a, t, b) => `has ${b} ${t} and gives away ${a}`); }],
  };
  const nonTerm = GOLD.find((x) => /fractions/.test(x.skill) && x.skill !== "Equivalent fractions" && (() => { const v = readChoice(x.choices[x.key]); let d = v.d; while (d % 2 === 0) d /= 2; while (d % 5 === 0) d /= 5; return v.d > 1 && d > 1; })());
  const V1 = mutate([P.divKey, P.intKey, P.equiv, P.dup, P.negG3, P.unlikeG3, P.swap, [P.swap[0], "no correct choice", () => {}]]);
  const V2 = mutate([P.dup, P.unlikeG3, [nonTerm.id, "no correct choice", (it) => { it.choices = it.choices.map((c) => { const v = readChoice(c); return fmtDec(v, 2); }); }]]);
  const BANKS = { "Test set (gold)": { bank: GOLD, planted: [] }, "Problem bank v1 (synthetic)": V1, "Problem bank v2 (synthetic)": V2 };
  const NAMES_B = Object.keys(BANKS);
  let cur = NAMES_B[2];
  function render() {
    document.getElementById("il-tabs").innerHTML = NAMES_B.map((n) => `<button data-r="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + `<button data-r="__own" class="${cur === "__own" ? "on" : ""}">Paste my own</button>`;
    let bank; const msg = document.getElementById("il-msg");
    try { bank = JSON.parse(document.getElementById("il-ta").value); if (!Array.isArray(bank)) throw new Error("expected a list of items"); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
    const res = bank.map((it) => ({ it, ...check(it) })), flagged = res.filter((r) => r.issues.length);
    const types = {}; res.forEach((r) => r.issues.forEach((x) => (types[x.type] = (types[x.type] || 0) + 1)));
    const planted = cur !== "__own" && BANKS[cur] ? BANKS[cur].planted : null;
    const caught = planted ? planted.filter((p) => res.some((r) => r.it.id === p.id && r.issues.some((x) => x.type === p.type))).length : 0;
    const extra = planted ? res.filter((r) => r.issues.length && !planted.some((p) => p.id === r.it.id)).length : 0;
    const grades = [1, 2, 3, 4, 5, 6, 7], skills = [...new Set(bank.map((x) => x.skill))];
    const grid = `<div class="tablewrap"><table><tr><th>Skill</th>${grades.map((g) => `<th>G${g}</th>`).join("")}</tr>${skills.map((s) => `<tr><td class="small">${esc(s)}</td>${grades.map((g) => `<td>${res.filter((r) => r.it.skill === s && r.it.grade === g).map((r) => `<span class="pill ${r.issues.length ? "bad" : "good"}" title="${esc(r.it.id)}">${esc(String(r.it.id).slice(-2))}</span>`).join(" ")}</td>`).join("")}</tr>`).join("")}</table></div>`;
    document.getElementById("il-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Items flagged</div><div class="stat">${flagged.length}<small>/${bank.length}</small></div><div class="note">${Object.entries(types).map(([t, n]) => `${esc(t)} ${n}`).join(" · ") || "nothing to fix"}</div></div>
      <div class="card"><div class="label">Planted problems caught</div><div class="stat">${planted ? (planted.length ? `${caught}/${planted.length}` : "none planted") : "n/a"}</div><div class="note">${planted ? "From the list of problems planted in this synthetic bank." : "Your own bank has no planted list."}</div></div>
      <div class="card"><div class="label">Flags on clean items</div><div class="stat" style="color:${extra ? "var(--bad)" : "var(--good)"}">${planted ? extra : "n/a"}</div><div class="note">Items flagged although nothing was planted in them.</div></div></div>
      <div class="card" style="margin-top:14px"><div class="label">Where each item sits: skill by tagged grade (red = flagged)</div>${grid}</div>
      <div style="margin-top:14px">${flagged.map((r) => `<div class="case fail"><div class="meta">${esc(r.it.id)} · grade ${esc(r.it.grade)} · ${esc(r.it.skill)}</div><div>${esc(r.it.stem)}</div><div class="small">${(r.it.choices || []).map((c, i) => `<span class="pill ${i === r.it.key ? "info" : ""}">${esc(c)}</span>`).join(" ")} <span class="note">(blue = key)</span></div>${r.issues.map((x) => `<div class="small"><span class="pill bad">${esc(x.type)}</span> ${esc(x.msg)}</div>`).join("")}</div>`).join("")}</div>`;
  }
  function pick(n) { cur = n; document.getElementById("il-ta").value = JSON.stringify(n === "__own" ? [{ id: "X1", grade: 3, skill: "Multiplication facts", stem: "What is 7 × 8?", choices: ["54", "56", "15", "64"], key: 1 }] : BANKS[n].bank, null, 1); render(); }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("il-tabs").onclick = (e) => { const b = e.target.closest("button[data-r]"); if (b) pick(b.dataset.r); };
    document.getElementById("il-go").onclick = render;
    document.getElementById("il-items").innerHTML = GOLD.map((x) => `<div class="case"><div class="meta">${x.id} · grade ${x.grade} · ${esc(x.skill)}</div>${esc(x.stem)} <span class="small">${x.choices.map((c, i) => `<span class="pill ${i === x.key ? "good" : ""}">${esc(c)}</span>`).join(" ")}</span><div class="note small">Worked: ${esc(x.worked)}</div></div>`).join("");
    pick(cur);
  });
})();
