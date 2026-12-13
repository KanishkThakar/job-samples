/* Detail search relevance set (demo). A small invented library of wall, floor, door, window and parapet details
   with true fire ratings, STC and framing, twelve architect-style queries whose correct answers are computed from
   those attributes (including near-miss look-alikes), and two working search releases: plain BM25 keyword search
   and a hybrid that parses ratings, STC and framing from the query and reads the families' parameters.
   Listing numbers start with 9 and are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // fr = true fire rating in hours; pfr = what the FireRating parameter says (null = left blank); tags for special types.
  const I = (id, kind, name, fr, stc, framing, text, o = {}) => ({ id, kind, name, fr, pfr: o.pfr !== undefined ? o.pfr : fr, stc, framing, text, tags: o.tags || [] });
  const LIB = [
    I("W01", "wall", "Interior partition, steel stud", 0, 38, "steel", "Typical interior partition. 3-5/8 in. steel studs at 16 in. o.c., one layer 5/8 in. gypsum board each side. Not rated."),
    I("W02", "wall", "1 hour partition, steel stud", 1, 45, "steel", "One layer 5/8 in. Type X gypsum board each side of 3-5/8 in. steel studs, mineral wool in cavity. 1 hour fire rated, listing 9-UL-101."),
    I("W03", "wall", "2 hour partition, steel stud", 2, 52, "steel", "Two layers 5/8 in. Type X gypsum board each side of 3-5/8 in. steel studs. 2 hour fire rated, listing 9-UL-202."),
    I("W04", "wall", "Double layer wall, steel stud", 0, 50, "steel", "Two layers 5/8 in. gypsum board each side of 3-5/8 in. steel studs for impact resistance. Same build-up as the 2 hour rated wall but regular board, not Type X. Not rated."),
    I("W05", "wall", "2 hour shaft wall", 2, 46, "steel", "Shaft wall: 1 in. gypsum liner panels in C-H steel studs with two layers 5/8 in. Type X on the room side. 2 hour fire rated, listing 9-UL-215.", { tags: ["shaft"] }),
    I("W06", "wall", "1 hour shaft wall", 1, 42, "steel", "Shaft wall: 1 in. liner panel in C-H steel studs, one layer 5/8 in. Type X room side. 1 hour fire rated, listing 9-UL-114. For a 2 hour shaft wall use the two layer version.", { tags: ["shaft"] }),
    I("W07", "wall", "1 hour wood stud wall, STC 50", 1, 50, "wood", "2x4 wood studs, resilient channel one side, one layer 5/8 in. Type X each side, batt insulation. 1 hour fire rated, STC 50, listing 9-UL-131."),
    I("W08", "wall", "1 hour wood stud wall", 1, 39, "wood", "2x4 wood studs, one layer 5/8 in. Type X each side, no insulation. 1 hour fire rated wood stud wall. STC 39."),
    I("W09", "wall", "Wood stud wall, STC 52", 0, 52, "wood", "2x6 plate with staggered 2x4 wood studs, one layer 1/2 in. gypsum board each side, batt insulation. STC 52. Not rated."),
    I("W10", "wall", "8 in. CMU wall", 2, 45, "cmu", "8 in. hollow concrete masonry units, grouted at reinforcing. 2 hr by equivalent thickness, no listing number.", { pfr: null }),
    I("W11", "wall", "6 in. CMU wall", 1, 44, "cmu", "6 in. hollow concrete masonry units. 1 hour by equivalent thickness. Use 8 in. CMU for a 2 hr wall."),
    I("W12", "wall", "Acoustic partition, STC 56", 1, 56, "steel", "Double row of 2-1/2 in. steel studs, two layers 5/8 in. Type X each side, batt insulation in both rows. STC 56, 1 hour fire rated, listing 9-UL-160."),
    I("W13", "wall", "Acoustic partition, STC 50", 0, 50, "steel", "3-5/8 in. steel studs, resilient channel one side, one layer gypsum board each side, batt insulation. Acoustic partition, STC 50. Not rated."),
    I("W14", "wall", "Concrete wall, 6 in.", 2, 55, "concrete", "6 in. cast in place concrete wall, 2 hour fire rated by thickness, STC 55."),
    I("D01", "door", "Hollow metal door, 90 minute", 1.5, null, null, "Hollow metal door and frame with 90 minute fire rated label, closer and positive latching."),
    I("D02", "door", "Hollow metal door, 20 minute", 1 / 3, null, null, "Hollow metal door and frame with 20 minute fire rated label for corridor walls. Not for 90 minute stair doors."),
    I("D03", "door", "Wood door, 45 minute", 0.75, null, null, "Solid core wood door with 45 minute fire rated label in a steel frame."),
    I("D04", "door", "Storefront door, aluminum", 0, null, null, "Aluminum storefront door family, single and pair. Not rated.", { tags: ["storefront"] }),
    I("D05", "door", "Hollow metal door, 3 hour", 3, null, null, "Hollow metal door for 3 hour fire walls, with fusible link closer."),
    I("X01", "window", "Fire rated window, 45 minute", 0.75, null, null, "Steel frame window with fire rated glazing, 45 minute fire rated."),
    I("X02", "window", "Steel frame window", 0, null, null, "Steel frame window, same frame as the 45 minute fire rated window but with tempered glass. Not rated."),
    I("X03", "window", "Aluminum window, punched opening", 0, null, null, "Aluminum window family for punched openings, thermally broken, storefront style mullions.", { tags: ["storefront"] }),
    I("F01", "floor", "1 hour floor ceiling, wood joist", 1, 50, "wood", "Wood I-joists at 16 in. o.c., 3/4 in. subfloor, one layer 5/8 in. Type X ceiling on resilient channel. 1 hour fire rated, listing 9-UL-501."),
    I("F02", "floor", "Floor ceiling, wood joist", 0, 45, "wood", "Wood I-joists at 16 in. o.c., 3/4 in. subfloor, 1/2 in. gypsum ceiling. Not rated. For a 1 hour floor ceiling assembly add a Type X ceiling."),
    I("F03", "floor", "2 hour floor ceiling, concrete on metal deck", 2, 52, "concrete", "Concrete slab on metal deck with spray fireproofing, 2 hour fire rated, listing 9-UL-702."),
    I("P01", "parapet", "Parapet flashing detail, metal coping", 0, null, null, "Parapet with metal coping, membrane flashing up and over, cant strip at the roof to wall corner."),
    I("P02", "parapet", "Parapet at 2 hour fire wall", 2, null, null, "Fire wall extended 30 in. above the roof as a parapet, 2 hour rated, with coping and flashing."),
    I("R01", "roof", "Roof to wall flashing, low slope", 0, null, null, "Low slope roof membrane base flashing at a wall, with counterflashing and reglet. Use at parapet walls and penthouse walls."),
  ];
  // Queries with the intent an architect means; relevance is computed from the library attributes.
  const Q = (id, text, want, why) => ({ id, text, want, why });
  const QUERIES = [
    Q("Q01", "2 hour rated wall steel stud", { kind: "wall", fr: 2, framing: "steel" }, "W04 has the same layers as the 2 hour wall but regular board."),
    Q("Q02", "1 hr wood stud wall STC 50", { kind: "wall", fr: 1, framing: "wood", stc: 50 }, "W08 is rated but too loud; W09 is quiet enough but not rated."),
    Q("Q03", "90 minute fire door", { kind: "door", fr: 1.5 }, "The 20 minute door mentions 90 minute doors in its notes."),
    Q("Q04", "parapet flashing detail", { kind: "parapet" }),
    Q("Q05", "2 hour shaft wall", { kind: "wall", fr: 2, tag: "shaft" }, "The 1 hour shaft wall points to the 2 hour version in its text."),
    Q("Q06", "acoustic partition STC 55", { kind: "wall", stc: 55 }),
    Q("Q07", "unrated interior partition 3-5/8 steel stud", { kind: "wall", fr: 0, framing: "steel" }, "Rated walls also work here but cost more."),
    Q("Q08", "1 hour floor ceiling assembly wood joist", { kind: "floor", fr: 1, framing: "wood" }, "The unrated floor describes how to make a 1 hour one."),
    Q("Q09", "CMU wall 2 hr", { kind: "wall", fr: 2, framing: "cmu" }, "The right family has its FireRating parameter left blank."),
    Q("Q10", "45 minute rated window", { kind: "window", fr: 0.75 }, "Same frame, tempered glass, not rated."),
    Q("Q11", "2 hour parapet", { kind: "parapet", fr: 2 }),
    Q("Q12", "storefront door", { kind: "door", tag: "storefront" }),
  ];
  function grade(it, w) {
    if (it.kind !== w.kind) return { g: 0, look: false, fails: ["type"] };
    const f = [];
    if (w.fr != null && it.fr < w.fr - 1e-9) f.push(it.fr ? `rated ${hrs(it.fr)}, needs ${hrs(w.fr)}` : `not rated, needs ${hrs(w.fr)}`);
    if (w.framing && it.framing !== w.framing) f.push(`${it.framing} framing`);
    if (w.stc && !(it.stc >= w.stc)) f.push(`STC ${it.stc}`);
    if (w.tag && !it.tags.includes(w.tag)) f.push(`not ${w.tag}`);
    if (f.length) return { g: 0, look: true, fails: f };
    return w.fr != null && it.fr > w.fr + 1e-9 ? { g: 1, look: false, fails: [`rated ${hrs(it.fr)}, more than needed`] } : { g: 2, look: false, fails: [] };
  }
  const hrs = (h) => (h === 0 ? "unrated" : h < 1 ? `${Math.round(h * 60)} min` : h === 1.5 ? "90 min" : `${h} h`);

  // BM25 over name + text.
  const STOP = new Set("a an the of for with in at to and or on by each side o c is as but use".split(" "));
  const tok = (s) => (s.toLowerCase().match(/[a-z0-9]+/g) || []).filter((w) => !STOP.has(w)).map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));
  const DOCS = LIB.map((it) => tok(it.name + " " + it.text)), AVG = DOCS.reduce((s, d) => s + d.length, 0) / DOCS.length, DF = {};
  DOCS.forEach((d) => new Set(d).forEach((w) => (DF[w] = (DF[w] || 0) + 1)));
  function bm25(q) { const qt = [...new Set(tok(q))]; return DOCS.map((d) => qt.reduce((s, w) => { if (!DF[w]) return s; const tf = d.filter((x) => x === w).length; if (!tf) return s; const idf = Math.log(1 + (DOCS.length - DF[w] + 0.5) / (DF[w] + 0.5)); return s + idf * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * d.length / AVG)); }, 0)); }
  // Query parser used by the hybrid release.
  function parseQ(q) {
    const s = q.toLowerCase(), p = {};
    let m = s.match(/(\d+(?:\.\d+)?)\s*-?\s*(?:hours?|hrs?)\b/); if (m) p.fr = +m[1];
    m = s.match(/(\d+)\s*-?\s*min(?:ute)?s?\b/); if (m) p.fr = +m[1] / 60;
    m = s.match(/\bstc\s*(\d+)/); if (m) p.stc = +m[1];
    m = s.match(/\b(steel|wood|cmu|concrete)\b/); if (m) p.framing = m[1];
    p.kind = /parapet/.test(s) ? "parapet" : /\bdoor/.test(s) ? "door" : /window/.test(s) ? "window" : /floor|ceiling/.test(s) ? "floor" : /\broof/.test(s) ? "roof" : /wall|partition|shaft/.test(s) ? "wall" : null;
    return p;
  }
  const SEARCH = {
    "Search v1: keyword BM25 (synthetic)": (q) => { const sc = bm25(q); return LIB.map((it, i) => ({ it, s: sc[i] })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.it); },
    "Search v2: hybrid with parsed filters (synthetic)": (q) => {
      const sc = bm25(q), p = parseQ(q);
      return LIB.map((it, i) => {
        let s = sc[i];
        if (p.kind && it.kind !== p.kind) return null;
        if (p.fr && !(it.pfr >= p.fr - 1e-9)) return null;          // reads the FireRating parameter; blank means dropped
        if (p.stc && !(it.stc >= p.stc)) return null;
        if (p.framing) s += it.framing === p.framing ? 3 : -3;
        if (p.fr) s += it.pfr === p.fr ? 2 : 0;
        return { it, s };
      }).filter((x) => x && x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.it);
    },
  };
  const K = 5;
  function evaluate(fn) {
    const rows = QUERIES.map((q) => {
      const res = fn(q.text).slice(0, K), gs = res.map((it) => grade(it, q.want));
      const ideal = LIB.map((it) => grade(it, q.want).g).sort((a, b) => b - a).slice(0, K);
      const dcg = (a) => a.reduce((s, g, i) => s + (2 ** g - 1) / Math.log2(i + 2), 0);
      const nRel = LIB.filter((it) => grade(it, q.want).g === 2).length, got = gs.filter((g) => g.g === 2).length;
      return { q, res, gs, recall: nRel ? got / nRel : 1, ndcg: dcg(ideal) ? dcg(gs.map((g) => g.g)) / dcg(ideal) : 1, wrongTop: !gs.length || gs[0].g === 0, look3: gs.slice(0, 3).filter((g) => g.look).length, lookTop: gs.length > 0 && gs[0].look };
    });
    const mean = (k) => rows.reduce((s, r) => s + r[k], 0) / rows.length;
    return { rows, recall: mean("recall"), ndcg: mean("ndcg"), wrongTop: rows.filter((r) => r.wrongTop).length, lookTop: rows.filter((r) => r.lookTop).length, look3: rows.reduce((s, r) => s + r.look3, 0) };
  }

  const $ = (id) => document.getElementById("pr-" + id);
  const names = Object.keys(SEARCH); let cur = names[0];
  const chip = (it, g) => `<span class="pill ${g.g === 2 ? "good" : g.g === 1 ? "info" : g.look ? "bad" : ""}" title="${esc(it.name)}${g.fails.length ? ": " + esc(g.fails.join(", ")) : ""}">${it.id}</span>`;
  function render() {
    const E = evaluate(SEARCH[cur]), B = evaluate(SEARCH[names[0]]);
    $("tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; render(); }));
    $("stats").innerHTML = `<div class="grid3"><div class="card"><div class="label">Mean recall@5</div><div class="stat">${E.recall.toFixed(2)}</div><div class="note">nDCG@5 ${E.ndcg.toFixed(2)}${cur !== names[0] ? ` (v1: ${B.recall.toFixed(2)} and ${B.ndcg.toFixed(2)})` : ""}</div></div>
      <div class="card"><div class="label">Wrong top result</div><div class="stat" style="color:${E.wrongTop ? "var(--bad)" : "var(--good)"}">${E.wrongTop}/${QUERIES.length}</div><div class="note">${E.lookTop} of them a look-alike that fails the rating, STC or framing asked for.</div></div>
      <div class="card"><div class="label">Look-alikes in the top 3</div><div class="stat">${E.look3}</div><div class="note">Summed over all ${QUERIES.length} queries.</div></div></div>`;
    $("rows").innerHTML = `<div class="tablewrap"><table><tr><th>Query</th><th>Top ${K} results</th><th>Recall@5</th><th>Top result</th></tr>${E.rows.map((r, i) => { const was = B.rows[i]; const top = r.res[0]; return `<tr><td class="small"><b>${r.q.id}</b> “${esc(r.q.text)}”${r.q.why ? `<div class="note">${esc(r.q.why)}</div>` : ""}</td><td>${r.res.map((it, j) => chip(it, r.gs[j])).join(" ") || '<span class="note">no results</span>'}</td><td class="mono">${r.recall.toFixed(2)}</td><td class="small">${!top ? '<span class="pill bad">nothing</span>' : r.wrongTop ? `<span class="pill bad">wrong</span> ${esc(top.name)}${r.gs[0].fails.length ? `: ${esc(r.gs[0].fails.join(", "))}` : ""}` : `<span class="pill good">right</span> ${esc(top.name)}`}${cur !== names[0] && r.wrongTop && !was.wrongTop ? ' <span class="pill bad">newly wrong</span>' : ""}${cur !== names[0] && !r.wrongTop && was.wrongTop ? ' <span class="pill good">fixed</span>' : ""}</td></tr>`; }).join("")}</table></div>
      <div class="row small" style="gap:12px;margin-top:6px"><span><span class="pill good">id</span> meets every need</span><span><span class="pill info">id</span> works, rated higher than asked</span><span><span class="pill bad">id</span> look-alike: same type, fails a need</span><span><span class="pill">id</span> other type</span></div>`;
    own();
  }
  function own() {
    const q = $("q").value; if (!q.trim()) { $("own").innerHTML = ""; return; }
    $("own").innerHTML = `<div class="grid2">${names.map((n) => `<div class="card small"><div class="label">${esc(n)}</div>${SEARCH[n](q).slice(0, K).map((it, i) => `<div>${i + 1}. <b class="mono">${it.id}</b> ${esc(it.name)} <span class="note">${hrs(it.fr)}${it.stc ? `, STC ${it.stc}` : ""}${it.pfr === null ? ", FireRating blank" : ""}</span></div>`).join("") || '<span class="note">no results</span>'}</div>`).join("")}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("lib").innerHTML = `<div class="tablewrap"><table><tr><th>ID</th><th>Detail or family</th><th>Rating</th><th>FireRating parameter</th><th>STC</th><th>Text the search indexes</th></tr>${LIB.map((it) => `<tr><td class="mono small">${it.id}</td><td class="small">${esc(it.name)}</td><td class="small">${hrs(it.fr)}</td><td class="small">${it.pfr === null ? '<span class="pill warn">blank</span>' : hrs(it.pfr)}</td><td class="small">${it.stc || ""}</td><td class="small">${esc(it.text)}</td></tr>`).join("")}</table></div>`;
    $("q").value = "2 hour rated wall steel stud"; $("q").oninput = own;
    render();
  });
})();
