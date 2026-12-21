/* Shopify event to WhatsApp trigger test set (demo). Two days of synthetic Shopify webhooks for an invented shop
   (carts, orders, shipments, restocks, sell-outs, phone captures, consent changes and inbound replies) with hard cases
   planted on purpose. Every event is marked by hand with the message that should go out, if any. Each flow version
   is replayed in time order by a small event engine (15-minute cart delay, restock settle window, quiet hours,
   frequency cap, webhook dedupe, opt-in and opt-out handling) and scored for wrong sends, missed sends and duplicates,
   with last-touch revenue attribution. Shop, customers, phones and amounts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const DAY = 1440;
  const t = (d, hm) => (d - 1) * DAY + (+hm.slice(0, 2)) * 60 + (+hm.slice(3));
  const DNAME = ["Tue 1 Dec", "Wed 2 Dec", "Thu 3 Dec"];
  const fmt = (m) => `${DNAME[Math.floor(m / DAY)]} ${String(Math.floor((m % DAY) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

  // Placeholder rules (simplified; not WhatsApp Business policy, GDPR or legal advice).
  const RULES = { cartDelay: 15, bisSettle: 2, quietFrom: 21 * 60, quietTo: 8 * 60, capWindow: DAY, attrWindow: DAY, tol: 5 };
  const FLOWS = {
    cart_recovery: { cat: "marketing", trigger: "cart.abandoned", delay: "15 min", tpl: "Hi {name}, your {item} is still in your cart. Finish checkout →" },
    back_in_stock: { cat: "marketing", trigger: "product.restocked", delay: "2 min settle", tpl: "{item} is back in stock. Reserve yours →" },
    welcome: { cat: "marketing", trigger: "customer.created", delay: "instant", tpl: "Welcome to Hollowpine Goods, {name}. Your first-order code is WELCOME10." },
    order_confirmation: { cat: "utility", trigger: "order.created", delay: "instant", tpl: "Thanks {name}, order {order} is confirmed. We will message you when it ships." },
    shipping_update: { cat: "utility", trigger: "order.shipped", delay: "instant", tpl: "Order {order} is on its way. Track it →" },
  };
  const OPTOUT = ["STOP", "UNSUBSCRIBE", "STOPP", "ABMELDEN", "ARRET", "BAJA", "PARAR", "ANNULLA"];

  const PH = (n) => `+00 0000 0000${String(n).padStart(2, "0")} (placeholder)`;
  const C = (id, name, phone, wa, mkt) => ({ id, name, phone, wa, mkt, email: id.toLowerCase().replace("-", "") + "@example.com" });
  const CUSTOMERS = [
    C("K-901", "Ilvane D.", true, true, true), C("K-902", "Tormek S.", true, true, true), C("K-903", "Noorie B.", false, false, false),
    C("K-904", "Bastel K.", true, true, true), C("K-905", "Odrine M.", true, true, true), C("K-906", "Rafio P.", true, true, true),
    C("K-907", "Mirelka V.", true, true, true), C("K-908", "Jonsa T.", true, true, true), C("K-909", "Evrin L.", true, true, true),
    C("K-910", "Kallio F.", true, true, true), C("K-911", "Sunna W.", true, true, false), C("K-912", "Pell Q.", true, true, true),
    C("K-913", "Wrenna H.", true, true, true), C("K-914", "Ostin R.", false, false, false), C("K-915", "Dalvy C.", true, true, true),
  ];
  CUSTOMERS.forEach((c, i) => (c.phoneNo = PH(i + 1)));
  const CU = Object.fromEntries(CUSTOMERS.map((c) => [c.id, c]));
  const KNIT = "Merrow knit · M", TOTE = "Fennick tote · Sand";

  // Webhooks in the order they were received. dup_of marks a repeat delivery of the same webhook id.
  const E = (id, d, hm, type, cust, data, wh, dup_of) => ({ id, at: t(d, hm), type, cust, data: data || {}, wh: wh || "wh-" + id.slice(1).toLowerCase(), dup_of });
  const EVENTS = [
    E("E01", 1, "08:00", "bis.subscribed", "K-909", { sku: KNIT, via: "WhatsApp widget" }),
    E("E02", 1, "08:05", "bis.subscribed", "K-910", { sku: KNIT, via: "WhatsApp widget" }),
    E("E03", 1, "08:10", "bis.subscribed", "K-911", { sku: KNIT, via: "email form" }),
    E("E04", 1, "09:10", "cart.abandoned", "K-901", { cart: "c-501", item: TOTE, value: 49, device: "mobile" }),
    E("E05", 1, "09:40", "order.created", "K-901", { order: "#9001", cart: "c-501", value: 49 }),
    E("E06", 1, "11:00", "checkout.phone_captured", "K-903", { wa_box: false }),
    E("E07", 1, "11:05", "cart.abandoned", "K-903", { cart: "c-504", item: TOTE, value: 49, device: "desktop" }),
    E("E08", 1, "12:00", "message.inbound", "K-904", { text: "STOPP" }),
    E("E09", 1, "12:30", "message.inbound", "K-905", { text: "Arrêt" }),
    E("E10", 1, "12:45", "message.inbound", "K-906", { text: "baja" }),
    E("E11", 1, "13:00", "message.inbound", "K-907", { text: "Can't stop wearing the knit!" }),
    E("E12", 1, "13:00", "customer.created", "K-914", { phone: true, source: "pop-up", wa: true, mkt: true }),
    E("E13", 1, "14:00", "order.created", "K-908", { order: "#9003", cart: "c-510", value: 120 }, "wh-77"),
    E("E14", 1, "14:01", "order.created", "K-908", { order: "#9003", cart: "c-510", value: 120 }, "wh-77", "E13"),
    E("E15", 1, "16:30", "order.created", "K-908", { order: "#9004", cart: "c-511", value: 35 }, "wh-78"),
    E("E16", 1, "18:40", "cart.abandoned", "K-902", { cart: "c-502", item: KNIT, value: 89, device: "mobile" }),
    E("E17", 1, "18:50", "order.created", "K-902", { order: "#9002", cart: "c-503", value: 89, device: "desktop" }),
    E("E18", 1, "20:50", "cart.abandoned", "K-912", { cart: "c-505", item: TOTE, value: 64, device: "mobile" }),
    E("E19", 1, "20:55", "cart.abandoned", "K-913", { cart: "c-506", item: KNIT, value: 75, device: "mobile" }),
    E("E20", 1, "22:30", "order.shipped", "K-908", { order: "#9003" }),
    E("E21", 1, "23:10", "order.created", "K-912", { order: "#9005", cart: "c-505", value: 64 }),
    E("E22", 2, "08:00", "product.restocked", null, { sku: KNIT, qty: 2 }),
    E("E23", 2, "08:01", "inventory.sold_out", null, { sku: KNIT }),
    E("E24", 2, "09:00", "order.created", "K-913", { order: "#9007", cart: "c-506", value: 75 }),
    E("E25", 2, "10:00", "product.restocked", null, { sku: KNIT, qty: 12 }),
    E("E26", 2, "14:00", "cart.abandoned", "K-910", { cart: "c-507", item: TOTE, value: 49, device: "mobile" }),
    E("E27", 2, "15:00", "cart.abandoned", "K-904", { cart: "c-508", item: KNIT, value: 89, device: "mobile" }),
    E("E28", 2, "15:10", "cart.abandoned", "K-905", { cart: "c-512", item: TOTE, value: 49, device: "mobile" }),
    E("E29", 2, "15:20", "cart.abandoned", "K-906", { cart: "c-513", item: TOTE, value: 49, device: "desktop" }),
    E("E30", 2, "15:30", "cart.abandoned", "K-907", { cart: "c-514", item: KNIT, value: 89, device: "mobile" }),
    E("E31", 2, "16:00", "cart.abandoned", "K-915", { cart: "c-509", item: TOTE, value: 58, device: "mobile" }, "wh-90"),
    E("E32", 2, "16:02", "cart.abandoned", "K-915", { cart: "c-509", item: TOTE, value: 58, device: "mobile" }, "wh-90", "E31"),
    E("E33", 2, "18:30", "order.created", "K-915", { order: "#9006", cart: "c-509", value: 58 }),
  ];
  const EV = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

  // Hand marks: the messages that should go out (flow, customer, time) and why. Events not listed should send nothing.
  const X = (trigger, flow, cust, d, hm) => ({ trigger, flow, cust, at: t(d, hm) });
  const EXPECT = [
    X("E04", "cart_recovery", "K-901", 1, "09:25"), X("E05", "order_confirmation", "K-901", 1, "09:40"),
    X("E12", "welcome", "K-914", 1, "13:00"), X("E13", "order_confirmation", "K-908", 1, "14:00"),
    X("E15", "order_confirmation", "K-908", 1, "16:30"), X("E17", "order_confirmation", "K-902", 1, "18:50"),
    X("E19", "cart_recovery", "K-913", 2, "08:00"), X("E20", "shipping_update", "K-908", 1, "22:30"),
    X("E21", "order_confirmation", "K-912", 1, "23:10"), X("E24", "order_confirmation", "K-913", 2, "09:00"),
    X("E25", "back_in_stock", "K-909", 2, "10:02"), X("E25", "back_in_stock", "K-910", 2, "10:02"),
    X("E30", "cart_recovery", "K-907", 2, "15:45"), X("E31", "cart_recovery", "K-915", 2, "16:15"),
    X("E33", "order_confirmation", "K-915", 2, "18:30"),
  ];
  const WHY = {
    E01: "Subscribes to restock alerts through WhatsApp; already opted in to marketing.", E03: "Subscribed by email form; never opted in to WhatsApp marketing.",
    E04: "Clean abandoned cart: one nudge after 15 minutes.", E05: "Customer opted in to order updates; confirm the order.",
    E06: "Phone captured at checkout, WhatsApp box left unticked: no opt-in.", E07: "No valid opt-in, so no cart message.",
    E08: "‘STOPP’ is a German opt-out.", E09: "‘Arrêt’ is a French opt-out, with an accent.", E10: "‘baja’ is a Spanish opt-out, lower case.",
    E11: "Contains ‘stop’ but is not an opt-out.", E12: "New customer from the pop-up with marketing opt-in: welcome.",
    E14: "Same webhook id as E13 delivered again: no second confirmation.", E15: "A second, different order the same day: it needs its own confirmation.",
    E16: "Abandoned on mobile, but bought on desktop ten minutes later (E17): no cart message.", E17: "Different cart token, same customer.",
    E18: "Due 21:05 inside quiet hours, deferred to 08:00; the customer buys at 23:10 (E21), so nothing should go out.",
    E19: "Due 21:10 inside quiet hours: defer to 08:00 next day; still no order then, so send at 08:00.", E20: "Shipping updates are utility messages: quiet hours do not apply.",
    E22: "Two units back at 08:00, sold out again at 08:01 (E23): by the 08:02 send, the alert would point at an empty shelf.",
    E25: "Twelve units back and still in stock at 10:02: alert the two WhatsApp subscribers, not the email-form subscriber.",
    E26: "This customer got a restock alert at 10:02; the 24-hour marketing cap blocks a cart message at 14:15.",
    E27: "Opted out with ‘STOPP’ (E08).", E28: "Opted out with ‘Arrêt’ (E09).", E29: "Opted out with ‘baja’ (E10).",
    E30: "Still opted in (E11 was not an opt-out): send.", E31: "Clean abandoned cart.", E32: "Repeat delivery of wh-90: no second message.",
    E33: "Order after the cart message: confirm it, and the cart message gets last-touch credit.",
  };

  // Flow versions as engine settings. Custom starts from v2 so the regression can be fixed by hand.
  const VERSIONS = {
    "Flow v1": { match: "cart", consent: "phone", optout: "exact", dedupe: "none", bis: "instant", quiet: "off", cap: "off" },
    "Flow v2": { match: "customer", consent: "optin", optout: "multi", dedupe: "customer_flow", bis: "settle", quiet: "recheck", cap: "on" },
  };
  const OPTIONS = {
    match: [["cart", "cart token only"], ["customer", "any order by the customer"]],
    consent: [["phone", "phone number present"], ["optin", "valid opt-in per message type"]],
    optout: [["exact", "exact ‘STOP’ only"], ["contains", "any text containing ‘stop’"], ["multi", "first word in a multilingual list"]],
    dedupe: [["none", "none"], ["webhook", "by webhook id"], ["customer_flow", "one per customer and flow per 24 h"]],
    bis: [["instant", "send instantly"], ["settle", "wait 2 min, recheck stock"]],
    quiet: [["off", "off"], ["blind", "defer to 08:00 without recheck"], ["recheck", "defer to 08:00 and recheck"]],
    cap: [["off", "off"], ["on", "1 marketing message per 24 h"]],
  };
  const LABEL = { match: "Cart purchase check", consent: "Consent", optout: "Opt-out match", dedupe: "Dedupe", bis: "Back in stock", quiet: "Quiet hours 21:00 to 08:00", cap: "Frequency cap" };
  let custom = Object.assign({}, VERSIONS["Flow v2"]);

  const norm = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  function isOptOut(text, mode) {
    if (mode === "exact") return String(text).trim() === "STOP";
    if (mode === "contains") return /stop/i.test(text);
    const first = norm(text).trim().split(/\s+/)[0].replace(/[^A-Z]/g, "");
    return OPTOUT.includes(first);
  }
  const quiet = (m) => { const x = m % DAY; return x >= RULES.quietFrom || x < RULES.quietTo; };
  const next8 = (m) => { const x = m % DAY, d0 = m - x; return x >= RULES.quietFrom ? d0 + DAY + RULES.quietTo : d0 + RULES.quietTo; };

  // Event engine: webhooks and timers in one time-ordered loop (webhooks before timers at the same minute).
  function run(cfg) {
    const st = {}; CUSTOMERS.forEach((c) => (st[c.id] = { phone: c.phone, wa: c.wa, mkt: c.mkt, lastMkt: -Infinity, last: {} }));
    const stock = { [KNIT]: 0 }, subs = {}, orders = [], seenWh = new Set(), timers = [], sends = [];
    let seq = 0;
    const addTimer = (tm) => { tm.seq = seq++; timers.push(tm); };
    function trySend(tm, at) {
      const f = FLOWS[tm.flow], s = st[tm.cust];
      const ok = cfg.consent === "phone" ? s.phone && !s.out : f.cat === "utility" ? s.wa : s.mkt;
      if (!ok) return;
      if (cfg.dedupe === "customer_flow" && s.last[tm.flow] !== undefined && at - s.last[tm.flow] < DAY) return;
      if (f.cat === "marketing" && cfg.quiet !== "off" && quiet(at)) { addTimer(Object.assign({}, tm, { at: next8(at), deferred: true, blind: cfg.quiet === "blind" })); return; }
      if (f.cat === "marketing" && cfg.cap === "on" && at - s.lastMkt < RULES.capWindow) return;
      sends.push({ flow: tm.flow, cust: tm.cust, at, trigger: tm.trigger, canon: EV[tm.trigger].dup_of || tm.trigger, item: tm.item, order: tm.order, deferred: !!tm.deferred });
      s.last[tm.flow] = at; if (f.cat === "marketing") s.lastMkt = at;
    }
    function fire(tm) {
      if (!tm.blind) {
        if (tm.kind === "cart") {
          const bought = orders.some((o) => (cfg.match === "customer" ? o.cust === tm.cust && o.at > tm.since : o.cart === tm.cart));
          if (bought) return;
        }
        if (tm.kind === "bis" && cfg.bis === "settle" && stock[tm.item] <= 0) return;
      }
      trySend(tm, tm.at);
    }
    function onEvent(e) {
      if (cfg.dedupe === "webhook" && seenWh.has(e.wh)) return;
      seenWh.add(e.wh);
      const s = e.cust ? st[e.cust] : null, d = e.data;
      switch (e.type) {
        case "bis.subscribed": (subs[d.sku] = subs[d.sku] || []).push(e.cust); break;
        case "checkout.phone_captured": s.phone = true; if (d.wa_box) s.wa = true; break;
        case "customer.created": s.phone = !!d.phone; s.wa = !!d.wa; s.mkt = !!d.mkt; addTimer({ kind: "now", flow: "welcome", cust: e.cust, at: e.at, trigger: e.id }); break;
        case "message.inbound": if (isOptOut(d.text, cfg.optout)) { s.wa = false; s.mkt = false; s.out = true; } break;
        case "cart.abandoned": addTimer({ kind: "cart", flow: "cart_recovery", cust: e.cust, cart: d.cart, item: d.item, since: e.at, at: e.at + RULES.cartDelay, trigger: e.id }); break;
        case "order.created": if (!orders.some((o) => o.order === d.order)) orders.push({ order: d.order, cust: e.cust, cart: d.cart, value: d.value, at: e.at });
          trySend({ flow: "order_confirmation", cust: e.cust, trigger: e.id, order: d.order }, e.at); break;
        case "order.shipped": trySend({ flow: "shipping_update", cust: e.cust, trigger: e.id, order: d.order }, e.at); break;
        case "product.restocked": stock[d.sku] = d.qty;
          (subs[d.sku] || []).forEach((c) => addTimer({ kind: "bis", flow: "back_in_stock", cust: c, item: d.sku, at: e.at + (cfg.bis === "settle" ? RULES.bisSettle : 0), trigger: e.id })); break;
        case "inventory.sold_out": stock[d.sku] = 0; break;
      }
    }
    let i = 0;
    for (;;) {
      timers.sort((a, b) => a.at - b.at || a.seq - b.seq);
      const ne = EVENTS[i], nt = timers[0];
      if (!ne && !nt) break;
      if (ne && (!nt || ne.at <= nt.at)) { onEvent(ne); i++; } else fire(timers.shift());
    }
    return { sends, orders };
  }

  // Scoring against the hand marks, and last-touch attribution.
  function score(cfg) {
    const { sends, orders } = run(cfg);
    const exp = EXPECT.map((e) => Object.assign({}, e, { hit: null }));
    sends.slice().sort((a, b) => a.at - b.at).forEach((s) => {
      const e = exp.find((x) => x.trigger === s.canon && x.flow === s.flow && x.cust === s.cust);
      if (!e) s.cls = "wrong"; else if (e.hit) s.cls = "duplicate"; else { e.hit = s; s.cls = Math.abs(s.at - e.at) <= RULES.tol ? "correct" : "mistimed"; }
    });
    const missed = exp.filter((e) => !e.hit);
    const n = (c) => sends.filter((s) => s.cls === c).length;
    const attr = attribute(sends, orders);
    return { sends, orders, exp, missed, correct: n("correct"), wrong: n("wrong"), mistimed: n("mistimed"), dup: n("duplicate"), attr };
  }
  function attribute(sends, orders) {
    const mk = sends.filter((s) => FLOWS[s.flow].cat === "marketing");
    const credit = [], naive = [];
    for (const o of orders) {
      const prior = mk.filter((s) => s.cust === o.cust && s.at < o.at && o.at - s.at <= RULES.attrWindow).sort((a, b) => b.at - a.at)[0];
      if (prior) credit.push({ order: o, send: prior });
      const near = mk.filter((s) => s.cust === o.cust && Math.abs(o.at - s.at) <= RULES.attrWindow).sort((a, b) => Math.abs(o.at - a.at) - Math.abs(o.at - b.at))[0];
      if (near) naive.push({ order: o, send: near });
    }
    const sum = (L) => L.reduce((t, x) => t + x.order.value, 0);
    return { credit, total: sum(credit), fromBad: sum(credit.filter((x) => x.send.cls !== "correct")), naiveTotal: sum(naive) };
  }

  // Rendering.
  let ver = "Flow v1", filter = "all";
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const PILL = { correct: "good", mistimed: "warn", wrong: "bad", duplicate: "bad" };
  const msg = (s) => FLOWS[s.flow].tpl.replace("{name}", CU[s.cust].name.split(" ")[0]).replace("{item}", s.item || "your item").replace("{order}", s.order || "");
  function desc(e) {
    const d = e.data;
    switch (e.type) {
      case "cart.abandoned": return `${esc(d.item)} · €${d.value} · ${d.cart} · ${d.device}`;
      case "order.created": return `${d.order} · €${d.value} · cart ${d.cart}${d.device ? " · " + d.device : ""}`;
      case "order.shipped": return d.order;
      case "message.inbound": return `reply ‘${esc(d.text)}’`;
      case "checkout.phone_captured": return `phone captured · WhatsApp box ${d.wa_box ? "ticked" : "not ticked"}`;
      case "customer.created": return `via ${d.source} · marketing opt-in ${d.mkt ? "yes" : "no"}`;
      case "bis.subscribed": return `${esc(d.sku)} · via ${d.via}`;
      case "product.restocked": return `${esc(d.sku)} · qty ${d.qty}`;
      case "inventory.sold_out": return esc(d.sku);
    }
    return "";
  }
  function render() {
    $("kez-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("kez-custom").style.display = ver === "Custom" ? "" : "none";
    const S = score(cfgOf(ver)), S1 = score(VERSIONS["Flow v1"]);
    const stat = (v, l, cls) => `<div class="card"><div class="stat" style="color:var(--${cls})">${v}</div><div class="small note">${l}</div></div>`;
    $("kez-stats").innerHTML = stat(S.wrong + S.mistimed, `wrong send${S.wrong + S.mistimed === 1 ? "" : "s"}${S.mistimed ? ` (${S.mistimed} at the wrong time)` : ""}`, S.wrong + S.mistimed ? "bad" : "good")
      + stat(S.missed.length, S.missed.length === 1 ? "missed send" : "missed sends", S.missed.length ? "bad" : "good") + stat(S.dup, S.dup === 1 ? "duplicate" : "duplicates", S.dup ? "bad" : "good")
      + stat(`${S.correct}<small> / ${EXPECT.length}</small>`, "hand-marked messages sent right", S.correct === EXPECT.length ? "good" : "warn");
    const bad = (sc) => new Set(EVENTS.filter((e) => sc.sends.some((s) => s.trigger === e.id && s.cls !== "correct") || sc.missed.some((m) => m.trigger === e.id)).map((e) => e.id));
    if (ver === "Flow v1") $("kez-reg").textContent = `Flow v1 is the baseline: ${S.sends.length} messages sent for ${EXPECT.length} that should go out.`;
    else {
      const b1 = bad(S1), b = bad(S), fixed = [...b1].filter((x) => !b.has(x)), broke = [...b].filter((x) => !b1.has(x));
      $("kez-reg").innerHTML = `${S.sends.length} messages sent for ${EXPECT.length} that should go out. Against Flow v1: fixes <b>${fixed.length}</b> event${fixed.length === 1 ? "" : "s"}; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const B = bad(S);
    $("kez-rows").innerHTML = EVENTS.filter((e) => filter === "all" || B.has(e.id)).map((e) => {
      const ex = EXPECT.filter((x) => x.trigger === e.id), ss = S.sends.filter((s) => s.trigger === e.id), ms = S.missed.filter((m) => m.trigger === e.id);
      const verdict = !ex.length && !ss.length ? '<span class="note">no send, right</span>'
        : ss.map((s) => `<span class="pill ${PILL[s.cls]}">${s.cls}</span>`).join(" ") + ms.map(() => ' <span class="pill bad">missed</span>').join("");
      return `<tr${B.has(e.id) ? ' style="background:#fffafa"' : ""}><td class="mono small">${e.id}<br>${fmt(e.at)}</td>
        <td><span class="mono small">${e.type}</span>${e.dup_of ? ' <span class="pill warn">repeat</span>' : ""}<div class="small note">${desc(e)} · <span class="mono">${e.wh}</span></div></td>
        <td class="small">${e.cust ? `${e.cust}<br><span class="note">${esc(CU[e.cust].name)}</span>` : '<span class="note">shop</span>'}</td>
        <td class="small">${ex.length ? ex.map((x) => `${x.flow} → ${x.cust} at ${fmt(x.at).slice(-5)}${x.at - e.at >= DAY / 2 ? " next day" : ""}`).join("<br>") : '<span class="note">no message</span>'}${WHY[e.id] ? `<div class="note" style="font-size:12.5px">${esc(WHY[e.id])}</div>` : ""}</td>
        <td class="small">${ss.length ? ss.map((s) => `<span title="${esc(msg(s))}">${s.flow} → ${s.cust} at ${fmt(s.at)}</span>`).join("<br>") : '<span class="note">nothing sent</span>'}</td><td>${verdict}</td></tr>`;
    }).join("") || '<tr><td colspan="6" class="note">No problem events for this version.</td></tr>';
    const A = S.attr;
    $("kez-attr").innerHTML = `<div class="label">Revenue attribution (last touch, 24 h, marketing flows only)</div>
      <div class="stat">€${A.total}</div><div class="small note">credited to WhatsApp across ${A.credit.length} order${A.credit.length === 1 ? "" : "s"}</div>
      <div class="small" style="margin-top:8px">${A.credit.map((x) => `${x.order.order} €${x.order.value} ← ${x.send.flow} at ${fmt(x.send.at)} <span class="pill ${PILL[x.send.cls]}">${x.send.cls}</span>`).join("<br>") || "No orders follow a marketing send."}</div>
      <p class="small" style="margin:8px 0 0">${A.fromBad ? `<b style="color:var(--bad)">€${A.fromBad}</b> of it is credited to messages that should not have gone out as sent.` : "None of it comes from a wrong send."} A ±24 h window that also counts orders placed before the message would report <b>€${A.naiveTotal}</b>.</p>`;
    $("kez-rules").innerHTML = `<div class="label">Rules this test set marks against</div><div class="small">Cart recovery ${RULES.cartDelay} min after abandon, skipped if the customer ordered on any device. Back in stock ${RULES.bisSettle} min after a restock, only if stock is still above zero. Quiet hours 21:00 to 08:00 for marketing messages: defer to 08:00 and recheck. At most one marketing message per customer per 24 h. Utility messages (order confirmation, shipping) need an order-update opt-in; marketing needs a marketing opt-in. Opt-out: first word in ${OPTOUT.join(", ")} (accents and case ignored). Repeat webhook ids send nothing. Sends match a hand mark if within ±${RULES.tol} min.</div>
      <p class="note" style="margin:8px 0 0">Simplified placeholders, not WhatsApp Business policy, GDPR consent rules or legal advice.</p>`;
  }
  function renderStatic() {
    $("kez-custom").innerHTML = `<div class="label">Build your own flow version</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="kez-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("kez-ref").innerHTML = `<div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Customer</th><th>Phone</th><th>Email</th><th>At start</th></tr></thead><tbody>${CUSTOMERS.map((c) => `<tr><td>${c.id} ${esc(c.name)}</td><td class="mono small">${c.phone ? c.phoneNo : "none yet"}</td><td class="mono small">${c.email}</td><td class="small">${c.mkt ? "marketing + order updates" : c.wa ? "order updates only" : "no opt-in"}</td></tr>`).join("")}</tbody></table></div>
      <div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Flow</th><th>Trigger</th><th>Timing</th><th>Type</th><th>Template</th></tr></thead><tbody>${Object.entries(FLOWS).map(([k, f]) => `<tr><td class="mono small">${k}</td><td class="mono small">${f.trigger}</td><td class="small">${f.delay}</td><td class="small">${f.cat}</td><td class="small">${esc(f.tpl)}</td></tr>`).join("")}</tbody></table></div>
      <p class="note">Hollowpine Goods, its customers, phone numbers, carts and orders are invented. The opt-out words outside English are not native-checked.</p>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("kez-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("kez-filter").onchange = () => { filter = $("kez-filter").value; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("kez-c-" + k).onchange = () => { custom[k] = $("kez-c-" + k).value; render(); }));
    render();
  });
})();
