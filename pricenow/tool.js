/* Weather-driven demand forecast backtest (demo). Three invented mountain resorts, three winter seasons of synthetic
   day-ticket sales split into early bookings and same-day sales, driven by synthetic weather, snow depth, wind closures
   and staggered holiday weeks for three made-up source regions. Forecasts for the third season are made in time order
   at 14, 7, 3 and 1 day ahead by two baselines (same weekday, last season) and two stand-in model versions, and scored
   by booking horizon and weather regime, with a toy price rule to show when an error would move the price.
   All resorts, regions, weather and sales are synthetic. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sum = (a) => a.reduce((s, x) => s + x, 0);

  // ---------- Calendar ----------
  const SEASONS = [2023, 2024, 2025], NDAY = 116, TEST = 2; // each season runs from 13 December for 116 days
  const dayDate = (s, i) => new Date(Date.UTC(SEASONS[s], 11, 13 + i));
  const DOW_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmt = (s, i) => { const d = dayDate(s, i); return `${DOW_NAMES[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  // Made-up holiday calendar: everyone off over Christmas; sports holiday weeks staggered by source region.
  const REGIONS = ["Region Nord", "Region Mitte", "Region Süd"];
  function holidays(s) {
    const H = REGIONS.map(() => new Array(NDAY).fill(0));
    for (let i = 0; i < NDAY; i++) { const d = dayDate(s, i); const m = d.getUTCMonth(), dd = d.getUTCDate(); if ((m === 11 && dd >= 20) || (m === 0 && dd <= 4)) H.forEach((h) => (h[i] = 1)); }
    let firstSat = 0; while (!(dayDate(s, firstSat).getUTCMonth() === 1 && dayDate(s, firstSat).getUTCDay() === 6)) firstSat++;
    [[0, 16], [7, 16], [21, 9]].forEach(([off, len], r) => { for (let i = firstSat + off; i < firstSat + off + len && i < NDAY; i++) H[r][i] = 1; });
    return H;
  }
  const WX = ["sun", "mixed", "fog", "snowfall"], WX_LABEL = { sun: "sun", mixed: "mixed", fog: "fog or low cloud", snowfall: "snowfall" };

  // ---------- Resorts and the true demand process (synthetic) ----------
  const RESORTS = [
    { id: "zh", name: "Zirbelhorn", note: "high, large, wind-exposed", base: 4300, cap: 9000, share: [0.5, 0.3, 0.2], holEl: 0.55, snowMul: 1.3, melt: 0.8, wind: 0.055 },
    { id: "me", name: "Murmelegg", note: "low altitude, mid-size", base: 2300, cap: 5200, share: [0.2, 0.6, 0.2], holEl: 0.6, snowMul: 0.7, melt: 1.5, wind: 0.03 },
    { id: "lw", name: "Lärchwies", note: "small, family resort", base: 1050, cap: 2600, share: [0.3, 0.3, 0.4], holEl: 1.0, snowMul: 1.0, melt: 1.1, wind: 0.012 },
  ];
  const DOWF = [1.3, 0.62, 0.6, 0.66, 0.66, 0.82, 1.55]; // Sun..Sat
  const WXF = { sun: 1.25, mixed: 1.0, fog: 0.68, snowfall: 0.8 };
  const phase = (i) => (i < 10 ? 0.6 + 0.04 * i : i < 85 ? 1 : 1 - (i - 85) * 0.014);
  const snowF = (cm) => (cm < 30 ? 0.55 : cm < 60 ? 0.8 : 1);
  const CUM = { 14: 0.3, 7: 0.55, 3: 0.8, 1: 1 }; // share of eventual early bookings already on hand h days ahead
  const HORIZONS = [14, 7, 3, 1], ACC = { 14: 0.42, 7: 0.58, 3: 0.78, 1: 0.9 };
  const POOR_UNTIL = [40, 0, 24]; // snowfall is rare before this day index: season 1 had a poor winter, season 3 a poor start

  function generate() {
    const r = rng(20251213), D = [];
    for (let s = 0; s < SEASONS.length; s++) {
      const H = holidays(s), wx = [], st = 0;
      // regional weather: a Markov chain shared by all resorts
      const T = { sun: [0.62, 0.2, 0.1, 0.08], mixed: [0.3, 0.32, 0.18, 0.2], fog: [0.25, 0.25, 0.3, 0.2], snowfall: [0.38, 0.22, 0.12, 0.28] };
      let cur = "sun";
      for (let i = 0; i < NDAY; i++) {
        let p = T[cur].slice(); if (i < POOR_UNTIL[s]) { p[3] *= 0.25; p[0] += 0.1; }
        const tot = sum(p); let u = r() * tot, k = 0; while (u > p[k]) { u -= p[k]; k++; }
        cur = WX[Math.min(k, 3)]; wx.push(cur);
      }
      void st;
      // forecasts issued h days ahead: right with probability ACC[h], otherwise another category
      const fc = {}; for (const h of HORIZONS) fc[h] = wx.map((w) => (r() < ACC[h] ? w : WX.filter((x) => x !== w)[Math.floor(r() * 3)]));
      // planted: the forecast said sun until three days before and turned to fog the evening before
      const flips = [];
      if (s === TEST) for (const i of [33, 49, 62, 77, 98]) { wx[i] = "fog"; fc[14][i] = "sun"; fc[7][i] = "sun"; fc[3][i] = "sun"; fc[1][i] = "fog"; flips.push(i); }
      for (const R of RESORTS) {
        let depth = [18, 55, 34][s] * (R.snowMul > 1 ? 1.4 : R.snowMul < 1 ? 0.7 : 1);
        const rows = [];
        for (let i = 0; i < NDAY; i++) {
          const d = dayDate(s, i), dow = d.getUTCDay(), w = wx[i];
          const fresh = w === "snowfall" ? (6 + r() * 30) * R.snowMul : 0;
          depth = Math.max(0, depth + fresh - (R.melt * (i > 85 ? 1.4 : 0.35) * (w === "sun" ? 1.4 : 1)));
          const prev2 = rows.slice(-2).reduce((a, x) => a + x.fresh, 0);
          const powder = prev2 >= 20 && w === "sun";
          const holShare = sum(R.share.map((sh, k) => sh * H[k][i]));
          const holFactor = 1 + R.holEl * holShare;
          const eShare = clamp((0.3 + 0.18 * holShare + (dow === 0 || dow === 6 ? 0.1 : 0)) * Math.exp(0.2 * gauss(r)), 0.1, 0.8);
          const level = R.base * DOWF[dow] * holFactor * phase(i) * snowF(depth) * Math.exp(0.07 * gauss(r));
          const early = level * eShare * WXF[fc[3][i]];
          const sameDay = level * (1 - eShare) * WXF[w] * (powder ? 1.6 : 1);
          const windy = r() < R.wind || (s === TEST && R.id === "zh" && (i === 58 || i === 91));
          const sold = Math.round(windy ? 0.4 * (early + sameDay) : early + sameDay);
          rows.push({ s, i, dow, wx: w, fc: Object.fromEntries(HORIZONS.map((h) => [h, fc[h][i]])), fresh, depth, powder, holShare, nHolRegions: H.filter((h) => h[i]).length, early: Math.round(early), sameDay: Math.round(sameDay), closed: windy, sold, flip: flips.includes(i) });
        }
        D.push({ s, R, rows });
      }
    }
    return D;
  }
  const DATA = generate();
  const series = (s, rid) => DATA.find((x) => x.s === s && x.R.id === rid).rows;

  // ---------- Regimes (flagged hard cases) ----------
  function tags(x) {
    const t = [];
    if (x.powder) t.push("powder day");
    if (x.flip) t.push("forecast flipped to fog");
    if (x.nHolRegions > 0 && x.nHolRegions < 3) t.push("staggered holidays");
    if (x.closed) t.push("wind closure");
    if (x.depth < 30) t.push("poor snow");
    const e = x.early / (x.early + x.sameDay);
    if (e > 0.45) t.push("early buyers dominate"); else if (e < 0.3) t.push("same-day buyers dominate");
    if (!t.length || (t.length === 1 && /dominate/.test(t[0]))) t.push("ordinary day");
    return t;
  }
  const REGIMES = ["ordinary day", "powder day", "forecast flipped to fog", "staggered holidays", "wind closure", "poor snow", "early buyers dominate", "same-day buyers dominate"];

  // ---------- Models ----------
  const holBin = (x) => (x.holShare === 0 ? 0 : x.holShare < 0.5 ? 1 : 2);
  const phaseBin = (i) => Math.min(5, Math.floor(i / 20));
  const snowBin = (cm) => (cm < 30 ? 0 : cm < 60 ? 1 : 2);
  // Multiplicative model fitted by backfitting in log space. feats(x, info) returns {name: level}.
  function fitMult(rows, feats) {
    const X = rows.map((x) => feats(x, { wx: x.wx, depth: x.depth, powder: x.powder })), y = rows.map((x) => Math.log(Math.max(1, x.sold)));
    const keys = Object.keys(X[0]), eff = Object.fromEntries(keys.map((k) => [k, {}]));
    const mu = sum(y) / y.length;
    for (let it = 0; it < 8; it++) for (const k of keys) {
      const acc = {}; X.forEach((f, n) => { let pred = mu; for (const k2 of keys) if (k2 !== k) pred += eff[k2][f[k2]] || 0; (acc[f[k]] = acc[f[k]] || []).push(y[n] - pred); });
      for (const lv in acc) eff[k][lv] = sum(acc[lv]) / acc[lv].length;
    }
    return (f) => Math.exp(mu + keys.reduce((s, k) => s + (eff[k][f[k]] || 0), 0));
  }
  const FEAT1 = (x, info) => ({ dow: x.dow, hol: holBin(x), ph: phaseBin(x.i), wx: info.wx });
  const FEAT2 = (x, info) => ({ dow: x.dow, hol: holBin(x), ph: phaseBin(x.i), wx: info.wx, snow: snowBin(info.depth), pw: info.powder ? 1 : 0 });
  const MODELS = {}, EARLY_SHARE = {};
  for (const R of RESORTS) {
    const train = [0, 1].flatMap((s) => series(s, R.id));
    MODELS[R.id] = { v1: fitMult(train, FEAT1), v2: fitMult(train.filter((x) => !x.closed), FEAT2) };
    const es = {}; train.filter((x) => !x.closed).forEach((x) => { const k = (x.dow === 0 || x.dow === 6 ? "we" : "wd") + holBin(x); (es[k] = es[k] || []).push(x.early / Math.max(1, x.sold)); });
    EARLY_SHARE[R.id] = Object.fromEntries(Object.entries(es).map(([k, v]) => [k, sum(v) / v.length]));
  }
  const MODEL_LIST = [
    { id: "naive", name: "Naive: same weekday", note: "Sales on the same weekday in the latest week already known at forecast time." },
    { id: "last", name: "Last season average", note: "Average sales on the same weekday within 10 days of the same point last season. Ignores weather, snow and bookings." },
    { id: "v1", name: "Forecast v1", note: "Multiplicative model of weekday, holiday share, season phase and the weather forecast at that horizon, fitted on two seasons including wind-closure days." },
    { id: "v2", name: "Forecast v2", note: "v1 plus snow depth and a powder flag, wind-closure days left out of training, and from 3 days ahead a 50/50 blend with a pickup estimate (bookings on hand scaled up by the usual early-booking share and booking curve)." },
  ];
  // Forecast for day x of the test season at horizon h, using only what is known h days before.
  function forecast(mid, rid, x, h) {
    const S = series(TEST, rid), last = series(TEST - 1, rid), t = x.i - h; // information up to the end of day t
    if (mid === "naive") { for (let k = Math.floor(h / 7) + 1; k < 20; k++) { const j = x.i - 7 * k; if (j < 0) break; if (j <= t) return S[j].sold; } const j = last.findIndex((y) => y.dow === x.dow && y.i >= x.i - 3); return last[Math.max(0, j)].sold; }
    if (mid === "last") { const xs = last.filter((y) => y.dow === x.dow && Math.abs(y.i - x.i) <= 10).map((y) => y.sold); return sum(xs) / xs.length; }
    const known = t >= 1 ? S[t - 1] : null, knownDepth = known ? known.depth : x.depth; // snow depth from the last full day
    const knownPowder = h <= 1 && S.slice(Math.max(0, x.i - 2), x.i).reduce((a, y) => a + y.fresh, 0) >= 20 && x.fc[h] === "sun";
    if (mid === "v1") return MODELS[rid].v1(FEAT1(x, { wx: x.fc[h] }));
    let f = MODELS[rid].v2(FEAT2(x, { wx: x.fc[h], depth: knownDepth, powder: knownPowder }));
    if (h <= 3) { const onHand = x.early * CUM[h], es = EARLY_SHARE[rid][(x.dow === 0 || x.dow === 6 ? "we" : "wd") + holBin(x)] || 0.35; f = 0.5 * f + 0.5 * onHand / (es * CUM[h]); }
    return f;
  }
  // Toy price rule (placeholder, not a real pricing method): CHF 49 to 79 across expected load 30% to 90% of capacity.
  const price = (n, cap) => Math.round(49 + 30 * clamp((n / cap - 0.3) / 0.6, 0, 1));
  const FC = {}; // FC[mid][rid][h][i]
  for (const m of MODEL_LIST) { FC[m.id] = {}; for (const R of RESORTS) { FC[m.id][R.id] = {}; for (const h of HORIZONS) FC[m.id][R.id][h] = series(TEST, R.id).map((x) => forecast(m.id, R.id, x, h)); } }

  function scoreSet(mid, rids, h, opt) {
    let ae = 0, act = 0, bias = 0, pOff = 0, n = 0; const byTag = {};
    for (const rid of rids) {
      const cap = RESORTS.find((R) => R.id === rid).cap;
      series(TEST, rid).forEach((x) => {
        if (x.closed && !opt.closures) return;
        const f = FC[mid][rid][h][x.i], e = Math.abs(f - x.sold);
        ae += e; act += x.sold; bias += f - x.sold; n++; if (Math.abs(price(f, cap) - price(x.sold, cap)) > 5) pOff++;
        for (const t of tags(x)) { byTag[t] = byTag[t] || { ae: 0, act: 0, n: 0 }; byTag[t].ae += e; byTag[t].act += x.sold; byTag[t].n++; }
      });
    }
    return { wape: ae / act, bias: bias / act, pOff, n, byTag };
  }
  const API = { DATA, RESORTS, MODEL_LIST, HORIZONS, REGIMES, FC, series, tags, scoreSet, price, fmt, TEST, holidays };

  // ---------- Page ----------
  function mount() {
    const $ = (id) => document.getElementById(id);
    if (!$("prn-resort")) return;
    $("prn-resort").innerHTML = `<option value="all">All three resorts</option>` + RESORTS.map((R) => `<option value="${R.id}">${R.name} (${R.note})</option>`).join("");
    const opts = MODEL_LIST.map((m) => `<option value="${m.id}">${m.name}</option>`).join("");
    $("prn-a").innerHTML = opts; $("prn-b").innerHTML = opts; $("prn-a").value = "v1"; $("prn-b").value = "v2";
    let h = 3;
    const pc = (x) => (100 * x).toFixed(1) + "%";
    function render() {
      const rids = $("prn-resort").value === "all" ? RESORTS.map((R) => R.id) : [$("prn-resort").value];
      const A = $("prn-a").value, B = $("prn-b").value, opt = { closures: $("prn-closed").checked };
      const nameOf = (id) => MODEL_LIST.find((m) => m.id === id).name;
      $("prn-h").innerHTML = HORIZONS.map((x) => `<button class="${x === h ? "on" : ""}" data-h="${x}">${x === 1 ? "Evening before" : x + " days ahead"}</button>`).join("");
      $("prn-h").querySelectorAll("button").forEach((b) => (b.onclick = () => { h = +b.dataset.h; render(); }));
      $("prn-note").innerHTML = `<b>${esc(nameOf(B))}:</b> ${esc(MODEL_LIST.find((m) => m.id === B).note)}`;
      const sa = scoreSet(A, rids, h, opt), sb = scoreSet(B, rids, h, opt);
      const card = (lab, a, b, fmtv, sub) => { const better = Math.abs(b) < Math.abs(a); return `<div class="card"><div class="label">${lab}</div><div class="stat">${fmtv(b)} <small>vs ${fmtv(a)}</small></div><div class="note">${sub} <span class="pill ${a === b ? "info" : better ? "good" : "bad"}">${a === b ? "same" : better ? "better" : "worse"}</span></div></div>`; };
      $("prn-sum").innerHTML = `<div class="grid3">${card("Error (WAPE)", sa.wape, sb.wape, pc, `${esc(nameOf(B))} vs ${esc(nameOf(A))}, ${sb.n} resort-days.`)}${card("Bias", sa.bias, sb.bias, (x) => (x > 0 ? "+" : "") + pc(x), "Positive means forecasts too high.")}${card("Toy price off by more than CHF 5", sa.pOff, sb.pOff, (x) => String(x), "Days where the forecast would set a different price than actual demand.")}</div>`;
      // by horizon
      $("prn-hz").innerHTML = `<table><tr><th>WAPE</th>${HORIZONS.map((x) => `<th>${x === 1 ? "evening before" : x + " d"}</th>`).join("")}</tr>${MODEL_LIST.map((m) => `<tr${m.id === A || m.id === B ? ' style="font-weight:650"' : ""}><td>${esc(m.name)}</td>${HORIZONS.map((x) => `<td class="mono">${pc(scoreSet(m.id, rids, x, opt).wape)}</td>`).join("")}</tr>`).join("")}</table>`;
      // by regime
      $("prn-reg").innerHTML = `<table><tr><th>Regime</th><th>Days</th><th>${esc(nameOf(A))}</th><th>${esc(nameOf(B))}</th><th>Change</th></tr>${REGIMES.filter((t) => sa.byTag[t]).map((t) => { const a = sa.byTag[t].ae / sa.byTag[t].act, b = sb.byTag[t].ae / sb.byTag[t].act, d = b - a; return `<tr><td>${esc(t)}</td><td class="mono">${sa.byTag[t].n}</td><td class="mono">${pc(a)}</td><td class="mono">${pc(b)}</td><td class="mono" style="background:${Math.abs(d) < 0.01 ? "transparent" : d < 0 ? "var(--good-soft)" : "var(--bad-soft)"}">${d > 0 ? "+" : ""}${(100 * d).toFixed(1)} pts</td></tr>`; }).join("")}</table>${opt.closures ? "" : `<div class="note small" style="padding:6px 10px">Wind-closure days are left out of the scores: sales on those days do not show demand. Tick the box above to include them.</div>`}`;
      // chart: actual vs both forecasts, summed over the chosen resorts
      const S = series(TEST, rids[0]), W = 900, Ht = 230, pad = 34;
      const act = S.map((x, i) => sum(rids.map((rid) => series(TEST, rid)[i].sold))), fa = S.map((x, i) => sum(rids.map((rid) => FC[A][rid][h][i]))), fb = S.map((x, i) => sum(rids.map((rid) => FC[B][rid][h][i])));
      const mx = Math.max(...act, ...fa, ...fb) * 1.05, X = (i) => pad + (i / (S.length - 1)) * (W - pad - 8), Y = (v) => Ht - 22 - (v / mx) * (Ht - 40);
      const line = (arr, col, dash) => `<polyline fill="none" stroke="${col}" stroke-width="1.6" ${dash ? 'stroke-dasharray="4 3"' : ""} points="${arr.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ")}"/>`;
      const marks = S.map((x, i) => { const ts = rids.flatMap((rid) => tags(series(TEST, rid)[i])); const c = ts.includes("wind closure") ? "#b3261e" : ts.includes("forecast flipped to fog") ? "#8a5a00" : ts.includes("powder day") ? "#2f5bea" : null; return c ? `<rect x="${X(i) - 2}" y="${Ht - 16}" width="4" height="8" fill="${c}"><title>${fmt(TEST, i)}: ${esc([...new Set(ts)].join(", "))}</title></rect>` : ""; }).join("");
      const ticks = S.map((x, i) => (dayDate(TEST, i).getUTCDate() === 1 ? `<text x="${X(i)}" y="${Ht - 1}" font-size="10" fill="#5d6170">${MON[dayDate(TEST, i).getUTCMonth()]}</text><line x1="${X(i)}" x2="${X(i)}" y1="10" y2="${Ht - 22}" stroke="#ecebe5"/>` : "")).join("");
      const bars = act.map((v, i) => `<rect x="${X(i) - 2.5}" y="${Y(v)}" width="5" height="${Ht - 22 - Y(v)}" fill="#d9d6cc"><title>${fmt(TEST, i)}: ${Math.round(v)} tickets sold</title></rect>`).join("");
      $("prn-chart").innerHTML = `<svg viewBox="0 0 ${W} ${Ht}" style="width:100%;height:auto">${ticks}${bars}${line(fa, "#5d6170", true)}${line(fb, "#2f5bea")}<text x="${pad}" y="12" font-size="11" fill="#5d6170">max ${Math.round(mx)} tickets</text>${marks}</svg><div class="note small"><span style="display:inline-block;width:10px;height:10px;background:#d9d6cc"></span> tickets sold · <span style="display:inline-block;width:16px;border-top:2px dashed #5d6170;vertical-align:middle"></span> ${esc(nameOf(A))} · <span style="display:inline-block;width:16px;border-top:2px solid #2f5bea;vertical-align:middle"></span> ${esc(nameOf(B))} · marks: <span style="color:#2f5bea">■</span> powder day <span style="color:#8a5a00">■</span> forecast flipped to fog <span style="color:#b3261e">■</span> wind closure</div>`;
      // helped / hurt days
      const diffs = [];
      for (const rid of rids) series(TEST, rid).forEach((x) => { if (x.closed && !opt.closures) return; const ea = Math.abs(FC[A][rid][h][x.i] - x.sold), eb = Math.abs(FC[B][rid][h][x.i] - x.sold); diffs.push({ rid, x, ea, eb, d: eb - ea }); });
      const row = (o) => `<tr><td>${fmt(TEST, o.x.i)}</td><td>${esc(RESORTS.find((R) => R.id === o.rid).name)}</td><td class="mono">${o.x.sold}</td><td class="mono">${Math.round(FC[A][o.rid][h][o.x.i])}</td><td class="mono">${Math.round(FC[B][o.rid][h][o.x.i])}</td><td class="small">${esc(tags(o.x).join(", "))} · ${esc(WX_LABEL[o.x.wx])}, forecast ${esc(WX_LABEL[o.x.fc[h]])}</td></tr>`;
      const head = `<tr><th>Day</th><th>Resort</th><th>Sold</th><th>${esc(nameOf(A))}</th><th>${esc(nameOf(B))}</th><th>Why it is hard</th></tr>`;
      const helped = diffs.filter((o) => o.d < 0).sort((a, b) => a.d - b.d).slice(0, 6), hurt = diffs.filter((o) => o.d > 0).sort((a, b) => b.d - a.d).slice(0, 6);
      $("prn-days").innerHTML = `<div class="label">Where ${esc(nameOf(B))} helped most (${diffs.filter((o) => o.d < 0).length} resort-days better)</div><div class="tablewrap"><table>${head}${helped.map(row).join("") || '<tr><td colspan="6">None</td></tr>'}</table></div><div class="label" style="margin-top:14px">Where it hurt most (${diffs.filter((o) => o.d > 0).length} resort-days worse)</div><div class="tablewrap"><table>${head}${hurt.map(row).join("") || '<tr><td colspan="6">None</td></tr>'}</table></div>`;
    }
    ["prn-resort", "prn-a", "prn-b", "prn-closed"].forEach((id) => ($(id).onchange = render));
    render();
  }
  if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("DOMContentLoaded", mount);
  void API;
})();
