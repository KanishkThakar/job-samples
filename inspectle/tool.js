/* Inspection record checks (demo). A synthetic bakery plant's hygiene rounds and non-conformity register for one quarter,
   with gaps planted on purpose (missing evidence photos, corrective actions without owner or due date, items closed late
   with no extension, findings mapped to the wrong requirement). A rule-based check reads the register as an auditor
   would and flags each gap; its flags are scored against the planted gaps, and the on-time closure rate is recomputed.
   Requirement codes are placeholders invented for this demo, not clause numbers from SQF, IFS or FSSC 22000.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const DAY = 86400000, D0 = Date.UTC(2026, 8, 1), REPORT = Date.UTC(2026, 10, 30);
  const iso = (t) => new Date(t).toISOString().slice(0, 10), days = (a, b) => Math.round((b - a) / DAY);

  // Requirement topics, with keyword rules the check uses to read a finding. Codes are synthetic: SCHEME-XX.
  const TOPICS = [
    { k: "AL", name: "Allergen control", re: /allergen|sesame|walnut|peanut|hazelnut|gluten-free|milk powder/gi },
    { k: "PC", name: "Pest control", re: /moth|larva|rodent|droppings|bait station|insect|flies|mouse|mice|bird/gi },
    { k: "FM", name: "Foreign matter: glass and brittle plastic", re: /glass|brittle plastic|light cover|shatter|chipped|splinter/gi },
    { k: "CS", name: "Cleaning and sanitation", re: /dust|residue|not cleaned|dirty|build-up|grease|crumbs/gi },
    { k: "PH", name: "Personnel hygiene", re: /hairnet|hand ?wash|soap|jewell|beard|gloves|protective clothing/gi },
    { k: "SR", name: "Stock rotation and expiry", re: /best-before|expired|expiry|fifo|out of date|use-by/gi },
    { k: "ME", name: "Maintenance and equipment", re: /leak|loose|rust|worn|bearing|gearbox|hinge|guard/gi },
    { k: "WM", name: "Waste management", re: /waste bin|overfull|waste container|bin lid|rubbish/gi },
  ];
  const TOPIC = Object.fromEntries(TOPICS.map((t) => [t.k, t]));
  const SCHEMES = ["SQF", "IFS", "FSSC"], SCHEME_NAME = { SQF: "SQF", IFS: "IFS Food", FSSC: "FSSC 22000" };
  const AREAS = ["Raw material store", "Dough room", "Ovens", "Cooling", "Packaging", "Dispatch"];
  const TYPES = ["Hygiene walk", "Glass & plastic inspection", "Cleaning & equipment check", "5S & GMP audit"];
  const OWNERS = ["Sanitation lead", "Maintenance planner", "Warehouse lead", "Production supervisor, line 2", "QA technician 1", "Packaging shift lead"];
  const SEV = { critical: 1, major: 7, minor: 21 }; // days allowed to close, by severity (a plant rule, synthetic)

  // Findings (synthetic). [true topic, area index, severity, text, owner index]
  const F = [
    ["PC", 0, "major", "Flour moth larvae in a torn flour bag, bay 3", 2], ["PC", 5, "critical", "Rodent droppings next to pallet 14", 2], ["PC", 1, "minor", "Bait station 7 missing its label", 0], ["PC", 2, "major", "Live moths on the window sill above oven 2", 0], ["PC", 0, "minor", "Bait station 2 moved behind racking", 2], ["PC", 4, "major", "Flies near the packaging line entrance", 0],
    ["FM", 3, "major", "Cracked light cover above cooling rack 4", 1], ["FM", 4, "major", "Brittle plastic scraper with a chipped edge at the bagger", 5], ["FM", 1, "critical", "Glass jar in the dough room, not on the glass register", 3], ["FM", 2, "minor", "Plastic window on oven 1 inspection hatch chipped", 1], ["FM", 4, "minor", "Splinter of brittle plastic from a crate lid on the floor", 5],
    ["CS", 1, "minor", "Flour dust build-up behind mixer 2", 0], ["CS", 3, "major", "Residue on the cooling conveyor after cleaning", 0], ["CS", 3, "minor", "Cooling dust on rack frames", 0], ["CS", 2, "minor", "Grease on the floor at the oven loading point", 0], ["CS", 4, "major", "Crumbs and residue inside the slicer after the cleaning shift", 0], ["CS", 0, "minor", "Flour dust build-up around bait station 4", 0],
    ["PH", 2, "major", "Operator at oven loading without a hairnet", 3], ["PH", 4, "minor", "Hand wash station without soap at the packaging entrance", 0], ["PH", 1, "major", "Jewellery worn at the dough divider", 3], ["PH", 4, "minor", "Visitor in packaging without protective clothing", 4], ["PH", 5, "minor", "Beard snood not worn at dispatch checking table", 5],
    ["SR", 0, "major", "Yeast block past its use-by date in the chiller", 2], ["SR", 0, "minor", "Pallet of sugar without a FIFO label", 2], ["SR", 0, "major", "Sesame seeds past best-before date in the raw material store", 2], ["SR", 5, "minor", "Returned crates stored without date labels, out of date stock mixed in", 2], ["SR", 1, "minor", "Opened margarine with no expiry date written on it", 3],
    ["ME", 2, "major", "Oil leak from the oven conveyor gearbox", 1], ["ME", 4, "critical", "Loose guard on the bread slicer", 1], ["ME", 1, "minor", "Rust on the proofer door hinge", 1], ["ME", 3, "minor", "Worn bearing noise on cooling spiral", 1], ["ME", 5, "minor", "Dock leveller seal worn, gap to outside", 1],
    ["AL", 4, "critical", "Sesame rolls and plain rolls on one tray without separation", 3], ["AL", 1, "major", "Allergen cleaning record missing after the walnut bread run", 4], ["AL", 0, "major", "Hazelnut paste stored above gluten-free flour", 2], ["AL", 4, "minor", "Allergen label printer showing last week's milk powder warning", 5],
    ["WM", 1, "minor", "Overfull waste bin next to the dough room door", 0], ["WM", 5, "minor", "Waste container lid left open at dispatch", 0], ["WM", 3, "minor", "Rubbish bag left on the cooling area floor", 0],
    ["PC", 1, "major", "Door to the dough room propped open during the shift", 3],
  ];

  // Planted gaps, by finding index: evidence (no photo of finding) / closeEvidence (closed with no photo of the fix) /
  // owner / due / overdue (closed after due date, no extension) / topic (mapped to another topic) / scheme (code from another scheme).
  const PLANT = { 2: ["closeEvidence"], 6: ["owner"], 9: ["evidence"], 13: ["overdue"], 17: ["topic:CS"], 20: ["due"], 23: ["closeEvidence", "overdue"], 27: ["scheme"], 30: ["owner", "due"], 33: ["topic:CS"], 26: ["overdue"], 37: ["evidence"], 39: ["topic:WM"], 12: ["topic:FM"], 31: ["closeEvidence"] };
  const GAP = { evidence: "No evidence photo", owner: "CAPA without owner", due: "CAPA without due date", overdue: "Closed late, no extension", mapping: "Wrong requirement" };
  const goldType = (g) => (g === "closeEvidence" || g === "evidence" ? "evidence" : g.startsWith("topic") || g === "scheme" ? "mapping" : g);

  function build(scheme) {
    const r = rng(77); const out = [];
    F.forEach(([topic, area, sev, text, owner], i) => {
      const date = D0 + Math.floor((i * 88) / F.length + r() * 2) * DAY, plant = PLANT[i] || [];
      const due = date + SEV[sev] * DAY; let closed = null, ext = false;
      if (due < REPORT - 3 * DAY || r() < 0.4) closed = date + Math.max(0, Math.floor(r() * SEV[sev])) * DAY;
      if (i === 15 || i === 21) closed = null; // two items left open past their due date (a real backlog, not a records gap)
      if (plant.includes("overdue")) closed = due + (3 + Math.floor(r() * 9)) * DAY;
      if (i === 19) { closed = due + 4 * DAY; ext = true; } // closed late but with a recorded extension: not a gap
      if (closed !== null && closed > REPORT) closed = null;
      let code = `${scheme}-${topic}`;
      const tp = plant.find((g) => g.startsWith("topic:")); if (tp) code = `${scheme}-${tp.slice(6)}`;
      if (plant.includes("scheme")) code = `${SCHEMES[(SCHEMES.indexOf(scheme) + 1) % 3]}-${topic}`;
      out.push({
        id: `NC-9${String(101 + i)}`, date, round: `HR-${String(Math.floor((date - D0) / (7 * DAY)) + 1).padStart(2, "0")}`, area: AREAS[area], type: TYPES[(i + area) % 4], text, sev, topic, code,
        photos: plant.includes("evidence") ? 0 : 1 + Math.floor(r() * 3),
        owner: plant.includes("owner") ? "" : OWNERS[owner], due: plant.includes("due") ? null : due, closed, ext,
        closePhoto: closed !== null && !plant.includes("closeEvidence"), gold: [...new Set(plant.map(goldType))],
      });
    });
    return out;
  }

  // ---------- the check: reads only the register fields an auditor would see ----------
  function readTopic(text) {
    const hits = TOPICS.map((t) => ({ k: t.k, n: (text.match(t.re) || []).length })).filter((h) => h.n).sort((a, b) => b.n - a.n);
    return hits.length ? { k: hits[0].k, tie: hits.length > 1 && hits[1].n === hits[0].n ? hits[1].k : null } : null;
  }
  function check(nc, scheme) {
    const flags = [];
    if (!nc.photos) flags.push({ t: "evidence", why: "No photo attached to the finding." });
    if (nc.closed !== null && !nc.closePhoto) flags.push({ t: "evidence", why: "Closed without a photo of the fix." });
    if (!nc.owner) flags.push({ t: "owner", why: "Corrective action has no owner." });
    if (!nc.due) flags.push({ t: "due", why: "Corrective action has no due date." });
    if (nc.closed !== null && nc.due && nc.closed > nc.due && !nc.ext) flags.push({ t: "overdue", why: `Marked closed ${days(nc.due, nc.closed)} days after the due date, with no extension recorded.` });
    const [sch, k] = nc.code.split("-");
    if (sch !== scheme) flags.push({ t: "mapping", why: `Mapped to a ${SCHEME_NAME[sch]} requirement; the plant is certified to ${SCHEME_NAME[scheme]}.` });
    else { const rt = readTopic(nc.text); if (rt && rt.k !== k && rt.tie !== k) flags.push({ t: "mapping", why: `The text reads as ${TOPIC[rt.k].name}${rt.tie ? " or " + TOPIC[rt.tie].name : ""}; mapped to ${TOPIC[k].name}.` }); }
    return flags;
  }
  function run(scheme) {
    const reg = build(scheme), per = Object.fromEntries(Object.keys(GAP).map((k) => [k, { planted: 0, caught: 0, fp: 0 }]));
    let unread = 0;
    for (const nc of reg) {
      nc.flags = check(nc, scheme); const ft = [...new Set(nc.flags.map((f) => f.t))];
      nc.gold.forEach((g) => { per[g].planted++; if (ft.includes(g)) per[g].caught++; });
      ft.forEach((t) => { if (!nc.gold.includes(t)) per[t].fp++; });
      nc.missed = nc.gold.filter((g) => !ft.includes(g)); nc.fp = ft.filter((t) => !nc.gold.includes(t));
      if (!readTopic(nc.text)) unread++;
    }
    const dueBy = reg.filter((n) => n.due && n.due <= REPORT);
    const reported = dueBy.filter((n) => n.closed !== null).length;
    const onTime = dueBy.filter((n) => n.closed !== null && (n.closed <= n.due || n.ext) && n.closePhoto && n.owner).length;
    return { reg, per, unread, dueBy: dueBy.length, reported, onTime, openLate: reg.filter((n) => n.closed === null && n.due && n.due < REPORT).length, noDue: reg.filter((n) => !n.due).length };
  }

  // ---------- rendering ----------
  function render() {
    const scheme = document.getElementById("in-scheme").value, area = document.getElementById("in-area").value, only = document.getElementById("in-only").checked;
    const R = run(scheme), pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
    const totP = Object.values(R.per).reduce((a, x) => a + x.planted, 0), totC = Object.values(R.per).reduce((a, x) => a + x.caught, 0), totF = Object.values(R.per).reduce((a, x) => a + x.fp, 0);
    const flagged = R.reg.filter((n) => n.flags.length).length;
    document.getElementById("in-stats").innerHTML = `
      <div class="card"><div class="label">Register</div><div class="stat">${R.reg.length} <small>non-conformities from ${new Set(R.reg.map((n) => n.round)).size} weekly rounds</small></div><div class="note">1 Sep to 30 Nov 2026, ${AREAS.length} areas, ${SCHEME_NAME[scheme]} plant.</div></div>
      <div class="card"><div class="label">Records the check flags</div><div class="stat">${flagged} <small>of ${R.reg.length}</small></div><div class="note">${totC} of ${totP} planted gaps caught, ${totF} false flag${totF === 1 ? "" : "s"}.</div></div>
      <div class="card"><div class="label">Closed on time, of ${R.dueBy} items due by 30 Nov</div><div class="stat">${pct(R.onTime, R.dueBy)}% <small>after the check · ${pct(R.reported, R.dueBy)}% as the status field reports</small></div><div class="note">After the check, a closure counts only if it was on time (or extended), has a photo of the fix and an owner. ${R.openLate} still open past due.</div></div>`;
    document.getElementById("in-score").innerHTML = `<table><tr><th>Gap</th><th>Planted</th><th>Caught</th><th>False flags</th></tr>${Object.entries(GAP).map(([k, l]) => `<tr><td>${l}</td><td class="mono">${R.per[k].planted}</td><td class="mono">${R.per[k].caught}</td><td class="mono">${R.per[k].fp}</td></tr>`).join("")}<tr><td><b>All</b></td><td class="mono"><b>${totP}</b></td><td class="mono"><b>${totC}</b></td><td class="mono"><b>${totF}</b></td></tr></table><div class="note" style="margin:6px 10px">${R.unread === 1 ? "1 finding matches" : R.unread + " findings match"} no topic rule, so the check cannot judge ${R.unread === 1 ? "its" : "their"} mapping and leaves ${R.unread === 1 ? "it" : "them"} for a person to read.</div>`;
    const rows = R.reg.filter((n) => (!area || n.area === area) && (!only || n.flags.length || n.missed.length));
    document.getElementById("in-reg").innerHTML = `<table><tr><th>NC</th><th>Finding</th><th>Requirement</th><th>CAPA</th><th>Status</th><th>Check</th></tr>${rows.map((n) => {
      const [sch, k] = n.code.split("-"), st = n.closed !== null ? `closed ${iso(n.closed)}${n.ext ? " (extended)" : ""}<br>${n.closePhoto ? "photo of fix ✓" : '<span style="color:var(--bad)">no photo of fix</span>'}` : n.due && n.due < REPORT ? '<span class="pill warn">open, past due</span>' : "open";
      const fl = n.flags.map((f) => `<div style="margin:2px 0"><span class="pill ${n.gold.includes(f.t) ? "bad" : "warn"}">${GAP[f.t]}</span> <span class="small">${esc(f.why)}${n.gold.includes(f.t) ? "" : " <b>(false flag: not a planted gap)</b>"}</span></div>`).join("") + n.missed.map((g) => `<div style="margin:2px 0"><span class="pill info">missed: ${GAP[g]}</span></div>`).join("");
      return `<tr${n.flags.length ? ' style="background:#fffafa"' : ""}><td class="mono small">${n.id}<br>${iso(n.date)}<br>${n.round}</td><td>${esc(n.text)}<div class="small note">${esc(n.area)} · ${esc(n.type)} · ${n.sev} · ${n.photos} photo${n.photos === 1 ? "" : "s"}</div></td><td class="small"><span class="mono">${esc(n.code)}</span><br>${esc(TOPIC[k].name)}${sch !== scheme ? "" : ""}</td><td class="small">${n.owner ? esc(n.owner) : '<span style="color:var(--bad)">no owner</span>'}<br>${n.due ? "due " + iso(n.due) : '<span style="color:var(--bad)">no due date</span>'}</td><td class="small">${st}</td><td>${fl || '<span class="pill good">ok</span>'}</td></tr>`; }).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("in-scheme").innerHTML = SCHEMES.map((s) => `<option value="${s}"${s === "IFS" ? " selected" : ""}>${SCHEME_NAME[s]}</option>`).join("");
    document.getElementById("in-area").innerHTML = `<option value="">All areas</option>` + AREAS.map((a) => `<option>${esc(a)}</option>`).join("");
    ["in-scheme", "in-area", "in-only"].forEach((id) => (document.getElementById(id).oninput = render));
    render();
  });
})();
