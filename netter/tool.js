/* Forecast backtest benchmark (demo). Twelve synthetic weekly series (healthcare visits, retail units, industrial
   spare-part orders) over three years, with recurring holiday weeks and one-off disruptions. Chronological split,
   rolling-origin forecasts for 1 to 8 weeks ahead, naive and seasonal baselines, two candidate models, and error by
   horizon, by segment and on holiday and disruption weeks. All data is generated in the browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const WEEKS = 156, TRAIN = 104, H = 8, P = 52;
  const SEGS = ["Healthcare", "Retail", "Industrial"];

  // ---- synthetic series; tags[w] is "holiday", "disruption" or "" for every week ----
  function makeSeries() {
    const r = rng(4242), out = [];
    SEGS.forEach((seg, si) => {
      for (let k = 0; k < 4; k++) {
        const base = [900, 2400, 320][si] * (0.7 + 0.6 * r()), trend = (r() - 0.25) * 0.004, amp = [0.12, 0.08, 0.05][si] * (0.6 + 0.8 * r()), ph = r() * 6.28;
        const y = [], tags = [], noise = [0.05, 0.06, 0.09][si]; let e = 0;
        // one-off disruption in the test year, and for half the series one in the training years too
        const events = [{ start: TRAIN + 8 + Math.floor(r() * 36), kind: seg }];
        if (k % 2 === 0) events.push({ start: 20 + Math.floor(r() * 70), kind: seg });
        for (let w = 0; w < WEEKS; w++) {
          const woy = w % P; let m = 1 + amp * Math.sin((2 * Math.PI * woy) / P + ph); let tag = "";
          if (seg === "Retail" && woy >= 46 && woy <= 50) { m *= 1.25 + 0.1 * (woy - 46); tag = "holiday"; }
          if (seg === "Retail" && woy === 51) { m *= 0.8; tag = "holiday"; }
          if (seg === "Healthcare" && (woy === 51 || woy === 0)) { m *= 0.72; tag = "holiday"; }
          if (seg === "Industrial" && woy === 51) { m *= 0.35; tag = "holiday"; }
          for (const ev of events) {
            const d = w - ev.start;
            if (ev.kind === "Healthcare" && d >= 0 && d < 4) { m *= 1 + 0.4 * Math.sin((Math.PI * (d + 0.5)) / 4); tag = "disruption"; }   // respiratory surge
            if (ev.kind === "Retail" && d >= 0 && d < 2) { m *= 0.5; tag = "disruption"; }                                              // supplier stockout
            if (ev.kind === "Industrial" && d >= 0 && d < 3) { m *= 0.3; tag = "disruption"; }                                         // supplier outage
            if (ev.kind === "Industrial" && d >= 3 && d < 5) { m *= 1.45; tag = "disruption"; }                                        // backlog catch-up
          }
          if (!tag && events.some((ev) => w - ev.start >= (ev.kind === "Industrial" ? 5 : ev.kind === "Healthcare" ? 4 : 2) && w - ev.start < (ev.kind === "Industrial" ? 9 : ev.kind === "Healthcare" ? 8 : 6))) tag = "after";
          e = 0.4 * e + gauss(r) * noise;
          y.push(Math.max(0, Math.round(base * (1 + trend * w) * m * (1 + e))));
          tags.push(tag);
        }
        out.push({ id: `${seg.slice(0, 2).toUpperCase()}-${k + 1}`, seg, y, tags });
      }
    });
    return out;
  }

  // ---- forecasters: history -> forecasts for 1..H weeks ahead ----
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const BASE = {
    "Naive": (y) => Array(H).fill(y[y.length - 1]),
    "Seasonal naive": (y) => Array.from({ length: H }, (_, h) => y[y.length - P + h]),
    "8-week mean": (y) => Array(H).fill(mean(y.slice(-8))),
  };
  const modelA = (alpha) => (y) => { let l = y[0]; for (let t = 1; t < y.length; t++) l = alpha * y[t] + (1 - alpha) * l; return Array(H).fill(l); };
  const modelB = (y) => { const n = y.length, ratio = mean(y.slice(n - 13)) / Math.max(1, mean(y.slice(n - P - 13, n - P))); return Array.from({ length: H }, (_, h) => ratio * y[n - P + h]); };

  // ---- rolling-origin backtest on the third year only ----
  function backtest(series, methods) {
    const acc = {}; // acc[method][key] = [sumAbsErr, sumActual]
    const add = (m, k, e, a) => { const o = (acc[m] = acc[m] || {}); (o[k] = o[k] || [0, 0]); o[k][0] += e; o[k][1] += a; };
    for (const s of series) for (let o = TRAIN; o + 1 <= WEEKS; o++) {
      const hist = s.y.slice(0, o);
      for (const [name, f] of Object.entries(methods)) {
        const fc = f(hist);
        for (let h = 0; h < H && o + h < WEEKS; h++) {
          const w = o + h, a = s.y[w], e = Math.abs(fc[h] - a), tag = s.tags[w] || "normal";
          add(name, "all", e, a); add(name, "h" + h, e, a); add(name, "seg:" + s.seg, e, a); add(name, "tag:" + tag, e, a); add(name, "segtag:" + s.seg + ":" + tag, e, a);
        }
      }
    }
    const wape = (m, k) => (acc[m][k] ? (100 * acc[m][k][0]) / acc[m][k][1] : null);
    return { wape, names: Object.keys(methods) };
  }

  const COLORS = ["#8b93a7", "#c08a2c", "#5a9b78", "#a15fb0", "#2f5bea"];
  function hChart(R, seg) {
    const W = 640, Ht = 240, L = 44, B = 30, T = 12, Rr = 12, key = (h) => (seg === "all" ? "h" + h : null);
    const vals = R.names.map((n) => Array.from({ length: H }, (_, h) => R.wape(n, key(h))));
    const hi = Math.max(...vals.flat()) * 1.1, x = (h) => L + (h / (H - 1)) * (W - L - Rr), y = (v) => T + (1 - v / hi) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="WAPE by forecast horizon">`;
    for (let i = 0; i <= 4; i++) { const v = (hi * i) / 4; s += `<line x1="${L}" x2="${W - Rr}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v.toFixed(0)}%</text>`; }
    for (let h = 0; h < H; h++) s += `<text x="${x(h)}" y="${Ht - 12}" font-size="11" text-anchor="middle" fill="#5d6170">${h + 1}</text>`;
    s += `<text x="${(L + W) / 2}" y="${Ht}" font-size="11" text-anchor="middle" fill="#5d6170">weeks ahead</text>`;
    vals.forEach((v, i) => { s += `<path d="${v.map((u, h) => `${h ? "L" : "M"}${x(h).toFixed(1)},${y(u).toFixed(1)}`).join("")}" fill="none" stroke="${COLORS[i]}" stroke-width="${i >= 3 ? 2.6 : 1.6}"/>`; });
    return s + `</svg><div class="row small" style="gap:14px">${R.names.map((n, i) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COLORS[i]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}</div>`;
  }
  function seriesChart(s, methods) {
    const W = 640, Ht = 200, L = 44, B = 22, T = 10, Rr = 10, from = TRAIN - 26;
    const fc = {}; for (const n of ["Seasonal naive", ...Object.keys(methods).slice(3)]) fc[n] = []; // one-week-ahead forecasts across the test year
    for (let o = TRAIN; o < WEEKS; o++) for (const n of Object.keys(fc)) fc[n].push([o, methods[n](s.y.slice(0, o))[0]]);
    const all = s.y.slice(from).concat(...Object.values(fc).map((a) => a.map((p) => p[1])));
    const hi = Math.max(...all) * 1.05, x = (w) => L + ((w - from) / (WEEKS - 1 - from)) * (W - L - Rr), y = (v) => T + (1 - v / hi) * (Ht - T - B);
    let g = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Actuals and one-week-ahead forecasts">`;
    s.tags.forEach((t, w) => { if (w >= from && t) g += `<rect x="${x(w - 0.5)}" y="${T}" width="${x(w + 0.5) - x(w - 0.5)}" height="${Ht - T - B}" fill="${t === "holiday" ? "#e8eefe" : "#fbe7e5"}"/>`; });
    g += `<line x1="${x(TRAIN)}" x2="${x(TRAIN)}" y1="${T}" y2="${Ht - B}" stroke="#17181c" stroke-dasharray="3 3"/><text x="${x(TRAIN) + 4}" y="${T + 10}" font-size="10" fill="#5d6170">test year starts</text>`;
    g += `<path d="${s.y.slice(from).map((v, i) => `${i ? "L" : "M"}${x(from + i).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="#17181c" stroke-width="1.6"/>`;
    Object.entries(fc).forEach(([n, pts]) => { const c = COLORS[Object.keys(methods).indexOf(n)]; g += `<path d="${pts.map(([w, v], i) => `${i ? "L" : "M"}${x(w).toFixed(1)},${y(v).toFixed(1)}`).join("")}" fill="none" stroke="${c}" stroke-width="1.4" stroke-dasharray="${n === "Seasonal naive" ? "4 3" : ""}"/>`; });
    g += `<text x="${L - 6}" y="${y(hi / 1.05) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${Math.round(hi / 1.05)}</text><text x="${L - 6}" y="${y(0)}" font-size="11" text-anchor="end" fill="#5d6170">0</text>`;
    return g + `</svg><div class="note">Black: actual weekly values. Dashed: seasonal naive. Coloured: the two candidate models, one week ahead. Blue bands are holiday weeks, red bands are disruption weeks.</div>`;
  }

  let SER = null;
  function run() {
    const alpha = +document.getElementById("nt-alpha").value; document.getElementById("nt-av").textContent = alpha.toFixed(2);
    const methods = { ...BASE, "Model A (smoothing)": modelA(alpha), "Model B (seasonal ratio)": modelB };
    const R = backtest(SER, methods), names = R.names, cand = names.slice(3);
    const f = (v) => (v === null ? "n/a" : v.toFixed(1) + "%");
    const bestCell = (keys) => keys.map((k) => names.reduce((b, n) => (R.wape(n, k) < R.wape(b, k) ? n : b), names[0]));
    const table = (rows) => { const best = bestCell(rows.map((r) => r[1])); return `<div class="tablewrap"><table><tr><th></th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr>${rows.map(([lab, k], i) => `<tr><td>${lab}</td>${names.map((n) => `<td class="mono"${n === best[i] ? ' style="background:var(--good-soft)"' : ""}>${f(R.wape(n, k))}</td>`).join("")}</tr>`).join("")}</table></div>`; };
    const overall = names.reduce((b, n) => (R.wape(n, "all") < R.wape(b, "all") ? n : b), names[0]);
    const norm = names.reduce((b, n) => (R.wape(n, "tag:normal") < R.wape(b, "tag:normal") ? n : b), names[0]);
    const disr = names.reduce((b, n) => (R.wape(n, "tag:disruption") < R.wape(b, "tag:disruption") ? n : b), names[0]);
    const hol = names.reduce((b, n) => (R.wape(n, "tag:holiday") < R.wape(b, "tag:holiday") ? n : b), names[0]);
    const nW = (t) => SER.reduce((s, x) => s + x.tags.slice(TRAIN).filter((g) => g === t).length, 0);
    document.getElementById("nt-out").innerHTML = `
      <div class="grid3">
        <div class="card"><div class="label">Lowest on normal weeks</div><div class="stat" style="font-size:22px">${esc(norm)}</div><div class="note">WAPE ${f(R.wape(norm, "tag:normal"))}. On all test weeks the lowest is ${esc(overall)} at ${f(R.wape(overall, "all"))}.</div></div>
        <div class="card"><div class="label">Lowest on holiday weeks</div><div class="stat" style="font-size:22px">${esc(hol)}</div><div class="note">WAPE ${f(R.wape(hol, "tag:holiday"))} over ${nW("holiday")} series-weeks</div></div>
        <div class="card"><div class="label">Lowest on disruption weeks</div><div class="stat" style="font-size:22px">${esc(disr)}</div><div class="note">WAPE ${f(R.wape(disr, "tag:disruption"))} over ${nW("disruption")} series-weeks</div></div>
      </div>
      <div class="card" style="margin-top:14px"><div class="label">WAPE by horizon, all 12 series, test year</div>${hChart(R, "all")}</div>
      <div class="label" style="margin-top:16px">By segment</div>${table(SEGS.map((s) => [s, "seg:" + s]))}
      <div class="label" style="margin-top:16px">By kind of week (target week)</div>${table([["Normal weeks", "tag:normal"], ["Holiday weeks", "tag:holiday"], ["Disruption weeks", "tag:disruption"], ["4 weeks after a disruption", "tag:after"], ["All test weeks", "all"]])}
      <div class="label" style="margin-top:16px">Disruption weeks by segment</div>${table(SEGS.map((s) => [s, "segtag:" + s + ":disruption"]))}
      <p class="note">Green cell: lowest error in that row. WAPE is total absolute error divided by total actual volume, so large series weigh more. Candidates: ${cand.map(esc).join(", ")}.</p>`;
    const pick = SER.find((s) => s.id === document.getElementById("nt-series").value) || SER[0];
    document.getElementById("nt-chart").innerHTML = seriesChart(pick, methods);
  }
  window.addEventListener("DOMContentLoaded", () => {
    SER = makeSeries();
    const sel = document.getElementById("nt-series"); sel.innerHTML = SER.map((s) => `<option value="${s.id}">${s.id} (${s.seg})</option>`).join(""); sel.value = SER[4].id;
    ["nt-alpha", "nt-series"].forEach((id) => (document.getElementById(id).oninput = run)); sel.onchange = run;
    run();
  });
})();
