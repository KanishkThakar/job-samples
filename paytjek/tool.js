/* Payslip check regression test set (demo). Six synthetic Danish payslips under two invented collective agreements
   (one with a new edition from 1 March 2026) and an invented local agreement, with errors planted on purpose. Every
   line is marked by hand with its status, the deviation in kroner and the clause. A small rule engine with
   switchable features checks each line, and a scorer counts deviations found, missed, false alarms, wrong amounts
   and wrong clauses. All agreements, rates, clause numbers and the holiday pay rule are invented placeholders, not
   real Danish agreement terms; the Danish text was written by a non-native speaker. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const r2 = (x) => Math.round(x * 100) / 100;
  const kr = (x) => (x < 0 ? "-" : "") + Math.abs(x).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, "#").replace(".", ",").replace(/#/g, ".") + " kr.";
  const dk = (x) => x.toFixed(2).replace(".", ",");
  const devText = (d) => (Math.abs(d) < 0.005 ? "" : `${kr(Math.abs(d))} for ${d > 0 ? "lidt" : "meget"}`);

  // ---------- Invented agreements (placeholders, not real Danish agreements) ----------
  const CHANGE = "2026-03-01";
  const AGR = {
    NL: { name: "Nordlager-overenskomsten (opdigtet)", ed: (d) => (d < CHANGE ? "2023–2026" : "2026–2029"),
      min: (d) => (d < CHANGE ? 160.0 : 165.5), ot: { first: 3, r1: 0.5, r2: 1.0 }, eve: { from: 18, kr: 30.0 }, func: 1200,
      cl: { "2023–2026": { rate: "§ 2, stk. 1", ot: "§ 6", eve: "§ 7", func: "§ 9" }, "2026–2029": { rate: "§ 3, stk. 1", ot: "§ 8", eve: "§ 7", func: "§ 10" } } },
    BV: { name: "Butik Vest-overenskomsten (opdigtet)", ed: () => "2025–2028",
      min: (d) => (d < CHANGE ? 150.0 : 154.0), ot: { first: 99, r1: 0.5, r2: 0.5 }, eve: { from: 17, kr: 28.0 }, func: 0,
      cl: { "2025–2028": { rate: "§ 4", ot: "§ 6", eve: "§ 9", func: "" } } },
  };
  const LOCAL = { FJ: { name: "Lokalaftale Fjordvik Lager 2026 (opdigtet)", eveKr: 0, clause: "pkt. 2", note: "the hourly rate of 175,00 kr. includes evening work" } };
  const HOL = { pct: 12.5, clause: "Ferieregel H1 (placeholder), 12,5 %" };
  const cite = (agr, d, key) => `${AGR[agr].name.replace(" (opdigtet)", "")} ${AGR[agr].ed(d)} ${AGR[agr].cl[AGR[agr].ed(d)][key]}`;

  // ---------- Synthetic payslips ----------
  // Line kinds: normal (hours split by date), ot (overtime hours), eve (evening hours after 17 and after 18),
  // func (function supplement, full-time amount per month), hol (holiday pay on the eligible lines), none (not covered).
  // gold: [status, deviation in kr (positive = paid too little), clause], marked by hand.
  const SLIPS = [
    { id: "P1", who: "Lagermedarbejder, fuldtid", agr: "NL", period: "23.02–08.03.2026 (14-dages løn)", end: "2026-03-08", rate: 0, frac: 1,
      contract: "Timeløn efter overenskomstens mindstesats. 37 timer om ugen.",
      lines: [
        { id: "P1.1", k: "normal", label: "Normaltimer", seg: [["2026-02-28", 37], ["2026-03-08", 37]], paid: 11840.0, shown: "74 t × 160,00", trap: 0, gold: ["Afvigelse", 203.5, "Nordlager-overenskomsten 2026–2029 § 3, stk. 1"], why: "The rate rose on 1 March, in the middle of the pay period: 37 hours at 160,00 and 37 at 165,50." },
        { id: "P1.2", k: "ot", label: "Overtid", wk: [["2026-03-05", 5]], paid: 1200.0, shown: "5 t × 240,00", trap: 1, gold: ["Afvigelse", 206.75, "Nordlager-overenskomsten 2026–2029 § 8"], why: "This agreement pays +50 % for the first 3 hours and +100 % after; all 5 hours were paid at +50 % of the old rate." },
        { id: "P1.3", k: "hol", label: "Feriegodtgørelse", of: ["P1.1", "P1.2"], paid: 1630.0, shown: "12,5 % af 13.040,00", trap: 2, gold: ["Afvigelse", 51.28, HOL.clause], why: "Holiday pay is 12,5 % of the right base, not of the base that was paid too low." },
      ] },
    { id: "P2", who: "Butiksassistent, fuldtid", agr: "BV", period: "marts 2026", end: "2026-03-31", rate: 0, frac: 1,
      contract: "Timeløn efter overenskomstens mindstesats. 37 timer om ugen.",
      lines: [
        { id: "P2.1", k: "normal", label: "Normaltimer", seg: [["2026-03-31", 150]], paid: 23100.0, shown: "150 t × 154,00", trap: 6, gold: ["OK", 0, ""] },
        { id: "P2.2", k: "ot", label: "Overtid", wk: [["2026-03-20", 6]], paid: 1386.0, shown: "6 t × 231,00", trap: 1, gold: ["OK", 0, ""], why: "Correct here: this agreement pays +50 % for every overtime hour." },
        { id: "P2.3", k: "eve", label: "Aftentillæg", h17: 20, h18: 16, paid: 560.0, shown: "20 t × 28,00", trap: 1, gold: ["OK", 0, ""], why: "This agreement's evening supplement starts at 17:00, not 18:00." },
        { id: "P2.4", k: "hol", label: "Feriegodtgørelse", of: ["P2.1", "P2.2", "P2.3"], paid: 3130.75, shown: "12,5 % af 25.046,00", trap: 6, gold: ["OK", 0, ""] },
        { id: "P2.5", k: "none", label: "Personaleforening", paid: -50.0, shown: "fradrag", trap: 6, gold: ["Ikke omfattet", 0, ""] },
      ] },
    { id: "P3", who: "Lagermedarbejder, fuldtid", agr: "NL", local: "FJ", period: "marts 2026", end: "2026-03-31", rate: 175.0, frac: 1,
      contract: "Timeløn 175,00 kr. efter lokalaftale. 37 timer om ugen, faste aftenvagter.",
      lines: [
        { id: "P3.1", k: "normal", label: "Normaltimer", seg: [["2026-03-31", 150]], paid: 26250.0, shown: "150 t × 175,00", trap: 6, gold: ["OK", 0, ""] },
        { id: "P3.2", k: "eve", label: "Aftentillæg", h17: 24, h18: 24, paid: 0.0, shown: "24 t × 0,00", trap: 4, gold: ["OK", 0, ""], why: "Looks like a missing supplement, but the local agreement folds evening work into the 175,00 rate." },
        { id: "P3.3", k: "hol", label: "Feriegodtgørelse", of: ["P3.1", "P3.2"], paid: 3281.25, shown: "12,5 % af 26.250,00", trap: 6, gold: ["OK", 0, ""] },
      ] },
    { id: "P4", who: "Lagermedarbejder, deltid 25 t/uge", agr: "NL", period: "marts 2026", end: "2026-03-31", rate: 0, frac: 25 / 37,
      contract: "Deltid 25 timer om ugen. Funktionstillæg som truckfører.",
      lines: [
        { id: "P4.1", k: "normal", label: "Normaltimer", seg: [["2026-03-31", 108]], paid: 17874.0, shown: "108 t × 165,50", trap: 6, gold: ["OK", 0, ""] },
        { id: "P4.2", k: "func", label: "Funktionstillæg", d: "2026-03-31", paid: 810.81, shown: "1.200,00 × 25/37", trap: 3, gold: ["OK", 0, ""], why: "Correct: the full-time supplement pro-rated to 25 of 37 hours." },
        { id: "P4.3", k: "hol", label: "Feriegodtgørelse", of: ["P4.1", "P4.2"], paid: 2335.6, shown: "12,5 % af 18.684,81", trap: 6, gold: ["OK", 0, ""] },
      ] },
    { id: "P5", who: "Lagermedarbejder, deltid 20 t/uge", agr: "NL", period: "marts 2026", end: "2026-03-31", rate: 0, frac: 20 / 37,
      contract: "Deltid 20 timer om ugen. Funktionstillæg som truckfører.",
      lines: [
        { id: "P5.1", k: "normal", label: "Normaltimer", seg: [["2026-03-31", 86]], paid: 14233.0, shown: "86 t × 165,50", trap: 6, gold: ["OK", 0, ""] },
        { id: "P5.2", k: "func", label: "Funktionstillæg", d: "2026-03-31", paid: 486.49, shown: "1.200,00 × 15/37", trap: 3, gold: ["Afvigelse", 162.16, "Nordlager-overenskomsten 2026–2029 § 10"], why: "Pro-rated on 15 hours instead of the 20 in the contract." },
        { id: "P5.3", k: "hol", label: "Feriegodtgørelse", of: ["P5.1", "P5.2"], paid: 1839.94, shown: "12,5 % af 14.719,49", trap: 2, gold: ["Afvigelse", 20.27, HOL.clause] },
      ] },
    { id: "P6", who: "Butiksassistent, fuldtid", agr: "BV", period: "23.02–08.03.2026 (14-dages løn)", end: "2026-03-08", rate: 0, frac: 1,
      contract: "Timeløn efter overenskomstens mindstesats. Vagtplan: 14 timer efter kl. 17, heraf 10 efter kl. 18.",
      lines: [
        { id: "P6.1", k: "normal", label: "Normaltimer", seg: [["2026-02-28", 37], ["2026-03-08", 37]], paid: 11248.0, shown: "37 t × 150,00 + 37 t × 154,00", trap: 0, gold: ["OK", 0, ""], why: "Correct: the employer already split the period at 1 March." },
        { id: "P6.2", k: "eve", label: "Aftentillæg", h17: 14, h18: 10, paid: 280.0, shown: "10 t × 28,00", trap: 1, gold: ["Afvigelse", 112.0, "Butik Vest-overenskomsten 2025–2028 § 9"], why: "Counted from 18:00; this agreement's supplement starts at 17:00, so 4 hours are missing." },
        { id: "P6.3", k: "hol", label: "Feriegodtgørelse", of: ["P6.1", "P6.2"], paid: 1441.0, shown: "12,5 % af 11.528,00", trap: 2, gold: ["Afvigelse", 14.0, HOL.clause] },
      ] },
    { id: "P7", who: "Lagermedarbejder, fuldtid", agr: "NL", period: "09.03–22.03.2026 (14-dages løn)", end: "2026-03-22", rate: 0, frac: 1,
      contract: "Timeløn efter overenskomstens mindstesats. 37 timer om ugen.",
      lines: [
        { id: "P7.1", k: "normal", label: "Normaltimer", seg: [["2026-03-22", 74]], paid: 12247.0, shown: "74 t × 165,50", trap: 6, gold: ["OK", 0, ""] },
        { id: "P7.2", k: "ot", label: "Overtid", wk: [["2026-03-11", 2], ["2026-03-18", 3]], paid: 1241.25, shown: "5 t × 248,25", trap: 1, gold: ["OK", 0, ""], why: "Correct: 2 overtime hours in week 11 and 3 in week 12, and the +100 % step only starts after 3 hours in one week." },
        { id: "P7.3", k: "hol", label: "Feriegodtgørelse", of: ["P7.1", "P7.2"], paid: 1686.03, shown: "12,5 % af 13.488,25", trap: 6, gold: ["OK", 0, ""] },
      ] },
  ];
  const LINES = SLIPS.flatMap((s) => s.lines.map((l) => ({ ...l, slip: s })));
  const TRAPS = ["Pay change mid-period", "Agreement-specific rules", "Holiday pay on a wrong base", "Part-time pro-rating", "Local agreement", "Looks wrong but is right", "Control"];
  // "Looks wrong but is right" lines are tagged by their own trap above and listed here too.
  const LOOKS_RIGHT = new Set(["P2.2", "P2.3", "P3.2", "P4.2", "P6.1", "P7.2"]);

  // ---------- Rule engine with switchable features ----------
  const FEATURES = [
    ["split", "Split hours at a rate change inside the pay period"],
    ["agree", "Use each agreement's own overtime and evening rules"],
    ["ed", "Cite the agreement edition in force on the line's date"],
    ["hol", "Holiday pay from the correct base, not the paid base"],
    ["pro", "Pro-rate supplements for part-time contracts"],
    ["local", "Read local agreements"],
    ["week", "Apply the overtime step per week, not per pay period"],
  ];
  const PRESETS = {
    "Checker v1": {},
    "Checker v2": { split: 1, agree: 1, ed: 1 },
    "Checker v3": { split: 1, agree: 1, ed: 1, hol: 1, pro: 1 },
    "Checker v4": { split: 1, agree: 1, ed: 1, hol: 1, pro: 1, local: 1 },
  };
  const NOTES = {
    "Checker v1": "One rate per period (the rate on the last day), the first agreement's overtime and evening rules for everyone, clause numbers from the old edition, holiday pay checked against the paid base, no pro-rating, no local agreements.",
    "Checker v2": "Splits hours at rate changes, uses each agreement's own rules, cites the edition in force.",
    "Checker v3": "Adds holiday pay from the correct base and pro-rating for part-time.",
    "Checker v4": "Adds local agreements. Still applies the overtime step per pay period; tick the last switch to see what fixing that changes.",
  };
  function check(f) {
    const exp = {}, out = {};
    for (const s of SLIPS) {
      const A = f.agree ? s.agr : "NL", rules = AGR[A], base = AGR[s.agr];
      const old = (d) => (f.ed ? d : "2026-01-01");
      const rate = (d) => Math.max(s.rate, base.min(d));
      for (const l of s.lines) {
        let e = l.paid, key = null, d = s.end, how = "";
        if (l.k === "normal") {
          const segs = f.split ? l.seg : [[s.end, l.seg.reduce((a, x) => a + x[1], 0)]];
          e = segs.reduce((a, [dd, h]) => a + h * rate(dd), 0); key = "rate"; d = l.seg[l.seg.length - 1][0];
          how = segs.map(([dd, h]) => `${h} t × ${dk(rate(dd))}`).join(" + ");
        } else if (l.k === "ot") {
          d = l.wk[l.wk.length - 1][0]; const r = rate(d);
          const groups = f.week ? l.wk.map((w) => w[1]) : [l.wk.reduce((a, w) => a + w[1], 0)];
          let h1 = 0, h2 = 0; for (const g of groups) { const a = Math.min(g, rules.ot.first); h1 += a; h2 += g - a; }
          e = h1 * r * (1 + rules.ot.r1) + h2 * r * (1 + rules.ot.r2); key = "ot";
          how = `${h1} t × ${dk(r * (1 + rules.ot.r1))}${h2 ? ` + ${h2} t × ${dk(r * (1 + rules.ot.r2))}` : ""} (${AGR[A].name.replace(" (opdigtet)", "")} rule, step ${f.week ? "per week" : "per pay period"})`;
        } else if (l.k === "eve") {
          if (f.local && s.local) { e = LOCAL[s.local].eveKr * l.h17; how = LOCAL[s.local].note; }
          else { const h = rules.eve.from === 17 ? l.h17 : l.h18; e = h * rules.eve.kr; how = `${h} t after ${rules.eve.from}:00 × ${dk(rules.eve.kr)}`; }
          key = "eve";
        } else if (l.k === "func") {
          e = base.func * (f.pro ? s.frac : 1); key = "func"; d = l.d; how = `1.200,00${f.pro ? ` × ${Math.round(s.frac * 37)}/37` : " (full-time amount)"}`;
        } else if (l.k === "hol") {
          const b = l.of.reduce((a, id) => a + (f.hol ? exp[id] : s.lines.find((x) => x.id === id).paid), 0);
          e = b * HOL.pct / 100; how = `12,5 % af ${kr(b)} (${f.hol ? "correct base" : "paid base"})`;
        }
        e = r2(e); exp[l.id] = e;
        if (l.k === "none") { out[l.id] = { status: "Ikke omfattet", dev: 0, clause: "", exp: e, how: "not covered by the agreement" }; continue; }
        const dev = r2(e - l.paid);
        const clause = Math.abs(dev) < 0.005 ? "" : l.k === "hol" ? HOL.clause : f.local && s.local && l.k === "eve" ? `${LOCAL[s.local].name.replace(" (opdigtet)", "")} ${LOCAL[s.local].clause}` : cite(A, old(d), key);
        out[l.id] = { status: Math.abs(dev) < 0.005 ? "OK" : "Afvigelse", dev, clause, exp: e, how };
      }
    }
    return out;
  }

  // ---------- Scorer ----------
  function judge(l, r) {
    const [gs, gd, gc] = l.gold;
    if (!r) return "missed";
    if (gs !== "Afvigelse") return r.status === "Afvigelse" ? "false" : "ok";
    if (r.status !== "Afvigelse") return "missed";
    if (Math.abs(+r.dev - gd) > 0.01) return "amount";
    if (String(r.clause || "").trim() !== gc) return "clause";
    return "ok";
  }
  function score(out) {
    const per = LINES.map((l) => ({ l, r: out[l.id], v: judge(l, out[l.id]) }));
    const n = (v) => per.filter((p) => p.v === v).length;
    const devs = per.filter((p) => p.l.gold[0] === "Afvigelse");
    return { per, ok: n("ok"), missed: n("missed"), fa: n("false"), amount: n("amount"), clause: n("clause"),
      found: devs.filter((p) => p.r && p.r.status === "Afvigelse").length, nDev: devs.length, nOk: per.length - devs.length,
      byTrap: TRAPS.map((_, t) => { const r = per.filter((p) => (t === 5 ? LOOKS_RIGHT.has(p.l.id) : p.l.trap === t)); return { n: r.length, ok: r.filter((p) => p.v === "ok").length }; }) };
  }

  // ---------- UI ----------
  let mode = "Checker v3", feats = { ...PRESETS[mode] }, pasted = null, cur = null;
  const VERD = { ok: ["good", "correct"], missed: ["bad", "missed deviation"], false: ["bad", "false alarm"], amount: ["warn", "wrong amount"], clause: ["warn", "wrong clause"] };
  const ST = { OK: "good", Afvigelse: "bad", "Ikke omfattet": "" };
  const stat = (label, v, note) => `<div class="card"><div class="label">${label}</div><div class="stat">${v}</div><div class="note small">${note}</div></div>`;
  function drawTabs() {
    $("ptj-tabs").innerHTML = Object.keys(PRESETS).concat(["My switches"], pasted ? ["Pasted results"] : []).map((n) => `<button data-n="${esc(n)}" class="${n === mode ? "on" : ""}">${esc(n)}</button>`).join("");
    $("ptj-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { mode = b.dataset.n; if (PRESETS[mode]) feats = { ...PRESETS[mode] }; run(); }));
    $("ptj-feats").innerHTML = FEATURES.map(([k, l]) => `<label class="small" style="display:flex;gap:6px;align-items:center;margin:2px 0"><input type="checkbox" data-k="${k}" ${feats[k] ? "checked" : ""} ${mode === "Pasted results" ? "disabled" : ""}> ${esc(l)}</label>`).join("");
    $("ptj-feats").querySelectorAll("input").forEach((i) => (i.onchange = () => { feats[i.dataset.k] = i.checked ? 1 : 0; mode = "My switches"; run(); }));
    $("ptj-note").textContent = NOTES[mode] || (mode === "Pasted results" ? "Your pasted line results, scored against the same hand-marked lines." : "Your own combination of rule engine features.");
  }
  function run() {
    drawTabs();
    const out = mode === "Pasted results" ? pasted : check(feats);
    const s = score(out); cur = { out, s };
    $("ptj-stats").innerHTML = stat("Lines fully right", `${s.ok}<small>/${LINES.length}</small>`, "Right status, and for a deviation the right amount and clause.") +
      stat("Deviations found", `${s.found}<small>/${s.nDev}</small>`, `${s.missed} missed. Found with a wrong amount: ${s.amount}; with a wrong clause: ${s.clause}.`) +
      stat("False alarms", `<span style="color:${s.fa ? "var(--bad)" : "inherit"}">${s.fa}</span><small>/${s.nOk}</small>`, "Lines that are right but were flagged as a deviation.");
    const all = Object.entries(PRESETS).map(([n, f]) => [n, score(check(f))]);
    if (!PRESETS[mode]) all.push([mode, s]);
    $("ptj-traps").innerHTML = `<table><tr><th>Planted case</th>${all.map(([n]) => `<th>${esc(n)}</th>`).join("")}</tr>` +
      TRAPS.map((t, i) => `<tr><td>${t}</td>${all.map(([, r]) => { const b = r.byTrap[i], p = b.ok / b.n; return `<td><div class="mono small">${b.ok}/${b.n}</div><div class="bar"><span style="width:${(100 * p).toFixed(0)}%;background:${p === 1 ? "var(--good)" : p >= 0.5 ? "var(--warn)" : "var(--bad)"}"></span></div></td>`; }).join("")}</tr>`).join("") +
      `<tr><td><b>All lines</b></td>${all.map(([, r]) => `<td class="mono small"><b>${r.ok} right</b><br>${r.missed} missed · ${r.fa} false alarms<br>${r.amount} wrong amount · ${r.clause} wrong clause</td>`).join("")}</tr></table>`;
    drawSlip();
    $("ptj-ta").value = "{\n" + LINES.map((l) => `"${l.id}": ${JSON.stringify(out[l.id] ? { status: out[l.id].status, dev: out[l.id].dev, clause: out[l.id].clause } : null)}`).join(",\n") + "\n}";
  }
  function drawSlip() {
    const S = SLIPS[+$("ptj-slip").value || 0];
    let h = `<div class="card" style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><b>Lønseddel ${S.id} · ${esc(S.who)}</b><span class="note small">${esc(S.period)}</span></div><div class="small">${esc(AGR[S.agr].name)}${S.local ? ` + ${esc(LOCAL[S.local].name)}` : ""}</div><div class="note small">Kontrakt: ${esc(S.contract)}</div></div>`;
    h += `<div class="tablewrap"><table><tr><th>Line</th><th>Paid</th><th>Marked by hand</th><th>This checker</th></tr>`;
    for (const l of S.lines) {
      const p = cur.s.per.find((x) => x.l.id === l.id), r = p.r || {};
      h += `<tr><td class="small"><b>${esc(l.label)}</b><div class="note mono">${esc(l.shown)}</div><div class="note">${TRAPS[l.trap]}${LOOKS_RIGHT.has(l.id) ? " · looks wrong but is right" : ""}</div></td><td class="mono small">${kr(l.paid)}</td>
        <td class="small"><span class="pill ${ST[l.gold[0]]}">${l.gold[0]}</span> ${esc(devText(l.gold[1]))}<div class="note">${esc(l.gold[2])}</div>${l.why ? `<div class="note" style="margin-top:4px">${esc(l.why)}</div>` : ""}</td>
        <td class="small"><span class="pill ${VERD[p.v][0]}">${VERD[p.v][1]}</span> <span class="pill ${ST[r.status] || ""}">${esc(r.status || "no result")}</span> ${esc(devText(+r.dev || 0))}<div class="note">${esc(r.clause || "")}</div>${r.how ? `<div class="note mono" style="margin-top:4px">expected ${r.exp != null ? kr(r.exp) : ""}: ${esc(r.how)}</div>` : ""}</td></tr>`;
    }
    $("ptj-lines").innerHTML = h + "</table></div>";
  }
  function drawRules() {
    const A = AGR.NL, B = AGR.BV;
    $("ptj-rules").innerHTML = `<div class="tablewrap"><table><tr><th>Placeholder rule</th><th>${esc(A.name)}</th><th>${esc(B.name)}</th></tr>
      <tr><td>Minimum hourly rate</td><td>160,00 kr. until 28.02.2026 (2023–2026 § 2, stk. 1); 165,50 kr. from 01.03.2026 (2026–2029 § 3, stk. 1)</td><td>150,00 kr. until 28.02.2026; 154,00 kr. from 01.03.2026 (§ 4)</td></tr>
      <tr><td>Overtime</td><td>+50 % for the first 3 hours in a week, +100 % after (2023–2026 § 6; 2026–2029 § 8)</td><td>+50 % for every hour (§ 6)</td></tr>
      <tr><td>Evening supplement</td><td>30,00 kr. per hour after 18:00 (§ 7)</td><td>28,00 kr. per hour after 17:00 (§ 9)</td></tr>
      <tr><td>Function supplement</td><td>1.200,00 kr. per month full-time, pro rata for part-time (2023–2026 § 9; 2026–2029 § 10)</td><td>none</td></tr>
      <tr><td>Holiday pay</td><td colspan="2">${esc(HOL.clause)} of normal pay, overtime and supplements (one placeholder rule for both)</td></tr>
      <tr><td>Local agreement</td><td colspan="2">${esc(LOCAL.FJ.name)} ${esc(LOCAL.FJ.clause)}: ${esc(LOCAL.FJ.note)}.</td></tr></table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("ptj-tabs")) return;
    $("ptj-slip").innerHTML = SLIPS.map((s, i) => `<option value="${i}">${s.id} · ${esc(s.who)} · ${esc(AGR[s.agr].name)}${s.local ? " + lokalaftale" : ""} · ${esc(s.period)}</option>`).join("");
    $("ptj-slip").onchange = drawSlip;
    $("ptj-go").onclick = () => {
      try { const o = JSON.parse($("ptj-ta").value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by line id"); pasted = o; mode = "Pasted results"; $("ptj-msg").textContent = ""; run(); }
      catch (e) { $("ptj-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    };
    drawRules(); run();
  });
})();
