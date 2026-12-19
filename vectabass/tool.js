/* Glossary matching test set (demo). Five synthetic documents from an invented bank-and-insurer group, 24 fields
   pulled from them, a 18-term business glossary with physical columns, and traps planted on purpose. Each field is
   marked by hand with the right glossary term or "no match". Two invented stand-in matchers (not any real product)
   run on the documents; a scorer grades them, or matches you paste, on correct matches, wrong matches above the
   matcher's own threshold, missed no-match cases and calibration (reliability diagram, ECE, Brier score).
   Every firm, document, figure and definition is invented or simplified. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const P = "vcb-";
  const $ = (id) => document.getElementById(P + id);

  // ---------- Business glossary (synthetic, simplified definitions) ----------
  const g = (id, name, def, unit, regime, cols, syn, status) => ({ id, name, def, unit, regime, cols, syn: syn || [], status: status || "active" });
  const GLOSSARY = [
    g("G01", "Customer ID", "Unique identifier assigned to a customer at onboarding.", "id", null, ["core.customer.id", "cards.customer.cust_no"], ["customer number", "customer identifier"]),
    g("G02", "Account Open Date", "Date an account was opened.", "date", null, ["core.account.acct_opened", "cards.account.open_dt"], ["account opening date"]),
    g("G03", "Exposure at Default", "Model estimate of the amount an obligor owes at the moment it defaults.", "GBP", "CRR", ["risk.exposure.ead_gbp"], ["EAD"]),
    g("G04", "Exposure Value", "Exposure amount used in the CRR capital calculation, after credit conversion factors.", "GBP", "CRR", ["risk.exposure.exposure_value_gbp"]),
    g("G05", "Probability of Default", "Twelve-month probability that an obligor defaults.", "pct", null, ["risk.rating.pd_pct"], ["PD"]),
    g("G06", "Loss Given Default", "Share of the exposure lost if the obligor defaults.", "pct", null, ["risk.rating.lgd_pct"], ["LGD"]),
    g("G07", "Risk Tier", "Internal credit risk tier from 1 (lowest risk) to 5.", "code", null, ["core.customer.risk_tier_code"]),
    g("G08", "Customer Segment", "Retail, SME or corporate.", "code", null, ["core.customer.segment_cd", "cards.customer.seg"]),
    g("G09", "Own Funds (CRR)", "Capital resources of the bank as defined for the banking prudential regime (CRR).", "GBP", "CRR", ["fin.capital.own_funds_crr_gbp"]),
    g("G10", "Own Funds (Solvency II)", "Eligible capital resources of the insurer under Solvency II.", "GBP", "Solvency II", ["fin.capital.own_funds_sii_gbp"]),
    g("G11", "Gross Written Premium", "Premium written in the period before reinsurance, in GBP.", "GBP", null, ["ins.premium.gwp_gbp"], ["GWP"]),
    g("G12", "Gross Written Premium (EUR)", "Premium written by the EU branch in the period before reinsurance, in EUR.", "EUR", null, ["ins.premium.gwp_eur"]),
    g("G13", "Claims Incurred", "Claims paid plus the change in claims reserves for the period.", "GBP", null, ["ins.claims.incurred_gbp"]),
    g("G14", "Claims Paid", "Claims settled in cash during the period.", "GBP", null, ["ins.claims.paid_gbp"]),
    g("G15", "Policy Number", "Identifier of an insurance policy.", "id", null, ["ins.policy.policy_no"]),
    g("G16", "Policy Inception Date", "Date cover first started under the policy.", "date", null, ["ins.policy.inception_dt"]),
    g("G17", "Policy Renewal Date", "Date the current policy term renews.", "date", null, ["ins.policy.renewal_dt"]),
    g("G18", "Claims Amount", "Retired in 2025: split into Claims Paid and Claims Incurred.", "GBP", null, ["ins.claims.amount_gbp"], [], "retired"),
  ];
  const TERM = Object.fromEntries(GLOSSARY.map((t) => [t.id, t]));

  // ---------- Documents (synthetic "Quorrel Mutual Group") and the fields pulled from them ----------
  const DOCS = [
    { id: "A", file: "credit_risk_pack_Q3_2026.pdf", system: "risk", text: "Quorrel Bank, credit risk pack, Q3 2026 (synthetic).\nTable 4. Exposure summary by obligor, 30 Sep 2026.\n\n[Customer Ref] | [Exposure at default (£m)] | [Exposure value (£m)] | [PD (%)] | [LGD (%)] | [Risk tier] | [Obligor watchlist flag]\n9100234 | 12.4 | 10.9 | 1.8 | 42 | 3 | N\n9100871 | 4.1 | 3.6 | 6.5 | 55 | 4 | Y\n\nNotes. Exposure at default is the rating model's estimate of the amount owed when an obligor defaults. Exposure value is the figure used in the CRR capital calculation, after credit conversion factors. PD is the 12-month probability of default." },
    { id: "B", file: "cards_onboarding_extract.xlsx", system: "cards", text: "Sheet 'export' from the cards platform (synthetic).\n\n[cust_no] | [open_dt] | [seg] | [mkt_pref]\n9204411 | 2026-08-14 | RTL | email\n9204590 | 2026-08-15 | SME | none" },
    { id: "C", file: "solvency_report_2026.pdf", system: "ins", text: "Quorrel Insurance, annual solvency report 2026 (synthetic).\n\nSection E. [Own funds]: eligible own funds to cover the Solvency II capital requirement were £418m.\nSection A. [Gross written premium (€'000)], EU branch, before reinsurance: 61,250. [Gross written premium (£'000)], UK business, before reinsurance: 288,900; [Net written premium (£'000)], UK business, after reinsurance: 241,300.\n[Claims incurred], being claims paid plus the change in claims reserves: £151m.\nTop policies by premium are listed by [Policy no.] from the policy administration system. [Broker commission rate (%)], average paid to brokers: 11.5." },
    { id: "D", file: "solvency_report_2026_appendix_C.pdf", system: "ins", text: "Appendix C. Historical tables (copied from the 2024 template, synthetic).\n\n[Claims Amount]¹ | [Prem_Gross]² | [Inception]³\n\n¹ Paid basis, as in the 2024 template.\n² In £, gross of reinsurance.\n³ Date cover first started." },
    { id: "E", file: "bank_capital_disclosure_2026.pdf", system: "core", text: "Quorrel Bank, capital disclosure 2026 (synthetic).\n\n[Own funds] of the bank under CRR were £2.1bn; the insurer's Solvency II own funds are reported separately in the insurance report.\nDeposit accounts by [Account opening date] are shown in table 7.\n[Expected loss (£m)], the product of PD, LGD and exposure at default: 38.2." },
  ];
  const f = (id, doc, label, ctx, gold, trap, why) => ({ id, doc, label, ctx, gold, trap, why });
  const FIELDS = [
    f("F01", "A", "Customer Ref", "Obligor identifier as held in the core banking customer table.", "G01", "renamed column", "A customer reference here is the customer ID under another name."),
    f("F02", "A", "Exposure at default (£m)", "Rating model estimate of the amount owed when an obligor defaults.", "G03", "near-duplicate terms", "Not exposure value: no conversion factors, model estimate at default."),
    f("F03", "A", "Exposure value (£m)", "Figure used in the CRR capital calculation, after credit conversion factors.", "G04", "near-duplicate terms", "Not exposure at default: this is the post-conversion-factor capital figure."),
    f("F04", "A", "PD (%)", "12-month probability of default.", "G05", "abbreviation", "PD is the glossary's probability of default."),
    f("F05", "A", "LGD (%)", "Share of the exposure expected to be lost on default.", "G06", "abbreviation", "LGD is loss given default."),
    f("F06", "A", "Risk tier", "Internal tier 1 to 5.", "G07", "straight match", "Same name, same meaning."),
    f("F07", "A", "Obligor watchlist flag", "Y if the obligor is on the credit watchlist.", null, "no glossary entry", "The glossary has no watchlist term. The right output is no match and a request for a new term."),
    f("F08", "B", "open_dt", "Card account opening date.", "G02", "renamed column", "Called acct_opened in core banking and open_dt on the cards platform, one glossary term."),
    f("F09", "B", "cust_no", "Customer number from onboarding.", "G01", "renamed column", "Customer number is a listed synonym of Customer ID."),
    f("F10", "B", "seg", "Retail, SME or corporate.", "G08", "abbreviation", "Segment codes RTL, SME, CORP."),
    f("F11", "B", "mkt_pref", "Marketing preference captured at onboarding.", null, "no glossary entry", "Marketing preference has no glossary term."),
    f("F12", "C", "Own funds", "Eligible own funds to cover the Solvency II capital requirement.", "G10", "defined differently by regulation", "Insurance report, Solvency II basis: not the CRR term with the same name."),
    f("F13", "C", "Gross written premium (€'000)", "EU branch, before reinsurance.", "G12", "same name, different currency", "Euro figure for the EU branch. The GBP term has the same name and the wrong currency."),
    f("F14", "C", "Gross written premium (£'000)", "UK business, before reinsurance.", "G11", "same name, different currency", "The sterling twin of F13."),
    f("F15", "C", "Claims incurred", "Claims paid plus the change in claims reserves.", "G13", "near-duplicate terms", "Incurred, not paid: includes the reserve movement."),
    f("F16", "C", "Policy no.", "Policy reference from the policy administration system.", "G15", "abbreviation", "Policy no. is the policy number."),
    f("F17", "C", "Broker commission rate (%)", "Average commission paid to brokers.", null, "no glossary entry", "No commission term in the glossary."),
    f("F18", "D", "Claims Amount", "Paid basis, as in the 2024 template.", "G14", "stale appendix table", "The 2024 header matches a retired term by name. The footnote says paid basis, so the current term is Claims Paid."),
    f("F19", "D", "Prem_Gross", "In £, gross of reinsurance.", "G11", "stale appendix table", "Old header for gross written premium in sterling."),
    f("F20", "D", "Inception", "Date cover first started.", "G16", "stale appendix table", "Inception date, not renewal date."),
    f("F21", "E", "Own funds", "Own funds of the bank under CRR; the insurer's Solvency II own funds are reported separately in the insurance report.", "G09", "defined differently by regulation", "Bank disclosure on the CRR basis. The sentence mentions Solvency II only to point elsewhere."),
    f("F22", "E", "Account opening date", "Date the deposit account was opened.", "G02", "renamed column", "Listed synonym of Account Open Date."),
    f("F23", "C", "Net written premium (£'000)", "UK business, after reinsurance.", null, "no glossary entry", "One word away from Gross Written Premium, but after reinsurance. The glossary has no net premium term, so no match."),
    f("F24", "E", "Expected loss (£m)", "The product of PD, LGD and exposure at default.", null, "no glossary entry", "Built from three glossary terms but is none of them. No match."),
  ];
  const DOC = Object.fromEntries(DOCS.map((d) => [d.id, d]));

  // ---------- Text helpers ----------
  const bigrams = (s) => { const t = " " + s + " ", out = []; for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2)); return out; };
  function dice(a, b) {
    const A = bigrams(a), B = bigrams(b), m = new Map(); A.forEach((x) => m.set(x, (m.get(x) || 0) + 1)); let hit = 0;
    B.forEach((x) => { const k = m.get(x); if (k) { hit++; m.set(x, k - 1); } }); return (2 * hit) / (A.length + B.length);
  }
  const STOP = new Set("a an the of in on at to for by as is are be and or from with if its it this that when under into than per each".split(" "));
  const words = (s) => s.toLowerCase().replace(/\([^)]*\)/g, " ").split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w));
  const tokDice = (A, B) => { const a = new Set(A), b = new Set(B); let n = 0; a.forEach((x) => b.has(x) && n++); return a.size + b.size ? (2 * n) / (a.size + b.size) : 0; };
  const plain = (s) => words(s).join(" ");

  // ---------- Two invented stand-in matchers ----------
  // Each returns, per field, its top candidate term and a confidence in [0,1]. A version proposes the match only when
  // confidence >= its own threshold; otherwise it reports no match.
  const ABBR = { cust: "customer", no: "number", num: "number", dt: "date", acct: "account", seg: "segment", mkt: "marketing", pref: "preference", pd: "probability of default", lgd: "loss given default", ead: "exposure at default", prem: "premium", gwp: "gross written premium", ref: "reference", open: "opening" };
  const expand = (s) => words(s).map((w) => ABBR[w] || w).join(" ").split(" ");
  const docUnit = (s) => (/£/.test(s) ? "GBP" : /€|\bEUR\b/.test(s) ? "EUR" : /%/.test(s) ? "pct" : null);
  const MATCHERS = {
    "Matcher v1": {
      threshold: 0.5,
      note: "Name similarity only: character-bigram Dice between the field label and each glossary term name, with units in brackets removed. Confidence is the raw similarity. Retired terms are still candidates.",
      run(fl) {
        let best = null;
        for (const t of GLOSSARY) { const s = dice(plain(fl.label), plain(t.name)); if (!best || s > best.conf) best = { term: t.id, conf: s }; }
        return { term: best.term, conf: +best.conf.toFixed(3) };
      },
    },
    "Matcher v2": {
      threshold: 0.6,
      note: "Expands abbreviations, compares the label with term names and synonyms (best of bigram and word overlap), compares the field's context with the definition, penalises a currency or percent clash and a regulation clash, and skips retired terms. A logistic curve turns the score into a confidence.",
      run(fl) {
        const lab = expand(fl.label), ctx = expand(fl.ctx), unit = docUnit(fl.label + " " + fl.ctx);
        const regime = /solvency ii/i.test(fl.ctx) ? "Solvency II" : /\bcrr\b/i.test(fl.ctx) ? "CRR" : null; // checks Solvency II before CRR, whatever the sentence says
        let best = null;
        for (const t of GLOSSARY) {
          if (t.status === "retired") continue;
          const names = [t.name].concat(t.syn).map((n) => expand(n));
          const nameScore = Math.max(...names.map((n) => Math.max(dice(lab.join(" "), n.join(" ")), tokDice(lab, n))));
          const ctxScore = tokDice(ctx, expand(t.def));
          let raw = 0.65 * nameScore + 0.35 * ctxScore;
          if (unit && ["GBP", "EUR", "pct"].includes(t.unit)) raw += unit === t.unit ? 0.05 : -0.3;
          if (regime && t.regime) raw += regime === t.regime ? 0.1 : -0.3;
          const conf = 1 / (1 + Math.exp(-9 * (raw - 0.45)));
          if (!best || conf > best.conf) best = { term: t.id, conf };
        }
        return { term: best.term, conf: +best.conf.toFixed(3) };
      },
    },
  };
  const RELEASES = {};
  for (const [name, m] of Object.entries(MATCHERS)) RELEASES[name] = Object.fromEntries(FIELDS.map((fl) => [fl.id, m.run(fl)]));

  // ---------- Scorer ----------
  const BINS = [[0, 0.2], [0.2, 0.4], [0.4, 0.6], [0.6, 0.8], [0.8, 1.0001]];
  function score(ans, thr) {
    const rows = FIELDS.map((fl) => {
      const a = ans[fl.id] || { term: null, conf: 0 }, conf = Math.max(0, Math.min(1, +a.conf || 0));
      const pred = a.term && conf >= thr ? a.term : null;
      const topRight = (a.term || null) === fl.gold;   // is the top candidate the right answer? (null = "no match")
      return { fl, a, conf, pred, correct: pred === fl.gold, wrongAbove: pred !== null && pred !== fl.gold,
        missedNoMatch: fl.gold === null && pred !== null, unmatched: fl.gold !== null && pred === null, topRight };
    });
    const n = (k) => rows.filter((r) => r[k]).length;
    // Calibration: confidence that the proposed match is right, over fields where the version names a term.
    const named = rows.filter((r) => r.a.term);
    const bins = BINS.map(([lo, hi]) => { const xs = named.filter((r) => r.conf >= lo && r.conf < hi); return { lo, hi: Math.min(hi, 1), n: xs.length, conf: xs.length ? xs.reduce((s, r) => s + r.conf, 0) / xs.length : 0, acc: xs.length ? xs.filter((r) => r.topRight).length / xs.length : 0 }; });
    const ece = named.length ? bins.reduce((s, b) => s + (b.n / named.length) * Math.abs(b.acc - b.conf), 0) : 0;
    const brier = named.length ? named.reduce((s, r) => s + (r.conf - (r.topRight ? 1 : 0)) ** 2, 0) / named.length : 0;
    return { rows, correct: n("correct"), wrongAbove: n("wrongAbove"), missedNoMatch: n("missedNoMatch"), unmatched: n("unmatched"),
      noMatchTotal: FIELDS.filter((x) => x.gold === null).length, matchTotal: FIELDS.filter((x) => x.gold !== null).length, bins, ece, brier, named: named.length };
  }

  // ---------- Rendering ----------
  let current = "Matcher v2", doc = "A", own = null, thr = MATCHERS[current].threshold;
  const answers = () => (current === "__own" ? own || {} : RELEASES[current]);
  const termLabel = (id) => (id ? `${id} ${TERM[id] ? TERM[id].name : "(unknown term)"}` : "no match");
  const colFor = (id, d) => { const t = TERM[id]; if (!t) return "?"; return t.cols.find((c) => c.startsWith(DOC[d].system + ".")) || t.cols[0]; };

  function reliability(s) {
    const W = 300, H = 230, L = 40, B = 30, x = (v) => L + v * (W - L - 10), y = (v) => H - B - v * (H - B - 10);
    let svg = `<rect x="${L}" y="10" width="${W - L - 10}" height="${H - B - 10}" fill="#fff" stroke="#ddd"/>`;
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach((v) => { svg += `<text x="${x(v)}" y="${H - B + 14}" font-size="10" text-anchor="middle" fill="#777">${v}</text><text x="${L - 6}" y="${y(v) + 3}" font-size="10" text-anchor="end" fill="#777">${v}</text>`; });
    svg += `<line x1="${x(0)}" y1="${y(0)}" x2="${x(1)}" y2="${y(1)}" stroke="#bbb" stroke-dasharray="4 3"/>`;
    s.bins.forEach((b) => { if (!b.n) return; const bw = x(b.hi) - x(b.lo) - 6; svg += `<rect x="${x(b.lo) + 3}" y="${y(b.acc)}" width="${bw}" height="${y(0) - y(b.acc)}" fill="${Math.abs(b.acc - b.conf) > 0.2 ? "#e9b4ab" : "#b9d4c4"}"><title>${b.n} fields, mean confidence ${b.conf.toFixed(2)}, right ${Math.round(b.acc * 100)}%</title></rect><circle cx="${x(b.conf)}" cy="${y(b.conf)}" r="3" fill="#333"/><text x="${x(b.lo) + 3 + bw / 2}" y="${y(b.acc) - 4}" font-size="10" text-anchor="middle" fill="#333">n=${b.n}</text>`; });
    svg += `<text x="${(L + W) / 2}" y="${H - 2}" font-size="10.5" text-anchor="middle" fill="#555">stated confidence</text><text x="12" y="${(H - B) / 2}" font-size="10.5" text-anchor="middle" fill="#555" transform="rotate(-90 12 ${(H - B) / 2})">share right</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:380px" role="img" aria-label="Reliability diagram">${svg}</svg>`;
  }

  function drawDoc() {
    $("doctabs").innerHTML = DOCS.map((d) => `<button data-d="${d.id}" class="${d.id === doc ? "on" : ""}">${esc(d.file)}</button>`).join("");
    $("doctabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { doc = b.dataset.d; drawDoc(); drawRun(); }));
    $("doc").innerHTML = esc(DOC[doc].text).replace(/\[([^\]]+)\]/g, '<mark style="background:#fff2b8;padding:0 2px">$1</mark>');
  }
  function drawRun() {
    const ans = answers(), fs = FIELDS.filter((x) => x.doc === doc);
    const line = (fl) => { const a = ans[fl.id] || { term: null, conf: 0 }, pred = a.term && +a.conf >= thr ? a.term : null, ok = pred === fl.gold;
      return `<div>${esc(fl.label.padEnd(30))} ${pred ? "↔ " + esc(colFor(pred, doc).padEnd(34)) + " " + (+a.conf * 100).toFixed(1).padStart(5) + "%" : "↔ (no match)".padEnd(37) + " " + (+a.conf * 100).toFixed(1).padStart(5) + "% top: " + esc(a.term || "-")} <span style="color:${ok ? "var(--good)" : "var(--bad)"}">${ok ? "right" : "wrong, expected " + esc(fl.gold ? colFor(fl.gold, doc) : "no match")}</span></div>`; };
    $("run").innerHTML = `<div class="note">$ ${esc(current === "__own" ? "your-matches" : current.toLowerCase().replace(" ", "-"))} --add ${esc(DOC[doc].file)} --threshold ${thr.toFixed(2)}</div><div class="note">→ matching to glossary … done</div>${fs.map(line).join("")}`;
  }

  function draw() {
    const ans = answers(), s = score(ans, thr);
    const stat = (label, v, sub, bad) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "inherit"}">${v}</div><div class="note small">${sub}</div></div>`;
    $("stats").innerHTML = `<div class="grid3">${stat("Correct", `${s.correct}<small> / ${FIELDS.length}</small>`, "right term, or no match where none exists")}
      ${stat("Wrong matches above threshold", s.wrongAbove, "a confident term a governance team could sign off", s.wrongAbove > 0)}
      ${stat("Missed no-match cases", `${s.missedNoMatch}<small> / ${s.noMatchTotal}</small>`, "fields with no right term that still got one", s.missedNoMatch > 0)}
      ${stat("Left unmatched", `${s.unmatched}<small> / ${s.matchTotal}</small>`, "fields with a right term that fell below the threshold")}
      ${stat("Calibration error (ECE)", s.ece.toFixed(3), `5 bins over the top candidate for ${s.named} fields; 0 means stated confidence equals the share right`)}
      ${stat("Brier score", s.brier.toFixed(3), "mean squared gap between confidence and right (1) or wrong (0); lower is better")}</div>`;
    $("rel").innerHTML = reliability(s) + `<div class="small note">Bars: share of top candidates that are right, per confidence bin. Dots: mean stated confidence in the bin. A calibrated matcher puts both on the dashed line.</div>`;
    const all = Object.fromEntries(Object.keys(RELEASES).map((k) => [k, score(RELEASES[k], MATCHERS[k].threshold)]));
    if (current === "__own") all["Your matches (current threshold)"] = s;
    $("compare").innerHTML = `<table><tr><th>Version (own threshold)</th><th>Correct</th><th>Wrong above threshold</th><th>Missed no-match</th><th>Left unmatched</th><th>ECE</th><th>Brier</th></tr>${Object.entries(all).map(([k, x]) => `<tr><td>${esc(k)}${MATCHERS[k] ? ` <span class="note">(${MATCHERS[k].threshold})</span>` : ""}</td><td class="mono">${x.correct}/${FIELDS.length}</td><td class="mono">${x.wrongAbove}</td><td class="mono">${x.missedNoMatch}/${x.noMatchTotal}</td><td class="mono">${x.unmatched}/${x.matchTotal}</td><td class="mono">${x.ece.toFixed(3)}</td><td class="mono">${x.brier.toFixed(3)}</td></tr>`).join("")}</table>`;
    const traps = [...new Set(FIELDS.map((x) => x.trap))];
    $("traps").innerHTML = `<table><tr><th>Trap</th><th>Fields</th>${Object.keys(RELEASES).map((k) => `<th>${esc(k)}</th>`).join("")}${current === "__own" ? "<th>Yours</th>" : ""}</tr>${traps.map((tp) => {
      const ids = FIELDS.filter((x) => x.trap === tp).map((x) => x.id);
      const cell = (sc) => { const k = sc.rows.filter((r) => ids.includes(r.fl.id) && r.correct).length; return `<td class="mono" style="background:${k === ids.length ? "var(--good-soft)" : k ? "var(--warn-soft)" : "var(--bad-soft)"}">${k}/${ids.length}</td>`; };
      return `<tr><td>${esc(tp)}</td><td class="mono small">${ids.join(" ")}</td>${Object.keys(RELEASES).map((k) => cell(all[k])).join("")}${current === "__own" ? cell(s) : ""}</tr>`; }).join("")}</table>`;
    $("rows").innerHTML = `<table><tr><th>Field</th><th>Document</th><th>Trap</th><th>Marked by hand</th><th>Top candidate</th><th>Confidence</th><th>Result</th></tr>${s.rows.map((r) => {
      const v = r.correct ? '<span class="pill good">right</span>' : r.missedNoMatch ? '<span class="pill bad">matched a no-match field</span>' : r.wrongAbove ? '<span class="pill bad">wrong match above threshold</span>' : '<span class="pill warn">left unmatched</span>';
      return `<tr><td><span class="mono">${r.fl.id}</span> ${esc(r.fl.label)}<div class="small note">${esc(r.fl.ctx)}</div></td><td class="small mono">${esc(DOC[r.fl.doc].file)}</td><td class="small">${esc(r.fl.trap)}</td><td class="small">${esc(termLabel(r.fl.gold))}<div class="note">${esc(r.fl.why)}</div></td><td class="small">${esc(termLabel(r.a.term))}</td><td class="mono">${r.conf.toFixed(3)}${r.pred ? "" : ' <span class="note">below</span>'}</td><td>${v}</td></tr>`; }).join("")}</table>`;
    $("thr-v").textContent = thr.toFixed(2);
    $("note").textContent = current === "__own" ? "Paste one entry per field id: term (a glossary id such as G03, or null) and conf (0 to 1). The threshold slider applies to your matches." : MATCHERS[current].note;
    drawRun();
  }

  function tabs() {
    const names = Object.keys(RELEASES).concat(["__own"]);
    $("tabs").innerHTML = names.map((n) => `<button data-n="${esc(n)}" class="${n === current ? "on" : ""}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    $("tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      current = b.dataset.n; $("own").style.display = current === "__own" ? "" : "none";
      if (current === "__own") { if (!$("ta").value) $("ta").value = JSON.stringify(RELEASES["Matcher v2"], null, 1); if (!own) parseOwn(); }
      else thr = MATCHERS[current].threshold;
      $("thr").value = thr; tabs(); draw();
    }));
  }
  function parseOwn() {
    try {
      const j = JSON.parse($("ta").value), bad = [];
      for (const [k, v] of Object.entries(j)) {
        if (!FIELDS.some((x) => x.id === k)) bad.push(`unknown field ${k}`);
        else if (!v || (v.term !== null && !TERM[v.term])) bad.push(`${k}: term must be a glossary id or null`);
        else if (!(+v.conf >= 0 && +v.conf <= 1)) bad.push(`${k}: conf must be between 0 and 1`);
      }
      own = j; $("msg").textContent = bad.length ? "Scored, with warnings: " + bad.slice(0, 4).join("; ") : `Scored ${Object.keys(j).length} fields.`;
    } catch (e) { $("msg").textContent = "Not valid JSON: " + e.message; }
  }

  window.addEventListener("DOMContentLoaded", () => {
    if (!$("tabs")) return;
    $("gloss").innerHTML = `<table><tr><th>Id</th><th>Term</th><th>Definition (synthetic, simplified)</th><th>Unit</th><th>Regulation</th><th>Columns</th></tr>${GLOSSARY.map((t) => `<tr${t.status === "retired" ? ' style="opacity:.6"' : ""}><td class="mono">${t.id}</td><td>${esc(t.name)}${t.syn.length ? `<div class="small note">also: ${t.syn.map(esc).join(", ")}</div>` : ""}${t.status === "retired" ? ' <span class="pill warn">retired</span>' : ""}</td><td class="small">${esc(t.def)}</td><td class="mono small">${t.unit}</td><td class="small">${t.regime || ""}</td><td class="mono small">${t.cols.map(esc).join("<br>")}</td></tr>`).join("")}</table>`;
    $("thr").oninput = () => { thr = +$("thr").value; draw(); };
    $("score").onclick = () => { parseOwn(); draw(); };
    drawDoc(); tabs(); $("thr").value = thr; draw();
  });

  if (typeof module !== "undefined") module.exports = { FIELDS, GLOSSARY, RELEASES, MATCHERS, score };
})();
