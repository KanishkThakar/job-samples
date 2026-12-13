/* Receipt matching test set (demo). Synthetic card transactions and point-of-sale receipts with split payments,
   refunds, tips, foreign-currency rounding, delayed settlement, same-amount twins and cash receipts. The correct
   receipt for every transaction comes from how the data was generated. Two matchers run on the data and a checker
   counts correct matches, wrong matches, missed receipts and duplicate pairings. Merchants, cards, amounts and the
   exchange rates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r = rng(4242);
  const kr = (lo, hi) => Math.round(lo + (hi - lo) * r()) + (r() < 0.5 ? 0 : 0.5);
  const D0 = Date.UTC(2026, 10, 2), day = (d) => new Date(D0 + d * 864e5).toISOString().slice(0, 10);
  const round2 = (x) => Math.round(x * 100) / 100;
  const FX = { EUR: { receipt_day: 11.62, settle_day: 11.71 } };          // invented EUR to NOK rates
  const M = { // invented merchants; mid is the merchant id both sides carry
    QC: "Quabblet Café", TF: "Tarnquist Fuel", MB: "Mirovex Bistro", HZ: "Hotel Zantrevik", PH: "Plindorf Hardware",
    SB: "Snorbek Books", KE: "Kevalux Electronics (abroad)", DG: "Drumlix Grocery", VT: "Vornapp Taxi", OX: "Oxbravel Outdoor",
  };
  const RECEIPTS = [], TXNS = [];
  let rn = 0, tn = 0;
  const rc = (mid, d, total, opt) => { const x = { id: "R" + String(++rn).padStart(2, "0"), mid, date: day(d), d, total, currency: "NOK", tip: 0, payments: [{ method: "card", card: "4411", amount: total }], ...(opt || {}) }; RECEIPTS.push(x); return x; };
  const tx = (mid, d, amount, gold, tag, why, opt) => { const x = { id: "T" + String(++tn).padStart(2, "0"), mid, posted: day(d), d, amount, card: "4411", gold: gold ? gold.id : null, tag, why, ...(opt || {}) }; TXNS.push(x); return x; };
  // Plain purchases, settled the next day.
  for (const [mid, d] of [["DG", 0], ["SB", 2], ["DG", 9]]) { const a = kr(90, 900), x = rc(mid, d, a); tx(mid, d + 1, a, x, "plain", "One receipt, one card charge, same amount."); }
  // Tips added on the terminal after the receipt total was printed.
  for (const [mid, d] of [["MB", 1], ["MB", 8]]) { const a = kr(380, 1200), t = Math.round(a * (0.08 + 0.07 * r())), x = rc(mid, d, a, { tip: t, payments: [{ method: "card", card: "4411", amount: a + t }] }); tx(mid, d + 1, a + t, x, "tip", `The charge is the receipt total plus a ${t} kr tip.`); }
  // Split payments: two cards on one receipt, and a card plus a gift card.
  { const a = kr(1400, 2600), p = Math.round(a * 0.4), x = rc("PH", 3, a, { payments: [{ method: "card", card: "4411", amount: p }, { method: "card", card: "7720", amount: round2(a - p) }] });
    tx("PH", 4, p, x, "split payment", "Two cards paid one receipt; both charges belong to it.");
    tx("PH", 4, round2(a - p), x, "split payment", "The second card's share of the same receipt.", { card: "7720" }); }
  { const a = kr(500, 800), g = 200, x = rc("SB", 6, a, { payments: [{ method: "gift card", amount: g }, { method: "card", card: "4411", amount: round2(a - g) }] });
    tx("SB", 7, round2(a - g), x, "split payment", `A ${g} kr gift card covered part of the receipt; the card paid the rest.`); }
  // Refunds: a full refund settled slowly, and a partial refund of one line.
  { const a = kr(600, 1500), s = rc("OX", 2, a); tx("OX", 3, a, s, "refund", "The original sale.");
    const f = rc("OX", 5, -a, { refund_of: s.id, payments: [{ method: "card", card: "4411", amount: -a }] }); tx("OX", 9, -a, f, "refund", "A full refund settles four days after the refund receipt and must pair with the refund, not the sale."); }
  { const a = kr(300, 700), line = 129, s = rc("PH", 10, a); tx("PH", 11, a, s, "refund", "The original sale.");
    const f = rc("PH", 13, -line, { refund_of: s.id, payments: [{ method: "card", card: "4411", amount: -line }] }); tx("PH", 14, -line, f, "refund", "A partial refund of one line."); }
  // Foreign currency: the receipt is in EUR, the card is charged in NOK at the settlement-day rate, rounded to øre.
  for (const [mid, d] of [["KE", 12], ["KE", 15]]) { const e = kr(40, 180), x = rc(mid, d, e, { currency: "EUR", payments: [{ method: "card", card: "4411", amount: e }] }); tx(mid, d + 2, round2(e * FX.EUR.settle_day), x, "currency", `€${e.toFixed(2)} converted at the settlement-day rate (${FX.EUR.settle_day}), not the receipt-day rate (${FX.EUR.receipt_day}).`); }
  // Delayed settlement: a fuel pre-authorisation and a hotel stay that posts at checkout.
  { const a = kr(500, 900), x = rc("TF", 4, a); tx("TF", 8, a, x, "delayed settlement", "Fuel pre-authorisation that settles four days later."); }
  { const a = kr(2400, 4800), x = rc("HZ", 5, a); tx("HZ", 13, a, x, "delayed settlement", "A hotel bill posts eight days after the folio is printed."); }
  // Same-amount twins: the same coffee order on two days.
  { const a = 64, x1 = rc("QC", 16, a), x2 = rc("QC", 17, a);
    tx("QC", 17, a, x1, "same amount", "Two identical receipts on consecutive days; each charge settles one day after its own receipt.");
    tx("QC", 18, a, x2, "same amount", "The second of the twins. Pairing both charges with one receipt is a duplicate pairing."); }
  // Cash receipt at the same café and amount as a card receipt.
  { const a = 52, x = rc("QC", 19, a); rc("QC", 20, a, { payments: [{ method: "cash", amount: a }] });
    tx("QC", 20, a, x, "cash receipt", "A cash receipt for the same amount prints on the posting day; the card charge belongs to the card receipt the day before."); }
  // No receipt in the network: the right answer is no match.
  tx("VT", 21, kr(180, 420), null, "no receipt", "The taxi company sends no receipts. Any match here is wrong.");
  tx("DG", 22, kr(90, 300), null, "no receipt", "A grocery charge with no receipt in the data; a nearby receipt for a different amount must not be pulled in.");
  rc("DG", 21, round2(TXNS[TXNS.length - 1].amount + 37));

  // ----- Two matchers under test (synthetic releases). Each returns {txnId: receiptId or null}. -----
  const toNok = (x, amt) => (x.currency === "EUR" ? amt * FX.EUR.receipt_day : amt);
  const MATCHERS = {
    "Matcher v1 (synthetic)": (txns, recs) => {         // exact amount, same merchant, posted 0 to 2 days after
      const out = {};
      for (const t of txns) { const c = recs.find((x) => x.mid === t.mid && Math.abs(x.total - t.amount) <= 0.01 && t.d - x.d >= 0 && t.d - x.d <= 2); out[t.id] = c ? c.id : null; }
      return out;
    },
    "Matcher v2 (synthetic)": (txns, recs) => {         // tips, card payment lines, FX with 1.5% tolerance, 7-day window, one-to-one
      const out = {}, used = {};
      for (const t of txns.slice().sort((a, b) => a.d - b.d)) {
        let best = null;
        for (const x of recs) {
          if (x.mid !== t.mid) continue; const lag = t.d - x.d; if (lag < 0 || lag > 7) continue;
          const targets = [x.total + x.tip].concat(x.payments.length > 1 ? x.payments.filter((p) => p.method === "card").map((p) => p.amount) : []);
          const diff = Math.min(...targets.map((v) => Math.abs(toNok(x, v) - t.amount) / Math.max(1, Math.abs(t.amount))));
          if (diff > 0.015) continue;
          const cap = x.payments.filter((p) => p.method === "card").length || 1;      // a receipt may take one charge per card line
          if ((used[x.id] || 0) >= Math.max(1, cap)) continue;
          const sc = diff * 100 + lag;                                                  // closest amount, then closest date
          if (!best || sc < best.sc) best = { id: x.id, sc };
        }
        out[t.id] = best ? best.id : null; if (best) used[best.id] = (used[best.id] || 0) + 1;
      }
      return out;
    },
  };
  const OUT = Object.fromEntries(Object.entries(MATCHERS).map(([n, f]) => [n, f(TXNS, RECEIPTS)]));

  // ----- Checker: shares no code with the matchers. -----
  function check(out) {
    const rows = TXNS.map((t) => {
      const got = out[t.id] === undefined || out[t.id] === "" ? null : out[t.id];
      let k; if (got === t.gold) k = "right"; else if (t.gold && got === null) k = "missed"; else k = "wrong";
      return { t, got, k };
    });
    const goldCount = {}, gotCount = {};
    TXNS.forEach((t) => { if (t.gold) goldCount[t.gold] = (goldCount[t.gold] || 0) + 1; });
    rows.forEach((x) => { if (x.got) gotCount[x.got] = (gotCount[x.got] || 0) + 1; });
    const dups = Object.keys(gotCount).filter((id) => gotCount[id] > (goldCount[id] || 0) && gotCount[id] > 1);
    rows.forEach((x) => { if (x.got && dups.includes(x.got) && x.k !== "right") x.dup = true; });
    const unknown = rows.filter((x) => x.got && !RECEIPTS.some((rr) => rr.id === x.got)).length;
    const tags = {}; rows.forEach((x) => { tags[x.t.tag] = tags[x.t.tag] || { n: 0, ok: 0 }; tags[x.t.tag].n++; if (x.k === "right") tags[x.t.tag].ok++; });
    const cardRecs = RECEIPTS.filter((rr) => goldCount[rr.id]);
    const recMissed = cardRecs.filter((rr) => !gotCount[rr.id]).length;
    return { rows, dups, tags, unknown, recMissed, cardRecs: cardRecs.length, right: rows.filter((x) => x.k === "right").length, wrong: rows.filter((x) => x.k === "wrong").length, missed: rows.filter((x) => x.k === "missed").length };
  }
  const API = { RECEIPTS, TXNS, OUT, check };

  const recLine = (x) => `<span class="mono">${esc(x.id)}</span> ${esc(M[x.mid])} · ${esc(x.date)} · ${x.currency === "EUR" ? "€" : ""}${x.total.toFixed(2)}${x.currency === "EUR" ? "" : " kr"}${x.tip ? ` + tip ${x.tip} kr` : ""} · ${x.payments.map((p) => `${esc(p.method)}${p.card ? " " + p.card : ""} ${p.amount.toFixed(2)}`).join(" + ")}${x.refund_of ? ` · refund of ${esc(x.refund_of)}` : ""}`;
  let cur = Object.keys(OUT)[0], own = null;
  function render() {
    const out = cur === "__own" ? own || {} : OUT[cur], s = check(out);
    document.getElementById("xr-tabs").innerHTML = Object.keys(OUT).concat(["__own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    document.querySelectorAll("#xr-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur === "__own" && !own) own = Object.fromEntries(TXNS.map((t) => [t.id, null])); document.getElementById("xr-ta").value = JSON.stringify(cur === "__own" ? own : OUT[cur], null, 1); render(); }));
    const col = (v) => (v ? "var(--bad)" : "var(--good)");
    document.getElementById("xr-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Charges matched right</div><div class="stat">${s.right}/${TXNS.length}</div><div class="note">Including ${TXNS.filter((t) => !t.gold).length} charges whose right answer is no receipt.</div></div>
      <div class="card"><div class="label">Wrong matches · missed</div><div class="stat"><span style="color:${col(s.wrong)}">${s.wrong}</span> <small>wrong</small> · <span style="color:${col(s.missed)}">${s.missed}</span> <small>missed</small></div><div class="note">${s.recMissed} of ${s.cardRecs} card-paid receipts end up with no charge.${s.unknown ? ` ${s.unknown} ids are not in the receipt list.` : ""}</div></div>
      <div class="card"><div class="label">Duplicate pairings</div><div class="stat" style="color:${col(s.dups.length)}">${s.dups.length}</div><div class="note">Receipts given more charges than they have card payments${s.dups.length ? ": " + s.dups.map(esc).join(", ") : ""}. Split payments are allowed two.</div></div></div>
      <div class="card" style="margin-top:14px"><div class="label">Right by case type</div>${Object.entries(s.tags).map(([t, v]) => `<div style="margin:7px 0"><div class="row" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${(100 * v.ok) / v.n}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>`;
    const P = { right: "good", wrong: "bad", missed: "warn" };
    document.getElementById("xr-table").innerHTML = `<table><tr><th>Charge</th><th>Case</th><th>Correct receipt</th><th>Matcher says</th><th></th></tr>${s.rows.map((x) => `<tr><td><span class="mono">${esc(x.t.id)}</span> ${esc(M[x.t.mid])}<div class="note small">${esc(x.t.posted)} · card ${x.t.card} · ${x.t.amount.toFixed(2)} kr</div></td><td class="small">${esc(x.t.tag)}<div class="note small">${esc(x.t.why)}</div></td><td class="mono">${x.t.gold || "none"}</td><td class="mono">${esc(x.got || "none")}</td><td><span class="pill ${P[x.k]}">${x.k}</span>${x.dup ? ' <span class="pill bad">duplicate</span>' : ""}</td></tr>`).join("")}</table>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("xr-recs").innerHTML = RECEIPTS.map((x) => `<div class="small" style="margin:3px 0">${recLine(x)}</div>`).join("") + `<p class="note small">Invented rates: €1 = ${FX.EUR.receipt_day} kr on the receipt day, ${FX.EUR.settle_day} kr on the settlement day.</p>`;
    document.getElementById("xr-ta").value = JSON.stringify(OUT[cur], null, 1);
    document.getElementById("xr-go").onclick = () => { try { own = JSON.parse(document.getElementById("xr-ta").value); cur = "__own"; document.getElementById("xr-msg").textContent = ""; render(); } catch (e) { document.getElementById("xr-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    document.getElementById("xr-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ merchants: M, fx_invented: FX, receipts: RECEIPTS.map(({ d, ...x }) => x), transactions: TXNS.map(({ d, gold, ...t }) => ({ ...t, correct_receipt: gold })) }, null, 1)], { type: "application/json" })); a.download = "x-receipts-matching-test-set.json"; a.click(); };
    render();
  });
})();
