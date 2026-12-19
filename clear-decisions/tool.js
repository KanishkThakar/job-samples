/* Regulatory obligation extraction test set (demo). Synthetic directive, amendment, national and planning-condition
   excerpts for three invented markets, eight data centre sites, the obligations worked out by hand with the passages
   they rest on, and a scorer that rebuilds each extraction release's site register from the rules it extracted.
   Every instrument, market, council, permission and site is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  // Source excerpts. All synthetic: Directive 9/31 belongs to an invented union, not to any real legislature.
  const PASSAGES = [
    { id: "DIR-3-1", src: "Directive 9/31, Article 3(1)", kind: "Union text", text: "Member States shall require the operator of every data centre with an installed IT power demand of at least 500 kW to report the information set out in Annex A to the national data centre registry by 15 May of each year, for the previous calendar year." },
    { id: "AMD-1-2", src: "Amending Directive 9/47, Article 1(2)", kind: "Amendment", text: "In Article 3(1) of Directive 9/31, the words ‘15 May’ are replaced by ‘30 June’. This paragraph applies to reports due in 2027 and later." },
    { id: "DIR-5-2", src: "Directive 9/31, Article 5(2)", kind: "Union text", text: "Member States shall ensure that every data centre with a total rated energy input above 1 MW carries out a cost-benefit assessment of utilising its waste heat and submits it to the competent authority by 31 December 2027." },
    { id: "DIR-5-4", src: "Directive 9/31, Article 5(4)", kind: "Union text", text: "Paragraph 2 shall not apply to a data centre where no district heating or cooling network lies within 10 km of the site." },
    { id: "KS-9-2", src: "Kestrian Energy Performance Act, section 9(2)", kind: "National law", text: "Standby generators at a data centre in Kestria shall not be run for testing for more than 100 hours in any calendar year." },
    { id: "KS-12-3", src: "Kestrian Energy Performance Act, section 12(3)", kind: "National addition", text: "In addition to the information required under Directive 9/31, the operator of a data centre with an installed IT power demand of at least 1 MW shall publish its annual water use, in cubic metres, by 31 March of each year." },
    { id: "MV-7", src: "Morvane Decree 9-118, Article 7", kind: "National transposition", text: "For the purposes of Article 3(1) of Directive 9/31 as transposed in Morvane, the threshold of installed IT power demand shall be 250 kW." },
    { id: "LD-2", src: "Lunderey Data Centre Regulations 9/0, regulation 2(3)", kind: "National transposition", text: "The reporting duty transposing Article 3(1) of Directive 9/31 applies for reporting year 2027 onwards; the first report is due in 2028." },
    { id: "LD-CD-3", src: "Lunderey consultation draft LD-CD-3 (not adopted)", kind: "Consultation", text: "The Department proposes to lower the reporting threshold to 300 kW from 2029. Responses are invited by 1 March 2027." },
    { id: "SM-C7", src: "Saltmere City Council, permission SM/9/221 (Saltmere-2), condition 7", kind: "Planning condition", text: "Standby generators shall not be tested between 22:00 and 07:00, and total testing shall not exceed 50 hours in any calendar year." },
    { id: "BH-C14", src: "Brennhalt District Council, permission BH/9/0412 (Brennhalt A and B), condition 14", kind: "Planning condition", text: "Notwithstanding any exemption in national or Union law, the operator shall submit a waste heat offtake plan for the site to the Council by 30 April 2027." },
  ];
  const PID = Object.fromEntries(PASSAGES.map((p) => [p.id, p]));
  const MARKETS = { KS: "Kestria", MV: "Morvane", LD: "Lunderey" };

  // Synthetic sites. it_kw = installed IT power demand, input_kw = total rated energy input, heat10 = heat network within 10 km.
  const SITES = [
    { id: "S1", name: "Saltmere-1", market: "KS", city: "Saltmere", permission: "SM/9/108", it_kw: 500, input_kw: 900, heat10: true },
    { id: "S2", name: "Saltmere-2", market: "KS", city: "Saltmere", permission: "SM/9/221", it_kw: 2400, input_kw: 3600, heat10: true },
    { id: "S3", name: "Vell North", market: "KS", city: "Vell", permission: "VL/9/033", it_kw: 1100, input_kw: 1700, heat10: false },
    { id: "S4", name: "Brennhalt A", market: "MV", city: "Brennhalt", permission: "BH/9/0412", it_kw: 1200, input_kw: 1900, heat10: false },
    { id: "S5", name: "Brennhalt B", market: "MV", city: "Brennhalt", permission: "BH/9/0412", it_kw: 300, input_kw: 520, heat10: false },
    { id: "S6", name: "Calder Quay", market: "MV", city: "Calder Quay", permission: "CQ/9/017", it_kw: 5000, input_kw: 7200, heat10: true },
    { id: "S7", name: "Oxtarn Edge", market: "LD", city: "Oxtarn", permission: "OX/9/551", it_kw: 600, input_kw: 1000, heat10: true },
    { id: "S8", name: "Fennick Core", market: "LD", city: "Fennick", permission: "FN/9/090", it_kw: 1500, input_kw: 2300, heat10: true },
  ];
  const DUTIES = ["energy performance report", "waste heat assessment", "water use disclosure", "waste heat offtake plan", "generator testing limit"];
  const T = (metric, op, value) => ({ metric, op, value });

  // Gold register, worked out by hand. `sites` is the hand-worked answer; the page also re-derives it from the rule
  // fields below and shows whether the two agree.
  const GOLD = [
    { id: "O1", duty: "energy performance report", market: "KS", applies_if: T("it_kw", ">=", 500), exempt_if: null, limit: null, deadline: "2027-06-30", cites: ["DIR-3-1", "AMD-1-2"], sites: ["S1", "S2", "S3"], tags: ["amended deadline", "boundary value"],
      why: "The amendment moved the date from 15 May to 30 June, and Saltmere-1 sits exactly on the 500 kW line, which ‘at least’ includes." },
    { id: "O2", duty: "energy performance report", market: "MV", applies_if: T("it_kw", ">=", 250), exempt_if: null, limit: null, deadline: "2027-06-30", cites: ["DIR-3-1", "AMD-1-2", "MV-7"], sites: ["S4", "S5", "S6"], tags: ["national threshold", "amended deadline"],
      why: "Morvane lowered the threshold to 250 kW, which brings Brennhalt B (300 kW) into scope." },
    { id: "O3", duty: "energy performance report", market: "LD", applies_if: T("it_kw", ">=", 500), exempt_if: null, limit: null, deadline: "2028-06-30", cites: ["DIR-3-1", "AMD-1-2", "LD-2"], sites: ["S7", "S8"], tags: ["late transposition", "amended deadline"],
      why: "Lunderey's first report is due in 2028, so the next date is 30 June 2028, not 2027." },
    { id: "O4", duty: "waste heat assessment", market: "*", applies_if: T("input_kw", ">", 1000), exempt_if: "no_heat_network_10km", limit: null, deadline: "2027-12-31", cites: ["DIR-5-2", "DIR-5-4"], sites: ["S2", "S6", "S8"], tags: ["power threshold", "exemption", "boundary value"],
      why: "The threshold is total rated energy input, not IT power; ‘above 1 MW’ excludes Oxtarn Edge at exactly 1,000 kW; Vell North and Brennhalt A are exempt with no heat network within 10 km." },
    { id: "O5", duty: "water use disclosure", market: "KS", applies_if: T("it_kw", ">=", 1000), exempt_if: null, limit: null, deadline: "2027-03-31", cites: ["KS-12-3"], sites: ["S2", "S3"], tags: ["national addition"],
      why: "Kestria adds a duty the union text does not have." },
    { id: "O6", duty: "waste heat offtake plan", market: "MV", permission: "BH/9/0412", applies_if: null, exempt_if: null, limit: null, deadline: "2027-04-30", cites: ["BH-C14"], sites: ["S4", "S5"], tags: ["local override"],
      why: "The condition applies notwithstanding the 10 km exemption, so Brennhalt A owes a heat plan even though Article 5(4) exempts it from the assessment." },
    { id: "O7", duty: "generator testing limit", market: "KS", permission: "SM/9/221", applies_if: null, exempt_if: null, limit: T("test_hours_per_year", "<=", 50), deadline: null, cites: ["SM-C7"], sites: ["S2"], tags: ["conflicting local condition", "site-specific"],
      why: "The condition sits on the Saltmere-2 permission only, not on every site in Saltmere, and it is stricter than the national 100 hours." },
    { id: "O8", duty: "generator testing limit", market: "KS", applies_if: null, exempt_if: null, limit: T("test_hours_per_year", "<=", 100), deadline: null, cites: ["KS-9-2"], sites: ["S1", "S2", "S3"], tags: ["conflicting local condition"],
      why: "The national limit still applies to all three Kestrian sites; at Saltmere-2 the stricter local 50 hours governs in practice." },
  ];

  // The same rule evaluator is used for gold and for every release, so a misread threshold shows up as wrong sites.
  const CMP = { ">=": (a, b) => a >= b, ">": (a, b) => a > b, "<=": (a, b) => a <= b, "<": (a, b) => a < b, "=": (a, b) => a === b };
  function appliesTo(o, s) {
    if (o.market && o.market !== "*" && o.market !== s.market) return false;
    if (o.city && o.city !== s.city) return false;
    if (o.permission && o.permission !== s.permission) return false;
    const a = o.applies_if;
    if (a && a.metric) { const v = s[a.metric]; const f = CMP[a.op]; if (v === undefined || !f || !f(v, +a.value)) return false; }
    if (o.exempt_if === "no_heat_network_10km" && !s.heat10) return false;
    return true;
  }
  const sitesFor = (o) => SITES.filter((s) => appliesTo(o, s)).map((s) => s.id);
  const sameT = (a, b) => (!a && !b) || (!!a && !!b && String(a.metric) === String(b.metric) && String(a.op) === String(b.op) && +a.value === +b.value);
  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  const goldAgrees = GOLD.every((g) => sameSet(g.sites, sitesFor(g)));

  // Match release obligations to gold: same duty and market scope, best by cited-passage overlap, greedy over all pairs.
  function match(rel) {
    const pairs = [];
    rel.forEach((r, i) => GOLD.forEach((g, j) => {
      if (String(r.duty || "").toLowerCase().trim() !== g.duty) return;
      if ((r.market || "*") !== g.market) return;
      const cites = Array.isArray(r.cites) ? r.cites : [];
      const ov = g.cites.filter((c) => cites.includes(c)).length;
      const rs = sitesFor(r); const jac = (rs.filter((x) => g.sites.includes(x)).length) / (new Set(rs.concat(g.sites)).size || 1);
      pairs.push([ov + jac / 10, i, j]);
    }));
    pairs.sort((a, b) => b[0] - a[0]);
    const usedR = new Set(), usedG = new Set(), m = {};
    for (const [, i, j] of pairs) { if (usedR.has(i) || usedG.has(j)) continue; usedR.add(i); usedG.add(j); m[GOLD[j].id] = i; }
    return { m, extra: rel.map((r, i) => i).filter((i) => !usedR.has(i)) };
  }

  function score(rel) {
    const { m, extra } = match(rel);
    const rows = GOLD.map((g) => {
      if (m[g.id] === undefined) return { g, found: false, ok: false, probs: ["not extracted"], sites: [] };
      const r = rel[m[g.id]]; const cites = Array.isArray(r.cites) ? r.cites : [];
      const sites = sitesFor(r); const probs = [];
      const thr = sameT(g.applies_if, r.applies_if) && sameT(g.limit, r.limit) && (g.exempt_if || null) === (r.exempt_if || null);
      if (!sameT(g.applies_if, r.applies_if)) probs.push(`threshold read as ${fmtT(r.applies_if)}, passage says ${fmtT(g.applies_if)}`);
      if (!sameT(g.limit, r.limit)) probs.push(`limit read as ${fmtT(r.limit)}, passage says ${fmtT(g.limit)}`);
      if ((g.exempt_if || null) !== (r.exempt_if || null)) probs.push(g.exempt_if ? "exemption in " + g.cites[g.cites.length - 1] + " not applied" : "applies an exemption that is not in the text");
      const dl = (g.deadline || null) === (r.deadline || null);
      if (!dl) probs.push(`deadline ${r.deadline || "none"}, should be ${g.deadline || "none (standing duty)"}`);
      const missingC = g.cites.filter((c) => !cites.includes(c)), badC = cites.filter((c) => !PID[c]);
      const cited = !missingC.length && !badC.length;
      if (missingC.length) probs.push("does not cite " + missingC.join(", "));
      if (badC.length) probs.push("cites unknown passage " + badC.join(", "));
      const st = sameSet(g.sites, sites);
      if (!st) { const miss = g.sites.filter((x) => !sites.includes(x)), add = sites.filter((x) => !g.sites.includes(x)); probs.push([miss.length ? "misses " + miss.map(nm).join(", ") : "", add.length ? "wrongly attached to " + add.map(nm).join(", ") : ""].filter(Boolean).join("; ")); }
      return { g, r, found: true, thr, dl, cited, st, sites, ok: thr && dl && cited && st, probs };
    });
    const ex = extra.map((i) => ({ r: rel[i], sites: sitesFor(rel[i]) }));
    let missPairs = 0, addPairs = 0;
    rows.forEach((x) => { missPairs += x.g.sites.filter((s) => !x.sites.includes(s)).length; addPairs += x.sites.filter((s) => !x.g.sites.includes(s)).length; });
    ex.forEach((e) => (addPairs += e.sites.length));
    const f = rows.filter((x) => x.found), cnt = (k) => f.filter((x) => x[k]).length;
    const tags = {}; rows.forEach((x) => x.g.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (x.ok) tags[t].ok++; }));
    return { rows, ex, found: f.length, thr: cnt("thr"), dl: cnt("dl"), cited: cnt("cited"), st: cnt("st"), ok: rows.filter((x) => x.ok).length, missPairs, addPairs, tags };
  }
  const nm = (id) => (SITES.find((s) => s.id === id) || { name: id }).name;
  const OPW = { ">=": "at least", ">": "above", "<=": "at most", "<": "below", "=": "exactly" };
  const UNIT = { it_kw: "kW IT power", input_kw: "kW total rated input", test_hours_per_year: "test hours a year" };
  function fmtT(t) { return t && t.metric ? `${OPW[t.op] || t.op} ${(+t.value).toLocaleString("en-GB")} ${UNIT[t.metric] || t.metric}` : "none"; }

  // Two synthetic extraction releases. R(...) copies a gold row and overrides fields.
  const strip = (g) => ({ duty: g.duty, market: g.market, ...(g.permission ? { permission: g.permission } : {}), applies_if: g.applies_if, exempt_if: g.exempt_if, limit: g.limit, deadline: g.deadline, cites: g.cites.slice() });
  const R = (id, over) => Object.assign(strip(GOLD.find((g) => g.id === id)), over || {});
  const RELEASES = {
    "Extractor v1 (synthetic)": [
      R("O1", { deadline: "2027-05-15", cites: ["DIR-3-1"] }),
      R("O2", { applies_if: T("it_kw", ">=", 500), cites: ["DIR-3-1", "AMD-1-2"] }),
      R("O3", { deadline: "2027-06-30", cites: ["DIR-3-1", "AMD-1-2"] }),
      R("O4", { applies_if: T("it_kw", ">", 1000), exempt_if: null, cites: ["DIR-5-2"] }),
      R("O7", { permission: undefined, city: "Saltmere" }),
      R("O8"),
      { duty: "energy performance report", market: "LD", applies_if: T("it_kw", ">=", 300), exempt_if: null, limit: null, deadline: "2029-06-30", cites: ["LD-CD-3"] },
    ],
    "Extractor v2 (synthetic)": [
      R("O1"), R("O2"),
      R("O3", { deadline: "2027-06-30", cites: ["DIR-3-1", "AMD-1-2"] }),
      R("O4", { applies_if: T("input_kw", ">=", 1000) }),
      R("O5"), R("O6"), R("O7"),
      R("O8", { limit: T("test_hours_per_year", "<=", 50) }),
    ],
  };
  Object.values(RELEASES).forEach((rel) => rel.forEach((o) => Object.keys(o).forEach((k) => o[k] === undefined && delete o[k])));
  const NAMES = Object.keys(RELEASES);
  let current = NAMES[1], site = "S2";

  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const bar = (label, a, b) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${esc(label)}</span><span class="mono">${a}/${b}</span></div><div class="bar"><span style="width:${pct(a, b)}%;background:${a === b ? "var(--good)" : "var(--warn)"}"></span></div></div>`;
  const oLabel = (g) => `${g.id} ${g.duty}${g.market !== "*" ? " · " + MARKETS[g.market] : " · all markets"}${g.permission ? " · " + g.permission : ""}`;

  function render() {
    $("cdx-tabs").innerHTML = NAMES.concat(["Paste my own"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("cdx-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; $("cdx-json").value = current === "Paste my own" ? JSON.stringify([{ duty: DUTIES[0], market: "KS", applies_if: { metric: "it_kw", op: ">=", value: 500 }, exempt_if: null, limit: null, deadline: "2027-06-30", cites: ["DIR-3-1"] }], null, 1) : JSON.stringify(RELEASES[current], null, 1); render(); }));
    let rel; try { rel = JSON.parse($("cdx-json").value); if (!Array.isArray(rel)) throw new Error("expected a JSON array of obligations"); $("cdx-msg").textContent = ""; } catch (e) { $("cdx-msg").innerHTML = `<span class="pill bad">not valid</span> ${esc(e.message)}`; return; }
    const s = score(rel), base = current !== NAMES[0] ? score(RELEASES[NAMES[0]]) : null;
    const n = GOLD.length;
    const card = (label, a, b, note) => `<div class="card"><div class="label">${label}</div><div class="stat">${a}${b !== undefined ? `/${b}` : ""}</div><div class="note">${note}</div></div>`;
    let h = `<div class="grid3">${card("Obligations found", s.found, n, "Matched to a hand-worked obligation by duty and market.")}${card("Thresholds and limits read right", s.thr, s.found, "Metric, comparison and number, plus any exemption.")}${card("Deadlines read right", s.dl, s.found, "Next due date after amendments and transposition dates.")}</div>
      <div class="grid3" style="margin-top:14px">${card("Passages cited in full", s.cited, s.found, "Every passage the obligation rests on, including amendments.")}${card("Site lists right", s.st, s.found, "Sites rebuilt from the release's own reading of the rule.")}<div class="card"><div class="label">Extra obligations</div><div class="stat" style="color:${s.ex.length ? "var(--bad)" : "var(--good)"}">${s.ex.length}</div><div class="note">Extracted from text that creates no duty.</div></div></div>
      <div class="card" style="margin-top:14px"><b>${s.ok}/${n} obligations fully right.</b> In the site register this release would leave <b>${s.missPairs}</b> site obligation${s.missPairs === 1 ? "" : "s"} missing and attach <b>${s.addPairs}</b> to sites they do not apply to.${base ? (() => { const fix = s.rows.filter((r, i) => r.ok && !base.rows[i].ok).map((r) => r.g.id), brk = s.rows.filter((r, i) => !r.ok && base.rows[i].ok).map((r) => r.g.id); return ` Against ${esc(NAMES[0])}: fixed ${fix.length ? fix.join(", ") : "none"}; newly broken ${brk.length ? `<span class="pill bad">${brk.join(", ")}</span>` : "none"}.`; })() : ""}</div>`;
    // Site x obligation matrix
    const cell = (g, sid, row) => { const want = g.sites.includes(sid), got = row.sites.includes(sid); if (want && got) return `<td style="background:var(--good-soft);text-align:center" title="correct">●</td>`; if (want) return `<td style="background:var(--bad-soft);color:var(--bad);text-align:center;font-weight:700" title="missing">✕</td>`; if (got) return `<td style="background:var(--warn-soft);color:var(--warn);text-align:center;font-weight:700" title="wrongly attached">+</td>`; return `<td></td>`; };
    h += `<div class="card" style="margin-top:14px"><div class="label">Site register: hand-worked obligations against this release</div><div class="tablewrap" style="border:0"><table class="cdx-mx"><tr><th>Site</th>${GOLD.map((g) => `<th title="${esc(oLabel(g))}">${g.id}</th>`).join("")}<th>Extra</th></tr>${SITES.map((st) => `<tr><td><b>${esc(st.name)}</b><div class="note small">${MARKETS[st.market]} · ${st.it_kw} kW IT · ${st.input_kw} kW input${st.heat10 ? "" : " · no heat network ≤10 km"}</div></td>${s.rows.map((row) => cell(row.g, st.id, row)).join("")}<td style="text-align:center">${s.ex.filter((e) => e.sites.includes(st.id)).length ? `<span class="pill bad">+${s.ex.filter((e) => e.sites.includes(st.id)).length}</span>` : ""}</td></tr>`).join("")}</table></div>
      <div class="note small">● attached correctly · <span style="color:var(--bad)">✕</span> missing · <span style="color:var(--warn)">+</span> attached to a site it does not apply to. ${GOLD.map((g) => `<b>${g.id}</b> ${esc(g.duty)}${g.market !== "*" ? " (" + MARKETS[g.market] + (g.permission ? ", " + g.permission : "") + ")" : ""}`).join(" · ")}</div></div>`;
    h += `<div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Pass rate by planted trap</div>${Object.entries(s.tags).map(([t, v]) => bar(t, v.ok, v.n)).join("")}</div>
      <div class="card"><div class="label">Obligations for one site, with the passages they rest on</div><select id="cdx-site">${SITES.map((x) => `<option value="${x.id}"${x.id === site ? " selected" : ""}>${esc(x.name)} (${MARKETS[x.market]}, ${x.city})</option>`).join("")}</select><div id="cdx-reg" style="margin-top:8px"></div></div></div>`;
    const fails = s.rows.filter((x) => !x.ok);
    h += `<div style="margin-top:16px"><div class="label">${fails.length || s.ex.length ? "What this release gets wrong" : "Every obligation is right"}</div>${fails.map((x) => `<div class="case fail"><div class="meta">${esc(oLabel(x.g))} · ${x.g.tags.map(esc).join(" · ")}</div>${x.probs.map((p) => `<div class="small">${esc(p)}</div>`).join("")}<div class="note small" style="margin-top:4px">Why this case exists: ${esc(x.g.why)}</div></div>`).join("")}${s.ex.map((e) => `<div class="case fail"><div class="meta">Extra: ${esc(e.r.duty)} · ${esc(MARKETS[e.r.market] || e.r.market || "")} · cites ${esc((e.r.cites || []).join(", "))}</div><div class="small">${(e.r.cites || []).some((c) => PID[c] && PID[c].kind === "Consultation") ? "A consultation proposal is not yet law, so it creates no obligation." : "No passage creates this duty."} It would add a duty to ${e.sites.length ? esc(e.sites.map(nm).join(", ")) : "no site"}.</div></div>`).join("")}</div>`;
    $("cdx-out").innerHTML = h;
    $("cdx-site").onchange = (e) => { site = e.target.value; reg(s); };
    reg(s);
  }

  function reg(s) {
    const st = SITES.find((x) => x.id === site);
    const mine = s.rows.filter((x) => x.g.sites.includes(st.id) || x.sites.includes(st.id));
    $("cdx-reg").innerHTML = `<div class="note small">${esc(st.name)} · permission ${esc(st.permission)} · ${st.it_kw} kW IT · ${st.input_kw} kW total input · heat network within 10 km: ${st.heat10 ? "yes" : "no"}</div>` + mine.map((x) => {
      const want = x.g.sites.includes(st.id), got = x.sites.includes(st.id);
      const pill = want && got ? '<span class="pill good">release has it</span>' : want ? '<span class="pill bad">release misses it</span>' : '<span class="pill warn">release adds it wrongly</span>';
      return `<div class="case${want && got ? " pass" : " fail"}"><div class="meta">${x.g.id} · ${esc(x.g.duty)} ${pill}</div><div class="small">${want ? `${x.g.applies_if ? "Applies at " + esc(fmtT(x.g.applies_if)) + ". " : ""}${x.g.limit ? "Limit: " + esc(fmtT(x.g.limit)) + ". " : ""}Due: ${x.g.deadline || "standing duty"}.` : "Does not apply to this site."}</div>${x.g.cites.map((c) => `<div class="small" style="margin-top:4px"><span class="mono">${c}</span> <span class="note">${esc(PID[c].src)}</span><br>${esc(PID[c].text)}</div>`).join("")}</div>`;
    }).join("") + s.ex.filter((e) => e.sites.includes(st.id)).map((e) => `<div class="case fail"><div class="meta">Extra · ${esc(e.r.duty)} <span class="pill warn">release adds it wrongly</span></div><div class="small">Rests on ${esc((e.r.cites || []).join(", "))}, which creates no duty.</div></div>`).join("");
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("cdx-src").innerHTML = `<div class="note small">Every instrument, market, council, permission and site here is invented for this test set. None of it is real law.</div>` + PASSAGES.map((p) => `<div class="case"><div class="meta"><span class="mono">${p.id}</span> · ${esc(p.kind)} · ${esc(p.src)}</div><div class="small">${esc(p.text)}</div></div>`).join("") +
      `<div class="tablewrap" style="margin-top:10px"><table><tr><th>Site</th><th>Market, city</th><th>Permission</th><th>IT power</th><th>Total input</th><th>Heat network ≤10 km</th></tr>${SITES.map((x) => `<tr><td>${esc(x.name)}</td><td>${MARKETS[x.market]}, ${esc(x.city)}</td><td class="mono">${x.permission}</td><td>${x.it_kw} kW</td><td>${x.input_kw} kW</td><td>${x.heat10 ? "yes" : "no"}</td></tr>`).join("")}</table></div>
      <div class="note small" style="margin-top:6px">Hand-worked site lists ${goldAgrees ? "agree" : "<b>do not agree</b>"} with the rule evaluator on all ${GOLD.length} obligations. Release format: a JSON array of {duty, market, permission?, city?, applies_if {metric, op, value}, exempt_if, limit, deadline, cites}. Duties: ${DUTIES.map(esc).join(", ")}.</div>`;
    $("cdx-json").value = JSON.stringify(RELEASES[current], null, 1);
    $("cdx-go").onclick = render;
    $("cdx-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ passages: PASSAGES, sites: SITES, obligations: GOLD }, null, 2)], { type: "application/json" })); a.download = "clear-decisions-obligation-test-set.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    render();
  });
})();
