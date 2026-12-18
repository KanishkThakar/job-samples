/* Contract extraction test set (demo). Eight synthetic contracts in English, Slovak and Czech (service agreements,
   NDAs, leases, supply contracts) with annexes and amendments, labelled per field with the clause each answer comes
   from. A scorer compares any extraction version with the labels, derives the reminder date each version would set,
   and lists the clauses it misread. Parties and contracts are invented; the Slovak and Czech text was written for this
   demo and is not native-checked. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const norm = (s) => String(s == null ? "" : s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9.:]+/g, " ").trim();

  // ---- Contracts: [clause ref, text] ----
  const CONTRACTS = [
    { id: "C1", lang: "EN", type: "service agreement", title: "IT Support Services Agreement", clauses: [
      ["Parties", "This agreement is made between Novedra Systems Ltd (the Provider) and Brivano s.r.o. (the Customer)."],
      ["§2.1", "This agreement takes effect on 1 March 2025 and runs for an initial term of 24 months, ending on 28 February 2027."],
      ["§5.1", "The Customer shall pay a fixed fee of EUR 4,000 per month, excluding VAT."],
      ["§6.2", "The Provider shall deliver a monthly service report by the 5th working day of each month."],
      ["§6.3", "The Provider shall respond to priority 1 incidents within 2 hours."],
      ["§8.2", "This agreement renews automatically for successive 12-month periods unless either party gives at least 3 months' written notice before the end of the then-current term."],
      ["§12.3", "Either party may terminate this agreement for material breach on 30 days' written notice."]] },
    { id: "C2", lang: "SK", type: "NDA", title: "Zmluva o mlčanlivosti", clauses: [
      ["Zmluvné strany", "Táto zmluva sa uzatvára medzi spoločnosťami Kalvik s.r.o. a Tellura a.s."],
      ["čl. 2", "Zmluva nadobúda účinnosť dňa 15. 1. 2026 a uzatvára sa na dobu určitú do 14. 1. 2029."],
      ["čl. 4", "Prijímajúca strana je povinná chrániť dôverné informácie počas 5 rokov po skončení zmluvy."],
      ["čl. 6", "Za každé porušenie povinnosti mlčanlivosti je porušujúca strana povinná zaplatiť zmluvnú pokutu vo výške 10 000 EUR."],
      ["čl. 7", "Uplynutím doby, na ktorú bola uzatvorená, zmluva zaniká."]] },
    { id: "C3", lang: "CS", type: "lease", title: "Smlouva o nájmu nebytových prostor", clauses: [
      ["Smluvní strany", "Pronajímatel: Brivano s.r.o.; nájemce: Ordeco a.s."],
      ["čl. 3", "Nájem se sjednává na dobu určitou od 1. 7. 2025 do 30. 6. 2030."],
      ["čl. 4", "Nájemné činí 85 000 Kč měsíčně bez DPH."],
      ["čl. 5", "Nájemce je povinen hradit nájemné vždy do 15. dne kalendářního měsíce."],
      ["čl. 9", "Smluvní strany mohou smlouvu vypovědět z důvodů stanovených zákonem; výpovědní doba činí 3 měsíce."],
      ["Dodatek č. 1, čl. I", "Doba nájmu se prodlužuje do 30. 6. 2032. Ostatní ustanovení smlouvy zůstávají beze změny."]] },
    { id: "C4", lang: "EN", type: "supply contract", title: "Supply Agreement", clauses: [
      ["Parties", "This agreement is made between Halvorn Components GmbH (the Supplier) and Kalvik s.r.o. (the Buyer)."],
      ["§1", "Effective Date: 1 February 2026. Term: 12 months from the Effective Date."],
      ["§3", "Contract price: as set out in Annex 1. [Template note: insert the annual value, e.g. EUR 50,000.]"],
      ["§5", "The Supplier shall deliver within 10 working days of each purchase order."],
      ["Annex 1", "Price list. Estimated annual purchase volume: EUR 240,000, excluding VAT."],
      ["Annex 2, Art. 4", "This agreement renews for further periods of 12 months unless either party terminates it with 60 days' notice before expiry."]] },
    { id: "C5", lang: "SK", type: "service agreement", title: "Zmluva o poskytovaní upratovacích služieb", clauses: [
      ["Zmluvné strany", "Objednávateľ: Tellura a.s.; poskytovateľ: Servanta s.r.o."],
      ["čl. II", "Zmluva sa uzatvára na dobu neurčitú s účinnosťou od 1. 9. 2025."],
      ["čl. III", "Odmena za služby je 3 200 EUR mesačne bez DPH."],
      ["čl. IV", "Poskytovateľ je povinný vykonať upratovanie každý pracovný deň do 7:00."],
      ["čl. VIII", "Každá zmluvná strana môže zmluvu vypovedať; výpovedná lehota je 2 mesiace a začína plynúť prvým dňom mesiaca nasledujúceho po doručení výpovede."]] },
    { id: "C6", lang: "CS", type: "supply contract", title: "Rámcová kupní smlouva", clauses: [
      ["Smluvní strany", "Prodávající: Halvorn Components GmbH; kupující: Ordeco a.s."],
      ["čl. 2", "Smlouva je účinná od 1. 4. 2026 a uzavírá se na dobu 2 let, tj. do 31. 3. 2028."],
      ["čl. 4", "Předpokládaný roční objem odběru činí 1 200 000 Kč bez DPH."],
      ["čl. 5", "Prodávající je povinen dodat zboží do 14 dnů od doručení objednávky."],
      ["čl. 7.2", "Smlouva se automaticky prodlužuje vždy o 1 rok, pokud žádná ze smluvních stran nejpozději 6 měsíců před uplynutím doby jejího trvání písemně neoznámí, že na jejím prodloužení nemá zájem."],
      ["Dodatek č. 2, čl. I", "Lhůta podle čl. 7.2 se mění ze 6 měsíců na 3 měsíce."]] },
    { id: "C7", lang: "EN", type: "NDA", title: "Mutual Non-Disclosure Agreement", clauses: [
      ["Parties", "This agreement is made between Corvane Labs Ltd and Tellura a.s."],
      ["§1", "This agreement starts on 1 June 2026 and continues for 2 years."],
      ["§4", "On written request, the receiving party shall return or destroy all confidential information within 14 days."],
      ["§9", "After the initial period, this agreement renews automatically for 1-year periods unless a party gives 30 days' notice before the renewal date."]] },
    { id: "C8", lang: "SK", type: "lease", title: "Nájomná zmluva (sklad)", clauses: [
      ["Zmluvné strany", "Prenajímateľ: Kalvik s.r.o.; nájomca: Servanta s.r.o."],
      ["čl. 2", "Nájom sa dojednáva na dobu určitú od 1. 1. 2026 do 31. 12. 2028."],
      ["čl. 3", "Nájomné je 1 450 EUR mesačne. Nájomca zloží kauciu vo výške 4 350 EUR."],
      ["čl. 4", "Nájomca je povinný platiť nájomné do 10. dňa v mesiaci."],
      ["čl. 8", "Nájom sa po uplynutí dohodnutej doby automaticky nepredlžuje."],
      ["čl. 9", "Výpovedná lehota je 3 mesiace."]] },
  ];
  const LANG_NAME = { EN: "English", SK: "Slovak", CS: "Czech" };

  // ---- Labels: value plus the clause it comes from. Obligations match when every key word appears. ----
  const L = (v, src) => ({ v, src });
  const OB = (keys, src) => ({ keys, src });
  const GOLD = {
    C1: { parties: L(["Novedra Systems Ltd", "Brivano s.r.o."], "Parties"), effective_date: L("2025-03-01", "§2.1"), end_date: L("2027-02-28", "§2.1"), value: L({ amount: 4000, currency: "EUR", per: "month" }, "§5.1"), auto_renewal: L(true, "§8.2"), notice: L("3 months", "§8.2"), obligations: [OB(["report", "5"], "§6.2"), OB(["priority 1", "2 hours"], "§6.3")] },
    C2: { parties: L(["Kalvik s.r.o.", "Tellura a.s."], "Zmluvné strany"), effective_date: L("2026-01-15", "čl. 2"), end_date: L("2029-01-14", "čl. 2"), value: L(null, "none stated"), auto_renewal: L(false, "čl. 7"), notice: L("none", "none stated"), obligations: [OB(["confidential", "5 years"], "čl. 4")] },
    C3: { parties: L(["Brivano s.r.o.", "Ordeco a.s."], "Smluvní strany"), effective_date: L("2025-07-01", "čl. 3"), end_date: L("2032-06-30", "Dodatek č. 1, čl. I"), value: L({ amount: 85000, currency: "CZK", per: "month" }, "čl. 4"), auto_renewal: L(false, "čl. 3"), notice: L("3 months", "čl. 9"), obligations: [OB(["rent", "15"], "čl. 5")] },
    C4: { parties: L(["Halvorn Components GmbH", "Kalvik s.r.o."], "Parties"), effective_date: L("2026-02-01", "§1"), end_date: L("2027-01-31", "§1"), value: L({ amount: 240000, currency: "EUR", per: "year" }, "Annex 1"), auto_renewal: L(true, "Annex 2, Art. 4"), notice: L("60 days", "Annex 2, Art. 4"), obligations: [OB(["deliver", "10 working days"], "§5")] },
    C5: { parties: L(["Tellura a.s.", "Servanta s.r.o."], "Zmluvné strany"), effective_date: L("2025-09-01", "čl. II"), end_date: L("none", "čl. II"), value: L({ amount: 3200, currency: "EUR", per: "month" }, "čl. III"), auto_renewal: L(false, "čl. II"), notice: L("2 months", "čl. VIII"), obligations: [OB(["clean", "7:00"], "čl. IV")] },
    C6: { parties: L(["Halvorn Components GmbH", "Ordeco a.s."], "Smluvní strany"), effective_date: L("2026-04-01", "čl. 2"), end_date: L("2028-03-31", "čl. 2"), value: L({ amount: 1200000, currency: "CZK", per: "year" }, "čl. 4"), auto_renewal: L(true, "čl. 7.2"), notice: L("3 months", "Dodatek č. 2, čl. I"), obligations: [OB(["deliver", "14 days"], "čl. 5")] },
    C7: { parties: L(["Corvane Labs Ltd", "Tellura a.s."], "Parties"), effective_date: L("2026-06-01", "§1"), end_date: L("2028-05-31", "§1"), value: L(null, "none stated"), auto_renewal: L(true, "§9"), notice: L("30 days", "§9"), obligations: [OB(["return", "destroy", "14 days"], "§4")] },
    C8: { parties: L(["Kalvik s.r.o.", "Servanta s.r.o."], "Zmluvné strany"), effective_date: L("2026-01-01", "čl. 2"), end_date: L("2028-12-31", "čl. 2"), value: L({ amount: 1450, currency: "EUR", per: "month" }, "čl. 3"), auto_renewal: L(false, "čl. 8"), notice: L("3 months", "čl. 9"), obligations: [OB(["rent", "10"], "čl. 4")] },
  };
  const FIELDS = [["parties", "Parties"], ["effective_date", "Effective date"], ["end_date", "End of current term"], ["value", "Contract value"], ["auto_renewal", "Auto-renewal"], ["notice", "Notice period"], ["obligations", "Key obligations"], ["reminder", "Reminder date (derived)"]];

  // ---- Reminder the repository would set, derived from the extracted fields ----
  const dim = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const addMonths = (s, n) => { const [y, m, d] = s.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return iso(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), Math.min(d, dim(t.getUTCFullYear(), t.getUTCMonth())))); };
  const addDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); return iso(Date.UTC(y, m - 1, d + n)); };
  const parseNotice = (s) => { const m = String(s || "").toLowerCase().match(/(\d+)\s*(day|month|year)/); return m ? { n: +m[1], u: m[2] } : null; };
  function reminder(f) {
    const end = f.end_date; if (!end || end === "none" || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return { date: "none", why: "no fixed end date" };
    const nt = parseNotice(f.notice);
    if (f.auto_renewal === true && nt) return { date: nt.u === "day" ? addDays(end, -nt.n) : addMonths(end, -(nt.u === "year" ? 12 * nt.n : nt.n)), why: `last day to give ${f.notice} of notice before the term renews` };
    return { date: end, why: f.auto_renewal ? "expiry, as no usable notice period was found" : "expiry, no auto-renewal" };
  }
  const goldFlat = (id) => { const g = GOLD[id]; const f = Object.fromEntries(Object.entries(g).map(([k, x]) => [k, Array.isArray(x) ? x : x.v])); return f; };

  // ---- Two synthetic extraction versions. Each field: {v, src} (src = the clause the model says it read). ----
  const asRelease = (id) => { const g = GOLD[id]; const o = {}; for (const [k, x] of Object.entries(g)) o[k] = k === "obligations" ? { v: x.map((ob) => obText[id][g.obligations.indexOf(ob)]), src: x.map((ob) => ob.src).join("; ") } : { v: x.v, src: x.src }; return o; };
  const obText = {
    C1: ["Monthly service report by the 5th working day", "Respond to priority 1 incidents within 2 hours"], C2: ["Protect confidential information for 5 years after the end of the contract"],
    C3: ["Pay rent by the 15th day of each month"], C4: ["Deliver within 10 working days of each purchase order"], C5: ["Clean every working day by 7:00"],
    C6: ["Deliver goods within 14 days of receiving an order"], C7: ["Return or destroy confidential information within 14 days of a written request"], C8: ["Pay rent by the 10th day of the month"],
  };
  const V1 = Object.fromEntries(CONTRACTS.map((c) => [c.id, asRelease(c.id)]));
  Object.assign(V1.C1, { notice: { v: "30 days", src: "§12.3" } });
  Object.assign(V1.C2, { value: { v: { amount: 10000, currency: "EUR", per: "total" }, src: "čl. 6" } });
  Object.assign(V1.C3, { end_date: { v: "2030-06-30", src: "čl. 3" } });
  Object.assign(V1.C4, { value: { v: { amount: 50000, currency: "EUR", per: "year" }, src: "§3" }, auto_renewal: { v: false, src: "§1" }, notice: { v: "none", src: "§1" } });
  Object.assign(V1.C6, { notice: { v: "6 months", src: "čl. 7.2" } });
  Object.assign(V1.C7, { obligations: { v: [], src: "" } });
  const V2 = Object.fromEntries(CONTRACTS.map((c) => [c.id, asRelease(c.id)]));
  Object.assign(V2.C3, { end_date: { v: "2030-06-30", src: "čl. 3" } });
  Object.assign(V2.C8, { auto_renewal: { v: true, src: "čl. 8" } });
  const RELEASES = { "Extraction v1 (synthetic)": V1, "Extraction v2 (synthetic)": V2 };

  // ---- Scoring ----
  const fmt = (k, v) => {
    if (v === undefined) return "(nothing)"; if (v === null) return "none";
    if (k === "value") return v && typeof v === "object" ? `${Number(v.amount).toLocaleString("en-US")} ${v.currency}${v.per && v.per !== "total" ? " per " + v.per : " total"}` : String(v);
    if (k === "auto_renewal") return v === true ? "yes" : v === false ? "no" : String(v);
    if (Array.isArray(v)) return v.length ? v.join("; ") : "(none)";
    return String(v);
  };
  function cmpField(k, gold, got) {
    if (k === "obligations") {
      const list = Array.isArray(got) ? got.map(norm) : [];
      const miss = gold.filter((ob) => !list.some((t) => ob.keys.every((kw) => t.includes(norm(kw)))));
      return { ok: !miss.length, why: miss.length ? `missed: ${miss.map((m) => m.keys.join(" + ") + " (" + m.src + ")").join(", ")}` : "" };
    }
    if (k === "parties") { const A = new Set((gold || []).map(norm)), B = new Set((Array.isArray(got) ? got : []).map(norm)); const miss = [...A].filter((x) => !B.has(x)), extra = [...B].filter((x) => !A.has(x)); return { ok: !miss.length && !extra.length, why: [miss.length ? "missing " + miss.join(", ") : "", extra.length ? "extra " + extra.join(", ") : ""].filter(Boolean).join("; ") }; }
    if (k === "value") { const ok = gold === null ? got === null || got === undefined || got === "none" : !!got && typeof got === "object" && Math.abs(+got.amount - gold.amount) < 0.005 && norm(got.currency) === norm(gold.currency) && norm(got.per) === norm(gold.per); return { ok, why: ok ? "" : gold === null ? "the contract states no value" : "different amount, currency or period" }; }
    if (k === "notice") { const a = parseNotice(gold), b = parseNotice(got); const ok = (!a && !b) || (a && b && a.n === b.n && a.u === b.u); return { ok, why: ok ? "" : "different notice period" }; }
    const ok = String(gold) === String(got); return { ok, why: ok ? "" : "different value" };
  }
  function score(rel) {
    const rows = CONTRACTS.map((c) => {
      const g = GOLD[c.id], o = rel[c.id] || {}, gf = goldFlat(c.id); const of = Object.fromEntries(Object.entries(o).map(([k, x]) => [k, x && typeof x === "object" && "v" in x ? x.v : x]));
      const fields = FIELDS.filter(([k]) => k !== "reminder").map(([k, label]) => ({ k, label, gold: k === "obligations" ? g.obligations : g[k].v, got: of[k], gsrc: k === "obligations" ? g.obligations.map((x) => x.src).join("; ") : g[k].src, osrc: o[k] && o[k].src, ...cmpField(k, k === "obligations" ? g.obligations : g[k].v, of[k]) }));
      const rg = reminder(gf), ro = reminder(of);
      fields.push({ k: "reminder", label: "Reminder date (derived)", gold: rg.date, got: ro.date, gwhy: rg.why, owhy: ro.why, ok: rg.date === ro.date, why: rg.date === ro.date ? "" : `would remind on ${ro.date} (${ro.why}) instead of ${rg.date} (${rg.why})` });
      return { c, fields, pass: fields.every((f) => f.ok), critical: !fields[fields.length - 1].ok, missing: !rel[c.id] };
    });
    const perField = FIELDS.map(([k, label]) => ({ k, label, ok: rows.filter((r) => r.fields.find((f) => f.k === k).ok).length, n: rows.length }));
    const group = (key) => { const m = {}; rows.forEach((r) => { const t = r.c[key]; m[t] = m[t] || { n: 0, ok: 0 }; m[t].n++; if (r.pass) m[t].ok++; }); return m; };
    return { rows, perField, byLang: group("lang"), byType: group("type"), pass: rows.filter((r) => r.pass).length, critical: rows.filter((r) => r.critical).length };
  }

  // ---- UI ----
  const $ = (id) => document.getElementById(id);
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const bar = (label, ok, n, good) => `<div style="margin:7px 0"><div class="row small" style="justify-content:space-between"><span>${label}</span><span class="mono">${ok}/${n}</span></div><div class="bar"><span style="width:${pct(ok, n)}%;background:${ok === n ? "var(--good)" : good}"></span></div></div>`;
  function boot() {
    const names = Object.keys(RELEASES); let cur = names[names.length - 1], view = "C1", last = null;
    const clauseText = (cid, ref) => { const c = CONTRACTS.find((x) => x.id === cid); const cl = c && c.clauses.find((x) => x[0] === ref); return cl ? cl[1] : ""; };
    function tabs() {
      $("cq-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${cur === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
      $("cq-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; $("cq-ta").value = JSON.stringify(cur === "__own" ? Object.fromEntries(CONTRACTS.map((c) => [c.id, Object.fromEntries(FIELDS.filter(([k]) => k !== "reminder").map(([k]) => [k, { v: null, src: "" }]))])) : RELEASES[cur], null, 1); tabs(); run(); }));
    }
    function run() {
      let rel; try { rel = JSON.parse($("cq-ta").value); $("cq-msg").textContent = ""; } catch (e) { $("cq-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
      const s = score(rel); last = s; const base = cur !== names[0] ? score(RELEASES[names[0]]) : null;
      const broke = base ? s.rows.filter((r, i) => !r.pass && base.rows[i].pass) : [], fixed = base ? s.rows.filter((r, i) => r.pass && !base.rows[i].pass) : [];
      $("cq-stats").innerHTML = `<div class="card"><div class="label">Contracts fully right</div><div class="stat">${s.pass}/${s.rows.length}</div><div class="note">all ${FIELDS.length} fields, the derived reminder included</div></div>
        <div class="card"><div class="label">Wrong reminder dates</div><div class="stat" style="color:${s.critical ? "var(--bad)" : "var(--good)"}">${s.critical}</div><div class="note">renewal or expiry reminders this version would set on the wrong day</div></div>
        <div class="card"><div class="label">${base ? "Against " + esc(names[0]) : "Baseline"}</div>${base ? `<div class="stat" style="color:${broke.length ? "var(--bad)" : "var(--good)"}">${broke.length} newly wrong</div><div class="note">${fixed.length} contracts fixed${broke.length ? " · newly wrong: " + broke.map((r) => r.c.id).join(", ") : ""}</div>` : '<div class="note">Pick v2 or paste your own to compare with v1.</div>'}</div>`;
      $("cq-bars").innerHTML = `<div class="card"><div class="label">Accuracy by field</div>${s.perField.map((p) => bar(esc(p.label) + (p.k === "reminder" ? ' <span class="pill bad">critical</span>' : ""), p.ok, p.n, "var(--accent)")).join("")}</div>
        <div class="card"><div class="label">Contracts fully right, by language and type</div>${Object.entries(s.byLang).map(([k, v]) => bar(LANG_NAME[k], v.ok, v.n, "var(--warn)")).join("")}<div style="height:8px"></div>${Object.entries(s.byType).map(([k, v]) => bar(esc(k), v.ok, v.n, "var(--warn)")).join("")}</div>`;
      const mis = s.rows.flatMap((r) => r.fields.filter((f) => !f.ok && f.k !== "reminder").map((f) => ({ r, f })));
      $("cq-mis").innerHTML = mis.length ? mis.map(({ r, f }) => {
        const rf = r.fields.find((x) => x.k === "reminder"); const gq = f.k === "obligations" ? "" : clauseText(r.c.id, f.gsrc), oq = f.osrc ? clauseText(r.c.id, f.osrc) : "";
        return `<div class="case fail"><div class="meta">${r.c.id} · ${LANG_NAME[r.c.lang]} ${esc(r.c.type)} · ${esc(r.c.title)} ${r.critical ? '<span class="pill bad">wrong reminder</span>' : ""} ${base && base.rows[s.rows.indexOf(r)].pass ? '<span class="pill bad">newly wrong</span>' : ""}</div>
          <div><b>${esc(f.label)}</b>: expected <span class="diff-add">${esc(fmt(f.k, f.k === "obligations" ? f.gold.map((o) => o.keys.join(" + ")) : f.gold))}</span> from <span class="mono small">${esc(f.gsrc)}</span>, got <span class="diff-del">${esc(fmt(f.k, f.got))}</span>${f.osrc ? ` from <span class="mono small">${esc(f.osrc)}</span>` : ""}. <span class="note">${esc(f.why)}</span></div>
          ${f.osrc && f.osrc !== f.gsrc && oq ? `<div class="small" style="margin-top:4px">Clause it read, ${esc(f.osrc)}: <i>${esc(oq)}</i></div>` : ""}${gq ? `<div class="small">Clause that answers it, ${esc(f.gsrc)}: <i>${esc(gq)}</i></div>` : ""}
          ${r.critical && ["end_date", "auto_renewal", "notice"].includes(f.k) ? `<div class="small" style="margin-top:4px"><span class="pill bad">reminder</span> ${esc(rf.why)}</div>` : ""}</div>`; }).join("")
        : '<p><span class="pill good">no misreads</span> Every field of every contract matches the labels.</p>';
      $("cq-sel").innerHTML = CONTRACTS.map((c) => `<option value="${c.id}"${c.id === view ? " selected" : ""}>${c.id} · ${LANG_NAME[c.lang]} · ${esc(c.type)} · ${esc(c.title)}</option>`).join("");
      showContract();
    }
    function showContract() {
      if (!last) return; const r = last.rows.find((x) => x.c.id === view); const c = r.c;
      const goldRefs = new Set(r.fields.flatMap((f) => String(f.gsrc || "").split("; "))), badRefs = new Set(r.fields.filter((f) => !f.ok && f.osrc && f.osrc !== f.gsrc).map((f) => f.osrc));
      $("cq-doc").innerHTML = `<div class="cq-doc"><div class="cq-title">${esc(c.title)}</div>${c.clauses.map(([ref, t]) => `<div class="cq-cl${badRefs.has(ref) ? " bad" : goldRefs.has(ref) ? " gold" : ""}"><span class="mono small">${esc(ref)}</span> ${esc(t)}</div>`).join("")}</div>
        <div class="note small" style="margin-top:6px"><span class="pill good">green</span> clauses that hold a labelled answer · <span class="pill bad">red</span> clauses this version read a wrong answer from</div>`;
      $("cq-sheet").innerHTML = `<div class="tablewrap"><table><tr><th>Field</th><th>Label (clause)</th><th>This version</th></tr>${r.fields.map((f) => `<tr><td class="small"><b>${esc(f.label)}</b></td><td class="small">${esc(fmt(f.k, f.k === "obligations" ? f.gold.map((o) => o.keys.join(" + ")) : f.gold))}<div class="note small">${esc(f.k === "reminder" ? f.gwhy : f.gsrc)}</div></td><td class="small">${f.ok ? '<span class="pill good">right</span> ' : '<span class="pill bad">wrong</span> '}${esc(fmt(f.k, f.got))}${f.k === "reminder" ? `<div class="note small">${esc(f.owhy)}</div>` : f.osrc ? `<div class="note small">${esc(f.osrc)}</div>` : ""}</td></tr>`).join("")}</table></div>`;
    }
    $("cq-sel").onchange = () => { view = $("cq-sel").value; showContract(); };
    $("cq-go").onclick = run;
    $("cq-csv").onclick = () => { if (!last) return; const q = (v) => `"${String(v).replace(/"/g, '""')}"`; const lines = [["contract", "language", "type", "field", "expected", "expected_clause", "got", "got_clause", "ok"].join(",")]; last.rows.forEach((r) => r.fields.forEach((f) => lines.push([r.c.id, r.c.lang, r.c.type, f.k, fmt(f.k, f.k === "obligations" ? f.gold.map((o) => o.keys.join(" + ")) : f.gold), f.gsrc || "", fmt(f.k, f.got), f.osrc || "", f.ok].map(q).join(",")))); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = "contract-extraction-report.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    $("cq-ta").value = JSON.stringify(RELEASES[cur], null, 1); tabs(); run();
  }
  window.addEventListener("DOMContentLoaded", boot);
})();
