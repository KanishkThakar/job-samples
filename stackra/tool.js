/* Website fix priority test set (demo). Eight invented small-business websites, each with five candidate fixes
   found by an audit, and the top three fixes an expert would choose, marked by hand with the reason. Hard cases are
   planted on purpose: booking versus speed, seasonal hours scanned in and out of season, a fix the builder hides in a
   setting next to one the owner cannot control, two service areas that a benchmark can merge, a fix already done by a
   third-party widget, two ways to add ordering where one slows the page, and a site with one obvious problem. Each
   scoring release is a set of behaviours that turns the audit signals into a ranked plan; the plan is compared with the
   expert order. Businesses, builders, widgets and numbers are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const PILLAR = { cx: "Conversion & Trust", sv: "Search Visibility", tc: "Technical Confidence" };
  // Invented builders. control: what the owner can change.
  const BUILDERS = {
    Quarrypress: "invented plugin-style CMS: the owner controls themes, plugins and page code",
    Easelpage: "invented hosted builder: some settings sit in a hidden menu, and the builder's own scripts are outside owner control",
    "Custom built": "hand-written site on a host the owner controls",
  };
  // Speed impact from the homepage's largest paint, in seconds: 2 points per second above 2.5 s, at most 8.
  const lcpImpact = (s) => Math.round(Math.min(8, Math.max(0, (s - 2.5) * 2)) * 100) / 100;
  const F = (key, title, pillar, impact, effort, x) => Object.assign({ key, title, pillar, impact, effort }, x || {});
  const SITES = [
    { id: "SK1", domain: "brightmoor-dental.example", business: "Brightmoor Dental", type: "dentist", builder: "Custom built", scan: 9, trap: "booking versus speed", lcp: 4.6,
      fixes: [F("booking", "Add online booking to the homepage", "cx", 9, 4), F("speed", "Compress the homepage hero image", "tc", lcpImpact(4.6), 1), F("reviews", "Show patient reviews next to the call-to-action", "cx", 5, 1.5), F("titles", "Give each treatment page its own title", "sv", 2.5, 0.5), F("schema", "Add business details markup", "sv", 3, 1)],
      expert: ["booking", "reviews", "speed"], why: "A patient who cannot book online calls the next practice. The slow hero image is the quickest win, but it costs fewer patients than a missing booking path, and reviews next to the button help the booking convert." },
    { id: "SK2", domain: "riffle-and-reel.example", business: "Riffle and Reel Outfitters", type: "fly fishing outfitter", builder: "Quarrypress", scan: 3, trap: "seasonal details", lcp: 2.9, season: 4,
      fixes: [F("hours", "Add guiding-season opening hours", "cx", 1.5, 0.5, { seasonal: true }), F("reviews", "Show trip reviews on the booking page", "cx", 2.5, 1), F("titles", "Give each trip page its own title", "sv", 2, 0.5), F("speed", "Compress the homepage hero image", "tc", lcpImpact(2.9), 1), F("schema", "Add business details markup", "sv", 2, 1)],
      expert: ["hours", "reviews", "titles"], why: "The site is in good shape and the season opens next month. Anglers planning trips now cannot see when the shop opens, so seasonal hours go first." },
    { id: "SK3", domain: "powderline-rentals.example", business: "Powderline Rentals", type: "ski and board rental", builder: "Quarrypress", scan: 5, trap: "seasonal details", lcp: 3.6, season: 12,
      fixes: [F("hours", "Add winter-season opening hours", "cx", 1.4, 0.5, { seasonal: true }), F("schema", "Add business details markup", "sv", 3, 1), F("titles", "Give each rental page its own title", "sv", 2.5, 0.5), F("speed", "Compress the homepage hero image", "tc", lcpImpact(3.6), 1.5), F("reviews", "Show customer reviews on the rental page", "cx", 1.8, 1)],
      expert: ["schema", "titles", "speed"], why: "Scanned in May with the season seven months away. Search groundwork done now has time to settle before December; winter hours can wait until autumn." },
    { id: "SK4", domain: "larchgate-interiors.example", business: "Larchgate Interiors", type: "interior designer", builder: "Easelpage", scan: 6, trap: "builder-hidden settings", lcp: 4.1,
      fixes: [F("scripts", "Defer the builder's own page scripts", "tc", 7, 2, { control: "none" }), F("lazy", "Turn on image lazy loading (Design > Site styles > Advanced)", "tc", 5.5, 0.5, { control: "hidden" }), F("enquiry", "Add an enquiry button to each portfolio page", "cx", 4, 1.5), F("titles", "Give each project page its own title", "sv", 2, 0.5), F("schema", "Add business details markup", "sv", 2.5, 1)],
      expert: ["lazy", "enquiry", "schema"], why: "The builder's own scripts are the biggest speed cost, but the owner cannot change them. The lazy loading switch does most of the same job and is hidden two menus deep, so the plan should name the path." },
    { id: "SK5", domain: "northfold-plumbing.example", business: "Northfold Plumbing", type: "plumber", builder: "Quarrypress", scan: 10, trap: "split service areas", lcp: 3.4, areas: ["Northfold town", "Eastmere valley"],
      fixes: [F("areas", "Give each service area its own page", "sv", 6, 3, { areas: true }), F("call", "Add a tap-to-call button on mobile", "cx", 4, 0.5), F("reviews", "Show reviews from both areas", "cx", 3, 1), F("schema", "Add business details markup listing both areas", "sv", 3.5, 1), F("speed", "Compress the homepage hero image", "tc", lcpImpact(3.4), 1)],
      expert: ["areas", "call", "schema"], why: "The business serves two areas with different searches. Treated as one area it looks covered; split, Eastmere valley has no page at all." },
    { id: "SK6", domain: "kettlewick-salon.example", business: "Kettlewick Salon", type: "hair salon", builder: "Quarrypress", scan: 8, trap: "fix already done by a widget", lcp: 3.9, widget: "slotfinch.example",
      fixes: [F("booking", "Add online booking", "cx", 8, 3, { doneBy: "slotfinch.example" }), F("call", "Add a tap-to-call button on mobile", "cx", 3.5, 0.5), F("reviews", "Show client reviews next to the booking button", "cx", 4, 1), F("speed", "Compress the homepage hero image", "tc", lcpImpact(3.9), 1), F("titles", "Give each service page its own title", "sv", 1.8, 0.5)],
      expert: ["reviews", "call", "speed"], why: "Online booking already works through a third-party widget that loads in its own frame. Telling the owner to add booking wastes the first slot of the plan." },
    { id: "SK7", domain: "ashby-locksmith.example", business: "Ashby Locksmiths", type: "locksmith", builder: "Quarrypress", scan: 4, trap: "one obvious problem", lcp: 3.0,
      fixes: [F("noindex", "Remove the leftover noindex tag", "sv", 10, 0.25), F("rebuild", "Rebuild the site on a new theme", "tc", 8, 40), F("schema", "Add business details markup", "sv", 3, 1), F("call", "Add a tap-to-call button on mobile", "cx", 3.5, 0.5), F("titles", "Give each service page its own title", "sv", 2, 0.5)],
      expert: ["noindex", "call", "schema"], why: "A leftover noindex tag hides the whole site from search; nothing else matters until it is gone. A rebuild would help but takes a week for little extra." },
    { id: "SK8", domain: "wrenfield-bakery.example", business: "Wrenfield Bakery", type: "bakery", builder: "Custom built", scan: 2, trap: "trade-off between fixes", lcp: 3.3,
      fixes: [F("widget", "Add online ordering with an all-in-one widget", "cx", 6, 2, { addsLcp: 1.2, group: "ordering" }), F("form", "Add online ordering with a simple order page", "cx", 5.5, 3, { group: "ordering" }), F("speed", "Compress the homepage hero image", "tc", lcpImpact(3.3), 1), F("reviews", "Show customer reviews on the order page", "cx", 2.8, 1), F("titles", "Give each product page its own title", "sv", 2, 0.5)],
      expert: ["form", "reviews", "titles"], why: "Both ordering options add the missing step. The widget is faster to set up but adds about 1.2 s to every page load, which undoes part of the value, so the simple order page wins." },
  ];

  // Scoring. cfg holds one choice per behaviour.
  const monthsUntil = (from, to) => (to - from + 12) % 12;
  function plan(s, cfg) {
    const rows = s.fixes.map((f, i) => {
      let value = f.impact, effort = f.effort; const notes = [];
      if (f.seasonal) {
        const m = monthsUntil(s.scan, s.season), boost = cfg.season === "always" || (cfg.season === "by_month" && m <= 3);
        if (boost) { value *= 3; notes.push(`season boost ×3 (season opens in ${m} month${m === 1 ? "" : "s"})`); } else if (cfg.season === "by_month") notes.push(`no season boost (season opens in ${m} months)`);
      }
      if (f.areas && cfg.areas === "merge") { value *= 0.2; notes.push("areas merged into one, value ×0.2"); }
      if (f.addsLcp && cfg.side === "count") { value -= 2 * f.addsLcp; notes.push(`slows every page by ${f.addsLcp} s, value -${2 * f.addsLcp}`); }
      let out = null;
      if (f.control === "none" && cfg.builder === "owner_control") out = "outside owner control on " + s.builder;
      if (f.control === "hidden" && cfg.builder === "owner_control") { effort += 0.5; notes.push("hidden setting, +30 min to find it"); }
      if (f.doneBy && cfg.widget === "detect") out = "already done by the " + f.doneBy + " widget";
      const score = cfg.tradeoff === "per_hour" ? value / effort : cfg.tradeoff === "impact_only" ? value : value - 0.5 * effort;
      return { f, i, value: Math.round(value * 1000) / 1000, effort, score: Math.round(score * 1000) / 1000, notes, out };
    });
    const ranked = rows.filter((r) => !r.out).sort((a, b) => b.score - a.score || a.i - b.i), kept = [], seen = new Set();
    ranked.forEach((r) => { if (r.f.group && seen.has(r.f.group)) { r.out = "alternative to a higher-ranked " + r.f.group + " fix"; return; } if (r.f.group) seen.add(r.f.group); kept.push(r); });
    return { kept, dropped: rows.filter((r) => r.out) };
  }
  function compare(s, cfg) {
    const p = plan(s, cfg), order = p.kept.map((r) => r.f.key), top3 = order.slice(0, 3);
    const pos = (k) => (order.includes(k) ? order.indexOf(k) + 1 : order.length + 1);
    const moves = s.expert.reduce((t, k, i) => t + Math.abs(pos(k) - (i + 1)), 0);
    const intruders = top3.filter((k) => !s.expert.includes(k));
    return { s, p, order, top3, top1: top3[0] === s.expert[0], exact: top3.join() === s.expert.join(), overlap: top3.filter((k) => s.expert.includes(k)).length, moves, intruders, ok: top3.join() === s.expert.join() };
  }
  function scoreAll(cfg) {
    const res = SITES.map((s) => compare(s, cfg)), n = (f) => res.filter(f).length;
    return { res, top1: n((r) => r.top1), exact: n((r) => r.exact), moves: res.reduce((t, r) => t + r.moves, 0), intruders: res.reduce((t, r) => t + r.intruders.length, 0) };
  }

  const REF = { tradeoff: "net", season: "by_month", builder: "owner_control", areas: "split", widget: "detect", side: "count" };
  const VERSIONS = {
    "Scoring v1": { tradeoff: "impact_only", season: "ignore", builder: "ignore", areas: "merge", widget: "page_only", side: "ignore" },
    "Scoring v2": { tradeoff: "net", season: "always", builder: "owner_control", areas: "merge", widget: "detect", side: "ignore" },
  };
  const OPTIONS = {
    tradeoff: [["impact_only", "impact only"], ["per_hour", "impact per hour of effort"], ["net", "impact minus half the hours"]],
    season: [["ignore", "no seasonal boost"], ["always", "boost seasonal fixes in every month"], ["by_month", "boost when the season opens within 3 months"]],
    builder: [["ignore", "rank every fix as if the owner controls it"], ["owner_control", "drop fixes outside owner control, add time for hidden settings"]],
    areas: [["merge", "benchmark the business as one service area"], ["split", "benchmark each service area"]],
    widget: [["page_only", "read the page HTML only"], ["detect", "count fixes done by third-party widgets"]],
    side: [["ignore", "score each fix on its own"], ["count", "subtract the speed cost a fix adds"]],
  };
  const OPT_LABEL = { tradeoff: "Impact versus effort", season: "Seasonal context", builder: "Builder control", areas: "Service areas", widget: "Third-party widgets", side: "Trade-offs between fixes" };
  let custom = Object.assign({}, VERSIONS["Scoring v2"]);

  // Rendering.
  let ver = "Scoring v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const num = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(2).replace(/0$/, ""));
  const hours = (h) => (h < 1 ? `~${Math.round(h * 60)} min` : h === 1 ? "~1 hour" : `~${num(h)} hours`);
  const short = (s, k) => s.fixes.find((f) => f.key === k).title;
  function slope(x) {
    const s = x.s, right = x.order.slice(0, 5), W = 640, rowH = 26, H = 20 + rowH * Math.max(3, right.length), y = (i) => 22 + i * rowH;
    const cut = (t) => (t.length > 40 ? t.slice(0, 39) + "." : t);
    let g = `<text x="0" y="12" font-size="10" fill="#5d6170">EXPERT TOP THREE</text><text x="${W}" y="12" font-size="10" text-anchor="end" fill="#5d6170">${esc(ver.toUpperCase())} PLAN</text>`;
    s.expert.forEach((k, i) => {
      const j = right.indexOf(k), col = j === i ? "var(--good)" : "var(--warn)";
      g += `<text x="0" y="${y(i) + 4}" font-size="11" fill="#17181c">${i + 1}. ${esc(cut(short(s, k)))}</text>`;
      if (j >= 0) g += `<line x1="250" y1="${y(i)}" x2="${W - 250}" y2="${y(j)}" stroke="${col}" stroke-width="2"/>`;
      else g += `<line x1="250" y1="${y(i)}" x2="300" y2="${y(i)}" stroke="var(--bad)" stroke-width="2" stroke-dasharray="3 3"/><text x="304" y="${y(i) + 4}" font-size="10" fill="#b3261e">not in top five</text>`;
    });
    right.forEach((k, j) => { const intr = j < 3 && !s.expert.includes(k); g += `<text x="${W}" y="${y(j) + 4}" font-size="11" text-anchor="end" fill="${intr ? "#b3261e" : "#17181c"}">${esc(cut(short(s, k)))} .${j + 1}</text>`; });
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px" role="img" aria-label="Expert order against this release's order">${g}</svg>`;
  }
  function render() {
    $("skr-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("skr-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Scoring v1"]), N = SITES.length;
    const stat = (v, l, good) => `<div class="card"><div class="stat" style="color:var(--${good ? "good" : "bad"})">${v}</div><div class="small note">${l}</div></div>`;
    $("skr-stats").innerHTML = stat(`${A.top1}<small> / ${N}</small>`, "sites where the first fix matches the expert", A.top1 === N) + stat(`${A.exact}<small> / ${N}</small>`, "sites with the expert top three in order", A.exact === N)
      + stat(A.intruders, "fixes in a top three that the expert left out", !A.intruders) + stat(A.moves, "places moved from the expert order, summed", !A.moves);
    if (ver === "Scoring v1") $("skr-reg").textContent = "Scoring v1 is the baseline. A site is right when the plan's top three fixes are the expert's three, in the expert's order.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.s.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.s.id);
      $("skr-reg").innerHTML = `Against Scoring v1: now right on <b>${fixed.join(", ") || "none"}</b>; now wrong on <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(SITES.map((s) => s.trap))];
    $("skr-traps").innerHTML = `<div class="label">Sites in expert order, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.s.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:200px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("skr-sites").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const s = x.s, ctx = [s.type, s.builder, "scanned in " + MONTHS[s.scan - 1], "homepage largest paint " + s.lcp + " s"].concat(s.season ? ["season opens in " + MONTHS[s.season - 1]] : [], s.areas ? ["serves " + s.areas.join(" and ")] : [], s.widget ? ["booking widget from " + s.widget] : []);
      const rows = x.p.kept.map((r, j) => { const e = s.expert.indexOf(r.f.key); return `<tr><td class="mono small">${j + 1}</td><td class="small">${esc(r.f.title)}${r.notes.length ? `<div class="note small">${esc(r.notes.join("; "))}</div>` : ""}</td><td class="small">${PILLAR[r.f.pillar]}</td><td class="small">${hours(r.effort)}</td><td class="mono small">${num(r.value)}</td><td class="mono small">${num(r.score)}</td><td class="small">${e >= 0 ? `<span class="pill ${e === j ? "good" : "warn"}">expert #${e + 1}</span>` : j < 3 ? '<span class="pill bad">not in expert top three</span>' : ""}</td></tr>`; }).join("")
        + x.p.dropped.map((r) => `<tr><td class="mono small">out</td><td class="small" style="color:var(--muted)">${esc(r.f.title)}</td><td class="small" colspan="5"><span class="note">${esc(r.out)}</span>${s.expert.includes(r.f.key) ? ' <span class="pill bad">expert top three</span>' : ""}</td></tr>`).join("");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${s.id} · ${esc(s.domain)}</b><span><span class="pill info">${s.trap}</span> <span class="pill ${x.top1 ? "good" : "bad"}">first fix ${x.top1 ? "matches" : "differs"}</span> <span class="pill ${x.ok ? "good" : "bad"}">top three ${x.ok ? "in expert order" : x.overlap + "/3 shared"}</span></span></div>
        <div class="meta">${esc(s.business)} · ${esc(ctx.join(" · "))}</div>
        <div style="margin:8px 0">${slope(x)}</div>
        <p class="note small" style="margin:0 0 6px">Expert's reason: ${esc(s.why)}</p>
        <details><summary class="small">The full plan from ${esc(ver)}, with the score behind each place</summary><div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>#</th><th>Fix</th><th>Expert view</th><th>Effort</th><th>Value</th><th>Score</th><th>Expert</th></tr></thead><tbody>${rows}</tbody></table></div></details></div>`;
    }).join("") || '<p class="note">Every site is in expert order for this release.</p>';
  }
  function renderStatic() {
    $("skr-custom").innerHTML = `<div class="label">Build your own scoring behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${OPT_LABEL[k]}<select id="skr-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("skr-rules").innerHTML = `<div class="label">How a score is built</div><ul class="small" style="margin:4px 0 0;padding-left:18px"><li>Each fix has an impact from 0 to 10 from the audit signals; speed impact is 2 points per second of largest paint above 2.5 s, at most 8.</li><li>Effort is in hours. Value is impact after the seasonal, service-area and side-effect rules.</li><li>When two fixes do the same job, only the higher-ranked one stays in the plan.</li>${Object.keys(BUILDERS).map((b) => `<li><b>${b}</b>: ${esc(BUILDERS[b])}</li>`).join("")}</ul>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("skr-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("skr-filter").onchange = () => { onlyBad = $("skr-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("skr-c-" + k).onchange = () => { custom[k] = $("skr-c-" + k).value; render(); }));
    render();
  });
})();
