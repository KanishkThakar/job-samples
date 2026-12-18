/* Indoor route and search test set (demo). Two synthetic multi-floor venues built as routing graphs (corridors,
   doors, a skybridge, stairs, lifts, escalators), map versions with errors planted on purpose, a router that runs
   on each map version, a validator that replays every route against the surveyed venue, and search checks that
   compare each search version with the place a visitor actually needs. Venues, places and distances are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const COST = { stairs: 15, lift: 25, escalator: 12 };           // metre-equivalents per floor hop
  const VERT = { stairs: 1, lift: 1, escalator: 1 };
  const nid = (b, f, x) => `${b}${f}@${x}`;

  // Surveyed venue = what is true on site today. Map versions differ from it by these flags.
  const TRUTH = { groundDoorOneWay: true, liftBMainOpen: false, a2Linked: true, bridgeStepFree: true, escUpOneWay: true, parkingLiftStop: true };
  const MAPS = {
    "Map v1 (first import)": { groundDoorOneWay: false, liftBMainOpen: true, a2Linked: false, bridgeStepFree: false, escUpOneWay: false, parkingLiftStop: true },
    "Map v2 (re-import)": { groundDoorOneWay: true, liftBMainOpen: true, a2Linked: true, bridgeStepFree: true, escUpOneWay: true, parkingLiftStop: false },
    "Surveyed venue (truth)": TRUTH,
  };
  const PLANTED = [
    ["groundDoorOneWay", "Ground-floor security door from building B to A is exit-only (one way, B to A)"],
    ["liftBMainOpen", "Main lift in building B is out of service"],
    ["a2Linked", "Floor 2 of building A connects to the stairs and lift"],
    ["bridgeStepFree", "Floor 1 skybridge is a ramp, so it is step-free"],
    ["escUpOneWay", "Mall escalator at 60 m runs up only"],
    ["parkingLiftStop", "Mall lift stops at the car park level"],
  ];

  // Places a visitor can route to or search for. syn = what people type.
  const POIS = [
    { id: "c-main", v: "campus", name: "Main entrance", at: ["A", 0, 0], syn: ["exit", "entrance"] },
    { id: "c-wardB", v: "campus", name: "Ward entrance B", at: ["B", 0, 200], syn: ["entrance"] },
    { id: "c-toiB0", v: "campus", name: "Toilets", at: ["B", 0, 190], syn: ["toilets", "wc", "restroom"] },
    { id: "c-rest", v: "campus", name: "Restroom", at: ["A", 1, 30], syn: ["toilets", "wc"] },
    { id: "c-awc", v: "campus", name: "Accessible WC", at: ["A", 2, 40], syn: ["toilets", "accessible toilet"] },
    { id: "c-cafe", v: "campus", name: "Café Lumo", at: ["A", 0, 45], syn: ["cafe", "coffee"] },
    { id: "c-coffee", v: "campus", name: "Coffee corner", at: ["A", 2, 75], syn: ["cafe", "coffee"] },
    { id: "c-rad", v: "campus", name: "Radiology reception", at: ["B", 2, 150], syn: ["x-ray", "imaging", "radiology"] },
    { id: "c-physio", v: "campus", name: "Physiotherapy", at: ["A", 2, 10], syn: ["physio", "rehabilitation"] },
    { id: "c-pharm", v: "campus", name: "Pharmacy", at: ["B", 0, 160], syn: ["medicines"] },
    { id: "m-exit", v: "mall", name: "Main exit", at: ["M", 0, 0], syn: ["exit", "entrance"] },
    { id: "m-park", v: "mall", name: "Car park P1", at: ["M", -1, 30], syn: ["parking", "car"] },
    { id: "m-pay1", v: "mall", name: "Pay station west", at: ["M", -1, 10], syn: ["parking payment", "pay parking", "ticket machine"] },
    { id: "m-pay2", v: "mall", name: "Pay station east", at: ["M", -1, 140], syn: ["parking payment", "pay parking", "ticket machine"] },
    { id: "m-food", v: "mall", name: "Food court", at: ["M", 1, 70], syn: ["food", "restaurants"] },
    { id: "m-toi0", v: "mall", name: "Toilets", at: ["M", 0, 140], syn: ["toilets", "wc"] },
    { id: "m-wc1", v: "mall", name: "WC", at: ["M", 1, 10], syn: ["toilets", "wc", "restroom"] },
  ];
  const P = Object.fromEntries(POIS.map((p) => [p.id, p]));
  const VNAME = { campus: "Vantelo Campus (synthetic): buildings A and B, floors 0 to 2", mall: "Mirrowby Mall (synthetic): car park -1, floors 0 and 1" };
  const VERTNAME = { "A@20": "Lift A", "A@60": "Stairs A", "B@140": "Stairs B", "B@180": "Main lift B", "B@200": "East lift B", "M@0": "Mall lift", "M@60": "Up escalator", "M@90": "Down escalator", "M@150": "East stairs", "M@120": "Car park stairs" };

  function build(fl) {
    const edges = [], need = {};
    const want = (b, f, x) => { (need[b + "|" + f] = need[b + "|" + f] || new Set()).add(x); return nid(b, f, x); };
    const E = (a, b, kind, len, o = {}) => edges.push({ a, b, kind, len, oneway: !!o.oneway, open: o.open !== false, stepFree: o.stepFree !== undefined ? o.stepFree : !(kind === "stairs" || kind === "escalator") });
    const vert = (b, x, floors, kind, o = {}) => { for (let i = 0; i + 1 < floors.length; i++) { if (o.skip && o.skip(floors[i], floors[i + 1])) continue; E(want(b, floors[i], x), want(b, floors[i + 1], x), kind, COST[kind], o); } };
    // campus
    [0, 1, 2].forEach((f) => { want("A", f, 0); want("A", f, 80); want("B", f, 120); want("B", f, 200); });
    const dropA2 = (f1, f2) => !fl.a2Linked && f2 === 2;
    vert("A", 20, [0, 1, 2], "lift", { skip: dropA2 }); vert("A", 60, [0, 1, 2], "stairs", { skip: dropA2 });
    vert("B", 140, [0, 1, 2], "stairs"); vert("B", 180, [0, 1, 2], "lift", { open: fl.liftBMainOpen }); vert("B", 200, [0, 1, 2], "lift");
    E(want("B", 0, 120), want("A", 0, 80), "door", 40, { oneway: fl.groundDoorOneWay });
    E(want("A", 1, 80), want("B", 1, 120), "bridge", 60, { stepFree: fl.bridgeStepFree });
    // mall
    [-1, 0, 1].forEach((f) => { want("M", f, 0); want("M", f, 150); });
    vert("M", 0, [-1, 0, 1], "lift", { skip: (f1) => !fl.parkingLiftStop && f1 === -1 });
    E(want("M", 0, 60), want("M", 1, 60), "escalator", COST.escalator, { oneway: fl.escUpOneWay });
    E(want("M", 1, 90), want("M", 0, 90), "escalator", COST.escalator, { oneway: true });
    vert("M", 150, [0, 1], "stairs"); vert("M", 120, [-1, 0], "stairs");
    POIS.forEach((p) => want(...p.at));
    for (const [k, xs] of Object.entries(need)) { const [b, f] = k.split("|"); const s = [...xs].sort((p, q) => p - q); for (let i = 0; i + 1 < s.length; i++) E(nid(b, f, s[i]), nid(b, f, s[i + 1]), "corridor", s[i + 1] - s[i]); }
    return edges;
  }
  function route(edges, from, to, stepFree) {
    const A = {};
    for (const e of edges) { if (!e.open || (stepFree && !e.stepFree)) continue; (A[e.a] = A[e.a] || []).push([e.b, e]); if (!e.oneway) (A[e.b] = A[e.b] || []).push([e.a, e]); }
    const D = { [from]: 0 }, prev = {}, done = new Set();
    for (;;) {
      let u = null; for (const n in D) if (!done.has(n) && (u === null || D[n] < D[u])) u = n;
      if (u === null) return null; if (u === to) break; done.add(u);
      for (const [v, e] of A[u] || []) { const d = D[u] + e.len; if (D[v] === undefined || d < D[v]) { D[v] = d; prev[v] = [u, e]; } }
    }
    const steps = []; let n = to; while (n !== from) { const [u, e] = prev[n]; steps.unshift({ from: u, to: n, kind: e.kind, len: e.len }); n = u; }
    return { cost: D[to], steps };
  }
  const parse = (id) => { const m = id.match(/^([A-Z])(-?\d)@(\d+)$/); return { b: m[1], f: +m[2], x: +m[3] }; };
  // Validator: replays a route step by step against the surveyed venue. Shares no state with the map that produced it.
  const TRUTH_EDGES = build(TRUTH);
  function validate(r, stepFree) {
    const probs = [];
    for (const s of r.steps) {
      const e = TRUTH_EDGES.find((t) => t.kind === s.kind && ((t.a === s.from && t.b === s.to) || (t.b === s.from && t.a === s.to)));
      const where = describeStep(s);
      if (!e) { probs.push(`${where}: no such connection on site`); continue; }
      if (!e.open) probs.push(`${where}: out of service`);
      if (e.oneway && e.a !== s.from) probs.push(`${where}: ${s.kind === "door" ? "one-way door walked the wrong way" : "ridden against its direction"}`);
      if (stepFree && !e.stepFree) probs.push(`${where}: not step-free`);
    }
    return probs;
  }
  function describeStep(s) {
    const a = parse(s.from), b = parse(s.to);
    if (VERT[s.kind]) return `${VERTNAME[a.b + "@" + a.x] || s.kind} floor ${a.f} to ${b.f}`;
    if (s.kind === "door") return `Ground-floor door ${a.b} to ${b.b}`;
    if (s.kind === "bridge") return `Skybridge ${a.b} to ${b.b}`;
    return `corridor ${a.b}${a.f}`;
  }
  function summary(r) {
    if (!r) return "no route";
    const out = []; let last = "";
    for (const s of r.steps) { if (s.kind === "corridor") continue; const a = parse(s.from), b = parse(s.to); const name = VERT[s.kind] ? (VERTNAME[a.b + "@" + a.x] || s.kind) : s.kind === "door" ? "ground door" : "skybridge";
      if (VERT[s.kind] && out.length && last === name) out[out.length - 1] = `${name} to floor ${b.f}`; else out.push(VERT[s.kind] ? `${name} to floor ${b.f}` : name); last = name; }
    return (out.length ? out.join(", ") : "same floor") + ` · ${Math.round(r.cost)} m`;
  }

  // Test cases: routes (start, destination, step-free or not) and search phrases typed at a start point.
  const ROUTES = [
    { id: "R1", from: "c-main", to: "c-rad", sf: false },
    { id: "R2", from: "c-main", to: "c-rad", sf: true },
    { id: "R3", from: "c-main", to: "c-physio", sf: false },
    { id: "R4", from: "c-main", to: "c-physio", sf: true },
    { id: "R5", from: "c-wardB", to: "c-cafe", sf: false },
    { id: "R6", from: "c-rad", to: "c-main", sf: true },
    { id: "R7", from: "m-park", to: "m-food", sf: true },
    { id: "R8", from: "m-park", to: "m-food", sf: false },
    { id: "R9", from: "m-food", to: "m-exit", sf: false },
  ];
  const SEARCHES = [
    { id: "Q1", q: "toilets", from: "c-main" },
    { id: "Q2", q: "wc", from: "c-rad" },
    { id: "Q3", q: "coffee", from: "c-physio" },
    { id: "Q4", q: "x-ray", from: "c-main" },
    { id: "Q5", q: "pharmacy", from: "c-wardB" },
    { id: "Q6", q: "parking payment", from: "m-food" },
    { id: "Q7", q: "toilets", from: "m-exit" },
  ];
  const matches = (p, q) => p.name.toLowerCase().includes(q) || p.syn.some((s) => s.includes(q));
  const SEARCH = {
    "Search v1 (name match, first hit)": (q, from) => (POIS.find((p) => p.v === P[from].v && p.name.toLowerCase().includes(q)) || {}).id || null,
    "Search v2 (synonyms, nearest on the plan)": (q, from) => { const s = P[from].at; const c = POIS.filter((p) => p.v === P[from].v && matches(p, q)); c.sort((a, b) => Math.abs(a.at[2] - s[2]) - Math.abs(b.at[2] - s[2])); return c.length ? c[0].id : null; },
  };
  // Gold answer for a search: among places that match what the visitor means, the one with the shortest walking route on site.
  function goldSearch(S) {
    const c = POIS.filter((p) => p.v === P[S.from].v && matches(p, S.q)).map((p) => ({ p, r: route(TRUTH_EDGES, nid(...P[S.from].at), nid(...p.at), false) })).filter((x) => x.r).sort((a, b) => a.r.cost - b.r.cost);
    return c.length ? { id: c[0].p.id, cost: c[0].r.cost } : null;
  }
  const RELEASES = { "Release 1": ["Map v1 (first import)", "Search v1 (name match, first hit)"], "Release 2": ["Map v2 (re-import)", "Search v2 (synonyms, nearest on the plan)"] };

  function evaluate(mapName, searchName) {
    const edges = build(MAPS[mapName]);
    const routes = ROUTES.map((c) => {
      const a = nid(...P[c.from].at), b = nid(...P[c.to].at);
      const gold = route(TRUTH_EDGES, a, b, c.sf), got = route(edges, a, b, c.sf);
      let verdict = "pass", why = [];
      if (gold && !got) { verdict = "unreachable"; why.push("this map finds no route, but one exists on site"); }
      else if (!gold && got) { verdict = "invalid"; why = validate(got, c.sf); }
      else if (got) { const v = validate(got, c.sf); if (v.length) { verdict = c.sf && v.some((x) => /step-free|out of service/.test(x)) ? "inaccessible" : "invalid"; why = v; } else if (got.cost > gold.cost * 1.15) { verdict = "detour"; why.push(`${Math.round(got.cost - gold.cost)} m longer than needed`); } }
      return { c, gold, got, verdict, why, edges };
    });
    const searches = SEARCHES.map((S) => { const g = goldSearch(S); const got = SEARCH[searchName](S.q, S.from); return { S, gold: g, got, ok: (g ? g.id : null) === got }; });
    // Map-level check: every place reachable from the venue entrance, normally and step-free, on this map vs on site.
    const reach = [];
    POIS.forEach((p) => { const ent = p.v === "campus" ? "c-main" : "m-exit"; if (p.id === ent) return; [false, true].forEach((sf) => { const t = route(TRUTH_EDGES, nid(...P[ent].at), nid(...p.at), sf), m = route(edges, nid(...P[ent].at), nid(...p.at), sf); if (t && !m) reach.push({ p, sf }); }); });
    return { routes, searches, reach };
  }
  const tally = (ev) => ({ routeFail: ev.routes.filter((r) => r.verdict !== "pass").length, unreachable: ev.routes.filter((r) => r.verdict === "unreachable").length, inaccessible: ev.routes.filter((r) => r.verdict === "inaccessible").length, invalid: ev.routes.filter((r) => r.verdict === "invalid").length, detour: ev.routes.filter((r) => r.verdict === "detour").length, searchWrong: ev.searches.filter((s) => !s.ok).length, reach: new Set(ev.reach.map((x) => x.p.id)).size });

  // Schematic: each floor is a row, buildings side by side, route drawn over it.
  function svg(edges, venue, gold, got, bad) {
    const floors = venue === "campus" ? [2, 1, 0] : [1, 0, -1], W = 680, L = 44, sx = (x) => L + x * (venue === "campus" ? 3.0 : 4.0), RH = 62, T = 18;
    const pos = (id) => { const p = parse(id); return [sx(p.x), T + floors.indexOf(p.f) * RH + 20]; };
    const inV = (e) => (venue === "campus" ? /^[AB]/ : /^M/).test(e.a);
    let s = `<svg viewBox="0 0 ${W} ${T + floors.length * RH + 8}" width="100%" role="img" aria-label="Floor schematic with route">`;
    floors.forEach((f, i) => { s += `<text x="4" y="${T + i * RH + 24}" font-size="11" fill="#5d6170">floor ${f}</text>`; });
    for (const e of edges) { if (!inV(e)) continue; const [x1, y1] = pos(e.a), [x2, y2] = pos(e.b); const col = !e.open ? "#b3261e" : e.kind === "corridor" ? "#d8d6cf" : "#9aa0b0"; s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${e.kind === "corridor" ? 6 : 3}" ${e.kind === "stairs" || e.kind === "escalator" ? 'stroke-dasharray="3 3"' : ""} stroke-linecap="round"/>`; if (e.oneway) s += `<circle cx="${(x1 + x2) / 2}" cy="${(y1 + y2) / 2}" r="4" fill="#8a5a00"><title>one way</title></circle>`; }
    const path = (r, col, w, dash) => r ? `<polyline points="${[r.steps[0].from].concat(r.steps.map((x) => x.to)).map((id) => pos(id).map((v) => v.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="${col}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ""} stroke-linejoin="round" opacity=".9"/>` : "";
    s += path(gold, "#1f7a4d", 7, "") + path(got, bad ? "#b3261e" : "#2f5bea", 3, bad ? "6 4" : "");
    const vp = POIS.filter((p) => p.v === venue).sort((a, b) => a.at[1] - b.at[1] || a.at[2] - b.at[2]);
    vp.forEach((p, i) => { const [x, y] = pos(nid(...p.at)); const up = i === 0 || vp[i - 1].at[1] !== p.at[1] ? true : !vp[i - 1].up; p.up = up; s += `<circle cx="${x}" cy="${y}" r="3.5" fill="#17181c"/><text x="${x}" y="${up ? y - 9 : y + 17}" font-size="9.5" text-anchor="middle" fill="#33363f">${esc(p.name)}</text>`; });
    return s + `</svg><div class="row small note" style="gap:14px"><span><b style="color:#1f7a4d">━</b> route on site (gold)</span><span><b style="color:#2f5bea">━</b> this version's route (red if wrong)</span><span><b style="color:#b3261e">━</b> out of service on this map</span><span>dashed grey: stairs or escalator · brown dot: one way</span></div>`;
  }

  let sel = "R1";
  function render() {
    const mapName = document.getElementById("prx-map").value, searchName = document.getElementById("prx-search").value;
    const ev = evaluate(mapName, searchName), t = tally(ev);
    const rel = Object.entries(RELEASES).map(([n, [m, q]]) => [n, m, q, tally(evaluate(m, q))]);
    document.getElementById("prx-sum").innerHTML = `<div class="label">Both releases at a glance</div><div class="tablewrap"><table><tr><th>Release</th><th>Map / search</th><th>Route cases wrong</th><th>Unreachable</th><th>Inaccessible</th><th>Impossible on site</th><th>Detours</th><th>Searches wrong</th><th>Places cut off from the entrance</th></tr>${rel.map(([n, m, q, x]) => `<tr><td><b>${n}</b></td><td class="small">${esc(m)}<br>${esc(q)}</td><td class="mono">${x.routeFail}/${ROUTES.length}</td><td class="mono">${x.unreachable}</td><td class="mono">${x.inaccessible}</td><td class="mono">${x.invalid}</td><td class="mono">${x.detour}</td><td class="mono">${x.searchWrong}/${SEARCHES.length}</td><td class="mono">${x.reach}</td></tr>`).join("")}</table></div>`;
    const fl = MAPS[mapName];
    document.getElementById("prx-plant").innerHTML = PLANTED.map(([k, txt]) => { const ok = fl[k] === TRUTH[k]; return `<div class="small"><span class="pill ${ok ? "good" : "bad"}">${ok ? "matches site" : "map differs"}</span> ${esc(txt)}</div>`; }).join("");
    document.getElementById("prx-stats").innerHTML = [["Route cases wrong", `${t.routeFail}/${ROUTES.length}`], ["Searches wrong", `${t.searchWrong}/${SEARCHES.length}`], ["Places cut off from the entrance", t.reach]].map(([l, v]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div></div>`).join("");
    const pill = { pass: "good", unreachable: "bad", inaccessible: "bad", invalid: "bad", detour: "warn" };
    document.getElementById("prx-routes").innerHTML = `<table><tr><th>Case</th><th>Trip</th><th>On site (gold)</th><th>This version</th><th>Check</th></tr>${ev.routes.map((r) => `<tr data-id="${r.c.id}" style="cursor:pointer;${r.c.id === sel ? "background:var(--accent-soft)" : ""}"><td class="mono">${r.c.id}</td><td class="small">${esc(P[r.c.from].name)} to ${esc(P[r.c.to].name)}${r.c.sf ? ' <span class="pill info">step-free</span>' : ""}</td><td class="small">${esc(summary(r.gold))}</td><td class="small">${esc(summary(r.got))}</td><td class="small"><span class="pill ${pill[r.verdict]}">${r.verdict}</span>${r.why.map((w) => `<div class="note">${esc(w)}</div>`).join("")}</td></tr>`).join("")}</table>`;
    document.querySelectorAll("#prx-routes tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; render(); }));
    const R = ev.routes.find((r) => r.c.id === sel);
    document.getElementById("prx-svg").innerHTML = `<div class="label">${esc(sel)} on ${esc(VNAME[P[R.c.from].v])}</div>` + svg(R.edges, P[R.c.from].v, R.gold, R.got, R.verdict !== "pass");
    document.getElementById("prx-searchtab").innerHTML = `<table><tr><th>Case</th><th>Typed</th><th>Standing at</th><th>Place a visitor needs</th><th>This version returns</th><th></th></tr>${ev.searches.map((s) => `<tr><td class="mono">${s.S.id}</td><td class="mono">${esc(s.S.q)}</td><td class="small">${esc(P[s.S.from].name)}</td><td class="small">${s.gold ? `${esc(P[s.gold.id].name)} <span class="note">(${P[s.gold.id].at[0]}${P[s.gold.id].at[1]}, ${Math.round(s.gold.cost)} m walk)</span>` : "none"}</td><td class="small">${s.got ? `${esc(P[s.got].name)} <span class="note">(${P[s.got].at[0]}${P[s.got].at[1]})</span>` : "no result"}</td><td><span class="pill ${s.ok ? "good" : "bad"}">${s.ok ? "right" : "wrong"}</span></td></tr>`).join("")}</table>`;
    document.getElementById("prx-reach").innerHTML = ev.reach.length ? ev.reach.map((x) => `<div class="small"><span class="pill bad">cut off</span> ${esc(x.p.name)} (${x.p.at[0]}${x.p.at[1]}) ${x.sf ? "for step-free routes" : "for every route"} from the venue entrance</div>`).join("") : '<div class="small"><span class="pill good">none</span> every place that is reachable on site is reachable on this map</div>';
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("prx-map").innerHTML = Object.keys(MAPS).map((m) => `<option>${esc(m)}</option>`).join("");
    document.getElementById("prx-search").innerHTML = Object.keys(SEARCH).map((m) => `<option>${esc(m)}</option>`).join("");
    ["prx-map", "prx-search"].forEach((id) => (document.getElementById(id).onchange = render));
    render();
  });
})();
