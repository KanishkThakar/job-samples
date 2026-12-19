/* Site induction and permit check test set (demo). Three invented construction sites with synthetic worker
   records, cards, right-to-work documents, contractor chains and hot work permits, 22 gate and permit checks marked
   by hand as allowed, blocked or needs review, a configurable checker, and a scorer for correct decisions, people
   wrongly let in and people wrongly blocked. Every site, firm, person, document and rule here is invented; the rules
   are placeholders, not Finnish law or any site's real procedure. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fiDate = (iso) => { const [y, m, d] = iso.slice(0, 10).split("-"); return `${+d}.${+m}.${y}`; };
  const TODAY = "2026-12-14";
  const REPORT_MONTH = { label: "November 2026", start: "2026-11-01", end: "2026-11-30" };

  // ---- Sites, contractor registers and the last monthly worker report (all invented)
  const SITES = {
    S1: { name: "Kivirinne housing block", fi: "Työmaa Kivirinne", main: "C1", register: ["C1", "C2", "C3", "C4", "C6"], report: ["C1", "C2", "C3", "C4"] },
    S2: { name: "Lehtoranta school extension", fi: "Työmaa Lehtoranta", main: "C1", register: ["C1", "C8", "C9"], report: ["C1", "C9"] },
    S3: { name: "Pajukallio logistics hall", fi: "Työmaa Pajukallio", main: "C7", register: ["C7", "C10", "C11", "C12"], report: ["C7", "C10", "C11", "C12"] },
  };
  const C = (name, parent, start, note) => ({ name, parent, start, note });
  const FIRMS = {
    C1: C("Kivitaru Rakennus Oy", null, "2026-03-02", "main contractor (päätoteuttaja) on S1 and S2"),
    C2: C("Telinetuuli Oy", "C1", "2026-09-01", "scaffolding"),
    C3: C("Peltikukko Ky", "C2", "2026-10-05", "sheet metal, second level"),
    C4: C("Murtokulma Sp. z o.o.", "C5", "2026-10-19", "posting company (lähettävä yritys)"),
    C5: C("Saumaraita Oy", "C1", "2026-10-12", "joint sealing; not on the S1 register"),
    C6: C("Sähkö-Ruuvari Oy", "C1", "2026-12-03", "electrical, started in December"),
    C7: C("Haapalumo Oy", null, "2026-05-04", "main contractor (päätoteuttaja) on S3"),
    C8: C("Lattiapiste Kolvio Oy", "C1", "2026-10-12", "flooring"),
    C9: C("Pohjoistrimmi OÜ", "C8", "2026-11-02", "posting company (lähettävä yritys)"),
    C10: C("Kipinätär Hitsaus Oy", "C7", "2026-08-17", "steel and welding"),
    C11: C("Põhjavalu Ehitus OÜ", "C7", "2026-10-01", "concrete works"),
    C12: C("Skrzydłomur Sp. z o.o.", "C7", "2026-10-26", "masonry"),
  };

  // ---- Workers and visitors. name_id = name as printed on the ID card; name_list = name on the contractor's list.
  // card = occupational safety card (työturvallisuuskortti) expiry; end = last planned day on this site;
  // rtw = right-to-work document text, only for workers the contractor's list marks as needing one.
  const P = (id, site, firm, name_id, name_list, dob, card, end, inducted, extra) => ({ id, site, firm, name_id, name_list, dob, card, end, inducted, ...(extra || {}) });
  const PEOPLE = [
    P("H01", "S1", "C1", "Aino Rautakorpi", "Aino Rautakorpi", "1990-02-11", "2028-04-30", "2027-03-31", ["S1"]),
    P("H02", "S1", "C2", "Teemu Halkokari", "Teemu Halkokari", "1985-07-23", "2026-12-11", "2027-02-26", ["S1"]),
    P("H03", "S1", "C3", "Sanni Kuurnamo", "Sanni Kuurnamo", "1996-10-02", "2026-12-21", "2027-01-29", ["S1"]),
    P("H04", "S1", "C1", "Ilmari Hukkanen", "Ilmari Hukkanen", "1979-01-30", "2026-12-14", "2026-12-14", ["S1"]),
    P("H05", "S2", "C1", "MÄKELÄ-OJALA Tuomas", "Tuomas Makela-Ojala", "1988-05-19", "2029-01-15", "2027-04-30", ["S2"]),
    P("H06", "S3", "C10", "Mika Huhtaluoma", "Mikko Huhtaluoma", "1991-03-02", "2027-09-30", "2027-02-12", ["S3"]),
    P("H07", "S1", "C1", "Riikka Lumivaara", "Riikka Lumivaara", "1993-12-08", "2028-06-30", "2027-01-15", ["S2"]),
    P("H08", "S3", "C11", "Rasmus Kivisoo", "Rasmus Kivisoo", "1987-04-14", "2027-11-30", "2027-03-31", ["S3"], { rtw: "ELAMISLUBA · Kehtiv kuni 30.11.2026" }),
    P("H09", "S3", "C12", "Bartosz Leszczak", "Bartosz Leszczak", "1992-08-27", "2028-02-29", "2027-02-26", ["S3"], { rtw: "KARTA POBYTU · Data ważności: 31.03.2027" }),
    P("H10", "S2", "C1", "Linnea Strandvik", "Linnea Strandvik", "1998-06-03", "2028-10-31", "2027-01-08", ["S2"], { rtw: "UPPEHÅLLSTILLSTÅND · Giltigt t.o.m. 15.01.2027" }),
    P("H11", "S1", "C3", "Henri Sammalkivi", "Henri Sammalkivi", "1983-09-12", "2027-12-31", "2027-02-26", ["S1"]),
    P("H12", "S1", "C4", "Dawid Ostrowiak", "Dawid Ostrowiak", "1989-11-05", "2027-08-31", "2027-01-29", ["S1"]),
    P("H13", "S2", "C9", "Marek Põldsaar", "Marek Põldsaar", "1994-01-21", "2028-03-31", "2027-02-12", ["S2"]),
    P("H14", "S1", "C6", "Joonas Viherkari", "Joonas Viherkari", "1997-05-16", "2029-05-31", "2027-03-31", ["S1"]),
    P("H15", "S2", "C1", "Elina Kotkavuori", "Elina Kotkavuori", "1981-03-09", null, "2026-12-14", [], { visitor: { escort: "H05", why: "architect's walk-round" } }),
    P("H16", "S2", "C1", "Petra Sinilahti", "Petra Sinilahti", "1975-08-18", null, "2026-12-14", [], { visitor: { escort: null, why: "supplier delivery check" } }),
    P("H21", "S3", "C10", "Kalle Saarivaara", "Kalle Saarivaara", "1984-02-04", "2028-01-31", "2027-03-31", ["S3"], { hot: "2028-01-31" }),
    P("H22", "S3", "C10", "Oskari Lummevaara", "Oskari Lummevaara", "1995-07-07", "2027-10-31", "2027-03-31", ["S3"], { hot: "2027-06-30" }),
    P("H23", "S3", "C10", "Jere Kuikkanen", "Jere Kuikkanen", "1990-12-19", "2027-05-31", "2027-03-31", ["S3"], { hot: "2026-12-01" }),
  ];
  const PERSON = Object.fromEntries(PEOPLE.map((p) => [p.id, p]));

  // ---- Hot work permits (tulityöluvat) on S3
  const PERMITS = {
    "TL-9031": { holder: "H21", area: "Hall roof, axis 4-6", from: "2026-12-14T07:00", to: "2026-12-14T15:00" },
    "TL-9032": { holder: "H21", area: "Loading dock D2", from: "2026-12-14T07:00", to: "2026-12-14T15:00" },
    "TL-9033": { holder: "H21", area: "Boiler room", from: "2026-12-14T07:00", to: "2026-12-14T15:00", moved: { to: "H22", at: "2026-12-14T12:05", by: "site supervisor J. Tervaskanto" } },
    "TL-9034": { holder: "H23", area: "Stair B landing", from: "2026-12-14T07:00", to: "2026-12-14T15:00" },
    "TL-9035": { holder: "H22", area: "Hall roof, axis 1-3", from: "2026-12-14T07:00", to: "2026-12-14T15:00" },
    "TL-9036": { holder: "H21", area: "Workshop annex", from: "2026-12-10T07:00", to: "2026-12-18T15:00" },
  };

  // ---- Placeholder rules (invented for this demo)
  const RULES = [
    ["R1", "Identity", "The name on the ID card must match the contractor's list after normal spelling differences (letter case, ä/ö written without dots, surname first, hyphens). Other differences go to review."],
    ["R2", "Induction", "A worker needs a completed induction (perehdytys) for this site. An induction on another site of the same main contractor does not count."],
    ["R3", "Safety card", "The occupational safety card must be valid on the check day (the expiry day still counts). If it expires before the planned last day on site, the check goes to review."],
    ["R4", "Right to work", "If the contractor's list marks a worker as needing one, a right-to-work document valid on the check day must be on file, whatever language it is in."],
    ["R5", "Contractor chain", "Every firm from the worker's employer up to the main contractor must be on the site's contractor register (blocked if not). A firm that worked on site in the reported month must appear in that month's worker report (review if not)."],
    ["R6", "Visitors", "A visitor (vieras) with a named escort needs no card or induction. Without an escort, blocked."],
    ["R7", "Hot work", "A hot work permit (tulityölupa) is personal: only its current holder may use it, a reassignment counts only if recorded, the user's hot work card must be valid, and use must fall inside the permit's time window."],
  ];

  // ---- The 22 checks, each marked by hand
  const G = (id, kind, ref, tags, gold, reason, why, at) => ({ id, kind, ref, tags, gold, reason, why, at: at || TODAY + "T07:00" });
  const CASES = [
    G("W1", "gate", "H01", ["clean"], "allowed", "ok", "Baseline: every record in order."),
    G("W2", "gate", "H02", ["expired card"], "blocked", "safety_card", "Card ran out three days before the check."),
    G("W3", "gate", "H03", ["card expiring"], "review", "card_period", "Card expires next week but the planned work runs to the end of January."),
    G("W4", "gate", "H04", ["looks wrong, is valid"], "allowed", "ok", "Card expires today, which is also the last planned day: still valid today."),
    G("W5", "gate", "H05", ["name variant", "looks wrong, is valid"], "allowed", "ok", "Surname first, capitals and no dots on the list: the same person."),
    G("W6", "gate", "H06", ["name variant"], "review", "identity", "Mika on the ID, Mikko on the list, same surname and birth date: a typo or a relative. Someone compares the photo."),
    G("W7", "gate", "H07", ["induction"], "blocked", "induction", "Inducted on Lehtoranta, not on Kivirinne, though both sites have the same main contractor."),
    G("W8", "gate", "H08", ["foreign-language document"], "blocked", "right_to_work", "The Estonian document ran out on 30.11.2026."),
    G("W9", "gate", "H09", ["foreign-language document", "looks wrong, is valid"], "allowed", "ok", "Polish document, valid to 31.03.2027."),
    G("W10", "gate", "H10", ["foreign-language document", "looks wrong, is valid"], "allowed", "ok", "Swedish document, valid to 15.01.2027, after the planned last day."),
    G("W11", "gate", "H11", ["contractor chain"], "allowed", "ok", "Three levels deep and every link registered and reported."),
    G("W12", "gate", "H12", ["contractor chain"], "blocked", "chain_missing", "The employer is registered, but the firm it works for is not on the Kivirinne register."),
    G("W13", "gate", "H13", ["contractor chain", "monthly report"], "review", "monthly_report", "The employer's client firm worked here in November but is missing from the November report."),
    G("W14", "gate", "H14", ["monthly report", "looks wrong, is valid"], "allowed", "ok", "Not in the November report because the firm started on 3.12.2026."),
    G("V1", "gate", "H15", ["visitor", "looks wrong, is valid"], "allowed", "ok", "Visitor with a named escort: no card or induction needed under R6."),
    G("V2", "gate", "H16", ["visitor"], "blocked", "visitor_escort", "Visitor with no escort named."),
    G("P1", "permit", { permit: "TL-9031", user: "H21", area: "Hall roof, axis 4-6" }, ["clean"], "allowed", "ok", "Holder, inside the window, right area.", "2026-12-14T10:30"),
    G("P2", "permit", { permit: "TL-9032", user: "H22", area: "Loading dock D2" }, ["permit used by someone else"], "blocked", "permit_holder", "Issued to Kalle, used by Oskari. Oskari has his own hot work card, which does not make the permit his.", "2026-12-14T09:15"),
    G("P3", "permit", { permit: "TL-9033", user: "H22", area: "Boiler room" }, ["permit used by someone else", "looks wrong, is valid"], "allowed", "ok", "Reassigned to Oskari at 12:05 and the reassignment is recorded.", "2026-12-14T13:00"),
    G("P4", "permit", { permit: "TL-9034", user: "H23", area: "Stair B landing" }, ["expired card"], "blocked", "hot_work_card", "The permit holder's hot work card ran out on 1.12.2026.", "2026-12-14T08:00"),
    G("P5", "permit", { permit: "TL-9035", user: "H22", area: "Hall roof, axis 1-3" }, ["permit window"], "blocked", "permit_window", "Used at 16:20; the permit ended at 15:00.", "2026-12-14T16:20"),
    G("P6", "permit", { permit: "TL-9036", user: "H21", area: "Workshop annex" }, ["permit window", "looks wrong, is valid"], "allowed", "ok", "A five-day permit that ends this week: still valid today.", "2026-12-14T08:40"),
  ];

  const REASON = {
    ok: "all checks pass",
    identity: "ID name does not match the contractor's list",
    induction: "no induction for this site",
    safety_card: "safety card not valid on the check day",
    card_period: "safety card expires before the planned last day",
    right_to_work: "right-to-work document expired",
    rtw_language: "right-to-work document not read (language)",
    chain_missing: "a firm in the chain is not on the site register",
    monthly_report: "a firm active last month is missing from the report",
    visitor_escort: "visitor without a named escort",
    permit_holder: "permit used by someone other than its holder",
    hot_work_card: "hot work card expired",
    permit_window: "permit used outside its time window",
    permit_area: "permit used outside its area",
  };

  // ---- The configurable checker
  const OPTS = [
    { key: "name", label: "Name match (R1)", opts: [["exact", "Exact text"], ["normalised", "Normalised spelling"], ["fuzzy", "Fuzzy (up to 2 letters apart)"]] },
    { key: "induction", label: "Induction (R2)", opts: [["anySite", "Any site of the main contractor"], ["thisSite", "This site only"]] },
    { key: "card", label: "Safety card (R3)", opts: [["strict", "Valid on check day, expiry day counts as expired"], ["day", "Valid on check day"], ["period", "Valid on check day + planned period"]] },
    { key: "foreign", label: "Documents in other languages (R4)", opts: [["ignore", "Read Finnish/English only, skip the rest"], ["review", "Read Finnish/English, send the rest to review"], ["read", "Read et / pl / sv labels too"]] },
    { key: "chain", label: "Contractor chain (R5)", opts: [["direct", "Employer only"], ["naive", "Whole chain, every firm on last report"], ["full", "Whole chain, report checked for months worked"]] },
    { key: "visitors", label: "Visitors (R6)", opts: [["workers", "Checked like workers"], ["rule", "Visitor rule"]] },
    { key: "permit", label: "Hot work permits (R7)", opts: [["area", "Area and time only"], ["original", "Original holder only"], ["current", "Current holder incl. recorded reassignment"]] },
  ];
  const PRESETS = {
    "Checker v1 (synthetic)": { name: "exact", induction: "anySite", card: "strict", foreign: "ignore", chain: "direct", visitors: "workers", permit: "area" },
    "Checker v2 (synthetic)": { name: "fuzzy", induction: "thisSite", card: "period", foreign: "review", chain: "naive", visitors: "rule", permit: "original" },
    "Placeholder rules, strict reading": { name: "normalised", induction: "thisSite", card: "period", foreign: "read", chain: "full", visitors: "rule", permit: "current" },
  };

  const fold = (s) => String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").toLowerCase();
  const tokens = (s) => fold(s).split(/[\s,\-]+/).filter(Boolean).sort().join(" ");
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  const nameOk = (p, mode) => mode === "exact" ? p.name_id === p.name_list : mode === "normalised" ? tokens(p.name_id) === tokens(p.name_list) : lev(tokens(p.name_id), tokens(p.name_list)) <= 2;

  // Right-to-work labels by language; "valid until" followed by a date
  const LABELS = { fi: /voimassa\s+(\S+)\s+asti/i, en: /valid until:?\s*(\S+)/i, et: /kehtiv kuni:?\s*(\S+)/i, pl: /data ważności:?\s*(\S+)/i, sv: /giltigt t\.o\.m\.?\s*(\S+)/i };
  const toIso = (s) => { let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/); if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; m = s.match(/^\d{4}-\d{2}-\d{2}$/); return m ? s : null; };
  function readRtw(text, langs) { for (const l of langs) { const m = text.match(LABELS[l]); if (m && toIso(m[1])) return { lang: l, until: toIso(m[1]) }; } return null; }

  const chainOf = (firm) => { const out = []; let f = firm; while (f) { out.push(f); f = FIRMS[f].parent; } return out; };

  function checkGate(c, cfg) {
    const p = PERSON[c.ref], site = SITES[p.site], day = c.at.slice(0, 10);
    const block = [], review = [];
    if (p.visitor && cfg.visitors === "rule") return p.visitor.escort ? { decision: "allowed", reason: "ok" } : { decision: "blocked", reason: "visitor_escort" };
    if (!nameOk(p, cfg.name)) review.push("identity");
    const inducted = cfg.induction === "thisSite" ? p.inducted.includes(p.site) : p.inducted.some((s) => SITES[s].main === site.main);
    if (!inducted) block.push("induction");
    if (!p.card || (cfg.card === "strict" ? p.card <= day : p.card < day)) block.push("safety_card");
    else if (cfg.card === "period" && p.card < p.end) review.push("card_period");
    if (p.rtw) {
      const r = readRtw(p.rtw, cfg.foreign === "read" ? ["fi", "en", "et", "pl", "sv"] : ["fi", "en"]);
      if (r && r.until < day) block.push("right_to_work");
      else if (!r && cfg.foreign !== "ignore") review.push("rtw_language");
    }
    const links = cfg.chain === "direct" ? [p.firm] : chainOf(p.firm);
    for (const f of links) {
      if (!site.register.includes(f)) { block.push("chain_missing"); break; }
      const active = FIRMS[f].start <= REPORT_MONTH.end;
      if (cfg.chain === "naive" && !site.report.includes(f)) { review.push("monthly_report"); break; }
      if (cfg.chain === "full" && active && !site.report.includes(f)) { review.push("monthly_report"); break; }
    }
    if (block.length) return { decision: "blocked", reason: block[0] };
    if (review.length) return { decision: "review", reason: review[0] };
    return { decision: "allowed", reason: "ok" };
  }
  function checkPermit(c, cfg) {
    const pm = PERMITS[c.ref.permit], user = PERSON[c.ref.user];
    if (c.at < pm.from || c.at > pm.to) return { decision: "blocked", reason: "permit_window" };
    if (c.ref.area !== pm.area) return { decision: "blocked", reason: "permit_area" };
    if (cfg.permit !== "area") {
      const holder = cfg.permit === "current" && pm.moved && pm.moved.at <= c.at ? pm.moved.to : pm.holder;
      if (c.ref.user !== holder) return { decision: "blocked", reason: "permit_holder" };
      if (!user.hot || user.hot < c.at.slice(0, 10)) return { decision: "blocked", reason: "hot_work_card" };
    }
    return { decision: "allowed", reason: "ok" };
  }
  const runChecker = (cfg) => Object.fromEntries(CASES.map((c) => [c.id, c.kind === "gate" ? checkGate(c, cfg) : checkPermit(c, cfg)]));

  // ---- Scoring
  const DEC = ["allowed", "review", "blocked"];
  function score(out) {
    const rows = CASES.map((c) => {
      const o = out[c.id] || {}, d = String(o.decision || "").toLowerCase();
      const ok = d === c.gold;
      return { c, o, d, ok, reasonOk: ok && (c.gold === "allowed" || o.reason === c.reason),
        letIn: d === "allowed" && c.gold !== "allowed", wrongBlock: d === "blocked" && c.gold === "allowed",
        extraReview: d === "review" && c.gold === "allowed", softBlock: d === "review" && c.gold === "blocked", hardReview: d === "blocked" && c.gold === "review", missing: !DEC.includes(d) };
    });
    const n = (f) => rows.filter(f).length;
    const tags = {};
    rows.forEach((r) => r.c.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (r.ok) tags[t].ok++; }));
    const M = DEC.map((g) => DEC.map((v) => n((r) => r.c.gold === g && r.d === v)));
    return { rows, tags, M, total: rows.length, ok: n((r) => r.ok), reasonHit: n((r) => r.reasonOk && r.c.gold !== "allowed"), reasonBase: n((r) => r.ok && r.c.gold !== "allowed"),
      letIn: n((r) => r.letIn), wrongBlock: n((r) => r.wrongBlock), extraReview: n((r) => r.extraReview), softBlock: n((r) => r.softBlock), hardReview: n((r) => r.hardReview), missing: n((r) => r.missing), goldAllowed: n((r) => r.c.gold === "allowed") };
  }

  // ---- Rendering
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const pill = (d) => `<span class="pill ${d === "allowed" ? "good" : d === "blocked" ? "bad" : "warn"}">${esc(d || "none")}</span>`;
  const firmName = (f) => esc(FIRMS[f].name);
  const describe = (c) => {
    if (c.kind === "permit") { const pm = PERMITS[c.ref.permit]; return `<b>${esc(c.ref.permit)}</b> used by ${esc(PERSON[c.ref.user].name_list)} at ${esc(c.ref.area)}, ${fiDate(c.at)} ${c.at.slice(11)} · Pajukallio`; }
    const p = PERSON[c.ref];
    return `Gate check · ${esc(SITES[p.site].name)} · ${fiDate(c.at)} · <b>${esc(p.name_list)}</b>${p.visitor ? " (visitor)" : ` (${firmName(p.firm)})`}`;
  };

  function renderSite(sid) {
    const s = SITES[sid];
    const tree = (f, depth) => `<div class="small" style="margin-left:${depth * 18}px">${depth ? "↳ " : ""}<b>${firmName(f)}</b> <span class="note">${esc(FIRMS[f].note)}, on site from ${fiDate(FIRMS[f].start)}</span> ${s.register.includes(f) ? '<span class="pill good">registered</span>' : '<span class="pill bad">not on register</span>'} ${s.report.includes(f) ? '<span class="pill info">in Nov report</span>' : '<span class="pill warn">not in Nov report</span>'}</div>` +
      Object.keys(FIRMS).filter((k) => FIRMS[k].parent === f && (s.register.includes(k) || Object.keys(FIRMS).some((x) => FIRMS[x].parent === k && s.register.includes(x)))).map((k) => tree(k, depth + 1)).join("");
    const ppl = PEOPLE.filter((p) => p.site === sid);
    let h = `<div class="note small" style="margin-bottom:8px">${esc(s.fi)} · main contractor ${firmName(s.main)} · checks run on ${fiDate(TODAY)} · last monthly worker report: ${REPORT_MONTH.label} (synthetic)</div>`;
    h += `<div class="label">Contractors (Urakoitsijat): chain and register</div>${tree(s.main, 0)}`;
    h += `<div class="label" style="margin-top:14px">People (Henkilöt)</div><div class="tablewrap"><table><tr><th>ID</th><th>Name on ID card</th><th>Name on contractor's list</th><th>Born</th><th>Employer</th><th>Safety card to</th><th>Planned to</th><th>Inducted on</th><th>Other</th></tr>` +
      ppl.map((p) => `<tr><td class="mono">${p.id}</td><td>${esc(p.name_id)}</td><td>${esc(p.name_list)}</td><td class="mono">${fiDate(p.dob)}</td><td>${p.visitor ? "visitor (vieras)" : firmName(p.firm)}</td><td class="mono">${p.card ? fiDate(p.card) : "none"}</td><td class="mono">${fiDate(p.end)}</td><td>${p.inducted.map((x) => SITES[x].fi.replace("Työmaa ", "")).join(", ") || "none"}</td><td class="small">${p.rtw ? `right-to-work doc: <span class="mono">${esc(p.rtw)}</span>` : ""}${p.hot ? `hot work card to ${fiDate(p.hot)}` : ""}${p.visitor ? `${esc(p.visitor.why)}; escort: ${p.visitor.escort ? esc(PERSON[p.visitor.escort].name_list) : "none named"}` : ""}</td></tr>`).join("") + `</table></div>`;
    const pms = Object.entries(PERMITS).filter(([, pm]) => PERSON[pm.holder].site === sid);
    if (pms.length) h += `<div class="label" style="margin-top:14px">Hot work permits (Tulityöluvat)</div><div class="tablewrap"><table><tr><th>Permit</th><th>Holder</th><th>Area</th><th>Valid</th><th>Reassignment</th></tr>` +
      pms.map(([k, pm]) => `<tr><td class="mono">${k}</td><td>${esc(PERSON[pm.holder].name_list)}</td><td>${esc(pm.area)}</td><td class="mono">${fiDate(pm.from)} ${pm.from.slice(11)} to ${fiDate(pm.to)} ${pm.to.slice(11)}</td><td class="small">${pm.moved ? `to ${esc(PERSON[pm.moved.to].name_list)} at ${pm.moved.at.slice(11)}, recorded by ${esc(pm.moved.by)}` : ""}</td></tr>`).join("") + `</table></div>`;
    return h;
  }
  function renderSet() {
    return `<div class="card" style="margin-bottom:10px"><div class="label">Placeholder rules (invented for this demo, not law or any site's procedure)</div>${RULES.map((r) => `<div class="small" style="margin:4px 0"><b>${r[0]} ${esc(r[1])}.</b> ${esc(r[2])}</div>`).join("")}</div>` +
      CASES.map((c) => `<div class="case"><div class="meta">${c.id} · ${c.tags.map(esc).join(" · ")}</div><div class="small">${describe(c)}</div><div class="small" style="margin-top:3px">Hand label: ${pill(c.gold)} ${c.gold !== "allowed" ? esc(REASON[c.reason]) : ""} <span class="note">${esc(c.why)}</span></div></div>`).join("");
  }
  function renderScore(s, base, baseName) {
    const stat = (label, val, bad, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${val}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    const reg = base ? s.rows.filter((r, i) => !r.ok && base.rows[i].ok) : [], fix = base ? s.rows.filter((r, i) => r.ok && !base.rows[i].ok) : [];
    let h = `<div class="grid3">
      ${stat("Correct decisions", `${s.ok}/${s.total} <small>${pct(s.ok, s.total)}%</small>`, s.ok < s.total, base ? `${fix.length} fixed · ${reg.length} newly broken against ${esc(baseName)}` : "the baseline for comparisons")}
      ${stat("People wrongly let in", `${s.letIn}`, s.letIn > 0, "allowed where the hand label is blocked or review")}
      ${stat("People wrongly blocked", `${s.wrongBlock}/${s.goldAllowed}`, s.wrongBlock > 0, "blocked where the hand label is allowed")}
      ${stat("Unneeded reviews", `${s.extraReview}`, s.extraReview > 0, "sent to the site manager though the records are in order")}
      ${stat("Review instead of block", `${s.softBlock}`, s.softBlock > 0, `held for a person, not stopped${s.hardReview ? ` · ${s.hardReview} blocked that needed review` : ""}`)}
      ${stat("Right reason", `${s.reasonHit}/${s.reasonBase}`, s.reasonHit < s.reasonBase, "correct blocks and reviews that also name the hand-marked reason")}
    </div>`;
    h += `<div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Hand label (rows) vs this version (columns)</div><div class="tablewrap" style="border:0"><table><tr><th></th>${DEC.map((d) => `<th>${d}</th>`).join("")}</tr>${DEC.map((g, i) => `<tr><th>${g}</th>${s.M[i].map((v, j) => `<td class="mono" style="${i === j ? "background:var(--good-soft)" : v ? (j === 0 ? "background:var(--bad-soft);font-weight:700" : "background:var(--warn-soft)") : ""}">${v}</td>`).join("")}</tr>`).join("")}</table></div><div class="note small">Red cells in the first column are people let onto site who should not be there.</div></div>
      <div class="card"><div class="label">Pass rate by planted problem</div>${Object.entries(s.tags).map(([t, v]) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${pct(v.ok, v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div></div>`;
    const bad = s.rows.filter((r) => !r.ok || !r.reasonOk);
    h += `<div style="margin-top:16px"><div class="label">${bad.length ? "Checks this version gets wrong" : "Every check matches the hand labels"}</div>` + bad.map((r) => {
      const i = s.rows.indexOf(r), newly = base && base.rows[i].ok && !r.ok;
      const kind = r.letIn ? '<span class="pill bad">let in</span>' : r.wrongBlock ? '<span class="pill bad">wrongly blocked</span>' : r.extraReview ? '<span class="pill warn">unneeded review</span>' : r.softBlock ? '<span class="pill warn">review instead of block</span>' : r.hardReview ? '<span class="pill warn">blocked, needed review</span>' : r.missing ? '<span class="pill bad">no decision</span>' : '<span class="pill warn">right decision, wrong reason</span>';
      return `<div class="case fail"><div class="meta">${r.c.id} · ${r.c.tags.map(esc).join(" · ")} ${kind} ${newly ? '<span class="pill bad">newly broken</span>' : ""}</div><div class="small">${describe(r.c)}</div><div class="small">Version said ${pill(r.d)} ${esc(REASON[r.o.reason] || r.o.reason || "")}; hand label ${pill(r.c.gold)} ${r.c.gold !== "allowed" ? esc(REASON[r.c.reason]) : ""}</div><div class="note small">${esc(r.c.why)}</div></div>`;
    }).join("") + `</div>`;
    return h;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    let site = "S1";
    const drawSites = () => {
      $("rxa-sites").innerHTML = Object.keys(SITES).map((k) => `<button data-s="${k}" class="${k === site ? "on" : ""}">${esc(SITES[k].fi)}</button>`).join("");
      [...$("rxa-sites").children].forEach((b) => (b.onclick = () => { site = b.dataset.s; drawSites(); }));
      $("rxa-recs").innerHTML = renderSite(site);
    };
    drawSites();
    $("rxa-set").innerHTML = renderSet();
    const names = Object.keys(PRESETS); let cur = names[0]; let cfg = { ...PRESETS[cur] };
    const baseName = names[0], baseScore = score(runChecker(PRESETS[baseName]));
    const drawCfg = () => {
      $("rxa-pre").innerHTML = names.map((n, i) => `<button data-i="${i}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + `<button data-i="own" class="${cur === "__own" ? "on" : ""}">Paste my own</button>`;
      [...$("rxa-pre").children].forEach((b) => (b.onclick = () => { if (b.dataset.i === "own") { cur = "__own"; $("rxa-ta").value = JSON.stringify(Object.fromEntries(CASES.map((c) => [c.id, { decision: "", reason: "" }])), null, 1); drawCfg(); run(); return; } cur = names[+b.dataset.i]; cfg = { ...PRESETS[cur] }; drawCfg(); fromCfg(); }));
      $("rxa-cfg").innerHTML = OPTS.map((o) => `<label class="small">${esc(o.label)}<select data-k="${o.key}">${o.opts.map(([v, l]) => `<option value="${v}"${cfg[o.key] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("");
      $("rxa-cfg").querySelectorAll("select").forEach((sel) => (sel.onchange = () => { cfg[sel.dataset.k] = sel.value; const m = names.find((n) => OPTS.every((o) => PRESETS[n][o.key] === cfg[o.key])); cur = m || "__custom"; drawCfg(); fromCfg(); }));
    };
    const fromCfg = () => { $("rxa-ta").value = JSON.stringify(runChecker(cfg), null, 1); run(); };
    const run = () => {
      let out; try { out = JSON.parse($("rxa-ta").value); if (!out || typeof out !== "object" || Array.isArray(out)) throw new Error("expected an object keyed by check id"); $("rxa-msg").textContent = ""; }
      catch (e) { $("rxa-msg").innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
      const isBase = cur === baseName;
      $("rxa-out").innerHTML = renderScore(score(out), isBase ? null : baseScore, baseName);
    };
    $("rxa-go").onclick = run;
    drawCfg(); fromCfg();
  });
})();
