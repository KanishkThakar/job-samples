/* Test recommendation test set (demo). Twelve synthetic questionnaire answers, an illustrative reviewer rule set that
   derives the expected tests, skips and total cost, and a checker that reports missing tests, extra tests and price
   mismatches for any release. Not medical advice: the rules and prices are invented to test software, and no lab
   values appear anywhere. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Invented price list (USD) and how long a previous result counts as recent, in months. Lp(a) counts once in a lifetime.
  const TESTS = {
    "CBC": [9, 12], "CMP": [12, 12], "Lipid panel": [14, 12], "ApoB": [28, 12], "HbA1c": [13, 6], "hs-CRP": [16, 12], "Lp(a)": [32, 9999],
    "Ferritin": [15, 6], "TSH": [18, 12], "Free T4": [17, 12], "Vitamin B12": [19, 12], "Vitamin D": [34, 12],
  };
  const BUNDLES = [{ name: "Core panel", tests: ["CBC", "CMP", "Lipid panel"], price: 29 }, { name: "Thyroid pair", tests: ["TSH", "Free T4"], price: 30 }];
  const DRAW_FEE = 15;
  const GOALS = {
    general: { label: "General check-up", add: [] },
    fatigue: { label: "Tired all the time", add: ["Ferritin", "TSH", "Vitamin B12", "Vitamin D"] },
    heart: { label: "Heart health", add: ["ApoB", "HbA1c", "hs-CRP"] },
    plant: { label: "Plant-based diet", add: ["Vitamin B12", "Ferritin", "Vitamin D"] },
    thyroid: { label: "Thyroid issues in the family", add: ["TSH", "Free T4"] },
    endurance: { label: "Training for endurance events", add: ["Ferritin", "Vitamin D"] },
  };
  const BASE = ["CBC", "CMP", "Lipid panel"];

  // The illustrative reviewer rules. Returns expected tests, skipped tests with reasons, and the priced total.
  function expected(a) {
    const want = new Map(); BASE.forEach((t) => want.set(t, "baseline for everyone"));
    a.goals.forEach((g) => GOALS[g].add.forEach((t) => { if (!want.has(t)) want.set(t, GOALS[g].label); }));
    if (a.goals.includes("heart") && a.age >= 40) want.set("Lp(a)", "heart health, age 40 or over");
    const tests = [], skipped = [];
    for (const [t, why] of want) { const m = a.recent[t]; if (m !== undefined && m < TESTS[t][1]) skipped.push([t, TESTS[t][1] > 999 ? "already measured once" : `done ${m} months ago; recent means under ${TESTS[t][1]} months`]); else tests.push([t, why]); }
    return { tests: tests.map(([t]) => t), why: tests, skipped, ...price(tests.map(([t]) => t)) };
  }
  function price(list) {
    const left = new Set(list), lines = [];
    for (const b of BUNDLES) if (b.tests.every((t) => left.has(t))) { b.tests.forEach((t) => left.delete(t)); lines.push([b.name + " (" + b.tests.join(", ") + ")", b.price]); }
    for (const t of list) if (left.has(t)) lines.push([t, TESTS[t][0]]);
    if (list.length) lines.push(["Blood draw", DRAW_FEE]);
    return { lines, total: lines.reduce((s, [, p]) => s + p, 0) };
  }
  const A = (id, age, sex, goals, recent, note) => ({ id, age, sex, goals, recent, note });
  const CASES = [
    A("M01", 30, "F", ["general"], {}, "Plain baseline; the core panel bundle applies."),
    A("M02", 34, "F", ["fatigue"], { CBC: 2 }, "CBC is recent, so the core panel bundle no longer applies."),
    A("M03", 52, "M", ["heart"], { "Lipid panel": 4 }, "Lipid panel is recent; Lp(a) is due at this age."),
    A("M04", 27, "F", ["plant"], { "Vitamin B12": 8 }, "B12 inside its 12-month window is skipped."),
    A("M05", 41, "F", ["thyroid"], { TSH: 14 }, "TSH 14 months ago is outside its window, so the thyroid pair applies."),
    A("M06", 38, "M", ["endurance"], { Ferritin: 6 }, "Ferritin at exactly 6 months is no longer recent."),
    A("M07", 45, "F", ["fatigue", "plant"], {}, "Two goals ask for the same tests; each is ordered and priced once."),
    A("M08", 39, "M", ["heart"], {}, "One year under the Lp(a) age rule."),
    A("M09", 40, "M", ["heart"], { "Lp(a)": 60 }, "Lp(a) measured five years ago counts for life."),
    A("M10", 29, "M", ["general"], { CBC: 3, CMP: 3, "Lipid panel": 3 }, "Everything is recent: no tests and no draw fee."),
    A("M11", 61, "M", ["fatigue"], { TSH: 3, HbA1c: 2 }, "TSH is recent and skipped; a recent HbA1c, which this goal does not ask for, changes nothing."),
    A("M12", 33, "F", ["thyroid", "fatigue"], {}, "Both goals ask for TSH; the thyroid pair applies once."),
  ];
  const GOLD = Object.fromEntries(CASES.map((c) => [c.id, expected(c)]));
  // Two synthetic recommender releases, written as their JSON output.
  const out = (tests, total) => ({ tests, total });
  const g = (id) => GOLD[id];
  const R1 = Object.fromEntries(CASES.map((c) => [c.id, out(g(c.id).tests.slice(), g(c.id).total)]));
  R1.M02.total = 29 + 15 + 19 + 34 + 18 + DRAW_FEE;                     // keeps the core panel price after dropping CBC
  R1.M03 = out(g("M03").tests.filter((t) => t !== "Lp(a)"), g("M03").total - 32); // forgets Lp(a)
  R1.M04 = out(g("M04").tests.concat(["Vitamin B12"]), g("M04").total + 19);       // ignores the recent B12
  R1.M07.total = g("M07").total + 15 + 19 + 34;                         // prices the shared tests twice
  R1.M10 = out([], DRAW_FEE);                                            // charges a draw with nothing to draw
  const R2 = Object.fromEntries(CASES.map((c) => [c.id, out(g(c.id).tests.slice(), g(c.id).total)]));
  R2.M06 = out(g("M06").tests.filter((t) => t !== "Ferritin"), g("M06").total - 15); // treats 6 months as recent
  R2.M08 = out(g("M08").tests.concat(["Lp(a)"]), g("M08").total + 32);              // age rule off by one
  R2.M12.total = g("M12").total + 18;                                   // charges TSH on top of the thyroid pair
  const RELEASES = { "Recommender v1 (synthetic)": R1, "Recommender v2 (synthetic)": R2 };

  function check(rel) {
    return CASES.map((c) => {
      const G = GOLD[c.id], o = rel[c.id];
      if (!o || !Array.isArray(o.tests)) return { c, G, missingOut: true, missing: G.tests, extra: [], priceBad: true, own: null };
      const got = [...new Set(o.tests)], missing = G.tests.filter((t) => !got.includes(t)), extra = got.filter((t) => !G.tests.includes(t));
      const unknown = got.filter((t) => !TESTS[t]); const own = unknown.length ? null : price(got).total;
      const priceBad = Math.abs(+o.total - G.total) > 0.005, selfBad = own !== null && Math.abs(+o.total - own) > 0.005;
      return { c, G, o, missing, extra, unknown, priceBad, selfBad, own, ok: !missing.length && !extra.length && !priceBad };
    });
  }
  let current = Object.keys(RELEASES)[1];
  const pill = (t, k) => `<span class="pill ${k}">${esc(t)}</span>`;
  function run() {
    const msg = document.getElementById("mh-msg"); let rel;
    try { rel = JSON.parse(document.getElementById("mh-json").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
    const rows = check(rel), n = rows.length;
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    const miss = rows.filter((r) => r.missing.length).length, ext = rows.filter((r) => r.extra.length).length, pr = rows.filter((r) => r.priceBad).length;
    document.getElementById("mh-stats").innerHTML = `<div class="grid2" style="grid-template-columns:repeat(4,1fr)">${card("Fully right", `${rows.filter((r) => r.ok).length}/${n}`, "Right tests and right total.", rows.some((r) => !r.ok))}${card("Missing a test", miss, "A test the reviewer expects is not recommended.", miss)}${card("Extra test", ext, "A test that should be skipped is recommended.", ext)}${card("Price mismatch", pr, `${rows.filter((r) => r.priceBad && !r.missing.length && !r.extra.length).length} of them with the right tests, so the pricing itself is wrong.`, pr)}</div>`;
    document.getElementById("mh-table").innerHTML = `<table><tr><th>Case</th><th>Goal</th><th>Missing</th><th>Extra</th><th>Expected total</th><th>Release total</th><th>Release's own tests priced</th></tr>${rows.map((r) => `<tr${r.ok ? "" : ' style="background:#fffafa"'}><td class="mono">${r.c.id}</td><td class="small">${r.c.goals.map((x) => esc(GOALS[x].label)).join(" + ")}</td><td>${r.missing.map((t) => pill(t, "bad")).join(" ") || '<span class="note">none</span>'}</td><td>${r.extra.map((t) => pill(t, "warn")).join(" ") || '<span class="note">none</span>'}${r.unknown && r.unknown.length ? " " + pill("unknown: " + r.unknown.join(", "), "bad") : ""}</td><td class="mono">$${r.G.total}</td><td class="mono"${r.priceBad ? ' style="color:var(--bad);font-weight:700"' : ""}>${r.o ? "$" + esc(r.o.total) : "no output"}</td><td class="mono small">${r.own === null ? "n/a" : "$" + r.own}${r.selfBad ? " " + pill("total does not add up", "bad") : ""}</td></tr>`).join("")}</table>`;
    inspect();
  }
  function inspect() {
    const c = CASES.find((x) => x.id === document.getElementById("mh-case").value), G = GOLD[c.id];
    document.getElementById("mh-inspect").innerHTML = `<div class="small"><b>Questionnaire ${c.id}</b>: age ${c.age}, ${c.sex === "F" ? "female" : "male"} · goal: ${c.goals.map((x) => esc(GOALS[x].label)).join(" + ")} · recent tests: ${Object.entries(c.recent).map(([t, m]) => `${esc(t)} ${m} months ago`).join(", ") || "none"}</div>
      <div class="note small" style="margin:4px 0 8px">Why this case exists: ${esc(c.note)}</div>
      <div class="grid2"><div><div class="label">Expected tests</div>${G.tests.length ? G.why.map(([t, why]) => `<div class="small">${pill(t, "good")} <span class="note">${esc(why)}</span></div>`).join("") : '<div class="note">None.</div>'}${G.skipped.length ? `<div class="label" style="margin-top:10px">Skipped</div>${G.skipped.map(([t, why]) => `<div class="small">${pill(t, "info")} <span class="note">${esc(why)}</span></div>`).join("")}` : ""}</div>
      <div><div class="label">Expected bill</div><table>${G.lines.map(([l, p]) => `<tr><td class="small">${esc(l)}</td><td class="mono">$${p}</td></tr>`).join("")}<tr><th>Total</th><th class="mono">$${G.total}</th></tr></table></div></div>`;
  }
  function tabs() {
    const el = document.getElementById("mh-tabs");
    el.innerHTML = Object.keys(RELEASES).concat(["__own"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    el.querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("mh-json").value = JSON.stringify(current === "__own" ? Object.fromEntries(CASES.map((c) => [c.id, { tests: [], total: 0 }])) : RELEASES[current], null, 1); tabs(); run(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("mh-prices").innerHTML = `<table><tr><th>Test</th><th>Price</th><th>Counts as recent for</th></tr>${Object.entries(TESTS).map(([t, [p, m]]) => `<tr><td>${esc(t)}</td><td class="mono">$${p}</td><td class="small">${m > 999 ? "life" : m + " months"}</td></tr>`).join("")}${BUNDLES.map((b) => `<tr><td>${b.name}: ${b.tests.join(" + ")}</td><td class="mono">$${b.price}</td><td class="small">bundle, applies when all its tests are ordered</td></tr>`).join("")}<tr><td>Blood draw, once per order</td><td class="mono">$${DRAW_FEE}</td><td class="small">only if at least one test</td></tr></table>`;
    document.getElementById("mh-rules").innerHTML = `Everyone: ${BASE.join(", ")}. ${Object.values(GOALS).filter((x) => x.add.length).map((x) => `${esc(x.label)}: ${x.add.join(", ")}.`).join(" ")} Heart health at age 40 or over: Lp(a). A test inside its recent window is skipped.`;
    document.getElementById("mh-case").innerHTML = CASES.map((c) => `<option value="${c.id}">${c.id} · ${c.age}${c.sex} · ${c.goals.map((x) => esc(GOALS[x].label)).join(" + ")}</option>`).join("");
    document.getElementById("mh-case").onchange = inspect;
    document.getElementById("mh-json").value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("mh-go").onclick = run; tabs(); run();
  });
})();
