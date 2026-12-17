/* Register reconciliation checks (demo). Five business days of synthetic data for three token-based securities:
   on-chain transfer and burn events, the crypto securities register (holder entries, postings by tx hash, a posting
   cut-off) and three custodian banks' position and cash files. Every evening the script compares the three sources
   per instrument and holder, classifies each break by cause from the data alone, tracks how long it has been open
   and writes an audit file. Faults are injected on purpose and checked against the classifier. Every name, wallet,
   identifier and amount is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const fnv = (str) => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };

  const DAYS = ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27"];
  const CUTOFF = "18:00"; // register posting cut-off (synthetic)
  const BANKS = { HAL: "Haldenmark Depotbank", BRI: "Brisavo Privatbank", NOR: "Nordwick Effektenbank" };
  // Quantities are kept as integers in the smallest unit (10^-dec); cash in euro cents.
  const INS = {
    VELB29: { isin: "QZ9TKB000017", name: "Velmora Energie 4.25% token bond 2029", type: "token-based bond", dec: 0 },
    KSTF: { isin: "QZ9TKF000025", name: "Kestrelau Bridge Fund token units", type: "token-based fund", dec: 3 },
    ORVC27: { isin: "QZ9TKS000033", name: "Orvanta Index certificate 2027", type: "token-based structured product", dec: 0 },
  };
  const qty = (ins, q) => (q / 10 ** INS[ins].dec).toLocaleString("en-GB", { minimumFractionDigits: INS[ins].dec, maximumFractionDigits: INS[ins].dec });
  const eur = (c) => (c < 0 ? "-" : "") + "€" + (Math.abs(c) / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // Corporate actions and payments (synthetic terms).
  const PAY = [
    { id: "ORVC27-PR1", ins: "ORVC27", d: 1, kind: "partial redemption", note: "1 in 5 tokens redeemed (entitlement rounded down) at €101.20 per token", cash: (u) => u * 10120 },
    { id: "VELB29-C1", ins: "VELB29", d: 2, kind: "coupon", note: "4.25% on €1,000 nominal, Act/365, 92 days: €10.712329 per token, rounded once per holder position", exact: (u) => Math.round((u * 391000) / 365), perToken: (u) => Math.round(391000 / 365) * u },
    { id: "KSTF-D1", ins: "KSTF", d: 3, kind: "distribution", note: "€0.4137 per unit, record date the previous evening, rounded half up per holder", exact: (m) => Math.floor((m * 4137 + 50000) / 100000), trunc: (m) => Math.floor((m * 4137) / 100000) },
  ];

  function build() {
    const r = rng(20261123), hx = (n) => Array.from({ length: n }, () => "0123456789abcdef"[Math.floor(r() * 16)]).join("");
    const H = [];
    for (let i = 1; i <= 13; i++) H.push({ id: "H" + String(i).padStart(2, "0"), wallet: "0x9" + hx(5) + "…" + hx(4), bank: i === 13 ? "BRI" : Object.keys(BANKS)[(i - 1) % 3], acct: "9" + (41000 + i * 37) + "-" + (1 + (i % 3)) });
    const open = { VELB29: {}, KSTF: {}, ORVC27: {} };
    H.slice(0, 12).forEach((h) => { open.VELB29[h.id] = 8 + Math.floor(r() * 33); open.KSTF[h.id] = 5000 + Math.floor(r() * 295000); open.ORVC27[h.id] = 10 + Math.floor(r() * 111); });
    const bal = JSON.parse(JSON.stringify(open)), ev = [];
    const tx = () => "0x9" + hx(7);
    const add = (e) => { e.tx = tx(); if (e.from) bal[e.ins][e.from] -= e.q; if (e.to) bal[e.ins][e.to] = (bal[e.ins][e.to] || 0) + e.q; ev.push(e); };
    for (let d = 0; d < DAYS.length; d++) {
      if (d === 1) H.slice(0, 12).forEach((h) => { const q = Math.floor(bal.ORVC27[h.id] / 5); if (q) add({ d, t: "10:00", ins: "ORVC27", from: h.id, to: null, q, kind: "burn (partial redemption)", reg: 1, bank: h.bank === "NOR" ? 4 : 1 }); });
      for (let k = 0; k < 3; k++) {
        const ins = Object.keys(INS)[Math.floor(r() * 3)], a = H[Math.floor(r() * 12)].id; let b = H[Math.floor(r() * 12)].id; if (b === a) b = H[(+a.slice(1)) % 12].id;
        const q = 1 + Math.floor(r() * bal[ins][a] / 4), mins = 630 + Math.floor(r() * 410);
        add({ d, t: String(Math.floor(mins / 60)).padStart(2, "0") + ":" + String(mins % 60).padStart(2, "0"), ins, from: a, to: b, q, kind: "transfer", reg: d, bank: d });
      }
      // Injected faults.
      if (d === 0) add({ d, t: "18:41", ins: "KSTF", from: "H02", to: "H07", q: 12500, kind: "transfer", reg: 1, bank: 0 });
      if (d === 3) { add({ d, t: "11:05", ins: "VELB29", from: "H05", to: "H13", q: 7, kind: "transfer", reg: null, bank: 3 }); add({ d, t: "19:12", ins: "VELB29", from: "H09", to: "H11", q: 4, kind: "transfer", reg: 4, bank: 3 }); }
      if (d === 4) add({ d, t: "18:07", ins: "ORVC27", from: "H10", to: "H01", q: 3, kind: "transfer", reg: null, bank: 4 });
    }
    ev.sort((a, b) => a.d - b.d || a.t.localeCompare(b.t));
    const regHolders = new Set(H.slice(0, 12).map((h) => h.id));
    const sumUp = (ins, h, ok) => ev.reduce((s, e) => s + (e.ins === ins && ok(e) ? (e.to === h ? e.q : 0) - (e.from === h ? e.q : 0) : 0), open[ins][h] || 0);
    const days = DAYS.map((date, d) => {
      const chain = {}, reg = {}, rows = [], cash = [];
      for (const ins of Object.keys(INS)) {
        chain[ins] = {}; reg[ins] = {};
        H.forEach((h) => { chain[ins][h.id] = sumUp(ins, h.id, (e) => e.d <= d); if (regHolders.has(h.id)) reg[ins][h.id] = sumUp(ins, h.id, (e) => e.reg !== null && e.reg <= d); });
        H.forEach((h) => { const u = sumUp(ins, h.id, (e) => e.bank <= d); if (u || open[ins][h.id] !== undefined) rows.push({ bank: h.bank, acct: h.acct, wallet: h.wallet, holder: h.id, ins, units: u }); });
      }
      if (d === 4) rows.push({ ...rows.find((x) => x.holder === "H04" && x.ins === "KSTF") }); // duplicated row in Haldenmark's file
      if (d === 2) rows.find((x) => x.holder === "H08" && x.ins === "KSTF").units -= 1; // one-unit keying error in Brisavo's file, corrected next day
      // Register-side record positions and the banks' cash bookings.
      const ent = [];
      for (const p of PAY.filter((p) => p.d <= d)) {
        H.forEach((h) => {
          const recU = p.kind === "partial redemption" ? ev.filter((e) => e.ins === p.ins && e.from === h.id && e.to === null).reduce((s, e) => s + e.q, 0) : sumUp(p.ins, h.id, (e) => e.reg !== null && e.reg <= p.d - 1);
          if (!regHolders.has(h.id) || !recU) return;
          const due = p.kind === "partial redemption" ? p.cash(recU) : p.exact(recU);
          ent.push({ pay: p.id, ins: p.ins, holder: h.id, units: recU, due });
          let booked = due;
          if (p.kind === "partial redemption" && h.bank === "NOR" && d < 4) booked = 0;
          if (p.kind === "coupon" && h.bank === "HAL" && d < 4) booked = p.perToken(recU);
          if (p.kind === "distribution" && h.bank === "BRI") booked = p.trunc(recU);
          cash.push({ bank: h.bank, acct: h.acct, holder: h.id, pay: p.id, ins: p.ins, cents: booked });
        });
      }
      const posted = new Set(ev.filter((e) => e.reg !== null && e.reg <= d).map((e) => e.tx));
      return { date, d, chain, reg, rows, cash, ent, posted, events: ev.filter((e) => e.d <= d) };
    });
    // Ground truth of the injected faults: [first day, last day, instrument, holders, check, cause].
    const nor = H.filter((h) => h.bank === "NOR").map((h) => h.id), hal = H.filter((h) => h.bank === "HAL").map((h) => h.id), bri = H.filter((h) => h.bank === "BRI").map((h) => h.id);
    const truth = [
      { name: "Transfer after the 18:00 cut-off, KSTF H02 to H07", d0: 0, d1: 0, ins: "KSTF", holders: ["H02", "H07"], check: "units", cause: "transfer not yet registered" },
      { name: "Nordwick misses the ORVC27 partial redemption (units)", d0: 1, d1: 3, ins: "ORVC27", holders: nor, check: "units", cause: "missed corporate action at bank" },
      { name: "Nordwick misses the ORVC27 partial redemption (cash)", d0: 1, d1: 3, ins: "ORVC27", holders: nor, check: "cash", cause: "missed corporate action at bank" },
      { name: "Haldenmark rounds the VELB29 coupon per token", d0: 2, d1: 3, ins: "VELB29", holders: hal, check: "cash", cause: "rounding: per-token coupon" },
      { name: "Brisavo truncates the KSTF distribution to the cent", d0: 3, d1: 4, ins: "KSTF", holders: bri, check: "cash", cause: "rounding: truncated to the cent" },
      { name: "New holder H13 has no register entry", d0: 3, d1: 4, ins: "VELB29", holders: ["H13"], check: "units", cause: "holder missing from register" },
      { name: "Posting to H13 rejected, sender H05 still shows the tokens", d0: 3, d1: 4, ins: "VELB29", holders: ["H05"], check: "units", cause: "transfer not yet registered" },
      { name: "Transfer after the cut-off, VELB29 H09 to H11", d0: 3, d1: 3, ins: "VELB29", holders: ["H09", "H11"], check: "units", cause: "transfer not yet registered" },
      { name: "Haldenmark position file repeats one row (H04 KSTF)", d0: 4, d1: 4, ins: "KSTF", holders: ["H04"], check: "units", cause: "duplicate row in bank position file" },
      { name: "Brisavo file shows H08 KSTF 0.001 units short (keying error)", d0: 2, d1: 2, ins: "KSTF", holders: ["H08"], check: "units", cause: "unexplained" },
      { name: "Transfer after the cut-off, ORVC27 H10 to H01", d0: 4, d1: 4, ins: "ORVC27", holders: ["H10", "H01"], check: "units", cause: "transfer not yet registered" },
    ];
    return { H, days, truth };
  }

  // The reconciliation itself: uses only the three sources of one evening (chain events, register, bank files).
  function reconcile(D, H, tolCents) {
    const breaks = [], byId = Object.fromEntries(H.map((h) => [h.id, h]));
    for (const ins of Object.keys(INS)) {
      for (const h of H) {
        const c = D.chain[ins][h.id], r = D.reg[ins][h.id], rows = D.rows.filter((x) => x.ins === ins && x.holder === h.id), b = rows.reduce((s, x) => s + x.units, 0);
        if (c === r && c === b && rows.length <= 1) continue;
        if (r === undefined && !c && !b) continue;
        let cause = "unexplained", detail = "", owner = "Reconciliation team", txs = [];
        const unposted = D.events.filter((e) => e.ins === ins && (e.from === h.id || e.to === h.id) && !D.posted.has(e.tx));
        const net = unposted.reduce((s, e) => s + (e.to === h.id ? e.q : -e.q), 0);
        const burns = D.events.filter((e) => e.ins === ins && e.from === h.id && e.to === null).reduce((s, e) => s + e.q, 0);
        if (r === undefined && c !== 0) { cause = "holder missing from register"; owner = "Registrar"; detail = `Wallet ${h.wallet} holds ${qty(ins, c)} on chain but has no holder entry. Create the entry, then post the pending transfer.`; txs = unposted.map((e) => e.tx); }
        else if (rows.length > 1 && c === r && b === c * rows.length) { cause = "duplicate row in bank position file"; owner = BANKS[h.bank]; detail = `${rows.length} identical rows for account ${h.acct}. Remove the duplicate and resend the file.`; }
        else if (c !== r && c === b && net === c - r) {
          cause = "transfer not yet registered"; owner = "Registrar"; txs = unposted.map((e) => e.tx);
          const old = unposted.filter((e) => e.d < D.d || e.t <= CUTOFF);
          detail = old.length ? `Posting overdue: ${old.map((e) => `${e.tx} (${DAYS[e.d]} ${e.t})`).join(", ")} was sent before a cut-off and is still not in the register. Escalate.` : `${unposted.map((e) => `${e.tx} at ${e.t}`).join(", ")}, after the ${CUTOFF} cut-off. Expected in the register next business day.`;
        } else if (c === r && b !== c && burns && b - c === burns) { cause = "missed corporate action at bank"; owner = BANKS[h.bank]; detail = `Bank still books ${qty(ins, b)}; ${qty(ins, burns)} were redeemed on chain and in the register. Book the redemption.`; }
        breaks.push({ id: "BRK-" + fnv(ins + "|" + h.id + "|units").slice(0, 6).toUpperCase(), check: "units", ins, holder: h.id, bank: h.bank, chain: c, reg: r, bankv: b, diff: b - (r === undefined ? 0 : r), cause, detail, owner, txs });
      }
    }
    for (const e of D.ent) {
      const booked = D.cash.filter((x) => x.pay === e.pay && x.holder === e.holder).reduce((s, x) => s + x.cents, 0), diff = booked - e.due;
      if (!diff || Math.abs(diff) <= tolCents) continue;
      const p = PAY.find((x) => x.id === e.pay), h = byId[e.holder];
      let cause = "unexplained", detail = "";
      if (booked === 0) { cause = "missed corporate action at bank"; detail = `No booking for ${p.kind} ${p.id}; due ${eur(e.due)}.`; }
      else if (p.perToken && booked === p.perToken(e.units)) { cause = "rounding: per-token coupon"; detail = `Bank rounded the coupon per token (€${(Math.round(391000 / 365) / 100).toFixed(2)}) before multiplying by ${e.units}. Rebook ${eur(-diff)}.`; }
      else if (p.trunc && booked === p.trunc(e.units)) { cause = "rounding: truncated to the cent"; detail = `Bank cut the amount to the cent instead of rounding half up. Rebook ${eur(-diff)}.`; }
      breaks.push({ id: "BRK-" + fnv(e.pay + "|" + e.holder + "|cash").slice(0, 6).toUpperCase(), check: "cash", ins: e.ins, holder: e.holder, bank: h.bank, chain: null, reg: e.due, bankv: booked, diff, cause, detail, owner: BANKS[h.bank], pay: e.pay, txs: [] });
    }
    return breaks;
  }

  const CAUSES = ["transfer not yet registered", "holder missing from register", "missed corporate action at bank", "rounding: per-token coupon", "rounding: truncated to the cent", "duplicate row in bank position file", "unexplained"];
  const COL = ["#2f5bea", "#a15fb0", "#b3261e", "#c08a2c", "#e0b45a", "#5a9b78", "#17181c"];
  let M = null, cur = 3;

  function runAll(tol) {
    const out = M.days.map((D) => reconcile(D, M.H, tol));
    out.forEach((bs, d) => bs.forEach((b) => { let n = 1; for (let k = d - 1; k >= 0 && out[k].some((x) => x.id === b.id); k--) n++; b.open = n; b.first = DAYS[d - n + 1]; b.status = n === 1 ? "new" : "carried"; }));
    return out;
  }
  function truthCheck(all) {
    let matched = 0, total = 0; const missed = [];
    all.forEach((bs, d) => bs.forEach((b) => { total++; if (M.truth.some((t) => d >= t.d0 && d <= t.d1 && t.ins === b.ins && t.holders.includes(b.holder) && t.check === b.check && t.cause === b.cause)) matched++; }));
    M.truth.forEach((t) => { for (let d = t.d0; d <= t.d1; d++) if (!all[d].some((b) => t.ins === b.ins && t.holders.includes(b.holder) && t.check === b.check && t.cause === b.cause)) missed.push(t.name + " on " + DAYS[d]); });
    return { matched, total, missed };
  }
  function chart(all) {
    const W = 420, Ht = 200, L = 30, B = 26, T = 8, bw = 46, max = Math.max(...all.map((b) => b.length), 1);
    const y = (v) => T + (1 - v / max) * (Ht - T - B);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Open breaks per day by cause">`;
    for (let v = 0; v <= max; v += Math.ceil(max / 4)) s += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`;
    all.forEach((bs, d) => {
      const x = L + 14 + d * ((W - L - 20) / 5); let acc = 0;
      CAUSES.forEach((c, i) => { const n = bs.filter((b) => b.cause === c).length; if (!n) return; s += `<rect x="${x}" y="${y(acc + n)}" width="${bw}" height="${y(acc) - y(acc + n)}" fill="${COL[i]}"><title>${c}: ${n}</title></rect>`; acc += n; });
      s += `<text x="${x + bw / 2}" y="${Ht - 9}" font-size="10.5" text-anchor="middle" fill="${d === cur ? "#17181c" : "#5d6170"}" font-weight="${d === cur ? 700 : 400}">${DAYS[d].slice(5)}</text>`;
    });
    return s + "</svg>" + `<div class="small" style="display:flex;flex-wrap:wrap;gap:4px 12px">${CAUSES.map((c, i) => `<span><span style="display:inline-block;width:10px;height:10px;background:${COL[i]};border-radius:2px"></span> ${c}</span>`).join("")}</div>`;
  }
  function report(D, bs, cleared, tol) {
    const srcs = { chain_events: D.events.map((e) => [e.tx, e.d, e.t, e.ins, e.from, e.to, e.q]), register: D.reg, register_posted_tx: [...D.posted].sort(), bank_position_rows: D.rows, bank_cash_rows: D.cash };
    return { report: "Daily register reconciliation (synthetic demo data)", business_date: D.date, register_cutoff: CUTOFF, rule_version: "demo-1", cash_tolerance_eur: tol / 100,
      source_checksums_fnv1a_not_cryptographic: Object.fromEntries(Object.entries(srcs).map(([k, v]) => [k, fnv(JSON.stringify(v))])),
      control_totals: Object.fromEntries(Object.keys(INS).map((ins) => [ins, { isin: INS[ins].isin, chain: Object.values(D.chain[ins]).reduce((a, b) => a + b, 0), register: Object.values(D.reg[ins]).reduce((a, b) => a + b, 0), bank_files: D.rows.filter((x) => x.ins === ins).reduce((a, x) => a + x.units, 0), unit: "10^-" + INS[ins].dec }])),
      open_breaks: bs.map((b) => ({ id: b.id, status: b.status, first_seen: b.first, days_open: b.open, check: b.check, instrument: b.ins, isin: INS[b.ins].isin, holder: b.holder, bank: BANKS[b.bank], chain: b.chain, register: b.reg === undefined ? null : b.reg, bank_value: b.bankv, difference: b.diff, unit: b.check === "cash" ? "EUR cents" : "10^-" + INS[b.ins].dec, cause: b.cause, owner: b.owner, action: b.detail, evidence_tx: b.txs })),
      cleared_since_previous_day: cleared.map((b) => ({ id: b.id, cause: b.cause, instrument: b.ins, holder: b.holder })) };
  }
  const dl = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

  function render() {
    const tol = document.getElementById("cl-tol").checked ? 5 : 0;
    const all = runAll(tol), exact = runAll(0), D = M.days[cur], bs = all[cur];
    const cleared = cur ? all[cur - 1].filter((b) => !bs.some((x) => x.id === b.id)) : [];
    const tc = truthCheck(exact), hidden = exact[cur].length - bs.length;
    document.getElementById("cl-days").innerHTML = DAYS.map((d, i) => `<button class="${i === cur ? "on" : ""}" data-d="${i}">${d}</button>`).join("");
    document.querySelectorAll("#cl-days button").forEach((b) => (b.onclick = () => { cur = +b.dataset.d; render(); }));
    const nNew = bs.filter((b) => b.status === "new").length, aged = bs.filter((b) => b.open >= 3).length;
    document.getElementById("cl-stats").innerHTML = `
      <div class="card"><div class="label">Open breaks, ${D.date}</div><div class="stat">${bs.length} <small>${nNew} new · ${bs.length - nNew} carried · ${cleared.length} cleared</small></div><div class="note">${bs.filter((b) => b.check === "units").length} position, ${bs.filter((b) => b.check === "cash").length} cash${hidden ? ` · <b style="color:var(--bad)">${hidden} hidden by the tolerance</b>` : ""}</div></div>
      <div class="card"><div class="label">Open 3 business days or more</div><div class="stat" style="color:${aged ? "var(--bad)" : "var(--good)"}">${aged}</div><div class="note">Unexplained: ${bs.filter((b) => b.cause === "unexplained").length}</div></div>
      <div class="card"><div class="label">Classifier vs injected faults, all 5 days</div><div class="stat">${tc.matched}/${tc.total}</div><div class="note">breaks given the cause that was injected · faults never found: ${tc.missed.length}</div></div>`;
    document.getElementById("cl-chart").innerHTML = `<div class="label">Open breaks per evening, by cause</div>${chart(all)}`;
    document.getElementById("cl-totals").innerHTML = `<div class="label">Control totals per instrument, ${D.date}</div><div class="tablewrap" style="border:0"><table><tr><th>Instrument</th><th>On chain</th><th>Register</th><th>Bank files</th></tr>${Object.keys(INS).map((ins) => {
      const c = Object.values(D.chain[ins]).reduce((a, b) => a + b, 0), r = Object.values(D.reg[ins]).reduce((a, b) => a + b, 0), b = D.rows.filter((x) => x.ins === ins).reduce((a, x) => a + x.units, 0);
      const cell = (v) => `<td class="mono"${v !== c ? ' style="color:var(--bad);font-weight:650"' : ""}>${qty(ins, v)}</td>`;
      return `<tr><td><b>${ins}</b><div class="small note">${esc(INS[ins].type)}</div></td><td class="mono">${qty(ins, c)}</td>${cell(r)}${cell(b)}</tr>`; }).join("")}</table></div>
      <div class="note small">Totals can agree while holders disagree: a transfer between two holders that is not yet registered leaves the total unchanged.</div>`;
    const pill = (c) => `<span class="pill ${c === "unexplained" ? "bad" : c.startsWith("rounding") ? "warn" : c === "transfer not yet registered" ? "info" : "bad"}">${esc(c)}</span>`;
    const val = (b, v) => (v === undefined ? '<span class="note">no entry</span>' : v === null ? "" : b.check === "cash" ? eur(v) : qty(b.ins, v));
    document.getElementById("cl-breaks").innerHTML = bs.length ? `<table><tr><th>Break</th><th>Instrument · holder</th><th>Chain</th><th>Register</th><th>Bank</th><th>Diff</th><th>Cause and action</th></tr>${bs.map((b) => `<tr>
      <td class="mono small">${b.id}<div class="note">${b.check} · ${b.status}${b.open > 1 ? ` · ${b.open} days` : ""}</div></td>
      <td><b>${b.ins}</b>${b.pay ? ` <span class="note small">${b.pay}</span>` : ""}<div class="small">${b.holder} <span class="mono note">${esc(M.H.find((h) => h.id === b.holder).wallet)}</span></div><div class="note small">${esc(BANKS[b.bank])}</div></td>
      <td class="mono">${val(b, b.chain)}</td><td class="mono">${val(b, b.reg)}</td><td class="mono">${val(b, b.bankv)}</td>
      <td class="mono" style="color:var(--bad)">${b.check === "cash" ? eur(b.diff) : (b.diff > 0 ? "+" : "") + qty(b.ins, b.diff)}</td>
      <td>${pill(b.cause)}${b.open >= 3 ? ' <span class="pill bad">aged</span>' : ""}<div class="small" style="margin-top:4px">${esc(b.detail)}</div><div class="note small">Owner: ${esc(b.owner)}</div></td></tr>`).join("")}</table>` : '<div class="card"><span class="pill good">no breaks</span></div>';
    document.getElementById("cl-cleared").innerHTML = cleared.length ? `<div class="label" style="margin-top:14px">Cleared since ${DAYS[cur - 1]}</div>${cleared.map((b) => `<span class="pill good" style="margin:2px">${b.id} · ${b.ins} ${b.holder} · ${esc(b.cause)}</span>`).join(" ")}` : "";
    document.getElementById("cl-src").innerHTML = `<div class="grid2" style="margin-top:8px"><div><div class="label">On-chain events up to ${D.date}</div><pre style="max-height:260px">${D.events.map((e) => `${DAYS[e.d].slice(5)} ${e.t} ${e.tx} ${e.ins.padEnd(6)} ${(e.from || "mint/burn").padEnd(4)} → ${(e.to || "burn").padEnd(4)} ${qty(e.ins, e.q).padStart(9)}${D.posted.has(e.tx) ? "" : "  not in register"}`).join("\n")}</pre></div>
      <div><div class="label">Corporate actions and payments</div>${PAY.map((p) => `<div class="small" style="margin:6px 0"><b>${p.id}</b> ${DAYS[p.d]} · ${esc(p.kind)}: ${esc(p.note)}</div>`).join("")}<div class="label" style="margin-top:10px">Bank position rows (${D.rows.length})</div><pre style="max-height:150px">${D.rows.map((x) => `${x.bank} ${x.acct} ${x.holder} ${x.ins.padEnd(6)} ${qty(x.ins, x.units).padStart(9)}`).join("\n")}</pre></div></div>`;
    const rep = report(D, bs, cleared, tol);
    document.getElementById("cl-json").onclick = () => dl(`reconciliation-${D.date}.json`, JSON.stringify(rep, null, 2), "application/json");
    document.getElementById("cl-csv").onclick = () => { const q = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`; dl(`breaks-${D.date}.csv`, [["id", "status", "first_seen", "days_open", "check", "instrument", "isin", "holder", "bank", "chain", "register", "bank_value", "difference", "unit", "cause", "owner", "action"].join(","), ...rep.open_breaks.map((b) => [b.id, b.status, b.first_seen, b.days_open, b.check, b.instrument, b.isin, b.holder, b.bank, b.chain, b.register, b.bank_value, b.difference, b.unit, b.cause, b.owner, b.action].map(q).join(","))].join("\n"), "text/csv"); };
  }
  window.addEventListener("DOMContentLoaded", () => {
    M = build();
    document.getElementById("cl-tol").onchange = render;
    document.getElementById("cl-rules").innerHTML = `<ol class="small" style="margin:8px 0 0 18px;padding:0">
      <li>Holder has tokens on chain and no register entry: <b>holder missing from register</b>.</li>
      <li>Bank file has several rows for one account and their sum is a multiple of the chain balance: <b>duplicate row in bank position file</b>.</li>
      <li>Register differs from chain, bank agrees with chain, and the on-chain transfers missing from the register explain the difference exactly: <b>transfer not yet registered</b>. Overdue if any of them was sent before a ${CUTOFF} cut-off.</li>
      <li>Chain and register agree, bank differs by exactly the tokens burned in a corporate action: <b>missed corporate action at bank</b>.</li>
      <li>Cash booked by the bank is recomputed with common alternative methods (per-token rounding, truncation); if one matches exactly, the break is <b>rounding</b> with the method named. A missing booking is a missed corporate action.</li>
      <li>Anything else: <b>unexplained</b>, owned by the reconciliation team.</li></ol>`;
    render();
  });
})();
