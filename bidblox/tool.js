/* Scope extraction test set (demo). A synthetic bid package (four spec sections, three drawing sheets, two addenda),
   the correct scope items per trade worked out by applying the addenda in order, and a scorer that reports every
   missed and extra item per release with the reason. Then three synthetic drywall sub bids are levelled against the
   correct scope and against each release's scope, to show which gaps each release would let through.
   Project, firms and prices are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const norm = (s) => " " + String(s || "").toLowerCase().replace(/[^a-z0-9/.]+/g, " ").replace(/\s+/g, " ") + " ";
  const money = (n) => "$" + n.toLocaleString("en-US");

  const TRADES = ["Drywall", "Painting", "Plumbing", "Electrical", "Concrete"];
  // Every scope item that appears anywhere in the package. `m` = phrases that must all appear for a text to count as this item.
  const ITEMS = {
    d1: { trade: "Drywall", text: "5/8 in. Type X gypsum board at fire-rated partitions", m: ["type x"] },
    d2: { trade: "Drywall", text: "Moisture-resistant gypsum board at toilet room wet walls", m: ["moisture"] },
    d3: { trade: "Drywall", text: "Acoustical sealant at sound-rated partitions", m: ["acoustical sealant"] },
    d4: { trade: "Drywall", text: "Level 4 finish at exposed board", m: ["level 4"] },
    d5: { trade: "Drywall", text: "Level 5 finish at lobby walls L101", m: ["level 5"] },
    d6: { trade: "Drywall", text: "Head-of-wall joint at rated partitions", m: ["head of wall"] },
    d7: { trade: "Drywall", text: "Wood blocking for owner-furnished TVs", m: ["blocking"] },
    p1: { trade: "Painting", text: "Primer and two finish coats on gypsum board", m: ["primer"] },
    p2: { trade: "Painting", text: "Paint exposed piping in the mechanical room", m: ["exposed piping"] },
    p3: { trade: "Painting", text: "Semi-gloss enamel on hollow metal door frames", m: ["door frame"] },
    pX: { trade: "Painting", text: "Epoxy coating at staff restroom walls", m: ["epoxy"] },
    l1: { trade: "Plumbing", text: "Type L copper domestic water piping", m: ["type l ", "copper"] },
    l2: { trade: "Plumbing", text: "1 in. insulation on hot water piping", m: ["insulat"] },
    l3: { trade: "Plumbing", text: "Thermostatic mixing valve at each hand sink", m: ["mixing valve"] },
    l4: { trade: "Plumbing", text: "40 gal electric water heater", m: ["water heater"] },
    e1: { trade: "Electrical", text: "Copper THHN/THWN-2 conductors in EMT", m: ["thhn"] },
    e2: { trade: "Electrical", text: "Recessed outlet at each TV location", m: ["outlet"] },
    e3: { trade: "Electrical", text: "Dedicated 30 A circuit for the water heater", m: ["dedicated", "circuit"] },
    eX: { trade: "Electrical", text: "MC cable for concealed branch circuits", m: ["mc cable"] },
    eN: { trade: "Electrical", text: "Fire alarm devices", m: ["fire alarm"], nic: true },
    c1: { trade: "Concrete", text: "Core drilling at slab penetrations", m: ["core drill"] },
    c2: { trade: "Concrete", text: "4 in. housekeeping pad for the water heater", m: ["housekeeping pad"] },
  };
  // The bid package, in reading order. Addenda add or delete items after the base documents.
  const DOCS = [
    { id: "09 21 16", kind: "spec", title: "Gypsum Board Assemblies", lines: [
      ["2.1 A. 5/8 in. Type X gypsum board at all fire-rated partitions.", ["d1"]],
      ["2.1 B. Moisture-resistant gypsum board at toilet room wet walls.", ["d2"]],
      ["2.2 C. Acoustical sealant at the perimeter of sound-rated partitions.", ["d3"]],
      ["3.4 A. Finish level: Level 4 at all exposed board.", ["d4"]]] },
    { id: "09 91 23", kind: "spec", title: "Interior Painting", lines: [
      ["3.3 A. Gypsum board: one coat primer, two finish coats eggshell.", ["p1"]],
      ["3.3 B. Hollow metal door frames: semi-gloss enamel, two coats.", ["p3"]],
      ["3.3 C. Staff restroom walls: two-component epoxy coating.", ["pX"]]] },
    { id: "22 11 16", kind: "spec", title: "Domestic Water Piping", lines: [
      ["2.1 A. Domestic water piping above grade: Type L copper tube.", ["l1"]],
      ["3.5 A. Insulate hot water supply and return piping, 1 in. thick.", ["l2"]],
      ["3.6 B. Painting of exposed piping in the mechanical room is specified in Section 09 91 23.", ["p2"]],
      ["3.6 C. Core drilling of slab penetrations is by Division 03.", ["c1"]]] },
    { id: "26 05 19", kind: "spec", title: "Low-Voltage Conductors", lines: [
      ["2.1 A. Conductors: copper, THHN/THWN-2, installed in EMT.", ["e1"]],
      ["2.1 B. MC cable is acceptable for concealed branch circuits in partitions.", ["eX"]]] },
    { id: "A-501", kind: "drawing", title: "Partition types, general notes", lines: [
      ["Note 7: Provide a listed head-of-wall joint at all rated partitions.", ["d6"]]] },
    { id: "E-101", kind: "drawing", title: "Power plan, notes", lines: [
      ["Note 3: Owner-furnished TVs in exam rooms. Drywall trade provides wood blocking; electrical provides a recessed outlet at each TV.", ["d7", "e2"]],
      ["Note 5: Fire alarm devices shown for reference only. Not in contract (NIC).", ["eN"]]] },
    { id: "P-201", kind: "drawing", title: "Mechanical room plan", lines: [
      ["Note 2: 40 gal electric water heater on a 4 in. concrete housekeeping pad. Provide a dedicated 30 A circuit.", ["l4", "c2", "e3"]]] },
    { id: "Addendum 1", kind: "addendum", title: "issued before bid day", lines: [
      ["1.3 Section 09 21 16, 3.4 A: Add Level 5 finish at lobby walls L101.", ["d5"], "add"],
      ["1.6 Section 26 05 19, 2.1 B: Delete paragraph. MC cable is not permitted.", ["eX"], "delete"]] },
    { id: "Addendum 2", kind: "addendum", title: "issued three days before bid day", lines: [
      ["2.2 Section 09 91 23, 3.3 C: Delete epoxy coating. Restroom walls receive the standard system.", ["pX"], "delete"],
      ["2.4 Section 22 11 16: Add a thermostatic mixing valve at each hand sink.", ["l3"], "add"]] },
  ];

  // Gold: read the base documents, skip not-in-contract items, then apply each addendum in order.
  const scope = new Set(), why = {};
  for (const d of DOCS) for (const [t, ids, op] of d.lines) for (const id of ids) {
    if (op === "delete") { scope.delete(id); why[id] = `deleted by ${d.id}`; }
    else if (ITEMS[id].nic) why[id] = `not in contract, ${d.id}`;
    else { scope.add(id); if (op === "add") why[id] = `added by ${d.id}`; }
    void t;
  }
  const GOLD = Object.fromEntries(TRADES.map((tr) => [tr, [...scope].filter((id) => ITEMS[id].trade === tr)]));
  const GOLD_N = [...scope].length;
  const hit = (text, id) => ITEMS[id].m.every((p) => norm(text).includes(p));

  // Score one release: {trade: [item text, ...]}. Greedy match inside the trade, then explain every extra.
  function score(rel) {
    const per = {}; let found = 0, missed = 0, extra = 0;
    for (const tr of TRADES) {
      const gold = GOLD[tr], used = new Set(), ex = [];
      for (const text of rel[tr] || []) {
        const g = gold.find((id) => !used.has(id) && hit(text, id));
        if (g) { used.add(g); continue; }
        const dup = gold.find((id) => used.has(id) && hit(text, id));
        const any = Object.keys(ITEMS).find((id) => !gold.includes(id) && hit(text, id));
        let reason = "not in the documents";
        if (dup) reason = "duplicate of an item already listed";
        else if (any && why[any] && !scope.has(any)) reason = why[any];
        else if (any && scope.has(any)) reason = `belongs to ${ITEMS[any].trade}`;
        ex.push({ text, reason });
      }
      const miss = gold.filter((id) => !used.has(id));
      per[tr] = { gold: gold.length, found: used.size, used, miss, ex };
      found += used.size; missed += miss.length; extra += ex.length;
    }
    return { per, found, missed, extra };
  }

  const RELEASES = {
    "Extractor v1 (synthetic)": {
      Drywall: ["5/8 in Type X gypsum board, rated partitions", "Moisture-resistant board at wet walls", "Acoustical sealant at sound-rated partitions", "Level 4 finish at exposed board"],
      Painting: ["Primer and two finish coats on gypsum board", "Semi-gloss enamel at hollow metal door frames", "Epoxy coating at staff restroom walls"],
      Plumbing: ["Type L copper domestic water piping", "Hot water pipe insulation, 1 in.", "Painting of exposed piping in mechanical room", "Core drilling of slab penetrations"],
      Electrical: ["Copper THHN/THWN-2 conductors in EMT", "MC cable for concealed branch circuits"],
      Concrete: [],
    },
    "Extractor v2 (synthetic)": {
      Drywall: ["5/8 in Type X gypsum board, rated partitions", "Moisture-resistant board at wet walls", "Level 4 finish at exposed board", "Level 5 finish at lobby walls (Addendum 1)", "Head-of-wall joint at rated partitions (A-501)", "Wood blocking for TVs (E-101)"],
      Painting: ["Primer and two finish coats on gypsum board", "Semi-gloss enamel at hollow metal door frames", "Paint exposed piping in mechanical room"],
      Plumbing: ["Type L copper domestic water piping", "Hot water pipe insulation, 1 in.", "Thermostatic mixing valve at hand sinks (Addendum 2)", "40 gal electric water heater (P-201)"],
      Electrical: ["Copper THHN/THWN-2 conductors in EMT", "Recessed outlet at each TV", "Dedicated 30 A circuit for water heater", "Fire alarm devices per E-101"],
      Concrete: ["Core drilling of slab penetrations", "4 in. housekeeping pad for water heater"],
    },
  };
  // Three synthetic drywall sub bids: what each one says it includes and excludes.
  const BIDS = [
    { name: "Sub A", price: 182400, inc: ["Type X board at rated partitions", "Moisture-resistant board at wet walls", "Acoustical sealant", "Level 4 finish typical", "Level 5 finish at lobby", "Head-of-wall joints"], exc: ["Blocking by others"] },
    { name: "Sub B", price: 171900, inc: ["Type X board at rated partitions", "Moisture-resistant board at wet walls", "Level 4 finish typical", "Head-of-wall joints", "Wood blocking for TVs"], exc: [] },
    { name: "Sub C", price: 196300, inc: ["Type X board at rated partitions", "Moisture-resistant board at wet walls", "Acoustical sealant", "Level 4 finish typical", "Level 5 finish at lobby", "Head-of-wall joints", "Wood blocking for TVs"], exc: [] },
  ];
  const bidStatus = (b, id) => (b.inc.some((t) => hit(t, id)) ? "in" : b.exc.some((t) => hit(t, id)) ? "out" : "silent");
  function level(rel) {
    const s = score(rel).per.Drywall; let gaps = 0, caught = 0;
    for (const id of GOLD.Drywall) for (const b of BIDS) if (bidStatus(b, id) !== "in") { gaps++; if (s.used.has(id)) caught++; }
    return { gaps, caught, known: s.used };
  }

  let current = Object.keys(RELEASES)[1];
  const $ = (id) => document.getElementById(id);
  function docsHtml() {
    const pill = { spec: "info", drawing: "warn", addendum: "bad" };
    return DOCS.map((d) => `<div class="case"><div class="meta"><span class="pill ${pill[d.kind]}">${d.kind}</span> <b>${d.kind === "spec" ? "Section " : ""}${esc(d.id)}</b> · ${esc(d.title)}</div>${d.lines.map(([t]) => `<div class="small mono">${esc(t)}</div>`).join("")}</div>`).join("");
  }
  function goldHtml() {
    return `<div class="tablewrap"><table><tr><th>Trade</th><th>Correct scope items after both addenda</th></tr>${TRADES.map((tr) => `<tr><td><b>${tr}</b></td><td class="small">${GOLD[tr].map((id) => esc(ITEMS[id].text) + (why[id] ? ` <span class="pill info">${esc(why[id])}</span>` : "")).join("<br>")}</td></tr>`).join("")}</table></div>
      <div class="note" style="margin-top:6px">Left out on purpose: ${Object.keys(why).filter((id) => !scope.has(id)).map((id) => `${esc(ITEMS[id].text)}: ${esc(why[id])}`).join("; ")}.</div>`;
  }
  function render() {
    let rel; const msg = $("bb-msg");
    try { rel = JSON.parse($("bb-ta").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(rel), base = score(RELEASES[Object.keys(RELEASES)[0]]);
    let h = `<div class="grid3"><div class="card"><div class="label">Correct items found</div><div class="stat">${s.found}/${GOLD_N}</div></div>
      <div class="card"><div class="label">Missed items</div><div class="stat" style="color:${s.missed ? "var(--bad)" : "var(--good)"}">${s.missed}</div><div class="note">Each one is a gap no sub bid will be checked for.</div></div>
      <div class="card"><div class="label">Extra items</div><div class="stat" style="color:${s.extra ? "var(--warn)" : "var(--good)"}">${s.extra}</div><div class="note">Deleted, not in contract, or in the wrong trade.</div></div></div>`;
    h += `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Trade</th><th>Found</th><th>Missed</th><th>Extra, and why</th></tr>${TRADES.map((tr) => {
      const p = s.per[tr], bp = base.per[tr];
      const newMiss = p.miss.filter((id) => !bp.miss.includes(id));
      return `<tr><td><b>${tr}</b></td><td class="mono">${p.found}/${p.gold}</td><td class="small">${p.miss.map((id) => `<span class="diff-del">${esc(ITEMS[id].text)}</span>${newMiss.includes(id) ? ' <span class="pill bad">newly missed</span>' : ""}${why[id] ? ` <span class="note">(${esc(why[id])})</span>` : ""}`).join("<br>") || '<span class="pill good">none</span>'}</td><td class="small">${p.ex.map((x) => `${esc(x.text)} <span class="pill warn">${esc(x.reason)}</span>`).join("<br>") || '<span class="pill good">none</span>'}</td></tr>`;
    }).join("")}</table></div>`;
    $("bb-out").innerHTML = h;
    // Levelling view for the drywall package
    const L = level(rel), G = level(Object.fromEntries(TRADES.map((tr) => [tr, GOLD[tr].map((id) => ITEMS[id].text)])));
    const cell = (st) => (st === "in" ? '<span class="pill good">included</span>' : st === "out" ? '<span class="pill bad">excluded</span>' : '<span class="pill warn">silent</span>');
    $("bb-level").innerHTML = `<div class="label">Drywall bids levelled against this release's scope</div>
      <div class="tablewrap"><table><tr><th>Correct scope item</th><th>In this release's scope?</th>${BIDS.map((b) => `<th>${b.name}<br><span class="mono small">${money(b.price)}</span></th>`).join("")}</tr>
      ${GOLD.Drywall.map((id) => `<tr><td class="small">${esc(ITEMS[id].text)}</td><td>${L.known.has(id) ? '<span class="pill good">yes</span>' : '<span class="pill bad">no, gaps here go unseen</span>'}</td>${BIDS.map((b) => { const st = bidStatus(b, id); return `<td style="${st !== "in" && !L.known.has(id) ? "outline:2px solid var(--bad);outline-offset:-2px" : ""}">${cell(st)}</td>`; }).join("")}</tr>`).join("")}</table></div>
      <div class="row" style="margin-top:10px;gap:18px"><div><span class="stat" style="font-size:26px">${L.caught}/${G.gaps}</span> <span class="small">bid gaps this release would flag</span></div><div class="small note">The lowest number, ${BIDS.slice().sort((a, b) => a.price - b.price)[0].name} at ${money(Math.min(...BIDS.map((b) => b.price)))}, is silent on ${GOLD.Drywall.filter((id) => bidStatus(BIDS[1], id) === "silent").length} correct items. Cells outlined in red are gaps a leveller would not see with this release's scope.</div></div>`;
  }
  function tabs() {
    const names = Object.keys(RELEASES);
    $("bb-tabs").innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("bb-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      current = b.dataset.n;
      $("bb-ta").value = JSON.stringify(RELEASES[current] || Object.fromEntries(TRADES.map((t) => [t, []])), null, 1);
      tabs(); render();
    }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("bb-docs").innerHTML = docsHtml(); $("bb-gold").innerHTML = goldHtml();
    $("bb-ta").value = JSON.stringify(RELEASES[current], null, 1);
    $("bb-go").onclick = render; tabs(); render();
  });
})();
