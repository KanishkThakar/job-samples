/* Grocery list test set (demo): a reference combiner for meal plans, a test set built from it, and two
   synthetic planner releases with realistic bugs scored against it. Recipes and quantities are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Each recipe is for 2 servings. [ingredient, amount, unit]
  const RECIPES = {
    "Chana masala": [["chickpeas, dry", 160, "g"], ["onion", 1, "pc"], ["tomato", 200, "g"], ["oil", 2, "tbsp"], ["garam masala", 1, "tsp"], ["chili powder", 0.5, "tsp"], ["salt", 1, "tsp"], ["water", 400, "ml"]],
    "Vegetable pulao": [["basmati rice", 180, "g"], ["onion", 1, "pc"], ["green peas", 100, "g"], ["carrot", 1, "pc"], ["oil", 1, "tbsp"], ["cumin seeds", 1, "tsp"], ["salt", 0.75, "tsp"], ["water", 360, "ml"]],
    "Tomato lentil soup": [["red lentils", 150, "g"], ["tomato", 0.3, "kg"], ["onion", 0.5, "pc"], ["oil", 1, "tbsp"], ["chili powder", 0.25, "tsp"], ["vegetable stock", 0.75, "l"], ["salt", 0.5, "tsp"]],
    "Chicken curry": [["chicken thighs", 400, "g"], ["onion", 2, "pc"], ["tomato", 150, "g"], ["yogurt", 0.5, "cup"], ["oil", 3, "tbsp"], ["garam masala", 2, "tsp"], ["chili powder", 1, "tsp"], ["salt", 1, "tsp"]],
    "Coconut rice": [["basmati rice", 0.2, "kg"], ["coconut milk", 200, "ml"], ["oil", 1, "tsp"], ["cumin seeds", 0.5, "tsp"], ["salt", 0.5, "tsp"], ["water", 200, "ml"]],
    "Shakshuka": [["eggs", 4, "pc"], ["tomato", 400, "g"], ["onion", 1, "pc"], ["oil", 2, "tbsp"], ["chili powder", 0.5, "tsp"], ["salt", 0.5, "tsp"]],
  };
  const TO = { g: ["g", 1], kg: ["g", 1000], ml: ["ml", 1], l: ["ml", 1000], cup: ["ml", 240], tbsp: ["ml", 15], tsp: ["ml", 5], pc: ["pc", 1] };
  const SPICES = new Set(["garam masala", "chili powder", "cumin seeds", "salt"]); // listed in tsp
  const HEAT = new Set(["chili powder"]);
  const PANTRY = new Set(["water"]);
  const LEVEL = { mild: 0.5, medium: 1, hot: 1.5 };
  const canonical = (ing, amt, unit) => { if (SPICES.has(ing)) { const ml = amt * TO[unit][1]; return ["tsp", ml / 5]; } const [u, f] = TO[unit]; return [u, amt * f]; };

  // The reference rules: scale by household, spice level on heat only, convert, sum, then round pieces up once.
  function combine(meals, people, spice, bugs = {}) {
    const tot = {};
    for (const m of meals) for (const [ing, amt, unit] of RECIPES[m]) {
      if (PANTRY.has(ing)) continue;
      let a = amt * (bugs.noScaleSpices && SPICES.has(ing) ? 1 : people / 2);
      if (HEAT.has(ing) || (bugs.heatAllSpices && SPICES.has(ing))) a *= LEVEL[spice];
      let [u, v] = bugs.rawUnits ? [unit === "tbsp" ? "tsp" : unit, a] : canonical(ing, a, unit);
      if (bugs.rawUnits && !SPICES.has(ing)) { [u, v] = unit === "tbsp" || unit === "tsp" || unit === "cup" ? ["ml", a] : canonical(ing, a, unit); }
      if (u === "pc" && bugs.ceilEach) v = Math.ceil(v);
      const key = ing; tot[key] = tot[key] || { u, v: 0 }; tot[key].v += v;
    }
    for (const k in tot) { if (tot[k].u === "pc") tot[k].v = Math.ceil(tot[k].v - 1e-9); else tot[k].v = Math.round(tot[k].v * 100) / 100; }
    return tot;
  }
  const plan = (id, meals, people, spice, tags, why) => ({ id, meals, people, spice, tags, why });
  const PLANS = [
    plan("G1", ["Chana masala", "Vegetable pulao"], 2, "medium", ["base case"]),
    plan("G2", ["Chana masala", "Vegetable pulao"], 5, "medium", ["household size"], "Five people: every amount scales by 2.5, and half onions add up across meals."),
    plan("G3", ["Tomato lentil soup", "Shakshuka", "Chana masala"], 3, "hot", ["spice level", "unit mix"], "Tomato comes in grams and kilograms; chili powder should scale with spice level, salt should not."),
    plan("G4", ["Chicken curry", "Coconut rice"], 4, "mild", ["unit mix"], "Oil is in tbsp and tsp, yogurt in cups: one list needs one unit per item."),
    plan("G5", ["Tomato lentil soup", "Tomato lentil soup"], 1, "medium", ["repeated meal", "pieces"], "Two half onions for one person each: one onion to buy, not two."),
    plan("G6", ["Shakshuka", "Chicken curry", "Vegetable pulao", "Coconut rice"], 6, "hot", ["big week"]),
    plan("G7", ["Vegetable pulao", "Coconut rice"], 2, "mild", ["no heat"], "No chili at all, so spice level must change nothing."),
    plan("G8", ["Chana masala", "Shakshuka"], 1, "hot", ["pieces", "spice level"]),
  ];
  const ING = [...new Set(Object.values(RECIPES).flat().map((r) => r[0]).filter((i) => !PANTRY.has(i)))];
  const unitOf = (ing) => { for (const r of Object.values(RECIPES)) for (const [i, a, u] of r) if (i === ing) return SPICES.has(i) ? "tsp" : TO[u][0]; };
  const STAPLE = new Set(["chickpeas, dry", "basmati rice", "red lentils", "chicken thighs", "eggs", "tomato", "onion"]);
  const FIELDS = ING.map((i) => ({ key: i, label: `${i} (${unitOf(i)})`, type: "num", tolPct: 2, critical: STAPLE.has(i) }));
  const toOut = (t) => Object.fromEntries(Object.entries(t).map(([k, x]) => [k, x.v]));
  const CASES = PLANS.map((p) => ({ id: p.id, title: `${p.meals.join(" + ")} · ${p.people} ${p.people > 1 ? "people" : "person"} · ${p.spice}`, tags: p.tags, why: p.why, plan: p, expected: toOut(combine(p.meals, p.people, p.spice)) }));
  const RELEASES = {
    "Planner 1.4 (synthetic)": Object.fromEntries(PLANS.map((p) => [p.id, toOut(combine(p.meals, p.people, p.spice, { rawUnits: true, ceilEach: true }))])),
    "Planner 1.5 (synthetic)": Object.fromEntries(PLANS.map((p) => [p.id, toOut(combine(p.meals, p.people, p.spice, { heatAllSpices: true }))])),
  };
  const fmt = (t) => Object.entries(t).sort().map(([k, x]) => `<tr><td>${esc(k)}</td><td class="mono">${x.u === "pc" ? x.v : x.v.toLocaleString()} ${x.u}</td></tr>`).join("");

  window.addEventListener("DOMContentLoaded", () => {
    const box = document.getElementById("mb-meals");
    box.innerHTML = Object.keys(RECIPES).map((m, i) => `<label class="small" style="display:inline-flex;gap:6px;margin:4px 14px 4px 0"><input type="checkbox" value="${esc(m)}" ${i < 2 ? "checked" : ""}>${esc(m)}</label>`).join("");
    const draw = () => {
      const meals = [...box.querySelectorAll("input:checked")].map((x) => x.value);
      const n = Math.max(1, Math.min(12, +document.getElementById("mb-n").value || 1));
      const t = combine(meals, n, document.getElementById("mb-spice").value);
      document.getElementById("mb-list").innerHTML = meals.length ? `<div class="tablewrap"><table><tr><th>Item</th><th>Buy</th></tr>${fmt(t)}</table></div>` : '<p class="note">Pick at least one meal.</p>';
    };
    box.onchange = draw; document.getElementById("mb-n").oninput = draw; document.getElementById("mb-spice").onchange = draw; draw();
    ReleaseScorer.mount({ mount: "mb-scorer", slug: "mirabelle-grocery", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => `<b>${esc(c.title)}</b>`, criticalLabel: "Plans short on a staple", criticalNote: "A wrong amount of rice, lentils, chickpeas, chicken, eggs, tomato or onion: the meal can't be cooked as planned." });
  });
})();
