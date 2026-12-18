/* NIBRS coding test set (demo). Ten synthetic incident narratives written the way reports are written, each coded
   by hand segment by segment (offense, property, victim, arrestee). A small structural validator and a segment
   scorer run on any coding version and list the narratives that validate but are coded wrong. Every incident,
   person, place and business is invented; incident numbers start with 9. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Code values used here (subset of the public NIBRS code tables).
  const OFF = { "220": "Burglary/Breaking & Entering", "23C": "Shoplifting", "23F": "Theft From Motor Vehicle", "23G": "Theft of Motor Vehicle Parts or Accessories", "23H": "All Other Larceny", "240": "Motor Vehicle Theft",
    "290": "Destruction/Damage/Vandalism of Property", "13A": "Aggravated Assault", "13B": "Simple Assault", "13C": "Intimidation", "35A": "Drug/Narcotic Violations",
    "35B": "Drug Equipment Violations" };
  const LOC = { "07": "Convenience Store", "12": "Grocery/Supermarket", "13": "Highway/Road/Alley/Street/Sidewalk", "18": "Parking/Drop Lot/Garage", "19": "Rental Storage Facility", "20": "Residence/Home", "25": "Other/Unknown" };
  const LOSS = { "1": "None", "2": "Burned", "3": "Counterfeited/Forged", "4": "Destroyed/Damaged/Vandalized", "5": "Recovered", "6": "Seized", "7": "Stolen", "8": "Unknown" };
  const VT = { I: "Individual", B: "Business", F: "Financial Institution", G: "Government", S: "Society/Public", O: "Other", U: "Unknown" };
  const INJ = { N: "None", M: "Apparent Minor Injury" }, WEAP = { "30": "Blunt Object", "40": "Personal Weapons", "99": "None" };
  const ARR = { O: "On-view arrest", S: "Summoned/Cited", T: "Taken into custody" }, DRUG = { E: "Marijuana", L: "Amphetamines/Methamphetamines", U: "Unknown" };
  const ASSAULT = ["13A", "13B", "13C"], SOCIETY = ["35A", "35B"], PROPERTY_OFF = ["220", "23C", "23F", "23G", "23H", "240", "290"];

  const o = (code, ac, loc, x) => ({ code, ac, loc, ...(x || {}) });
  const p = (loss, desc, value, x) => ({ loss, ...(desc ? { desc } : {}), ...(value != null ? { value } : {}), ...(x || {}) });
  const v = (type, offenses, injury) => ({ type, offenses, ...(injury ? { injury } : {}) });

  // Narratives with hand coding. "why" names the trap.
  const CASES = [
    { id: "9-26-0001", tags: ["clean"], narr: "R/P (store loss prevention, Brightmore Grocery #9) reports unk S/1 concealed 3 phone chargers ($36.00 total) in a jacket and exited past the registers without paying. S/1 UTL. Video retained.",
      gold: { offenses: [o("23C", "C", "12")], property: [p("7", "Merchandise", 36)], victims: [v("B", ["23C"])], arrestees: [] } },
    { id: "9-26-0002", tags: ["offense look-alike", "property value"], why: "Entering a garage to take something is burglary even with no force; the value is what the bike is worth now.",
      narr: "R/P states sometime overnight unk S/1 entered the detached garage at R/P's residence through the side door, which R/P left unlocked, and took a mountain bike. No damage to door or frame. R/P paid $1,200 for the bike four years ago; R/P checked listings and similar used bikes sell for about $350.",
      gold: { offenses: [o("220", "C", "20", { entry: "N" })], property: [p("7", "Bicycles", 350)], victims: [v("I", ["220"])], arrestees: [] } },
    { id: "9-26-0003", tags: ["multiple offenses"], why: "Two offenses against the same person; coding only the damage drops the assault.",
      narr: "R/P heard a bang and saw S/1 kick the driver side mirror off R/P's car, parked on the street in front of R/P's house. R/P went out to confront S/1, who pushed R/P to the ground and walked off. R/P declined medical, no injury. Mirror replacement quoted at $220. S/1 UTL.",
      gold: { offenses: [o("290", "C", "13"), o("13B", "C", "13", { weapon: "40" })], property: [p("4", "Vehicle Parts/Accessories", 220)], victims: [v("I", ["13B", "290"], "N")], arrestees: [] } },
    { id: "9-26-0004", tags: ["attempted vs completed"], why: "No entry was made, so the burglary is attempted and nothing was lost.",
      narr: "Mgr of Ostrel Self Storage reports door alarm on unit 9-114 at 0210 hrs. Video shows S/1 working the padlock with bolt cutters; lock held, S/1 left on foot when the alarm sounded. No entry to unit. Tenant responded, confirmed nothing missing. Padlock scratched, still usable.",
      gold: { offenses: [o("220", "A", "19", { entry: "F" })], property: [p("1")], victims: [v("I", ["220"])], arrestees: [] } },
    { id: "9-26-0005", tags: ["offense look-alike"], why: "Swinging a tire iron at someone is aggravated assault even when it misses, and assaults are always coded completed.",
      narr: "Disturbance in the Quellmark Cinema parking lot over a parking space. W/1 states S/1 took a tire iron from a car trunk and swung it at V/1, missing. V/1 stepped back, not injured, no contact. S/1 drove off; W/1 provided partial plate. Follow-up assigned.",
      gold: { offenses: [o("13A", "C", "18", { weapon: "30" })], property: [], victims: [v("I", ["13A"], "N")], arrestees: [] } },
    { id: "9-26-0006", tags: ["drug details", "multiple offenses"], why: "The substance and the pipe are two offenses with their own seized property; the drug type comes from the field test.",
      narr: "Traffic stop for equipment violation. Driver S/1 consented to search. R/O located one clear bag of white crystalline substance in the center console, field test positive for methamphetamine, 3.5 g, and a glass pipe with residue. S/1 arrested on scene and transported.",
      gold: { offenses: [o("35A", "C", "13", { activity: "P" }), o("35B", "C", "13", { activity: "P" })], property: [p("6", "Drugs/Narcotics", null, { drug: "L", qty: 3.5, unit: "GM" }), p("6", "Drug/Narcotic Equipment")], victims: [v("S", ["35A", "35B"])], arrestees: [{ incident: "9-26-0006", offense: "35A", type: "O" }] } },
    { id: "9-26-0007", tags: ["multiple victims"], why: "One act damaged property of two owners: a person and a business.",
      narr: "Graffiti found at 0700 hrs on level 2 of the Tolliver Street parking garage: spray paint on a parked car belonging to R/P1 and on the garage's own office wall. R/P1 estimates $150 to clean the car. Garage operator (Fenmoor Parking LLC) estimates $400 for the wall. No witnesses.",
      gold: { offenses: [o("290", "C", "18")], property: [p("4", "Automobiles", 150), p("4", "Structures - Commercial/Business", 400)], victims: [v("I", ["290"]), v("B", ["290"])], arrestees: [] } },
    { id: "9-26-0008", tags: ["arrest across incidents"], why: "A supplement arrest belongs on the original incident, for the offense coded there.",
      narr: "SUPPLEMENT to 9-26-0002. S/1 identified from a neighbor's doorbell video as the person who entered R/P's garage and took the bike. S/1 taken into custody today at S/1's residence on a warrant for that incident. No new offense.",
      gold: { offenses: [], property: [], victims: [], arrestees: [{ incident: "9-26-0002", offense: "220", type: "T" }] } },
    { id: "9-26-0009", tags: ["location type", "property details"], why: "A driveway is part of the residence, and cash is coded apart from the wallet it was in.",
      narr: "R/P states R/P's car was parked in the driveway of R/P's home overnight, unlocked. In the morning R/P found a laptop ($650) and a wallet ($15) missing from the car. Wallet held $25 cash. No damage to vehicle.",
      gold: { offenses: [o("23F", "C", "20")], property: [p("7", "Computer Hardware/Software", 650), p("7", "Purses/Handbags/Wallets", 15), p("7", "Money", 25)], victims: [v("I", ["23F"])], arrestees: [] } },
    { id: "9-26-0010", tags: ["offense look-alike"], why: "A part taken off the vehicle is theft of motor vehicle parts, not theft from a motor vehicle.",
      narr: "R/P parked pickup in the Haverline Mart lot at 1900 hrs. On return at 2130 hrs R/P found the catalytic converter removed from underneath the truck. Nothing taken from inside the cab. Replacement quoted at $1,100. No video of that row.",
      gold: { offenses: [o("23G", "C", "18")], property: [p("7", "Vehicle Parts/Accessories", 1100)], victims: [v("I", ["23G"])], arrestees: [] } },
  ];

  // Two synthetic coding versions. v2 fixes several v1 mistakes and breaks others.
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const V1 = Object.fromEntries(CASES.map((c) => [c.id, clone(c.gold)])), V2 = Object.fromEntries(CASES.map((c) => [c.id, clone(c.gold)]));
  Object.assign(V1["9-26-0002"], { offenses: [o("23H", "C", "20")], property: [p("7", "Bicycles", 1200)], victims: [v("I", ["23H"])] });
  Object.assign(V1["9-26-0003"], { offenses: [o("290", "C", "13")], victims: [v("I", ["290"])] });
  Object.assign(V1["9-26-0005"], { offenses: [o("13A", "A", "18", { weapon: "30" })] });
  Object.assign(V1["9-26-0006"], { offenses: [o("35A", "C", "13", { activity: "P" })], property: [p("6", "Drugs/Narcotics", null, { drug: "E", qty: 3.5, unit: "GM" })], victims: [v("S", ["35A"])] });
  Object.assign(V1["9-26-0008"], { arrestees: [{ incident: "9-26-0008", offense: "23H", type: "T" }] });
  Object.assign(V1["9-26-0009"], { offenses: [o("23F", "C", "18")], property: [p("7", "Computer Hardware/Software", 650), p("7", "Purses/Handbags/Wallets", 40)] });
  Object.assign(V2["9-26-0004"], { offenses: [o("220", "C", "19", { entry: "F" })] });
  Object.assign(V2["9-26-0007"], { property: [p("4", "Structures - Commercial/Business", 400)], victims: [v("B", ["290"])] });
  Object.assign(V2["9-26-0008"], { arrestees: [{ incident: "9-26-0002", offense: "23H", type: "T" }] });
  Object.assign(V2["9-26-0009"], { offenses: [o("23F", "C", "18")] });
  Object.assign(V2["9-26-0010"], { offenses: [o("23F", "C", "18")], victims: [v("I", ["23F"])] });
  const RELEASES = { "Coding v1 (synthetic)": V1, "Coding v2 (synthetic)": V2 };

  // Structural validator: a small subset of edit-style checks. It reads only the codes, never the narrative.
  function validate(id, k) {
    const e = [], offs = k.offenses || [], props = k.property || [], vics = k.victims || [], arrs = k.arrestees || [], codes = offs.map((x) => x.code);
    if (!offs.length && !(arrs.length && arrs.every((a) => a.incident && a.incident !== id))) e.push("no offense coded, and no arrest for an earlier incident");
    for (const x of offs) {
      if (!OFF[x.code]) e.push(`offense ${x.code}: not a code in this table`);
      if (!["A", "C"].includes(x.ac)) e.push(`offense ${x.code}: attempted/completed must be A or C`);
      if (!LOC[x.loc]) e.push(`offense ${x.code}: location type ${x.loc} not valid`);
      if (ASSAULT.includes(x.code) && x.ac !== "C") e.push(`offense ${x.code}: assault offenses must be coded completed`);
      if (["13A", "13B"].includes(x.code) && !WEAP[x.weapon]) e.push(`${x.code}: weapon/force required`);
      if (x.code === "220" && !["F", "N"].includes(x.entry)) e.push("220: method of entry F or N required");
      if (SOCIETY.includes(x.code) && !x.activity) e.push(`${x.code}: criminal activity required`);
      if (!vics.some((w) => (w.offenses || []).includes(x.code))) e.push(`offense ${x.code}: no victim linked`);
    }
    if (new Set(codes).size !== codes.length) e.push("same offense code entered twice");
    for (const w of vics) {
      if (!VT[w.type]) e.push(`victim type ${w.type} not valid`);
      for (const c of w.offenses || []) if (!codes.includes(c)) e.push(`victim linked to ${c}, which is not an offense in this incident`);
      const soc = (w.offenses || []).some((c) => SOCIETY.includes(c));
      if (soc && w.type !== "S") e.push("drug offenses need victim type S (Society/Public)");
      if (!soc && w.type === "S") e.push("victim type S used for an offense that is not a crime against society");
      if ((w.offenses || []).some((c) => ASSAULT.includes(c) && c !== "13C") && !w.injury) e.push("assault victim: injury code required");
    }
    const propOffs = offs.filter((x) => PROPERTY_OFF.includes(x.code) || SOCIETY.includes(x.code));
    if (propOffs.length && !props.length) e.push("property offense with no property segment");
    if (propOffs.length && propOffs.every((x) => x.ac === "A") && props.some((q) => q.loss !== "1")) e.push("all property offenses attempted: loss type must be 1 (None)");
    for (const q of props) {
      if (!LOSS[q.loss]) e.push(`property loss type ${q.loss} not valid`);
      if (q.loss !== "1" && !q.desc) e.push(`property loss ${q.loss}: description required`);
      if (q.loss === "1" && (q.desc || q.value != null)) e.push("loss type 1 (None) must not carry a description or value");
      if (["3", "4", "7"].includes(q.loss) && !(typeof q.value === "number" && q.value >= 0)) e.push(`${q.desc || "property"}: value required`);
      if (q.desc === "Drugs/Narcotics" && codes.includes("35A") && (!DRUG[q.drug] || !(q.qty > 0) || !q.unit)) e.push("35A drugs: drug type, quantity and unit required");
    }
    for (const a of arrs) {
      if (!/^9-26-\d{4}$/.test(a.incident || "")) e.push("arrestee: incident number missing or malformed");
      if (!OFF[a.offense]) e.push(`arrestee: arrest offense ${a.offense} not valid`);
      if (!ARR[a.type]) e.push(`arrestee: arrest type ${a.type} not valid`);
    }
    return e;
  }

  // Segment scorer: a segment is right only if its set of entries matches the hand coding exactly.
  const KEY = {
    offenses: (x) => [x.code, x.ac, x.loc, x.entry || "", x.weapon || "", x.activity || ""].join("|"),
    property: (x) => [x.loss, x.desc || "", x.value == null ? "" : +x.value, x.drug || "", x.qty == null ? "" : +x.qty, x.unit || ""].join("|"),
    victims: (x) => [x.type, (x.offenses || []).slice().sort().join("+"), x.injury || ""].join("|"),
    arrestees: (x) => [x.incident, x.offense, x.type].join("|"),
  };
  const SEG = [["offenses", "Offense"], ["property", "Property"], ["victims", "Victim"], ["arrestees", "Arrestee"]];
  const SHOW = {
    offenses: (x) => `${x.code} ${OFF[x.code] || "?"} · ${x.ac === "A" ? "attempted" : x.ac === "C" ? "completed" : x.ac} · loc ${x.loc} ${LOC[x.loc] || "?"}${x.entry ? ` · entry ${x.entry === "F" ? "forced" : x.entry === "N" ? "no force" : x.entry}` : ""}${x.weapon ? ` · weapon ${x.weapon} ${WEAP[x.weapon] || ""}` : ""}${x.activity ? ` · activity ${x.activity}` : ""}`,
    property: (x) => `loss ${x.loss} ${LOSS[x.loss] || "?"}${x.desc ? ` · ${x.desc}` : ""}${x.value != null ? ` · $${x.value}` : ""}${x.drug ? ` · drug ${x.drug} ${DRUG[x.drug] || ""} ${x.qty} ${x.unit}` : ""}`,
    victims: (x) => `${x.type} ${VT[x.type] || "?"} · offenses ${(x.offenses || []).join(", ")}${x.injury ? ` · injury ${x.injury} ${INJ[x.injury] || ""}` : ""}`,
    arrestees: (x) => `on incident ${x.incident} · arrest offense ${x.offense} ${OFF[x.offense] || ""} · ${ARR[x.type] || x.type}`,
  };
  function diffSeg(seg, gold, got) {
    const g = (gold || []).map(KEY[seg]), h = (got || []).map(KEY[seg]);
    const miss = (gold || []).filter((x, i) => { const j = h.indexOf(g[i]); if (j < 0) return true; h[j] = null; return false; });
    const g2 = (gold || []).map(KEY[seg]); const extra = (got || []).filter((x) => { const j = g2.indexOf(KEY[seg](x)); if (j < 0) return true; g2[j] = null; return false; });
    return { ok: !miss.length && !extra.length, miss, extra };
  }
  function score(out) {
    const rows = CASES.map((c) => {
      const k = out[c.id] || {}, errs = validate(c.id, k), segs = {};
      SEG.forEach(([s]) => (segs[s] = diffSeg(s, c.gold[s], k[s])));
      const right = SEG.every(([s]) => segs[s].ok);
      return { c, k, errs, segs, right, valid: !errs.length, status: !errs.length ? (right ? "right" : "validates, wrong") : right ? "right, but rejected" : "rejected by validator" };
    });
    const per = SEG.map(([s, label]) => ({ s, label, ok: rows.filter((r) => r.segs[s].ok).length }));
    return { rows, per, n: rows.length, right: rows.filter((r) => r.right && r.valid).length, vw: rows.filter((r) => r.valid && !r.right).length, rej: rows.filter((r) => !r.valid).length };
  }

  const names = Object.keys(RELEASES); let current = names[names.length - 1];
  const $ = (id) => document.getElementById(id);
  const segTable = (r) => `<div class="tablewrap" style="margin-top:8px"><table><tr><th style="width:90px">Segment</th><th>Hand coding</th><th>This version</th></tr>${SEG.map(([s, label]) => {
    const d = r.segs[s]; const gold = r.c.gold[s] || [], got = r.k[s] || [];
    if (!gold.length && !got.length) return "";
    return `<tr><td><b>${label}</b><br>${d.ok ? '<span class="pill good">match</span>' : '<span class="pill bad">differs</span>'}</td><td class="small">${gold.length ? gold.map((x) => `<div class="${d.miss.includes(x) ? "diff-add" : ""}">${esc(SHOW[s](x))}</div>`).join("") : '<span class="note">none</span>'}</td><td class="small">${got.length ? got.map((x) => `<div class="${d.extra.includes(x) ? "diff-del" : ""}">${esc(SHOW[s](x))}</div>`).join("") : '<span class="note">none</span>'}</td></tr>`;
  }).join("")}</table></div>`;
  const caseCard = (r, reg) => `<div class="case ${r.right && r.valid ? "pass" : "fail"}"><div class="meta"><span class="mono">${esc(r.c.id)}</span> · ${r.c.tags.map(esc).join(" · ")} · <span class="pill ${r.right && r.valid ? "good" : r.valid ? "bad" : "warn"}">${esc(r.status)}</span>${reg ? ' <span class="pill bad">newly wrong</span>' : ""}</div>
    <div class="mono small" style="margin:6px 0;white-space:pre-wrap">${esc(r.c.narr)}</div>${r.c.why ? `<div class="note small">Why it is in the set: ${esc(r.c.why)}</div>` : ""}
    ${r.errs.length ? `<div class="small" style="margin-top:6px">${r.errs.map((x) => `<div><span class="pill warn">validator</span> ${esc(x)}</div>`).join("")}</div>` : ""}${segTable(r)}</div>`;

  function run() {
    let out;
    try { out = JSON.parse($("rcz-ta").value); $("rcz-msg").textContent = ""; } catch (e) { $("rcz-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(out), base = current !== names[0] ? score(RELEASES[names[0]]) : null;
    const regIds = base ? s.rows.filter((r, i) => !(r.right && r.valid) && base.rows[i].right && base.rows[i].valid).map((r) => r.c.id) : [];
    const fixed = base ? s.rows.filter((r, i) => r.right && r.valid && !(base.rows[i].right && base.rows[i].valid)).length : 0;
    $("rcz-stats").innerHTML = `
      <div class="card"><div class="label">Narratives coded right</div><div class="stat">${s.right}/${s.n}</div><div class="note">Every segment matches the hand coding and the validator passes.</div></div>
      <div class="card"><div class="label">Validates, but coded wrong</div><div class="stat" style="color:${s.vw ? "var(--bad)" : "var(--good)"}">${s.vw}</div><div class="note">Would go out as a clean submission.</div></div>
      <div class="card"><div class="label">Rejected by the validator</div><div class="stat">${s.rej}</div><div class="note">${base ? `Against ${esc(names[0])}: ${fixed} fixed, ${regIds.length} newly wrong.` : "Caught before submission."}</div></div>`;
    $("rcz-seg").innerHTML = `<div class="label">Segments matching the hand coding, out of ${s.n} narratives</div>${s.per.map((x) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${x.label}</span><span class="mono">${x.ok}/${s.n}</span></div><div class="bar"><span style="width:${Math.round(100 * x.ok / s.n)}%;background:${x.ok === s.n ? "var(--good)" : "var(--accent)"}"></span></div></div>`).join("")}`;
    const vw = s.rows.filter((r) => r.valid && !r.right), rej = s.rows.filter((r) => !r.valid), ok = s.rows.filter((r) => r.valid && r.right);
    $("rcz-list").innerHTML = `<div class="label" style="margin-top:6px">${vw.length ? `Validates but wrong (${vw.length})` : "Nothing validates while wrong"}</div>${vw.map((r) => caseCard(r, regIds.includes(r.c.id))).join("")}
      ${rej.length ? `<div class="label" style="margin-top:14px">Rejected by the validator (${rej.length})</div>${rej.map((r) => caseCard(r, regIds.includes(r.c.id))).join("")}` : ""}
      <details style="margin-top:14px"><summary>Coded right (${ok.length})</summary>${ok.map((r) => caseCard(r, false)).join("")}</details>`;
  }
  function draw() {
    $("rcz-tabs").innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === current || (n === "Paste my own" && current === "__own") ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("rcz-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      current = b.dataset.n === "Paste my own" ? "__own" : b.dataset.n;
      $("rcz-ta").value = JSON.stringify(current === "__own" ? Object.fromEntries(CASES.map((c) => [c.id, { offenses: [], property: [], victims: [], arrestees: [] }])) : RELEASES[current], null, 1);
      draw(); run();
    }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("rcz-codes").innerHTML = [["Offense", OFF], ["Location type", LOC], ["Type of property loss", LOSS], ["Victim type", VT], ["Arrest type", ARR], ["Drug type", DRUG], ["Weapon/force", WEAP], ["Injury", INJ]]
      .map(([t, m]) => `<div class="small" style="margin:4px 0"><b>${t}:</b> ${Object.entries(m).map(([k, x]) => `<span class="mono">${esc(k)}</span> ${esc(x)}`).join(" · ")}</div>`).join("") + '<div class="small note">Entry: F forced, N no force. Criminal activity: P possessing/concealing. Property descriptions are written as text.</div>';
    $("rcz-ta").value = JSON.stringify(RELEASES[current], null, 1);
    $("rcz-go").onclick = run;
    $("rcz-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ note: "Synthetic narratives and hand coding", cases: CASES }, null, 2)], { type: "application/json" })); a.download = "reconero-nibrs-coding-test-set.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    draw(); run();
  });
})();
