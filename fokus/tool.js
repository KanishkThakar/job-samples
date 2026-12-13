/* Player ranking backtest (demo). Seven synthetic seasons across five invented leagues; players have a hidden
   ability that follows an age curve and a playing style. At each past transfer window the ranking is rebuilt from
   seasons up to that window only (walk-forward), then compared with what the players who moved actually did next
   season: minutes, match rating and market value. Reported by window, source league, position and the buying
   club's game model. Everything is synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const SEASONS = 7, FIRST_TEST = 3;              // windows after seasons 3, 4, 5 and 6 are scored
  const LEAGUES = [
    { id: 0, name: "Quorvanne Liga", L: 0.6 }, { id: 1, name: "Brestavia League", L: 0.3 }, { id: 2, name: "Velmaro Division", L: 0.0 },
    { id: 3, name: "Talvikko Liga", L: -0.3 }, { id: 4, name: "Ostrelon Premier", L: -0.6 },
  ];
  const POS = ["Defender", "Midfielder", "Forward"];
  const MODELS = { "High press": { press: 0.6, pace: 0.3, pass: 0.1 }, "Possession": { pass: 0.7, press: 0.2, pace: 0.1 }, "Direct": { pace: 0.6, press: 0.3, pass: 0.1 } };
  const MODEL_NAMES = Object.keys(MODELS);
  const fitOf = (st, m) => Object.entries(MODELS[m]).reduce((s, [k, w]) => s + w * st[k], 0);
  const growth = (age) => (age < 24 ? 0.08 : age < 29 ? 0.02 : age < 31 ? -0.03 : -0.08);

  // ---------- Synthetic world ----------
  const r = rng(77031);
  const PLAYERS = [];
  for (let i = 0; i < 500; i++) {
    const lg = i % 5, pos = POS[Math.floor(r() * 3)], age0 = 17 + Math.floor(r() * 14);
    const style = { press: clamp(0.5 + 0.18 * gauss(r), 0, 1), pass: clamp((pos === "Midfielder" ? 0.6 : 0.45) + 0.18 * gauss(r), 0, 1), pace: clamp((pos === "Forward" ? 0.6 : 0.45) + 0.18 * gauss(r), 0, 1) };
    const p = { id: `P-${9001 + i}`, pos, age0, style, a: [], club: [], obs: [] };
    let a = LEAGUES[lg].L + 0.35 * gauss(r), club = { league: lg, model: MODEL_NAMES[Math.floor(r() * 3)], level: LEAGUES[lg].L + 0.1 * gauss(r) };
    for (let s = 1; s <= SEASONS; s++) { p.a[s] = a; p.club[s] = club; a += growth(age0 + s - 1) + 0.08 * gauss(r); }
    PLAYERS.push(p);
  }
  // Season observations: what a data provider would have at the end of each season.
  const observe = (p, s) => {
    const c = p.club[s], moved = s > 1 && p.club[s] !== p.club[s - 1];
    const rel = p.a[s] + 0.8 * (fitOf(p.style, c.model) - 0.5) - c.level + (moved ? 0.5 * gauss(r) : 0); // settling in at a new club is its own luck
    const minutes = clamp(0.5 + 0.6 * rel + 0.15 * gauss(r), 0.05, 1);
    const rating = 6.5 + 0.9 * rel + (0.3 / Math.sqrt(minutes + 0.2)) * gauss(r);
    const style = { press: clamp(p.style.press + 0.07 * gauss(r), 0, 1), pass: clamp(p.style.pass + 0.07 * gauss(r), 0, 1), pace: clamp(p.style.pace + 0.07 * gauss(r), 0, 1) };
    const est = (rating - 6.5) / 0.9 + LEAGUES[c.league].L, age = p.age0 + s - 1;
    const value = 4 * Math.exp(1.5 * est + 0.15 * gauss(r)) * (age < 24 ? 1.3 : age < 28 ? 1.1 : age < 31 ? 0.75 : 0.4);
    return { season: s, league: c.league, model: c.model, minutes: +minutes.toFixed(2), rating: +rating.toFixed(2), style, value: +value.toFixed(1) };
  };
  // Transfers happen after seasons 1..6. Better-rated players move more often; buyers are clubs in the top three leagues.
  const MOVES = [];
  for (let s = 1; s <= SEASONS; s++) {
    for (const p of PLAYERS) {
      p.obs[s] = observe(p, s);
      if (s === SEASONS) continue;
      const pr = 0.06 + 0.12 / (1 + Math.exp(-3 * (p.obs[s].rating - 6.7)));
      if (r() < pr) {
        const dl = Math.floor(r() * 3); const club = { league: dl, model: MODEL_NAMES[Math.floor(r() * 3)], level: LEAGUES[dl].L + 0.1 * gauss(r) };
        for (let t = s + 1; t <= SEASONS; t++) p.club[t] = club;
        MOVES.push({ p, window: s, from: p.club[s].league, to: club });
      }
    }
  }
  // Outcomes in the season after the move (season window+1), observed later.
  for (const m of MOVES) { const o = m.p.obs[m.window + 1]; m.out = { minutes: o.minutes, rating: o.rating, value: o.value }; m.hit = o.minutes >= 0.6 && o.rating >= 6.7; }

  // ---------- Rankers: see only what existed at the window ----------
  // League strength from earlier movers: (rating before - rating after) estimates L_to - L_from. Least squares, L of league 3 fixed at 0.
  function leagueFactors(moves) {
    const L = [0, 0, 0, 0, 0];
    const pairs = moves.filter((m) => m.from !== m.to.league).map((m) => ({ a: m.from, b: m.to.league, d: (m.p.obs[m.window].rating - m.p.obs[m.window + 1].rating) / 0.9 }));
    for (let it = 0; it < 200; it++) for (let k = 0; k < 5; k++) { if (k === 2) continue; let s = 0, n = 0; for (const q of pairs) { if (q.b === k) { s += L[q.a] + q.d; n++; } else if (q.a === k) { s += L[q.b] - q.d; n++; } } if (n) L[k] = s / n; }
    return { L, n: pairs.length };
  }
  const WEIGHTS = [1, 0.6, 0.35];
  // Walk-forward: at window w only seasons 1..w and moves whose next season is <= w exist.
  // "Today's data" (the leak this guards against): rank the same past movers from the latest seasons in the database.
  function rank(cfg, w, todays) {
    const asOf = todays ? SEASONS : w;
    const known = MOVES.filter((m) => m.window + 1 <= asOf);
    const LF = cfg.league ? leagueFactors(known) : { L: [0, 0, 0, 0, 0], n: 0 };
    const movers = MOVES.filter((m) => m.window === w);
    return { lf: LF, rows: movers.map((m) => {
      let num = 0, den = 0;
      for (let k = 0; k < cfg.years; k++) { const s = asOf - k; if (s < 1) break; const o = m.p.obs[s]; const wt = WEIGHTS[k] * o.minutes; num += wt * ((o.rating - 6.5) / 0.9 + LF.L[o.league]); den += wt; }
      let est = num / den; if (cfg.age) est += growth(m.p.age0 + w - 1);
      const last = m.p.obs[asOf];
      const score = est + cfg.fit * (fitOf(last.style, m.to.model) - 0.5) - (cfg.league ? LF.L[m.to.league] : 0);
      return { m, score };
    }) };
  }
  // ---------- Metrics ----------
  const ranks = (xs) => { const idx = xs.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]); const out = Array(xs.length); for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; for (let k = i; k <= j; k++) out[idx[k][1]] = (i + j) / 2; i = j + 1; } return out; };
  function spearman(a, b) { if (a.length < 3) return NaN; const ra = ranks(a), rb = ranks(b), n = a.length, ma = (n - 1) / 2; let s = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { s += (ra[i] - ma) * (rb[i] - ma); sa += (ra[i] - ma) ** 2; sb += (rb[i] - ma) ** 2; } return s / Math.sqrt(sa * sb); }
  const median = (xs) => { const s = xs.slice().sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
  function backtest(cfg, inSample) {
    const windows = [], pooled = [];
    for (let w = FIRST_TEST; w < SEASONS; w++) {
      const R = rank(cfg, w, inSample); const rows = R.rows;
      const cut = rows.map((x) => x.score).sort((a, b) => b - a)[Math.max(0, Math.ceil(rows.length / 4) - 1)];
      rows.forEach((x) => { x.top = x.score >= cut; x.w = w; pooled.push(x); });
      const top = rows.filter((x) => x.top);
      windows.push({ w, n: rows.length, lfN: R.lf.n, rhoRating: spearman(rows.map((x) => x.score), rows.map((x) => x.m.out.rating)), rhoMinutes: spearman(rows.map((x) => x.score), rows.map((x) => x.m.out.minutes)),
        topHit: top.filter((x) => x.m.hit).length / top.length, baseHit: rows.filter((x) => x.m.hit).length / rows.length, topValue: median(top.map((x) => x.m.out.value)), allValue: median(rows.map((x) => x.m.out.value)) });
    }
    const group = (key) => { const G = {}; pooled.forEach((x) => { const k = key(x); (G[k] = G[k] || []).push(x); }); return Object.entries(G).map(([k, xs]) => ({ k, n: xs.length, rho: spearman(xs.map((x) => x.score), xs.map((x) => x.m.out.rating)), top: xs.filter((x) => x.top), hits: xs.filter((x) => x.m.hit).length })); };
    const mean = (f) => windows.reduce((s, x) => s + f(x), 0) / windows.length;
    return { windows, avgRho: mean((x) => x.rhoRating), avgTopHit: mean((x) => x.topHit), avgBase: mean((x) => x.baseHit), byLeague: group((x) => LEAGUES[x.m.from].name), byPos: group((x) => x.m.p.pos), byModel: group((x) => x.m.to.model) };
  }
  const VERSIONS = {
    "v1 last-season form": { years: 1, league: false, age: false, fit: 0 },
    "v2 three seasons, league and age adjusted": { years: 3, league: true, age: true, fit: 0.8 },
  };

  // ---------- UI ----------
  const f2 = (x) => (isNaN(x) ? "n/a" : x.toFixed(2)), pc = (x) => (isNaN(x) ? "n/a" : Math.round(100 * x) + "%");
  const COLORS = ["#8b93a7", "#2f5bea", "#c08a2c"];
  function chart(results) {
    const names = Object.keys(results), W = 640, H = 230, L = 40, B = 34, T = 14, R = 10, nW = SEASONS - FIRST_TEST;
    const y = (v) => T + (1 - (v + 0.2) / 1.0) * (H - T - B), gw = (W - L - R) / nW, bw = (gw - 18) / names.length;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Rank correlation with next-season rating, by transfer window">`;
    for (const v of [-0.2, 0, 0.2, 0.4, 0.6, 0.8]) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? "#9a9da8" : "#ecebe5"}"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`;
    results[names[0]].windows.forEach((wd, i) => {
      names.forEach((n, j) => { const v = results[n].windows[i].rhoRating, x = L + i * gw + 9 + j * bw; s += `<rect x="${x.toFixed(1)}" y="${Math.min(y(v), y(0)).toFixed(1)}" width="${(bw - 3).toFixed(1)}" height="${Math.abs(y(v) - y(0)).toFixed(1)}" fill="${COLORS[j]}"><title>${esc(n)}: ${f2(v)}</title></rect>`; });
      s += `<text x="${L + i * gw + gw / 2}" y="${H - 16}" font-size="11" text-anchor="middle" fill="#5d6170">after season ${wd.w}</text>`;
    });
    s += `<text x="${(L + W - R) / 2}" y="${H - 2}" font-size="11" text-anchor="middle" fill="#5d6170">transfer window (outcome = the next season)</text></svg>`;
    return s + `<div class="row small" style="gap:14px">${names.map((n, j) => `<span><span style="display:inline-block;width:12px;height:10px;background:${COLORS[j]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}</div>`;
  }
  function groupTable(title, G) {
    return `<div class="card"><div class="label">${title}</div><div class="tablewrap" style="border:0"><table><tr><th></th><th>Movers</th><th>Rank corr.</th><th>Top-25% hit rate</th><th>All movers</th></tr>${G.sort((a, b) => a.k.localeCompare(b.k)).map((g) => `<tr><td>${esc(g.k)}</td><td class="mono">${g.n}</td><td class="mono">${f2(g.rho)}</td><td class="mono">${g.top.length ? pc(g.top.filter((x) => x.m.hit).length / g.top.length) + ` <span class="note">(${g.top.length})</span>` : "n/a"}</td><td class="mono">${pc(g.hits / g.n)}</td></tr>`).join("")}</table></div></div>`;
  }
  function custom() {
    const years = +document.getElementById("fk-years").value, fit = +document.getElementById("fk-fit").value;
    document.getElementById("fk-years-v").textContent = years; document.getElementById("fk-fit-v").textContent = fit.toFixed(1);
    return { years, league: document.getElementById("fk-league").checked, age: document.getElementById("fk-age").checked, fit };
  }
  function render() {
    const cfgs = { ...VERSIONS, "Your version": custom() };
    const res = Object.fromEntries(Object.entries(cfgs).map(([n, c]) => [n, backtest(c, false)]));
    const ins = Object.fromEntries(Object.entries(cfgs).map(([n, c]) => [n, backtest(c, true)]));
    const names = Object.keys(res), sel = document.getElementById("fk-sel").value, S = res[sel];
    const wins = res[names[0]].windows;
    document.getElementById("fk-out").innerHTML = `
      <div class="card"><div class="label">Rank correlation between the score at the window and the match rating the season after the move</div>${chart(res)}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Window</th><th>Movers</th><th>Hit rate, all movers</th>${names.map((n) => `<th>${esc(n)}<br><span class="note" style="text-transform:none">rank corr. · top-25% hit rate</span></th>`).join("")}</tr>
        ${wins.map((wd, i) => `<tr><td>after season ${wd.w}<div class="note small">ranked on seasons 1-${wd.w}</div></td><td class="mono">${wd.n}</td><td class="mono">${pc(wd.baseHit)}</td>${names.map((n) => `<td class="mono">${f2(res[n].windows[i].rhoRating)} · ${pc(res[n].windows[i].topHit)}</td>`).join("")}</tr>`).join("")}
        <tr><td><b>Average</b></td><td></td><td class="mono">${pc(res[names[0]].avgBase)}</td>${names.map((n) => `<td class="mono"><b>${f2(res[n].avgRho)} · ${pc(res[n].avgTopHit)}</b></td>`).join("")}</tr></table></div>
      <div class="grid3" style="margin-top:14px">${names.map((n) => `<div class="card"><div class="label">${esc(n)}</div><div class="small">Walk-forward rank corr. <b>${f2(res[n].avgRho)}</b><br>Same version ranked on today's data (all seven seasons): <b>${f2(ins[n].avgRho)}</b> <span class="note">(${ins[n].avgRho - res[n].avgRho >= 0 ? "+" : ""}${(ins[n].avgRho - res[n].avgRho).toFixed(3)})</span><br>Median market value a season after the move, its top 25%: <b>€${(res[n].windows.reduce((s, w) => s + w.topValue, 0) / res[n].windows.length).toFixed(1)}m</b> vs €${(res[n].windows.reduce((s, w) => s + w.allValue, 0) / res[n].windows.length).toFixed(1)}m for all movers</div></div>`).join("")}</div>
      <p class="note small" style="margin-top:8px">A hit is a mover who played at least 60% of minutes and averaged a 6.70 rating or better the season after the move. At the first scored window, league factors come from the ${leagueFactors(MOVES.filter((m) => m.window + 1 <= FIRST_TEST)).n} cross-league moves completed by then. The today's-data line ranks the same movers from the latest seasons, which include the seasons after their move: the gap is what a backtest without walk-forward would overstate.</p>
      <div class="label" style="margin-top:14px">Breakdown for ${esc(sel)}, all four windows pooled</div>
      <div class="grid3">${groupTable("By source league", S.byLeague)}${groupTable("By position", S.byPos)}${groupTable("By buying club's game model", S.byModel)}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("fk-sel").innerHTML = Object.keys(VERSIONS).concat(["Your version"]).map((n) => `<option${n === "v2 three seasons, league and age adjusted" ? " selected" : ""}>${esc(n)}</option>`).join("");
    ["fk-years", "fk-fit", "fk-league", "fk-age", "fk-sel"].forEach((id) => (document.getElementById(id).oninput = render));
    ["fk-league", "fk-age"].forEach((id) => (document.getElementById(id).onchange = render));
    document.getElementById("fk-sum").textContent = `${PLAYERS.length} players, ${LEAGUES.length} leagues, ${SEASONS} seasons, ${MOVES.length} transfers, ${MOVES.filter((m) => m.window >= FIRST_TEST).length} of them in the four scored windows.`;
    render();
  });
})();
