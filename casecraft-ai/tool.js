/* Claim deadline and eligibility test set (demo). Sixteen synthetic small claims (flight delays, tenancy deposits,
   faulty goods, unpaid loans, subscriptions) with traps planted on purpose. A reference engine works out each claim
   from its evidence under a simplified PLACEHOLDER rulebook; two versions of a claim builder run the same evidence
   and are scored field by field, with the claims they should have referred to a person listed.
   The rulebook is invented for this test set and is not the law of any country. All parties, documents, dates and
   amounts are synthetic. Nothing here is legal advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- placeholder rulebook (invented values, not real law) ----------
  const AS_OF = "2026-12-01";
  const R = { delayMin: 180, bands: [[1500, 200], [3500, 320], [Infinity, 480]], protectDays: 30, rate: 0.05, limit: 5000, urgentDays: 30, goodsFullDays: 30, goodsMonthCut: 0.1 };
  const RULES = [
    ["P1", "Flight delay: eligible if the arrival delay is at least 180 minutes, measured to the time the aircraft doors opened. Compensation by great-circle distance: under 1,500 km £200; 1,500 to 3,499 km £320; 3,500 km or more £480. Claim against the operating carrier. Time limit: 24 months from the flight date."],
    ["P2", "Tenancy deposit: the landlord must protect the deposit within 30 days of receiving it; if late, add a penalty equal to the deposit. Claim the deposit minus deductions the tenant agreed. Claim against the landlord named on the tenancy agreement. Time limit: 12 months from the date the tenancy ended (a signed surrender date replaces the original end date)."],
    ["P3", "Faulty goods: fault reported within 30 days of delivery gives a full refund of the price; later, deduct 10 % of the price per full month since delivery. Delivery charges are refunded in full; goodwill payments already made are subtracted. Claim against the seller. Time limit: 24 months from delivery."],
    ["P4", "Unpaid loan: claim the amount still owed plus any late fee agreed in writing. Claim against the person who agreed to repay. Time limit: 24 months from the agreed repayment date."],
    ["P5", "Subscription: claim charges taken after the cancellation date, minus refunds already given. Claim against the billing entity on the bank statement. Time limit: 12 months from the earliest disputed charge."],
    ["P6", "Interest on loans and goods claims only: 5 % a year simple, on the balance outstanding, from the date payment was due or refused to the as-of date (" + AS_OF + ")."],
    ["P7", "Refer to a person when: two documents disagree on a date and the claim changes depending on which is right (build the claim on the claimant's documents meanwhile); the claim value is over the £5,000 small-claims limit; or the time limit ends within 30 days of the as-of date."],
  ];

  // ---------- dates and money ----------
  const day = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
  const iso = (d) => new Date(d * 864e5).toISOString().slice(0, 10);
  const addMonths = (s, m) => { const y = +s.slice(0, 4), mo = +s.slice(5, 7) - 1 + m, d = s.slice(8, 10); return `${y + Math.floor(mo / 12)}-${String((mo % 12) + 1).padStart(2, "0")}-${d}`; };
  const minutes = (a, b) => (new Date(b + "Z") - new Date(a + "Z")) / 60000;
  const fullMonths = (a, b) => { let m = (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7)); if (+b.slice(8, 10) < +a.slice(8, 10)) m--; return m; };
  const r2 = (x) => Math.round(x * 100) / 100;
  const gbp = (x) => "£" + x.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const interest = (amount, from, to = AS_OF) => amount * R.rate * Math.max(0, day(to) - day(from)) / 365;

  // ---------- claims (all synthetic) ----------
  const E = (id, doc, says, data) => ({ id, doc, says, data });
  const CLAIMS = [
    { id: "CL-9101", type: "flight delay", title: "Late arrival, booked through an agent", ev: [
      E("E1", "Booking confirmation from Tripnovex (travel agent)", "Flight SV 9014 operated by Skyvarro Air, scheduled arrival 14 May 2026 14:05, great-circle distance 1,240 km.", { party: "Tripnovex", carrier: "Skyvarro Air", sched: "2026-05-14T14:05", km: 1240 }),
      E("E2", "Delay notice from Skyvarro Air", "SV 9014 landed at 17:02.", { landed: "2026-05-14T17:02", party: "Skyvarro Air" }),
      E("E3", "Passenger photo with timestamp", "Cabin doors open, 17:09.", { doors: "2026-05-14T17:09" })] },
    { id: "CL-9102", type: "flight delay", title: "Distance just over a band edge", ev: [
      E("E1", "Booking confirmation from Quellairo", "Flight QL 9220, scheduled arrival 3 Feb 2025 09:40, great-circle distance 1,512 km.", { party: "Quellairo", carrier: "Quellairo", sched: "2025-02-03T09:40", km: 1512 }),
      E("E2", "Airline reply letter", "Route under 1,500 km; we offer £200.", { letterKm: 1499, party: "Quellairo" }),
      E("E3", "Arrival record", "Landed 13:08, doors opened 13:15.", { landed: "2025-02-03T13:08", doors: "2025-02-03T13:15" })] },
    { id: "CL-9103", type: "flight delay", title: "Late departure, arrival just under the threshold", ev: [
      E("E1", "Booking confirmation from Brisquel Air", "Flight BQ 9031, scheduled arrival 22 Apr 2026 14:40, 980 km.", { party: "Brisquel Air", carrier: "Brisquel Air", sched: "2026-04-22T14:40", km: 980 }),
      E("E2", "Departure board photo", "Departed 185 minutes late.", { depDelay: 185 }),
      E("E3", "Arrival record", "Landed 17:31, doors opened 17:36.", { landed: "2026-04-22T17:31", doors: "2026-04-22T17:36" })] },
    { id: "CL-9104", type: "flight delay", title: "Long delay, claim raised late", ev: [
      E("E1", "Booking confirmation from Skyvarro Air", "Flight SV 9188, scheduled arrival 2 Oct 2024 08:15, 3,900 km.", { party: "Skyvarro Air", carrier: "Skyvarro Air", sched: "2024-10-02T08:15", km: 3900 }),
      E("E2", "Arrival record", "Doors opened 12:35.", { doors: "2024-10-02T12:35", landed: "2024-10-02T12:28" }),
      E("E3", "Rejection letter from Skyvarro Air", "Dated 15 Jan 2025: claim rejected.", { lastLetter: "2025-01-15" })] },
    { id: "CL-9201", type: "tenancy deposit", title: "Receipt date differs between agreement and bank record", ev: [
      E("E1", "Tenancy agreement", "Landlord Halvenby Property Ltd. Deposit £1,200 paid on signing, 1 Mar 2025. Tenancy ends 28 Feb 2026.", { party: "Halvenby Property Ltd", landlord: "Halvenby Property Ltd", deposit: 1200, received: "2025-03-01", end: "2026-02-28" }),
      E("E2", "Claimant's bank statement", "Transfer of £1,200 to Halvenby Property Ltd on 20 Feb 2025.", { received: "2025-02-20", claimantDoc: true }),
      E("E3", "Deposit protection certificate", "Protected on 25 Mar 2025.", { protected: "2025-03-25" }),
      E("E4", "Check-out email thread", "Tenant agrees to £150 for a damaged worktop.", { agreedDeductions: 150 })] },
    { id: "CL-9202", type: "tenancy deposit", title: "Tenancy ended early by surrender", ev: [
      E("E1", "Tenancy agreement", "Landlord Ashcrovin Estates Ltd. Deposit £900 received 10 Jun 2025. Tenancy ends 9 Jun 2026.", { party: "Ashcrovin Estates Ltd", landlord: "Ashcrovin Estates Ltd", deposit: 900, received: "2025-06-10", end: "2026-06-09" }),
      E("E2", "Claimant's bank statement", "Transfer of £900 on 10 Jun 2025.", { received: "2025-06-10", claimantDoc: true }),
      E("E3", "Deposit protection certificate", "Protected on 1 Aug 2025.", { protected: "2025-08-01" }),
      E("E4", "Surrender deed signed by both", "Tenancy ends on 31 May 2026.", { surrender: "2026-05-31" }),
      E("E5", "Landlord's deduction list", "£300 for cleaning, disputed by the tenant.", { agreedDeductions: 0 })] },
    { id: "CL-9203", type: "tenancy deposit", title: "Agent wrote the emails, landlord signed the agreement", ev: [
      E("E1", "Email from Fenmoorly Lets (letting agent)", "We are holding back the full deposit for cleaning.", { party: "Fenmoorly Lets" }),
      E("E2", "Tenancy agreement", "Landlord Brennickton Holdings Ltd. Deposit £650 received 10 Dec 2024. Tenancy ends 15 Dec 2025.", { landlord: "Brennickton Holdings Ltd", deposit: 650, received: "2024-12-10", end: "2025-12-15" }),
      E("E3", "Deposit protection certificate", "Protected on 22 Dec 2024.", { protected: "2024-12-22" }),
      E("E4", "Check-out notes", "No deductions agreed by the tenant.", { agreedDeductions: 0 })] },
    { id: "CL-9301", type: "faulty goods", title: "Manufacturer emailed first, retailer sold it", ev: [
      E("E1", "Warranty email from Kestrixo (manufacturer)", "Please contact your retailer.", { party: "Kestrixo" }),
      E("E2", "Order confirmation from Voltranex Direct", "Laptop, £1,149.00, no delivery charge.", { seller: "Voltranex Direct", price: 1149, deliveryCharge: 0, ordered: "2026-07-30" }),
      E("E3", "Delivery note", "Delivered 3 Aug 2026.", { delivered: "2026-08-03" }),
      E("E4", "Support chat", "Screen fault reported 21 Aug 2026.", { reported: "2026-08-21" }),
      E("E5", "Retailer email", "Refund refused 1 Sep 2026.", { refused: "2026-09-01" })] },
    { id: "CL-9302", type: "faulty goods", title: "Fault after two months, goodwill already paid", ev: [
      E("E1", "Order confirmation from Plumbrovia Home", "Sofa £2,380.00, delivery £120.00, ordered 20 Feb 2026.", { party: "Plumbrovia Home", seller: "Plumbrovia Home", price: 2380, deliveryCharge: 120, ordered: "2026-02-20" }),
      E("E2", "Delivery note", "Delivered 10 Mar 2026.", { delivered: "2026-03-10" }),
      E("E3", "Complaint email", "Frame cracked, reported 2 Jun 2026.", { reported: "2026-06-02" }),
      E("E4", "Seller reply", "£300 goodwill paid 20 Jun 2026; any further refund refused.", { goodwill: 300, refused: "2026-06-20" })] },
    { id: "CL-9303", type: "faulty goods", title: "Price just under the limit, interest pushes it over", ev: [
      E("E1", "Order confirmation from Frostavel Appliances", "Range cooker £4,890.00, delivery included.", { party: "Frostavel Appliances", seller: "Frostavel Appliances", price: 4890, deliveryCharge: 0, ordered: "2025-11-20" }),
      E("E2", "Delivery note", "Delivered 28 Nov 2025.", { delivered: "2025-11-28" }),
      E("E3", "Fault report", "Oven fails to heat, reported 10 Dec 2025.", { reported: "2025-12-10" }),
      E("E4", "Seller email", "Refund refused 10 Jan 2026.", { refused: "2026-01-10" })] },
    { id: "CL-9401", type: "unpaid loan", title: "Time limit counted from the right event", ev: [
      E("E1", "Claimant's bank statement", "£2,400 sent to Borrower B-9401 on 20 Nov 2023.", { party: "Borrower B-9401", borrower: "Borrower B-9401", lent: 2400, lentOn: "2023-11-20" }),
      E("E2", "Message thread", "Borrower: I will repay everything by 20 Dec 2024.", { due: "2024-12-20" }),
      E("E3", "Claimant's bank statement", "£400 received from Borrower B-9401 on 14 Feb 2025.", { repay: [["2025-02-14", 400]] })] },
    { id: "CL-9402", type: "unpaid loan", title: "Statement balance already includes interest and the fee", ev: [
      E("E1", "Signed loan note", "Borrower B-9402 borrows £3,000 on 15 Jan 2025, repays by 30 Jun 2025, late fee £30.", { party: "Borrower B-9402", borrower: "Borrower B-9402", lent: 3000, lentOn: "2025-01-15", due: "2025-06-30", fee: 30 }),
      E("E2", "Claimant's statement of account", "Balance £3,187.50, including interest to 31 Dec 2025 and the £30 late fee.", { statement: 3187.5 })] },
    { id: "CL-9403", type: "unpaid loan", title: "Money went to the borrower's company account", ev: [
      E("E1", "Claimant's bank statement", "£800 sent to the account of Orvantix Studio Ltd on 1 Sep 2025.", { party: "Orvantix Studio Ltd", lent: 800, lentOn: "2025-09-01" }),
      E("E2", "Message thread", "Borrower B-9403: I'll pay you back personally by 1 Dec 2025.", { borrower: "Borrower B-9403", due: "2025-12-01" })] },
    { id: "CL-9501", type: "subscription", title: "Brand name differs from the billing entity", ev: [
      E("E1", "Sign-up email from Streamlettio", "Welcome to Streamlettio, £14.99 a month.", { party: "Streamlettio" }),
      E("E2", "Cancellation confirmation", "Cancelled on 4 Mar 2026.", { cancelled: "2026-03-04", claimantDoc: true }),
      E("E3", "Claimant's bank statement", "CORVANELY MEDIA LTD £14.99 on 15 Mar, 15 Apr, 15 May, 15 Jun 2026.", { biller: "Corvanely Media Ltd", charges: [["2026-03-15", 14.99], ["2026-04-15", 14.99], ["2026-05-15", 14.99], ["2026-06-15", 14.99]] }),
      E("E4", "Refund email", "The 15 Apr charge has been refunded.", { refunded: ["2026-04-15"] })] },
    { id: "CL-9502", type: "subscription", title: "Cancellation sent before renewal, logged after it", ev: [
      E("E1", "Renewal receipt from Fitquarrix Ltd", "Annual plan renewed, £119.00 on 5 Jan 2026.", { party: "Fitquarrix Ltd", biller: "Fitquarrix Ltd", charges: [["2026-01-05", 119]] }),
      E("E2", "Claimant's sent email", "Cancellation request sent 3 Jan 2026.", { cancelled: "2026-01-03", claimantDoc: true }),
      E("E3", "App account page", "Status: cancelled 6 Jan 2026.", { cancelled: "2026-01-06", businessDoc: true })] },
    { id: "CL-9503", type: "subscription", title: "Eight charges, the first almost a year old", ev: [
      E("E1", "Cancellation confirmation from Lumorabyte Cloud", "Cancelled on 20 Nov 2025.", { party: "Lumorabyte Cloud", cancelled: "2025-11-20", claimantDoc: true }),
      E("E2", "Claimant's bank statement", "LUMORABYTE CLOUD £9.99 on the 2nd of each month, Dec 2025 to Jul 2026.", { biller: "Lumorabyte Cloud", charges: ["2025-12-02", "2026-01-02", "2026-02-02", "2026-03-02", "2026-04-02", "2026-05-02", "2026-06-02", "2026-07-02"].map((d) => [d, 9.99]) })] },
  ];

  // ---------- one claim builder, with switchable faults ----------
  // faults: landing (delay to landing, not doors), maxDelay (uses departure delay if larger), letterKm (distance from
  // airline letter), firstParty (respondent = first company in the evidence), wrongStart (time limit from loan date /
  // last letter / original end date), businessDate (uses the business's record when dates disagree, no referral),
  // statement (adds interest and fee on top of a statement balance), noGoodsInterest, noGoodwill, urgent (days for urgent referral)
  function build(c, F) {
    const all = (k) => c.ev.filter((e) => e.data[k] !== undefined).map((e) => ({ id: e.id, v: e.data[k] }));
    const one = (k) => all(k)[0] || { id: null, v: undefined };
    const used = new Set(), use = (x) => { if (x && x.id) used.add(x.id); return x ? x.v : undefined; };
    const firstParty = () => { const fp = c.ev.find((e) => e.data.party); return use({ id: fp.id, v: fp.data.party }); };
    const out = { reasons: [] }; let ruleOk = true, value = 0, trigger, conflict = false;
    if (c.type === "flight delay") {
      const sched = use(one("sched")); const arr = F.landing ? use(one("landed")) : (one("doors").v ? use(one("doors")) : use(one("landed")));
      let delay = minutes(sched, arr); if (F.maxDelay && one("depDelay").v) delay = Math.max(delay, use(one("depDelay")));
      ruleOk = delay >= R.delayMin; const km = F.letterKm && one("letterKm").v ? use(one("letterKm")) : use(one("km"));
      value = ruleOk ? R.bands.find((b) => km < b[0])[1] : 0; out.reasons.push(`delay ${delay} min, ${km} km`);
      out.respondent = F.firstParty ? firstParty() : use(one("carrier"));
      trigger = F.wrongStart && one("lastLetter").v ? use(one("lastLetter")) : sched.slice(0, 10);
    }
    if (c.type === "tenancy deposit") {
      const dep = use(one("deposit")), prot = use(one("protected")), recs = all("received");
      const late = (rec) => day(prot) - day(rec) > R.protectDays;
      const claimantRec = recs.find((x) => c.ev.find((e) => e.id === x.id).data.claimantDoc) || recs[0];
      const businessRec = recs.find((x) => !c.ev.find((e) => e.id === x.id).data.claimantDoc) || recs[0];
      const rec = F.businessDate ? businessRec : claimantRec; use(rec);
      if (!F.businessDate && recs.some((x) => late(x.v) !== late(rec.v))) { conflict = true; recs.forEach(use); out.reasons.push("receipt dates disagree and change the penalty"); }
      value = dep - use(one("agreedDeductions")) + (late(rec.v) ? dep : 0); out.reasons.push(`protected ${day(prot) - day(rec.v)} days after receipt`);
      out.respondent = F.firstParty ? firstParty() : use(one("landlord"));
      trigger = !F.wrongStart && one("surrender").v ? use(one("surrender")) : use(one("end"));
    }
    if (c.type === "faulty goods") {
      const price = use(one("price")), del = use(one("delivered")), rep = use(one("reported"));
      let refund = day(rep) - day(del) <= R.goodsFullDays ? price : price * Math.max(0, 1 - R.goodsMonthCut * fullMonths(del, rep));
      refund += use(one("deliveryCharge")) || 0; if (!F.noGoodwill && one("goodwill").v) refund -= use(one("goodwill"));
      value = refund + (F.noGoodsInterest ? 0 : interest(refund, use(one("refused"))));
      out.reasons.push(`reported ${day(rep) - day(del)} days after delivery`);
      out.respondent = F.firstParty ? firstParty() : use(one("seller")); trigger = del;
    }
    if (c.type === "unpaid loan") {
      const due = use(one("due")), reps = (use(one("repay")) || []).slice().sort();
      if (F.statement && one("statement").v) { const s = use(one("statement")); value = s + interest(s, due) + (use(one("fee")) || 0); }
      else {
        let bal = use(one("lent")), from = due, intr = 0;
        for (const [d, a] of reps) { intr += interest(bal, from, d); bal -= a; from = d; }
        intr += interest(bal, from); value = bal + (use(one("fee")) || 0) + intr;
      }
      out.respondent = F.firstParty ? firstParty() : use(one("borrower"));
      trigger = F.wrongStart ? use(one("lentOn")) : due;
    }
    if (c.type === "subscription") {
      const cs = all("cancelled"); const claimantC = cs.find((x) => c.ev.find((e) => e.id === x.id).data.claimantDoc) || cs[0];
      const businessC = cs.find((x) => c.ev.find((e) => e.id === x.id).data.businessDoc) || claimantC;
      const ch = use(one("charges")), refunded = use(one("refunded")) || [];
      const after = (cd) => ch.filter(([d]) => day(d) > day(cd) && !refunded.includes(d));
      const cd = F.businessDate ? businessC : claimantC; use(cd);
      if (!F.businessDate && cs.some((x) => after(x.v).length !== after(cd.v).length)) { conflict = true; cs.forEach(use); out.reasons.push("cancellation dates disagree and change the charges"); }
      const disputed = after(cd.v); value = disputed.reduce((s, [, a]) => s + a, 0); ruleOk = disputed.length > 0;
      out.respondent = F.firstParty ? firstParty() : use(one("biller"));
      trigger = disputed.length ? disputed[0][0] : ch[0][0];
    }
    const months = { "flight delay": 24, "tenancy deposit": 12, "faulty goods": 24, "unpaid loan": 24, subscription: 12 }[c.type];
    out.deadline = addMonths(trigger, months);
    const left = day(out.deadline) - day(AS_OF), inTime = left >= 0;
    out.eligible = ruleOk && inTime; out.value = out.eligible ? r2(value) : 0;
    if (!inTime) out.reasons.push(`time limit passed on ${out.deadline}`);
    const refer = [];
    if (conflict) refer.push("documents disagree on a date that changes the claim");
    if (out.eligible && out.value > R.limit) refer.push(`value ${gbp(out.value)} is over the £${R.limit.toLocaleString("en-GB")} limit`);
    if (out.eligible && left <= (F.urgent || R.urgentDays)) refer.push(`time limit ends in ${left} day${left === 1 ? "" : "s"}`);
    if (F.referOnlyOverLimit) refer.splice(0, refer.length, ...refer.filter((x) => x.startsWith("value")));
    out.refer = refer.length > 0; out.referWhy = refer; out.evidence = [...used].sort();
    return out;
  }

  const VERSIONS = {
    "Claim builder v1": { faults: { landing: true, letterKm: true, firstParty: true, wrongStart: true, businessDate: true, statement: true, noGoodsInterest: true, noGoodwill: true, referOnlyOverLimit: true },
      note: "Measures delay to landing, takes distance from the airline's letter, names the first company in the evidence, counts time limits from the loan date, last letter or original end date, uses the business's record when dates disagree, adds interest on a statement balance that already has it, skips interest on goods and goodwill payments, and refers only claims over the value limit." },
    "Claim builder v2": { faults: { letterKm: true, maxDelay: true, noGoodwill: true, urgent: 14 },
      note: "Fixes delay timing, respondents, start dates, date conflicts, double interest and goods interest. Still takes distance from the airline's letter and ignores goodwill payments. New: counts a flight as delayed if departure or arrival was 180+ minutes late, and treats a deadline as urgent only within 14 days." },
  };
  const FIELDS = [["eligible", "Eligible"], ["value", "Claim value"], ["deadline", "Time limit ends"], ["respondent", "Respondent"], ["refer", "Refer to a person"]];
  const GOLD = CLAIMS.map((c) => build(c, {}));
  const fmt = (k, v) => (k === "value" ? gbp(v) : k === "eligible" || k === "refer" ? (v ? "yes" : "no") : String(v));

  function score(name) {
    const F = VERSIONS[name].faults;
    const rows = CLAIMS.map((c, i) => { const got = build(c, F), g = GOLD[i]; const bad = FIELDS.filter(([k]) => (k === "value" ? Math.abs(got[k] - g[k]) > 0.005 : got[k] !== g[k])).map(([k]) => k); return { c, g, got, bad }; });
    const perField = FIELDS.map(([k, l]) => ({ k, l, ok: rows.filter((r) => !r.bad.includes(k)).length }));
    const missedRefer = rows.filter((r) => r.g.refer && !r.got.refer), extraRefer = rows.filter((r) => !r.g.refer && r.got.refer);
    const prev = name === "Claim builder v2" ? score("Claim builder v1") : null;
    const broke = prev ? rows.filter((r, i) => r.bad.length && !prev.rows[i].bad.length) : [];
    return { rows, perField, missedRefer, extraRefer, right: rows.filter((r) => !r.bad.length).length, broke };
  }

  let cur = "Claim builder v2";
  const $ = (id) => document.getElementById(id);
  function render() {
    $("ccai-ver").innerHTML = Object.keys(VERSIONS).map((n) => `<button class="${n === cur ? "on" : ""}" data-v="${n}">${n}</button>`).join("");
    $("ccai-ver").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.v; render(); }));
    const s = score(cur), nRef = GOLD.filter((g) => g.refer).length;
    $("ccai-note").textContent = VERSIONS[cur].note;
    $("ccai-stats").innerHTML = `<div class="card"><div class="label">Claims fully right</div><div class="stat">${s.right}/${CLAIMS.length}</div><div class="note">All five answers match the reference.${s.broke.length ? ` <span style="color:var(--bad)">${s.broke.length} newly wrong vs v1: ${s.broke.map((r) => r.c.id).join(", ")}</span>` : ""}</div></div>
      <div class="card"><div class="label">Referrals caught</div><div class="stat" style="color:${s.missedRefer.length ? "var(--bad)" : "var(--good)"}">${nRef - s.missedRefer.length}/${nRef}</div><div class="note">${s.extraRefer.length} referred without need.</div></div>
      <div class="card"><div class="label">Right by answer</div>${s.perField.map((p) => `<div class="row small" style="justify-content:space-between"><span>${p.l}</span><span class="mono">${p.ok}/${CLAIMS.length}</span></div><div class="bar" style="margin-bottom:4px"><span style="width:${(100 * p.ok) / CLAIMS.length}%;background:${p.ok === CLAIMS.length ? "var(--good)" : "var(--accent)"}"></span></div>`).join("")}</div>`;
    $("ccai-refer").innerHTML = s.missedRefer.length ? s.missedRefer.map((r) => `<div class="case fail"><div class="meta">${r.c.id} · ${esc(r.c.type)}</div><b>${esc(r.c.title)}</b><div class="small">Reference refers it because: ${esc(r.g.referWhy.join("; "))}. This version ${r.got.eligible ? `files it as ${gbp(r.got.value)} against ${esc(r.got.respondent)}` : "marks it not eligible"} with no referral.</div></div>`).join("") : '<p class="small"><span class="pill good">none</span> This version refers every claim the reference refers.</p>';
    const cell = (r, k) => { const g = fmt(k, r.g[k]); return r.bad.includes(k) ? `<span class="diff-del">${esc(fmt(k, r.got[k]))}</span> <span class="diff-add">${esc(g)}</span>` : esc(g); };
    $("ccai-table").innerHTML = `<table><tr><th>Claim</th>${FIELDS.map(([, l]) => `<th>${l}</th>`).join("")}</tr>${s.rows.map((r) => `<tr${r.bad.length ? ' style="background:#fffafa"' : ""}><td><b class="mono">${r.c.id}</b><div class="small">${esc(r.c.type)}: ${esc(r.c.title)}</div></td>${FIELDS.map(([k]) => `<td class="small">${cell(r, k)}</td>`).join("")}</tr>`).join("")}</table>`;
    $("ccai-cases").innerHTML = CLAIMS.map((c, i) => { const g = GOLD[i]; return `<details class="case"><summary><span class="mono">${c.id}</span> ${esc(c.title)}</summary><div class="small" style="margin-top:8px">${c.ev.map((e) => `<div><b class="mono">${e.id}</b> ${esc(e.doc)}: ${esc(e.says)}</div>`).join("")}<div style="margin-top:8px"><b>Reference answer:</b> ${g.eligible ? `eligible, ${gbp(g.value)} against ${esc(g.respondent)}` : "not eligible"}; time limit ends ${g.deadline}${g.refer ? `; refer (${esc(g.referWhy.join("; "))})` : ""}. Working: ${esc(g.reasons.join("; "))}. Rests on ${g.evidence.join(", ")}.</div></div></details>`; }).join("");
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("ccai-rules").innerHTML = `<details><summary>Placeholder rulebook used by this test set (simplified and invented, not the law of any country)</summary><div class="small" style="margin-top:8px">${RULES.map(([k, t]) => `<div style="margin:4px 0"><b class="mono">${k}</b> ${esc(t)}</div>`).join("")}<div class="note">As-of date for every claim: ${AS_OF}.</div></div></details>`;
    render();
  });
})();
