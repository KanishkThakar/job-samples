/* Regulation applicability test set (demo). Ten invented product descriptions with hand-labelled product facts, a
   transparent rule table that maps those facts to EU texts, GB texts and harmonised standards on a given date, and a
   checker that scores two synthetic assessment versions for missing and extra texts, requirements without a linked
   source and drift when a text starts or stops applying. The label set is simplified and illustrative (see the
   limits on the page); products and assessment outputs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Texts: id -> [short name, from, until, generic requirement]. Dates are application dates of the text.
  const TEXTS = {
    RED: ["Directive 2014/53/EU (radio equipment)", null, null, "Article 3(1) and 3(2): safety, EMC and efficient use of radio spectrum"],
    RED_CY: ["Delegated Regulation (EU) 2022/30 (radio cybersecurity)", "2025-08-01", null, "Article 3(3)(d) and (e) as applicable: network protection and personal data safeguards"],
    LVD: ["Directive 2014/35/EU (low voltage)", null, null, "Safety objectives for electrical equipment"],
    EMC: ["Directive 2014/30/EU (EMC)", null, null, "Electromagnetic compatibility essential requirements"],
    ROHS: ["Directive 2011/65/EU (RoHS)", null, null, "Restricted substance limits in Annex II"],
    MD: ["Directive 2006/42/EC (machinery)", null, "2027-01-19", "Essential health and safety requirements"],
    MR: ["Regulation (EU) 2023/1230 (machinery)", "2027-01-20", null, "Essential health and safety requirements"],
    TSD: ["Directive 2009/48/EC (toy safety)", null, null, "Toy safety requirements, warnings and age grading"],
    BATT: ["Regulation (EU) 2023/1542 (batteries)", null, null, "Battery labelling, marking and information"],
    COS: ["Regulation (EC) No 1223/2009 (cosmetic products)", null, null, "Safety assessment, product information file, responsible person, labelling"],
    GPSR: ["Regulation (EU) 2023/988 (general product safety)", null, null, "General safety requirement, traceability and product information"],
    UK_RER: ["Radio Equipment Regulations 2017", null, null, "GB essential requirements for radio equipment"],
    UK_EESR: ["Electrical Equipment (Safety) Regulations 2016", null, null, "GB safety objectives for electrical equipment"],
    UK_EMC: ["Electromagnetic Compatibility Regulations 2016", null, null, "GB EMC essential requirements"],
    UK_ROHS: ["RoHS Regulations 2012 (GB)", null, null, "GB restricted substance limits"],
    UK_SMSR: ["Supply of Machinery (Safety) Regulations 2008", null, null, "GB essential health and safety requirements"],
    UK_EAPC: ["Electrically Assisted Pedal Cycles Regulations 1983", null, null, "GB definition of an electrically assisted pedal cycle"],
    UK_TOYS: ["Toys (Safety) Regulations 2011", null, null, "GB toy safety requirements"],
    UK_BATT: ["Batteries and Accumulators (Placing on the Market) Regulations 2008", null, null, "GB battery marking"],
    UK_COS: ["GB cosmetics rules (retained Regulation 1223/2009)", null, null, "GB safety assessment, responsible person, labelling"],
    UK_PSTI: ["PSTI security requirements regulations 2023 (connectable products)", null, null, "No default passwords, vulnerability reporting, stated support period"],
    UK_GPSR: ["General Product Safety Regulations 2005", null, null, "GB general safety requirement"],
  };
  const inForce = (id, d) => { const [, from, until] = TEXTS[id]; return (!from || d >= from) && (!until || d <= until); };
  // Hand-labelled product facts. family picks the product standards.
  const P = (id, title, desc, f) => ({ id, title, desc, f });
  const PRODUCTS = [
    P("P01", "Wi-Fi baby monitor camera", "Camera with night vision and two-way audio, streams to a phone app over 2.4 GHz Wi-Fi, cloud account required, powered over USB (adapter not included).", { radio: 1, internet: 1, personal: 1, electrical: 1, family: "ict" }),
    P("P02", "Bluetooth smart lock with Wi-Fi bridge", "Retrofit lock motor, Bluetooth LE to a plug-in bridge that connects over Wi-Fi, app with user accounts and an access log, 4 AA batteries included.", { radio: 1, internet: 1, personal: 1, electrical: 1, battery: 1, family: "ict" }),
    P("P03", "Keypad door lock", "Stand-alone keypad lock, PIN codes stored on the device, no wireless connection of any kind, 4 AA batteries included.", { electrical: 1, battery: 1, family: "generic" }),
    P("P04", "Air fryer 5.5 L", "1700 W countertop air fryer, 230 V mains, mechanical timer, no connectivity.", { electrical: 1, mains: 1, family: "appliance" }),
    P("P05", "Air fryer with app", "1800 W air fryer, 230 V mains, 2.4 GHz Wi-Fi for recipes and remote start from an app; the app needs no user account.", { radio: 1, internet: 1, electrical: 1, mains: 1, family: "appliance" }),
    P("P06", "City e-bike", "Pedal-assist bicycle, 250 W motor, assistance only while pedalling and cutting out at 25 km/h, 36 V removable battery, mains charger supplied, no connectivity.", { electrical: 1, battery: 1, epac: 1, charger: 1, family: "epac" }),
    P("P07", "Wooden stacking rings", "Beech stacking toy with five rings, water-based paint, for children from 12 months.", { toy: 1, family: "toy" }),
    P("P08", "Wooden activity cube with music box", "Activity cube with a bead maze and a push-button music box, 2 AAA batteries included, for children from 18 months.", { toy: 1, electrical: 1, battery: 1, family: "toy" }),
    P("P09", "Face moisturiser 50 ml", "Daily moisturising cream for adults, sold in a 50 ml jar.", { cosmetic: 1, family: "cosmetic" }),
    P("P10", "Children's sunscreen SPF 50", "Sun protection lotion for children, 100 ml bottle.", { cosmetic: 1, family: "cosmetic" }),
  ];
  // The rule table: product facts + date -> texts and standards.
  const RULES = [
    ["radio", "EU: 2014/53/EU · GB: Radio Equipment Regs 2017 · EN 300 328, EN 301 489-1, EN 301 489-17 (2.4 GHz)"],
    ["radio and internet-connected, from 1 Aug 2025", "EU: Delegated Regulation 2022/30 · EN 18031-1; plus EN 18031-2 if it processes personal data"],
    ["radio and internet-connected", "GB: PSTI security requirements"],
    ["electrical, not radio, mains powered or with a mains charger", "EU: 2014/35/EU · GB: EESR 2016"],
    ["electrical, not radio", "EU: 2014/30/EU · GB: EMC Regs 2016 (for radio equipment, 2014/53/EU covers safety and EMC)"],
    ["electrical", "EU: RoHS 2011/65/EU · GB: RoHS Regs 2012"],
    ["e-bike within the pedal-assist limits", "EU: 2006/42/EC until 19 Jan 2027, Regulation 2023/1230 from 20 Jan 2027 · GB: Supply of Machinery Regs 2008, EAPC Regs 1983 · EN 15194; EN 60335-2-29 for the charger"],
    ["toy", "EU: 2009/48/EC · GB: Toys (Safety) Regs 2011 · EN 71-1, EN 71-2, EN 71-3; EN 62115 and EN 55014-1/-2 if electric"],
    ["battery included", "EU: Regulation 2023/1542 · GB: Batteries Regs 2008"],
    ["cosmetic", "EU: Regulation 1223/2009 · GB: retained 1223/2009 · EN ISO 22716"],
    ["every consumer product", "EU: GPSR 2023/988 · GB: GPSR 2005, as the safety net for what sector texts leave out"],
    ["family: ICT / appliance / generic", "EN 62368-1 / EN 60335-1, EN 60335-2-9, EN 55014-1, EN 55014-2 / EN 61000-6-1, EN 61000-6-3"],
  ];
  function applicable(p, d) {
    const f = p.f, eu = [], gb = [], std = [];
    if (f.radio) { eu.push("RED"); gb.push("UK_RER"); std.push("EN 300 328", "EN 301 489-1", "EN 301 489-17"); }
    if (f.radio && f.internet) { gb.push("UK_PSTI"); if (inForce("RED_CY", d)) { eu.push("RED_CY"); std.push("EN 18031-1"); if (f.personal) std.push("EN 18031-2"); } }
    if (f.electrical && !f.radio && (f.mains || f.charger)) { eu.push("LVD"); gb.push("UK_EESR"); }
    if (f.electrical && !f.radio) { eu.push("EMC"); gb.push("UK_EMC"); }
    if (f.electrical) { eu.push("ROHS"); gb.push("UK_ROHS"); }
    if (f.epac) { eu.push(inForce("MD", d) ? "MD" : "MR"); gb.push("UK_SMSR", "UK_EAPC"); std.push("EN 15194"); }
    if (f.charger) std.push("EN 60335-2-29");
    if (f.toy) { eu.push("TSD"); gb.push("UK_TOYS"); std.push("EN 71-1", "EN 71-2", "EN 71-3"); if (f.electrical) std.push("EN 62115", "EN 55014-1", "EN 55014-2"); }
    if (f.battery) { eu.push("BATT"); gb.push("UK_BATT"); }
    if (f.cosmetic) { eu.push("COS"); gb.push("UK_COS"); std.push("EN ISO 22716"); }
    eu.push("GPSR"); gb.push("UK_GPSR");
    if (f.family === "ict") std.push("EN 62368-1");
    if (f.family === "appliance") std.push("EN 60335-1", "EN 60335-2-9", "EN 55014-1", "EN 55014-2");
    if (f.family === "generic") std.push("EN 61000-6-1", "EN 61000-6-3");
    return { eu, gb, std };
  }
  // ---------- two synthetic assessment versions, each produced on its run date ----------
  const withReqs = (o) => ({ ...o, reqs: o.eu.concat(o.gb).map((t) => ({ req: TEXTS[t][3], src: t })) });
  function version(run, edits) {
    const out = {};
    for (const p of PRODUCTS) { const a = applicable(p, run); out[p.id] = { eu: a.eu.slice(), gb: a.gb.slice(), std: a.std.slice() }; }
    for (const [id, fn] of Object.entries(edits)) fn(out[id]);
    for (const id of Object.keys(out)) out[id] = out[id].reqs ? out[id] : withReqs(out[id]);
    return out;
  }
  const swap = (arr, from, to) => { const i = arr.indexOf(from); if (i >= 0) arr.splice(i, 1, ...to); else arr.push(...to); };
  const drop = (arr, xs) => xs.forEach((x) => { const i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); });
  const VERSIONS = {
    "Assessment v1": { run: "2025-06-01", out: version("2025-06-01", {
      P01: (o) => { swap(o.eu, "RED", ["LVD", "EMC"]); swap(o.gb, "UK_RER", ["UK_EESR", "UK_EMC"]); drop(o.std, ["EN 300 328", "EN 301 489-1", "EN 301 489-17"]); },
      P08: (o) => { drop(o.eu, ["TSD"]); drop(o.gb, ["UK_TOYS"]); drop(o.std, ["EN 71-1", "EN 71-2", "EN 71-3", "EN 62115"]); },
      P05: (o) => { o.eu.push("LVD", "EMC"); },
      P06: (o) => { drop(o.eu, ["LVD"]); drop(o.gb, ["UK_EESR"]); drop(o.std, ["EN 60335-2-29"]); },
      P02: (o) => { Object.assign(o, withReqs(o)); o.reqs.push({ req: "Lock must resist forced opening for 3 minutes", src: "" }, { req: "Low-battery warning before the lock stops working", src: "" }); },
      P10: (o) => { Object.assign(o, withReqs(o)); o.reqs[0].src = ""; },
    }) },
    "Assessment v2": { run: "2025-11-03", out: version("2025-11-03", {
      P05: (o) => { drop(o.eu, ["RED_CY"]); drop(o.std, ["EN 18031-1"]); },
      P06: (o) => { drop(o.eu, ["LVD"]); drop(o.gb, ["UK_EESR"]); drop(o.std, ["EN 60335-2-29"]); },
      P03: (o) => { o.eu.push("RED"); o.gb.push("UK_RER"); },
    }) },
  };
  const CHECK_DATES = [["2025-06-01", "1 June 2025"], ["2025-11-03", "3 November 2025"], ["2027-03-01", "1 March 2027"]];
  // ---------- the checker ----------
  function diff(want, got) { return { miss: want.filter((x) => !got.includes(x)), extra: got.filter((x) => !want.includes(x)) }; }
  // A difference is drift when the text's application changed between the run date and the check date.
  const changed = (t, run, d) => TEXTS[t] ? inForce(t, run) !== inForce(t, d) : (t.startsWith("EN 18031") && inForce("RED_CY", run) !== inForce("RED_CY", d));
  function score(name, d) {
    const V = VERSIONS[name]; const rows = [];
    for (const p of PRODUCTS) {
      const g = applicable(p, d), o = V.out[p.id];
      const parts = { eu: diff(g.eu, o.eu), gb: diff(g.gb, o.gb), std: diff(g.std, o.std) };
      const texts = new Set(o.eu.concat(o.gb)); const unsourced = o.reqs.filter((r) => !r.src || !texts.has(r.src));
      const items = []; for (const k of ["eu", "gb", "std"]) { parts[k].miss.forEach((t) => items.push({ k, t, type: "missing", drift: changed(t, V.run, d) })); parts[k].extra.forEach((t) => items.push({ k, t, type: "extra", drift: changed(t, V.run, d) })); }
      rows.push({ p, g, o, items, unsourced, ok: !items.length && !unsourced.length });
    }
    const all = rows.flatMap((r) => r.items);
    return { rows, ok: rows.filter((r) => r.ok).length, miss: all.filter((x) => x.type === "missing" && !x.drift).length, extra: all.filter((x) => x.type === "extra" && !x.drift).length, drift: all.filter((x) => x.drift).length, unsourced: rows.reduce((s, r) => s + r.unsourced.length, 0), missTexts: all.filter((x) => x.type === "missing" && x.k !== "std").length };
  }
  const nm = (t) => (TEXTS[t] ? TEXTS[t][0] : t);
  let cur = "Assessment v2";
  function render() {
    const d = document.getElementById("cl-date").value || "2025-11-03";
    document.getElementById("cl-tabs").innerHTML = Object.keys(VERSIONS).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${n}">${n} (run ${VERSIONS[n].run})</button>`).join("");
    (document.getElementById("cl-tabs").querySelectorAll("button") || []).forEach((b) => (b.onclick = () => { cur = b.dataset.n; render(); }));
    const s = score(cur, d), V = VERSIONS[cur];
    const other = Object.keys(VERSIONS).filter((n) => n !== cur).map((n) => ({ n, s: score(n, d) }));
    document.getElementById("cl-sum").innerHTML = `
      <div class="card"><div class="label">Products fully right</div><div class="stat">${s.ok}/${PRODUCTS.length}</div><div class="note">${other.map((o) => `${esc(o.n)}: ${o.s.ok}/${PRODUCTS.length}`).join(" · ")}</div></div>
      <div class="card"><div class="label">Missing · extra</div><div class="stat"><span style="color:${s.miss ? "var(--bad)" : "var(--good)"}">${s.miss}</span> · <span style="color:${s.extra ? "var(--warn)" : "var(--good)"}">${s.extra}</span></div><div class="note">Texts and standards, not counting drift. Unsourced requirements: <b>${s.unsourced}</b>.</div></div>
      <div class="card"><div class="label">Drift since the run date</div><div class="stat" style="color:${s.drift ? "var(--bad)" : "var(--good)"}">${s.drift}</div><div class="note">${V.run === d ? "Checked on its own run date." : `Items wrong because a text started or stopped applying between ${V.run} and ${d}.`}</div></div>`;
    const tag = (x) => `<span class="pill ${x.drift ? "info" : x.type === "missing" ? "bad" : "warn"}" style="margin:2px 4px 2px 0">${x.drift ? "drift · " : ""}${x.type} ${esc(nm(x.t))}</span>`;
    document.getElementById("cl-rows").innerHTML = s.rows.map((r) => `<div class="case ${r.ok ? "pass" : "fail"}"><div class="meta">${r.p.id} · ${Object.keys(r.p.f).filter((k) => k !== "family").join(", ")}</div><b>${esc(r.p.title)}</b> <span class="small">${esc(r.p.desc)}</span>
      <div style="margin-top:6px">${r.ok ? '<span class="pill good">matches the label set</span>' : r.items.map(tag).join("") + r.unsourced.map((u) => `<span class="pill bad" style="margin:2px 4px 2px 0">no source: ${esc(u.req)}</span>`).join("")}</div>
      <details style="margin-top:6px"><summary class="small">Label set on ${d}</summary><div class="small" style="margin-top:4px"><b>EU</b> ${r.g.eu.map((t) => esc(nm(t))).join("; ")}<br><b>GB</b> ${r.g.gb.map((t) => esc(nm(t))).join("; ")}<br><b>Standards</b> ${r.g.std.join(", ")}</div></details></div>`).join("");
    const changes = Object.keys(TEXTS).filter((t) => changed(t, V.run, d));
    document.getElementById("cl-drift").innerHTML = changes.length ? changes.map((t) => `<div class="small"><span class="pill info">${inForce(t, d) ? "now applies" : "no longer applies"}</span> ${esc(nm(t))} (${TEXTS[t][1] ? "from " + TEXTS[t][1] : "until " + TEXTS[t][2]}): affects ${s.rows.filter((r) => r.items.some((x) => x.t === t)).map((r) => r.p.id).join(", ") || "no product in this version"}</div>`).join("") : `<div class="small note">No text in the table changes between ${V.run} and ${d}.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("cl-date").innerHTML = CHECK_DATES.map(([v, l]) => `<option value="${v}"${v === "2025-11-03" ? " selected" : ""}>${l}</option>`).join("");
    document.getElementById("cl-date").value = "2025-11-03";
    document.getElementById("cl-date").oninput = render;
    document.getElementById("cl-rules").innerHTML = `<table><tr><th>If the product is</th><th>Then the label set includes</th></tr>${RULES.map(([a, b]) => `<tr><td>${esc(a)}</td><td class="small">${esc(b)}</td></tr>`).join("")}</table>`;
    render();
  });
})();
