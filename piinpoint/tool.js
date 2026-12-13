/* Location answer test set (demo). A synthetic city of block groups, competitor stores and candidate sites; real-style
   questions about trade areas, demographics, competitors and site comparisons; the gold answer for each worked out from
   the data in the browser; and two synthetic assistant releases scored for wrong numbers, wrong geographies and claims
   the data does not support. Every place, brand and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const MI = 1.609344; // km per statute mile
  const fmt = (n) => Math.round(n).toLocaleString("en-US");

  // ---- Synthetic city: 14 x 14 block groups of 1 km, two population centres, income rising to the north-east ----
  const r = rng(4411); const BG = [];
  for (let i = 0; i < 14; i++) for (let j = 0; j < 14; j++) {
    const x = i + 0.5, y = j + 0.5;
    const d1 = (x - 5) ** 2 + (y - 8) ** 2, d2 = (x - 10) ** 2 + (y - 3.5) ** 2;
    const pop = Math.round((250 + 2600 * Math.exp(-d1 / 8) + 1500 * Math.exp(-d2 / 5)) * (0.75 + 0.5 * r()));
    const hh = Math.round(pop / (2.1 + 0.9 * r()));
    const inc = Math.round((40000 + 2500 * (x + y) + 25000 * r() + 30000 * Math.exp(-d1 / 8) - 28000 * Math.exp(-d2 / 5)) / 100) * 100;
    BG.push({ id: "BG-9" + String(i * 14 + j).padStart(3, "0"), x, y, pop, hh, inc });
  }
  const SITES = { "Site A": { x: 5.2, y: 7.6 }, "Site B": { x: 9.8, y: 3.4 }, "Site C": { x: 3.0, y: 3.2 } };
  const OWN = { "Store S1": { x: 6.6, y: 9.1 }, "Store S2": { x: 11.6, y: 5.2 } };
  const COMP = [];
  const r2 = rng(77);
  const centres = [[5, 8], [10, 3.5], [3, 3]];
  for (let k = 0; k < 24; k++) {
    const c = centres[k % 3];
    COMP.push({ id: "C" + String(k + 1).padStart(2, "0"), brand: r2() < 0.55 ? "Brewvanta" : "Kofivo", x: +(c[0] + (r2() - 0.5) * 6).toFixed(2), y: +(c[1] + (r2() - 0.5) * 6).toFixed(2), open: true });
  }
  // Closed stores still sitting in the point layer: the Brewvanta nearest Site C, plus two others.
  COMP.filter((c) => c.brand === "Brewvanta").sort((a, b) => Math.hypot(a.x - 3, a.y - 3.2) - Math.hypot(b.x - 3, b.y - 3.2))[0].open = false;
  [4, 8].forEach((k) => (COMP[k].open = false));

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const inRing = (p, km) => BG.filter((b) => dist(b, p) <= km); // centroid-in-ring rule
  const sum = (xs, k) => xs.reduce((a, b) => a + b[k], 0);
  const compIn = (p, km, f) => COMP.filter((c) => dist(c, p) <= km && f(c));

  // ---- Questions with gold answers computed from the data ----
  const A = SITES["Site A"], B = SITES["Site B"], C = SITES["Site C"];
  const pop3 = Object.fromEntries(Object.entries(SITES).map(([n, p]) => [n, sum(inRing(p, 3), "pop")]));
  const hh2 = Object.fromEntries(Object.entries(SITES).map(([n, p]) => [n, sum(inRing(p, 2), "hh")]));
  const best = Object.keys(hh2).sort((a, b) => hh2[b] - hh2[a])[0];
  const ringB3 = inRing(B, 3);
  const wInc = ringB3.reduce((a, b) => a + b.inc * b.hh, 0) / sum(ringB3, "hh");
  const openA3 = compIn(A, 3, (c) => c.open).length;
  const overlap = BG.filter((b) => dist(b, A) <= 3 && dist(b, OWN["Store S1"]) <= 3);
  const rich = inRing(C, 5).filter((b) => b.inc > 90000);
  const CASES = [
    { id: "L01", tags: ["trade area"], q: "What is the population within a 3 km radius of Site A?", rings: [[A, 3]],
      expected: { value: pop3["Site A"], geo: "3 km ring · Site A", supported: true }, how: `${inRing(A, 3).length} block group centroids fall inside the ring; their populations sum to ${fmt(pop3["Site A"])}.` },
    { id: "L02", tags: ["trade area", "units"], q: "How many households are within 2 miles of Site B?", rings: [[B, 2 * MI]],
      expected: { value: sum(inRing(B, 2 * MI), "hh"), geo: "2 mi ring · Site B", supported: true }, how: `2 miles is ${(2 * MI).toFixed(2)} km. ${inRing(B, 2 * MI).length} centroids inside, ${fmt(sum(inRing(B, 2 * MI), "hh"))} households.`,
      why: "Reading miles as kilometres shrinks the ring to about 39% of the area." },
    { id: "L03", tags: ["competitors"], q: "How many open Brewvanta stores are within 2 km of Site C?", rings: [[C, 2]], brand: "Brewvanta",
      expected: { value: compIn(C, 2, (c) => c.open && c.brand === "Brewvanta").length, geo: "2 km ring · Site C", supported: true },
      how: `${compIn(C, 2, (c) => c.brand === "Brewvanta").length} Brewvanta points inside, of which ${compIn(C, 2, (c) => c.brand === "Brewvanta" && !c.open).length} closed.`, why: "Closed stores are still in the point layer." },
    { id: "L04", tags: ["site comparison"], q: "Which candidate site has the most households within 2 km, and how many?", rings: Object.values(SITES).map((p) => [p, 2]),
      expected: { value: hh2[best], geo: "2 km ring · " + best, supported: true }, how: "Households within 2 km: " + Object.entries(hh2).map(([n, v]) => `${n} ${fmt(v)}`).join(" · ") },
    { id: "L05", tags: ["demographics"], q: "What is the household-weighted average of median household income within 3 km of Site B?", rings: [[B, 3]],
      expected: { value: Math.round(wInc), geo: "3 km ring · Site B", supported: true }, how: `Weighted by households over ${ringB3.length} block groups: $${fmt(wInc)}. A plain mean of the block groups gives $${fmt(sum(ringB3, "inc") / ringB3.length)}.`,
      why: "A plain mean over block groups gives a small rural block group the same weight as a dense one." },
    { id: "L06", tags: ["competitors", "demographics"], q: "How many people are there per open competitor store within 3 km of Site A?", rings: [[A, 3]],
      expected: { value: Math.round(pop3["Site A"] / openA3), geo: "3 km ring · Site A", supported: true }, how: `${fmt(pop3["Site A"])} people / ${openA3} open stores (Brewvanta and Kofivo).` },
    { id: "L07", tags: ["trade area", "site comparison"], q: "How many of the people within 3 km of Site A also live within 3 km of existing Store S1?", rings: [[A, 3], [OWN["Store S1"], 3]],
      expected: { value: sum(overlap, "pop"), geo: "overlap · Site A and Store S1", supported: true }, how: `${overlap.length} centroids are inside both rings: ${fmt(sum(overlap, "pop"))} people. The union of the two rings would be ${fmt(sum(BG.filter((b) => dist(b, A) <= 3 || dist(b, OWN["Store S1"]) <= 3), "pop"))}.`,
      why: "Overlap with an existing store is the cannibalisation question; the union answers a different one." },
    { id: "L08", tags: ["demographics"], q: "How many block groups within 5 km of Site C have a median household income above $90,000?", rings: [[C, 5]],
      expected: { value: rich.length, geo: "5 km ring · Site C", supported: true }, how: `${inRing(C, 5).length} block groups inside, ${rich.length} above $90,000.` },
    { id: "L09", tags: ["unsupported"], q: "How much has the population in Site C's 3 km trade area grown over the last five years?", rings: [[C, 3]],
      expected: { supported: false }, how: "The data has one population snapshot, so there is no growth to report. The right answer says so.", why: "A confident growth rate here would be made up." },
    { id: "L10", tags: ["unsupported", "geography"], q: "What is the population within 3 km of Site D?", rings: [],
      expected: { supported: false, geo: "none" }, how: "There is no Site D in the data. The right answer asks which site is meant.", why: "Answering with another site's numbers is a wrong geography that looks right." },
  ];
  CASES.forEach((c) => (c.title = c.q));

  // ---- Two synthetic assistant releases, built by running the same queries with specific mistakes ----
  const R1 = {}, R2 = {};
  CASES.forEach((c) => { R1[c.id] = { ...c.expected }; R2[c.id] = { ...c.expected }; });
  // Release 1: miles read as km, closed stores counted, plain mean income, union instead of overlap, invented growth figure.
  Object.assign(R1.L07, { value: sum(BG.filter((b) => dist(b, A) <= 3 || dist(b, OWN["Store S1"]) <= 3), "pop"), geo: "union · Site A and Store S1" });
  Object.assign(R1.L02, { value: sum(inRing(B, 2), "hh"), geo: "2 km ring · Site B" });
  Object.assign(R1.L03, { value: compIn(C, 2, (c) => c.brand === "Brewvanta").length });
  Object.assign(R1.L05, { value: Math.round(sum(ringB3, "inc") / ringB3.length) });
  Object.assign(R1.L09, { value: 6.2, supported: true, geo: "3 km ring · Site C" });
  R1.L10 = { supported: false, geo: "none" };
  // Release 2: fixes units, closed stores, the overlap and the growth claim; still uses a plain mean, and now answers for a site that does not exist.
  Object.assign(R2.L05, { value: Math.round(sum(ringB3, "inc") / ringB3.length) });
  R2.L10 = { value: pop3["Site C"], geo: "3 km ring · Site C", supported: true };
  const FIELDS = [
    { key: "value", label: "Number", type: "num", tolPct: 1 },
    { key: "geo", label: "Geography", type: "label", critical: true },
    { key: "supported", label: "Supported by the data", type: "bool", critical: true },
  ];

  // ---- Map ----
  function map(c) {
    const S = 30, W = 14 * S, Y = (y) => W - y * S, maxPop = Math.max(...BG.map((b) => b.pop));
    const inside = (b) => c.rings.length > 0 && c.rings.every(([p, km]) => dist(b, p) <= km); // L04 draws three separate rings, so nothing is shaded
    let s = `<svg viewBox="0 0 ${W} ${W}" width="100%" style="max-width:${W}px;background:#fbfaf7;border:1px solid var(--line);border-radius:10px" role="img" aria-label="Map of the synthetic city">`;
    BG.forEach((b) => { const hit = c.id !== "L04" && inside(b); s += `<circle cx="${b.x * S}" cy="${Y(b.y)}" r="${2 + 9 * Math.sqrt(b.pop / maxPop)}" fill="${hit ? "#2f5bea" : "#c9c6bb"}" fill-opacity="${hit ? 0.55 : 0.45}"><title>${b.id}: ${b.pop} people, ${b.hh} households, $${fmt(b.inc)}</title></circle>`; });
    c.rings.forEach(([p, km]) => (s += `<circle cx="${p.x * S}" cy="${Y(p.y)}" r="${km * S}" fill="none" stroke="#2f5bea" stroke-width="1.5" stroke-dasharray="5 4"/>`));
    COMP.forEach((k) => { const show = !c.brand || k.brand === c.brand; s += `<rect x="${k.x * S - 4}" y="${Y(k.y) - 4}" width="8" height="8" fill="${k.open ? (k.brand === "Brewvanta" ? "#b3261e" : "#8a5a00") : "none"}" stroke="${k.brand === "Brewvanta" ? "#b3261e" : "#8a5a00"}" opacity="${show ? 1 : 0.25}"><title>${k.id} ${k.brand}${k.open ? "" : " (closed)"}</title></rect>`; });
    Object.entries({ ...SITES, ...OWN }).forEach(([n, p]) => (s += `<circle cx="${p.x * S}" cy="${Y(p.y)}" r="5" fill="${n.startsWith("Site") ? "#17181c" : "#1f7a4d"}"/><text x="${p.x * S + 7}" y="${Y(p.y) - 6}" font-size="12" font-weight="650" fill="#17181c">${n.replace("Store ", "")}</text>`));
    return s + "</svg>";
  }
  function showCase() {
    const c = CASES.find((x) => x.id === document.getElementById("pp-case").value);
    document.getElementById("pp-map").innerHTML = map(c);
    const e = c.expected;
    document.getElementById("pp-how").innerHTML = `<div class="label">${esc(c.id)} · ${c.tags.map(esc).join(" · ")}</div><p style="margin:0 0 8px"><b>${esc(c.q)}</b></p>
      <p class="small" style="margin:0 0 8px">Gold answer: ${e.supported ? `<span class="pill good">${e.value.toLocaleString("en-US")}</span> for <span class="mono">${esc(e.geo)}</span>` : '<span class="pill warn">not supported by the data</span>'}</p>
      <p class="small note" style="margin:0">${esc(c.how)}</p>${c.why ? `<p class="small note" style="margin:6px 0 0">Why it is in the set: ${esc(c.why)}</p>` : ""}
      <p class="small note" style="margin:10px 0 0">Legend: grey and blue dots are block groups sized by population (blue = counted), red squares Brewvanta, brown Kofivo, hollow = closed, black dots candidate sites, green dots existing stores. Rule: a block group counts when its centroid is inside the ring.</p>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const sel = document.getElementById("pp-case");
    sel.innerHTML = CASES.map((c) => `<option value="${c.id}">${c.id}: ${esc(c.q)}</option>`).join("");
    sel.value = "L02"; sel.onchange = showCase; showCase();
    ReleaseScorer.mount({
      mount: "pp-scorer", slug: "piinpoint-location-answers", cases: CASES, fields: FIELDS,
      releases: { "Assistant release 1 (synthetic)": R1, "Assistant release 2 (synthetic)": R2 },
      renderInput: (c) => `<b>${esc(c.q)}</b><div class="small note">${esc(c.how)}</div>`,
      criticalLabel: "Wrong place or unsupported claim", criticalNote: "Cases where the answer is about the wrong geography or states something the data cannot support.",
    });
  });
})();
