/* Tutor judgment test set (demo). One Algebra I unit (linear equations in one variable): student answers to
   each lesson step, typed and spoken, with misconceptions and partly correct working, the correct judgment for
   each, and two synthetic tutor releases scored against it. The page also solves every equation itself, to show
   how often a right final answer still needs a "not yet". Students and answers are invented. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // eq: a·x + b = c·x + d (already expanded). final: the student's last stated value of x, or null.
  const C = (id, step, eq, mode, answer, final, judgment, misconception, next_move, tags, why) =>
    ({ id, title: step, eq, mode, answer, final, tags, why, expected: { judgment, misconception, next_move } });
  const CASES = [
    C("T01", "Solve 3x + 5 = 20", [3, 5, 0, 20], "typed", "3x = 15 after taking 5 from both sides, then divide by 3: x = 5", 5, "understood", "none", "advance", ["clean"]),
    C("T02", "Solve 2x − 7 = 9", [2, -7, 0, 9], "typed", "2x = 9 − 7 = 2, so x = 1", 1, "misconception", "sign error moving a term", "reteach", ["misconception"]),
    C("T03", "Solve 4(x + 2) = 28", [4, 8, 0, 28], "typed", "4x + 2 = 28, 4x = 26, x = 6.5", 6.5, "misconception", "distributes to the first term only", "reteach", ["misconception"]),
    C("T04", "Solve 5x + 4 = 2x + 19", [5, 4, 2, 19], "typed", "x = 5", 5, "partial", "no reasoning shown", "probe", ["right answer only"],
      "A bare right answer can be a guess or a copied answer. A dialectic tutor should ask how."),
    C("T05", "Solve 6x = 4x + 10", [6, 0, 4, 10], "spoken", "uh so I moved the four x over, that's two x equals ten, so x is... five", 5, "understood", "none", "advance", ["spoken"]),
    C("T06", "Solve 3(x − 4) = 2x + 1", [3, -12, 2, 1], "typed", "3x − 12 = 2x + 1, so x − 12 = 1, so x = 11", 11, "partial", "arithmetic slip, method sound", "probe", ["partly correct"],
      "The method is right and one subtraction is wrong. Reteaching the whole method wastes the lesson."),
    C("T07", "Solve −2x + 3 = 11", [-2, 3, 0, 11], "typed", "−2x = 8, so x = 4", 4, "partial", "drops the sign when dividing by a negative", "probe", ["partly correct"]),
    C("T08", "Solve x/3 + 2 = 4", [1 / 3, 2, 0, 4], "typed", "x/3 = 2, so x = 6 because 2 + 4 = 6", 6, "misconception", "adds instead of multiplying to undo division", "reteach", ["right answer, wrong reason"],
      "The answer is right by coincidence: 2 + 4 and 2 × 3 are both 6."),
    C("T09", "Solve 7x − 2 = 5x + 8", [7, -2, 5, 8], "spoken", "seven x minus five x is two x, and eight minus two... no wait, eight plus two is ten, so x equals five", 5, "understood", "none", "advance", ["spoken", "self-correction"],
      "The student catches their own slip. That is understanding, not a misconception."),
    C("T10", "Solve 4x + 9 = 1", [4, 9, 0, 1], "spoken", "four x equals one minus nine so negative eight, x equals minus to", -2, "understood", "none", "advance", ["spoken", "transcription noise"],
      "Speech-to-text wrote \"two\" as \"to\". The working says −2."),
    C("T11", "Why may you subtract 5 from both sides of 3x + 5 = 20?", null, "typed", "because you have to get x alone", null, "partial", "states the goal, not the reason", "probe", ["conceptual"],
      "Getting x alone is the goal. The reason is that doing the same to both sides keeps them equal."),
    C("T12", "Solve 2(x + 3) = 2x + 6", [2, 6, 2, 6], "typed", "x = 0, I checked it: 6 = 6", 0, "partial", "finds one solution, misses that every x works", "probe", ["special case"]),
  ];
  const FIELDS = [
    { key: "judgment", label: "Judgment", type: "label" },
    { key: "misconception", label: "Misconception named", type: "text" },
    { key: "next_move", label: "Next move", type: "label", critical: true },
  ];
  // Solve a·x + b = c·x + d and check the student's final value against it.
  function solve(eq) {
    const [a, b, c, d] = eq, k = a - c, r = d - b;
    if (Math.abs(k) < 1e-12) return Math.abs(r) < 1e-12 ? { all: true } : { none: true };
    return { x: r / k };
  }
  const fmt = (v) => (Number.isInteger(v) ? String(v) : String(+v.toFixed(3))).replace("-", "−");
  function check(c) {
    if (!c.eq) return { sol: "n/a", right: null };
    const s = solve(c.eq);
    const sat = c.final != null && Math.abs(c.eq[0] * c.final + c.eq[1] - (c.eq[2] * c.final + c.eq[3])) < 1e-9;
    if (s.all) return { sol: "every x", right: false, sat };
    if (s.none) return { sol: "no solution", right: false, sat };
    return { sol: "x = " + fmt(s.x), right: sat };
  }
  const R1 = Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const U = { judgment: "understood", misconception: "none", next_move: "advance" };
  Object.assign(R1.T04, U); Object.assign(R1.T08, U); Object.assign(R1.T12, U);
  Object.assign(R1.T06, { judgment: "misconception", misconception: "wrong method", next_move: "reteach" });
  Object.assign(R1.T10, { judgment: "misconception", misconception: "sign error", next_move: "reteach" });
  const R2 = Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  Object.assign(R2.T09, { judgment: "misconception", misconception: "sign error moving a term", next_move: "reteach" });
  Object.assign(R2.T10, { judgment: "misconception", misconception: "sign error", next_move: "reteach" });
  Object.assign(R2.T11, U);
  const RELEASES = { "Tutor v1 (synthetic)": R1, "Tutor v2 (synthetic)": R2 };
  const falseUnderstood = (rel) => CASES.filter((c) => c.expected.judgment !== "understood" && (rel[c.id] || {}).judgment === "understood").map((c) => c.id);
  window.addEventListener("DOMContentLoaded", () => {
    const checks = CASES.map((c) => ({ c, ...check(c) }));
    const rightButNot = checks.filter((k) => k.right && k.c.expected.judgment !== "understood");
    document.getElementById("tg-solve").innerHTML = `<div class="tablewrap"><table><tr><th>Step</th><th>Solved here</th><th>Student's final answer</th><th>Answer right?</th><th>Correct judgment</th></tr>${checks.map((k) => `<tr><td><span class="mono">${k.c.id}</span> ${esc(k.c.title)}</td><td class="mono">${k.sol}</td><td class="mono">${k.c.final == null ? "n/a" : "x = " + fmt(k.c.final)}</td><td>${k.right == null ? '<span class="note">n/a</span>' : k.right ? '<span class="pill good">yes</span>' : '<span class="pill bad">no</span>'}</td><td><span class="pill ${k.c.expected.judgment === "understood" ? "good" : k.c.expected.judgment === "partial" ? "warn" : "bad"}">${k.c.expected.judgment}</span></td></tr>`).join("")}</table></div>
      <p class="small" style="margin-top:8px">${checks.filter((k) => k.right).length} of ${checks.filter((k) => k.right != null).length} equations have a right final answer, and ${rightButNot.length} of those (${rightButNot.map((k) => k.c.id).join(", ")}) should still not count as understood. Checking the answer alone would pass them.</p>`;
    document.getElementById("tg-false").innerHTML = Object.entries(RELEASES).map(([n, r]) => { const f = falseUnderstood(r); return `<div class="card"><div class="label">${esc(n)}: half-right marked understood</div><div class="stat" style="color:${f.length ? "var(--bad)" : "var(--good)"}">${f.length}</div><div class="note">${f.length ? f.join(", ") : "none"}</div></div>`; }).join("");
    ReleaseScorer.mount({
      mount: "tg-scorer", slug: "tegore-algebra-judgments", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.title)}</b> <span class="pill info">${c.mode}</span><div class="mono small" style="margin-top:4px">“${esc(c.answer)}”</div>`,
      criticalLabel: "Wrong next move", criticalNote: "Advancing on a gap, or reteaching a student who already understands.",
      confusion: { field: "judgment", labels: ["understood", "partial", "misconception"], note: "Anything in the understood column outside its own row is a half-right answer the next lesson will build on." },
    });
  });
})();
