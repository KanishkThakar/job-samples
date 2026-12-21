/* Rent payment matching test set (demo). An invented landlord with twelve current leases (ten flats and two commercial
   units, one with an index clause) and one lease that ended in January issues rent notices for February and March 2027, each with an OCR
   reference carrying a Luhn check digit. Three bank files arrive: a Bankgiro file, a Swish settlement file that is
   imported twice, and a bank account file with a transfer that has no reference. Traps are planted on purpose: a
   mistyped OCR reference, one transfer covering two months, a partial payment, two flatmates paying half each, rent
   paid from a tenant's old account after a move, an index increase starting in the middle of February, a commercial
   lease created from the residential template (no VAT), a deposit paid together with the first rent, a duplicate
   import, and clean payments that should match. Every payment carries hand-marked allocation lines. Each matching
   version computes its own notices (index, proration, VAT) and allocations and is scored on right matches, wrong
   matches and payments left unmatched, plus tenants wrongly shown in arrears. Rent, index, VAT, deposit and
   bookkeeping rules are simplified placeholders, not Swedish law; index values are invented. All people, firms,
   accounts and amounts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const r2 = (x) => Math.round(x * 100) / 100;
  const kr = (n) => `${(Math.round(n * 100) / 100).toLocaleString("en-GB", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} kr`;
  const near0 = (x) => Math.abs(x) < 0.005;

  // ---------- OCR references: "7" + lease number + YYMM + Luhn check digit (a placeholder for real OCR rules) ----------
  const luhnSum = (s) => { let sum = 0; for (let i = 0; i < s.length; i++) { let d = +s[s.length - 1 - i]; if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; } sum += d; } return sum; };
  const luhnValid = (s) => /^\d{2,}$/.test(s) && luhnSum(s) % 10 === 0;
  const withCheck = (p) => { for (let c = 0; c < 10; c++) if (luhnValid(p + c)) return p + c; return null; };
  const ocr = (no, period) => withCheck(`7${no}${period.slice(2, 4)}${period.slice(5, 7)}`);
  // One adjacent transposition or one changed digit away (the typing slips a fuzzy matcher may forgive).
  function oneSlip(a, b) {
    if (a.length !== b.length || a === b) return false;
    const diff = []; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff.push(i);
    if (diff.length === 1) return true;
    return diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]];
  }

  // ---------- Leases (all invented). Fake account numbers start with 9300. ----------
  const LEASES = [
    { id: "L-101", no: 101, unit: "Flat 1A, Hagmo Court", type: "residential", tmpl: "residential", tenant: "Edvin Saltmark", tid: "T1", rent: 9450, from: "2024-05-01", accounts: ["9300-0101 11"] },
    { id: "L-102", no: 102, unit: "Flat 1B, Hagmo Court", type: "residential", tmpl: "residential", tenant: "Alma Grenholm and Kasper Lindvik", tid: "T2", rent: 8200, from: "2025-09-01", accounts: ["9300-0102 21", "9300-0102 22"] },
    { id: "L-103", no: 103, unit: "Flat 2A, Hagmo Court", type: "residential", tmpl: "residential", tenant: "Ines Brattvik", tid: "T3", rent: 10780, from: "2023-02-01", accounts: ["9300-0103 31"] },
    { id: "L-104", no: 104, unit: "Flat 2B, Hagmo Court", type: "residential", tmpl: "residential", tenant: "Oskar Hedmyra", tid: "T4", rent: 9960, from: "2022-10-01", accounts: ["9300-0104 41"] },
    { id: "L-105", no: 105, unit: "Flat 3A, Hagmo Court", type: "residential", tmpl: "residential", tenant: "Siv Tallmo", tid: "T5", rent: 11240, from: "2024-01-01", accounts: ["9300-0105 51"] },
    { id: "L-099", no: 99, unit: "Flat 1C, Hagmo Court", type: "residential", tmpl: "residential", tenant: "Nils Ormträsk", tid: "T6", rent: 8900, from: "2021-06-01", to: "2027-01-31", accounts: ["9300-0099 61"] },
    { id: "L-106", no: 106, unit: "Flat 3B, Hagmo Court", type: "residential", tmpl: "residential", tenant: "Nils Ormträsk", tid: "T6", rent: 10150, from: "2027-02-01", accounts: [] },
    { id: "L-201", no: 201, unit: "Café unit, Saltby Yard", type: "commercial", tmpl: "residential", vatProperty: true, tenant: "Kornmo Coffee AB", tid: "T7", rent: 18000, from: "2026-11-01", accounts: ["9300-0201 71"] },
    { id: "L-202", no: 202, unit: "Office 2, Saltby Yard", type: "commercial", tmpl: "commercial", vatProperty: true, tenant: "Vindö Design AB", tid: "T8", rent: 24000, from: "2023-04-01", index: { base: 400.0, now: 414.0, from: "2027-02-15" }, accounts: ["9300-0202 81"] },
    { id: "L-107", no: 107, unit: "Flat 4A, Hagmo Court", type: "residential", tmpl: "residential", tenant: "Lova Kärrby", tid: "T9", rent: 9300, deposit: 18600, from: "2027-02-01", accounts: [] },
    { id: "L-108", no: 108, unit: "Flat 4B, Hagmo Court", type: "residential", tmpl: "residential", tenant: "Tove Granlid", tid: "T10", rent: 8750, from: "2025-03-01", accounts: ["9300-0108 01"] },
    { id: "L-109", no: 109, unit: "Flat 5A, Hagmo Court", type: "residential", tmpl: "residential", tenant: "Hampus Ekmyr", tid: "T11", rent: 9120, from: "2024-08-01", accounts: ["9300-0109 11"] },
    { id: "L-110", no: 110, unit: "Flat 5B, Hagmo Court", type: "residential", tmpl: "residential", tenant: "Selma Rödvik", tid: "T12", rent: 7640, from: "2026-04-01", accounts: ["9300-0110 21"] },
  ];
  const LB = Object.fromEntries(LEASES.map((l) => [l.id, l]));
  const PERIODS = ["2027-02", "2027-03"];
  const daysIn = (p) => new Date(Date.UTC(+p.slice(0, 4), +p.slice(5, 7), 0)).getUTCDate();
  const activeOn = (l, day) => l.from <= day && (!l.to || l.to >= day);
  const VAT_RATE = 0.25; // placeholder: commercial premises in a VAT-registered property; residential rent exempt

  // Notices as a given matching version computes them.
  function notices(s) {
    const out = [];
    for (const l of LEASES) for (const p of PERIODS) {
      if (!activeOn(l, p + "-01")) continue;
      let rent = l.rent, calc = `${kr(l.rent)} a month`;
      if (l.index) {
        const nw = Math.round((l.rent * l.index.now) / l.index.base), eff = l.index.from, D = daysIn(p);
        const before = eff.slice(0, 7) === p ? +eff.slice(8, 10) - 1 : eff.slice(0, 7) > p ? D : 0;
        const ix = `${kr(l.rent)} × ${l.index.now.toFixed(1)} / ${l.index.base.toFixed(1)} = ${kr(nw)} from ${eff}`;
        if (before === 0 || before === D) { rent = before === D ? l.rent : nw; calc = `${ix}; ${p}: ${kr(rent)}`; }
        else if (s.increase === "whole") { rent = nw; calc = `${ix}; whole ${p} at the new rent: ${kr(nw)}`; }
        else if (s.increase === "next") { rent = l.rent; calc = `${ix}; new rent only from the next period: ${kr(l.rent)}`; }
        else { rent = r2((l.rent * before) / D + (nw * (D - before)) / D); calc = `${ix}; ${p}: ${kr(l.rent)} × ${before}/${D} + ${kr(nw)} × ${D - before}/${D} = ${kr(rent)}`; }
      }
      const vatOn = s.vat === "premises" ? l.type === "commercial" && !!l.vatProperty : l.tmpl === "commercial";
      const vat = vatOn ? r2(rent * VAT_RATE) : 0;
      out.push({ lease: l.id, period: p, ocr: ocr(l.no, p), rent, vat, total: r2(rent + vat), calc: calc + (vatOn ? `; VAT 25% ${kr(vat)}` : "; no VAT") });
    }
    return out;
  }

  // ---------- Bank files (all invented). Gold allocation lines are marked by hand. ----------
  const O = (id, p) => ocr(LB[id].no, p);
  const typo = (() => { const s = O("L-103", "2027-02").split(""); for (let i = 3; i < s.length - 1; i++) if (s[i] !== s[i + 1] && !((s[i] === "0" && s[i + 1] === "9") || (s[i] === "9" && s[i + 1] === "0"))) { [s[i], s[i + 1]] = [s[i + 1], s[i]]; break; } return s.join(""); })();
  const L = (lease, period, comp, amount) => ({ lease, period, comp, amount });
  const PAY = [
    { tx: "TX-90109", file: "Bankgiro file 2027-02-01", date: "2027-01-25", ch: "Bankgiro", payer: "Lova Kärrby", acct: "9300-0107 91", ref: O("L-107", "2027-02"), amount: 27900, sit: "First rent and the deposit in one payment", gold: [L("L-107", "2027-02", "rent", 9300), L("L-107", null, "deposit", 18600)] },
    { tx: "TX-90105", file: "Bankgiro file 2027-02-01", date: "2027-01-26", ch: "Bankgiro", payer: "Oskar Hedmyra", acct: "9300-0104 41", ref: O("L-104", "2027-02"), amount: 19920, sit: "February and March in one transfer, February's reference", gold: [L("L-104", "2027-02", "rent", 9960), L("L-104", "2027-03", "rent", 9960)] },
    { tx: "TX-90101", file: "Bankgiro file 2027-02-01", date: "2027-01-27", ch: "Bankgiro", payer: "Edvin Saltmark", acct: "9300-0101 11", ref: O("L-101", "2027-02"), amount: 9450, sit: "Clean payment", gold: [L("L-101", "2027-02", "rent", 9450)] },
    { tx: "TX-90102", file: "Bankgiro file 2027-02-01", date: "2027-01-28", ch: "Bankgiro", payer: "Alma Grenholm", acct: "9300-0102 21", ref: O("L-102", "2027-02"), amount: 4100, sit: "Flatmate 1 pays half", gold: [L("L-102", "2027-02", "rent", 4100)] },
    { tx: "TX-90103", file: "Bankgiro file 2027-02-01", date: "2027-01-28", ch: "Bankgiro", payer: "Kasper Lindvik", acct: "9300-0102 22", ref: O("L-102", "2027-02"), amount: 4100, sit: "Flatmate 2 pays the other half: same day, amount and reference, other account", gold: [L("L-102", "2027-02", "rent", 4100)] },
    { tx: "TX-90107", file: "Bankgiro file 2027-02-01", date: "2027-01-28", ch: "Bankgiro", payer: "Kornmo Coffee AB", acct: "9300-0201 71", ref: O("L-201", "2027-02"), amount: 22500, sit: "Commercial rent with VAT; the lease was created from the residential template", gold: [L("L-201", "2027-02", "rent", 18000), L("L-201", "2027-02", "vat", 4500)] },
    { tx: "TX-90104", file: "Bankgiro file 2027-02-01", date: "2027-01-29", ch: "Bankgiro", payer: "Ines Brattvik", acct: "9300-0103 31", ref: typo, amount: 10780, sit: `Two digits of the OCR reference swapped (${O("L-103", "2027-02")} typed as ${typo})`, gold: [L("L-103", "2027-02", "rent", 10780)] },
    { tx: "TX-90106", file: "Bankgiro file 2027-02-01", date: "2027-01-29", ch: "Bankgiro", payer: "Siv Tallmo", acct: "9300-0105 51", ref: O("L-105", "2027-02"), amount: 6000, sit: "Partial payment", gold: [L("L-105", "2027-02", "rent", 6000)] },
    { tx: "TX-90108", file: "Bankgiro file 2027-02-01", date: "2027-01-29", ch: "Bankgiro", payer: "Vindö Design AB", acct: "9300-0202 81", ref: O("L-202", "2027-02"), amount: 30525, sit: "Index increase from 15 February, paid as the lease says", gold: [L("L-202", "2027-02", "rent", 24420), L("L-202", "2027-02", "vat", 6105)] },
    { tx: "TX-90110", file: "Swish settlement 2027-01-28", date: "2027-01-28", ch: "Swish", payer: "Tove Granlid", acct: "9300-0108 01", ref: O("L-108", "2027-02"), amount: 8750, sit: "Clean payment", gold: [L("L-108", "2027-02", "rent", 8750)] },
    { tx: "TX-90111", file: "Swish settlement 2027-01-28", date: "2027-01-28", ch: "Swish", payer: "Hampus Ekmyr", acct: "9300-0109 11", ref: O("L-109", "2027-02"), amount: 9120, sit: "Clean payment", gold: [L("L-109", "2027-02", "rent", 9120)] },
    { tx: "TX-90112", file: "Swish settlement 2027-01-28", date: "2027-01-28", ch: "Swish", payer: "Selma Rödvik", acct: "9300-0110 21", ref: O("L-110", "2027-02"), amount: 7640, sit: "Clean payment", gold: [L("L-110", "2027-02", "rent", 7640)] },
    { tx: "TX-90110", file: "Swish settlement 2027-01-28 (imported again 2027-01-29)", date: "2027-01-28", ch: "Swish", payer: "Tove Granlid", acct: "9300-0108 01", ref: O("L-108", "2027-02"), amount: 8750, sit: "Same file imported twice", gold: null },
    { tx: "TX-90111", file: "Swish settlement 2027-01-28 (imported again 2027-01-29)", date: "2027-01-28", ch: "Swish", payer: "Hampus Ekmyr", acct: "9300-0109 11", ref: O("L-109", "2027-02"), amount: 9120, sit: "Same file imported twice", gold: null },
    { tx: "TX-90112", file: "Swish settlement 2027-01-28 (imported again 2027-01-29)", date: "2027-01-28", ch: "Swish", payer: "Selma Rödvik", acct: "9300-0110 21", ref: O("L-110", "2027-02"), amount: 7640, sit: "Same file imported twice", gold: null },
    { tx: "TX-90113", file: "Bank account file 2027-02-02", date: "2027-02-01", ch: "Bank transfer", payer: "Nils Ormträsk", acct: "9300-0099 61", ref: "", msg: "rent February", amount: 10150, sit: "No reference, sent from the account he used for his old flat", gold: [L("L-106", "2027-02", "rent", 10150)] },
  ];

  // ---------- Matching versions ----------
  const OPTS = {
    dup: ["Duplicate check", { none: "none", dar: "same date, amount and reference", txid: "same bank transaction id" }],
    ocrm: ["OCR matching", { exact: "exact reference only", fuzzy: "also one slip away when the check digit fails and the amount fits" }],
    fallback: ["No usable reference", { none: "leave unmatched", acctLease: "lease the payer account was last used for", acctTenant: "that tenant's current lease" }],
    alloc: ["Allocate to", { single: "the referenced notice only", oldest: "open notices, oldest first" }],
    partial: ["Amounts", { exact: "must equal whole notices", allow: "partial and overpayment allowed" }],
    deposit: ["Deposit", { rent: "treat as rent", split: "split off when the amount is rent plus the open deposit" }],
    vat: ["VAT on rent", { template: "from the lease template", premises: "from the premises: commercial in a VAT-registered property" }],
    increase: ["Index increase inside a period", { whole: "whole period at the new rent", prorate: "prorate by days", next: "from the next period" }],
  };
  const V = {
    v1: { label: "Matching v1", dup: "none", ocrm: "exact", fallback: "none", alloc: "single", partial: "exact", deposit: "rent", vat: "premises", increase: "whole" },
    v2: { label: "Matching v2", dup: "dar", ocrm: "fuzzy", fallback: "acctLease", alloc: "oldest", partial: "allow", deposit: "rent", vat: "template", increase: "whole" },
  };
  const OWN = { label: "Your rules", dup: "txid", ocrm: "fuzzy", fallback: "acctTenant", alloc: "oldest", partial: "allow", deposit: "split", vat: "premises", increase: "prorate" };

  function run(s) {
    const N = notices(s).map((n) => Object.assign({}, n, { rOpen: n.rent, vOpen: n.vat }));
    const openT = (n) => r2(n.rOpen + n.vOpen), dep = {}; LEASES.forEach((l) => (dep[l.id] = l.deposit || 0));
    const seen = new Set();
    const res = PAY.map((p) => {
      const key = s.dup === "txid" ? p.tx : s.dup === "dar" ? `${p.date}|${p.amount}|${p.ref}` : null;
      if (key && seen.has(key)) return { p, ignored: true, lines: [], how: `skipped as a duplicate (${OPTS.dup[1][s.dup]})` };
      if (key) seen.add(key);
      let lease = null, start = null, how = "";
      const hit = N.find((n) => n.ocr === p.ref);
      if (hit) { lease = hit.lease; start = hit; how = `OCR ${p.ref} is the ${hit.period} notice of ${hit.lease}`; }
      else if (p.ref && s.ocrm === "fuzzy" && !luhnValid(p.ref)) {
        const c = N.filter((n) => oneSlip(n.ocr, p.ref) && Math.abs(openT(n) - p.amount) < 0.005);
        if (c.length === 1) { lease = c[0].lease; start = c[0]; how = `check digit fails; ${c[0].ocr} is one slip away and its amount fits`; }
      }
      if (!lease && s.fallback !== "none") {
        const old = LEASES.find((l) => l.accounts.includes(p.acct));
        if (old && s.fallback === "acctLease") { lease = old.id; how = `payer account last used for ${old.id}`; }
        if (old && s.fallback === "acctTenant") { const cur = LEASES.find((l) => l.tid === old.tid && activeOn(l, p.date.slice(0, 7) === "2027-01" ? "2027-02-01" : p.date)); if (cur) { lease = cur.id; how = `payer account belongs to ${old.tenant}, whose current lease is ${cur.id}`; } }
      }
      if (!lease) return { p, lines: [{ lease: null, period: null, comp: "suspense", amount: p.amount }], how: p.ref ? `no notice has reference ${p.ref}` : "no reference and no rule to place it" };
      const opens = N.filter((n) => n.lease === lease && openT(n) > 0.005).sort((a, b) => (a.period < b.period ? -1 : 1));
      const targets = s.alloc === "single" ? (start ? [start] : opens.slice(0, 1)) : opens;
      let amt = p.amount; const lines = [];
      if (s.deposit === "split" && dep[lease] > 0 && targets.length && Math.abs(amt - (openT(targets[0]) + dep[lease])) < 0.005) { lines.push({ lease, period: null, comp: "deposit", amount: dep[lease] }); amt = r2(amt - dep[lease]); }
      if (s.partial === "exact") {
        let ok = false, sum = 0; for (const t of targets) { sum = r2(sum + openT(t)); if (Math.abs(sum - amt) < 0.005) { ok = true; break; } }
        if (!ok) return { p, lines: [{ lease: null, period: null, comp: "suspense", amount: p.amount }], how: how + `; ${kr(amt)} is not a whole number of open notices, so it waits in suspense` };
      }
      if (lines.length) dep[lease] = 0;
      for (const t of targets) {
        if (amt < 0.005) break;
        const take = Math.min(amt, openT(t)), rp = r2((take * t.rOpen) / openT(t)), vp = r2(take - rp);
        if (rp > 0) lines.push({ lease, period: t.period, comp: "rent", amount: rp });
        if (vp > 0) lines.push({ lease, period: t.period, comp: "vat", amount: vp });
        t.rOpen = r2(t.rOpen - rp); t.vOpen = r2(t.vOpen - vp); amt = r2(amt - take);
      }
      if (amt > 0.005) lines.push({ lease, period: null, comp: "credit", amount: amt });
      return { p, lines, how };
    });
    return { N, res };
  }
  const key = (ls) => ls.map((l) => `${l.lease}|${l.period}|${l.comp}|${l.amount.toFixed(2)}`).sort().join(";");
  const GOLD_N = notices(OWN); // correct notices: prorated index increase, VAT from the premises
  const goldArrears = () => { const open = {}; GOLD_N.filter((n) => n.period === "2027-02").forEach((n) => (open[n.lease] = n.total)); PAY.forEach((p) => (p.gold || []).forEach((l) => { if (l.period === "2027-02") open[l.lease] = r2(open[l.lease] - l.amount); })); return open; };
  const GOLD_AR = goldArrears();

  function score(o) {
    const rows = o.res.map((r) => {
      const g = r.p.gold;
      let st;
      if (g === null) st = r.ignored ? "right" : "wrong";
      else if (r.ignored || (r.lines.length === 1 && r.lines[0].comp === "suspense")) st = "unmatched";
      else st = key(r.lines) === key(g) ? "right" : "wrong";
      return Object.assign({ st }, r);
    });
    const ar = {}; o.N.filter((n) => n.period === "2027-02").forEach((n) => (ar[n.lease] = r2(n.rOpen + n.vOpen)));
    const chased = Object.keys(ar).filter((id) => ar[id] > (GOLD_AR[id] || 0) + 0.005);
    return { rows, right: rows.filter((r) => r.st === "right").length, wrong: rows.filter((r) => r.st === "wrong").length, unmatched: rows.filter((r) => r.st === "unmatched").length, ar, chased };
  }
  const ACC = (l) => (l.comp === "suspense" ? "Suspense (unmatched payments)" : l.comp === "deposit" ? "Deposits held" : l.comp === "credit" ? "Tenant credit (overpaid or unplaced)" : l.comp === "vat" ? "Output VAT 25%" : l.period === "2027-03" ? "Rent received in advance (March)" : LB[l.lease].type === "commercial" ? "Rent income, commercial (excl. VAT)" : "Rent income, residential (VAT exempt)");
  const ACC_ORDER = ["Rent income, residential (VAT exempt)", "Rent income, commercial (excl. VAT)", "Output VAT 25%", "Rent received in advance (March)", "Deposits held", "Tenant credit (overpaid or unplaced)", "Suspense (unmatched payments)"];
  const ledger = (lineSets) => { const t = {}; ACC_ORDER.forEach((a) => (t[a] = 0)); lineSets.forEach((ls) => ls.forEach((l) => (t[ACC(l)] = r2(t[ACC(l)] + l.amount)))); return t; };
  const RECEIVED = r2(Object.values(Object.fromEntries(PAY.map((p) => [p.tx, p.amount]))).reduce((a, b) => a + b, 0));

  // ---------- UI ----------
  let current = "v1", sel = 0;
  const settings = () => (current === "own" ? OWN : V[current]);
  const lineTxt = (l) => (l.comp === "suspense" ? `suspense ${kr(l.amount)}` : `${l.lease}${l.period ? " " + l.period : ""} ${l.comp} ${kr(l.amount)}`);
  function renderOpts() {
    const s = settings(), el = $("tnf-opts");
    if (current !== "own") { el.innerHTML = `<div class="small">${Object.entries(OPTS).map(([k, [lab, ch]]) => `<span class="pill info" style="margin:2px">${esc(lab)}: ${esc(ch[s[k]])}</span>`).join(" ")}</div>`; return; }
    el.innerHTML = `<div class="grid2" style="gap:8px 16px">${Object.entries(OPTS).map(([k, [lab, ch]]) => `<label class="small">${esc(lab)}<select data-k="${k}">${Object.entries(ch).map(([v, t]) => `<option value="${v}" ${s[k] === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`).join("")}</div>`;
    el.querySelectorAll("select").forEach((x) => (x.onchange = () => { OWN[x.dataset.k] = x.value; renderResults(); }));
  }
  function renderResults() {
    const o = run(settings()), S0 = score(o);
    $("tnf-stats").innerHTML = [
      ["Right matches", `${S0.right}<small> / ${PAY.length}</small>`, "allocation lines equal the hand-marked ones, duplicates skipped"],
      ["Wrong matches", S0.wrong, "booked to the wrong lease, period, VAT or deposit, or booked twice"],
      ["Left unmatched", S0.unmatched, "waiting in suspense, or dropped as a false duplicate"],
      ["Tenants wrongly in arrears", S0.chased.length, S0.chased.length ? S0.chased.join(", ") : "nobody chased who already paid"],
    ].map(([l, v, n]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="small note">${esc(n)}</div></div>`).join("");
    const pill = { right: '<span class="pill good">right</span>', wrong: '<span class="pill bad">wrong</span>', unmatched: '<span class="pill warn">unmatched</span>' };
    $("tnf-table").innerHTML = `<tr><th>Bank row</th><th>Payer and reference</th><th>Amount</th><th>Situation</th><th>Hand-marked match</th><th>${esc(settings().label)}</th><th></th></tr>` + S0.rows.map((r, i) => `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td class="small"><span class="mono">${r.p.tx}</span><div class="note">${esc(r.p.file)}</div><div class="note">${r.p.date} · ${esc(r.p.ch)}</div></td><td class="small">${esc(r.p.payer)}<div class="mono note">${esc(r.p.acct)}</div><div class="mono">${r.p.ref ? esc(r.p.ref) : `<span class="note">no ref: ‘${esc(r.p.msg)}’</span>`}</div></td><td class="small mono">${kr(r.p.amount)}</td><td class="small">${esc(r.p.sit)}</td><td class="small">${r.p.gold ? r.p.gold.map((l) => esc(lineTxt(l))).join("<br>") : "skip: duplicate"}</td><td class="small">${r.ignored ? "skipped" : r.lines.map((l) => esc(lineTxt(l))).join("<br>")}</td><td>${pill[r.st]}</td></tr>`).join("");
    $("tnf-table").querySelectorAll("tr[data-i]").forEach((tr) => (tr.onclick = () => { sel = +tr.dataset.i; renderResults(); }));
    const LV = ledger(o.res.filter((r) => !r.ignored).map((r) => r.lines)), LG = ledger(PAY.filter((p) => p.gold).map((p) => p.gold));
    const bookedV = r2(Object.values(LV).reduce((a, b) => a + b, 0));
    $("tnf-ledger").innerHTML = `<tr><th>Account (simplified)</th><th>Correct</th><th>${esc(settings().label)}</th></tr>` + ACC_ORDER.map((a) => `<tr><td class="small">${a}</td><td class="small mono">${kr(LG[a])}</td><td class="small mono" ${near0(LG[a] - LV[a]) ? "" : 'style="background:var(--bad-soft)"'}>${kr(LV[a])}</td></tr>`).join("") + `<tr><td class="small"><b>Booked in total</b> (money received: ${kr(RECEIVED)})</td><td class="small mono">${kr(RECEIVED)}</td><td class="small mono" ${near0(bookedV - RECEIVED) ? "" : 'style="background:var(--bad-soft)"'}>${kr(bookedV)}</td></tr>`;
    $("tnf-arrears").innerHTML = `<tr><th>Lease</th><th>Tenant</th><th>February open, correct</th><th>February open, ${esc(settings().label)}</th></tr>` + Object.keys(S0.ar).map((id) => `<tr><td class="mono small">${id}</td><td class="small">${esc(LB[id].tenant)}</td><td class="small mono">${kr(GOLD_AR[id])}</td><td class="small mono" ${S0.chased.includes(id) ? 'style="background:var(--bad-soft)"' : ""}>${kr(S0.ar[id])}</td></tr>`).join("");
    renderDetail(S0.rows[sel], o);
  }
  function renderDetail(r, o) {
    const p = r.p, lease = (p.gold && p.gold[0] && p.gold[0].lease) || (r.lines[0] && r.lines[0].lease);
    const nv = o.N.filter((n) => n.lease === lease), ng = GOLD_N.filter((n) => n.lease === lease);
    const luhn = p.ref ? `OCR ${p.ref}: Luhn check ${luhnValid(p.ref) ? '<span class="pill good">valid</span>' : '<span class="pill bad">fails</span>'}` : `No OCR reference; message ‘${esc(p.msg)}’ from account ${esc(p.acct)}`;
    $("tnf-detail").innerHTML = `<div class="label">${esc(p.tx)} · ${esc(p.payer)} · ${kr(p.amount)}</div><div class="small">${luhn}. ${esc(settings().label)}: ${esc(r.how)}.</div>
      ${lease ? `<div class="label" style="margin-top:12px">Notices for ${esc(lease)} (${esc(LB[lease].unit)}, ${LB[lease].type})</div><table><tr><th>Period</th><th>OCR</th><th>Correct notice</th><th>${esc(settings().label)} notice</th></tr>${ng.map((n, i) => `<tr><td class="small">${n.period}</td><td class="mono small">${n.ocr}</td><td class="small">${kr(n.total)}<div class="note">${esc(n.calc)}</div></td><td class="small" ${nv[i] && near0(nv[i].total - n.total) ? "" : 'style="background:var(--bad-soft)"'}>${nv[i] ? `${kr(nv[i].total)}<div class="note">${esc(nv[i].calc)}</div>` : "none"}</td></tr>`).join("")}</table>` : ""}
      <div class="grid2" style="margin-top:12px"><div><div class="label">Hand-marked lines</div><pre style="margin:0;white-space:pre-wrap">${p.gold ? esc(p.gold.map(lineTxt).join("\n")) : "skip: same bank transaction already imported"}</pre></div><div><div class="label">${esc(settings().label)} lines</div><pre style="margin:0;white-space:pre-wrap">${r.ignored ? "skipped" : esc(r.lines.map(lineTxt).join("\n"))}</pre></div></div>`;
  }
  function render() {
    $("tnf-tabs").innerHTML = [["v1", V.v1.label], ["v2", V.v2.label], ["own", OWN.label]].map(([k, l]) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${esc(l)}</button>`).join("");
    $("tnf-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.k; render(); }));
    renderOpts(); renderResults();
  }
  window.addEventListener("DOMContentLoaded", render);
})();
