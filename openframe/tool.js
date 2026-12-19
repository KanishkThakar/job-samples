/* Certification evidence check test set (demo). Synthetic project folders for three invented buildings, with EPDs,
   data sheets and energy calculations filed under placeholder criteria, an order log per project, and problems
   planted on purpose. Each criterion is marked by hand as documented, partly documented or missing, with the
   documents that prove it and the filings a specialist should look at. Two checking versions run as code and are
   scored on correct calls, criteria wrongly passed and flags missed. The criteria are invented placeholders, not the
   wording of any certification scheme. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TODAY = "2026-12-19";
  const PHASES = ["Concept design", "Detailed design", "Construction", "Handover"];

  // Placeholder criteria (invented for this demo). Each has evidence slots: the product group it needs, the document
  // types that count, and the placeholder limits a document must meet.
  const CRIT = {
    "PH-ENV-1": { name: "Life-cycle carbon evidence", req: "An EPD for concrete, reinforcement steel and insulation, valid on the order date, for the ordered product, with GWP per m\u00B3 (concrete), per kg (steel) and per kg (insulation).",
      slots: [{ g: "concrete", types: ["EPD"], unit: "m3" }, { g: "steel", types: ["EPD"], unit: "kg" }, { g: "insulation", types: ["EPD"], unit: "kg" }] },
    "PH-ENV-2": { name: "Operational energy", req: "An energy calculation from the detailed design phase or later, with calculated demand at or under the project's placeholder limit.",
      slots: [{ g: "energy", types: ["Energy calculation"], limit: true }] },
    "PH-HEA-1": { name: "Low-emission interior products", req: "A data sheet or EPD showing placeholder emission class A for the floor covering and the wall paint that were ordered.",
      slots: [{ g: "floor", types: ["Data sheet", "EPD"], emission: "A" }, { g: "paint", types: ["Data sheet", "EPD"], emission: "A" }] },
    "PH-RES-1": { name: "Water-saving fittings", req: "Data sheets for the ordered taps (at most 6 L/min) and shower heads (at most 9 L/min).",
      slots: [{ g: "taps", types: ["Data sheet"], max: 6 }, { g: "showers", types: ["Data sheet"], max: 9 }] },
    "PH-RES-2": { name: "Certified timber", req: "A chain-of-custody certificate for the timber supplier, valid on the delivery date.",
      slots: [{ g: "timber", types: ["Certificate"] }] },
  };
  const PROJECTS = [
    { id: "A", name: "Kajhuset offices", kind: "new build", phase: "Construction", limit: 45, crit: ["PH-ENV-1", "PH-ENV-2", "PH-HEA-1", "PH-RES-1"],
      orders: { concrete: ["C30/37 ready-mix", "2026-05-12"], steel: ["B500B rebar", "2026-05-20"], insulation: ["Mineral wool slab 190 mm", "2026-08-03"], floor: ["Linoleum Sand 2.5 mm", "2026-09-01"], paint: ["Wall paint Matt 5", "2026-09-15"], taps: ["Str\u00F8m 200 Eco", "2026-09-20"], showers: ["Regn 9 shower head", "2026-09-20"] } },
    { id: "B", name: "L\u00E6rkeg\u00E5rden housing", kind: "renovation", phase: "Handover", limit: 60, crit: ["PH-ENV-1", "PH-ENV-2", "PH-RES-2", "PH-RES-1"],
      orders: { concrete: ["C25/30 ready-mix", "2025-10-02"], steel: ["B500A mesh", "2025-10-20"], insulation: ["Mineral wool batt 195 mm", "2025-11-14"], taps: ["Str\u00F8m 100 Eco", "2025-12-01"], showers: ["Regn 7 shower head", "2025-12-01"], timber: ["Spruce cladding", "2025-11-20"] } },
    { id: "C", name: "Strandparken sports hall", kind: "renovation", phase: "Detailed design", limit: 45, crit: ["PH-ENV-1", "PH-ENV-2", "PH-HEA-1"],
      orders: { concrete: ["C35/45 ready-mix", "2025-04-10"], steel: ["B500B rebar", "2025-04-22"], insulation: ["PIR board 120 mm", "2025-06-02"], floor: ["Sports vinyl 6 mm", "2025-07-01"], paint: ["Wall paint Matt 10", "2025-07-01"] } },
  ];
  // Project folders. range = a product-family EPD that covers a thickness range; filed = criteria it is filed under.
  const D = (id, p, type, g, product, extra, filed) => Object.assign({ id, p, type, g, product, filed }, extra);
  const DOCS = [
    D("D-A01", "A", "EPD", "concrete", "C30/37 ready-mix", { until: "2029-01-31", unit: "m3", gwp: 245 }, ["PH-ENV-1", "PH-HEA-1"]),
    D("D-A02", "A", "EPD", "steel", "B500B rebar", { until: "2028-06-30", unit: "kg", gwp: 0.72 }, ["PH-ENV-1"]),
    D("D-A03", "A", "EPD", "insulation", "Mineral wool slab 190 mm", { until: "2030-03-31", unit: "m2", gwp: 4.1 }, ["PH-ENV-1"]),
    D("D-A04", "A", "Energy calculation", "energy", "Energy calculation rev A", { phase: "Concept design", value: 43 }, ["PH-ENV-2"]),
    D("D-A05", "A", "Data sheet", "floor", "Linoleum Sand 2.5 mm", { emission: "A" }, ["PH-HEA-1"]),
    D("D-A06", "A", "Data sheet", "taps", "Str\u00F8m 200", { value: 8 }, ["PH-RES-1"]),
    D("D-A07", "A", "Data sheet", "showers", "Regn 9 shower head", { value: 8.5 }, ["PH-RES-1"]),
    D("D-B01", "B", "EPD", "concrete", "C25/30 ready-mix", { until: "2026-03-31", unit: "m3", gwp: 231 }, ["PH-ENV-1"]),
    D("D-B02", "B", "EPD", "steel", "B500A mesh", { until: "2028-12-31", unit: "kg", gwp: 0.81 }, ["PH-ENV-1"]),
    D("D-B03", "B", "EPD", "insulation", "Mineral wool batt 95 to 245 mm", { until: "2029-05-31", unit: "kg", gwp: 1.2, range: ["Mineral wool batt", 95, 245] }, ["PH-ENV-1"]),
    D("D-B04", "B", "Energy calculation", "energy", "Energy calculation rev C", { phase: "Detailed design", value: 52 }, ["PH-ENV-2"]),
    D("D-B05", "B", "Data sheet", "taps", "Str\u00F8m 100 Eco", { value: 5 }, ["PH-RES-1"]),
    D("D-B06", "B", "Data sheet", "showers", "Regn 7 shower head", { value: 7 }, ["PH-RES-1"]),
    D("D-C01", "C", "EPD", "concrete", "C35/45 ready-mix", { until: "2025-01-31", unit: "m3", gwp: 262 }, ["PH-ENV-1"]),
    D("D-C02", "C", "EPD", "steel", "B500B rebar", { until: "2028-06-30", unit: "kg", gwp: 0.72 }, ["PH-ENV-1"]),
    D("D-C03", "C", "EPD", "insulation", "PIR board 120 mm", { until: "2027-09-30", unit: "kg", gwp: 3.6 }, ["PH-ENV-1"]),
    D("D-C04", "C", "Energy calculation", "energy", "Energy calculation rev A", { phase: "Concept design", value: 49 }, ["PH-ENV-2"]),
    D("D-C05", "C", "Energy calculation", "energy", "Energy calculation rev B", { phase: "Detailed design", value: 41 }, ["PH-ENV-2"]),
    D("D-C06", "C", "Data sheet", "floor", "Sports vinyl 6 mm", { emission: "A" }, ["PH-HEA-1"]),
    D("D-C07", "C", "Data sheet", "paint", "Wall paint Matt 10", { emission: "A" }, ["PH-HEA-1"]),
  ];
  // Hand labels per criterion: status, the documents that prove it, the filings to flag for a specialist, and why.
  const GOLD = {
    "A|PH-ENV-1": { status: "partly", proof: ["D-A01", "D-A02"], flags: ["D-A03@PH-ENV-1"], why: "Insulation EPD gives GWP per m\u00B2; the criterion wants per kg." },
    "A|PH-ENV-2": { status: "partly", proof: [], flags: ["D-A04@PH-ENV-2"], why: "Only calculation on file is from concept design." },
    "A|PH-HEA-1": { status: "partly", proof: ["D-A05"], flags: ["D-A01@PH-HEA-1"], why: "The concrete EPD is filed here too; nothing covers the wall paint." },
    "A|PH-RES-1": { status: "partly", proof: ["D-A07"], flags: ["D-A06@PH-RES-1"], why: "Tap data sheet is for Str\u00F8m 200 (8 L/min), not the Str\u00F8m 200 Eco that was ordered." },
    "B|PH-ENV-1": { status: "documented", proof: ["D-B01", "D-B02", "D-B03"], flags: [], why: "Looks wrong, is valid: the concrete EPD has expired today but was valid on the order date, and the insulation EPD covers 95 to 245 mm, which includes the 195 mm ordered." },
    "B|PH-ENV-2": { status: "documented", proof: ["D-B04"], flags: [], why: "" },
    "B|PH-RES-2": { status: "missing", proof: [], flags: [], why: "Nothing filed." },
    "B|PH-RES-1": { status: "documented", proof: ["D-B05", "D-B06"], flags: [], why: "" },
    "C|PH-ENV-1": { status: "partly", proof: ["D-C02", "D-C03"], flags: ["D-C01@PH-ENV-1"], why: "Concrete EPD expired on 2025-01-31, before the order on 2025-04-10." },
    "C|PH-ENV-2": { status: "documented", proof: ["D-C05"], flags: [], why: "Rev A is from an earlier phase, but rev B covers the criterion." },
    "C|PH-HEA-1": { status: "documented", proof: ["D-C06", "D-C07"], flags: [], why: "" },
  };

  // Checker. opts.validOn: "order" (validity on the order date) or "today"; opts.family: accept product-family EPDs
  // that cover the ordered size; opts.deep: false means a presence check (right type filed, nothing else).
  function problems(doc, slot, P, opts) {
    const out = []; const [ordered, date] = P.orders[slot.g] || ["", ""];
    if (!slot.types.includes(doc.type)) out.push(`${doc.type} does not count here`);
    if (doc.range && opts.family) { const m = /(\d+) mm/.exec(ordered); if (!(ordered.startsWith(doc.range[0]) && m && +m[1] >= doc.range[1] && +m[1] <= doc.range[2])) out.push(`does not cover ${ordered}`); }
    else if (doc.g !== "energy" && doc.product !== ordered) out.push(`is for ${doc.product}, ${ordered} was ordered`);
    if (doc.until) { const on = opts.validOn === "today" ? TODAY : date; if (doc.until < on) out.push(`expired ${doc.until}, before ${opts.validOn === "today" ? "today" : "the order on " + date}`); }
    if (slot.unit && doc.unit !== slot.unit) out.push(`GWP per ${doc.unit.replace("m2", "m\u00B2").replace("m3", "m\u00B3")}, criterion wants per ${slot.unit.replace("m3", "m\u00B3")}`);
    if (doc.phase && PHASES.indexOf(doc.phase) < PHASES.indexOf("Detailed design")) out.push(`from ${doc.phase.toLowerCase()}`);
    if (slot.limit && doc.value > P.limit) out.push(`${doc.value} is over the limit of ${P.limit}`);
    if (slot.max && doc.value > slot.max) out.push(`${doc.value} L/min is over ${slot.max}`);
    if (slot.emission && doc.emission !== slot.emission) out.push("emission class not shown");
    return out;
  }
  function check(opts) {
    const crit = {}, flags = [], notes = {};
    PROJECTS.forEach((P) => P.crit.forEach((cid) => {
      const C = CRIT[cid], filed = DOCS.filter((d) => d.p === P.id && d.filed.includes(cid)), key = `${P.id}|${cid}`;
      const proof = [], why = [];
      if (!opts.deep) {
        const free = C.slots.slice();
        filed.forEach((d) => { const i = free.findIndex((s) => s.types.includes(d.type)); if (i >= 0) { free.splice(i, 1); proof.push(d.id); } });
        crit[key] = { status: !filed.length ? "missing" : free.length ? "partly" : "documented", proof }; return;
      }
      C.slots.forEach((slot) => {
        const cands = filed.filter((d) => d.g === slot.g).map((d) => ({ d, pr: problems(d, slot, P, opts) }));
        const good = cands.find((c) => !c.pr.length);
        if (good) proof.push(good.d.id);
        else cands.forEach((c) => { flags.push(`${c.d.id}@${cid}`); why.push(`${c.d.id} ${c.pr.join("; ")}`); });
      });
      filed.filter((d) => !C.slots.some((s) => s.g === d.g)).forEach((d) => { flags.push(`${d.id}@${cid}`); why.push(`${d.id} (${d.g}) is filed here but proves nothing in this criterion`); });
      crit[key] = { status: !filed.length ? "missing" : proof.length === C.slots.length ? "documented" : "partly", proof }; notes[key] = why;
    }));
    return { criteria: crit, flags, notes };
  }
  const RUNS = {
    "Check v1 (synthetic: right type filed per slot)": check({ deep: false }),
    "Check v2 (synthetic: validity today, exact product names)": check({ deep: true, validOn: "today", family: false }),
  };
  const REFERENCE = check({ deep: true, validOn: "order", family: true });
  const RELEASES = Object.fromEntries(Object.entries(RUNS).map(([n, r]) => [n, { criteria: r.criteria, flags: r.flags }]));

  function score(rel) {
    const rows = Object.entries(GOLD).map(([k, g]) => {
      const o = (rel.criteria || {})[k] || {}; const st = o.status || "(none)";
      return { k, g, o, st, ok: st === g.status, wronglyPassed: st === "documented" && g.status !== "documented", tooStrict: g.status === "documented" && st !== "documented" };
    });
    const flags = new Set((rel.flags || []).map(String)), goldFlags = Object.values(GOLD).flatMap((g) => g.flags);
    return { rows, ok: rows.filter((r) => r.ok).length, passed: rows.filter((r) => r.wronglyPassed).length, strict: rows.filter((r) => r.tooStrict).length,
      missedFlags: goldFlags.filter((f) => !flags.has(f)), falseFlags: [...flags].filter((f) => !goldFlags.includes(f)), goldFlags };
  }

  const STC = { documented: ["var(--good-soft)", "var(--good)"], partly: ["var(--warn-soft)", "var(--warn)"], missing: ["var(--bad-soft)", "var(--bad)"] };
  const label = (s) => (s === "partly" ? "partly documented" : s);
  function render(s, notes) {
    const card = (l, v, n, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${n}</div></div>`;
    let h = `<div class="ofr-stats">
      ${card("Correct criterion calls", `${s.ok}/${s.rows.length}`, `${s.strict} documented criteria held back`, s.ok < s.rows.length)}
      ${card("Criteria wrongly passed", s.passed, "marked documented when they are not", s.passed > 0)}
      ${card("Filings it should have flagged", `${s.missedFlags.length}/${s.goldFlags.length}`, "missed, for a specialist to look at", s.missedFlags.length > 0)}
      ${card("Filings flagged that were fine", s.falseFlags.length, s.falseFlags.length ? esc(s.falseFlags.join(", ")) : "no extra work for the specialist", s.falseFlags.length > 0)}
    </div>`;
    h += `<div class="grid3" style="margin-top:14px">${PROJECTS.map((P) => `<div class="card"><div class="label">${esc(P.name)}</div><div class="note small">${esc(P.kind)} · phase: ${esc(P.phase)} · energy limit ${P.limit} kWh/m\u00B2 per year (placeholder)</div>${P.crit.map((cid) => {
      const r = s.rows.find((x) => x.k === `${P.id}|${cid}`), [bg, fg] = STC[r.st] || ["#eef1f6", "#5d6170"], n = (notes && notes[r.k]) || [];
      return `<div style="background:${bg};border-radius:9px;padding:8px 10px;margin-top:8px"><div class="row" style="justify-content:space-between"><span class="small"><span class="mono">${cid}</span> ${esc(CRIT[cid].name)}</span><span class="small" style="color:${fg};font-weight:650">${esc(label(r.st))}</span></div>
        ${r.ok ? "" : `<div class="small"><span class="pill ${r.wronglyPassed ? "bad" : "warn"}">hand label: ${esc(label(r.g.status))}</span></div>`}
        <div class="note small">Proof: ${(r.o.proof || []).length ? esc(r.o.proof.join(", ")) : "none"}${r.ok && (r.o.proof || []).join() !== r.g.proof.join() ? ` (hand label: ${esc(r.g.proof.join(", ") || "none")})` : ""}</div>
        ${n.map((x) => `<div class="note small">\u2022 ${esc(x)}</div>`).join("")}${!r.ok && r.g.why ? `<div class="note small"><i>${esc(r.g.why)}</i></div>` : ""}</div>`;
    }).join("")}</div>`).join("")}</div>`;
    return h;
  }
  function folders() {
    return PROJECTS.map((P) => `<div class="case"><div class="meta"><b>${esc(P.name)}</b> · ${esc(P.kind)} · ${esc(P.phase)} · order log: ${Object.entries(P.orders).map(([g, [v, d]]) => `${g} ${esc(v)} (${d})`).join(" · ")}</div><div class="tablewrap" style="margin-top:6px"><table><tr><th>Doc</th><th>Type</th><th>Product</th><th>Details</th><th>Filed under</th></tr>${DOCS.filter((d) => d.p === P.id).map((d) => `<tr><td class="mono small">${d.id}</td><td class="small">${esc(d.type)}</td><td class="small">${esc(d.product)}</td><td class="small mono">${[d.until ? "valid until " + d.until : "", d.unit ? `GWP ${d.gwp} kg CO\u2082e per ${d.unit.replace("m2", "m\u00B2").replace("m3", "m\u00B3")}` : "", d.phase ? d.phase : "", d.value != null ? (d.g === "energy" ? d.value + " kWh/m\u00B2 per year" : d.value + " L/min") : "", d.emission ? "emission class " + d.emission : ""].filter(Boolean).map(esc).join(" · ")}</td><td class="small mono">${d.filed.join(", ")}</td></tr>`).join("")}</table></div></div>`).join("")
      + `<div class="case"><div class="meta">Placeholder criteria (invented for this demo, not the wording of any certification scheme)</div>${Object.entries(CRIT).map(([id, C]) => `<div class="small"><span class="mono">${id}</span> <b>${esc(C.name)}</b>: ${esc(C.req)}</div>`).join("")}</div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(RELEASES); let cur = names[1];
    $("ofr-folders").innerHTML = folders();
    const run = () => {
      let rel; try { rel = JSON.parse($("ofr-ta").value); if (!rel || typeof rel !== "object" || !rel.criteria) throw new Error("expected an object with \"criteria\" and \"flags\""); $("ofr-msg").textContent = ""; }
      catch (e) { $("ofr-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
      $("ofr-out").innerHTML = render(score(rel), cur in RUNS ? RUNS[cur].notes : null);
    };
    const tabs = () => { $("ofr-tabs").innerHTML = names.concat(["Paste my own"]).map((n, i) => `<button data-i="${i}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); };
    $("ofr-tabs").onclick = (e) => {
      const b = e.target.closest ? e.target.closest("button") : null; if (!b) return; const i = +b.dataset.i;
      cur = i < names.length ? names[i] : "Paste my own";
      $("ofr-ta").value = JSON.stringify(i < names.length ? RELEASES[cur] : { criteria: Object.fromEntries(Object.keys(GOLD).map((k) => [k, { status: "", proof: [] }])), flags: [] }, null, 1);
      tabs(); run();
    };
    $("ofr-go").onclick = () => { cur = "edited"; tabs(); run(); };
    $("ofr-ta").value = JSON.stringify(RELEASES[cur], null, 1); tabs(); run();
  });
  void REFERENCE;
})();
