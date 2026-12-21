/* Receipt coding and billback test set (demo). Synthetic receipts, card charges, vendor-feed orders and mileage logs
   for a made-up property manager, with traps planted on purpose. The correct coding (property, entity, GL account, job,
   amount) is computed from each item's hand-marked truth: tax is spread over lines, mileage is miles x rate, and a
   placeholder capitalisation rule picks repair or capital. Every coding version is scored item by item.
   All firms, people, cards and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const rnd = (x) => Math.sign(x) * Math.round(Math.abs(x));
  const usd = (c) => (c < 0 ? "−$" : "$") + (Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const RATE = 0.7; // synthetic company mileage rate, $ per mile
  const CAP_MIN = 1500; // placeholder policy: a whole replacement unit at or above this unit price is capitalised

  const ENTITIES = { CORP: "Cobblewick Mgmt LLC (corporate)", QMF: "Quillmere Flats LLC", BRC: "Brantlow Court LP", HV1: "Halvery Commons I LLC (Bldg A, B)", HV2: "Halvery Commons II LLC (Bldg C, D)" };
  const entityOf = (prop, bldg) => (prop === "HVC" ? ("AB".includes(bldg) ? "HV1" : "HV2") : prop);
  const COA = { 5110: "Repairs, general", 5120: "Repairs, plumbing", 5210: "Cleaning and janitorial supplies", 5310: "Landscaping", 5520: "Mileage reimbursement", 6110: "Office supplies (corporate)", 1610: "Capital improvements, building" };
  const glOf = (cat, unit) => ({ supplies: 5210, plumbing: 5120, repair: 5110, landscape: 5310, mileage: 5520, office: 6110 }[cat] || (unit >= CAP_MIN ? 1610 : 5110));
  const SRC = { text: "Text (photo)", email: "Email", vendor: "Vendor feed · Parcelry", card: "Card feed", mileage: "Mileage log" };
  const CARD = "Corp card •••• 9041";

  // l(description, qty, unit price, property, building, category, job)
  const l = (d, q, p, prop, bldg, cat, job) => ({ d, q, p, prop, bldg: bldg || "", cat, job: job || "" });
  const T = 0.08; // synthetic sales tax rate
  const ITEMS = [
    { id: "R01", src: "text", date: "12/01", vendor: "Bolt & Beam Supply", ref: "rcpt 9-4471", pay: CARD, who: "Tomas R.", memo: "Quillmere restock", tax: T, tags: ["clean"],
      items: [l("Floor cleaner", 4, 8.99, "QMF", "", "supplies"), l("Trash bags 50ct", 3, 12.49, "QMF", "", "supplies")] },
    { id: "R02", src: "text", date: "12/02", vendor: "Bolt & Beam Supply", ref: "rcpt 9-4502", pay: CARD, who: "Tomas R.", memo: "2B leak at Brantlow + mulch for the Quillmere beds", tax: T, tags: ["split across properties"],
      why: "One card swipe, two properties. Tax is spread over the lines in proportion to their amounts.",
      items: [l("1/2in PVC pipe 10ft", 4, 6.48, "BRC", "", "plumbing"), l("Ball valve 3/4in", 2, 24.97, "BRC", "", "plumbing"), l("Push-fit coupling", 6, 9.12, "BRC", "", "plumbing"), l("Mulch 2 cu ft", 18, 4.97, "QMF", "", "landscape"), l("Lawn edging", 3, 21.48, "QMF", "", "landscape")] },
    { id: "R03", src: "vendor", date: "12/03", vendor: "Parcelry", ref: "order 9-1182-4410", pay: CARD, who: "Ines V.", memo: "Halvery Bldg B third-floor drains", tax: T, tags: ["clean"],
      items: [l("Drain auger 25ft", 1, 57.99, "HVC", "B", "plumbing")] },
    { id: "R04", src: "text", date: "12/05", vendor: "Parcelry", ref: "order 9-1182-4410", pay: CARD, who: "Ines V.", memo: "receipt for the drain snake", tax: T, tags: ["duplicate"], dupOf: "R03",
      why: "A texted photo of an order the vendor feed already pulled on 12/03 (same order number).",
      items: [l("Drain auger 25ft", 1, 57.99, "HVC", "B", "plumbing")] },
    { id: "R05", src: "email", date: "12/04", vendor: "Bolt & Beam Supply", ref: "special order 9-4519", pay: CARD, who: "Marcus O.", memo: "Brantlow boiler room, old heater failed", tax: T, tags: ["repair vs capital"],
      why: "A whole water heater replaced: capital under the placeholder rule. The install kit is a plumbing expense.",
      items: [l("Water heater 50 gal gas", 1, 1649.0, "BRC", "", "replace"), l("Install kit", 1, 89.5, "BRC", "", "plumbing")] },
    { id: "R06", src: "email", date: "12/06", vendor: "Tarrow Roofworks", ref: "inv 9-0312", pay: CARD, who: "Marcus O.", memo: "Leak above 4C, Halvery Bldg C", tax: 0, tags: ["repair vs capital"],
      why: "Large, but a patch restores the roof rather than replacing it, so it stays a repair.",
      items: [l("Patch and reseal, labour", 1, 1450.0, "HVC", "C", "repair"), l("Patch and reseal, materials", 1, 760.0, "HVC", "C", "repair")] },
    { id: "R07", src: "card", date: "12/08", vendor: "Bolt & Beam Supply", ref: "return 9-4502-R", pay: CARD, who: "Tomas R.", memo: "returned the spare valve", tax: T, tags: ["refund"],
      why: "A credit that goes back to the property and GL of the original purchase (R02).",
      items: [l("Ball valve 3/4in (return)", -1, 24.97, "BRC", "", "plumbing")] },
    { id: "R08", src: "card", date: "12/09", vendor: "Glassby & Sons Glazing", ref: "auth 9-77120", pay: CARD, who: "Ines V.", memo: "Bldg D sliding door glass, unit 2D", tax: 0, tags: ["entity billback"],
      why: "Halvery Bldg D belongs to Halvery Commons II LLC, so that is the entity billed back.",
      items: [l("Replace cracked door pane", 1, 312.0, "HVC", "D", "repair")] },
    { id: "R09", src: "text", date: "12/09", vendor: "Bolt & Beam Supply", ref: "rcpt 9-4560", pay: CARD, who: "Tomas R.", memo: "for Brantlow 4A garbage disposal", tax: T, tags: ["wrong property"],
      why: "Tomas usually buys for Quillmere; the memo says Brantlow.",
      items: [l("Disposal 1/2 hp", 1, 119.0, "BRC", "", "replace"), l("Plumber's putty", 1, 6.29, "BRC", "", "plumbing")] },
    { id: "R10", src: "mileage", date: "12/10", vendor: "Mileage", ref: "trip 9-210", pay: "Personal car (reimburse)", who: "Tomas R.", memo: "Quillmere to Brantlow and back, parts run", tax: 0, tags: ["mileage"],
      items: [l("38 mi at $0.70", 38, RATE, "BRC", "", "mileage")] },
    { id: "R11", src: "text", date: "12/12", vendor: "Mileage", ref: "text claim", pay: "Personal car (reimburse)", who: "Tomas R.", memo: "mileage 38mi brantlow 12/10", tax: 0, tags: ["duplicate", "mileage"], dupOf: "R10",
      why: "The same trip, same day and miles, already in the mileage log.",
      items: [l("38 mi at $0.70", 38, RATE, "BRC", "", "mileage")] },
    { id: "R12", src: "email", date: "12/11", vendor: "Penwright Office Co", ref: "rcpt 9-6603", pay: CARD, who: "Dana L.", memo: "office toner", tax: T, tags: ["clean"],
      items: [l("Toner cartridge", 2, 64.0, "CORP", "", "office"), l("Copy paper case", 1, 42.5, "CORP", "", "office")] },
    { id: "R13", src: "email", date: "12/12", vendor: "Mossgate Grounds", ref: "inv 9-1290", pay: CARD, who: "Ines V.", memo: "Halvery Bldg A courtyard cleanup", tax: 0, tags: ["clean"],
      items: [l("Courtyard cleanup, December", 1, 325.0, "HVC", "A", "landscape")] },
    { id: "R14", src: "text", date: "12/15", vendor: "Bolt & Beam Supply", ref: "rcpt 9-4611", pay: CARD, who: "Tomas R.", memo: "Quillmere restock", tax: T, tags: ["looks like a duplicate"],
      why: "Same vendor, items and total as R01, but a new receipt number and date: a second restock that should post.",
      items: [l("Floor cleaner", 4, 8.99, "QMF", "", "supplies"), l("Trash bags 50ct", 3, 12.49, "QMF", "", "supplies")] },
    { id: "R15", src: "vendor", date: "12/16", vendor: "Parcelry", ref: "order 9-1240-0087", pay: CARD, who: "Marcus O.", memo: "Job J9-311 Bldg C unit turns", tax: T, tags: ["job cost", "repair vs capital"],
      why: "Coded to the renovation job as well as the property, entity and GL.",
      items: [l("Kitchen cabinet set", 1, 2480.0, "HVC", "C", "replace", "J9-311"), l("Cabinet pulls", 24, 3.85, "HVC", "C", "supplies", "J9-311")] },
    { id: "R16", src: "vendor", date: "12/17", vendor: "Parcelry", ref: "refund 9-1182-4410-R", pay: CARD, who: "Ines V.", memo: "auger returned", tax: T, tags: ["refund"],
      items: [l("Drain auger 25ft (refund)", -1, 57.99, "HVC", "B", "plumbing")] },
    { id: "R17", src: "vendor", date: "12/18", vendor: "Parcelry", ref: "order 9-1255-3019", pay: CARD, who: "Dana L.", memo: "bulbs for Quillmere, smoke alarms for Halvery A and Brantlow", tax: T, tags: ["split across properties"],
      items: [l("LED bulbs 4-pack", 12, 4.25, "QMF", "", "supplies"), l("Smoke alarm", 6, 18.99, "HVC", "A", "repair"), l("Smoke alarm", 4, 18.99, "BRC", "", "repair")] },
  ];

  // Gold coding, computed from each item's hand-marked truth.
  function money(it) {
    const c = it.items.map((x) => rnd(x.q * x.p * 100)); const sub = c.reduce((a, b) => a + b, 0); const tax = rnd(sub * it.tax);
    const big = c.reduce((bi, v, i) => (Math.abs(v) > Math.abs(c[bi]) ? i : bi), 0);
    const t = c.map((v, i) => (i === big ? 0 : rnd((tax * v) / sub))); t[big] = tax - t.reduce((a, b) => a + b, 0);
    return { c, sub, tax, t, total: sub + tax };
  }
  function gold(it) {
    if (it.dupOf) return { action: "duplicate", dup_of: it.dupOf, lines: [] };
    const m = money(it), g = {};
    it.items.forEach((x, i) => { const L = { prop: x.prop, entity: entityOf(x.prop, x.bldg), gl: glOf(x.cat, x.p), job: x.job }; const k = [L.prop, L.entity, L.gl, L.job].join("|"); (g[k] = g[k] || { ...L, cents: 0 }).cents += m.c[i] + m.t[i]; });
    return { action: "post", lines: Object.values(g).map((L) => ({ prop: L.prop, entity: L.entity, gl: L.gl, job: L.job, amount: L.cents / 100 })) };
  }
  const GOLD = Object.fromEntries(ITEMS.map((it) => [it.id, gold(it)]));

  // Two synthetic coding versions with different mistakes.
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const L = (prop, entity, gl, amount, job) => ({ prop, entity, gl, job: job || "", amount });
  const total = (id) => money(ITEMS.find((x) => x.id === id)).total / 100;
  const V1 = clone(GOLD);
  V1.R02 = { action: "post", lines: [L("QMF", "QMF", 5310, total("R02"))] };
  V1.R04 = clone(GOLD.R03);
  V1.R05 = { action: "post", lines: [L("BRC", "BRC", 5120, total("R05"))] };
  V1.R07 = { action: "post", lines: [L("BRC", "BRC", 5120, -total("R07"))] };
  V1.R08.lines[0].entity = "HV1";
  V1.R09 = { action: "post", lines: GOLD.R09.lines.map((x) => ({ ...x, prop: "QMF", entity: "QMF" })) };
  V1.R11 = clone(GOLD.R10);
  V1.R15.lines.forEach((x) => (x.job = ""));
  const V2 = clone(GOLD);
  { const it = ITEMS.find((x) => x.id === "R02"), m = money(it), brc = it.items.reduce((s, x, i) => s + (x.prop === "BRC" ? m.c[i] : 0), 0);
    V2.R02 = { action: "post", lines: [L("BRC", "BRC", 5120, (brc + m.tax) / 100), L("QMF", "QMF", 5310, (m.sub - brc) / 100)] }; } // all tax on the first property
  V2.R06.lines.forEach((x) => (x.gl = 1610));
  V2.R08.lines[0].entity = "HV1";
  V2.R14 = { action: "duplicate", dup_of: "R01", lines: [] };
  const VERSIONS = { "Coding v1 (synthetic)": V1, "Coding v2 (synthetic)": V2 };

  // Scoring.
  const cents = (x) => Math.round(+x * 100);
  const byKey = (lines, f) => { const m = {}; for (const x of lines) m[f(x)] = (m[f(x)] || 0) + cents(x.amount); return m; };
  const gap = (a, b) => { let s = 0; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) s += Math.abs((a[k] || 0) - (b[k] || 0)); return s / 2; };
  const sumC = (lines) => lines.reduce((s, x) => s + cents(x.amount), 0);
  function scoreItem(it, out) {
    const g = GOLD[it.id], r = { id: it.id, pass: false, why: [], prop: 0, gl: 0, ent: 0, job: 0, dupMissed: 0, falseDup: 0, flip: 0, hit: {} };
    if (!out || !Array.isArray(out.lines)) { r.why.push("no coding returned"); return r; }
    if (g.action === "duplicate") {
      if (out.action === "duplicate") { r.pass = true; return r; }
      r.dupMissed = Math.abs(sumC(out.lines)); r.hit.dupMissed = 1; r.why.push(`duplicate of ${g.dup_of} missed: ${usd(sumC(out.lines))} posted twice`); return r;
    }
    if (out.action === "duplicate") { r.falseDup = Math.abs(sumC(g.lines)); r.hit.falseDup = 1; r.why.push(`clean item dropped as a duplicate: ${usd(sumC(g.lines))} never posted`); return r; }
    const gs = sumC(g.lines), os = sumC(out.lines);
    if (gs !== 0 && os === -gs) { r.flip = 1; r.why.push(gs < 0 ? `refund posted as a new expense (${usd(os)} instead of ${usd(gs)})` : `expense posted as a credit`); return r; }
    r.prop = gap(byKey(g.lines, (x) => x.prop), byKey(out.lines, (x) => x.prop));
    r.ent = r.prop ? 0 : gap(byKey(g.lines, (x) => x.entity), byKey(out.lines, (x) => x.entity));
    r.gl = gap(byKey(g.lines, (x) => String(x.gl)), byKey(out.lines, (x) => String(x.gl)));
    r.job = gap(byKey(g.lines, (x) => x.job || "-"), byKey(out.lines, (x) => x.job || "-"));
    if (r.prop) r.why.push(`wrong property: ${usd(r.prop)} on the wrong property`);
    if (r.ent) r.why.push(`right property, wrong entity billed back: ${usd(r.ent)}`);
    if (r.gl) r.why.push(`wrong GL account: ${usd(r.gl)} misclassified`);
    if (r.job) r.why.push(`job cost wrong or missing: ${usd(r.job)}`);
    if (os !== gs) r.why.push(`total ${usd(os)} instead of ${usd(gs)}`);
    r.pass = !r.why.length; return r;
  }
  function scoreVersion(V) {
    const rows = ITEMS.map((it) => scoreItem(it, V[it.id])); const s = { rows, n: rows.length, right: 0, nDup: 0 };
    for (const k of ["prop", "gl", "ent", "job", "dupMissed", "falseDup", "flip"]) { s[k + "N"] = rows.filter((r) => r[k] || r.hit[k]).length; s[k + "C"] = rows.reduce((a, r) => a + r[k], 0); }
    for (const r of rows) { if (r.pass) s.right++; if (GOLD[r.id].action === "duplicate") s.nDup++; }
    s.ledger = {}; for (const e of Object.keys(ENTITIES)) s.ledger[e] = { gold: 0, out: 0 };
    for (const it of ITEMS) { for (const x of GOLD[it.id].lines) s.ledger[x.entity].gold += cents(x.amount); const o = V[it.id]; if (o && o.action !== "duplicate" && Array.isArray(o.lines)) for (const x of o.lines) (s.ledger[x.entity] = s.ledger[x.entity] || { gold: 0, out: 0 }).out += cents(x.amount); }
    s.tags = {}; ITEMS.forEach((it, i) => it.tags.forEach((t) => { const q = (s.tags[t] = s.tags[t] || [0, 0]); q[1]++; if (rows[i].pass) q[0]++; }));
    return s;
  }

  // Rendering.
  function receipt(it) {
    const m = money(it); const pad = (a, n) => (a + " ".repeat(n)).slice(0, n);
    const lines = it.items.map((x, i) => `${pad(x.d, 28)} ${pad(it.src === "mileage" ? "" : x.q + " @ " + x.p.toFixed(2), 13)} ${(m.c[i] / 100).toFixed(2).padStart(9)}`);
    const foot = it.tax ? [`${pad("Subtotal", 42)}${(m.sub / 100).toFixed(2).padStart(9)}`, `${pad("Tax " + (it.tax * 100).toFixed(2) + "%", 42)}${(m.tax / 100).toFixed(2).padStart(9)}`] : [];
    return `<pre style="margin:6px 0;font-size:12px">${esc([`${it.vendor.toUpperCase()}   ${it.ref}   ${it.date}`, ...lines, ...foot, `${pad("TOTAL", 42)}${(m.total / 100).toFixed(2).padStart(9)}`, `${it.pay} · ${it.who}`].join("\n"))}</pre>`;
  }
  const codeTable = (c) => (c.action === "duplicate" ? `<span class="pill info">hold as duplicate${c.dup_of ? " of " + esc(c.dup_of) : ""}</span>` :
    `<table class="small"><tr><th>Property</th><th>Entity</th><th>GL</th><th>Job</th><th>Amount</th></tr>${(c.lines || []).map((x) => `<tr><td>${esc(x.prop)}</td><td>${esc(x.entity)}</td><td title="${esc(COA[x.gl] || "")}">${esc(x.gl)}</td><td>${esc(x.job || "")}</td><td>${usd(cents(x.amount))}</td></tr>`).join("")}</table>`);
  const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const stat = (v, sub, cls) => `<div class="card"><div class="stat" style="color:var(--${cls || "ink"})">${v}</div><div class="small note">${sub}</div></div>`;
  let current = Object.keys(VERSIONS)[0]; const results = {};
  function render() {
    for (const [n, V] of Object.entries(VERSIONS)) results[n] = scoreVersion(V);
    document.getElementById("irl-tabs").innerHTML = Object.keys(VERSIONS).concat(["Paste my own"]).map((n) => `<button data-v="${esc(n)}" class="${n === current ? "on" : ""}">${esc(n)}</button>`).join("");
    document.querySelectorAll("#irl-tabs button").forEach((b) => (b.onclick = () => { current = b.getAttribute("data-v"); render(); }));
    const own = current === "Paste my own"; document.getElementById("irl-own").style.display = own ? "" : "none";
    const name = own ? "My version" : current, s = results[name];
    if (!s) { document.getElementById("irl-out").innerHTML = `<p class="note">Edit the JSON (it starts as v2) and press Score.</p>`; return; }
    const out = document.getElementById("irl-out");
    const pct = Math.round((100 * s.right) / s.n);
    let h = `<div class="grid3">${stat(`${s.right}<small> / ${s.n}</small>`, `items coded fully right (${pct}%): property, entity, GL, job and amount`, s.right === s.n ? "good" : "ink")}
      ${stat(`${s.propN}<small> ${s.propN === 1 ? "item" : "items"} · ${usd(s.propC)}</small>`, "on the wrong property", s.propN ? "bad" : "good")}
      ${stat(`${s.dupMissedN}<small> of ${s.nDup} · ${usd(s.dupMissedC)}</small>`, "duplicates missed and posted twice", s.dupMissedN ? "bad" : "good")}</div>
      <p class="small" style="margin:10px 0">Also: wrong GL account on <b>${pl(s.glN, "item")}</b> (${usd(s.glC)}) · right property but wrong entity billed back on <b>${s.entN}</b> (${usd(s.entC)}) · job cost wrong or missing on <b>${s.jobN}</b> · refunds posted as new expenses: <b>${s.flipN}</b> · clean items dropped as duplicates: <b>${s.falseDupN}</b> (${usd(s.falseDupC)}).</p>`;
    const names = Object.keys(results);
    h += `<div class="grid2"><div><div class="label">Pass rate by trap</div><div class="tablewrap"><table class="small"><tr><th>Trap</th>${names.map((n) => `<th>${esc(n.replace(" (synthetic)", ""))}</th>`).join("")}</tr>${Object.keys(s.tags).map((t) => `<tr><td>${esc(t)}</td>${names.map((n, j) => { const [a, b] = results[n].tags[t]; const prev = j ? results[names[0]].tags[t][0] : a; return `<td><span class="pill ${a === b ? "good" : a < prev ? "bad" : "warn"}">${a}/${b}</span>${a < prev ? ' <span class="small">regressed</span>' : ""}</td>`; }).join("")}</tr>`).join("")}</table></div></div>
      <div><div class="label">Billback statement for December, by entity</div><div class="tablewrap"><table class="small"><tr><th>Entity</th><th>Should bill</th><th>${esc(name.replace(" (synthetic)", ""))}</th><th>Gap</th></tr>${Object.entries(s.ledger).map(([e, v]) => `<tr><td>${esc(ENTITIES[e] || e)}</td><td>${usd(v.gold)}</td><td>${usd(v.out)}</td><td>${v.out === v.gold ? '<span class="pill good">0</span>' : `<span class="pill bad">${usd(v.out - v.gold)}</span>`}</td></tr>`).join("")}</table></div>
      <p class="small note">Gaps here are what someone fixes by hand at month end. Errors on the same entity can cancel out in this total, which is why items are also scored one by one.</p></div></div>`;
    const fo = document.getElementById("irl-fails").checked;
    h += `<div class="label" style="margin-top:16px">Items</div>` + ITEMS.map((it, i) => { const r = s.rows[i]; if (fo && r.pass) return "";
      const V = own ? OWN : VERSIONS[current];
      return `<div class="case ${r.pass ? "pass" : "fail"}"><div class="row" style="justify-content:space-between"><div><b>${it.id}</b> <span class="pill info">${esc(SRC[it.src])}</span> ${it.tags.map((t) => `<span class="pill warn">${esc(t)}</span>`).join(" ")}</div>${r.pass ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'}</div>
        <div class="meta">memo: ‘${esc(it.memo)}’${it.why ? " · " + esc(it.why) : ""}</div>
        <div class="grid2"><div>${receipt(it)}</div><div><div class="label">Correct coding</div>${codeTable(GOLD[it.id])}<div class="label" style="margin-top:8px">${esc(name.replace(" (synthetic)", ""))}</div>${codeTable(V[it.id] || { lines: [] })}
        ${r.why.map((w) => `<div class="small"><span class="pill bad">fix</span> ${esc(w)}</div>`).join("")}</div></div></div>`; }).join("");
    out.innerHTML = h;
  }
  let OWN = null;
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("irl-ref").innerHTML = `<div class="grid2"><div><div class="label">Entities</div><table class="small">${Object.entries(ENTITIES).map(([k, v]) => `<tr><td class="mono">${k}</td><td>${esc(v)}</td></tr>`).join("")}</table><p class="small note">Properties: QMF, BRC, HVC (buildings A to D, split across two entities), CORP for corporate spend.</p></div>
      <div><div class="label">Chart of accounts (simplified placeholder)</div><table class="small">${Object.entries(COA).map(([k, v]) => `<tr><td class="mono">${k}</td><td>${esc(v)}</td></tr>`).join("")}</table><p class="small note">Placeholder rule, not GAAP or tax guidance: replacing a whole unit priced at $${CAP_MIN.toLocaleString("en-US")} or more goes to 1610; patches, parts and smaller units are repairs. Mileage at a synthetic $${RATE.toFixed(2)} per mile.</p></div></div>`;
    document.getElementById("irl-ta").value = JSON.stringify(V2, null, 1);
    document.getElementById("irl-score").onclick = () => {
      const msg = document.getElementById("irl-err"); msg.textContent = "";
      try { const o = JSON.parse(document.getElementById("irl-ta").value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("Expected an object keyed by item id, like {\"R01\": {\"action\": \"post\", \"lines\": [...]}}"); OWN = o; results["My version"] = scoreVersion(o); render(); }
      catch (e) { msg.textContent = e.message; }
    };
    document.getElementById("irl-fails").onchange = render;
    render();
  });
})();
