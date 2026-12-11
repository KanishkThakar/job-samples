/* Tactile + video upload QA (demo). Generates synthetic recording sessions: a 16-taxel tactile stream at 200 Hz
   on its own clock and a 30 fps video whose camera clock has a planted offset and drift, with known taps and
   grips, dropped frames and saturated taxels. The checks detect contact onsets in both streams, align them by
   cross-correlating the event trains, fit offset and drift by least squares on the matched events, count dropped
   frames from timestamp gaps, and flag stuck or clipping taxels. All data is generated in the browser. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const FS = 200, FPS = 30, TAX = 16, ADC_MAX = 4095, BASE = 200, GAIN = 150, DUR = 300, HALF_FRAME = 1000 / FPS / 2;

  // ---- synthetic session ----
  function generate(p) {
    const r = rng(p.seed);
    const ev = []; let t = 2;
    while (t < DUR - 6) { const grip = r() < 0.3; ev.push({ t0: t, dur: grip ? 1.5 + 2 * r() : 0.12 + 0.13 * r(), peak: (grip ? 8 + 12 * r() : 2 + 4 * r()) * (grip ? p.gripGain : 1), rise: grip ? 0.03 : 0.008, center: Math.floor(TAX * r()), kind: grip ? "grip" : "tap" }); t += ev[ev.length - 1].dur + 3 + 6 * r(); }
    const n = DUR * FS, tac = Array.from({ length: TAX }, () => new Uint16Array(n));
    const w = ev.map((e) => Array.from({ length: TAX }, (_, i) => { const dx = (i % 4) - (e.center % 4), dy = Math.floor(i / 4) - Math.floor(e.center / 4); return Math.exp(-(dx * dx + dy * dy) / 1.5); }));
    let k = 0;
    for (let s = 0; s < n; s++) {
      const ts = s / FS; while (k < ev.length - 1 && ts > ev[k].t0 + ev[k].dur + ev[k].rise) k++;
      const e = ev[k]; let F = 0;
      if (ts >= e.t0 && ts <= e.t0 + e.dur + e.rise) F = e.peak * Math.min(1, (ts - e.t0) / e.rise) * (ts > e.t0 + e.dur ? Math.max(0, 1 - (ts - e.t0 - e.dur) / e.rise) : 1);
      for (let i = 0; i < TAX; i++) tac[i][s] = i === p.stuck ? ADC_MAX : Math.max(0, Math.min(ADC_MAX, Math.round(BASE + GAIN * F * w[k][i] + 6 * gauss(r))));
    }
    // camera clock: tau = offset + (1 + drift) * t_true ; frame k is taken when tau = k / FPS
    const off = p.offsetMs / 1000, dr = p.driftPpm * 1e-6, frames = [];
    for (let f = 0; ; f++) { const tau = f / FPS + 0.001 * gauss(r), tt = (f / FPS - off) / (1 + dr); if (tt > DUR) break; if (tt < 0) continue;
      let h = 40; for (const e of ev) { if (e.t0 - tt > 1) break; const v = e.kind === "tap" ? 150 : 90; h = Math.min(h, tt < e.t0 ? v * (e.t0 - tt) : tt <= e.t0 + e.dur ? 0 : v * (tt - e.t0 - e.dur)); }
      frames.push({ tau, h: Math.max(0, h + 0.2 * gauss(r)) }); }
    let dropped = 0; const drop = new Set();
    for (let b = 0; b < p.drops; b++) { const at = 30 + Math.floor((frames.length - 60) * r()), len = 1 + Math.floor(4 * r()); for (let j = 0; j < len; j++) if (!drop.has(at + j)) { drop.add(at + j); dropped++; } }
    return { ev, tac, frames: frames.filter((_, i) => !drop.has(i)), dropped, n };
  }

  // ---- QA checks (use only the recorded streams) ----
  function analyse(d) {
    const { tac, frames, n } = d;
    const satFrac = tac.map((ch) => { let c = 0; for (let s = 0; s < n; s++) if (ch[s] >= ADC_MAX) c++; return c / n; });
    const stuck = satFrac.map((f, i) => (f > 0.5 ? i : -1)).filter((i) => i >= 0), clip = satFrac.map((f, i) => (f > 0.0005 && f <= 0.5 ? i : -1)).filter((i) => i >= 0);
    // tactile onsets: baseline-removed sum over healthy taxels, threshold crossing with linear interpolation
    const thr = 150, tOn = []; let below = 1e9, prev = 0;
    for (let s = 0; s < n; s++) { let sum = 0; for (let i = 0; i < TAX; i++) if (!stuck.includes(i)) sum += tac[i][s] - BASE;
      if (sum >= thr && prev < thr && below >= 0.05 * FS) tOn.push((s - 1 + (thr - prev) / (sum - prev)) / FS);
      below = sum < thr ? below + 1 : 0; prev = sum; }
    // video onsets: the first frame at or below 1 mm after an approach; fit a line to the approach frames
    // just before it (height against camera time) and extrapolate to the moment the height reaches zero
    const vOn = [];
    for (let f = 1; f < frames.length; f++) {
      if (!(frames[f - 1].h > 1 && frames[f].h <= 1)) continue;
      const ap = []; for (let j = f - 1; j >= 0 && ap.length < 5 && frames[j].h > 1 && frames[j].h < 39; j--) ap.push(frames[j]);
      if (ap.length < 2 || ap[ap.length - 1].h < 3) continue; // a real approach starts well above the surface
      const mx = ap.reduce((s, a) => s + a.tau, 0) / ap.length, my = ap.reduce((s, a) => s + a.h, 0) / ap.length;
      const slope = ap.reduce((s, a) => s + (a.tau - mx) * (a.h - my), 0) / ap.reduce((s, a) => s + (a.tau - mx) ** 2, 0);
      if (slope < -30) vOn.push(mx - my / slope); // mm per second
    }
    // dropped frames from timestamp gaps
    const gaps = frames.slice(1).map((f, i) => f.tau - frames[i].tau), med = gaps.slice().sort((a, b) => a - b)[gaps.length >> 1];
    let dropped = 0, longest = 0; gaps.forEach((g) => { if (g > 1.5 * med) { dropped += Math.round(g / med) - 1; longest = Math.max(longest, g); } });
    // coarse lag: cross-correlate the two onset trains over ±2 s
    const near = (arr, x) => { let lo = 0, hi = arr.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m; else hi = m; } return Math.abs(arr[lo] - x) < Math.abs(arr[hi] - x) ? arr[lo] : arr[hi]; };
    let best = { L: 0, c: -1 }; const xc = [];
    for (let L = -2; L <= 2.0001; L += 0.002) { let c = 0; for (const a of tOn) if (Math.abs(near(vOn, a + L) - (a + L)) < 0.06) c++; xc.push([L, c]); if (c > best.c || (c === best.c && Math.abs(L) < Math.abs(best.L))) best = { L, c }; }
    // match with the current model, fit delta = offset + drift * t, refit twice with a tighter window
    let off = best.L, dr = 0, pairs = [];
    for (const win of [0.06, 0.025, 0.015]) {
      pairs = tOn.map((a) => { const v = near(vOn, a + off + dr * a); return { a, d: v - a }; }).filter((q) => Math.abs(q.d - (off + dr * q.a)) < win);
      const m = pairs.length, mx = pairs.reduce((s, q) => s + q.a, 0) / m, my = pairs.reduce((s, q) => s + q.d, 0) / m;
      const sxy = pairs.reduce((s, q) => s + (q.a - mx) * (q.d - my), 0), sxx = pairs.reduce((s, q) => s + (q.a - mx) ** 2, 0);
      dr = sxx > 0 ? sxy / sxx : 0; off = my - dr * mx;
    }
    const rms = Math.sqrt(pairs.reduce((s, q) => s + (q.d - off - dr * q.a) ** 2, 0) / pairs.length);
    const worst = Math.max(Math.abs(off), Math.abs(off + dr * DUR)) * 1000;
    return { satFrac, stuck, clip, tOn, vOn, dropped, longest, med, frames: frames.length, off, dr, pairs, rms, worst, xc };
  }
  const verdict = (q) => ({
    sync: q.worst <= HALF_FRAME ? "pass" : q.worst <= 2 * HALF_FRAME ? "warn" : "fail",
    drops: q.dropped === 0 ? "pass" : q.dropped / (q.frames + q.dropped) < 0.005 ? "warn" : "fail",
    sat: q.stuck.length ? "fail" : q.clip.length ? "warn" : "pass",
    events: Math.abs(q.tOn.length - q.vOn.length) === 0 && q.pairs.length === q.tOn.length ? "pass" : "warn",
  });
  const pill = (v) => `<span class="pill ${v === "pass" ? "good" : v === "warn" ? "warn" : "bad"}">${v}</span>`;

  const SESSIONS = [
    { id: "S1", name: "Clean session", seed: 101, driftPpm: 12, offsetMs: 3, drops: 0, stuck: -1, gripGain: 1 },
    { id: "S2", name: "Drifting camera clock", seed: 202, driftPpm: 240, offsetMs: 35, drops: 0, stuck: -1, gripGain: 1 },
    { id: "S3", name: "Dropped frames, stuck taxel", seed: 303, driftPpm: 20, offsetMs: -8, drops: 6, stuck: 9, gripGain: 1 },
    { id: "S4", name: "Late camera start, hard grips", seed: 404, driftPpm: -60, offsetMs: 140, drops: 0, stuck: -1, gripGain: 1.7 },
  ];
  function chart(q) {
    const W = 620, H = 220, L = 50, B = 28, T = 10, R = 10, ds = q.pairs.map((p) => p.d * 1000);
    const lo = Math.min(-HALF_FRAME * 2, ...ds) - 5, hi = Math.max(HALF_FRAME * 2, ...ds) + 5;
    const x = (t) => L + (t / DUR) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Video minus tactile onset time for each matched event">`;
    s += `<rect x="${L}" y="${y(HALF_FRAME)}" width="${W - L - R}" height="${y(-HALF_FRAME) - y(HALF_FRAME)}" fill="#e3f4ea"/>`;
    for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; s += `<text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(0)}</text>`; }
    [0, 100, 200, 300].forEach((t) => (s += `<text x="${x(t)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${t}s</text>`));
    s += `<line x1="${x(0)}" y1="${y(q.off * 1000)}" x2="${x(DUR)}" y2="${y((q.off + q.dr * DUR) * 1000)}" stroke="#2f5bea" stroke-width="2"/>`;
    q.pairs.forEach((p) => (s += `<circle cx="${x(p.a).toFixed(1)}" cy="${y(p.d * 1000).toFixed(1)}" r="3" fill="#17181c"/>`));
    return s + `<text x="4" y="${T + (H - T - B) / 2}" font-size="11" fill="#5d6170">ms</text></svg><div class="note">Each dot is one matched tap or grip: video onset minus tactile onset. Blue: the fitted offset and drift. Green band: within half a frame (±${HALF_FRAME.toFixed(1)} ms).</div>`;
  }
  function report(p, q, d) {
    const v = verdict(q), taps = d.ev.filter((e) => e.kind === "tap").length;
    return `<div><div class="card"><div class="label">Upload report: ${esc(p.id)} ${esc(p.name)}</div>
      <table><tr><th>Check</th><th>Result</th><th>Found</th><th>Planted</th></tr>
      <tr><td>Clock sync</td><td>${pill(v.sync)}</td><td class="small">offset ${(q.off * 1000).toFixed(1)} ms, drift ${(q.dr * 1e6).toFixed(0)} ppm; worst misalignment ${q.worst.toFixed(1)} ms</td><td class="small">${p.offsetMs} ms, ${p.driftPpm} ppm</td></tr>
      <tr><td>Dropped frames</td><td>${pill(v.drops)}</td><td class="small">${q.dropped} of ${q.frames + q.dropped}${q.longest ? `, longest gap ${(q.longest * 1000).toFixed(0)} ms` : ""}</td><td class="small">${d.dropped}</td></tr>
      <tr><td>Saturated taxels</td><td>${pill(v.sat)}</td><td class="small">${q.stuck.length ? `stuck at ${ADC_MAX}: taxel ${q.stuck.join(", ")}` : ""}${q.clip.length ? `${q.stuck.length ? "; " : ""}clipping in grips: taxel ${q.clip.map((i) => `${i} (${(100 * q.satFrac[i]).toFixed(2)}%)`).join(", ")}` : q.stuck.length ? "" : "none"}</td><td class="small">${p.stuck >= 0 ? `taxel ${p.stuck} stuck` : "none stuck"}${p.gripGain > 1 ? `, grips ×${p.gripGain}` : ""}</td></tr>
      <tr><td>Contact events</td><td>${pill(v.events)}</td><td class="small">tactile ${q.tOn.length}, video ${q.vOn.length}, matched ${q.pairs.length}</td><td class="small">${d.ev.length} (${taps} taps, ${d.ev.length - taps} grips)</td></tr></table>
      <div class="note" style="margin-top:8px">Fit residual ${(q.rms * 1000).toFixed(1)} ms RMS. Correction to apply to video timestamps: t = (τ ${q.off >= 0 ? "−" : "+"} ${Math.abs(q.off * 1000).toFixed(1)} ms) / (1 ${q.dr >= 0 ? "+" : "−"} ${Math.abs(q.dr * 1e6).toFixed(0)}e-6).</div></div>
      <div class="card" style="margin-top:14px"><div class="label">Video minus tactile onset, by time in session</div>${chart(q)}</div></div>`;
  }
  const cache = {};
  const runSession = (p) => { const key = JSON.stringify(p); if (!cache[key]) { const d = generate(p); cache[key] = { d, q: analyse(d) }; } return cache[key]; };

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("ss-sum").innerHTML = `<div class="tablewrap"><table><tr><th>Session</th><th>Drift planted / found</th><th>Offset planted / found</th><th>Dropped planted / found</th><th>Sync</th><th>Frames</th><th>Taxels</th></tr>${SESSIONS.map((p) => { const { d, q } = runSession(p), v = verdict(q);
      return `<tr><td><b>${p.id}</b> ${esc(p.name)}</td><td class="mono">${p.driftPpm} / ${(q.dr * 1e6).toFixed(0)} ppm</td><td class="mono">${p.offsetMs} / ${(q.off * 1000).toFixed(1)} ms</td><td class="mono">${d.dropped} / ${q.dropped}</td><td>${pill(v.sync)}</td><td>${pill(v.drops)}</td><td>${pill(v.sat)}</td></tr>`; }).join("")}</table></div>`;
    $("ss-pick").innerHTML = SESSIONS.map((p) => `<option value="${p.id}">${p.id}: ${esc(p.name)}</option>`).join("") + '<option value="custom">Custom: plant your own problems</option>';
    $("ss-pick").value = "S2";
    const read = () => ({ id: "Custom", name: "session", seed: 777, driftPpm: +$("ss-drift").value, offsetMs: +$("ss-off").value, drops: +$("ss-drops").value, stuck: $("ss-stuck").checked ? 5 : -1, gripGain: +$("ss-grip").value });
    const show = () => {
      const id = $("ss-pick").value, p = id === "custom" ? read() : SESSIONS.find((s) => s.id === id);
      $("ss-custom").style.display = id === "custom" ? "" : "none";
      ["drift", "off", "drops", "grip"].forEach((k) => ($("ss-" + k + "-v").textContent = $("ss-" + k).value));
      const { d, q } = runSession(p); $("ss-out").innerHTML = report(p, q, d);
    };
    $("ss-pick").onchange = show; ["ss-drift", "ss-off", "ss-drops", "ss-grip", "ss-stuck"].forEach((k) => ($(k).oninput = $(k).onchange = () => { if ($("ss-pick").value === "custom") show(); }));
    show();
  });
})();
