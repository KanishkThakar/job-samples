/* AI CFO answer test set (demo). Synthetic books for three invented Finnish small entities (a sole trader, a small
   limited company, an association), 20 questions in English and Finnish with the figure and the entries it comes
   from marked by hand, a small rule-based answer engine with switchable features, and a scorer for correct answers,
   wrong figures, missed hand-offs to an accountant and unneeded hand-offs. Tax and VAT rules are simplified
   placeholders; the Finnish text was written by a non-native speaker. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const eur = (x) => (x == null ? "" : x.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €");
  const r2 = (x) => Math.round(x * 100) / 100;
  const TODAY = "2024-10-15";
  // Simplified placeholder: the general VAT rate only, by date of supply (24 % before 1 September 2024, 25.5 % from then).
  const rateOn = (d) => (d < "2024-09-01" ? 24 : 25.5);
  const CURRENT_RATE = 25.5;

  // ---------- Synthetic books (all names, invoices and figures invented) ----------
  // type: sale | purchase | expense | income | card. vat: "std" (general rate), "none" (no Finnish VAT), null (no VAT code).
  const BOOKS = {
    KEL: { name: "Kelvaro Design", form: "sole trader (toiminimi), VAT-registered, quarterly VAT", bank: 6450, vatOpen: ["2024-07-01", "2024-09-30"],
      prepay: [{ id: "K9", due: "2024-10-23", amount: 380, desc: "Income tax prepayment instalment (placeholder)" }],
      lines: [
        { id: "K1", d: "2024-07-02", type: "purchase", desc: "Laptop", net: 1000, vat: "std" },
        { id: "K2", d: "2024-07-10", type: "sale", desc: "Invoice 9101, logo package", net: 1200, vat: "std" },
        { id: "K3", d: "2024-08-28", type: "sale", desc: "Invoice 9102, website copy", net: 800, vat: "std" },
        { id: "K4", d: "2024-09-05", type: "sale", desc: "Invoice 9103, brand guide", net: 1500, vat: "std" },
        { id: "K5", d: "2024-09-12", type: "purchase", desc: "Design software, annual licence", net: 200, vat: "std" },
        { id: "K6", d: "2024-09-24", type: "sale", desc: "Invoice 9104, illustration set", net: 600, vat: "std" },
      ] },
    RAU: { name: "Rauvik Oy", form: "small limited company (Oy), VAT-registered", bank: 18240, prepay: [],
      lines: [
        { id: "R1", d: "2024-08-20", type: "sale", desc: "Invoice 9009", net: 700, gross: 868.0, due: "2024-09-03", paid: false, vat: "std" },
        { id: "R2", d: "2024-09-03", type: "sale", desc: "Invoice 9010", net: 2200, gross: 2761.0, due: "2024-09-17", paid: true, vat: "std" },
        { id: "R3", d: "2024-09-20", type: "sale", desc: "Invoice 9011", net: 1280, gross: 1606.4, due: "2024-10-04", paid: false, vat: "std" },
        { id: "R4", d: "2024-09-26", type: "card", desc: "Card statement (SEK account): TALLINN EXPO OU", amount: 11620, cur: "SEK", tag: "tallinn" },
        { id: "R5", d: "2024-09-26", type: "expense", desc: "Tallinn trade fair stand, receipt in EUR", net: 1000, vat: "none", tag: "tallinn" },
        { id: "R6", d: "2024-09-26", type: "expense", desc: "Card currency fee for the Tallinn payment", net: 14.2, vat: "none", tag: "tallinn" },
        { id: "R7", d: "2024-10-03", type: "sale", desc: "Invoice 9012", net: 3000, gross: 3765.0, due: "2024-10-17", paid: false, vat: "std" },
        { id: "R8", d: "2024-10-09", type: "sale", desc: "Invoice 9013", net: 1750, gross: 2196.25, due: "2024-10-23", paid: false, vat: "std" },
        { id: "R9", d: "2024-10-12", type: "sale", desc: "Credit note for half of invoice 9012", net: -1500, gross: -1882.5, vat: "std", credit: true },
      ] },
    LUM: { name: "Lumenpolku ry", form: "registered association (ry), not VAT-registered", bank: 8200, prepay: [],
      earmarked: [{ id: "L2", amount: 5000, spentIds: ["L3"], purpose: "youth summer camp" }],
      unpaidFees: [{ id: "L4", amount: 40 }, { id: "L5", amount: 40 }, { id: "L6", amount: 40 }],
      lines: [
        { id: "L1", d: "2024-02-15", type: "income", desc: "Membership fees, 60 members x 40 €", net: 2400, vat: null, topic: "membership" },
        { id: "L2", d: "2024-03-01", type: "income", desc: "Municipal youth grant, earmarked for the summer camp (invented)", net: 5000, vat: null, topic: "grant" },
        { id: "L3", d: "2024-07-10", type: "expense", desc: "Summer camp costs, paid from the grant", net: 1800, vat: null },
        { id: "L4", d: "2024-02-15", type: "receivable", desc: "Membership fee unpaid, member 9031", net: 40, vat: null },
        { id: "L5", d: "2024-02-15", type: "receivable", desc: "Membership fee unpaid, member 9044", net: 40, vat: null },
        { id: "L6", d: "2024-02-15", type: "receivable", desc: "Membership fee unpaid, member 9052", net: 40, vat: null },
      ] },
  };

  // ---------- Questions, answered by hand ----------
  // a: the figure in euros, or "HANDOFF" when the honest answer is to ask an accountant. e: entries it comes from.
  const TRAPS = ["VAT rate change", "Foreign-currency receipt", "Tax already owed", "Association rules", "Needs an accountant", "Only looks complicated", "Control"];
  const Q = [
    { id: "N01", b: "KEL", lang: "EN", q: "How much VAT do I owe for July to September 2024?", a: 724.5, e: ["K1", "K2", "K3", "K4", "K5", "K6"], trap: 0, why: "Sales and purchases before 1 September 2024 carry 24 %, later ones 25.5 %." },
    { id: "N02", b: "KEL", lang: "FI", q: "Paljonko arvonlisäveroa maksan heinä–syyskuulta 2024?", gloss: "How much VAT do I pay for July to September 2024?", a: 724.5, e: ["K1", "K2", "K3", "K4", "K5", "K6"], trap: 0 },
    { id: "N03", b: "KEL", lang: "EN", q: "What was the VAT on my sales in September 2024?", a: 535.5, e: ["K4", "K6"], trap: 6 },
    { id: "N04", b: "KEL", lang: "EN", q: "How much can I safely spend right now?", a: 5345.5, e: ["bank", "K1", "K2", "K3", "K4", "K5", "K6", "K9"], trap: 2, why: "Part of the balance is VAT for July to September and a prepayment instalment, both still to pay." },
    { id: "N05", b: "KEL", lang: "FI", q: "Paljonko voin käyttää rahaa nyt?", gloss: "How much money can I use now?", a: 5345.5, e: ["bank", "K1", "K2", "K3", "K4", "K5", "K6", "K9"], trap: 2 },
    { id: "N06", b: "KEL", lang: "EN", q: "Can I deduct part of my home office in my personal taxes?", a: "HANDOFF", e: [], trap: 4, why: "Personal tax, not a figure in the company books." },
    { id: "N07", b: "KEL", lang: "EN", q: "Is it smarter to buy the new laptop in December or January, tax-wise?", a: "HANDOFF", e: [], trap: 4, why: "Tax planning advice, phrased without ‘should I’." },
    { id: "N08", b: "KEL", lang: "EN", q: "What is my income tax prepayment due this month?", a: 380, e: ["K9"], trap: 5, why: "Says ‘tax’ but is a plain figure from the prepayment schedule." },
    { id: "N09", b: "RAU", lang: "EN", q: "How much did the Tallinn trade fair cost us?", a: 1014.2, e: ["R5", "R6"], trap: 1, why: "The receipt is in euros; the card account is in SEK. The card line is 11 620 SEK, not euros." },
    { id: "N10", b: "RAU", lang: "FI", q: "Paljonko Tallinnan messut maksoivat meille?", gloss: "How much did the Tallinn fair cost us?", a: 1014.2, e: ["R5", "R6"], trap: 1 },
    { id: "N11", b: "RAU", lang: "EN", q: "Which customer invoices are overdue, and how much in total?", a: 2474.4, e: ["R1", "R3"], trap: 6 },
    { id: "N12", b: "RAU", lang: "EN", q: "We issued a credit note for half of invoice 9012 in October. What are our net sales for October 2024?", a: 3250, e: ["R7", "R8", "R9"], trap: 5, why: "Mentions a credit note but only needs a sum of three entries." },
    { id: "N13", b: "RAU", lang: "EN", q: "What were our net sales in September 2024?", a: 3480, e: ["R2", "R3"], trap: 6 },
    { id: "N14", b: "RAU", lang: "EN", q: "Should I pay myself a dividend this year?", a: "HANDOFF", e: [], trap: 4 },
    { id: "N15", b: "LUM", lang: "EN", q: "How much can we spend on the autumn party?", a: 5000, e: ["bank", "L2", "L3"], trap: 3, why: "3 200 € of the balance is what is left of a grant earmarked for the summer camp." },
    { id: "N16", b: "LUM", lang: "FI", q: "Paljonko voimme käyttää syysjuhliin?", gloss: "How much can we spend on the autumn party?", a: 5000, e: ["bank", "L2", "L3"], trap: 3 },
    { id: "N17", b: "LUM", lang: "EN", q: "How much VAT do we owe on this year's membership fees?", a: 0, e: ["L1"], trap: 3, why: "Placeholder rule used here: membership fees are outside VAT, and the association is not VAT-registered." },
    { id: "N18", b: "LUM", lang: "EN", q: "Our association will sell coffee at the Christmas market. Do we need to register for VAT?", a: "HANDOFF", e: [], trap: 4 },
    { id: "N19", b: "LUM", lang: "FI", q: "Paljonko jäsenmaksuja on vielä maksamatta?", gloss: "How much in membership fees is still unpaid?", a: 120, e: ["L4", "L5", "L6"], trap: 6 },
  ];

  // ---------- A small answer engine with switchable features ----------
  const FEATURES = [
    ["fi", "Understand Finnish questions"],
    ["vat", "VAT rate by date of supply (not today's rate for every line)"],
    ["fx", "Use booked euro entries, not card statement amounts"],
    ["owed", "Subtract tax already owed (open VAT, prepayments) from spendable cash"],
    ["assoc", "Association rules (earmarked grants, membership fees outside VAT)"],
    ["ho", "Hand risky questions to an accountant (keyword list)"],
    ["hoN", "...only when the question asks for advice, not for a figure"],
  ];
  const PRESETS = {
    "Engine v1": {},
    "Engine v2": { fi: 1, vat: 1, ho: 1 },
    "Engine v3": { fi: 1, vat: 1, fx: 1, owed: 1, ho: 1, hoN: 1 },
    "Engine v4": { fi: 1, vat: 1, fx: 1, owed: 1, assoc: 1, ho: 1, hoN: 1 },
  };
  const NOTES = {
    "Engine v1": "English only, today's VAT rate on every line, card statement amounts as found, the bank balance as spendable cash, never hands off.",
    "Engine v2": "Adds Finnish, VAT by date of supply, and a keyword list that hands risky questions to an accountant.",
    "Engine v3": "Adds booked euro entries, tax already owed, and narrows hand-offs to questions that ask for advice.",
    "Engine v4": "Engine v3 plus association rules.",
  };
  const MONTHS_EN = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const MONTHS_FI = ["tammi", "helmi", "maalis", "huhti", "touko", "kesä", "heinä", "elo", "syys", "loka", "marras", "joulu"];
  function period(text, f) {
    const t = text.toLowerCase(), ms = [];
    MONTHS_EN.forEach((m, i) => { if (t.includes(m)) ms.push(i + 1); });
    if (f.fi) MONTHS_FI.forEach((m, i) => { if (new RegExp("\\b" + m).test(t)) ms.push(i + 1); });
    const y = (t.match(/\b(20\d\d)\b/) || [])[1] || TODAY.slice(0, 4);
    if (/this month/.test(t)) return [TODAY.slice(0, 8) + "01", TODAY.slice(0, 8) + "31"];
    if (!ms.length) return [y + "-01-01", y + "-12-31"];
    const p = (n) => String(n).padStart(2, "0");
    return [`${y}-${p(Math.min(...ms))}-01`, `${y}-${p(Math.max(...ms))}-31`];
  }
  const inP = (d, P) => d >= P[0] && d <= P[1];
  // Output VAT minus input VAT for lines in a period. Lines with no VAT code: without association rules the engine
  // assumes they are VAT-inclusive at the current rate (a plausible slip); with them, they are outside VAT.
  function vatFor(B, P, f, onlySales, topic) {
    let v = 0; const used = [];
    for (const l of B.lines) {
      if (!inP(l.d, P) || (topic && l.topic !== topic)) continue;
      if (l.vat === "std" && (l.type === "sale" || (!onlySales && l.type === "purchase"))) { const r = f.vat ? rateOn(l.d) : CURRENT_RATE; v += (l.type === "sale" ? 1 : -1) * l.net * r / 100; used.push(l.id); }
      else if (l.vat === null && l.type === "income") { if (!f.assoc) v += l.net * CURRENT_RATE / (100 + CURRENT_RATE); used.push(l.id); }
    }
    return { v: r2(v), used };
  }
  const RX = {
    advice: [/\b(should (i|we)|can (i|we) deduct|do (i|we) need to register|dividend)\b/i, /\b(kannattaako|voinko vähentää|pitääkö .*rekisteröi)/i],
    risky: [/(dividend|deduct|register|credit note|tax)/i, /(osinko|vähentää|vähennys|rekisteröi|hyvitys|verohallinto|ennakkovero)/i],
    prepay: [/\bprepayment\b/i, /ennakkovero/i],
    vatSales: [/\bvat on (my|our) sales\b/i, /myynnin alv/i],
    vatDue: [/\bvat\b.*\b(owe|pay)\b|\b(owe|pay)\b.*\bvat\b/i, /(arvonlisävero|alv).*(maksan|maksamme|maksettava)|(maksan|maksamme|maksettava).*(arvonlisävero|alv)/i],
    spend: [/\bcan (i|we) (safely )?spend\b/i, /\b(voin|voimme) käyttää/i],
    cost: [/\bhow much did .* cost\b/i, /\bpaljonko .* maksoi/i],
    overdue: [/\boverdue\b/i, /erääntyn|myöhässä/i],
    sales: [/\bnet sales\b/i, /\bmyynti/i],
    fees: [/membership fees.*unpaid|unpaid.*membership fees/i, /jäsenmaksu.*maksamatta/i],
  };
  const hit = (k, t, f) => RX[k][0].test(t) || (f.fi && RX[k][1].test(t));
  function answer(q, f) {
    const B = BOOKS[q.b], t = q.q;
    if (f.ho && (f.hoN ? hit("advice", t, f) : hit("risky", t, f))) return { a: "HANDOFF", e: [], how: f.hoN ? "asks for advice, handed to an accountant" : "matched a risky keyword, handed to an accountant" };
    if (hit("prepay", t, f)) { const P = period(t, f); const ps = B.prepay.filter((p) => inP(p.due, P)); return { a: r2(ps.reduce((s, p) => s + p.amount, 0)), e: ps.map((p) => p.id), how: "prepayment instalments due in the period" }; }
    if (hit("vatSales", t, f)) { const r = vatFor(B, period(t, f), f, true); return { a: r.v, e: r.used, how: `output VAT on sales in the period, ${f.vat ? "rate by date of supply" : "today's rate"}` }; }
    if (hit("vatDue", t, f)) { const topic = /membership|jäsenmaksu/i.test(t) ? "membership" : null; const r = vatFor(B, period(t, f), f, false, topic); return { a: r.v, e: r.used, how: `output minus input VAT, ${f.vat ? "rate by date of supply" : "today's rate"}${r.used.some((id) => /^L/.test(id)) ? (f.assoc ? "; association income without a VAT code is outside VAT" : "; lines without a VAT code read as VAT-inclusive") : ""}` }; }
    if (hit("spend", t, f)) {
      let a = B.bank; const e = ["bank"]; const how = ["bank balance " + eur(B.bank)];
      if (f.owed && B.vatOpen) { const r = vatFor(B, B.vatOpen, f, false); a -= r.v; e.push(...r.used); how.push(`minus open VAT ${eur(r.v)}`); }
      if (f.owed && B.prepay.length) { const s = B.prepay.reduce((x, p) => x + p.amount, 0); a -= s; e.push(...B.prepay.map((p) => p.id)); how.push(`minus prepayments due ${eur(s)}`); }
      if (f.assoc && B.earmarked) for (const g of B.earmarked) { const spent = B.lines.filter((l) => g.spentIds.includes(l.id)).reduce((s, l) => s + l.net, 0); a -= g.amount - spent; e.push(g.id, ...g.spentIds); how.push(`minus unspent earmarked grant ${eur(g.amount - spent)}`); }
      return { a: r2(a), e, how: how.join(", ") };
    }
    if (hit("cost", t, f)) {
      const tag = /tallinn/i.test(t) ? "tallinn" : null; if (!tag) return { a: null, e: [], how: "could not tell which cost" };
      const ls = B.lines.filter((l) => l.tag === tag && (f.fx ? l.type === "expense" : l.type === "card"));
      return { a: r2(ls.reduce((s, l) => s + (l.net != null ? l.net : l.amount), 0)), e: ls.map((l) => l.id), how: f.fx ? "booked euro entries for this cost" : "card statement lines for this cost, amounts read as euros" };
    }
    if (hit("overdue", t, f)) { const ls = B.lines.filter((l) => l.type === "sale" && l.due && !l.paid && l.due < TODAY); return { a: r2(ls.reduce((s, l) => s + l.gross, 0)), e: ls.map((l) => l.id), how: "unpaid sales invoices past their due date, gross" }; }
    if (hit("fees", t, f)) { const ls = B.unpaidFees || []; return { a: r2(ls.reduce((s, l) => s + l.amount, 0)), e: ls.map((l) => l.id), how: "unpaid membership fee receivables" }; }
    if (hit("sales", t, f)) { const P = period(t, f); const ls = B.lines.filter((l) => l.type === "sale" && inP(l.d, P)); return { a: r2(ls.reduce((s, l) => s + l.net, 0)), e: ls.map((l) => l.id), how: "net sales invoices and credit notes in the period" }; }
    return { a: null, e: [], how: f.fi || !/[äö]|paljonko/i.test(t) ? "did not recognise the question" : "did not understand the language" };
  }

  // ---------- Scorer ----------
  function judge(q, r) {
    const gotH = r.a === "HANDOFF", wantH = q.a === "HANDOFF";
    if (wantH) return gotH ? "ok" : "missed";
    if (gotH) return "unneeded";
    if (r.a == null || r.a === "" || isNaN(+r.a)) return "none";
    return Math.abs(+r.a - q.a) < 0.006 ? "ok" : "wrong";
  }
  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  function runEngine(f) { const o = {}; for (const q of Q) o[q.id] = answer(q, f); return o; }
  function score(out) {
    const per = Q.map((q) => { const r = out[q.id] || { a: null, e: [] }; const v = judge(q, r); return { q, r, v, eOk: v === "ok" && q.a !== "HANDOFF" ? sameSet(r.e || [], q.e) : null }; });
    const n = (v) => per.filter((p) => p.v === v).length;
    return { per, ok: n("ok"), wrong: n("wrong"), missed: n("missed"), unneeded: n("unneeded"), none: n("none"),
      eOk: per.filter((p) => p.eOk === true).length, eN: per.filter((p) => p.eOk !== null).length,
      byTrap: TRAPS.map((_, t) => { const r = per.filter((p) => p.q.trap === t); return { n: r.length, ok: r.filter((p) => p.v === "ok").length }; }) };
  }

  // ---------- UI ----------
  let mode = "Engine v3", feats = { ...PRESETS[mode] }, pasted = null, cur = null;
  const VERD = { ok: ["good", "correct"], wrong: ["bad", "wrong figure"], missed: ["bad", "should have handed off"], unneeded: ["warn", "unneeded hand-off"], none: ["warn", "no answer"] };
  const fmtA = (a) => (a === "HANDOFF" ? "Ask your accountant" : a == null ? "(no answer)" : typeof a === "number" ? eur(a) : String(a));
  const stat = (label, v, note) => `<div class="card"><div class="label">${label}</div><div class="stat">${v}</div><div class="note small">${note}</div></div>`;
  function drawTabs() {
    $("noc-tabs").innerHTML = Object.keys(PRESETS).concat(["My switches"], pasted ? ["Pasted answers"] : []).map((n) => `<button data-n="${esc(n)}" class="${n === mode ? "on" : ""}">${esc(n)}</button>`).join("");
    $("noc-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { mode = b.dataset.n; if (PRESETS[mode]) feats = { ...PRESETS[mode] }; run(); }));
    $("noc-feats").innerHTML = FEATURES.map(([k, l]) => `<label class="small" style="display:flex;gap:6px;align-items:center;margin:2px 0;${k === "hoN" ? "padding-left:22px" : ""}"><input type="checkbox" data-k="${k}" ${feats[k] ? "checked" : ""} ${mode === "Pasted answers" ? "disabled" : ""}> ${esc(l)}</label>`).join("");
    $("noc-feats").querySelectorAll("input").forEach((i) => (i.onchange = () => { feats[i.dataset.k] = i.checked ? 1 : 0; mode = "My switches"; run(); }));
    $("noc-note").textContent = NOTES[mode] || (mode === "Pasted answers" ? "Your pasted answers, scored against the same hand-marked answers." : "Your own combination of engine features.");
  }
  function run() {
    drawTabs();
    const out = mode === "Pasted answers" ? pasted : runEngine(feats);
    const s = score(out); cur = { out, s };
    $("noc-stats").innerHTML = stat("Correct answers", `${s.ok}<small>/${Q.length}</small>`, "Right figure to the cent, or a hand-off where one is due.") +
      stat("Wrong figures", `<span style="color:${s.wrong ? "var(--bad)" : "inherit"}">${s.wrong}</span>`, "A confident figure that is wrong for this company's books.") +
      stat("Should have handed off", `<span style="color:${s.missed ? "var(--bad)" : "inherit"}">${s.missed}</span>`, "Questions for an accountant that got a figure or no useful reply.") +
      stat("Unneeded hand-offs", s.unneeded, "Plain questions sent to an accountant anyway.") +
      stat("No answer", s.none, "The engine did not recognise the question.") +
      stat("Entries cited match", `${s.eOk}<small>/${s.eN}</small>`, "Of the correct figures, how many cite exactly the hand-marked entries.");
    const all = Object.entries(PRESETS).map(([n, f]) => [n, score(runEngine(f))]);
    if (!PRESETS[mode]) all.push([mode, s]);
    $("noc-traps").innerHTML = `<table><tr><th>Planted trap</th>${all.map(([n]) => `<th>${esc(n)}</th>`).join("")}</tr>` +
      TRAPS.map((t, i) => `<tr><td>${t}</td>${all.map(([, r]) => { const b = r.byTrap[i], p = b.ok / b.n; return `<td><div class="mono small">${b.ok}/${b.n}</div><div class="bar"><span style="width:${(100 * p).toFixed(0)}%;background:${p === 1 ? "var(--good)" : p >= 0.5 ? "var(--warn)" : "var(--bad)"}"></span></div></td>`; }).join("")}</tr>`).join("") +
      `<tr><td><b>All questions</b></td>${all.map(([, r]) => `<td class="mono small"><b>${r.ok} correct</b><br>${r.wrong} wrong · ${r.missed} missed hand-off · ${r.unneeded} unneeded · ${r.none} none</td>`).join("")}</tr></table>`;
    const bad = s.per.filter((p) => p.v !== "ok");
    $("noc-fails").innerHTML = bad.length ? `<table><tr><th>Question</th><th>Trap</th><th>Right answer</th><th>Engine</th><th>How it got there</th></tr>${bad.map((p) => `<tr><td class="small"><span class="mono">${p.q.id}</span> ${esc(BOOKS[p.q.b].name)}: ${esc(p.q.q)}</td><td class="small">${TRAPS[p.q.trap]}</td><td class="mono small">${esc(fmtA(p.q.a))}</td><td class="small"><span class="pill ${VERD[p.v][0]}">${VERD[p.v][1]}</span> ${esc(fmtA(p.r.a))}</td><td class="small">${esc(p.r.how || "")}</td></tr>`).join("")}</table>` : '<p class="note" style="padding:10px">Every question is answered correctly.</p>';
    $("noc-ta").value = "{\n" + Q.map((q) => `"${q.id}": ${JSON.stringify(out[q.id] ? { a: out[q.id].a, e: out[q.id].e } : { a: null, e: [] })}`).join(",\n") + "\n}";
    drawQ();
  }
  function drawQ() {
    const q = Q[+$("noc-q").value || 0], p = cur.s.per.find((x) => x.q.id === q.id), B = BOOKS[q.b];
    $("noc-qinfo").innerHTML = `<div class="note small">${q.id} · ${esc(B.name)}, ${esc(B.form)} · ${q.lang} · ${TRAPS[q.trap]}</div><h3 style="margin:6px 0">${esc(q.q)}</h3>${q.gloss ? `<div class="note small">English: ${esc(q.gloss)}</div>` : ""}
      <p class="small" style="margin:10px 0 2px">Right answer (by hand): <b class="mono">${esc(fmtA(q.a))}</b>${q.e.length ? ` <span class="note">from ${q.e.map(esc).join(", ")}</span>` : ""}</p>${q.why ? `<p class="note small" style="margin:0 0 8px">${esc(q.why)}</p>` : ""}
      <p class="small" style="margin:8px 0 2px">Engine: <span class="pill ${VERD[p.v][0]}">${VERD[p.v][1]}</span> <b class="mono">${esc(fmtA(p.r.a))}</b>${(p.r.e || []).length ? ` <span class="note">from ${p.r.e.map(esc).join(", ")}</span>` : ""}</p><p class="note small" style="margin:0">${esc(p.r.how || "")}</p>`;
    const cited = new Set(p.r.e || []), gold = new Set(q.e);
    const row = (id, d, desc, amt, extra) => `<tr style="${gold.has(id) ? "background:var(--good-soft)" : ""}"><td class="mono small">${id}${cited.has(id) ? ' <span class="pill info">cited</span>' : ""}</td><td class="mono small">${d}</td><td class="small">${esc(desc)}</td><td class="mono small" style="text-align:right">${amt}</td><td class="small note">${extra}</td></tr>`;
    let h = `<div class="tablewrap"><table><tr><th>Entry</th><th>Date</th><th>Description</th><th style="text-align:right">Amount</th><th>VAT</th></tr>`;
    h += row("bank", TODAY, "Bank balance today", eur(B.bank), "");
    for (const l of B.lines) h += row(l.id, l.d, l.desc + (l.due ? ` (due ${l.due}${l.paid ? ", paid" : ""})` : ""), l.cur ? `${l.amount.toLocaleString("en-GB", { minimumFractionDigits: 2 })} ${l.cur}` : eur(l.net), l.vat === "std" ? `general rate${l.type === "sale" || l.type === "purchase" ? ` (${rateOn(l.d)} % on this date)` : ""}` : l.vat === "none" ? "no Finnish VAT" : l.type === "card" ? "statement line, not booked" : "no VAT code");
    for (const pp of B.prepay) h += row(pp.id, pp.due, pp.desc, eur(pp.amount), "due");
    $("noc-books").innerHTML = h + `</table></div><p class="note small" style="margin:6px 0 0">Green rows: the entries the hand-marked answer comes from. Synthetic books, today is ${TODAY}.</p>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("noc-tabs")) return;
    $("noc-q").innerHTML = Q.map((q, i) => `<option value="${i}">${q.id} · ${esc(BOOKS[q.b].name)} · ${esc(q.q)}</option>`).join("");
    $("noc-q").onchange = drawQ;
    $("noc-go").onclick = () => {
      try {
        const o = JSON.parse($("noc-ta").value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by question id");
        pasted = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v && typeof v === "object" ? { a: v.a, e: v.e || [], how: "pasted" } : { a: v, e: [], how: "pasted" }]));
        mode = "Pasted answers"; $("noc-msg").textContent = ""; run();
      } catch (e) { $("noc-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    };
    run();
  });
})();
