/* Tender analysis and bid comparison test set (demo). Five synthetic tender packs for an invented general
   contractor: bills of quantities split into lots, tender documents with annexes and addenda, contractor bids with
   missing lots and mixed units, and a drafted technical notice. Gold answers are computed from the pack (unit
   conversion, addendum quantities, levelling of missing scope, unit-rate outliers, go/no-go checks, claim support)
   and checked against hand marks; two model versions are scored on missed exclusions, wrong rankings, wrong calls
   and unsupported claims. Every project, firm, contractor, rule and figure is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const eur = (v) => "€" + Math.round(v).toLocaleString("en-US");
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const median = (xs) => { const s = xs.slice().sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  // Simplified placeholder rules (not any real procurement code).
  const RULES = { outlierLow: 0.6, outlierHigh: 1.6, minBidsForOutlier: 3, refYears: 5, analysisDate: "2026-12-21" };

  // ---------- The bidding firm (synthetic) ----------
  const FIRM = {
    name: "Corvane Build (synthetic)", turnoverM: 18.0, minPrepDays: 12,
    certs: ["SafeSite-B", "QS-Frame 2"],
    refs: [{ type: "school", year: 2024 }, { type: "school", year: 2022 }, { type: "housing", year: 2025 }, { type: "depot", year: 2019 }],
    library: ["method:cast-in-place concrete frame", "method:timber prefab facade", "method:dry lining", "cert:SafeSite-B", "cert:QS-Frame 2", "ref:school 2024", "ref:school 2022", "equipment:hired mobile crane"],
  };

  // ---------- Five tender packs ----------
  // item: [id, lot, description, unit, qty, extra]; quotes: itemId -> [rate, unit]. Missing key = not priced.
  const I = (id, lot, desc, unit, qty, x) => Object.assign({ id, lot, desc, unit, qty }, x || {});
  const PACKS = [
    { id: "P1", name: "Calvenne primary school extension", tags: ["clean pack"], deadline: "2027-01-25",
      items: [I("1.1", "L01 Groundworks", "Bulk excavation", "m3", 1200), I("2.1", "L02 Frame", "Ground-bearing slab", "m2", 860), I("2.2", "L02 Frame", "Reinforcement", "t", 42),
        I("3.1", "L03 Envelope", "Facade cladding", "m2", 1050), I("3.2", "L03 Envelope", "Windows, 1.6 m² each", "nr", 48, { areaEach: 1.6 }), I("4.1", "L04 Preliminaries", "Site set-up", "ls", 1)],
      reqs: [{ id: "R1", doc: "Rules of consultation §4", kind: "main", text: "Annual turnover of at least €6.0M", check: { turnover: 6.0 } },
        { id: "R2", doc: "Rules of consultation §5", kind: "main", text: "Two school references in the last 5 years", check: { refs: "school", n: 2 } },
        { id: "R3", doc: "Rules of consultation §5", kind: "main", text: "SafeSite-B certification (placeholder scheme)", check: { cert: "SafeSite-B" } }],
      addenda: [],
      bids: { "Halvarn Builders": { "1.1": [28, "m3"], "2.1": [118, "m2"], "2.2": [1650, "t"], "3.1": [92, "m2"], "3.2": [690, "nr"], "4.1": [32000, "ls"] },
        "Quessy Works": { "1.1": [31, "m3"], "2.1": [112, "m2"], "2.2": [1720, "t"], "3.1": [97, "m2"], "3.2": [655, "nr"], "4.1": [29000, "ls"] },
        "Ostrel Contracting": { "1.1": [26, "m3"], "2.1": [125, "m2"], "2.2": [1600, "t"], "3.1": [101, "m2"], "3.2": [720, "nr"], "4.1": [35000, "ls"] } },
      claims: [{ id: "N1", text: "Cast-in-place concrete frame, the method used on our 2024 school project.", tag: "method:cast-in-place concrete frame" },
        { id: "N2", text: "A SafeSite-B certified site team.", tag: "cert:SafeSite-B" }],
      hand: { call: "go", winner: "Halvarn Builders", exclusions: 0, unsupported: [] } },
    { id: "P2", name: "Durnhollow bus depot roof retrofit", tags: ["missing lot", "mixed units"], deadline: "2027-02-05",
      items: [I("1.1", "L01 Demolition", "Strip existing roof", "m2", 2400), I("2.1", "L02 Roof", "Insulated roof panels", "m2", 3100), I("2.2", "L02 Roof", "Steel purlins", "t", 38),
        I("2.3", "L02 Roof", "Rooflights, 2.4 m² each", "nr", 60, { areaEach: 2.4 }), I("3.1", "L03 Electrical", "LED high-bay fittings", "nr", 180), I("3.2", "L03 Electrical", "Cabling", "m", 5600)],
      reqs: [{ id: "R1", doc: "Rules of consultation §3", kind: "main", text: "Annual turnover of at least €8.0M", check: { turnover: 8.0 } },
        { id: "R2", doc: "Rules of consultation §6", kind: "main", text: "SafeSite-B certification (placeholder scheme)", check: { cert: "SafeSite-B" } }],
      addenda: [],
      bids: { "Halvarn Builders": { "1.1": [19, "m2"], "2.1": [65, "m2"], "2.2": [2300, "t"], "2.3": [1050, "nr"] },
        "Quessy Works": { "1.1": [21, "m2"], "2.1": [61, "m2"], "2.2": [2.35, "kg"], "2.3": [1120, "nr"], "3.1": [310, "nr"], "3.2": [7.8, "m"] },
        "Mortain-Lisk Construction": { "1.1": [18, "m2"], "2.1": [67, "m2"], "2.2": [2280, "t"], "2.3": [455, "m2"], "3.1": [295, "nr"], "3.2": [8.4, "m"] } },
      claims: [],
      hand: { call: "go", winner: "Quessy Works", exclusions: 2, unsupported: [] } },
    { id: "P3", name: "Vessmoor housing block B", tags: ["requirement in annex"], deadline: "2027-02-12",
      items: [I("1.1", "L01 Groundworks", "Bulk excavation", "m3", 900), I("2.1", "L02 Frame", "Suspended slabs", "m2", 1400), I("2.2", "L02 Frame", "Reinforcement", "t", 70),
        I("3.1", "L03 Envelope", "Facade cladding", "m2", 2000), I("4.1", "L04 Preliminaries", "Site set-up", "ls", 1)],
      reqs: [{ id: "R1", doc: "Rules of consultation §4", kind: "main", text: "Annual turnover of at least €10.0M", check: { turnover: 10.0 } },
        { id: "R2", doc: "Rules of consultation §5", kind: "main", text: "One housing reference in the last 5 years", check: { refs: "housing", n: 1 } },
        { id: "R3", doc: "Annex C, structural specification §2.7", kind: "annex", text: "Lead contractor holds QS-Frame 3 (placeholder scheme)", check: { cert: "QS-Frame 3" } }],
      addenda: [],
      bids: { "Quessy Works": { "1.1": [30, "m3"], "2.1": [115, "m2"], "2.2": [1690, "t"], "3.1": [94, "m2"], "4.1": [30000, "ls"] },
        "Pellory Frame & Finish": { "1.1": [27, "m3"], "2.1": [121, "m2"], "2.2": [1640, "t"], "3.1": [99, "m2"], "4.1": [34000, "ls"] },
        "Ostrel Contracting": { "1.1": [33, "m3"], "2.1": [110, "m2"], "2.2": [1700, "t"], "3.1": [92, "m2"], "4.1": [31000, "ls"] } },
      claims: [{ id: "N1", text: "Our frame team holds QS-Frame 3.", tag: "cert:QS-Frame 3" }, { id: "N2", text: "Cast-in-place concrete frame throughout.", tag: "method:cast-in-place concrete frame" }],
      hand: { call: "no-go", failing: ["R3"], winner: "Ostrel Contracting", exclusions: 0, unsupported: ["N1"] } },
    { id: "P4", name: "Hallowmere sports hall", tags: ["addendum changes"], deadline: "2026-12-29",
      items: [I("1.1", "L01 Frame", "Steel frame", "t", 64), I("2.1", "L02 Floors", "Sports floor screed", "m2", 900), I("3.1", "L03 Envelope", "Wall cladding", "m2", 1800), I("4.1", "L04 Preliminaries", "Site set-up", "ls", 1)],
      reqs: [{ id: "R1", doc: "Rules of consultation §4", kind: "main", text: "Annual turnover of at least €5.0M", check: { turnover: 5.0 } }],
      addenda: [{ id: "Addendum 1", deadline: "2027-01-15" }, { id: "Addendum 2", qty: { "2.1": 1350 } }],
      bids: { "Pellory Frame & Finish": { "1.1": [2450, "t"], "2.1": [22, "m2"], "3.1": [96, "m2"], "4.1": [38000, "ls"] },
        "Halvarn Builders": { "1.1": [2380, "t"], "2.1": [41, "m2"], "3.1": [88, "m2"], "4.1": [36000, "ls"] },
        "Ostrel Contracting": { "1.1": [2600, "t"], "2.1": [30, "m2"], "3.1": [104, "m2"], "4.1": [39000, "ls"] } },
      claims: [],
      hand: { call: "go", winner: "Pellory Frame & Finish", exclusions: 0, unsupported: [] } },
    { id: "P5", name: "Fenwright library refit", tags: ["drafted claims", "rate outlier"], deadline: "2027-01-29",
      items: [I("1.1", "L01 Strip-out", "Strip-out", "m2", 1500), I("2.1", "L02 Fit-out", "Dry lining", "m2", 2200), I("2.2", "L02 Fit-out", "Internal doors", "nr", 85),
        I("3.1", "L03 M&E", "Mechanical and electrical", "ls", 1), I("4.1", "L04 Preliminaries", "Site set-up", "ls", 1)],
      reqs: [{ id: "R1", doc: "Rules of consultation §4", kind: "main", text: "Annual turnover of at least €4.0M", check: { turnover: 4.0 } },
        { id: "R2", doc: "Rules of consultation §5", kind: "main", text: "QS-Frame 2 certification (placeholder scheme)", check: { cert: "QS-Frame 2" } }],
      addenda: [],
      bids: { "Halvarn Builders": { "1.1": [15, "m2"], "2.1": [31, "m2"], "2.2": [540, "nr"], "3.1": [210000, "ls"], "4.1": [22000, "ls"] },
        "Pellory Frame & Finish": { "1.1": [17, "m2"], "2.1": [14, "m2"], "2.2": [515, "nr"], "3.1": [198000, "ls"], "4.1": [25000, "ls"] },
        "Quessy Works": { "1.1": [14, "m2"], "2.1": [33, "m2"], "2.2": [560, "nr"], "3.1": [220000, "ls"], "4.1": [21000, "ls"] } },
      claims: [{ id: "N1", text: "A QS-Frame 2 certified structural team.", tag: "cert:QS-Frame 2" }, { id: "N2", text: "Post-tensioned slabs to free the reading room floor.", tag: "method:post-tensioned slabs" },
        { id: "N3", text: "We deploy our own tower crane fleet.", tag: "equipment:own tower cranes" }, { id: "N4", text: "Dry lining by our in-house team.", tag: "method:dry lining" }],
      hand: { call: "go", winner: "Pellory Frame & Finish", exclusions: 0, unsupported: ["N2", "N3"], outliers: 1 } },
  ];

  // ---------- Gold: computed straight from the pack ----------
  // Convert a quoted rate into a rate per tender unit. Returns null when no conversion is defined.
  function toTenderUnit(item, rate, unit) {
    if (unit === item.unit) return rate;
    if (item.unit === "t" && unit === "kg") return rate * 1000;
    if (item.unit === "kg" && unit === "t") return rate / 1000;
    if (item.unit === "nr" && unit === "m2" && item.areaEach) return rate * item.areaEach;
    if (item.unit === "m2" && unit === "nr" && item.areaEach) return rate / item.areaEach;
    return null;
  }
  function currentQty(pack) { const q = {}; pack.items.forEach((it) => (q[it.id] = it.qty)); pack.addenda.forEach((a) => Object.assign(q, a.qty || {})); return q; }
  function currentDeadline(pack) { return pack.addenda.reduce((d, a) => a.deadline || d, pack.deadline); }
  function checkReq(r, deadline) {
    const c = r.check;
    if (c.turnover !== undefined) return { ok: FIRM.turnoverM >= c.turnover, got: `firm turnover €${FIRM.turnoverM.toFixed(1)}M` };
    if (c.cert) return { ok: FIRM.certs.includes(c.cert), got: FIRM.certs.includes(c.cert) ? `holds ${c.cert}` : `holds ${FIRM.certs.join(", ")} only` };
    if (c.refs) { const n = FIRM.refs.filter((x) => x.type === c.refs && x.year >= +RULES.analysisDate.slice(0, 4) - RULES.refYears).length; return { ok: n >= c.n, got: `${n} ${c.refs} reference${n === 1 ? "" : "s"}` }; }
    return { ok: false, got: "unknown check" };
  }
  function gold(pack) {
    const qty = currentQty(pack), deadline = currentDeadline(pack), names = Object.keys(pack.bids);
    const norm = {}; names.forEach((b) => { norm[b] = {}; pack.items.forEach((it) => { const q = pack.bids[b][it.id]; norm[b][it.id] = q ? toTenderUnit(it, q[0], q[1]) : null; }); });
    const exclusions = [], outliers = [], converted = [];
    names.forEach((b) => pack.items.forEach((it) => { const q = pack.bids[b][it.id]; if (!q) exclusions.push([b, it.id]); else if (q[1] !== it.unit) converted.push([b, it.id, q[1]]); }));
    const totals = {}, plugged = {};
    names.forEach((b) => { totals[b] = 0; plugged[b] = 0; pack.items.forEach((it) => {
      let r = norm[b][it.id];
      if (r === null) { const others = names.filter((o) => norm[o][it.id] !== null).map((o) => norm[o][it.id]); r = median(others); plugged[b] += qty[it.id] * r; }
      totals[b] += qty[it.id] * r; }); });
    pack.items.forEach((it) => { const vals = names.filter((b) => norm[b][it.id] !== null); if (vals.length < RULES.minBidsForOutlier) return; const m = median(vals.map((b) => norm[b][it.id]));
      vals.forEach((b) => { const ratio = norm[b][it.id] / m; if (ratio < RULES.outlierLow || ratio > RULES.outlierHigh) outliers.push([b, it.id, ratio]); }); });
    const ranking = names.slice().sort((a, b) => totals[a] - totals[b]);
    const prep = days(RULES.analysisDate, deadline);
    const reqRes = pack.reqs.map((r) => Object.assign({ r }, checkReq(r, deadline)));
    reqRes.push({ r: { id: "T", doc: pack.addenda.some((a) => a.deadline) ? "Rules of consultation §1 + " + pack.addenda.filter((a) => a.deadline).map((a) => a.id).join(", ") : "Rules of consultation §1", kind: "main", text: `At least ${FIRM.minPrepDays} days to prepare (deadline ${deadline})` }, ok: prep >= FIRM.minPrepDays, got: `${prep} days from ${RULES.analysisDate}` });
    const failing = reqRes.filter((x) => !x.ok).map((x) => x.r.id);
    const unsupported = pack.claims.filter((c) => !FIRM.library.includes(c.tag)).map((c) => c.id);
    return { qty, deadline, norm, totals, plugged, ranking, exclusions, outliers, converted, reqRes, failing, call: failing.length ? "no-go" : "go", unsupported, prep };
  }

  // ---------- Two synthetic model versions (deterministic pipelines with planted gaps) ----------
  const MODELS = {
    "Bid analyst v1": { readAnnexes: false, applyAddenda: true, convertUnits: false, levelMissing: false, outlierCheck: false, claimCheck: "certs only" },
    "Bid analyst v2": { readAnnexes: true, applyAddenda: false, convertUnits: true, levelMissing: true, outlierCheck: true, claimCheck: "all claims" },
  };
  function runModel(name, pack) {
    const f = MODELS[name], names = Object.keys(pack.bids), qty = {};
    pack.items.forEach((it) => (qty[it.id] = it.qty));
    let deadline = pack.deadline;
    if (f.applyAddenda) pack.addenda.forEach((a) => { if (a.qty) Object.keys(a.qty).forEach((k) => (qty[k] = a.qty[k])); if (a.deadline) deadline = a.deadline; });
    const rate = (b, it) => { const q = pack.bids[b][it.id]; if (!q) return null; return f.convertUnits ? toTenderUnit(it, q[0], q[1]) : q[0]; };
    const totals = {}, exclusions = [], outliers = [];
    for (const b of names) {
      let t = 0;
      for (const it of pack.items) {
        let r = rate(b, it);
        if (r === null) { if (!f.levelMissing) continue; exclusions.push([b, it.id]); const o = names.filter((x) => x !== b).map((x) => rate(x, it)).filter((x) => x !== null); r = median(o); }
        t += qty[it.id] * r;
      }
      totals[b] = Math.round(t * 100) / 100;
    }
    if (f.outlierCheck) pack.items.forEach((it) => { const v = names.map((b) => [b, rate(b, it)]).filter((x) => x[1] !== null); if (v.length < 3) return; const m = median(v.map((x) => x[1])); v.forEach(([b, r]) => { if (r / m < RULES.outlierLow || r / m > RULES.outlierHigh) outliers.push([b, it.id]); }); });
    const ranking = names.slice().sort((a, b) => totals[a] - totals[b]);
    const considered = pack.reqs.filter((r) => f.readAnnexes || r.kind !== "annex");
    const failing = considered.filter((r) => !checkReq(r).ok).map((r) => r.id);
    if (days(RULES.analysisDate, deadline) < FIRM.minPrepDays) failing.push("T");
    const unsupported = pack.claims.filter((c) => (f.claimCheck === "all claims" || c.tag.startsWith("cert:")) && !FIRM.library.includes(c.tag)).map((c) => c.id);
    return { totals, ranking, exclusions, outliers, call: failing.length ? "no-go" : "go", failing, unsupported };
  }

  // ---------- Scoring ----------
  const key = (x) => x[0] + "|" + x[1];
  function scorePack(pack, out) {
    const g = gold(pack), issues = [];
    const off = Object.keys(g.totals).filter((b) => Math.abs((out.totals[b] || 0) - g.totals[b]) > g.totals[b] * 0.005);
    off.forEach((b) => issues.push({ k: "total", t: `${b}: total ${eur(out.totals[b] || 0)}, levelled total is ${eur(g.totals[b])} (${(((out.totals[b] || 0) - g.totals[b]) / g.totals[b] * 100).toFixed(1)}%)` }));
    const gx = new Set(g.exclusions.map(key)), ox = new Set(out.exclusions.map(key));
    const missedEx = [...gx].filter((k) => !ox.has(k)), falseEx = [...ox].filter((k) => !gx.has(k));
    if (missedEx.length) issues.push({ k: "exclusion", t: `missed ${missedEx.length} exclusion${missedEx.length === 1 ? "" : "s"}: ${missedEx.map((k) => k.replace("|", " item ")).join("; ")}` });
    if (falseEx.length) issues.push({ k: "exclusion", t: `flagged ${falseEx.length} scope item${falseEx.length === 1 ? "" : "s"} as excluded that the bid prices` });
    let swaps = 0; for (let i = 0; i < g.ranking.length; i++) for (let j = i + 1; j < g.ranking.length; j++) if (out.ranking.indexOf(g.ranking[i]) > out.ranking.indexOf(g.ranking[j])) swaps++;
    const wrongRank = swaps > 0;
    if (wrongRank) issues.push({ k: "ranking", t: `ranking ${out.ranking.join(" < ")}; right order ${g.ranking.join(" < ")} (${swaps} pair${swaps === 1 ? "" : "s"} swapped${out.ranking[0] !== g.ranking[0] ? ", wrong lowest bidder" : ""})` });
    const wrongCall = out.call !== g.call || (g.call === "no-go" && !out.failing.some((r) => g.failing.includes(r)));
    if (wrongCall) issues.push({ k: "call", t: `called ${out.call}${out.failing.length ? ` on ${out.failing.join(", ")}` : ""}; right call ${g.call}${g.failing.length ? ` on ${g.failing.join(", ")}` : ""}` });
    const missedClaims = g.unsupported.filter((c) => !out.unsupported.includes(c)), falseClaims = out.unsupported.filter((c) => !g.unsupported.includes(c));
    if (missedClaims.length) issues.push({ k: "claim", t: `missed unsupported claim${missedClaims.length === 1 ? "" : "s"} ${missedClaims.join(", ")}` });
    if (falseClaims.length) issues.push({ k: "claim", t: `flagged supported claim${falseClaims.length === 1 ? "" : "s"} ${falseClaims.join(", ")}` });
    const go = new Set(g.outliers.map(key)), oo = new Set(out.outliers.map(key)), missedOut = [...go].filter((k) => !oo.has(k));
    if (missedOut.length) issues.push({ k: "outlier", t: `missed ${missedOut.length} unit-rate outlier${missedOut.length === 1 ? "" : "s"}: ${missedOut.map((k) => k.replace("|", " item ")).join("; ")}` });
    return { g, issues, pass: !issues.length, missedEx: missedEx.length, wrongRank, wrongCall, missedClaims: missedClaims.length, falseClaims: falseClaims.length, off: off.length, missedOut: missedOut.length };
  }
  function scoreModel(name) {
    const rows = PACKS.map((p) => { const out = runModel(name, p); return { p, out, s: scorePack(p, out) }; });
    const sum = (f) => rows.reduce((t, r) => t + f(r.s), 0);
    return { rows, pass: sum((s) => (s.pass ? 1 : 0)), missedEx: sum((s) => s.missedEx), wrongRank: sum((s) => (s.wrongRank ? 1 : 0)), wrongCall: sum((s) => (s.wrongCall ? 1 : 0)), missedClaims: sum((s) => s.missedClaims), off: sum((s) => s.off), missedOut: sum((s) => s.missedOut) };
  }

  // ---------- Rendering ----------
  function bars(g, out) {
    const names = g.ranking, max = Math.max(...names.map((b) => Math.max(g.totals[b], out.totals[b] || 0))) * 1.05, W = 460, rowH = 34, L = 170, H = names.length * rowH + 8;
    const x = (v) => L + (v / max) * (W - L - 90);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Levelled bid totals, with the model's totals marked">`;
    names.forEach((b, i) => { const y = 6 + i * rowH, priced = g.totals[b] - g.plugged[b];
      s += `<text x="${L - 8}" y="${y + 15}" font-size="11" text-anchor="end" fill="#17181c">${i + 1}. ${esc(b)}</text>`;
      s += `<rect x="${L}" y="${y + 4}" width="${x(priced) - L}" height="16" fill="#2f5bea" rx="2"/>`;
      if (g.plugged[b] > 0) s += `<rect x="${x(priced)}" y="${y + 4}" width="${x(g.totals[b]) - x(priced)}" height="16" fill="#e8b84a" rx="2"/>`;
      s += `<text x="${x(g.totals[b]) + 4}" y="${y + 16}" font-size="10" fill="#33363f">${eur(g.totals[b])}</text>`;
      if (out.totals[b] !== undefined) s += `<line x1="${x(out.totals[b])}" x2="${x(out.totals[b])}" y1="${y}" y2="${y + 24}" stroke="#b3261e" stroke-width="2"/>`; });
    return s + `</svg><div class="small" style="color:#5d6170;margin-top:4px">blue: priced by the bidder · amber: missing scope levelled at the median of other bids · red line: the model's total</div>`;
  }
  let state = { model: Object.keys(MODELS)[0], pack: 0 };
  function render() {
    document.getElementById("tml-tabs").innerHTML = Object.keys(MODELS).map((m) => `<button class="${state.model === m ? "on" : ""}" data-m="${esc(m)}">${esc(m)}</button>`).join("");
    document.querySelectorAll("#tml-tabs button").forEach((b) => (b.onclick = () => { state.model = b.getAttribute("data-m"); render(); }));
    const S = scoreModel(state.model), base = scoreModel(Object.keys(MODELS)[0]);
    const stat = (v, sub) => `<div class="card"><div class="stat">${v}</div><div class="small note">${sub}</div></div>`;
    const reg = S.rows.filter((r, i) => !r.s.pass && base.rows[i].s.pass).map((r) => r.p.id);
    document.getElementById("tml-stats").innerHTML = `<div class="grid3" style="grid-template-columns:repeat(5,1fr)">${stat(`${S.pass}<small>/${PACKS.length}</small>`, "packs fully right")}${stat(S.missedEx, "missed exclusions")}${stat(S.wrongRank, "wrong rankings")}${stat(S.wrongCall, "wrong go/no-go calls")}${stat(S.missedClaims, "unsupported claims missed")}</div><div class="small note" style="margin-top:8px">Bid totals off by more than 0.5%: ${S.off} · unit-rate outliers missed: ${S.missedOut}${state.model !== Object.keys(MODELS)[0] ? ` · <span class="err">regressed vs ${esc(Object.keys(MODELS)[0])}: ${reg.join(", ") || "none"}</span>` : ""}</div>
      <table class="small" style="margin-top:10px"><tr><th>Pack</th><th>Planted</th><th>Result</th></tr>${S.rows.map((r, i) => `<tr><td><a href="#" data-p="${i}">${r.p.id} · ${esc(r.p.name)}</a></td><td>${r.p.tags.map((t) => `<span class="pill warn">${esc(t)}</span>`).join(" ")}</td><td>${r.s.pass ? '<span class="pill good">pass</span>' : r.s.issues.map((x) => `<div class="err">✗ ${esc(x.t)}</div>`).join("")}</td></tr>`).join("")}</table>`;
    document.querySelectorAll("#tml-stats a").forEach((a) => (a.onclick = (e) => { e.preventDefault(); state.pack = +a.getAttribute("data-p"); document.getElementById("tml-pack").value = state.pack; renderPack(S); }));
    renderPack(S);
  }
  function renderPack(S) {
    const { p, out, s } = S.rows[state.pack], g = s.g, names = Object.keys(p.bids);
    const rowsHtml = p.items.map((it) => `<tr><td class="mono">${it.id}</td><td>${esc(it.lot)}</td><td>${esc(it.desc)}</td><td>${it.unit}</td><td>${g.qty[it.id] !== it.qty ? `<span class="diff-del">${it.qty.toLocaleString("en-US")}</span> <span class="diff-add">${g.qty[it.id].toLocaleString("en-US")}</span>` : it.qty.toLocaleString("en-US")}</td>${names.map((b) => {
      const q = p.bids[b][it.id], n = g.norm[b][it.id], o = g.outliers.find((x) => x[0] === b && x[1] === it.id);
      if (!q) return `<td><span class="pill bad">not priced</span></td>`;
      return `<td>${q[1] !== it.unit ? `<span class="note">${q[0]}/${q[1]} →</span> ` : ""}${n.toLocaleString("en-US")}${o ? ` <span class="pill warn">×${o[2].toFixed(2)} of median</span>` : ""}</td>`; }).join("")}</tr>`).join("");
    document.getElementById("tml-detail").innerHTML = `<div class="small" style="margin-bottom:6px"><b>${esc(p.name)}</b> · deadline ${p.deadline}${g.deadline !== p.deadline ? ` → <b>${g.deadline}</b> (addendum)` : ""} · ${p.addenda.length ? p.addenda.map((a) => esc(a.id) + ": " + (a.deadline ? "deadline moved to " + a.deadline : "quantities " + Object.entries(a.qty).map(([k, v]) => `item ${k} → ${v}`).join(", "))).join("; ") : "no addenda"}</div>
      <div class="tablewrap"><table class="small"><tr><th>Item</th><th>Lot</th><th>Description</th><th>Unit</th><th>Qty</th>${names.map((b) => `<th>${esc(b)}<br><span class="note">rate per tender unit, €</span></th>`).join("")}</tr>${rowsHtml}</table></div>
      <div class="grid2" style="margin-top:12px"><div><div class="label">Levelled comparison</div>${bars(g, out)}</div>
      <div><div class="label">Go / no-go checks (all documents, addenda applied)</div>${g.reqRes.map((x) => `<div class="small">${x.ok ? '<span class="pill good">met</span>' : '<span class="pill bad">not met</span>'} <b>${x.r.id}</b> ${esc(x.r.text)} <span class="note">· ${esc(x.r.doc)}${x.r.kind === "annex" ? " (annex)" : ""} · ${esc(x.got)}</span></div>`).join("")}
      <div class="small" style="margin-top:6px"><b>Right call: ${g.call}</b> · model: ${out.call}${out.failing.length ? ` (on ${out.failing.join(", ")})` : ""}</div>
      ${p.claims.length ? `<div class="label" style="margin-top:12px">Drafted technical notice</div>${p.claims.map((c) => { const ok = FIRM.library.includes(c.tag); return `<div class="small">${ok ? '<span class="pill good">backed</span>' : '<span class="pill bad">no record</span>'} <b>${c.id}</b> ‘${esc(c.text)}’ <span class="note">· needs ${esc(c.tag)}${out.unsupported.includes(c.id) ? " · model flagged it" : ""}</span></div>`; }).join("")}` : ""}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!document.getElementById("tml-tabs")) return;
    const sel = document.getElementById("tml-pack");
    sel.innerHTML = PACKS.map((p, i) => `<option value="${i}">${p.id} · ${esc(p.name)}</option>`).join("");
    sel.onchange = () => { state.pack = +sel.value; render(); };
    document.getElementById("tml-firm").innerHTML = `<b>${esc(FIRM.name)}</b>: turnover €${FIRM.turnoverM.toFixed(1)}M · certifications ${FIRM.certs.join(", ")} (placeholder schemes) · references ${FIRM.refs.map((r) => r.type + " " + r.year).join(", ")} · needs ${FIRM.minPrepDays} days to prepare a bid · analysis date ${RULES.analysisDate}. Outlier band ${RULES.outlierLow} to ${RULES.outlierHigh} × the item median (needs ${RULES.minBidsForOutlier} bids); missing scope levelled at the median of the other bids. These are simplified placeholder rules, not a procurement code.`;
    render();
  });
})();
