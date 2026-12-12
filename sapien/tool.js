/* Synthetic-population backtest (demo). 24 survey questions with known result shares, an earlier wave of the same
   survey, two model releases' predicted shares, and a scorer for error, winner calls and calibration against
   uniform and prior-wave baselines. Every question result and prediction here is synthetic, generated with a fixed
   seed. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const Q = (id, cat, text, opts, isNew) => ({ id, cat, text, opts, isNew: !!isNew });
  const QUESTIONS = [
    Q("Q01", "consumer", "Which delivery fee would you pick for weekday lunch orders?", ["Flat $2.99 fee", "Free over $25", "Monthly pass $9.99"]),
    Q("Q02", "consumer", "Where do you most often buy household batteries?", ["Supermarket", "Online marketplace", "Hardware store", "Pharmacy"]),
    Q("Q03", "consumer", "Would you switch to a hand-soap refill pouch if it cost 10% less?", ["Yes", "No", "Already do"]),
    Q("Q04", "consumer", "How do you usually pay at a coffee shop?", ["Card tap", "Phone wallet", "Cash", "App pre-order"]),
    Q("Q05", "consumer", "Which grocery delivery option would you choose?", ["Same-day 2-hour slot", "Next-day morning", "Pick up in store"]),
    Q("Q06", "consumer", "If a 1-litre oat milk went up by $1, what would you do?", ["Keep buying", "Switch brand", "Stop buying"]),
    Q("Q07", "media", "How do you mostly listen to podcasts?", ["Phone app", "Smart speaker", "In the car", "Computer"]),
    Q("Q08", "media", "Would you pay $3 a month to remove ads from a news site you read weekly?", ["Yes", "No"]),
    Q("Q09", "media", "What length do you prefer for a recipe video?", ["Under 1 min", "1-5 min", "5-15 min", "Over 15 min"]),
    Q("Q10", "media", "What do you do with a newsletter you subscribe to?", ["Read most of it", "Skim it", "Read the subject only"]),
    Q("Q11", "media", "Which product review format do you trust most?", ["Long video", "Written review", "Short clip", "Audio"]),
    Q("Q12", "workplace", "How many office days a week would you choose?", ["0", "1-2", "3-4", "5"]),
    Q("Q13", "workplace", "How do you ask a teammate a quick question?", ["Chat", "Email", "Call", "Walk over"]),
    Q("Q14", "workplace", "Would you take a 4-day week at 90% pay?", ["Yes", "No", "Unsure"]),
    Q("Q15", "workplace", "When is the best time for a team meeting?", ["Morning", "After lunch", "Late afternoon"]),
    Q("Q16", "workplace", "Which benefit matters most to you?", ["Health cover", "Learning budget", "Extra leave", "Home office budget"]),
    Q("Q17", "travel", "For a 3-hour trip, which would you take?", ["Train", "Car", "Coach", "Flight"]),
    Q("Q18", "travel", "Would you pay $15 to choose your seat on a 2-hour flight?", ["Yes", "No"]),
    Q("Q19", "travel", "Where do you book hotels?", ["Booking site", "Hotel website", "Travel agent", "Short-let app"]),
    Q("Q20", "travel", "Would you travel carry-on only for a 4-night trip?", ["Always", "Sometimes", "Never"]),
    Q("Q21", "travel", "How early do you get to the airport for a domestic flight?", ["Under 1 h", "1-2 h", "Over 2 h"]),
    Q("Q22", "consumer", "Would you let an assistant app reorder groceries automatically?", ["Yes", "Only with my approval", "No"], true),
    Q("Q23", "consumer", "Would you use a robot-stocked parcel locker in your building?", ["Yes", "Maybe", "No"], true),
    Q("Q24", "media", "Would you watch a live-shopping stream from a brand you follow?", ["Yes", "Maybe", "No"], true),
  ];
  const softmax = (z, k = 1) => { const m = Math.max(...z); const e = z.map((v) => Math.exp(k * (v - m))); const s = e.reduce((a, b) => a + b, 0); return e.map((v) => v / s); };
  const toPct = (p) => { const raw = p.map((v) => v * 100), fl = raw.map(Math.floor); let left = 100 - fl.reduce((a, b) => a + b, 0); raw.map((v, i) => [v - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { fl[i]++; left--; } }); return fl; };
  // Known results (synthetic); the earlier wave and both releases are generated from them with one seed.
  const ACTUAL = {"Q01":[34,41,25],"Q02":[38,35,17,10],"Q03":[52,33,15],"Q04":[44,31,15,10],"Q05":[41,37,22],"Q06":[48,37,15],"Q07":[71,9,14,6],"Q08":[27,73],"Q09":[24,51,19,6],"Q10":[18,47,35],"Q11":[29,41,22,8],"Q12":[21,46,25,8],"Q13":[68,9,14,9],"Q14":[57,26,17],"Q15":[52,31,17],"Q16":[45,13,30,12],"Q17":[39,44,9,8],"Q18":[31,69],"Q19":[58,27,4,11],"Q20":[36,41,23],"Q21":[14,61,25],"Q22":[12,39,49],"Q23":[33,41,26],"Q24":[17,34,49]};
  const r = rng(424242); const PRIOR = {}, V1 = {}, V2 = {};
  for (const q of QUESTIONS) {
    const z = ACTUAL[q.id].map((v) => Math.log(v / 100));
    if (!q.isNew) PRIOR[q.id] = toPct(softmax(z.map((v) => v + 0.3 * gauss(r))));
    V1[q.id] = toPct(softmax(z.map((v) => v + 0.3 * gauss(r)), 1.7));              // right direction, too extreme
    V2[q.id] = toPct(softmax(z.map((v, i) => v + 0.15 * gauss(r) + (q.isNew && i === 0 ? 1.1 : 0)), 1.05)); // close, but too keen on "Yes" for new behaviour
  }
  const RELEASES = { "Population model v1 (synthetic)": V1, "Population model v2 (synthetic)": V2 };
  const BASELINES = { Uniform: (q) => q.opts.map(() => 100 / q.opts.length), "Prior wave": (q) => PRIOR[q.id] || q.opts.map(() => 100 / q.opts.length) };

  function score(pred) {
    const rows = QUESTIONS.map((q) => {
      let p = pred(q); if (!Array.isArray(p) || p.length !== q.opts.length || p.some((v) => typeof v !== "number" || isNaN(v))) return { q, bad: true };
      const s = p.reduce((a, b) => a + b, 0); p = p.map((v) => (100 * v) / (s || 1));
      const a = ACTUAL[q.id], mae = p.reduce((t, v, i) => t + Math.abs(v - a[i]), 0) / p.length;
      const top = (x) => { const m = Math.max(...x); return x.filter((v) => v === m).length > 1 ? -1 : x.indexOf(m); }; // a tie is no call
      return { q, p, a, mae, maxErr: Math.max(...p.map((v, i) => Math.abs(v - a[i]))), win: top(p) === top(a) };
    });
    const ok = rows.filter((x) => !x.bad), pts = ok.flatMap((x) => x.p.map((v, i) => [v, x.a[i]]));
    const mx = pts.reduce((t, [v]) => t + v, 0) / pts.length, my = pts.reduce((t, [, y]) => t + y, 0) / pts.length;
    const slope = pts.reduce((t, [v, y]) => t + (v - mx) * (y - my), 0) / pts.reduce((t, [v]) => t + (v - mx) ** 2, 0);
    const bins = [[0, 15], [15, 30], [30, 45], [45, 60], [60, 101]].map(([lo, hi]) => { const b = pts.filter(([v]) => v >= lo && v < hi); return { lo, hi, n: b.length, p: b.length ? b.reduce((t, [v]) => t + v, 0) / b.length : null, a: b.length ? b.reduce((t, [, y]) => t + y, 0) / b.length : null }; });
    const mean = (xs) => xs.reduce((t, x) => t + x.mae, 0) / (xs.length || 1);
    const cats = {}; ok.forEach((x) => { const k = x.q.isNew ? "new topic" : x.q.cat; (cats[k] = cats[k] || []).push(x); });
    return { rows, ok, invalid: rows.length - ok.length, mae: mean(ok), wins: ok.filter((x) => x.win).length, slope, bins, cats: Object.fromEntries(Object.entries(cats).map(([k, xs]) => [k, mean(xs)])) };
  }

  function relDiagram(list) {
    const W = 300, L = 34, B = 30, T = 8, S = W - L - 8, y = (v) => T + S - (v / 80) * S, x = (v) => L + (v / 80) * S, COL = ["#8b93a7", "#c08a2c", "#2f5bea"];
    let o = `<svg viewBox="0 0 ${W} ${S + T + B}" width="100%" role="img" aria-label="Calibration: predicted share against actual share">`;
    for (let v = 0; v <= 80; v += 20) o += `<line x1="${L}" x2="${L + S}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 4}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text><text x="${x(v)}" y="${T + S + 14}" font-size="10" text-anchor="middle" fill="#5d6170">${v}</text>`;
    o += `<line x1="${x(0)}" y1="${y(0)}" x2="${x(80)}" y2="${y(80)}" stroke="#17181c" stroke-dasharray="4 3"/><text x="${L + S / 2}" y="${T + S + 28}" font-size="10" text-anchor="middle" fill="#5d6170">predicted share, % (binned)</text>`;
    list.forEach(([, s], k) => { const b = s.bins.filter((z) => z.n); o += `<path d="${b.map((z, i) => `${i ? "L" : "M"}${x(Math.min(80, z.p)).toFixed(1)},${y(Math.min(80, z.a)).toFixed(1)}`).join("")}" fill="none" stroke="${COL[k]}" stroke-width="2"/>` + b.map((z) => `<circle cx="${x(Math.min(80, z.p)).toFixed(1)}" cy="${y(Math.min(80, z.a)).toFixed(1)}" r="3.5" fill="${COL[k]}"><title>${z.n} options, mean predicted ${z.p.toFixed(1)}%, mean actual ${z.a.toFixed(1)}%</title></circle>`).join(""); });
    return o + `</svg><div class="row small" style="gap:12px">${list.map(([n], k) => `<span><span style="display:inline-block;width:12px;height:3px;background:${COL[k]};vertical-align:middle"></span> ${esc(n)}</span>`).join("")}<span class="note">dashed: perfect calibration</span></div>`;
  }

  let current = Object.keys(RELEASES)[1];
  function run() {
    const msg = document.getElementById("sp-msg"); let data;
    try { data = JSON.parse(document.getElementById("sp-json").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
    const S = score((q) => data[q.id]), B = Object.fromEntries(Object.entries(BASELINES).map(([n, f]) => [n, score(f)]));
    const label = current === "__own" ? "Your predictions" : current;
    const bestBase = Object.keys(B).reduce((a, n) => (B[n].mae < B[a].mae ? n : a));
    const card = (lab, val, note, col) => `<div class="card"><div class="label">${lab}</div><div class="stat"${col ? ` style="color:${col}"` : ""}>${val}</div><div class="note">${note}</div></div>`;
    document.getElementById("sp-stats").innerHTML =
      card("Mean absolute error", `${S.mae.toFixed(1)} <small>points</small>`, `${bestBase}: ${B[bestBase].mae.toFixed(1)} · Uniform: ${B.Uniform.mae.toFixed(1)}`, S.mae < B[bestBase].mae ? "var(--good)" : "var(--bad)") +
      card("Winner called", `${S.wins}/${S.ok.length}`, `Prior wave: ${B["Prior wave"].wins}/${QUESTIONS.length}; it makes no call on the ${QUESTIONS.filter((q) => q.isNew).length} new topics. A tie is no call.`) +
      card("Calibration slope", S.slope.toFixed(2), S.slope < 0.85 ? "Below 1: predictions are too extreme, so big shares come in lower than called." : S.slope > 1.15 ? "Above 1: predictions are too timid." : "Close to 1: spread of predictions about right.", Math.abs(S.slope - 1) > 0.15 ? "var(--warn)" : "var(--good)") + (S.invalid ? `<div class="err">${S.invalid} question(s) have missing or malformed shares and were skipped.</div>` : "");
    const cats = Object.keys(S.cats);
    document.getElementById("sp-cats").innerHTML = `<table><tr><th>Question type</th><th>n</th><th>${esc(label)}</th><th>Prior wave</th><th>Uniform</th></tr>${cats.map((c) => `<tr><td>${c}</td><td class="mono">${S.ok.filter((x) => (x.q.isNew ? "new topic" : x.q.cat) === c).length}</td><td class="mono"${S.cats[c] > B["Prior wave"].cats[c] ? ' style="background:var(--bad-soft)"' : ""}>${S.cats[c].toFixed(1)}</td><td class="mono">${B["Prior wave"].cats[c].toFixed(1)}</td><td class="mono">${B.Uniform.cats[c].toFixed(1)}</td></tr>`).join("")}</table><div class="note small" style="padding:8px 10px">Mean absolute error in percentage points per option. Red: worse than simply reusing the earlier wave.</div>`;
    document.getElementById("sp-cal").innerHTML = relDiagram([["Prior wave", B["Prior wave"]], [label, S]]);
    const worst = S.ok.slice().sort((a, b) => b.mae - a.mae).slice(0, 6);
    document.getElementById("sp-worst").innerHTML = worst.map((x) => `<div class="case ${x.win ? "" : "fail"}"><div class="meta">${x.q.id} · ${x.q.isNew ? "new topic" : x.q.cat} · error ${x.mae.toFixed(1)} points ${x.win ? "" : '<span class="pill bad">wrong winner</span>'}</div><div><b>${esc(x.q.text)}</b></div><table style="margin-top:6px"><tr><th>Option</th><th>Actual</th><th>Predicted</th><th>Prior wave</th></tr>${x.q.opts.map((o, i) => `<tr><td>${esc(o)}</td><td class="mono">${x.a[i]}%</td><td class="mono">${x.p[i].toFixed(0)}%</td><td class="mono">${PRIOR[x.q.id] ? PRIOR[x.q.id][i] + "%" : "none"}</td></tr>`).join("")}</table></div>`).join("");
  }
  function tabs() {
    const names = Object.keys(RELEASES);
    document.getElementById("sp-tabs").innerHTML = names.concat(["__own"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    document.getElementById("sp-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("sp-json").value = JSON.stringify(current === "__own" ? PRIOR_TEMPLATE() : RELEASES[current]); tabs(); run(); }));
  }
  const PRIOR_TEMPLATE = () => Object.fromEntries(QUESTIONS.map((q) => [q.id, BASELINES["Prior wave"](q).map((v) => +v.toFixed(1))]));
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("sp-set").innerHTML = `<table><tr><th>ID</th><th>Question</th><th>Type</th><th>Actual result</th></tr>${QUESTIONS.map((q) => `<tr><td class="mono">${q.id}</td><td>${esc(q.text)}</td><td>${q.isNew ? "new topic" : q.cat}</td><td class="small">${q.opts.map((o, i) => `${esc(o)} ${ACTUAL[q.id][i]}%`).join(" · ")}</td></tr>`).join("")}</table>`;
    document.getElementById("sp-json").value = JSON.stringify(RELEASES[current]);
    document.getElementById("sp-go").onclick = run; tabs(); run();
  });
})();
