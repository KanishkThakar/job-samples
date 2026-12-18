/* Game recommendation backtest (demo). Synthetic play logs for child profiles aged 3 to 8 across four skill areas
   and four difficulty levels, with random tapping, shared devices, long breaks and sudden skill jumps planted on
   purpose. Each recommender version is replayed session by session using only earlier sessions, and its pick for the
   next game is judged against the true (generated) ability of the child who actually played: too hard, right or too
   easy. All children, games and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const AREAS = ["Mathematics", "Language", "Environment", "Memory & Logic"];
  const GAMES = { Mathematics: ["Berry counting", "Shape train"], Language: ["Letter pond", "Rhyme boat"], Environment: ["Forest sorting", "Weather wheel"], "Memory & Logic": ["Pair the mittens", "Path puzzle"] };
  const PATTERNS = ["clean", "random tapping", "shared device", "clean", "long break", "skill jump"];
  const SESSIONS = 36, ITEMS = 10;
  // Chance of a first-try correct answer for ability th at level L (1..4). At th = L it is 0.80.
  const pOk = (th, L) => 1 / (1 + Math.exp(-(1.6 * (th - L) + 1.4)));
  const classify = (p) => (p < 0.6 ? "too hard" : p > 0.92 ? "too easy" : "right");
  const startLevel = (age) => Math.max(1, Math.min(4, Math.round(0.5 + 0.55 * (age - 3))));

  // One child's ability per area over days: start by age, slow growth, practice gains, planted events.
  function makeChild(r, age) { const th = {}; AREAS.forEach((a) => (th[a] = Math.max(0.6, 0.5 + 0.55 * (age - 3) + 0.4 * gauss(r)))); return { age, th }; }
  function buildLogs() {
    const r = rng(20261219), kids = [];
    for (let i = 0; i < 48; i++) {
      const age = 3 + Math.floor(i / 8), pattern = PATTERNS[i % PATTERNS.length];
      const owner = makeChild(r, age), sib = pattern === "shared device" ? makeChild(r, age <= 5 ? age + 3 : age - 3) : null;
      const breakAt = pattern === "long break" ? 14 + Math.floor(r() * 10) : -1, jumpAt = pattern === "skill jump" ? 12 + Math.floor(r() * 12) : -1, jumpArea = AREAS[Math.floor(r() * 2)];
      const log = []; let day = 0;
      for (let t = 0; t < SESSIONS; t++) {
        const gap = t === breakAt ? 50 + Math.floor(r() * 21) : 1 + Math.floor(r() * 3); day += gap;
        for (const c of [owner, sib]) if (c) AREAS.forEach((a) => (c.th[a] = Math.min(4.6, c.th[a] + 0.006 * gap)));
        if (t === breakAt) AREAS.forEach((a) => (owner.th[a] = Math.max(0.6, owner.th[a] - 0.45)));
        if (t === jumpAt) owner.th[jumpArea] = Math.min(4.6, owner.th[jumpArea] + 1.1);
        const player = sib && r() < 0.4 ? sib : owner, area = AREAS[Math.floor(r() * 4)], game = GAMES[area][Math.floor(r() * 2)];
        const th = player.th[area];
        const level = Math.max(1, Math.min(4, Math.round(th + 0.7 * gauss(r))));   // what was actually played (logging policy)
        const tapping = pattern === "random tapping" && r() < 0.35;
        const p = tapping ? 1 / 3 : pOk(th, level); let first = 0; for (let k = 0; k < ITEMS; k++) if (r() < p) first++;
        const secs = +(tapping ? 1 + 0.5 * r() : Math.exp(Math.log(4 + 1.5 * level - 1.2 * (th - level)) + 0.25 * gauss(r))).toFixed(1);
        log.push({ sid: `S${i + 1}-${t + 1}`, day, area, game, level, first, items: ITEMS, secs_per_item: Math.max(0.8, secs), taps: ITEMS + (ITEMS - first) * (tapping ? 3 : 1),
          truth: { th: +th.toFixed(3), player: player === owner ? "owner" : "sibling", playerAge: player.age, tapping, afterBreak: t === breakAt, jump: t === jumpAt } });
        if (!tapping) player.th[area] = Math.min(4.6, player.th[area] + 0.02);
      }
      kids.push({ id: `P-9${String(i + 1).padStart(2, "0")}`, age, pattern, log, sibAge: sib ? sib.age : null });
    }
    return kids;
  }

  // Recommenders see only the profile's registered age and the sessions before the one being predicted.
  const REC = {
    "Recommender v1 (synthetic)": { note: "Level ladder: move up after a fast or high-scoring game in that area, down after a low score.", fn: (hist, next, age) => {
      const last = hist.filter((s) => s.area === next.area).pop(); if (!last) return startLevel(age);
      if (last.secs_per_item < 3 || last.first >= 8) return Math.min(4, last.level + 1);
      if (last.first <= 4) return Math.max(1, last.level - 1);
      return last.level; } },
    "Recommender v2 (synthetic)": { note: "Ability estimate per area, updated from first-try answers; drops games played faster than 2 s per item; lowers the estimate after a gap of more than 30 days.", fn: (hist, next, age, prm) => estimateRec(hist, next, age, prm || { k: 0.8, bias: 0 }) },
  };
  function estimateRec(hist, next, age, prm) {
    let th = 0.5 + 0.55 * (age - 3), prevDay = null; const est = {};
    for (const s of hist) {
      if (prevDay !== null && s.day - prevDay > 30) for (const a in est) est[a] -= 0.3;
      prevDay = s.day; if (s.secs_per_item < 2) continue;
      const e = est[s.area] === undefined ? th : est[s.area];
      est[s.area] = e + prm.k * (s.first / s.items - pOk(e, s.level));
    }
    if (prevDay !== null && next.day - prevDay > 30) for (const a in est) est[a] -= 0.3;
    const e = (est[next.area] === undefined ? th : est[next.area]) + prm.bias;
    let best = 1; for (let L = 1; L <= 4; L++) if (Math.abs(pOk(e, L) - 0.78) < Math.abs(pOk(e, best) - 0.78)) best = L;
    return best;
  }

  // Walk-forward replay: for session t the recommender gets log.slice(0, t) and nothing later.
  function replay(kids, fn, from, to) {
    const rows = [];
    for (const k of kids) for (let t = from || 0; t < (to || k.log.length); t++) {
      const s = k.log[t], L = fn(k.log.slice(0, t), { day: s.day, area: s.area }, k.age);
      rows.push({ kid: k, s, t, L, cls: classify(pOk(s.truth.th, L)) });
    }
    return rows;
  }
  const tally = (rows) => { const o = { n: rows.length, "too hard": 0, right: 0, "too easy": 0 }; rows.forEach((x) => o[x.cls]++); return o; };
  const group = (rows, key) => { const g = {}; rows.forEach((x) => { const k = key(x); (g[k] = g[k] || []).push(x); }); return Object.fromEntries(Object.entries(g).map(([k, v]) => [k, tally(v)])); };
  function slices(rows) {
    return {
      all: tally(rows),
      age: group(rows, (x) => "age " + x.kid.age),
      area: group(rows, (x) => x.s.area),
      pattern: {
        "clean profiles": tally(rows.filter((x) => x.kid.pattern === "clean")),
        "random-tapping games": tally(rows.filter((x) => x.s.truth.tapping)),
        "game right after a tapping game": tally(rows.filter((x) => x.t > 0 && x.kid.log[x.t - 1].truth.tapping)),
        "sibling playing on the profile": tally(rows.filter((x) => x.s.truth.player === "sibling")),
        "owner playing on a shared profile": tally(rows.filter((x) => x.kid.pattern === "shared device" && x.s.truth.player === "owner")),
        "first 5 games after a long break": tally(rows.filter((x) => { const b = x.kid.log.findIndex((s) => s.truth.afterBreak); return b >= 0 && x.t >= b && x.t < b + 5; })),
        "jump area, after the jump": tally(rows.filter((x) => { const j = x.kid.log.findIndex((s) => s.truth.jump); return j >= 0 && x.t >= j && x.s.area === jumpAreaOf(x.kid, j); })),
      },
    };
  }
  // The jump area is the one whose true ability rose by about 1.1 at the jump session.
  function jumpAreaOf(kid, j) { const before = {}; for (let t = j - 1; t >= 0; t--) if (before[kid.log[t].area] === undefined && kid.log[t].truth.player === "owner") before[kid.log[t].area] = kid.log[t].truth.th; for (let t = j; t < kid.log.length; t++) { const a = kid.log[t].area; if (before[a] !== undefined && kid.log[t].truth.th - before[a] > 0.9) return a; } return null; }

  // Tuning leak: pick v2's step size and bias per child on the very games it is then judged on, vs on that child's
  // earlier games only. Both are judged on games 19 to 36.
  function leak(kids) {
    const grid = []; for (const k of [0.3, 0.6, 0.9, 1.3, 1.8]) for (const bias of [-0.6, -0.3, 0, 0.3, 0.6]) grid.push({ k, bias });
    const right = (kid, prm, a, b) => replay([kid], (h, n, age) => estimateRec(h, n, age, prm), a, b).filter((x) => x.cls === "right").length;
    let inS = 0, outS = 0, base = 0, n = 0;
    for (const kid of kids) {
      let bi = grid[0], bo = grid[0], vi = -1, vo = -1;
      for (const g of grid) { const a = right(kid, g, 18, 36), b = right(kid, g, 0, 18); if (a > vi) { vi = a; bi = g; } if (b > vo) { vo = b; bo = g; } }
      inS += vi; outS += right(kid, bo, 18, 36); base += right(kid, { k: 0.8, bias: 0 }, 18, 36); n += 18; void bi;
    }
    return { n, inS, outS, base };
  }

  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const COL = { "too hard": "var(--bad)", right: "var(--good)", "too easy": "var(--warn)" };
  const stack = (label, o) => `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span>${esc(label)}</span><span class="mono small">${pct(o.right, o.n)}% right · n ${o.n}</span></div><div class="bar" style="display:flex">${["too hard", "right", "too easy"].map((c) => `<span title="${c}: ${o[c]}" style="position:static;display:block;width:${o.n ? (100 * o[c]) / o.n : 0}%;background:${COL[c]}"></span>`).join("")}</div></div>`;
  function timeline(kid, area, rows) {
    const pts = rows.filter((x) => x.kid === kid && x.s.area === area); if (!pts.length) return '<p class="note">No games in this area for this profile.</p>';
    const W = 640, H = 210, l = 34, rgt = 10, top = 10, bot = 28, n = pts.length, X = (i) => l + (n === 1 ? 0 : (i * (W - l - rgt)) / (n - 1)), Y = (v) => top + ((4.5 - v) * (H - top - bot)) / 4;
    const band = pts.map((x, i) => [X(i), Y(Math.min(4.5, x.s.truth.th + 0.62)), Y(Math.max(0.5, x.s.truth.th - 0.65))]);
    const poly = band.map((b) => `${b[0]},${b[1]}`).join(" ") + " " + band.slice().reverse().map((b) => `${b[0]},${b[2]}`).join(" ");
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;background:#fff;border:1px solid var(--line);border-radius:8px">
      ${[1, 2, 3, 4].map((L) => `<line x1="${l}" x2="${W - rgt}" y1="${Y(L)}" y2="${Y(L)}" stroke="#e5e5e5"/><text x="6" y="${Y(L) + 4}" font-size="11" fill="#777">L${L}</text>`).join("")}
      <polygon points="${poly}" fill="rgba(46,160,90,.16)" stroke="none"/>
      ${pts.map((x, i) => `<circle cx="${X(i)}" cy="${Y(x.L)}" r="5" fill="${x.cls === "right" ? "#2e9a5a" : x.cls === "too hard" ? "#c8463c" : "#d69a1e"}"><title>${esc(x.s.sid)} day ${x.s.day}: recommended L${x.L} (${x.cls}); played by ${x.s.truth.player}${x.s.truth.tapping ? ", random tapping" : ""}</title></circle>${x.s.truth.tapping ? `<text x="${X(i) - 4}" y="${H - 14}" font-size="11" fill="#c8463c">×</text>` : ""}${x.s.truth.player === "sibling" ? `<text x="${X(i) - 3}" y="${H - 14}" font-size="10" fill="#555">s</text>` : ""}${x.s.truth.afterBreak ? `<text x="${X(i) - 8}" y="${H - 3}" font-size="10" fill="#555">break</text>` : ""}${x.s.truth.jump ? `<text x="${X(i) - 8}" y="${H - 3}" font-size="10" fill="#555">jump</text>` : ""}`).join("")}
    </svg><div class="note">Green band: levels that are right for the child actually playing (true ability, from the generator). Dots: what the recommender picked from earlier games only. × random tapping, s sibling playing.</div>`;
  }

  let KIDS = null, RES = {}, cur = "Recommender v2 (synthetic)";
  function render() {
    const rows = RES[cur], S = slices(rows), other = Object.keys(REC).find((k) => k !== cur), O = slices(RES[other]);
    document.getElementById("akd-tabs").innerHTML = Object.keys(REC).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.querySelectorAll("#akd-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; render(); }));
    const a = S.all;
    document.getElementById("akd-out").innerHTML = `<p class="small">${esc(REC[cur].note)}</p><div class="grid3">
      <div class="card"><div class="label">Next game right</div><div class="stat">${pct(a.right, a.n)}%</div><div class="note">${a.right} of ${a.n} replayed games · ${esc(other)}: ${pct(O.all.right, O.all.n)}%</div></div>
      <div class="card"><div class="label">Too hard</div><div class="stat" style="color:var(--bad)">${pct(a["too hard"], a.n)}%</div><div class="note">${a["too hard"]} games where the child would get under 60% right first try.</div></div>
      <div class="card"><div class="label">Too easy</div><div class="stat" style="color:var(--warn)">${pct(a["too easy"], a.n)}%</div><div class="note">${a["too easy"]} games where the child would get over 92% right first try.</div></div></div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">By profile age</div>${Object.entries(S.age).map(([k, v]) => stack(k, v)).join("")}<div class="label" style="margin-top:12px">By skill area</div>${Object.entries(S.area).map(([k, v]) => stack(k, v)).join("")}</div>
      <div class="card"><div class="label">By planted pattern</div>${Object.entries(S.pattern).map(([k, v]) => stack(k, v)).join("")}<div class="note" style="margin-top:8px"><span class="pill bad">too hard</span> <span class="pill good">right</span> <span class="pill warn">too easy</span></div></div></div>`;
    const kid = KIDS[+document.getElementById("akd-kid").value], area = document.getElementById("akd-area").value;
    document.getElementById("akd-tl").innerHTML = `<div class="small" style="margin-bottom:6px">${esc(kid.id)} · profile age ${kid.age} · ${esc(kid.pattern)}${kid.sibAge ? ` (sibling aged ${kid.sibAge})` : ""}</div>` + timeline(kid, area, rows);
  }
  window.addEventListener("DOMContentLoaded", () => {
    KIDS = buildLogs();
    for (const [n, r] of Object.entries(REC)) RES[n] = replay(KIDS, r.fn);
    document.getElementById("akd-kid").innerHTML = KIDS.map((k, i) => `<option value="${i}">${k.id} · age ${k.age} · ${k.pattern}</option>`).join("");
    document.getElementById("akd-kid").value = String(KIDS.findIndex((k) => k.pattern === "random tapping"));
    document.getElementById("akd-area").innerHTML = AREAS.map((a) => `<option>${esc(a)}</option>`).join("");
    ["akd-kid", "akd-area"].forEach((id) => (document.getElementById(id).onchange = render));
    const L = leak(KIDS);
    document.getElementById("akd-leak").innerHTML = `<div class="grid3"><div class="card"><div class="label">Tuned on the games it is judged on</div><div class="stat">${pct(L.inS, L.n)}%</div><div class="note">Best step size and bias per child, picked on games 19 to 36 and scored on the same games.</div></div>
      <div class="card"><div class="label">Tuned on earlier games only</div><div class="stat">${pct(L.outS, L.n)}%</div><div class="note">Picked on games 1 to 18 of each child, scored on 19 to 36.</div></div>
      <div class="card"><div class="label">Default settings, no tuning</div><div class="stat">${pct(L.base, L.n)}%</div><div class="note">Step size 0.8, bias 0, scored on games 19 to 36.</div></div></div>`;
    document.getElementById("akd-dl").onclick = () => { const q = (v) => `"${String(v).replace(/"/g, '""')}"`; const lines = ["profile,profile_age,session,day,skill_area,game,level,first_try_correct,items,secs_per_item,taps"]; KIDS.forEach((k) => k.log.forEach((s) => lines.push([k.id, k.age, s.sid, s.day, s.area, s.game, s.level, s.first, s.items, s.secs_per_item, s.taps].map(q).join(",")))); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = "alpa-synthetic-play-logs.csv"; a.click(); };
    render();
  });
})();
