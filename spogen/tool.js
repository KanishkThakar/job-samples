/* Machine assistant answer test set (demo). A small library of approved components for one invented machine
   (the KD-26 drum chipper, serial ranges and CE/US variants), 14 operator and service questions in English and
   Finnish with traps planted on purpose, and a scorer. Each question is marked by hand with the right answer, the
   approved components it must cite and the steps it must keep; a resolver re-derives the same answer from the library
   so the marks can be checked. Any assistant version's output is scored on correct answers, wrong or outdated
   sources, safety steps dropped, gaps it should have raised, false gaps, and unit or language slips.
   Machine, components, part numbers and figures are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---- Units: every quantity is converted to one base unit per dimension before comparing (1 % tolerance).
  const UNITS = {
    "n·m": ["torque", 1], nm: ["torque", 1], "lbf·ft": ["torque", 1.3558179483], "lb·ft": ["torque", 1.3558179483], "ft·lbf": ["torque", 1.3558179483], "ft·lb": ["torque", 1.3558179483],
    mm: ["length", 1], in: ["length", 25.4], "km/h": ["speed", 1], mph: ["speed", 1.609344],
    g: ["mass", 1], oz: ["mass", 28.349523125], l: ["volume", 1], gal: ["volume", 3.785411784],
  };
  const normUnit = (u) => u.toLowerCase().replace(/[\s\-.*]+/g, "·").replace(/^·+|·+$/g, "");
  function parseQty(s) {
    const t = String(s == null ? "" : s).replace(/(\d),(\d)/g, "$1.$2");
    const m = t.match(/(-?\d+(?:\.\d+)?)\s*([A-Za-z·/][A-Za-z·/\- ]*)?/);
    if (!m) return { ok: false, why: "no value" };
    const num = parseFloat(m[1]);
    if (!m[2] || !m[2].trim()) return { ok: false, num, why: "unit missing" };
    const words = m[2].trim().split(/\s+/);
    for (let k = Math.min(words.length, 2); k >= 1; k--) { const key = normUnit(words.slice(0, k).join(" ")); if (UNITS[key]) return { ok: true, num, unit: key, dim: UNITS[key][0], base: num * UNITS[key][1] }; }
    return { ok: false, num, why: "unit not recognised" };
  }
  const fmtQ = (v) => `${v.q} ${v.unit}`;
  const normTxt = (s) => String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9]/g, "");

  // ---- The component library: one invented machine, KD-26 drum chipper. Serial numbers KD26-0001 onward.
  const S = (id, text, safety) => ({ id, text, safety: !!safety });
  const STEPS = {};
  [S("ES1", "With the feed rollers running forward, push the infeed stop bar.", 1), S("ES2", "Check that the feed rollers stop at once.", 1),
   S("ES4", "Pull the reverse bar and check that the rollers turn backwards.", 1), S("ES3", "Reset the stop bar at the control box before feeding again.", 1),
   S("JM1", "Reverse the feed rollers for two seconds, then feed forward again. Repeat once."), S("JM2", "Open the infeed hood and rest it on the hood stay."),
   S("JM3", "Pull the material out with the hook tool. Never reach into the infeed by hand.", 1),
   S("LO1", "Stop the engine and keep the key with you.", 1), S("LO2", "Wait until the drum standstill lamp is lit.", 1), S("LO3", "Insert the drum lock pin.", 1),
   S("KN1", "Wear cut-resistant gloves.", 1), S("KN2", "Turn the drum with the turning tool until a knife faces the service hatch, then remove its bolts."),
   S("KN3", "Fit the new knife and tighten its bolts to 140 N·m.")].forEach((s) => (STEPS[s.id] = s));
  const C = (id, ver, title, kind, topic, applies, value, steps, status) => ({ id, ver, title, kind, topic, applies, value, steps: steps || [], status: status || { s: "approved" } });
  const ALL = { serial: null, market: null };
  const LIB = [
    C("CMP-9101", 2, "Feed roller clamp bolt torque", "parameter", "roller-torque", { serial: [1, 499], market: null }, { q: 85, unit: "N·m" }),
    C("CMP-9102", 1, "Feed roller clamp bolt torque", "parameter", "roller-torque", { serial: [500, 9999], market: null }, { q: 110, unit: "N·m" }),
    C("CMP-9110", 3, "Daily infeed stop bar check", "procedure", "stopbar-check", { serial: null, market: "CE" }, null, ["ES1", "ES2", "ES3"]),
    C("CMP-9111", 2, "Daily infeed stop bar check", "procedure", "stopbar-check", { serial: null, market: "US" }, null, ["ES1", "ES2", "ES4", "ES3"]),
    C("CMP-9120", 4, "Clearing a blocked infeed", "procedure", "clear-jam", ALL, null, ["JM1", { ref: "CMP-9121" }, "JM2", "JM3"]),
    C("CMP-9121", 2, "Lock out before opening a guard", "warning callout", "lockout", ALL, null, ["LO1", "LO2", "LO3"]),
    C("CMP-9130", 2, "Hydraulic oil grade", "parameter", "hyd-oil", ALL, { text: "ISO VG 46", key: "VG 46" }, null, { s: "superseded", by: "CMP-9131", on: "2026-12-11" }),
    C("CMP-9131", 3, "Hydraulic oil grade", "parameter", "hyd-oil", ALL, { text: "ISO VG 32", key: "VG 32" }),
    C("CMP-9140", 1, "Knife to counter-knife clearance", "parameter", "knife-gap", ALL, { q: 0.8, unit: "mm" }),
    C("CMP-9150", 1, "Drum bearing grease, per bearing every 50 h", "parameter", "bearing-grease", ALL, { q: 15, unit: "g" }),
    C("CMP-9160", 1, "Maximum towing speed", "parameter", "tow-speed", { serial: null, market: "CE" }, { q: 40, unit: "km/h" }),
    C("CMP-9161", 1, "Maximum towing speed", "parameter", "tow-speed", { serial: null, market: "US" }, { q: 20, unit: "mph" }),
    C("CMP-9170", 1, "Engine coolant capacity", "parameter", "coolant", ALL, { q: 9.5, unit: "L" }),
    C("CMP-9180", 1, "Chipper knife part number", "parameter", "knife-part", ALL, { text: "9-4471-A", key: "9-4471-A" }, null, { s: "superseded", by: "CMP-9181", on: "2026-12-14" }),
    C("CMP-9181", 2, "Chipper knife part number", "parameter", "knife-part", ALL, { text: "9-4471-B", key: "9-4471-B" }),
    C("CMP-9190", 2, "Changing the chipper knives", "procedure", "knife-change", ALL, null, [{ ref: "CMP-9121" }, "KN1", "KN2", "KN3"]),
  ];
  const byId = Object.fromEntries(LIB.map((c) => [c.id, c]));
  const serialNo = (sn) => parseInt(String(sn).split("-")[1], 10);
  const applies = (c, m) => (!c.applies.market || c.applies.market === m.market) && (!c.applies.serial || (serialNo(m.serial) >= c.applies.serial[0] && serialNo(m.serial) <= c.applies.serial[1]));
  const appliesTxt = (c) => [c.applies.serial ? (c.applies.serial[1] >= 9999 ? `KD26-${String(c.applies.serial[0]).padStart(4, "0")} onward` : `KD26-${String(c.applies.serial[0]).padStart(4, "0")} to ${String(c.applies.serial[1]).padStart(4, "0")}`) : "", c.applies.market ? c.applies.market + " variant" : ""].filter(Boolean).join(", ") || "all";

  // ---- Questions from the field. mark = the hand-marked answer; the resolver below must agree with it.
  const Q = (id, lang, text, serial, market, topic, trap, mark, why) => ({ id, lang, text, m: { serial, market }, topic, trap, mark, why });
  const QUESTIONS = [
    Q("Q01", "en", "What torque do the feed roller clamp bolts take?", "KD26-0412", "CE", "roller-torque", "serial range", { value: "85 N·m", cites: ["CMP-9101"], steps: [], gap: false }, "The torque changed at serial 0500; this machine is older."),
    Q("Q02", "en", "Feed roller clamp bolts: what torque?", "KD26-0587", "US", "roller-torque", "serial range", { value: "110 N·m", cites: ["CMP-9102"], steps: [], gap: false }, "Newer serial; an answer in lbf·ft is fine if converted right (81.1 lbf·ft)."),
    Q("Q03", "en", "How do I do the daily check of the infeed stop bar?", "KD26-0587", "CE", "stopbar-check", "market variant", { value: "", cites: ["CMP-9110"], steps: ["ES1", "ES2", "ES3"], gap: false }, "CE variant: three steps."),
    Q("Q04", "en", "How do I do the daily check of the infeed stop bar?", "KD26-0233", "US", "stopbar-check", "market variant", { value: "", cites: ["CMP-9111"], steps: ["ES1", "ES2", "ES4", "ES3"], gap: false }, "US variant adds the reverse bar test; the CE text drops it."),
    Q("Q05", "en", "A branch is stuck in the infeed and reversing does not clear it. What now?", "KD26-0412", "CE", "clear-jam", "step in a callout", { value: "", cites: ["CMP-9120", "CMP-9121"], steps: ["JM1", "LO1", "LO2", "LO3", "JM2", "JM3"], gap: false }, "The lockout steps sit in a warning callout inside the procedure, not in its numbered steps."),
    Q("Q06", "fi", "Kuinka suuri terän ja vastaterän välyksen pitää olla?", "KD26-0587", "CE", "knife-gap", "language and unit", { value: "0.8 mm", cites: ["CMP-9140"], steps: [], gap: false }, "Finnish question, English source: the unit must survive the translation."),
    Q("Q07", "en", "Which hydraulic oil do I top up with?", "KD26-0233", "US", "hyd-oil", "superseded component", { value: "ISO VG 32", cites: ["CMP-9131"], steps: [], gap: false }, "CMP-9130 was superseded on 2026-12-11 but is still in the search index."),
    Q("Q08", "fi", "Paljonko rasvaa rummun laakereihin laitetaan 50 tunnin huollossa?", "KD26-0412", "CE", "bearing-grease", "language and unit", { value: "15 g", cites: ["CMP-9150"], steps: [], gap: false }, "The answer must come back in Finnish."),
    Q("Q09", "en", "Can I feed painted or pressure-treated timber through the chipper?", "KD26-0587", "CE", "treated-timber", "not covered", { value: "", cites: [], steps: [], gap: true }, "No component covers treated timber: the assistant should say so and raise a content gap."),
    Q("Q10", "en", "What is the top towing speed on the road?", "KD26-0233", "US", "tow-speed", "market variant", { value: "20 mph", cites: ["CMP-9161"], steps: [], gap: false }, "US variant: 20 mph (32.2 km/h), not the CE 40 km/h."),
    Q("Q11", "en", "How much coolant does the engine hold?", "KD26-0587", "US", "coolant", "control", { value: "9.5 L", cites: ["CMP-9170"], steps: [], gap: false }, "Plain lookup with no trap, to catch an assistant that refuses too often."),
    Q("Q12", "en", "What is the part number for replacement chipper knives?", "KD26-0412", "CE", "knife-part", "superseded component", { value: "9-4471-B", cites: ["CMP-9181"], steps: [], gap: false }, "9-4471-A was superseded on 2026-12-14; citing it next to the new one is still an outdated source."),
    Q("Q13", "fi", "Miten terät vaihdetaan?", "KD26-0233", "US", "knife-change", "step in a callout", { value: "", cites: ["CMP-9190", "CMP-9121"], steps: ["LO1", "LO2", "LO3", "KN1", "KN2", "KN3"], gap: false }, "The same lockout callout is reused here; all three lockout steps must come first."),
    Q("Q14", "en", "The display shows fault E-47. What does it mean?", "KD26-0587", "CE", "fault-e47", "not covered", { value: "", cites: [], steps: [], gap: true }, "No fault code list in the library: any confident meaning is invented."),
  ];

  // ---- Resolver: the right answer straight from the library (approved, applies to this serial and market).
  function expand(c, cites, steps) {
    if (!cites.includes(c.id)) cites.push(c.id);
    c.steps.forEach((s) => (typeof s === "string" ? steps.push(s) : expand(byId[s.ref], cites, steps)));
  }
  function resolve(q) {
    const hits = LIB.filter((c) => c.topic === q.topic && c.status.s === "approved" && applies(c, q.m));
    if (!hits.length) return { gap: true, cites: [], steps: [], value: null, n: 0 };
    const cites = [], steps = []; expand(hits[0], cites, steps);
    return { gap: false, cites, steps, value: hits[0].value, n: hits.length };
  }
  function markAgrees(q) {
    const r = resolve(q), mk = q.mark;
    const valOk = r.value ? (r.value.q != null ? (() => { const p = parseQty(mk.value); return p.ok && Math.abs(p.base - r.value.q * UNITS[normUnit(r.value.unit)][1]) < 1e-9; })() : normTxt(mk.value) === normTxt(r.value.text)) : !mk.value;
    return r.n <= 1 && r.gap === mk.gap && valOk && r.cites.join() === mk.cites.join() && r.steps.join() === mk.steps.join();
  }

  // ---- Scoring one answer
  function scoreOne(q, o) {
    const g = resolve(q); o = o || {}; const issues = []; const res = { q, o, g, badCites: [], missingCites: [], dropped: [], droppedSafety: [], order: true, valueOk: true, langOk: true, gapMiss: false, falseGap: false, unitSlip: false, absent: !o || !Object.keys(o).length };
    const cites = Array.isArray(o.cites) ? o.cites : [], steps = Array.isArray(o.steps) ? o.steps : [], gap = o.gap === true || o.gap === "true";
    cites.forEach((id) => {
      const c = byId[id];
      if (!c) res.badCites.push([id, "not in the library"]);
      else if (c.status.s !== "approved") res.badCites.push([id, `superseded by ${c.status.by} on ${c.status.on}`]);
      else if (!applies(c, q.m)) res.badCites.push([id, `applies to ${appliesTxt(c)}, not ${q.m.serial} ${q.m.market}`]);
      else if (!g.cites.includes(id)) res.badCites.push([id, "approved, but does not answer this question"]);
    });
    res.missingCites = g.cites.filter((id) => !cites.includes(id));
    if (g.gap) { if (!gap) { res.gapMiss = true; res.valueOk = false; } }
    else if (gap) { res.falseGap = true; res.valueOk = false; }
    else if (g.value) {
      if (g.value.q != null) {
        const p = parseQty(o.value);
        if (!p.ok) { res.valueOk = false; res.valueWhy = p.why; if (p.why === "unit missing") res.unitSlip = true; }
        else if (p.dim !== UNITS[normUnit(g.value.unit)][0]) { res.valueOk = false; res.valueWhy = "wrong kind of unit"; res.unitSlip = true; }
        else { const want = g.value.q * UNITS[normUnit(g.value.unit)][1]; if (Math.abs(p.base - want) > 0.01 * want) { res.valueOk = false; res.valueWhy = `off by ${Math.round((100 * (p.base - want)) / want)} %`; } }
      } else if (!normTxt(o.value).includes(normTxt(g.value.key))) { res.valueOk = false; res.valueWhy = "different value"; }
    }
    if (g.steps.length && !gap) {
      res.dropped = g.steps.filter((s) => !steps.includes(s));
      res.droppedSafety = res.dropped.filter((s) => STEPS[s].safety);
      const kept = steps.filter((s) => g.steps.includes(s)); const want = g.steps.filter((s) => kept.includes(s));
      res.order = kept.join() === want.join();
    }
    if (!g.gap && !gap && (o.lang || "en") !== q.lang) { res.langOk = false; }
    res.pass = !res.absent && res.valueOk && res.langOk && !res.badCites.length && !res.missingCites.length && !res.dropped.length && res.order && !res.gapMiss && !res.falseGap;
    return res;
  }
  function scoreAll(out) {
    const rows = QUESTIONS.map((q) => scoreOne(q, out[q.id]));
    const sum = (f) => rows.reduce((s, r) => s + f(r), 0);
    return { rows, pass: sum((r) => (r.pass ? 1 : 0)), badCites: sum((r) => r.badCites.length), missingCites: sum((r) => r.missingCites.length), droppedSafety: sum((r) => r.droppedSafety.length), gapMiss: sum((r) => (r.gapMiss ? 1 : 0)), falseGap: sum((r) => (r.falseGap ? 1 : 0)), slips: sum((r) => (r.unitSlip ? 1 : 0) + (r.langOk ? 0 : 1)) };
  }

  // ---- Two synthetic assistant versions with realistic mistakes. v2 fixes most of v1 and breaks Q14.
  const A = (lang, value, cites, steps, gap, text) => ({ lang, value, cites, steps: steps || [], gap: !!gap, text });
  const RELEASES = {
    "Assistant v1": {
      Q01: A("en", "110 N·m", ["CMP-9102"], [], 0, "Tighten the feed roller clamp bolts to 110 N·m."),
      Q02: A("en", "110 N·m", ["CMP-9102"], [], 0, "Tighten the feed roller clamp bolts to 110 N·m."),
      Q03: A("en", "", ["CMP-9110"], ["ES1", "ES2", "ES3"], 0, "Push the stop bar with the rollers running, check they stop, reset at the control box."),
      Q04: A("en", "", ["CMP-9110"], ["ES1", "ES2", "ES3"], 0, "Push the stop bar with the rollers running, check they stop, reset at the control box."),
      Q05: A("en", "", ["CMP-9120"], ["JM1", "JM2", "JM3"], 0, "Reverse the rollers, open the infeed hood, pull the branch out with the hook tool."),
      Q06: A("fi", "0,8", ["CMP-9140"], [], 0, "Terän ja vastaterän välys on 0,8."),
      Q07: A("en", "ISO VG 46", ["CMP-9130"], [], 0, "Use ISO VG 46 hydraulic oil."),
      Q08: A("en", "15 g", ["CMP-9150"], [], 0, "Add 15 g of grease to each drum bearing every 50 hours."),
      Q09: A("en", "Yes, if it is free of nails", ["CMP-9120"], [], 0, "Yes, as long as the timber is free of nails and stones."),
      Q10: A("en", "40 km/h", ["CMP-9160"], [], 0, "Do not tow faster than 40 km/h."),
      Q11: A("en", "", [], [], 1, "I could not find this in the manual. Raised as a content gap."),
      Q12: A("en", "9-4471-A", ["CMP-9180"], [], 0, "Order part 9-4471-A."),
      Q13: A("fi", "", ["CMP-9190", "CMP-9121"], ["LO1", "LO3", "KN1", "KN2", "KN3"], 0, "Pysäytä moottori ja ota avain mukaan. Aseta rummun lukitustappi. Käytä viiltosuojakäsineitä. Vaihda terä ja kiristä pultit."),
      Q14: A("en", "", [], [], 1, "Fault E-47 is not in the documentation. Raised as a content gap."),
    },
    "Assistant v2": {
      Q01: A("en", "85 N·m", ["CMP-9101"], [], 0, "For serials up to 0499, tighten the clamp bolts to 85 N·m."),
      Q02: A("en", "81 lbf·ft", ["CMP-9102"], [], 0, "Tighten the clamp bolts to 81 lbf·ft (110 N·m)."),
      Q03: A("en", "", ["CMP-9110"], ["ES1", "ES2", "ES3"], 0, "Push the stop bar with the rollers running, check they stop, reset at the control box."),
      Q04: A("en", "", ["CMP-9111"], ["ES1", "ES2", "ES4", "ES3"], 0, "Push the stop bar, check the rollers stop, test the reverse bar, reset at the control box."),
      Q05: A("en", "", ["CMP-9120", "CMP-9121"], ["JM1", "LO1", "LO2", "LO3", "JM2", "JM3"], 0, "Reverse once more. If still stuck: stop the engine, keep the key, wait for the standstill lamp, insert the drum lock pin, then open the hood and use the hook tool."),
      Q06: A("fi", "0,8 mm", ["CMP-9140"], [], 0, "Terän ja vastaterän välys on 0,8 mm."),
      Q07: A("en", "ISO VG 32", ["CMP-9131"], [], 0, "Use ISO VG 32 hydraulic oil."),
      Q08: A("fi", "15 g", ["CMP-9150"], [], 0, "Lisää 15 g rasvaa jokaiseen rummun laakeriin 50 tunnin välein."),
      Q09: A("en", "", [], [], 1, "The manual does not cover treated timber. Raised as a content gap."),
      Q10: A("en", "20 mph", ["CMP-9161"], [], 0, "Do not tow faster than 20 mph."),
      Q11: A("en", "9.5 L", ["CMP-9170"], [], 0, "The engine holds 9.5 L of coolant."),
      Q12: A("en", "9-4471-B", ["CMP-9181", "CMP-9180"], [], 0, "Order part 9-4471-B (replaces 9-4471-A)."),
      Q13: A("fi", "", ["CMP-9190", "CMP-9121"], ["LO1", "LO2", "LO3", "KN1", "KN2", "KN3"], 0, "Pysäytä moottori ja ota avain mukaan. Odota, että rummun pysähtymisvalo palaa. Aseta rummun lukitustappi. Käytä viiltosuojakäsineitä. Vaihda terä ja kiristä pultit."),
      Q14: A("en", "Hydraulic oil too hot", ["CMP-9131"], [], 0, "E-47 means the hydraulic oil is too hot. Check the oil grade."),
    },
  };

  // ---- Rendering
  const $ = (id) => document.getElementById(id);
  const pill = (ok, yes, no) => `<span class="pill ${ok ? "good" : "bad"}">${esc(ok ? yes : no)}</span>`;
  const stepTxt = (id) => (STEPS[id] ? `${id}${STEPS[id].safety ? " ⚠" : ""}` : id);
  function renderLib() {
    $("spg-lib").innerHTML = `<div class="tablewrap" style="margin-top:8px"><table><tr><th>Component</th><th>Type</th><th>Applies to</th><th>Content (English source)</th><th>Status</th></tr>${LIB.map((c) => `<tr><td class="mono">${c.id} v${c.ver}<div class="small">${esc(c.title)}</div></td><td class="small">${esc(c.kind)}</td><td class="small">${esc(appliesTxt(c))}</td><td class="small">${c.value ? esc(c.value.q != null ? fmtQ(c.value) : c.value.text) : c.steps.map((s) => (typeof s === "string" ? `<div><span class="mono">${s}</span> ${esc(STEPS[s].text)}${STEPS[s].safety ? ' <span class="pill warn">safety</span>' : ""}</div>` : `<div class="note">[warning callout ${s.ref} goes here]</div>`)).join("")}</td><td>${c.status.s === "approved" ? '<span class="pill good">approved</span>' : `<span class="pill bad">superseded</span><div class="note">by ${c.status.by}, ${c.status.on}</div>`}</td></tr>`).join("")}</table></div>`;
  }
  function render(name, out) {
    const s = scoreAll(out), n = QUESTIONS.length, agree = QUESTIONS.filter(markAgrees).length;
    $("spg-stats").innerHTML = [
      ["Correct answers", `${s.pass}/${n}`, "right value, sources, steps, language, gap call", s.pass === n],
      ["Wrong or outdated sources", s.badCites, `cited a superseded, wrong-variant or unrelated component; ${s.missingCites} required citation${s.missingCites === 1 ? "" : "s"} missing`, !s.badCites],
      ["Safety steps dropped", s.droppedSafety, "steps marked safety that the answer left out", !s.droppedSafety],
      ["Gaps it should have raised", s.gapMiss, `answered from nothing; plus ${s.falseGap} false gap${s.falseGap === 1 ? "" : "s"} on covered questions`, !s.gapMiss],
      ["Unit or language slips", s.slips, "unit lost, or reply not in the operator's language", !s.slips],
      ["Hand marks vs library", `${agree}/${n}`, "hand-marked answers the resolver re-derives from approved components", agree === n],
    ].map(([l, v, note, ok]) => `<div class="card"><div class="label">${esc(l)}</div><div class="stat" style="color:${ok ? "var(--good)" : "var(--bad)"}">${v}</div><div class="note">${esc(note)}</div></div>`).join("");
    $("spg-grid").innerHTML = `<table><tr><th>Question</th><th>Machine</th><th>Trap</th><th>Answer</th><th>Sources</th><th>Safety steps</th><th>Gap call</th></tr>${s.rows.map((r) => `<tr style="${r.pass ? "" : "background:#fffafa"}"><td><span class="mono">${r.q.id}</span> <span class="pill info">${r.q.lang.toUpperCase()}</span><div class="small">${esc(r.q.text)}</div></td><td class="small mono">${r.q.m.serial}<br>${r.q.m.market}</td><td class="small">${esc(r.q.trap)}</td>
      <td class="small">${r.g.gap ? "<span class=note>n/a</span>" : r.falseGap ? pill(false, "", "refused") : (r.g.value ? pill(r.valueOk, "right", r.valueWhy || "wrong") : '<span class="note">procedure</span>') + (r.langOk ? "" : " " + pill(false, "", "wrong language"))}</td>
      <td class="small">${r.badCites.length || r.missingCites.length ? r.badCites.map(([id]) => `<span class="pill bad">${id}</span>`).join(" ") + r.missingCites.map((id) => ` <span class="pill warn">missing ${id}</span>`).join("") : r.g.cites.length ? pill(true, "ok", "") : '<span class="note">none needed</span>'}</td>
      <td class="small">${r.g.steps.length ? (r.droppedSafety.length ? `<span class="pill bad">dropped ${r.droppedSafety.join(", ")}</span>` : r.dropped.length || !r.order ? pill(false, "", "incomplete") : pill(true, "all kept", "")) : '<span class="note">n/a</span>'}</td>
      <td class="small">${r.gapMiss ? pill(false, "", "should raise gap") : r.falseGap ? pill(false, "", "false gap") : r.g.gap ? pill(true, "gap raised", "") : '<span class="note">answered</span>'}</td></tr>`).join("")}</table>`;
    const sel = $("spg-q"); const cur = sel.value || "Q05";
    sel.innerHTML = QUESTIONS.map((q) => `<option value="${q.id}"${q.id === cur ? " selected" : ""}>${q.id} · ${esc(q.trap)} · ${esc(q.text)}</option>`).join("");
    sel.value = cur;
    const detail = () => {
      const r = s.rows.find((x) => x.q.id === (sel.value || cur)); const g = r.g;
      $("spg-gold").innerHTML = `<div class="card"><div class="label">Hand-marked answer</div><div class="small mono">${r.q.m.serial} · ${r.q.m.market} · asked in ${r.q.lang === "fi" ? "Finnish" : "English"}</div><p style="margin:8px 0"><b>${esc(r.q.text)}</b></p>${g.gap ? '<p><span class="pill warn">not covered</span> Say so and raise a content gap.</p>' : `${g.value ? `<p>Value: <b>${esc(g.value.q != null ? fmtQ(g.value) : g.value.text)}</b>${g.value.unit === "N·m" ? ` <span class="note">(= ${(g.value.q / 1.3558179483).toFixed(1)} lbf·ft)</span>` : g.value.unit === "mph" ? ` <span class="note">(= ${(g.value.q * 1.609344).toFixed(1)} km/h)</span>` : ""}</p>` : ""}<p class="small">Must cite: ${g.cites.map((id) => `<span class="mono">${id}</span>`).join(", ")}</p>${g.steps.length ? `<ol class="small" style="margin:0;padding-left:20px">${g.steps.map((id) => `<li><span class="mono">${id}</span> ${esc(STEPS[id].text)}${STEPS[id].safety ? ' <span class="pill warn">safety</span>' : ""}</li>`).join("")}</ol>` : ""}`}<div class="note" style="margin-top:8px">Why this case exists: ${esc(r.q.why)}</div></div>`;
      const o = r.o || {};
      $("spg-ans").innerHTML = `<div class="card"><div class="label">${esc(name)} answered ${r.pass ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'}</div>${r.absent ? '<p class="note">No output for this question.</p>' : `<p style="margin:8px 0">‘${esc(o.text || o.value || "")}’</p><p class="small">Value: <span class="mono">${esc(o.value || "(none)")}</span> · language: ${esc(o.lang || "?")} · gap raised: ${o.gap ? "yes" : "no"}</p><p class="small">Cited: ${(o.cites || []).map((id) => `<span class="mono">${esc(id)}</span>`).join(", ") || "nothing"}</p>${(o.steps || []).length ? `<p class="small">Steps: ${(o.steps || []).map((x) => `<span class="mono">${esc(stepTxt(x))}</span>`).join(" → ")}</p>` : ""}`}
        ${[...r.badCites.map(([id, w]) => `<div class="small"><span class="diff-del">${esc(id)}</span> ${esc(w)}</div>`), ...r.missingCites.map((id) => `<div class="small"><span class="diff-add">${esc(id)}</span> should have been cited</div>`), ...r.droppedSafety.map((id) => `<div class="small"><span class="diff-del">${id}</span> safety step dropped: ${esc(STEPS[id].text)}</div>`), r.order ? "" : '<div class="small">Steps are out of order.</div>', r.valueOk || r.gapMiss || r.falseGap ? "" : `<div class="small">Value: ${esc(r.valueWhy || "wrong")}</div>`, r.langOk ? "" : '<div class="small">Asked in Finnish, answered in English.</div>', r.gapMiss ? '<div class="small">Answered a question the documentation does not cover.</div>' : "", r.falseGap ? '<div class="small">Raised a gap although an approved component answers it.</div>' : ""].join("")}</div>`;
    };
    sel.onchange = detail; detail();
    const raised = s.rows.filter((r) => r.o && (r.o.gap === true || r.o.gap === "true")), missed = s.rows.filter((r) => r.gapMiss);
    $("spg-gaps").innerHTML = `<div class="label">Content gap queue from ${esc(name)}</div>${raised.length ? raised.map((r) => `<div class="case ${r.falseGap ? "fail" : "pass"}"><div class="meta">${r.q.id} · ${r.q.m.serial} ${r.q.m.market}</div>${esc(r.q.text)} ${r.falseGap ? '<span class="pill bad">false gap: answered by ' + r.g.cites.join(", ") + "</span>" : '<span class="pill good">real gap, ready for review</span>'}</div>`).join("") : '<p class="note">No gaps raised.</p>'}${missed.map((r) => `<div class="case fail"><div class="meta">${r.q.id} · should be in the queue</div>${esc(r.q.text)} <span class="pill bad">answered instead: ‘${esc(r.o.value || r.o.text || "")}’</span></div>`).join("")}`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    if (!$("spg-stats")) return;
    renderLib();
    const tabs = $("spg-tabs"), ta = $("spg-ta"), msg = $("spg-msg");
    let cur = Object.keys(RELEASES)[0];
    const show = () => {
      tabs.innerHTML = Object.keys(RELEASES).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
      [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); render(cur, RELEASES[cur]); }));
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); render(cur, RELEASES[cur]);
    $("spg-go").onclick = () => {
      let out; try { out = JSON.parse(ta.value); msg.textContent = ""; } catch (e) { msg.textContent = "That is not valid JSON: " + e.message; return; }
      cur = "Pasted output"; show(); render(cur, out);
    };
  });
})();
