/* Court deadline calculation test set (demo). Two invented courts, one federal and one state, each with its own
   placeholder holiday calendar for 2026 and 2027, a placeholder rule set, and one invented judge whose individual
   practice shortens a local rule. Nine sample filings carry hard cases planted on purpose: a deadline on a state-only
   holiday, three-day mail extensions that each court adds before or after the weekend roll-forward, a judge's rule
   over a local rule, electronic service late on a Friday, a holiday added to next year's list, and plain deadlines
   that should count simply. Every filing is marked by hand with the correct date and the rule chain behind it. Each
   calculator build is a set of behaviours that really counts the dates; its dates are scored for wrong and late
   deadlines and the first rule in the chain it missed. Paste any release's dates as JSON to score them too.
   Every court, judge, holiday, rule number and case is invented, and every counting rule is a placeholder, not legal
   advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Date helpers on YYYY-MM-DD strings, all in UTC so no time zone can shift a day.
  const D = (s) => new Date(s + "T00:00:00Z");
  const iso = (d) => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const dow = (s) => D(s).getUTCDay();
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const nice = (s) => { if (!s) return "(no value)"; const d = D(s); return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  const diffDays = (a, b) => Math.round((D(a) - D(b)) / 86400000);
  const nthWeekday = (y, m, wd, n) => { const first = Date.UTC(y, m - 1, 1), off = (wd - new Date(first).getUTCDay() + 7) % 7; return iso(new Date(first + (off + 7 * (n - 1)) * 86400000)); };

  // Invented courts and placeholder holiday calendars. rules repeat every year; extra lists one-off additions by year.
  const COURTS = {
    MDC: { name: "Marrowdale District Court", kind: "federal court (invented)", mail: "roll_add_roll",
      rules: [["Year Start", "fixed", 1, 1], ["Founders' Day", "nth", 2, 1, 3], ["Harvest Monday", "nth", 10, 1, 1], ["Midwinter Day", "fixed", 12, 28]],
      extra: { 2027: [["Charter Day", "2027-01-15"]] } },
    QSC: { name: "Quenvale County Superior Court", kind: "state court (invented)", mail: "add_roll",
      rules: [["Year Start", "fixed", 1, 1], ["Founders' Day", "nth", 2, 1, 3], ["Statehood Day", "fixed", 9, 9], ["Harvest Monday", "nth", 10, 1, 1], ["Midwinter Day", "fixed", 12, 28]],
      extra: {} },
  };
  const PUBLISHED_TO = 2027, RULES_FROM = 2026;
  function courtList(code, year, repeat) {
    const C = COURTS[code], out = new Map();
    C.rules.forEach(([name, kind, m, a, b]) => out.set(kind === "fixed" ? `${year}-${String(m).padStart(2, "0")}-${String(a).padStart(2, "0")}` : nthWeekday(year, m, a, b), name));
    if (!(repeat && year > RULES_FROM)) (C.extra[year] || []).forEach(([name, d]) => out.set(d, name));
    return out;
  }
  // The calendar a build uses for a filing court and year, with a label for the rule chain.
  function calendar(code, year, cfg) {
    const repeat = cfg.year === "repeat_last" && year > RULES_FROM, tag = repeat ? ` ${year} (${RULES_FROM} rules repeated)` : ` ${year}`;
    if (cfg.hol === "federal_all") return { label: "MDC" + tag, map: courtList("MDC", year, repeat) };
    if (cfg.hol === "union") { const m = new Map(courtList("MDC", year, repeat)); courtList("QSC", year, repeat).forEach((v, k) => m.set(k, v)); return { label: "MDC+QSC" + tag, map: m }; }
    return { label: code + tag, map: courtList(code, year, repeat) };
  }
  const yearOf = (s) => +s.slice(0, 4);
  const holidayOn = (code, s, cfg) => calendar(code, yearOf(s), cfg).map.get(s) || null;
  const isCourtDay = (code, s, cfg) => dow(s) !== 0 && dow(s) !== 6 && !holidayOn(code, s, cfg);
  const roll = (code, s, cfg) => { let d = s; while (!isCourtDay(code, d, cfg)) d = addDays(d, 1); return d; };

  // Placeholder rules (invented numbering, not any court's rules).
  const RULES = {
    "PR-1": "Counting: exclude the trigger day and count every calendar day, weekends and holidays included.",
    "PR-2": "Roll forward: if the last day is a Saturday, Sunday or a holiday on the filing court's own calendar, the deadline moves to the next court day.",
    "PR-3": "Mail service adds 3 calendar days. MDC adds them after the roll-forward and then rolls again; QSC adds them before the roll-forward.",
    "PR-4": "Electronic service after 17:00 court time counts as made on the next court day.",
    "PR-5": "Court-day periods count only court days; a period before a hearing counts back from the day before the hearing.",
    "PR-6": "Each court publishes its holiday list for each year; lists can change from one year to the next.",
    "PR-11": "MDC: response to a motion, 14 days after service.",
    "PR-12": "QSC: opposition to a motion, 21 days after service.",
    "PR-13": "MDC: objections to a report, 10 days after service.",
    "PR-14": "QSC: response to a demand, 30 days after service.",
    "PR-15": "MDC: reply papers, 14 days after the opposition is served.",
    "PR-16": "MDC: response to an order, 28 days after the order is entered.",
    "PR-17": "QSC: opposition papers, 9 court days before the hearing.",
    "V-2": "Judge Brannoch Vale, individual practice V-2 (invented): reply papers 7 days after the opposition is served, in place of PR-15.",
  };
  const STEP = { "PR-2": "roll forward", "PR-3": "add 3 mail days", "PR-4": "service date" };

  // Sample filings. gold is marked by hand: the date and the chain [rule, calendar, date] behind it.
  const CASES = [
    { id: "K1", trap: "state-only holiday", court: "MDC", matter: "Pellbrook Freight v. Tarnwell Mills, MDC-26-9041", what: "Response to a motion",
      trig: { date: "2026-08-26", time: "10:15", how: "e-service" }, per: { rule: "PR-11", n: 14 },
      gold: { date: "2026-09-09", chain: [["PR-4", "", "2026-08-26"], ["PR-11", "", "2026-09-09"], ["PR-2", "MDC 2026", "2026-09-09"]] } },
    { id: "K2", trap: "state-only holiday", court: "QSC", matter: "Orrin Glasswork v. Hadlowe Brook Farms, QSC-26-9117", what: "Opposition to a motion",
      trig: { date: "2026-08-19", time: "09:30", how: "hand delivery" }, per: { rule: "PR-12", n: 21 },
      gold: { date: "2026-09-10", chain: [["PR-12", "", "2026-09-09"], ["PR-2", "QSC 2026", "2026-09-10"]] } },
    { id: "K3", trap: "mail extension and roll-forward", court: "MDC", matter: "Vessick Tools v. Pomberline Lane, MDC-26-9058", what: "Objections to a report",
      trig: { date: "2026-10-07", time: "", how: "mail" }, per: { rule: "PR-13", n: 10 },
      gold: { date: "2026-10-22", chain: [["PR-13", "", "2026-10-17"], ["PR-2", "MDC 2026", "2026-10-19"], ["PR-3", "", "2026-10-22"], ["PR-2", "MDC 2026", "2026-10-22"]] } },
    { id: "K4", trap: "mail extension and roll-forward", court: "QSC", matter: "Cindermoss Bakery v. Ulvane Leasing, QSC-26-9132", what: "Response to a demand",
      trig: { date: "2026-10-16", time: "", how: "mail" }, per: { rule: "PR-14", n: 30 },
      gold: { date: "2026-11-18", chain: [["PR-14", "", "2026-11-15"], ["PR-3", "", "2026-11-18"], ["PR-2", "QSC 2026", "2026-11-18"]] } },
    { id: "K5", trap: "judge rule over local rule", court: "MDC", judge: "Judge Brannoch Vale", matter: "Ashlow Mapping v. Quarrender Inc., MDC-26-9066", what: "Reply papers",
      trig: { date: "2026-10-02", time: "11:00", how: "e-service" }, per: { rule: "PR-15", n: 14, judge: { rule: "V-2", n: 7 } },
      gold: { date: "2026-10-09", chain: [["PR-4", "", "2026-10-02"], ["V-2", "", "2026-10-09"], ["PR-2", "MDC 2026", "2026-10-09"]] } },
    { id: "K6", trap: "late electronic service", court: "MDC", matter: "Brightwhorl Looms v. Kessivane Rail, MDC-26-9073", what: "Response to a motion",
      trig: { date: "2026-11-06", time: "18:40", how: "e-service" }, per: { rule: "PR-11", n: 14 },
      gold: { date: "2026-11-23", chain: [["PR-4", "MDC 2026", "2026-11-09"], ["PR-11", "", "2026-11-23"], ["PR-2", "MDC 2026", "2026-11-23"]] } },
    { id: "K7", trap: "next-year holiday change", court: "MDC", matter: "Fallowmere Credit v. Dunsel Works, MDC-26-9089", what: "Response to an order",
      trig: { date: "2026-12-18", time: "10:00", how: "e-service" }, per: { rule: "PR-16", n: 28 },
      gold: { date: "2027-01-18", chain: [["PR-4", "", "2026-12-18"], ["PR-16", "", "2027-01-15"], ["PR-2", "MDC 2027", "2027-01-18"]] } },
    { id: "K8", trap: "plain deadline", court: "QSC", matter: "Tamsbrell Dairy v. Pellingrove Cross, QSC-26-9140", what: "Response to a demand",
      trig: { date: "2026-10-14", time: "14:00", how: "hand delivery" }, per: { rule: "PR-14", n: 30 },
      gold: { date: "2026-11-13", chain: [["PR-14", "", "2026-11-13"], ["PR-2", "QSC 2026", "2026-11-13"]] } },
    { id: "K9", trap: "plain deadline", court: "QSC", matter: "Rookhaven Lofts v. Emberlin Supply, QSC-26-9152", what: "Opposition papers before a hearing",
      trig: { date: "2026-12-04", time: "", how: "hearing" }, per: { rule: "PR-17", n: 9, courtDays: true, back: true },
      gold: { date: "2026-11-23", chain: [["PR-17", "QSC 2026", "2026-11-23"]] } },
  ];

  // Calculator builds as behaviours. Custom starts from Build 2.
  const BUILDS = {
    "Build 1": { hol: "federal_all", mail: "roll_add_roll", judge: "local", esvc: "date", year: "repeat_last" },
    "Build 2": { hol: "union", mail: "court", judge: "judge", esvc: "date", year: "published" },
  };
  const OPTIONS = {
    hol: [["federal_all", "federal court calendar for every court"], ["union", "every holiday from both calendars"], ["court", "the filing court's own calendar"]],
    mail: [["roll_add_roll", "roll forward, add 3 days, roll again (every court)"], ["add_roll", "add 3 days, then roll forward (every court)"], ["court", "each court's own order"]],
    judge: [["local", "local rules only"], ["judge", "the assigned judge's practice replaces the local rule"]],
    esvc: [["date", "served on the date of the timestamp"], ["cutoff", "after 17:00 counts as the next court day"]],
    year: [["repeat_last", "repeat the 2026 holiday rules for 2027"], ["published", "each year's published list"]],
  };
  const LABEL = { hol: "Holiday calendar", mail: "Mail extension order", judge: "Judge's rules", esvc: "Late electronic service", year: "Next year's holidays" };
  let custom = Object.assign({}, BUILDS["Build 2"]);

  // The calculator: returns the deadline and its rule chain.
  function compute(K, cfg) {
    const ch = [], c = K.court, cal = (s) => calendar(c, yearOf(s), cfg).label;
    let s = K.trig.date;
    if (K.trig.how === "e-service") {
      if (cfg.esvc === "cutoff" && K.trig.time > "17:00") { s = roll(c, addDays(s, 1), cfg); ch.push(["PR-4", cal(K.trig.date), s]); }
      else ch.push(["PR-4", "", s]);
    }
    if (K.per.courtDays) {
      let d = s, left = K.per.n;
      while (left > 0) { d = addDays(d, -1); if (isCourtDay(c, d, cfg)) left--; }
      ch.push([K.per.rule, cal(K.trig.date), d]);
      return { date: d, chain: ch };
    }
    const useJudge = K.per.judge && cfg.judge === "judge", rule = useJudge ? K.per.judge.rule : K.per.rule, n = useJudge ? K.per.judge.n : K.per.n;
    let e = addDays(s, n); ch.push([rule, "", e]);
    if (K.trig.how === "mail") {
      const order = cfg.mail === "court" ? COURTS[c].mail : cfg.mail;
      if (order === "add_roll") { const a = addDays(e, 3); ch.push(["PR-3", "", a]); e = roll(c, a, cfg); ch.push(["PR-2", cal(a), e]); }
      else { const r1 = roll(c, e, cfg); ch.push(["PR-2", cal(e), r1]); const a = addDays(r1, 3); ch.push(["PR-3", "", a]); e = roll(c, a, cfg); ch.push(["PR-2", cal(a), e]); }
    } else { const r = roll(c, e, cfg); ch.push(["PR-2", cal(e), r]); e = r; }
    return { date: e, chain: ch };
  }
  // First step where the build's chain leaves the hand-marked chain (rule or date differs).
  function firstMiss(gold, chain) {
    for (let i = 0; i < gold.length; i++) { const g = gold[i], b = chain[i]; if (!b || b[0] !== g[0] || b[2] !== g[2]) return { i, g, b: b || null }; }
    return null;
  }
  function scoreDates(get) {
    const res = CASES.map((K) => {
      const r = get(K), date = r && /^\d{4}-\d{2}-\d{2}$/.test(r.date || "") ? r.date : null;
      const off = date ? diffDays(date, K.gold.date) : null, ok = off === 0;
      return { K, date, chain: r && r.chain, off, ok, late: off !== null && off > 0, miss: !ok && r && r.chain ? firstMiss(K.gold.chain, r.chain) : null };
    });
    const n = (f) => res.filter(f).length;
    return { res, wrong: n((x) => !x.ok), late: n((x) => x.late), early: n((x) => x.off !== null && x.off < 0), missing: n((x) => x.date === null), passed: n((x) => x.ok) };
  }

  // Rendering.
  let ver = "Build 1", onlyBad = false, pasted = null, pasteErr = "";
  const $ = (id) => document.getElementById(id);
  const TABS = ["Build 1", "Build 2", "Custom", "Pasted dates"];
  const cfgOf = (v) => (v === "Custom" ? custom : BUILDS[v]);
  const ruleName = (r) => r + (STEP[r] ? " " + STEP[r] : r === "V-2" ? " judge's reply period" : r === "PR-17" ? " court days before the hearing" : " period");
  function strip(K, got) {
    const pts = [K.trig.date, K.gold.date].concat(got ? [got] : []).sort(), a = addDays(pts[0], -1), b = addDays(pts[pts.length - 1], 1), n = diffDays(b, a) + 1, w = 17;
    let cells = "";
    for (let i = 0; i < n; i++) {
      const s = addDays(a, i), we = dow(s) === 0 || dow(s) === 6, hol = holidayOn(K.court, s, { hol: "court", year: "published" });
      const fill = s === K.gold.date ? "var(--good)" : got && s === got ? "var(--bad)" : hol ? "#f2c46b" : we ? "#d9d7cf" : "#f3f2ed";
      const txt = s === K.gold.date || (got && s === got) ? "#ffffff" : "#17181c";
      cells += `<rect x="${i * w}" y="14" width="${w - 2}" height="18" rx="3" fill="${fill}"${s === K.trig.date ? ' stroke="#2f5bea" stroke-width="2"' : ""}><title>${nice(s)}${hol ? " · " + esc(hol) : ""}</title></rect><text x="${i * w + (w - 2) / 2}" y="27" font-size="8.5" text-anchor="middle" fill="${txt}">${D(s).getUTCDate()}</text>`;
      if (i === 0 || D(s).getUTCDate() === 1) cells += `<text x="${i * w}" y="9" font-size="9" fill="#5d6170">${MON[D(s).getUTCMonth()]} ${yearOf(s)}</text>`;
    }
    return `<svg viewBox="0 0 ${n * w} 36" width="${n * w}" height="36" role="img" aria-label="Calendar strip from the trigger to the deadline">${cells}</svg>`;
  }
  const chainTable = (rows, missI) => `<table class="cdk-chain"><tbody>${rows.map((r, i) => `<tr${i === missI ? ' class="cdk-miss"' : ""}><td class="mono">${esc(ruleName(r[0]))}</td><td class="small">${esc(r[1] || "")}</td><td class="mono">${r[2]}</td></tr>`).join("")}</tbody></table>`;
  function render() {
    $("cdk-tabs").innerHTML = TABS.map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("cdk-custom").style.display = ver === "Custom" ? "" : "none";
    $("cdk-paste").style.display = ver === "Pasted dates" ? "" : "none";
    $("cdk-perr").textContent = pasteErr;
    const A = ver === "Pasted dates" ? scoreDates((K) => (pasted && typeof pasted[K.id] === "string" ? { date: pasted[K.id] } : null)) : scoreDates((K) => compute(K, cfgOf(ver)));
    const B = scoreDates((K) => compute(K, BUILDS["Build 1"]));
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("cdk-stats").innerHTML = stat(A.wrong, A.wrong === 1 ? "wrong date" : "wrong dates", A.wrong) + stat(A.late, A.late === 1 ? "date after the true deadline" : "dates after the true deadline", A.late)
      + stat(A.early, A.early === 1 ? "date before the true deadline" : "dates before the true deadline", A.early)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">filings with the right deadline${A.missing ? ` <span class="mono">(${A.missing} with no value)</span>` : ""}</div></div>`;
    if (ver === "Build 1") $("cdk-reg").textContent = "Build 1 is the baseline. A filing passes when the date matches the hand-marked deadline; a failing build's chain is compared step by step with the hand-marked chain to name the first rule it missed.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.K.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.K.id);
      $("cdk-reg").innerHTML = `Against Build 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(CASES.map((K) => K.trap))];
    $("cdk-traps").innerHTML = `<div class="label">Filings passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.K.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:210px">${esc(t)}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("cdk-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const K = x.K, C = COURTS[K.court];
      const offTxt = x.date === null ? "no date" : x.off === 0 ? "right date" : `${Math.abs(x.off)} day${Math.abs(x.off) === 1 ? "" : "s"} ${x.off > 0 ? "late" : "early"}`;
      const pill = x.ok ? '<span class="pill good">right date</span>' : `<span class="pill ${x.late || x.date === null ? "bad" : "warn"}">${offTxt}</span>`;
      const miss = x.miss ? `<p class="small" style="margin:6px 0 0"><b>Rule missed:</b> ${esc(x.miss.g[0])} (${esc(RULES[x.miss.g[0]])}) Expected ${x.miss.g[2]}${x.miss.g[1] ? " on the " + esc(x.miss.g[1]) + " calendar" : ""}; this build ${x.miss.b ? `used ${esc(ruleName(x.miss.b[0]))}${x.miss.b[1] ? " on " + esc(x.miss.b[1]) : ""} and got ${x.miss.b[2]}` : "stopped early"}.${x.miss.b && /repeated/.test(x.miss.b[1]) ? ` This breaks PR-6: the ${PUBLISHED_TO} published list differs from the ${RULES_FROM} rules.` : ""}</p>` : "";
      const trig = `${K.trig.how === "hearing" ? "Hearing on" : K.trig.how === "mail" ? "Served by mail on" : K.trig.how === "hand delivery" ? "Served by hand on" : "Served electronically on"} ${nice(K.trig.date)}${K.trig.time ? " at " + K.trig.time : ""}`;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${K.id} · ${esc(K.what)}</b><span><span class="pill info">${esc(K.trap)}</span> ${pill}</span></div>
        <div class="meta">${esc(C.name)}, ${esc(C.kind)}${K.judge ? " · " + esc(K.judge) : ""} · ${esc(K.matter)} · ${esc(trig)}</div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">${esc(ver)} date</div><div class="cdk-date" style="color:var(--${x.ok ? "good" : "bad"})">${nice(x.date)}</div>${x.chain ? chainTable(x.chain, x.miss ? x.miss.i : -1) : '<p class="note small">Pasted dates carry no rule chain.</p>'}</div>
        <div><div class="label">Marked by hand</div><div class="cdk-date">${nice(K.gold.date)}</div>${chainTable(K.gold.chain, -1)}</div></div>${miss}
        <div class="tablewrap" style="margin-top:8px;padding:6px 8px;border:0">${strip(K, x.ok ? null : x.date)}</div></div>`;
    }).join("") || '<p class="note">Every filing passes for this release.</p>';
  }
  function renderStatic() {
    $("cdk-custom").innerHTML = `<div class="label">Build your own calculator behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="cdk-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    const sample = {}; CASES.forEach((K) => (sample[K.id] = compute(K, BUILDS["Build 1"]).date));
    $("cdk-ptext").value = JSON.stringify(sample, null, 1); pasted = sample;
    $("cdk-rules").innerHTML = `<div class="label">Placeholder rule set (invented, not legal advice)</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${Object.entries(RULES).map(([k, v]) => `<li><b class="mono">${k}</b> ${esc(v)}</li>`).join("")}</ul>`;
    const rows = [];
    Object.keys(COURTS).forEach((code) => [2026, 2027].forEach((y) => courtList(code, y, false).forEach((name, d) => rows.push(`<tr><td class="mono">${code}</td><td>${nice(d)}</td><td>${esc(name)}</td></tr>`))));
    $("cdk-hols").innerHTML = `<div class="label">Published holiday lists, ${RULES_FROM} and ${PUBLISHED_TO} (invented)</div><div class="tablewrap"><table><tbody>${rows.join("")}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("cdk-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("cdk-filter").onchange = () => { onlyBad = $("cdk-filter").value === "bad"; render(); };
    $("cdk-pgo").onclick = () => {
      try { const p = JSON.parse($("cdk-ptext").value); if (!p || typeof p !== "object" || Array.isArray(p)) throw new Error("expected an object of case id to date"); pasted = p; pasteErr = ""; }
      catch (err) { pasted = null; pasteErr = "Could not read that JSON: " + err.message; }
      render();
    };
    Object.keys(OPTIONS).forEach((k) => ($("cdk-c-" + k).onchange = () => { custom[k] = $("cdk-c-" + k).value; render(); }));
    render();
  });
})();
