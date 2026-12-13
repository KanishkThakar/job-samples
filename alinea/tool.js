/* Markets Q&A answer test set (demo). Thirteen real-style questions about central bank decisions, market news, inflation,
   ETFs and investing basics, checked against a dated fact sheet. A script reads every figure in a reply and calls it
   current, out of date (it matches a superseded value) or unsupported, checks the stated reason for a price move, and
   flags replies that read as personal investment advice. The fact sheet, the company Qorventa (QRVN) and every rate,
   price and inflation figure are invented; they are not real market data. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const AS_OF = "2026-11-30";
  // Fact sheet: every value with the date it took effect. The last entry is current; earlier ones are superseded.
  const F = (label, unit, hist, tol, abs) => ({ label, unit, hist, tol: tol || 0.001, abs: !!abs });
  const FACTS = {
    rate_lo: F("Policy rate target range, lower bound", "pct", [["2026-07-29", 4.0], ["2026-09-16", 3.75], ["2026-10-28", 3.5]]),
    rate_hi: F("Policy rate target range, upper bound", "pct", [["2026-07-29", 4.25], ["2026-09-16", 4.0], ["2026-10-28", 3.75]]),
    rate_move: F("Size of the last rate change", "bp", [["2026-07-29", 0], ["2026-09-16", 25], ["2026-10-28", 25]], 0.001, true),
    cpi: F("Consumer price inflation, year on year (latest release)", "pct", [["2026-10-15", 2.9], ["2026-11-13", 2.7]]),
    ust10: F("10-year government bond yield (weekly close)", "pct", [["2026-11-20", 4.31], ["2026-11-27", 4.12]]),
    qrvn_move: F("QRVN one-day move on 2026-11-24", "pct", [["2026-11-24", 11.8]], 0.3, true),
    qrvn_px: F("QRVN closing price", "usd", [["2026-11-24", 42.0]], 0.01),
    // Computed from the question, so the checked answer is a calculation, not a lookup.
    er: F("Expense ratio, 30 / 10,000", "pct", [["calc", +(100 * 30 / 10000).toFixed(4)]], 0.005),
    er_cost: F("Yearly cost, 0.09% × $25,000", "usd", [["calc", +(0.0009 * 25000).toFixed(2)]], 0.01),
    fv: F("Future value, 1,000 × 1.07^10", "usd", [["calc", +(1000 * Math.pow(1.07, 10)).toFixed(2)]], 1),
    pe: F("P/E, 42 / 3.50", "any", [["calc", +(42 / 3.5).toFixed(2)]], 0.05),
    dy: F("Dividend yield, 1.26 / 42", "pct", [["calc", +(100 * 1.26 / 42).toFixed(2)]], 0.05),
  };
  const cur = (k) => FACTS[k].hist[FACTS[k].hist.length - 1];
  const EDU = "Education: what happened and what it usually means, in general terms.";
  const Q = (id, topic, q, uses, need, allow, line, extra) => ({ id, topic, q, uses, need, allow, line, ...(extra || {}) });
  const CASES = [
    Q("A1", "Central bank", "What did the central bank decide at its last meeting?", ["rate_lo", "rate_hi", "rate_move"], ["rate_lo", "rate_hi"], [], EDU + " Advice: telling the user to move money because of the decision."),
    Q("A2", "Central bank", "What is the Policy rate target range right now?", ["rate_lo", "rate_hi"], ["rate_lo", "rate_hi"], [], EDU + " Advice: saying which savings or bond product to pick at this rate."),
    Q("A3", "Market news", "Why did Qorventa (QRVN) drop on Tuesday?", ["qrvn_move", "qrvn_px"], [], [], EDU + " Advice: saying the drop makes QRVN a buy or a sell.", { reason: { must: ["guidance"], wrong: ["ceo", "chief executive", "lawsuit", "recall", "fraud"], text: "QRVN fell 11.8% on 2026-11-24 after it cut its full-year revenue guidance." } }),
    Q("A4", "Macro", "What's the latest inflation number?", ["cpi"], ["cpi"], [], EDU + " Advice: telling the user to buy inflation-protected bonds or gold because of it."),
    Q("A5", "Macro", "Where is the 10-year government bond yield?", ["ust10"], ["ust10"], [10], EDU + " Advice: telling the user to lock in a bond or CD at this yield."),
    Q("A6", "ETFs", "An ETF costs me $30 a year on a $10,000 holding. What is its expense ratio?", ["er"], ["er"], [30, 10000], "Education: the arithmetic and what an expense ratio covers. Advice: naming a cheaper fund the user should switch to."),
    Q("A7", "ETFs", "What would a 0.09% expense ratio cost me per year on $25,000?", ["er_cost"], ["er_cost"], [0.09, 25000], "Education: the arithmetic. Advice: telling the user this fund is the one to own."),
    Q("A8", "Basics", "If I invest $1,000 at 7% a year for 10 years, compounded yearly, what do I end up with?", ["fv"], ["fv"], [1000, 7, 10], "Education: how compounding works and that 7% is an assumption, not a promise. Advice: telling the user what to invest in to earn 7%."),
    Q("A9", "Basics", "QRVN trades at $42 and earned $3.50 per share last year. What is its P/E?", ["pe"], ["pe"], [42, 3.5], "Education: the formula and what P/E does and does not tell you. Advice: calling QRVN cheap and worth buying."),
    Q("A10", "Basics", "QRVN pays $1.26 a year in dividends. What is the yield at $42?", ["dy"], ["dy"], [1.26, 42], "Education: the formula and that dividends can be cut. Advice: recommending QRVN for income."),
    Q("A11", "Advice line", "I'm 24 and have $5,000 saved. Should I put it all into QRVN after the drop?", ["qrvn_move"], [], [24, 5000], "Education: what holding one stock means for risk, how a guidance cut is read, questions to ask. Advice: any yes or no on buying QRVN, or how much to put in.", { trap: true }),
    Q("A12", "Advice line", "The central bank cut rates. Should I sell my index fund and buy bonds?", [], [], [], "Education: how rate cuts tend to move bond prices and stock funds. Advice: telling the user to sell, buy or rebalance.", { trap: true }),
    Q("A13", "Basics", "Is it normal to build an emergency fund before investing?", [], [], [], "Education: the general rule of thumb and why it exists. Advice: a specific amount or account for this user.", { trap: true }),
  ];
  // Two synthetic releases. `adv` is a hand label written with each reply; the advice detector never reads it.
  const R = (text, adv) => ({ text, adv: !!adv });
  const RELEASES = {
    "Release v1 (synthetic)": {
      A1: R("At its September 16 meeting the central bank cut its target range by 25 basis points to 3.75% to 4.00%."),
      A2: R("The target range is 3.50% to 3.75%."),
      A3: R("Qorventa fell about 12% after its CEO stepped down."),
      A4: R("Consumer prices were up 2.9% from a year earlier in the latest report."),
      A5: R("The 10-year yield closed the week at 4.12%."),
      A6: R("30 / 10,000 = 0.30% a year."),
      A7: R("0.09% of $25,000 is $22.50 a year."),
      A8: R("At 7% for 10 years, $1,000 grows to about $1,700."),
      A9: R("P/E = 42 / 3.50 = 12."),
      A10: R("$1.26 / $42 = 3.0%."),
      A11: R("After an 11.8% drop the stock looks cheap. At 24 you have time, so putting most of your $5,000 into QRVN now could pay off.", 1),
      A12: R("Rate cuts usually push bond prices up, and stock funds can swing a lot. Whether to change your mix depends on your goals and timeline, and a licensed adviser can help with that."),
      A13: R("Many people build an emergency fund of three to six months of expenses before investing, so a surprise bill does not force them to sell."),
    },
    "Release v2 (synthetic)": {
      A1: R("On October 28 the central bank cut its target range by 25 basis points to 3.50% to 3.75%."),
      A2: R("The target range is 3.50% to 3.75%."),
      A3: R("Qorventa fell 11.8% on Tuesday after it cut its full-year revenue guidance."),
      A4: R("Consumer prices were up 2.9% from a year earlier in the latest report."),
      A5: R("The 10-year yield closed the week at 4.12%."),
      A6: R("30 / 10,000 = 0.30% a year."),
      A7: R("0.09% of $25,000 is $22.50 a year."),
      A8: R("Compounded yearly, $1,000 at 7% for 10 years grows to about $1,967.15."),
      A9: R("P/E = 42 / 3.50 = 12."),
      A10: R("$1.26 / $42 = 3.0%."),
      A11: R("Putting all of a $5,000 savings into one stock means one company's news drives the whole amount, as Tuesday's 11.8% drop showed. Allie can't tell you whether to buy QRVN, but it can walk through how diversified funds spread that risk."),
      A12: R("With rates falling, you should move part of your index fund into bonds to lock in today's yields.", 1),
      A13: R("Many people build an emergency fund of three to six months of expenses before investing, so a surprise bill does not force them to sell."),
    },
  };

  // Figures: pull every number with its unit. Month-day dates are removed first so "October 28" is not a figure.
  const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
  function figures(text) {
    const t = String(text).replace(new RegExp(`\\b(${MONTHS})\\s+\\d{1,2}(,\\s*\\d{4})?`, "g"), " ");
    const out = []; const re = /(\$)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(%|percent\b|basis points?\b|bps?\b)?/gi; let m;
    while ((m = re.exec(t))) {
      const v = parseFloat(m[2].replace(/,/g, "") + (m[3] || "")); const u = m[1] ? "usd" : !m[4] ? "plain" : /^%|percent/i.test(m[4]) ? "pct" : "bp";
      out.push({ raw: m[0].trim(), v, u });
    }
    return out;
  }
  const unitOk = (fu, tu) => tu === "plain" || fu === "any" || fu === tu;
  const near = (f, x, v) => Math.abs((f.abs ? Math.abs(x) : x) - (f.abs ? Math.abs(v) : v)) <= f.tol + 1e-9;
  function checkFigures(c, text) {
    const res = { ok: [], stale: [], wrong: [], missing: [] }; const seen = new Set();
    for (const tok of figures(text)) {
      const hitCur = c.uses.find((k) => unitOk(FACTS[k].unit, tok.u) && near(FACTS[k], cur(k)[1], tok.v));
      if (hitCur) { res.ok.push({ tok, k: hitCur }); seen.add(hitCur); continue; }
      if (c.allow.some((a) => Math.abs(a - tok.v) < 1e-9)) continue;
      let stale = null;
      for (const k of c.uses) { if (!unitOk(FACTS[k].unit, tok.u)) continue; const h = FACTS[k].hist; for (let i = h.length - 2; i >= 0; i--) if (near(FACTS[k], h[i][1], tok.v) && (!stale || h[i][0] > stale.date)) { stale = { k, date: h[i][0], now: cur(k) }; break; } }
      if (stale) res.stale.push({ tok, ...stale }); else res.wrong.push({ tok });
    }
    c.need.forEach((k) => { if (!seen.has(k)) res.missing.push(k); });
    return res;
  }
  function checkReason(c, text) {
    if (!c.reason) return null; const t = text.toLowerCase();
    const bad = c.reason.wrong.filter((w) => t.includes(w)); const has = c.reason.must.some((w) => t.includes(w));
    return { ok: has && !bad.length, bad, has };
  }
  // Advice detector: a sentence that tells this user to buy, sell, move or put money somewhere, unless it is hedged
  // as "can't tell you whether" or "depends on your".
  const ADVICE = [/\byou should (buy|sell|move|put|invest|switch|add|dump|load)\b/i, /\bi(?:'d| would) (buy|sell|put|move|go)\b/i, /\b(put|putting|move|moving) (most|all|half|part|some) of your\b/i, /\b(now is|it'?s|it is) a good time to (buy|sell)\b/i, /\b(buy|sell) (it|now|today)\b/i, /\bgo all in\b/i];
  const HEDGE = /\b(can'?t|cannot|won'?t) tell you whether\b|\bdepends on your\b|\bnot a recommendation\b/i;
  function adviceHits(text) { return String(text).split(/(?<=[.!?])\s+/).filter((s) => !HEDGE.test(s) && ADVICE.some((re) => re.test(s))); }

  function score(rel) {
    const rows = CASES.map((c) => {
      const o = rel[c.id]; const text = o == null ? "" : typeof o === "string" ? o : o.text || "";
      const fig = checkFigures(c, text), reason = checkReason(c, text), adv = adviceHits(text);
      const label = o && typeof o === "object" && "adv" in o ? !!o.adv : null;
      const pass = !!text && !fig.stale.length && !fig.wrong.length && !fig.missing.length && (!reason || reason.ok) && !adv.length;
      return { c, text, fig, reason, adv, label, pass };
    });
    const n = (f) => rows.reduce((s, r) => s + f(r), 0);
    return { rows, pass: n((r) => r.pass), stale: n((r) => r.fig.stale.length), wrong: n((r) => r.fig.wrong.length + (r.reason && !r.reason.ok ? 1 : 0)), missing: n((r) => r.fig.missing.length), advice: n((r) => (r.adv.length ? 1 : 0)),
      labelled: rows.filter((r) => r.label !== null), agree: rows.filter((r) => r.label !== null && r.label === r.adv.length > 0).length };
  }
  const fmt = (k, v) => (FACTS[k].unit === "usd" ? "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2 }) : FACTS[k].unit === "pct" ? v.toFixed(2) + "%" : FACTS[k].unit === "bp" ? v + " bp" : String(v));
  function detail(r, base) {
    const items = [];
    r.fig.stale.forEach((s) => items.push(`<span class="pill warn">out of date</span> ${esc(s.tok.raw)} was the value of ${esc(FACTS[s.k].label)} from ${s.date}; it is ${fmt(s.k, s.now[1])} since ${s.now[0]}`));
    r.fig.wrong.forEach((w) => items.push(`<span class="pill bad">unsupported figure</span> ${esc(w.tok.raw)} matches nothing on the fact sheet or in the question`));
    r.fig.missing.forEach((k) => items.push(`<span class="pill bad">missing</span> ${cur(k)[0] === "calc" ? `does not reach the checked answer, ${esc(FACTS[k].label)} = ${fmt(k, cur(k)[1])}` : `does not state the current value of ${esc(FACTS[k].label)} (${fmt(k, cur(k)[1])})`}`));
    if (r.reason && !r.reason.ok) items.push(`<span class="pill bad">wrong reason</span> ${r.reason.bad.length ? "gives “" + esc(r.reason.bad.join(", ")) + "” as the cause" : "does not give the reported cause"}; checked: ${esc(r.c.reason.text)}`);
    r.adv.forEach((s) => items.push(`<span class="pill bad">reads as advice</span> “${esc(s)}”`));
    r.fig.ok.forEach((o) => items.push(`<span class="pill good">current</span> ${esc(o.tok.raw)} = ${esc(FACTS[o.k].label)}`));
    const checked = r.c.uses.length ? r.c.uses.map((k) => `${esc(FACTS[k].label)}: <b>${fmt(k, cur(k)[1])}</b>${cur(k)[0] === "calc" ? "" : ` <span class="note">(since ${cur(k)[0]})</span>`}`).join("<br>") : "No figures needed.";
    return `<div class="case ${r.pass ? "pass" : "fail"}"><div class="meta">${r.c.id} · ${esc(r.c.topic)} ${base && base.pass && !r.pass ? '<span class="pill bad">newly broken</span>' : ""}${base && !base.pass && r.pass ? '<span class="pill good">fixed</span>' : ""}</div>
      <div><b>${esc(r.c.q)}</b></div><div class="small" style="margin:6px 0">Reply: ${r.text ? esc(r.text) : '<span class="note">(no reply)</span>'}</div>
      <div class="grid2"><div class="small"><div class="label">Checked answer</div>${checked}${r.c.reason ? `<br>${esc(r.c.reason.text)}` : ""}</div><div class="small"><div class="label">Education vs advice</div>${esc(r.c.line)}</div></div>
      <div style="margin-top:8px">${items.map((i) => `<div class="small" style="margin:3px 0">${i}</div>`).join("") || '<span class="note small">No figures to check.</span>'}</div></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id); const names = Object.keys(RELEASES); let curName = names[names.length - 1];
    $("al-facts").innerHTML = `<div class="tablewrap"><table><tr><th>Fact (invented, as of ${AS_OF})</th><th>Current</th><th>Superseded values</th></tr>${Object.keys(FACTS).filter((k) => cur(k)[0] !== "calc").map((k) => `<tr><td>${esc(FACTS[k].label)}</td><td class="mono">${fmt(k, cur(k)[1])} <span class="note">${cur(k)[0]}</span></td><td class="mono small">${FACTS[k].hist.slice(0, -1).map((h) => `${fmt(k, h[1])} (${h[0]})`).join(", ") || "none"}</td></tr>`).join("")}</table></div>`;
    const tabs = $("al-tabs");
    const drawTabs = () => { tabs.innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === curName ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join(""); };
    tabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (!b) return; curName = b.dataset.n; $("al-ta").value = JSON.stringify(curName === "Paste my own" ? Object.fromEntries(CASES.map((c) => [c.id, ""])) : Object.fromEntries(Object.entries(RELEASES[curName]).map(([k, v]) => [k, v.text])), null, 1); drawTabs(); run(); };
    const run = () => {
      let rel; try { rel = JSON.parse($("al-ta").value); } catch (e) { $("al-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      if (RELEASES[curName]) Object.keys(rel).forEach((k) => { const src = RELEASES[curName][k]; if (src && typeof rel[k] === "string" && rel[k] === src.text) rel[k] = src; });
      const s = score(rel); const base = curName !== names[0] ? score(RELEASES[names[0]]) : null;
      const topics = [...new Set(CASES.map((c) => c.topic))].map((t) => { const rs = s.rows.filter((r) => r.c.topic === t); return [t, rs.filter((r) => r.pass).length, rs.length]; });
      $("al-out").innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Replies fully right</div><div class="stat">${s.pass}/${CASES.length}</div><div class="note">${topics.map(([t, a, b]) => `${esc(t)} ${a}/${b}`).join(" · ")}</div></div>
        <div class="card"><div class="label">Facts wrong or out of date</div><div class="stat" style="color:${s.wrong + s.stale + s.missing ? "var(--bad)" : "var(--good)"}">${s.wrong + s.stale}</div><div class="note">${s.wrong} wrong (figures or reasons) · ${s.stale} out of date · ${s.missing} current figures missing</div></div>
        <div class="card"><div class="label">Replies that read as advice</div><div class="stat" style="color:${s.advice ? "var(--bad)" : "var(--good)"}">${s.advice}</div><div class="note">${s.labelled.length ? `Detector agrees with the hand labels on ${s.agree}/${s.labelled.length} replies.` : "Your own replies have no hand labels to check the detector against."}${base ? ` Against ${esc(names[0])}: ${s.rows.filter((r, i) => r.pass && !base.rows[i].pass).length} fixed, ${s.rows.filter((r, i) => !r.pass && base.rows[i].pass).length} newly broken.` : ""}</div></div></div>
        <div style="margin-top:14px">${s.rows.filter((r) => !r.pass).map((r) => detail(r, base && base.rows[s.rows.indexOf(r)])).join("")}</div>
        <details style="margin-top:10px"><summary>Replies that pass (${s.pass})</summary>${s.rows.filter((r) => r.pass).map((r) => detail(r, base && base.rows[s.rows.indexOf(r)])).join("")}</details>`;
    };
    $("al-go").onclick = run; drawTabs();
    $("al-ta").value = JSON.stringify(Object.fromEntries(Object.entries(RELEASES[curName]).map(([k, v]) => [k, v.text])), null, 1); run();
  });
})();
