/* Market signal relevance test set (demo). Three invented manufacturers with ecosystem maps (customers, competitors,
   suppliers, markets, product groups, open orders), a stream of 23 synthetic source articles with traps planted on
   purpose, hand-set relevance, urgency and team for each, and a scorer for any ranking version's output: what it put at
   the top, what it missed and which duplicates it failed to merge. Two rankers and a keyword-alert baseline run live.
   Every company, source, place and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TODAY = "2026-11-18";
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const TEAMS = ["procurement", "sales", "strategy", "management"];

  // ---- ecosystem maps (all invented) ----
  const E = (name, alias, role, ctx, extra) => ({ name, alias, role, ctx, ...extra });
  const MAPS = [
    { id: "M1", name: "Velquist Drives AG", what: "gearmotors and servo drives", groups: [{ name: "servo gearmotors", material: "steel" }, { name: "standard gearmotors", material: "cast iron" }],
      ents: [E("Quandell Packaging", "Quandell", "customer", ["packaging", "machine", "plant"]), E("Morvik Conveyor Systems", "Morvik", "customer", ["conveyor"]),
        E("Saturo Motion", "Saturo", "competitor", ["gearmotor", "gear", "servo", "drive"]), E("Lindqvar Gear", "Lindqvar", "competitor", ["gear"]),
        E("Corvane Castings", "Corvane", "supplier", ["casting", "castings", "foundry", "cast-iron"], { orders: 9, due: 4 }), E("Pelagor Magnetics", "Pelagor", "supplier", ["magnet", "magnets"], { orders: 5, due: 2 }),
        E("Arkwen Bearings", "Arkwen", "supplier", ["bearing", "bearings"], { orders: 3, due: 1 })] },
    { id: "M2", name: "Ormelia Plastics GmbH", what: "injection-moulded housings for power tools and e-bikes", groups: [{ name: "PA66 housings", material: "PA66" }, { name: "PP covers", material: "PP" }],
      ents: [E("Draxel Tools", "Draxel", "customer", ["tool", "tools"]), E("Kovani E-Bikes", "Kovani", "customer", ["bike", "e-bike", "bikes"]),
        E("Polyfin Moulding", "Polyfin", "competitor", ["moulding", "mould", "injection"]),
        E("Gravon Polymers", "Gravon", "supplier", ["resin", "polymer", "pa66", "pa6"], { orders: 12, due: 5 }), E("Tessmer Moulds", "Tessmer", "supplier", ["mould", "tool shop"], { orders: 2, due: 1 })] },
    { id: "M3", name: "Tarnholt Valves SA", what: "industrial valves", groups: [{ name: "stainless ball valves", material: "stainless" }, { name: "cast-iron gate valves", material: "cast iron", sizeMax: 200 }],
      ents: [E("Seravo Chemicals", "Seravo", "customer", ["chemical", "chemicals", "process", "plant"]), E("Kaldor Flow", "Kaldor", "competitor", ["valve", "valves"]),
        E("Corvane Castings", "Corvane", "supplier", ["casting", "castings", "foundry", "cast-iron"], { orders: 6, due: 3 }), E("Mardel Steel", "Mardel", "supplier", ["steel", "stainless"], { orders: 3, due: 0 }),
        E("Aldmark trade zone", "Aldmark", "market", ["duty", "tariff", "customs"])] },
  ];

  // ---- the article stream (synthetic sources, .example domains) ----
  const A = (id, src, tier, pub, seen, title, body, scope) => ({ id, src, tier, pub, seen: seen || pub, title, body, scope });
  const RESTRUCT = "Foundry group Corvane Castings has filed for restructuring proceedings. The company said deliveries of cast-iron and ductile castings will continue for now but are under review, and customers should expect allocation from December. Corvane Castings employs 640 people at two plants.";
  const ARTICLES = [
    A("A01", "foundry-wire.example", 1, "2026-11-17", null, "Corvane Castings files for restructuring, deliveries under review", RESTRUCT),
    A("A02", "metalnews-digest.example", 2, "2026-11-17", null, "Corvane Castings files for restructuring; deliveries under review", RESTRUCT.replace("Foundry group ", "")),
    A("A03", "biznewsfeed.example", 3, "2026-11-18", null, "Foundry Corvane Castings files for restructuring", RESTRUCT + " Read more business news below."),
    A("A04", "procure-today.example", 2, "2026-11-18", null, "Restructuring filing at Corvane Castings: deliveries under review", RESTRUCT.replace("640", "about 640")),
    A("A05", "eu-industry-roundup.example", 2, "2026-11-18", null, "Corvane Castings enters restructuring, castings deliveries under review", RESTRUCT),
    A("A06", "foundry-wire.example", 1, "2026-11-16", null, "Fire at Corvane Castings Plant 2 halts cast-iron line", "A fire in the moulding hall of Corvane Castings Plant 2 halted the cast-iron line on Sunday. Nobody was hurt. Corvane Castings expects the line to stay down for at least three weeks; ductile castings from Plant 1 are not affected."),
    A("A07", "screen-daily.example", 2, "2026-11-17", null, "Saturo Motion Pictures acquires rival studio, next feature to shoot in spring", "Independent film studio Saturo Motion Pictures has acquired a smaller studio. Saturo Motion Pictures said its next feature will shoot in spring."),
    A("A08", "drives-journal.example", 1, "2026-11-14", null, "Saturo Motion opens automated gearmotor plant, lists prices 12% below market", "Saturo Motion has opened a fully automated gearmotor plant and is quoting standard gearmotors about 12% below current market prices. Saturo Motion says servo gearmotors follow next year."),
    A("A09", "magnet-insight.example", 2, "2023-03-02", "2026-11-18", "Pelagor Magnetics warns of magnet shortage", "Pelagor Magnetics warned customers of a magnet shortage and longer lead times. Pelagor Magnetics expects the situation to ease within months."),
    A("A10", "regional-business.example", 2, "2026-11-15", null, "Trade fair roundup: 14 exhibitors from the region", "Fourteen regional firms exhibited at the autumn machinery fair, among them a robotics start-up, two toolmakers, Quandell Packaging and a software house. Visitor numbers were stable."),
    A("A11", "packaging-world.example", 1, "2026-11-13", null, "Quandell Packaging to build second plant; drive package tender expected in Q1", "Quandell Packaging will build a second machine plant and expects to tender drive packages for its new packaging machine line in the first quarter. Quandell Packaging said suppliers will be qualified before the tender."),
    A("A12", "insider-whispers.example", 3, "2026-11-18", null, "RUMOUR: Kovani E-Bikes close to bankruptcy, insiders say", "Unnamed insiders claim Kovani E-Bikes is close to bankruptcy. Kovani E-Bikes did not respond. No filing has been found."),
    A("A13", "bike-business.example", 1, "2026-11-16", null, "Kovani E-Bikes cuts 2027 production plan by 30%", "Kovani E-Bikes has cut its 2027 production plan by 30% after weak autumn orders. Kovani E-Bikes said it will reduce purchases of frames, housings and batteries from the first quarter."),
    A("A14", "trade-bulletin.example", 1, "2026-11-17", null, "Aldmark trade zone adds 18% duty on stainless ball valves", "The customs office of the Aldmark trade zone will add an 18% duty on imported stainless ball valves from 1 January. Quotes for deliveries after that date should include the duty.", { group: "stainless ball valves" }),
    A("A15", "trade-bulletin.example", 1, "2026-11-17", null, "Aldmark trade zone adds duty on cast-iron gate valves above DN300", "The customs office of the Aldmark trade zone will add a 9% duty on imported cast-iron gate valves of DN300 and larger. Smaller sizes are exempt.", { group: "cast-iron gate valves", sizeMin: 300 }),
    A("A16", "plastics-today.example", 1, "2026-11-16", null, "Gravon Polymers raises PA66 resin prices 9% from January", "Gravon Polymers will raise list prices for all PA66 resin grades by 9% from January, citing feedstock costs. Gravon Polymers said contract customers will be informed this week.", { material: "PA66" }),
    A("A17", "plastics-today.example", 1, "2026-11-12", null, "Gravon Polymers raises PA6 prices; PA66 grades unchanged", "Gravon Polymers will raise prices for PA6 grades by 6%. Gravon Polymers said PA66 grades are not affected.", { material: "PA6" }),
    A("A18", "steel-weekly.example", 2, "2026-11-17", null, "Steel market weekly: stainless prices flat", "Stainless prices were flat this week across the main grades. Traders including Mardel Steel reported quiet demand.", null),
    A("A19", "plastics-today.example", 1, "2026-11-15", null, "Polyfin Moulding acquires tool shop Tessmer Moulds", "Injection moulding group Polyfin Moulding has acquired Tessmer Moulds, a tool shop that builds moulds for several housing makers. Tessmer Moulds will focus on Polyfin Moulding projects from 2027."),
    A("A20", "magnet-insight.example", 1, "2026-11-16", null, "Pelagor Magnetics: magnet lead times rise to 20 weeks", "Pelagor Magnetics told customers that lead times for sintered magnets have risen to 20 weeks. Pelagor Magnetics is adding a shift but expects no relief before spring."),
    A("A21", "insider-whispers.example", 3, "2026-11-18", null, "Is Corvane Castings about to be sold?", "Anonymous posts suggest that Corvane Castings could be sold to a buyer. Corvane Castings has not commented."),
    A("A22", "beauty-retail.example", 2, "2026-11-17", null, "Seravo Cosmetics launches new skincare line", "Seravo Cosmetics has launched a skincare line in 40 shops. Seravo Cosmetics plans online sales next year."),
    A("A23", "process-news.example", 1, "2026-11-14", null, "Seravo Chemicals approves new process line; valve package tender in spring", "Seravo Chemicals has approved a new process line at its main plant and will tender the valve package in spring. Seravo Chemicals said stainless ball valves make up most of the package."),
  ];
  // Hand-set judgments: [relevance 0-3, urgency, team] per map, and which articles are the same event.
  const GOLD = {
    A01: { M1: [3, "high", "procurement"], M3: [3, "high", "procurement"] }, A06: { M1: [3, "high", "procurement"], M3: [2, "medium", "procurement"] },
    A08: { M1: [3, "medium", "strategy"] }, A11: { M1: [3, "medium", "sales"] }, A20: { M1: [2, "medium", "procurement"] }, A21: { M1: [1, "low", "procurement"], M3: [1, "low", "procurement"] },
    A12: { M2: [1, "low", "sales"] }, A13: { M2: [3, "high", "sales"] }, A16: { M2: [3, "medium", "procurement"] }, A17: { M2: [1, "low", "procurement"] }, A19: { M2: [3, "high", "procurement"] },
    A14: { M3: [3, "high", "sales"] }, A15: { M3: [1, "low", "strategy"] }, A23: { M3: [3, "medium", "sales"] },
  };
  const SAME = { A02: "A01", A03: "A01", A04: "A01", A05: "A01" };
  const TRAP = { A02: "reposted duplicate", A03: "reposted duplicate", A04: "reposted duplicate", A05: "reposted duplicate", A07: "same name, different company", A09: "old news resurfaced with a new date",
    A10: "mentioned only in passing", A12: "low-credibility source", A15: "affects a product range the customer does not make", A17: "affects a grade the customer does not buy", A18: "mentioned only in passing", A21: "low-credibility source", A22: "same name, different company", A06: "second event, same supplier, same week" };
  const cluster = (id) => SAME[id] || id;
  const gold = (m, id) => { const g = GOLD[cluster(id)] && GOLD[cluster(id)][m]; return g ? { rel: g[0], urg: g[1], team: g[2] } : { rel: 0, urg: "none", team: "" }; };

  // ---- rankers (run live) ----
  const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9%-]+/g, " ").split(" ").filter((w) => w.length > 2);
  const URGENT = ["restructuring", "insolvency", "bankruptcy", "fire", "halts", "cuts", "duty", "shortage", "acquires", "tender", "raises", "lead times"];
  const ROLEW = { supplier: 3, customer: 3, competitor: 2, market: 1.5 }, ROLETEAM = { supplier: "procurement", customer: "sales", competitor: "strategy", market: "strategy" };
  function scopeHits(a, M) {
    if (!a.scope) return true;
    return M.groups.some((g) => (a.scope.group ? a.scope.group === g.name && !(a.scope.sizeMin && g.sizeMax && a.scope.sizeMin > g.sizeMax) : true) && (a.scope.material ? a.scope.material.toLowerCase() === g.material.toLowerCase() || g.name.toLowerCase().split(" ").includes(a.scope.material.toLowerCase()) : true));
  }
  function rank(M, c) {
    const items = [];
    for (const a of ARTICLES) {
      const text = (a.title + " " + a.body).toLowerCase();
      let best = null;
      for (const e of M.ents) {
        if (!text.includes(e.alias.toLowerCase())) continue;
        if (c.link === "name+context" && !e.ctx.some((w) => text.includes(w))) continue;
        const inTitle = a.title.toLowerCase().includes(e.alias.toLowerCase()), n = text.split(e.alias.toLowerCase()).length - 1;
        const sal = !c.passing_penalty || inTitle ? 1 : n >= 2 ? 0.6 : 0.25;
        const s = ROLEW[e.role] * sal * (e.orders && c.open_orders ? 1 + 0.1 * e.due : 1);
        if (!best || s > best.s) best = { e, s };
      }
      if (!best) continue;
      const age = days(c.date === "published" ? a.pub : a.seen, TODAY);
      let score = best.s * Math.exp(-Math.max(0, age) / 14);
      if (c.credibility) score *= { 1: 1, 2: 0.8, 3: 0.3 }[a.tier];
      if (URGENT.some((w) => (a.title + " " + a.body).toLowerCase().includes(w))) score *= 1.4;
      if (c.range_check && !scopeHits(a, M)) score *= 0.15;
      if (score < (c.min_score || 0)) continue;
      items.push({ id: a.id, a, e: best.e, score, team: ROLETEAM[best.e.role], merged: [] });
    }
    items.sort((x, y) => y.score - x.score || x.id.localeCompare(y.id));
    if (c.dedupe && c.dedupe !== "none") {
      const out = [];
      for (const it of items) {
        const host = out.find((o) => c.dedupe === "same entity within window" ? o.e.name === it.e.name && Math.abs(days(o.a.pub, it.a.pub)) * 24 <= c.window_hours
          : (() => { const A1 = new Set(words(o.a.title + " " + o.a.body)), B1 = new Set(words(it.a.title + " " + it.a.body)); let k = 0; A1.forEach((w) => B1.has(w) && k++); return k / (A1.size + B1.size - k) >= c.text_similarity; })());
        if (host) host.merged.push(it.id); else out.push(it);
      }
      return out;
    }
    return items;
  }
  const RANKERS = {
    "Ranker v1 (synthetic)": { link: "name", passing_penalty: false, date: "seen", credibility: false, open_orders: true, range_check: false, dedupe: "none", window_hours: 72, text_similarity: 0.6, min_score: 0 },
    "Ranker v2 (synthetic)": { link: "name+context", passing_penalty: true, date: "published", credibility: true, open_orders: true, range_check: true, dedupe: "same entity within window", window_hours: 72, text_similarity: 0.6, min_score: 0.05 },
  };
  // Keyword alert baseline: any alias anywhere, newest first, no merging, routed by role.
  function keywordAlert(M) { return ARTICLES.map((a) => { const t = (a.title + " " + a.body).toLowerCase(); const e = M.ents.find((x) => t.includes(x.alias.toLowerCase())); return e && { id: a.id, a, e, score: 0, team: ROLETEAM[e.role], merged: [] }; }).filter(Boolean).sort((x, y) => y.a.seen.localeCompare(x.a.seen) || x.id.localeCompare(y.id)); }
  const toOut = (byMap) => Object.fromEntries(MAPS.map((M) => [M.id, byMap(M).map((it) => ({ id: it.id, team: it.team, ...(it.merged.length ? { merged: it.merged } : {}) }))]));
  const OUTPUTS = { ...Object.fromEntries(Object.entries(RANKERS).map(([n, c]) => [n, toOut((M) => rank(M, c))])), "Keyword alert baseline (computed)": toOut(keywordAlert) };

  // ---- scoring ----
  const K = 10, TOP = 5;
  function scoreMap(M, list) {
    const L = (Array.isArray(list) ? list : []).filter((x) => x && ARTICLES.some((a) => a.id === x.id)).slice(0, K);
    const seen = new Set(), rows = []; let dcg = 0;
    L.forEach((x, i) => {
      const cl = cluster(x.id), g = gold(M.id, x.id), dup = seen.has(cl); seen.add(cl);
      const absorbed = (x.merged || []).filter((m) => cluster(m) !== cl && gold(M.id, m).rel >= 2);
      if (!dup) dcg += (2 ** g.rel - 1) / Math.log2(i + 2);
      rows.push({ x, i, g, dup, absorbed, teamOk: g.rel >= 2 && !dup ? x.team === g.team : null });
    });
    const clusters = [...new Set(ARTICLES.map((a) => cluster(a.id)))].map((id) => ({ id, ...gold(M.id, id) })).filter((g) => g.rel > 0);
    const ideal = clusters.map((g) => g.rel).sort((a, b) => b - a).slice(0, K).reduce((s, r, i) => s + (2 ** r - 1) / Math.log2(i + 2), 0);
    const must = clusters.filter((g) => g.rel === 3 || g.urg === "high");
    return { M, rows, ndcg: ideal ? dcg / ideal : 1, p5: rows.slice(0, TOP).filter((r) => !r.dup && r.g.rel >= 2).length / TOP,
      missed: must.filter((g) => !seen.has(g.id)), dups: rows.filter((r) => r.dup),
      // Noise counts only when it sits above a real signal (relevance 2+) that comes later in the list or is missing.
      noise: rows.filter((r) => (r.g.rel <= 1 || r.dup) && clusters.some((g) => g.rel >= 2 && !rows.some((q) => q.i < r.i && !q.dup && q.x && cluster(q.x.id) === g.id))),
      routed: rows.filter((r) => r.teamOk !== null), routedOk: rows.filter((r) => r.teamOk === true).length };
  }
  const scoreAll = (out) => MAPS.map((M) => scoreMap(M, out[M.id]));

  // ---- page ----
  const pill = (cls, t) => `<span class="pill ${cls}">${esc(t)}</span>`;
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(OUTPUTS); let cur = names[0], out = OUTPUTS[cur], mapIx = 0;
    const tabs = () => {
      $("gpf-tabs").innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
      [...$("gpf-tabs").children].forEach((b) => (b.onclick = () => { cur = b.textContent; if (OUTPUTS[cur]) { out = OUTPUTS[cur]; $("gpf-ta").value = JSON.stringify(out, null, 1); $("gpf-msg").textContent = ""; } else $("gpf-msg").textContent = "Paste a ranking keyed by map id (M1, M2, M3), each a list of {id, team, merged?}, then press Score."; tabs(); render(); }));
      $("gpf-maps").innerHTML = MAPS.map((M, i) => `<button class="${i === mapIx ? "on" : ""}">${esc(M.name)}</button>`).join("");
      [...$("gpf-maps").children].forEach((b, i) => (b.onclick = () => { mapIx = i; tabs(); render(); }));
    };
    function render() {
      const S = scoreAll(out), sum = (f) => S.reduce((a, s) => a + f(s), 0), avg = (f) => sum(f) / S.length;
      const base = cur !== names[0] && OUTPUTS[names[0]] ? scoreAll(OUTPUTS[names[0]]) : null;
      $("gpf-sum").innerHTML = `<div class="grid3"><div class="card"><div class="label">Top of the feed</div><div class="stat">${(100 * avg((s) => s.p5)).toFixed(0)}% <small>of the top ${TOP} are relevant</small></div><div class="note">nDCG@${K} ${avg((s) => s.ndcg).toFixed(2)} across the three maps${base ? ` (v1: ${(base.reduce((a, s) => a + s.ndcg, 0) / 3).toFixed(2)})` : ""} · ${sum((s) => s.noise.length)} noise items ranked above a real signal</div></div>
        <div class="card"><div class="label">Missed</div><div class="stat" style="color:${sum((s) => s.missed.length) ? "var(--bad)" : "var(--good)"}">${sum((s) => s.missed.length)}</div><div class="note">high-urgency or must-see changes not in the top ${K}</div></div>
        <div class="card"><div class="label">Duplicates not merged</div><div class="stat" style="color:${sum((s) => s.dups.length) ? "var(--bad)" : "var(--good)"}">${sum((s) => s.dups.length)}</div><div class="note">repeat posts of one event in a top ${K} · team routing ${sum((s) => s.routedOk)}/${sum((s) => s.routed.length)} right</div></div></div>
        <div class="tablewrap" style="margin-top:12px"><table><tr><th>Map</th><th>Relevant in top ${TOP}</th><th>nDCG@${K}</th><th>Missed</th><th>Noise above a signal</th><th>Unmerged duplicates</th></tr>${S.map((s) => `<tr><td><b>${esc(s.M.name)}</b> <span class="note">${esc(s.M.what)}</span></td><td class="mono">${Math.round(s.p5 * TOP)}/${TOP}</td><td class="mono">${s.ndcg.toFixed(2)}</td><td class="small">${s.missed.length ? s.missed.map((g) => esc(g.id)).join(", ") : "none"}</td><td class="small">${s.noise.length ? s.noise.map((r) => esc(r.x.id)).join(", ") : "none"}</td><td class="mono">${s.dups.length}</td></tr>`).join("")}</table></div>`;
      const s = S[mapIx], M = s.M;
      $("gpf-map").innerHTML = `<div class="card small"><b>${esc(M.name)}</b> makes ${esc(M.what)} (product groups: ${M.groups.map((g) => esc(g.name) + (g.sizeMax ? ` up to DN${g.sizeMax}` : "")).join(", ")}).<div style="margin-top:6px">${M.ents.map((e) => `${pill(e.role === "supplier" ? "warn" : e.role === "customer" ? "good" : "info", e.role)} ${esc(e.name)}${e.orders ? ` <span class="note">${e.orders} open orders, ${e.due} due within 6 weeks</span>` : ""}`).join(" &nbsp; ")}</div></div>`;
      $("gpf-feed").innerHTML = s.rows.length ? s.rows.map((r) => { const a = ARTICLES.find((z) => z.id === r.x.id); const old = days(a.pub, a.seen) > 30;
        return `<div class="case ${r.dup || r.g.rel === 0 ? "fail" : r.g.rel >= 2 ? "pass" : ""}"><div class="meta">#${r.i + 1} · ${esc(a.id)} · ${esc(a.src)} (tier ${a.tier}) · published ${a.pub}${old ? `, seen ${a.seen}` : ""} · routed to ${esc(r.x.team || "?")}${(r.x.merged || []).length ? ` · merged ${r.x.merged.length + 1} sources` : ""}</div>
          <div><b>${esc(a.title)}</b></div><div class="small" style="margin-top:4px">Hand-set: ${r.g.rel ? `relevance ${r.g.rel}/3, ${r.g.urg} urgency, team ${r.g.team}` : "not relevant to this map"} ${r.dup ? pill("bad", "duplicate of an item above") : ""} ${r.teamOk === false ? pill("bad", "wrong team") : ""} ${r.absorbed.length ? pill("bad", "swallowed " + r.absorbed.join(", ")) : ""} ${TRAP[a.id] ? pill("warn", TRAP[a.id]) : ""}</div></div>`; }).join("") : '<p class="note">Nothing ranked for this map.</p>';
      $("gpf-missed").innerHTML = s.missed.length ? s.missed.map((g) => { const a = ARTICLES.find((z) => z.id === g.id); return `<div class="small"><span class="pill bad">missed</span> ${esc(a.id)} ${esc(a.title)} <span class="note">(relevance ${g.rel}/3, ${g.urg}, ${g.team}${TRAP[a.id] ? "; " + esc(TRAP[a.id]) : ""})</span></div>`; }).join("") : '<span class="pill good">nothing must-see missing</span>';
    }
    $("gpf-ta").value = JSON.stringify(out, null, 1);
    $("gpf-go").onclick = () => { try { const v = JSON.parse($("gpf-ta").value); if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("expected an object keyed by map id"); out = v; cur = "Paste my own"; $("gpf-msg").textContent = ""; tabs(); render(); } catch (e) { $("gpf-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    tabs(); render();
  });
})();
