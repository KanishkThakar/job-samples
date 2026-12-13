/* Manufacturability check set (demo). Five invented shoe designs on three invented lasts, each checked at several sizes
   for toe cap clearance, sole wall thickness and flex groove position. The expected pass or fail is computed from
   the graded geometry, and two synthetic releases are scored with the shared release scorer. Lasts, designs, materials
   and every limit are invented; sizes use Paris points (one size = 2/3 cm of last length). By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const PP = 20 / 3;                                         // mm of last length per Paris point size
  const LIMITS = { toe: 1.5, flex: 6, wall: { EVA: 3.0, TPU: 1.8, rubber: 2.5 } }; // synthetic factory limits (mm)
  const LASTS = {
    "LK-21 round toe": { toe: 24.0, toeGrade: 0.3, ball: 0.70 },
    "LK-34 pointed toe": { toe: 19.5, toeGrade: 0.25, ball: 0.72 },
    "LK-08 wide work": { toe: 30.0, toeGrade: 0.35, ball: 0.68 },
  };
  // cap: toe cap inner height at the base size and its grade per size; groove: flex groove distance from the heel at the base size.
  const DESIGNS = {
    "Orvel runner": { last: "LK-21 round toe", base: 40, cap: 28.0, capGrade: 0.3, upper: "mesh + lining", upperThk: 1.4, sole: "EVA", soleThk: 9, cavity: 4, groove: 186.7, grooveMode: "proportional" },
    "Quint pump": { last: "LK-34 pointed toe", base: 38, cap: 22.3, capGrade: 0.25, upper: "nappa + lining", upperThk: 1.2, sole: "TPU", soleThk: 4.5, cavity: 2.9, groove: 182.4, grooveMode: "proportional" },
    "Haskin boot": { last: "LK-08 wide work", base: 42, cap: 34.5, capGrade: 0.35, upper: "full-grain + lining", upperThk: 2.4, sole: "rubber", soleThk: 12, cavity: 6, groove: 190.4, grooveMode: "fixed" },
    "Velm sneaker": { last: "LK-21 round toe", base: 40, cap: 27.4, capGrade: 0, upper: "canvas + lining", upperThk: 1.5, sole: "rubber", soleThk: 8, cavity: 4.5, groove: 186.7, grooveMode: "proportional" },
    "Trell court shoe": { last: "LK-34 pointed toe", base: 38, cap: 21.8, capGrade: 0.25, upper: "suede + lining", upperThk: 0.6, sole: "EVA", soleThk: 7, cavity: 3.5, groove: 182.4, grooveMode: "proportional" },
  };
  const PLAN = [["Orvel runner", [38, 42, 46]], ["Quint pump", [36, 40]], ["Haskin boot", [42, 44, 47]], ["Velm sneaker", [38, 41, 45]], ["Trell court shoe", [36, 41]]];
  const r1 = (x) => Math.round(x * 10) / 10;
  // The checks. `o` changes how a release measures: at the base size only, one wall limit for all materials, a wider flex tolerance, a wrong upper thickness.
  function check(name, size, o = {}) {
    const d = DESIGNS[name], L = LASTS[d.last], at = o.baseOnly ? d.base : size, steps = at - d.base, len = at * PP;
    const clearance = d.cap + d.capGrade * steps - (L.toe + L.toeGrade * steps) - (o.upperThk || d.upperThk);
    const wall = d.soleThk - d.cavity, minWall = o.oneWall || LIMITS.wall[d.sole];
    const groove = d.grooveMode === "proportional" ? d.groove * at / d.base : d.groove, ball = L.ball * len, off = groove - ball;
    const pf = (b) => (b ? "pass" : "fail");
    const toe = pf(clearance >= LIMITS.toe - 1e-9), sole = pf(wall >= minWall - 1e-9), flex = pf(Math.abs(off) <= (o.flexTol || LIMITS.flex));
    return { toe_clearance_mm: r1(clearance), toe, sole_wall_mm: r1(wall), sole, flex_offset_mm: r1(off), flex, overall: pf(toe === "pass" && sole === "pass" && flex === "pass"), _len: len, _ball: ball, _groove: groove };
  }
  const pub = (a) => Object.fromEntries(Object.entries(a).filter(([k]) => k[0] !== "_"));
  const CASES = []; PLAN.forEach(([name, sizes], i) => sizes.forEach((sz) => {
    const g = check(name, sz), d = DESIGNS[name];
    CASES.push({ id: `M${CASES.length + 1}`, title: `${name}, EU ${sz}`, name, size: sz, g, tags: [sz === d.base ? "base size" : Math.abs(sz - d.base) >= 4 ? "far from base size" : "near base size"],
      why: { "Haskin boot": "The flex groove is placed at a fixed distance from the heel, so it drifts off the ball line as sizes grow.", "Velm sneaker": "The toe cap does not grade with size while the last does.", "Quint pump": "A 1.6 mm TPU wall is below the TPU limit.", "Trell court shoe": "Thin suede leaves just enough room under a low cap; a check that takes the thickness of another upper rejects it." }[name],
      expected: pub(g) });
  }));
  const FIELDS = [
    { key: "toe_clearance_mm", label: "Toe cap clearance (mm)", type: "num", tol: 0.2 }, { key: "toe", label: "Toe clearance check", type: "label" },
    { key: "sole_wall_mm", label: "Sole wall (mm)", type: "num", tol: 0.1 }, { key: "sole", label: "Sole wall check", type: "label" },
    { key: "flex_offset_mm", label: "Flex groove offset from ball line (mm)", type: "num", tol: 1 }, { key: "flex", label: "Flex point check", type: "label" },
    { key: "overall", label: "Overall verdict", type: "label", critical: true },
  ];
  const mk = (f) => Object.fromEntries(CASES.map((c) => [c.id, pub(check(c.name, c.size, f(c.name)))]));
  const RELEASES = {
    "Checker v1 (synthetic, measures at the base size)": mk(() => ({ baseOnly: true, oneWall: 1.5 })),
    "Checker v2 (synthetic)": mk((n) => ({ flexTol: 10, ...(n === "Trell court shoe" ? { upperThk: 1.2 } : {}) })),
  };
  const svg = (c) => { const g = c.g, W = 300, x = (mm) => 10 + (mm / g._len) * (W - 20);
    return `<svg viewBox="0 0 ${W} 46" width="100%" style="max-width:420px;display:block;margin-top:6px" role="img" aria-label="Sole length with ball line and flex groove"><rect x="10" y="14" width="${W - 20}" height="16" rx="8" fill="#ecebe5" stroke="#c9c6bc"/>
      <line x1="${x(g._ball)}" x2="${x(g._ball)}" y1="8" y2="36" stroke="#2f5bea" stroke-width="2"/><text x="${x(g._ball)}" y="45" font-size="9" text-anchor="middle" fill="#2f5bea">ball line ${g._ball.toFixed(0)} mm</text>
      <line x1="${x(g._groove)}" x2="${x(g._groove)}" y1="12" y2="32" stroke="${g.flex === "pass" ? "#1f7a4d" : "#b3261e"}" stroke-width="3"/><text x="${x(g._groove)}" y="8" font-size="9" text-anchor="middle" fill="${g.flex === "pass" ? "#1f7a4d" : "#b3261e"}">groove ${g._groove.toFixed(0)}</text>
      <text x="12" y="26" font-size="9" fill="#5d6170">heel</text><text x="${W - 12}" y="26" font-size="9" text-anchor="end" fill="#5d6170">toe ${g._len.toFixed(0)}</text></svg>`; };
  const input = (c) => { const d = DESIGNS[c.name], L = LASTS[d.last];
    return `<b>${esc(c.title)}</b><div class="small">Last ${esc(d.last)} (toe height ${L.toe} mm at EU ${d.base}, +${L.toeGrade} mm per size, ball line at ${L.ball * 100}% of length) · toe cap ${d.cap} mm at EU ${d.base}, ${d.capGrade ? `+${d.capGrade} mm per size` : "same height at every size"} · upper ${esc(d.upper)} ${d.upperThk} mm · ${d.sole} sole ${d.soleThk} mm with ${d.cavity} mm cavity · flex groove ${d.groove} mm from heel at EU ${d.base}, ${d.grooveMode === "fixed" ? "fixed distance" : "graded with length"}</div>${svg(c)}`; };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("lu-rules").innerHTML = `<p class="small">Last length = EU size × 2/3 cm. Toe cap clearance = cap height − last toe height − upper thickness, both graded to the size; must be at least ${LIMITS.toe} mm. Sole wall = sole thickness − cavity depth; minimum ${Object.entries(LIMITS.wall).map(([k, v]) => `${k} ${v} mm`).join(", ")}. The flex groove must sit within ${LIMITS.flex} mm of the last's ball line at that size. All limits are invented for this sample.</p>`;
    ReleaseScorer.mount({ mount: "lu-scorer", slug: "luphra-manufacturability", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput: input,
      criticalLabel: "Wrong overall verdict", criticalNote: "The confusion table below shows how many of these are designs passed that a factory would reject.",
      confusion: { field: "overall", labels: ["pass", "fail"], note: "Rows: expected. Columns: the release. Expected fail, release pass is a design that reaches the factory and comes back." } });
  });
})();
