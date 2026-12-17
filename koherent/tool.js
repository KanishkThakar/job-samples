/* Movement alert checks for structural health monitoring (demo). Synthetic hourly positions for monitored points on a
   bridge deck, a building facade and a tunnel lining, with air and ground temperature. A thermal model fitted on a
   calibration window removes daily and seasonal thermal movement; drift and step rules run on the residual; gaps and
   noisy receivers are reported; a backtest against known synthetic events gives detection delay and false alerts,
   next to a fixed raw-displacement limit. Everything is generated in the browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DAYS = 120, N = DAYS * 24, CAL = 40 * 24; // hourly samples; days 1-40 are the calibration window
  const ema = (xs, tau) => { const a = 1 / tau; let v = xs[0]; return xs.map((x) => (v += a * (x - v))); };
  const median = (a) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  // Temperatures: autumn into winter outdoors (seasonal fall, daily cycle peaking mid-afternoon, multi-day weather); nearly constant underground.
  function temps(r) {
    const air = [], ground = []; let w = 0;
    for (let t = 0; t < N; t++) {
      const d = t / 24, h = t % 24; w = 0.996 * w + 0.16 * gauss(r);
      const amp = 5.5 - 2.5 * (d / DAYS);
      air.push(14 - 16 * (d / DAYS) + amp * Math.sin((2 * Math.PI * (h - 9)) / 24) + 2.2 * w);
      ground.push(9.5 - 1.2 * (d / DAYS) + 0.05 * gauss(r));
    }
    return { air, ground };
  }
  // Points: thermal coefficient k (mm/°C), structural lag tau (h), receiver noise (mm). Events are the backtest's ground truth.
  const POINTS = [
    ["BD-01", "Bridge deck", 0.32, 4, 0.35], ["BD-02", "Bridge deck", 0.36, 5, 0.35], ["BD-03", "Bridge deck", 0.30, 4, 0.35], ["BD-04", "Bridge deck", 0.38, 6, 0.35], ["BD-05", "Bridge deck", 0.34, 5, 0.35],
    ["BF-01", "Building facade", 0.08, 2, 0.30], ["BF-02", "Building facade", 0.06, 2, 0.30], ["BF-03", "Building facade", 0.10, 3, 0.30], ["BF-04", "Building facade", 0.07, 2, 0.30],
    ["TL-01", "Tunnel lining (underground)", 0.05, 24, 0.25], ["TL-02", "Tunnel lining (underground)", 0.05, 24, 0.25], ["TL-03", "Tunnel lining (underground)", 0.04, 24, 0.25],
  ];
  const EVENTS = {
    "BD-03": { kind: "drift", at: 70 * 24 + 8, rate: 0.08 / 24, text: "slow drift of +0.08 mm/day from day 71" },
    "BD-05": { kind: "step", at: 95 * 24 + 3, size: -2.5, text: "step of -2.5 mm at 03:00 on day 96, a cold night" },
    "BF-02": { kind: "step", at: 80 * 24 + 14, size: 1.5, text: "step of +1.5 mm at 14:00 on day 81" },
    "TL-02": { kind: "drift", at: 50 * 24, rate: -0.05 / 24, text: "settlement of -0.05 mm/day from day 51" },
  };
  const NOISY = { "BF-04": { from: 60 * 24, sd: 1.6 } };
  const GAPS = { "TL-03": [[42 * 24, 46 * 24]], "BD-01": [[85 * 24 + 10, 86 * 24 + 16]] };

  function makeData() {
    const r = rng(20261218); const T = temps(r);
    return { T, pts: POINTS.map(([id, structure, k, tau, sd]) => {
      const under = /underground/.test(structure); const temp = under ? T.ground : T.air; const te = ema(temp, tau);
      const ev = EVENTS[id], nz = NOISY[id], gaps = GAPS[id] || []; const x = [], x0 = [];
      for (let t = 0; t < N; t++) {
        const v0 = k * (te[t] - 10) + (nz && t >= nz.from ? nz.sd : sd) * gauss(r);
        const v = v0 + (ev && t >= ev.at ? (ev.kind === "step" ? ev.size : ev.rate * (t - ev.at)) : 0);
        const drop = gaps.some(([a, b]) => t >= a && t < b) || r() < 0.004;
        x.push(drop ? null : +v.toFixed(2)); x0.push(drop ? null : +v0.toFixed(2));
      }
      return { id, structure, temp, x, x0, ev };
    }) };
  }
  // Least squares for small systems (normal equations, Gaussian elimination).
  function lsq(rows, ys) {
    const p = rows[0].length, A = Array.from({ length: p }, () => Array(p + 1).fill(0));
    rows.forEach((f, n) => { for (let i = 0; i < p; i++) { for (let j = 0; j < p; j++) A[i][j] += f[i] * f[j]; A[i][p] += f[i] * ys[n]; } });
    for (let i = 0; i < p; i++) { let m = i; for (let j = i + 1; j < p; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j; [A[i], A[m]] = [A[m], A[i]]; for (let j = i + 1; j < p; j++) { const f = A[j][i] / A[i][i]; for (let c = i; c <= p; c++) A[j][c] -= f * A[i][c]; } }
    const b = Array(p).fill(0); for (let i = p - 1; i >= 0; i--) { let s = A[i][p]; for (let j = i + 1; j < p; j++) s -= A[i][j] * b[j]; b[i] = s / A[i][i]; }
    return b;
  }
  // Thermal model: displacement = a + b·(temperature smoothed with lag tau) + c·(temperature smoothed over 4 days); tau picked on the calibration window.
  function fit(pt) {
    const slow = ema(pt.temp, 96); let best = null;
    const ct = pt.temp.slice(48, CAL), cm = ct.reduce((a, b) => a + b, 0) / ct.length, csd = Math.sqrt(ct.reduce((a, b) => a + (b - cm) ** 2, 0) / ct.length);
    const two = csd >= 1; // underground: the temperature hardly moves, so a second (seasonal) term cannot be told apart and is left out
    for (const tau of [1, 2, 3, 4, 6, 8, 12, 16, 24, 36]) {
      const fast = ema(pt.temp, tau); const rows = [], ys = [];
      for (let t = 48; t < CAL; t++) if (pt.x[t] != null) { rows.push(two ? [1, fast[t], slow[t]] : [1, fast[t]]); ys.push(pt.x[t]); }
      const b = lsq(rows, ys); if (!two) b.push(0); const sse = rows.reduce((s, f, n) => s + (ys[n] - (b[0] + b[1] * f[1] + (two ? b[2] * f[2] : 0))) ** 2, 0);
      if (!best || sse < best.sse) best = { tau, b, sse, fast };
    }
    const model = pt.temp.map((_, t) => best.b[0] + best.b[1] * best.fast[t] + best.b[2] * slow[t]);
    const res = pt.x.map((v, t) => (v == null ? null : v - model[t])), res0 = pt.x0.map((v, t) => (v == null ? null : v - model[t]));
    const calRes = res.slice(48, CAL).filter((v) => v != null); const mc = median(calRes);
    const sigma = 1.4826 * median(calRes.map((v) => Math.abs(v - mc)));
    return { tau: best.tau, b: best.b, two, model, res, res0, sigma };
  }
  // Rules on the residual after calibration. Drift: |24 h median| > L. Step: |median of last 6 h - median of the 24 h before| > S.
  // Noisy receiver: spread of the last 48 h residual > 3x the calibration spread; alerts are held and the receiver is reported instead.
  function detect(res, sigma, L, S) {
    const alert = Array(N).fill(false), noisy = Array(N).fill(false);
    const diff = res.map((v, t) => (t && v != null && res[t - 1] != null ? v - res[t - 1] : null));
    for (let t = CAL; t < N; t++) {
      const w = (a, b, arr) => (arr || res).slice(Math.max(0, a), b + 1).filter((v) => v != null);
      const d48 = w(t - 47, t, diff); if (d48.length >= 24) noisy[t] = (1.4826 * median(d48.map(Math.abs))) / Math.SQRT2 > 3 * sigma;
      if (noisy[t]) continue;
      const d24 = w(t - 23, t), a6 = w(t - 5, t), b24 = w(t - 29, t - 6);
      if (d24.length >= 12 && Math.abs(median(d24)) > L) alert[t] = true;
      if (a6.length >= 4 && b24.length >= 12 && Math.abs(median(a6) - median(b24)) > S) alert[t] = true;
    }
    return { alert, noisy };
  }
  function naive(x, R) {
    const cal = x.slice(0, CAL).filter((v) => v != null); const m = cal.reduce((a, b) => a + b, 0) / cal.length;
    return { alert: x.map((v, t) => t >= CAL && v != null && Math.abs(v - m) > R), noisy: Array(N).fill(false), m };
  }
  // Alert hours merged into episodes (gaps of up to 6 h join). An event counts as flagged at the first hour after onset where the rule
  // alerts on the measured series but not on the same synthetic series without the event, so alerts the weather would have raised anyway do not count.
  function episodes(alert) {
    const eps = []; let cur = null;
    for (let t = 0; t < N; t++) if (alert[t]) { if (cur && t - cur.end <= 6) cur.end = t; else { cur = { start: t, end: t }; eps.push(cur); } }
    return eps;
  }
  function backtest(pt, det, det0) {
    const eps = episodes(det.alert); const ev = pt.ev; let hit = null;
    if (ev) for (let t = ev.at; t < N; t++) if (det.alert[t] && !det0.alert[t]) { hit = t; break; }
    const falseEps = eps.filter((e) => !ev || e.start < ev.at).length;
    return { eps, delay: hit == null ? null : hit - ev.at, falseEps, noisyH: det.noisy.filter(Boolean).length };
  }
  const D = makeData(); const FITS = D.pts.map(fit);
  const gapStats = (pt) => { let longest = 0, run = 0, miss = 0; pt.x.forEach((v) => { if (v == null) { miss++; run++; longest = Math.max(longest, run); } else run = 0; }); return { pct: (100 * miss) / N, longest }; };

  function evaluate(L, S, R) {
    return D.pts.map((pt, i) => { const f = FITS[i]; const p = detect(f.res, f.sigma, L, S), n = naive(pt.x, R);
      return { pt, f, p, n, bp: backtest(pt, p, detect(f.res0, f.sigma, L, S)), bn: backtest(pt, n, naive(pt.x0, R)), gap: gapStats(pt) }; });
  }
  const fmtDelay = (b, pt) => (!pt.ev ? "" : b.delay == null ? '<span class="pill bad">not flagged</span>' : `<span class="pill ${b.delay <= 48 ? "good" : "warn"}">${b.delay < 48 ? b.delay + " h" : (b.delay / 24).toFixed(1) + " days"}</span>`);
  function summary(rows, key) {
    const ev = rows.filter((r) => r.pt.ev); const found = ev.filter((r) => r[key].delay != null);
    const months = (rows.length * (N - CAL)) / (24 * 30); const fe = rows.reduce((a, r) => a + r[key].falseEps, 0);
    return { found: found.length, n: ev.length, med: found.length ? median(found.map((r) => r[key].delay)) : null, fe, perPM: fe / months };
  }
  function chart(r, L) {
    const W = 680, x0 = 46, x1 = W - 10; const X = (t) => x0 + ((x1 - x0) * t) / (N - 1);
    const panel = (y0, h, series, lo, hi, label, extra) => {
      const Y = (v) => y0 + h - ((v - lo) / (hi - lo)) * h; let s = `<text x="4" y="${y0 + 10}" font-size="11" fill="#5d6170">${label}</text>`;
      for (const v of [lo, (lo + hi) / 2, hi]) s += `<line x1="${x0}" x2="${x1}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="#ecebe5"/><text x="${x0 - 4}" y="${(Y(v) + 4).toFixed(1)}" font-size="10" text-anchor="end" fill="#5d6170">${v.toFixed(1)}</text>`;
      s += extra ? extra(Y) : "";
      for (const [ys, col, w] of series) { let d = "", pen = false; for (let t = 0; t < N; t += 2) { const v = ys[t]; if (v == null) { pen = false; continue; } d += `${pen ? "L" : "M"}${X(t).toFixed(1)},${Y(Math.max(lo, Math.min(hi, v))).toFixed(1)}`; pen = true; } s += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}"/>`; }
      return s;
    };
    const rng2 = (arrs, padd) => { const v = arrs.flat().filter((z) => z != null); return [Math.min(...v) - padd, Math.max(...v) + padd]; };
    const [tl, th] = rng2([r.pt.temp], 1), [dl, dh] = rng2([r.pt.x, r.f.model], 0.5); const rl = Math.min(-L - 1, ...r.f.res.filter((v) => v != null).map((v) => Math.max(v, -6))), rh = Math.max(L + 1, ...r.f.res.filter((v) => v != null).map((v) => Math.min(v, 6)));
    let s = `<svg viewBox="0 0 ${W} 430" width="100%" role="img" aria-label="Temperature, displacement and residual for ${r.pt.id}">`;
    const shade = (arr, col) => { let o = "", st = -1; for (let t = 0; t <= N; t++) { if (t < N && arr[t]) { if (st < 0) st = t; } else if (st >= 0) { o += `<rect x="${X(st).toFixed(1)}" y="0" width="${Math.max(1, X(t) - X(st)).toFixed(1)}" height="430" fill="${col}"/>`; st = -1; } } return o; };
    s += shade(r.p.alert, "rgba(179,38,30,.12)") + shade(r.p.noisy, "rgba(138,90,0,.12)");
    s += `<rect x="${x0}" y="0" width="${(X(CAL) - x0).toFixed(1)}" height="430" fill="rgba(47,91,234,.05)"/><text x="${x0 + 4}" y="424" font-size="10" fill="#2f5bea">calibration window</text>`;
    if (r.pt.ev) s += `<line x1="${X(r.pt.ev.at)}" x2="${X(r.pt.ev.at)}" y1="0" y2="410" stroke="#17181c" stroke-dasharray="4 3"/><text x="${X(r.pt.ev.at) + 3}" y="${12}" font-size="10" fill="#17181c">event onset</text>`;
    s += panel(8, 90, [[r.pt.temp, "#c08a2c", 1]], tl, th, "°C");
    s += panel(118, 140, [[r.pt.x, "#8b93a7", 1], [r.f.model, "#2f5bea", 1.4]], dl, dh, "mm");
    s += panel(278, 125, [[r.f.res, "#17181c", 1]], rl, rh, "resid.", (Y) => `<line x1="${x0}" x2="${x1}" y1="${Y(L)}" y2="${Y(L)}" stroke="#b3261e" stroke-dasharray="3 3"/><line x1="${x0}" x2="${x1}" y1="${Y(-L)}" y2="${Y(-L)}" stroke="#b3261e" stroke-dasharray="3 3"/>`);
    for (let d = 0; d <= DAYS; d += 20) s += `<text x="${X(Math.min(N - 1, d * 24))}" y="415" font-size="10" text-anchor="middle" fill="#5d6170">day ${d + 1}</text>`;
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:#8b93a7;vertical-align:middle"></span> measured</span><span><span style="display:inline-block;width:12px;height:3px;background:#2f5bea;vertical-align:middle"></span> thermal model</span><span><span style="display:inline-block;width:12px;height:10px;background:rgba(179,38,30,.25);vertical-align:middle"></span> alert</span><span><span style="display:inline-block;width:12px;height:10px;background:rgba(138,90,0,.25);vertical-align:middle"></span> noisy receiver</span></div>`;
  }
  function run() {
    const g = (id) => document.getElementById(id); const L = +g("kh-L").value, S = +g("kh-S").value, R = +g("kh-R").value;
    g("kh-Lv").textContent = L.toFixed(1); g("kh-Sv").textContent = S.toFixed(1); g("kh-Rv").textContent = R.toFixed(1);
    const rows = evaluate(L, S, R); const sp = summary(rows, "bp"), sn = summary(rows, "bn");
    const card = (t, s) => `<div class="card"><div class="label">${t}</div><div class="stat">${s.found}/${s.n} <small>events flagged</small></div><div class="note">Median delay ${s.med == null ? "n/a" : s.med < 48 ? s.med + " h" : (s.med / 24).toFixed(1) + " days"} · ${s.fe} false alert episode${s.fe === 1 ? "" : "s"} (${s.perPM.toFixed(2)} per point-month)</div></div>`;
    const noisyPts = rows.filter((r) => r.bp.noisyH > 0), gapPts = rows.filter((r) => r.gap.longest >= 12);
    g("kh-sum").innerHTML = card("Residual rules (thermal model removed)", sp) + card(`Fixed limit: raw movement beyond ±${R.toFixed(1)} mm`, sn) +
      `<div class="card"><div class="label">Data health</div><div class="stat">${noisyPts.length} <small>noisy receiver${noisyPts.length === 1 ? "" : "s"}</small></div><div class="note">${noisyPts.map((r) => `${r.pt.id} from day ${Math.floor(r.p.noisy.indexOf(true) / 24) + 1}`).join(", ") || "none"} · ${gapPts.length} point${gapPts.length === 1 ? "" : "s"} with a gap of 12 h or more (${gapPts.map((r) => `${r.pt.id} ${r.gap.longest} h`).join(", ")})</div></div>`;
    g("kh-table").innerHTML = `<table><tr><th>Point</th><th>Structure</th><th>Model</th><th>Missing</th><th>Known event (backtest truth)</th><th>Residual rules: flagged after</th><th>false</th><th>Fixed limit: flagged after</th><th>false</th></tr>${rows.map((r, i) => `<tr data-i="${i}" style="cursor:pointer${+g("kh-pt").value === i ? ";background:var(--accent-soft)" : ""}"><td class="mono">${r.pt.id}</td><td class="small">${esc(r.pt.structure)}</td><td class="small mono">${r.f.b[1].toFixed(2)}${r.f.two ? ` ${r.f.b[2] < 0 ? "-" : "+"} ${Math.abs(r.f.b[2]).toFixed(2)}` : ""} mm/°C, lag ${r.f.tau} h, σ ${r.f.sigma.toFixed(2)}</td><td class="mono small">${r.gap.pct.toFixed(1)}%${r.gap.longest >= 12 ? ` <span class="pill warn">${r.gap.longest} h gap</span>` : ""}</td><td class="small">${r.pt.ev ? esc(r.pt.ev.text) : r.bp.noisyH ? '<span class="pill warn">noisy receiver</span>' : "none"}</td><td>${fmtDelay(r.bp, r.pt)}</td><td class="mono">${r.bp.falseEps}</td><td>${fmtDelay(r.bn, r.pt)}</td><td class="mono">${r.bn.falseEps}</td></tr>`).join("")}</table>`;
    g("kh-table").querySelectorAll("tr[data-i]").forEach((tr) => (tr.onclick = () => { g("kh-pt").value = tr.dataset.i; run(); }));
    const r = rows[+g("kh-pt").value];
    g("kh-chart").innerHTML = `<div class="label">${r.pt.id} · ${esc(r.pt.structure)} · ${r.pt.ev ? esc(r.pt.ev.text) : "no known event"}</div>${chart(r, L)}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const g = (id) => document.getElementById(id);
    g("kh-pt").innerHTML = D.pts.map((p, i) => `<option value="${i}">${p.id} · ${esc(p.structure)}</option>`).join(""); g("kh-pt").value = "4";
    // Sliders recompute on release (the backtest reruns every rule on 12 x 2,880 hours); labels follow while dragging.
    ["kh-L", "kh-S", "kh-R"].forEach((id) => { g(id).oninput = () => (g(id + "v").textContent = (+g(id).value).toFixed(1)); g(id).onchange = run; });
    g("kh-pt").oninput = run; run();
  });
})();
