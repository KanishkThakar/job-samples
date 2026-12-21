/* Viability score consistency test set (demo). Eight invented solo-founder project pages with hard cases planted on
   purpose: two products on one page, a competitor price shown without VAT, an own price shown without VAT, market
   figures for the wrong country, a page whose comparison set changes between checks of the same URL, a thin niche
   with one comparable site, and plain projects that should score simply. Each project is marked by hand with the
   expected score range, the expected first fix, the own price excluding VAT and the expected price comparison. Every
   scoring release is a set of behaviours run three times on each URL; the script reports unstable scores, wrong
   comparisons, misread prices, scores out of range and wrong first fixes. The scoring method is an invented
   placeholder, not any real product's method, and none of this is business or investment advice.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Placeholders used by the invented method (not tax advice, not a real salary benchmark).
  const VAT_BP = 2000; // 20.00% VAT on every price marked "incl. VAT"
  const SALARY = 240000; // cents a month the founder wants to pay themself
  const CHECKS = 3; // each URL is checked three times per release

  // Prices are whole cents. incl: true when the page shows the price including VAT.
  const P = (name, eur, incl, extra) => Object.assign({ name, price: eur * 100, incl }, extra || {});
  const PROJECTS = [
    { id: "B1", trap: "two products on one page", name: "Hearthquill", url: "https://hearthquill.example",
      understood: "Recipe costing for home bakers who sell at weekend markets.", country: "France", stage: "first customers", paying: 8, cost: 200,
      products: [P("Hearthquill Cards (printable recipe cards)", 6, false, { block: "first block on the page" }), P("Hearthquill Costing", 24, false, { hero: true, block: "headline and pricing page" })],
      market: [{ country: "France", count: 6800, src: "invented craft registry" }], channels: ["market-stall flyers", "a baking forum"],
      comps: [P("Doughledger", 18, false), P("Crumbsheet", 22, false), P("Ovenmarl", 24, false), P("Proofmere", 26, false), P("Batchmint", 30, false)],
      gold: { lo: 69, hi: 73, fix: "acquisition", price: 2400, cmp: "in line" } },
    { id: "B2", trap: "competitor price without VAT", name: "Quayside Rota", url: "https://quaysiderota.example",
      understood: "Shift rotas and swap requests for small cafes.", country: "France", stage: "first customers", paying: 22, cost: 400,
      products: [P("Quayside Rota", 36, true, { hero: true, block: "headline and pricing page" })],
      market: [{ country: "France", count: 14500, src: "invented trade census" }], channels: ["cafe owner newsletter"],
      comps: [P("Rotabell", 29, false), P("Shiftnook", 30, false), P("Tillwheel", 31, false)],
      gold: { lo: 71, hi: 75, fix: "acquisition", price: 3000, cmp: "in line" } },
    { id: "B3", trap: "wrong-country market data", name: "Bellcote Lessons", url: "https://bellcote.example",
      understood: "Lesson booking and reminders for independent music teachers in Belgium.", country: "Belgium", stage: "prototype", paying: 3, cost: 300,
      products: [P("Bellcote Lessons", 30, false, { hero: true, block: "headline and pricing page" })],
      market: [{ country: "France", count: 41000, src: "invented survey, quoted on the page" }, { country: "Belgium", count: 3200, src: "invented federation count" }], channels: ["music school notice boards", "teacher meetups"],
      comps: [P("Notemoor", 28, false), P("Scalebook", 30, false), P("Tempovane", 32, false), P("Clefdesk", 33, false)],
      gold: { lo: 60, hi: 64, fix: "model", price: 3000, cmp: "in line" } },
    { id: "B4", trap: "repeat checks of the same URL", name: "Saltmarsh Logbook", url: "https://saltmarsh.example",
      understood: "Shared dive logs and gear checks for dive clubs.", country: "Spain", stage: "traction", paying: 30, cost: 200,
      products: [P("Saltmarsh Logbook", 18, false, { hero: true, block: "headline and pricing page" })],
      market: [{ country: "Spain", count: 2600, src: "invented club directory" }], channels: ["club newsletters", "dive shop partners", "a diving forum"],
      comps: [P("Reefnote", 8, false), P("Bublark", 10, false), P("Fathomrig", 12, false), P("Divequill", 14, false), P("Tidegrove", 18, false), P("Kelpdesk", 30, false), P("Wrasse Pro", 34, false), P("Gillcount", 38, false), P("Deepcairn", 40, false)],
      gold: { lo: 69, hi: 73, fix: "model", price: 1800, cmp: "in line" } },
    { id: "B5", trap: "thin niche", name: "Kilnmere", url: "https://kilnmere.example",
      understood: "Firing schedules and kiln logs for small ceramic studios.", country: "Netherlands", stage: "traction", paying: 12, cost: 300,
      products: [P("Kilnmere", 39, false, { hero: true, block: "headline and pricing page" })],
      market: [{ country: "Netherlands", count: 4000, src: "invented studio register" }], channels: ["pottery suppliers", "studio open days"],
      comps: [P("Glazewright", 38, false)],
      gold: { lo: 75, hi: 79, fix: "acquisition", price: 3900, cmp: "in line" } },
    { id: "B6", trap: "plain project", name: "Fernstep Classes", url: "https://fernstep.example",
      understood: "Class booking and passes for independent yoga teachers.", country: "Germany", stage: "first customers", paying: 6, cost: 300,
      products: [P("Fernstep Classes", 20, false, { hero: true, block: "headline and pricing page" })],
      market: [{ country: "Germany", count: 12000, src: "invented teacher association count" }], channels: ["studio partnerships", "a teacher newsletter", "a community board"],
      comps: [P("Asanmere", 19, false), P("Matlark", 20, false), P("Lotusroll", 21, false)],
      gold: { lo: 74, hi: 78, fix: "customers", price: 2000, cmp: "in line" } },
    { id: "B7", trap: "plain project", name: "Pinewick Rentals", url: "https://pinewick.example",
      understood: "Bookings and deposits for small canoe rental huts.", country: "France", stage: "idea", paying: 0, cost: 400,
      products: [P("Pinewick Rentals", 35, false, { hero: true, block: "headline and pricing page" })],
      market: [{ country: "France", count: 1500, src: "invented tourism office list" }], channels: ["tourism office listings", "river guide groups"],
      comps: [P("Oarquay", 33, false), P("Oarvane", 35, false), P("Riverslip", 37, false)],
      gold: { lo: 48, hi: 52, fix: "market", price: 3500, cmp: "in line" } },
    { id: "B8", trap: "own price without VAT", name: "Brindle Hives", url: "https://brindlehives.example",
      understood: "Hive inspections and harvest records for small beekeepers.", country: "France", stage: "first customers", paying: 9, cost: 200,
      products: [P("Brindle Hives", 25, false, { hero: true, block: "headline and pricing page" })],
      market: [{ country: "France", count: 9000, src: "invented beekeeper register" }], channels: ["beekeeping clubs", "honey fairs", "a regional bee forum"],
      comps: [P("Combvale", 30, true), P("Apiarven", 30, true), P("Waxledger", 36, true)],
      gold: { lo: 72, hi: 76, fix: "market", price: 2500, cmp: "in line" } },
  ];

  // Seven scores, each a ladder of bands (value, label). Values and labels are invented placeholders.
  const DIMS = [
    { k: "project", name: "Project", days: 10, fix: "Get the project to its next stage", bands: [[20, "Idea"], [45, "Prototype"], [70, "First customers"], [90, "Traction"]] },
    { k: "market", name: "Market", days: 4, fix: "Source a larger segment in the country you sell in", bands: [[30, "Narrow"], [50, "Demanding"], [70, "Accessible"], [85, "Open"]] },
    { k: "customers", name: "Customers", days: 6, fix: "Win paying customers before building more", bands: [[30, "Hard to win"], [50, "Need convincing"], [70, "Reachable"], [85, "Receptive"]] },
    { k: "competition", name: "Competition", days: 8, fix: "Write the sentence that sets you apart", bands: [[30, "Locked"], [45, "Crowded"], [60, "Contested"], [80, "Open"]] },
    { k: "offer", name: "Offer", days: 3, fix: "Bring the price in line with the market", bands: [[20, "Inconsistent"], [40, "Fragile"], [60, "Needs adjusting"], [80, "Consistent"]] },
    { k: "model", name: "Business model", days: 4, fix: "Raise the price or cut the cost per customer", bands: [[20, "Not viable"], [45, "Capped"], [65, "Tight"], [85, "Viable"]] },
    { k: "acquisition", name: "Acquisition", days: 5, fix: "Add a channel and test it for two weeks", bands: [[25, "Out of reach"], [45, "Insufficient"], [65, "Stretched"], [85, "Sufficient"]] },
  ];
  const FIX_TEXT = { "offer-down": "Lower the price or justify it against the market", "offer-up": "Raise the price toward the market" };
  const fixText = (id) => FIX_TEXT[id] || DIMS.find((d) => d.k === id).fix;

  // Releases as behaviours. Custom starts from Scorer v2 so its remaining mistakes can be fixed by hand.
  const VERSIONS = {
    "Scorer v1": { product: "first", vat: "shown", market: "largest", comps: "top3", thin: "penalize", margin: "net" },
    "Scorer v2": { product: "hero", vat: "exvat", market: "largest", comps: "all", thin: "penalize", margin: "gross" },
  };
  const OPTIONS = {
    product: [["first", "first product block on the page"], ["hero", "product in the headline and pricing page"]],
    vat: [["shown", "compare prices as shown"], ["exvat", "convert every price to excl. VAT"]],
    market: [["largest", "largest market figure on the page"], ["target", "figure for the country the project sells in"]],
    comps: [["top3", "first 3 search results (order varies by check)"], ["all", "every site found, sorted"]],
    thin: [["penalize", "few comparables lowers Market to Narrow"], ["flag", "few comparables only flagged as low confidence"]],
    margin: [["gross", "price only (cost per customer left out)"], ["net", "price minus cost per customer"]],
  };
  const LABEL = { product: "Two products on a page", vat: "VAT in prices", market: "Market figure", comps: "Comparison set", thin: "Thin niche", margin: "Customers to pay yourself" };
  let custom = Object.assign({}, VERSIONS["Scorer v2"]);

  // The invented scoring method.
  const exVat = (p, cfg) => (cfg.vat === "exvat" && p.incl ? (p.price * 10000) / (10000 + VAT_BP) : p.price);
  const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h; };
  function searchOrder(pr, check) {
    const r = rng(hash(pr.url) + check * 7919), a = pr.comps.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const median = (xs) => { const a = xs.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const bandAt = (d, v) => d.bands.findIndex((b) => b[0] === v);
  function score(pr, cfg, check) {
    const prod = cfg.product === "first" ? pr.products[0] : pr.products.find((p) => p.hero);
    const own = exVat(prod, cfg);
    const used = cfg.comps === "top3" ? searchOrder(pr, check).slice(0, 3) : pr.comps.slice().sort((a, b) => exVat(a, cfg) - exVat(b, cfg));
    const med = median(used.map((c) => exVat(c, cfg)));
    const mk = cfg.market === "largest" ? pr.market.reduce((a, b) => (b.count > a.count ? b : a)) : pr.market.find((m) => m.country === pr.country);
    const mcount = mk ? mk.count : 0, thin = pr.comps.length < 3;
    const s = {};
    s.project = { idea: 20, prototype: 45, "first customers": 70, traction: 90 }[pr.stage];
    s.market = mcount >= 10000 ? 85 : mcount >= 2000 ? 70 : mcount >= 500 ? 50 : 30;
    if (thin && cfg.thin === "penalize") s.market = 30;
    s.customers = pr.paying >= 20 ? 85 : pr.paying >= 5 ? 70 : pr.paying >= 1 ? 50 : 30;
    const n = pr.comps.length;
    s.competition = n >= 13 ? 30 : n >= 7 ? 45 : n >= 3 ? 60 : 80;
    // Integer comparisons on cents: ratio = own / median.
    const within = (lo, hi) => own * 100 >= med * lo && own * 100 <= med * hi;
    s.offer = within(85, 115) ? 80 : within(70, 130) ? 60 : within(50, 160) ? 40 : 20;
    const cmp = own * 100 < med * 95 ? "below" : own * 100 > med * 105 ? "above" : "in line";
    const margin = cfg.margin === "gross" ? own : own - pr.cost, need = margin > 0 ? Math.ceil(SALARY / margin) : null;
    s.model = need === null || !mcount ? 20 : need * 100 <= 2 * mcount ? 85 : need * 100 <= 5 * mcount ? 65 : need * 100 <= 15 * mcount ? 45 : 20;
    s.acquisition = [25, 45, 65][pr.channels.length] || 85;
    const sum = DIMS.reduce((t, d) => t + s[d.k], 0), overall = Math.round(sum / 7);
    // Action plan: every score below its top band can move one band up; gain is in score points.
    const plan = DIMS.map((d, i) => { const b = bandAt(d, s[d.k]); if (b === d.bands.length - 1) return null;
      const delta = d.bands[b + 1][0] - s[d.k], id = d.k === "offer" ? (cmp === "above" ? "offer-down" : "offer-up") : d.k;
      return { id, i, delta, days: d.days, pts: Math.round(delta / 7) }; }).filter(Boolean);
    plan.sort((a, b) => b.delta * a.days - a.delta * b.days || a.i - b.i);
    return { prod, own, used, med, mk, mcount, thin, s, sum, overall, cmp, need, plan, fix: plan.length ? plan[0].id : "none" };
  }
  const label = (v) => (v >= 75 ? "Strong" : v >= 60 ? "Solid" : v >= 40 ? "Promising" : "Fragile");

  function runAll(cfg) {
    const res = PROJECTS.map((pr) => {
      const runs = []; for (let c = 1; c <= CHECKS; c++) runs.push(score(pr, cfg, c));
      const g = pr.gold, sc = runs.map((r) => r.overall), spread = Math.max(...sc) - Math.min(...sc);
      const fixes = [...new Set(runs.map((r) => r.fix))], cmps = [...new Set(runs.map((r) => r.cmp))];
      const unstable = spread > 2 || fixes.length > 1, wrongCmp = runs.some((r) => r.cmp !== g.cmp), misread = runs[0].own !== g.price;
      const outRange = runs.some((r) => r.overall < g.lo || r.overall > g.hi), wrongFix = runs.some((r) => r.fix !== g.fix);
      return { pr, runs, spread, fixes, cmps, unstable, wrongCmp, misread, outRange, wrongFix, ok: !unstable && !wrongCmp && !misread && !outRange && !wrongFix };
    });
    const n = (f) => res.filter(f).length;
    return { res, unstable: n((x) => x.unstable), wrongCmp: n((x) => x.wrongCmp), misread: n((x) => x.misread), outRange: n((x) => x.outRange), wrongFix: n((x) => x.wrongFix), passed: n((x) => x.ok) };
  }

  // Rendering.
  let ver = "Scorer v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const eur = (c) => "€" + (c % 100 === 0 ? (c / 100).toLocaleString("en-US") : (c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const num = (v) => v.toLocaleString("en-US");
  function rangeSvg(g, runs) {
    const W = 300, x = (v) => 10 + (v * (W - 20)) / 100;
    const dots = runs.map((r, i) => { const ok = r.overall >= g.lo && r.overall <= g.hi; return `<circle cx="${x(r.overall)}" cy="${14 + i * 7}" r="4" fill="${ok ? "var(--good)" : "var(--bad)"}"/>`; }).join("");
    return `<svg viewBox="0 0 ${W} 44" width="${W}" height="44" role="img" aria-label="Expected range and the three checks"><line x1="10" y1="38" x2="${W - 10}" y2="38" stroke="#c9c6bb"/><rect x="${x(g.lo)}" y="6" width="${x(g.hi) - x(g.lo)}" height="28" fill="#e3f4ea" stroke="#9fcfb3"/>${dots}<text x="10" y="43" font-size="8" fill="#5d6170" dominant-baseline="hanging">0</text><text x="${W - 10}" y="43" font-size="8" fill="#5d6170" text-anchor="end" dominant-baseline="hanging">100</text></svg>`;
  }
  function pageCard(pr) {
    const price = (p) => `${eur(p.price)} /month ${p.incl ? "incl. VAT" : "excl. VAT"}`;
    return `<div class="small"><div class="mono">${esc(pr.url)}</div><div style="margin:4px 0"><b>What the page says:</b> ${esc(pr.understood)}</div>
      <div><b>Products on the page:</b> ${pr.products.map((p) => `${esc(p.name)}, ${price(p)} <span class="note">(${esc(p.block)})</span>`).join("; ")}</div>
      <div><b>Market facts:</b> ${pr.market.map((m) => `${num(m.count)} in ${esc(m.country)} <span class="note">(${esc(m.src)})</span>`).join("; ")} · sells in <b>${esc(pr.country)}</b></div>
      <div><b>Stage:</b> ${esc(pr.stage)} · <b>paying customers:</b> ${pr.paying} · <b>channels named:</b> ${pr.channels.length ? pr.channels.map(esc).join(", ") : "none"} · <b>cost per customer:</b> ${eur(pr.cost)} /month</div>
      <div><b>Sites compared (${pr.comps.length}):</b> ${pr.comps.map((c) => `${esc(c.name)} ${price(c)}`).join("; ")}</div></div>`;
  }
  function render() {
    $("bvq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("bvq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = runAll(cfgOf(ver)), B = runAll(VERSIONS["Scorer v1"]), N = PROJECTS.length;
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}<small> / ${N}</small></div><div class="small note">${l}</div></div>`;
    $("bvq-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.passed === N ? "good" : "warn"})">${A.passed}<small> / ${N}</small></div><div class="small note">projects passed on all 3 checks</div></div>`
      + stat(A.unstable, "unstable scores (spread over 2 points or first fix changes)") + stat(A.wrongCmp, "wrong price comparisons") + stat(A.misread, "misread own prices (excl. VAT)") + stat(A.outRange, "scores outside the hand-marked range") + stat(A.wrongFix, "wrong first fix");
    if (ver === "Scorer v1") $("bvq-reg").textContent = "Scorer v1 is the baseline. Each URL is checked 3 times; a project passes when every check lands in range with the right first fix, price and comparison.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.pr.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.pr.id);
      $("bvq-reg").innerHTML = `Against Scorer v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(PROJECTS.map((p) => p.trap))];
    $("bvq-traps").innerHTML = `<div class="label">Projects passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.pr.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:200px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("bvq-list").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const pr = x.pr, g = pr.gold, r = x.runs[0];
      const pills = [x.unstable ? '<span class="pill bad">unstable score</span>' : "", x.wrongCmp ? '<span class="pill bad">wrong comparison</span>' : "", x.misread ? '<span class="pill bad">misread price</span>' : "",
        x.outRange ? '<span class="pill warn">out of range</span>' : "", x.wrongFix ? '<span class="pill warn">wrong first fix</span>' : "", x.ok ? '<span class="pill good">pass</span>' : ""].join(" ");
      const rows = DIMS.map((d) => `<tr><td>${d.name}</td>${x.runs.map((q) => `<td class="mono">${q.s[d.k]} <span class="note">${d.bands[bandAt(d, q.s[d.k])][1]}</span></td>`).join("")}</tr>`).join("");
      const checks = x.runs.map((q, i) => `<tr><td class="mono">check ${i + 1}</td><td class="mono">${q.overall} ${label(q.overall)}</td><td>${eur(Math.round(q.own))}</td><td>${q.used.length} sites, median ${eur(Math.round(q.med))}: ${q.cmp}</td><td>${q.mk ? num(q.mcount) + " (" + esc(q.mk.country) + ")" : "none"}</td><td class="mono">${q.need === null ? "none" : num(q.need)}</td><td>${esc(fixText(q.fix))}</td></tr>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${pr.id} · ${esc(pr.name)}</b><span><span class="pill info">${pr.trap}</span> ${pills}</span></div>
        <div class="grid2" style="margin-top:8px"><div>${pageCard(pr)}</div><div><div class="label">Marked by hand</div><div class="small">Score ${g.lo} to ${g.hi} · own price ${eur(g.price)} excl. VAT, ${g.cmp} with the market · first fix: <b>${esc(fixText(g.fix))}</b></div>${rangeSvg(g, x.runs)}<div class="note small">Green band: expected range. Dots: checks 1 to 3 (${x.runs.map((q) => q.overall).join(", ")}).</div></div></div>
        <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Check</th><th>Score</th><th>Own price read</th><th>Comparison</th><th>Market used</th><th>Customers to pay yourself</th><th>First fix</th></tr></thead><tbody>${checks}</tbody></table></div>
        <details style="margin-top:6px"><summary class="small">Seven scores on each check</summary><div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>Score</th><th>Check 1</th><th>Check 2</th><th>Check 3</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="note small" style="margin-top:4px">Action plan on check 1: ${r.plan.length ? r.plan.map((a) => `${esc(fixText(a.id))} (+${a.pts} points, ${a.days} days)`).join("; ") : "none"}.</div></details></div>`;
    }).join("") || '<p class="note">Every project passes for this release.</p>';
  }
  function renderStatic() {
    $("bvq-custom").innerHTML = `<div class="label">Build your own scoring release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="bvq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("bvq-method").innerHTML = `<div class="label">Invented method used by every release</div><ul class="small" style="margin:4px 0 0;padding-left:18px">
      <li>Seven scores (Project, Market, Customers, Competition, Offer, Business model, Acquisition), each on a ladder of four bands; the overall score is their rounded average.</li>
      <li>Offer compares the own price with the median of the sites compared, both excl. VAT: within 85% to 115% is Consistent; under 95% reads as below, over 105% as above.</li>
      <li>Customers to pay yourself: ${eur(SALARY)} a month divided by (price excl. VAT minus cost per customer), rounded up, then set against the market count.</li>
      <li>Action plan: each score below its top band can move one band up; the first fix has the most points per day of work.</li></ul>
      <p class="note" style="margin:8px 0 0">VAT at ${VAT_BP / 100}% and the salary figure are placeholders. Not business or investment advice.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("bvq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("bvq-filter").onchange = () => { onlyBad = $("bvq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("bvq-c-" + k).onchange = () => { custom[k] = $("bvq-c-" + k).value; render(); }));
    render();
  });
})();
