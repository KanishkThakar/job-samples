/* Creative ranking test set (demo). Four synthetic ad accounts, each with creatives at different spend levels and
   launch days, simulated click by click with a conversion lag and a 7-day click attribution window. The correct call
   for each creative (top, under, keep, or too early to call) comes from the conversions that will be attributed once
   the window closes, not from what is reported today. Two ranking releases run on the same data; a checker counts
   calls made on too little data, wrong calls, and ranking pairs that flip once conversions arrive. All accounts,
   creatives and numbers are generated. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const DAYS = 14, WINDOW = 7, MIN_SPEND_X = 10;          // 14 days of data; 7-day click window; a call needs spend of 10x target CPA
  const poisson = (r, lam) => { if (lam > 30) return Math.max(0, Math.round(lam + Math.sqrt(lam) * Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()))); let L = Math.exp(-lam), k = 0, p = 1; do { k++; p *= r(); } while (p > L); return k - 1; };
  // Accounts: target CPA, mean conversion lag in days. Creatives: launch day, daily spend, CPC, CTR, CVR (per click).
  const CR = (id, name, launch, spend, cpc, ctr, cvr) => ({ id, name, launch, spend, cpc, ctr, cvr });
  const ACCOUNTS = [
    { id: "A", label: "Account A · impulse buy, short lag", target: 20, lag: 0.4, creatives: [
      CR("A1", "UGC unboxing", 0, 120, 0.8, 0.018, 0.05), CR("A2", "Price-drop static", 0, 90, 0.6, 0.031, 0.022),
      CR("A3", "Founder story video", 3, 60, 1.1, 0.009, 0.075), CR("A4", "Carousel, 4 shades", 0, 80, 0.7, 0.014, 0.024),
      CR("A5", "New hook test", 12, 40, 0.8, 0.02, 0.04) ] },
    { id: "B", label: "Account B · considered purchase, long lag", target: 60, lag: 3.0, creatives: [
      CR("B1", "Comparison table", 0, 200, 1.5, 0.012, 0.03), CR("B2", "Testimonial reel", 10, 180, 1.4, 0.011, 0.035),
      CR("B3", "Feature demo", 0, 150, 1.2, 0.016, 0.011), CR("B4", "Meme style", 0, 120, 0.9, 0.034, 0.009),
      CR("B5", "Long-form explainer", 11, 150, 1.6, 0.009, 0.04) ] },
    { id: "C", label: "Account C · app installs, same-day", target: 6, lag: 0.15, creatives: [
      CR("C1", "Gameplay clip", 0, 150, 0.3, 0.025, 0.07), CR("C2", "Playable ad", 0, 110, 0.35, 0.02, 0.05),
      CR("C3", "Bold-text hook", 0, 90, 0.25, 0.041, 0.028), CR("C4", "Store screenshot", 13, 60, 0.3, 0.015, 0.06) ] },
    { id: "D", label: "Account D · subscription, medium lag", target: 35, lag: 1.5, creatives: [
      CR("D1", "Free-trial offer", 0, 140, 1.0, 0.017, 0.04), CR("D2", "Annual-plan discount", 6, 110, 1.1, 0.013, 0.025),
      CR("D3", "Behind the scenes", 0, 100, 0.9, 0.022, 0.02), CR("D4", "Holiday promo", 10, 70, 1.0, 0.019, 0.042),
      CR("D5", "Quiz funnel", 0, 25, 0.9, 0.016, 0.04) ] },
  ];
  // Simulation: every click day, clicks ~ Poisson(spend/CPC); each conversion gets a geometric lag with the account mean.
  ACCOUNTS.forEach((a, ai) => a.creatives.forEach((c, ci) => {
    const r = rng(7100 + ai * 97 + ci * 13), q = 1 / (1 + a.lag);
    let clicks = 0, spend = 0, reported = 0, matured = 0, impressions = 0;
    for (let d = c.launch; d < DAYS; d++) {
      const k = poisson(r, c.spend / c.cpc); clicks += k; spend += k * c.cpc; impressions += Math.round(k / c.ctr);
      const conv = poisson(r, k * c.cvr);
      for (let j = 0; j < conv; j++) { let lag = 0; while (r() > q) lag++; if (lag > WINDOW) continue; matured++; if (d + lag <= DAYS - 1) reported++; }
    }
    Object.assign(c, { clicks, spend: Math.round(spend), reported, matured, impressions, ctrObs: clicks / Math.max(1, impressions), cpaRep: reported ? spend / reported : Infinity, cpaMat: matured ? spend / matured : Infinity });
  }));
  const ALL = ACCOUNTS.flatMap((a) => a.creatives.map((c) => ({ a, c })));
  const callFrom = (cpa, target) => (cpa <= 0.8 * target ? "top" : cpa >= 1.25 * target ? "under" : "keep");
  ALL.forEach(({ a, c }) => (c.gold = c.spend < MIN_SPEND_X * a.target ? "too early" : callFrom(c.cpaMat, a.target)));
  // ----- Two synthetic ranking releases. Each returns {creativeId: {call, rank}} with rank 1 = best in its account. -----
  const rankBy = (a, key, asc) => { const xs = a.creatives.slice().sort((x, y) => (asc ? key(x) - key(y) : key(y) - key(x))); return Object.fromEntries(xs.map((x, i) => [x.id, i + 1])); };
  const RELEASES = {
    "Ranker v1: clicks (synthetic)": (() => { const o = {}; ACCOUNTS.forEach((a) => { const m = a.creatives.reduce((s, c) => s + c.ctrObs, 0) / a.creatives.length, rk = rankBy(a, (c) => c.ctrObs, false);
      a.creatives.forEach((c) => (o[c.id] = { call: c.ctrObs >= 1.2 * m ? "top" : c.ctrObs <= 0.8 * m ? "under" : "keep", rank: rk[c.id] })); }); return o; })(),
    "Ranker v2: reported CPA (synthetic)": (() => { const o = {}; ACCOUNTS.forEach((a) => { const rk = rankBy(a, (c) => c.cpaRep, true);
      a.creatives.forEach((c) => (o[c.id] = { call: c.spend < 2 * a.target ? "too early" : callFrom(c.cpaRep, a.target), rank: rk[c.id] })); }); return o; })(),
  };
  // ----- Checker -----
  const CALLED = ["top", "under"];
  function judge(c, got) {
    const g = c.gold, x = String((got || {}).call || "").toLowerCase();
    if (x === g) return "right";
    if (g === "too early") return CALLED.includes(x) ? "too little data" : "right";   // "keep" on a young creative is not a call
    if (CALLED.includes(x) && CALLED.includes(g)) return "opposite call";
    if (CALLED.includes(x)) return "false call";
    return "missed call";
  }
  function flips(out) {   // pairs (enough data on both) whose order in the release's ranking differs from matured CPA
    let n = 0, bad = 0; const list = [];
    ACCOUNTS.forEach((a) => { const xs = a.creatives.filter((c) => c.gold !== "too early" && out[c.id] && isFinite(+out[c.id].rank));
      for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) { const p = xs[i], q = xs[j]; if (p.cpaMat === q.cpaMat) continue; n++;
        if ((p.cpaMat < q.cpaMat) !== (+out[p.id].rank < +out[q.id].rank)) { bad++; list.push(`${p.id}/${q.id}`); } } });
    return { n, bad, list };
  }
  function score(out) { const rows = ALL.map(({ a, c }) => ({ a, c, got: out[c.id] || {}, k: judge(c, out[c.id]) })); const n = (k) => rows.filter((r) => r.k === k).length;
    return { rows, right: n("right"), early: n("too little data"), opp: n("opposite call"), fals: n("false call"), miss: n("missed call"), fl: flips(out) }; }
  const API = { ACCOUNTS, ALL, RELEASES, score };

  const money = (v) => (isFinite(v) ? "$" + v.toFixed(0) : "none yet");
  function chart(a, out) {
    const W = 420, H = 170, xs = a.creatives, maxS = Math.max(...xs.map((c) => c.spend)) * 1.1, top = a.target * 3;
    const x = (s) => 34 + (s / maxS) * (W - 44), y = (v) => 10 + (1 - Math.min(v, top) / top) * (H - 40);
    let g = `<rect x="${x(0)}" y="10" width="${x(MIN_SPEND_X * a.target) - x(0)}" height="${H - 40}" fill="#f1efe9"/><text x="${x(0) + 3}" y="22" font-size="9" fill="#5d6170">too early</text>`;
    g += `<line x1="${x(0)}" x2="${W - 10}" y1="${y(a.target)}" y2="${y(a.target)}" stroke="#2f5bea" stroke-dasharray="4 3"/><text x="${W - 12}" y="${y(a.target) - 3}" font-size="9" text-anchor="end" fill="#2f5bea">target CPA $${a.target}</text>`;
    g += `<text x="4" y="${y(top) + 4}" font-size="9" fill="#5d6170">$${top}+</text><text x="4" y="${y(0)}" font-size="9" fill="#5d6170">$0</text><text x="${W - 10}" y="${H - 4}" font-size="9" text-anchor="end" fill="#5d6170">spend so far →</text>`;
    xs.forEach((c) => { const cx = x(c.spend), y1 = y(c.cpaRep), y2 = y(c.cpaMat), k = judge(c, out[c.id]);
      g += `<line x1="${cx}" x2="${cx}" y1="${y1}" y2="${y2}" stroke="#8b93a7" stroke-dasharray="2 2"/><circle cx="${cx}" cy="${y1}" r="4" fill="#fff" stroke="#8b93a7" stroke-width="1.5"/><circle cx="${cx}" cy="${y2}" r="4.5" fill="${k === "right" ? "#1f7a4d" : "#b3261e"}"><title>${esc(c.id)} ${esc(c.name)}: reported ${money(c.cpaRep)}, after the window ${money(c.cpaMat)}</title></circle><text x="${cx + 6}" y="${y2 + 3}" font-size="10" fill="#17181c">${esc(c.id)}</text>`; });
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Reported and matured CPA by spend for account ${esc(a.id)}">${g}</svg>`;
  }
  let cur = Object.keys(RELEASES)[0], own = null;
  function render() {
    const out = cur === "__own" ? own || {} : RELEASES[cur], s = score(out);
    document.getElementById("hb-tabs").innerHTML = Object.keys(RELEASES).concat(["__own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n.split(":")[0])}</button>`).join("");
    document.querySelectorAll("#hb-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur === "__own" && !own) own = JSON.parse(JSON.stringify(RELEASES[Object.keys(RELEASES)[0]])); document.getElementById("hb-ta").value = JSON.stringify(cur === "__own" ? own : RELEASES[cur], null, 1); render(); }));
    const col = (v) => (v ? "var(--bad)" : "var(--good)");
    document.getElementById("hb-stats").innerHTML = `<p class="small" style="margin:0 0 10px">${esc(cur === "__own" ? "Your calls" : cur)}</p><div class="grid3">
      <div class="card"><div class="label">Calls right</div><div class="stat">${s.right}/${ALL.length}</div><div class="note">${s.opp} opposite · ${s.fals} false · ${s.miss} missed</div></div>
      <div class="card"><div class="label">Called on too little data</div><div class="stat" style="color:${col(s.early)}">${s.early}</div><div class="note">Top or under calls on creatives that have spent less than ${MIN_SPEND_X}× the target CPA.</div></div>
      <div class="card"><div class="label">Ranking pairs that flip</div><div class="stat" style="color:${col(s.fl.bad)}">${s.fl.bad}/${s.fl.n}</div><div class="note">Pairs ordered differently once every conversion in the ${WINDOW}-day window has arrived${s.fl.bad ? ": " + s.fl.list.slice(0, 8).join(", ") + (s.fl.list.length > 8 ? " …" : "") : ""}.</div></div></div>`;
    const P = { right: "good", "too little data": "bad", "opposite call": "bad", "false call": "warn", "missed call": "warn" };
    document.getElementById("hb-accts").innerHTML = ACCOUNTS.map((a) => `<div class="card" style="margin-top:14px"><div class="label">${esc(a.label)} · target CPA $${a.target} · mean lag ${a.lag} days</div><div class="grid2"><div>${chart(a, out)}<div class="note small">Hollow: CPA reported today. Filled: CPA once the window closes (green if the call is right).</div></div>
      <div class="tablewrap" style="border:0"><table><tr><th>Creative</th><th>Spend</th><th>CPA today → final</th><th>Correct</th><th>Release</th></tr>${a.creatives.map((c) => { const k = judge(c, out[c.id]); return `<tr><td><b class="mono">${c.id}</b> <span class="small">${esc(c.name)}</span><div class="note small">from day ${c.launch + 1} · CTR ${(100 * c.ctrObs).toFixed(1)}%</div></td><td class="mono">$${c.spend}</td><td class="mono small">${money(c.cpaRep)} → ${money(c.cpaMat)}<div class="note">${c.reported} → ${c.matured} conv.</div></td><td class="small">${esc(c.gold)}</td><td class="small">${esc((out[c.id] || {}).call || "none")} <span class="note">#${esc((out[c.id] || {}).rank || "?")}</span>${k !== "right" ? `<div><span class="pill ${P[k]}">${k}</span></div>` : ""}</td></tr>`; }).join("")}</table></div></div></div>`).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("hb-ta").value = JSON.stringify(RELEASES[cur], null, 1);
    document.getElementById("hb-go").onclick = () => { try { own = JSON.parse(document.getElementById("hb-ta").value); cur = "__own"; document.getElementById("hb-msg").textContent = ""; render(); } catch (e) { document.getElementById("hb-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    document.getElementById("hb-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ days: DAYS, attribution_window_days: WINDOW, min_spend_multiple_of_target_cpa: MIN_SPEND_X, accounts: ACCOUNTS.map((x) => ({ id: x.id, label: x.label, target_cpa: x.target, mean_lag_days: x.lag, creatives: x.creatives.map((c) => ({ id: c.id, name: c.name, launch_day: c.launch, spend: c.spend, clicks: c.clicks, impressions: c.impressions, conversions_reported_today: c.reported, conversions_after_window: c.matured, correct_call: c.gold })) })) }, null, 1)], { type: "application/json" })); a.download = "heybooster-creative-ranking-test-set.json"; a.click(); };
    render();
  });
})();
