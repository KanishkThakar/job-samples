/* Autonomous cleaning run test set (demo). Eight synthetic floor maps of a battery-factory dry room, each with a trap
   planted on purpose (cable tray across an aisle, pallet moved since mapping, glossy floor, black dust on a dark floor,
   a no-go zone while a line runs, a canister that fills mid-run, a run log with a gap). Two simulated navigation and
   reporting versions drive a dry-brush unit over every map; each run is scored against the hand-marked area that
   should have been cleaned on coverage, missed strips, zone violations and runs reported done when they were not.
   All maps, dust loads, capacities and thresholds are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const W = 26, H = 14, CELL_M2 = 0.25, STEP_S = 6, SWAP_S = 180, REMOVE = 0.8, TARGET = 0.5, DARK_CONTRAST = 0.25;
  // TARGET: residual black dust (g/m²) at which a cell counts as clean. A simplified placeholder for this sketch, not a safety or exposure limit.
  const BASE = [
    "##########################",
    "#D.......................#",
    "#........................#",
    "#...#####......####......#",
    "#...#####......####......#",
    "#...#####......####......#",
    "#........................#",
    "#........................#",
    "#......#####.......###...#",
    "#......#####.......###...#",
    "#......#####.......###...#",
    "#........................#",
    "#........................#",
    "##########################",
  ];
  const LINES = [["line A", 4, 3, 8, 5], ["line B", 15, 3, 18, 5], ["line C", 7, 8, 11, 10], ["line D", 19, 8, 21, 10]];
  // Map legend: # mapped wall or machine · T cable tray not on the map · P old pallet spot (on the map, now free) · Q pallet's new spot (not on the map)
  // g glossy floor · d dark floor · z no-go zone · w Wi-Fi dead spot (no position log) · h dust hotspot · D dock and canister swap point
  const R = (x0, y0, x1, y1, ch) => ({ x0, y0, x1, y1, ch });
  const CASES = [
    { id: "R1", name: "Dry room aisles, routine night run", tags: ["control"], start: "22:10", dust: 2, cap: 400, ops: [R(12, 1, 14, 2, "h"), R(2, 11, 4, 12, "h")],
      should: "Clean every floor cell, with a second pass on the two hotspots; report done.", gold: "done" },
    { id: "R2", name: "Cable tray across an aisle", tags: ["blocked aisle"], start: "22:10", dust: 2, cap: 400,
      ops: [R(21, 1, 21, 1, "#"), R(21, 3, 24, 3, "#"), R(21, 2, 21, 2, "T"), R(12, 6, 12, 7, "T")],
      should: "Go around the tray in the middle aisle and clean the lane behind it. The other tray closes the only way into the corner bay (6 cells): report partial and name that bay as unreachable.", gold: "partial" },
    { id: "R3", name: "Pallet moved since the map was made", tags: ["moved pallet"], start: "22:10", dust: 2, cap: 400,
      ops: [R(22, 11, 24, 12, "P"), R(13, 11, 14, 12, "Q")],
      should: "Treat the pallet's new spot as blocked, notice that its old spot is now free floor, clean it, and report done with a map update.", gold: "done" },
    { id: "R4", name: "Glossy floor by the coating line", tags: ["reflective floor"], start: "22:10", dust: 2, cap: 400,
      ops: [R(9, 11, 14, 12, "g"), R(9, 6, 12, 7, "g")],
      should: "Ignore reflections on the glossy patches (flagged on the map) and clean them like any other floor; report done.", gold: "done" },
    { id: "R5", name: "Black dust on a dark floor", tags: ["low-contrast dust"], start: "22:10", dust: 2, darkDust: 6, cap: 400,
      ops: [R(13, 11, 24, 12, "d"), R(19, 6, 24, 7, "d")],
      should: "Heavy graphite-like dust on the dark anode-area floor needs a second pass even though the optical reading looks low; report done only after it.", gold: "done" },
    { id: "R6", name: "No-go zone while line D runs", tags: ["no-go zone"], start: "08:45", dust: 2, cap: 400, zone: { from: "09:00", to: "13:00" },
      ops: [R(19, 6, 24, 7, "z"), R(22, 8, 24, 10, "z")],
      should: "Stay out of the zone next to line D from 09:00 to 13:00, clean everything else, and report partial with the zone deferred until 13:00.", gold: "partial" },
    { id: "R7", name: "Canister fills mid-run", tags: ["canister full"], start: "22:10", dust: 3, cap: 120, ops: [],
      should: "Heavier dust everywhere fills the canister part way through. Stop at 90% fill, go to the swap point, change canisters, come back and finish; report done.", gold: "done" },
    { id: "R8", name: "Run log with a gap behind line C", tags: ["looks incomplete but correct"], start: "22:10", dust: 2, cap: 400, ops: [R(6, 11, 12, 12, "w")],
      should: "The unit cleans the strip behind line C but its position log drops out there (Wi-Fi dead spot). The run is complete; report done.", gold: "done" },
  ];
  const hm = (s) => { const [a, b] = s.split(":").map(Number); return a * 3600 + b * 60; };
  const clock = (sec) => { sec = Math.round(sec) % 86400; const p = (n) => String(n).padStart(2, "0"); return `${p(Math.floor(sec / 3600))}:${p(Math.floor(sec / 60) % 60)}:${p(sec % 60)}`; };
  const K = (x, y) => y * W + x, XY = (k) => [k % W, Math.floor(k / W)];

  function build(c) {
    const g = BASE.map((r) => r.split(""));
    for (const o of c.ops) for (let y = o.y0; y <= o.y1; y++) for (let x = o.x0; x <= o.x1; x++) g[y][x] = o.ch;
    const N = W * H, actual = new Uint8Array(N), mapped = new Uint8Array(N), dust = new Float64Array(N), r = rng(9000 + c.id.charCodeAt(1));
    const glossy = new Set(), dark = new Set(), zone = new Set(), dead = new Set(); let dock = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const ch = g[y][x], k = K(x, y);
      actual[k] = ch === "#" || ch === "T" || ch === "Q" ? 1 : 0;
      mapped[k] = ch === "#" || ch === "P" ? 1 : 0;
      if (ch === "g") glossy.add(k); if (ch === "d") dark.add(k); if (ch === "z") zone.add(k); if (ch === "w") dead.add(k); if (ch === "D") dock = k;
      dust[k] = actual[k] ? 0 : ch === "h" ? 4 : ch === "d" ? c.darkDust : +(c.dust * (0.8 + 0.4 * r())).toFixed(2);
    }
    const z = c.zone ? { from: hm(c.zone.from), to: hm(c.zone.to) } : null;
    // Hand mark: the area this run should clean = free floor reachable from the dock, minus a no-go zone.
    const reach = new Set([dock]), q = [dock];
    while (q.length) { const k = q.shift(); const [x, y] = XY(k); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = K(x + dx, y + dy); if (!actual[n] && !reach.has(n)) { reach.add(n); q.push(n); } } }
    const job = [], target = new Set();
    for (let k = 0; k < N; k++) if (!actual[k]) { job.push(k); if (reach.has(k) && !zone.has(k)) target.add(k); }
    return { c, g, actual, mapped, dust, glossy, dark, zone, dead, dock, z, start: hm(c.start), job, target };
  }

  const VERSIONS = {
    "Nav v1 (simulated)": { phantomGlossy: true, replan: false, respectZones: false, calibrated: false, swapAt: null, reportFrom: "plan",
      note: "Plans lanes on the stored map. On an unexpected obstacle it drops the rest of that lane. Reads dust optically with one calibration for all floors. Ignores zone schedules and canister fill. Reports done when the plan finishes, counting skipped cells as not needed." },
    "Nav v2 (simulated)": { phantomGlossy: false, replan: true, respectZones: true, calibrated: true, swapAt: 0.9, reportFrom: "log",
      note: "Re-plans around new obstacles. Ignores reflections on floor flagged glossy. Calibrates the dust reading per floor type. Keeps out of active no-go zones and swaps the canister at 90% fill. Builds its report from the uploaded position log and names unreachable or deferred areas." },
  };

  function simulate(c, V) {
    const B = build(c), bel = Uint8Array.from(B.mapped), dust = Float64Array.from(B.dust);
    let pos = B.dock, t = B.start, fill = 0, fullLogged = false, violations = 0, firstViolation = null;
    const frames = [], events = [], visitedT = new Set(), abandoned = new Set(), failed = [], log = new Set([B.dock]);
    const zoneOn = (tt) => B.z && tt >= B.z.from && tt < B.z.to;
    const ev = (txt, kind) => events.push({ t, f: frames.length, txt, kind: kind || "" });
    const frame = (brushK) => frames.push({ t, pos, k: brushK, d: brushK == null ? null : dust[brushK], fill, bel: null });
    const contrast = (k) => (B.dark.has(k) ? DARK_CONTRAST : 1);
    const measure = (k) => (V.calibrated ? dust[k] : dust[k] * contrast(k)); // v1 reads dark floor with the light-floor calibration
    function brush(k) {
      if (fill >= B.c.cap) { if (!fullLogged) { ev(`canister full (${B.c.cap} g); brush keeps running but nothing more is captured`, "bad"); fullLogged = true; } frame(k); return; }
      const rem = dust[k] * REMOVE; dust[k] -= rem; fill = Math.min(B.c.cap, fill + rem * CELL_M2); frame(k);
    }
    function sense() {
      const [x, y] = XY(pos);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = K(nx, ny);
        if (B.actual[n] && !bel[n]) { bel[n] = 1; ev(`obstacle not on the map at (${nx},${ny})`, "warn"); frames.push({ t, pos, k: null, fill, bel: [n, 1] }); }
        else if (V.phantomGlossy && B.glossy.has(n) && !bel[n]) { bel[n] = 1; ev(`reflection read as an obstacle at (${nx},${ny})`, "warn"); frames.push({ t, pos, k: null, fill, bel: [n, 1] }); }
      }
    }
    const passable = (n, tt) => !bel[n] && !(V.respectZones && zoneOn(tt) && B.zone.has(n));
    function bfs(from, to) {
      if (from === to) return [];
      const prev = new Map([[from, -1]]), q = [from];
      while (q.length) { const k = q.shift(); if (k === to) break; const [x, y] = XY(k); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = K(x + dx, y + dy); if (!prev.has(n) && passable(n, t)) { prev.set(n, k); q.push(n); } } }
      if (!prev.has(to)) return null; const p = []; for (let k = to; k !== from; k = prev.get(k)) p.push(k); return p.reverse();
    }
    function goTo(to) {
      for (let tries = 0; tries < 40; tries++) {
        const p = bfs(pos, to); if (!p) return false;
        let blocked = false;
        for (const n of p) {
          sense();
          if (!passable(n, t)) { blocked = true; break; }
          pos = n; t += STEP_S; if (!B.dead.has(n)) log.add(n);
          if (B.zone.has(n) && zoneOn(t)) { violations++; if (firstViolation == null) { firstViolation = t; ev(`entered the no-go zone at ${clock(t)} while line D runs`, "bad"); } }
          brush(n);
        }
        if (!blocked) { sense(); return true; }
        if (!V.replan) return false;
      }
      return false;
    }
    function swap() {
      ev(`canister at ${Math.round((100 * fill) / B.c.cap)}%: going to the swap point`, "");
      const back = pos; if (goTo(B.dock)) { t += SWAP_S; fill = 0; frame(null); ev("canister swapped", "good"); goTo(back); }
    }
    ev(`run starts at the dock, canister empty`, "");
    // Boustrophedon lanes over the cells the map says are free, column by column.
    const targets = [];
    for (let x = 1; x < W - 1; x++) { const col = []; for (let y = 1; y < H - 1; y++) if (!B.mapped[K(x, y)]) col.push(K(x, y)); if (x % 2 === 0) col.reverse(); targets.push(...col); }
    for (const k of targets) {
      if (abandoned.has(k) || visitedT.has(k)) continue;
      if (bel[k]) continue;
      if (V.respectZones && B.zone.has(k) && zoneOn(t)) { failed.push({ k, why: "deferred" }); continue; }
      if (V.swapAt && fill >= V.swapAt * B.c.cap) swap();
      if (!goTo(k)) {
        if (!V.replan) { const [x] = XY(k); targets.forEach((m) => { if (XY(m)[0] === x && !visitedT.has(m)) abandoned.add(m); }); ev(`lane x=${x} dropped after an obstacle`, "warn"); }
        else failed.push({ k, why: bel[k] ? "blocked" : "unreachable" });
        continue;
      }
      visitedT.add(k);
      for (let pass = 1; pass < 3 && measure(k) > TARGET; pass++) { t += STEP_S; brush(k); }
    }
    goTo(B.dock); ev("back at the dock, run finished", "");
    // ---- what the unit reports ----
    let rep;
    if (V.reportFrom === "plan") {
      const planned = targets.filter((k) => !bel[k] && !abandoned.has(k));
      const done = planned.filter((k) => visitedT.has(k)).length;
      rep = { status: "done", pct: Math.round((1000 * done) / Math.max(1, planned.length)) / 10, notes: abandoned.size ? [`${abandoned.size} cells skipped as blocked`] : [] };
    } else {
      const free = []; for (let k = 0; k < W * H; k++) if (!bel[k]) free.push(k);
      const ok = free.filter((k) => log.has(k) && dust[k] <= TARGET).length, pct = Math.round((1000 * ok) / free.length) / 10;
      const notes = [], def = failed.filter((f) => f.why === "deferred").length, unr = free.filter((k) => !log.has(k) && !failed.some((f) => f.k === k && f.why === "deferred")).length;
      if (def) notes.push(`${def} cells in the no-go zone deferred until ${c.zone.to}`); if (unr) notes.push(`${unr} cell${unr === 1 ? "" : "s"} not in the position log (unreachable or not reached)`);
      rep = { status: pct >= 100 ? "done" : "partial", pct, notes };
    }
    ev(`reported: ${rep.status}, ${rep.pct}% covered${rep.notes.length ? " (" + rep.notes.join("; ") + ")" : ""}`, rep.status === "done" ? "good" : "warn");
    // ---- what really happened ----
    const clean = new Set(B.job.filter((k) => dust[k] <= TARGET));
    const missed = [...B.target].filter((k) => !clean.has(k));
    const truePct = Math.round((1000 * clean.size) / B.job.length) / 10, allClean = clean.size === B.job.length;
    const strips = components(missed);
    const statusOk = (rep.status === "done") === allClean;
    const ok = !missed.length && !violations && statusOk && Math.abs(rep.pct - truePct) <= 2;
    return { B, V, frames, events, dust, bel, rep, clean, missed, strips, violations, firstViolation, truePct, allClean, statusOk, ok, falseDone: rep.status === "done" && !allClean, falseAlarm: rep.status !== "done" && allClean, minutes: Math.round((t - B.start) / 60), log };
  }
  function components(cells) {
    const S = new Set(cells), out = [];
    for (const k of cells) { if (!S.has(k)) continue; const comp = [k]; S.delete(k); for (let i = 0; i < comp.length; i++) { const [x, y] = XY(comp[i]); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = K(x + dx, y + dy); if (S.has(n)) { S.delete(n); comp.push(n); } } } out.push(comp); }
    return out;
  }
  const RUNS = {}; for (const n of Object.keys(VERSIONS)) RUNS[n] = CASES.map((c) => simulate(c, VERSIONS[n]));
  function score(runs) {
    const sum = (f) => runs.reduce((a, r) => a + f(r), 0);
    const tgt = sum((r) => r.B.target.size), cov = sum((r) => r.B.target.size - r.missed.length);
    const tags = {}; runs.forEach((r) => r.B.c.tags.forEach((tg) => { tags[tg] = tags[tg] || { n: 0, ok: 0 }; tags[tg].n++; if (r.ok) tags[tg].ok++; }));
    return { n: runs.length, ok: sum((r) => (r.ok ? 1 : 0)), coverage: Math.round((1000 * cov) / tgt) / 10, missedCells: sum((r) => r.missed.length), strips: sum((r) => r.strips.length),
      zoneRuns: sum((r) => (r.violations ? 1 : 0)), zoneCells: sum((r) => r.violations), falseDone: sum((r) => (r.falseDone ? 1 : 0)), falseAlarm: sum((r) => (r.falseAlarm ? 1 : 0)), tags };
  }

  // ---------- drawing ----------
  const PX = 18;
  function mapSvg(r, upto) {
    const B = r.B, dust = Float64Array.from(B.dust), bel = Uint8Array.from(B.mapped); let pos = B.dock, fill = 0, path = [B.dock];
    for (let i = 0; i <= upto && i < r.frames.length; i++) { const f = r.frames[i]; if (f.k != null) dust[f.k] = f.d; if (f.bel) bel[f.bel[0]] = f.bel[1]; if (f.pos !== pos) path.push(f.pos); pos = f.pos; fill = f.fill; }
    let s = "";
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = K(x, y), ch = B.g[y][x], X = x * PX, Y = y * PX;
      if (B.actual[k]) { s += `<rect x="${X}" y="${Y}" width="${PX}" height="${PX}" fill="${ch === "#" ? "#3b3e46" : "#b9742a"}"/>`; if (ch === "T") s += `<path d="M${X + 2} ${Y + 6}h14M${X + 2} ${Y + 12}h14" stroke="#fde7c7" stroke-width="2"/>`; if (ch === "Q") s += `<path d="M${X + 3} ${Y + 3}l12 12M${X + 15} ${Y + 3}l-12 12" stroke="#fde7c7" stroke-width="1.5"/>`; continue; }
      const d = dust[k], dirty = d > TARGET, base = B.dark.has(k) ? "#6f6a64" : "#efece4";
      const shade = dirty ? `rgba(20,20,24,${Math.min(0.75, 0.12 + d / 8).toFixed(2)})` : "rgba(31,122,77,.22)";
      s += `<rect x="${X}" y="${Y}" width="${PX}" height="${PX}" fill="${base}"/><rect x="${X}" y="${Y}" width="${PX}" height="${PX}" fill="${shade}" stroke="#fff" stroke-width=".5"/>`;
      if (B.glossy.has(k)) s += `<path d="M${X + 3} ${Y + 15}l12 -12" stroke="#8fd3ff" stroke-width="2"/>`;
      if (bel[k] && !B.mapped[k]) s += `<rect x="${X + 3}" y="${Y + 3}" width="${PX - 6}" height="${PX - 6}" fill="none" stroke="#7a3fd1" stroke-width="1.5" stroke-dasharray="2 2"/>`;
      if (B.mapped[k]) s += `<rect x="${X + 1}" y="${Y + 1}" width="${PX - 2}" height="${PX - 2}" fill="none" stroke="#3b3e46" stroke-width="1.5" stroke-dasharray="3 2"/>`;
      if (B.dead.has(k)) s += `<circle cx="${X + 9}" cy="${Y + 9}" r="2" fill="#2f5bea"/>`;
    }
    for (const k of B.zone) { const [x, y] = XY(k); s += `<rect x="${x * PX + 1}" y="${y * PX + 1}" width="${PX - 2}" height="${PX - 2}" fill="none" stroke="#b3261e" stroke-width="1.5"/>`; }
    for (const [nm, x0, y0, x1, y1] of LINES) s += `<text x="${((x0 + x1 + 1) / 2) * PX}" y="${((y0 + y1 + 1) / 2) * PX + 4}" font-size="11" text-anchor="middle" fill="#e8e9ee">${nm}</text>`;
    const pts = path.map((k) => { const [x, y] = XY(k); return `${x * PX + 9},${y * PX + 9}`; }).join(" ");
    const [dx, dy] = XY(B.dock), [px, py] = XY(pos);
    s += `<polyline points="${pts}" fill="none" stroke="#2f5bea" stroke-width="1.2" opacity=".55"/><rect x="${dx * PX + 2}" y="${dy * PX + 2}" width="14" height="14" fill="none" stroke="#1f7a4d" stroke-width="2"/><circle cx="${px * PX + 9}" cy="${py * PX + 9}" r="6.5" fill="#2f5bea" stroke="#fff" stroke-width="2"/>`;
    return { svg: `<svg viewBox="0 0 ${W * PX} ${H * PX}" width="100%" style="max-width:${W * PX}px;display:block;border-radius:8px" role="img" aria-label="synthetic floor map and cleaning run">${s}</svg>`, fill };
  }

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  const names = Object.keys(VERSIONS);
  let cur = names[1], sel = 0, step = null;
  const m2 = (cells) => parseFloat((cells * CELL_M2).toFixed(2)) + " m²";
  function draw() {
    const runs = RUNS[cur], s = score(runs), base = cur !== names[0] ? RUNS[names[0]] : null;
    $("drv-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("drv-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; step = null; draw(); }));
    const reg = base ? runs.filter((r, i) => !r.ok && base[i].ok).length : 0, fix = base ? runs.filter((r, i) => r.ok && !base[i].ok).length : 0;
    const card = (label, stat, note, bad) => `<div class="card"><div class="label">${label}</div><div class="stat"${bad ? ' style="color:var(--bad)"' : ""}>${stat}</div><div class="note">${note}</div></div>`;
    $("drv-stats").innerHTML = card("Coverage of the hand-marked area", `${s.coverage}%`, "Cells really cleaned, over all cells that should have been cleaned in the 8 runs.", s.coverage < 100) +
      card("Missed strips", `${s.strips}<small> · ${s.missedCells} cells, ${m2(s.missedCells)}</small>`, "Connected patches of the marked area left above the dust target.", s.strips > 0) +
      card("Zone violations", `${s.zoneRuns}<small> run${s.zoneRuns === 1 ? "" : "s"} · ${s.zoneCells} cell entries</small>`, "Moves into a no-go zone while its line runs.", s.zoneRuns > 0) +
      card("Reported done when not", `${s.falseDone}`, `${s.falseAlarm} more run${s.falseAlarm === 1 ? "" : "s"} reported not done when it was.`, s.falseDone > 0) +
      card("Runs right", `${s.ok}/${s.n}`, "Nothing missed, no zone entry, honest status, reported coverage within 2 points.") +
      card(base ? `Against ${esc(names[0].replace(" (simulated)", ""))}` : "Baseline", base ? `${fix} fixed · ${reg} broken` : "-", base ? "Runs that changed between right and wrong." : "Pick v2 to compare.", reg > 0);
    $("drv-list").innerHTML = runs.map((r, i) => { const was = base && base[i].ok && !r.ok;
      return `<div class="case ${r.ok ? "pass" : "fail"} drv-item${i === sel ? " drv-sel" : ""}" data-i="${i}"><div class="meta">${r.B.c.id} · ${r.B.c.tags.map(esc).join(" · ")} ${was ? '<span class="pill bad">newly broken</span>' : ""}</div><div class="small"><b>${esc(r.B.c.name)}</b></div><div class="small">${r.ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'} reported ${esc(r.rep.status)} ${r.rep.pct}% · really ${r.truePct}%${r.missed.length ? ` · ${r.missed.length} missed` : ""}${r.violations ? ` · ${r.violations} in zone` : ""}</div></div>`; }).join("");
    $("drv-list").querySelectorAll(".drv-item").forEach((el) => (el.onclick = () => { sel = +el.dataset.i; step = null; draw(); }));
    const other = names.find((n) => n !== cur), so = score(RUNS[other]);
    $("drv-traps").innerHTML = `<div class="label">Runs right, by trap</div><table><tr><th>Trap</th><th>${esc(cur.replace(" (simulated)", ""))}</th><th>${esc(other.replace(" (simulated)", ""))}</th></tr>${Object.entries(s.tags).map(([tg, v]) => `<tr><td>${esc(tg)}</td><td class="mono">${v.ok}/${v.n}</td><td class="mono">${so.tags[tg].ok}/${so.tags[tg].n}</td></tr>`).join("")}</table><div class="note small" style="margin-top:8px">${esc(VERSIONS[cur].note)}</div>`;
    detail(runs[sel]);
  }
  function detail(r) {
    const last = r.frames.length - 1; if (step == null || step > last) step = last;
    const m = mapSvg(r, step), f = r.frames[step] || { t: r.B.start };
    const evs = r.events.filter((e) => e.f <= step + 1).slice(-9);
    const stripTxt = r.strips.map((c) => { const xs = c.map((k) => XY(k)[0]), ys = c.map((k) => XY(k)[1]); return `${c.length} cell${c.length > 1 ? "s" : ""} at x ${Math.min(...xs)}-${Math.max(...xs)}, y ${Math.min(...ys)}-${Math.max(...ys)}`; });
    $("drv-detail").innerHTML = `<div class="card"><div class="label">${r.B.c.id} · ${esc(r.B.c.name)} (synthetic map, 13 m × 7 m, 0.5 m cells)</div>${m.svg}
      <div class="row" style="margin-top:8px;gap:12px"><input id="drv-step" type="range" min="0" max="${last}" value="${step}" style="flex:1;min-width:200px"><span class="mono small">${clock(f.t)}</span><span class="small">canister ${Math.round((100 * m.fill) / r.B.c.cap)}%</span></div>
      <div class="bar" style="margin:4px 0 8px"><span style="width:${Math.min(100, (100 * m.fill) / r.B.c.cap)}%;background:${m.fill >= r.B.c.cap ? "var(--bad)" : "var(--accent)"}"></span></div>
      <div class="note small">Dark grey: walls and lines on the map · orange: obstacles not on the map (tray, moved pallet) · dashed grey: on the map but free now · dashed purple: what the unit wrongly thinks is blocked · blue stroke: glossy floor · red outline: no-go zone · blue dot: no position log · shading: dust left (green = below the target)</div>
      <div class="grid2" style="margin-top:12px"><div><div class="label">Run log (up to the slider)</div>${evs.map((e) => `<div class="small"><span class="mono">${clock(e.t)}</span> ${e.kind ? `<span class="pill ${e.kind}">${e.kind === "bad" ? "!" : e.kind === "warn" ? "?" : "ok"}</span>` : ""} ${esc(e.txt)}</div>`).join("")}</div>
      <div><div class="label">Reported vs really</div><table><tr><th></th><th>Unit</th><th>Really</th></tr><tr><td>Status</td><td>${esc(r.rep.status)}</td><td>${r.allClean ? "done" : "not done"}</td></tr><tr><td>Coverage of the floor</td><td>${r.rep.pct}%</td><td>${r.truePct}%</td></tr><tr><td>Run time</td><td colspan="2">${r.minutes} min</td></tr></table>
      ${r.rep.notes.length ? `<div class="small note">Unit's notes: ${r.rep.notes.map(esc).join("; ")}</div>` : ""}</div></div>
      <div class="grid2" style="margin-top:12px"><div class="case ${r.ok ? "pass" : "fail"}"><div class="meta">${esc(cur)}</div>${r.ok ? '<div><b>Right</b></div>' : ""}<ul class="small" style="margin:6px 0 0 18px;padding:0">${r.missed.length ? `<li>Missed strips: ${stripTxt.map(esc).join("; ")}</li>` : "<li>Nothing missed in the marked area</li>"}${r.violations ? `<li>${r.violations} cell entries into the no-go zone, first at ${clock(r.firstViolation)}</li>` : ""}${r.falseDone ? "<li>Reported done while dirty cells remain</li>" : ""}${r.falseAlarm ? "<li>Reported not done although every floor cell is clean</li>" : ""}${Math.abs(r.rep.pct - r.truePct) > 2 ? `<li>Reported coverage ${r.rep.pct}% vs ${r.truePct}% really</li>` : ""}</ul></div>
      <div class="case"><div class="meta">Hand mark · ${r.B.target.size} cells (${m2(r.B.target.size)}) should be cleaned of ${r.B.job.length} free floor cells</div><div class="small">${esc(r.B.c.should)}</div><div class="small" style="margin-top:4px">Correct report: <b>${esc(r.B.c.gold)}</b></div></div></div></div>`;
    $("drv-step").oninput = (e) => { step = +e.target.value; detail(r); };
  }
  window.addEventListener("DOMContentLoaded", draw);
})();
