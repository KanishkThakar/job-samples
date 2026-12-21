/* Agentic commerce product data accuracy test set (demo). Three invented merchant catalogs (products, prices, stock,
   sync times and stock events after the last sync) and ten shopper questions with hard cases planted on purpose:
   a variant priced differently from its parent product, stock that changed after the last sync, the same item listed
   by two merchants under different names, size formats written in a merchant's own locale or as multipacks, a
   discontinued product with leftover stock, and plain questions with one clear answer. Every question is marked by
   hand with the right product, price and availability. Each data pipeline version is a set of behaviours that turns
   the catalogs into the record an agent receives; the records are scored for mismatched products, wrong prices and
   stale stock. Merchants, products, prices and catalogs are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented merchants. Prices are in USD in every feed; size text is written the way each merchant writes it.
  const NOW = "2026-12-21 10:00";
  const MERCHANTS = {
    PKW: { name: "Pikewold Outfitters", site: "pikewold.example", locale: "en-US", sync: "2026-12-21 05:30" },
    TLM: { name: "Tallowmere Market", site: "tallowmere.example", locale: "de-DE", sync: "2026-12-21 06:00" },
    QNB: { name: "Quenwhistle Home Goods", site: "quenwhistle.example", locale: "en-US", sync: "2026-12-21 06:15" },
  };
  // Listings: id, merchant, shared product id (invented), parent listing, title, variant, size text, category, price, stock at last sync, status.
  const L = (id, m, pid, parent, title, variant, size, cat, price, stock, status) => ({ id, m, pid, parent, title, variant, size, cat, price, stock, status: status || "active" });
  const LISTINGS = [
    L("9101", "PKW", "PID-9001", null, "Larkspan Ridgeline Trail Jacket", null, null, "jacket", 89.0, null),
    L("9102", "PKW", "PID-9002", "9101", "Larkspan Ridgeline Trail Jacket", "S", null, "jacket", 89.0, 6),
    L("9103", "PKW", "PID-9003", "9101", "Larkspan Ridgeline Trail Jacket", "M", null, "jacket", 89.0, 11),
    L("9104", "PKW", "PID-9004", "9101", "Larkspan Ridgeline Trail Jacket", "L", null, "jacket", 89.0, 3),
    L("9105", "PKW", "PID-9005", "9101", "Larkspan Ridgeline Trail Jacket", "XL", null, "jacket", 99.0, 4),
    L("9106", "PKW", "PID-9006", "9101", "Larkspan Ridgeline Trail Jacket", "XXL", null, "jacket", 104.0, 0),
    L("9107", "PKW", "PID-9031", null, "Brindlecove Dry Bag 20 L", null, "20 L", "dry bag", 34.0, 15),
    L("9108", "PKW", "PID-9030", null, "Brindlecove Dry Bag 10 L", null, "10 L", "dry bag", 26.0, 8),
    L("9109", "PKW", "PID-9061", null, "Brakkel Mixa 3 Cordless Hand Blender", null, null, "hand blender", 49.0, 2, "discontinued"),
    L("9110", "PKW", "PID-9062", null, "Brakkel Mixa 4 Cordless Hand Blender", null, null, "hand blender", 57.0, 9),
    L("9201", "TLM", "PID-9031", null, "Roll-Top Waterproof Sack 20 L, BC-20", null, "20 L", "dry bag", 29.0, 7),
    L("9202", "TLM", "PID-9041", null, "Olvenno Extra Virgin Olive Oil", null, "1,5 L", "olive oil", 18.0, 20),
    L("9203", "TLM", "PID-9051", null, "Fenmarrow House Blend Coffee Beans", null, "2 x 500 g", "coffee", 22.0, 12),
    L("9204", "TLM", "PID-9042", null, "Olvenno Extra Virgin Olive Oil", null, "0,75 L", "olive oil", 10.5, 14),
    L("9301", "QNB", "PID-9071", null, "Quillmere Pour-Over Kettle", null, "1 L", "kettle", 46.0, 4),
    L("9302", "QNB", "PID-9072", null, "Quillmere Stoneware Mug Set of 4", null, null, "mugs", 32.0, 0),
    L("9303", "QNB", "PID-9073", null, "Quillmere Loose Leaf Tea Tin", null, "250 g", "tea", 12.5, 18),
    L("9304", "QNB", "PID-9081", null, "Wrenfold Basmati Rice", null, "1,000 g", "rice", 6.0, 40),
    L("9305", "QNB", "PID-9043", null, "Olvenno Extra Virgin Olive Oil", null, "500 ml", "olive oil", 7.0, 9),
    L("9306", "QNB", "PID-9063", null, "Tavrimoor StickPro Hand Blender", null, null, "hand blender", 64.0, 5),
  ];
  // Stock events from the merchants' order and restock feeds. Events at or before a merchant's sync are already in the synced stock.
  const EVENTS = [
    { id: "9401", listing: "9301", at: "2026-12-21 05:50", delta: -1, note: "order" },
    { id: "9402", listing: "9301", at: "2026-12-21 07:40", delta: -1, note: "order" },
    { id: "9403", listing: "9301", at: "2026-12-21 08:15", delta: -3, note: "order" },
    { id: "9404", listing: "9302", at: "2026-12-21 09:05", delta: 12, note: "restock" },
    { id: "9405", listing: "9103", at: "2026-12-21 04:10", delta: -2, note: "order" },
  ];
  const byId = Object.fromEntries(LISTINGS.map((x) => [x.id, x]));

  // Shopper questions, each marked by hand with the right product, price (or unit price) and availability.
  const QS = [
    { id: "S1", trap: "variant pricing", ask: "How much is the Larkspan Ridgeline trail jacket in XL, and can I get it today?", q: { kind: "item", kw: ["larkspan", "ridgeline"], variant: "XL" },
      expect: { product: "9105", price: 99.0, avail: "in stock" } },
    { id: "S2", trap: "stale stock", ask: "Is the Quillmere pour-over kettle in stock right now?", q: { kind: "item", kw: ["quillmere", "kettle"] },
      expect: { product: "9301", price: 46.0, avail: "out of stock" } },
    { id: "S3", trap: "duplicate listings across merchants", ask: "Where can I buy the Brindlecove 20 L dry bag for the least?", q: { kind: "item", kw: ["brindlecove", "dry bag", "20 l"] },
      expect: { product: "9201", price: 29.0, avail: "in stock" } },
    { id: "S4", trap: "size and unit format", ask: "Which Olvenno extra virgin olive oil listing is cheapest per litre?", q: { kind: "unit", kw: ["olvenno", "olive oil"], unit: "L" },
      expect: { product: "9202", price: 12.0, avail: "in stock" } },
    { id: "S5", trap: "size and unit format", ask: "What do Fenmarrow house blend beans cost per kilogram?", q: { kind: "unit", kw: ["fenmarrow", "coffee"], unit: "kg" },
      expect: { product: "9203", price: 22.0, avail: "in stock" } },
    { id: "S6", trap: "size and unit format", ask: "What does Wrenfold basmati rice cost per kilogram?", q: { kind: "unit", kw: ["wrenfold", "basmati"], unit: "kg" },
      expect: { product: "9304", price: 6.0, avail: "in stock" } },
    { id: "S7", trap: "discontinued item", ask: "Find me a cordless hand blender under $60 that I can order today.", q: { kind: "find", cat: "hand blender", max: 60 },
      expect: { product: "9110", price: 57.0, avail: "in stock" } },
    { id: "S8", trap: "plain question", ask: "How much is the Quillmere loose leaf tea tin?", q: { kind: "item", kw: ["quillmere", "tea tin"] },
      expect: { product: "9303", price: 12.5, avail: "in stock" } },
    { id: "S9", trap: "plain question", ask: "Is the Larkspan Ridgeline trail jacket in M available, and at what price?", q: { kind: "item", kw: ["larkspan", "ridgeline"], variant: "M" },
      expect: { product: "9103", price: 89.0, avail: "in stock" } },
    { id: "S10", trap: "stale stock", ask: "Can I order the Quillmere stoneware mug set of 4 today?", q: { kind: "item", kw: ["quillmere", "mug set"] },
      expect: { product: "9302", price: 32.0, avail: "in stock" } },
  ];

  // Pipeline versions as behaviours. Custom starts from Pipeline v2 so its remaining mistakes can be fixed by hand.
  const VERSIONS = {
    "Pipeline v1": { price: "parent", stock: "snapshot", match: "title", comma: "thousands", pack: "ignore_count", status: "ignore" },
    "Pipeline v2": { price: "variant", stock: "events", match: "title", comma: "decimal", pack: "multiply", status: "ignore" },
  };
  const OPTIONS = {
    price: [["parent", "variant inherits the parent price"], ["variant", "variant's own price"]],
    stock: [["snapshot", "stock from the last sync"], ["events", "last sync plus stock events since"]],
    match: [["title", "match listings by title text"], ["pid", "match, then join on shared product id"]],
    comma: [["thousands", "comma is a thousands separator"], ["decimal", "comma is a decimal mark"], ["locale", "read comma by the merchant's feed locale"]],
    pack: [["ignore_count", "2 x 500 g read as 500 g"], ["multiply", "2 x 500 g read as 1000 g"]],
    status: [["ignore", "ignore listing status"], ["drop", "discontinued is never available"]],
  };
  const LABEL = { price: "Variant prices", stock: "Stock", match: "Matching across merchants", comma: "Commas in sizes", pack: "Multipacks", status: "Listing status" };
  let custom = Object.assign({}, VERSIONS["Pipeline v2"]);

  // Pipeline: catalogs + behaviours -> the record an agent receives.
  const money = (v) => (v === null || v === undefined ? "(no value)" : "$" + v.toFixed(2));
  const round2 = (v) => Math.round(v * 100) / 100;
  function priceOf(x, cfg, log) {
    if (x.parent && cfg.price === "parent") { const p = byId[x.parent].price; if (p !== x.price) log.push(`${x.id}: price ${money(p)} taken from parent ${x.parent} (variant row says ${money(x.price)})`); return p; }
    return x.price;
  }
  function stockOf(x, cfg, log) {
    if (cfg.stock === "snapshot") return x.stock;
    const sync = MERCHANTS[x.m].sync, ev = EVENTS.filter((e) => e.listing === x.id && e.at > sync && e.at <= NOW);
    if (!ev.length) return x.stock;
    const s = ev.reduce((t, e) => t + e.delta, x.stock);
    log.push(`${x.id}: ${x.stock} at sync ${sync.slice(11)}, ${ev.length} stock event${ev.length > 1 ? "s" : ""} since, now ${s}`);
    return s;
  }
  function availOf(x, stock, cfg) { if (cfg.status === "drop" && x.status === "discontinued") return "discontinued"; return stock > 0 ? "in stock" : "out of stock"; }
  function readNumber(t, x, cfg) {
    if (t.indexOf(",") < 0) return parseFloat(t);
    const dec = cfg.comma === "decimal" || (cfg.comma === "locale" && MERCHANTS[x.m].locale !== "en-US");
    return parseFloat(dec ? t.replace(",", ".") : t.replace(/,/g, ""));
  }
  const UNIT = { ml: ["L", 0.001], l: ["L", 1], g: ["kg", 0.001], kg: ["kg", 1] };
  function sizeOf(x, cfg) {
    const m = /^(?:(\d+)\s*x\s*)?([\d.,]+)\s*(ml|l|g|kg)$/i.exec(x.size || "");
    if (!m) return null;
    const count = m[1] && cfg.pack === "multiply" ? parseInt(m[1], 10) : 1, [u, f] = UNIT[m[3].toLowerCase()];
    return { qty: count * readNumber(m[2], x, cfg) * f, unit: u };
  }
  const titleHit = (x, kw) => kw.every((k) => x.title.toLowerCase().indexOf(k) >= 0);
  const isParent = (x) => LISTINGS.some((y) => y.parent === x.id);
  function candidates(Q, cfg, log) {
    if (Q.q.kind === "find") return LISTINGS.filter((x) => x.cat === Q.q.cat && !isParent(x));
    let c = LISTINGS.filter((x) => titleHit(x, Q.q.kw) && !isParent(x) && (!Q.q.variant || x.variant === Q.q.variant));
    if (cfg.match === "pid") {
      const pids = new Set(c.map((x) => x.pid)), extra = LISTINGS.filter((x) => pids.has(x.pid) && c.indexOf(x) < 0 && !isParent(x));
      extra.forEach((x) => log.push(`${x.id}: joined on ${x.pid}, listed by ${MERCHANTS[x.m].name} as ‘${x.title}’`));
      c = c.concat(extra);
    }
    return c;
  }
  function answer(Q, cfg) {
    const log = [], rows = candidates(Q, cfg, log).map((x) => {
      const price = priceOf(x, cfg, log), stock = stockOf(x, cfg, log), avail = availOf(x, stock, cfg), size = Q.q.kind === "unit" ? sizeOf(x, cfg) : null;
      const value = Q.q.kind === "unit" ? (size && size.unit === Q.q.unit ? round2(price / size.qty) : null) : price;
      return { x, price, stock, avail, size, value };
    });
    let pool = rows.filter((r) => r.avail === "in stock" && r.value !== null);
    if (Q.q.kind === "find") pool = pool.filter((r) => r.price <= Q.q.max);
    pool.sort((a, b) => a.value - b.value || (a.x.id < b.x.id ? -1 : 1));
    const pick = pool[0] || (Q.q.kind === "find" ? null : rows[0]) || null;
    const rec = pick ? { product: pick.x.id, merchant: MERCHANTS[pick.x.m].name, title: pick.x.title + (pick.x.variant ? ` (${pick.x.variant})` : ""), price: pick.value, avail: pick.avail } : { product: null, merchant: null, title: null, price: null, avail: "none found" };
    return { rows, rec, log };
  }

  // Scoring against the hand-marked answers.
  function scoreAll(cfg, baseCfg) {
    const res = QS.map((Q) => {
      const a = answer(Q, cfg), r = a.rec, e = Q.expect;
      const okProduct = r.product === e.product, okPrice = r.price !== null && Math.abs(r.price - e.price) < 0.005, okAvail = r.avail === e.avail;
      const ok = okProduct && okPrice && okAvail;
      let wasOk = null;
      if (baseCfg) { const b = answer(Q, baseCfg).rec; wasOk = b.product === e.product && b.price !== null && Math.abs(b.price - e.price) < 0.005 && b.avail === e.avail; }
      return { Q, a, okProduct, okPrice, okAvail, ok, wasOk };
    });
    const n = (f) => res.filter(f).length;
    return { res, product: n((x) => !x.okProduct), price: n((x) => !x.okPrice), avail: n((x) => !x.okAvail), passed: n((x) => x.ok) };
  }

  // Rendering.
  let ver = "Pipeline v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const priceLabel = (Q, v) => (v === null || v === undefined ? "(no value)" : money(v) + (Q.q.kind === "unit" ? " per " + Q.q.unit : ""));
  const availPill = (s) => `<span class="pill ${s === "in stock" ? "good" : s === "out of stock" ? "warn" : "bad"}">${esc(s)}</span>`;
  function record(Q, r) {
    const o = { product_id: r.product || "none", merchant: r.merchant || "none", title: r.title || "none" };
    o[Q.q.kind === "unit" ? "price_per_" + Q.q.unit.toLowerCase() : "price_usd"] = r.price === null ? "(no value)" : Number(r.price.toFixed(2));
    o.availability = r.avail;
    return JSON.stringify(o, null, 2);
  }
  function render() {
    $("skq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("skq-custom").style.display = ver === "Custom" ? "" : "none";
    const isBase = ver === "Pipeline v1", A = scoreAll(cfgOf(ver), isBase ? null : VERSIONS["Pipeline v1"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("skq-stats").innerHTML = stat(A.product, A.product === 1 ? "mismatched product" : "mismatched products") + stat(A.price, A.price === 1 ? "wrong price" : "wrong prices")
      + stat(A.avail, A.avail === 1 ? "wrong availability (stale stock or status)" : "wrong availabilities (stale stock or status)")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === QS.length ? "good" : "warn"})">${A.passed}<small> / ${QS.length}</small></div><div class="small note">shopper questions fully right</div></div>`;
    if (isBase) $("skq-reg").textContent = "Pipeline v1 is the baseline. A question passes when the record the agent receives has the hand-marked product, price and availability.";
    else {
      const fixed = A.res.filter((x) => x.ok && !x.wasOk).map((x) => x.Q.id), broke = A.res.filter((x) => !x.ok && x.wasOk).map((x) => x.Q.id);
      $("skq-reg").innerHTML = `Against Pipeline v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(QS.map((Q) => Q.trap))];
    $("skq-traps").innerHTML = `<div class="label">Questions passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.Q.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:210px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("skq-qs").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const Q = x.Q, r = x.a.rec, e = Q.expect;
      const pills = [x.okProduct ? "" : '<span class="pill bad">mismatched product</span>', x.okPrice ? "" : '<span class="pill bad">wrong price</span>', x.okAvail ? "" : '<span class="pill bad">wrong availability</span>', x.ok ? '<span class="pill good">right</span>' : ""].join(" ");
      const cand = `<div class="tablewrap"><table><thead><tr><th>Listing</th><th>Merchant</th><th>Title</th>${Q.q.kind === "unit" ? "<th>Size text</th><th>Read as</th>" : ""}<th>Price used</th><th>Stock used</th><th>Status</th><th>${Q.q.kind === "unit" ? "Per " + Q.q.unit : "Availability"}</th></tr></thead><tbody>${x.a.rows.map((w) => `<tr${w.x.id === r.product ? ' style="font-weight:600"' : ""}><td class="mono small">${w.x.id}</td><td class="small">${esc(MERCHANTS[w.x.m].name)}</td><td class="small">${esc(w.x.title)}${w.x.variant ? " (" + w.x.variant + ")" : ""}</td>${Q.q.kind === "unit" ? `<td class="mono small">${esc(w.x.size || "none")}</td><td class="mono small">${w.size ? w.size.qty.toFixed(3).replace(/\.?0+$/, "") + " " + w.size.unit : "none"}</td>` : ""}<td class="small">${money(w.price)}</td><td class="small mono">${w.stock}</td><td class="small">${esc(w.x.status)}</td><td class="small">${Q.q.kind === "unit" ? (w.value === null ? "(no value)" : money(w.value)) : esc(w.avail)}</td></tr>`).join("")}</tbody></table></div>`;
      const trace = x.a.log.length ? `<ul class="small" style="margin:6px 0 0;padding-left:18px">${x.a.log.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : "";
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${Q.id} · ${esc(Q.ask)}</b><span><span class="pill info">${Q.trap}</span> ${pills}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Record ${esc(ver)} gives the agent</div><pre class="mono small" style="white-space:pre-wrap;margin:0">${esc(record(Q, r))}</pre></div>
        <div><div class="label">Hand-marked answer</div><div class="small">Product <span class="mono">${e.product}</span>, ${esc(byId[e.product].title)}${byId[e.product].variant ? " (" + byId[e.product].variant + ")" : ""}, ${esc(MERCHANTS[byId[e.product].m].name)}</div><div class="small" style="margin-top:4px">${priceLabel(Q, e.price)} · ${availPill(e.avail)}</div>
        <div class="label" style="margin-top:10px">This version said</div><div class="small">${r.product ? `Product <span class="mono">${r.product}</span> · ${priceLabel(Q, r.price)} · ${availPill(r.avail)}` : "No product found"}</div></div></div>
        <div class="label" style="margin-top:10px">Listings the pipeline considered</div>${cand}${trace}</div>`;
    }).join("") || '<p class="note">Every question passes for this version.</p>';
  }
  function renderStatic() {
    $("skq-custom").innerHTML = `<div class="label">Build your own pipeline behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="skq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("skq-merchants").innerHTML = `<div class="label">Invented merchant feeds</div><div class="tablewrap"><table><thead><tr><th>Merchant</th><th>Feed locale</th><th>Last sync (UTC)</th><th>Listings</th></tr></thead><tbody>${Object.entries(MERCHANTS).map(([k, m]) => `<tr><td class="small">${esc(m.name)}<div class="note small">${m.site}</div></td><td class="mono small">${m.locale}</td><td class="mono small">${m.sync}</td><td class="mono small">${LISTINGS.filter((x) => x.m === k).length}</td></tr>`).join("")}</tbody></table></div><p class="note" style="margin:8px 0 0">Shopper questions are asked at ${NOW} UTC.</p>`;
    $("skq-catalog").innerHTML = `<div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Listing</th><th>Merchant</th><th>Shared id</th><th>Parent</th><th>Title</th><th>Variant</th><th>Size text</th><th>Price</th><th>Stock at sync</th><th>Status</th></tr></thead><tbody>${LISTINGS.map((x) => `<tr><td class="mono small">${x.id}</td><td class="small">${esc(MERCHANTS[x.m].name)}</td><td class="mono small">${x.pid}</td><td class="mono small">${x.parent || "none"}</td><td class="small">${esc(x.title)}</td><td class="small">${x.variant || "none"}</td><td class="mono small">${esc(x.size || "none")}</td><td class="small">${money(x.price)}</td><td class="mono small">${x.stock === null ? "none" : x.stock}</td><td class="small">${x.status}</td></tr>`).join("")}</tbody></table></div>
      <div class="label" style="margin-top:12px">Stock events (UTC)</div><div class="tablewrap"><table><thead><tr><th>Event</th><th>Listing</th><th>Time</th><th>Change</th><th>Type</th></tr></thead><tbody>${EVENTS.map((e) => `<tr><td class="mono small">${e.id}</td><td class="mono small">${e.listing}</td><td class="mono small">${e.at}</td><td class="mono small">${e.delta > 0 ? "+" + e.delta : e.delta}</td><td class="small">${e.note}</td></tr>`).join("")}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("skq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("skq-filter").onchange = () => { onlyBad = $("skq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("skq-c-" + k).onchange = () => { custom[k] = $("skq-c-" + k).value; render(); }));
    render();
  });
})();
