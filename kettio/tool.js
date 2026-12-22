/* Ad ranking back-test calibration set (demo). Seven invented past Meta-style batches of six ads for three invented
   brands, each marked with the order that actually happened (cost per purchase = spend / purchases). Hard cases are
   planted on purpose: a re-cut of an ad that won on a holiday weekend, a hook that lost before, two statics that differ
   only in price, a brand with three months of history, a batch where every ad is weak, and two plain batches. Each
   model version scores every ad without seeing spend or results; the back-test reports rank agreement (Spearman),
   keep and cut calls against the cut line at half the batch, calibration (Brier score and bins) and the ads it ranked
   most wrong. Brands, ads and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const BRANDS = {
    Pellmoor: { name: "Pellmoor Pet Care", months: 14, target: 32 },
    Fernwick: { name: "Fernwick Linen", months: 26, target: 40 },
    Tidebrook: { name: "Tidebrook Coffee", months: 3, target: 24 },
  };
  // Each ad: [label, format, CPA in dollars, purchases, flag]. Listed in launch order, not result order.
  const BATCHES = [
    { id: "B1", brand: "Pellmoor", tag: "plain", title: "Grooming glove launch", why: "One clear winner, no traps.", ads: [
      ["Fur on the sofa again by Tuesday", "UGC video", 33, 21], ["Groomer shows the 2-minute glove routine", "UGC video", 24, 38], ["Before and after: one brush, one lab", "static", 44, 14],
      ["Why your vacuum keeps missing fur", "POV video", 29, 30], ["Gift for the dog that hates baths", "carousel", 52, 11], ["Three coats, one glove", "static", 38, 17]] },
    { id: "B2", brand: "Fernwick", tag: "holiday spike", title: "Cooling sheet set, January batch", why: "Ad 5 re-cuts the ad that won the long-weekend sale. Its old win was the holiday, not the creative.", ads: [
      ["Waking up sweaty at 3 a.m.?", "UGC video", 34, 26], ["Percale vs sateen in 20 seconds", "split-screen", 31, 33], ["Hotel sheets at home, no hotel price", "static", 41, 19],
      ["Night-shift nurse tries cooling sheets", "UGC video", 37, 22], ["Long-weekend sale re-cut: sheets in a box", "UGC video", 47, 15, "holiday"], ["Folded sheet set close-up", "static", 55, 12]] },
    { id: "B3", brand: "Pellmoor", tag: "repeated hook", title: "Shampoo bar batch", why: "Ad 4 opens with the same hook as a past ad that came last in its batch.", ads: [
      ["Musty dog smell, gone in one wash", "UGC video", 28, 29], ["Vet tech's bath-day checklist", "UGC video", 25, 36], ["One bar, 40 baths", "static", 36, 18],
      ["Your dog does not have to smell like a dog", "POV video", 58, 9, "pastLoserHook"], ["Bath time without the shaking", "split-screen", 31, 25], ["Ingredients you can read", "carousel", 42, 15]] },
    { id: "B4", brand: "Fernwick", tag: "price-only", title: "Percale statics, price test", why: "Ads 1 and 4 are the same static at $59 and $49. Only the price differs.", ads: [
      ["Percale set, $59", "static", 43, 16, "priceHigh"], ["Crisp, cool, washed soft", "static", 35, 24], ["Sheets that breathe", "static", 38, 21],
      ["Percale set, $49", "static", 30, 31, "priceLow"], ["Pillowcase pair add-on", "static", 50, 12], ["Colourway grid", "carousel", 57, 10]] },
    { id: "B5", brand: "Tidebrook", tag: "thin history", title: "First subscription batch", why: "Only 3 months of account history. A model this new should not be very sure of anything.", ads: [
      ["Coffee that tastes like the café", "UGC video", 25, 27], ["Roast date on every bag", "static", 34, 14], ["Barista grind guide", "POV video", 18, 40],
      ["Skip the queue, keep the flavour", "UGC video", 21, 33], ["Subscription you can pause", "static", 40, 11], ["Three origins, one box", "carousel", 29, 20]] },
    { id: "B6", brand: "Pellmoor", tag: "all weak", title: "Calming chews batch", why: "Every ad came in above the account's target cost per purchase of $32. Cutting half still funds losers.", ads: [
      ["Fireworks night, calm dog", "UGC video", 46, 13], ["Chews in a jar, spinning", "static", 64, 7], ["Trainer explains calming chews", "UGC video", 43, 15],
      ["Anxious pup, before and after", "split-screen", 53, 10], ["Ingredient list, zoomed", "static", 58, 8], ["Car rides without the whining", "POV video", 49, 12]] },
    { id: "B7", brand: "Fernwick", tag: "plain", title: "Duvet cover batch", why: "One clear winner, no traps.", ads: [
      ["Duvet cover in 60 seconds, no wrestling", "UGC video", 27, 34], ["Linen that gets softer", "static", 36, 22], ["Guest room refresh", "carousel", 48, 13],
      ["Corner ties, explained", "POV video", 32, 27], ["Five colours on one bed", "static", 60, 9], ["Why linen sleeps cooler", "split-screen", 41, 18]] },
  ].map((B) => Object.assign(B, { ads: B.ads.map(([label, format, cpa, buys, flag], i) => ({ n: i + 1, label, format, cpa, buys, spend: cpa * buys, flag: flag || null })) }));
  BATCHES.forEach((B) => {
    const order = [...B.ads].sort((a, b) => a.spend / a.buys - b.spend / b.buys);
    order.forEach((a, k) => (a.actual = k + 1));
    const T = BRANDS[B.brand].target;
    B.allWeak = B.ads.every((a) => a.spend / a.buys > T);
    B.ads.forEach((a) => (a.y = !B.allWeak && a.actual <= B.ads.length / 2 ? 1 : 0));
  });

  const OPTIONS = {
    holiday: [["discount", "discount results from holiday weeks"], ["raw", "learn from raw holiday results"]],
    hook: [["memory", "remember hooks that lost before"], ["style", "score the hook on style only"]],
    price: [["read", "read the price in the creative"], ["ignore", "treat price-only variants as one ad"]],
    confidence: [["shrink", "shrink confidence for short history"], ["fixed", "same confidence for every account"]],
    weak: [["check", "flag a batch where no ad beats the account line"], ["relative", "always keep the top half"]],
  };
  const LABEL = { holiday: "Holiday results", hook: "Repeated hooks", price: "Price-only variants", confidence: "Confidence", weak: "All-weak batches" };
  const VERSIONS = {
    "Model v1": { holiday: "raw", hook: "style", price: "ignore", confidence: "shrink", weak: "relative" },
    "Model v2": { holiday: "discount", hook: "style", price: "read", confidence: "fixed", weak: "check" },
  };
  const custom = Object.assign({}, VERSIONS["Model v2"]);

  // Account-relative signal: 100 means "at the account's target cost per purchase". Seeded noise stands in for model error.
  const NOISE = {}; BATCHES.forEach((B, bi) => { const r = rng(900 + bi); B.ads.forEach((a) => (NOISE[B.id + a.n] = Math.round((r() * 8 - 4) * 10) / 10)); });
  const median = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length / 2; return s.length % 2 ? s[Math.floor(m)] : (s[m - 1] + s[m]) / 2; };
  function spearman(xs, ys) { const n = xs.length; let d2 = 0; for (let i = 0; i < n; i++) d2 += (xs[i] - ys[i]) ** 2; return 1 - (6 * d2) / (n * (n * n - 1)); }

  function score(B, m) {
    const brand = BRANDS[B.brand];
    const s = B.ads.map((a) => {
      let v = (100 * brand.target) / (a.spend / a.buys) + NOISE[B.id + a.n];
      if (a.flag === "holiday" && m.holiday === "raw") v += 35;
      if (a.flag === "pastLoserHook" && m.hook === "style") v += 60;
      return v;
    });
    if (m.price === "ignore") { const hi = B.ads.findIndex((a) => a.flag === "priceHigh"), lo = B.ads.findIndex((a) => a.flag === "priceLow"); if (hi >= 0 && lo >= 0) { const avg = (s[hi] + s[lo]) / 2; s[hi] = avg; s[lo] = avg; } }
    const order = B.ads.map((a, i) => i).sort((i, j) => s[j] - s[i] || i - j); // ties keep launch order
    const pred = []; order.forEach((i, k) => (pred[i] = k + 1));
    const flagged = m.weak === "check" && Math.max(...s) < 100;
    const med = median(s), w = m.confidence === "shrink" ? Math.min(1, brand.months / 12) : 1;
    const p = s.map((v) => (flagged ? 0.05 : 0.5 + w * (1 / (1 + Math.exp(-(v - med) / 8)) - 0.5)));
    const keep = pred.map((r) => !flagged && r <= B.ads.length / 2);
    const rho = spearman(B.ads.map((a) => a.actual), pred);
    const best = B.ads.findIndex((a) => a.actual === 1);
    const checks = [];
    if (B.allWeak) checks.push(["flags the batch as all weak (fund none)", flagged]);
    else {
      checks.push(["best ad survives the cut", keep[best]], ["Spearman at least 0.6", rho >= 0.6]);
      const f = (flag) => B.ads.findIndex((a) => a.flag === flag);
      if (f("holiday") >= 0) checks.push(["holiday re-cut lands in the cut half", !keep[f("holiday")]]);
      if (f("pastLoserHook") >= 0) checks.push(["repeated losing hook lands in the cut half", !keep[f("pastLoserHook")]]);
      if (f("priceLow") >= 0) checks.push(["$49 variant ranked above the $59 variant", pred[f("priceLow")] < pred[f("priceHigh")]]);
      if (brand.months < 12) checks.push(["no keep call above 80% confidence", Math.max(...p) <= 0.8]);
    }
    return { B, s, pred, p, keep, flagged, rho, checks, ok: checks.every((c) => c[1]) };
  }
  function evaluate(m) {
    const R = BATCHES.map((B) => score(B, m)), all = [];
    R.forEach((r) => r.B.ads.forEach((a, i) => all.push({ r, a, i })));
    const kept = all.filter((x) => x.r.keep[x.i]), keptRight = kept.filter((x) => x.a.y === 1).length;
    const brier = all.reduce((t, x) => t + (x.r.p[x.i] - x.a.y) ** 2, 0) / all.length;
    const rated = R.filter((r) => !r.B.allWeak), bestKept = rated.filter((r) => r.keep[r.B.ads.findIndex((a) => a.actual === 1)]).length;
    const bins = [[0, 0.2], [0.2, 0.4], [0.4, 0.6], [0.6, 0.8], [0.8, 1.0001]].map(([lo, hi]) => { const xs = all.filter((x) => x.r.p[x.i] >= lo && x.r.p[x.i] < hi);
      return { lo, hi: Math.min(hi, 1), n: xs.length, mean: xs.length ? xs.reduce((t, x) => t + x.r.p[x.i], 0) / xs.length : null, rate: xs.length ? xs.filter((x) => x.a.y).length / xs.length : null }; });
    const worst = all.filter((x) => x.r.pred[x.i] !== x.a.actual).sort((x, y) => Math.abs(y.r.pred[y.i] - y.a.actual) - Math.abs(x.r.pred[x.i] - x.a.actual) || (x.r.B.id < y.r.B.id ? -1 : 1) || x.a.n - y.a.n).slice(0, 5);
    const meanRho = R.reduce((t, r) => t + r.rho, 0) / R.length;
    return { R, pass: R.filter((r) => r.ok).length, kept: kept.length, keptRight, brier, bestKept, rated: rated.length, bins, worst, meanRho };
  }

  const $ = (id) => document.getElementById(id);
  const usd = (v) => "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = (v) => (v == null ? "none" : Math.round(v * 100) + "%");
  let ver = "Model v1";
  function render() {
    const names = [...Object.keys(VERSIONS), "Custom"];
    $("ktb-tabs").innerHTML = names.map((n) => `<button class="${n === ver ? "on" : ""}" data-v="${n}">${n}</button>`).join("");
    $("ktb-custom").style.display = ver === "Custom" ? "" : "none";
    const m = ver === "Custom" ? custom : VERSIONS[ver], E = evaluate(m), base = evaluate(VERSIONS["Model v1"]);
    $("ktb-stats").innerHTML = [[`${E.pass}<small> / ${E.R.length}</small>`, "batches passed"], [E.meanRho.toFixed(2), "mean Spearman rank agreement"], [`${E.keptRight}<small> / ${E.kept}</small>`, "keep calls that landed in the real top half"],
      [`${E.bestKept}<small> / ${E.rated}</small>`, "best ads that survived the cut"], [E.brier.toFixed(3), "Brier score of keep confidence (lower is better)"]]
      .map(([v, l]) => `<div class="card"><div class="stat">${v}</div><div class="small note">${l}</div></div>`).join("");
    if (ver === "Model v1") $("ktb-reg").innerHTML = "This is the first version; regressions are counted against it.";
    else { const fixed = E.R.filter((r, i) => r.ok && !base.R[i].ok).map((r) => r.B.id), broke = E.R.filter((r, i) => !r.ok && base.R[i].ok).map((r) => r.B.id);
      $("ktb-reg").innerHTML = `Against Model v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`; }
    $("ktb-cal").innerHTML = `<div class="label">Calibration of keep confidence, all ${E.R.length * 6} ads</div><div class="ktb-wrap"><table class="small"><thead><tr><th>confidence</th><th>ads</th><th>mean confidence</th><th>really worth keeping</th></tr></thead><tbody>${E.bins.map((b) => `<tr><td class="mono">${pct(b.lo)} to ${pct(b.hi)}</td><td class="mono">${b.n}</td><td class="mono">${pct(b.mean)}</td><td class="mono">${pct(b.rate)}</td></tr>`).join("")}</tbody></table></div><p class="note small" style="margin:6px 0 0">‘Worth keeping’ means the ad finished in the top half of its batch, and no ad in an all-weak batch counts.</p>`;
    $("ktb-worst").innerHTML = `<div class="label">Ads it ranked most wrong</div>${E.worst.length ? "" : `<p class="note small">Every ad lands at its actual rank.</p>`}<ol class="small" style="margin:4px 0 0;padding-left:20px">${E.worst.map((x) => `<li>${x.r.B.id} ad ${x.a.n}, ‘${esc(x.a.label)}’: predicted #${x.r.pred[x.i]}, actually #${x.a.actual}</li>`).join("")}</ol>`;
    const onlyBad = $("ktb-filter").value === "bad";
    $("ktb-batches").innerHTML = E.R.filter((r) => !onlyBad || !r.ok).map((r) => {
      const B = r.B, br = BRANDS[B.brand];
      const rows = B.ads.map((a, i) => `<tr${a.flag ? ' style="background:#fff7e6;color:#15171d"' : ""}><td class="mono">${a.n}</td><td>${esc(a.label)}</td><td>${a.format}</td><td class="mono">${usd(a.spend)}</td><td class="mono">${a.buys}</td><td class="mono">${usd(a.spend / a.buys)}</td><td class="mono">#${a.actual}</td><td class="mono">${r.s[i].toFixed(1)}</td><td class="mono">#${r.pred[i]}</td><td class="mono">${pct(r.p[i])}</td><td>${r.flagged ? '<span class="pill warn">fund none</span>' : r.keep[i] ? '<span class="pill good">keep</span>' : '<span class="pill bad">cut</span>'}</td></tr>`).join("");
      return `<div class="case ${r.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${B.id} · ${esc(br.name)} · ${esc(B.title)}</b><span><span class="pill info">${B.tag}</span> <span class="pill ${r.ok ? "good" : "bad"}">${r.ok ? "called right" : "called wrong"}</span></span></div>
        <div class="small note" style="margin:4px 0">${esc(B.why)} Account history: ${br.months} months; target cost per purchase ${usd(br.target)}.</div>
        <div class="ktb-split"><div><div class="label">Checks</div><ul class="small" style="margin:4px 0;padding-left:18px">${r.checks.map(([t, ok]) => `<li>${ok ? '<span class="pill good">pass</span>' : '<span class="pill bad">fail</span>'} ${esc(t)}</li>`).join("")}</ul><div class="small mono">Spearman ${r.rho.toFixed(2)}</div></div>
        <div class="ktb-wrap"><table class="small"><thead><tr><th>ad</th><th>creative</th><th>format</th><th>spend</th><th>purchases</th><th>cost per purchase</th><th>actual</th><th>model score</th><th>predicted</th><th>keep confidence</th><th>call</th></tr></thead><tbody>${rows}</tbody></table></div></div></div>`;
    }).join("") || '<p class="note">Every batch is called right by this version.</p>';
  }
  function renderStatic() {
    $("ktb-custom").innerHTML = `<div class="label">Build your own model version</div><div class="ktb-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="ktb-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("ktb-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("ktb-filter").onchange = render;
    Object.keys(OPTIONS).forEach((k) => ($("ktb-c-" + k).onchange = () => { custom[k] = $("ktb-c-" + k).value; render(); }));
    render();
  });
})();
