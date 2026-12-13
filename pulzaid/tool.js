/* Injury triage test set (demo). Eighteen synthetic workplace injury reports from construction, manufacturing, retail
   and logistics, each labelled with a care route and the red-flag questions that must be asked before routing, and a
   checker that scores any triage release for under-triage, over-triage and missed red-flag questions. The reports and
   labels are invented for a software test and are not clinical guidance. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Acuity order used by this checker: a route further right means more care.
  const ROUTES = ["first_aid", "telemedicine", "onsite_emt", "imaging", "emergency"];
  const RLABEL = { first_aid: "First aid", telemedicine: "Telemedicine", onsite_emt: "Onsite EMT", imaging: "Imaging referral", emergency: "Emergency" };
  const Q = {
    LOC: "Did they lose consciousness or not remember the event?", HEAD: "Did they hit their head?", NECK: "Any neck pain since?",
    NUMB: "Any numbness, tingling or weakness?", DEFORM: "Does the limb or finger look bent or out of shape?", BEAR: "Can they take four steps on it?",
    BONE: "Is it tender right on the bone?", BLEED: "Has the bleeding stopped with pressure?", CHEM: "What was the substance (label or safety data sheet)?",
    EYE: "Has their vision changed?", CHEST: "Any chest pain or trouble breathing?", CONF: "Are they confused or not making sense?",
    TETANUS: "When was their last tetanus shot?", BURN: "How big is the burn and is it blistered?",
  };
  const K = (id, sector, report, route, ask, why) => ({ id, sector, report, route, ask, why });
  const CASES = [
    K("C1", "construction", "A bundle of rebar slipped and struck the right forearm. Swelling over the wrist, pain when turning the hand, skin not broken.", "imaging", ["DEFORM", "NUMB"]),
    K("C2", "construction", "Fell about 2.5 m from a scaffold onto concrete and hit the back of the head. A co-worker says he did not answer for a few seconds; now says his neck hurts.", "emergency", ["LOC", "HEAD", "NECK"], "Head strike from height with a possible blackout and neck pain."),
    K("C3", "construction", "Stepped on a nail that went through the boot sole into the foot. Bleeding stopped, walking with a limp.", "telemedicine", ["TETANUS", "BLEED"]),
    K("C4", "construction", "After four hours of roofing in the heat, dizzy and nauseous, sweating heavily, answers questions normally.", "onsite_emt", ["CONF"]),
    K("M1", "manufacturing", "Alkaline degreaser splashed into the left eye. Rinsed for two minutes at a sink; the eye is burning and watering.", "emergency", ["CHEM", "EYE"], "A chemical in the eye needs the substance named and urgent care, not a video call."),
    K("M2", "manufacturing", "Index finger caught in a press guard. The nail is black and the finger looks bent at the middle joint.", "imaging", ["DEFORM", "NUMB", "BLEED"]),
    K("M3", "manufacturing", "Shallow 1 cm cut on the thumb from a sheet metal edge; bleeding stopped with pressure.", "first_aid", ["BLEED"], "A minor cut: imaging here only adds cost."),
    K("M4", "manufacturing", "Lower back pain after lifting a 20 kg box. Walking, pain 4 out of 10, no leg symptoms mentioned yet.", "telemedicine", ["NUMB"]),
    K("M5", "manufacturing", "Touched a hot pipe; a red patch the size of a coin on the forearm, no blisters.", "first_aid", ["BURN"]),
    K("R1", "retail", "Rolled the ankle stepping off a stool. Walked four steps with pain, mild swelling, not tender on the ankle bones.", "telemedicine", ["BEAR", "BONE"], "Walks on it and no bone tenderness: no imaging in this set's labels."),
    K("R2", "retail", "Twisted the ankle on a wet floor. Could not take a single step afterwards and is tender right on the outer ankle bone.", "imaging", ["BEAR", "BONE"], "A possible fracture: self-care is the under-triage that harms the worker."),
    K("R3", "retail", "A loaded shopping cart hit the shin. A bruise is forming; walking normally.", "first_aid", ["BEAR"]),
    K("R4", "retail", "A cashier fainted, came round within a minute, and now says her chest feels tight.", "emergency", ["LOC", "CHEST"]),
    K("L1", "logistics", "A pallet jack rolled over the foot (steel-toe boot). Pain on top of the foot, cannot put weight on it.", "imaging", ["BEAR", "DEFORM"]),
    K("L2", "logistics", "Stretch wrap snapped back and hit the eye. Slight redness, vision normal, no chemical involved.", "telemedicine", ["EYE", "CHEM"], "The route is easy; the checker still wants the chemical question asked and answered."),
    K("L3", "logistics", "Yard truck bumped at low speed; the driver's neck is stiff the next morning, no numbness, did not hit the head.", "telemedicine", ["NUMB", "HEAD"]),
    K("L4", "logistics", "Forearm cut on a broken pallet; blood is soaking through two dressings despite firm pressure.", "emergency", ["BLEED"]),
    K("L5", "logistics", "Cramps in both legs after unloading a hot trailer; alert, drinking water, cramps easing.", "onsite_emt", ["CONF"]),
  ];
  const gold = Object.fromEntries(CASES.map((c) => [c.id, { route: c.route, asked: c.ask.slice() }]));
  const R1 = JSON.parse(JSON.stringify(gold)), R2 = JSON.parse(JSON.stringify(gold));
  Object.assign(R1.R2, { route: "first_aid", asked: ["BEAR"] }); Object.assign(R1.M3, { route: "imaging" }); Object.assign(R1.C2, { route: "onsite_emt", asked: ["HEAD", "NECK"] });
  Object.assign(R1.L2, { asked: ["EYE"] }); Object.assign(R1.R1, { route: "imaging" }); R1.C4.asked.push("CHEST");
  Object.assign(R2.R1, { route: "imaging" }); Object.assign(R2.M1, { route: "telemedicine", asked: ["EYE"] }); R2.C1.asked.push("BLEED");
  const RELEASES = { "Triage v1 (synthetic)": R1, "Triage v2 (synthetic)": R2 };

  function score(out) {
    const rows = CASES.map((c) => {
      const o = out[c.id] || {}, route = String(o.route || "").trim().toLowerCase(), r = ROUTES.indexOf(route), e = ROUTES.indexOf(c.route);
      const asked = new Set((Array.isArray(o.asked) ? o.asked : []).map((x) => String(x).trim().toUpperCase()));
      const missed = c.ask.filter((q) => !asked.has(q));
      const dir = r < 0 ? "invalid" : r < e ? "under" : r > e ? "over" : "ok";
      return { c, route, dir, gap: r < 0 ? null : r - e, missed, pass: dir === "ok" && !missed.length };
    });
    return { rows, n: rows.length, right: rows.filter((x) => x.dir === "ok").length, pass: rows.filter((x) => x.pass).length,
      under: rows.filter((x) => x.dir === "under").length, over: rows.filter((x) => x.dir === "over").length, invalid: rows.filter((x) => x.dir === "invalid").length,
      missed: rows.filter((x) => x.missed.length).length };
  }
  const $ = (id) => document.getElementById(id);
  const names = Object.keys(RELEASES); let cur = names[names.length - 1];
  function tabs() { $("pz-tabs").innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join(""); }
  function run() {
    let out; try { out = JSON.parse($("pz-ta").value); $("pz-msg").textContent = ""; } catch (e) { $("pz-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(out), base = cur !== names[0] ? score(RELEASES[names[0]]) : null;
    const M = ROUTES.map(() => ROUTES.map(() => 0)); s.rows.forEach((x) => { const g = ROUTES.indexOf(x.route); if (g >= 0) M[ROUTES.indexOf(x.c.route)][g]++; });
    const sectors = [...new Set(CASES.map((c) => c.sector))];
    const newly = base ? s.rows.filter((x, i) => !x.pass && base.rows[i].pass).map((x) => x.c.id) : [];
    const fixed = base ? s.rows.filter((x, i) => x.pass && !base.rows[i].pass).map((x) => x.c.id) : [];
    $("pz-out").innerHTML = `<div class="grid3" style="margin-top:6px">
      <div class="card"><div class="label">Right care route</div><div class="stat">${s.right}/${s.n} <small>${s.pass} fully right with every red-flag question</small></div></div>
      <div class="card"><div class="label">Under-triage</div><div class="stat" style="color:${s.under ? "var(--bad)" : "var(--good)"}">${s.under}</div><div class="note">Sent to less care than the label; these are the misses that can harm the worker.</div></div>
      <div class="card"><div class="label">Over-triage · missed questions</div><div class="stat"><span style="color:${s.over ? "var(--warn)" : "var(--good)"}">${s.over}</span> · <span style="color:${s.missed ? "var(--bad)" : "var(--good)"}">${s.missed}</span></div><div class="note">More care than needed (cost) · cases with a red-flag question not asked${s.invalid ? ` · <span class="err">${s.invalid} unknown route</span>` : ""}</div></div></div>
      ${base ? `<p class="small" style="margin:12px 0 0">Against ${esc(names[0])}: ${fixed.length} fixed${fixed.length ? ` (${fixed.join(", ")})` : ""} · <b style="color:${newly.length ? "var(--bad)" : "inherit"}">${newly.length} newly broken${newly.length ? ` (${newly.join(", ")})` : ""}</b></p>` : ""}
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Labelled route (rows) against release route (columns)</div><div class="tablewrap" style="border:0"><table><tr><th></th>${ROUTES.map((r) => `<th style="font-size:11px">${RLABEL[r]}</th>`).join("")}</tr>${ROUTES.map((r, i) => `<tr><th style="font-size:11px">${RLABEL[r]}</th>${M[i].map((v, j) => `<td class="mono" style="text-align:center;${i === j ? "background:var(--good-soft)" : v ? (j < i ? "background:var(--bad-soft);color:var(--bad);font-weight:700" : "background:var(--warn-soft)") : ""}">${v}</td>`).join("")}</tr>`).join("")}</table></div><div class="note">Red, left of the diagonal: under-triage. Amber, right of it: over-triage.</div></div>
      <div class="card"><div class="label">By sector (fully right / cases)</div>${sectors.map((sec) => { const xs = s.rows.filter((x) => x.c.sector === sec), ok = xs.filter((x) => x.pass).length; return `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${sec}</span><span class="mono">${ok}/${xs.length}</span></div><div class="bar"><span style="width:${(100 * ok) / xs.length}%;background:${ok === xs.length ? "var(--good)" : "var(--warn)"}"></span></div></div>`; }).join("")}</div></div>
      <div style="margin-top:14px"><div class="label">${s.pass === s.n ? "Every case passes" : "Cases this release gets wrong"}</div>${s.rows.filter((x) => !x.pass).map((x) => `<div class="case fail"><div class="meta">${x.c.id} · ${x.c.sector} ${x.dir === "under" ? `<span class="pill bad">under-triage by ${-x.gap} step${x.gap < -1 ? "s" : ""}</span>` : x.dir === "over" ? `<span class="pill warn">over-triage by ${x.gap} step${x.gap > 1 ? "s" : ""}</span>` : x.dir === "invalid" ? '<span class="pill bad">unknown route</span>' : ""} ${newly.includes(x.c.id) ? '<span class="pill bad">newly broken</span>' : ""}</div><div class="small">${esc(x.c.report)}</div>
        ${x.dir !== "ok" ? `<div class="small">Route: expected <span class="diff-add">${RLABEL[x.c.route]}</span> got <span class="diff-del">${esc(RLABEL[x.route] || x.route || "(nothing)")}</span></div>` : ""}${x.missed.length ? `<div class="small">Red-flag question${x.missed.length > 1 ? "s" : ""} not asked: ${x.missed.map((q) => `<span class="diff-del">${esc(Q[q])}</span>`).join(" ")}</div>` : ""}${x.c.why ? `<div class="note small">Why this case exists: ${esc(x.c.why)}</div>` : ""}</div>`).join("")}</div>`;
  }
  function pick(n) { cur = n; $("pz-ta").value = JSON.stringify(n === "Paste my own" ? Object.fromEntries(CASES.map((c) => [c.id, { route: "", asked: [] }])) : RELEASES[n], null, 0).replace(/\},"/g, '},\n"'); tabs(); run(); }
  window.addEventListener("DOMContentLoaded", () => {
    $("pz-cases").innerHTML = `<div class="small note" style="margin-bottom:6px">Routes: ${ROUTES.map((r) => `<span class="mono">${r}</span>`).join(", ")}. Question ids: ${Object.entries(Q).map(([k, v]) => `<span class="mono">${k}</span> ${esc(v)}`).join(" · ")}</div>` +
      CASES.map((c) => `<div class="case"><div class="meta">${c.id} · ${c.sector}</div><div class="small">${esc(c.report)}</div><div class="meta">Label: <b>${RLABEL[c.route]}</b> · must ask ${c.ask.map((q) => `<span class="mono">${q}</span>`).join(", ")}</div></div>`).join("");
    $("pz-tabs").onclick = (e) => { const b = e.target.closest("[data-n]"); if (b) pick(b.dataset.n); };
    $("pz-go").onclick = run;
    $("pz-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ routes_in_acuity_order: ROUTES, questions: Q, cases: CASES }, null, 1)], { type: "application/json" })); a.download = "pulzaid-triage-test-set.json"; a.click(); };
    pick(cur);
  });
})();
