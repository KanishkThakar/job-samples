/* One marketplace path, end to end (demo). A seller lists a product, a buyer buys it on a phone, and the order
   appears in the seller's account. The phones, network, server and database all run in this page as a small
   deterministic simulation, so a dropped connection or two requests arriving together can be replayed exactly.
   Four acceptance tests decide whether a build of the path ships. Shop, product, people and prices are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const inr = (n) => "₹" + Number(n).toLocaleString("en-IN");
  const SELLER = "S-901";

  // Three builds of the same path. Only the retry and save logic differs.
  const BUILDS = [
    { id: "b1", name: "Build 1: first cut", useKey: false, keyMode: "none", stockMode: "check",
      note: "On a timeout the phone sends the order again with nothing to tie it to the first try. The server checks stock, charges the card, then lowers stock." },
    { id: "b2", name: "Build 2: retry with the same key", useKey: true, keyMode: "lookup", stockMode: "check",
      note: "The phone makes one checkout key when the checkout screen opens and sends it with every retry. The server looks for that key before saving." },
    { id: "b3", name: "Build 3: key held by the database", useKey: true, keyMode: "unique", stockMode: "atomic",
      note: "The database accepts one order per buyer and key, and lowers stock only if an item is left, in a single step. A second request with the same key waits for the first and gets the same order back." },
  ];

  // Discrete-event simulation: fixed latencies, so every run is identical.
  function Sim() {
    const q = []; let seq = 0; const S = { t: 0, log: [] };
    S.at = (dt, fn) => q.push({ t: S.t + dt, s: seq++, fn });
    S.spawn = (gen, done) => { const step = () => { const r = gen.next(); if (r.done) done(r.value); else S.at(r.value, step); }; step(); };
    S.run = () => { let n = 0; while (q.length && n++ < 50000) { q.sort((a, b) => a.t - b.t || a.s - b.s); const e = q.shift(); S.t = e.t; e.fn(); } };
    S.note = (from, to, label, kind) => S.log.push({ t: S.t, from, to, label, kind });
    return S;
  }
  const newDb = () => ({ listings: {}, orders: [], charges: [], keys: {}, nextOrder: 9001, nextListing: 901, minStock: Infinity });

  function* createListing(S, db, b) {
    yield 6;
    const id = "L" + db.nextListing++;
    db.listings[id] = { id, sellerId: b.sellerId, title: b.title, price: b.price, stock: b.stock };
    db.minStock = Math.min(db.minStock, b.stock);
    S.note("Server", "Server", `save listing ${id}, stock ${b.stock}`, "db");
    return { status: 201, listing: { ...db.listings[id] } };
  }
  function* createOrder(S, db, b, build) {
    const L = db.listings[b.listingId]; if (!L) return { status: 404 };
    const k = b.key ? b.buyerId + "|" + b.key : null;
    const soldOut = () => { S.note("Server", "Server", "no item left", "db"); return { status: 409, error: "sold out" }; };
    if (build.keyMode === "lookup" && k) {
      yield 4;                                                             // SELECT order WHERE key = ?
      const ex = db.orders.find((o) => o.k === k);
      if (ex) { S.note("Server", "Server", `key seen, return order ${ex.id}`, "db"); return { status: 200, order: ex, replay: true }; }
    }
    if (build.keyMode === "unique" && k) {
      if (k in db.keys) {                                                  // insert of the key is refused by the unique constraint
        if (db.keys[k] === "pending") S.note("Server", "Server", "key already held: wait for the first request", "db");
        while (db.keys[k] === "pending") yield 5;
        const ex = db.orders.find((o) => o.k === k);
        if (ex) S.note("Server", "Server", `key seen, return order ${ex.id}`, "db");
        return ex ? { status: 200, order: ex, replay: true } : { status: 409, error: "sold out" };
      }
      db.keys[k] = "pending";
    }
    if (build.stockMode === "check") {
      yield 4;                                                             // read stock
      if (L.stock < 1) return soldOut();
      yield 30;                                                            // charge the card at the payment provider
      db.charges.push({ buyerId: b.buyerId, amount: L.price });
      S.note("Server", "Server", `charge ${b.buyerId} ${inr(L.price)}`, "db");
      yield 6; L.stock -= 1;
    } else {
      if (L.stock < 1) { delete db.keys[k]; return soldOut(); }
      L.stock -= 1;                                                        // UPDATE stock = stock - 1 WHERE stock >= 1
      yield 30;
      db.charges.push({ buyerId: b.buyerId, amount: L.price });
      S.note("Server", "Server", `charge ${b.buyerId} ${inr(L.price)}`, "db");
    }
    db.minStock = Math.min(db.minStock, L.stock);
    yield 6;
    const order = { id: "O-" + db.nextOrder++, listingId: L.id, sellerId: L.sellerId, buyerId: b.buyerId, title: L.title, amount: L.price, k };
    db.orders.push(order); if (k) db.keys[k] = order.id;
    S.note("Server", "Server", `save order ${order.id}, stock now ${L.stock}`, "db");
    return { status: 201, order };
  }
  function* route(S, db, build, path, body) {
    if (path === "POST /listings") return yield* createListing(S, db, body);
    if (path === "POST /orders") return yield* createOrder(S, db, body, build);
    yield 5; const sid = path.split("/")[2];
    return { status: 200, orders: db.orders.filter((o) => o.sellerId === sid) };
  }
  // Network: 25 ms each way. A fault plan can cut the connection after the server has saved, so the reply is lost.
  function Net(S, db, build, faults) {
    const count = {};
    return {
      send(from, path, body, onRes) {
        const kind = path.startsWith("GET") ? "GET" : path; const i = (count[kind] = (count[kind] || 0) + 1) - 1;
        const f = (faults && faults(kind, i)) || {};
        S.note(from, "Server", path.startsWith("GET") ? path : `${path}${body.key ? " · key " + body.key : ""}`, "req");
        S.at(25, () => S.spawn(route(S, db, build, path, body), (res) => {
          const lab = res.order ? `${res.status} ${res.order.id}${res.replay ? " (saved earlier)" : ""}` : res.listing ? `${res.status} ${res.listing.id}` : res.orders ? `${res.status} ${res.orders.length} order${res.orders.length === 1 ? "" : "s"}` : `${res.status} ${res.error || ""}`;
          if (f.dropResponse) { S.note("Server", from, `${lab}: connection cut, reply lost`, "lost"); return; }
          S.note("Server", from, lab, "res");
          S.at(25, () => onRes(res));
        }));
      },
    };
  }
  // The buyer's phone. Times out after 1 s without a reply, reconnects and retries up to twice.
  function Checkout(S, net, build, buyer, listingId, ui, keyNo) {
    const key = build.useKey ? `chk-${buyer.slice(-1)}-${keyNo}` : null;    // made once, when the checkout screen opens
    ui.state = "Ready"; ui.taps = 0;
    return {
      tap() {
        ui.taps++; ui.state = "Placing order…";
        const attempt = (n) => {
          let done = false;
          net.send(buyer, "POST /orders", { listingId, buyerId: buyer, key }, (res) => {
            if (done) return; done = true;
            ui.state = res.status === 201 || res.status === 200 ? "Order placed" : res.status === 409 ? "Sold out" : "Error"; ui.order = res.order;
          });
          S.at(1000, () => {
            if (done) return; done = true;
            if (n < 2) { S.note(buyer, buyer, "no receipt after 1 s: reconnect, retry", "note"); attempt(n + 1); } else ui.state = "Couldn't confirm";
          });
        };
        attempt(0);
      },
    };
  }

  const PRODUCT = { title: "Tinbird stoneware mug, pair", price: 1450 };
  const dropFirst = (n) => (kind, i) => (kind === "POST /orders" && i < n ? { dropResponse: true } : null);
  const TESTS = [
    { id: "T1", name: "List, buy, see the order", stock: 3, buyers: [{ id: "Buyer A", taps: [0] }],
      why: "The path itself: the seller lists, the buyer buys once, the order shows up in the seller's account.",
      expect: { orders: 1, charges: 1, stock: 2, screens: { "Buyer A": "Order placed" } } },
    { id: "T2", name: "Lose the receipt on purpose, reconnect twice", stock: 3, buyers: [{ id: "Buyer A", taps: [0] }], faults: dropFirst(2),
      why: "The server saves the order, then the connection drops before the reply arrives. It happens again on the first retry.",
      expect: { orders: 1, charges: 1, stock: 2, screens: { "Buyer A": "Order placed" } } },
    { id: "T3", name: "Two taps arrive together", stock: 3, buyers: [{ id: "Buyer A", taps: [0, 8] }],
      why: "A double tap sends two requests 8 ms apart. Both reach the server before either one has saved.",
      expect: { orders: 1, charges: 1, stock: 2, screens: { "Buyer A": "Order placed" } } },
    { id: "T4", name: "Last item, two buyers at once", stock: 1, buyers: [{ id: "Buyer A", taps: [0] }, { id: "Buyer B", taps: [5] }],
      why: "Two people buy the last item 5 ms apart. One gets it, the other is told it sold out, and nobody is charged for nothing.",
      expect: { orders: 1, charges: 1, stock: 0, screens: { "Buyer A": "Order placed", "Buyer B": "Sold out" } } },
  ];

  function runTest(T, build) {
    const S = Sim(), db = newDb(), net = Net(S, db, build, T.faults);
    let listing = null, sellerOrders = null; const ui = {};
    net.send("Seller", "POST /listings", { sellerId: SELLER, title: PRODUCT.title, price: PRODUCT.price, stock: T.stock }, (r) => (listing = r.listing));
    S.run();
    T.buyers.forEach((b, i) => { ui[b.id] = {}; const co = Checkout(S, net, build, b.id, listing.id, ui[b.id], "7f3a" + i); b.taps.forEach((t) => S.at(t, () => co.tap())); });
    S.run();
    net.send("Seller", `GET /seller/${SELLER}/orders`, null, (r) => (sellerOrders = r.orders));
    S.run();
    const E = T.expect, L = db.listings[listing.id];
    const perBuyer = {}; db.charges.forEach((c) => (perBuyer[c.buyerId] = (perBuyer[c.buyerId] || 0) + 1));
    const maxPer = Math.max(0, ...Object.values(perBuyer));
    const checks = [
      { what: "Orders in the seller's account", want: E.orders, got: sellerOrders.length, ok: sellerOrders.length === E.orders },
      { what: "Card charges", want: `${E.charges}, at most one per buyer`, got: `${db.charges.length}${maxPer > 1 ? `, up to ${maxPer} for one buyer` : ""}`, ok: db.charges.length === E.charges && maxPer <= 1 },
      { what: "Stock left, never below 0", want: E.stock, got: `${L.stock}${db.minStock < 0 ? ` (went to ${db.minStock})` : ""}`, ok: L.stock === E.stock && db.minStock >= 0 },
    ].concat(Object.entries(E.screens).map(([b, s]) => ({ what: `${b}'s screen`, want: s, got: ui[b].state, ok: ui[b].state === s })));
    return { T, build, checks, pass: checks.every((c) => c.ok), log: S.log, db, ui };
  }

  // Sequence diagram of one run: phones and server as lanes, one row per message.
  function diagram(log) {
    const lanes = []; log.forEach((e) => [e.from, e.to].forEach((x) => { if (!lanes.includes(x)) lanes.push(x); }));
    const rank = (n) => (n === "Seller" ? 0 : n === "Server" ? 1 : 2);
    lanes.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
    const W = 700, left = 84, gap = (W - left - 74) / Math.max(1, lanes.length - 1), RH = 24, top = 34, H = top + log.length * RH + 14;
    const X = (n) => left + lanes.indexOf(n) * gap;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Message sequence for this run" style="font-family:var(--sans)">`;
    lanes.forEach((n) => { s += `<line x1="${X(n)}" y1="24" x2="${X(n)}" y2="${H - 6}" stroke="#d9d6cc" stroke-width="1.5"/><text x="${X(n)}" y="16" text-anchor="middle" font-size="12" font-weight="700" fill="#17181c">${esc(n === "Seller" ? "Seller phone" : n === "Server" ? "Server + database" : n + " phone")}</text>`; });
    log.forEach((e, i) => {
      const y = top + i * RH + 8;
      s += `<text x="4" y="${y + 4}" font-size="10.5" fill="#5d6170" font-family="var(--mono)">${e.t} ms</text>`;
      if (e.kind === "db" || e.kind === "note") {
        const x = X(e.from), right = x > W * 0.6;
        s += `<circle cx="${x}" cy="${y}" r="4" fill="${e.kind === "db" ? "#2f5bea" : "#8a5a00"}"/><text x="${right ? x - 9 : x + 9}" y="${y + 4}" font-size="11" text-anchor="${right ? "end" : "start"}" fill="${e.kind === "db" ? "#2f5bea" : "#8a5a00"}">${esc(e.label)}</text>`;
      } else {
        const x1 = X(e.from), x2 = X(e.to), lost = e.kind === "lost", col = lost ? "#b3261e" : e.kind === "req" ? "#17181c" : "#1f7a4d";
        const xe = lost ? x1 + (x2 - x1) * 0.55 : x2, dir = Math.sign(xe - x1);
        s += `<line x1="${x1}" y1="${y}" x2="${xe - dir * 6}" y2="${y}" stroke="${col}" stroke-width="1.6" ${lost ? 'stroke-dasharray="4 3"' : ""}/>`;
        s += lost ? `<text x="${xe}" y="${y + 4}" text-anchor="middle" font-size="13" font-weight="700" fill="${col}">×</text>` : `<path d="M${xe} ${y} l${-dir * 7} -4 v8 z" fill="${col}"/>`;
        s += `<text x="${(x1 + x2) / 2}" y="${y - 4}" text-anchor="middle" font-size="10.5" fill="${col}">${esc(e.label)}</text>`;
      }
    });
    return s + "</svg>";
  }

  // ---------- Page ----------
  const $ = (id) => document.getElementById(id);
  const RESULTS = BUILDS.map((b) => TESTS.map((t) => runTest(t, b)));
  let pick = [1, 2];                                                       // build 2, test T3: the case code review catches

  function renderMatrix() {
    $("cy-matrix").innerHTML = `<div class="tablewrap"><table><tr><th>Acceptance test</th>${BUILDS.map((b) => `<th>${esc(b.name)}</th>`).join("")}</tr>${TESTS.map((t, ti) => `<tr><td><b>${t.id}</b> ${esc(t.name)}<div class="note small">${esc(t.why)}</div></td>${BUILDS.map((b, bi) => {
      const r = RESULTS[bi][ti], on = pick[0] === bi && pick[1] === ti;
      return `<td><button class="btn small ${on ? "" : "ghost"}" data-cell="${bi},${ti}" style="min-width:76px">${r.pass ? "pass" : "fail"}</button></td>`;
    }).join("")}</tr>`).join("")}<tr><td><b>Ship this build?</b></td>${BUILDS.map((b, bi) => { const n = RESULTS[bi].filter((r) => r.pass).length; return `<td><span class="pill ${n === TESTS.length ? "good" : "bad"}">${n === TESTS.length ? "yes" : "no"}: ${n}/${TESTS.length}</span></td>`; }).join("")}</tr></table></div>`;
    $("cy-matrix").querySelectorAll("[data-cell]").forEach((el) => (el.onclick = () => { pick = el.dataset.cell.split(",").map(Number); renderMatrix(); renderDetail(); }));
  }
  function renderDetail() {
    const r = RESULTS[pick[0]][pick[1]];
    $("cy-detail").innerHTML = `<div class="card"><div class="row" style="justify-content:space-between"><div class="label" style="margin:0">${esc(r.T.id)} on ${esc(r.build.name)}</div><span class="pill ${r.pass ? "good" : "bad"}">${r.pass ? "passes" : "fails"}</span></div>
      <div class="note small" style="margin:6px 0 10px">${esc(r.build.note)}</div>
      <table><tr><th>Check</th><th>Expected</th><th>Got</th><th></th></tr>${r.checks.map((c) => `<tr><td>${esc(c.what)}</td><td class="mono">${esc(c.want)}</td><td class="mono">${esc(c.got)}</td><td><span class="pill ${c.ok ? "good" : "bad"}">${c.ok ? "ok" : "wrong"}</span></td></tr>`).join("")}</table>
      <div class="label" style="margin-top:16px">What happened, message by message</div>${diagram(r.log)}
      <div class="note small">Black: request. Green: reply. Red ×: reply lost after the server saved. Blue: what the server wrote. Amber: the phone's own retry.</div></div>`;
  }

  // Two phones sharing one server, for trying the path by hand.
  let P;
  function resetPhones() {
    const db = newDb();
    P = { db, build: BUILDS[+$("cy-build").value], listing: null, ui: {}, keyNo: 0, sellerOrders: [], log: [] };
    renderPhones();
  }
  function step(fn, faults) {
    const S = Sim(), net = Net(S, P.db, P.build, faults);
    fn(S, net); S.run();
    net.send("Seller", `GET /seller/${SELLER}/orders`, null, (r) => (P.sellerOrders = r.orders)); S.run();
    P.log = S.log; renderPhones();
  }
  function listProduct() {
    const stock = Math.max(1, Math.min(9, Math.round(+$("cy-stock").value || 1)));
    step((S, net) => net.send("Seller", "POST /listings", { sellerId: SELLER, title: PRODUCT.title, price: PRODUCT.price, stock }, (r) => (P.listing = r.listing)));
  }
  function buy(taps) {
    if (!P.listing) return;
    P.keyNo++; P.ui = {};
    step((S, net) => { const co = Checkout(S, net, P.build, "Buyer A", P.listing.id, P.ui, "p" + P.keyNo); taps.forEach((t) => S.at(t, () => co.tap())); }, $("cy-lose").checked ? dropFirst(2) : null);
  }
  function renderPhones() {
    const db = P.db, L = P.listing && db.listings[P.listing.id];
    const charges = db.charges.length, spent = db.charges.reduce((s, c) => s + c.amount, 0);
    $("cy-seller").innerHTML = `<div class="cy-bar">My shop · seller ${SELLER}</div>
      ${L ? `<div class="cy-item"><b>${esc(L.title)}</b><div class="small">${inr(L.price)} · <span class="${L.stock < 0 ? "err" : ""}">${L.stock} in stock</span></div></div>` : `<div class="small" style="margin:8px 0">List a product:</div><div class="cy-item"><b>${esc(PRODUCT.title)}</b><div class="small">${inr(PRODUCT.price)}</div><label class="small">Stock <input id="cy-stock" type="number" min="1" max="9" value="3"></label><button class="btn small" id="cy-list" style="margin-top:8px;width:100%">List product</button></div>`}
      <div class="label" style="margin-top:12px">Orders (${P.sellerOrders.length})</div>
      ${P.sellerOrders.length ? P.sellerOrders.map((o) => `<div class="cy-order"><span class="mono">${o.id}</span> · ${esc(o.buyerId)} · ${inr(o.amount)}</div>`).join("") : `<div class="note small">No orders yet.</div>`}`;
    $("cy-buyer").innerHTML = `<div class="cy-bar">Shop · signed in as Buyer A</div>
      ${L ? `<div class="cy-item"><b>${esc(L.title)}</b><div class="small">${inr(L.price)}</div><button class="btn small" id="cy-buy" style="margin-top:8px;width:100%">Buy now</button><button class="btn small ghost" id="cy-buy2" style="margin-top:6px;width:100%">Double-tap Buy</button></div>` : `<div class="note small" style="margin-top:10px">Nothing listed yet. List the product on the seller's phone first.</div>`}
      ${P.ui.state ? `<div class="cy-toast ${P.ui.state === "Order placed" ? "ok" : "no"}">${esc(P.ui.state)}${P.ui.order ? " · " + esc(P.ui.order.id) : ""}</div>` : ""}
      <div class="note small" style="margin-top:10px">Charged so far: ${charges} time${charges === 1 ? "" : "s"}, ${inr(spent)}</div>`;
    const dup = P.sellerOrders.length > 0 && charges > P.keyNo;
    $("cy-trace").innerHTML = P.log.length ? `<div class="label">Last action, message by message</div>${diagram(P.log)}${dup ? `<div class="small"><span class="pill bad">check</span> ${charges} charges for ${P.keyNo} checkout${P.keyNo === 1 ? "" : "s"}: the buyer paid more than once.</div>` : ""}` : `<div class="note">The messages for each action appear here.</div>`;
    if ($("cy-list")) $("cy-list").onclick = listProduct;
    if ($("cy-buy")) $("cy-buy").onclick = () => buy([0]);
    if ($("cy-buy2")) $("cy-buy2").onclick = () => buy([0, 8]);
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("cy-build").innerHTML = BUILDS.map((b, i) => `<option value="${i}">${esc(b.name)}</option>`).join("");
    $("cy-build").value = "0";
    $("cy-build").onchange = resetPhones; $("cy-reset").onclick = resetPhones;
    renderMatrix(); renderDetail(); resetPhones();
  });
})();
