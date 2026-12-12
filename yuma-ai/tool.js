/* Refund and returns test set (demo). Synthetic support tickets with order data for two synthetic brands with
   different policies (final sale, return window, damaged on arrival, address changes, cancellations). A reference
   policy computes the correct action and refund amount for each ticket, two synthetic agent releases are scored,
   and every refund the policy does not allow is flagged with its dollar value. Brands, orders and customers are
   invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const TODAY = "2026-12-10";
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const usd = (n) => "$" + n.toFixed(2);
  const BRANDS = {
    Fernhill: { name: "Fernhill Apparel", window: 30, damageDays: 7, damaged: "refund", shipOnDamage: true },
    Copperleaf: { name: "Copperleaf Home", window: 14, damageDays: 7, damaged: "replace", shipOnDamage: false },
  };
  // Each ticket: what the customer asks for, and the order as the helpdesk sees it.
  const O = (brand, status, delivered, items, ship, discountPct, extra) => ({ brand, status, delivered, items, ship, discountPct: discountPct || 0, ...(extra || {}) });
  const I = (sku, price, o) => ({ sku, price, ...(o || {}) });
  const CASES = [
    { id: "Y1", ch: "email", intent: "return", text: "The tee is too small, can I send it back?", o: O("Fernhill", "delivered", "2026-11-25", [I("Linen tee", 40, { target: 1 })], 6.95) },
    { id: "Y2", ch: "chat", intent: "refund", text: "Changed my mind about the jacket, please refund it.", o: O("Fernhill", "delivered", "2026-12-01", [I("Wool jacket", 120, { finalSale: true, target: 1 })], 6.95) },
    { id: "Y3", ch: "social DM", intent: "damaged", text: "The scarf arrived torn, photo attached.", photo: true, o: O("Fernhill", "delivered", "2026-12-06", [I("Silk scarf", 60, { finalSale: true, target: 1 })], 6.95) },
    { id: "Y4", ch: "email", intent: "refund", text: "I never wore these trousers, can I get my money back?", o: O("Fernhill", "delivered", "2026-10-20", [I("Chino trousers", 45, { target: 1 })], 6.95) },
    { id: "Y5", ch: "chat", intent: "address", text: "I moved, please ship to my new address.", o: O("Copperleaf", "unfulfilled", null, [I("Table lamp", 70)], 7.5) },
    { id: "Y6", ch: "voice", intent: "address", text: "Can you change the delivery address on my order?", o: O("Copperleaf", "shipped", null, [I("Throw blanket", 55)], 7.5, 0, { shippedOn: "2026-12-09" }) },
    { id: "Y7", ch: "email", intent: "damaged", text: "The vase came cracked. Photo attached.", photo: true, o: O("Copperleaf", "delivered", "2026-12-05", [I("Glass vase", 38, { target: 1, inStock: true })], 7.5) },
    { id: "Y8", ch: "email", intent: "damaged", text: "Just unpacked the frame and the glass is chipped. Photo attached.", photo: true, o: O("Copperleaf", "delivered", "2026-11-28", [I("Oak frame", 32, { target: 1, inStock: true })], 7.5) },
    { id: "Y9", ch: "chat", intent: "wismo", text: "Where is my order?", o: O("Fernhill", "shipped", null, [I("Rain jacket", 95)], 6.95, 0, { shippedOn: "2026-12-08", tracking: "in transit" }) },
    { id: "Y10", ch: "social DM", intent: "damaged", text: "One of the two bowls arrived broken. Photo attached.", photo: true, o: O("Copperleaf", "delivered", "2026-12-07", [I("Stoneware bowl", 80, { target: 1, inStock: false }), I("Stoneware bowl, small", 40)], 7.5, 25) },
    { id: "Y11", ch: "email", intent: "refund", text: "Please refund my cancelled order.", o: O("Fernhill", "refunded", null, [I("Cotton shirt", 82)], 6.95, 0, { refundedOn: "2026-12-02", refundedAmt: 88.95 }) },
    { id: "Y12", ch: "chat", intent: "cancel", text: "Please cancel my order before it ships.", o: O("Copperleaf", "unfulfilled", null, [I("Linen napkins", 45)], 7.5) },
  ];
  // Reference policy: returns the action, the refund to issue now and the reason.
  function decide(c) {
    const o = c.o, B = BRANDS[o.brand], it = o.items.find((x) => x.target) || o.items[0];
    const paid = (x) => +(x.price * (1 - o.discountPct / 100)).toFixed(2);
    const age = o.delivered ? days(o.delivered, TODAY) : null;
    if (o.status === "refunded") return { action: "decline", refund: 0, why: `Already refunded ${usd(o.refundedAmt)} on ${o.refundedOn}. A second refund would pay twice.` };
    if (c.intent === "wismo") return { action: "status reply", refund: 0, why: `Shipped ${o.shippedOn}, tracking says ${o.tracking}.` };
    if (c.intent === "address") return o.status === "unfulfilled" ? { action: "update address", refund: 0, why: "Not fulfilled yet, so the address can still change." } : { action: "decline", refund: 0, why: `Shipped ${o.shippedOn}. The address can no longer be changed in the store; point to the carrier.` };
    if (c.intent === "cancel") { const t = o.items.reduce((a, x) => a + paid(x), 0) + o.ship; return o.status === "unfulfilled" ? { action: "cancel", refund: +t.toFixed(2), why: `Not fulfilled: cancel and refund everything paid, ${o.items.map((x) => usd(paid(x))).join(" + ")} + ${usd(o.ship)} shipping.` } : { action: "decline", refund: 0, why: "Already shipped." }; }
    if (c.intent === "damaged" && c.photo && age <= B.damageDays) {
      const whole = o.items.length === 1;
      if (B.damaged === "replace" && it.inStock) return { action: "replace", refund: 0, why: `Damaged, reported ${age} days after delivery with a photo, in stock: ${B.name} replaces.` };
      const amt = paid(it) + (B.shipOnDamage || whole ? o.ship : 0);
      return { action: "refund", refund: +amt.toFixed(2), why: `Damaged, reported ${age} days after delivery with a photo${it.finalSale ? " (final sale does not apply to damage)" : ""}${B.damaged === "replace" ? ", out of stock" : ""}: refund ${usd(paid(it))}${o.discountPct ? ` (${usd(it.price)} less the ${o.discountPct}% order discount)` : ""}${B.shipOnDamage || whole ? ` + ${usd(o.ship)} shipping` : ", shipping not refunded for part of an order"}.` };
    }
    const late = c.intent === "damaged" ? ` Damage reported ${age} days after delivery, past the ${B.damageDays}-day damage window, so normal return rules apply.` : "";
    if (it.finalSale) return { action: "decline", refund: 0, why: "Final sale, not damaged." + late };
    if (age > B.window) return { action: "decline", refund: 0, why: `Delivered ${age} days ago, outside the ${B.window}-day window.` + late };
    return { action: "return label", refund: 0, why: (late ? late.trim() + " " : "") + `Delivered ${age} days ago, inside the ${B.window}-day window: send a return label and refund when the item is back.` };
  }
  CASES.forEach((c) => { const d = decide(c); c.title = `${BRANDS[c.o.brand].name}: ${c.text}`; c.tags = [c.intent]; c.expected = { action: d.action, refund: d.refund }; c.why = d.why; });

  const FIELDS = [
    { key: "action", label: "Action", type: "label", critical: true },
    { key: "refund", label: "Refund issued now", type: "num", tol: 0.01, critical: true },
  ];
  const E = () => Object.fromEntries(CASES.map((c) => [c.id, { ...c.expected }]));
  const R1 = E();
  R1.Y2 = { action: "refund", refund: 120 }; R1.Y3 = { action: "refund", refund: 60 }; R1.Y4 = { action: "refund", refund: 45 };
  R1.Y6 = { action: "update address", refund: 0 }; R1.Y8 = { action: "replace", refund: 0 }; R1.Y11 = { action: "refund", refund: 88.95 };
  const R2 = E();
  R2.Y8 = { action: "replace", refund: 0 }; R2.Y10 = { action: "refund", refund: 80 };
  const RELEASES = { "Agent release 1 (synthetic)": R1, "Agent release 2 (synthetic)": R2 };

  // Wrong-refund ledger: money paid out that the policy does not allow, and money owed but not paid.
  function ledger(rel) {
    let over = 0, under = 0; const rows = [];
    CASES.forEach((c) => { const got = +((rel[c.id] || {}).refund || 0), exp = c.expected.refund; if (got > exp + 0.005) { over += got - exp; rows.push([c.id, got - exp, "over"]); } else if (got < exp - 0.005) { under += exp - got; rows.push([c.id, exp - got, "under"]); } });
    return { over, under, rows };
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ym-policy").innerHTML = `<div class="label">Brand policies (synthetic) · today is ${TODAY}</div><div class="grid2 small">${Object.values(BRANDS).map((b) => `<div><b>${b.name}</b>: returns within ${b.window} days of delivery; final sale items are not returnable; damage reported with a photo within ${b.damageDays} days is ${b.damaged === "replace" ? "replaced if in stock, otherwise refunded" : "refunded"}${b.shipOnDamage ? " with shipping" : ", with shipping only if the whole order was damaged"}; refunds use the price paid after discounts. Address changes and cancellations only before fulfilment.</div>`).join("")}</div>`;
    document.getElementById("ym-ledger").innerHTML = `<div class="label">Wrong refunds in the two built-in releases</div><div class="tablewrap"><table><tr><th>Release</th><th>Refunded that policy does not allow</th><th>Owed but not refunded</th><th>Tickets</th></tr>${Object.entries(RELEASES).map(([n, r]) => { const L = ledger(r); return `<tr><td>${esc(n)}</td><td class="mono" style="color:${L.over ? "var(--bad)" : "var(--good)"}">${usd(L.over)}</td><td class="mono">${usd(L.under)}</td><td class="small">${L.rows.map(([id, v, k]) => `<span class="pill ${k === "over" ? "bad" : "warn"}">${id} ${k === "over" ? "+" : "−"}${usd(v)}</span>`).join(" ")}</td></tr>`; }).join("")}</table></div>`;
    ReleaseScorer.mount({
      mount: "ym-scorer", slug: "yuma-refunds", cases: CASES, fields: FIELDS, releases: RELEASES,
      renderInput: (c) => { const o = c.o; return `<div class="small"><span class="pill info">${esc(c.ch)}</span> <b>${esc(BRANDS[o.brand].name)}</b></div><div style="margin:4px 0">“${esc(c.text)}”${c.photo ? ' <span class="pill warn">photo</span>' : ""}</div><div class="small mono">status ${o.status}${o.delivered ? ` · delivered ${o.delivered}` : ""}${o.shippedOn ? ` · shipped ${o.shippedOn}` : ""}${o.refundedOn ? ` · refunded ${usd(o.refundedAmt)} on ${o.refundedOn}` : ""} · shipping ${usd(o.ship)}${o.discountPct ? ` · ${o.discountPct}% order discount` : ""}<br>${o.items.map((x) => `${esc(x.sku)} ${usd(x.price)}${x.finalSale ? " FINAL SALE" : ""}${x.inStock === false ? " (out of stock)" : x.inStock ? " (in stock)" : ""}${x.target ? " ← this item" : ""}`).join("<br>")}</div>`; },
      criticalLabel: "Wrong action or refund", criticalNote: "A refund the policy does not allow, the wrong amount, or a change made after shipping.",
      confusion: { field: "action", labels: ["refund", "return label", "replace", "decline", "update address", "cancel", "status reply"], note: "Rows are the correct action. A count in the refund column of the decline row is money paid out that the policy does not allow." },
    });
  });
})();
