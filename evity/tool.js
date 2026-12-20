/* Pay equity audit test set (demo). Synthetic employee and pay records for three invented Swedish small and
   medium-sized employers, laid out like an annual pay survey (lönekartläggning): positions with job evaluation
   demand scores, employment percentage, base salary, allowances, bonus, experience, hire dates, a title rename log
   and pay-setting notes. Traps are planted on purpose: roles wrongly grouped as equal work, part-time pay not
   converted, a missing allowance and bonus, market-driven new-hire pay (one documented and fair, one that does not
   hold up), very small groups, a renamed job title, a women-dominated group paid below a group of equal demands, and
   clean groups. Each case carries a hand-marked result with the records behind it. Audit versions run over the raw
   records and are scored on gaps caught, false flags and whether each flag cites the records behind it.
   All employers, people and figures are invented. The 5 % trigger, group-size and 60 % rules are simplified
   placeholders, not a statement of what the law requires. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const kr = (n) => Math.round(n).toLocaleString("en-GB") + " kr";
  const pc = (x) => (x * 100).toFixed(1) + " %";

  // ---------- Invented employers, positions and people ----------
  const EMP = {
    A: { name: "Brovikly Mekanik AB (invented)", policy: 0.01 },
    B: { name: "Snarvessa Logistik AB (invented)", policy: 0.01 },
    C: { name: "Kvillmora Digital AB (invented)", policy: 0.01 },
  };
  const POLICY = "pay policy: +1 % per year of relevant experience, capped at 20 years (invented)";
  // Job evaluation demand scores: knowledge and skills, responsibility, effort, working conditions (1 to 5 each, simplified).
  const POS = {
    "A-MON": { emp: "A", title: "Montör", d: [3, 3, 3, 2] },
    "A-PLI": { emp: "A", title: "Projektledare", d: [2, 3, 3, 2], what: "internal coordination" },
    "A-PLK": { emp: "A", title: "Projektledare", d: [4, 5, 4, 3], what: "customer projects, budget owner" },
    "A-SER": { emp: "A", title: "Servicetekniker", d: [3, 3, 3, 3] },
    "A-KVA": { emp: "A", title: "Kvalitetsingenjör", d: [4, 4, 3, 3] },
    "A-SVE": { emp: "A", title: "Svetsare", d: [3, 2, 3, 3] },
    "B-EKO": { emp: "B", title: "Ekonomiassistent", d: [3, 2, 2, 2] },
    "B-PLA": { emp: "B", title: "Platschef", d: [4, 5, 3, 3] },
    "B-LAG": { emp: "B", title: "Lagerarbetare", d: [2, 2, 2, 2] },
    "B-INK": { emp: "B", title: "Inköpare", d: [3, 3, 3, 2] },
    "C-UTV": { emp: "C", title: "Utvecklare", d: [5, 4, 3, 3] },
    "C-INN": { emp: "C", title: "Innesäljare", d: [3, 4, 3, 3] },
    "C-KUN": { emp: "C", title: "Kundtjänstmedarbetare", d: [3, 3, 3, 3] },
    "C-DRI": { emp: "C", title: "Driftstekniker", d: [3, 3, 2, 4] },
  };
  const dem = (pos) => POS[pos].d.reduce((a, b) => a + b, 0);
  // [id, case, position, sex (K = woman, M = man), employment %, monthly base paid, monthly allowance, annual bonus, years of experience, hired, title on record if not the position title]
  const P = (a) => ({ id: a[0], cs: a[1], pos: a[2], sex: a[3], pct: a[4], base: a[5], allow: a[6], bonus: a[7], exp: a[8], hired: a[9], title: a[10] || POS[a[2]].title, emp: POS[a[2]].emp });
  const PEOPLE = [
    ["E-9101", "LK-901", "A-MON", "K", 100, 33400, 0, 0, 6, "2019-08-12"], ["E-9102", "LK-901", "A-MON", "K", 100, 34100, 0, 0, 8, "2017-03-01"], ["E-9103", "LK-901", "A-MON", "K", 100, 32900, 0, 0, 4, "2022-01-10"],
    ["E-9104", "LK-901", "A-MON", "M", 100, 33800, 0, 0, 7, "2018-05-14"], ["E-9105", "LK-901", "A-MON", "M", 100, 34500, 0, 0, 9, "2016-09-01"], ["E-9106", "LK-901", "A-MON", "M", 100, 33100, 0, 0, 5, "2021-02-15"],
    ["E-9111", "LK-902", "A-PLI", "K", 100, 38200, 0, 0, 5, "2020-04-01"], ["E-9112", "LK-902", "A-PLI", "K", 100, 37600, 0, 0, 6, "2021-08-16"], ["E-9113", "LK-902", "A-PLI", "K", 100, 38900, 0, 0, 7, "2018-11-01"],
    ["E-9114", "LK-902", "A-PLK", "M", 100, 47500, 0, 0, 8, "2017-06-12"], ["E-9115", "LK-902", "A-PLK", "M", 100, 46800, 0, 0, 6, "2019-01-07"],
    ["E-9121", "LK-904", "A-SER", "K", 100, 39800, 0, 0, 7, "2019-03-04"], ["E-9122", "LK-904", "A-SER", "K", 100, 40200, 0, 0, 8, "2018-02-19"],
    ["E-9123", "LK-904", "A-SER", "M", 100, 40000, 2200, 12000, 7, "2019-05-20"], ["E-9124", "LK-904", "A-SER", "M", 100, 39600, 2200, 12000, 6, "2020-10-05"], ["E-9125", "LK-904", "A-SER", "M", 100, 40400, 0, 18000, 9, "2016-08-22"],
    ["E-9131", "LK-907", "A-KVA", "K", 100, 42000, 0, 0, 9, "2018-09-03"], ["E-9132", "LK-907", "A-KVA", "M", 100, 46300, 0, 0, 9, "2019-02-11"],
    ["E-9141", "LK-911", "A-SVE", "M", 100, 35900, 0, 0, 10, "2015-04-13"], ["E-9142", "LK-911", "A-SVE", "M", 100, 36400, 0, 0, 12, "2014-01-08"], ["E-9143", "LK-911", "A-SVE", "M", 100, 35200, 0, 0, 7, "2020-06-01"], ["E-9144", "LK-911", "A-SVE", "M", 100, 36800, 0, 0, 14, "2012-10-15"],
    ["E-9201", "LK-903", "B-EKO", "K", 75, 25200, 0, 0, 6, "2018-01-15"], ["E-9202", "LK-903", "B-EKO", "K", 80, 26700, 0, 0, 5, "2020-03-02"], ["E-9203", "LK-903", "B-EKO", "M", 100, 33500, 0, 0, 6, "2019-09-09"], ["E-9204", "LK-903", "B-EKO", "M", 100, 33200, 0, 0, 5, "2021-04-19"],
    ["E-9211", "LK-908", "B-PLA", "K", 100, 44300, 0, 0, 3, "2023-02-01"], ["E-9212", "LK-908", "B-PLA", "K", 100, 44900, 0, 0, 4, "2022-05-16"], ["E-9213", "LK-908", "B-PLA", "M", 100, 50800, 0, 0, 19, "2009-08-24"],
    ["E-9221", "LK-909", "B-LAG", "K", 100, 29300, 0, 0, 4, "2021-03-08", "Logistikmedarbetare"], ["E-9222", "LK-909", "B-LAG", "K", 100, 29000, 0, 0, 6, "2019-10-14", "Logistikmedarbetare"], ["E-9223", "LK-909", "B-LAG", "K", 100, 29600, 0, 0, 5, "2020-01-20", "Logistikmedarbetare"],
    ["E-9224", "LK-909", "B-LAG", "M", 100, 31500, 0, 0, 5, "2020-02-03"], ["E-9225", "LK-909", "B-LAG", "M", 100, 31200, 0, 0, 4, "2021-06-07"], ["E-9226", "LK-909", "B-LAG", "M", 100, 31900, 0, 0, 6, "2018-11-26"],
    ["E-9231", "LK-912", "B-INK", "K", 100, 38400, 0, 0, 7, "2018-04-09"], ["E-9232", "LK-912", "B-INK", "K", 100, 37900, 0, 0, 6, "2020-08-17"], ["E-9233", "LK-912", "B-INK", "M", 100, 39200, 0, 0, 7, "2017-12-04"], ["E-9234", "LK-912", "B-INK", "M", 100, 38800, 0, 0, 8, "2016-03-21"],
    ["E-9301", "LK-905", "C-UTV", "K", 100, 45000, 0, 0, 6, "2021-09-01"], ["E-9302", "LK-905", "C-UTV", "K", 100, 45400, 0, 0, 7, "2019-04-15"], ["E-9303", "LK-905", "C-UTV", "M", 100, 45500, 0, 0, 6, "2020-02-10"], ["E-9304", "LK-905", "C-UTV", "M", 100, 44800, 0, 0, 5, "2022-01-17"], ["E-9305", "LK-905", "C-UTV", "M", 100, 55000, 0, 0, 8, "2026-03-02"],
    ["E-9311", "LK-906", "C-INN", "K", 100, 41000, 0, 0, 4, "2026-04-01"], ["E-9312", "LK-906", "C-INN", "K", 100, 41500, 0, 0, 5, "2023-05-08"], ["E-9313", "LK-906", "C-INN", "M", 100, 46000, 0, 0, 4, "2026-02-02"], ["E-9314", "LK-906", "C-INN", "M", 100, 41800, 0, 0, 5, "2022-10-03"],
    ["E-9321", "LK-910", "C-KUN", "K", 100, 34200, 0, 0, 5, "2020-09-14"], ["E-9322", "LK-910", "C-KUN", "K", 100, 34600, 0, 0, 6, "2019-05-06"], ["E-9323", "LK-910", "C-KUN", "K", 100, 33900, 0, 0, 4, "2022-03-28"], ["E-9324", "LK-910", "C-KUN", "K", 100, 34400, 0, 0, 6, "2019-11-11"], ["E-9325", "LK-910", "C-KUN", "M", 100, 34300, 0, 0, 5, "2020-12-07"],
    ["E-9331", "LK-910", "C-DRI", "K", 100, 38900, 0, 0, 5, "2020-06-22"], ["E-9332", "LK-910", "C-DRI", "M", 100, 39100, 0, 0, 6, "2019-08-19"], ["E-9333", "LK-910", "C-DRI", "M", 100, 38600, 0, 0, 4, "2021-10-04"], ["E-9334", "LK-910", "C-DRI", "M", 100, 39300, 0, 0, 6, "2018-07-02"],
  ].map(P);
  const byId = Object.fromEntries(PEOPLE.map((p) => [p.id, p]));
  const RENAMES = [{ id: "R-9201", emp: "B", from: "Lagerarbetare", to: "Logistikmedarbetare", at: "2026-06-01", text: "Lagerarbetare is called Logistikmedarbetare from 2026-06-01, same duties. Title updated on records when a new contract was signed." }];
  const NOTES = [
    { id: "N-9301", who: "E-9305", text: "Pay at hire set from the market: two earlier offers at a lower level were declined (documented)." },
    { id: "N-9311", who: "E-9313", text: "Pay at hire set from the market (marknadsläge)." },
  ];
  const lineIds = (p) => ["B", "T", "R"].filter((k) => (k === "B" ? p.base : k === "T" ? p.allow : p.bonus)).map((k) => `L-${p.id.slice(2)}-${k}`);
  const LINE_NAME = { B: "base salary", T: "personal allowance (no criterion recorded)", R: "one-off bonus (no criterion recorded)" };

  // ---------- The hand-marked cases ----------
  const ids = (cs) => PEOPLE.filter((p) => p.cs === cs).map((p) => p.id);
  const CASES = [
    { id: "LK-901", emp: "A", tag: "clean group", title: "Montör: equal work, pay within 1 %", gold: [], why: "Women's and men's pay are within 1 %. No gap to flag." },
    { id: "LK-902", emp: "A", tag: "wrongly grouped as equal work", title: "Projektledare: one title, two positions with different demands", gold: [], why: "The three women hold the internal coordination position (demand 10), the two men the customer project position (demand 16). Not equal work, and the lower-demand group is the lower-paid one, so no unjustified gap." },
    { id: "LK-903", emp: "B", tag: "part-time not converted", title: "Ekonomiassistent: two women work 75 % and 80 %", gold: [], why: "Converted to full time, the women earn slightly more than the men. The raw gap comes from hours, not pay." },
    { id: "LK-904", emp: "A", tag: "allowance and bonus left out", title: "Servicetekniker: equal base salaries, extra pay for the men", gold: [{ type: "work", ev: ids("LK-904").concat(["L-9123-T", "L-9123-R", "L-9124-T", "L-9124-R", "L-9125-R"]) }], why: "Base salaries are equal, but the men receive a personal allowance and bonuses with no recorded criterion. Total pay gap above 5 %." },
    { id: "LK-905", emp: "C", tag: "market-driven new hire (documented)", title: "Utvecklare: one new hire paid above long-serving staff", gold: [], why: "The gap comes from one man hired in March 2026 whose pay-setting note documents the market at hire, and no woman was hired at a lower level in that period. Without him the gap is under 1 %. Explained, not flagged (the note itself stays on file for review)." },
    { id: "LK-906", emp: "C", tag: "market reason that does not hold", title: "Innesäljare: market note for a man, a woman hired two months later for less", gold: [{ type: "work", ev: ids("LK-906").concat(["N-9311"]) }], why: "A man hired in February carries a market note, but a woman hired in April into the same position got 5 000 kr less. The same market cannot explain both, so the gap stays unjustified." },
    { id: "LK-907", emp: "A", tag: "very small group (real gap)", title: "Kvalitetsingenjör: one woman, one man, same experience", gold: [{ type: "work", ev: ids("LK-907") }], why: "Same position, same nine years of experience, and the woman’s pay is 9.3 % below the man’s. A group of two still has to be checked person by person." },
    { id: "LK-908", emp: "B", tag: "very small group (one person decides the average)", title: "Platschef: two newer women, one man with 19 years", gold: [], why: "The man's 19 years of experience explain his pay under the employer's pay policy. Adjusted for experience the women are slightly ahead." },
    { id: "LK-909", emp: "B", tag: "renamed job title", title: "Lagerarbetare renamed Logistikmedarbetare in June", gold: [{ type: "work", ev: ids("LK-909").concat(["R-9201"]) }], why: "The women's records show the new title and the men's the old one, so grouping by title splits one job into two single-sex groups. Merged into one group, the women’s pay is 7.1 % below the men’s." },
    { id: "LK-910", emp: "C", tag: "equal value (women-dominated group)", title: "Kundtjänstmedarbetare (80 % women) and Driftstekniker, same demand score", gold: [{ type: "value", ev: ids("LK-910") }], why: "No gap inside either group, but the women-dominated group is paid 12 % less than a group with the same demand score (12). This is the comparison for work of equal value." },
    { id: "LK-911", emp: "A", tag: "clean group (one sex only)", title: "Svetsare: four men, nothing to compare", gold: [], why: "No women in the group, so there is nothing to compare inside it. Nothing to flag." },
    { id: "LK-912", emp: "B", tag: "clean group", title: "Inköpare: gap of about 2 %", gold: [], why: "Gap under the 5 % trigger (placeholder) and explained by experience. Nothing to flag." },
  ];

  // ---------- Audit versions ----------
  const OPTS = [
    { k: "group", label: "Group people by", sel: [["title", "the job title on the record"], ["renames", "the job title, after applying the rename log"]] },
    { k: "demand", label: "Split a title group when job evaluation demand scores differ by more than 2 points" },
    { k: "fte", label: "Convert part-time pay to full time" },
    { k: "pay", label: "Pay compared", sel: [["base", "base salary only"], ["total", "base + allowances + bonus / 12"]] },
    { k: "exp", label: "Adjust for experience under the employer's pay policy" },
    { k: "reasons", label: "Pay-setting notes", sel: [["ignore", "ignore them"], ["any", "accept any documented market note"], ["checked", "accept a market note only if no one of the other sex joined the group within 6 months for less"]] },
    { k: "small", label: "Small groups (fewer than 2 women or 2 men)", sel: [["skip", "skip them"], ["include", "check them person by person"]] },
    { k: "value", label: "Compare women-dominated groups with groups of equal or lower demands (equal value)" },
    { k: "thr", label: "Flag a gap from (placeholder)", sel: [["3", "3 %"], ["5", "5 %"], ["8", "8 %"]] },
    { k: "cite", label: "Each flag cites", sel: [["none", "the group summary only"], ["people", "the people in the group"], ["all", "the people, every pay line used, rename log and notes"]] },
  ];
  const VERSIONS = {
    "v1": { group: "title", demand: false, fte: false, pay: "base", exp: false, reasons: "ignore", small: "skip", value: false, thr: "5", cite: "none" },
    "v2": { group: "renames", demand: true, fte: true, pay: "total", exp: false, reasons: "any", small: "include", value: true, thr: "5", cite: "people" },
  };
  const WOMEN_DOM = 0.6, SMALL = 2, HIRE_WINDOW = 183; // simplified placeholders
  const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;

  function audit(o) {
    const thr = +o.thr / 100, groups = [], flags = [];
    for (const e of Object.keys(EMP)) {
      const ppl = PEOPLE.filter((p) => p.emp === e), map = {};
      for (const p of ppl) {
        let t = p.title; const rn = o.group === "renames" && RENAMES.find((r) => r.emp === e && r.from === t);
        if (rn) t = rn.to;
        (map[t] = map[t] || []).push(p);
      }
      for (const t of Object.keys(map)) {
        let parts = [map[t]];
        if (o.demand) { const s = map[t].slice().sort((a, b) => dem(a.pos) - dem(b.pos)); parts = [[s[0]]]; for (let i = 1; i < s.length; i++) { if (dem(s[i].pos) - dem(s[i - 1].pos) > 2) parts.push([]); parts[parts.length - 1].push(s[i]); } }
        parts.forEach((m) => groups.push({ emp: e, name: parts.length > 1 ? `${t} (demand ${dem(m[0].pos)})` : t, m, cs: m[0].cs }));
      }
    }
    const pay = (p) => (o.pay === "total" ? p.base + p.allow + p.bonus / 12 : p.base) / (o.fte ? p.pct / 100 : 1) / (o.exp ? 1 + EMP[p.emp].policy * Math.min(p.exp, 20) : 1);
    const mean = (xs) => xs.reduce((s, p) => s + pay(p), 0) / xs.length;
    const cites = (gs, notes) => {
      if (o.cite === "none") return [];
      const m = gs.flatMap((g) => g.m), out = m.map((p) => p.id);
      if (o.cite === "all") {
        m.forEach((p) => lineIds(p).forEach((l) => { if (o.pay === "total" || l.endsWith("-B")) out.push(l); }));
        if (o.group === "renames") RENAMES.forEach((r) => { if (m.some((p) => p.emp === r.emp && p.title === r.from) && m.some((p) => p.title === r.to)) out.push(r.id); });
        (notes || []).forEach((n) => out.push(n.id));
      }
      return out;
    };
    for (const g of groups) {
      g.dem = g.m.reduce((s, p) => s + dem(p.pos), 0) / g.m.length;
      g.share = g.m.filter((p) => p.sex === "K").length / g.m.length;
      const notes = o.reasons === "ignore" ? [] : NOTES.filter((n) => g.m.some((p) => p.id === n.who));
      const excl = notes.filter((n) => {
        if (o.reasons === "any") return true;
        const p = byId[n.who];
        return !g.m.some((q) => q.sex !== p.sex && days(q.hired, p.hired) <= HIRE_WINDOW && pay(q) < pay(p) && !NOTES.some((x) => x.who === q.id));
      }).map((n) => n.who);
      g.excl = excl; g.notes = notes;
      const K = g.m.filter((p) => p.sex === "K" && !excl.includes(p.id)), M = g.m.filter((p) => p.sex === "M" && !excl.includes(p.id));
      g.kMean = K.length ? mean(K) : null; g.mMean = M.length ? mean(M) : null; g.nK = K.length; g.nM = M.length;
      if (!K.length || !M.length) { g.status = "one sex only"; continue; }
      if (o.small === "skip" && (K.length < SMALL || M.length < SMALL)) { g.status = "skipped (small group)"; continue; }
      g.gap = (g.mMean - g.kMean) / g.mMean;
      g.status = Math.abs(g.gap) >= thr ? "flagged" : "no flag";
      if (g.status === "flagged") flags.push({ type: "work", cs: g.cs, groups: [g], gap: g.gap, ev: cites([g], notes), why: `${g.name}: women's pay ${pc(Math.abs(g.gap))} ${g.gap > 0 ? "below" : "above"} men's${excl.length ? ` (after setting aside ${excl.join(", ")})` : ""}` });
    }
    if (o.value) for (const w of groups) {
      if (w.share <= WOMEN_DOM) continue;
      for (const g of groups) {
        if (g === w || g.emp !== w.emp || g.share > WOMEN_DOM || g.dem > w.dem) continue;
        const gap = (mean(g.m) - mean(w.m)) / mean(g.m);
        if (gap >= thr) flags.push({ type: "value", cs: w.cs, groups: [w, g], gap, ev: cites([w, g], []), why: `${w.name} (${Math.round(w.share * 100)} % women, demand ${w.dem.toFixed(0)}) paid ${pc(gap)} less than ${g.name} (demand ${g.dem.toFixed(0)})` });
      }
    }
    return { groups, flags, pay };
  }
  function scoreAll(o) {
    const A = audit(o);
    const S = CASES.map((c) => {
      const got = A.flags.filter((f) => f.cs === c.id);
      const rows = c.gold.map((g) => { const caught = got.length > 0; const best = got.find((f) => g.ev.every((x) => f.ev.includes(x))) || got[0]; return { g, caught, traced: !!(caught && g.ev.every((x) => best.ev.includes(x))), missing: caught ? g.ev.filter((x) => !best.ev.includes(x)) : [] }; });
      const falseF = c.gold.length ? [] : got;
      return { c, got, rows, falseF, pass: c.gold.length ? rows.every((r) => r.caught && r.traced) : !got.length, groups: A.groups.filter((g) => g.cs === c.id) };
    });
    const nGold = CASES.reduce((s, c) => s + c.gold.length, 0), caught = S.reduce((s, x) => s + x.rows.filter((r) => r.caught).length, 0);
    return { A, S, nGold, caught, traced: S.reduce((s, x) => s + x.rows.filter((r) => r.traced).length, 0), falseF: S.reduce((s, x) => s + x.falseF.length, 0), pass: S.filter((x) => x.pass).length,
      clean: S.filter((x) => !x.c.gold.length).length, cleanPass: S.filter((x) => !x.c.gold.length && x.pass).length };
  }

  // ---------- Rendering ----------
  let current = "v1", own = { ...VERSIONS.v2 }, sel = 0;
  const $ = (id) => document.getElementById(id);
  const opts = () => (current === "own" ? own : VERSIONS[current]);
  function render() {
    const o = opts(), R = scoreAll(o), n = CASES.length;
    $("evy-tabs").innerHTML = ["v1", "v2", "own"].map((k) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${k === "own" ? "Your audit rules" : "Audit " + k}</button>`).join("");
    const dis = current === "own" ? "" : "disabled";
    $("evy-opts").innerHTML = `<div class="label">What this audit does ${current === "own" ? "(change it)" : "(pick ‘Your audit rules’ to change it)"}</div>` + OPTS.map((x) => x.sel
      ? `<label class="small" style="display:block;margin:5px 0">${esc(x.label)} <select data-o="${x.k}" style="width:auto;display:inline-block;max-width:100%" ${dis}>${x.sel.map(([v, l]) => `<option value="${v}" ${o[x.k] === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
      : `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-o="${x.k}" ${o[x.k] ? "checked" : ""} ${dis}> ${esc(x.label)}</label>`).join("") +
      `<div class="note small" style="margin-top:6px">Gap = (men's mean pay − women's mean pay) / men's mean pay, within each group. The 5 % trigger, the 2-person small-group rule, the 6-month hiring window and “women-dominated” as more than 60 % women are simplified placeholders, not legal thresholds. Nothing here is legal advice.</div>`;
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    $("evy-stats").innerHTML = card("Gaps caught", `${R.caught}/${R.nGold}`, "hand-marked unjustified gaps this audit flagged", R.caught < R.nGold) +
      card("False flags", R.falseF, "flags in groups where the hand mark finds no unjustified gap", R.falseF > 0) +
      card("Flags traced to records", `${R.traced}/${R.caught}`, "caught gaps whose flag cites every record behind the hand mark", R.traced < R.caught) +
      card("Cases fully right", `${R.pass}/${n}`, `${R.cleanPass}/${R.clean} fair or clean groups left unflagged`, R.pass < n);
    const TY = { work: "equal work (lika arbete)", value: "equal value (likvärdigt arbete)" };
    $("evy-table").innerHTML = `<tr><th>Case</th><th>Trap</th><th>Hand mark</th><th>This audit flagged</th><th>Result</th></tr>` + R.S.map((x, i) =>
      `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${x.c.id}</b><div class="small note">${esc(x.c.title)}</div></td><td class="small">${esc(x.c.tag)}</td>
      <td class="small">${x.c.gold.length ? x.c.gold.map((g) => "gap, " + TY[g.type]).join("; ") : '<span class="note">no unjustified gap</span>'}</td><td class="small">${x.got.length ? x.got.map((f) => `${f.type === "work" ? "gap" : "equal value"} ${pc(Math.abs(f.gap))}`).join("; ") : '<span class="note">nothing</span>'}</td>
      <td>${x.pass ? '<span class="pill good">right</span>' : [x.rows.some((r) => !r.caught) ? '<span class="pill bad">missed</span>' : "", x.falseF.length ? '<span class="pill bad">false flag</span>' : "", x.rows.some((r) => r.caught && !r.traced) ? '<span class="pill warn">not traced</span>' : ""].join(" ")}</td></tr>`).join("");
    const x = R.S[sel], c = x.c, goldEv = new Set(c.gold.flatMap((g) => g.ev)), gotEv = new Set(x.got.flatMap((f) => f.ev));
    const mark = (id) => `${goldEv.has(id) ? '<span class="pill good" title="behind the hand mark">mark</span> ' : ""}${gotEv.has(id) ? `<span class="pill ${goldEv.has(id) ? "info" : "bad"}">cited</span>` : goldEv.has(id) && x.rows.some((r) => r.caught) ? '<span class="pill warn">not cited</span>' : ""}`;
    $("evy-find").innerHTML = `<div class="label">${c.id} · ${esc(EMP[c.emp].name)}</div><div class="small"><b>Hand mark:</b> ${esc(c.why)}</div>
      <div class="label" style="margin-top:12px">What this audit flagged</div>${x.got.length ? x.got.map((f) => `<div class="small" style="margin:4px 0"><span class="pill ${c.gold.length ? "good" : "bad"}">${c.gold.length ? "matches" : "false"}</span> <b>${TY[f.type]}</b>: ${esc(f.why)} <span class="note">cites ${f.ev.length ? f.ev.join(", ") : "group summary only"}</span></div>`).join("") : '<div class="small">Nothing.</div>'}
      ${x.rows.filter((r) => r.caught && !r.traced).map((r) => `<div class="small" style="margin-top:6px"><span class="pill warn">not traced</span> the flag does not cite ${r.missing.join(", ")}, so the employer would have to find those records by hand to explain it.</div>`).join("")}
      ${x.rows.filter((r) => !r.caught).map(() => `<div class="small" style="margin-top:6px"><span class="pill bad">missed</span> the hand-marked gap was not flagged.</div>`).join("")}
      <div class="label" style="margin-top:14px">Groups as this audit formed them</div>${x.groups.map((g) => { const mx = Math.max(g.kMean || 0, g.mMean || 0) || 1; const bar = (v, col) => v == null ? '<span class="note small">none</span>' : `<div class="bar" style="width:220px;display:inline-block;vertical-align:middle"><span style="width:${(100 * v / mx).toFixed(1)}%;background:${col}"></span></div> <span class="mono small">${kr(v)}</span>`;
        return `<div class="case"><div class="meta"><b>${esc(g.name)}</b> · ${g.nK} women, ${g.nM} men${g.excl.length ? ` · set aside: ${g.excl.join(", ")}` : ""} · demand ${g.dem.toFixed(1)} · <span class="pill ${g.status === "flagged" ? "bad" : g.status === "no flag" ? "good" : "info"}">${esc(g.status)}${g.gap != null && g.status !== "one sex only" && !/skipped/.test(g.status) ? " " + pc(g.gap) : ""}</span></div>
        <div class="small">Women ${bar(g.kMean, "#b0418f")}</div><div class="small">Men&nbsp;&nbsp;&nbsp;&nbsp; ${bar(g.mMean, "var(--accent)")}</div></div>`; }).join("")}
      <div class="note small">Mean monthly pay as this audit computes it (${o.pay === "total" ? "base + allowances + bonus / 12" : "base only"}${o.fte ? ", full time" : ", as paid"}${o.exp ? ", experience-adjusted, " + POLICY : ""}).</div>`;
    const ppl = PEOPLE.filter((p) => p.cs === c.id);
    const rows = ppl.map((p) => { const pz = POS[p.pos]; const rn = RENAMES.find((r) => r.to === p.title);
      return `<tr><td class="mono small">${p.id} ${mark(p.id)}</td><td class="small">${p.sex === "K" ? "woman" : "man"}</td><td class="small">${esc(p.title)}${rn ? `<div class="note">was ${esc(rn.from)} until ${rn.at}</div>` : ""}</td><td class="small mono">${p.pos}${pz.what ? `<div class="note">${esc(pz.what)}</div>` : ""}</td><td class="small">${dem(p.pos)} <span class="note">(${pz.d.join("+")})</span></td><td class="small">${p.pct} %</td>
        <td class="small mono">${kr(p.base)}</td><td class="small mono">${p.allow ? kr(p.allow) + " " + mark(`L-${p.id.slice(2)}-T`) : "-"}</td><td class="small mono">${p.bonus ? kr(p.bonus) + " " + mark(`L-${p.id.slice(2)}-R`) : "-"}</td><td class="small">${p.exp} y</td><td class="small mono">${p.hired}</td></tr>`; }).join("");
    const extra = RENAMES.filter((r) => ppl.some((p) => p.title === r.to)).map((r) => `<div class="small" style="margin-top:6px"><span class="mono">${r.id}</span> ${mark(r.id)} rename log: ${esc(r.text)}</div>`).concat(NOTES.filter((n) => ppl.some((p) => p.id === n.who)).map((n) => `<div class="small" style="margin-top:6px"><span class="mono">${n.id}</span> ${mark(n.id)} pay-setting note for ${n.who}: ${esc(n.text)}</div>`)).join("");
    $("evy-recs").innerHTML = `<div class="label">The records behind ${c.id} (synthetic)</div><div class="tablewrap" style="border:0"><table><tr><th>Employee</th><th>Sex</th><th>Title on record</th><th>Position</th><th>Demand</th><th>Employment</th><th>Base paid / month</th><th>Allowance / month</th><th>Bonus / year</th><th>Experience</th><th>Hired</th></tr>${rows}</table></div>${extra}
      <div class="note small" style="margin-top:8px">Demand = knowledge and skills + responsibility + effort + working conditions, 1 to 5 each (simplified scoring). Base paid is the monthly amount at the employment percentage. Pay lines are cited as L-&lt;employee&gt;-B (base), -T (allowance) and -R (bonus). ${esc(EMP[c.emp].name)} applies a ${POLICY}.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("evy-tabs").onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; current = b.dataset.k; render(); };
    $("evy-opts").onchange = (ev) => { const k = ev.target.dataset.o; if (!k || current !== "own") return; const sp = OPTS.find((x) => x.k === k); own[k] = sp && sp.sel ? ev.target.value : ev.target.checked; render(); };
    $("evy-table").onclick = (ev) => { const tr = ev.target.closest("tr[data-i]"); if (!tr) return; sel = +tr.dataset.i; render(); };
    render();
  });
})();
