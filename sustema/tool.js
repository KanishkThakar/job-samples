/* Company entity matching test set (demo). A small synthetic register of legal entities (subsidiaries across
   jurisdictions, a rename after a merger, a reused name of a dissolved company, trading names, a Greek-script name)
   and synthetic company mentions from submissions, filings and news, each matched by hand to the right legal entity,
   marked as no match, or marked for a person to confirm. Each ENTITY version is a set of matching rules run on the
   mentions; the scorer counts correct matches, wrong matches and referrals. All companies and ids are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---- synthetic register: id, legal name, jurisdiction, incorporated, dissolved, parent, trading names, former names ----
  const E = (id, name, jur, reg, inc, dis, parent, trading, former) => ({ id, name, jur, reg, inc, dis, parent, trading: trading || [], former: former || [] });
  const REG = [
    E("9E01", "Quellmar Holdings PLC", "GB", "GB-9100231", "2004-02-11", null, null),
    E("9E02", "Quellmar Logistics Limited", "GB", "GB-9100452", "2006-07-03", null, "9E01", ["Quellmar Freight"]),
    E("9E03", "Quellmar Logistik GmbH", "DE", "DE-HRB-99417", "2011-03-22", null, "9E01"),
    E("9E04", "Quellmar Logistics B.V.", "NL", "NL-99058812", "2014-09-15", null, "9E01"),
    E("9E05", "Pellacor Industrial Coatings Ltd", "GB", "GB-9102218", "2009-05-19", null, null, [], [{ name: "Drexmoor Paints Ltd", until: "2024-06-30", why: "renamed after its merger with Pellacor" }]),
    E("9E06", "Drexmoor Paint Supplies Ltd", "GB", "GB-9107730", "2021-01-12", null, null),
    E("9E07", "Fennawick Trading Ltd", "GB", "GB-9100917", "2008-10-01", "2019-11-02", null),
    E("9E08", "Fennawick Trading Ltd", "GB", "GB-9108864", "2022-04-10", null, null),
    E("9E09", "Ostavia Retail Group Limited", "GB", "GB-9103391", "2012-01-30", null, null, ["Brightpenny"]),
    E("9E10", "Ζεφυράνθη Ναυτιλιακή Α.Ε.", "GR", "GR-99-140772", "2003-06-04", null, null),
    E("9E11", "Valdorine International Manufacturing Inc", "US", "US-DE-9921904", "2015-08-17", null, null),
    E("9E12", "Brantico Insurance Brokers Ltd", "GB", "GB-9105126", "2010-11-08", null, null),
    E("9E13", "Brantico Insurance Brokers (Ireland) DAC", "IE", "IE-990417", "2019-02-25", null, "9E12"),
    E("9E14", "Ternwick Engineering Ltd", "GB", "GB-9104417", "2007-04-16", null, null),
    E("9E15", "Ternwick Engineering Pty Ltd", "AU", "AU-ACN-990118274", "2016-12-05", null, null),
    E("9E16", "Corvessa Foods SA", "FR", "FR-RCS-990221187", "2001-09-10", null, null, [], [{ name: "Lumetra Alimentaire SA", until: "2025-03-01", why: "renamed after the merger that formed Corvessa Foods" }]),
  ];
  const byId = Object.fromEntries(REG.map((e) => [e.id, e]));

  // ---- synthetic mentions; gold is an entity id, "none" (no match) or "refer" (a person must confirm) ----
  const Mn = (id, src, date, text, ctx, gold, tags, note) => ({ id, src, date, text, ctx: ctx || {}, gold, tags, note });
  const MENTIONS = [
    Mn("M01", "Submission", "2026-02-10", "Quellmar Holdings plc", { country: "GB" }, "9E01", ["exact"], "Registered name, different case."),
    Mn("M02", "Filing", "2025-11-03", "QUELLMAR LOGISTIK GMBH", {}, "9E03", ["look-alike subsidiary"], "The legal form says Germany."),
    Mn("M03", "Submission", "2026-03-02", "Quellmar Logistics", { country: "DE" }, "9E03", ["look-alike subsidiary"], "English spelling of the German subsidiary; the submission is from Germany."),
    Mn("M04", "News", "2026-01-15", "Quellmar Logistics B.V.", {}, "9E04", ["look-alike subsidiary"], "Same words as the UK company; only the legal form separates them."),
    Mn("M05", "News", "2026-04-20", "Quellmar Logistics", {}, "refer", ["look-alike subsidiary", "needs a person"], "Fits the UK and Dutch subsidiaries equally; nothing in the article decides it. Rolling up to the group parent is not the same entity."),
    Mn("M06", "Submission", "2026-05-06", "Quellmar Freight", { country: "GB" }, "9E02", ["trading name"], "Trading name of the UK logistics company."),
    Mn("M07", "Submission", "2026-01-21", "Drexmoor Paints", { country: "GB" }, "9E05", ["renamed"], "Former name of Pellacor Industrial Coatings. Drexmoor Paint Supplies is a different, unrelated company."),
    Mn("M08", "Filing", "2023-09-12", "Drexmoor Paints Ltd", {}, "9E05", ["renamed"], "Filed before the rename, under the name in use at the time."),
    Mn("M09", "Submission", "2026-02-27", "Drexmoor Paint Supplies Limited", { country: "GB" }, "9E06", ["exact"], "The unrelated look-alike, named in full."),
    Mn("M10", "News", "2018-05-30", "Fennawick Trading Ltd", {}, "9E07", ["reused name"], "Published in 2018: only the first Fennawick Trading existed then."),
    Mn("M11", "Submission", "2026-06-11", "Fennawick Trading Limited", { country: "GB" }, "9E08", ["reused name"], "The first company was dissolved in 2019; the name was registered again in 2022."),
    Mn("M12", "Submission", "2026-03-18", "Brightpenny", { country: "GB" }, "9E09", ["trading name"], "Trading name of Ostavia Retail Group."),
    Mn("M13", "Filing", "2025-08-01", "Ζεφυράνθη Ναυτιλιακή Α.Ε.", {}, "9E10", ["transliteration"], "Original Greek script."),
    Mn("M14", "News", "2026-02-02", "Zefyranthi Naftiliaki S.A.", {}, "9E10", ["transliteration"], "Latin transliteration of the Greek name."),
    Mn("M15", "Submission", "2026-04-09", "Valdorine Intl Mfg Inc", { country: "US" }, "9E11", ["abbreviation"], "Intl and Mfg abbreviate International and Manufacturing."),
    Mn("M16", "Submission", "2026-05-22", "Brantcio Insurance Brokers Ltd", { country: "GB" }, "9E12", ["typo"], "Two letters swapped."),
    Mn("M17", "Submission", "2026-05-23", "Brantico Insurance Brokers", { country: "IE" }, "9E13", ["look-alike subsidiary"], "Irish submission: the Irish company, not the UK parent."),
    Mn("M18", "News", "2026-03-30", "Ternwick Engineering", { country: "AU" }, "9E15", ["look-alike subsidiary"], "Australian article about the Australian company."),
    Mn("M19", "Filing", "2025-12-01", "TE Group Ltd", { reg: "GB-9104417" }, "9E14", ["abbreviation"], "Initials only, but the registration number is given."),
    Mn("M20", "Submission", "2026-02-14", "Corvessa Foods", { country: "FR" }, "9E16", ["exact"], "Current name without the legal form."),
    Mn("M21", "Filing", "2024-10-07", "Lumetra Alimentaire SA", {}, "9E16", ["renamed"], "Filed under the name in use before the 2025 rename."),
    Mn("M22", "News", "2026-06-02", "Quellmore Logistics Pty Ltd", {}, "none", ["no match"], "An Australian firm that is not in the register; close in spelling to Quellmar."),
    Mn("M23", "Submission", "2026-01-08", "Ternwick Engineering", {}, "refer", ["needs a person"], "UK and Australian companies share the name and the broker gave no country."),
    Mn("M24", "News", "2026-04-01", "Ostavia Retail Group", {}, "9E09", ["exact"], "Registered name without the legal form."),
    Mn("M25", "Submission", "2026-03-11", "Pellacor Industrial Coatings", { country: "GB" }, "9E05", ["exact"], "Current name."),
    Mn("M26", "Filing", "2026-02-03", "Corvessa Fods SA", {}, "9E16", ["typo"], "One letter missing."),
    Mn("M27", "Submission", "2026-04-14", "Lumetra Alimentaire", { country: "FR" }, "9E16", ["renamed"], "A 2026 submission still using the former name."),
    Mn("M28", "News", "2026-05-15", "Brightpenny Savings Club", { country: "GB" }, "none", ["no match"], "A different organisation that shares a word with a trading name."),
  ];

  // ---- normalisation ----
  const GREEK = { α: "a", β: "v", γ: "g", δ: "d", ε: "e", ζ: "z", η: "i", θ: "th", ι: "i", κ: "k", λ: "l", μ: "m", ν: "n", ξ: "x", ο: "o", π: "p", ρ: "r", σ: "s", ς: "s", τ: "t", υ: "y", φ: "f", χ: "ch", ψ: "ps", ω: "o" };
  const translit = (s) => s.replace(/αυ/g, "af").replace(/ευ/g, "ef").replace(/ου/g, "ou").replace(/[α-ω]/g, (c) => GREEK[c] || c);
  const FORMS = { ltd: "GB", limited: "GB", plc: "GB", gmbh: "DE", bv: "NL", inc: "US", pty: "AU", dac: "IE", ae: "GR", "αε": "GR", sa: "", sas: "FR" };
  const ABBR = { intl: "international", mfg: "manufacturing", grp: "group", hldgs: "holdings", eng: "engineering", "&": "and" };
  function norm(name, cfg) {
    let s = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\./g, "");
    if (cfg.translit) s = translit(s);
    let toks = s.replace(/[(),'’\-\/]/g, " ").split(/\s+/).filter(Boolean);
    let jur = null;
    for (const t of toks) if (FORMS[t] && !jur) jur = FORMS[t];
    if (toks.includes("pty")) jur = "AU";                                           // "Pty Ltd" is Australian, not British
    toks = toks.filter((t) => !(t in FORMS));
    if (cfg.abbrev) toks = toks.map((t) => ABBR[t] || t);
    return { core: toks.join(" "), jur };
  }
  const grams = (s) => { const p = `  ${s} `, g = new Map(); for (let i = 0; i < p.length - 2; i++) { const k = p.slice(i, i + 3); g.set(k, (g.get(k) || 0) + 1); } return g; };
  function dice(a, b) { if (a === b) return 1; if (!a || !b) return 0; const A = grams(a), B = grams(b); let n = 0, ta = 0, tb = 0; for (const v of A.values()) ta += v; for (const v of B.values()) tb += v; for (const [k, v] of A) n += Math.min(v, B.get(k) || 0); return (2 * n) / (ta + tb); }

  // ---- one ENTITY version = one set of rules ----
  const RULES = [
    ["trading", "Compare against trading names"],
    ["former", "Compare against former names (renames, mergers)"],
    ["abbrev", "Expand common abbreviations (Intl, Mfg, Grp, Hldgs, Eng)"],
    ["translit", "Transliterate Greek script to Latin before comparing"],
    ["juris", "Use the country from the document or the legal form (bonus if it agrees, penalty if not)"],
    ["reg", "Trust a registration number when the mention carries one"],
    ["dates", "Exclude entities not yet incorporated or already dissolved on the mention date"],
    ["margin", "Send to a person when the top two entities are too close"],
    ["rollup", "When the close candidates are all in one group, match the group parent instead"],
  ];
  const VERSIONS = {
    "ENTITY v1": { trading: false, former: false, abbrev: false, translit: false, juris: false, reg: false, dates: false, margin: false, rollup: false, accept: 0.6, refer: 0.6, gap: 0.08 },
    "ENTITY v2": { trading: true, former: true, abbrev: true, translit: false, juris: true, reg: true, dates: false, margin: true, rollup: false, accept: 0.8, refer: 0.6, gap: 0.08 },
    "ENTITY v3": { trading: true, former: true, abbrev: true, translit: true, juris: true, reg: true, dates: true, margin: true, rollup: true, accept: 0.8, refer: 0.6, gap: 0.08 },
  };
  function resolve(m, cfg) {
    const mn = norm(m.text, cfg), jur = (cfg.juris && (m.ctx.country || mn.jur)) || null;
    const cands = [];
    for (const e of REG) {
      if (cfg.dates && (m.date < e.inc || (e.dis && m.date > e.dis))) { cands.push({ e, score: -1, excluded: m.date < e.inc ? `incorporated ${e.inc}` : `dissolved ${e.dis}` }); continue; }
      const names = [{ n: e.name, kind: "legal name" }].concat(cfg.trading ? e.trading.map((n) => ({ n, kind: "trading name" })) : []).concat(cfg.former ? e.former.map((f) => ({ n: f.name, kind: `former name (until ${f.until})` })) : []);
      let best = { sim: 0, n: e.name, kind: "legal name" };
      for (const x of names) { const s = dice(mn.core, norm(x.n, cfg).core); if (s > best.sim) best = { sim: s, n: x.n, kind: x.kind }; }
      let score = best.sim, adj = [];
      if (jur) { if (jur === e.jur) { score += 0.08; adj.push(`+0.08 country ${jur}`); } else { score -= 0.25; adj.push(`−0.25 country ${jur} ≠ ${e.jur}`); } }
      if (cfg.reg && m.ctx.reg) { if (m.ctx.reg === e.reg) { score = Math.max(score, 1); adj.push("registration number matches"); } else { score -= 0.5; adj.push("−0.5 registration number differs"); } }
      cands.push({ e, score: +score.toFixed(3), sim: +best.sim.toFixed(3), via: best, adj });
    }
    cands.sort((a, b) => b.score - a.score);
    const b1 = cands[0], b2 = cands[1];
    let outcome, entity = null, why;
    if (b1.score >= cfg.accept && (!cfg.margin || b1.score - b2.score >= cfg.gap)) { outcome = "match"; entity = b1.e.id; why = `top score ${b1.score.toFixed(2)}`; }
    else if (b1.score >= cfg.accept && cfg.rollup && (() => { const close = cands.filter((c) => b1.score - c.score < cfg.gap); const p = close.map((c) => c.e.parent || c.e.id); return p.every((x) => x === p[0]) && byId[p[0]]; })()) {
      outcome = "match"; entity = b1.e.parent || b1.e.id; why = `close candidates share group parent ${entity}`;
    } else if (b1.score >= cfg.refer) { outcome = "refer"; why = b1.score >= cfg.accept ? `top two within ${cfg.gap}` : `top score ${b1.score.toFixed(2)} below ${cfg.accept}`; }
    else { outcome = "none"; why = `top score ${b1.score.toFixed(2)} below ${cfg.refer}`; }
    return { outcome, entity, why, jur, core: mn.core, cands };
  }
  // Outcome classes: correct (right entity or right no-match), good referral, wrong match, missed match, needless referral.
  function judge(m, r) {
    if (m.gold === "refer") return r.outcome === "refer" ? "good referral" : r.outcome === "match" ? "wrong match" : "missed match";
    if (m.gold === "none") return r.outcome === "none" ? "correct" : r.outcome === "match" ? "wrong match" : "needless referral";
    if (r.outcome === "match") return r.entity === m.gold ? "correct" : "wrong match";
    return r.outcome === "refer" ? "needless referral" : "missed match";
  }
  function evaluate(cfg) {
    const rows = MENTIONS.map((m) => { const r = resolve(m, cfg); return { m, r, j: judge(m, r) }; });
    const count = (k) => rows.filter((x) => x.j === k).length;
    const tags = {};
    rows.forEach((x) => x.m.tags.forEach((t) => { const o = (tags[t] = tags[t] || { n: 0, ok: 0 }); o.n++; if (x.j === "correct" || x.j === "good referral") o.ok++; }));
    return { rows, ok: count("correct") + count("good referral"), correct: count("correct"), good: count("good referral"), wrong: count("wrong match"), missed: count("missed match"), needless: count("needless referral"), tags };
  }

  // ---- UI ----
  const $ = (id) => document.getElementById(id);
  const J = { correct: "good", "good referral": "good", "wrong match": "bad", "missed match": "warn", "needless referral": "warn" };
  const label = (id) => (id === "refer" ? "send to a person" : id === "none" ? "no match" : `${id} ${byId[id].name}`);
  const outLabel = (r) => (r.outcome === "match" ? `${r.entity} ${byId[r.entity].name}` : r.outcome === "refer" ? "send to a person" : "no match");
  let tab = "ENTITY v1", custom = { ...VERSIONS["ENTITY v3"] }, sel = "M05", res = null;
  const cfgNow = () => (tab === "Your rules" ? custom : VERSIONS[tab]);
  function rulesCard() {
    const c = cfgNow(), dis = tab === "Your rules" ? "" : " disabled";
    $("stm-rules").innerHTML = `<div class="label">Rules in ${esc(tab)}${tab === "Your rules" ? " (edit them)" : ""}</div>`
      + RULES.map(([k, t]) => `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-k="${k}"${c[k] ? " checked" : ""}${dis}> ${esc(t)}</label>`).join("")
      + `<div class="row small" style="margin-top:6px"><label>Match at score ≥ <input type="number" min="0" max="1.2" step="0.05" data-k="accept" value="${c.accept}" style="width:80px"${dis}></label><label>Send to a person at ≥ <input type="number" min="0" max="1.2" step="0.05" data-k="refer" value="${c.refer}" style="width:80px"${dis}></label><label>Too close if within <input type="number" min="0" max="0.5" step="0.01" data-k="gap" value="${c.gap}" style="width:80px"${dis}></label></div>`;
    $("stm-rules").querySelectorAll("input").forEach((el) => (el.oninput = () => { const k = el.dataset.k; custom[k] = el.type === "checkbox" ? el.checked : Math.max(0, +el.value || 0); draw(); }));
  }
  function evidence(r, m) {
    return `<div class="tablewrap"><table><tr><th>Candidate entity</th><th>Compared name</th><th>Name similarity</th><th>Evidence</th><th>Score</th></tr>${r.cands.slice(0, 4).map((c) => `<tr><td><span class="mono small">${c.e.id}</span> ${esc(c.e.name)} <span class="note small">${c.e.jur}${c.e.dis ? ", dissolved " + c.e.dis : ""}${c.e.parent ? ", parent " + c.e.parent : ""}</span></td><td class="small">${c.excluded ? "" : `${esc(c.via.n)} <span class="note">(${c.via.kind})</span>`}</td><td>${c.excluded ? "" : c.sim.toFixed(2)}</td><td class="small">${c.excluded ? `<span class="pill warn">excluded</span> ${esc(c.excluded)}` : esc(c.adj.join("; ") || "name only")}</td><td><b>${c.excluded ? "" : c.score.toFixed(2)}</b></td></tr>`).join("")}</table></div>
      <div class="small note" style="margin-top:4px">Compared as “${esc(r.core)}”${r.jur ? `, country ${r.jur}` : ""}. Outcome: ${esc(outLabel(r))} (${esc(r.why)}).${m ? ` Hand label: ${esc(label(m.gold))}. ${esc(m.note)}` : ""}</div>`;
  }
  function draw() {
    $("stm-tabs").innerHTML = Object.keys(VERSIONS).concat(["Your rules"]).map((n) => `<button class="${n === tab ? "on" : ""}" data-t="${esc(n)}">${esc(n)}</button>`).join("");
    $("stm-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { tab = b.dataset.t; rulesCard(); draw(); }));
    res = evaluate(cfgNow());
    const nRef = MENTIONS.filter((m) => m.gold === "refer").length;
    $("stm-stats").innerHTML = `<div class="card"><div class="label">Handled correctly</div><div class="stat">${res.ok}<small> / ${MENTIONS.length}</small></div><div class="small note">${res.correct} right matches or no-matches, ${res.good} of ${nRef} needed referrals</div></div>
      <div class="card"><div class="label">Wrong matches</div><div class="stat" style="color:${res.wrong ? "var(--bad)" : "var(--good)"}">${res.wrong}</div><div class="small note">intelligence attached to the wrong legal entity</div></div>
      <div class="card"><div class="label">Missed or needless</div><div class="stat">${res.missed}<small> missed</small> · ${res.needless}<small> needless referrals</small></div><div class="small note">missed: no match where one exists or a referral was needed</div></div>`;
    $("stm-tags").innerHTML = Object.entries(res.tags).map(([t, o]) => `<div class="row small" style="margin:4px 0"><span style="width:170px">${esc(t)}</span><div class="bar" style="flex:1;min-width:120px"><span style="width:${(100 * o.ok) / o.n}%;background:${o.ok === o.n ? "var(--good)" : o.ok ? "var(--accent)" : "var(--bad)"}"></span></div><span class="mono" style="width:50px;text-align:right">${o.ok}/${o.n}</span></div>`).join("");
    $("stm-table").innerHTML = `<tr><th>Mention</th><th>Source</th><th>Version says</th><th>Hand label</th><th>Result</th></tr>` + res.rows.map(({ m, r, j }) =>
      `<tr data-id="${m.id}" style="cursor:pointer${m.id === sel ? ";background:#e8eefe" : ""}"><td><span class="mono small">${m.id}</span> ${esc(m.text)}${m.ctx.country ? ` <span class="note small">country ${m.ctx.country}</span>` : ""}${m.ctx.reg ? ` <span class="note small">reg ${esc(m.ctx.reg)}</span>` : ""}</td><td class="small">${m.src}<br><span class="note">${m.date}</span></td><td class="small">${esc(outLabel(r))}</td><td class="small">${esc(label(m.gold))}</td><td><span class="pill ${J[j]}">${j}</span></td></tr>`).join("");
    $("stm-table").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; draw(); }));
    const x = res.rows.find((y) => y.m.id === sel);
    $("stm-ev").innerHTML = `<div class="label">Evidence for ${x.m.id}: ${esc(x.m.text)} (${x.m.src}, ${x.m.date})</div>` + evidence(x.r, x.m);
    tryIt();
  }
  function tryIt() {
    const text = $("stm-try").value.trim();
    if (!text) { $("stm-try-out").innerHTML = ""; return; }
    const m = { text, date: $("stm-date").value.trim() || "2026-06-30", ctx: { country: $("stm-cty").value || undefined } };
    $("stm-try-out").innerHTML = evidence(resolve(m, cfgNow()), null);
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("stm-reg").innerHTML = `<tr><th>Id</th><th>Legal name</th><th>Country</th><th>Registration no.</th><th>Incorporated</th><th>Dissolved</th><th>Parent</th><th>Trading or former names</th></tr>` + REG.map((e) =>
      `<tr><td class="mono small">${e.id}</td><td>${esc(e.name)}</td><td>${e.jur}</td><td class="mono small">${e.reg}</td><td class="small">${e.inc}</td><td class="small">${e.dis || ""}</td><td class="mono small">${e.parent || ""}</td><td class="small">${e.trading.map((t) => "trading as " + esc(t)).concat(e.former.map((f) => `formerly ${esc(f.name)} until ${f.until}, ${esc(f.why)}`)).join("; ")}</td></tr>`).join("");
    $("stm-cty").innerHTML = ["", "GB", "DE", "NL", "IE", "FR", "GR", "US", "AU"].map((c) => `<option value="${c}">${c || "no country"}</option>`).join("");
    ["stm-try", "stm-date", "stm-cty"].forEach((id) => ($(id).oninput = tryIt));
    rulesCard(); draw();
  });
})();
