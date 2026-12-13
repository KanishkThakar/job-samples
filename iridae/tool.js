/* Pre-launch signal backtest (demo). A set of invented released games with the wishlist, follower, demo and creator
   signals they had at dated snapshots, and their first-30-day unit sales. Each forecast version is refit for every
   game using only games whose outcome was known by that game's forecast date, then scored on error, interval
   coverage and calibration by genre and price band. An input audit rejects any version that reads data dated after
   the forecast date. All games and numbers are synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DAY = 86400000, iso = (t) => new Date(t).toISOString().slice(0, 10);
  const GENRES = ["Roguelike", "Strategy", "Cozy sim", "Horror", "Platformer"];
  const PRICES = ["Under $10", "$10 to $20", "Over $20"];
  const SNAPS = [-60, -30, -14, -7, 0, 30]; // snapshot days relative to launch
  const N = 96, OUTCOME_DAYS = 30, MIN_TRAIN = 25;
  // ---------- synthetic games ----------
  const SY1 = ["Bra", "Quo", "Zel", "Vor", "Thim", "Oska", "Ulm", "Pry", "Ske", "Gaz", "Ivo", "Nef", "Wrex", "Yul", "Drae", "Fen"];
  const SY2 = ["mor", "lith", "vane", "quarr", "dusk", "zoth", "rel", "mire", "brin", "thol", "kesh", "wyn"];
  const SY3 = ["", " Hollow", " Tactics", " Grove", " Below", " Run", " Rising", " Sprouts", " Deep", " Ascent"];
  function makeGames() {
    const r = rng(2026); const out = []; const t0 = Date.UTC(2024, 0, 15), t1 = Date.UTC(2026, 9, 31);
    const conv = { Roguelike: 0.16, Strategy: 0.2, "Cozy sim": 0.11, Horror: 0.13, Platformer: 0.09 };   // synthetic
    const folRatio = { Roguelike: 0.12, Strategy: 0.18, "Cozy sim": 0.07, Horror: 0.1, Platformer: 0.08 };
    const creatorRate = { Roguelike: 5, Strategy: 2, "Cozy sim": 3, Horror: 9, Platformer: 2 };
    for (let i = 0; i < N; i++) {
      const g = GENRES[Math.floor(r() * 5)], p = Math.floor(r() * 3);
      const launch = t0 + Math.floor((i + r() * 0.8) / N * (t1 - t0) / DAY) * DAY;
      const wl = Math.round(Math.exp(Math.log(3000) + r() * Math.log(80))); // 3k to 240k wishlists at launch
      const q = gauss(r); const growth = 0.1 + 0.6 * r(); const hasDemo = r() < 0.55;
      const creators = Math.max(0, Math.round(creatorRate[g] * Math.exp(0.6 * q + 0.5 * gauss(r)) * (0.5 + r())));
      const c = conv[g] * [1.25, 1, 0.8][p] * Math.exp(0.32 * q + 0.28 * gauss(r)) * (1 + 0.12 * Math.log1p(creators));
      const units = Math.round(wl * c);
      const demoRatio = hasDemo ? Math.min(0.45, 0.12 * Math.exp(0.5 * q + 0.3 * gauss(r))) : 0;
      const fr = folRatio[g] * Math.exp(0.15 * gauss(r));
      const snaps = {};
      for (const s of SNAPS) {
        const pre = s <= 0 ? Math.exp(growth * s / 30) : 0.7 + 2.5 * c * (0.95 + 0.1 * r()); // after launch, wishlists track how well it sold
        const W = Math.round(wl * pre);
        snaps[s] = { date: iso(launch + s * DAY), wishlists: W, followers: Math.round(W * fr * (s > 0 ? 1 + 1.4 * c : 1)), demo_players: s >= -30 ? Math.round(W * demoRatio) : 0, creator_videos: Math.round(creators * (s >= 0 ? 1 + 0.4 * c / 0.15 : Math.exp(s / 25))) };
      }
      let name; do { name = SY1[Math.floor(r() * SY1.length)] + SY2[Math.floor(r() * SY2.length)]; } while (out.some((o) => o.name.split(" ")[0] === name)); name += SY3[Math.floor(r() * SY3.length)];
      out.push({ id: "G" + (901 + i), name, genre: g, price: p, launch, launchIso: iso(launch), units, snaps });
    }
    return out.sort((a, b) => a.launch - b.launch);
  }
  const GAMES = makeGames();
  // ---------- small linear algebra ----------
  function ridge(X, y, lam) {
    const k = X[0].length; const A = Array.from({ length: k }, (_, i) => Array.from({ length: k + 1 }, (_, j) => (j === k ? 0 : i === j && i > 0 ? lam : 0)));
    X.forEach((x, n) => { for (let i = 0; i < k; i++) { A[i][k] += x[i] * y[n]; for (let j = 0; j < k; j++) A[i][j] += x[i] * x[j]; } });
    for (let c = 0; c < k; c++) { let p = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]];
      for (let r = 0; r < k; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let j = c; j <= k; j++) A[r][j] -= f * A[c][j]; } }
    return A.map((row, i) => row[k] / row[i]);
  }
  const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
  const sd = (xs) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((s, v) => s + (v - m) ** 2, 0) / Math.max(1, xs.length - 1)); };
  // ---------- forecast versions: each declares which snapshot it reads ----------
  const feats = (g, s) => { const x = g.snaps[s]; return [1, Math.log1p(x.wishlists), Math.log1p(x.followers), Math.log1p(x.demo_players), x.demo_players > 0 ? 1 : 0, Math.log1p(x.creator_videos), ...GENRES.slice(1).map((G) => (g.genre === G ? 1 : 0)), g.price === 0 ? 1 : 0, g.price === 2 ? 1 : 0]; };
  const VERSIONS = {
    "v1 wishlist multiple": { snap: (h) => -h, fit(train, h) { const lr = train.map((g) => Math.log(g.units / g.snaps[-h].wishlists)); const m = lr.slice().sort((a, b) => a - b)[Math.floor(lr.length / 2)]; return { predict: (g) => Math.log(g.snaps[-h].wishlists) + m, sigma: sd(lr) }; } },
    "v2 signal model": { snap: (h) => -h, fit(train, h) { const X = train.map((g) => feats(g, -h)), y = train.map((g) => Math.log(g.units)); const b = ridge(X, y, 1); const res = X.map((x, i) => y[i] - dot(b, x)); return { predict: (g) => dot(b, feats(g, -h)), sigma: sd(res) }; } },
    "v3 signal model, latest snapshot": { snap: () => 30, fit(train) { const X = train.map((g) => feats(g, 30)), y = train.map((g) => Math.log(g.units)); const b = ridge(X, y, 1); const res = X.map((x, i) => y[i] - dot(b, x)); return { predict: (g) => dot(b, feats(g, 30)), sigma: sd(res) }; } },
  };
  // Normal quantile (Acklam's approximation) for interval widths.
  function qnorm(p) { const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    const q = p < 0.5 ? p : 1 - p; let x; if (q < 0.02425) { const t = Math.sqrt(-2 * Math.log(q)); x = (((((c[0] * t + c[1]) * t + c[2]) * t + c[3]) * t + c[4]) * t + c[5]) / ((((d[0] * t + d[1]) * t + d[2]) * t + d[3]) * t + 1); } else { const t = q - 0.5, u = t * t; x = (((((a[0] * u + a[1]) * u + a[2]) * u + a[3]) * u + a[4]) * u + a[5]) * t / (((((b[0] * u + b[1]) * u + b[2]) * u + b[3]) * u + b[4]) * u + 1); }
    return p < 0.5 ? -Math.abs(x) : Math.abs(x); }
  const LEVELS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
  // Rolling-origin backtest: for each game, train only on games whose 30-day outcome was known on its forecast date.
  function backtest(name, h) {
    const V = VERSIONS[name]; const rows = []; let leaks = 0, trainLeaks = 0;
    for (const g of GAMES) {
      const fd = g.launch - h * DAY;
      const train = GAMES.filter((o) => o !== g && o.launch + OUTCOME_DAYS * DAY <= fd);
      // Same games at every horizon: a game is scored only if it has enough history even at the earliest (60-day) forecast.
      if (GAMES.filter((o) => o !== g && o.launch + OUTCOME_DAYS * DAY <= g.launch - 60 * DAY).length < MIN_TRAIN) continue;
      const snap = V.snap(h); if (Date.parse(g.snaps[snap].date) > fd) leaks++;
      trainLeaks += train.filter((o) => Date.parse(o.snaps[snap].date) > fd).length;
      const m = V.fit(train, h); const mu = m.predict(g), y = Math.log(g.units);
      const z = (y - mu) / m.sigma;
      rows.push({ g, fd, mu, sigma: m.sigma, pred: Math.exp(mu), lo: Math.exp(mu - 1.2816 * m.sigma), hi: Math.exp(mu + 1.2816 * m.sigma), err: y - mu, z, inside: LEVELS.map((L) => Math.abs(z) <= qnorm(0.5 + L / 2)) });
    }
    return { name, rows, leaks, trainLeaks, ...summary(rows) };
  }
  function summary(rows) {
    const abs = rows.map((r) => Math.abs(r.err)).sort((a, b) => a - b), errs = rows.map((r) => r.err).sort((a, b) => a - b);
    const med = (xs) => xs.length ? (xs.length % 2 ? xs[(xs.length - 1) / 2] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2) : NaN;
    const cov = LEVELS.map((_, i) => rows.filter((r) => r.inside[i]).length / Math.max(1, rows.length));
    return { n: rows.length, typical: Math.exp(med(abs)), bias: Math.exp(-med(errs)) - 1, cov80: cov[7], cov, calErr: cov.reduce((s, c, i) => s + Math.abs(c - LEVELS[i]), 0) / LEVELS.length };
  }
  const pct = (x) => `${Math.round(x * 100)}%`;
  const COLORS = { "v1 wishlist multiple": "#8b93a7", "v2 signal model": "#2f5bea", "v3 signal model, latest snapshot": "#b3261e" };
  function calChart(results) {
    const W = 320, H = 260, L = 40, R = 10, T = 10, B = 34; const x = (v) => L + v * (W - L - R), y = (v) => T + (1 - v) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Interval coverage against nominal level">`;
    for (let i = 0; i <= 5; i++) { const v = i / 5; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${i * 20}%</text><text x="${x(v)}" y="${H - 18}" font-size="10" text-anchor="middle" fill="#5d6170">${i * 20}%</text>`; }
    s += `<text x="${(L + W - R) / 2}" y="${H - 3}" font-size="10" text-anchor="middle" fill="#5d6170">interval's stated coverage</text><line x1="${x(0)}" y1="${y(0)}" x2="${x(1)}" y2="${y(1)}" stroke="#17181c" stroke-dasharray="4 4"/>`;
    results.forEach((r) => { s += `<path d="${["M", x(0), y(0)].join(" ")} ${r.cov.map((c, i) => `L${x(LEVELS[i]).toFixed(1)},${y(c).toFixed(1)}`).join(" ")}" fill="none" stroke="${COLORS[r.name]}" stroke-width="2.5"/>`; r.cov.forEach((c, i) => (s += `<circle cx="${x(LEVELS[i])}" cy="${y(c)}" r="2.6" fill="${COLORS[r.name]}"/>`)); });
    return s + `</svg><div class="note small">Share of games whose actual sales fall inside the interval (vertical) against what the interval claims (horizontal). On the dashed line the intervals mean what they say; below it they are too narrow.</div>`;
  }
  function render() {
    const h = +document.getElementById("ir-h").value || 14, by = document.getElementById("ir-by").value || "genre", allowLeak = document.getElementById("ir-leak").value === "allow";
    const res = Object.keys(VERSIONS).map((n) => backtest(n, h));
    const valid = res.filter((r) => allowLeak || (!r.leaks && !r.trainLeaks));
    document.getElementById("ir-audit").innerHTML = res.map((r) => `<div class="row small" style="margin:4px 0"><span class="pill ${r.leaks ? "bad" : "good"}">${r.leaks ? "leaks" : "clean"}</span><b>${esc(r.name)}</b><span class="note">${r.leaks ? `${r.leaks} of ${r.n} forecasts read a snapshot dated ${30 + h} days after their forecast date (wishlists and followers 30 days after launch)${r.trainLeaks ? `, and ${r.trainLeaks} training rows do the same` : ""}. ${allowLeak ? "Scored anyway below, marked red." : "Excluded from scoring."}` : `every input is dated on or before the forecast date; training uses only games whose ${OUTCOME_DAYS}-day sales were known by then.`}</span></div>`).join("");
    document.getElementById("ir-cards").innerHTML = valid.map((r) => `<div class="card" style="${r.leaks ? "border-color:var(--bad)" : ""}"><div class="label" style="color:${COLORS[r.name]}">${esc(r.name)}${r.leaks ? " (invalid)" : ""}</div>
      <div class="stat">×${r.typical.toFixed(2)}<small> typical miss</small></div>
      <div class="small">80% interval covers <b>${pct(r.cov80)}</b> · calibration error ${(r.calErr * 100).toFixed(1)} pts · median forecast ${pct(Math.abs(r.bias))} ${r.bias >= 0 ? "high" : "low"}</div><div class="note small">${r.n} games scored</div></div>`).join("");
    document.getElementById("ir-cal").innerHTML = calChart(valid);
    const keyOf = (g) => (by === "genre" ? g.genre : PRICES[g.price]); const groups = by === "genre" ? GENRES : PRICES;
    document.getElementById("ir-break").innerHTML = `<table><tr><th>${by === "genre" ? "Genre" : "Price band"}</th><th>Games</th>${valid.map((r) => `<th style="color:${COLORS[r.name]}">${esc(r.name.split(" ")[0])} miss</th><th>${esc(r.name.split(" ")[0])} 80% cover</th>`).join("")}</tr>${groups.map((G) => { const parts = valid.map((r) => summary(r.rows.filter((x) => keyOf(x.g) === G))); return `<tr><td>${G}</td><td class="mono">${parts[0] ? parts[0].n : 0}</td>${parts.map((p) => `<td class="mono">×${p.typical.toFixed(2)}</td><td class="mono" style="${p.cov80 < 0.65 ? "color:var(--bad)" : ""}">${pct(p.cov80)}</td>`).join("")}</tr>`; }).join("")}</table>`;
    const v2 = res.find((r) => r.name === "v2 signal model");
    const worst = v2.rows.slice().sort((a, b) => Math.abs(b.err) - Math.abs(a.err)).slice(0, 6);
    document.getElementById("ir-miss").innerHTML = `<table><tr><th>Game</th><th>Launch</th><th>Genre · price</th><th>Wishlists on forecast date</th><th>v2 forecast (80% interval)</th><th>Actual 30-day units</th></tr>${worst.map((r) => { const s = r.g.snaps[-h]; return `<tr><td><b>${esc(r.g.name)}</b> <span class="note mono">${r.g.id}</span></td><td class="mono">${r.g.launchIso}</td><td>${r.g.genre} · ${PRICES[r.g.price]}</td><td class="mono">${s.wishlists.toLocaleString("en-US")}<div class="note">demo ${s.demo_players ? s.demo_players.toLocaleString("en-US") : "none"} · ${s.creator_videos} creator video${s.creator_videos === 1 ? "" : "s"}</div></td><td class="mono">${Math.round(r.pred).toLocaleString("en-US")} <span class="note">(${Math.round(r.lo).toLocaleString("en-US")} to ${Math.round(r.hi).toLocaleString("en-US")})</span></td><td class="mono">${r.g.units.toLocaleString("en-US")} ${r.g.units < r.lo || r.g.units > r.hi ? '<span class="pill bad">outside</span>' : ""}</td></tr>`; }).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => { ["ir-h", "ir-by", "ir-leak"].forEach((id) => (document.getElementById(id).oninput = render)); render(); });
})();
