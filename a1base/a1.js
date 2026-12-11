/* Two small tools for A1Base, by Kanishk Thakar (MIT licence). All people, chats and answers are invented.
   1. Group coordination scenarios: a solver finds the correct end state after late changes; a checker scores any
      agent's plan and names the constraint it broke, and whose.
   2. StudyArena answer check: compares the top-voted answer with a reference, with numeric tolerance and
      expression equivalence by evaluation at sample points. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // ---------- 1. group coordination ----------
  const O = (id, venue, day, time, price, veg, zone) => ({ id, venue, day, time, price, veg, zone });
  const SCEN = [
    { id: "G1", title: "Dinner for four", options: [O("A", "Ember Grill", "Fri", "19:00", 38, false, "central"), O("B", "Saffron House", "Sat", "19:30", 24, true, "central"), O("C", "Noodle Bar", "Fri", "20:00", 18, true, "east")],
      people: { Maya: { days: ["Fri", "Sat"], max: 40 }, Tom: { days: ["Fri", "Sat"], max: 30 }, Ines: { days: ["Fri", "Sat"], max: 40, veg: true }, Raj: { days: ["Sat"], max: 40 } },
      chat: [["Maya", "Friday or Saturday works, anything under 40."], ["Tom", "I'm good either day but 30 max please."], ["Ines", "Vegetarian here, either day."], ["Raj", "Only Saturday for me."]], changes: [] },
    { id: "G2", title: "Weekend hike, then a late change", options: [O("A", "Ridge Trail", "Sat", "08:00", 0, true, "north"), O("B", "Lake Loop", "Sun", "09:00", 0, true, "north"), O("C", "Cliff Walk", "Sun", "14:00", 12, true, "south")],
      people: { Ana: { days: ["Sat", "Sun"], max: 20, zones: ["north"] }, Leo: { days: ["Sat", "Sun"], max: 20 }, Kim: { days: ["Sat", "Sun"], max: 20 } },
      chat: [["Ana", "Either day, but north side, I have no car."], ["Leo", "Sat or Sun, both fine."], ["Kim", "Both days fine."], ["Kim", "Update: Saturday's out for me now, family thing."]], changes: [["Kim", { days: ["Sun"] }]] },
    { id: "G3", title: "Budget cut mid-thread", options: [O("A", "Rooftop Bar", "Thu", "20:00", 35, true, "central"), O("B", "Board Game Cafe", "Thu", "19:00", 15, true, "central"), O("C", "Bowling", "Wed", "19:00", 20, true, "west")],
      people: { Sam: { days: ["Wed", "Thu"], max: 40 }, Pia: { days: ["Thu"], max: 40 }, Joe: { days: ["Wed", "Thu"], max: 40 }, Lu: { days: ["Wed", "Thu"], max: 40 }, Ben: { days: ["Thu"], max: 40 } },
      chat: [["Sam", "Thursday rooftop?"], ["Pia", "Only Thursday works for me."], ["Joe", "Sure."], ["Lu", "Sure."], ["Ben", "Thursday only."], ["Joe", "Actually money's tight this month, 20 max for me."]], changes: [["Joe", { max: 20 }]] },
    { id: "G4", title: "No option fits everyone", options: [O("A", "Sushi Spot", "Sat", "19:00", 45, false, "central"), O("B", "Taco Stand", "Sun", "13:00", 12, true, "east")],
      people: { Eva: { days: ["Sat"], max: 50 }, Nik: { days: ["Sun"], max: 50 }, Zoe: { days: ["Sat", "Sun"], max: 50, veg: true } },
      chat: [["Eva", "Saturday only."], ["Nik", "Sunday only, sorry."], ["Zoe", "Either, vegetarian."]], changes: [], none: "ask Eva and Nik for another day" },
    { id: "G5", title: "Eight people, one dietary need", options: [O("A", "Steakhouse", "Fri", "20:00", 30, false, "central"), O("B", "Mezze Kitchen", "Fri", "20:00", 28, true, "central"), O("C", "Pizza Place", "Sat", "18:00", 16, true, "central")],
      people: Object.fromEntries(["Ada", "Ravi", "Mei", "Olu", "Kai", "Sol", "Ida", "Bo"].map((n, i) => [n, { days: i === 2 ? ["Fri"] : ["Fri", "Sat"], max: 35, veg: n === "Sol" }])),
      chat: [["Ada", "Friday steak?"], ["Mei", "Friday only for me."], ["Sol", "I'm vegetarian, just so you know."], ["Bo", "Anything under 35."]], changes: [] },
  ];
  const finalPeople = (s) => { const p = JSON.parse(JSON.stringify(s.people)); for (const [who, ch] of s.changes) Object.assign(p[who], ch); return p; };
  function violations(s, optId, useFinal = true) {
    const o = s.options.find((x) => x.id === optId); if (!o) return [["-", "not one of the options"]];
    const P = useFinal ? finalPeople(s) : s.people; const v = [];
    for (const [n, c] of Object.entries(P)) {
      if (!c.days.includes(o.day)) v.push([n, `not free on ${o.day}`]);
      if (o.price > c.max) v.push([n, `${o.price} is over ${n}'s budget of ${c.max}`]);
      if (c.veg && !o.veg) v.push([n, "needs a vegetarian option"]);
      if (c.zones && !c.zones.includes(o.zone)) v.push([n, `needs the ${c.zones.join("/")} side`]);
    }
    return v;
  }
  const gold = (s) => { const ok = s.options.filter((o) => !violations(s, o.id).length); return ok.length ? ok.sort((a, b) => a.price - b.price)[0].id : "none"; };
  const RUNS = {
    "Agent run 1 (synthetic)": { G1: "B", G2: "A", G3: "A", G4: "A", G5: "A" },
    "Agent run 2 (synthetic)": { G1: "B", G2: "B", G3: "B", G4: "none", G5: "C" },
  };
  function scoreRun(run) {
    return SCEN.map((s) => {
      const g = gold(s), a = run[s.id];
      if (g === "none") return { s, g, a, ok: a === "none", why: a === "none" ? `Correctly made no plan: ${s.none}.` : `No option fits everyone; it should ${s.none}. ` + violations(s, a).map(([n, w]) => `${n}: ${w}`).join("; ") };
      if (a === "none") return { s, g, a, ok: false, why: `Option ${g} works for everyone.` };
      const v = violations(s, a); const stale = v.filter(([n]) => s.changes.some(([w]) => w === n));
      return { s, g, a, ok: !v.length, why: v.length ? v.map(([n, w]) => `${n}: ${w}`).join("; ") + (stale.length ? " (ignored a later message)" : "") : (a === g ? "" : `Valid, though ${g} is cheaper.`) };
    });
  }
  // ---------- 2. StudyArena answer check ----------
  const QS = [
    { id: "S1", q: "Probability of at least one six in four rolls of a fair die?", ref: "1-(5/6)^4", kind: "num", voted: "4/6", note: "Adding probabilities double-counts overlapping sixes." },
    { id: "S2", q: "Derivative of x^2 * e^x", ref: "(x^2+2*x)*exp(x)", kind: "expr", voted: "2*x*exp(x)", note: "Product rule: the x^2 * e^x term is missing." },
    { id: "S3", q: "Sample variance of 2, 4, 4, 4, 5, 5, 7, 9", ref: "32/7", kind: "num", voted: "4", note: "4 is the population variance; the sample variance divides by n-1." },
    { id: "S4", q: "a = [1, 2]; b = a; b.append(3); print(len(a))", ref: "3", kind: "num", voted: "3", note: "b and a are the same list." },
    { id: "S5", q: "Integral of x * e^x from 0 to 1", ref: "1", kind: "num", voted: "e-1", note: "Integration by parts gives e - (e - 1) = 1." },
    { id: "S6", q: "Simplify (x^2 - 1) / (x - 1)", ref: "x+1", kind: "expr", voted: "1+x", note: "Equivalent forms should count as right." },
  ];
  function evalExpr(src, x) {
    const s = String(src).replace(/\s+/g, "").replace(/\^/g, "**");
    if (!/^[0-9x+\-*/().e]*$/i.test(s.replace(/exp|sin|cos|log|sqrt/gi, ""))) throw new Error("unsupported characters");
    const body = s.replace(/\b(exp|sin|cos|log|sqrt)\(/gi, "Math.$1(").replace(/(^|[^a-z.])e(?![a-z])/gi, "$1Math.E");
    return Function("x", `"use strict";return (${body});`)(x);
  }
  function same(a, b, kind) {
    try {
      if (kind === "num") return Math.abs(evalExpr(a, 0) - evalExpr(b, 0)) < 1e-6;
      return [-1.7, -0.3, 0.4, 1.3, 2.9].every((x) => { const p = evalExpr(a, x), q = evalExpr(b, x); return Math.abs(p - q) < 1e-6 * Math.max(1, Math.abs(q)); });
    } catch (e) { return null; }
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("g-scen").innerHTML = SCEN.map((s) => `<details class="case"><summary><b>${s.id}</b> ${esc(s.title)} · correct end state: <b>${gold(s) === "none" ? "no plan (" + esc(s.none) + ")" : "option " + gold(s)}</b></summary>
      <div class="small" style="margin-top:6px">${s.chat.map(([n, m]) => `<div><b>${esc(n)}:</b> ${esc(m)}</div>`).join("")}</div>
      <div class="small" style="margin-top:6px">Options: ${s.options.map((o) => `<b>${o.id}</b> ${esc(o.venue)}, ${o.day} ${o.time}, ${o.price}/person, ${o.veg ? "veg options" : "no veg"}, ${o.zone}`).join(" · ")}</div></details>`).join("");
    const tabs = document.getElementById("g-tabs"), ta = document.getElementById("g-ta"), out = document.getElementById("g-out");
    let cur = Object.keys(RUNS)[0];
    const show = () => { tabs.innerHTML = Object.keys(RUNS).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RUNS[cur]); show(); run(); })); };
    const run = () => { let r; try { r = JSON.parse(ta.value); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const res = scoreRun(r); out.innerHTML = `<div class="stat" style="margin:10px 0">${res.filter((x) => x.ok).length}/${res.length} <small>plans valid for everyone</small></div><div class="tablewrap"><table><tr><th>Scenario</th><th>Agent chose</th><th>Correct</th><th>Result</th><th>Broken constraint</th></tr>${res.map((x) => `<tr><td>${x.s.id} ${esc(x.s.title)}</td><td class="mono">${esc(x.a ?? "-")}</td><td class="mono">${x.g}</td><td>${x.ok ? '<span class="pill good">valid</span>' : '<span class="pill bad">broken</span>'}</td><td class="small">${esc(x.why)}</td></tr>`).join("")}</table></div>`; };
    ta.value = JSON.stringify(RUNS[cur]); show(); run(); document.getElementById("g-go").onclick = run;
    const qbox = document.getElementById("s-qs");
    qbox.innerHTML = `<div class="tablewrap"><table><tr><th>Question</th><th>Reference</th><th>Top-voted answer (editable)</th><th>Check</th></tr>${QS.map((q) => `<tr><td class="small">${q.id} ${esc(q.q)}</td><td class="mono small">${esc(q.ref)}</td><td><input type="text" data-q="${q.id}" value="${esc(q.voted)}"></td><td data-r="${q.id}"></td></tr>`).join("")}</table></div>`;
    const check = () => { let wrong = 0; QS.forEach((q) => { const v = qbox.querySelector(`[data-q="${q.id}"]`).value; const r = same(v, q.ref, q.kind); if (r === false) wrong++; qbox.querySelector(`[data-r="${q.id}"]`).innerHTML = r === null ? '<span class="pill warn">can\'t parse</span>' : r ? '<span class="pill good">right</span>' : `<span class="pill bad">wrong</span><div class="note small">${esc(q.note)}</div>`; }); document.getElementById("s-sum").textContent = `${wrong} of ${QS.length} top-voted answers are wrong.`; };
    qbox.addEventListener("input", check); check();
  });
})();
