/* Shipment document test set (demo). Eight synthetic shipments, each with a commercial invoice, packing list, bill of
   lading and arrival notice generated from a seeded RNG, with planted mismatches between documents. A reader picks
   the correct value of each field from the right document and line, a cross-document checker lists the mismatches a
   broker must see (including the ISO 6346 container check digit), and two synthetic releases are scored with the
   shared scorer. Companies, goods, numbers and dates are invented; container and B/L numbers start with 9.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // ISO 6346 check digit: letters map to 10..38 skipping multiples of 11, weights 2^i, sum mod 11 mod 10.
  const LV = {}; (() => { let v = 10; for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") { if (v % 11 === 0) v++; LV[ch] = v++; } })();
  const checkDigit = (c10) => [...c10].reduce((a, ch, i) => a + (LV[ch] || +ch) * 2 ** i, 0) % 11 % 10;
  const validContainer = (c) => /^[A-Z]{4}\d{7}$/.test(c) && checkDigit(c.slice(0, 10)) === +c[10];
  const GOODS = [["Ceramic mugs, 350 ml", 0.42], ["Steel water bottles", 0.31], ["Cotton tote bags", 0.12], ["LED desk lamps", 1.1], ["Bamboo cutting boards", 0.85], ["Glass storage jars", 0.6], ["Wool throws", 0.9], ["Plastic hangers", 0.05]];
  const PORTS = [["Ningbo", "Rotterdam"], ["Shanghai", "Felixstowe"], ["Ho Chi Minh City", "Los Angeles"], ["Nhava Sheva", "Hamburg"]];
  const day = (s, n) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  // plants: qty (packing list quantity off on one line), freight (invoice has subtotal + freight), swap (arrival notice
  // container digits transposed), grossPct (B/L weight differs from packing list), pkg (B/L package count off),
  // revised (arrival notice carries a revised ETA), lineAmt (one invoice line amount is wrong)
  const SPECS = [
    { id: "S1", title: "Clean shipment, every document agrees", tags: ["clean"], plant: {} },
    { id: "S2", title: "Packing list short on one line", tags: ["quantity mismatch"], plant: { qty: -20 }, why: "A short-shipped line is declared at the invoice quantity unless someone compares the two." },
    { id: "S3", title: "Invoice with subtotal, freight and total", tags: ["wrong line"], plant: { freight: 640 }, why: "The subtotal line sits right above the total and looks like it." },
    { id: "S4", title: "Arrival notice with a mistyped container number and a revised ETA", tags: ["container", "revised ETA"], plant: { swap: true, revised: 3 }, why: "Two transposed digits also break the ISO 6346 check digit." },
    { id: "S5", title: "B/L weight 5% above the packing list", tags: ["weight mismatch"], plant: { grossPct: 5 } },
    { id: "S6", title: "B/L weight rounded, 0.6% off", tags: ["weight within tolerance"], plant: { grossPct: 0.6 }, why: "Within the 2% tolerance: flagging it sends a broker after a non-problem." },
    { id: "S7", title: "B/L counts two more packages, notice has a revised ETA", tags: ["package mismatch", "revised ETA"], plant: { pkg: 2, revised: 2 } },
    { id: "S8", title: "One invoice line amount does not match quantity × price", tags: ["invoice arithmetic"], plant: { lineAmt: 150 } },
  ];
  function build(spec, k) {
    const r = rng(9100 + k * 37), p = spec.plant;
    const n = 2 + Math.floor(r() * 2), pick = [...GOODS].sort(() => r() - 0.5).slice(0, n);
    const inv = pick.map(([desc, kg], i) => { const upc = [12, 24, 36, 48][Math.floor(r() * 4)], cartons = 10 + Math.floor(r() * 30), qty = upc * cartons, price = +(1.5 + r() * 18).toFixed(2);
      return { sku: `SKU-9${k}${i}${Math.floor(r() * 90 + 10)}`, desc, qty, price, amount: +(qty * price).toFixed(2), upc, cartons, kg }; });
    if (p.lineAmt) inv[0].amount = +(inv[0].amount + p.lineAmt).toFixed(2);
    const subtotal = +inv.reduce((a, l) => a + l.amount, 0).toFixed(2), freight = p.freight || 0;
    const pl = inv.map((l, i) => { const qty = i === n - 1 && p.qty ? l.qty + p.qty : l.qty, cartons = Math.ceil(qty / l.upc), net = +(qty * l.kg).toFixed(1);
      return { sku: l.sku, cartons, qty, net, gross: +(net + cartons * 1.2).toFixed(1) }; });
    const plCartons = pl.reduce((a, l) => a + l.cartons, 0), plGross = +pl.reduce((a, l) => a + l.gross, 0).toFixed(1);
    const c10 = `ZZZU9${String(Math.floor(r() * 1e5)).padStart(5, "0")}`, container = c10 + checkDigit(c10);
    const [pol, pod] = PORTS[k % PORTS.length], etd = day("2027-03-01", Math.floor(r() * 20)), eta = day(etd, 24 + Math.floor(r() * 10));
    const bl = `BL-9${String(Math.floor(r() * 1e6)).padStart(6, "0")}`;
    let noticeC = container; if (p.swap) { const a = noticeC.split(""); [a[7], a[8]] = [a[8], a[7]]; if (a[7] === a[8]) [a[6], a[7]] = [a[7], a[6]]; noticeC = a.join(""); }
    return {
      invoice: { no: `INV-9${k}0${Math.floor(r() * 900 + 100)}`, lines: inv.map(({ sku, desc, qty, price, amount }) => ({ sku, desc, qty, price, amount })), subtotal, freight, total: +(subtotal + freight).toFixed(2) },
      packing: { lines: pl, cartons: plCartons, gross: plGross },
      bol: { bl, container, packages: plCartons + (p.pkg || 0), gross: p.grossPct ? Math.round(plGross * (1 + p.grossPct / 100)) : plGross, pol, pod, etd },
      notice: { bl, container: noticeC, eta, revisedEta: p.revised ? day(eta, p.revised) : null, pod },
    };
  }
  // ---- reading and cross-checking; bugs make them stand in for a faulty release ----
  function read(d, bugs) {
    bugs = bugs || {};
    return {
      invoice_total: bugs.subtotal ? d.invoice.subtotal : d.invoice.total,
      total_qty: (bugs.qtyFromPacking ? d.packing.lines : d.invoice.lines).reduce((a, l) => a + l.qty, 0),
      packages: d.bol.packages,
      gross_kg: d.bol.gross,
      container: d.bol.container,
      eta: bugs.firstEta || !d.notice.revisedEta ? d.notice.eta : d.notice.revisedEta,
    };
  }
  const WEIGHT_TOL = 0.02;
  function mismatches(d, bugs) {
    bugs = bugs || {}; const out = [];
    d.invoice.lines.forEach((l) => { const pl = d.packing.lines.find((x) => x.sku === l.sku); if (!pl || pl.qty !== l.qty) out.push(`qty ${l.sku}`); });
    d.invoice.lines.forEach((l) => { if (Math.abs(l.qty * l.price - l.amount) > 0.01) out.push(`line amount ${l.sku}`); });
    if (d.bol.packages !== d.packing.cartons) out.push("package count");
    const diff = Math.abs(d.bol.gross - d.packing.gross);
    if (bugs.exactWeight ? diff > 0.5 : diff > WEIGHT_TOL * d.packing.gross) out.push("gross weight");
    if (!bugs.noContainer) {
      if (d.notice.container !== d.bol.container) out.push("container number");
      if (![d.bol.container, d.notice.container].every(validContainer)) out.push("container check digit");
    }
    if (d.notice.bl !== d.bol.bl) out.push("B/L number");
    return out;
  }
  const DOCS = SPECS.map((s, k) => build(s, k + 1));
  const CASES = SPECS.map((s, k) => ({ ...s, docs: DOCS[k], expected: { ...read(DOCS[k]), mismatches: mismatches(DOCS[k]) } }));
  const FIELDS = [
    { key: "invoice_total", label: "Invoice total (USD)", type: "num", tol: 0.01 },
    { key: "total_qty", label: "Total quantity (invoice)", type: "num" },
    { key: "packages", label: "Packages (B/L)", type: "num" },
    { key: "gross_kg", label: "Gross weight kg (B/L)", type: "num", tol: 0.5 },
    { key: "container", label: "Container number", type: "text" },
    { key: "eta", label: "ETA (latest on the notice)", type: "date" },
    { key: "mismatches", label: "Mismatches flagged", type: "set", critical: true },
  ];
  const rel = (bugs) => Object.fromEntries(SPECS.map((s, k) => [s.id, { ...read(DOCS[k], bugs), mismatches: mismatches(DOCS[k], bugs) }]));
  const RELEASES = {
    "Extractor v1 (synthetic)": rel({ subtotal: true, qtyFromPacking: true, noContainer: true, exactWeight: true }),
    "Extractor v2 (synthetic)": rel({ exactWeight: true, firstEta: true }),
  };
  const money = (x) => x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const tbl = (head, rows) => `<table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`;
  const renderInput = (c) => { const d = c.docs;
    return `<b>${esc(c.title)}</b><div class="am-docs">
      <div class="am-doc"><div class="label">Commercial invoice ${d.invoice.no}</div>${tbl(["SKU", "Goods", "Qty", "Unit USD", "Amount"], d.invoice.lines.map((l) => [l.sku, esc(l.desc), l.qty, l.price.toFixed(2), money(l.amount)]))}<div class="small mono">${d.invoice.freight ? `Subtotal ${money(d.invoice.subtotal)} · Freight ${money(d.invoice.freight)} · ` : ""}Total USD ${money(d.invoice.total)}</div></div>
      <div class="am-doc"><div class="label">Packing list</div>${tbl(["SKU", "Cartons", "Qty", "Net kg", "Gross kg"], d.packing.lines.map((l) => [l.sku, l.cartons, l.qty, l.net, l.gross]))}<div class="small mono">Total ${d.packing.cartons} cartons · ${d.packing.gross} kg gross</div></div>
      <div class="am-doc"><div class="label">Bill of lading</div><div class="small mono">B/L ${d.bol.bl}<br>Container ${d.bol.container}<br>${d.bol.packages} packages · ${d.bol.gross} kg gross<br>${esc(d.bol.pol)} → ${esc(d.bol.pod)} · ETD ${d.bol.etd}</div></div>
      <div class="am-doc"><div class="label">Arrival notice</div><div class="small mono">B/L ${d.notice.bl}<br>Container ${d.notice.container}<br>Port ${esc(d.notice.pod)} · ETA ${d.notice.eta}${d.notice.revisedEta ? `<br>Revised ETA ${d.notice.revisedEta}` : ""}</div></div></div>`; };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("am-rules").innerHTML = `<ul class="small" style="margin:0;padding-left:18px">
      <li>Invoice total is the printed total line, after freight; total quantity comes from the invoice lines.</li>
      <li>Packages, gross weight and container come from the bill of lading; ETA is the latest one on the arrival notice.</li>
      <li>Mismatches: a packing list quantity that differs from the invoice (<span class="mono">qty SKU</span>), an invoice line where quantity × price is not the amount (<span class="mono">line amount SKU</span>), B/L packages that differ from the packing list cartons, B/L gross weight more than ${WEIGHT_TOL * 100}% away from the packing list, a container number that differs between B/L and notice, any container number whose ISO 6346 check digit fails, and a B/L number that differs.</li></ul>`;
    ReleaseScorer.mount({ mount: "am-scorer", slug: "amari-shipment-docs", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Shipments with a wrong mismatch list", criticalNote: "A missed mismatch reaches the entry; a false one costs a broker time." });
  });
})();
