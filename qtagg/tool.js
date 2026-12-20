/* Propulsion plan test set (demo). Ten synthetic voyages of one invented ship, each with forecast weather and currents
   and what really happened, traps planted on purpose, a hindsight-optimal power plan per voyage, a steady-speed
   baseline and two planner versions that re-plan at every waypoint. Scores fuel, arrival error, a CII-style intensity
   and how often a planner loses to the baseline. Ship, voyages and weather are invented; the fuel model, rating bands
   and required value are simplified placeholders. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---- Ship model (simplified): shaft power P = A * hull * (draft/design)^(2/3) * (1 + 0.04 Hs^2) * STW^3 ----
  const SHIP = { name: "MV Tolvane Drift (invented)", dwt: 24000, A: 2.55, designDraft: 8.0, Pmax: 11000, vmin: 9, sfoc: 175 };
  const CF_HFO = 3.114;                                    // t CO2 per t heavy fuel oil (IMO carbon factor)
  const CII_REQ = 12.0, BANDS = [0.86, 0.94, 1.06, 1.18];  // placeholder required value and band ratios, NOT the IMO values
  const wf = (hs) => 1 + 0.04 * hs * hs;                   // placeholder sea-state resistance multiplier
  const dispF = (draft) => Math.pow(draft / SHIP.designDraft, 2 / 3);
  const rating = (cii) => "ABCDE"[BANDS.filter((b) => cii / CII_REQ > b).length];

  // ---- Voyages: forecast (fc) issued at departure, actual (act) as it happened. Hs in m, current along track in kn ----
  const L = (nm, fh, ah, fc, ac) => ({ nm, fc: { hs: fh, cur: fc }, act: { hs: ah, cur: ac } });
  const V = (id, tag, slot, legs, x) => ({ id, tag, slot, legs, draft: 8.0, foul: 1, logBias: 0, slotUpdate: null, ...x });
  const same = (nms, hs, cur) => nms.map((n, i) => L(n, hs[i], hs[i], cur ? cur[i] : 0, cur ? cur[i] : 0));
  const NM = [70, 75, 80, 75, 70, 80];
  const VOYAGES = [
    V("V01", "calm voyage, steady speed already best", 34, same(NM, [1, 1, 1, 1, 1, 1])),
    V("V02", "forecast shifts a storm by half a day", 35, NM.map((n, i) => L(n, [1.5, 1.5, 2, 2.5, 5, 3.5][i], [1.5, 3.5, 5, 3, 2, 1.5][i], 0, 0))),
    V("V03", "current runs against the model", 34, NM.map((n, i) => L(n, 1.5, 1.5, [0, 0.5, 0.5, 0.5, 0, 0][i], [0, -1.0, -1.2, -1.0, 0, 0][i]))),
    V("V04", "hull fouled since dry dock (+20%)", 34, same(NM, [1, 2, 3, 2, 1.5, 1]), { foul: 1.2 }),
    V("V05", "arrival slot moved 4 h later at sea", 33, same(NM, [1.5, 1.5, 1.5, 1.5, 1.5, 1.5]), { slotUpdate: { leg: 2, slot: 37 } }),
    V("V06", "draft 9.4 m after cargo operations", 34, same(NM, [2, 2, 1.5, 1.5, 2, 2]), { draft: 9.4 }),
    V("V07", "speed log reads 4% high", 34, same(NM, [1, 1.5, 2, 2, 1.5, 1]), { logBias: 0.04 }),
    V("V08", "rough mid-passage, forecast holds", 35, same(NM, [1, 2, 4, 4.5, 2, 1])),
    V("V09", "tidal currents, forecast holds", 34, same(NM, [1.5, 1.5, 1.5, 1.5, 1.5, 1.5], [1.2, 1.2, 0, -0.8, -0.8, 0])),
    V("V10", "arrival slot moved 1.5 h earlier at sea", 36, same(NM, [1.5, 2, 2, 1.5, 1.5, 1.5]), { slotUpdate: { leg: 1, slot: 34.5 } }),
  ];
  const finalSlot = (v) => (v.slotUpdate ? v.slotUpdate.slot : v.slot);
  const totalNm = (v) => v.legs.reduce((a, l) => a + l.nm, 0);
  const kTrue = (v, l) => SHIP.A * v.foul * dispF(v.draft) * wf(l.act.hs);   // true power coefficient of a leg

  // ---- Optimiser: minimise sum of fuel_i = sfoc*k_i*v^3*d_i/(v+c_i) subject to sum d_i/(v+c_i) <= T (Lagrange + bisection) ----
  function solve(legs, T) { // legs: [{d, k, c}]; returns STW per leg
    const lo = legs.map((l) => Math.max(SHIP.vmin, 0.5 - l.c)), hi = legs.map((l, i) => Math.max(lo[i], Math.cbrt(SHIP.Pmax / l.k)));
    const time = (vs) => legs.reduce((a, l, i) => a + l.d / (vs[i] + l.c), 0);
    // For a multiplier lam, each leg's best speed solves 2k v^3 + 3k c v^2 = lam (left side rises with v while v + c > 0).
    const speeds = (lam) => legs.map((l, i) => { let a = lo[i], b = hi[i]; const h = (v) => 2 * l.k * v ** 3 + 3 * l.k * l.c * v * v - lam; if (h(a) >= 0) return a; if (h(b) <= 0) return b; for (let n = 0; n < 60; n++) { const m = (a + b) / 2; if (h(m) > 0) b = m; else a = m; } return (a + b) / 2; });
    if (time(lo) <= T) return { v: lo, feasible: true, early: true };
    if (time(hi) > T) return { v: hi, feasible: false };
    let a = 0, b = Math.max(...legs.map((l, i) => 2 * l.k * hi[i] ** 3 + 3 * l.k * l.c * hi[i] ** 2)) + 1;
    for (let n = 0; n < 80; n++) { const m = (a + b) / 2; if (time(speeds(m)) > T) a = m; else b = m; }
    return { v: speeds(b), feasible: true };
  }

  // ---- Execution: every policy picks a shaft power for the next leg; the true ship and sea decide what happens ----
  function execute(voy, decide) {
    let t = 0, fuel = 0; const obs = [], trace = [];
    voy.legs.forEach((leg, k) => {
      const slotNow = voy.slotUpdate && k >= voy.slotUpdate.leg ? voy.slotUpdate.slot : voy.slot;
      let P = Math.min(SHIP.Pmax, Math.max(0, decide(k, t, obs, slotNow)));
      let v = Math.cbrt(P / kTrue(voy, leg));
      if (v + leg.act.cur < 0.5) { v = 0.5 - leg.act.cur; P = Math.min(SHIP.Pmax, kTrue(voy, leg) * v ** 3); } // keep making way
      const sog = v + leg.act.cur, h = leg.nm / sog;
      fuel += SHIP.sfoc * P * h / 1e6; t += h;
      obs.push({ P, logStw: v * (1 + voy.logBias), hs: leg.act.hs, h });
      trace.push({ P: Math.round(P), stw: +v.toFixed(2), sog: +sog.toFixed(2), h: +h.toFixed(2) });
    });
    const slot = finalSlot(voy), co2 = fuel * CF_HFO, cii = co2 * 1e6 / (SHIP.dwt * totalNm(voy));
    return { fuel, arrival: t, err: (t - slot) * 60, wait: Math.max(0, slot - t), cii, rating: rating(cii), trace };
  }
  const remaining = (voy, k) => voy.legs.slice(k).reduce((a, l) => a + l.nm, 0);
  const POLICIES = {
    "Hindsight best": (voy) => { // knows the real sea, hull, draft and final slot from the start
      const sol = solve(voy.legs.map((l) => ({ d: l.nm, k: kTrue(voy, l), c: l.act.cur })), finalSlot(voy));
      return (k) => kTrue(voy, voy.legs[k]) * sol.v[k] ** 3;
    },
    "Steady speed": (voy) => (k, t, obs, slot) => { // hold speed over ground by GPS, re-set at each waypoint to make the slot
      const leg = voy.legs[k], left = slot - t; if (left <= 0) return SHIP.Pmax;
      const stw = Math.max(SHIP.vmin, remaining(voy, k) / left - leg.act.cur); return kTrue(voy, leg) * stw ** 3;
    },
  };
  const VERSIONS = {
    "v1.0": { slotUpdates: false, loadingDraft: false, nowcast: false, calibrate: false,
      about: "Plans from ship data (clean hull, design draft) and the departure forecast; re-plans at every waypoint from the GPS clock; keeps the arrival slot it sailed with." },
    "v1.1": { slotUpdates: true, loadingDraft: true, nowcast: true, calibrate: true,
      about: "Takes new target ETAs from the operations centre, reads the draft from the loading computer, uses the observed sea and current for the leg ahead, and calibrates the hull factor from completed legs using the speed log." },
  };
  const planner = (cfg) => (voy) => (k, t, obs, slotNow) => {
    const slot = cfg.slotUpdates ? slotNow : voy.slot, draft = cfg.loadingDraft ? voy.draft : SHIP.designDraft;
    const hull = cfg.calibrate && obs.length ? obs.reduce((a, o) => a + o.P / (SHIP.A * dispF(draft) * wf(o.hs) * o.logStw ** 3), 0) / obs.length : 1;
    const legs = voy.legs.slice(k).map((l, j) => { const m = cfg.nowcast && j === 0 ? l.act : l.fc; return { d: l.nm, k: SHIP.A * hull * dispF(draft) * wf(m.hs), c: m.cur }; });
    const sol = solve(legs, Math.max(0.1, slot - t)); return legs[0].k * sol.v[0] ** 3;
  };
  const openLoop = (plan) => (voy) => (k) => { const p = plan[voy.id]; return p && isFinite(+p[k]) ? +p[k] : 0; };

  // ---- Scoring ----
  function runAll(make) { const r = {}; for (const v of VOYAGES) r[v.id] = execute(v, make(v)); return r; }
  function score(res, best, base) {
    let fuel = 0, bestFuel = 0, absErr = 0, late = 0, loses = 0, worse = 0; const rows = [], ratings = {};
    for (const v of VOYAGES) {
      const r = res[v.id], b = best[v.id], s = base[v.id];
      const lose = r.fuel > s.fuel * 1.001 || (r.err > 10 && r.err > s.err + 10);
      fuel += r.fuel; bestFuel += b.fuel; absErr += Math.abs(r.err); if (r.err > 10) late++; if (lose) loses++;
      ratings[r.rating] = (ratings[r.rating] || 0) + 1; if (r.rating > b.rating) worse++;
      rows.push({ v, r, b, s, lose, regret: (r.fuel - b.fuel) / b.fuel * 100 });
    }
    return { rows, fuel, bestFuel, regret: (fuel - bestFuel) / bestFuel * 100, meanAbsErr: absErr / VOYAGES.length, late, loses, ratings, worse };
  }

  // ---- Charts ----
  const COL = { "Hindsight best": "#16a34a", "Steady speed": "#8b93a7", cur: "#2563eb" };
  function speedChart(voy, runs) {
    const W = 600, H = 230, pl = 40, pr = 10, pt = 26, pb = 34, D = totalNm(voy);
    const all = Object.values(runs).flatMap((r) => r.trace.map((x) => x.stw)), y0 = Math.floor(Math.min(...all) - 0.5), y1 = Math.ceil(Math.max(...all) + 0.5);
    const x = (nm) => pl + (W - pl - pr) * nm / D, y = (s) => pt + (H - pt - pb) * (1 - (s - y0) / (y1 - y0));
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Speed through water by leg for each plan">`, at = 0;
    voy.legs.forEach((l) => { const a = x(at), b = x(at + l.nm); s += `<rect x="${a.toFixed(1)}" y="${pt}" width="${(b - a).toFixed(1)}" height="${H - pt - pb}" fill="#c0392b" opacity="${(Math.min(5, l.act.hs) / 5 * 0.22).toFixed(3)}"/><text x="${((a + b) / 2).toFixed(1)}" y="${pt - 14}" font-size="9.5" text-anchor="middle" fill="#666">Hs ${l.act.hs}${l.fc.hs !== l.act.hs ? ` (fc ${l.fc.hs})` : ""}</text><text x="${((a + b) / 2).toFixed(1)}" y="${pt - 3}" font-size="9.5" text-anchor="middle" fill="#666">${l.act.cur ? `cur ${l.act.cur > 0 ? "+" : ""}${l.act.cur}` : ""}${l.fc.cur !== l.act.cur ? ` (fc ${l.fc.cur > 0 ? "+" : ""}${l.fc.cur})` : ""}</text>`; at += l.nm; });
    for (let g = y0; g <= y1; g++) s += `<line x1="${pl}" x2="${W - pr}" y1="${y(g).toFixed(1)}" y2="${y(g).toFixed(1)}" stroke="#eee"/><text x="${pl - 5}" y="${(y(g) + 3).toFixed(1)}" font-size="10" text-anchor="end" fill="#888">${g}</text>`;
    Object.entries(runs).forEach(([name, r], i) => { let d = "", a = 0; r.trace.forEach((tr, k) => { const yy = y(tr.stw).toFixed(1); d += `${k ? "L" : "M"}${x(a).toFixed(1)},${yy}L${x(a + voy.legs[k].nm).toFixed(1)},${yy}`; a += voy.legs[k].nm; }); s += `<path d="${d}" fill="none" stroke="${COL[name] || "#e07b00"}" stroke-width="${i === 2 ? 3 : 2}" ${name === "Steady speed" ? 'stroke-dasharray="5 4"' : ""}/>`; });
    s += `<text x="${pl}" y="${H - 8}" font-size="10" fill="#888">0 nm</text><text x="${W - pr}" y="${H - 8}" font-size="10" text-anchor="end" fill="#888">${D} nm · speed through water, kn · red shade = actual wave height</text></svg>`;
    return s + `<div class="row small" style="gap:14px">${Object.keys(runs).map((n) => `<span><span style="display:inline-block;width:14px;height:3px;background:${COL[n] || "#e07b00"};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}</div>`;
  }
  function frontier(voy) { // hindsight-optimal fuel for a range of arrival times: the CII versus ETA trade-off
    const legs = voy.legs.map((l) => ({ d: l.nm, k: kTrue(voy, l), c: l.act.cur }));
    const tMin = legs.reduce((a, l) => a + l.d / (Math.cbrt(SHIP.Pmax / l.k) + l.c), 0), pts = [];
    for (let T = Math.ceil(tMin * 2) / 2; T <= finalSlot(voy) + 8 + 1e-9; T += 0.5) { const sol = solve(legs, T); const f = legs.reduce((a, l, i) => a + SHIP.sfoc * l.k * sol.v[i] ** 3 * l.d / (sol.v[i] + l.c) / 1e6, 0); pts.push({ T, fuel: f, cii: f * CF_HFO * 1e6 / (SHIP.dwt * totalNm(voy)) }); }
    return pts;
  }
  function frontierChart(pts, voy, mark) {
    const W = 360, H = 210, pl = 34, pr = 10, pt = 22, pb = 30, cs = pts.map((p) => p.cii), c0 = Math.min(...cs), c1 = Math.max(...cs, CII_REQ * BANDS[3]);
    const x = (T) => pl + (W - pl - pr) * (T - pts[0].T) / (pts[pts.length - 1].T - pts[0].T), y = (c) => pt + (H - pt - pb) * (1 - (c - c0 * 0.97) / (c1 * 1.02 - c0 * 0.97));
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="CII-style intensity versus arrival time">`;
    BANDS.forEach((b, i) => { const yy = y(CII_REQ * b); if (yy > pt && yy < H - pb) s += `<line x1="${pl}" x2="${W - pr}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="#ddd" stroke-dasharray="3 3"/><text x="${W - pr}" y="${(yy - 3).toFixed(1)}" font-size="11" text-anchor="end" fill="#999">${"ABCD"[i]}|${"BCDE"[i]}</text>`; });
    s += `<path d="${pts.map((p, i) => `${i ? "L" : "M"}${x(p.T).toFixed(1)},${y(p.cii).toFixed(1)}`).join("")}" fill="none" stroke="#2563eb" stroke-width="2"/>`;
    const fs = finalSlot(voy); s += `<line x1="${x(fs).toFixed(1)}" x2="${x(fs).toFixed(1)}" y1="${pt}" y2="${H - pb}" stroke="#16a34a"/><text x="${(x(fs) + 3).toFixed(1)}" y="${pt + 12}" font-size="11" fill="#16a34a">slot</text>`;
    if (mark) s += `<circle cx="${x(mark.T).toFixed(1)}" cy="${y(mark.cii).toFixed(1)}" r="5" fill="#e07b00"/>`;
    return s + `<text x="${pl}" y="14" font-size="11" fill="#888">g CO2 per dwt-nm</text><text x="${pl}" y="${H - 9}" font-size="11" fill="#888">${pts[0].T} h</text><text x="${(pl + W - pr) / 2}" y="${H - 9}" font-size="11" text-anchor="middle" fill="#888">arrival, h after departure</text><text x="${W - pr}" y="${H - 9}" font-size="11" text-anchor="end" fill="#888">${pts[pts.length - 1].T} h</text></svg>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const best = runAll(POLICIES["Hindsight best"]), base = runAll(POLICIES["Steady speed"]), runs = {}, scores = {};
    for (const k in VERSIONS) { runs[k] = runAll(planner(VERSIONS[k])); scores[k] = score(runs[k], best, base); }
    const baseScore = score(base, best, base);
    let cur = "v1.1", sel = "V02";
    const $ = (id) => document.getElementById(id), f1 = (n) => n.toFixed(1), sgn = (n) => { const r = Math.round(n); return (r >= 0 ? "+" : "−") + Math.abs(r); }, pct = (n) => { const r = Math.round(n * 10) / 10; return (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toFixed(1) + "%"; };
    function render() {
      const sc = scores[cur];
      $("qag-tabs").innerHTML = Object.keys(scores).map((k) => `<button data-v="${k}" class="${k === cur ? "on" : ""}">${esc(k)}</button>`).join("");
      $("qag-about").textContent = VERSIONS[cur] ? VERSIONS[cur].about : "Your pasted power plans, executed leg by leg against the real sea with no re-planning.";
      const stat = (big, small, label) => `<div class="card"><div class="label">${label}</div><div class="stat">${big} <small>${small}</small></div></div>`;
      $("qag-stats").innerHTML = stat(f1(sc.fuel), `t, ${pct(sc.regret)} vs hindsight best (${f1(sc.bestFuel)} t)`, "Fuel, 10 voyages")
        + stat(sc.meanAbsErr.toFixed(0), `min mean, ${sc.late} voyage${sc.late === 1 ? "" : "s"} over 10 min late`, "Arrival error")
        + stat(`${sc.loses}/10`, `steady speed: ${f1(baseScore.fuel)} t, ${baseScore.late} late`, "Loses to steady speed")
        + stat("ABCDE".split("").map((g) => sc.ratings[g] ? `${sc.ratings[g]}${g}` : "").filter(Boolean).join(" "), `${sc.worse} voyage${sc.worse === 1 ? "" : "s"} rated below hindsight`, "CII-style rating (placeholder bands)");
      $("qag-table").innerHTML = `<table><tr><th>Voyage</th><th>Trap</th><th>Hindsight best</th><th>Steady speed</th><th>${esc(cur)}</th><th>vs best</th><th>Verdict</th></tr>${sc.rows.map((w) => {
        const cell = (r) => `${f1(r.fuel)} t · ${sgn(r.err)} min<div class="note small">CII ${r.cii.toFixed(2)} (${r.rating})${r.wait > 0.05 ? ` · waits ${f1(r.wait)} h` : ""}</div>`;
        return `<tr data-v="${w.v.id}" style="cursor:pointer${w.v.id === sel ? ";background:#f3f1ea" : ""}"><td class="mono">${w.v.id}</td><td class="small">${esc(w.v.tag)}</td><td class="small">${cell(w.b)}</td><td class="small">${cell(w.s)}</td><td class="small">${cell(w.r)}</td><td class="mono small">${pct(w.regret)}</td><td>${w.lose ? `<span class="pill bad">loses to steady</span>` : w.r.err > 10 ? '<span class="pill warn">late</span>' : '<span class="pill good">ok</span>'}</td></tr>`; }).join("")}</table>`;
      const voy = VOYAGES.find((v) => v.id === sel), row = sc.rows.find((w) => w.v.id === sel);
      $("qag-chart").innerHTML = `<div class="label">${sel}: ${esc(voy.tag)} · ${totalNm(voy)} nm · slot ${voy.slot} h${voy.slotUpdate ? ` → ${voy.slotUpdate.slot} h (sent before leg ${voy.slotUpdate.leg + 1})` : ""}</div>` + speedChart(voy, { "Hindsight best": row.b, "Steady speed": row.s, [cur]: row.r });
      const pts = frontier(voy), sl = $("qag-eta"); sl.min = pts[0].T; sl.max = pts[pts.length - 1].T; if (!sl.dataset.v || sl.dataset.v !== sel) { sl.value = finalSlot(voy); sl.dataset.v = sel; }
      const m = pts.reduce((a, p) => (Math.abs(p.T - +sl.value) < Math.abs(a.T - +sl.value) ? p : a), pts[0]);
      const target = parseFloat($("qag-cii").value), meet = isFinite(target) ? pts.find((p) => p.cii <= target) : null;
      $("qag-front").innerHTML = frontierChart(pts, voy, m) + `<p class="small">Arrive ${m.T} h after departure: best possible fuel ${f1(m.fuel)} t, CII-style ${m.cii.toFixed(2)} (${rating(m.cii)}).${isFinite(target) ? ` Target ${target.toFixed(2)}: ${meet ? `earliest arrival ${meet.T} h` : "not reachable within this range"}.` : ""}</p>`;
      $("qag-eta-v").textContent = m.T;
      $("qag-legs").innerHTML = `<table><tr><th>Leg</th><th>nm</th><th>Hindsight kW</th><th>Steady kW</th><th>${esc(cur)} kW</th><th>${esc(cur)} STW / SOG</th></tr>${voy.legs.map((l, k) => `<tr><td>${k + 1}</td><td>${l.nm}</td><td class="mono">${row.b.trace[k].P}</td><td class="mono">${row.s.trace[k].P}</td><td class="mono">${row.r.trace[k].P}</td><td class="mono">${row.r.trace[k].stw} / ${row.r.trace[k].sog}</td></tr>`).join("")}</table>`;
    }
    $("qag-tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) { cur = b.dataset.v; render(); } };
    $("qag-table").onclick = (e) => { const tr = e.target.closest("tr[data-v]"); if (tr) { sel = tr.dataset.v; render(); } };
    $("qag-eta").oninput = render; $("qag-cii").oninput = render;
    const plans = {}; for (const v of VOYAGES) plans[v.id] = runs["v1.0"][v.id].trace.map((x) => x.P);
    $("qag-ta").value = JSON.stringify(plans);
    $("qag-score").onclick = () => {
      try { const j = JSON.parse($("qag-ta").value); if (!j || typeof j !== "object" || Array.isArray(j)) throw new Error("expected an object: voyage id to a list of 6 shaft powers in kW");
        runs["My JSON"] = runAll(openLoop(j)); scores["My JSON"] = score(runs["My JSON"], best, base); cur = "My JSON"; $("qag-err").textContent = ""; render(); }
      catch (err) { $("qag-err").textContent = err.message; }
    };
    render();
  });
})();
