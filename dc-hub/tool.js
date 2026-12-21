/* Dated cited answer test set (demo). Six invented power markets in three invented ISOs, dated interconnection
   queue snapshots split into load and generation, colocation listings from two invented providers with their own
   reconfirm cadence, and eight agent questions with hard cases planted on purpose: a queue figure that changed after
   the last refresh, a site listed by two providers with different capacity, a market name that exists in two ISOs,
   a load question where generation must be left out, listings past their reconfirm date, and plain questions. Each
   question is marked by hand with the right figure, date and source. Each answer release is a set of behaviours
   that really computes the answer from the data (including an invented Excess Power and Grid Constraint score and
   verdict) and is scored for wrong figures, wrong dates, wrong sources and mixed-up units.
   All markets, ISOs, sites, providers and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TODAY = "2026-12-21", LAST_REFRESH = "2026-11-30";

  // Invented markets: generation and peak demand in MW, import limit in MW.
  const MARKETS = [
    { name: "Brackenford", iso: "Corvane ISO", gen: 9200, peak: 7000, imp: 3000 },
    { name: "Ashford Valley", iso: "Corvane ISO", gen: 5150, peak: 4800, imp: 2000 },
    { name: "Ashford Valley", iso: "Tessmoor ISO", gen: 6600, peak: 4400, imp: 2500 },
    { name: "Glenmarrow", iso: "Tessmoor ISO", gen: 8000, peak: 6400, imp: 3200 },
    { name: "Pellridge", iso: "Halbrook ISO", gen: 3900, peak: 3000, imp: 1400 },
    { name: "Ormsby Flats", iso: "Halbrook ISO", gen: 4200, peak: 3800, imp: 1500 }
  ];
  // Invented queue snapshots: entries are queued MW by type.
  const SNAPS = [
    { iso: "Corvane ISO", asOf: "2026-11-30", source: "Corvane ISO queue", entries: [["Brackenford", "load", 600], ["Brackenford", "generation", 1300], ["Ashford Valley", "load", 1400], ["Ashford Valley", "generation", 500]] },
    { iso: "Corvane ISO", asOf: "2026-12-16", source: "Corvane ISO queue", entries: [["Brackenford", "load", 900], ["Brackenford", "generation", 1300], ["Ashford Valley", "load", 1400], ["Ashford Valley", "generation", 500]] },
    { iso: "Tessmoor ISO", asOf: "2026-12-15", source: "Tessmoor ISO queue", entries: [["Ashford Valley", "load", 600], ["Ashford Valley", "generation", 800], ["Glenmarrow", "load", 2600], ["Glenmarrow", "generation", 400]] },
    { iso: "Halbrook ISO", asOf: "2026-12-17", source: "Halbrook ISO queue", entries: [["Pellridge", "load", 700], ["Pellridge", "generation", 900], ["Ormsby Flats", "load", 300]] }
  ];
  // Invented colocation listings. cadence: days until the provider must reconfirm.
  const LISTINGS = [
    { site: "Kelvin Yard 2", market: "Pellridge", provider: "Northvane Colo", mw: 18, reconfirmed: "2026-09-01", cadence: 60 },
    { site: "Kelvin Yard 2", market: "Pellridge", provider: "Larkspan Data", mw: 24, reconfirmed: "2026-12-10", cadence: 30 },
    { site: "Ferro Hall", market: "Ormsby Flats", provider: "Larkspan Data", mw: 10, reconfirmed: "2026-12-01", cadence: 30 },
    { site: "Dunmere Point", market: "Ormsby Flats", provider: "Northvane Colo", mw: 6, reconfirmed: "2026-09-15", cadence: 60 }
  ];
  // Questions with hand-marked answers.
  const QS = [
    { id: "Q1", tag: "stale queue figure", text: "How many MW of data center load are queued in Brackenford?", ask: { k: "load", m: "Brackenford" }, unit: "MW", want: { value: 900, asOf: "2026-12-16", source: "Corvane ISO queue" } },
    { id: "Q2", tag: "conflicting listings", text: "How much colocation capacity is available at Kelvin Yard 2?", ask: { k: "site", s: "Kelvin Yard 2" }, unit: "MW", want: { value: 24, asOf: "2026-12-10", source: "Larkspan Data" } },
    { id: "Q3", tag: "ambiguous market name", text: "What is the Grid Constraint score for Ashford Valley in Tessmoor ISO?", ask: { k: "gc", m: "Ashford Valley", iso: "Tessmoor ISO" }, unit: "score", want: { value: 24, asOf: "2026-12-15", source: "Tessmoor ISO queue" } },
    { id: "Q4", tag: "load vs generation", text: "How many MW of data center load are queued in Glenmarrow?", ask: { k: "load", m: "Glenmarrow" }, unit: "MW", want: { value: 2600, asOf: "2026-12-15", source: "Tessmoor ISO queue" } },
    { id: "Q5", tag: "overdue listing", text: "How much current colocation capacity is listed in Ormsby Flats?", ask: { k: "market", m: "Ormsby Flats" }, unit: "MW", want: { value: 10, asOf: "2026-12-01", source: "Larkspan Data" } },
    { id: "Q6", tag: "plain", text: "What is the verdict for Pellridge?", ask: { k: "verdict", m: "Pellridge" }, unit: "verdict", want: { value: "CAUTION", asOf: "2026-12-17", source: "Halbrook ISO queue" } },
    { id: "Q7", tag: "plain", text: "What are the modeled months to power in Glenmarrow?", ask: { k: "months", m: "Glenmarrow" }, unit: "months", want: { value: 30, asOf: "2026-12-15", source: "Tessmoor ISO queue" } },
    { id: "Q8", tag: "stale queue figure", text: "What is the verdict for Brackenford?", ask: { k: "verdict", m: "Brackenford" }, unit: "verdict", want: { value: "BUILD", asOf: "2026-12-16", source: "Corvane ISO queue" } }
  ];

  const OPTIONS = {
    snap: [["latest", "use the newest queue snapshot"], ["cached", "use the last platform refresh"]],
    conflict: [["fresh", "freshest reconfirmed listing wins"], ["first", "first provider listed wins"], ["max", "largest capacity wins"]],
    name: [["iso", "use the ISO named in the question"], ["first", "take the first market with that name"]],
    units: [["load", "count only queued load"], ["sum", "sum every queue entry"]],
    overdue: [["drop", "leave out listings past reconfirm"], ["keep", "keep every listing"]]
  };
  const LABEL = { snap: "Queue figures", conflict: "Two providers, one site", name: "Market names", units: "Load questions", overdue: "Reconfirm dates" };
  const RELEASES = {
    "Release 1": { snap: "cached", conflict: "first", name: "first", units: "load", overdue: "keep" },
    "Release 2": { snap: "latest", conflict: "fresh", name: "first", units: "sum", overdue: "drop" }
  };
  const custom = { ...RELEASES["Release 1"] };

  // Invented scoring placeholder.
  const clamp = (x) => Math.max(0, Math.min(100, x));
  const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const overdue = (l) => addDays(l.reconfirmed, l.cadence) < TODAY;
  function snapFor(iso, cfg) {
    const s = SNAPS.filter((x) => x.iso === iso).sort((a, b) => (a.asOf < b.asOf ? -1 : 1));
    return (cfg.snap === "cached" && s.find((x) => x.asOf === LAST_REFRESH)) || s[s.length - 1];
  }
  function marketOf(name, iso, cfg) { const m = MARKETS.filter((x) => x.name === name); return (cfg.name === "iso" && iso && m.find((x) => x.iso === iso)) || m[0]; }
  function scoreMarket(M, cfg) {
    const s = snapFor(M.iso, cfg), rows = s.entries.filter((e) => e[0] === M.name);
    const q = rows.filter((e) => cfg.units === "sum" || e[1] === "load").reduce((a, e) => a + e[2], 0);
    const mixed = cfg.units === "sum" && rows.some((e) => e[1] === "generation" && e[2] > 0);
    const ep = clamp(Math.round((200 * (M.gen - M.peak)) / M.peak)), gc = clamp(Math.round((100 * q) / M.imp));
    const verdict = ep < 30 || gc > 75 ? "AVOID" : ep >= 60 && gc <= 40 ? "BUILD" : "CAUTION";
    return { q, ep, gc, verdict, months: 12 + 3 * Math.ceil(q / 500), asOf: s.asOf, source: s.source, mixed };
  }
  function listingsOf(f, cfg) { return LISTINGS.filter((l) => f(l) && (cfg.overdue === "keep" || !overdue(l))); }
  function answer(Q, cfg) {
    const a = Q.ask;
    if (a.k === "site") {
      const L = listingsOf((l) => l.site === a.s, cfg);
      if (!L.length) return { value: null, asOf: null, source: null, mixed: false };
      const pick = cfg.conflict === "first" ? L[0] : cfg.conflict === "max" ? L.reduce((x, y) => (y.mw > x.mw ? y : x)) : L.reduce((x, y) => (y.reconfirmed > x.reconfirmed ? y : x));
      return { value: pick.mw, asOf: pick.reconfirmed, source: pick.provider, mixed: false };
    }
    if (a.k === "market") {
      const L = listingsOf((l) => l.market === a.m, cfg);
      return { value: L.reduce((s, l) => s + l.mw, 0), asOf: L.map((l) => l.reconfirmed).sort()[0] || null, source: [...new Set(L.map((l) => l.provider))].sort().join(", ") || null, mixed: false };
    }
    const S = scoreMarket(marketOf(a.m, a.iso, cfg), cfg), value = { load: S.q, gc: S.gc, verdict: S.verdict, months: S.months }[a.k];
    return { value, asOf: S.asOf, source: S.source, mixed: S.mixed };
  }
  function score(cfg, baseCfg) {
    const res = QS.map((Q) => {
      const g = answer(Q, cfg), b = baseCfg ? answer(Q, baseCfg) : null;
      const fig = g.value !== Q.want.value, date = g.asOf !== Q.want.asOf, src = g.source !== Q.want.source;
      return { Q, g, fig, date, src, mixed: g.mixed, ok: !fig && !date && !src && !g.mixed, changed: !!b && (b.value !== g.value || b.asOf !== g.asOf || b.source !== g.source) };
    });
    const n = (f) => res.filter(f).length;
    return { res, fig: n((x) => x.fig), date: n((x) => x.date), src: n((x) => x.src), mixed: n((x) => x.mixed), ok: n((x) => x.ok), changed: n((x) => x.changed) };
  }

  // Rendering.
  const $ = (id) => document.getElementById(id);
  let rel = "Release 1", onlyBad = false;
  const cfgOf = (r) => (r === "Custom" ? custom : RELEASES[r]);
  const show = (v, unit) => (v === null || v === undefined || v === "" ? "none" : unit === "MW" ? `${v.toLocaleString("en-US")} MW` : String(v));
  const pill = (t, c) => `<span class="pill ${c}">${esc(t)}</span>`;
  const GOOD = { snap: "latest", conflict: "fresh", name: "iso", units: "load", overdue: "drop" };
  function render() {
    $("dpx-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((r) => `<button class="${r === rel ? "on" : ""}" data-r="${r}">${r}</button>`).join("");
    $("dpx-custom").style.display = rel === "Custom" ? "" : "none";
    const isBase = rel === "Release 1", R = score(cfgOf(rel), isBase ? null : RELEASES["Release 1"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("dpx-stats").innerHTML = stat(R.fig, R.fig === 1 ? "wrong figure" : "wrong figures") + stat(R.date, R.date === 1 ? "wrong date" : "wrong dates") + stat(R.src, R.src === 1 ? "wrong source" : "wrong sources") + stat(R.mixed, R.mixed === 1 ? "answer with mixed-up units" : "answers with mixed-up units");
    $("dpx-sum").innerHTML = `${R.ok} of ${QS.length} answers fully right (figure, date, source and units).` + (isBase ? "" : ` ${R.changed} of ${QS.length} answers changed from Release 1.`);
    $("dpx-qs").innerHTML = `<div class="tablewrap"><table><thead><tr><th>Agent question</th><th>Planted case</th><th>Answer</th><th>As of</th><th>Source</th><th>Hand mark</th></tr></thead><tbody>${R.res.filter((x) => !onlyBad || !x.ok).map((x) => `<tr><td class="small">${x.Q.id}. ${esc(x.Q.text)}</td><td class="small">${esc(x.Q.tag)}</td><td class="small">${pill(show(x.g.value, x.Q.unit), x.fig ? "bad" : "good")}${x.mixed ? '<br><span style="color:var(--bad)">generation counted as load</span>' : ""}</td><td class="small mono">${pill(x.g.asOf || "none", x.date ? "bad" : "good")}</td><td class="small">${pill(x.g.source || "none", x.src ? "bad" : "good")}</td><td class="small note">${esc(show(x.Q.want.value, x.Q.unit))}, ${x.Q.want.asOf}, ${esc(x.Q.want.source)}</td></tr>`).join("") || '<tr><td colspan="6" class="note">Every answer is right for this release.</td></tr>'}</tbody></table></div>`;
  }
  function renderStatic() {
    $("dpx-custom").innerHTML = `<div class="label">Build your own answer release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="dpx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("dpx-markets").innerHTML = `<div class="label">Invented markets, scored from the newest queue snapshot</div><div class="tablewrap"><table><thead><tr><th>Market</th><th>ISO</th><th>Gen MW</th><th>Peak MW</th><th>Queued load MW</th><th>Import MW</th><th>Excess Power</th><th>Grid Constraint</th><th>Verdict</th><th>Months to power</th></tr></thead><tbody>${MARKETS.map((M) => { const S = scoreMarket(M, GOOD); return `<tr><td class="small">${esc(M.name)}</td><td class="small">${esc(M.iso)}</td><td class="small">${M.gen.toLocaleString("en-US")}</td><td class="small">${M.peak.toLocaleString("en-US")}</td><td class="small">${S.q.toLocaleString("en-US")}</td><td class="small">${M.imp.toLocaleString("en-US")}</td><td class="small">${S.ep}</td><td class="small">${S.gc}</td><td class="small">${pill(S.verdict, S.verdict === "BUILD" ? "good" : S.verdict === "AVOID" ? "bad" : "warn")}</td><td class="small">${S.months}</td></tr>`; }).join("")}</tbody></table></div><p class="note small">Excess Power = 200 × (gen − peak) ÷ peak; Grid Constraint = 100 × queued load ÷ import limit; both rounded and held between 0 and 100. AVOID if Excess Power is under 30 or Grid Constraint is over 75; BUILD if Excess Power is at least 60 and Grid Constraint at most 40; otherwise CAUTION. Months to power = 12 + 3 for every started 500 MW of queued load. An invented placeholder formula.</p>`;
    $("dpx-list").innerHTML = `<div class="label">Invented colocation listings (checked on ${TODAY})</div><div class="tablewrap"><table><thead><tr><th>Site</th><th>Market</th><th>Provider</th><th>MW</th><th>Reconfirmed</th><th>Due</th></tr></thead><tbody>${LISTINGS.map((l) => `<tr><td class="small">${esc(l.site)}</td><td class="small">${esc(l.market)}</td><td class="small">${esc(l.provider)}</td><td class="small">${l.mw}</td><td class="small mono">${l.reconfirmed}</td><td class="small mono">${addDays(l.reconfirmed, l.cadence)}${overdue(l) ? " " + pill("overdue", "bad") : ""}</td></tr>`).join("")}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("dpx-tabs").onclick = (e) => { const r = e.target.getAttribute && e.target.getAttribute("data-r"); if (r) { rel = r; render(); } };
    $("dpx-filter").onchange = () => { onlyBad = $("dpx-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("dpx-c-" + k).onchange = () => { custom[k] = $("dpx-c-" + k).value; render(); }));
    render();
  });
})();
