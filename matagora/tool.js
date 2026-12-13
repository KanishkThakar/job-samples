/* Migration reconciliation checks (demo). A synthetic source POS export (products and variants, customers, orders,
   inventory by location) and two synthetic Shopify-side exports from migration runs with known defects. The checker
   joins the two sides with normalised keys and writes a mismatch report by area; the defects written into each run
   check the checker. Store, products, customers and amounts are generated in the browser from a fixed seed.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const cents = (x) => Math.round(x * 100) / 100;
  const LOCS = ["Main Store", "Back Room", "Warehouse"];
  const TAX = 0.08; // synthetic flat sales tax

  // ---- Source POS export. ----
  function makeSource() {
    const r = rng(4417), products = [], customers = [], orders = [], inventory = [];
    const KINDS = ["Tee", "Hoodie", "Cap", "Mug", "Tote", "Sticker pack", "Beanie", "Notebook", "Water bottle", "Socks"];
    const COLORS = ["Black", "Sand", "Olive", "Navy"], SIZES = ["S", "M", "L", "XL"];
    for (let p = 0; p < 30; p++) {
      const kind = KINDS[p % KINDS.length], numeric = p === 7 || p === 19, handle = `${kind.toLowerCase().replace(/ /g, "-")}-${p + 1}`;
      const price = cents([24, 58, 22, 16, 19, 8, 21, 12, 28, 11][p % 10] * (0.9 + 0.3 * r()));
      const sized = ["Tee", "Hoodie", "Socks"].includes(kind), n = sized ? 2 + Math.floor(r() * 3) : 1 + Math.floor(r() * 2);
      for (let v = 0; v < n; v++) {
        const sku = numeric ? String(4500 + p * 10 + v).padStart(6, "0") : `MG-${1000 + p}-${sized ? SIZES[v] : COLORS[v][0]}`;
        products.push({ handle, title: `${COLORS[(p + v) % 4]} ${kind}`, sku, option1: sized ? SIZES[v] : COLORS[v], price: cents(price + (sized && v === 3 ? 2 : 0)) });
      }
    }
    products[12].option1 = ""; // a variant whose option value was left blank in the POS
    for (let c = 0; c < 40; c++) customers.push({ id: `9${String(c + 100).padStart(4, "0")}`, email: `shopper${c + 1}@mail.example`, name: `Customer ${c + 1}` });
    customers[33].email = customers[8].email;         // two people sharing a household email
    customers[21].email = customers[21].email.toUpperCase(); // typed in capitals at the till
    for (let o = 0; o < 120; o++) {
      const cust = customers[Math.floor(r() * customers.length)], lines = [];
      const k = 1 + Math.floor(r() * 3); for (let i = 0; i < k; i++) { const v = products[Math.floor(r() * products.length)]; lines.push({ sku: v.sku, qty: 1 + Math.floor(r() * 2), price: v.price }); }
      if (o === 57) lines[0] = { sku: products[12].sku, qty: 1, price: products[12].price };
      const sub = cents(lines.reduce((s, l) => s + l.qty * l.price, 0)), disc = r() < 0.15 ? cents(sub * 0.1) : 0, ship = sub > 75 ? 0 : 6.5;
      const tax = cents((sub - disc) * TAX); orders.push({ number: `#${1001 + o}`, email: cust.email, lines, subtotal: sub, discount: disc, tax, shipping: ship, total: cents(sub - disc + tax + ship) });
    }
    for (const v of products) for (const loc of LOCS) { const q = loc === "Back Room" ? (r() < 0.25 ? 1 + Math.floor(r() * 6) : 0) : Math.floor(r() * 30); if (q) inventory.push({ sku: v.sku, location: loc, qty: q }); }
    return { products, customers, orders, inventory };
  }
  const SRC = makeSource();

  // ---- Migration runs: build the Shopify-side export and record each defect written in. ----
  const low = (e) => String(e).trim().toLowerCase();
  function migrate(run) {
    const defects = new Set(), skip = new Set();
    const skuOut = (s) => (run === 1 && /^0\d+$/.test(s) ? (defects.add(`product:${s}`), String(+s)) : s);
    const variants = [];
    for (const v of SRC.products) {
      if (run === 1 && v.option1 === "") { defects.add(`product:${v.sku}`); skip.add(v.sku); continue; }
      variants.push({ "Handle": v.handle, "Title": v.title, "Variant SKU": skuOut(v.sku), "Option1 Value": v.option1 || "Default", "Variant Price": v.price.toFixed(2) });
    }
    const byEmail = {}; for (const c of SRC.customers) { const e = low(c.email); if (byEmail[e]) { defects.add(`customer:${e}`); continue; } byEmail[e] = { "Email": e, "First Name": c.name }; }
    const discDrop = new Set(SRC.orders.filter((o) => o.discount > 0).filter((_, i) => i % 3 === 1).slice(0, 3).map((o) => o.number));
    const orders = [];
    for (const o of SRC.orders) {
      if (o.lines.some((l) => skip.has(l.sku))) { defects.add(`order:${o.number}`); continue; } // import fails on an unknown SKU
      let disc = o.discount; if (run === 1 && discDrop.has(o.number)) { disc = 0; defects.add(`order:${o.number}`); }
      const tax = cents((o.subtotal - disc) * TAX);
      orders.push({ "Name": o.number, "Email": low(o.email), "Lineitems": o.lines.map((l) => ({ sku: skuOut(l.sku), quantity: l.qty, price: l.price })), "Subtotal": o.subtotal, "Discount Amount": disc, "Taxes": tax, "Shipping": o.shipping, "Total": cents(o.subtotal - disc + tax + o.shipping) });
    }
    const inv = {};
    const dbl = new Set(SRC.inventory.filter((x) => x.location === "Warehouse").slice(10, 16).map((x) => x.sku));
    for (const x of SRC.inventory) {
      if (skip.has(x.sku)) continue;
      let loc = x.location; if (run === 1 && loc === "Back Room") { loc = "Main Store"; defects.add(`inventory:${x.sku}`); }
      let q = x.qty; if (run === 2 && loc === "Warehouse" && dbl.has(x.sku)) { q *= 2; defects.add(`inventory:${x.sku}`); }
      const k = skuOut(x.sku) + "|" + loc; inv[k] = (inv[k] || 0) + q;
    }
    const inventory = Object.entries(inv).map(([k, q]) => ({ "SKU": k.split("|")[0], "Location": k.split("|")[1], "Available": q }));
    return { variants, customers: Object.values(byEmail), orders, inventory, defects, discDrop };
  }
  const RUNS = { "Migration run 1 (synthetic)": migrate(1), "Migration run 2 (synthetic)": migrate(2) };
  const NOTES = { "Migration run 1 (synthetic)": "Run 1 is a first import straight from the POS export.", "Migration run 2 (synthetic)": "Run 2 re-imports with SKUs kept as text, blank options filled, discounts mapped and a Back Room location created, but one Warehouse inventory batch is imported twice." };

  // ---- The checker: only sees the two exports. ----
  const normSku = (s) => String(s == null ? "" : s).trim().toUpperCase();
  function reconcile(src, dst) {
    const F = []; const add = (area, entity, issue, a, b) => F.push({ area, entity, issue, src: a, dst: b });
    // Products and variants
    const S = new Map(src.products.map((v) => [normSku(v.sku), v])), D = new Map(dst.variants.map((v) => [normSku(v["Variant SKU"]), v]));
    const missing = [...S.keys()].filter((k) => !D.has(k)), extra = [...D.keys()].filter((k) => !S.has(k)), skuMap = new Map([...S.keys()].filter((k) => D.has(k)).map((k) => [k, k]));
    for (const k of missing) {
      const twin = extra.find((x) => x.replace(/^0+/, "") === k.replace(/^0+/, ""));
      if (twin) { add("Products and variants", `product:${S.get(k).sku}`, "SKU changed: leading zeros dropped", k, twin); skuMap.set(k, twin); extra.splice(extra.indexOf(twin), 1); }
      else add("Products and variants", `product:${S.get(k).sku}`, "variant missing in Shopify", `${S.get(k).title} / ${S.get(k).option1 || "(blank option)"}`, "");
    }
    for (const k of extra) add("Products and variants", `product:${k}`, "variant in Shopify but not in the source", "", k);
    for (const [k, d] of skuMap) { const s = S.get(k), t = D.get(d); if (Math.abs(+t["Variant Price"] - s.price) > 0.005) add("Products and variants", `product:${s.sku}`, "price differs", s.price.toFixed(2), t["Variant Price"]); }
    // Customers
    const groups = {}; for (const c of src.customers) (groups[low(c.email)] = groups[low(c.email)] || []).push(c);
    const DC = new Set(dst.customers.map((c) => low(c.Email)));
    for (const [e, cs] of Object.entries(groups)) { if (!DC.has(e)) add("Customers", `customer:${e}`, "customer missing in Shopify", cs.map((c) => c.id).join(", "), ""); else if (cs.length > 1) add("Customers", `customer:${e}`, `${cs.length} source customers merged into one Shopify customer`, cs.map((c) => `${c.id} ${c.name}`).join(" + "), e); }
    // Orders
    const DO = new Map(dst.orders.map((o) => [o.Name, o]));
    for (const o of src.orders) {
      const d = DO.get(o.number); if (!d) { add("Orders", `order:${o.number}`, "order missing in Shopify", o.total.toFixed(2), ""); continue; }
      if (Math.abs(d.Total - o.total) > 0.005) { const why = [["discount", o.discount, d["Discount Amount"]], ["tax", o.tax, d.Taxes], ["shipping", o.shipping, d.Shipping], ["subtotal", o.subtotal, d.Subtotal]].filter((x) => Math.abs(x[1] - x[2]) > 0.005).map((x) => `${x[0]} ${x[1].toFixed(2)} vs ${(+x[2]).toFixed(2)}`); add("Orders", `order:${o.number}`, `total differs (${why.join("; ") || "lines"})`, o.total.toFixed(2), d.Total.toFixed(2)); }
      else if (low(d.Email) !== low(o.email)) add("Orders", `order:${o.number}`, "order attached to a different customer", low(o.email), low(d.Email));
    }
    // Inventory by location
    const si = {}, di = {}; for (const x of src.inventory) { const k = normSku(x.sku); if (!skuMap.has(k)) continue; (si[k] = si[k] || {})[x.location] = x.qty; }
    const back = new Map([...skuMap].map(([a, b]) => [b, a])); for (const x of dst.inventory) { const k = back.get(normSku(x.SKU)); if (!k) continue; (di[k] = di[k] || {})[x.Location] = x.Available; }
    const dstLocs = new Set(dst.inventory.map((x) => x.Location));
    for (const k of Object.keys(si).concat(Object.keys(di).filter((k) => !si[k]))) {
      const a = si[k] || {}, b = di[k] || {}, locs = [...new Set(Object.keys(a).concat(Object.keys(b)))];
      const bad = locs.filter((l) => (a[l] || 0) !== (b[l] || 0)); if (!bad.length) continue;
      const ta = Object.values(a).reduce((x, y) => x + y, 0), tb = Object.values(b).reduce((x, y) => x + y, 0);
      const issue = ta === tb ? `same total, wrong location${bad.some((l) => !dstLocs.has(l)) ? ` (no "${bad.find((l) => !dstLocs.has(l))}" location in Shopify)` : ""}` : `count differs by ${tb - ta > 0 ? "+" : ""}${tb - ta}`;
      add("Inventory by location", `inventory:${S.get(k).sku}`, issue, bad.map((l) => `${l} ${a[l] || 0}`).join(", "), bad.map((l) => `${l} ${b[l] || 0}`).join(", "));
    }
    return F;
  }
  const AREAS = ["Products and variants", "Customers", "Orders", "Inventory by location"];
  const counts = (dst) => ({ "Products and variants": [SRC.products.length, dst.variants.length, "variants"], "Customers": [SRC.customers.length, dst.customers.length, "customers"], "Orders": [SRC.orders.length, dst.orders.length, "orders"], "Inventory by location": [SRC.inventory.reduce((s, x) => s + x.qty, 0), dst.inventory.reduce((s, x) => s + x.Available, 0), "units"] });
  const usd = (v) => (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let current = Object.keys(RUNS)[0], lastF = [];
  function render() {
    const run = RUNS[current], F = reconcile(SRC, run); lastF = F;
    const ents = new Set(F.map((f) => f.entity)), found = [...run.defects].filter((d) => ents.has(d)).length, falseF = [...ents].filter((e) => !run.defects.has(e)).length;
    const C = counts(run), money = (os) => os.reduce((s, o) => s + (o.total !== undefined ? o.total : o.Total), 0);
    document.getElementById("mg-out").innerHTML = `<p class="small">${esc(NOTES[current])}</p>
      <div class="tablewrap"><table><tr><th>Area</th><th>Source POS</th><th>Shopify</th><th>Mismatches</th></tr>${AREAS.map((a) => { const n = F.filter((f) => f.area === a).length; return `<tr><td><b>${a}</b></td><td class="mono">${C[a][0].toLocaleString("en-US")} ${C[a][2]}</td><td class="mono">${C[a][1].toLocaleString("en-US")} ${C[a][2]}</td><td>${n ? `<span class="pill bad">${n}</span>` : '<span class="pill good">0</span>'}</td></tr>`; }).join("")}
        <tr><td><b>Order revenue</b></td><td class="mono">${usd(money(SRC.orders))}</td><td class="mono">${usd(money(run.orders))}</td><td class="mono">${money(run.orders) - money(SRC.orders) >= 0 ? "+" : ""}${usd(money(run.orders) - money(SRC.orders))}</td></tr></table></div>
      <div class="card" style="margin-top:14px"><div class="label">Is the checker itself right?</div><div class="small">Defects written into this run: <b>${run.defects.size}</b>. Records the checker flags: <b>${ents.size}</b>. Defects found: <b>${found} of ${run.defects.size}</b>, false flags: <b>${falseF}</b>. The shared household email and the address typed in capitals are both in the source; only the first is a real problem.</div></div>
      <div class="row" style="justify-content:space-between;margin-top:16px"><div class="label" style="margin:0">Mismatch report (${F.length} rows)</div><button class="btn small ghost" id="mg-dl">Download report (CSV)</button></div>
      <div class="tablewrap" style="margin-top:8px"><table><tr><th>Area</th><th>Record</th><th>Issue</th><th>Source</th><th>Shopify</th></tr>${F.map((f) => `<tr><td class="small">${esc(f.area)}</td><td class="mono small">${esc(f.entity.split(":").slice(1).join(":"))}</td><td class="small">${esc(f.issue)}</td><td class="mono small">${esc(f.src)}</td><td class="mono small">${esc(f.dst)}</td></tr>`).join("")}</table></div>`;
    const dl = document.getElementById("mg-dl"); if (dl) dl.onclick = () => { const q = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`; const csv = [["area", "record", "issue", "source", "shopify"].join(",")].concat(lastF.map((f) => [f.area, f.entity, f.issue, f.src, f.dst].map(q).join(","))).join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `matagora-migration-report-run${current.match(/\d/)[0]}.csv`; a.click(); };
  }
  function tabs() { document.getElementById("mg-tabs").innerHTML = Object.keys(RUNS).map((n) => `<button data-r="${esc(n)}" class="${n === current ? "on" : ""}">${esc(n)}</button>`).join(""); }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("mg-src").innerHTML = `<div class="small">${SRC.products.length} variants of ${new Set(SRC.products.map((p) => p.handle)).size} products, ${SRC.customers.length} customers, ${SRC.orders.length} orders, inventory at ${LOCS.join(", ")}. First rows of each export:</div><pre style="max-height:260px">${esc(JSON.stringify({ source_products: SRC.products.slice(0, 3), source_orders: SRC.orders.slice(0, 1), shopify_variants: RUNS[current].variants.slice(0, 3), shopify_orders: RUNS[current].orders.slice(0, 1) }, null, 1))}</pre>`;
    document.getElementById("mg-tabs").onclick = (e) => { const b = e.target.closest ? e.target.closest("button") : e.target; if (!b || !b.dataset.r) return; current = b.dataset.r; tabs(); render(); };
    tabs(); render();
  });
})();
