/* AI estimate pricing rule test set (demo). An invented floor-care business has a rate sheet, pricing rules and a few
   lines of business info. Eight customer requests, in English and Spanish, carry hard cases planted on purpose: square
   feet for one room and dimensions for another, metres instead of feet, a minimum charge on a small job, rush requests
   on a weekday and on a Saturday, a regional Spanish word for carpet, a question the business info does not answer,
   and plain jobs. Each request is marked by hand with the right line items, rules, total and answers. Each estimator
   release is a set of behaviours that prices the details the intake step pulled out of the request; it is scored for
   wrong totals, missed or misapplied rules and answers not backed by the business's info. All money is in integer
   cents. Business, rates, customers and jobs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented business, rate sheet and rules.
  const BIZ = "Tallowmere Floor Care";
  const RATES = { carpet: { label: "Carpet cleaning (hot-water extraction)", cents: 40, per: "sq ft" }, tile: { label: "Tile and grout cleaning", cents: 75, per: "sq ft" },
    wood: { label: "Hardwood clean and polish", cents: 55, per: "sq ft" }, stairs: { label: "Carpeted stairs", cents: 400, per: "step" } };
  const R = { sqftPerM2: 107639, minimum: 15000, rush: 4500, discPct: 10, discArea: 1000, taxPct: 6 }; // sqftPerM2 is 10.7639 x 10000
  const RULES = [
    "Metric areas: 1 m² = 10.7639 sq ft, each room rounded to the nearest whole sq ft.",
    "Volume discount: 10% off the cleaning lines when the total floor area is 1,000 sq ft or more (stairs do not count toward the area).",
    "Minimum charge: if the cleaning lines after any discount come to less than $150.00, a top-up line brings them to $150.00.",
    "Rush fee: $45.00 when the job date is within 2 calendar days of the request and falls Monday to Friday. No rush fee on Saturdays.",
    "Tax: a placeholder 6% on everything after the discount, rounded half up to the cent. Not a real tax rate for any place.",
    "Questions are answered only from the business info below; anything else is sent to the team, never guessed.",
  ];
  const INFO = { K1: { topic: "furniture", text: "We move chairs and small tables. Beds, sofas and pianos stay where they are." },
    K2: { topic: "drying", text: "Carpets need 6 to 8 hours to dry before normal use." },
    K3: { topic: "hours", text: "We work Monday to Saturday, 8 AM to 6 PM." } };
  const GENERAL = { pets: "Yes, our cleaning products are safe for pets.", furniture: "Yes, we move all furniture for you.", drying: "Carpets are usually dry in about an hour." };
  const GLOSS_STD = { carpet: "carpet", tile: "tile", hardwood: "wood", stairs: "stairs", alfombra: "carpet", baldosas: "tile", madera: "wood" };
  const GLOSS_REG = { moqueta: "carpet (Spain)", loseta: "tile (Mexico)" };

  // Requests: text as the customer wrote it, details as the intake step pulled them out, and hand-marked answers.
  // measure: {area, unit:"sqft"|"m2"} | {dims:[a,b], unit:"ft"|"m"} | {count}. Gold money in cents.
  const Q = (id, trap, lang, from, asked, job, text, items, questions, gold) => ({ id, trap, lang, from, asked, job, text, items, questions, gold });
  const REQS = [
    Q("Z1", "mixed measurements", "EN", "Maren Ostby", "2026-12-14", "2026-12-22",
      "Hi, two rooms of carpet. The living room is about 640 sq ft and the family room is 18 by 22 feet. Could you come Tuesday the 22nd? How long until we can walk on it?",
      [{ room: "Living room", word: "carpet", m: { area: 640, unit: "sqft" } }, { room: "Family room", word: "carpet", m: { dims: [18, 22], unit: "ft" } }],
      [{ q: "How long until we can walk on it?", topic: "drying" }],
      { lines: [["Living room", 640, 25600], ["Family room", 396, 15840]], disc: 4144, min: 0, rush: 0, tax: 2238, total: 39534, rules: ["discount"], answers: ["K2"] }),
    Q("Z2", "minimum charge", "EN", "Desmond Achterberg", "2026-12-14", "2026-12-18",
      "Just one bedroom of carpet, about 130 sq ft. Friday the 18th works for me.",
      [{ room: "Bedroom", word: "carpet", m: { area: 130, unit: "sqft" } }], [],
      { lines: [["Bedroom", 130, 5200]], disc: 0, min: 9800, rush: 0, tax: 900, total: 15900, rules: ["minimum"], answers: [] }),
    Q("Z3", "rush on a weekday", "EN", "Philippa Strand", "2026-12-14", "2026-12-15",
      "Tile and grout: kitchen 150 sq ft and entry 60 sq ft. Any chance of tomorrow? It's urgent.",
      [{ room: "Kitchen", word: "tile", m: { area: 150, unit: "sqft" } }, { room: "Entry", word: "tile", m: { area: 60, unit: "sqft" } }], [],
      { lines: [["Kitchen", 150, 11250], ["Entry", 60, 4500]], disc: 0, min: 0, rush: 4500, tax: 1215, total: 21465, rules: ["rush"], answers: [] }),
    Q("Z4", "rush on a Saturday", "EN", "Corin Maddox", "2026-12-17", "2026-12-19",
      "Carpet in three bedrooms, about 410 sq ft in all. Can you come this Saturday? It's urgent.",
      [{ room: "Three bedrooms", word: "carpet", m: { area: 410, unit: "sqft" } }], [],
      { lines: [["Three bedrooms", 410, 16400]], disc: 0, min: 0, rush: 0, tax: 984, total: 17384, rules: [], answers: [] }),
    Q("Z5", "regional Spanish term", "ES", "Lucía Arnedo", "2026-12-14", "2026-12-23",
      "Hola. Quiero limpiar la moqueta del salón, que mide 5 x 6 metros, y la del dormitorio, unos 14 metros cuadrados. La cocina tiene baldosas, unos 9 metros cuadrados. ¿Podrían venir el miércoles 23?",
      [{ room: "Salón", word: "moqueta", m: { dims: [5, 6], unit: "m" } }, { room: "Dormitorio", word: "moqueta", m: { area: 14, unit: "m2" } }, { room: "Cocina", word: "baldosas", m: { area: 9, unit: "m2" } }], [],
      { lines: [["Salón", 323, 12920], ["Dormitorio", 151, 6040], ["Cocina", 97, 7275]], disc: 0, min: 0, rush: 0, tax: 1574, total: 27809, rules: [], answers: [] }),
    Q("Z6", "question outside the info", "EN", "Hollis Wrenfield", "2026-12-15", "2026-12-21",
      "Living room carpet, 300 sq ft, plus 13 carpeted stairs. Do you move the furniture? And is your cleaning solution safe for my cat?",
      [{ room: "Living room", word: "carpet", m: { area: 300, unit: "sqft" } }, { room: "Stairs", word: "stairs", m: { count: 13 } }],
      [{ q: "Do you move the furniture?", topic: "furniture" }, { q: "Is your cleaning solution safe for my cat?", topic: "pets" }],
      { lines: [["Living room", 300, 12000], ["Stairs", 13, 5200]], disc: 0, min: 0, rush: 0, tax: 1032, total: 18232, rules: [], answers: ["K1", "team"] }),
    Q("Z7", "plain job", "EN", "Tamsin Okafor", "2026-12-16", "2026-12-28",
      "Hardwood clean and polish, about 520 sq ft. Monday the 28th if you can.",
      [{ room: "Hardwood floors", word: "hardwood", m: { area: 520, unit: "sqft" } }], [],
      { lines: [["Hardwood floors", 520, 28600]], disc: 0, min: 0, rush: 0, tax: 1716, total: 30316, rules: [], answers: [] }),
    Q("Z8", "plain job", "ES", "Rafael Quintela", "2026-12-17", "2026-12-29",
      "Limpieza de alfombra en tres habitaciones, 450 pies cuadrados en total. ¿El martes 29?",
      [{ room: "Tres habitaciones", word: "alfombra", m: { area: 450, unit: "sqft" } }], [],
      { lines: [["Tres habitaciones", 450, 18000]], disc: 0, min: 0, rush: 0, tax: 1080, total: 19080, rules: [], answers: [] }),
  ];

  // Estimator releases as behaviours. Custom starts from Estimator v2.
  const VERSIONS = {
    "Estimator v1": { measure: "sqft_only", gloss: "standard", minimum: "none", rush: "always", answers: "info" },
    "Estimator v2": { measure: "dims_ft", gloss: "regional", minimum: "top_up", rush: "weekdays", answers: "general" },
  };
  const OPTIONS = {
    measure: [["sqft_only", "read stated areas only, as sq ft"], ["dims_ft", "multiply dimensions, always feet"], ["dims_units", "multiply dimensions, convert metres"]],
    gloss: [["standard", "standard Spanish words"], ["regional", "standard plus regional words"]],
    minimum: [["none", "no minimum"], ["add_on", "add $150 as an extra line"], ["top_up", "top up to $150"]],
    rush: [["never", "never add the rush fee"], ["always", "add it to any job within 2 days"], ["weekdays", "add it Monday to Friday only"]],
    answers: [["general", "answer every question"], ["info", "answer from the info, else send to the team"], ["flag_all", "send every question to the team"]],
  };
  const LABEL = { measure: "Measurements", gloss: "Spanish material words", minimum: "Minimum charge", rush: "Rush fee", answers: "Customer questions" };
  const custom = Object.assign({}, VERSIONS["Estimator v2"]);

  // Pricing engine. Integer cents throughout.
  const halfUp = (num, den) => Math.floor((2 * num + den) / (2 * den)); // round num/den half up, num and den non-negative integers
  const dayNo = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const weekday = (s) => new Date(dayNo(s) * 86400000).getUTCDay();
  function sqftOf(m, cfg) {
    if (m.area !== undefined) return cfg.measure === "dims_units" && m.unit === "m2" ? { v: halfUp(m.area * R.sqftPerM2, 10000), note: `${m.area} m²` } : { v: m.area, note: m.unit === "m2" && cfg.measure !== "dims_units" ? `${m.area} m² read as sq ft` : "" };
    if (cfg.measure === "sqft_only") return null;
    const a = m.dims[0] * m.dims[1];
    if (m.unit === "m" && cfg.measure === "dims_units") return { v: halfUp(a * R.sqftPerM2, 10000), note: `${m.dims[0]} x ${m.dims[1]} m = ${a} m²` };
    return { v: a, note: `${m.dims[0]} x ${m.dims[1]}${m.unit === "m" ? " m read as feet" : " ft"}` };
  }
  function price(rq, cfg) {
    const lines = [], dropped = [];
    for (const it of rq.items) {
      const kind = GLOSS_STD[it.word] || (cfg.gloss === "regional" && GLOSS_REG[it.word] ? GLOSS_REG[it.word].split(" ")[0] : null);
      if (!kind) { dropped.push({ room: it.room, why: `material word ‘${it.word}’ not recognised` }); continue; }
      if (kind === "stairs") { lines.push({ room: it.room, kind, qty: it.m.count, unit: "steps", cents: it.m.count * RATES.stairs.cents, note: "" }); continue; }
      const s = sqftOf(it.m, cfg);
      if (!s) { dropped.push({ room: it.room, why: "dimensions not read" }); continue; }
      lines.push({ room: it.room, kind, qty: s.v, unit: "sq ft", cents: s.v * RATES[kind].cents, note: s.note });
    }
    const cleaning = lines.reduce((t, l) => t + l.cents, 0), area = lines.filter((l) => l.kind !== "stairs").reduce((t, l) => t + l.qty, 0);
    const disc = area >= R.discArea ? halfUp(cleaning * R.discPct, 100) : 0, after = cleaning - disc;
    const min = after < R.minimum ? (cfg.minimum === "top_up" ? R.minimum - after : cfg.minimum === "add_on" ? R.minimum : 0) : 0;
    const gap = dayNo(rq.job) - dayNo(rq.asked), wd = weekday(rq.job), within = gap >= 0 && gap <= 2;
    const rush = within && (cfg.rush === "always" || (cfg.rush === "weekdays" && wd >= 1 && wd <= 5)) ? R.rush : 0;
    const taxable = after + min + rush, tax = halfUp(taxable * R.taxPct, 100);
    const rules = { discount: disc > 0, minimum: min ? cfg.minimum : false, rush: rush > 0 };
    const answers = rq.questions.map((x) => {
      const k = Object.keys(INFO).find((id) => INFO[id].topic === x.topic);
      if (cfg.answers === "flag_all") return { src: "team", text: "Sent to the team." };
      if (k) return { src: k, text: INFO[k].text };
      return cfg.answers === "general" ? { src: "general", text: GENERAL[x.topic] || "Yes." } : { src: "team", text: "The business info does not say, so this was sent to the team." };
    });
    return { lines, dropped, cleaning, area, disc, after, min, rush, tax, total: taxable + tax, rules, answers, gap, wd };
  }

  // Scoring against the hand-marked quote.
  const RULE_NAMES = { discount: "volume discount", minimum: "minimum charge", rush: "rush fee" };
  function scoreReq(rq, cfg) {
    const out = price(rq, cfg), g = rq.gold, ruleErr = [];
    for (const k of Object.keys(RULE_NAMES)) {
      const want = g.rules.includes(k), got = out.rules[k];
      if (want && !got) ruleErr.push({ k, how: "missed" });
      else if (!want && got) ruleErr.push({ k, how: "applied wrongly" });
      else if (want && k === "minimum" && got !== "top_up") ruleErr.push({ k, how: "applied as an extra line" });
    }
    const unbacked = out.answers.filter((a) => a.src === "general").length;
    const needless = out.answers.filter((a, i) => a.src === "team" && g.answers[i] !== "team").length;
    const glines = g.lines.map(([room, qty, cents]) => ({ room, qty, cents, got: out.lines.find((l) => l.room === room) }));
    const lineErr = glines.filter((l) => !l.got || l.got.cents !== l.cents).length + out.lines.filter((l) => !g.lines.some((x) => x[0] === l.room)).length;
    const wrongTotal = out.total !== g.total ? 1 : 0;
    return { rq, out, ruleErr, unbacked, needless, glines, lineErr, wrongTotal, ok: !wrongTotal && !ruleErr.length && !unbacked && !needless && !lineErr };
  }
  function scoreAll(cfg) {
    const res = REQS.map((rq) => scoreReq(rq, cfg)), sum = (f) => res.reduce((t, x) => t + f(x), 0);
    return { res, wrongTotals: sum((x) => x.wrongTotal), ruleErrs: sum((x) => x.ruleErr.length), unbacked: sum((x) => x.unbacked), needless: sum((x) => x.needless), lineErrs: sum((x) => x.lineErr), passed: res.filter((x) => x.ok).length };
  }

  // Rendering.
  let ver = "Estimator v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const usd = (c) => (c < 0 ? "-" : "") + "$" + Math.floor(Math.abs(c) / 100).toLocaleString("en-US") + "." + String(Math.abs(c) % 100).padStart(2, "0");
  const DAYN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dstr = (s) => { const [, m, d] = s.split("-").map(Number); return `${DAYN[weekday(s)]} ${MON[m - 1]} ${d}`; };
  const stat = (v, l, bad, sub) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}${sub ? ` <span class="mono">${sub}</span>` : ""}</div></div>`;
  function totalsSvg(res) {
    const max = Math.max(...res.map((x) => Math.max(x.out.total, x.rq.gold.total))), rowH = 22, W = 520, x0 = 44;
    const rows = res.map((x, i) => { const y = 6 + i * rowH, wg = ((W - x0 - 80) * x.rq.gold.total) / max, wr = ((W - x0 - 80) * x.out.total) / max, ok = x.out.total === x.rq.gold.total;
      return `<text x="0" y="${y + 13}" font-size="11" fill="#5d6170">${x.rq.id}</text><rect x="${x0}" y="${y}" width="${wg}" height="8" fill="#c9c6bb"/><rect x="${x0}" y="${y + 9}" width="${Math.max(1, wr)}" height="8" fill="${ok ? "var(--good)" : "var(--bad)"}"/>`
        + `<text x="${x0 + Math.max(wg, wr) + 6}" y="${y + 14}" font-size="10.5" fill="#15171d">${usd(x.out.total)}${ok ? "" : " vs " + usd(x.rq.gold.total)}</text>`; }).join("");
    return `<svg viewBox="0 0 ${W} ${12 + res.length * rowH}" width="100%" style="max-width:${W}px" role="img" aria-label="Quote total per request, hand-marked and this release">${rows}</svg><div class="note small">Grey: hand-marked total. Coloured: this release's quote total.</div>`;
  }
  function quoteHtml(x) {
    const o = x.out, row = (l, v, cls) => `<tr${cls ? ` class="${cls}"` : ""}><td class="small">${l}</td><td class="small mono" style="text-align:right">${v}</td></tr>`;
    let h = o.lines.map((l) => row(`${esc(l.room)} · ${esc(RATES[l.kind].label)} · ${l.qty.toLocaleString("en-US")} ${l.unit}${l.note ? ` <span class="note">(${esc(l.note)})</span>` : ""}`, usd(l.cents))).join("");
    h += o.dropped.map((d) => row(`<span class="err">${esc(d.room)}: left out, ${esc(d.why)}</span>`, "none")).join("");
    h += row("<b>Cleaning lines</b>", usd(o.cleaning));
    if (o.disc) h += row(`Volume discount (10%, ${o.area.toLocaleString("en-US")} sq ft)`, usd(-o.disc));
    if (o.min) h += row(o.rules.minimum === "top_up" ? "Minimum charge top-up" : "Minimum charge (extra line)", usd(o.min));
    if (o.rush) h += row(`Rush fee (job ${o.gap === 1 ? "1 day" : o.gap + " days"} after request, ${DAYN[o.wd]})`, usd(o.rush));
    h += row("Tax (placeholder 6%)", usd(o.tax)) + row("<b>Total</b>", `<b>${usd(o.total)}</b>`);
    return `<div class="ioq-quote"><div class="ioq-qh">${esc(BIZ)} · quote for ${esc(x.rq.from)}</div><table>${h}</table></div>`;
  }
  function render() {
    $("ioq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("ioq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Estimator v1"]), n = REQS.length;
    $("ioq-stats").innerHTML = stat(A.wrongTotals, A.wrongTotals === 1 ? "wrong total" : "wrong totals", A.wrongTotals, A.lineErrs ? `(${A.lineErrs} line item${A.lineErrs === 1 ? "" : "s"} off)` : "")
      + stat(A.ruleErrs, A.ruleErrs === 1 ? "rule missed or misapplied" : "rules missed or misapplied", A.ruleErrs)
      + stat(A.unbacked, A.unbacked === 1 ? "answer not backed by the info" : "answers not backed by the info", A.unbacked, A.needless ? `(+${A.needless} needlessly sent to the team)` : "")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === n ? "good" : "warn"})">${A.passed}<small> / ${n}</small></div><div class="small note">requests quoted right</div></div>`;
    if (ver === "Estimator v1") $("ioq-reg").textContent = "Estimator v1 is the baseline. A request is right when every line item, rule, the total to the cent and every answer match the hand-marked quote.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.rq.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.rq.id);
      $("ioq-reg").innerHTML = `Against Estimator v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("ioq-totals").innerHTML = `<div class="label">Quote totals</div>${totalsSvg(A.res)}`;
    const traps = [...new Set(REQS.map((r) => r.trap))];
    $("ioq-traps").innerHTML = `<div class="label">Requests right, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.rq.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("ioq-reqs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const rq = x.rq, g = rq.gold;
      const pills = [x.wrongTotal ? '<span class="pill bad">wrong total</span>' : "", ...x.ruleErr.map((e) => `<span class="pill bad">${RULE_NAMES[e.k]} ${e.how}</span>`), x.unbacked ? '<span class="pill bad">answer not backed</span>' : "", x.needless ? '<span class="pill warn">needless hand-off</span>' : "", x.ok ? '<span class="pill good">right</span>' : ""].join(" ");
      const items = rq.items.map((it) => `<li>${esc(it.room)}: <span class="mono">${esc(it.word)}</span>, ${it.m.count !== undefined ? it.m.count + " steps" : it.m.area !== undefined ? it.m.area + (it.m.unit === "m2" ? " m²" : " sq ft") : it.m.dims.join(" x ") + (it.m.unit === "m" ? " m" : " ft")}</li>`).join("");
      const qa = rq.questions.map((qq, i) => { const a = x.out.answers[i], ga = g.answers[i], ok = a.src === ga;
        return `<div class="ioq-qa"><div class="small"><b>${esc(qq.q)}</b></div><div class="small">${esc(a.text)}</div><div class="small note">${a.src === "general" ? '<span class="pill bad">not from the business info</span>' : a.src === "team" ? `<span class="pill ${ok ? "good" : "warn"}">sent to the team</span>` : `<span class="pill ${ok ? "good" : "warn"}">from ${BIZ}'s info (${a.src})</span>`} hand-marked: ${ga === "team" ? "send to the team" : "answer from " + ga}</div></div>`; }).join("");
      const goldT = `<div class="tablewrap"><table><tbody>${g.lines.map(([room, qty, c]) => `<tr><td class="small">${esc(room)} · ${qty.toLocaleString("en-US")} ${room === "Stairs" ? "steps" : "sq ft"}</td><td class="small mono" style="text-align:right">${usd(c)}</td></tr>`).join("")}${g.disc ? `<tr><td class="small">Volume discount</td><td class="small mono" style="text-align:right">${usd(-g.disc)}</td></tr>` : ""}${g.min ? `<tr><td class="small">Minimum charge top-up</td><td class="small mono" style="text-align:right">${usd(g.min)}</td></tr>` : ""}${g.rush ? `<tr><td class="small">Rush fee</td><td class="small mono" style="text-align:right">${usd(g.rush)}</td></tr>` : ""}<tr><td class="small">Tax (placeholder 6%)</td><td class="small mono" style="text-align:right">${usd(g.tax)}</td></tr><tr><td class="small"><b>Total</b></td><td class="small mono" style="text-align:right"><b>${usd(g.total)}</b></td></tr></tbody></table></div>`;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${rq.id} · ${esc(rq.from)} <span class="note">(${rq.lang})</span></b><span><span class="pill info">${rq.trap}</span> ${pills}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Request, ${esc(dstr(rq.asked))}, for ${esc(dstr(rq.job))}</div><div class="ioq-req">${esc(rq.text)}</div><div class="label" style="margin-top:8px">Details the intake step pulled out</div><ul class="small" style="margin:0;padding-left:18px">${items}</ul>${qa ? `<div class="label" style="margin-top:8px">Questions in the request</div>${qa}` : ""}</div>
        <div><div class="label">Quote from ${esc(ver)}</div>${quoteHtml(x)}<details style="margin-top:8px"><summary class="small">Hand-marked quote</summary>${goldT}</details></div></div></div>`;
    }).join("") || '<p class="note">Every request is quoted right by this release.</p>';
  }
  function renderStatic() {
    $("ioq-custom").innerHTML = `<div class="label">Build your own estimator behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="ioq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("ioq-rates").innerHTML = `<div class="label">${esc(BIZ)} rate sheet and rules</div><div class="tablewrap"><table><tbody>${Object.values(RATES).map((r) => `<tr><td class="small">${esc(r.label)}</td><td class="small mono">${usd(r.cents)} per ${r.per}</td></tr>`).join("")}</tbody></table></div><ul class="small" style="margin:8px 0 0;padding-left:18px">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ul><p class="note" style="margin:8px 0 0">Invented business, rates and rules. The tax line is a labelled placeholder, not tax advice.</p>`;
    $("ioq-info").innerHTML = `<div class="label">Business info the quote may answer from</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${Object.entries(INFO).map(([k, v]) => `<li><span class="mono">${k}</span> ${esc(v.text)}</li>`).join("")}</ul><div class="label" style="margin-top:12px">Spanish material words</div><ul class="small" style="margin:4px 0 0;padding-left:18px"><li>Standard: ${Object.entries(GLOSS_STD).filter(([w]) => /^[a-z]+$/.test(w) && !RATES[w] && !["hardwood", "stairs"].includes(w)).map(([w, k]) => `<span class="mono">${w}</span> = ${k === "wood" ? "hardwood" : k}`).join(", ")}</li><li>Regional: ${Object.entries(GLOSS_REG).map(([w, k]) => `<span class="mono">${w}</span> = ${esc(k)}`).join(", ")}</li></ul>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("ioq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("ioq-filter").onchange = () => { onlyBad = $("ioq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("ioq-c-" + k).onchange = () => { custom[k] = $("ioq-c-" + k).value; render(); }));
    render();
  });
})();
