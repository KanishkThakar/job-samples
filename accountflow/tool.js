/* Bank reconciliation matching test set (demo). Synthetic bank statement lines and ledger entries on account 1920
   for three invented client companies, with hard cases planted on purpose and matched by hand. Three matching
   versions run in the page; a scorer counts correct matches, wrong matches that still balance, and items that
   should have been left open for an accountant. All firms, amounts, references and rates are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const $ = (id) => document.getElementById(id);
  // Money is held in øre (integers) so sums are exact.
  const kr = (o) => { const neg = o < 0, a = Math.abs(o), s = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); return (neg ? "−" : "") + s + "." + String(a % 100).padStart(2, "0"); };
  const day = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
  const dm = (s) => s.slice(8, 10) + "." + s.slice(5, 7);
  const sum = (xs) => xs.reduce((a, x) => a + x.amt, 0);
  const byDateId = (a, b) => day(a.date) - day(b.date) || (a.id < b.id ? -1 : 1);

  const CLIENTS = [
    { code: "A", name: "Trevikko Engros AS", what: "wholesaler" },
    { code: "B", name: "Snelumo Kafe AS", what: "café" },
    { code: "C", name: "Kvarbel Bygg AS", what: "builder" },
  ];
  const ACCT = { "7770": "bank and card fees", "8060": "currency gain", "8160": "currency loss" };

  // ---------- Test set ----------
  function build() {
    const R = rng(4102);
    const bank = [], gl = [], gold = [], openItems = [];
    const nB = {}, nG = {}; let vno = 40100;
    const B = (c, date, amt, cp, kid, info, x) => { nB[c] = (nB[c] || 0) + 1; const id = `B-${c}-${String(nB[c]).padStart(2, "0")}`; bank.push(Object.assign({ id, client: c, date, amt, cp, kid, info }, x || {})); return id; };
    const G = (c, date, amt, cp, ref, text, contra, x) => { nG[c] = (nG[c] || 0) + 1; const id = `G-${c}-${String(nG[c]).padStart(2, "0")}`; gl.push(Object.assign({ id, client: c, date, amt, cp, ref, text, contra, voucher: String(++vno) }, x || {})); return id; };
    const gold1 = (c, b, g, tag, why, x) => gold.push(Object.assign({ client: c, bank: b, gl: g, tag, why }, x || {}));
    const open1 = (c, side, id, tag, why) => openItems.push({ client: c, side, id, tag, why });
    const oct = (d) => "2026-10-" + String(d).padStart(2, "0");
    const NAMES = { A: ["Morvika AS", "Tessundo AS", "Halbrino AS", "Eskelo AS", "Vintaro AS", "Grunvik Trelast AS", "Rokkelo Emballasje AS"],
      B: ["Pirello Kaffe AS", "Musvelo Bakst AS", "Treskalo AS", "Omnibra Melk AS", "Fjarlo Event AS", "Kvisto AS", "Brumlo AS"],
      C: ["Telvika Bolig AS", "Raskalo AS", "Mjoldra Eiendom AS", "Stabrino Betong AS", "Vrenno AS", "Luvika AS", "Sjarvo Utleie AS"] };
    // Routine pairs: one bank line, one ledger entry, a KID or invoice number on both, 0 to 2 days apart.
    for (const c of ["A", "B", "C"]) for (let i = 0; i < 7; i++) {
      const incoming = R() < 0.6, d = 1 + Math.floor(R() * 26), lag = Math.floor(R() * 3), cp = NAMES[c][i];
      const amt = (incoming ? 1 : -1) * (100000 + Math.floor(R() * 3800000));
      const ref = incoming ? "9" + String(Math.floor(R() * 1e6)).padStart(6, "0") : "7" + String(100 + Math.floor(R() * 900));
      const b = B(c, oct(d + lag), amt, cp, incoming ? ref : "", incoming ? "" : "inv " + ref);
      const g = G(c, oct(d), amt, cp, ref, incoming ? "Customer payment" : "Supplier payment inv " + ref, incoming ? "1500" : "2400");
      gold1(c, [b], [g], "routine", "Same reference and amount, booked " + (lag ? lag + " day" + (lag > 1 ? "s" : "") + " apart." : "the same day."));
    }
    // ---- Client A: Trevikko Engros AS ----
    let b = B("A", oct(8), 3125000, "Kalvero AS", "", "inv 9120 9121 9122");
    let g = [G("A", oct(8), 1250000, "Kalvero AS", "9120", "Customer payment inv 9120", "1500"), G("A", oct(8), 875000, "Kalvero AS", "9121", "Customer payment inv 9121", "1500"), G("A", oct(8), 1000000, "Kalvero AS", "9122", "Customer payment inv 9122", "1500")];
    gold1("A", [b], g, "one-to-many", "One bank payment settles three invoices; the remittance text lists all three numbers.");
    const bP = B("A", oct(15), 450000, "Pellvik AS", "9000041", ""), bS = B("A", oct(15), 450000, "Strandoro AS", "9000058", "");
    const gS = G("A", oct(15), 450000, "Strandoro AS", "9000058", "Customer payment", "1500"), gP = G("A", oct(15), 450000, "Pellvik AS", "9000041", "Customer payment", "1500");
    gold1("A", [bP], [gP], "duplicate amounts", "Two customers paid 4,500.00 on the same day. Only the KID tells them apart.");
    gold1("A", [bS], [gS], "duplicate amounts", "The twin of the case above.");
    const br1 = B("A", oct(8), 1500000, "Bratlo AS", "", ""), br2 = B("A", oct(9), 1500000, "Bratlo AS", "", "");
    const g31 = G("A", oct(8), 500000, "Bratlo AS", "9131", "Customer payment inv 9131", "1500"), g33 = G("A", oct(8), 1000000, "Bratlo AS", "9133", "Customer payment inv 9133", "1500");
    const g32 = G("A", oct(9), 1000000, "Bratlo AS", "9132", "Customer payment inv 9132", "1500"), g34 = G("A", oct(9), 500000, "Bratlo AS", "9134", "Customer payment inv 9134", "1500");
    gold1("A", [br1], [g31, g33], "ambiguous split", "Two 15,000.00 payments with no remittance text and four ledger lines; four different pairs add up to 15,000.00. By hand: the booking dates and the customer’s remittance note decide. Leaving it open is acceptable.", { openOk: true });
    gold1("A", [br2], [g32, g34], "ambiguous split", "Second half of the case above.", { openOk: true });
    b = B("A", oct(20), 2340700, "Veldora GmbH", "", "inv 9150", { cur: "EUR", curAmt: 200000, rate: "11.7035" });
    g = G("A", oct(20), 2324000, "Veldora GmbH", "9150", "Customer payment inv 9150, EUR 2,000.00 at invoice rate 11.62", "1500", { cur: "EUR", curAmt: 200000 });
    gold1("A", [b], [g], "currency", "EUR 2,000.00 booked at the invoice rate, credited at the bank rate. The 167.00 difference is a currency gain (8060).", { acct: "8060" });
    g = G("A", oct(29), -287500, "Solbrekko AS", "7415", "Supplier payment inv 7415", "2400");
    open1("A", "gl", g, "should stay open", "Payment booked on 29 Oct that has not left the account by 4 Nov. Nothing on the statement matches it.");
    // ---- Client B: Snelumo Kafe AS ----
    b = B("B", oct(15), 1807800, "", "", "Card settlement 14.10");
    g = G("B", oct(14), 1840000, "Card terminal", "", "Card sales 14.10 (Z report)", "3000");
    gold1("B", [b], [g], "netted fee", "Settlement paid net of a 322.00 card fee (1.75 %). The fee goes to 7770.", { acct: "7770" });
    b = B("B", oct(19), 1689900, "", "", "Card settlement 17.10 18.10");
    g = [G("B", oct(17), 986000, "Card terminal", "", "Card sales 17.10 (Z report)", "3000"), G("B", oct(18), 734000, "Card terminal", "", "Card sales 18.10 (Z report)", "3000")];
    gold1("B", [b], g, "netted fee", "One weekend settlement for two days of card sales, net of a 301.00 fee (7770).", { acct: "7770" });
    const bi = [B("B", oct(5), 800000, "Orvanto AS", "", "inv 9140 instalment 1/3"), B("B", oct(12), 800000, "Orvanto AS", "", "inv 9140 instalment 2/3"), B("B", oct(19), 800000, "Orvanto AS", "", "inv 9140 instalment 3/3")];
    const bm = B("B", oct(6), 800000, "Mirevo AS", "9000072", "");
    const gm = G("B", oct(6), 800000, "Mirevo AS", "9000072", "Customer payment", "1500");
    g = G("B", oct(19), 2400000, "Orvanto AS", "9140", "Customer payment inv 9140 (3 instalments)", "1500");
    gold1("B", bi, [g], "many-to-one", "Three instalments of 8,000.00, booked as one 24,000.00 entry when the last one arrived.");
    gold1("B", [bm], [gm], "duplicate amounts", "A different customer’s 8,000.00, one day after the first instalment above.");
    b = B("B", "2026-11-02", -1420000, "Halvika Eiendom AS", "", "");
    g = G("B", oct(31), -1420000, "Halvika Eiendom AS", "", "Rent November", "6300");
    gold1("B", [b], [g], "period-end timing", "Rent booked on Saturday 31 Oct, left the account on Monday 2 Nov.");
    b = B("B", oct(31), -8900, "", "", "Account fee October");
    g = G("B", oct(31), -8900, "", "", "Bank fees October", "7770");
    gold1("B", [b], [g], "routine", "Monthly account fee, same day and amount.");
    b = B("B", oct(23), 198000, "", "", "Deposit 9876");
    open1("B", "bank", b, "should stay open", "Deposit with no name and no reference, and nothing in the ledger. An accountant has to find out what it is.");
    // ---- Client C: Kvarbel Bygg AS ----
    const g1 = G("C", oct(12), -875000, "Tindra Stal AS", "7311", "Supplier payment inv 7311", "2400");
    const g2 = G("C", oct(13), 875000, "Tindra Stal AS", "", "Reversal of voucher " + gl.find((x) => x.id === g1).voucher + " (booked twice)", "2400", { reverses: g1 });
    const g3 = G("C", oct(13), -875000, "Tindra Stal AS", "7311", "Supplier payment inv 7311", "2400");
    b = B("C", oct(13), -875000, "Tindra Stal AS", "", "inv 7311");
    gold1("C", [], [g1, g2], "reversal", "A payment booked twice; the first booking and its reversal cancel each other.");
    gold1("C", [b], [g3], "reversal", "The bank line belongs to the booking that stands, not the reversed one.");
    const bo = B("C", "2026-11-02", -630000, "Ormelo Leasing AS", "", "Direct debit");
    const go = G("C", oct(30), -630000, "Brisko Maskin AS", "7790", "Supplier payment inv 7790", "2400");
    open1("C", "bank", bo, "should stay open", "Direct debit to a leasing firm that nobody has booked yet.");
    open1("C", "gl", go, "should stay open", "Payment to a different supplier, same amount, still in transit. Pairing it with the direct debit above balances to the øre and is wrong.");
    const bf = B("C", oct(20), -560000, "Fjelbo Stein AS", "", "inv 7702");
    const bfr = B("C", oct(22), 560000, "Fjelbo Stein AS", "", "Returned: account closed");
    g = G("C", oct(20), -560000, "Fjelbo Stein AS", "7702", "Supplier payment inv 7702", "2400");
    gold1("C", [bf], [g], "reversal", "The payment left the account and matches its booking.");
    open1("C", "bank", bfr, "should stay open", "The bank sent the payment back. The return is not in the ledger yet; an accountant must book it and pay again.");
    b = B("C", oct(27), -4016145, "Hoverna GmbH", "", "inv 7820", { cur: "EUR", curAmt: -345000, rate: "11.6410" });
    g = G("C", oct(27), -3995100, "Hoverna GmbH", "7820", "Supplier payment inv 7820, EUR 3,450.00 at invoice rate 11.58", "2400", { cur: "EUR", curAmt: -345000 });
    gold1("C", [b], [g], "currency", "EUR 3,450.00 paid at a worse rate than booked. The 210.45 difference is a currency loss (8160).", { acct: "8160" });
    gold.forEach((x) => { const bb = bank.filter((y) => x.bank.includes(y.id)), gg = gl.filter((y) => x.gl.includes(y.id)); x.adj = sum(bb) - sum(gg); });
    return { bank, gl, gold, openItems };
  }

  // ---------- Matching versions ----------
  function v1(bank, gl) {
    const usedG = new Set(), out = [];
    for (const b of bank.slice().sort(byDateId)) {
      const c = gl.filter((g) => !usedG.has(g.id) && g.amt === b.amt && Math.abs(day(g.date) - day(b.date)) <= 3).sort(byDateId)[0];
      if (c) { usedG.add(c.id); out.push({ bank: [b.id], gl: [c.id], rule: "amount + date" }); }
    }
    return out;
  }
  // Subsets of xs (size 1..4, in order) whose amounts add up to target.
  function subsets(xs, target, max) {
    const res = [];
    (function rec(i, pick, s) {
      if (res.length >= max) return;
      if (pick.length && s === target) { res.push(pick.slice()); }
      if (pick.length === 4) return;
      for (let j = i; j < xs.length; j++) { pick.push(xs[j]); rec(j + 1, pick, s + xs[j].amt); pick.pop(); }
    })(0, [], 0);
    return res;
  }
  function smart(bank, gl, o) {
    const uB = new Set(), uG = new Set(), out = [];
    const freeB = () => bank.filter((x) => !uB.has(x.id)).sort(byDateId), freeG = () => gl.filter((x) => !uG.has(x.id));
    const take = (bs, gs, rule) => { bs.forEach((x) => uB.add(x.id)); gs.forEach((x) => uG.add(x.id)); out.push({ bank: bs.map((x) => x.id), gl: gs.map((x) => x.id), rule }); };
    const byRef = (a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : byDateId(a, b));
    const pick = (b, cands, rule) => { // one bank line against several candidates: take the first subset, or refuse if more than one fits
      const fits = subsets(cands.slice().sort(byRef), b.amt, o.guard ? 2 : 1);
      if (fits.length === 1 || (fits.length && !o.guard)) take([b], fits[0], rule);
    };
    if (o.reversals) for (const g of gl) if (g.reverses && !uG.has(g.id)) { const f = gl.find((x) => x.id === g.reverses); if (f && !uG.has(f.id) && f.amt + g.amt === 0) take([], [f, g], "reversal pair"); }
    // 1. References: KID and invoice numbers on the bank line against ledger references.
    const refs = (b) => [b.kid].concat(b.info.match(/\b\d{4,7}\b/g) || []).filter(Boolean);
    const comps = [];
    for (const b of freeB()) {
      const rs = refs(b); if (!rs.length) continue;
      let comp = comps.find((c) => rs.some((r) => c.refs.has(r)));
      if (!comp) comps.push((comp = { refs: new Set(), bs: [] }));
      rs.forEach((r) => comp.refs.add(r)); comp.bs.push(b);
    }
    for (const c of comps) {
      const gs = freeG().filter((g) => g.ref && c.refs.has(g.ref)); if (!gs.length) continue;
      if (sum(c.bs) === sum(gs)) take(c.bs, gs, "reference");
      else if (c.bs.length === 1) pick(c.bs[0], gs, "reference, split");
    }
    // 2. Card settlements: the dates in the text, net of a fee up to 3 %.
    for (const b of freeB()) {
      if (!/^Card settlement/.test(b.info)) continue;
      const ds = (b.info.match(/\d{2}\.\d{2}/g) || []).map((s) => b.date.slice(0, 4) + "-" + s.slice(3) + "-" + s.slice(0, 2));
      const gs = freeG().filter((g) => g.contra === "3000" && ds.includes(g.date)), fee = sum(gs) - b.amt;
      if (gs.length && fee > 0 && fee <= sum(gs) * 0.03) take([b], gs, "card settlement, fee");
    }
    // 3. Foreign currency: same currency amount, NOK difference to gain or loss.
    for (const b of freeB()) {
      if (!b.cur) continue;
      const g = freeG().find((x) => x.cur === b.cur && x.curAmt === b.curAmt);
      if (g) take([b], [g], "currency amount");
    }
    // 4. Counterparty name within the date window.
    for (const b of freeB()) {
      if (!b.cp) continue;
      const cands = freeG().filter((g) => g.cp === b.cp && Math.abs(day(g.date) - day(b.date)) <= o.win);
      const one = cands.filter((g) => g.amt === b.amt).sort(byDateId)[0];
      if (one) take([b], [one], "counterparty"); else if (cands.length > 1) pick(b, cands, "counterparty, split");
    }
    // 5. Fallback: amount and date only.
    for (const b of freeB()) {
      const g = freeG().filter((x) => x.amt === b.amt && Math.abs(day(x.date) - day(b.date)) <= (o.fbWin || o.win) && (!o.cpGuard || !b.cp || !x.cp || x.cp === b.cp)).sort(byDateId)[0];
      if (g) take([b], [g], "amount + date");
    }
    return out;
  }
  const VERSIONS = {
    "v1 amount + date": { run: v1, rules: "Exact amount within 3 days, one bank line to one ledger entry, first candidate by date." },
    "v2 references": { run: (b, g) => smart(b, g, { win: 5, fbWin: 3, guard: false, reversals: false, cpGuard: false }), rules: "Adds KID and invoice references, splits one payment over several entries, card fees up to 3 %, currency amounts and counterparty names (5 days), then falls back to amount + date (3 days)." },
    "v3 guarded": { run: (b, g) => smart(b, g, { win: 1, guard: true, reversals: true, cpGuard: true }), rules: "v2, plus: pairs reversals first, refuses a split when more than one combination fits, refuses amount-only matches when the names differ, and tightens the date window to 1 day." },
  };

  // ---------- Scorer ----------
  const key = (bs, gs) => bs.slice().sort().join("+") + "|" + gs.slice().sort().join("+");
  function score(T, groups) {
    const byId = {}; T.bank.forEach((x) => (byId[x.id] = x)); T.gl.forEach((x) => (byId[x.id] = x));
    const goldKeys = new Map(T.gold.map((x) => [key(x.bank, x.gl), x]));
    const inGroup = {}; groups.forEach((gr, i) => gr.bank.concat(gr.gl).forEach((id) => (inGroup[id] = i)));
    const prop = groups.map((gr) => { const adj = sum(gr.bank.map((i) => byId[i])) - sum(gr.gl.map((i) => byId[i])); const gd = goldKeys.get(key(gr.bank, gr.gl)); return Object.assign({}, gr, { adj, ok: !!gd, client: byId[gr.bank.concat(gr.gl)[0]].client }); });
    const cases = [];
    for (const gd of T.gold) {
      const ids = gd.bank.concat(gd.gl), k = key(gd.bank, gd.gl);
      const hit = prop.find((p) => p.ok && key(p.bank, p.gl) === k);
      const wrongs = [...new Set(ids.filter((id) => inGroup[id] !== undefined).map((id) => inGroup[id]))].map((i) => prop[i]).filter((p) => !p.ok);
      let res, note;
      if (hit) { res = "correct"; note = "Matched as by hand" + (gd.adj ? `, ${kr(gd.adj)} to ${gd.acct}.` : "."); }
      else if (wrongs.length) { res = "wrong"; note = wrongs.map(desc).join(" "); }
      else if (ids.every((id) => inGroup[id] === undefined) && gd.openOk) { res = "left"; note = "Left open for an accountant (acceptable here)."; }
      else { res = "missed"; note = "Not matched; left open."; }
      cases.push({ gold: gd, res, note });
    }
    for (const oi of T.openItems) {
      const i = inGroup[oi.id];
      cases.push({ gold: Object.assign({ bank: oi.side === "bank" ? [oi.id] : [], gl: oi.side === "gl" ? [oi.id] : [] }, oi), open: true, res: i === undefined ? "correct" : "forced", note: i === undefined ? "Left open." : "Forced into a match. " + desc(prop[i]) });
    }
    function desc(p) { return `Proposed ${p.bank.concat(p.gl).join(" + ")}` + (p.adj === 0 ? ", which balances to the øre." : `, difference ${kr(p.adj)}.`); }
    const wrong = prop.filter((p) => !p.ok);
    const tie = CLIENTS.map((c) => {
      const bs = T.bank.filter((x) => x.client === c.code), gs = T.gl.filter((x) => x.client === c.code);
      const openB = sum(bs.filter((x) => inGroup[x.id] === undefined)), openG = sum(gs.filter((x) => inGroup[x.id] === undefined));
      const adj = prop.filter((p) => p.client === c.code).reduce((a, p) => a + p.adj, 0);
      return { client: c, bankMove: sum(bs), glMove: sum(gs), openB, openG, adj, unexplained: sum(bs) - sum(gs) - (openB - openG) - adj };
    });
    return {
      prop, cases, tie,
      goldN: T.gold.length, correct: cases.filter((c) => !c.open && c.res === "correct").length, left: cases.filter((c) => c.res === "left").length,
      missed: cases.filter((c) => c.res === "missed").length, wrongCases: cases.filter((c) => !c.open && c.res === "wrong").length,
      proposed: prop.length, wrong: wrong.length, wrongBalanced: wrong.filter((p) => p.adj === 0).length,
      openN: T.openItems.length, openKept: cases.filter((c) => c.open && c.res === "correct").length,
    };
  }
  function parseOwn(T, text) {
    let a; try { a = JSON.parse(text); } catch (e) { throw new Error("Not valid JSON: " + e.message); }
    if (!Array.isArray(a)) throw new Error("Expected a JSON array of groups.");
    const known = new Set(T.bank.map((x) => x.id).concat(T.gl.map((x) => x.id))), seen = new Set();
    return a.map((g, i) => {
      const bs = g.bank || [], gs = g.gl || [];
      if (!Array.isArray(bs) || !Array.isArray(gs) || !bs.length + !gs.length === 2) throw new Error(`Group ${i + 1} needs "bank" and/or "gl" arrays of ids.`);
      const cl = new Set();
      for (const id of bs.concat(gs)) { if (!known.has(id)) throw new Error(`Group ${i + 1}: unknown id ${id}.`); if (seen.has(id)) throw new Error(`${id} appears in two groups.`); seen.add(id); cl.add(id.split("-")[1]); }
      if (cl.size > 1) throw new Error(`Group ${i + 1} mixes client companies.`);
      if (bs.some((id) => !id.startsWith("B-")) || gs.some((id) => !id.startsWith("G-"))) throw new Error(`Group ${i + 1}: bank ids start with B-, ledger ids with G-.`);
      return { bank: bs, gl: gs, rule: g.rule || "pasted" };
    });
  }
  function runVersion(T, name) { // matchers run one client company at a time
    return CLIENTS.flatMap((c) => VERSIONS[name].run(T.bank.filter((x) => x.client === c.code), T.gl.filter((x) => x.client === c.code)));
  }

  // ---------- UI ----------
  const RES = { correct: ["good", "pass"], left: ["info", "left open"], missed: ["warn", "missed"], wrong: ["bad", "wrong"], forced: ["bad", "forced"] };
  let T, cur = "v1 amount + date", client = "A", last = null;
  function bars() {
    const rows = Object.keys(VERSIONS).map((n) => [n, score(T, runVersion(T, n))]);
    const seg = (v, cls, t) => (v ? `<span title="${t}: ${v}" style="width:${(100 * v) / T.gold.length}%;background:var(--${cls})"></span>` : "");
    $("afl-bars").innerHTML = rows.map(([n, s]) => `<div style="margin:6px 0"><div class="row small" style="justify-content:space-between"><b>${esc(n)}</b><span class="note">${s.correct} correct · ${s.left} left open · ${s.missed} missed · <b style="color:var(--bad)">${s.wrong} wrong (${s.wrongBalanced} balance)</b></span></div>
      <div class="bar afl-stack" style="height:12px">${seg(s.correct, "good", "correct")}${seg(s.left, "accent", "left open")}${seg(s.missed, "warn", "missed")}${seg(s.wrongCases, "bad", "hit by a wrong match")}</div></div>`).join("") +
      `<div class="note small" style="margin-top:6px">Each bar is the ${T.gold.length} hand-matched groups: <span style="color:var(--good)">■</span> matched as by hand, <span style="color:var(--accent)">■</span> left open where that is acceptable, <span style="color:var(--warn)">■</span> missed, <span style="color:var(--bad)">■</span> hit by a wrong match.</div>`;
  }
  function render() {
    $("afl-tabs").innerHTML = Object.keys(VERSIONS).concat(["Paste my own"]).map((n) => `<button data-v="${esc(n)}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
    $("afl-tabs").querySelectorAll("button").forEach((x) => (x.onclick = () => { cur = x.dataset.v; render(); }));
    let groups; $("afl-msg").textContent = "";
    if (cur === "Paste my own") {
      $("afl-own").style.display = "";
      $("afl-rules").textContent = 'Paste a JSON array like [{"bank":["B-A-08"],"gl":["G-A-08","G-A-09","G-A-10"]}]. Differences are computed for you. Anything you leave out counts as left open.';
      try { groups = parseOwn(T, $("afl-ta").value); } catch (e) { $("afl-msg").textContent = e.message; $("afl-out").innerHTML = ""; return; }
    } else { $("afl-own").style.display = "none"; $("afl-rules").textContent = VERSIONS[cur].rules; groups = runVersion(T, cur); last = groups; }
    const s = score(T, groups);
    const stat = (v, l, cls) => `<div class="card"><div class="stat"${cls ? ` style="color:var(--${cls})"` : ""}>${v}</div><div class="note">${l}</div></div>`;
    let h = `<div class="grid3 afl-stats">${stat(`${s.correct}<small> / ${s.goldN}</small>`, "groups matched as by hand", "good")}${stat(`${s.wrong}<small> of ${s.proposed} proposed</small>`, "wrong matches", s.wrong ? "bad" : "")}${stat(s.wrongBalanced, "wrong matches that balance to the øre", s.wrongBalanced ? "bad" : "")}${stat(`${s.openKept}<small> / ${s.openN}</small>`, "items left open that should be", s.openKept < s.openN ? "bad" : "good")}</div>`;
    h += `<div class="label" style="margin-top:16px">Does it tie out? Bank movement − ledger movement = open bank items − open ledger items + posted differences</div><div class="tablewrap"><table><tr><th>Client</th><th>Bank</th><th>Ledger 1920</th><th>Open bank</th><th>Open ledger</th><th>Posted to 7770/8060/8160</th><th>Unexplained</th><th>Wrong matches</th></tr>` +
      s.tie.map((t) => { const w = s.prop.filter((p) => p.client === t.client.code && !p.ok).length; return `<tr><td>${esc(t.client.name)}</td><td class="mono">${kr(t.bankMove)}</td><td class="mono">${kr(t.glMove)}</td><td class="mono">${kr(t.openB)}</td><td class="mono">${kr(t.openG)}</td><td class="mono">${kr(t.adj)}</td><td>${t.unexplained === 0 ? '<span class="pill good">0.00 ties out</span>' : `<span class="pill bad">${kr(t.unexplained)}</span>`}</td><td>${w ? `<span class="pill bad">${w}</span>` : '<span class="pill good">0</span>'}</td></tr>`; }).join("") + `</table></div>`;
    h += `<div class="note small" style="margin-top:6px">Every version ties out to 0.00, wrong matches included. The reconciliation total cannot tell you which pairs are wrong; only the hand-matched set can.</div>`;
    const tags = [...new Set(s.cases.map((c) => c.gold.tag))];
    h += `<div class="label" style="margin-top:18px">By case type</div><div class="row">` + tags.map((t) => { const cs = s.cases.filter((c) => c.gold.tag === t), ok = cs.filter((c) => c.res === "correct" || c.res === "left").length; return `<span class="pill ${ok === cs.length ? "good" : ok ? "warn" : "bad"}">${esc(t)} ${ok}/${cs.length}</span>`; }).join(" ") + `</div>`;
    const show = s.cases.filter((c) => c.gold.tag !== "routine" || c.res !== "correct");
    h += `<div class="label" style="margin-top:18px">Hard cases and anything that failed (${show.length}; ${s.cases.length - show.length} routine pairs passed)</div>` + show.map((c) => {
      const [cls, lab] = RES[c.res], ids = c.gold.bank.concat(c.gold.gl).join(" + ") || "";
      return `<div class="case ${c.res === "correct" || c.res === "left" ? "pass" : "fail"}"><div class="row" style="justify-content:space-between"><b class="small">${esc(CLIENTS.find((x) => x.code === c.gold.client).name)} · ${esc(c.gold.tag)}</b><span class="pill ${cls}">${lab}</span></div>
        <div class="meta mono">${c.open ? "should stay open: " : "by hand: "}${esc(ids)}${!c.open && c.gold.adj ? ` · ${kr(c.gold.adj)} to ${c.gold.acct} (${ACCT[c.gold.acct]})` : ""}</div><div class="small">${esc(c.gold.why)}</div><div class="small note">${esc(c.note)}</div></div>`;
    }).join("");
    $("afl-out").innerHTML = h;
    ledger(s);
  }
  function ledger(s) {
    $("afl-cl").innerHTML = CLIENTS.map((c) => `<button data-c="${c.code}" class="${c.code === client ? "on" : ""}">${esc(c.name)}</button>`).join("");
    $("afl-cl").querySelectorAll("button").forEach((x) => (x.onclick = () => { client = x.dataset.c; render(); }));
    const gi = {}; s.prop.forEach((p, i) => p.bank.concat(p.gl).forEach((id) => (gi[id] = { n: "M" + (i + 1), ok: p.ok, rule: p.rule })));
    const tag = (id) => { const g = gi[id]; return g ? `<span class="pill ${g.ok ? "good" : "bad"}" title="${esc(g.rule)}">${g.n}</span>` : '<span class="pill">open</span>'; };
    const bs = T.bank.filter((x) => x.client === client).sort(byDateId), gs = T.gl.filter((x) => x.client === client).sort(byDateId);
    $("afl-bank").innerHTML = `<table><tr><th>Id</th><th>Date</th><th>Counterparty · KID · text</th><th>NOK</th><th></th></tr>` + bs.map((b) => `<tr><td class="mono small">${b.id}</td><td class="small">${dm(b.date)}</td><td class="small">${esc([b.cp, b.kid && "KID " + b.kid, b.info, b.cur && `${b.cur} ${kr(b.curAmt)} @ ${b.rate}`].filter(Boolean).join(" · "))}</td><td class="mono small" style="text-align:right">${kr(b.amt)}</td><td>${tag(b.id)}</td></tr>`).join("") + `</table>`;
    $("afl-gl").innerHTML = `<table><tr><th>Id</th><th>Date</th><th>Voucher · counterparty · text</th><th>NOK</th><th></th></tr>` + gs.map((g) => `<tr><td class="mono small">${g.id}</td><td class="small">${dm(g.date)}</td><td class="small">${esc(["voucher " + g.voucher, g.cp, g.ref.length === 7 && "KID " + g.ref, g.text, "contra " + g.contra].filter(Boolean).join(" · "))}</td><td class="mono small" style="text-align:right">${kr(g.amt)}</td><td>${tag(g.id)}</td></tr>`).join("") + `</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    T = build(); bars();
    $("afl-ta").value = JSON.stringify(runVersion(T, "v2 references").map((g) => ({ bank: g.bank, gl: g.gl })), null, 0).replace(/\},\{/g, "},\n{");
    $("afl-go").onclick = render; $("afl-load").onclick = () => { $("afl-ta").value = JSON.stringify((last || []).map((g) => ({ bank: g.bank, gl: g.gl }))).replace(/\},\{/g, "},\n{"); render(); };
    render();
  });
})();
