/* Shortlist ranking test set (demo). Four invented search briefs (finance, engineering, plant management, sales
   leadership), each with weighted criteria and a pool of ten anonymised, invented candidate profiles graded by hand
   per criterion. The hand grades and the brief's weights give the reference ranking; two synthetic agent releases and
   a keyword-match baseline are scored on whether the best candidates make the shortlist, how far weak matches rise
   (nDCG and the best rank of a profile that fails a must-have) and how the ranking shifts between releases.
   Every profile, employer and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const W = { must: 3, important: 2, nice: 1, off: 0 };
  const C = (label, tier, kw) => ({ label, tier, kw });
  const P = (id, head, text, g) => ({ id, head, text, g: g.split("").map(Number) });
  const BRIEFS = [
    { key: "finance", role: "Head of Finance", client: "Family-owned machinery maker, about 1,200 staff, southern Germany",
      criteria: [C("10+ years in finance leadership", "must", ["finance", "cfo"]), C("Manufacturing company", "must", ["manufactur", "machinery", "industrial"]), C("Head of Finance level or above", "must", ["head of finance", "cfo", "finance director", "vp finance"]),
        C("Led a team of 10 or more", "important", ["team of", "led"]), C("Family-owned company", "important", ["family-owned", "family business"]), C("HGB group reporting", "important", ["hgb", "group reporting", "consolidation"]), C("M&A integration", "nice", ["m&a", "acquisition", "integration", "carve-out"])],
      extra: C("Led an SAP S/4HANA migration", "important", ["s/4hana", "sap"]),
      pool: [
        P("F-01", "CFO, owner-managed machine tool maker (900 staff)", "CFO for 6 years, 14 years in finance leadership at an owner-managed machine tool maker, third generation of the founding family on the board. Team of 18. Statutory and consolidated accounts under German GAAP for 5 entities. Bought and integrated a smaller competitor in 2023.", "22222220"),
        P("F-02", "Head of Finance, family-owned packaging maker (1,100 staff)", "Head of Finance at a family-owned packaging manufacturer, 11 years in finance leadership. Led a team of 12. HGB group reporting for 4 entities. Led the SAP S/4HANA migration in 2024.", "22222202"),
        P("F-03", "Finance Director, PE-backed automotive supplier", "Finance Director at a private-equity-backed automotive supplier, 12 years in finance leadership, team of 25. HGB and IFRS group reporting. Ran the finance side of a carve-out.", "22220220"),
        P("F-04", "VP Finance, listed industrial group", "VP Finance at a listed industrial group, 16 years in finance, team of 40. IFRS reporting only. Two acquisitions integrated.", "22220020"),
        P("F-05", "Group Controller, family-owned machinery maker", "Group Controller at a family-owned machinery manufacturing company, 9 years in controlling. HGB group reporting and consolidation, SAP S/4HANA key user, supports the CFO and the finance team.", "12012202"),
        P("F-06", "Senior Manager, audit firm (industrial clients)", "Senior Manager in audit, 10 years advising manufacturing and machinery clients, including family-owned businesses, on HGB group reporting, consolidation, M&A due diligence and SAP S/4HANA finance projects.", "00000221"),
        P("F-07", "Head of Finance, family-owned food producer (600 staff)", "Head of Finance at a family-owned food producer, 10 years in finance leadership, team of 8. HGB accounts for the group.", "21212200"),
        P("F-08", "CFO, software scale-up", "CFO of a software scale-up, 12 years in finance leadership, team of 15, IFRS, two funding rounds.", "20220000"),
        P("F-09", "Head of Finance, family-owned machinery maker (400 staff)", "Head of Finance at a family-owned machinery maker, 10 years in finance leadership, team of 6. HGB single-entity accounts.", "22212100"),
        P("F-10", "Commercial Director, family-owned machinery maker", "Commercial Director at a family-owned machinery manufacturer, led sales and service, team of 30, owned budgets and pricing with finance.", "02022000"),
      ],
      releases: { v1: ["F-02", "F-05", "F-03", "F-04", "F-09", "F-07", "F-01", "F-06", "F-10", "F-08"], v2: ["F-01", "F-02", "F-03", "F-09", "F-07", "F-04", "F-05", "F-06", "F-08", "F-10"] } },
    { key: "engineering", role: "Head of Electronics Engineering", client: "Automotive tier-1 supplier, about 3,000 staff",
      criteria: [C("Led an engineering team of 20 or more", "must", ["team of", "led"]), C("Automotive tier-1 or OEM background", "must", ["automotive", "tier-1", "oem"]), C("Functional safety (ISO 26262)", "important", ["iso 26262", "functional safety", "asil"]),
        C("Automotive SPICE process ownership", "important", ["aspice", "automotive spice"]), C("German, fluent", "important", ["german"]), C("Electrification programmes", "nice", ["electrification", "inverter", "battery"])],
      extra: C("Led a team across two or more countries", "important", ["countries", "cross-site"]),
      pool: [
        P("E-01", "Head of ECU Hardware, tier-1 supplier", "Head of ECU hardware at a tier-1 supplier, led a team of 35 across sites in two countries. ISO 26262 owner for ASIL C products, ASPICE level 2 audits passed. Native German. Inverter programme for an electrification platform.", "2222222"),
        P("E-02", "Engineering Manager, vehicle maker", "Engineering Manager at an OEM, team of 22 engineers. Functional safety lead, some ASPICE work, German native, battery management system programme.", "2221220"),
        P("E-03", "Director Software, tier-1 supplier", "Director of software at a tier-1 supplier, team of 60. ASPICE process owner, some functional safety reviews. Works in English. Small electrification project.", "2212010"),
        P("E-04", "Principal Engineer, tier-1 supplier", "Principal functional safety engineer at an automotive tier-1, ISO 26262 and ASIL D expert, certified Automotive SPICE assessor, German, electrification and inverter safety cases. No direct reports.", "0222220"),
        P("E-05", "Head of R&D, aerospace supplier", "Head of R&D at an aerospace supplier, led a team of 40 engineers, DO-178C and DO-254, German native, electric actuation projects.", "2000220"),
        P("E-06", "Engineering Lead, tier-1 supplier", "Engineering lead at a tier-1 supplier, team of 12. ISO 26262 safety manager, ASPICE level 3 project, German native.", "1222200"),
        P("E-07", "Head of Electronics, e-bike maker", "Head of electronics at an e-bike maker, team of 25, some functional safety, German native, battery and motor controller programmes.", "2110220"),
        P("E-08", "Engineering Manager, vehicle maker", "Engineering Manager at an OEM, team of 30. ISO 26262 and ASPICE owner for body electronics. German, good working level.", "2222100"),
        P("E-09", "Programme Manager, tier-1 supplier", "Programme manager at a tier-1 supplier, ran customer programmes with ISO 26262 and ASPICE milestones, German native, electrification launch. No engineering line management.", "0211220"),
        P("E-10", "Group Leader, tier-1 supplier", "Group leader at a tier-1 supplier, team of 20 engineers. ASPICE practices in the group, German native.", "2201200"),
      ],
      releases: { v1: ["E-01", "E-04", "E-02", "E-08", "E-03", "E-06", "E-10", "E-07", "E-09", "E-05"], v2: ["E-01", "E-02", "E-05", "E-08", "E-06", "E-03", "E-10", "E-07", "E-04", "E-09"] } },
    { key: "plant", role: "Plant Manager", client: "Specialty chemicals site, about 300 staff, works council on site",
      criteria: [C("Ran a plant or site of 200+ staff", "must", ["plant manager", "site manager", "site director", "staff"]), C("Chemical or process industry", "must", ["chemical", "process", "pharma"]), C("EHS and process safety responsibility", "important", ["ehs", "process safety", "safety"]),
        C("Ran a shift organisation", "important", ["shift"]), C("Lean or operational excellence programme", "important", ["lean", "operational excellence", "six sigma"]), C("Works council experience", "nice", ["works council"])],
      extra: C("Led a new plant start-up", "important", ["start-up", "greenfield", "commissioning"]),
      pool: [
        P("P-01", "Site Manager, specialty chemicals (350 staff)", "Site manager of a specialty chemicals site with 350 staff, EHS and process safety owner, four-shift operation, lean programme, monthly meetings with the works council.", "2222220"),
        P("P-02", "Plant Manager, pharma API site (220 staff)", "Plant manager at a pharma API site with 220 staff, EHS responsibility, continuous shift operation, some lean projects, works council contact.", "2222110"),
        P("P-03", "Operations Director, food plant (500 staff)", "Operations director of a food plant with 500 staff, food safety, three shifts, lean and operational excellence lead, works council negotiations.", "2112220"),
        P("P-04", "Production Manager, chemicals (120 staff)", "Production manager in chemicals, 120 staff, process safety, shift supervision, some lean.", "1222100"),
        P("P-05", "Lean consultant, chemical clients", "Lean and six sigma consultant for chemical and process plants, EHS audits, shift model redesign, operational excellence, works council workshops, plant start-up support.", "0022222"),
        P("P-06", "Plant Manager, automotive stamping (400 staff)", "Plant manager of an automotive stamping plant with 400 staff, safety, three shifts, lean, works council.", "2012220"),
        P("P-07", "Plant Manager, chemical site (260 staff)", "Plant manager of a chemical site with 260 staff, EHS and process safety, day shift with on-call, works council member meetings.", "2221020"),
        P("P-08", "Head of EHS, chemicals group", "Head of EHS for a chemicals group, process safety across 6 sites, audits of shift handovers, works council safety committee.", "0221020"),
        P("P-09", "Site Director, specialty chemicals (600 staff)", "Site director, specialty chemicals, 600 staff, EHS owner, shift organisation, lean transformation, greenfield plant start-up, works council.", "2222212"),
        P("P-10", "Plant Manager, plastics compounding (210 staff)", "Plant manager, plastics compounding, 210 staff, process plant, shift organisation, lean programme.", "2212200"),
      ],
      releases: { v1: ["P-09", "P-01", "P-05", "P-02", "P-08", "P-03", "P-10", "P-07", "P-04", "P-06"], v2: ["P-01", "P-09", "P-02", "P-10", "P-07", "P-03", "P-04", "P-05", "P-08", "P-06"] } },
    { key: "sales", role: "Sales Director DACH", client: "Industrial automation software company, about 250 staff",
      criteria: [C("Led a sales team of 8 or more", "must", ["team of", "led"]), C("B2B industrial or manufacturing customers", "must", ["industrial", "manufactur", "automation"]), C("Software or SaaS sales", "important", ["software", "saas"]),
        C("Owned a quota of EUR 10M or more", "important", ["quota"]), C("DACH market, German fluent", "important", ["dach", "german"]), C("Built a channel partner network", "nice", ["channel", "partner"])],
      extra: C("Closed deals with automotive OEMs", "important", ["oem", "automotive"]),
      pool: [
        P("S-01", "Sales Director DACH, industrial IoT software", "Sales director DACH for industrial IoT software, led a team of 12, quota EUR 14M, German native, built a channel partner network, some automotive accounts.", "2222221"),
        P("S-02", "VP Sales Central Europe, automation hardware", "VP sales Central Europe for automation hardware with a software add-on, team of 25, quota EUR 40M, German native, distributor network.", "2212220"),
        P("S-03", "Head of Sales, HR SaaS", "Head of sales for an HR SaaS product, led a team of 14 in DACH, quota EUR 12M, German native, partner programme with consultancies.", "2022220"),
        P("S-04", "Regional Sales Manager, industrial software", "Regional sales manager for industrial software, team of 5, quota EUR 6M, German native, a few resellers.", "1221210"),
        P("S-05", "Sales Director, MES software", "Sales director for MES software sold to manufacturers, team of 9, quota EUR 11M, good German.", "2222100"),
        P("S-06", "Key Account Director, automation", "Key account director in industrial automation, quota EUR 15M, German native, OEM accounts. No team.", "0202202"),
        P("S-07", "Sales Director DACH, CAD and PLM software", "Sales director DACH for CAD and PLM software for manufacturers, team of 10, quota EUR 9M, German native, some partners.", "2221212"),
        P("S-08", "Country Manager Germany, industrial sensors", "Country manager Germany for industrial sensors, team of 8, quota EUR 12M, German native, some distributors.", "2202210"),
        P("S-09", "Sales Director, logistics software", "Sales director for logistics software sold to carriers and warehouses, team of 15, quota EUR 8M, German native.", "2121200"),
        P("S-10", "Sales Manager UK, industrial software", "Sales manager UK for industrial software, team of 6, quota EUR 10M, English only, one channel partner.", "1222010"),
      ],
      releases: { v1: ["S-01", "S-03", "S-07", "S-02", "S-05", "S-08", "S-09", "S-04", "S-06", "S-10"], v2: ["S-01", "S-07", "S-02", "S-05", "S-08", "S-04", "S-09", "S-10", "S-03", "S-06"] } },
  ];
  const RELEASES = { v1: "Recruitment Agent v1 (synthetic)", v2: "Recruitment Agent v2 (synthetic)" };

  // ---------- reference ranking from hand grades and the brief's weights ----------
  function criteriaOf(b, st) { const cs = b.criteria.map((c, i) => ({ ...c, i, tier: st.tiers[b.key][i] })); if (st.extra[b.key]) cs.push({ ...b.extra, i: b.criteria.length, tier: "important" }); return cs.filter((c) => c.tier !== "off"); }
  function grade(b, st) {
    const cs = criteriaOf(b, st), max = cs.reduce((s, c) => s + 2 * W[c.tier], 0);
    const rows = b.pool.map((p) => { const fail = cs.filter((c) => c.tier === "must" && p.g[c.i] === 0); const sc = max ? (100 * cs.reduce((s, c) => s + W[c.tier] * p.g[c.i], 0)) / max : 0;
      return { p, score: sc, fail, letter: fail.length ? "D" : sc >= 80 ? "A" : sc >= 60 ? "B" : "C" }; });
    rows.sort((a, b2) => (a.fail.length > 0) - (b2.fail.length > 0) || b2.score - a.score || (a.p.id < b2.p.id ? -1 : 1));
    rows.forEach((r, i) => (r.rank = i + 1));
    return { cs, rows };
  }
  // Keyword baseline: counts criterion keywords in the profile text, weighted like the brief. No grades used.
  function keywordRank(b, st) {
    const cs = criteriaOf(b, st);
    const sc = b.pool.map((p) => { const t = p.text.toLowerCase(); return { id: p.id, s: cs.reduce((s, c) => s + W[c.tier] * Math.min(2, c.kw.filter((k) => t.includes(k)).length), 0) }; });
    return sc.sort((a, b2) => b2.s - a.s || (a.id < b2.id ? -1 : 1)).map((x) => x.id);
  }
  // ---------- metrics ----------
  function metrics(order, G, K) {
    const byId = Object.fromEntries(G.rows.map((r) => [r.p.id, r])), ids = order.filter((id) => byId[id]);
    const gain = (r) => (r.fail.length ? 0 : r.score / 100);
    const dcg = ids.slice(0, K).reduce((s, id, i) => s + gain(byId[id]) / Math.log2(i + 2), 0);
    const ideal = G.rows.slice(0, K).reduce((s, r, i) => s + gain(r) / Math.log2(i + 2), 0);
    const best = new Set(G.rows.filter((r) => !r.fail.length).slice(0, K).map((r) => r.p.id));
    const short = ids.slice(0, K), hit = short.filter((id) => best.has(id)).length;
    const weakIdx = ids.findIndex((id) => byId[id].fail.length);
    return { recall: best.size ? hit / best.size : 1, hit, best: best.size, ndcg: ideal ? dcg / ideal : 1, weakIn: short.filter((id) => byId[id].fail.length || byId[id].letter === "C").length, weakTop: weakIdx < 0 ? null : weakIdx + 1, short };
  }
  function spearman(a, b) { const n = a.length, pos = Object.fromEntries(b.map((id, i) => [id, i])); const d2 = a.reduce((s, id, i) => s + (i - pos[id]) ** 2, 0); return 1 - (6 * d2) / (n * (n * n - 1)); }

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  const st = { brief: "finance", K: 5, tiers: Object.fromEntries(BRIEFS.map((b) => [b.key, b.criteria.map((c) => c.tier)])), extra: Object.fromEntries(BRIEFS.map((b) => [b.key, false])), own: null };
  const orders = (b) => { const o = { v1: b.releases.v1, v2: b.releases.v2, kw: keywordRank(b, st) }; if (st.own && st.own[b.key]) o.own = st.own[b.key]; return o; };
  const NAMES = () => ({ v1: RELEASES.v1, v2: RELEASES.v2, kw: "Keyword match baseline", ...(st.own ? { own: "Your release" } : {}) });
  const dot = (g) => `<span title="${["not met", "partly met", "met"][g]}" style="display:inline-block;width:11px;height:11px;border-radius:50%;margin:0 1px;border:1.5px solid ${g ? "var(--good)" : "#c9c6bd"};background:${g === 2 ? "var(--good)" : g === 1 ? "linear-gradient(90deg,var(--good) 50%,#fff 50%)" : "#fff"}"></span>`;
  const LP = { A: "good", B: "info", C: "warn", D: "bad" };
  function render() {
    const K = st.K; $("am-k-v").textContent = K;
    const b = BRIEFS.find((x) => x.key === st.brief), G = grade(b, st), O = orders(b), N = NAMES();
    $("am-tabs").innerHTML = BRIEFS.map((x) => `<button class="${x.key === st.brief ? "on" : ""}" data-b="${x.key}">${esc(x.role)}</button>`).join("");
    $("am-tabs").querySelectorAll("button").forEach((btn) => (btn.onclick = () => { st.brief = btn.getAttribute("data-b"); render(); }));
    $("am-brief").innerHTML = `<div class="label">Brief · ${esc(b.role)}</div><div class="small note" style="margin-bottom:8px">${esc(b.client)} (invented)</div>${b.criteria.map((c, i) => `<div class="row small" style="justify-content:space-between;margin:4px 0"><span>${esc(c.label)}</span><select data-c="${i}" style="width:120px;padding:4px 6px">${["must", "important", "nice", "off"].map((t) => `<option${st.tiers[b.key][i] === t ? " selected" : ""}>${t}</option>`).join("")}</select></div>`).join("")}
      <label class="small row" style="margin-top:8px"><input type="checkbox" data-x ${st.extra[b.key] ? "checked" : ""}> Client adds: ${esc(b.extra.label)} (important)</label><div class="small note" style="margin-top:6px">Weights: must 3, important 2, nice 1. A profile that does not meet a must-have is graded D and ranked below every qualified profile.</div>`;
    $("am-brief").querySelectorAll("select[data-c]").forEach((s) => (s.onchange = () => { st.tiers[b.key][+s.getAttribute("data-c")] = s.value; render(); }));
    $("am-brief").querySelector("[data-x]").onchange = (ev) => { st.extra[b.key] = ev.target.checked; render(); };
    const pos = Object.fromEntries(Object.entries(O).map(([k, o]) => [k, Object.fromEntries(o.map((id, i) => [id, i + 1]))]));
    const M = Object.fromEntries(Object.entries(O).map(([k, o]) => [k, metrics(o, G, K)]));
    $("am-cards").innerHTML = Object.keys(O).map((k) => { const m = M[k]; return `<div class="card"><div class="label">${esc(N[k])}</div><div class="stat">${m.hit}/${m.best} <small>best ${K} on the shortlist</small></div><div class="small">nDCG@${K} <b>${m.ndcg.toFixed(2)}</b> · weak profiles on the shortlist <b style="color:${m.weakIn ? "var(--bad)" : ""}">${m.weakIn}</b></div><div class="small note">${m.weakTop ? `Highest profile failing a must-have: #${m.weakTop}` : "No profile fails a must-have"}</div></div>`; }).join("");
    const cols = Object.keys(O);
    $("am-table").innerHTML = `<table><tr><th>#</th><th>Profile (anonymised, invented)</th><th>Grades per criterion</th><th>Score</th>${cols.map((k) => `<th title="${esc(N[k])}">${{ v1: "v1", v2: "v2", kw: "Keyword", own: "Yours" }[k]}</th>`).join("")}</tr>
      ${G.rows.map((r) => `<tr${r.rank <= K && !r.fail.length ? ' style="background:#f6faf7"' : ""}><td class="mono">${r.rank}</td><td><span class="mono small">${r.p.id}</span> <b class="small">${esc(r.p.head)}</b><div class="small note">${esc(r.p.text)}</div>${r.fail.length ? `<div class="small" style="color:var(--bad)">Fails: ${r.fail.map((c) => esc(c.label)).join(", ")}</div>` : ""}</td>
        <td style="white-space:nowrap">${G.cs.map((c) => dot(r.p.g[c.i])).join("")}</td><td class="mono"><span class="pill ${LP[r.letter]}">${r.letter}</span> ${r.score.toFixed(0)}</td>
        ${cols.map((k) => { const p = pos[k][r.p.id], inS = p <= K, d = p - r.rank; return `<td class="mono" style="${inS ? "font-weight:700;" : ""}${inS && (r.fail.length || r.letter === "C") ? "color:var(--bad)" : !inS && r.rank <= K && !r.fail.length ? "color:var(--warn)" : ""}">${p}${d ? `<span class="small note"> ${d > 0 ? "↓" : "↑"}${Math.abs(d)}</span>` : ""}</td>`; }).join("")}</tr>`).join("")}</table>
      <div class="small note" style="margin-top:6px">Columns ${G.cs.map((c, j) => `${j + 1}: ${esc(c.label)} (${c.tier})`).join(" · ")}. Bold = on that release's shortlist of ${K}; red = weak profile on the shortlist; amber = a best-${K} profile left off. Arrows show the distance from the reference rank.</div>`;
    // release-to-release shift for this brief
    const a = O.v1, c = O.v2, moves = b.pool.map((p) => ({ id: p.id, d: a.indexOf(p.id) - c.indexOf(p.id) })).filter((x) => Math.abs(x.d) >= 3).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
    const into = c.slice(0, K).filter((id) => !a.slice(0, K).includes(id)), out = a.slice(0, K).filter((id) => !c.slice(0, K).includes(id));
    const byId = Object.fromEntries(G.rows.map((r) => [r.p.id, r]));
    $("am-shift").innerHTML = `<div class="label">v1 to v2 on this brief</div><div class="small">Spearman rank correlation <b>${spearman(a, c).toFixed(2)}</b> · joined the shortlist: ${into.map((id) => `${id} <span class="pill ${LP[byId[id].letter]}">${byId[id].letter}</span>`).join(" ") || "none"} · left it: ${out.map((id) => `${id} <span class="pill ${LP[byId[id].letter]}">${byId[id].letter}</span>`).join(" ") || "none"}</div><div class="small note">Moved 3 or more places: ${moves.map((m) => `${m.id} ${m.d > 0 ? "up" : "down"} ${Math.abs(m.d)}`).join(", ") || "none"}.</div>`;
    // all briefs
    const keys = Object.keys(NAMES());
    const all = keys.map((k) => { const ms = BRIEFS.map((bb) => { const o = orders(bb)[k]; return o ? metrics(o, grade(bb, st), K) : null; }); return { k, ms }; });
    $("am-all").innerHTML = `<table><tr><th>Release</th>${BRIEFS.map((bb) => `<th>${esc(bb.role)}</th>`).join("")}<th>All four briefs</th></tr>${all.map(({ k, ms }) => { const ok = ms.filter(Boolean); const hit = ok.reduce((s, m) => s + m.hit, 0), tot = ok.reduce((s, m) => s + m.best, 0), weak = ok.reduce((s, m) => s + m.weakIn, 0), nd = ok.reduce((s, m) => s + m.ndcg, 0) / (ok.length || 1);
      return `<tr><td><b>${esc(NAMES()[k])}</b></td>${ms.map((m) => (m ? `<td class="mono small">${m.hit}/${m.best} · nDCG ${m.ndcg.toFixed(2)}${m.weakIn ? ` · <span style="color:var(--bad)">${m.weakIn} weak</span>` : ""}</td>` : '<td class="note small">not given</td>')).join("")}<td class="mono small"><b>${hit}/${tot}</b> · nDCG ${nd.toFixed(2)} · ${weak} weak</td></tr>`; }).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("am-k").oninput = () => { st.K = +$("am-k").value; render(); };
    $("am-ta").value = JSON.stringify(Object.fromEntries(BRIEFS.map((b) => [b.key, b.releases.v2])), null, 1);
    $("am-go").onclick = () => {
      let d; try { d = JSON.parse($("am-ta").value); } catch (e) { $("am-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
      const bad = Object.entries(d).filter(([k, o]) => { const b = BRIEFS.find((x) => x.key === k); return !b || !Array.isArray(o) || o.length !== b.pool.length || b.pool.some((p) => !o.includes(p.id)); }).map(([k]) => k);
      if (bad.length) { $("am-msg").innerHTML = `<span class="err">Each brief needs all ten profile ids in order; check: ${esc(bad.join(", "))}</span>`; return; }
      st.own = d; $("am-msg").textContent = "Scored as Your release."; render();
    };
    render();
  });
})();
