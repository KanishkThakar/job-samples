/* Playbook PDF import test set (demo). Eight invented playbook pages hold nine invented plays with hard cases planted
   on purpose: a hand-drawn scan that sits at an angle, an export from another drawing app with custom symbols, two
   plays side by side on one page, movement arrows that cross, player numbers written off to the corner of each
   player, a four-step play laid out in a grid, and clean pages that should be easy. Each play is marked by hand with
   the right player positions, movements and step order. Each import version is a set of reading behaviours that
   turns the page drawing into plays; the result is scored for misplaced players, lost or wrong moves, lost or
   reordered steps, and merged or split plays. Plays, pages and coordinates are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Half court in feet: x 0 to 50 across, y 0 at the baseline to 47 at half court. Basket at (25, 5.25).
  const TOL = 2.5; // a player or a move target more than 2.5 ft from the hand-marked spot counts as wrong
  const CENTER = [25, 23.5];
  const KIND_SYMBOL = { cut: "solid line", pass: "dashed line", dribble: "zigzag", screen: "bar end" };

  // Hand-marked gold plays. pos: player number to [x, y]. moves: cut/dribble/screen go to a spot, a pass goes to a player.
  const PLAYS = [
    { id: "P01", name: "Box Rise", page: 1, steps: [
      { pos: { 1: [25, 30], 2: [19, 7], 3: [31, 7], 4: [19, 19], 5: [31, 19] }, moves: [{ p: 2, kind: "cut", to: [8, 22] }, { p: 3, kind: "cut", to: [42, 22] }] },
      { pos: { 1: [25, 30], 2: [8, 22], 3: [42, 22], 4: [19, 19], 5: [31, 19] }, moves: [{ p: 1, kind: "pass", to: 2 }, { p: 4, kind: "cut", to: [22, 6] }] }] },
    { id: "P02", name: "Elbow Split", page: 2, steps: [
      { pos: { 1: [25, 31], 2: [6, 20], 3: [44, 20], 4: [18, 18], 5: [32, 18] }, moves: [{ p: 1, kind: "pass", to: 4 }, { p: 2, kind: "cut", to: [10, 4] }] },
      { pos: { 1: [25, 31], 2: [10, 4], 3: [44, 20], 4: [18, 18], 5: [32, 18] }, moves: [{ p: 5, kind: "screen", to: [36, 22] }, { p: 3, kind: "cut", to: [30, 10] }] }] },
    { id: "P03", name: "Stack Lob", page: 3, steps: [
      { pos: { 1: [25, 32], 2: [12, 8], 3: [12, 13], 4: [38, 10], 5: [38, 15] }, moves: [{ p: 4, kind: "screen", to: [36, 20] }, { p: 1, kind: "dribble", to: [33, 28] }] },
      { pos: { 1: [33, 28], 2: [12, 8], 3: [12, 13], 4: [36, 20], 5: [38, 15] }, moves: [{ p: 1, kind: "pass", to: 5 }, { p: 3, kind: "screen", to: [16, 18] }] }] },
    { id: "P04", name: "Corner Swing", page: 4, steps: [
      { pos: { 1: [25, 29], 2: [3, 4], 3: [47, 4], 4: [16, 15], 5: [34, 15] }, moves: [{ p: 1, kind: "pass", to: 5 }] },
      { pos: { 1: [25, 29], 2: [3, 4], 3: [47, 4], 4: [16, 15], 5: [34, 15] }, moves: [{ p: 4, kind: "cut", to: [24, 7] }] }] },
    { id: "P05", name: "Wide Pin", page: 4, steps: [
      { pos: { 1: [25, 30], 2: [9, 24], 3: [41, 24], 4: [20, 9], 5: [30, 9] }, moves: [{ p: 4, kind: "screen", to: [12, 14] }] },
      { pos: { 1: [25, 30], 2: [9, 24], 3: [41, 24], 4: [12, 14], 5: [30, 9] }, moves: [{ p: 1, kind: "pass", to: 3 }] }] },
    { id: "P06", name: "Flip Twist", page: 5, steps: [
      { pos: { 1: [25, 30], 2: [8, 20], 3: [42, 20], 4: [20, 10], 5: [30, 10] }, moves: [{ p: 4, kind: "cut", to: [34, 22] }, { p: 5, kind: "cut", to: [16, 22] }, { p: 1, kind: "pass", to: 2 }] }] },
    { id: "P07", name: "Slot Curl", page: 6, steps: [
      { pos: { 1: [24, 25], 2: [6, 18], 3: [44, 18], 4: [19, 19], 5: [33, 12] }, moves: [{ p: 4, kind: "cut", to: [26, 8] }, { p: 1, kind: "pass", to: 3 }] },
      { pos: { 1: [24, 25], 2: [6, 18], 3: [44, 18], 4: [26, 8], 5: [33, 12] }, moves: [{ p: 3, kind: "pass", to: 4 }] }] },
    { id: "P08", name: "Zipper Wide", page: 7, steps: [
      { pos: { 1: [25, 31], 2: [14, 6], 3: [36, 6], 4: [14, 18], 5: [36, 18] }, moves: [{ p: 2, kind: "cut", to: [10, 25] }] },
      { pos: { 1: [25, 31], 2: [10, 25], 3: [36, 6], 4: [14, 18], 5: [36, 18] }, moves: [{ p: 1, kind: "pass", to: 2 }, { p: 5, kind: "cut", to: [30, 6] }] }] },
    { id: "P09", name: "Baseline Weave", page: 8, steps: [
      { pos: { 1: [25, 30], 2: [5, 6], 3: [45, 6], 4: [18, 14], 5: [32, 14] }, moves: [{ p: 1, kind: "dribble", to: [12, 26] }] },
      { pos: { 1: [12, 26], 2: [5, 6], 3: [45, 6], 4: [18, 14], 5: [32, 14] }, moves: [{ p: 4, kind: "screen", to: [10, 10] }, { p: 2, kind: "cut", to: [16, 20] }] },
      { pos: { 1: [12, 26], 2: [16, 20], 3: [45, 6], 4: [10, 10], 5: [32, 14] }, moves: [{ p: 1, kind: "pass", to: 2 }] },
      { pos: { 1: [12, 26], 2: [16, 20], 3: [45, 6], 4: [10, 10], 5: [32, 14] }, moves: [{ p: 2, kind: "dribble", to: [22, 8] }] }] }];

  // Invented playbook pages. Box x ranges are in page units (0 to 100); col/row is where the step box sits on the page.
  const PAGES = [
    { n: 1, kind: "clean", title: "Clean single-play page", desc: "Vector export, two steps side by side, standard symbols.", boxes: [["P01", 1, 0, 0, 0, 47], ["P01", 2, 1, 0, 50, 97]] },
    { n: 2, kind: "scan", title: "Hand-drawn scan", desc: "Phone scan of a whiteboard sheet, tilted 9 degrees, small hand wobble on every mark.", skew: 9, jitter: 0.5, boxes: [["P02", 1, 0, 0, 0, 47], ["P02", 2, 1, 0, 50, 97]] },
    { n: 3, kind: "symbols", title: "Export from another drawing app", desc: "Screens drawn as a custom T-hook and passes as a dotted chevron, both explained in a legend box on the page.", custom: { screen: "T-hook (custom)", pass: "dotted chevron (custom)" }, boxes: [["P03", 1, 0, 0, 0, 47], ["P03", 2, 1, 0, 50, 97]] },
    { n: 4, kind: "two-up", title: "Two plays side by side", desc: "Two framed plays share one page; each frame has its own title.", boxes: [["P04", 1, 0, 0, 0, 22], ["P04", 2, 1, 0, 25, 47], ["P05", 1, 2, 0, 54, 76], ["P05", 2, 3, 0, 79, 100]] },
    { n: 5, kind: "crossing", title: "Crossing arrows", desc: "Players 4 and 5 cut across each other in one step, so their two arrows cross.", boxes: [["P06", 1, 0, 0, 0, 60]] },
    { n: 6, kind: "corner-numbers", title: "Numbers in a corner", desc: "Each player number is written up and to the right of its circle, not inside it.", labelOffset: [3.5, 3.5], boxes: [["P07", 1, 0, 0, 0, 47], ["P07", 2, 1, 0, 50, 97]] },
    { n: 7, kind: "clean", title: "Clean page with a notes column", desc: "Vector export; a coaching-notes column sits between the two step boxes.", boxes: [["P08", 1, 0, 0, 0, 40], ["P08", 2, 1, 0, 52, 92]] },
    { n: 8, kind: "grid-steps", title: "Four steps in a grid", desc: "Steps run down the left column, then down the right (1 and 2 on the left, 3 and 4 on the right), each with a printed step number.", boxes: [["P09", 1, 0, 0, 0, 45], ["P09", 2, 0, 1, 0, 45], ["P09", 3, 1, 0, 48, 93], ["P09", 4, 1, 1, 48, 93]] }];
  const KIND_LABEL = { clean: "clean page", scan: "hand-drawn scan", symbols: "custom symbols", "two-up": "two plays per page", crossing: "crossing arrows", "corner-numbers": "numbers in a corner", "grid-steps": "steps in a grid" };
  const playById = Object.fromEntries(PLAYS.map((p) => [p.id, p]));

  const rot = (pt, deg) => { const a = (deg * Math.PI) / 180, dx = pt[0] - CENTER[0], dy = pt[1] - CENTER[1]; return [CENTER[0] + dx * Math.cos(a) - dy * Math.sin(a), CENTER[1] + dx * Math.sin(a) + dy * Math.cos(a)]; };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // What a page looks like to an importer: tokens (circles), labels (numbers), strokes (from, to, symbol), boxes.
  function drawPage(pg) {
    const r = rng(1000 + pg.n);
    const mark = (pt) => { let q = pg.skew ? rot(pt, pg.skew) : pt.slice(); if (pg.jitter) q = [q[0] + (r() * 2 - 1) * pg.jitter, q[1] + (r() * 2 - 1) * pg.jitter]; return q; };
    const symOf = (kind) => (pg.custom && pg.custom[kind]) || KIND_SYMBOL[kind];
    return pg.boxes.map(([pid, n, col, row, x0, x1]) => {
      const P = playById[pid], S = P.steps[n - 1], off = pg.labelOffset || [0, 0];
      const tokens = Object.keys(S.pos).map((L) => { const at = mark(S.pos[L]); return { label: L, at, labelAt: [at[0] + off[0], at[1] + off[1]] }; });
      const tokAt = (L) => tokens.find((t) => t.label === String(L)).at;
      const strokes = S.moves.map((m) => ({ from: tokAt(m.p), to: m.kind === "pass" ? tokAt(m.to) : mark(m.to), symbol: symOf(m.kind) }));
      return { pid, n, col, row, x0, x1, frame: pid, printed: n, tokens, strokes };
    });
  }
  const DRAWN = Object.fromEntries(PAGES.map((pg) => [pg.n, drawPage(pg)]));

  function properCross(a, b, c, d) {
    const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  }
  function perms(arr) { if (arr.length <= 1) return [arr]; const out = []; arr.forEach((x, i) => perms(arr.slice(0, i).concat(arr.slice(i + 1))).forEach((p) => out.push([x].concat(p)))); return out; }

  // Import behaviours. Each version picks one option per behaviour.
  const OPTIONS = {
    scan: [["raw", "use marks where they are on the page"], ["deskew", "straighten the page from the court lines first"]],
    symbols: [["drop", "drop symbols it does not know"], ["legend", "map symbols through the page legend"]],
    layout: [["page", "one play per page"], ["gap", "split at wide white gaps"], ["frame", "split by drawn frames"]],
    crossing: [["rejoin", "rejoin broken strokes by nearest end"], ["follow", "follow each stroke straight through a crossing"]],
    labels: [["nearest", "each number goes to its nearest circle"], ["assign", "match numbers to circles one to one"]],
    order: [["reading", "reading order (left to right, then down)"], ["printed", "printed step numbers"]] };
  const OPT_LABEL = { scan: "Tilted scans", symbols: "Unknown symbols", layout: "Plays on a page", crossing: "Crossing strokes", labels: "Player numbers", order: "Step order" };
  const VERSIONS = {
    "Import v1": { scan: "raw", symbols: "drop", layout: "page", crossing: "rejoin", labels: "nearest", order: "reading" },
    "Import v2": { scan: "deskew", symbols: "legend", layout: "gap", crossing: "rejoin", labels: "assign", order: "printed" } };
  const CORRECT = { scan: "deskew", symbols: "legend", layout: "frame", crossing: "follow", labels: "assign", order: "printed" };
  const SYMBOL_KIND = Object.fromEntries(Object.entries(KIND_SYMBOL).map(([k, s]) => [s, k]));

  function readBox(pg, box, b) {
    const fix = (pt) => (b.scan === "deskew" && pg.skew ? rot(pt, -pg.skew) : pt);
    const toks = box.tokens.map((t) => ({ at: fix(t.at), labelAt: fix(t.labelAt), label: t.label }));
    // Which circle each printed number belongs to.
    const owner = {};
    if (b.labels === "nearest") toks.forEach((t) => { let best = 0; toks.forEach((u, j) => { if (dist(t.labelAt, u.at) < dist(t.labelAt, toks[best].at)) best = j; }); owner[t.label] = best; });
    else { let bestP = null, bestC = Infinity; perms(toks.map((_, i) => i)).forEach((pm) => { let c = 0; toks.forEach((t, i) => { const d = dist(t.labelAt, toks[pm[i]].at); c += d * d; }); if (c < bestC - 1e-9) { bestC = c; bestP = pm; } }); toks.forEach((t, i) => (owner[t.label] = bestP[i])); }
    const pos = {}; const tokLabel = {};
    Object.keys(owner).sort().forEach((L) => { pos[L] = toks[owner[L]].at; if (!(owner[L] in tokLabel)) tokLabel[owner[L]] = L; });
    const nearestTok = (pt) => { let best = 0; toks.forEach((u, j) => { if (dist(pt, u.at) < dist(pt, toks[best].at)) best = j; }); return best; };
    let strokes = box.strokes.map((s) => ({ from: fix(s.from), to: fix(s.to), symbol: s.symbol }));
    if (b.crossing === "rejoin") {
      for (let i = 0; i < strokes.length; i++) for (let j = i + 1; j < strokes.length; j++) {
        const A = strokes[i], B = strokes[j];
        if (properCross(A.from, A.to, B.from, B.to)) { const t = A.to, s = A.symbol; A.to = B.to; A.symbol = B.symbol; B.to = t; B.symbol = s; }
      }
    }
    const legend = pg.custom ? Object.fromEntries(Object.entries(pg.custom).map(([k, s]) => [s, k])) : {};
    const moves = [];
    strokes.forEach((s) => {
      const kind = SYMBOL_KIND[s.symbol] || (b.symbols === "legend" ? legend[s.symbol] : undefined);
      if (!kind) return;
      const who = tokLabel[nearestTok(s.from)];
      if (!who) return;
      if (kind === "pass") { const rcv = tokLabel[nearestTok(s.to)]; if (rcv) moves.push({ p: +who, kind, to: +rcv }); }
      else moves.push({ p: +who, kind, to: s.to });
    });
    return { pid: box.pid, n: box.n, pos, moves };
  }

  function importPage(pg, b) {
    const boxes = DRAWN[pg.n];
    let groups;
    if (b.layout === "page") groups = [boxes.slice()];
    else if (b.layout === "frame") { groups = []; boxes.forEach((bx) => { let g = groups.find((G) => G[0].frame === bx.frame); if (!g) groups.push((g = [])); g.push(bx); }); }
    else {
      const xs = boxes.slice().sort((a, c) => a.x0 - c.x0); groups = [[xs[0]]]; let reach = xs[0].x1;
      for (let i = 1; i < xs.length; i++) { if (xs[i].x0 - reach >= 5) groups.push([]); groups[groups.length - 1].push(xs[i]); reach = Math.max(reach, xs[i].x1); }
    }
    return groups.map((g) => {
      const ordered = g.slice().sort(b.order === "reading" ? (a, c) => a.row - c.row || a.x0 - c.x0 : (a, c) => a.printed - c.printed || a.x0 - c.x0);
      return { title: playById[ordered[0].pid].name, steps: ordered.map((bx) => readBox(pg, bx, b)) };
    });
  }

  function runVersion(b) {
    const imported = []; PAGES.forEach((pg) => importPage(pg, b).forEach((ip) => imported.push(Object.assign({ page: pg.n }, ip))));
    const results = PLAYS.map((G) => {
      const parts = imported.filter((ip) => ip.steps.some((s) => s.pid === G.id));
      const merged = parts.some((ip) => ip.steps.some((s) => s.pid !== G.id));
      const split = parts.length > 1;
      const main = parts.find((ip) => ip.steps.some((s) => s.pid === G.id && s.n === 1)) || parts[0];
      const got = main ? main.steps.filter((s) => s.pid === G.id) : [];
      const lostSteps = G.steps.length - got.length;
      let outOfOrder = 0; got.forEach((s, i) => { if (s.n !== i + 1) outOfOrder++; });
      const issues = []; let misplaced = 0, badMoves = 0;
      got.forEach((s) => {
        const gs = G.steps[s.n - 1];
        Object.keys(gs.pos).forEach((L) => { const p = s.pos[L]; if (!p || dist(p, gs.pos[L]) > TOL) { misplaced++; issues.push(`Step ${s.n}: player ${L} ${p ? `read at (${p[0].toFixed(1)}, ${p[1].toFixed(1)}), ${dist(p, gs.pos[L]).toFixed(2)} ft from the marked spot (${gs.pos[L].join(", ")})` : "missing"}`); } });
        gs.moves.forEach((m) => {
          const ok = s.moves.some((x) => x.p === m.p && x.kind === m.kind && (m.kind === "pass" ? x.to === m.to : dist(x.to, m.to) <= TOL));
          if (!ok) { badMoves++; const same = s.moves.find((x) => x.p === m.p); issues.push(`Step ${s.n}: ${m.p} ${m.kind} ${m.kind === "pass" ? "to " + m.to : "to (" + m.to.join(", ") + ")"} ${same ? `read as ${same.kind} ${same.kind === "pass" ? "to " + same.to : "to (" + same.to.map((v) => v.toFixed(1)).join(", ") + ")"}` : "lost"}`); }
        });
      });
      if (merged) issues.unshift(`Merged with ${parts.flatMap((ip) => ip.steps).filter((s) => s.pid !== G.id).map((s) => playById[s.pid].name).filter((v, i, a) => a.indexOf(v) === i).join(", ")} into one imported play`);
      if (split) issues.unshift(`Split into ${parts.length} imported plays`);
      if (lostSteps) issues.unshift(`${lostSteps} of ${G.steps.length} steps missing from the play`);
      if (outOfOrder) issues.unshift(`Steps imported in the order ${got.map((s) => s.n).join(", ")}`);
      const pass = !merged && !split && !lostSteps && !outOfOrder && !misplaced && !badMoves;
      return { G, kind: PAGES.find((pg) => pg.n === G.page).kind, pass, merged, split, lostSteps, outOfOrder, misplaced, badMoves, issues, got };
    });
    const sum = (k) => results.reduce((a, r) => a + (typeof r[k] === "boolean" ? (r[k] ? 1 : 0) : r[k]), 0);
    return { results, imported: imported.length, passed: results.filter((r) => r.pass).length, misplaced: sum("misplaced"), badMoves: sum("badMoves"),
      stepIssues: sum("lostSteps") + sum("outOfOrder"), mergeSplit: results.filter((r) => r.merged || r.split).length };
  }

  // Court diagram: gold (outlined) next to imported (filled) for one step.
  function court(pos, moves, gold) {
    const Y = (y) => (47 - y).toFixed(2), X = (x) => x.toFixed(2);
    let s = `<svg viewBox="-1 -1 52 49" role="img" aria-label="${gold ? "hand-marked" : "imported"} step diagram" style="width:100%;max-width:300px;background:#f6f3ea;border-radius:8px">`;
    s += `<rect x="0" y="0" width="50" height="47" fill="none" stroke="#9a9384" stroke-width=".3"/><rect x="17" y="28" width="16" height="19" fill="none" stroke="#9a9384" stroke-width=".3"/><circle cx="25" cy="${Y(5.25)}" r=".9" fill="none" stroke="#c0562b" stroke-width=".35"/><path d="M3 47 L3 33 A23.75 23.75 0 0 1 47 33 L47 47" fill="none" stroke="#9a9384" stroke-width=".3"/>`;
    const col = gold ? "#2f6f4f" : "#2a4f8f";
    moves.forEach((m) => { const a = pos[m.p]; const b = m.kind === "pass" ? pos[m.to] : m.to; if (!a || !b) return;
      s += `<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="${col}" stroke-width=".45" ${m.kind === "pass" ? 'stroke-dasharray="1.2 .8"' : m.kind === "dribble" ? 'stroke-dasharray=".4 .4"' : ""}/>`;
      s += `<circle cx="${X(b[0])}" cy="${Y(b[1])}" r=".6" fill="${col}"/>`; });
    Object.keys(pos).forEach((L) => { const p = pos[L];
      s += `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="1.9" fill="${gold ? "#fff" : col}" stroke="${col}" stroke-width=".4"/><text x="${X(p[0])}" y="${(47 - p[1] + 0.8).toFixed(2)}" font-size="2.4" text-anchor="middle" fill="${gold ? col : "#fff"}" font-family="sans-serif">${esc(L)}</text>`; });
    return s + "</svg>";
  }

  const $ = (id) => document.getElementById(id);
  let ver = "Import v1", onlyBad = true; const custom = Object.assign({}, VERSIONS["Import v1"]);
  const optsOf = () => (ver === "Custom" ? custom : VERSIONS[ver]);

  function render() {
    const base = runVersion(VERSIONS["Import v1"]);
    const A = runVersion(optsOf());
    $("ehq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("ehq-custom").style.display = ver === "Custom" ? "" : "none";
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("ehq-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.passed === PLAYS.length ? "good" : "warn"})">${A.passed}<small> / ${PLAYS.length}</small></div><div class="small note">plays imported exactly right</div></div>`
      + stat(A.misplaced, "players in the wrong spot", A.misplaced) + stat(A.badMoves, "moves lost or read wrong", A.badMoves)
      + stat(A.stepIssues, "steps lost or out of order", A.stepIssues) + stat(A.mergeSplit, "plays merged or split", A.mergeSplit);
    const regress = ver === "Import v1" ? [] : A.results.filter((r, i) => !r.pass && base.results[i].pass);
    const fixed = ver === "Import v1" ? [] : A.results.filter((r, i) => r.pass && !base.results[i].pass);
    $("ehq-reg").innerHTML = ver === "Import v1" ? `Import v1 is the baseline. ${A.imported} imported plays came out of ${PAGES.length} pages that hold ${PLAYS.length} plays.`
      : `${A.imported} imported plays from ${PAGES.length} pages. Against Import v1: <span class="pill good">${fixed.length} fixed</span> ${fixed.map((r) => esc(r.G.name)).join(", ")} <span class="pill ${regress.length ? "bad" : "good"}">${regress.length} newly broken</span> ${regress.map((r) => esc(r.G.name)).join(", ")}`;
    const kinds = Object.keys(KIND_LABEL);
    $("ehq-kinds").innerHTML = `<div class="label">By kind of page</div><div class="tablewrap" style="min-width:0;overflow-x:auto"><table><thead><tr><th>Page kind</th><th>Plays right</th></tr></thead><tbody>${kinds.map((k) => { const rs = A.results.filter((r) => r.kind === k); const p = rs.filter((r) => r.pass).length; return `<tr><td>${esc(KIND_LABEL[k])}</td><td><span class="pill ${p === rs.length ? "good" : "bad"}">${p} / ${rs.length}</span></td></tr>`; }).join("")}</tbody></table></div>`;
    const b = optsOf();
    $("ehq-beh").innerHTML = `<div class="label">${esc(ver)} reads pages like this</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${Object.keys(OPTIONS).map((k) => { const o = OPTIONS[k].find((x) => x[0] === b[k]); return `<li><b>${esc(OPT_LABEL[k])}:</b> ${esc(o[1])}${b[k] === CORRECT[k] ? "" : ' <span class="pill warn">risky</span>'}</li>`; }).join("")}</ul>`;
    const list = A.results.filter((r) => !onlyBad || !r.pass);
    $("ehq-plays").innerHTML = list.map((r) => {
      const pg = PAGES.find((p) => p.n === r.G.page);
      const badStep = r.got.find((s) => r.issues.some((t) => t.startsWith(`Step ${s.n}:`))) || r.got[0];
      const diag = badStep ? `<div class="ehq-pair"><div><div class="small note">Hand-marked, step ${badStep.n}</div>${court(r.G.steps[badStep.n - 1].pos, r.G.steps[badStep.n - 1].moves, true)}</div><div><div class="small note">Imported by ${esc(ver)}, step ${badStep.n}</div>${court(badStep.pos, badStep.moves, false)}</div></div>` : "";
      return `<div class="case"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:6px"><b>${esc(r.G.name)} <span class="mono small">${r.G.id}</span></b><span><span class="pill info">page ${pg.n}: ${esc(KIND_LABEL[pg.kind])}</span> <span class="pill ${r.pass ? "good" : "bad"}">${r.pass ? "imported right" : r.issues.length + " issue" + (r.issues.length === 1 ? "" : "s")}</span></span></div>`
        + `<p class="small note" style="margin:6px 0">${esc(pg.desc)} ${r.G.steps.length} hand-marked step${r.G.steps.length === 1 ? "" : "s"}, ${r.G.steps.reduce((a, s) => a + s.moves.length, 0)} moves.</p>`
        + (r.issues.length ? `<ul class="small" style="margin:4px 0;padding-left:18px">${r.issues.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : "") + diag + "</div>";
    }).join("") || '<p class="note">Every play imports right with this version.</p>';
  }
  function renderStatic() {
    $("ehq-custom").innerHTML = `<div class="label">Pick a reading behaviour for each hard case</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${esc(OPT_LABEL[k])}<select id="ehq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("ehq-pages").innerHTML = `<div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:520px"><thead><tr><th>Page</th><th>Kind</th><th>Plays</th><th>What is on it</th></tr></thead><tbody>${PAGES.map((pg) => `<tr><td>${pg.n}</td><td>${esc(KIND_LABEL[pg.kind])}</td><td>${[...new Set(pg.boxes.map((x) => playById[x[0]].name))].map(esc).join(", ")}</td><td class="small">${esc(pg.desc)}</td></tr>`).join("")}</tbody></table></div><p class="note small">Court in feet: x 0 to 50 across, y 0 at the baseline. A player or a move end more than ${TOL} ft from the hand-marked spot counts as wrong.</p>`;
  }
  if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("ehq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("ehq-filter").onchange = () => { onlyBad = $("ehq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("ehq-c-" + k).onchange = () => { custom[k] = $("ehq-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { PLAYS, PAGES, DRAWN, VERSIONS, CORRECT, runVersion, properCross };
})();
