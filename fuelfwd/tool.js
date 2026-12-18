/* Mass balance test set (demo). A synthetic two-quarter book for three storage tanks: incoming Proofs of
   Sustainability with bills of lading, outgoing PoS linked to incoming lots, carry-over records and supplier
   certificates. Thirteen errors are planted on purpose next to clean near-misses, and each validation release is run
   over the book and scored on what it caught, missed and raised as a false alarm. Every supplier, buyer, certificate,
   quantity and GHG value is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r1 = (x) => Math.round(x * 10) / 10;
  const FFC = 94; // fossil fuel comparator for transport fuels, gCO2eq/MJ (RED II)
  const saving = (e) => r1((100 * (FFC - e)) / FFC);
  const TANKS = [{ id: "TK-9101", product: "HVO" }, { id: "TK-9102", product: "FAME" }, { id: "TK-9103", product: "HVO" }];
  const PERIODS = [{ id: "2026-Q1", from: "2026-01-01", to: "2026-03-31", m: 1 }, { id: "2026-Q2", from: "2026-04-01", to: "2026-06-30", m: 4 }];
  const SUPPLIERS = ["Vandrel Oils", "Kesmo Feedstocks", "Ortiga Renewables", "Pellam Biofuels"];
  const BUYERS = ["Norvane Fuels", "Calbrix Energy", "Tessimo Marine"];
  const CERTS = {
    "CERT-9-0101": { supplier: "Vandrel Oils", expiry: "2027-03-31" },
    "CERT-9-0102": { supplier: "Kesmo Feedstocks", expiry: "2027-01-15" },
    "CERT-9-0103": { supplier: "Ortiga Renewables", expiry: "2026-05-31" }, // renewed by 0113 from 1 June
    "CERT-9-0113": { supplier: "Ortiga Renewables", expiry: "2027-05-31" },
    "CERT-9-0104": { supplier: "Pellam Biofuels", expiry: "2026-02-14" }, // lapsed, renewed by 0114
    "CERT-9-0114": { supplier: "Pellam Biofuels", expiry: "2027-02-14" },
  };
  const certFor = (sup, date) => Object.keys(CERTS).filter((c) => CERTS[c].supplier === sup && CERTS[c].expiry >= date).sort((a, b) => CERTS[a].expiry.localeCompare(CERTS[b].expiry))[0];
  const FEED = { HVO: [["UCO", 9, 14], ["Animal fat cat. 1", 11, 17]], FAME: [["UCO", 12, 16], ["Rapeseed oil", 42, 52]] };
  const dstr = (m, d) => `2026-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

  // ---- Clean book ----
  function build() {
    const R = rng(2026), receipts = [], outgoing = []; let nr = 9001, no = 9001, np = 101;
    for (const P of PERIODS) for (const T of TANKS) {
      const lots = [];
      for (let k = 0; k < 4; k++) {
        const sup = SUPPLIERS[Math.floor(R() * 4)], [feed, lo, hi] = FEED[T.product][Math.floor(R() * 2)];
        const qty = r1(300 + 600 * R()), date = dstr(P.m + Math.floor(k * 0.75), 3 + Math.floor(R() * 20));
        const rec = { id: `R-${nr++}`, kind: "receipt", period: P.id, tank: T.id, date, pos: `PoS-9-26-0${np++}`, supplier: sup, cert: certFor(sup, date), product: T.product, feedstock: feed, qty, bl: r1(qty * (1 - 0.003 * R())), ghg: r1(lo + (hi - lo) * R()) };
        receipts.push(rec); lots.push(rec);
      }
      for (let k = 0; k < 3; k++) {
        const lot = lots[k], qty = r1(lot.qty * (0.55 + 0.3 * R())), date = dstr(P.m + 1 + Math.floor(k / 2), 4 + Math.floor(R() * 22));
        outgoing.push({ id: `O-${no++}`, kind: "outgoing", period: P.id, tank: T.id, date, pos: `OUT-9-26-0${np++}`, buyer: BUYERS[k % 3], product: T.product, qty, bl: qty, link: lot.pos, ghg: lot.ghg });
      }
    }
    const R_ = (id) => receipts.find((x) => x.id === id), O_ = (id) => outgoing.find((x) => x.id === id);
    // Clean near-misses that a careless check flags.
    O_("O-9003").qty = R_("R-9003").qty; O_("O-9003").bl = O_("O-9003").qty;                                 // lot used to exactly zero
    R_("R-9006").bl = r1(R_("R-9006").qty * 1.0045);                                                       // 0.45% difference, inside 0.5%
    Object.assign(R_("R-9021"), { supplier: "Ortiga Renewables", cert: "CERT-9-0103", date: "2026-05-31" }); // certificate valid on its last day
    // A Q2 sale drawing on a lot carried over from Q1 (allowed).
    const q1 = R_("R-9004"); outgoing.push({ id: `O-${no++}`, kind: "outgoing", period: "2026-Q2", tank: q1.tank, date: "2026-05-12", pos: `OUT-9-26-0${np++}`, buyer: BUYERS[1], product: q1.product, qty: r1(q1.qty * 0.4), bl: r1(q1.qty * 0.4), link: q1.pos, ghg: q1.ghg });
    // Carry-over records Q1 -> Q2, computed from the clean book.
    const carry = TANKS.map((T, i) => {
      const lots = receipts.filter((r) => r.period === "2026-Q1" && r.tank === T.id);
      const used = outgoing.filter((o) => o.period === "2026-Q1").filter((o) => lots.some((l) => l.pos === o.link)).reduce((s, o) => s + o.qty, 0);
      return { id: `C-${9001 + i}`, kind: "carry", period: "2026-Q2", tank: T.id, date: "2026-04-01", qty: r1(lots.reduce((s, l) => s + l.qty, 0) - used) };
    });
    // ---- Planted errors ----
    const planted = [];
    const plant = (id, type, note) => planted.push({ id, type, note });
    // Over-allocation on one lot while the tank still has room (TK-9101, Q2).
    { const o = O_("O-9010"), l = R_("R-9013"); o.qty = r1(l.qty * 1.08); o.bl = o.qty; plant(o.id, "over_allocation", "Allocates 108% of its incoming lot; the tank as a whole still has room."); }
    // Double counting: a Q2 PoS booked a second time, once in the same tank and once in another tank.
    { const a = R_("R-9014"); receipts.push({ ...a, id: `R-${nr++}`, date: dstr(5, 27), bl: a.bl }); plant(`R-${nr - 1}`, "double_counting", `Same PoS number as ${a.id}, booked again in the same tank.`); }
    { const a = R_("R-9022"); receipts.push({ ...a, id: `R-${nr++}`, tank: "TK-9101", product: "HVO", date: dstr(6, 18), bl: a.bl }); plant(`R-${nr - 1}`, "double_counting", `Same PoS number as ${a.id}, booked again in TK-9101.`); }
    // Volume mismatches between the PoS and the bill of lading.
    { const r = R_("R-9002"); r.bl = r1(r.qty * 0.991); plant(r.id, "volume_mismatch", "Bill of lading 0.9% below the PoS quantity."); }
    { const r = R_("R-9019"); r.bl = r1(r.qty * 1.032); plant(r.id, "volume_mismatch", "Bill of lading 3.2% above the PoS quantity."); }
    // GHG value taken from the wrong batch.
    { const o = O_("O-9005"); o.ghg = R_("R-9008").ghg; plant(o.id, "wrong_ghg", "GHG value copied from R-9008, not from its linked lot."); }
    { const o = O_("O-9011"); o.ghg = R_("R-9018").ghg; plant(o.id, "wrong_ghg", "GHG value copied from R-9018, not from its linked lot."); }
    // Chain of custody: no link at all, and a link to a lot held in another tank.
    { const o = O_("O-9013"); o.link = ""; plant(o.id, "missing_coc", "No incoming PoS linked."); }
    { const o = O_("O-9017"); o.link = R_("R-9015").pos; o.ghg = R_("R-9015").ghg; o.qty = r1(R_("R-9015").qty * 0.1); o.bl = o.qty; plant(o.id, "missing_coc", "Links a lot held in TK-9101, not in TK-9103."); }
    // Expired certificates on receipts.
    { const r = R_("R-9009"); Object.assign(r, { supplier: "Pellam Biofuels", cert: "CERT-9-0104", date: "2026-03-02" }); plant(r.id, "expired_cert", "Certificate CERT-9-0104 lapsed on 2026-02-14."); }
    { const r = R_("R-9024"); Object.assign(r, { supplier: "Ortiga Renewables", cert: "CERT-9-0103", date: "2026-06-09" }); plant(r.id, "expired_cert", "Certificate CERT-9-0103 lapsed on 2026-05-31."); }
    // Carry-over recorded higher than the Q1 closing balance.
    { carry[1].qty = r1(carry[1].qty + 120); plant(carry[1].id, "carry_over", "120 MT more carried into Q2 than TK-9102 closed Q1 with."); }
    // Over-allocation that also overdraws the whole tank (TK-9103, last sale of Q2).
    { const home = (pos) => (receipts.find((r) => r.pos === pos) || {}).tank; // tank of the first booking of a PoS number
      const lots = receipts.filter((r) => home(r.pos) === "TK-9103"), out = outgoing.filter((o) => home(o.link) === "TK-9103" && o.id !== "O-9018");
      const room = lots.reduce((s, l) => s + l.qty, 0) - out.reduce((s, o) => s + o.qty, 0);
      const o = O_("O-9018"); // room includes the double-counted copy, so even the inflated total is exceeded
      o.date = "2026-06-28"; o.qty = r1(room + 35); o.bl = o.qty;
      plant(o.id, "over_allocation", "Draws more than every lot in TK-9103 holds together."); }
    return { receipts, outgoing, carry, planted };
  }
  const BOOK = build();

  // ---- Validator: a release is a set of switches. REF is the reference configuration. ----
  const REF = { tol: 0.5, dupScope: "all", ghg: true, cocTank: true, carry: true, overScope: "lot", overInclusive: false, expiryInclusive: false };
  function validate(book, cfg) {
    const out = [], add = (id, type, why) => out.push({ id, type, why });
    const lots = {}; for (const r of book.receipts) { if (!lots[r.pos]) lots[r.pos] = { tank: r.tank, qty: 0, ghg: r.ghg, first: r.id }; lots[r.pos].qty += r.qty; }
    for (const r of book.receipts) {
      const d = (100 * Math.abs(r.bl - r.qty)) / r.qty; if (d > cfg.tol + 1e-9) add(r.id, "volume_mismatch", `PoS ${r.qty} MT, bill of lading ${r.bl} MT (${d.toFixed(2)}%)`);
      const c = CERTS[r.cert]; if (!c || (cfg.expiryInclusive ? c.expiry <= r.date : c.expiry < r.date)) add(r.id, "expired_cert", `${r.cert} valid to ${c ? c.expiry : "unknown"}, receipt dated ${r.date}`);
    }
    const seen = {}; for (const r of book.receipts.slice().sort((a, b) => a.date.localeCompare(b.date))) { const k = cfg.dupScope === "all" ? r.pos : r.pos + "|" + r.tank; if (seen[k]) add(r.id, "double_counting", `${r.pos} already booked as ${seen[k]}`); else seen[k] = r.id; }
    const usedLot = {}, usedTank = {}, tankQty = {}; for (const p in lots) tankQty[lots[p].tank] = (tankQty[lots[p].tank] || 0) + lots[p].qty;
    for (const o of book.outgoing.slice().sort((a, b) => a.date.localeCompare(b.date))) {
      const L = lots[o.link];
      if (!o.link || !L) { add(o.id, "missing_coc", o.link ? `${o.link} is not an incoming PoS in the book` : "no incoming PoS linked"); continue; }
      if (cfg.cocTank && L.tank !== o.tank) add(o.id, "missing_coc", `${o.link} sits in ${L.tank}, the sale leaves ${o.tank}`);
      if (cfg.ghg && Math.abs(o.ghg - L.ghg) > 0.05) add(o.id, "wrong_ghg", `${o.ghg} gCO2eq/MJ on the outgoing PoS, ${L.ghg} on ${o.link}`);
      const cmp = (a, b) => (cfg.overInclusive ? a >= b - 1e-6 : a > b + 1e-6);
      if (cfg.overScope === "lot") { usedLot[o.link] = (usedLot[o.link] || 0) + o.qty; if (cmp(usedLot[o.link], L.qty)) add(o.id, "over_allocation", `${o.link}: ${r1(usedLot[o.link])} MT allocated of ${r1(L.qty)} MT certified`); }
      else { usedTank[L.tank] = (usedTank[L.tank] || 0) + o.qty; if (cmp(usedTank[L.tank], tankQty[L.tank])) add(o.id, "over_allocation", `${L.tank}: ${r1(usedTank[L.tank])} MT allocated of ${r1(tankQty[L.tank])} MT certified`); }
    }
    if (cfg.carry) for (const c of book.carry) {
      const q1 = book.receipts.filter((r) => r.period === "2026-Q1" && r.tank === c.tank), pos = new Set(q1.map((r) => r.pos));
      const close = q1.reduce((s, r) => s + r.qty, 0) - book.outgoing.filter((o) => o.period === "2026-Q1" && pos.has(o.link)).reduce((s, o) => s + o.qty, 0);
      if (Math.abs(close - c.qty) > 0.05) add(c.id, "carry_over", `recorded ${c.qty} MT, Q1 closing balance is ${r1(close)} MT`);
    }
    return out;
  }
  const RELEASES = {
    "Validation v1 (synthetic)": { ...REF, tol: 2, dupScope: "tank", ghg: false, cocTank: false, carry: false, overInclusive: true },
    "Validation v2 (synthetic)": { ...REF, overScope: "tank" },
  };
  const TYPES = [["over_allocation", "Over-allocation"], ["double_counting", "Double counting"], ["volume_mismatch", "Volume mismatch (PoS vs B/L)"], ["wrong_ghg", "Wrong GHG value"], ["missing_coc", "Missing chain-of-custody link"], ["expired_cert", "Expired certificate"], ["carry_over", "Carry-over mismatch"]];
  const TN = Object.fromEntries(TYPES);
  function score(findings) {
    const key = (f) => f.id + "|" + f.type, F = new Map(findings.map((f) => [key(f), f])), P = new Set(BOOK.planted.map(key));
    const per = TYPES.map(([t]) => { const ps = BOOK.planted.filter((p) => p.type === t); return { t, n: ps.length, caught: ps.filter((p) => F.has(key(p))).length }; });
    const missed = BOOK.planted.filter((p) => !F.has(key(p))), fa = findings.filter((f) => !P.has(key(f)));
    return { per, caught: BOOK.planted.length - missed.length, n: BOOK.planted.length, missed, fa };
  }

  // ---- Rendering ----
  const recById = (id) => BOOK.receipts.find((r) => r.id === id) || BOOK.outgoing.find((o) => o.id === id) || BOOK.carry.find((c) => c.id === id);
  function balanceSvg() {
    const rows = []; for (const P of PERIODS) for (const T of TANKS) {
      const lots = BOOK.receipts.filter((r) => r.tank === T.id && r.period === P.id), inQ = lots.reduce((s, r) => s + r.qty, 0);
      const outQ = BOOK.outgoing.filter((o) => o.tank === T.id && o.period === P.id).reduce((s, o) => s + o.qty, 0);
      const open = P.id === "2026-Q2" ? BOOK.carry.find((c) => c.tank === T.id).qty : 0; rows.push({ T, P, open, inQ, outQ, close: open + inQ - outQ });
    }
    const W = 700, max = Math.max(...rows.map((r) => Math.max(r.open + r.inQ, r.outQ))), sx = (v) => (v / max) * 420;
    let s = `<svg viewBox="0 0 ${W} ${rows.length * 34 + 24}" width="100%" style="max-width:${W}px;display:block" role="img" aria-label="Mass balance per tank and quarter">`;
    rows.forEach((r, i) => { const y = 8 + i * 34;
      s += `<text x="0" y="${y + 14}" font-size="11" fill="#17181c">${r.T.id} ${r.P.id.slice(5)}</text><rect x="100" y="${y}" width="${sx(r.open)}" height="11" fill="#9fb4f5"/><rect x="${100 + sx(r.open)}" y="${y}" width="${sx(r.inQ)}" height="11" fill="#2f5bea"/><rect x="100" y="${y + 13}" width="${sx(r.outQ)}" height="11" fill="${r.close < 0 ? "#b3261e" : "#17181c"}"/>
      <text x="${110 + sx(Math.max(r.open + r.inQ, r.outQ))}" y="${y + 18}" font-size="11" fill="${r.close < 0 ? "#b3261e" : "#1f7a4d"}">closing ${Math.round(r.close).toLocaleString("en-US")} MT</text>`; });
    return s + `<text x="100" y="${rows.length * 34 + 20}" font-size="10" fill="#5d6170">light blue: carry-over in · blue: certified receipts · black: sustainable sales (red if the tank closes negative)</text></svg>`;
  }
  let current = Object.keys(RELEASES)[1], custom = { ...RELEASES["Validation v2 (synthetic)"] };
  function render(findings) {
    const s = score(findings), base = score(validate(BOOK, RELEASES["Validation v1 (synthetic)"]));
    let h = `<div class="grid3"><div class="card"><div class="label">Planted errors caught</div><div class="stat">${s.caught}/${s.n} <small>${Math.round((100 * s.caught) / s.n)}%</small></div><div class="note">v1 catches ${base.caught}/${base.n}.</div></div>
      <div class="card"><div class="label">Missed (an auditor would find them)</div><div class="stat" style="color:${s.missed.length ? "var(--bad)" : "var(--good)"}">${s.missed.length}</div></div>
      <div class="card"><div class="label">False alarms on clean records</div><div class="stat" style="color:${s.fa.length ? "var(--warn)" : "var(--good)"}">${s.fa.length}</div><div class="note">The book has clean near-misses: a lot used to exactly zero, a 0.45% B/L difference, a certificate used on its last valid day.</div></div></div>`;
    h += `<div class="card" style="margin-top:14px"><div class="label">Caught by error type</div>${s.per.map((p) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${esc(TN[p.t])}</span><span class="mono">${p.caught}/${p.n}</span></div><div class="bar"><span style="width:${(100 * p.caught) / p.n}%;background:${p.caught === p.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>`;
    h += `<div style="margin-top:14px"><div class="label">${s.missed.length ? "Missed by this release" : "Nothing missed"}</div>${s.missed.map((p) => `<div class="case fail"><div class="meta">${esc(p.id)} · ${esc(TN[p.type])} <span class="pill bad">missed</span></div><div class="small">${esc(p.note)}</div></div>`).join("")}</div>`;
    if (s.fa.length) h += `<div style="margin-top:10px"><div class="label">False alarms</div>${s.fa.map((f) => `<div class="case"><div class="meta">${esc(f.id)} · ${esc(TN[f.type] || f.type)} <span class="pill warn">false alarm</span></div><div class="small">${esc(f.why || "")}</div></div>`).join("")}</div>`;
    const caughtK = new Set(findings.map((f) => f.id + "|" + f.type));
    h += `<details style="margin-top:12px"><summary>All ${BOOK.planted.length} planted errors</summary>${BOOK.planted.map((p) => `<div class="small" style="margin:4px 0"><span class="pill ${caughtK.has(p.id + "|" + p.type) ? "good" : "bad"}">${caughtK.has(p.id + "|" + p.type) ? "caught" : "missed"}</span> <span class="mono">${esc(p.id)}</span> ${esc(TN[p.type])}: ${esc(p.note)}</div>`).join("")}</details>`;
    document.getElementById("ff-out").innerHTML = h;
  }
  function show() {
    document.getElementById("ff-tabs").innerHTML = Object.keys(RELEASES).concat(["Build a release"]).map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    document.querySelectorAll("#ff-tabs button").forEach((b) => (b.onclick = () => { current = b.dataset.n; show(); }));
    const cfg = current === "Build a release" ? custom : RELEASES[current], dis = current === "Build a release" ? "" : "disabled";
    document.getElementById("ff-cfg").innerHTML = `<label class="small">Volume tolerance, PoS vs bill of lading <select data-k="tol" ${dis}>${[0.5, 1, 2].map((v) => `<option ${cfg.tol === v ? "selected" : ""}>${v}</option>`).join("")}</select> %</label>
      <label class="small" style="display:block;margin-top:6px">Look for repeated PoS numbers <select data-k="dupScope" ${dis}><option value="all" ${cfg.dupScope === "all" ? "selected" : ""}>across all tanks</option><option value="tank" ${cfg.dupScope === "tank" ? "selected" : ""}>within one tank only</option></select></label>
      <label class="small" style="display:block;margin-top:6px">Over-allocation checked per <select data-k="overScope" ${dis}><option value="lot" ${cfg.overScope === "lot" ? "selected" : ""}>incoming lot</option><option value="tank" ${cfg.overScope === "tank" ? "selected" : ""}>tank total</option></select></label>
      ${[["ghg", "Compare outgoing GHG value with the linked lot"], ["cocTank", "Linked lot must sit in the same tank"], ["carry", "Check carry-over against the Q1 closing balance"], ["overInclusive", "Flag a lot used to exactly 100%"], ["expiryInclusive", "Treat a certificate as expired on its last day"]].map(([k, t]) => `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-k="${k}" ${cfg[k] ? "checked" : ""} ${dis}> ${t}</label>`).join("")}`;
    document.querySelectorAll("#ff-cfg [data-k]").forEach((el) => (el.onchange = () => { const k = el.dataset.k; custom[k] = el.type === "checkbox" ? el.checked : k === "tol" ? +el.value : el.value; show(); }));
    const f = validate(BOOK, cfg); document.getElementById("ff-ta").value = JSON.stringify(f.map(({ id, type }) => ({ id, type })), null, 1); render(f);
  }
  function ledger() {
    const row = (r) => r.kind === "receipt" ? `<tr><td class="mono">${r.id}</td><td>in</td><td>${r.tank}</td><td>${r.date}</td><td class="mono small">${r.pos}</td><td class="small">${esc(r.supplier)} · ${r.cert}<br>${r.product}, ${esc(r.feedstock)}</td><td>${r.qty}</td><td>${r.bl}</td><td>${r.ghg} <span class="note">(${saving(r.ghg)}%)</span></td></tr>`
      : r.kind === "outgoing" ? `<tr><td class="mono">${r.id}</td><td>out</td><td>${r.tank}</td><td>${r.date}</td><td class="mono small">${r.pos}</td><td class="small">${esc(r.buyer)}<br>from <span class="mono">${esc(r.link || "(none)")}</span></td><td>${r.qty}</td><td>${r.bl}</td><td>${r.ghg} <span class="note">(${saving(r.ghg)}%)</span></td></tr>`
      : `<tr><td class="mono">${r.id}</td><td>carry</td><td>${r.tank}</td><td>${r.date}</td><td></td><td class="small">Q1 closing into Q2</td><td>${r.qty}</td><td></td><td></td></tr>`;
    const all = BOOK.receipts.concat(BOOK.outgoing, BOOK.carry).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    return `<div class="tablewrap" style="max-height:360px"><table><tr><th>Record</th><th></th><th>Tank</th><th>Date</th><th>PoS</th><th>Party, certificate, link</th><th>PoS MT</th><th>B/L MT</th><th>GHG gCO2eq/MJ (saving)</th></tr>${all.map(row).join("")}</table></div>`;
  }
  window.FF_TEST = { BOOK, REF, RELEASES, validate, score, saving };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ff-balance").innerHTML = balanceSvg();
    document.getElementById("ff-ledger").innerHTML = ledger();
    document.getElementById("ff-score").onclick = () => { try { const f = JSON.parse(document.getElementById("ff-ta").value); if (!Array.isArray(f)) throw new Error("Expected a JSON array of {id, type}"); render(f); document.getElementById("ff-msg").textContent = ""; } catch (e) { document.getElementById("ff-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    document.getElementById("ff-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ certificates: CERTS, ...BOOK }, null, 2)], { type: "application/json" })); a.download = "fuelfwd-mass-balance-test-set.json"; a.click(); };
    show();
  });
  void recById;
})();
