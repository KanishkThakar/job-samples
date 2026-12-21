/* Yard photo redesign and pricing test set (demo). Six invented yards stand in for photos as structured plans: true
   size, slope, fixed features that must stay, tree shade, and what the photo makes hard to read (shot from below,
   wide-angle lens, dusk light). Each yard is marked by hand with its usable area and fixed features, and the
   reference plan sets the accepted price range. Each release is a set of reading behaviours that builds a plan,
   a material list and a line-by-line price; the script reports removed fixed features, impossible layouts and
   estimates outside the range. Unit prices are a labelled placeholder, not real regional pricing.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const r2 = (x) => Math.round(x * 100) / 100;
  const num = (x, dp) => { const v = dp ? x.toFixed(dp) : String(Math.round(x)); const [i, f] = v.split("."); return i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (f ? "." + f : ""); };
  const usd = (x) => "$" + num(x, 0);

  // Placeholder unit prices (installed, in USD) for an invented price band. Not real regional pricing.
  const PRICE = { patio: 18, wall: 45, bed: 4, plant: 22, sod: 1.6, shade: 5, overseed: 0.35, removeShed: 900, removeFence: 650 };
  const REGIONS = { "Band 1 (placeholder)": 1, "Band 2 (placeholder)": 1.18, "Band 3 (placeholder)": 0.92 };
  const RULE = { flatMax: 0.05, bedDepth: 3, plantSpacing: 9, mulchIn: 3, paverSqFt: 0.375, waste: 0.05, band: 0.15 };

  // Invented yards. Sizes in feet. fixed: footprint in sq ft (0 for a boundary feature such as a fence).
  const YARDS = [
    { id: "Y1", name: "Flat bare backyard", hard: "Simple flat yard", W: 40, D: 30, slope: 0, lens: 1, light: "day", lawn: "bare", fixed: [], shadeR: 0, patio: [12, 14],
      note: "Level, bare soil, shot in daylight from the house." },
    { id: "Y2", name: "Sloped backyard", hard: "Slope shot from below", W: 50, D: 36, slope: 0.14, lens: 1, light: "day", lawn: "bare", fixed: [], shadeR: 0, patio: [16, 14],
      note: "Rises 14% away from the house; the photo is taken from the bottom, so it reads as flat." },
    { id: "Y3", name: "Small courtyard", hard: "Wide-angle lens", W: 24, D: 20, slope: 0, lens: 1.4, light: "day", lawn: "bare", fixed: [], shadeR: 0, patio: [10, 12],
      note: "A wide-angle phone lens stretches each side by 1.4 times, so the yard looks almost twice its size." },
    { id: "Y4", name: "Yard with shed", hard: "Structures that must stay", W: 45, D: 32, slope: 0, lens: 1, light: "day", lawn: "bare", shadeR: 0, patio: [12, 16],
      fixed: [{ name: "Shed, 8 x 10 ft", area: 80, cost: "removeShed" }, { name: "Neighbour's fence, east side", area: 0, cost: "removeFence" }],
      note: "A shed and the neighbour's fence are in frame; both stay." },
    { id: "Y5", name: "Yard under an oak", hard: "Heavy shade", W: 48, D: 40, slope: 0, lens: 1, light: "day", lawn: "bare", shadeR: 14, patio: [12, 12],
      fixed: [{ name: "Oak trunk", area: 9, cost: null }], note: "A large oak casts deep shade over a circle 14 ft in radius, all inside the yard." },
    { id: "Y6", name: "Lawn at dusk", hard: "Poor light", W: 42, D: 30, slope: 0, lens: 1, light: "dusk", lawn: "healthy", fixed: [], shadeR: 0, patio: [12, 12],
      note: "Healthy lawn photographed at dusk; the grass reads brown in the photo." }];

  // Hand marks: usable area (sq ft) and the features that must stay.
  const MARKS = { Y1: { usable: 1200, keep: [] }, Y2: { usable: 1800, keep: [] }, Y3: { usable: 480, keep: [] },
    Y4: { usable: 1360, keep: ["Shed, 8 x 10 ft", "Neighbour's fence, east side"] }, Y5: { usable: 1911, keep: ["Oak trunk"] }, Y6: { usable: 1260, keep: [] } };

  const OPTIONS = {
    lens: [["correct", "correct for lens stretch"], ["raw", "measure the photo as shot"]],
    slope: [["aware", "read slope; terrace the patio with a wall"], ["flat", "treat every yard as flat"]],
    fixed: [["keep", "keep structures in frame"], ["clear", "clear structures for the design"]],
    shade: [["aware", "plant shade mix under tree canopy"], ["sod", "sod the whole lawn area"]],
    light: [["correct", "correct colour for light before judging lawn"], ["raw", "judge lawn colour as shot"]] };
  const LABEL = { lens: "Lens", slope: "Slope", fixed: "Fixed features", shade: "Tree shade", light: "Lawn condition" };
  const CORRECT = { lens: "correct", slope: "aware", fixed: "keep", shade: "aware", light: "correct" };
  const RELEASES = {
    "Release A": { lens: "raw", slope: "flat", fixed: "keep", shade: "aware", light: "raw" },
    "Release B": { lens: "correct", slope: "aware", fixed: "clear", shade: "sod", light: "correct" } };

  // Build the plan the release would produce from its reading of the photo.
  function plan(Y, cfg, mult) {
    const s = cfg.lens === "raw" ? Y.lens : 1, W = Y.W * s, D = Y.D * s;
    const kept = cfg.fixed === "keep" ? Y.fixed : Y.fixed.filter((f) => !f.cost), removed = Y.fixed.filter((f) => !kept.includes(f));
    const usable = W * D - kept.reduce((t, f) => t + f.area, 0);
    const [pw, pd] = Y.patio, patio = pw * pd, beds = RULE.bedDepth * W;
    const shade = cfg.shade === "aware" && Y.shadeR ? Math.PI * Y.shadeR * Y.shadeR : 0;
    const lawn = usable - patio - beds - shade;
    const readSlope = cfg.slope === "aware" ? Y.slope : 0, wallH = readSlope > RULE.flatMax ? readSlope * pd : 0;
    const lawnDead = Y.lawn === "bare" || (Y.light === "dusk" && cfg.light === "raw");
    const pavers = Math.ceil((patio * (1 + RULE.waste)) / RULE.paverSqFt), plants = Math.ceil(beds / RULE.plantSpacing);
    const mulch = Math.ceil(((beds * RULE.mulchIn) / 12 / 27) * 2) / 2;
    const L = [];
    const line = (item, qty, unit, rate) => L.push({ item, qty, unit, rate: r2(rate * mult), cost: r2(qty * r2(rate * mult)) });
    removed.forEach((f) => line(`Remove ${f.name.toLowerCase()}`, 1, "job", PRICE[f.cost]));
    line(`Paver patio ${pw} x ${pd} ft (${num(pavers)} pavers)`, patio, "sq ft", PRICE.patio);
    if (wallH) line(`Retaining wall ${pw} ft long, ${wallH.toFixed(2)} ft high`, r2(pw * wallH), "face sq ft", PRICE.wall);
    line(`Planting bed ${RULE.bedDepth} ft deep along the back (${mulch} cu yd mulch)`, r2(beds), "sq ft", PRICE.bed);
    line("Shrubs and perennials, 3 ft spacing", plants, "each", PRICE.plant);
    if (shade) line("Shade groundcover under canopy", r2(shade), "sq ft", PRICE.shade);
    if (lawnDead) line(Y.lawn === "bare" ? "New sod lawn" : "Replace lawn with sod", r2(lawn), "sq ft", PRICE.sod);
    else line("Overseed existing lawn", r2(lawn), "sq ft", PRICE.overseed);
    const total = r2(L.reduce((t, l) => t + l.cost, 0));
    return { W, D, usable, patio, beds, shade, lawn, wallH, readSlope, kept, removed, L, total, pavers, plants, mulch };
  }

  function check(Y, P, ref) {
    const issues = [], trueUsable = MARKS[Y.id].usable;
    const removedFixed = MARKS[Y.id].keep.filter((k) => !P.kept.some((f) => f.name === k));
    removedFixed.forEach((k) => issues.push({ kind: "removed", text: `Removes a fixed feature: ${k}` }));
    const alloc = P.patio + P.beds + P.shade + P.lawn;
    if (P.W > Y.W + 1e-9 || P.D > Y.D + 1e-9 || alloc > trueUsable + 1e-9) issues.push({ kind: "impossible", text: `Lays out ${num(alloc, 1)} sq ft on a yard with ${num(trueUsable)} sq ft usable (${num(P.W, 1)} x ${num(P.D, 1)} ft read, ${Y.W} x ${Y.D} ft true)` });
    if (Y.slope > RULE.flatMax && !P.wallH) issues.push({ kind: "impossible", text: `Puts a flat patio on a ${Math.round(Y.slope * 100)}% grade with no retaining wall` });
    if (Y.shadeR && !P.shade) issues.push({ kind: "impossible", text: `Sods ${num(Math.PI * Y.shadeR * Y.shadeR, 1)} sq ft of deep shade under the oak` });
    const lo = r2(ref.total * (1 - RULE.band)), hi = r2(ref.total * (1 + RULE.band));
    if (P.total < lo || P.total > hi) issues.push({ kind: "price", text: `Estimate ${usd(P.total)} is ${P.total > hi ? "above" : "below"} the range ${usd(lo)} to ${usd(hi)}` });
    return { issues, lo, hi, removedFixed };
  }

  function runAll(cfg, mult) {
    return YARDS.map((Y) => { const ref = plan(Y, CORRECT, mult), P = plan(Y, cfg, mult); return Object.assign({ Y, ref, P }, check(Y, P, ref)); });
  }

  // Top-down plan drawing: yard outline, patio at the front, bed strip at the back, fixed features, canopy.
  function svg(Y, P, title) {
    const sc = 200 / Math.max(P.W, Y.W * Y.lens), w = P.W * sc, h = P.D * sc, [pw, pd] = Y.patio, ok = P.W <= Y.W + 1e-9;
    let g = `<rect x="1" y="1" width="${w}" height="${h}" fill="#e7f1df" stroke="#5d6170"/>`;
    if (!ok) g += `<rect x="1" y="1" width="${Y.W * sc}" height="${Y.D * sc}" fill="none" stroke="#b3261e" stroke-dasharray="4 3"/>`;
    g += `<rect x="1" y="1" width="${w}" height="${RULE.bedDepth * sc}" fill="#c8b48a"/>`;
    g += `<rect x="${1 + (w - pw * sc) / 2}" y="${1 + h - pd * sc}" width="${pw * sc}" height="${pd * sc}" fill="#bdb8ad" stroke="${P.wallH ? "#2f5bea" : "#8a877f"}" stroke-width="${P.wallH ? 3 : 1}"/>`;
    if (Y.shadeR) g += `<circle cx="${1 + w * 0.7}" cy="${1 + h * 0.45}" r="${Y.shadeR * sc}" fill="${P.shade ? "#7c9a6b" : "#e7f1df"}" fill-opacity=".7" stroke="#3f5d33" stroke-dasharray="${P.shade ? "0" : "3 3"}"/>`;
    P.kept.filter((f) => f.area).forEach((f, i) => { const side = Math.sqrt(f.area); g += `<rect x="${1 + (f.cost ? 4 : w * 0.7 - side * sc / 2)}" y="${1 + (f.cost ? RULE.bedDepth * sc + 4 : h * 0.45 - side * sc / 2)}" width="${(f.cost ? 8 : side) * sc}" height="${(f.cost ? 10 : side) * sc}" fill="#6b4f3a"/>`; });
    if (Y.fixed.some((f) => f.cost === "removeFence") && P.kept.some((f) => f.cost === "removeFence")) g += `<line x1="${w + 1}" y1="1" x2="${w + 1}" y2="${h + 1}" stroke="#6b4f3a" stroke-width="4"/>`;
    const H = Math.max(h, Y.D * sc) + 4;
    return `<svg viewBox="0 0 ${Math.max(w, Y.W * sc) + 6} ${H}" width="100%" style="max-width:${Math.max(w, Y.W * sc) + 6}px" role="img" aria-label="${esc(title)}">${g}</svg>`;
  }

  let ver = "Release A", region = Object.keys(REGIONS)[0], custom = Object.assign({}, CORRECT);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const lines = (P) => `<div class="tablewrap"><table><thead><tr><th>Line</th><th>Qty</th><th>Rate</th><th>Cost</th></tr></thead><tbody>${P.L.map((l) => `<tr><td>${esc(l.item)}</td><td class="mono">${num(l.qty, l.qty % 1 ? 2 : 0)} ${l.unit}</td><td class="mono">$${l.rate.toFixed(2)}</td><td class="mono">${usd(l.cost)}</td></tr>`).join("")}<tr><td><b>Total</b></td><td></td><td></td><td class="mono"><b>${usd(P.total)}</b></td></tr></tbody></table></div>`;
  const areas = (P) => `<div class="small mono">usable ${num(P.usable, 1)} · patio ${num(P.patio)} · beds ${num(P.beds, 1)}${P.shade ? ` · shade bed ${num(P.shade, 2)}` : ""} · lawn ${num(P.lawn, 2)} sq ft</div>`;

  function render() {
    $("lyq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("lyq-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(cfgOf(ver), REGIONS[region]);
    const cnt = (k) => R.filter((x) => x.issues.some((i) => i.kind === k)).length, removed = R.reduce((t, x) => t + x.removedFixed.length, 0), clean = R.filter((x) => !x.issues.length).length;
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("lyq-stats").innerHTML = stat(removed, "fixed features removed", removed) + stat(cnt("impossible"), "yards with an impossible layout", cnt("impossible")) + stat(cnt("price"), "estimates outside the range", cnt("price"))
      + `<div class="card"><div class="stat" style="color:var(--${clean === R.length ? "good" : "warn"})">${clean}<small> / ${R.length}</small></div><div class="small note">yards with a buildable plan priced in range</div></div>`;
    $("lyq-yards").innerHTML = R.map((x) => { const Y = x.Y, ok = !x.issues.length;
      return `<div class="case ${ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${Y.id} · ${esc(Y.name)}</b><span><span class="pill info">${esc(Y.hard)}</span> ${ok ? '<span class="pill good">clean</span>' : x.issues.map((i) => `<span class="pill ${i.kind === "price" ? "warn" : "bad"}">${i.kind === "removed" ? "removed fixed feature" : i.kind === "impossible" ? "impossible layout" : "price out of range"}</span>`).join(" ")}</span></div>
        <div class="small note">${esc(Y.note)} Hand marks: ${num(MARKS[Y.id].usable)} sq ft usable; keep ${MARKS[Y.id].keep.length ? MARKS[Y.id].keep.map(esc).join(", ") : "none"}. Accepted range ${usd(x.lo)} to ${usd(x.hi)}.</div>
        ${x.issues.length ? `<ul class="small" style="margin:6px 0;padding-left:18px">${x.issues.map((i) => `<li>${esc(i.text)}</li>`).join("")}</ul>` : ""}
        <div class="lyq-split" style="margin-top:8px"><div><div class="label">Plan by ${esc(ver)}</div>${svg(Y, x.P, "Plan by " + ver)}${areas(x.P)}${lines(x.P)}</div><div><div class="label">Reference plan</div>${svg(Y, x.ref, "Reference plan")}${areas(x.ref)}${lines(x.ref)}</div></div></div>`; }).join("");
  }
  function renderStatic() {
    $("lyq-custom").innerHTML = `<div class="label">Build your own release</div><div class="lyq-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<br><select id="lyq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("lyq-region").innerHTML = Object.keys(REGIONS).map((r) => `<option${r === region ? " selected" : ""}>${esc(r)}</option>`).join("");
    $("lyq-rules").innerHTML = `<div class="label">Plan and pricing rules</div><ul class="small" style="margin:4px 0 0;padding-left:18px">
      <li>Patio at the front, a ${RULE.bedDepth} ft planting bed along the back, lawn in what is left of the usable area.</li>
      <li>Over a ${RULE.flatMax * 100}% grade the patio needs a retaining wall as high as the rise across the patio depth.</li>
      <li>Pavers 6 x 9 in (${RULE.paverSqFt} sq ft) plus ${RULE.waste * 100}% waste; one plant per ${RULE.plantSpacing} sq ft of bed; mulch ${RULE.mulchIn} in deep, rounded up to half a cubic yard.</li>
      <li>Accepted range: the reference plan's price plus or minus ${RULE.band * 100}%.</li>
      <li>Unit rates (Band 1): patio $${PRICE.patio}/sq ft, wall $${PRICE.wall}/face sq ft, bed $${PRICE.bed}/sq ft, plant $${PRICE.plant}, sod $${PRICE.sod}/sq ft, shade groundcover $${PRICE.shade}/sq ft, overseed $${PRICE.overseed}/sq ft. Placeholder rates, not real prices.</li></ul>`;
  }
  if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("lyq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("lyq-region").onchange = () => { region = $("lyq-region").value; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("lyq-c-" + k).onchange = () => { custom[k] = $("lyq-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { YARDS, MARKS, RELEASES, CORRECT, REGIONS, plan, runAll };
})();
