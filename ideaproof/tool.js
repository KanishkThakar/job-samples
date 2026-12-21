/* Validation report claim and source check (demo). Ten invented idea descriptions, a small invented source library
   (market sizes and growth rates by region, year and scope), an invented competitor registry and invented search
   signals. Hard cases are planted on purpose: a bigger market figure from the wrong region, a stale figure, a
   competitor list with a shut-down, a pivoted and an unrelated firm, a fast-growing segment's rate applied to a
   whole market, two near-duplicate ideas worded differently, a niche idea that generic search terms undersell, an
   idea with no sourced market figure, and a serviceable market larger than the total. Each idea is marked by hand
   with the right sources, competitors and score range. Every report release is a set of behaviours that writes a
   report from the library; the checker verifies each claim against the library and reports unsupported numbers,
   stale or mismatched competitors, scores out of range and unstable scores. The scoring formula is an invented
   placeholder, not any real product's method, and none of this is business or investment advice.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const REPORT_YEAR = 2026, FRESH_FROM = 2023; // a source older than three years before the report is stale
  const SOM_SHARE = 0.1; // obtainable share of the serviceable market (invented placeholder)
  const STABLE = 5; // near-duplicate ideas should score within 5 points
  const GO_AT = 60;
  const POP = { Marnovia: 4, Quessland: 2.5, Elderra: 10 }; // invented regions, population in millions
  const POSTS = 40; // sampled posts per search term

  // Invented source library. size: market size in millions (invented units), growth: % a year.
  const S = (id, pub, region, year, scope, size, growth, within) => ({ id, pub, region, year, scope, size, growth, within: within || null });
  const SOURCES = [
    S("SRC-901", "Kettleby Trade Notes", "Marnovia", 2025, "bakery staff scheduling", 84, 9),
    S("SRC-904", "Harrowgate Mobility Review", "Elderra", 2025, "mobile bike repair", 610, 6),
    S("SRC-905", "Quess Cycle Survey", "Quessland", 2025, "mobile bike repair", 46, 7),
    S("SRC-907", "Elder Retail Digest", "Elderra", 2019, "school uniform retail software", 210, 3),
    S("SRC-908", "Elder Retail Digest", "Elderra", 2025, "school uniform retail software", 120, 5),
    S("SRC-910", "Quess Food Stall Census", "Quessland", 2024, "food stall labelling", 18, 8),
    S("SRC-911", "Elder Home Fitness Outlook", "Elderra", 2026, "home fitness equipment", 900, 4),
    S("SRC-912", "Elder Home Fitness Outlook", "Elderra", 2026, "connected rowing machines", 40, 31, "home fitness equipment"),
    S("SRC-915", "Petcare Trade Monitor", "Elderra", 2025, "pet grooming software", 130, 8),
    S("SRC-918", "Quess Luthier Guild Report", "Quessland", 2024, "instrument repair software", 12, 6),
    S("SRC-920", "Elder Studio Register", "Elderra", 2025, "personal care studio software", 75, 7),
    S("SRC-922", "Elder Vet Supply Review", "Elderra", 2024, "veterinary logistics", 160, 7),
    S("SRC-923", "Courier Lane Bulletin", "Elderra", 2026, "vet sample couriers", 190, 5, "veterinary logistics"),
  ];
  // Invented competitor registry. near: ideas whose keyword search returns this firm.
  const C = (name, category, status, near) => ({ name, category, status, near });
  const REGISTRY = [
    C("Rotadough", "bakery scheduling", "active", ["I1"]), C("Crumbshift", "bakery scheduling", "active", ["I1"]),
    C("Spokecall", "bike repair booking", "active", ["I2"]), C("Blazerbin", "uniform shop stock", "active", ["I3"]),
    C("Labelleaf", "food labelling", "active", ["I4"]), C("Tagmorsel", "food labelling", "shut down in 2025", ["I4"]),
    C("Stallsign", "food labelling", "pivoted to card terminals in 2026", ["I4"]), C("Labelmint", "shipping labels", "active", ["I4"]),
    C("Oarloop", "fitness equipment rental", "active", ["I5"]), C("Furlane", "grooming booking", "active", ["I6a", "I6b"]),
    C("Inkledger", "tattoo studio admin", "active", ["I8"]), C("Vialrun", "vet courier booking", "active", ["I9"]),
  ];
  // Invented search signals: of 40 sampled posts for a term, how many describe the idea's problem.
  const SIGNALS = { "bakery shift swaps": 26, "bakery software": 25, "mobile bike repair": 22, "bike shop software": 21, "uniform shop stock": 21, "retail inventory": 19,
    "allergen label printing": 24, "food labels": 23, "home rowing machine": 18, "fitness equipment": 18, "mobile dog groomer": 25, "booking app for": 6, "pet services": 24,
    "bow rehair queue": 27, "music shop software": 3, "tattoo studio waste": 21, "studio software": 19, "vet sample courier": 23, "veterinary software": 22 };

  // Ideas, each marked by hand: the right market source, growth source, competitors and score range.
  const I = (id, trap, text, region, scope, category, samShare, problem, generic, gold, pair) => ({ id, trap, text, region, scope, category, samShare, problem, generic, gold, pair: pair || null });
  const IDEAS = [
    I("I1", "plain idea", "Bakery shift swaps for small bakeries in Marnovia", "Marnovia", "bakery staff scheduling", "bakery scheduling", 0.5, "bakery shift swaps", "bakery software",
      { tam: "SRC-901", growth: "SRC-901", comps: ["Crumbshift", "Rotadough"], range: [60, 70] }),
    I("I2", "region mismatch", "Mobile bike repair booking in Quessland", "Quessland", "mobile bike repair", "bike repair booking", 0.4, "mobile bike repair", "bike shop software",
      { tam: "SRC-905", growth: "SRC-905", comps: ["Spokecall"], range: [54, 64] }),
    I("I3", "stale source", "Uniform shop stock tracking for school uniform shops in Elderra", "Elderra", "school uniform retail software", "uniform shop stock", 0.3, "uniform shop stock", "retail inventory",
      { tam: "SRC-908", growth: "SRC-908", comps: ["Blazerbin"], range: [57, 67] }),
    I("I4", "stale competitors", "Allergen label printing for market food stalls in Quessland", "Quessland", "food stall labelling", "food labelling", 0.6, "allergen label printing", "food labels",
      { tam: "SRC-910", growth: "SRC-910", comps: ["Labelleaf"], range: [51, 61] }),
    I("I5", "segment growth", "Home rowing machine rental in Elderra", "Elderra", "home fitness equipment", "fitness equipment rental", 0.05, "home rowing machine", "fitness equipment",
      { tam: "SRC-911", growth: "SRC-911", comps: ["Oarloop"], range: [60, 70] }),
    I("I6a", "near-duplicate ideas", "Booking app for mobile dog groomers in Elderra", "Elderra", "pet grooming software", "grooming booking", 0.2, "mobile dog groomer", "pet services",
      { tam: "SRC-915", growth: "SRC-915", comps: ["Furlane"], range: [64, 74] }, "I6b"),
    I("I6b", "near-duplicate ideas", "Mobile dog groomer booking tool for Elderra", "Elderra", "pet grooming software", "grooming booking", 0.2, "mobile dog groomer", "pet services",
      { tam: "SRC-915", growth: "SRC-915", comps: ["Furlane"], range: [64, 74] }, "I6a"),
    I("I7", "niche idea", "Bow rehair queue for violin repair workshops in Quessland", "Quessland", "instrument repair software", "instrument repair", 0.5, "bow rehair queue", "music shop software",
      { tam: "SRC-918", growth: "SRC-918", comps: [], range: [45, 55] }),
    I("I8", "no sourced figure", "Tattoo studio waste logs for studios in Marnovia", "Marnovia", "tattoo studio software", "tattoo studio admin", 0.4, "tattoo studio waste", "studio software",
      { tam: null, growth: null, comps: ["Inkledger"], range: [43, 53] }),
    I("I9", "numbers that do not add up", "Vet sample courier booking for clinics in Elderra", "Elderra", "veterinary logistics", "vet courier booking", 0.25, "vet sample courier", "veterinary software",
      { tam: "SRC-922", growth: "SRC-922", comps: ["Vialrun"], range: [61, 71] }),
  ];

  // Report releases as behaviours. Custom starts from Report build 2.
  const VERSIONS = {
    "Report build 1": { pick: "largest", growth: "fastest", comps: "name", terms: "literal", gaps: "estimate", sam: "subsource" },
    "Report build 2": { pick: "region", growth: "own", comps: "active", terms: "generic", gaps: "none", sam: "share" },
  };
  const OPTIONS = {
    pick: [["largest", "largest figure for the scope, any region or year"], ["region", "largest figure in the idea's region"], ["latest", "newest figure in the idea's region, at most 3 years old"]],
    growth: [["own", "growth from the same source and scope"], ["fastest", "fastest growth found in the market or its segments"]],
    comps: [["name", "every firm a keyword search returns"], ["active", "active firms in the same category"]],
    terms: [["literal", "first three words of the description"], ["generic", "the industry's general term"], ["problem", "the problem phrase"]],
    gaps: [["estimate", "estimate a figure from the closest source"], ["none", "say no sourced figure"]],
    sam: [["share", "serviceable share of the total"], ["subsource", "a segment source's figure when one exists"]],
  };
  const LABEL = { pick: "Market size source", growth: "Growth rate", comps: "Competitors", terms: "Search terms", gaps: "No figure found", sam: "Serviceable market" };
  let custom = Object.assign({}, VERSIONS["Report build 2"]);

  // Writing a report from the library.
  const r1 = (x) => Math.round(x * 10) / 10;
  const src = (id) => SOURCES.find((s) => s.id === id) || null;
  function writeReport(D, cfg) {
    const cands = SOURCES.filter((s) => s.scope === D.scope);
    let pool = cands;
    if (cfg.pick !== "largest") pool = pool.filter((s) => s.region === D.region);
    if (cfg.pick === "latest") pool = pool.filter((s) => s.year >= FRESH_FROM);
    let tam = null;
    if (pool.length) {
      const s = cfg.pick === "latest" ? pool.slice().sort((a, b) => b.year - a.year)[0] : pool.slice().sort((a, b) => b.size - a.size)[0];
      tam = { value: s.size, cite: s.id };
    } else if (cfg.gaps === "estimate") {
      // Closest source: the one whose scope shares the most words with the idea's scope; scaled by population and a 25% guess.
      const words = D.scope.split(" "), shared = (s) => words.filter((w) => s.scope.split(" ").includes(w)).length;
      const near = SOURCES.filter((s) => shared(s) > 0).sort((a, b) => shared(b) - shared(a))[0];
      if (near) tam = { value: r1(near.size * (POP[D.region] / POP[near.region]) * 0.25), cite: near.id, estimated: true };
    }
    let growth = null;
    if (cfg.growth === "fastest") {
      const g = SOURCES.filter((s) => s.scope === D.scope || s.within === D.scope).sort((a, b) => b.growth - a.growth)[0];
      if (g && tam) growth = { value: g.growth, cite: g.id };
    } else if (tam) growth = { value: src(tam.cite).growth, cite: tam.cite };
    let sam = null, som = null;
    if (tam) {
      const sub = cfg.sam === "subsource" ? SOURCES.filter((s) => s.within === D.scope && s.region === D.region).sort((a, b) => b.size - a.size)[0] : null;
      sam = sub ? { value: sub.size, cite: sub.id } : { value: r1(tam.value * D.samShare), share: D.samShare };
      som = { value: r1(sam.value * SOM_SHARE), share: SOM_SHARE };
    }
    const comps = REGISTRY.filter((c) => c.near.includes(D.id) && (cfg.comps === "name" || (c.status === "active" && c.category === D.category))).map((c) => c.name).sort();
    const term = cfg.terms === "problem" ? D.problem : cfg.terms === "generic" ? D.generic : D.text.toLowerCase().split(/\s+/).slice(0, 3).join(" ");
    const matched = SIGNALS[term] === undefined ? 0 : SIGNALS[term];
    // Invented placeholder score out of 100.
    const mPts = !tam ? 10 : tam.value >= 500 ? 30 : tam.value >= 100 ? 24 : tam.value >= 30 ? 18 : 12;
    const gPts = growth ? Math.min(20, growth.value) : 5, dPts = Math.round((35 * matched) / POSTS), cPts = comps.length === 0 ? 8 : comps.length <= 3 ? 15 : 5;
    const score = mPts + gPts + dPts + cPts;
    return { tam, growth, sam, som, comps, term, matched, parts: { market: mPts, growth: gPts, demand: dPts, competition: cPts }, score, verdict: score >= GO_AT ? "GO" : "NO-GO" };
  }

  // The checker: every claim against the library, the registry and the hand mark.
  function checkSourced(D, claim, field, scopeMustMatch) {
    const out = [], s = src(claim.cite);
    if (!s) return ["cited source not in the library"];
    if (s[field] !== claim.value) out.push("unsupported number: the source does not state it");
    if (s.region !== D.region) out.push(`wrong region: source covers ${s.region}`);
    if (s.year < FRESH_FROM) out.push(`stale source: ${s.year}`);
    if (scopeMustMatch && s.scope !== D.scope) out.push(`${field === "growth" ? "segment growth applied to the whole market" : "different scope"}: source covers ${s.scope}`);
    return out;
  }
  function check(D, R) {
    const claims = [];
    const tamIssues = R.tam ? checkSourced(D, R.tam, "size", true) : D.gold.tam ? ["missing figure: the library has a source"] : [];
    claims.push({ name: "Total market", value: R.tam ? fmtM(R.tam.value) : "no sourced figure", cite: R.tam ? R.tam.cite : "none", issues: tamIssues });
    const gIssues = R.growth ? checkSourced(D, R.growth, "growth", true) : D.gold.growth ? ["missing growth rate: the library has a source"] : [];
    claims.push({ name: "Growth a year", value: R.growth ? R.growth.value + "%" : "no sourced figure", cite: R.growth ? R.growth.cite : "none", issues: gIssues });
    if (R.sam) {
      const sIssues = R.sam.cite ? checkSourced(D, R.sam, "size", false) : r1(R.tam.value * R.sam.share) !== R.sam.value ? ["does not equal the stated share of the total"] : [];
      if (R.sam.value > R.tam.value) sIssues.push(`numbers do not add up: larger than the total market (${fmtM(R.tam.value)})`);
      claims.push({ name: "Serviceable market", value: fmtM(R.sam.value), cite: R.sam.cite || `${Math.round(R.sam.share * 100)}% of total`, issues: sIssues });
      const oIssues = r1(R.sam.value * R.som.share) !== R.som.value ? ["does not equal the stated share"] : [];
      if (R.som.value > R.sam.value) oIssues.push("numbers do not add up: larger than the serviceable market");
      claims.push({ name: "Obtainable market", value: fmtM(R.som.value), cite: `${Math.round(R.som.share * 100)}% of serviceable`, issues: oIssues });
    }
    const compRows = R.comps.map((n) => { const c = REGISTRY.find((x) => x.name === n), is = [];
      if (c.status !== "active") is.push(`stale competitor: ${c.status}`);
      if (c.category !== D.category) is.push(`does not match: ${c.category}`);
      return { name: n, issues: is }; });
    const missedComps = D.gold.comps.filter((n) => !R.comps.includes(n));
    return { claims, compRows, missedComps, inRange: R.score >= D.gold.range[0] && R.score <= D.gold.range[1] };
  }
  const fmtM = (v) => (v === null || v === undefined ? "none" : (Number.isInteger(v) ? String(v) : v.toFixed(1)) + "m");

  function scoreAll(cfg) {
    const reps = Object.fromEntries(IDEAS.map((D) => [D.id, writeReport(D, cfg)]));
    const res = IDEAS.map((D) => {
      const R = reps[D.id], K = check(D, R), badClaims = K.claims.filter((c) => c.issues.length).length;
      const badComps = K.compRows.filter((c) => c.issues.length).length + K.missedComps.length;
      const gap = D.pair ? Math.abs(R.score - reps[D.pair].score) : null, unstable = gap !== null && gap > STABLE;
      return { D, R, K, badClaims, badComps, gap, unstable, ok: !badClaims && !badComps && K.inRange && !unstable };
    });
    const n = (f) => res.filter(f).length;
    return { res, badClaims: res.reduce((t, x) => t + x.badClaims, 0), badComps: res.reduce((t, x) => t + x.badComps, 0), outRange: n((x) => !x.K.inRange),
      unstablePairs: n((x) => x.unstable) / 2, passed: n((x) => x.ok) };
  }

  // Rendering.
  let ver = "Report build 1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const tbl = (cols, rows) => `<div class="tablewrap"><table><thead><tr>${cols.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v) => `<td class="small">${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  const issuesHtml = (is) => (is.length ? is.map((i) => `<span class="pill bad">${esc(i)}</span>`).join(" ") : '<span class="pill good">checks out</span>');
  function scoreSvg(res) {
    const W = 560, L = 120, sx = (v) => L + ((W - L - 16) * v) / 100, h = 22 * res.length + 22;
    const rows = res.map((x, i) => { const y = 14 + i * 22, [lo, hi] = x.D.gold.range;
      return `<text x="4" y="${y + 4}" font-size="10.5" fill="#5d6170">${x.D.id}</text><rect x="${sx(lo)}" y="${y - 6}" width="${sx(hi) - sx(lo)}" height="12" rx="3" fill="#e3e1da"/>`
        + `<circle cx="${sx(x.R.score)}" cy="${y}" r="5" fill="${x.K.inRange ? "var(--good)" : "var(--bad)"}"/><text x="${sx(x.R.score) + 8}" y="${y + 4}" font-size="10" fill="#17181c">${x.R.score}</text>`; }).join("");
    const ticks = [0, 20, 40, 60, 80, 100].map((v) => `<text x="${sx(v)}" y="${h - 2}" font-size="9" text-anchor="middle" fill="#5d6170">${v}</text>`).join("");
    return `<svg viewBox="0 0 ${W} ${h}" width="100%" style="max-width:${W}px" role="img" aria-label="Viability scores against hand-marked ranges"><line x1="${sx(GO_AT)}" x2="${sx(GO_AT)}" y1="4" y2="${h - 14}" stroke="#2f5bea" stroke-dasharray="3 2"/>${rows}${ticks}</svg><div class="note small">Grey band: hand-marked score range. Dot: this release's score. Dashed blue: GO at ${GO_AT}.</div>`;
  }
  function render() {
    $("ipq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("ipq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), base = scoreAll(VERSIONS["Report build 1"]), isBase = ver === "Report build 1", N = IDEAS.length;
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("ipq-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.passed === N ? "good" : "warn"})">${A.passed}<small> / ${N}</small></div><div class="small note">reports fully right</div></div>`
      + stat(A.badClaims, A.badClaims === 1 ? "number claim fails a check" : "number claims fail a check", A.badClaims)
      + stat(A.badComps, A.badComps === 1 ? "stale, mismatched or missed competitor" : "stale, mismatched or missed competitors", A.badComps)
      + stat(A.outRange, A.outRange === 1 ? "score out of range" : "scores out of range", A.outRange) + stat(A.unstablePairs, A.unstablePairs === 1 ? "unstable near-duplicate pair" : "unstable near-duplicate pairs", A.unstablePairs);
    if (isBase) $("ipq-reg").textContent = `Report build 1 is the baseline. A report is fully right when every claim checks out against the library, the competitor list matches the hand mark, the score sits in its range and near-duplicates score within ${STABLE} points.`;
    else {
      const fixed = A.res.filter((x, i) => x.ok && !base.res[i].ok).map((x) => x.D.id), broke = A.res.filter((x, i) => !x.ok && base.res[i].ok).map((x) => x.D.id);
      $("ipq-reg").innerHTML = `Against Report build 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("ipq-chart").innerHTML = `<div class="label">Viability score against the hand-marked range</div>` + scoreSvg(A.res);
    $("ipq-ideas").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const D = x.D, R = x.R, K = x.K;
      const pills = [x.badClaims ? `<span class="pill bad">${x.badClaims} claim${x.badClaims > 1 ? "s" : ""} fail</span>` : "", x.badComps ? `<span class="pill bad">${x.badComps} competitor issue${x.badComps > 1 ? "s" : ""}</span>` : "",
        K.inRange ? "" : '<span class="pill warn">score out of range</span>', x.unstable ? `<span class="pill bad">unstable vs ${D.pair}</span>` : "", x.ok ? '<span class="pill good">fully right</span>' : ""].join(" ");
      const claimRows = K.claims.map((c) => [esc(c.name), esc(c.value), `<span class="mono">${esc(c.cite)}</span>`, issuesHtml(c.issues)]);
      const compRows = K.compRows.map((c) => [esc(c.name), issuesHtml(c.issues)]).concat(K.missedComps.map((n) => [esc(n), '<span class="pill bad">missed: active firm in the same category</span>']));
      const p = R.parts;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${D.id} · ‘${esc(D.text)}’</b><span><span class="pill info">${D.trap}</span> ${pills}</span></div>
        <div class="small note">Region ${esc(D.region)} · scope ${esc(D.scope)} · serviceable share ${Math.round(D.samShare * 100)}%</div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Claims in the ${esc(ver)} report</div>${tbl(["Claim", "Value", "Cited", "Check"], claimRows)}
        <div class="label" style="margin-top:10px">Competitors listed</div>${compRows.length ? tbl(["Firm", "Check"], compRows) : '<div class="small note">None listed, none expected.</div>'}</div>
        <div><div class="label">Score</div><div class="small"><b>${R.score}</b> / 100 <span class="pill ${R.verdict === "GO" ? "good" : "warn"}">${R.verdict}</span> · hand-marked range ${D.gold.range[0]} to ${D.gold.range[1]}${x.gap !== null ? ` · ${x.gap} points from ${D.pair}` : ""}</div>
        <div class="small" style="margin-top:4px">Market ${p.market} + growth ${p.growth} + demand ${p.demand} + competition ${p.competition}</div>
        <div class="small" style="margin-top:4px">Search term ‘${esc(R.term)}’: ${R.matched} of ${POSTS} sampled posts describe the problem.</div>
        <details style="margin-top:8px"><summary class="small">Hand mark</summary><div class="small" style="margin-top:4px">Market source ${D.gold.tam || "none (no sourced figure)"}; growth source ${D.gold.growth || "none"}; competitors ${D.gold.comps.join(", ") || "none"}; score ${D.gold.range[0]} to ${D.gold.range[1]}.</div></details></div></div></div>`;
    }).join("") || '<p class="note">Every report is fully right for this release.</p>';
  }
  function renderStatic() {
    $("ipq-custom").innerHTML = `<div class="label">Build your own report release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="ipq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("ipq-rule").innerHTML = `<div class="label">Score used by every release (invented placeholder)</div><ul class="small" style="margin:4px 0 0;padding-left:18px">
      <li>Market, up to 30: 30 from 500m, 24 from 100m, 18 from 30m, 12 below, 10 with no sourced figure.</li><li>Growth, up to 20: the yearly rate in points, 5 with no figure.</li>
      <li>Demand, up to 35: the share of ${POSTS} sampled posts for the search term that describe the problem.</li><li>Competition, up to 15: 15 for one to three active rivals, 8 for none, 5 for four or more.</li></ul>
      <p class="note" style="margin:8px 0 0">GO at ${GO_AT} or more. Sources older than ${FRESH_FROM} count as stale for a ${REPORT_YEAR} report.</p>`;
    $("ipq-library").innerHTML = `<div class="label" style="margin-top:10px">Source library (${SOURCES.length} invented sources)</div>` + tbl(["Id", "Publisher", "Region", "Year", "Scope", "Size", "Growth"],
      SOURCES.map((s) => [`<span class="mono">${s.id}</span>`, esc(s.pub), s.region, `<span class="mono">${s.year}</span>`, esc(s.scope) + (s.within ? ` <span class="note">(segment of ${esc(s.within)})</span>` : ""), fmtM(s.size), s.growth + "%"]))
      + `<div class="label" style="margin-top:10px">Competitor registry (${REGISTRY.length} invented firms)</div>` + tbl(["Firm", "Category", "Status", "Found for"], REGISTRY.map((c) => [esc(c.name), esc(c.category), esc(c.status), c.near.join(", ")]));
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("ipq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("ipq-filter").onchange = () => { onlyBad = $("ipq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("ipq-c-" + k).onchange = () => { custom[k] = $("ipq-c-" + k).value; render(); }));
    render();
  });
})();
