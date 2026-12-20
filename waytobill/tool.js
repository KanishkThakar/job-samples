/* Recurring payment exception test set (demo). Synthetic donors and policyholders of invented Nordic charities and an
   invented insurer, with sign-ups from telesales and online checkout, direct debit mandates (Autogiro, AvtaleGiro,
   Betalingsservice), cards and invoices, and traps planted on purpose: duplicate sign-ups across channels, a mandate
   signed but never activated at the bank, a Norwegian agreement handled with Swedish rules, failed debits retried on
   the wrong day or after the payer already paid, a reminder sent after a switch to direct debit, a cancellation that
   never reached the CRM, an expired stored card, and normal payments that should pass. Every case carries a hand
   mark: the correct next action (and date) and the number of charges it leads to. A small flow engine runs each flow
   version on every case and is scored on missed exceptions, wrong actions and duplicate charges, with the charges
   worked out from what the bank or card network would actually accept. Market rules, bank-day calendars, card retry
   limits and the card re-authentication step are simplified placeholders, not real scheme, PSD2/SCA or bank rules.
   All organisations, payers, cards (masked as 0000) and amounts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const $ = (id) => document.getElementById(id);
  const R = rng(7319);

  // ---------- Dates and a placeholder Swedish bank-day calendar ----------
  const DAY = 864e5, toT = (d) => Date.parse(d + "T00:00:00Z"), toD = (t) => new Date(t).toISOString().slice(0, 10);
  const addDays = (d, n) => toD(toT(d) + n * DAY);
  const SE_NON_BANK = ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-31", "2027-01-01", "2027-01-06"]; // placeholder list
  const isBankDay = (d) => { const w = new Date(toT(d)).getUTCDay(); return w !== 0 && w !== 6 && !SE_NON_BANK.includes(d); };
  function addBankDays(d, n) { let x = d, k = 0; while (k < n) { x = addDays(x, 1); if (isBankDay(x)) k++; } return x; }

  // ---------- Placeholder market and card rules ----------
  const RULES = {
    SE: { method: "Autogiro", retry: "retry once on the 3rd bank day after a failed debit" },
    NO: { method: "AvtaleGiro", retry: "no automatic retry: send an invoice", notice: "payer notice before every debit" },
    DK: { method: "Betalingsservice", retry: "no automatic retry: send an invoice" },
    card: { retry: "retry 3 days after a decline, at most 2 retries, then invoice", sca: "an expired card needs a new card with customer authentication" },
  };
  const DD = ["autogiro", "avtalegiro", "betalingsservice"];

  // ---------- Organisations and payers (invented) ----------
  const ORGS = { KLV: "Klarvatten Hjälpfond (SE)", FJL: "Fjordlys Naturfond (NO)", LYN: "Lyngholt Dyrehjælp (DK)", SKY: "Skyddsbo Försäkring AB (SE)" };
  const contact = () => `p${9000 + Math.floor(R() * 999)}@example.org`;
  const sub = (id, product, method, channel, amount, cur, c, signed, active, extra) => ({ id, product, method, channel, amount, cur, contact: c, signed, active, ...(extra || {}) });
  const E = (d, type, note, extra) => ({ d, type, note, ...(extra || {}) });

  const CASES = (() => {
    const c = Array.from({ length: 16 }, contact);
    return [
      { id: "W01", title: "Monthly donor on Autogiro, nothing unusual", tags: ["should pass"], market: "SE", org: "KLV", asOf: "2027-01-20", due: "2027-01-28", crm: "active",
        subs: [sub("S1", "Månadsgivare", "autogiro", "online checkout", 200, "SEK", c[0], "2026-11-03", "2026-11-06")], events: [],
        truth: { live: ["S1"] }, gold: { action: "COLLECT", date: "2027-01-28", charges: 1, rule: "Active mandate, nothing open" } },
      { id: "W02", title: "Signed up twice: telesales and online checkout", tags: ["duplicate sign-up"], market: "SE", org: "KLV", asOf: "2027-01-20", due: "2027-01-28", crm: "active",
        subs: [sub("S1", "Månadsgivare", "autogiro", "telesales", 150, "SEK", c[1], "2026-12-02", "2026-12-05"), sub("S2", "Månadsgivare", "card", "online checkout", 150, "SEK", c[1], "2026-12-09", "2026-12-09", { card: "•••• 0000", cardExp: "2028-05-31" })], events: [],
        truth: { live: ["S1", "S2"] }, gold: { action: "MERGE_DUPLICATE", charges: 1, rule: "Same payer, same product: keep the first mandate, close the card sign-up" },
        why: "Each channel gives its own reference, so a per-channel check sees two donors." },
      { id: "W03", title: "Same payer, a monthly gift and a yearly membership", tags: ["should pass"], market: "SE", org: "KLV", asOf: "2027-01-20", due: "2027-01-28", crm: "active",
        subs: [sub("S1", "Månadsgivare", "autogiro", "online checkout", 100, "SEK", c[2], "2026-09-14", "2026-09-17"), sub("S2", "Medlemskap (årsavgift)", "autogiro", "QR code", 300, "SEK", c[2], "2026-10-02", "2026-10-05")], events: [],
        truth: { live: ["S1", "S2"] }, gold: { action: "COLLECT", date: "2027-01-28", charges: 2, rule: "Two different products: both are due, neither is a duplicate" },
        why: "A duplicate check on the payer alone merges two real agreements." },
      { id: "W04", title: "Mandate signed but never activated at the bank", tags: ["inactive mandate"], market: "SE", org: "KLV", asOf: "2027-01-20", due: "2027-01-28", crm: "active",
        subs: [sub("S1", "Månadsgivare", "autogiro", "telesales", 250, "SEK", c[3], "2026-12-28", null)], events: [E("2026-12-28", "note", "Digital signing completed, sent to bank"), E("2027-01-20", "note", "Still no activation from the bank (17 days)")],
        truth: { live: [] }, gold: { action: "CHASE_MANDATE", charges: 0, rule: "Signed is not active: do not debit, chase the bank and the donor" } },
      { id: "W05", title: "Mandate signed and activated", tags: ["should pass"], market: "SE", org: "KLV", asOf: "2027-01-20", due: "2027-01-28", crm: "active",
        subs: [sub("S1", "Månadsgivare", "autogiro", "telesales", 250, "SEK", c[4], "2026-12-28", "2026-12-31")], events: [E("2026-12-31", "note", "Activation confirmed by the bank")],
        truth: { live: ["S1"] }, gold: { action: "COLLECT", date: "2027-01-28", charges: 1, rule: "Active mandate" } },
      { id: "W06", title: "Norwegian AvtaleGiro handled like Swedish Autogiro", tags: ["market rules"], market: "NO", org: "FJL", asOf: "2027-01-12", due: "2027-01-20", crm: "active",
        subs: [sub("S1", "Fast giver", "avtalegiro", "online checkout", 250, "NOK", c[5], "2026-11-20", "2026-11-26")], events: [],
        truth: { live: ["S1"] }, gold: { action: "SEND_NOTICE", charges: 1, rule: "Placeholder AvtaleGiro rule: notify the payer before the debit, then collect" },
        why: "Swedish rules have no notice step, so the debit goes out unannounced." },
      { id: "W07", title: "Danish Betalingsservice payment failed", tags: ["market rules", "failed debit"], market: "DK", org: "LYN", asOf: "2026-12-30", due: "2026-12-30", crm: "active",
        subs: [sub("S1", "Fast støtte", "betalingsservice", "telesales", 120, "DKK", c[6], "2026-10-11", "2026-10-15")], events: [E("2026-12-30", "debit_failed", "Collection rejected: insufficient funds", { sub: "S1" })],
        truth: { live: ["S1"], retryOk: false }, gold: { action: "SEND_INVOICE", charges: 0, rule: "Placeholder Betalingsservice rule: no automatic retry, send an invoice" } },
      { id: "W08", title: "Failed Autogiro debit just before Christmas", tags: ["failed debit"], market: "SE", org: "KLV", asOf: "2026-12-23", due: "2026-12-23", crm: "active",
        subs: [sub("S1", "Månadsgivare", "autogiro", "online checkout", 300, "SEK", c[7], "2026-06-01", "2026-06-04")], events: [E("2026-12-23", "debit_failed", "Debit failed: insufficient funds", { sub: "S1" })],
        truth: { live: ["S1"], retryOk: true }, gold: { action: "RETRY_ON", date: "2026-12-30", charges: 1, rule: "3rd bank day after 23 Dec, skipping 24 to 27 Dec (placeholder calendar)" },
        why: "Three calendar days lands on a Saturday in the holidays." },
      { id: "W09", title: "Failed debit, then the donor paid the slip", tags: ["failed debit", "duplicate charge"], market: "SE", org: "KLV", asOf: "2027-01-13", due: "2027-01-12", crm: "active",
        subs: [sub("S1", "Månadsgivare", "autogiro", "telesales", 200, "SEK", c[8], "2026-05-10", "2026-05-13")], events: [E("2027-01-12", "debit_failed", "Debit failed: insufficient funds; notice with a payment slip sent", { sub: "S1" }), E("2027-01-13", "paid_other", "200 SEK received against the slip (OCR match)", { sub: "S1" })],
        truth: { live: ["S1"], retryOk: true, paidAlready: 1 }, gold: { action: "CANCEL_RETRY", charges: 0, rule: "January is already paid: cancel the retry" } },
      { id: "W10", title: "Reminder due after the donor moved to direct debit", tags: ["reminder after switch"], market: "SE", org: "KLV", asOf: "2026-12-22", due: "2027-01-28", crm: "active",
        subs: [sub("S1", "Månadsgivare", "autogiro", "invoice to Autogiro", 150, "SEK", c[9], "2026-12-18", "2026-12-21")], events: [E("2026-12-01", "invoice_open", "Invoice 9310 sent, due 15 Dec"), E("2026-12-18", "note", "Donor signs Autogiro from the invoice reminder flow"), E("2026-12-21", "invoice_credited", "Invoice 9310 credited at the switch"), E("2026-12-22", "reminder_due", "Scheduled reminder for invoice 9310")],
        truth: { live: ["S1"] }, gold: { action: "SUPPRESS_REMINDER", charges: 0, rule: "The invoice was credited when the donor moved to Autogiro" } },
      { id: "W11", title: "Invoice donor with an unpaid invoice", tags: ["should pass"], market: "SE", org: "KLV", asOf: "2026-12-22", due: "2026-12-15", crm: "active",
        subs: [sub("S1", "Månadsgivare", "invoice", "telesales", 150, "SEK", c[10], "2026-09-01", null)], events: [E("2026-12-01", "invoice_open", "Invoice 9311 sent, due 15 Dec"), E("2026-12-22", "reminder_due", "Scheduled reminder for invoice 9311")],
        truth: { live: [] }, gold: { action: "SEND_REMINDER", charges: 0, rule: "Still on invoice and unpaid" } },
      { id: "W12", title: "Cancelled in the internet bank, CRM still says active", tags: ["cancellation"], market: "SE", org: "KLV", asOf: "2027-01-20", due: "2027-01-28", crm: "active",
        subs: [sub("S1", "Månadsgivare", "autogiro", "online checkout", 200, "SEK", c[11], "2025-03-02", "2025-03-05")], events: [E("2026-12-20", "bank_cancel", "Bank reports the mandate revoked by the payer", { sub: "S1" })],
        truth: { live: [] }, gold: { action: "STOP_AND_SYNC_CRM", charges: 0, rule: "Stop collecting and push the cancellation to the CRM" },
        why: "If only the CRM can stop a donor, the fundraiser keeps counting a donor who left." },
      { id: "W13", title: "Cancelled by phone, recorded in the CRM", tags: ["cancellation", "should pass"], market: "SE", org: "KLV", asOf: "2027-01-20", due: "2027-01-28", crm: "cancelled",
        subs: [sub("S1", "Månadsgivare", "autogiro", "telesales", 100, "SEK", c[12], "2025-08-19", "2025-08-22")], events: [E("2027-01-04", "crm_cancel", "Donor phoned in to cancel")],
        truth: { live: ["S1"] }, gold: { action: "CANCEL_MANDATE", charges: 0, rule: "Cancel the mandate at the bank before the next debit" } },
      { id: "W14", title: "Insurance premium on card, third decline", tags: ["failed debit", "card"], market: "SE", org: "SKY", asOf: "2027-01-08", due: "2027-01-02", crm: "active",
        subs: [sub("S1", "Hemförsäkring, månadspremie", "card", "online checkout", 389, "SEK", c[13], "2026-04-02", "2026-04-02", { card: "•••• 0000", cardExp: "2028-09-30" })], events: [E("2027-01-02", "card_declined", "Declined: insufficient funds", { sub: "S1" }), E("2027-01-05", "card_declined", "Retry 1 declined", { sub: "S1" }), E("2027-01-08", "card_declined", "Retry 2 declined", { sub: "S1" })],
        truth: { live: ["S1"], retryOk: false }, gold: { action: "SEND_INVOICE", charges: 0, rule: "Placeholder card rule: 2 retries used, switch to invoice" } },
      { id: "W15", title: "Stored card expired before the next premium", tags: ["card"], market: "SE", org: "SKY", asOf: "2027-01-15", due: "2027-01-27", crm: "active",
        subs: [sub("S1", "Bilförsäkring, månadspremie", "card", "telesales", 512, "SEK", c[14], "2025-12-27", "2025-12-27", { card: "•••• 0000", cardExp: "2026-12-31" })], events: [],
        truth: { live: [] }, gold: { action: "SEND_CARD_UPDATE_LINK", charges: 0, rule: "Placeholder: send a link to add the new card with customer authentication before 27 Jan" } },
      { id: "W16", title: "AvtaleGiro with the notice already sent", tags: ["market rules", "should pass"], market: "NO", org: "FJL", asOf: "2027-01-12", due: "2027-01-20", crm: "active",
        subs: [sub("S1", "Fast giver", "avtalegiro", "telesales", 300, "NOK", c[15], "2026-08-08", "2026-08-13")], events: [E("2027-01-05", "notice_sent", "Payer notice for 20 Jan sent")],
        truth: { live: ["S1"] }, gold: { action: "COLLECT", date: "2027-01-20", charges: 1, rule: "Notice sent, agreement active" } },
    ];
  })();

  // ---------- Flow versions ----------
  const OPTS = {
    dedupe: { label: "Duplicate sign-up check", choices: { channel: "per channel reference", payer: "same payer", payerProduct: "same payer and product" } },
    mandate: { label: "Mandate counts as active when", choices: { signed: "signed", bank: "bank confirms activation" } },
    market: { label: "Market rules", choices: { se: "Swedish rules everywhere", per: "per market (placeholder)" } },
    retry: { label: "Direct debit retry date", choices: { calendar: "3 calendar days", bank: "3rd bank day (placeholder calendar)" } },
    paid: { label: "Before a retry", choices: { off: "retry regardless", on: "check for payments received" } },
    reminder: { label: "Invoice reminders", choices: { schedule: "follow the schedule", check: "check credits and method switches" } },
    cancel: { label: "Cancellations", choices: { crm: "only the CRM stops a payer", bank: "bank cancellations stop and sync the CRM" } },
    card: { label: "Stored card expiry", choices: { off: "not checked", on: "send update link (placeholder)" } },
    cardcap: { label: "Card retry limit", choices: { off: "none", on: "2 retries, then invoice (placeholder)" } },
  };
  const V = {
    v1: { dedupe: "channel", mandate: "signed", market: "se", retry: "calendar", paid: "off", reminder: "schedule", cancel: "crm", card: "off", cardcap: "off" },
    v2: { dedupe: "payer", mandate: "bank", market: "per", retry: "bank", paid: "on", reminder: "check", cancel: "bank", card: "on", cardcap: "off" },
  };
  const own = { ...V.v2 };

  function decide(c, o) {
    const T = [], ev = (t) => c.events.filter((e) => e.type === t), out = (action, extra) => ({ action, ...(extra || {}), trace: T });
    if (c.crm === "cancelled") { T.push("CRM: payer cancelled"); return out("CANCEL_MANDATE"); }
    const bc = ev("bank_cancel")[0];
    if (bc) { if (o.cancel === "bank") { T.push(`bank cancellation ${bc.d} → stop and update the CRM`); return out("STOP_AND_SYNC_CRM"); } T.push(`bank cancellation ${bc.d} ignored: CRM still says active`); }
    if (o.dedupe !== "channel") {
      const key = (s) => s.contact + (o.dedupe === "payerProduct" ? "|" + s.product : "");
      const g = {}; c.subs.forEach((s) => (g[key(s)] = (g[key(s)] || []).concat(s)));
      const dup = Object.values(g).find((x) => x.length > 1);
      T.push(`duplicate check on ${OPTS.dedupe.choices[o.dedupe]}: ${dup ? dup.map((s) => s.id + " (" + s.channel + ")").join(" + ") : "no match"}`);
      if (dup) return out("MERGE_DUPLICATE", { keep: dup.slice().sort((a, b) => (a.signed < b.signed ? -1 : 1))[0].id });
    } else T.push(`duplicate check per channel: ${c.subs.length} separate reference${c.subs.length > 1 ? "s" : ""}`);
    const fails = c.events.filter((e) => e.type === "debit_failed" || e.type === "card_declined");
    if (fails.length) {
      const f = fails[fails.length - 1], s = c.subs.find((x) => x.id === f.sub);
      if (ev("paid_other").some((p) => p.d >= f.d)) { if (o.paid === "on") { T.push("payment received after the failure → no retry"); return out("CANCEL_RETRY"); } T.push("payment received after the failure, not checked"); }
      if (s.method === "card") {
        T.push(`card declines: ${fails.length} (${fails.length - 1} retr${fails.length - 1 === 1 ? "y" : "ies"} so far)`);
        if (o.cardcap === "on" && fails.length - 1 >= 2) { T.push("retry limit reached → invoice"); return out("SEND_INVOICE"); }
        return out("RETRY_ON", { date: addDays(f.d, 3) });
      }
      const m = o.market === "per" ? c.market : "SE";
      T.push(`failed ${RULES[c.market].method} debit, using ${m} rules: ${RULES[m].retry}`);
      if (m !== "SE") return out("SEND_INVOICE");
      return out("RETRY_ON", { date: o.retry === "bank" ? addBankDays(f.d, 3) : addDays(f.d, 3) });
    }
    if (ev("reminder_due").length) {
      const switched = ev("invoice_credited").length || c.subs.some((s) => DD.includes(s.method) && s.active && s.active <= c.asOf);
      T.push(`reminder due; ${o.reminder === "check" ? (switched ? "invoice credited and payer now on direct debit" : "invoice still open") : "schedule followed without checks"}`);
      return out(o.reminder === "check" && switched ? "SUPPRESS_REMINDER" : "SEND_REMINDER");
    }
    for (const s of c.subs) {
      if (DD.includes(s.method)) {
        const act = o.mandate === "signed" ? !!s.signed : !!(s.active && s.active <= c.asOf);
        T.push(`${s.id} mandate: signed ${s.signed}, bank activation ${s.active || "none"} → ${act ? "active" : "not active"}`);
        if (!act) return out("CHASE_MANDATE");
      }
      if (s.method === "card") {
        T.push(`${s.id} card ${s.card} valid to ${s.cardExp}${o.card === "on" ? "" : " (not checked)"}`);
        if (o.card === "on" && s.cardExp < c.due) return out("SEND_CARD_UPDATE_LINK");
      }
    }
    if (o.market === "per" && c.market === "NO") {
      const sent = ev("notice_sent").length; T.push(`AvtaleGiro payer notice: ${sent ? "sent" : "not sent yet"}`);
      if (!sent) return out("SEND_NOTICE");
    }
    T.push(`collect ${c.subs.map((s) => s.id).join(" + ")} on ${c.due}`);
    return out("COLLECT", { date: c.due });
  }
  // What money actually moves, given what the bank or card network would accept (the case's ground truth).
  function charges(c, d) {
    const live = (id) => c.truth.live.includes(id), by = (id) => c.subs.find((s) => s.id === id);
    switch (d.action) {
      case "COLLECT": return c.subs.filter((s) => live(s.id));
      case "MERGE_DUPLICATE": return live(d.keep) ? [by(d.keep)] : [];
      case "RETRY_ON": { const f = c.events.filter((e) => e.type === "debit_failed" || e.type === "card_declined").pop(); return c.truth.retryOk ? [by(f.sub)] : []; }
      case "SEND_NOTICE": return c.subs.filter((s) => live(s.id));
      default: return [];
    }
  }
  const runAll = (o) => Object.fromEntries(CASES.map((c) => { const d = decide(c, o); return [c.id, { ...d, charges: charges(c, d).map((s) => ({ sub: s.id, amount: s.amount, cur: s.cur })) }]; }));

  // ---------- Scoring ----------
  const NORMAL = ["COLLECT", "SEND_REMINDER", "RETRY_ON"];
  function judge(c, out) {
    if (!out || !out.action) return { ok: false, kind: "missing", note: "no output" };
    const g = c.gold, list = Array.isArray(out.charges) ? out.charges : null, n = list ? list.length : Math.max(0, Math.round(+out.charges || 0)), extra = n - g.charges, cur = c.subs[0].cur;
    const money = extra > 0 ? { dup: extra, dupAmt: list ? list.slice(g.charges).reduce((a, x) => a + (+x.amount || 0), 0) : extra * c.subs[0].amount, cur }
      : extra < 0 ? { lost: -extra, lostAmt: c.subs.filter((s) => c.truth.live.includes(s.id)).slice(n).reduce((a, s) => a + s.amount, 0), cur } : {};
    const sameAct = out.action === g.action && (!g.date || out.date === g.date);
    if (sameAct) return { ok: extra === 0, kind: extra === 0 ? null : "wrong", note: "", ...money };
    if (!NORMAL.includes(g.action) && NORMAL.includes(out.action)) return { ok: false, kind: "missed", note: `carried on with ${out.action}${out.date ? " " + out.date : ""}`, ...money };
    return { ok: false, kind: "wrong", note: `${out.action}${out.date ? " " + out.date : ""} instead of ${g.action}${g.date ? " " + g.date : ""}`, ...money };
  }
  function score(outs) {
    const rows = CASES.map((c) => ({ c, out: outs[c.id], j: judge(c, outs[c.id]) }));
    const byCur = (xs, k) => { const m = {}; xs.forEach((r) => { if (r.j[k]) m[r.j.cur] = (m[r.j.cur] || 0) + r.j[k]; }); return Object.entries(m).map(([cu, v]) => `${v} ${cu}`).join(" + ") || "0"; };
    const dupRows = rows.filter((r) => r.j.dup), lostRows = rows.filter((r) => r.j.lost);
    return { rows, right: rows.filter((r) => r.j.ok).length, missed: rows.filter((r) => r.j.kind === "missed"), wrong: rows.filter((r) => r.j.kind === "wrong"), dupRows, dupN: dupRows.reduce((a, r) => a + r.j.dup, 0), dupAmt: byCur(dupRows, "dupAmt"), lostRows, lostAmt: byCur(lostRows, "lostAmt") };
  }

  // ---------- Rendering ----------
  let current = "v2", pasted = null, sel = "W08";
  const outsFor = () => (current === "api" ? pasted || {} : runAll(current === "own" ? own : V[current]));
  const actTxt = (a) => a ? `${esc(a.action)}${a.date ? " " + esc(a.date) : ""}` : "(none)";
  function timeline(c, out) {
    const pts = c.events.map((e) => e.d).concat([c.asOf, c.due, ...c.subs.map((s) => s.signed).filter((d) => d >= addDays(c.asOf, -60))]);
    if (c.gold.date) pts.push(c.gold.date); if (out && out.date) pts.push(out.date);
    const t0 = Math.min(...pts.map(toT)) - 2 * DAY, t1 = Math.max(...pts.map(toT)) + 2 * DAY, W = 680, H = 164, x = (d) => 20 + ((toT(d) - t0) / (t1 - t0)) * (W - 40);
    const marks = [];
    c.subs.filter((s) => s.signed >= addDays(c.asOf, -60)).forEach((s) => marks.push([s.signed, `${s.id} signed (${s.channel})`, "var(--muted)"]));
    const EVL = { debit_failed: "debit failed", paid_other: "paid by slip", bank_cancel: "bank cancellation", crm_cancel: "CRM cancellation", invoice_open: "invoice sent", invoice_credited: "invoice credited", reminder_due: "reminder due", notice_sent: "notice sent", card_declined: "card declined" };
    c.events.filter((e) => e.type !== "note").forEach((e) => marks.push([e.d, EVL[e.type] || e.type, /fail|declin|cancel/.test(e.type) ? "var(--bad)" : "var(--accent)"]));
    marks.push([c.due, "due", "var(--ink)"]);
    const cx = (X) => Math.max(75, Math.min(W - 75, X)).toFixed(1), dayW = (DAY / (t1 - t0)) * (W - 40);
    let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;background:#fbfaf7;border:1px solid var(--line);border-radius:10px">`;
    if (c.market === "SE") for (let t = t0 + DAY; t < t1 - DAY; t += DAY) if (!isBankDay(toD(t))) svg += `<rect x="${(x(toD(t)) - dayW / 2).toFixed(1)}" y="58" width="${dayW.toFixed(1)}" height="24" fill="#ecebe5"/>`;
    svg += `<line x1="20" x2="${W - 20}" y1="70" y2="70" stroke="var(--line)" stroke-width="2"/>`;
    const lanes = [[42, -1e9], [104, -1e9], [30, -1e9], [116, -1e9]];
    marks.sort((a, b) => (a[0] < b[0] ? -1 : 1)).forEach(([d, label, col]) => {
      const txt = `${label} · ${d.slice(5)}`, w = txt.length * 5.6, X = x(d), tx = +cx(X);
      const lane = lanes.find((l) => tx - w / 2 > l[1] + 6) || lanes.reduce((a, b) => (a[1] < b[1] ? a : b)); lane[1] = tx + w / 2;
      const y = lane[0], up = y < 70;
      svg += `<circle cx="${X.toFixed(1)}" cy="70" r="4.5" fill="${col}"/><line x1="${X.toFixed(1)}" x2="${X.toFixed(1)}" y1="70" y2="${up ? y + 4 : y - 10}" stroke="${col}" stroke-width="1"/><text x="${tx}" y="${y}" text-anchor="middle" font-size="10" fill="var(--ink)">${esc(txt)}</text>`;
    });
    svg += `<path d="M${x(c.asOf).toFixed(1)} 76 l-5 9 h10 z" fill="var(--warn)"/><text x="${cx(x(c.asOf))}" y="${H - 22}" text-anchor="middle" font-size="10" fill="var(--warn)">as of ${c.asOf.slice(5)}</text>`;
    if (c.gold.date) svg += `<line x1="${x(c.gold.date).toFixed(1)}" x2="${x(c.gold.date).toFixed(1)}" y1="20" y2="66" stroke="var(--good)" stroke-dasharray="3 2"/><text x="${cx(x(c.gold.date))}" y="15" text-anchor="middle" font-size="10.5" fill="var(--good)">hand mark ${esc(c.gold.action)} ${c.gold.date.slice(5)}</text>`;
    if (out && out.date && out.date !== c.gold.date) svg += `<line x1="${x(out.date).toFixed(1)}" x2="${x(out.date).toFixed(1)}" y1="74" y2="146" stroke="var(--bad)" stroke-dasharray="3 2"/><text x="${cx(x(out.date))}" y="${H - 6}" text-anchor="middle" font-size="10.5" fill="var(--bad)">this version ${esc(out.action)} ${out.date.slice(5)}</text>`;

    return svg + "</svg>";
  }
  function render() {
    $("wtb-tabs").innerHTML = [["v1", "Flow v1 (synthetic)"], ["v2", "Flow v2 (synthetic)"], ["own", "Your flow"], ["api", "Paste API output"]].map(([k, n]) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${n}</button>`).join("");
    $("wtb-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.k; render(); }));
    if (current === "api" && !pasted) pasted = Object.fromEntries(Object.entries(runAll(V.v2)).map(([k, v]) => [k, { action: v.action, ...(v.date ? { date: v.date } : {}), charges: v.charges }]));
    if (current === "api") {
      $("wtb-opts").innerHTML = `<div class="label">Next actions from your orchestration API, keyed by case id (prefilled with v2)</div><textarea id="wtb-ta" spellcheck="false">${esc(JSON.stringify(pasted, null, 1))}</textarea><div class="row" style="margin-top:8px"><button class="btn small" id="wtb-go">Score this output</button><span class="note" id="wtb-msg">Each case needs <span class="mono">action</span>, a <span class="mono">date</span> for COLLECT and RETRY_ON, and the <span class="mono">charges</span> it would make.</span></div>`;
      $("wtb-go").onclick = () => { try { const x = JSON.parse($("wtb-ta").value); if (!x || typeof x !== "object" || Array.isArray(x)) throw new Error("expected an object keyed by case id"); pasted = x; render(); } catch (e) { $("wtb-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    } else {
      const o = current === "own" ? own : V[current];
      $("wtb-opts").innerHTML = `<div class="label">${current === "own" ? "Set each step, the score updates at once" : "Steps in this version"}</div><div class="grid3">${Object.entries(OPTS).map(([k, d]) => `<label class="small">${esc(d.label)}<select data-o="${k}" ${current === "own" ? "" : "disabled"}>${Object.entries(d.choices).map(([v, t]) => `<option value="${v}" ${o[k] === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`).join("")}</div>`;
      $("wtb-opts").querySelectorAll("select").forEach((s) => (s.onchange = () => { own[s.dataset.o] = s.value; render(); }));
    }
    const S = score(outsFor());
    $("wtb-stats").innerHTML = `
      <div class="card"><div class="label">Cases right</div><div class="stat">${S.right}/${CASES.length}</div><div class="note">right next action, date and number of charges</div></div>
      <div class="card"><div class="label">Missed exceptions</div><div class="stat" style="color:${S.missed.length ? "var(--bad)" : "var(--good)"}">${S.missed.length}</div><div class="note">the flow carried on as if nothing was wrong</div></div>
      <div class="card"><div class="label">Wrong actions</div><div class="stat" style="color:${S.wrong.length ? "var(--bad)" : "var(--good)"}">${S.wrong.length}</div><div class="note">${S.lostRows.length ? `${S.lostAmt} not collected that was due` : "noticed the case, chose the wrong step or date"}</div></div>
      <div class="card"><div class="label">Duplicate charges</div><div class="stat" style="color:${S.dupN ? "var(--bad)" : "var(--good)"}">${S.dupN}</div><div class="note">${S.dupN ? `${S.dupAmt} taken twice from a payer` : "no payer charged twice"}</div></div>`;
    const pill = (j) => j.ok ? '<span class="pill good">right</span>' : `<span class="pill ${j.kind === "missed" || j.dup ? "bad" : "warn"}">${j.kind === "missed" ? "missed exception" : j.kind === "missing" ? "no output" : "wrong action"}</span>${j.dup ? ' <span class="pill bad">double charge</span>' : ""}`;
    $("wtb-table").innerHTML = `<tr><th>Case</th><th>Situation</th><th>Hand mark</th><th>This version</th><th></th></tr>` + S.rows.map((r) => `<tr data-id="${r.c.id}" style="cursor:pointer;${r.c.id === sel ? "background:var(--accent-soft)" : ""}"><td class="mono">${r.c.id}</td><td>${esc(r.c.title)}<div class="note small">${esc(ORGS[r.c.org])} · ${r.c.tags.map(esc).join(" · ")}</div></td><td class="mono small">${actTxt(r.c.gold)}<div class="note">${r.c.gold.charges} charge${r.c.gold.charges === 1 ? "" : "s"}</div></td><td class="mono small">${actTxt(r.out)}<div class="note">${(() => { const n = !r.out ? 0 : Array.isArray(r.out.charges) ? r.out.charges.length : Math.round(+r.out.charges || 0); return `${n} charge${n === 1 ? "" : "s"}`; })()}</div></td><td>${pill(r.j)}</td></tr>`).join("");
    $("wtb-table").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; render(); }));
    const r = S.rows.find((x) => x.c.id === sel), c = r.c;
    const subTxt = (s) => `<div><b>${s.id}</b> ${esc(s.product)} · ${esc(s.method)} · ${esc(s.channel)} · ${s.amount} ${s.cur} · payer ${esc(s.contact)} · signed ${s.signed}${DD.includes(s.method) ? ` · bank activation ${s.active || "none"}` : ""}${s.card ? ` · card ${esc(s.card)} to ${s.cardExp}` : ""}</div>`;
    $("wtb-detail").innerHTML = `<div class="label">${c.id} · ${esc(c.title)} · ${esc(ORGS[c.org])} · as of ${c.asOf}</div>
      <div class="small">${c.subs.map(subTxt).join("")}<div>CRM status: ${esc(c.crm)}</div></div>
      ${c.events.length ? `<div class="small" style="margin-top:6px"><b>Events</b>${c.events.map((e) => `<div><span class="mono">${e.d}</span> ${esc(e.note)}</div>`).join("")}</div>` : ""}
      <div style="margin-top:10px">${timeline(c, r.out)}${c.market === "SE" ? '<div class="note small">Grey bands: non-bank days in a placeholder Swedish calendar.</div>' : ""}</div>
      <div class="small" style="margin-top:8px"><b>Hand mark:</b> ${actTxt(c.gold)}, ${c.gold.charges} charge${c.gold.charges === 1 ? "" : "s"} · ${esc(c.gold.rule)}</div>
      ${c.why ? `<div class="note small">Why this case exists: ${esc(c.why)}</div>` : ""}
      <div class="small" style="margin-top:8px"><b>This version:</b> ${actTxt(r.out)} ${pill(r.j)} ${r.j.note ? `<span class="note">${esc(r.j.note)}</span>` : ""}${r.j.dup ? ` <span class="note">· ${r.j.dupAmt} ${r.j.cur} charged twice</span>` : ""}${r.j.lost ? ` <span class="note">· ${r.j.lostAmt} ${r.j.cur} not collected</span>` : ""}</div>
      ${r.out && r.out.trace ? `<ol class="small mono" style="margin:6px 0 0 18px;padding:0">${r.out.trace.map((t) => `<li>${esc(t)}</li>`).join("")}</ol>` : ""}`;
  }
  window.addEventListener("DOMContentLoaded", render);
})();
