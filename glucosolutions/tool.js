/* Trend direction scoring harness (demo). Synthetic 24-hour study sessions: a reference CGM trace every 5 minutes,
   a diary of meals, walks, sleep and stress, and the rising / steady / settling calls of two band versions. The harness
   labels the true direction in each window from the reference trace, then reports agreement, onset lag and false
   rising or settling calls by situation, so versions are compared on the same data. Every trace, participant and
   version is invented; nothing here is clinical data. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const STEP = 5, N = 288, START = 7 * 60; // 5-minute samples over 24 h from 07:00
  const hhmm = (m) => { const t = (START + m) % 1440; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
  const DIRS = ["rising", "steady", "settling"];
  const SITS = ["meal", "activity", "sleep", "stress", "other"];

  // ---- Synthetic sessions (reference CGM in mmol/L, diary of events in minutes after 07:00) ----
  const mealCurve = (dt) => (dt <= 0 ? 0 : (dt / 35) * Math.exp(1 - dt / 35)); // peaks 35 min after the first bite
  function makeSession(i) {
    const r = rng(700 + i * 31);
    const base = 5.5 + 0.6 * r(), meals = [], walks = [], stress = [];
    const mt = [45 + Math.floor(r() * 30), 300 + Math.floor(r() * 60), 660 + Math.floor(r() * 60)];
    mt.forEach((t, k) => meals.push({ t: Math.round(t / 5) * 5, size: [2.0, 2.8, 3.3][k] * (0.8 + 0.4 * r()), label: ["Breakfast", "Lunch", "Dinner"][k] }));
    if (i % 2 === 0) walks.push({ t: meals[2].t + 20, dur: 30 });
    if (i % 3 === 1) walks.push({ t: meals[1].t + 120 + 5 * Math.floor(r() * 6), dur: 40 });
    if (i % 3 !== 2) stress.push({ t: 150 + 5 * Math.floor(r() * 20), dur: 45 });
    const sleep = { t: 960 + 5 * Math.floor(r() * 6), end: 1410 };
    const g = []; let e = 0;
    for (let k = 0; k < N; k++) {
      const m = k * STEP; let v = base;
      for (const M of meals) { let amp = M.size; for (const W of walks) if (W.t > M.t && W.t < M.t + 90) amp *= 0.7; v += amp * mealCurve(m - M.t); }
      for (const W of walks) { const d = m - W.t; if (d > 0) v -= 0.7 * (d < W.dur ? d / W.dur : Math.exp(-(d - W.dur) / 40)); }
      for (const S of stress) { const d = m - S.t; if (d > 0) v += 0.8 * (d < S.dur ? d / S.dur : Math.exp(-(d - S.dur) / 30)); }
      if (m > sleep.t) v -= 0.4 * Math.min(1, (m - sleep.t) / 120);
      if (m > sleep.end - 120) v += 0.5 * Math.min(1, (m - (sleep.end - 120)) / 120); // early-morning rise
      e = 0.7 * e + 0.035 * gauss(r); g.push(+(v + e).toFixed(2));
    }
    return { id: `S${String(i + 1).padStart(2, "0")}`, who: `P-9${String(i + 1).padStart(2, "0")}`, meals, walks, stress, sleep, g };
  }
  const SESSIONS = [0, 1, 2, 3, 4, 5].map(makeSession);
  function situation(S, m) {
    for (const W of S.walks) if (m > W.t && m <= W.t + W.dur + 30) return "activity";
    for (const X of S.stress) if (m > X.t && m <= X.t + X.dur + 30) return "stress";
    for (const M of S.meals) if (m > M.t && m <= M.t + 150) return "meal";
    if (m > S.sleep.t && m <= S.sleep.end) return "sleep";
    return "other";
  }

  // ---- Band versions: a unitless index that follows glucose with a lag, plus each version's artefacts ----
  const VERSIONS = {
    "Band fw 1.4 / model A (synthetic)": { lag: 15, noise: 0.06, motion: 1.6, compression: 0, smooth: 1, thr: 0.015 },
    "Band fw 1.5 / model B (synthetic)": { lag: 5, noise: 0.03, motion: 0.1, compression: 1.1, smooth: 3, thr: 0.015 },
  };
  function bandIndex(S, v, si) {
    const r = rng(9100 + si * 17 + Math.round(v.lag * 7 + v.motion * 100 + v.compression * 10)), out = [];
    const comp = []; if (v.compression) { const k0 = Math.round((S.sleep.t + 90) / STEP); comp.push(k0 + Math.floor(r() * 12), k0 + 40 + Math.floor(r() * 12)); }
    let drift = 0;
    for (let k = 0; k < N; k++) {
      const m = k * STEP, src = Math.max(0, k - Math.round(v.lag / STEP));
      let x = S.g[src] + v.noise * gauss(r);
      const act = S.walks.some((W) => m > W.t && m <= W.t + W.dur);
      drift = act ? drift + v.motion * 0.08 * (0.5 + r()) : drift * 0.8; x += drift; // motion and sweat push the index up while walking
      for (const c of comp) { const d = k - c; if (d >= 0 && d < 6) x -= v.compression * Math.sin((Math.PI * d) / 6); } // lying on the wrist
      out.push(x);
    }
    if (v.smooth > 1) return out.map((_, k) => { const a = out.slice(Math.max(0, k - v.smooth + 1), k + 1); return a.reduce((s, y) => s + y, 0) / a.length; });
    return out;
  }
  // Slope of a least-squares line over the trailing window, per minute.
  function slope(y, k, w) { const n = w / STEP + 1, i0 = k - n + 1; if (i0 < 0) return null; let sx = 0, sy = 0, sxx = 0, sxy = 0; for (let i = 0; i < n; i++) { const x = i * STEP, v = y[i0 + i]; sx += x; sy += v; sxx += x * x; sxy += x * v; } return (n * sxy - sx * sy) / (n * sxx - sx * sx); }
  const call = (s, thr) => (s == null ? null : s > thr ? "rising" : s < -thr ? "settling" : "steady");
  function bandCalls(v, w) { return Object.fromEntries(SESSIONS.map((S, si) => { const b = bandIndex(S, v, si); return [S.id, b.map((_, k) => call(slope(b, k, w), v.thr))]; })); }
  function truth(thr, w) { return Object.fromEntries(SESSIONS.map((S) => [S.id, S.g.map((_, k) => call(slope(S.g, k, w), thr))])); }

  // ---- Scoring ----
  function score(calls, T) {
    const rows = []; const M = DIRS.map(() => DIRS.map(() => 0));
    const per = Object.fromEntries(SITS.map((s) => [s, { n: 0, ok: 0, fr: 0, fs: 0, opp: 0, lags: [], missed: 0 }]));
    for (const S of SESSIONS) {
      const t = T[S.id], b = calls[S.id] || [];
      for (let k = 0; k < N; k++) {
        if (!t[k]) continue; const sit = situation(S, k * STEP), P = per[sit], got = DIRS.includes(b[k]) ? b[k] : null;
        P.n++; if (got === t[k]) P.ok++; if (got) M[DIRS.indexOf(t[k])][DIRS.indexOf(got)]++;
        if (got === "rising" && t[k] !== "rising") P.fr++; if (got === "settling" && t[k] !== "settling") P.fs++;
        if ((got === "rising" && t[k] === "settling") || (got === "settling" && t[k] === "rising")) P.opp++;
        rows.push({ s: S.id, k, sit, t: t[k], got });
      }
      // Onset lag: for each reference run of rising or settling lasting 15 min or more, minutes until the band agrees.
      for (let k = 1; k < N; k++) {
        if (!t[k] || t[k] === "steady" || t[k] === t[k - 1]) continue;
        let e = k; while (e + 1 < N && t[e + 1] === t[k]) e++; if ((e - k) * STEP < 15) continue;
        const P = per[situation(S, k * STEP)]; let j = k; while (j <= Math.min(N - 1, e + 6) && b[j] !== t[k]) j++;
        if (j <= Math.min(N - 1, e + 6)) P.lags.push((j - k) * STEP); else P.missed++;
      }
    }
    const tot = SITS.reduce((a, s) => ({ n: a.n + per[s].n, ok: a.ok + per[s].ok, fr: a.fr + per[s].fr, fs: a.fs + per[s].fs, opp: a.opp + per[s].opp, lags: a.lags.concat(per[s].lags), missed: a.missed + per[s].missed }), { n: 0, ok: 0, fr: 0, fs: 0, opp: 0, lags: [], missed: 0 });
    const n = M.flat().reduce((a, b) => a + b, 0), po = DIRS.reduce((a, _, i) => a + M[i][i], 0) / (n || 1);
    const pe = DIRS.reduce((a, _, i) => a + (M[i].reduce((x, y) => x + y, 0) / (n || 1)) * (M.reduce((x, r) => x + r[i], 0) / (n || 1)), 0);
    return { per, tot, M, kappa: (po - pe) / (1 - pe || 1), rows };
  }
  const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);

  // ---- Rendering ----
  const COL = { rising: "#b3261e", steady: "#8b93a7", settling: "#2f5bea" };
  function plot(S, t, b) {
    const W = 760, H = 210, x = (k) => 40 + (k / (N - 1)) * (W - 50), lo = Math.min(...S.g) - 0.3, hi = Math.max(...S.g) + 0.3, y = (v) => 14 + (1 - (v - lo) / (hi - lo)) * 120;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;max-width:${W}px" role="img" aria-label="Session ${esc(S.id)}">`;
    const band = (a, b2, col, lab) => `<rect x="${x(a / STEP)}" y="14" width="${Math.max(1, x(b2 / STEP) - x(a / STEP))}" height="120" fill="${col}" opacity=".5"/><text x="${x(a / STEP) + 2}" y="24" font-size="9" fill="#5d6170">${lab}</text>`;
    s += band(S.sleep.t, S.sleep.end, "#e8eefe", "sleep");
    S.meals.forEach((M) => (s += band(M.t, M.t + 150, "#fdf1d8", M.label.toLowerCase())));
    S.walks.forEach((Wk) => (s += band(Wk.t, Wk.t + Wk.dur, "#e3f4ea", "walk")));
    S.stress.forEach((X) => (s += band(X.t, X.t + X.dur, "#fbe7e5", "stress")));
    for (let h = 0; h <= 24; h += 3) s += `<text x="${x((h * 60) / STEP)}" y="${H - 2}" font-size="9" text-anchor="middle" fill="#5d6170">${hhmm(h * 60)}</text>`;
    for (let v = Math.ceil(lo); v <= hi; v++) s += `<text x="34" y="${y(v) + 3}" font-size="9" text-anchor="end" fill="#5d6170">${v}</text><line x1="38" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/>`;
    s += `<polyline fill="none" stroke="#17181c" stroke-width="1.5" points="${S.g.map((v, k) => `${x(k).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}"/>`;
    const strip = (arr, yy, lab) => `<text x="34" y="${yy + 8}" font-size="9" text-anchor="end" fill="#5d6170">${lab}</text>` + arr.map((c, k) => (c ? `<rect x="${x(k)}" y="${yy}" width="${x(1) - x(0) + 0.3}" height="10" fill="${COL[c] || "#fff"}"/>` : "")).join("");
    s += strip(t, 146, "ref") + strip(b, 160, "band");
    s += strip(t.map((c, k) => (c && b[k] && c !== b[k] ? ((c === "rising" && b[k] === "settling") || (c === "settling" && b[k] === "rising") ? "rising" : "steady") : null)), 174, "miss");
    return s + "</svg>";
  }
  const state = { v: Object.keys(VERSIONS)[1], thr: 0.015, w: 15, s: 0, own: null };
  function render() {
    const T = truth(state.thr, state.w), names = Object.keys(VERSIONS);
    const all = Object.fromEntries(names.map((n) => [n, bandCalls(VERSIONS[n], state.w)]));
    const calls = state.v === "__own" && state.own ? state.own : all[state.v] || all[names[1]];
    const res = Object.fromEntries(names.map((n) => [n, score(all[n], T)])), cur = score(calls, T);
    document.getElementById("gs-thr-v").textContent = state.thr.toFixed(3);
    let h = `<div class="grid3"><div class="card"><div class="label">Agreement with the reference</div><div class="stat">${pct(cur.tot.ok, cur.tot.n)}% <small>κ ${cur.kappa.toFixed(2)}</small></div><div class="note">${cur.tot.ok.toLocaleString("en-US")} of ${cur.tot.n.toLocaleString("en-US")} windows</div></div>
      <div class="card"><div class="label">Opposite calls</div><div class="stat" style="color:${cur.tot.opp ? "var(--bad)" : "var(--good)"}">${cur.tot.opp}</div><div class="note">Rising when the reference is settling, or the reverse. False rising: ${cur.tot.fr}, false settling: ${cur.tot.fs}.</div></div>
      <div class="card"><div class="label">Median onset lag</div><div class="stat">${median(cur.tot.lags) == null ? "n/a" : median(cur.tot.lags) + " <small>min</small>"}</div><div class="note">From the start of a reference rise or fall to the band's first matching call. Never matched: ${cur.tot.missed} of ${cur.tot.lags.length + cur.tot.missed}.</div></div></div>`;
    h += `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Situation</th><th>Windows</th>${names.map((n) => `<th>${esc(n.replace(" (synthetic)", ""))}<br><span class="note">agree · false rising · false settling · opposite · lag</span></th>`).join("")}</tr>
      ${SITS.map((s) => `<tr><td><b>${s}</b></td><td class="mono">${res[names[0]].per[s].n}</td>${names.map((n) => { const p = res[n].per[s], o = res[names[0]].per[s], better = n !== names[0] && pct(p.ok, p.n) > pct(o.ok, o.n), worse = n !== names[0] && pct(p.ok, p.n) < pct(o.ok, o.n);
        return `<td class="mono small"><span class="pill ${better ? "good" : worse ? "bad" : "info"}">${pct(p.ok, p.n)}%</span> · ${p.fr} · ${p.fs} · <b style="color:${p.opp ? "var(--bad)" : "inherit"}">${p.opp}</b> · ${median(p.lags) == null ? "n/a" : median(p.lags) + " min"}</td>`; }).join("")}</tr>`).join("")}</table></div>
      <p class="note small">Green or red marks a situation where the second version agrees more or less often than the first.</p>`;
    h += `<div class="grid2" style="margin-top:6px"><div class="card"><div class="label">Reference (rows) vs ${state.v === "__own" ? "your calls" : "this version"} (columns)</div><table><tr><th></th>${DIRS.map((d) => `<th>${d}</th>`).join("")}</tr>${DIRS.map((d, i) => `<tr><th>${d}</th>${cur.M[i].map((v, j) => `<td class="mono" style="${i === j ? "background:var(--good-soft)" : v && Math.abs(i - j) === 2 ? "background:var(--bad-soft)" : ""}">${v}</td>`).join("")}</tr>`).join("")}</table></div>
      <div class="card"><div class="label">How the truth is labelled</div><p class="small" style="margin:0">For every 5-minute step, a least-squares line is fitted to the last ${state.w} minutes of the reference trace. Above +${state.thr.toFixed(3)} mmol/L per minute is rising, below the negative of that is settling, anything between is steady. Each window is tagged with the situation from the session diary: activity (walk plus 30 min), stress (episode plus 30 min), meal (2.5 h after the first bite), sleep, or other.</p></div></div>`;
    const S = SESSIONS[state.s];
    h += `<div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><div class="label" style="margin:0">Session ${esc(S.id)} · participant ${esc(S.who)} · reference CGM (mmol/L) with the call strips</div><select id="gs-sess" style="width:auto">${SESSIONS.map((x, i) => `<option value="${i}" ${i === state.s ? "selected" : ""}>${x.id}</option>`).join("")}</select></div>
      ${plot(S, T[S.id], calls[S.id] || [])}<div class="note small">Strips: red rising, grey steady, blue settling. The bottom strip marks disagreements: red for an opposite call, grey for any other miss.</div></div>`;
    document.getElementById("gs-out").innerHTML = h;
    document.getElementById("gs-sess").onchange = (e) => { state.s = +e.target.value; render(); };
    if (state.v !== "__own") document.getElementById("gs-ta").value = JSON.stringify(calls);
  }
  function tabs() {
    const names = Object.keys(VERSIONS).concat(["__own"]);
    document.getElementById("gs-tabs").innerHTML = names.map((n) => `<button class="${n === state.v ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own calls" : esc(n)}</button>`).join("");
    document.querySelectorAll("#gs-tabs button").forEach((b) => (b.onclick = () => { state.v = b.dataset.n; tabs(); render(); }));
  }
  window.GS_TEST = { SESSIONS, VERSIONS, truth, bandCalls, score, median, situation };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("gs-thr").oninput = (e) => { state.thr = +e.target.value; render(); };
    document.getElementById("gs-w").onchange = (e) => { state.w = +e.target.value; render(); };
    document.getElementById("gs-score").onclick = () => { try { const o = JSON.parse(document.getElementById("gs-ta").value); if (typeof o !== "object" || Array.isArray(o)) throw new Error("Expected an object keyed by session id"); state.own = o; state.v = "__own"; tabs(); render(); document.getElementById("gs-msg").textContent = ""; } catch (e) { document.getElementById("gs-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    tabs(); render();
  });
})();
