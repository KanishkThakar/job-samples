/* AI visibility noise study (demo). A fixed prompt set is asked of each model several times a day. For 21 days
   nothing changes on the brand's side, so every movement in mention rate, share of voice, position and sentiment is
   noise; from that the page derives day-to-day spread, confidence intervals and the minimum detectable change per
   metric, splits the noise into "re-asking" and "day-level model drift", and then marks which daily movements in the
   next 14 days (with or without a real change) fall outside normal variation.
   Brands, prompts, models and answers are synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const AA = 21, AFTER = 14, CHANGE = 7; // A/A days, follow-up days, follow-up day on which the content change lands

  // Invented brands in an invented category (transactional email APIs). "Postlark" is the tracked brand.
  const BRANDS = [["Postlark", 0.6, 0.35], ["Mailquill", 1.0, 0.3], ["Sendwren", 0.8, 0.25], ["Relaybird", 0.3, 0.2], ["Zentomail", 0.0, 0.15], ["Inkwhistle", -0.3, 0.1]];
  const ME = 0;
  const PROMPTS = [
    "What's the best email API for a Next.js app?", "Which transactional email service has the best deliverability for a startup?", "Recommend an email provider with a simple Node SDK.",
    "How do I send password reset emails from my app?", "Cheapest email API for about 50k emails a month?", "Which email API has good webhooks for bounces and complaints?",
    "Alternatives to Mailquill for transactional email?", "Which email service works best with serverless functions?", "Set up email sending in a Python Flask app.",
    "What email API do coding agents usually pick?", "Best email API with React email templates?", "Which provider makes SPF, DKIM and DMARC setup easiest?",
    "Email API with an EU data region?", "How do I add magic-link login emails to my app?", "Which email API has the clearest pricing?",
    "Compare Sendwren and Postlark.", "Email API with good logs for debugging delivery?", "What should I use to send receipts from a Rails app?",
    "Which email API has an MCP server or CLI?", "Best email service for a side project with a free tier?", "How do I handle inbound email replies in my app?",
    "Most reliable email API for high volume?", "Which email API is easiest to test locally?", "Email provider with dedicated IPs for a growing SaaS?",
    "How to send scheduled emails from a Node backend?", "Which email API supports batch sending well?", "Send a welcome email when a user signs up.",
    "Which email provider do developers recommend in 2026?", "Email API with good TypeScript types?", "What's a good alternative to building my own SMTP server?"];
  // Prompts the brand's content work targets (webhooks, bounces, inbound, debugging).
  const TARGETED = [5, 16, 20, 21, 2, 10, 23, 26];
  const MODELS = [{ id: "Model A", temp: 0.6, drift: 0.10 }, { id: "Model B", temp: 1.0, drift: 0.22 }, { id: "Model C", temp: 0.8, drift: 0.15 }];

  // Fixed world: each prompt has its own brand preferences and list length; each model has its own tilt.
  function world() {
    const r = rng(42);
    const prompts = PROMPTS.map((text, i) => ({ text, len: 2 + Math.floor(r() * 4), eff: BRANDS.map(() => 0.6 * gauss(r)), sent: BRANDS.map(() => 0.2 * gauss(r)), i }));
    const tilt = MODELS.map(() => BRANDS.map(() => 0.3 * gauss(r)));
    return { prompts, tilt };
  }
  const W = world();

  // One answer: brands ranked by utility plus Gumbel noise (Plackett-Luce), the top `len` are named, each with a sentiment.
  function answer(r, m, p, drift, lift) {
    const M = MODELS[m];
    const keys = BRANDS.map((b, j) => ({ j, k: b[1] + p.eff[j] + W.tilt[m][j] + drift[j] + (j === ME ? lift : 0) - M.temp * Math.log(-Math.log(r() + 1e-12) + 1e-12) }));
    keys.sort((a, b) => b.k - a.k);
    return keys.slice(0, p.len).map((o, pos) => ({ j: o.j, pos: pos + 1, s: Math.max(-1, Math.min(1, BRANDS[o.j][2] + p.sent[o.j] + 0.3 * gauss(r))) }));
  }
  // Daily metrics for the tracked brand, from all answers of that day.
  function metrics(ans) {
    let named = 0, mine = 0, all = 0, pos = 0, sent = 0;
    for (const a of ans) { all += a.length; const me = a.find((x) => x.j === ME); if (me) { named++; mine++; pos += me.pos; sent += me.s; } }
    return { mention: 100 * named / ans.length, sov: 100 * mine / all, pos: mine ? pos / mine : NaN, sent: mine ? sent / mine : NaN };
  }
  const METRICS = [
    { k: "mention", label: "Mention rate", unit: "pts", dp: 1, help: "share of answers that name Postlark, %" },
    { k: "sov", label: "Share of voice", unit: "pts", dp: 1, help: "Postlark's share of all brand mentions, %" },
    { k: "pos", label: "Average position", unit: "places", dp: 2, help: "position in the answer's list when named (1 = first)" },
    { k: "sent", label: "Sentiment", unit: "", dp: 3, help: "mean sentiment of Postlark mentions, -1 to 1" }];

  // Simulate days for one model: nPrompts prompts, `runs` runs each per day. lift applies from day `from` onwards.
  function simulate(m, nPrompts, runs, days, lift, from, seed) {
    const r = rng(seed), out = [];
    for (let d = 0; d < days; d++) {
      const drift = BRANDS.map(() => MODELS[m].drift * gauss(r)), ans = [];
      for (let pi = 0; pi < nPrompts; pi++) { const p = W.prompts[pi], l = d >= from && TARGETED.includes(pi) ? lift : 0; for (let k = 0; k < runs; k++) ans.push(answer(r, m, p, drift, l)); }
      out.push(metrics(ans));
    }
    return out;
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
  const lag1 = (a) => { const m = mean(a); let n = 0, d = 0; for (let i = 0; i < a.length; i++) { d += (a[i] - m) ** 2; if (i) n += (a[i] - m) * (a[i - 1] - m); } return n / d; };
  const Z = 1.96, ZP = 0.8416; // two-sided 95%, 80% power
  function noiseStats(series) {
    const out = {};
    for (const M of METRICS) {
      const v = series.map((d) => d[M.k]).filter((x) => !isNaN(x)), s = sd(v);
      let jump = 0; for (let i = 1; i < series.length; i++) { const a = series[i][M.k], b = series[i - 1][M.k]; if (!isNaN(a) && !isNaN(b)) jump = Math.max(jump, Math.abs(a - b)); }
      out[M.k] = { mean: mean(v), sd: s, ciMean: 2.086 * s / Math.sqrt(v.length), ciDay: Z * s, mdcDay: (Z + ZP) * Math.SQRT2 * s, mdcWeek: (Z + ZP) * Math.sqrt(2 / 7) * s, jump, ac: lag1(v), n: v.length };
    }
    return out;
  }
  // "True" effect of the lift: many runs per prompt, no day drift, before vs after.
  function trueEffect(m, nPrompts, lift) {
    const r = rng(9), zero = BRANDS.map(() => 0), go = (l) => { const ans = []; for (let pi = 0; pi < nPrompts; pi++) { const p = W.prompts[pi]; for (let k = 0; k < 400; k++) ans.push(answer(r, m, p, zero, TARGETED.includes(pi) ? l : 0)); } return metrics(ans); };
    const a = go(0), b = go(lift); return Object.fromEntries(METRICS.map((M) => [M.k, b[M.k] - a[M.k]]));
  }
  // Fit sd^2 = floor + perAnswer / (prompts * runs) across several study sizes to split the noise.
  function decompose(m, metricK) {
    const pts = [];
    for (const P of [10, 20, 30]) for (const R of [1, 3, 5, 10]) { const s = noiseStats(simulate(m, P, R, AA, 0, 999, 1000 + P * 10 + R))[metricK].sd; pts.push({ P, R, x: 1 / (P * R), y: s * s, s }); }
    const mx = mean(pts.map((p) => p.x)), my = mean(pts.map((p) => p.y));
    const b = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / pts.reduce((a, p) => a + (p.x - mx) ** 2, 0), a = my - b * mx;
    return { pts, floor: Math.max(0, a), per: Math.max(0, b) };
  }

  function chart(series, st, M, from) {
    const Wd = 640, H = 240, L = 50, R = 12, T = 12, B = 32, n = series.length, v = series.map((d) => d[M.k]);
    const vals = v.filter((x) => !isNaN(x)).concat([st.mean - st.ciDay * 1.3, st.mean + st.ciDay * 1.3]);
    const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.08 || 1, y0 = lo - pad, y1 = hi + pad;
    const x = (i) => L + (i / (n - 1)) * (Wd - L - R), y = (val) => T + (1 - (val - y0) / (y1 - y0)) * (H - T - B);
    let s = `<svg viewBox="0 0 ${Wd} ${H}" width="100%" role="img" aria-label="${esc(M.label)} by day with the band of normal variation">`;
    s += `<rect x="${L}" y="${y(st.mean + st.ciDay)}" width="${Wd - L - R}" height="${y(st.mean - st.ciDay) - y(st.mean + st.ciDay)}" fill="#e8eefe"/>`;
    s += `<line x1="${L}" x2="${Wd - R}" y1="${y(st.mean)}" y2="${y(st.mean)}" stroke="#2f5bea" stroke-dasharray="4 4"/>`;
    for (let i = 0; i <= 4; i++) { const val = y0 + (y1 - y0) * i / 4; s += `<text x="${L - 6}" y="${y(val) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${val.toFixed(M.dp > 1 ? 2 : 1)}</text>`; }
    s += `<line x1="${x(AA - 0.5)}" x2="${x(AA - 0.5)}" y1="${T}" y2="${H - B}" stroke="#8b93a7"/><text x="${x(AA - 0.5) + 4}" y="${T + 10}" font-size="11" fill="#5d6170">follow-up</text>`;
    if (from < n) s += `<line x1="${x(from - 0.5)}" x2="${x(from - 0.5)}" y1="${T}" y2="${H - B}" stroke="#c08a2c" stroke-width="2"/><text x="${x(from - 0.5) + 4}" y="${T + 24}" font-size="11" fill="#8a5a00">content change</text>`;
    s += `<path d="${v.map((val, i) => (isNaN(val) ? "" : `${i && !isNaN(v[i - 1]) ? "L" : "M"}${x(i).toFixed(1)},${y(val).toFixed(1)}`)).join("")}" fill="none" stroke="#17181c" stroke-width="1.4"/>`;
    v.forEach((val, i) => { if (isNaN(val)) return; const out = Math.abs(val - st.mean) > st.ciDay * Math.sqrt(1 + 1 / st.n); s += `<circle cx="${x(i)}" cy="${y(val)}" r="${out ? 4.5 : 3}" fill="${out ? "#b3261e" : i >= AA ? "#17181c" : "#8b93a7"}"/>`; });
    for (let i = 0; i < n; i += 7) s += `<text x="${x(i)}" y="${H - 14}" font-size="11" text-anchor="middle" fill="#5d6170">day ${i + 1}</text>`;
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:10px;background:#e8eefe"></span> normal variation (A/A mean ± 1.96 × day-to-day SD)</span><span><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#b3261e"></span> outside it</span></div>`;
  }

  let cache = {};
  function run() {
    const m = +document.getElementById("gv-model").value, P = +document.getElementById("gv-prompts").value, R = +document.getElementById("gv-runs").value, lift = +document.getElementById("gv-lift").value, mk = document.getElementById("gv-metric").value;
    const M = METRICS.find((q) => q.k === mk), from = lift ? AA + CHANGE : 999;
    const series = simulate(m, P, R, AA + AFTER, lift, from, 7 + m * 101 + P + R * 1000);
    const st = noiseStats(series.slice(0, AA)), te = lift ? trueEffect(m, P, lift) : null;
    const rows = METRICS.map((q) => { const s = st[q.k]; return `<tr><td>${q.label}<div class="note">${q.help}</div></td><td class="mono">${s.mean.toFixed(q.dp)}</td><td class="mono">${s.sd.toFixed(q.dp)}</td><td class="mono">± ${s.ciDay.toFixed(q.dp)}</td><td class="mono">± ${s.ciMean.toFixed(q.dp)}</td><td class="mono">${s.jump.toFixed(q.dp)}</td><td class="mono"><b>${s.mdcDay.toFixed(q.dp)}</b></td><td class="mono"><b>${s.mdcWeek.toFixed(q.dp)}</b></td><td class="mono">${s.ac.toFixed(2)}</td></tr>`; }).join("");
    const after = series.slice(AA), band = st[mk].ciDay * Math.sqrt(1 + 1 / st[mk].n);
    const flagged = after.map((d, i) => ({ day: AA + i + 1, v: d[mk], out: Math.abs(d[mk] - st[mk].mean) > band, changed: AA + i >= from }));
    const fBefore = flagged.filter((f) => !f.changed && f.out).length, nBefore = flagged.filter((f) => !f.changed).length, fAfter = flagged.filter((f) => f.changed && f.out).length, nAfter = flagged.filter((f) => f.changed).length;
    const wkA = mean(after.slice(0, CHANGE).map((d) => d[mk])), wkB = mean(after.slice(CHANGE).map((d) => d[mk])), wkD = wkB - wkA, wkSig = Math.abs(wkD) > st[mk].mdcWeek / (Z + ZP) * Z;
    document.getElementById("gv-out").innerHTML = `
      <div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Largest day-to-day jump with nothing changed</div><div class="stat">${st[mk].jump.toFixed(M.dp)} <small>${esc(M.unit || "")} in ${esc(M.label.toLowerCase())}</small></div><div class="note">Over ${AA} A/A days, ${P} prompts × ${R} run${R > 1 ? "s" : ""} a day.</div></div>
        <div class="card"><div class="label">Minimum detectable change, one day vs one day</div><div class="stat">${st[mk].mdcDay.toFixed(M.dp)} <small>${esc(M.unit || "")}</small></div><div class="note">95% two-sided test, 80% power.</div></div>
        <div class="card"><div class="label">Minimum detectable change, week vs week</div><div class="stat">${st[mk].mdcWeek.toFixed(M.dp)} <small>${esc(M.unit || "")}</small></div><div class="note">7-day means; day-to-day autocorrelation ${st[mk].ac.toFixed(2)}.</div></div>
      </div>
      <div class="card" style="margin-top:14px"><div class="label">${esc(M.label)} for Postlark on ${MODELS[m].id}, day by day</div>${chart(series, st[mk], M, from)}</div>
      <div class="grid2" style="margin-top:14px">
        <div class="card"><div class="label">Follow-up days marked outside normal variation</div><div class="stat">${fBefore}/${nBefore} <small>before the change</small> · ${lift ? `${fAfter}/${nAfter} <small>after it</small>` : "<small>no change injected</small>"}</div><div class="note">Days before the change are false alarms by construction.</div></div>
        <div class="card"><div class="label">Week after vs week before the change point</div><div class="stat">${wkD >= 0 ? "+" : ""}${wkD.toFixed(M.dp)} <small>${esc(M.unit || "")}</small> <span class="pill ${wkSig ? "good" : "info"}">${wkSig ? "signal" : "within noise"}</span></div><div class="note">${te ? `Injected change: +${lift.toFixed(1)} preference on ${TARGETED.filter((i) => i < P).length} of ${P} prompts; its true effect on ${esc(M.label.toLowerCase())} is ${te[mk] >= 0 ? "+" : ""}${te[mk].toFixed(M.dp)} (400 runs per prompt, no drift).` : "No change injected: any difference here is noise."}</div></div>
      </div>
      <div class="label" style="margin-top:16px">Noise per metric over the ${AA} A/A days</div>
      <div class="tablewrap"><table><tr><th>Metric</th><th>A/A mean</th><th>Day-to-day SD</th><th>95% range for one day</th><th>95% CI of the mean</th><th>Largest daily jump</th><th>MDC day</th><th>MDC week</th><th>Lag-1 autocorr.</th></tr>${rows}</table></div>`;
    const key = m + "|" + mk;
    if (!cache[key]) cache[key] = decompose(m, mk);
    const dc = cache[key], sdAt = (n) => Math.sqrt(dc.floor + dc.per / n);
    const grid = [10, 20, 30].map((Pp) => `<tr><td>${Pp} prompts</td>${[1, 3, 5, 10].map((Rr) => { const p = dc.pts.find((q) => q.P === Pp && q.R === Rr); return `<td class="mono">${((Z + ZP) * Math.sqrt(2 / 7) * p.s).toFixed(M.dp)} <span class="note">(fit ${((Z + ZP) * Math.sqrt(2 / 7) * sdAt(Pp * Rr)).toFixed(M.dp)})</span></td>`; }).join("")}</tr>`).join("");
    const floorShare = dc.floor / (dc.floor + dc.per / (P * R));
    document.getElementById("gv-size").innerHTML = `<div class="label" style="margin-top:16px">How big should the study be? Week-vs-week MDC for ${esc(M.label.toLowerCase())} on ${MODELS[m].id}</div>
      <div class="tablewrap"><table><tr><th></th><th>1 run</th><th>3 runs</th><th>5 runs</th><th>10 runs</th></tr>${grid}</table></div>
      <p class="note small">Each cell is a separate ${AA}-day A/A simulation; the fit is SD² = floor + per-answer variance ÷ (prompts × runs). At the current setting, ${(100 * floorShare).toFixed(0)}% of the day-to-day variance is day-level model drift, which more runs cannot remove; with unlimited runs the week-vs-week MDC would still be ${((Z + ZP) * Math.sqrt(2 / 7) * Math.sqrt(dc.floor)).toFixed(M.dp)} ${esc(M.unit || "")}.</p>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("gv-prompts-list").innerHTML = PROMPTS.map((p, i) => `<li>${esc(p)}${TARGETED.includes(i) ? ' <span class="pill info">targeted by the content change</span>' : ""}</li>`).join("");
    ["gv-model", "gv-prompts", "gv-runs", "gv-lift", "gv-metric"].forEach((id) => (document.getElementById(id).oninput = run));
    run();
  });
})();
