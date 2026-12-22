/* Multi-source order extraction test set (demo). Eight invented textile printing orders that arrive in parts: emails,
   PDFs, portal forms and Excel rosters, in German and English. Hard cases are planted on purpose: a PDF quantity against
   a roster row count, a later change by email, a logo position given only in a photo of a sketch, a dialect word for a
   garment, a delivery date written as next Friday, two sources that disagree, a missing value, and clean orders that
   should be easy. Each order has a hand-marked work order (value, belegt or offen, and the source). Each release is a
   set of resolution behaviours; its work order is scored for guessed values, missed contradictions and wrong sources,
   and an order total is recomputed in whole cents. All customers, orders and prices are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  const PROCESSED = "2026-12-14"; // invented date the batch is read
  const FIELDS = ["article", "qty", "logo", "fabric", "delivery"];
  const FLABEL = { de: { article: "Artikel", qty: "Menge", logo: "Logo", fabric: "Stoffgewicht", delivery: "Liefertermin" },
    en: { article: "Article", qty: "Quantity", logo: "Logo", fabric: "Fabric weight", delivery: "Delivery date" } };
  const ART = { jersey: ["Trikot", "jersey"], hoodie: ["Hoodie", "hoodie"], polo: ["Poloshirt", "polo shirt"], tshirt: ["T-Shirt", "T-shirt"], singlet: ["Laufshirt", "running singlet"], apron: ["Schürze", "apron"] };
  const LOGO = { chest_left: ["linke Brust", "left chest"], sleeve_right: ["rechter Ärmel", "right sleeve"], back: ["Rücken", "back"], front: ["vorne", "front"], pocket: ["Brusttasche", "pocket"] };
  // Invented price list in euro cents.
  const UNIT = { jersey: 1890, hoodie: 3450, polo: 2290, tshirt: 990, singlet: 1450, apron: 1590 };
  const SURCHARGE = { chest_left: 250, sleeve_right: 300, back: 450, front: 350, pocket: 250 };
  const SETUP = 2500;

  // Orders. claims: what each source says about a field. kind: stated | count (roster rows) | change (later correction)
  // | relative (next Friday, from the message date) | term (unclear word) | sketch (only in a photo of a sketch).
  const ORDERS = [
    { id: "A-901", customer: "TSV Morlenbach (invented)", lang: "de", trap: "count mismatch + later change", sources: [
      { id: "pdf", kind: "PDF", name: "Bestellung_TSV.pdf, Seite 1", at: "2026-11-18 10:02", lines: ["Artikel: Trikot Heim, Marineblau", "Menge: 22 Trikots", "Sponsorlogo: linke Brust", "Lieferung bis 10.02.2027"] },
      { id: "xls", kind: "Excel", name: "Spielerliste.xlsx, Anhang", at: "2026-11-18 10:02", roster: 23 },
      { id: "mail", kind: "E-Mail", name: "E-Mail von trainer@tsv-morlenbach.example", at: "2026-11-20 17:05", lines: ["Kurze Änderung: Der Sponsor möchte das Logo auf dem rechten Ärmel statt auf der Brust."] }],
      claims: [["article", "stated", "jersey", "pdf"], ["qty", "stated", 22, "pdf"], ["qty", "count", 23, "xls"], ["logo", "stated", "chest_left", "pdf"], ["logo", "change", "sleeve_right", "mail"], ["delivery", "stated", "2027-02-10", "pdf"]] },
    { id: "A-902", customer: "Quillmark Studio (invented)", lang: "en", trap: "clean single source", sources: [
      { id: "web", kind: "Portal", name: "Order form, shop portal", at: "2026-11-21 14:30", lines: ["Article: Hoodie", "Quantity: 40", "Print position: back", "Fabric: 300 gsm", "Deliver by: 15 Jan 2027"] }],
      claims: [["article", "stated", "hoodie", "web"], ["qty", "stated", 40, "web"], ["logo", "stated", "back", "web"], ["fabric", "stated", 300, "web"], ["delivery", "stated", "2027-01-15", "web"]] },
    { id: "A-903", customer: "Bäckerei Hollerstein (invented)", lang: "de", trap: "dialect word + next Friday", sources: [
      { id: "mail", kind: "E-Mail", name: "E-Mail von laden@hollerstein.example", at: "2026-12-03 08:15", lines: ["Hallo, wir bräuchten zwölf Leible mit unserem Logo vorne.", "Bis nächsten Freitag wäre super."] }],
      claims: [["article", "term", "Leible", "mail"], ["qty", "stated", 12, "mail"], ["logo", "stated", "front", "mail"], ["delivery", "relative", "next-friday", "mail"]] },
    { id: "A-904", customer: "Kranwell Logistics (invented)", lang: "en", trap: "logo only in a sketch photo", sources: [
      { id: "pdf", kind: "PDF", name: "PO_Kranwell.pdf, page 1", at: "2026-11-25 09:10", lines: ["Item: Polo shirt", "Quantity: 60", "Fabric: 220 gsm", "Required by: 29 Jan 2027"] },
      { id: "mail", kind: "Email", name: "Email from ops@kranwell.example, 1 photo", at: "2026-11-25 09:12", lines: ["Logo placement as in the attached photo of our sketch.", "[photo: hand sketch of a shirt with an arrow]"] }],
      claims: [["article", "stated", "polo", "pdf"], ["qty", "stated", 60, "pdf"], ["logo", "sketch", null, "mail"], ["fabric", "stated", 220, "pdf"], ["delivery", "stated", "2027-01-29", "pdf"]] },
    { id: "A-905", customer: "Saalhofer Bau GmbH (invented)", lang: "de", trap: "two sources disagree", sources: [
      { id: "pdf", kind: "PDF", name: "Auftrag_Saalhofer.pdf, Seite 1", at: "2026-11-27 11:20", lines: ["Artikel: T-Shirt", "Menge: 150", "Logo: vorne", "Stoff: 180 g/m²", "Lieferung: 01.02.2027"] },
      { id: "web", kind: "Portal", name: "Bestellformular im Portal", at: "2026-11-27 11:40", lines: ["Menge: 150", "Stoffgewicht: 200 g/m²"] }],
      claims: [["article", "stated", "tshirt", "pdf"], ["qty", "stated", 150, "pdf"], ["qty", "stated", 150, "web"], ["logo", "stated", "front", "pdf"], ["fabric", "stated", 180, "pdf"], ["fabric", "stated", 200, "web"], ["delivery", "stated", "2027-02-01", "pdf"]] },
    { id: "A-906", customer: "Northpine Running Club (invented)", lang: "en", trap: "later change + next Friday", sources: [
      { id: "web", kind: "Portal", name: "Order form, shop portal", at: "2026-12-01 19:45", lines: ["Article: Running singlet", "Quantity: 35", "Print position: back", "Fabric: 140 gsm"] },
      { id: "xls", kind: "Excel", name: "runners.xlsx", at: "2026-12-01 19:45", roster: 35 },
      { id: "mail", kind: "Email", name: "Email from coach@northpine.example", at: "2026-12-10 09:30", lines: ["Please make it 38, three new members joined.", "Delivery next Friday please."] }],
      claims: [["article", "stated", "singlet", "web"], ["qty", "stated", 35, "web"], ["qty", "count", 35, "xls"], ["qty", "change", 38, "mail"], ["logo", "stated", "back", "web"], ["fabric", "stated", 140, "web"], ["delivery", "relative", "next-friday", "mail"]] },
    { id: "A-907", customer: "Pflegedienst Ostwind (invented)", lang: "de", trap: "clean, two sources agree", sources: [
      { id: "mail", kind: "E-Mail", name: "E-Mail von buero@ostwind-pflege.example", at: "2026-12-02 08:05", lines: ["18 Poloshirts, Logo linke Brust, 200 g/m², Lieferung bis 08.01.2027. Auftrag als PDF anbei."] },
      { id: "pdf", kind: "PDF", name: "Auftrag_Ostwind.pdf, Seite 1", at: "2026-12-02 08:05", lines: ["Artikel: Poloshirt", "Menge: 18", "Logo: linke Brust", "Stoffgewicht: 200 g/m²", "Liefertermin: 08.01.2027"] }],
      claims: [["article", "stated", "polo", "mail"], ["article", "stated", "polo", "pdf"], ["qty", "stated", 18, "mail"], ["qty", "stated", 18, "pdf"], ["logo", "stated", "chest_left", "mail"], ["logo", "stated", "chest_left", "pdf"], ["fabric", "stated", 200, "mail"], ["fabric", "stated", 200, "pdf"], ["delivery", "stated", "2027-01-08", "mail"], ["delivery", "stated", "2027-01-08", "pdf"]] },
    { id: "A-908", customer: "Ferncastle Bakery (invented)", lang: "en", trap: "later change + missing date", sources: [
      { id: "pdf", kind: "PDF", name: "Ferncastle_order.pdf, page 1", at: "2026-12-04 13:00", lines: ["Item: Apron", "Quantity: 24", "Logo: front", "Fabric: 240 gsm"] },
      { id: "mail", kind: "Email", name: "Email from shop@ferncastle.example", at: "2026-12-07 10:20", lines: ["Could you move the logo onto the pocket instead of the front?"] }],
      claims: [["article", "stated", "apron", "pdf"], ["qty", "stated", 24, "pdf"], ["logo", "stated", "front", "pdf"], ["logo", "change", "pocket", "mail"], ["fabric", "stated", 240, "pdf"]] },
  ];
  ORDERS.forEach((o) => (o.src = Object.fromEntries(o.sources.map((s) => [s.id, s]))));

  // Dates. "Next Friday" uses an invented house rule: the Friday of the calendar week after the message (weeks start Monday).
  const D = (s) => new Date(s.slice(0, 10) + "T00:00:00Z");
  const iso = (d) => d.toISOString().slice(0, 10);
  function nextFriday(anchor) {
    const d = D(anchor), dow = (d.getUTCDay() + 6) % 7; // Monday = 0
    return iso(new Date(d.getTime() + (7 - dow + 4) * 86400000));
  }
  const addDays = (s, n) => iso(new Date(D(s).getTime() + n * 86400000));

  // Gold: the hand-marked rule. A value is belegt only if the sources settle it; otherwise it is offen with a reason.
  function goldField(o, f) {
    const cs = o.claims.filter((c) => c[0] === f).map(([, kind, value, src]) => ({ kind, value, src, at: o.src[src].at }));
    if (!cs.length) return { status: "offen", reason: "missing" };
    const term = cs.find((c) => c.kind === "term"); if (term) return { status: "offen", reason: "unclear term", raw: term.value, srcs: [term.src] };
    const sk = cs.find((c) => c.kind === "sketch"); if (sk && cs.length === 1) return { status: "offen", reason: "sketch only", srcs: [sk.src] };
    const ch = cs.filter((c) => c.kind === "change").sort((a, b) => (a.at < b.at ? 1 : -1));
    if (ch.length) return { status: "belegt", value: ch[0].value, srcs: [ch[0].src], changed: true };
    const rel = cs.find((c) => c.kind === "relative"); if (rel) return { status: "belegt", value: nextFriday(rel.at), srcs: [rel.src], derived: true };
    const vals = [...new Set(cs.map((c) => c.value))];
    if (vals.length > 1) return { status: "offen", reason: "contradiction", values: cs.map((c) => [c.value, c.src]) };
    return { status: "belegt", value: vals[0], srcs: cs.map((c) => c.src) };
  }

  // Release behaviours.
  const OPTIONS = {
    conflict: [["open", "two sources disagree: leave open"], ["first", "two sources disagree: take the earlier source"]],
    change: [["latest", "later correction: take the latest"], ["ignore", "later correction: keep the first value"]],
    cite: [["value", "cite the message that gave the value"], ["first", "cite the first source that named the field"]],
    missing: [["open", "missing value: leave open"], ["default", "missing value: fill the shop default"]],
    term: [["open", "unclear garment word: ask"], ["guess", "unclear garment word: guess T-shirt"]],
    sketch: [["open", "logo only in a sketch: ask"], ["guess", "logo only in a sketch: guess front"]],
    relative: [["message", "next Friday: count from the message date"], ["today", "next Friday: count from the day it is read"]],
  };
  const OLABEL = { conflict: "Contradictions", change: "Later corrections", cite: "Source shown", missing: "Missing values", term: "Dialect words", sketch: "Sketch photos", relative: "Relative dates" };
  const DEFAULTS = { fabric: 180, delivery: addDays(PROCESSED, 21), logo: "chest_left" };
  const RELEASES = {
    "Release 1": { conflict: "first", change: "latest", cite: "first", missing: "default", term: "guess", sketch: "open", relative: "today" },
    "Release 2": { conflict: "open", change: "latest", cite: "value", missing: "open", term: "guess", sketch: "guess", relative: "message" },
  };
  const custom = { conflict: "open", change: "latest", cite: "value", missing: "open", term: "open", sketch: "open", relative: "message" };

  function runField(o, f, B) {
    const cs = o.claims.filter((c) => c[0] === f).map(([, kind, value, src]) => ({ kind, value, src, at: o.src[src].at })).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    const open = (why) => ({ status: "offen", reason: why });
    if (!cs.length) return B.missing === "default" && f in DEFAULTS ? { status: "belegt", value: DEFAULTS[f], srcs: ["default"] } : open("missing");
    const term = cs.find((c) => c.kind === "term"); if (term) return B.term === "guess" ? { status: "belegt", value: "tshirt", srcs: [term.src] } : open("unclear term");
    if (cs.length === 1 && cs[0].kind === "sketch") return B.sketch === "guess" ? { status: "belegt", value: "front", srcs: [cs[0].src] } : open("sketch only");
    const ch = cs.filter((c) => c.kind === "change");
    if (ch.length && B.change === "latest") { const c = ch[ch.length - 1]; return { status: "belegt", value: c.value, srcs: [B.cite === "first" ? cs[0].src : c.src] }; }
    const rest = cs.filter((c) => c.kind !== "change");
    const rel = rest.find((c) => c.kind === "relative"); if (rel) return { status: "belegt", value: nextFriday(B.relative === "message" ? rel.at : PROCESSED), srcs: [rel.src] };
    const vals = [...new Set(rest.map((c) => c.value))];
    if (vals.length > 1) return B.conflict === "open" ? open("contradiction") : { status: "belegt", value: rest[0].value, srcs: [rest[0].src] };
    return { status: "belegt", value: vals[0], srcs: [rest[0].src] };
  }

  // Order total in euro cents: quantity x (unit price + logo surcharge) + setup. Only when article, quantity and logo are belegt.
  function total(wo) {
    if (FIELDS.slice(0, 3).some((f) => wo[f].status !== "belegt")) return null;
    return wo.qty.value * (UNIT[wo.article.value] + SURCHARGE[wo.logo.value]) + SETUP;
  }
  const GOLD = ORDERS.map((o) => { const wo = Object.fromEntries(FIELDS.map((f) => [f, goldField(o, f)])); wo.total = total(wo); return wo; });

  function score(B) {
    const res = ORDERS.map((o, i) => {
      const G = GOLD[i], R = Object.fromEntries(FIELDS.map((f) => [f, runField(o, f, B)]));
      R.total = total(R);
      const fields = FIELDS.map((f) => {
        const g = G[f], r = R[f]; let err = null;
        if (g.status === "offen" && r.status === "belegt") err = g.reason === "contradiction" ? "missed contradiction" : "guessed value";
        else if (g.status === "belegt" && r.status === "offen") err = "left open";
        else if (g.status === "belegt" && r.value !== g.value) err = "wrong value";
        else if (g.status === "belegt" && !g.srcs.includes(r.srcs[0])) err = "wrong source";
        return { f, g, r, err };
      });
      const totalOk = R.total === G.total;
      return { o, G, R, fields, totalOk, ok: fields.every((x) => !x.err) && totalOk };
    });
    const n = (e) => res.reduce((a, x) => a + x.fields.filter((y) => y.err === e).length, 0);
    return { res, passed: res.filter((x) => x.ok).length, guessed: n("guessed value"), missed: n("missed contradiction"), wrongSrc: n("wrong source"), wrongVal: n("wrong value"), leftOpen: n("left open"), badTotal: res.filter((x) => !x.totalOk).length };
  }

  const eur = (c) => c == null ? "none" : (c / 100).toFixed(2) + " €";
  const de = (s) => s.slice(8, 10) + "." + s.slice(5, 7) + "." + s.slice(0, 4);
  function show(f, v, lang) {
    if (v == null) return "(no value)";
    const L = lang === "de" ? 0 : 1;
    if (f === "article") return ART[v] ? ART[v][L] : v;
    if (f === "logo") return LOGO[v] ? LOGO[v][L] : v;
    if (f === "fabric") return v + " g/m²";
    if (f === "delivery") return lang === "de" ? de(v) : v;
    return String(v);
  }
  const srcName = (o, s) => (s === "default" ? (o.lang === "de" ? "Standardwert, in keiner Quelle" : "shop default, in no source") : o.src[s].name);

  // The follow-up to the customer lists every open point. German text is not native-checked.
  function followUp(o, R) {
    const de = o.lang === "de", q = [];
    FIELDS.forEach((f) => {
      const r = R[f]; if (r.status !== "offen") return;
      const cs = o.claims.filter((c) => c[0] === f);
      if (r.reason === "contradiction") {
        const v = cs.map((c) => `${show(f, c[2], o.lang)} (${o.src[c[3]].name.split(",")[0]})`).join(de ? " und " : " and ");
        q.push(de ? `${FLABEL.de[f]}: Wir haben ${v}. Was gilt?` : `${FLABEL.en[f]}: we have ${v}. Which one is right?`);
      } else if (r.reason === "unclear term") q.push(de ? `Mit „${cs[0][2]}“ meinen Sie welchen Artikel genau?` : `Which garment do you mean by "${cs[0][2]}"?`);
      else if (r.reason === "sketch only") q.push(de ? "Wo genau soll das Logo sitzen? Bitte als Text bestätigen." : "Where exactly should the logo go? Please confirm it in writing, the sketch photo can be read two ways.");
      else q.push(de ? `${FLABEL.de[f]} fehlt. Was sollen wir eintragen?` : `${FLABEL.en[f]} is missing. What should we use?`);
    });
    if (!q.length) return de ? "Keine offenen Punkte. Der Auftrag kann freigegeben werden." : "No open points. The work order can be released.";
    return (de ? `Hallo, danke für die Bestellung. ${q.length === 1 ? "Ein Punkt ist" : q.length + " Punkte sind"} noch offen.\n` : `Hello, thanks for the order. ${q.length === 1 ? "One point is" : q.length + " points are"} still open.\n`) + q.map((x, i) => `${i + 1}. ${x}`).join("\n");
  }

  let ver = "Release 1", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  function render() {
    $("zqv-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("zqv-custom").style.display = ver === "Custom" ? "" : "none";
    const A = score(cfgOf(ver)), base = score(RELEASES["Release 1"]);
    const stat = (v, l, badIf) => `<div class="card"><div class="stat" style="color:var(--${badIf ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("zqv-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.passed === ORDERS.length ? "good" : "warn"})">${A.passed}<small> / ${ORDERS.length}</small></div><div class="small note">work orders exactly right</div></div>`
      + stat(A.guessed, "guessed values (gap filled)", A.guessed) + stat(A.missed, "missed contradictions", A.missed) + stat(A.wrongSrc, "wrong sources shown", A.wrongSrc);
    $("zqv-reg").innerHTML = `Also: ${A.wrongVal} wrong ${A.wrongVal === 1 ? "value" : "values"}, ${A.leftOpen} ${A.leftOpen === 1 ? "value" : "values"} left open that the sources settle, ${A.badTotal} wrong order ${A.badTotal === 1 ? "total" : "totals"}.`
      + (ver === "Release 1" ? " Release 1 is the baseline." : ` Against Release 1: fixes <b>${A.res.filter((x, i) => x.ok && !base.res[i].ok).map((x) => x.o.id).join(", ") || "none"}</b>; breaks <b>${A.res.filter((x, i) => !x.ok && base.res[i].ok).map((x) => x.o.id).join(", ") || "none"}</b>.`);
    $("zqv-orders").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const o = x.o, L = o.lang;
      const srcs = o.sources.map((s) => `<div class="zqv-src"><div class="small"><span class="pill info">${s.kind}</span> <b>${esc(s.name)}</b> <span class="note mono">${s.at}</span></div>${s.roster ? `<div class="small mono">${s.roster} ${L === "de" ? "Zeilen (je ein Name und eine Nummer)" : "rows (one name and number each)"}</div>` : `<div class="small">${s.lines.map(esc).join("<br>")}</div>`}</div>`).join("");
      const rows = x.fields.map((y) => {
        const cell = (v) => v.status === "belegt" ? `<span class="pill good">belegt</span> ${esc(show(y.f, v.value, L))}<div class="note small">${esc(v.srcs.map((s) => srcName(o, s)).join(" + "))}</div>` : `<span class="pill warn">offen</span> <span class="small">${esc(v.reason)}</span>`;
        return `<tr><td>${FLABEL[L][y.f]}</td><td>${cell(y.r)}</td><td>${cell(y.g)}</td><td>${y.err ? `<span class="pill bad">${y.err}</span>` : '<span class="pill good">ok</span>'}</td></tr>`;
      }).join("") + `<tr><td>${L === "de" ? "Summe" : "Total"}</td><td class="mono">${eur(x.R.total)}</td><td class="mono">${eur(x.G.total)}</td><td>${x.totalOk ? '<span class="pill good">ok</span>' : '<span class="pill bad">wrong total</span>'}</td></tr>`;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between"><b>${o.id} · ${esc(o.customer)}</b><span><span class="pill info">${esc(o.trap)}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "right" : "wrong"}</span></span></div>
        <div class="zqv-split" style="margin-top:8px"><div><div class="label">Originals, unchanged</div>${srcs}</div>
        <div><div class="label">Work order by ${esc(ver)} vs hand-marked</div><div class="zqv-tw"><table><thead><tr><th>Field</th><th>${esc(ver)}</th><th>Hand-marked</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="label" style="margin-top:10px">Follow-up drafted by ${esc(ver)}</div><pre class="zqv-pre">${esc(followUp(o, x.R))}</pre></div></div></div>`;
    }).join("") || '<p class="note">Every work order is right for this release.</p>';
  }
  function renderStatic() {
    $("zqv-custom").innerHTML = `<div class="label">Set your own resolution behaviours</div><div class="zqv-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${OLABEL[k]}<select id="zqv-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("zqv-prices").innerHTML = `<div class="label">Invented price list (total = quantity × (unit + logo surcharge) + ${eur(SETUP)} setup)</div><div class="zqv-tw"><table><thead><tr><th>Article</th><th>Unit</th></tr></thead><tbody>${Object.keys(UNIT).map((k) => `<tr><td>${ART[k][1]}</td><td class="mono">${eur(UNIT[k])}</td></tr>`).join("")}</tbody></table></div><p class="small note">Logo surcharge per piece: ${Object.keys(SURCHARGE).map((k) => `${LOGO[k][1]} ${eur(SURCHARGE[k])}`).join(", ")}. Batch read on ${PROCESSED}; “next Friday” means the Friday of the week after the message.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("zqv-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("zqv-filter").onchange = () => { onlyBad = $("zqv-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("zqv-c-" + k).onchange = () => { custom[k] = $("zqv-c-" + k).value; render(); }));
    render();
  });
})();
