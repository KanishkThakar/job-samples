/* Quiz grounding test set (demo). A short lecture written for this demo, its key points and formulas, and generated
   study material from two synthetic releases: note bullets, multiple-choice questions, worked numeric questions and
   formula flashcards. A checker grounds every item in the lecture (word coverage for text, recomputation for numbers,
   numeric comparison at random points for formulas) and reports unsupported answers, wrong keys and missed key
   points; hand labels on every item show where the checker agrees. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // ---- the source: a lecture written for this demo (standard intro statistics) ----
  const LECTURE = [
    ["S1", "Slide 2", "The sample mean is the sum of the observations divided by the number of observations, n."],
    ["S2", "Slide 3", "The sample variance divides the sum of squared deviations from the sample mean by n − 1, not n."],
    ["S3", "Slide 3", "Dividing by n − 1 corrects the bias that comes from measuring deviations from the sample mean instead of the population mean."],
    ["S4", "Slide 4", "The sample standard deviation s is the square root of the sample variance."],
    ["S5", "Slide 5", "The standard error of the mean is s divided by the square root of n."],
    ["S6", "Slide 5", "Because of the square root, quadrupling the sample size halves the standard error."],
    ["S7", "Slide 6", "A 95% confidence interval for the mean is approximately the sample mean plus or minus 1.96 standard errors when n is large."],
    ["S8", "Slide 6", "For small samples, the t distribution with n − 1 degrees of freedom replaces 1.96 with a larger multiplier."],
    ["S9", "Slide 7", "A z-score is the observation minus the mean, divided by the standard deviation."],
    ["S10", "Slide 8", "The median is the middle value of the sorted data; with an even number of values it is the average of the two middle values."],
    ["S11", "Slide 9", "The central limit theorem says the sampling distribution of the mean is approximately normal for large n when the population has finite variance."],
  ];
  const KEYPOINTS = [["K1", "Sample mean", ["S1"]], ["K2", "Variance divides by n − 1", ["S2", "S3"]], ["K3", "SD is the root of the variance", ["S4"]], ["K4", "Standard error s/√n", ["S5"]], ["K5", "4× the sample halves the SE", ["S6"]], ["K6", "95% CI uses 1.96 SE", ["S7"]], ["K7", "Small samples use t, n − 1 df", ["S8"]], ["K8", "z-score", ["S9"]], ["K9", "Median with an even count", ["S10"]], ["K10", "Central limit theorem", ["S11"]]];
  const FORMULAS = { mean: ["sum / n", "S1"], variance: ["ss / (n - 1)", "S2"], sd: ["sqrt(v)", "S4"], se: ["s / sqrt(n)", "S5"], ci_half_width: ["1.96 * s / sqrt(n)", "S7"], z: ["(x - mu) / sd", "S9"] };

  // ---- text grounding: every content word of a claim must appear in one lecture sentence ----
  const STOP = new Set("a an the of is are by to for with and or it its that this when what which from as be in on into than then there their our your we you not".split(" "));
  const norm = (s) => s.toLowerCase().replace(/n\s*[−-]\s*1/g, "n-1").replace(/√\s*n/g, "square root of n").replace(/z-score/g, "zscore");
  const stem = (w) => w.replace(/(ing|ed|es|s)$/, "").replace(/(.)\1$/, "$1");
  const tokens = (s, dropNegated) => { const ws = norm(s).match(/[a-z0-9.%-]+/g) || []; const out = []; for (let i = 0; i < ws.length; i++) { const w = ws[i].replace(/\.$/, ""); if (dropNegated && i && ws[i - 1] === "not") continue; if (!STOP.has(w)) out.push(stem(w)); } return out; };
  const SENT = LECTURE.map(([id, , text]) => ({ id, set: new Set(tokens(text, true)) }));
  function ground(claim) { const ts = [...new Set(tokens(claim))]; let best = { id: null, cov: 0, miss: ts }; for (const s of SENT) { const hit = ts.filter((t) => s.set.has(t)); const cov = hit.length / ts.length; if (cov > best.cov) best = { id: s.id, cov, miss: ts.filter((t) => !s.set.has(t)) }; } return best; }
  // ---- formulas: a tiny expression parser (numbers, variables, + - * / ^, parentheses, sqrt) ----
  function parse(src) {
    const tk = src.replace(/\s+/g, "").match(/\d+\.?\d*|[a-z_]+|[-+*/^()]/gi) || []; let i = 0;
    const peek = () => tk[i], next = () => tk[i++];
    const prim = () => { const t = next(); if (t === "(") { const e = expr(); next(); return e; } if (t === "-") { const e = prim(); return (v) => -e(v); } if (/^\d/.test(t)) return () => +t; if (t === "sqrt") { next(); const e = expr(); next(); return (v) => Math.sqrt(e(v)); } return (v) => { if (!(t in v)) throw new Error(`unknown variable ${t}`); return v[t]; }; };
    const pow = () => { const a = prim(); if (peek() === "^") { next(); const b = pow(); return (v) => a(v) ** b(v); } return a; };
    const term = () => { let a = pow(); while (peek() === "*" || peek() === "/") { const op = next(), b = pow(), x = a; a = op === "*" ? (v) => x(v) * b(v) : (v) => x(v) / b(v); } return a; };
    const expr = () => { let a = term(); while (peek() === "+" || peek() === "-") { const op = next(), b = term(), x = a; a = op === "+" ? (v) => x(v) + b(v) : (v) => x(v) - b(v); } return a; };
    const f = expr(); if (i !== tk.length) throw new Error("could not read the whole formula"); return f;
  }
  const VARS = (src) => [...new Set((src.match(/[a-z_]+/gi) || []).filter((w) => w !== "sqrt"))];
  function sameFormula(a, b) { const r = rng(5), fa = parse(a), fb = parse(b), vs = [...new Set(VARS(a).concat(VARS(b)))]; for (let k = 0; k < 6; k++) { const v = Object.fromEntries(vs.map((x) => [x, 2 + Math.floor(r() * 60)])); let x, y; try { x = fa(v); y = fb(v); } catch (e) { return false; } if (Math.abs(x - y) > 1e-9 * Math.max(1, Math.abs(x))) return false; } return true; }

  function check(item) {
    if (item.type === "note") { const g = ground(item.text); return g.cov === 1 ? { verdict: "ok", sent: g.id, why: `matches ${g.id}` } : { verdict: "unsupported", sent: null, why: `no lecture sentence has: ${g.miss.join(", ")}` }; }
    if (item.type === "mcq") {
      const res = item.options.map((o) => ({ o, g: ground(item.q.replace("___", o)) })), keyRes = res.find((x) => x.o === item.key), sup = res.filter((x) => x.g.cov === 1);
      if (keyRes && keyRes.g.cov === 1) return { verdict: "ok", sent: keyRes.g.id, why: `key matches ${keyRes.g.id}` };
      if (sup.length) return { verdict: "wrong_key", sent: sup[0].g.id, why: `${sup[0].g.id} supports “${sup[0].o}”, not the key “${item.key}”` };
      return { verdict: "unsupported", sent: null, why: `no option is in the lecture (key lacks: ${keyRes ? keyRes.g.miss.join(", ") : "?"})` };
    }
    if (item.type === "num") { const f = FORMULAS[item.formula]; if (!f) return { verdict: "unsupported", sent: null, why: `the lecture has no formula “${item.formula}”` }; const v = +parse(f[0])(item.params).toFixed(6); return Math.abs(v - item.key) < 1e-6 ? { verdict: "ok", sent: f[1], why: `${f[0]} = ${v}` } : { verdict: "wrong_key", sent: f[1], why: `${f[0]} with these numbers is ${v}, key says ${item.key}` }; }
    if (item.type === "card") { const f = FORMULAS[item.concept]; if (!f) return { verdict: "unsupported", sent: null, why: `the lecture has no formula for “${item.concept}”` }; return sameFormula(f[0], item.formula) ? { verdict: "ok", sent: f[1], why: `equals ${f[0]} (${f[1]})` } : { verdict: "wrong_key", sent: f[1], why: `${item.formula} differs from the lecture's ${f[0]} at test values` }; }
    return { verdict: "unsupported", sent: null, why: "unknown item type" };
  }

  // ---- two synthetic releases; "label" is the hand label used to check the checker ----
  const N1 = [
    { id: "n1", type: "note", text: "The sample mean is the sum of the observations divided by n.", label: "ok" },
    { id: "n2", type: "note", text: "The standard error of the mean is s divided by the square root of n.", label: "ok" },
    { id: "n3", type: "note", text: "Use the t distribution whenever the population is skewed.", label: "unsupported" },
    { id: "q1", type: "mcq", q: "A 95% confidence interval for the mean is the sample mean plus or minus ___ standard errors.", options: ["1.645", "1.96", "2.58"], key: "1.645", label: "wrong_key" },
    { id: "q2", type: "mcq", q: "The sample variance divides the sum of squared deviations by ___.", options: ["n", "n − 1", "n + 1"], key: "n − 1", label: "ok" },
    { id: "q3", type: "mcq", q: "With an even number of values, the median is ___.", options: ["the lower of the two middle values", "the average of the two middle values"], key: "the lower of the two middle values", label: "wrong_key" },
    { id: "q4", type: "mcq", q: "The central limit theorem applies once the sample size is at least ___.", options: ["10", "30", "100"], key: "30", label: "unsupported" },
    { id: "x1", type: "num", q: "s = 12, n = 36. What is the standard error?", formula: "se", params: { s: 12, n: 36 }, key: 2, label: "ok" },
    { id: "x2", type: "num", q: "Squared deviations sum to 90 over n = 10 values. What is the sample variance?", formula: "variance", params: { ss: 90, n: 10 }, key: 9, label: "wrong_key" },
    { id: "c1", type: "card", front: "Standard error of the mean", concept: "se", formula: "s / n", label: "wrong_key" },
    { id: "c2", type: "card", front: "z-score", concept: "z", formula: "(x - mu) / sd", label: "ok" },
  ];
  const N2 = [
    { id: "n1", type: "note", text: "The sample mean is the sum of the observations divided by n.", label: "ok" },
    { id: "n2", type: "note", text: "The standard error of the mean is s divided by the square root of n.", label: "ok" },
    { id: "n3", type: "note", text: "For small samples, use the t distribution with n − 1 degrees of freedom.", label: "ok" },
    { id: "n4", type: "note", text: "The sampling distribution of the mean is approximately normal for large n.", label: "ok" },
    { id: "q1", type: "mcq", q: "A 95% confidence interval for the mean is the sample mean plus or minus ___ standard errors.", options: ["1.645", "1.96", "2.58"], key: "1.96", label: "ok" },
    { id: "q2", type: "mcq", q: "The sample variance divides the sum of squared deviations by ___.", options: ["n", "n − 1", "n + 1"], key: "n − 1", label: "ok" },
    { id: "q3", type: "mcq", q: "With an even number of values, the median is ___.", options: ["the lower of the two middle values", "the average of the two middle values"], key: "the average of the two middle values", label: "ok" },
    { id: "q5", type: "mcq", q: "Quadrupling the sample size ___ the standard error.", options: ["halves", "quarters", "doubles"], key: "halves", label: "ok" },
    { id: "x1", type: "num", q: "s = 12, n = 36. What is the standard error?", formula: "se", params: { s: 12, n: 36 }, key: 2, label: "ok" },
    { id: "x2", type: "num", q: "Squared deviations sum to 90 over n = 10 values. What is the sample variance?", formula: "variance", params: { ss: 90, n: 10 }, key: 10, label: "ok" },
    { id: "x3", type: "num", q: "s = 10. The sample grows from 25 to 100. What is the new standard error?", formula: "se", params: { s: 10, n: 100 }, key: 0.5, label: "wrong_key" },
    { id: "c1", type: "card", front: "Standard error of the mean", concept: "se", formula: "s / sqrt(n)", label: "ok" },
    { id: "c2", type: "card", front: "z-score", concept: "z", formula: "(x - mu) / sd", label: "ok" },
    { id: "c3", type: "card", front: "Standard error of a proportion", concept: "se_proportion", formula: "sqrt(p * (1 - p) / n)", label: "unsupported" },
  ];
  const RELEASES = { "Release v1 (synthetic)": N1, "Release v2 (synthetic)": N2 };

  function evaluate(items) {
    const rows = items.map((it) => ({ it, c: check(it) })), covered = new Set(rows.filter((r) => r.c.verdict === "ok").map((r) => r.c.sent));
    const kp = KEYPOINTS.map(([id, name, ss]) => ({ id, name, hit: ss.some((s) => covered.has(s)) }));
    const labelled = rows.filter((r) => r.it.label);
    return { rows, kp, unsupported: rows.filter((r) => r.c.verdict === "unsupported").length, wrong: rows.filter((r) => r.c.verdict === "wrong_key").length, missedKP: kp.filter((k) => !k.hit).length, agree: labelled.filter((r) => r.c.verdict === r.it.label).length, labelled: labelled.length };
  }
  const pill = (v) => `<span class="pill ${v === "ok" ? "good" : v === "wrong_key" ? "bad" : "warn"}">${v === "ok" ? "grounded" : v === "wrong_key" ? "wrong key" : "unsupported"}</span>`;
  const show = (it) => it.type === "note" ? `Note: ${esc(it.text)}` : it.type === "mcq" ? `${esc(it.q)}<br><span class="note">${it.options.map((o) => (o === it.key ? `<b>${esc(o)}</b>` : esc(o))).join(" · ")}</span>` : it.type === "num" ? `${esc(it.q)} <b>Key: ${esc(it.key)}</b>` : `Card: ${esc(it.front)} = <span class="mono">${esc(it.formula)}</span>`;
  function run() {
    let items; const msg = document.getElementById("yl-msg");
    try { items = JSON.parse(document.getElementById("yl-ta").value); if (!Array.isArray(items)) throw new Error("expected a JSON array of items"); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
    const s = evaluate(items);
    document.getElementById("yl-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Unsupported answers</div><div class="stat" style="color:${s.unsupported ? "var(--warn)" : "var(--good)"}">${s.unsupported}<small> of ${items.length} items</small></div><div class="note">Not in the lecture at all.</div></div>
      <div class="card"><div class="label">Wrong keys</div><div class="stat" style="color:${s.wrong ? "var(--bad)" : "var(--good)"}">${s.wrong}</div><div class="note">The lecture says something else.</div></div>
      <div class="card"><div class="label">Key points missed</div><div class="stat">${s.missedKP}<small> of ${KEYPOINTS.length}</small></div><div class="note">Checker matches hand labels on ${s.agree}/${s.labelled} items.</div></div></div>
      <div class="card" style="margin-top:14px"><div class="label">Key point coverage (by grounded items)</div>${s.kp.map((k) => `<span class="pill ${k.hit ? "good" : "bad"}" style="margin:3px">${k.id} ${esc(k.name)}</span>`).join("")}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Item</th><th>Checker</th><th>Why</th><th>Hand label</th></tr>${s.rows.map((r) => `<tr><td class="small"><span class="mono note">${esc(r.it.id)}</span> ${show(r.it)}</td><td>${pill(r.c.verdict)}</td><td class="small">${esc(r.c.why)}</td><td>${r.it.label ? (r.it.label === r.c.verdict ? '<span class="pill good">agrees</span>' : `<span class="pill warn">label: ${esc(r.it.label)}</span>`) : '<span class="note">none</span>'}</td></tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("yl-src").innerHTML = `<div class="small" style="margin-bottom:6px"><b>Lecture 4: Sampling and the standard error</b> (written for this demo)</div>${LECTURE.map(([id, slide, t]) => `<div class="small" style="margin:3px 0"><span class="mono note">${id} · ${slide}</span> ${esc(t)}</div>`).join("")}<div class="small" style="margin-top:8px"><b>Formulas</b> ${Object.entries(FORMULAS).map(([k, [f, s]]) => `<span class="mono">${k} = ${esc(f)}</span> <span class="note">(${s})</span>`).join(" · ")}</div>`;
    const sel = document.getElementById("yl-rel"), names = Object.keys(RELEASES);
    sel.innerHTML = names.map((n, i) => `<option value="${i}">${esc(n)}</option>`).join("") + '<option value="own">Paste my own</option>';
    const load = () => { const v = sel.value || "0"; document.getElementById("yl-ta").value = JSON.stringify(v === "own" ? [{ id: "n1", type: "note", text: "Type a note bullet here." }, { id: "c1", type: "card", front: "Sample mean", concept: "mean", formula: "sum / n" }] : RELEASES[names[+v]], null, 1); run(); };
    sel.onchange = load; document.getElementById("yl-check").onclick = run; load();
  });
})();
