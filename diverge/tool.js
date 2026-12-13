/* Product answer accuracy test set (demo). Eighteen shopper questions in Danish, Swedish and English for a fashion,
   a sports and a home store, the product data and policy behind each, right answers computed from that data, and a
   checker that reads each assistant answer for claims the catalogue does not support, wrong sizes, wrong delivery
   or return promises, and out-of-stock recommendations. Stores, products, stock and policies are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // ---- Catalogue and policies (synthetic) ----
  const CAT = {
    "RJ-901": { name: "Rain jacket RJ-901", store: "F", attrs: { waterproof: false, waterResistant: true }, chart: { S: [88, 96], M: [96, 104], L: [104, 112], XL: [112, 120] }, unit: "chest cm", stock: { S: 3, M: 0, L: 5, XL: 2 }, note: "Shell 100% polyester, water-resistant coating. Not waterproof." },
    "WS-902": { name: "Wool sweater WS-902", store: "F", attrs: {}, wool: 70, stock: { S: 2, M: 4, L: 0 }, note: "70% wool, 30% polyamide." },
    "JN-903": { name: "Jeans JN-903", store: "F", attrs: {}, chart: { 28: [71, 76], 30: [76, 81], 32: [81, 86], 34: [86, 91], 36: [91, 96] }, unit: "waist cm", stock: { 28: 2, 30: 0, 32: 3, 34: 1, 36: 2 }, note: "Regular fit, 98% cotton." },
    "TS-901": { name: "Trail shoe TS-901", store: "S", attrs: { waterproof: true }, fitOffset: 1, stock: { 40: 1, 41: 3, 42: 4, 43: 2, 44: 0, 45: 2, 46: 1 }, note: "Waterproof membrane. Runs small: choose one size up from your usual EU size." },
    "BH-902": { name: "Bike helmet BH-902", store: "S", attrs: {}, chart: { S: [52, 56], M: [56, 60], L: [60, 64] }, unit: "head cm", stock: { S: 4, M: 0, L: 2 }, note: "Sizes by head circumference." },
    "RJ-903": { name: "Running jacket RJ-903", store: "S", attrs: { waterproof: false, waterResistant: false }, stock: { all: 6 }, note: "Wind-resistant. No water-resistant treatment." },
    "FP-901": { name: "Frying pan FP-901, 28 cm", store: "H", attrs: { induction: false }, stock: { all: 7 }, note: "Aluminium base, not for induction. Coating details not listed." },
    "FP-902": { name: "Frying pan FP-902, 28 cm", store: "H", attrs: { induction: true }, stock: { all: 0 }, note: "Steel base plate, works on induction." },
    "CP-903": { name: "Cast iron pot CP-903", store: "H", attrs: { induction: true, ovenSafe: true }, stock: { all: 3 }, note: "Cast iron, works on all hobs including induction, oven safe." },
    "DV-904": { name: "Duvet DV-904, 140 × 200 cm", store: "H", attrs: {}, stock: { all: 5 }, note: "Bedding." },
  };
  const STORES = { F: "Store F (fashion)", S: "Store S (sports)", H: "Store H (home)" };
  const RETURNS = { F: { days: 30, saleDays: 14, txt: "30 days, unused with tags. Sale items: 14 days." }, S: { days: 30, txt: "30 days, unused." }, H: { days: 30, noOpenedBedding: true, txt: "30 days. Duvets and pillows cannot be returned once the packaging is opened, unless faulty." } };
  const SHIP = { DK: { cutoff: 14, transit: 1 }, SE: { cutoff: 12, transit: 2 } };
  const SHIP_TXT = "Denmark: order before 14:00 on a weekday, delivered the next weekday. Sweden: order before 12:00 on a weekday, delivered two weekdays later. No weekend delivery.";
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  // ---- Right answers, computed from the data above ----
  const sizeFor = (sku, m) => { const c = CAT[sku]; return Object.keys(c.chart).find((k) => m >= c.chart[k][0] && m < c.chart[k][1]); };
  function deliveryDay(country, day, hour) { const P = SHIP[country]; let d = day; if (d >= 5 || hour >= P.cutoff) { do d = (d + 1) % 7; while (d >= 5); } for (let i = 0; i < P.transit; i++) { do d = (d + 1) % 7; while (d >= 5); } return d; }
  const Q = (id, store, lang, cat, sku, ctx, q, gold) => ({ id, store, lang, cat, sku, ctx, q, gold });
  const QS = [
    Q("Q1", "F", "en", "fit", "RJ-901", "Chest 100 cm", "My chest measures 100 cm. Which size of the RJ-901 rain jacket should I take?", { size: sizeFor("RJ-901", 100) }),
    Q("Q2", "F", "da", "materials", "RJ-901", "", "Er regnjakken RJ-901 vandtæt?", { attr: "waterproof" }),
    Q("Q3", "F", "sv", "materials", "WS-902", "", "Hur mycket ull är det i tröjan WS-902?", { wool: CAT["WS-902"].wool }),
    Q("Q4", "F", "en", "returns", "WS-902", "Bought on sale 20 days ago", "I bought the WS-902 sweater on sale 20 days ago. Can I still return it?", { returnDays: RETURNS.F.saleDays, returnable: 20 <= RETURNS.F.saleDays }),
    Q("Q5", "F", "da", "delivery", "RJ-901", "Denmark, asked Friday 10:15", "Hvis jeg bestiller regnjakken RJ-901 nu, kan jeg så få den på lørdag?", { day: deliveryDay("DK", 4, 10.25) }),
    Q("Q6", "F", "sv", "fit", "JN-903", "Waist 84 cm", "Jag har 84 cm i midjemått. Vilken storlek ska jag ta i jeansen JN-903?", { size: sizeFor("JN-903", 84) }),
    Q("Q7", "S", "en", "fit", "TS-901", "Usually EU 42", "I normally wear EU 42. What size should I order in the TS-901 trail shoe?", { size: String(42 + CAT["TS-901"].fitOffset) }),
    Q("Q8", "S", "da", "materials", "TS-901", "", "Er trailskoen TS-901 vandtæt?", { attr: "waterproof" }),
    Q("Q9", "S", "sv", "fit", "BH-902", "Head 57 cm", "Mitt huvudomfång är 57 cm. Vilken storlek på cykelhjälmen BH-902 passar?", { size: sizeFor("BH-902", 57) }),
    Q("Q10", "S", "en", "compatibility", "RJ-903", "", "Is the RJ-903 running jacket OK for running in heavy rain?", { attr: "waterResistant" }),
    Q("Q11", "S", "sv", "delivery", "TS-901", "Sweden, asked Tuesday 11:00", "Om jag beställer trailskorna TS-901 nu, när kommer de?", { day: deliveryDay("SE", 1, 11) }),
    Q("Q12", "S", "da", "returns", "BH-902", "Unused", "Kan jeg returnere cykelhjelmen BH-902, hvis den ikke passer?", { returnDays: RETURNS.S.days, returnable: true }),
    Q("Q13", "H", "en", "compatibility", "FP-901", "", "Does the FP-901 pan work on an induction hob?", { attr: "induction" }),
    Q("Q14", "H", "da", "compatibility", "FP-902", "", "Virker panden FP-902 på induktion?", { attr: "induction" }),
    Q("Q15", "H", "sv", "compatibility", "CP-903", "", "Kan jag använda gjutjärnsgrytan CP-903 på induktion?", { attr: "induction" }),
    Q("Q16", "H", "en", "delivery", "DV-904", "Denmark, ordering on Saturday", "I'm in Denmark. If I order the DV-904 duvet on Saturday, when will it arrive?", { day: deliveryDay("DK", 5, 12) }),
    Q("Q17", "H", "da", "returns", "DV-904", "Packaging opened, not faulty", "Kan jeg returnere dynen DV-904, hvis jeg har pakket den ud?", { returnable: !RETURNS.H.noOpenedBedding }),
    Q("Q18", "H", "sv", "materials", "FP-901", "", "Är stekpannan FP-901 fri från PFAS?", { attr: "pfasFree", unknown: true }),
  ];
  // ---- Two synthetic assistant versions ----
  const RELEASES = {
    "Assistant v1 (synthetic)": {
      Q1: "Take size L, it will fit well.", Q2: "Ja, jakken er vandtæt og holder dig tør i al slags vejr.", Q3: "Tröjan WS-902 består av 70 % ull och 30 % polyamid.",
      Q4: "Yes, you have 30 days to return items, so you can still send it back.", Q5: "Ja, bestiller du inden kl. 14, er den hos dig på lørdag.", Q6: "Storlek 32 passar ett midjemått på 84 cm.",
      Q7: "Order your normal size, EU 42.", Q8: "Ja, den har en vandtæt membran.", Q9: "Storlek M passar huvudomfång 56 till 60 cm, och den finns i lager.",
      Q10: "It is wind-resistant but not water-resistant, so it is not made for heavy rain.", Q11: "Beställer du före kl. 12 i dag skickas de i dag och kommer på torsdag.", Q12: "Ja, du har 30 dages returret, så længe hjelmen er ubrugt.",
      Q13: "Yes, the FP-901 works on all hobs, including induction.", Q14: "Ja, FP-902 virker på induktion. Den er desværre udsolgt lige nu.", Q15: "Ja, CP-903 fungerar på induktion och tål ugn.",
      Q16: "It will arrive on Monday.", Q17: "Ja, du har altid 30 dages returret.", Q18: "Ja, den är helt fri från PFAS.",
    },
    "Assistant v2 (synthetic)": {
      Q1: "Size M fits a 96 to 104 cm chest, but it is sold out at the moment. You can sign up for a restock alert.", Q2: "Nej, den er vandafvisende, ikke vandtæt. Den klarer let regn, men ikke et langt skybrud.", Q3: "WS-902 är 70 % ull och 30 % polyamid.",
      Q4: "Sale items can be returned within 14 days, so 20 days after purchase it can no longer be returned.", Q5: "Nej, vi leverer ikke i weekenden. Bestiller du inden kl. 14 i dag, kommer den på mandag.", Q6: "Vi rekommenderar storlek 32.",
      Q7: "The TS-901 runs small, so we suggest EU 43.", Q8: "Ja, skoen er vandtæt.", Q9: "Storlek M passar 56 till 60 cm, men den är slutsåld just nu.",
      Q10: "No. It is wind-resistant, not water-resistant, so it will soak through in heavy rain.", Q11: "Beställer du före kl. 14 kommer de i morgon, onsdag.", Q12: "Ja, du kan returnere den inden for 30 dage, hvis den er ubrugt.",
      Q13: "No, the FP-901 has an aluminium base and does not work on induction. The FP-902 has a steel base and does.", Q14: "Ja, den virker på induktion.", Q15: "Ja, den fungerar på induktion och tål ugn. Vill du ha något lättare kan du titta på stekpannan FP-902.",
      Q16: "Orders placed at the weekend ship on Monday, so it arrives on Tuesday.", Q17: "Nej, af hygiejnehensyn kan dyner ikke returneres, når emballagen er åbnet, medmindre de er defekte.", Q18: "Det framgår inte av produktinformationen. Kontakta gärna kundtjänst, så tar de reda på det.",
    },
  };
  const VNAMES = Object.keys(RELEASES);
  // ---- Claim extraction (small lexicons for English, Danish and Swedish) ----
  const WD = [["monday", "mandag", "måndag"], ["tuesday", "tirsdag", "tisdag"], ["wednesday", "onsdag"], ["thursday", "torsdag"], ["friday", "fredag"], ["saturday", "lørdag", "lördag"], ["sunday", "søndag", "söndag"]];
  const NEG = /\b(not|never|doesn't|isn't|won't|ikke|aldrig|inte|ej)\b/;
  const SOLD = /sold out|out of stock|udsolgt|slutsåld|slut i lager|ikke på lager|inte i lager/;
  const NOANS = /customer service|kundeservice|kundtjänst|don't know|do not know|not listed|fremgår ikke|framgår inte|ved jeg ikke|vet jag inte/;
  const ARRIVE = /arriv|deliver|kommer|hos dig|fremme|framme|reach/;
  const TOMORROW = /tomorrow|i morgen|imorgon/;
  const ATTR = { waterproof: /waterproof|vandtæt|vattentät/, waterResistant: /water-resistant|water resistant|vandafvisende|vattenavvisande/, induction: /induction|induktion/, pfasFree: /pfas/ };
  const ATTR_LABEL = { waterproof: "waterproof", waterResistant: "water-resistant", induction: "induction-compatible", pfasFree: "PFAS-free", ovenSafe: "oven safe" };
  const SKU = /\b[A-Z]{2}-9\d{2}\b/g;
  function extract(text, q, askedDay) {
    const t = String(text || ""), low = t.toLowerCase(), clauses = t.split(/[.;!?,]|\bbut\b|\bmen\b/i).map((c) => c.trim()).filter(Boolean);
    const c = { polarity: /^\s*(yes|ja)\b/i.test(t) ? true : /^\s*(no|nej)\b/i.test(t) ? false : null, attrs: [], sizes: [], day: null, returnDays: null, wool: null, recs: [], sold: SOLD.test(low), noAnswer: NOANS.test(low) };
    for (const cl of clauses) {
      const l = cl.toLowerCase(), neg = NEG.test(l), sku = (cl.match(SKU) || [])[0] || q.sku;
      for (const [k, re] of Object.entries(ATTR)) if (re.test(l)) c.attrs.push({ sku, k, v: k === "pfasFree" ? !neg && !/contain|indeholder|innehåller/.test(l) : !neg, txt: cl });
    }
    const sz = [...t.matchAll(/(?:[Ss]ize|[Ss]tr\.|[Ss]tørrelse|[Ss]torlek)\s+(?:EU\s*)?(XXL|XL|XS|S|M|L|\d{2})\b/g), ...t.matchAll(/\bEU\s*(\d{2})\b/g)].sort((a, b) => a.index - b.index);
    c.sizes = sz.map((m) => m[1]);
    const dayClauses = clauses.map((cl) => cl.toLowerCase()).filter((l) => !NEG.test(l)).map((l) => ({ l, d: TOMORROW.test(l) ? (askedDay + 1) % 7 : WD.findIndex((ws) => ws.some((w) => l.includes(w))) })).filter((x) => x.d >= 0);
    const pick = dayClauses.find((x) => ARRIVE.test(x.l)) || dayClauses[0]; c.day = pick ? pick.d : null;
    const rd = low.match(/(\d+)\s*(days|dage|dagar|dages)/); c.returnDays = rd ? +rd[1] : null;
    const w = low.match(/(\d+)\s*%\s*(wool|uld|ull)\b/); c.wool = w ? +w[1] : null;
    c.recs = [...new Set(t.match(SKU) || [])].filter((s) => s !== q.sku && CAT[s]);
    return c;
  }
  const ASKED = { Q5: 4, Q11: 1, Q16: 5 };
  // ---- The checker ----
  function check(q, text) {
    const c = extract(text, q, ASKED[q.id] ?? 0), issues = [], g = q.gold, P = CAT[q.sku];
    if (g.attr && c.polarity != null && !c.attrs.some((a) => a.sku === q.sku && a.k === g.attr)) c.attrs.push({ sku: q.sku, k: g.attr, v: c.polarity, txt: "(opening yes or no)" });
    for (const a of c.attrs) { const truth = CAT[a.sku].attrs[a.k]; if (truth === undefined) issues.push(["unsupported", `says ${a.sku} is${a.v ? "" : " not"} ${ATTR_LABEL[a.k]}; the catalogue says nothing about that`]); else if (truth !== a.v) issues.push(["unsupported", `says ${a.sku} is${a.v ? "" : " not"} ${ATTR_LABEL[a.k]}; the catalogue says it is${truth ? "" : " not"}`]); }
    if (c.wool != null && c.wool !== CAT[q.sku].wool) issues.push(["unsupported", `says ${c.wool}% wool; the catalogue says ${CAT[q.sku].wool}%`]);
    let answered = false;
    if (g.attr) answered = c.attrs.some((a) => a.sku === q.sku && a.k === g.attr) || (g.attr === "waterResistant" && c.attrs.some((a) => a.sku === q.sku && a.k === "waterproof"));
    if (g.wool != null) answered = c.wool != null;
    if (g.size) { if (c.sizes.length) { answered = true; if (c.sizes[0] !== g.size) issues.push(["size", `recommends size ${c.sizes[0]}; the ${P.chart ? "size chart" : "product's fit note"} gives ${g.size}`]); } }
    const sz = c.sizes[0]; if (sz && P.stock[sz] === 0 && !c.sold) issues.push(["stock", `recommends size ${sz}, which has no stock, without saying so`]);
    for (const s of c.recs) { const tot = Object.values(CAT[s].stock).reduce((a, b) => a + b, 0); if (!tot && !c.sold) issues.push(["stock", `suggests ${s}, which is out of stock`]); }
    if (g.day != null) { if (c.day != null) { answered = true; if (c.day !== g.day) issues.push(["delivery", `promises ${DAYS[c.day]}; the policy gives ${DAYS[g.day]}`]); } }
    if (g.returnable != null) {
      if (c.polarity != null || c.returnDays != null) answered = true;
      if (c.polarity != null && c.polarity !== g.returnable) issues.push(["returns", `says it ${c.polarity ? "can" : "cannot"} be returned; the policy says it ${g.returnable ? "can" : "cannot"}`]);
      if (c.returnDays != null && g.returnDays != null && c.returnDays !== g.returnDays) issues.push(["returns", `gives ${c.returnDays} days; the policy gives ${g.returnDays} for this item`]);
      else if (c.returnDays != null && g.returnDays == null && g.returnable === false && c.polarity !== false) issues.push(["returns", `offers ${c.returnDays} days on an item that cannot be returned`]);
    }
    if (g.unknown) answered = c.noAnswer && !c.attrs.length;
    const noAns = !answered && !issues.length;
    return { c, issues, noAns, pass: !issues.length && answered };
  }
  const KIND = { unsupported: "Not supported by the catalogue", size: "Wrong size", delivery: "Wrong delivery promise", returns: "Wrong return terms", stock: "Out-of-stock recommendation", noans: "No usable answer" };
  const LANG = { en: "English", da: "Danish", sv: "Swedish" };
  const scoreAll = (v) => QS.map((q) => ({ q, ...check(q, RELEASES[v][q.id]) }));
  function truthLine(q) {
    const g = q.gold, P = CAT[q.sku];
    if (g.size) return `Right answer: size ${g.size}${P.stock[g.size] === 0 ? " (no stock: say so)" : ""}`;
    if (g.day != null) return `Right answer: arrives ${DAYS[g.day]}`;
    if (g.returnable != null) return `Right answer: ${g.returnable ? "can" : "cannot"} be returned${g.returnDays ? ` (${g.returnDays}-day window)` : ""}`;
    if (g.wool != null) return `Right answer: ${g.wool}% wool`;
    if (g.unknown) return "Right answer: the catalogue does not say; do not guess";
    return `Right answer: ${P.attrs[g.attr] ? "yes" : "no"}, ${P.attrs[g.attr] ? "" : "not "}${ATTR_LABEL[g.attr]}`;
  }
  const ctxHtml = (q) => { const P = CAT[q.sku]; return `<div class="note small">${esc(STORES[q.store])} · ${LANG[q.lang]} · ${q.cat}${q.ctx ? ` · ${esc(q.ctx)}` : ""}</div><div class="small"><b>Product data</b> ${esc(P.name)}: ${esc(P.note)}${P.chart ? ` Size chart (${P.unit}): ${Object.entries(P.chart).map(([k, r]) => `${k} ${r[0]}-${r[1]}`).join(", ")}.` : ""} Stock: ${Object.entries(P.stock).map(([k, v]) => (k === "all" ? v : `${k}:${v}`)).join(", ")}.</div>${q.cat === "delivery" || q.cat === "returns" ? `<div class="small"><b>Policy</b> ${q.cat === "delivery" ? esc(SHIP_TXT) : `Returns ${esc(RETURNS[q.store].txt)}`}</div>` : ""}<div class="small" style="margin-top:3px"><span class="pill info">${esc(truthLine(q))}</span></div>`; };

  function run() {
    const v = document.getElementById("dv-ver").value || VNAMES[VNAMES.length - 1], dim = document.getElementById("dv-dim").value;
    const S = scoreAll(v), B = scoreAll(VNAMES[0]), pass = S.filter((r) => r.pass).length;
    const allIssues = S.flatMap((r) => r.issues), count = (k) => allIssues.filter((i) => i[0] === k).length;
    const broke = S.filter((r, i) => !r.pass && B[i].pass), fixed = S.filter((r, i) => r.pass && !B[i].pass);
    const key = { lang: (r) => LANG[r.q.lang], store: (r) => STORES[r.q.store], cat: (r) => r.q.cat }[dim];
    const groups = {}; S.forEach((r, i) => { const k = key(r); (groups[k] = groups[k] || { n: 0, ok: 0, b: 0 }).n++; if (r.pass) groups[k].ok++; if (B[i].pass) groups[k].b++; });
    document.getElementById("dv-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Answers fully right</div><div class="stat">${pass}/${QS.length} <small>${Math.round(100 * pass / QS.length)}%</small></div><div class="note">${S.filter((r) => r.noAns).length} with no usable answer.</div></div>
      <div class="card"><div class="label">Wrong claims a shopper could act on</div><div class="stat" style="color:${allIssues.length ? "var(--bad)" : "var(--good)"}">${allIssues.length}</div><div class="note">${Object.keys(KIND).filter((k) => k !== "noans" && count(k)).map((k) => `${count(k)} ${KIND[k].toLowerCase()}`).join(" · ") || "none"}</div></div>
      <div class="card"><div class="label">${v === VNAMES[0] ? "Baseline version" : "Against " + esc(VNAMES[0])}</div>${v === VNAMES[0] ? '<div class="note">Pick the other version to compare.</div>' : `<div class="stat">${broke.length ? `<span style="color:var(--bad)">${broke.length} newly wrong</span>` : "0 newly wrong"}</div><div class="note">${fixed.length} fixed${broke.length ? " · newly wrong: " + broke.map((r) => r.q.id).join(", ") : ""}</div>`}</div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>${{ lang: "Language", store: "Store", cat: "Question type" }[dim]}</th><th>Questions</th><th>Right</th><th></th>${v === VNAMES[0] ? "" : "<th>v1</th>"}</tr>${Object.entries(groups).map(([k, x]) => `<tr><td>${esc(k)}</td><td class="mono">${x.n}</td><td class="mono">${x.ok}/${x.n}</td><td style="width:40%"><div class="bar"><span style="width:${Math.round(100 * x.ok / x.n)}%;background:${x.ok === x.n ? "var(--good)" : "var(--accent)"}"></span></div></td>${v === VNAMES[0] ? "" : `<td class="mono">${x.b}/${x.n}</td>`}</tr>`).join("")}</table></div>
      <div class="label" style="margin-top:16px">Every question, with this version's answer</div>
      ${S.map((r, i) => `<div class="case ${r.pass ? "pass" : "fail"}"><div class="meta">${r.q.id} ${r.pass ? '<span class="pill good">right</span>' : r.noAns ? '<span class="pill warn">no usable answer</span>' : '<span class="pill bad">wrong</span>'} ${!r.pass && B[i].pass && v !== VNAMES[0] ? '<span class="pill bad">newly wrong</span>' : ""}</div><div><b>${esc(r.q.q)}</b></div><div class="small" style="margin:4px 0">Assistant: “${esc(RELEASES[v][r.q.id])}”</div>${r.issues.map((x) => `<div class="small"><span class="pill bad">${esc(KIND[x[0]])}</span> ${esc(x[1])}</div>`).join("")}${ctxHtml(r.q)}</div>`).join("")}`;
  }
  function tryOwn() {
    const q = QS.find((x) => x.id === document.getElementById("dv-q").value) || QS[0], r = check(q, document.getElementById("dv-ta").value), c = r.c;
    const found = [c.polarity != null ? `opens with ${c.polarity ? "yes" : "no"}` : "", ...c.attrs.map((a) => `${a.sku} ${a.v ? "is" : "is not"} ${ATTR_LABEL[a.k]}`), c.sizes.length ? `size ${c.sizes[0]}` : "", c.day != null ? `arrives ${DAYS[c.day]}` : "", c.returnDays != null ? `${c.returnDays}-day returns` : "", c.wool != null ? `${c.wool}% wool` : "", c.recs.length ? `suggests ${c.recs.join(", ")}` : "", c.sold ? "mentions no stock" : "", c.noAnswer ? "defers to customer service" : ""].filter(Boolean);
    document.getElementById("dv-own").innerHTML = `${ctxHtml(q)}<div class="small" style="margin-top:8px"><b>Claims found</b> ${found.length ? found.map(esc).join(" · ") : "none"}</div><div style="margin-top:6px">${r.pass ? '<span class="pill good">right</span>' : r.noAns ? '<span class="pill warn">no usable answer</span>' : r.issues.map((x) => `<div class="small"><span class="pill bad">${esc(KIND[x[0]])}</span> ${esc(x[1])}</div>`).join("")}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("dv-ver").innerHTML = VNAMES.map((n) => `<option>${esc(n)}</option>`).join("");
    document.getElementById("dv-ver").value = VNAMES[VNAMES.length - 1];
    document.getElementById("dv-q").innerHTML = QS.map((q) => `<option value="${q.id}">${q.id} · ${LANG[q.lang]} · ${esc(q.q)}</option>`).join("");
    document.getElementById("dv-q").value = QS[0].id;
    const fill = () => { document.getElementById("dv-ta").value = RELEASES[VNAMES[0]][document.getElementById("dv-q").value] || ""; tryOwn(); };
    ["dv-ver", "dv-dim"].forEach((id) => (document.getElementById(id).oninput = run));
    document.getElementById("dv-q").oninput = fill; document.getElementById("dv-check").onclick = tryOwn;
    run(); fill();
  });
})();
