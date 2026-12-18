/* RFQ extraction test set (demo). Fourteen synthetic road-freight RFQ emails in English and German, some with a PDF
   booking request or an Excel packing list attached, each labelled with the shipment details a forwarder would enter.
   Every extraction (two synthetic releases, or your own JSON) is scored field by field, then priced against a small
   synthetic pallet rate sheet next to the quote from the labelled details, so a wrong extraction shows up as a wrong
   quote. Senders, companies, rates and emails are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LB = 0.45359237, IN = 2.54; // exact unit definitions
  const deNum = (s) => +String(s).replace(/\./g, "").replace(",", "."); // German number format: 1.250,5

  // ---------- The RFQ emails (synthetic) ----------
  // gold: what a forwarder would enter. kg and dims are computed where the email uses other units or an attachment.
  const C = (id, lang, sent, from, subject, body, att, gold, why, tags) => ({ id, lang, sent, from, subject, body, att, gold, why, tags });
  const sheetSum = (att, col, parse) => att.rows.reduce((s, r) => s + parse(r[col]), 0);
  const XLS03 = { kind: "xlsx", name: "packing_list_PL-90417.xlsx", head: ["Pallet", "Contents", "Gross kg", "L x W x H (cm)"], rows: [["1", "Ceramic tiles", "612", "120x80x140"], ["2", "Ceramic tiles", "598", "120x80x140"], ["3", "Ceramic tiles", "640", "120x80x140"], ["4", "Grout, bagged", "455", "120x80x140"], ["5", "Grout, bagged", "470", "120x80x140"], ["6", "Trims", "210", "120x80x140"]] };
  const XLS08 = { kind: "xlsx", name: "Packliste_9-2231.xlsx", head: ["Pos.", "Inhalt", "Anzahl Paletten", "Gewicht (kg)", "Maße je Palette (cm)"], rows: [["1", "Dispersionsfarbe, Eimer", "2", "1.100", "120x80x120"], ["2", "Lack, Kanister (UN1263)", "3", "1.650", "120x80x120"], ["3", "Verdünnung (UN1263)", "2", "980", "120x80x120"]] };
  const PDF07 = { kind: "pdf", name: "booking_request_9-5520.pdf", text: "BOOKING REQUEST 9-5520\nShipper: Quellmark Anlagenbau GmbH (fictional), Leipzig, DE\nConsignee: Wartosz Machining sp. z o.o. (fictional), Poznań, PL\nGoods: machine frames, general cargo, not stackable\nPackages: 10 pallets, 120 x 80 x 185 cm each\nGross weight: 9,200 kg\nCollection: 15.03.2027 from 08:00\nTerms: CPT Poznań" };
  const CASES = [
    C("R01", "EN", "2027-03-01", "o.brandvik@homewares-vellum.example", "Quote Berlin to Munich", "Hi,\nCould you quote 4 pallets of home goods (flat-packed sofas), Berlin to Munich, total 1,200 kg. Euro pallets, 120x80x160 cm. Pickup 9 March. DAP Munich.\nThanks, Oda", null,
      { o: "Berlin", oc: "DE", d: "München", dc: "DE", kg: 1200, pallets: 4, dims: "120x80x160", pickup: "2027-03-09", inco: "DAP", cargo: "general" }, "Baseline: everything in the body, English number format.", ["english", "body only"]),
    C("R02", "EN", "2027-03-09", "dispatch@corlane-supply.example", "RFQ Hamburg - Vienna, 3 plts", "Hello team,\nWe need a rate ex our Hamburg warehouse to Vienna.\n3 pallets, 2,640 lbs total, each 48 x 40 x 60 in.\nPickup 03/10/2027. FCA Hamburg.\nBest,\nCorlane Supply, Ohio office", null,
      { o: "Hamburg", oc: "DE", d: "Wien", dc: "AT", kg: Math.round(2640 * LB), pallets: 3, dims: [48, 40, 60].map((v) => Math.round(v * IN)).join("x"), pickup: "2027-03-10", inco: "FCA", cargo: "general" }, "Pounds and inches from a US sender; 03/10 is US month/day, so 10 March, the next working day.", ["english", "units", "dates"]),
    C("R03", "EN", "2027-03-04", "logistics@tegelwerk-noord.example", "Rotterdam > Cologne, see packing list", "Hi,\nPlease quote the attached packing list from our Rotterdam DC to Cologne, pickup next Tuesday. DAP.\nRegards, Fenna", XLS03,
      { o: "Rotterdam", oc: "NL", d: "Köln", dc: "DE", kg: sheetSum(XLS03, 2, Number), pallets: XLS03.rows.length, dims: "120x80x140", pickup: "2027-03-09", inco: "DAP", cargo: "general" }, "Pallets, weight and size are only in the Excel attachment; ‘next Tuesday’ from Thursday 4 March is 9 March.", ["english", "attachment", "dates"]),
    C("R04", "DE", "2027-03-02", "versand@kalmbrecht-technik.example", "Anfrage Stuttgart - Wien", "Guten Tag,\nbitte um Angebot: 5 Paletten, Gewicht 1.250 kg, Abholung 04.03.2027 in Stuttgart, Lieferung nach Wien. Maße je Palette 120 x 80 x 110 cm. Incoterm FCA Stuttgart. Allgemeine Ware.\nMit freundlichen Grüßen\nKalmbrecht Technik", null,
      { o: "Stuttgart", oc: "DE", d: "Wien", dc: "AT", kg: deNum("1.250"), pallets: 5, dims: "120x80x110", pickup: "2027-03-04", inco: "FCA", cargo: "general" }, "German thousands separator: 1.250 kg is one thousand two hundred fifty kilograms.", ["german", "units"]),
    C("R05", "EN", "2027-04-02", "imports@brackley-cells.example", "Collection Frankfurt - Lyon (ADR)", "Morning,\nCollection from our supplier in Frankfurt on 05/04/2027 please, deliver to Lyon. 2 pallets, 640 kg, 120x80x100. Lithium ion batteries, UN3480, ADR. EXW Frankfurt.\nCheers,\nBrackley Cells, Leeds, UK", null,
      { o: "Frankfurt am Main", oc: "DE", d: "Lyon", dc: "FR", kg: 640, pallets: 2, dims: "120x80x100", pickup: "2027-04-05", inco: "EXW", cargo: "ADR" }, "UK sender writes day/month: 05/04 is 5 April, the next working day after Friday 2 April.", ["english", "dates", "cargo"]),
    C("R06", "DE", "2027-03-03", "dispo@frischwerk-alpen.example", "Transportanfrage Mailand - Köln", "Hallo,\nAbholung in Mailand am 11.03.2027, Zustellung Köln. 8 Paletten à 120 x 100 x 150 cm, Gesamtgewicht 5.600 kg. Kühlware, +2 bis +8 °C. Incoterm DAP Köln.\nGruß, Frischwerk", null,
      { o: "Milano", oc: "IT", d: "Köln", dc: "DE", kg: deNum("5.600"), pallets: 8, dims: "120x100x150", pickup: "2027-03-11", inco: "DAP", cargo: "temperature-controlled" }, "German exonym for an Italian city (Mailand is Milano), industrial pallets and chilled goods.", ["german", "places", "cargo"]),
    C("R07", "EN", "2027-03-08", "s.kowalczyk@quellmark.example", "Booking request attached", "Hello,\nBooking request attached, please quote asap. Roughly 9 t.\nThanks", PDF07,
      { o: "Leipzig", oc: "DE", d: "Poznań", dc: "PL", kg: 9200, pallets: 10, dims: "120x80x185", pickup: "2027-03-15", inco: "CPT", cargo: "general" }, "All details are in the PDF; the body only gives a rough weight.", ["english", "attachment"]),
    C("R08", "DE", "2027-03-05", "export@farbhaus-elbe.example", "Packliste Hamburg - Rotterdam", "Moin,\nanbei die Packliste. Abholung Hamburg am Montag, 15.03.2027, Zustellung Rotterdam. Gefahrgut, ADR. FCA Hamburg.\nViele Grüße\nFarbhaus Elbe", XLS08,
      { o: "Hamburg", oc: "DE", d: "Rotterdam", dc: "NL", kg: sheetSum(XLS08, 3, deNum), pallets: sheetSum(XLS08, 2, Number), dims: "120x80x120", pickup: "2027-03-15", inco: "FCA", cargo: "ADR" }, "The sheet has 3 rows but 7 pallets (column ‘Anzahl Paletten’); weights use German thousands separators; Gefahrgut means dangerous goods.", ["german", "attachment", "cargo"]),
    C("R09", "EN", "2027-03-03", "ops@lindqvarn-print.example", "Re: Re: Berlin - Vienna", "Sorry, make that 3 pallets, total now 960 kg. Same size. Pickup tomorrow if you can.\n\n> On 3 Mar 2027, ops@lindqvarn-print.example wrote:\n> Can you quote 2 pallets, 640 kg, 120x80x90, Berlin to Vienna, DAP?", null,
      { o: "Berlin", oc: "DE", d: "Wien", dc: "AT", kg: 960, pallets: 3, dims: "120x80x90", pickup: "2027-03-04", inco: "DAP", cargo: "general" }, "The latest message in the thread overrides the quoted first request; ‘tomorrow’ is relative to the send date.", ["english", "thread", "dates"]),
    C("R10", "EN", "2027-03-05", "a.mbeki@roswald-pumps.example", "Stuttgart -> Zurich, 6 pallets", "Hi,\nPlease quote 6 pallets at 450 kg each, 120x80x130 cm, Stuttgart to Zurich, DAP Zurich, pickup March 16th.\nThanks, Roswald Pumps", null,
      { o: "Stuttgart", oc: "DE", d: "Zürich", dc: "CH", kg: 6 * 450, pallets: 6, dims: "120x80x130", pickup: "2027-03-16", inco: "DAP", cargo: "general" }, "Weight is given per pallet, so the total is 6 × 450 kg; the lane leaves the EU, so a customs fee applies.", ["english", "units"]),
    C("R11", "DE", "2027-03-10", "logistik@hallgrenz-moebel.example", "Angebot Köln - Lyon", "Hallo zusammen,\nwir brauchen ein Angebot für 4 Paletten, 2,4 t gesamt, 120 x 80 x 170 cm, ab Köln nach Lyon. Abholung 22.03., FCA Köln.\nDanke!", null,
      { o: "Köln", oc: "DE", d: "Lyon", dc: "FR", kg: deNum("2,4") * 1000, pallets: 4, dims: "120x80x170", pickup: "2027-03-22", inco: "FCA", cargo: "general" }, "Weight in tonnes with a decimal comma; the pickup date has no year, so it takes the year of the email.", ["german", "units", "dates"]),
    C("R12", "EN", "2027-03-02", "supply@ravelstone-pharma.example", "RFQ Frankfurt - Amsterdam, 15-25 °C", "Dear team,\nKindly quote 4 pallets, 1,800 kg total, 1200 x 800 x 1600 mm each, from Frankfurt to Amsterdam, pickup Monday 8 March 2027. Pharmaceuticals, controlled 15-25 °C. CPT Amsterdam.\nRegards", null,
      { o: "Frankfurt am Main", oc: "DE", d: "Amsterdam", dc: "NL", kg: 1800, pallets: 4, dims: "120x80x160", pickup: "2027-03-08", inco: "CPT", cargo: "temperature-controlled" }, "Dimensions in millimetres; temperature-controlled cargo.", ["english", "units", "cargo"]),
    C("R13", "DE", "2027-03-08", "planung@venloer-kunststoffe.example", "Eilt: Venlo - Düsseldorf", "Hallo,\n12 Europaletten, Gesamtgewicht ca. 6,3 t, Höhe 150 cm, Abholung morgen in Venlo, Lieferung Düsseldorf. EXW Venlo.\nDanke", null,
      { o: "Venlo", oc: "NL", d: "Düsseldorf", dc: "DE", kg: deNum("6,3") * 1000, pallets: 12, dims: "120x80x150", pickup: "2027-03-09", inco: "EXW", cargo: "general" }, "‘Europaletten’ fixes the footprint at 120 × 80; ‘morgen’ is the day after the send date.", ["german", "dates", "units"]),
    C("R14", "EN", "2027-03-11", "shipping@ostlund-glass.example", "Berlin to Poznan", "Hi,\nQuote please: 2 pallets, net 1450 kg / gross 1610 kg, 120x80x120, Berlin to Poznan, pickup 18 March, DAP.\nThanks", null,
      { o: "Berlin", oc: "DE", d: "Poznań", dc: "PL", kg: 1610, pallets: 2, dims: "120x80x120", pickup: "2027-03-18", inco: "DAP", cargo: "general" }, "Freight is priced on gross weight, not net.", ["english", "units"]),
  ];

  // ---------- Synthetic pallet rate sheet (EUR) ----------
  const LANES = { "DE-DE": [145, 118, 96, 78], "DE-AT": [190, 160, 132, 105], "DE-NL": [175, 148, 120, 98], "NL-DE": [170, 144, 118, 95], "DE-PL": [160, 134, 110, 88], "IT-DE": [235, 198, 165, 132], "DE-FR": [210, 178, 146, 118], "DE-CH": [220, 186, 154, 124] };
  const BANDS = ["1-2", "3-5", "6-10", "11+"], RULES = { heavyKg: 800, heavy: 22, overH: 180, over: 35, adr: 0.18, temp: 0.25, express: 0.30, customs: { "DE-CH": 95 }, min: 180 };
  const ALIAS = { munich: "munchen", vienna: "wien", cologne: "koln", milan: "milano", mailand: "milano", posen: "poznan", zurich: "zurich", frankfurt: "frankfurt am main", "frankfurt/main": "frankfurt am main" };
  const norm = (s) => String(s == null ? "" : s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  const city = (s) => ALIAS[norm(s)] || norm(s);
  const dims = (s) => (s == null ? null : String(s).toLowerCase().split(/\s*[x×]\s*/).map(Number));
  const day = (s) => new Date(s + "T00:00:00Z"), DOW = (s) => day(s).getUTCDay();
  function nextWorkingDay(s) { const t = day(s); do t.setUTCDate(t.getUTCDate() + 1); while (t.getUTCDay() === 0 || t.getUTCDay() === 6); return t.toISOString().slice(0, 10); }
  function quote(x, sent) {
    const need = ["oc", "dc", "kg", "pallets", "dims", "pickup", "cargo"].filter((k) => x[k] == null || x[k] === "" || (typeof x[k] === "number" && isNaN(x[k])));
    if (need.length) return { held: "missing " + need.join(", ") };
    if (x.pickup < sent) return { held: "pickup date " + x.pickup + " is before the email was sent" };
    const lane = `${String(x.oc).toUpperCase()}-${String(x.dc).toUpperCase()}`, r = LANES[lane]; if (!r) return { held: "no rate for lane " + lane };
    const [L, W, H] = dims(x.dims); if ([L, W, H].some((v) => !(v > 0))) return { held: "unreadable dimensions" };
    const per = L * W > 9600 ? 1.25 : 1, places = x.pallets * per; const band = places <= 2 ? 0 : places <= 5 ? 1 : places <= 10 ? 2 : 3;
    const lines = [[`${x.pallets} pallet${x.pallets > 1 ? "s" : ""} × ${per} place = ${places} places at €${r[band]} (band ${BANDS[band]})`, places * r[band]]];
    if (x.kg / x.pallets > RULES.heavyKg) lines.push([`heavy pallets (${Math.round(x.kg / x.pallets)} kg each > ${RULES.heavyKg})`, x.pallets * RULES.heavy]);
    if (H > RULES.overH) lines.push([`over-height (${H} cm > ${RULES.overH})`, x.pallets * RULES.over]);
    let freight = lines.reduce((s, l) => s + l[1], 0);
    const c = norm(x.cargo); const sur = c === "adr" ? RULES.adr : c === "temperature-controlled" ? RULES.temp : 0;
    if (sur) { lines.push([`${x.cargo} surcharge ${sur * 100}%`, freight * sur]); freight *= 1 + sur; }
    const exp = x.pickup <= nextWorkingDay(sent); if (exp) { lines.push([`express: pickup ${x.pickup} is by the next working day after ${sent}, +${RULES.express * 100}%`, freight * RULES.express]); freight *= 1 + RULES.express; }
    if (RULES.customs[lane]) { lines.push([`customs fee ${lane}`, RULES.customs[lane]]); freight += RULES.customs[lane]; }
    if (freight < RULES.min) { lines.push([`minimum charge €${RULES.min}`, RULES.min - freight]); freight = RULES.min; }
    return { eur: Math.round(freight * 100) / 100, lane, lines };
  }

  // ---------- Field scoring ----------
  const FIELDS = [
    { k: "o", label: "Origin", cmp: (a, b, e, g) => city(a) === city(b) && norm(e.oc) === norm(g.oc) },
    { k: "d", label: "Destination", cmp: (a, b, e, g) => city(a) === city(b) && norm(e.dc) === norm(g.dc) },
    { k: "kg", label: "Weight (kg)", cmp: (a, b) => typeof b === "number" && Math.abs(a - b) <= a * 0.01 },
    { k: "pallets", label: "Pallets", cmp: (a, b) => a === b },
    { k: "dims", label: "Dimensions (cm)", cmp: (a, b) => { const x = dims(a), y = dims(b); return !!y && y.length === 3 && x.every((v, i) => Math.abs(v - y[i]) <= 1); } },
    { k: "pickup", label: "Pickup date", cmp: (a, b) => a === b },
    { k: "inco", label: "Incoterm", cmp: (a, b) => norm(a) === norm(b) },
    { k: "cargo", label: "Cargo type", cmp: (a, b) => norm(a) === norm(b) },
  ];
  const show = (f, x) => f.k === "o" ? `${x.o ?? "?"} (${x.oc ?? "?"})` : f.k === "d" ? `${x.d ?? "?"} (${x.dc ?? "?"})` : x[f.k] == null ? "(nothing)" : String(x[f.k]);
  function score(out) {
    const rows = CASES.map((c) => {
      const g = c.gold, o = out[c.id] || {};
      const fields = FIELDS.map((f) => ({ f, ok: f.cmp(g[f.k], o[f.k], g, o) }));
      const qg = quote(g, c.sent), qo = quote(o, c.sent);
      let status = "right", cause = [];
      if (qo.held) status = "held";
      else if (Math.abs(qo.eur - qg.eur) > 0.5) {
        status = "wrong";
        cause = FIELDS.filter((f) => { const fix = { ...o }; if (f.k === "o" || f.k === "d") { fix[f.k] = g[f.k]; fix[f.k + "c"] = g[f.k + "c"]; } else fix[f.k] = g[f.k]; const q = quote(fix, c.sent); return !q.held && Math.abs(q.eur - qo.eur) > 0.5; }).map((f) => f.label);
      }
      return { c, o, fields, pass: fields.every((x) => x.ok), qg, qo, status, cause };
    });
    const perField = FIELDS.map((f, i) => ({ f, ok: rows.filter((r) => r.fields[i].ok).length }));
    return { rows, perField, pass: rows.filter((r) => r.pass).length, wrong: rows.filter((r) => r.status === "wrong").length, held: rows.filter((r) => r.status === "held").length, right: rows.filter((r) => r.status === "right").length, fieldErr: rows.filter((r) => !r.pass && r.status === "right").length };
  }

  // ---------- Two synthetic releases: the labels with realistic mistakes ----------
  const G = Object.fromEntries(CASES.map((c) => [c.id, { ...c.gold }]));
  const rel = (fix) => { const o = JSON.parse(JSON.stringify(G)); for (const [id, ch] of Object.entries(fix)) Object.assign(o[id], ch); return o; };
  const RELEASES = {
    "Release 1": rel({
      R02: { kg: 2640, dims: "48x40x60" }, R03: { kg: null, pallets: null, dims: null }, R04: { kg: 1.25 }, R05: { pickup: "2027-05-04" },
      R06: { o: "Mailand", oc: "DE", cargo: "general" }, R08: { pallets: 3, cargo: "general" }, R09: { pallets: 2, kg: 640 },
      R10: { kg: 450 }, R11: { pickup: "2026-03-22" }, R12: { dims: "1200x800x1600" }, R13: { pickup: "2027-03-08" }, R14: { kg: 1450 },
    }),
    "Release 2": rel({ R02: { pickup: "2027-10-03" }, R07: { kg: 9.2 }, R08: { cargo: "general" }, R11: { pickup: "2026-03-22" } }),
  };

  // ---------- UI ----------
  const $ = (id) => document.getElementById(id);
  const eur = (v) => "€" + v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let cur = "Release 2", last = null;
  const fmtDate = (s) => { if (!s || !/^\d{4}-\d\d-\d\d$/.test(s)) return s || "?"; const d = day(s); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) + " (" + ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][DOW(s)] + ")"; };
  const summary = (x) => `${esc(x.o ?? "?")} → ${esc(x.d ?? "?")} · ${esc(x.cargo ?? "?")} · ${esc(x.kg ?? "?")} kg / ${esc(x.pallets ?? "?")} pallets · ${esc(x.dims ?? "?")} · ${esc(fmtDate(x.pickup))} · ${esc(x.inco ?? "?")}`;
  function drawTabs() {
    $("fu-tabs").innerHTML = Object.keys(RELEASES).concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${n}">${n}</button>`).join("");
    $("fu-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; $("fu-json").value = JSON.stringify(cur === "Paste my own" ? Object.fromEntries(CASES.map((c) => [c.id, Object.fromEntries(Object.keys(c.gold).map((k) => [k, null]))])) : RELEASES[cur], null, 1); drawTabs(); run(); }));
  }
  function run() {
    let out; try { out = JSON.parse($("fu-json").value); $("fu-msg").textContent = ""; } catch (e) { $("fu-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(out); last = s;
    $("fu-stats").innerHTML = `<div class="card"><div class="label">RFQs with every field right</div><div class="stat">${s.pass}/${CASES.length}</div><div class="note">${s.fieldErr} more have a wrong field that does not change the price.</div></div>
      <div class="card"><div class="label">Quotes priced from a wrong extraction</div><div class="stat" style="color:${s.wrong ? "var(--bad)" : "var(--good)"}">${s.wrong}</div><div class="note">Price differs from the quote built on the labelled details.</div></div>
      <div class="card"><div class="label">Held for a person</div><div class="stat" style="color:${s.held ? "var(--warn)" : "var(--good)"}">${s.held}</div><div class="note">A field was missing or failed a sanity check, so no quote went out. Slower, but not wrong.</div></div>`;
    $("fu-fields").innerHTML = s.perField.map((p) => `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span>${p.f.label}</span><span class="mono">${p.ok}/${CASES.length}</span></div><div class="bar"><span style="width:${Math.round((100 * p.ok) / CASES.length)}%;background:${p.ok === CASES.length ? "var(--good)" : "var(--accent)"}"></span></div></div>`).join("");
    const tags = {}; s.rows.forEach((r) => r.c.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (r.pass) tags[t].ok++; }));
    $("fu-tags").innerHTML = Object.entries(tags).map(([t, v]) => `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span>${t}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${Math.round((100 * v.ok) / v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("");
    const base = cur !== "Release 1" ? score(RELEASES["Release 1"]) : null;
    $("fu-quotes").innerHTML = `<table><tr><th>RFQ</th><th>Quote from labelled details</th><th>Quote from this extraction</th><th>Status</th><th>Wrong fields</th></tr>${s.rows.map((r, i) => {
      const wrongF = r.fields.filter((x) => !x.ok).map((x) => `<div class="small"><b>${x.f.label}</b>: expected <span class="diff-add">${esc(show(x.f, r.c.gold))}</span> got <span class="diff-del">${esc(show(x.f, r.o))}</span></div>`).join("");
      const broke = base && base.rows[i].pass && !r.pass ? ' <span class="pill bad">newly broken</span>' : "";
      const st = r.status === "wrong" ? `<span class="pill bad">priced wrong</span><div class="note">${r.qo.eur > r.qg.eur ? "over" : "under"} by ${eur(Math.abs(r.qo.eur - r.qg.eur))}${r.cause.length ? "; caused by " + r.cause.join(", ") : ""}</div>` : r.status === "held" ? `<span class="pill warn">held</span><div class="note">${esc(r.qo.held)}</div>` : r.pass ? '<span class="pill good">right</span>' : '<span class="pill info">price right, field wrong</span>';
      return `<tr><td class="small"><b>${r.c.id}</b> ${r.c.lang}${broke}<br>${esc(r.c.subject)}</td><td class="mono">${eur(r.qg.eur)}</td><td class="mono">${r.qo.held ? "none" : eur(r.qo.eur)}</td><td class="small">${st}</td><td>${wrongF || '<span class="note small">none</span>'}</td></tr>`; }).join("")}</table>`;
    showCase();
  }
  function showCase() {
    const c = CASES.find((x) => x.id === $("fu-case").value) || CASES[0]; const r = last && last.rows.find((x) => x.c.id === c.id);
    const att = !c.att ? "" : c.att.kind === "pdf" ? `<div class="label" style="margin-top:10px">Attachment: ${esc(c.att.name)} (text layer)</div><pre style="margin:4px 0">${esc(c.att.text)}</pre>`
      : `<div class="label" style="margin-top:10px">Attachment: ${esc(c.att.name)}</div><div class="tablewrap"><table><tr>${c.att.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${c.att.rows.map((row) => `<tr>${row.map((v) => `<td class="mono small">${esc(v)}</td>`).join("")}</tr>`).join("")}</table></div>`;
    $("fu-email").innerHTML = `<div class="small note">From ${esc(c.from)} · sent ${esc(fmtDate(c.sent))} · ${c.lang === "DE" ? "German" : "English"}</div><div><b>${esc(c.subject)}</b></div><pre style="white-space:pre-wrap;margin:8px 0 0">${esc(c.body)}</pre>${att}`;
    const qg = r ? r.qg : quote(c.gold, c.sent);
    $("fu-summary").innerHTML = `<div class="label">Freight data summary: labelled</div><div class="small">${summary(c.gold)}</div>${r ? `<div class="label" style="margin-top:10px">Freight data summary: ${esc(cur)}</div><div class="small">${summary(r.o)}</div>` : ""}
      <div class="label" style="margin-top:12px">Quote from the labelled details (rate sheet below)</div>${qg.lines.map(([t, v]) => `<div class="row small" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono">${eur(v)}</span></div>`).join("")}<div class="row" style="justify-content:space-between;margin-top:4px"><b>Total</b><b class="mono">${eur(qg.eur)}</b></div>
      ${r && r.status === "wrong" ? `<div class="label" style="margin-top:12px">Quote from this extraction</div>${r.qo.lines.map(([t, v]) => `<div class="row small" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono">${eur(v)}</span></div>`).join("")}<div class="row" style="justify-content:space-between;margin-top:4px"><b>Total</b><b class="mono" style="color:var(--bad)">${eur(r.qo.eur)}</b></div>` : ""}
      <div class="note small" style="margin-top:10px">Why this case exists: ${esc(c.why)}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("fu-case").innerHTML = CASES.map((c) => `<option value="${c.id}">${c.id} · ${c.lang} · ${esc(c.subject)}</option>`).join("");
    $("fu-case").oninput = showCase;
    $("fu-go").onclick = run;
    $("fu-rates").innerHTML = `<table><tr><th>Lane</th>${BANDS.map((b) => `<th>€ per pallet place, ${b}</th>`).join("")}</tr>${Object.entries(LANES).map(([l, r]) => `<tr><td class="mono">${l}</td>${r.map((v) => `<td class="mono">${v}</td>`).join("")}</tr>`).join("")}</table><div class="note small" style="padding:8px 12px">A pallet wider than 120 × 80 counts as 1.25 places. Heavy pallet (over ${RULES.heavyKg} kg) +€${RULES.heavy} each; over-height (over ${RULES.overH} cm) +€${RULES.over} each; ADR +${RULES.adr * 100}%; temperature-controlled +${RULES.temp * 100}%; pickup by the next working day +${RULES.express * 100}%; customs DE-CH +€${RULES.customs["DE-CH"]}; minimum €${RULES.min}.</div>`;
    $("fu-json").value = JSON.stringify(RELEASES[cur], null, 1);
    drawTabs(); run();
  });
})();
