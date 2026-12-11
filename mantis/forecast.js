/* Wearable forecasting benchmark (demo). Per-person chronological splits, naive and statistical baselines,
   error by forecast horizon, and a candidate model placed against them. Synthetic data, generated in the browser.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const DAYS = 150, TRAIN = 110, H = 14, PEOPLE = 10;
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // Synthetic people: a baseline, a weekly rhythm, slow drift, autocorrelated noise, and sometimes an illness bump.
  function makePeople(target, seed) {
    const r = rng(seed); const out = [];
    for (let p = 0; p < PEOPLE; p++) {
      const base = target === "rhr" ? 52 + 16 * r() : 6.2 + 1.6 * r();
      const weekly = (target === "rhr" ? 2.5 : 0.7) * (0.4 + r());
      const weekendDay = Math.floor(7 * r());
      const drift = (target === "rhr" ? 8 : 1) * (r() - 0.5) / DAYS; // total change of up to about ±4 bpm or ±0.5 h
      const sd = target === "rhr" ? 1.6 : 0.45; let e = 0;
      const ill = r() < 0.5 ? Math.floor(40 + (DAYS - 50) * r()) : -1;
      const ys = [];
      for (let d = 0; d < DAYS; d++) {
        e = 0.6 * e + gauss(r) * sd;
        const wk = ((d + weekendDay) % 7 >= 5 ? 1 : -0.4) * weekly;
        const bump = ill >= 0 && d >= ill && d < ill + 6 ? (target === "rhr" ? 7 : -1.2) * Math.sin(Math.PI * (d - ill) / 6) : 0;
        ys.push(+(base + wk + drift * d + bump + e).toFixed(2));
      }
      out.push({ id: `P${String(p + 1).padStart(2, "0")}`, ys, ill });
    }
    return out;
  }

  // Forecasters: given history (array), return forecasts for horizons 1..H.
  const METHODS = {
    "Last value": (y) => Array(H).fill(y[y.length - 1]),
    "Same weekday last week": (y) => Array.from({ length: H }, (_, h) => y[y.length - 7 + (h % 7)]),
    "7-day mean": (y) => { const m = y.slice(-7).reduce((a, b) => a + b, 0) / 7; return Array(H).fill(m); },
    "28-day drift": (y) => { const w = y.slice(-28), n = w.length, slope = (w[n - 1] - w[0]) / (n - 1); return Array.from({ length: H }, (_, h) => w[n - 1] + slope * (h + 1)); },
  };
  // Candidate: exponential smoothing of the level plus a smoothed weekday profile (additive Holt-Winters without trend).
  function candidate(alpha, gamma) {
    return (y) => {
      let level = y.slice(0, 7).reduce((a, b) => a + b, 0) / 7; const s = y.slice(0, 7).map((v) => v - level);
      for (let t = 7; t < y.length; t++) { const si = s[t % 7]; const prev = level; level = alpha * (y[t] - si) + (1 - alpha) * level; s[t % 7] = gamma * (y[t] - prev) + (1 - gamma) * si; }
      return Array.from({ length: H }, (_, h) => level + s[(y.length + h) % 7]);
    };
  }

  // Rolling-origin evaluation on the held-out tail only: train on days [0, origin), forecast origin..origin+H-1.
  function evaluate(people, methods) {
    const res = {};
    for (const [name, f] of Object.entries(methods)) {
      const abs = Array.from({ length: H }, () => []); const perPerson = {};
      for (const p of people) {
        const errs = [];
        for (let o = TRAIN; o + H <= DAYS; o++) {
          const fc = f(p.ys.slice(0, o));
          for (let h = 0; h < H; h++) { const e = Math.abs(fc[h] - p.ys[o + h]); abs[h].push(e); errs.push(e); }
        }
        perPerson[p.id] = errs.reduce((a, b) => a + b, 0) / errs.length;
      }
      res[name] = { mae: abs.map((a) => a.reduce((x, y) => x + y, 0) / a.length), perPerson };
    }
    return res;
  }

  const COLORS = ["#8b93a7", "#c08a2c", "#5a9b78", "#a15fb0", "#2f5bea"];
  function chart(res, unit) {
    const names = Object.keys(res); const W = 640, Ht = 260, L = 46, B = 30, T = 12, R = 12;
    const all = names.flatMap((n) => res[n].mae); const lo = 0, hi = Math.max(...all) * 1.08;
    const x = (h) => L + (h / (H - 1)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Mean absolute error by forecast horizon">`;
    for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(unit === "bpm" ? 1 : 2)}</text>`; }
    for (let h = 0; h < H; h++) if (h % 2 === 0 || h === H - 1) s += `<text x="${x(h)}" y="${Ht - 10}" font-size="11" text-anchor="middle" fill="#5d6170">${h + 1}</text>`;
    s += `<text x="${(L + W - R) / 2}" y="${Ht}" font-size="11" text-anchor="middle" fill="#5d6170">days ahead</text>`;
    names.forEach((n, i) => { const c = COLORS[i % COLORS.length]; const d = res[n].mae.map((v, h) => `${h ? "L" : "M"}${x(h).toFixed(1)},${y(v).toFixed(1)}`).join(""); s += `<path d="${d}" fill="none" stroke="${c}" stroke-width="${i === names.length - 1 ? 3 : 1.8}"/>`; });
    return s + "</svg>" + `<div class="row small" style="gap:14px">${names.map((n, i) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[i % COLORS.length]};vertical-align:middle"></span> ${n}</span>`).join("")}</div>`;
  }

  function run() {
    const target = document.getElementById("mt-target").value;
    const alpha = +document.getElementById("mt-alpha").value, gamma = +document.getElementById("mt-gamma").value;
    document.getElementById("mt-av").textContent = alpha.toFixed(2); document.getElementById("mt-gv").textContent = gamma.toFixed(2);
    const unit = target === "rhr" ? "bpm" : "h";
    const people = makePeople(target, target === "rhr" ? 7 : 11);
    const methods = { ...METHODS, "Candidate model": candidate(alpha, gamma) };
    const res = evaluate(people, methods);
    const names = Object.keys(res);
    const best = (h) => names.filter((n) => n !== "Candidate model").reduce((a, n) => (res[n].mae[h] < res[a].mae[h] ? n : a), names[0]);
    const cand = res["Candidate model"];
    const rows = [0, 6, 13].map((h) => { const b = best(h); const skill = 1 - cand.mae[h] / res[b].mae[h]; return `<tr><td>${h + 1} day${h ? "s" : ""}</td>${names.map((n) => `<td class="mono"${n === b ? ' style="background:var(--accent-soft)"' : ""}>${res[n].mae[h].toFixed(2)}</td>`).join("")}<td><span class="pill ${skill > 0 ? "good" : "bad"}">${skill > 0 ? "+" : ""}${(100 * skill).toFixed(1)}% vs ${b}</span></td></tr>`; }).join("");
    const wins = people.filter((p) => names.filter((n) => n !== "Candidate model").every((n) => cand.perPerson[p.id] < res[n].perPerson[p.id])).length;
    const worst = people.map((p) => ({ id: p.id, gap: cand.perPerson[p.id] / Math.min(...names.filter((n) => n !== "Candidate model").map((n) => res[n].perPerson[p.id])), ill: p.ill >= TRAIN })).sort((a, b) => b.gap - a.gap)[0];
    document.getElementById("mt-out").innerHTML = `
      <div class="card" style="margin-top:14px"><div class="label">Mean absolute error (${unit}) by horizon, held-out days ${TRAIN + 1}-${DAYS}, all ${PEOPLE} people</div>${chart(res, unit)}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Horizon</th>${names.map((n) => `<th>${n}</th>`).join("")}<th>Candidate vs best baseline</th></tr>${rows}</table></div>
      <div class="grid2" style="margin-top:14px">
        <div class="card"><div class="label">People where the candidate beats every baseline</div><div class="stat">${wins}/${PEOPLE}</div><div class="note">Averaged over all horizons and origins, per person.</div></div>
        <div class="card"><div class="label">Hardest person for the candidate</div><div class="stat">${worst.id} <small>${worst.gap.toFixed(2)}× the best baseline's error</small></div><div class="note">${worst.ill ? "Has a short illness bump inside the held-out window." : "No illness bump in the held-out window."}</div></div>
      </div>`;
  }
  window.addEventListener("DOMContentLoaded", () => { ["mt-target", "mt-alpha", "mt-gamma"].forEach((id) => (document.getElementById(id).oninput = run)); run(); });
})();
