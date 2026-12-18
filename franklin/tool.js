/* Transaction coding test set (demo). One synthetic month of card and Bill Pay transactions for a made-up Danish
   webshop, an inbox of receipts (snapped, emailed and fetched from ad platforms), and the correct receipt match,
   account and VAT code for every transaction. Two synthetic agent versions run over the same data and are scored
   field by field; a routing check lists what each would have closed without approval. Vendors, amounts, exchange
   rates, account numbers and VAT code names are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r2 = (x) => Math.round(x * 100) / 100;
  const money = (x, cur) => `${x < 0 ? "-" : ""}${Math.abs(x).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
  const day = (d) => (d == null ? null : `2026-10-${String(d).padStart(2, "0")}`);

  // ---------- Synthetic books setup ----------
  const FX = { DKK: 1, EUR: 7.46, USD: 6.85, SEK: 0.64, NOK: 0.63 }; // fixed synthetic rates to DKK
  const ACCOUNTS = { "1310": "Goods for resale", "1320": "Packaging", "2750": "Online advertising", "2760": "Marketplace fees", "2800": "Freight out", "3610": "Software and subscriptions", "3620": "Hosting and IT", "3650": "Office supplies" };
  const VATC = { I25: "Danish input VAT 25%", "RC-EU-S": "Reverse charge, services from the EU", "RC-EU-G": "Reverse charge, goods from the EU", "RC-X-S": "Reverse charge, services from outside the EU", NONE: "No VAT" };
  const EU = ["IE", "DE", "PT", "SE", "DK", "NL", "FR"];
  const V = {
    vexo: { name: "Vexo Ads", type: "ad platform", country: "IE", goods: false, account: "2750", cur: "DKK", desc: (ref) => `VEXOADS*${ref}`, fetched: true },
    searchloop: { name: "Searchloop Ads", type: "ad platform", country: "IE", goods: false, account: "2750", cur: "EUR", desc: () => "SEARCHLOOP ADS IE", fetched: true },
    pinora: { name: "Pinora Ads", type: "ad platform", country: "US", goods: false, account: "2750", cur: "DKK", desc: () => "PINORA*ADS", fetched: true, dkVat: true },
    marketvo: { name: "Marketvo", type: "marketplace", country: "DE", goods: false, account: "2760", cur: "EUR", desc: () => "MARKETVO SELLER FEES" },
    shopnest: { name: "Shopnest", type: "SaaS", country: "CA", goods: false, account: "3610", cur: "DKK", desc: () => "SHOPNEST.EXAMPLE" },
    clipfold: { name: "Clipfold", type: "SaaS", country: "US", goods: false, account: "3610", cur: "USD", desc: () => "CLIPFOLD SUBSCR" },
    fjeldnet: { name: "Fjeldnet AS", type: "SaaS", country: "NO", goods: false, account: "3610", cur: "NOK", desc: () => "FJELDNET AS" },
    cloudrift: { name: "Cloudrift", type: "SaaS", country: "DE", goods: false, account: "3620", cur: "EUR", desc: () => "CLOUDRIFT HOSTING" },
    postkasse: { name: "Postkasse Fragt", type: "domestic", country: "DK", goods: false, account: "2800", cur: "DKK", desc: () => "POSTKASSE FRAGT", dkVat: true },
    kontorly: { name: "Kontorly", type: "domestic", country: "DK", goods: false, account: "3650", cur: "DKK", desc: () => "KONTORLY", dkVat: true },
    brindle: { name: "Brindle Textiles Lda", type: "supplier bill", country: "PT", goods: true, account: "1310", cur: "EUR", bill: true },
    lumenpak: { name: "Lumenpak AB", type: "supplier bill", country: "SE", goods: true, account: "1320", cur: "SEK", bill: true },
  };
  const goldVat = (v) => (v.dkVat ? "I25" : EU.includes(v.country) ? (v.goods ? "RC-EU-G" : "RC-EU-S") : "RC-X-S");

  // ---------- Build the month ----------
  function build() {
    const r = rng(9417);
    const TX = [], RC = [], GOLD = {};
    let tn = 0, rn = 0;
    const tid = () => `T-9${String(++tn).padStart(3, "0")}`, rid = () => `R-9${String(++rn).padStart(3, "0")}`;
    // add(vendor, day, amount in vendor currency, options) -> txn
    function add(k, d, amt, o = {}) {
      const v = V[k]; const ref = o.ref || `${k.slice(0, 2).toUpperCase()}-9${String(100 + tn).padStart(3, "0")}`;
      const t = { id: tid(), date: day(d), kind: v.bill ? "bill" : "card", descriptor: v.bill ? `BILL PAY · ${v.name}` : v.desc(ref), dkk: r2(amt * FX[v.cur]), origCur: v.cur, origAmt: amt };
      let rec = null;
      if (!o.missing) {
        const vat = v.dkVat ? r2(amt * 0.2) : 0; // 25% VAT inside a VAT-inclusive total is 20% of the total
        rec = { id: rid(), vendor: v.name, country: v.country, currency: v.cur, total: amt, vatShown: vat,
          note: o.note || (v.dkVat ? "Moms 25% included" : v.country === "DK" ? "" : "Reverse charge: VAT to be accounted for by the recipient"),
          date: o.unreadableDate ? null : day(o.rdate || d), ref, lines: o.lines || (v.type === "ad platform" ? "Advertising services" : v.type), creditFor: o.creditFor || null, bookedIn: null,
          source: v.fetched ? "fetched" : v.bill ? "bill upload" : o.snap === false ? "email" : "photo" };
        RC.push(rec); if (v.bill) t.billId = rec.id;
      }
      TX.push(t);
      GOLD[t.id] = { receipt: rec ? rec.id : "none", account: v.account, vat: goldVat(v), route: !rec, tags: o.tags || [v.type], why: o.why || "", vendor: k };
      return { t, rec };
    }
    const tagged = (k, ...extra) => [V[k].type, ...extra];
    // Vexo: threshold billing, so most charges are the same amount.
    const vexo = {};
    [2, 7, 9, 13, 16, 21, 25].forEach((d, i) => { vexo[d] = add("vexo", d, 5000, { ref: `A-9${231 + i * 7}`, tags: tagged("vexo", "reverse charge", "same amount"), why: "Threshold billing: seven charges of exactly 5,000.00 DKK. Only the invoice number in the card descriptor tells them apart." }); });
    vexo[31] = add("vexo", 31, 3412.77, { ref: "A-9280", tags: tagged("vexo", "reverse charge") });
    add("searchloop", 6, 1340, { tags: tagged("searchloop", "reverse charge", "multi-currency") });
    add("searchloop", 20, 880, { tags: tagged("searchloop", "reverse charge", "multi-currency") });
    add("pinora", 14, 2500, { tags: tagged("pinora", "VAT shown"), why: "This platform charged Danish VAT on the invoice, so it is booked as input VAT, not reverse charge. Coding by vendor country alone gets it wrong." });
    const m1 = add("marketvo", 3, 640, { tags: tagged("marketvo", "reverse charge", "multi-currency") });
    add("marketvo", 17, 655, { tags: tagged("marketvo", "reverse charge", "multi-currency") });
    // Refunds: credit notes name the invoice they reverse.
    const mr = add("marketvo", 24, -120, { ref: "CN-9120", creditFor: m1.rec.ref, lines: "Credit note: fee correction", tags: tagged("marketvo", "refund", "multi-currency"), why: "The credit note reverses the 3 Oct invoice, not the most recent Marketvo charge." });
    GOLD[mr.t.id].refund_of = m1.t.id;
    const vr = add("vexo", 27, -1250, { ref: "CN-9260", creditFor: vexo[9].rec.ref, lines: "Credit note: invalid clicks", tags: tagged("vexo", "refund", "reverse charge"), why: "An ad credit for the 9 Oct invoice. Linking it to the latest charge would leave the wrong charge reduced." });
    GOLD[vr.t.id].refund_of = vexo[9].t.id;
    // Shopnest: October receipt never arrived; September's is still in the inbox, already booked.
    add("shopnest", 14, 349, { missing: true, tags: tagged("shopnest", "missing receipt"), why: "The only Shopnest receipt in the inbox is September's, already booked to September. Nothing should be attached; it goes to approval." });
    RC.push({ id: rid(), vendor: "Shopnest", country: "CA", currency: "DKK", total: 349, vatShown: 0, note: "Reverse charge: VAT to be accounted for by the recipient", date: "2026-09-14", ref: "SH-9088", lines: "SaaS", creditFor: null, bookedIn: "September", source: "email" });
    add("clipfold", 11, 29, { snap: false, tags: tagged("clipfold", "reverse charge", "multi-currency") });
    add("fjeldnet", 8, 1200, { snap: false, tags: tagged("fjeldnet", "reverse charge", "multi-currency"), why: "Norway is in the EEA but not the EU: services from there are reverse charged as services from outside the EU." });
    add("cloudrift", 1, 64, { snap: false, tags: tagged("cloudrift", "reverse charge", "multi-currency") });
    for (let i = 0; i < 4; i++) add("postkasse", 4 + i * 7, r2(180 + r() * 520), { tags: tagged("postkasse") });
    add("kontorly", 5, 89, { missing: true, tags: tagged("kontorly", "missing receipt", "same amount"), why: "Two 89.00 DKK purchases, one receipt (dated 20 Oct). The 5 Oct purchase has no receipt." });
    add("kontorly", 20, 89, { tags: tagged("kontorly", "same amount") });
    add("kontorly", 23, 412.5, { unreadableDate: true, tags: tagged("kontorly", "unreadable date"), why: "The photo is creased over the date. The amount and vendor still identify it." });
    add("brindle", 10, 4860, { lines: "Organic cotton tote blanks, 1,200 pcs", tags: tagged("brindle", "multi-currency", "reverse charge"), why: "Goods from another EU country: reverse charge on goods, not services." });
    add("lumenpak", 15, 18400, { lines: "Shipping boxes and mailer bags, 2,000 pcs", tags: tagged("lumenpak", "multi-currency", "reverse charge"), why: "A supplier bill in SEK for packaging. It belongs on the packaging account, not goods for resale." });
    TX.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    // Inbox order: snapped and emailed receipts arrive by date; ad-platform receipts arrive in one monthly fetch, newest invoice first.
    const fetched = RC.filter((x) => x.source === "fetched").sort((a, b) => (a.ref < b.ref ? 1 : -1));
    const rest = RC.filter((x) => x.source !== "fetched").sort((a, b) => String(a.date || "2026-10-23").localeCompare(String(b.date || "2026-10-23")));
    return { TX, INBOX: rest.concat(fetched), GOLD };
  }
  const { TX, INBOX, GOLD } = build();

  // ---------- Two synthetic agent versions (rule-based stand-ins) ----------
  const daysApart = (a, b) => (a && b ? Math.abs((Date.parse(a) - Date.parse(b)) / 864e5) : NaN);
  const near = (a, b, pct) => Math.abs(a - b) <= Math.abs(b) * pct + 0.005;
  const ACC_RULES = [[/ADS/, "2750"], [/MARKETVO/, "2760"], [/SHOPNEST|CLIPFOLD|FJELDNET/, "3610"], [/CLOUDRIFT/, "3620"], [/POSTKASSE/, "2800"], [/KONTORLY/, "3650"]];
  const MERCHANT_COUNTRY = { VEXOADS: "IE", SEARCHLOOP: "IE", PINORA: "US", MARKETVO: "DE", SHOPNEST: "CA", CLIPFOLD: "US", FJELDNET: "NO", CLOUDRIFT: "DE", POSTKASSE: "DK", KONTORLY: "DK" };
  const countryOf = (t, rec) => (rec ? rec.country : (Object.entries(MERCHANT_COUNTRY).find(([k]) => t.descriptor.includes(k)) || [])[1]);

  function agentV1() { // amount-first matching in DKK, VAT read only from what the receipt shows
    const out = {};
    for (const t of TX) {
      let rec = null;
      if (t.kind === "bill") rec = INBOX.find((x) => x.id === t.billId);
      else rec = INBOX.find((x) => near(x.total, t.dkk, 0.005) && daysApart(x.date, t.date) <= 45) || null;
      const acc = t.kind === "bill" ? "1310" : (ACC_RULES.find(([re]) => re.test(t.descriptor)) || [, "3650"])[1];
      const o = { receipt: rec ? rec.id : "none", account: acc, vat: rec && rec.vatShown > 0 ? "I25" : "NONE", confidence: rec ? 0.93 : 0.55 };
      if (t.dkk < 0) { const prev = TX.filter((x) => x.dkk > 0 && x.date <= t.date && x.descriptor.slice(0, 6) === t.descriptor.slice(0, 6)).pop(); o.refund_of = prev ? prev.id : ""; }
      out[t.id] = o;
    }
    return out;
  }
  function agentV2() { // FX-aware matching, invoice reference, skips booked receipts; VAT from vendor country
    const out = {}, used = new Set(), V2_EU = EU.concat(["NO"]); // treats the EEA as the EU
    const recOf = {};
    for (const t of TX) {
      let rec = null, conf = 0.35;
      if (t.kind === "bill") { rec = INBOX.find((x) => x.id === t.billId); conf = 0.97; }
      else {
        const amt = (x) => (x.currency === t.origCur ? near(x.total, t.origAmt, 0.005) : near(x.total, t.dkk, 0.005));
        const pool = INBOX.filter((x) => !x.bookedIn && !used.has(x.id) && amt(x) && (x.date == null || daysApart(x.date, t.date) <= 10));
        const byRef = pool.find((x) => t.descriptor.includes(x.ref));
        if (byRef) { rec = byRef; conf = 0.97; }
        else if (pool.length) { pool.sort((a, b) => (daysApart(a.date, t.date) || 99) - (daysApart(b.date, t.date) || 99)); rec = pool[0]; conf = pool.length > 1 ? 0.6 : rec.date == null ? 0.7 : 0.9; }
      }
      if (rec) used.add(rec.id), (recOf[rec.ref] = t.id);
      let acc = t.kind === "bill" ? (/box|mailer|packag|tape/i.test(rec ? rec.lines : "") ? "1320" : "1310") : (ACC_RULES.find(([re]) => re.test(t.descriptor)) || [, "3650"])[1];
      const c = countryOf(t, rec), goods = acc === "1310" || acc === "1320";
      const vat = c === "DK" ? "I25" : V2_EU.includes(c) ? (goods ? "RC-EU-G" : "RC-EU-S") : "RC-X-S";
      const o = { receipt: rec ? rec.id : "none", account: acc, vat, confidence: conf };
      if (t.dkk < 0) o.refund_of = rec && rec.creditFor && recOf[rec.creditFor] ? recOf[rec.creditFor] : "";
      out[t.id] = o;
    }
    return out;
  }
  const RELEASES = { "Agent v1 (synthetic)": agentV1(), "Agent v2 (synthetic)": agentV2() };

  // ---------- Scoring ----------
  const FIELDS = [["receipt", "Receipt match"], ["account", "Account"], ["vat", "VAT code"], ["refund_of", "Refund linked to"]];
  function score(out, thr) {
    const rows = TX.map((t) => {
      const g = GOLD[t.id], o = out[t.id] || {};
      const fields = FIELDS.filter(([k]) => g[k] !== undefined).map(([k, label]) => ({ k, label, exp: g[k], got: o[k], ok: String(o[k] == null ? "" : o[k]).trim().toUpperCase() === String(g[k]).toUpperCase() }));
      const conf = Number(o.confidence); const auto = !isNaN(conf) && conf >= thr;
      const pass = fields.every((f) => f.ok);
      return { t, g, o, fields, pass, conf, auto, closedWrong: auto && (!pass || g.route), neededApproval: g.route, missedApproval: auto && g.route, needless: !auto && pass && !g.route };
    });
    const perField = FIELDS.map(([k, label]) => { const xs = rows.flatMap((r) => r.fields.filter((f) => f.k === k)); return { k, label, n: xs.length, ok: xs.filter((f) => f.ok).length }; });
    const tags = {}; rows.forEach((r) => r.g.tags.forEach((tg) => { tags[tg] = tags[tg] || { n: 0, ok: 0 }; tags[tg].n++; if (r.pass) tags[tg].ok++; }));
    return { rows, perField, tags, pass: rows.filter((r) => r.pass).length, n: rows.length, closedWrong: rows.filter((r) => r.closedWrong).length, routed: rows.filter((r) => !r.auto).length,
      routedRight: rows.filter((r) => !r.auto && (!r.pass || r.g.route)).length, needless: rows.filter((r) => r.needless).length, missedApproval: rows.filter((r) => r.missedApproval).length };
  }

  // ---------- Rendering ----------
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const bar = (ok, n, col) => `<div class="bar"><span style="width:${pct(ok, n)}%;background:${ok === n ? "var(--good)" : col}"></span></div>`;
  const label = (k, v) => (k === "account" ? `${v} ${ACCOUNTS[v] ? "· " + ACCOUNTS[v] : ""}` : k === "vat" ? `${v}${VATC[v] ? " · " + VATC[v] : ""}` : v === "" ? "(none)" : v);
  function curve(out) {
    const W = 440, H = 170, P = 34; const ts = []; for (let x = 0.5; x <= 1.0001; x += 0.01) ts.push(+x.toFixed(2));
    const pts = ts.map((x) => { const s = score(out, x); return { x, w: s.closedWrong, r: s.routed }; });
    const X = (x) => P + ((x - 0.5) / 0.5) * (W - P - 10), Y = (y) => H - 24 - (y / TX.length) * (H - 40);
    const line = (k, col) => `<polyline fill="none" stroke="${col}" stroke-width="2" points="${pts.map((p) => `${X(p.x).toFixed(1)},${Y(p[k]).toFixed(1)}`).join(" ")}"/>`;
    const thr = +document.getElementById("fr-thr").value;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Wrong auto-closes and routed items by threshold">
      ${[0, 10, 20, 30].filter((y) => y <= TX.length).map((y) => `<line x1="${P}" x2="${W - 10}" y1="${Y(y)}" y2="${Y(y)}" stroke="#ecebe5"/><text x="${P - 6}" y="${Y(y) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${y}</text>`).join("")}
      ${[0.5, 0.6, 0.7, 0.8, 0.9, 1].map((x) => `<text x="${X(x)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">${x.toFixed(1)}</text>`).join("")}
      <line x1="${X(thr)}" x2="${X(thr)}" y1="10" y2="${H - 24}" stroke="#17181c" stroke-dasharray="3 3"/>
      ${line("r", "#2f5bea")}${line("w", "#b3261e")}
      <text x="${P + 4}" y="14" font-size="11" fill="#b3261e">closed wrongly</text><text x="${P + 100}" y="14" font-size="11" fill="#2f5bea">routed for approval</text></svg>`;
  }
  let current = Object.keys(RELEASES)[1];
  function render() {
    const msg = document.getElementById("fr-msg"); let out;
    try { out = JSON.parse(document.getElementById("fr-ta").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const thr = +document.getElementById("fr-thr").value; document.getElementById("fr-thr-v").textContent = thr.toFixed(2);
    const s = score(out, thr);
    const base = current !== Object.keys(RELEASES)[0] ? score(RELEASES[Object.keys(RELEASES)[0]], thr) : null;
    const newly = base ? s.rows.filter((r, i) => !r.pass && base.rows[i].pass) : [];
    let h = `<div class="grid3">
      <div class="card"><div class="label">Transactions fully right</div><div class="stat">${s.pass}/${s.n} <small>${pct(s.pass, s.n)}%</small></div><div class="note">Receipt, account, VAT code and refund link all correct.${base ? ` ${newly.length} newly broken against v1.` : ""}</div></div>
      <div class="card"><div class="label">Would close wrongly</div><div class="stat" style="color:${s.closedWrong ? "var(--bad)" : "var(--good)"}">${s.closedWrong}</div><div class="note">Confidence at or above ${thr.toFixed(2)} but a field is wrong or the receipt is missing${s.missedApproval ? ` (${s.missedApproval} missing receipt${s.missedApproval > 1 ? "s" : ""})` : ""}.</div></div>
      <div class="card"><div class="label">Routed for approval</div><div class="stat">${s.routed}</div><div class="note">${s.routedRight} needed a person · ${s.needless} were already right.</div></div></div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Accuracy by field</div>${s.perField.map((p) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${p.label}</span><span class="mono">${p.ok}/${p.n}</span></div>${bar(p.ok, p.n, "var(--accent)")}</div>`).join("")}
        <div class="label" style="margin-top:16px">Threshold sweep</div>${curve(out)}<div class="note">Raising the threshold routes more items; the red line shows how many errors still close on their own.</div></div>
      <div class="card"><div class="label">Pass rate by case type</div>${Object.entries(s.tags).sort((a, b) => a[0].localeCompare(b[0])).map(([t, v]) => `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div>${bar(v.ok, v.n, "var(--warn)")}</div>`).join("")}</div></div>`;
    const caseHtml = (r, i) => `<div class="case ${r.pass && !r.g.route ? "pass" : "fail"}"><div class="meta">${r.t.id} · ${r.t.date} · ${esc(r.t.descriptor)} · ${money(r.t.dkk, "DKK")}${r.t.origCur !== "DKK" ? ` (${money(r.t.origAmt, r.t.origCur)})` : ""} · confidence ${isNaN(r.conf) ? "?" : r.conf.toFixed(2)} ${base && base.rows[i].pass && !r.pass ? '<span class="pill bad">newly broken</span>' : ""} ${r.g.route ? '<span class="pill warn">needs approval</span>' : ""}</div>
      ${r.fields.filter((f) => !f.ok).map((f) => `<div class="small"><b>${f.label}</b>: expected <span class="diff-add">${esc(label(f.k, f.exp))}</span> got <span class="diff-del">${esc(f.got == null ? "(nothing)" : label(f.k, f.got))}</span></div>`).join("")}${r.g.why ? `<div class="note small" style="margin-top:4px">Why this case exists: ${esc(r.g.why)}</div>` : ""}</div>`;
    const wrong = s.rows.map((r, i) => [r, i]).filter(([r]) => r.closedWrong);
    const routedWrong = s.rows.map((r, i) => [r, i]).filter(([r]) => !r.auto && (!r.pass || r.g.route));
    h += `<div style="margin-top:16px"><div class="label">${wrong.length ? `Closed without approval and wrong (${wrong.length})` : "Nothing wrong closes on its own at this threshold"}</div>${wrong.map(([r, i]) => caseHtml(r, i)).join("")}</div>`;
    h += `<details style="margin-top:12px"><summary>Routed for approval and caught (${routedWrong.length})</summary>${routedWrong.map(([r, i]) => caseHtml(r, i)).join("")}</details>`;
    document.getElementById("fr-out").innerHTML = h;
  }
  function drawTabs() {
    const names = Object.keys(RELEASES).concat(["Paste my own"]);
    const el = document.getElementById("fr-tabs");
    el.innerHTML = names.map((n) => `<button type="button" class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    el.querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; document.getElementById("fr-ta").value = JSON.stringify(RELEASES[current] || Object.fromEntries(TX.map((t) => [t.id, { receipt: "", account: "", vat: "", ...(t.dkk < 0 ? { refund_of: "" } : {}), confidence: 0 }])), null, 1); drawTabs(); render(); }));
  }
  function drawData() {
    document.getElementById("fr-data").innerHTML = `<div class="label">Transactions with the correct coding (${TX.length})</div><div class="tablewrap"><table><tr><th>Txn</th><th>Date</th><th>Descriptor</th><th>Amount</th><th>Receipt</th><th>Account</th><th>VAT</th></tr>${TX.map((t) => { const g = GOLD[t.id]; return `<tr><td class="mono">${t.id}</td><td class="small">${t.date}</td><td class="small">${esc(t.descriptor)}${g.refund_of ? `<br><span class="note">refund of ${g.refund_of}</span>` : ""}</td><td class="mono small">${money(t.dkk, "DKK")}${t.origCur !== "DKK" ? `<br>${money(t.origAmt, t.origCur)}` : ""}</td><td class="mono small">${g.receipt === "none" ? '<span class="pill warn">none</span>' : g.receipt}</td><td class="small">${g.account}</td><td class="small">${g.vat}</td></tr>`; }).join("")}</table></div>
      <div class="label" style="margin-top:14px">Receipt inbox, in arrival order (${INBOX.length})</div><div class="tablewrap"><table><tr><th>Receipt</th><th>Vendor</th><th>Date</th><th>Total</th><th>VAT shown</th><th>Ref</th><th>Note</th><th>Source</th></tr>${INBOX.map((x) => `<tr><td class="mono">${x.id}</td><td class="small">${esc(x.vendor)} (${x.country})<br><span class="note">${esc(x.lines)}</span></td><td class="small">${x.date || '<span class="pill warn">unreadable</span>'}</td><td class="mono small">${money(x.total, x.currency)}</td><td class="mono small">${x.vatShown ? money(x.vatShown, x.currency) : "0"}</td><td class="mono small">${x.ref}${x.creditFor ? `<br>credits ${x.creditFor}` : ""}</td><td class="small">${esc(x.note)}${x.bookedIn ? ` <span class="pill info">booked in ${x.bookedIn}</span>` : ""}</td><td class="small">${x.source}</td></tr>`).join("")}</table></div>
      <p class="note">Accounts: ${Object.entries(ACCOUNTS).map(([k, v]) => `${k} ${v}`).join(" · ")}. VAT codes: ${Object.entries(VATC).map(([k, v]) => `${k} ${v}`).join(" · ")}. Exchange rates to DKK: ${Object.entries(FX).filter(([k]) => k !== "DKK").map(([k, v]) => `${k} ${v}`).join(", ")}.</p>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    drawTabs(); drawData();
    document.getElementById("fr-ta").value = JSON.stringify(RELEASES[current], null, 1);
    document.getElementById("fr-thr").oninput = render;
    document.getElementById("fr-go").onclick = render;
    document.getElementById("fr-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ accounts: ACCOUNTS, vat_codes: VATC, fx_to_dkk: FX, transactions: TX, inbox: INBOX, expected: GOLD }, null, 2)], { type: "application/json" })); a.download = "franklin-coding-test-set.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    render();
  });
})();
