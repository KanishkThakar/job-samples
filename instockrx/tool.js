/* Trade record checks (demo). Thirty synthetic pharmacy-to-pharmacy trade records with lot, GTIN, serial and
   expiration. A checker validates GTIN check digits (the GS1 mod-10 rule), lot, serial and expiration formats, flags
   serials seen in more than one trade for the same GTIN, short-dated or expired units and records with a missing
   field, and writes a report for a compliance review. Problems were seeded on purpose, so the checker is scored
   against them. Products, pharmacies and numbers are invented; every GTIN starts with 99 so none is a real product's.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // GS1 check digit: weights 3,1,3,... from the digit next to the check digit, leftwards.
  const gs1Check = (body) => { let s = 0; for (let i = 0; i < body.length; i++) s += +body[body.length - 1 - i] * (i % 2 ? 1 : 3); return (10 - (s % 10)) % 10; };
  const withCheck = (body) => body + gs1Check(body);
  const PRODUCTS = [
    ["Varnexol 20 mg tablets 30 ct", "9912345"], ["Pilotrexin 250 mg capsules 100 ct", "9912346"], ["Dremazine 5 mg/mL oral solution 150 mL", "9912347"],
    ["Quellamide 40 mg tablets 90 ct", "9912348"], ["Ostrovir 10 mg/mL injection 1 vial", "9912349"], ["Tamberol inhaler 200 doses", "9912350"],
  ].map(([name, p], i) => ({ name, gtin: withCheck(p + String(100000 + 37 * i).slice(-6)) }));
  const day = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
  const iso = (d) => new Date(d * 864e5).toISOString().slice(0, 10);
  const yymmdd = (d) => iso(d).slice(2).replace(/-/g, "");
  const COLS = ["trade_id", "trade_date", "seller", "buyer", "product", "gtin", "lot", "serial", "expiry", "qty"];
  const r = rng(4242), RECS = [], SEEDED = {};
  for (let i = 0; i < 30; i++) {
    const p = PRODUCTS[Math.floor(r() * PRODUCTS.length)], td = day("2026-09-01") + Math.floor(r() * 100);
    const exp = td + 200 + Math.floor(r() * 500);
    RECS.push({ trade_id: `T-${9001 + i}`, trade_date: iso(td), seller: `PH-${9101 + Math.floor(r() * 12)}`, buyer: `PH-${9121 + Math.floor(r() * 12)}`, product: p.name, gtin: p.gtin,
      lot: `${"ABCDEFGHJK"[Math.floor(r() * 10)]}${Math.floor(1000 + r() * 9000)}`, serial: String(Math.floor(1e9 + r() * 8e9)) + "SN", expiry: yymmdd(exp), qty: String(1 + Math.floor(r() * 6)) });
  }
  const R = (id) => RECS.find((x) => x.trade_id === id), seed = (id, check, f) => { f(R(id)); (SEEDED[id] = SEEDED[id] || []).push(check); };
  seed("T-9004", "gtin", (x) => (x.gtin = x.gtin.slice(0, 6) + x.gtin[7] + x.gtin[6] + x.gtin.slice(8)));       // two digits swapped
  seed("T-9013", "gtin", (x) => (x.gtin = x.gtin.slice(0, 9) + ((+x.gtin[9] + 3) % 10) + x.gtin.slice(10)));     // one digit mistyped
  seed("T-9009", "format", (x) => (x.lot = x.lot + "-" + x.lot + "-REPACK-2026"));                               // over 20 characters
  seed("T-9018", "format", (x) => (x.expiry = x.expiry.slice(0, 2) + "13" + x.expiry.slice(4)));                // month 13
  seed("T-9026", "format", (x) => (x.expiry = "20" + x.expiry.slice(0, 2) + "-" + x.expiry.slice(2, 4) + "-" + x.expiry.slice(4)));  // ISO date, not YYMMDD
  const dupSrc = R("T-9007"); R("T-9019").gtin = dupSrc.gtin; R("T-9019").product = dupSrc.product; seed("T-9019", "serial", (x) => Object.assign(x, { serial: dupSrc.serial, lot: dupSrc.lot, expiry: dupSrc.expiry })); (SEEDED["T-9007"] = SEEDED["T-9007"] || []).push("serial");  // the same unit in two trades
  R("T-9025").serial = R("T-9022").serial; if (R("T-9025").gtin === R("T-9022").gtin) { R("T-9025").gtin = PRODUCTS[(PRODUCTS.findIndex((p) => p.gtin === R("T-9022").gtin) + 1) % PRODUCTS.length].gtin; R("T-9025").product = PRODUCTS.find((p) => p.gtin === R("T-9025").gtin).name; }  // same serial, different GTIN: allowed
  seed("T-9011", "short", (x) => (x.expiry = yymmdd(day(x.trade_date) + 41)));
  seed("T-9016", "short", (x) => (x.expiry = yymmdd(day(x.trade_date) - 12)));
  R("T-9024").expiry = yymmdd(day(R("T-9024").trade_date) + 120);                                                   // inside 180 days, outside 90
  { const x = R("T-9027"), d = new Date((day(x.trade_date) + 400) * 864e5); x.expiry = String(d.getUTCFullYear()).slice(2) + String(d.getUTCMonth() + 1).padStart(2, "0") + "00"; }  // day 00: end of month, valid
  seed("T-9015", "missing", (x) => (x.lot = ""));
  seed("T-9021", "missing", (x) => (x.serial = ""));
  seed("T-9029", "missing", (x) => (x.qty = ""));
  const ORIGINAL = [COLS.join(",")].concat(RECS.map((x) => COLS.map((c) => x[c]).join(","))).join("\n");

  // ---- Checker ----
  function parseCSV(text) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim()); if (!lines.length) throw new Error("no rows");
    const split = (l) => { const out = []; let cur = "", q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out.map((s) => s.trim()); };
    const head = split(lines[0]); const miss = COLS.filter((c) => !head.includes(c)); if (miss.length) throw new Error("missing column(s): " + miss.join(", "));
    return lines.slice(1).map((l) => { const v = split(l); return Object.fromEntries(head.map((h, i) => [h, v[i] == null ? "" : v[i]])); });
  }
  const FIELD_RE = /^[A-Za-z0-9-]{1,20}$/;   // demo rule for lot and serial: 1 to 20 letters, digits or hyphens
  function parseExpiry(s) {                  // YYMMDD; DD = 00 means the last day of that month
    if (!/^\d{6}$/.test(s)) return null; const y = 2000 + +s.slice(0, 2), m = +s.slice(2, 4), d = +s.slice(4, 6); if (m < 1 || m > 12) return null;
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); if (d > last) return null; return Date.UTC(y, m - 1, d || last) / 864e5;
  }
  function check(recs, th) {
    const out = recs.map(() => ({})), seen = {};
    recs.forEach((x, i) => {
      const o = out[i], blank = ["trade_id", "trade_date", "seller", "buyer", "gtin", "lot", "serial", "expiry", "qty"].filter((c) => !String(x[c] || "").trim());
      if (blank.length) o.missing = "missing " + blank.join(", ");
      if (x.gtin) { if (!/^\d{14}$/.test(x.gtin)) o.gtin = `GTIN ${x.gtin} is not 14 digits`; else { const c = gs1Check(x.gtin.slice(0, 13)); if (c !== +x.gtin[13]) o.gtin = `GTIN ${x.gtin} fails the check digit (expected ${c}, found ${x.gtin[13]})`; } }
      const f = [];
      if (x.lot && !FIELD_RE.test(x.lot)) f.push(`lot "${x.lot}" (${x.lot.length} characters)`);
      if (x.serial && !FIELD_RE.test(x.serial)) f.push(`serial "${x.serial}"`);
      const ex = x.expiry ? parseExpiry(x.expiry) : undefined; if (x.expiry && ex === null) f.push(`expiry "${x.expiry}" is not a valid YYMMDD date`);
      if (x.trade_date && !/^\d{4}-\d{2}-\d{2}$/.test(x.trade_date)) f.push(`trade date "${x.trade_date}"`);
      if (f.length) o.format = f.join("; ");
      if (ex != null && /^\d{4}-\d{2}-\d{2}$/.test(x.trade_date)) { const left = ex - day(x.trade_date); x._left = left; if (left < 0) o.short = `expired ${-left} days before the trade`; else if (left < th.days) o.short = `expires ${iso(ex)}, ${left} days after the trade`; }
      if (x.gtin && x.serial) (seen[x.gtin + "|" + x.serial] = seen[x.gtin + "|" + x.serial] || []).push(i);
    });
    for (const idx of Object.values(seen)) if (new Set(idx.map((i) => recs[i].trade_id)).size > 1) idx.forEach((i) => (out[i].serial = `serial ${recs[i].serial} for this GTIN also in ${idx.filter((j) => j !== i).map((j) => recs[j].trade_id).join(", ")}`));
    return out;
  }
  const CHECKS = { gtin: "GTIN check digit", format: "Lot / serial / expiry format", serial: "Serial in two trades", short: "Short-dated", missing: "Missing field" };
  const $ = (id) => document.getElementById(id);
  let recs = RECS.map((x) => ({ ...x }));
  function hist(rs, th) {
    const W = 640, H = 170, L = 30, Rr = 10, T = 10, B = 28, bins = Array(26).fill(0); let neg = 0;
    rs.forEach((x) => { if (x._left == null) return; if (x._left < 0) neg++; else bins[Math.min(25, Math.floor(x._left / 30))]++; });
    const all = [neg, ...bins], mx = Math.max(...all, 1), bw = (W - L - Rr) / all.length, y = (v) => T + (1 - v / mx) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Days to expiry at the time of trade">`;
    all.forEach((v, i) => { const lo = (i - 1) * 30; s += `<rect x="${L + i * bw + 1}" y="${y(v)}" width="${bw - 2}" height="${H - B - y(v)}" fill="${i === 0 || lo < th.days ? "#e7a29c" : "#c9d6fb"}"/>`; });
    const tx = L + bw + (th.days / 30) * bw; s += `<line x1="${tx}" x2="${tx}" y1="${T}" y2="${H - B}" stroke="#b3261e" stroke-dasharray="4 3"/><text x="${tx + 4}" y="${T + 10}" font-size="10" fill="#b3261e">${th.days} days</text>`;
    s += `<text x="${L + bw / 2}" y="${H - 14}" font-size="10" text-anchor="middle" fill="#5d6170">expired</text>`; for (let i = 1; i < all.length; i += 4) s += `<text x="${L + i * bw}" y="${H - 14}" font-size="10" text-anchor="middle" fill="#5d6170">${(i - 1) * 30}</text>`;
    s += `<text x="${(L + W) / 2}" y="${H - 2}" font-size="10" text-anchor="middle" fill="#5d6170">days from trade to expiry (30-day bins, last bin 750+)</text><text x="${L - 4}" y="${y(mx) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${mx}</text>`;
    return s + "</svg>";
  }
  function render() {
    const th = { days: +$("rx-days").value }; $("rx-days-v").textContent = th.days;
    const res = check(recs, th), builtIn = $("rx-ta").value.trim() === ORIGINAL.trim();
    let agree = 0, total = 0; const per = {};
    if (builtIn) for (const k of Object.keys(CHECKS)) { per[k] = { tp: 0, fp: 0, fn: 0 }; recs.forEach((x, i) => { const f = !!res[i][k], sd = (SEEDED[x.trade_id] || []).includes(k); total++; if (f === sd) agree++; if (f && sd) per[k].tp++; else if (f) per[k].fp++; else if (sd) per[k].fn++; }); }
    const flagged = recs.filter((_, i) => Object.keys(res[i]).length);
    $("rx-score").innerHTML = builtIn ? `<span class="pill ${agree === total ? "good" : "warn"}">${agree} of ${total}</span> record and check results match what was seeded. ` + Object.entries(CHECKS).map(([k, lab]) => `${lab}: ${per[k].tp} caught${per[k].fp ? `, <span class="err">${per[k].fp} false</span>` : ""}${per[k].fn ? `, <span class="err">${per[k].fn} missed</span>` : ""}`).join(" · ") : `<span class="pill info">your records</span> ${recs.length} rows checked; there are no seeded labels to score against.`;
    $("rx-stats").innerHTML = `<div class="grid3"><div class="card"><div class="label">Records for review</div><div class="stat">${flagged.length}<small> of ${recs.length}</small></div></div><div class="card" style="grid-column:span 2"><div class="label">Records flagged by each check</div>${Object.entries(CHECKS).map(([k, lab]) => { const c = res.filter((o) => o[k]).length; return `<div class="row small" style="justify-content:space-between"><span>${lab}</span><span class="pill ${c ? "bad" : "good"}">${c}</span></div>`; }).join("")}</div></div><div class="card" style="margin-top:12px"><div class="label">Days to expiry at the time of trade</div>${hist(recs, th)}</div>`;
    $("rx-table").innerHTML = `<table><tr><th>Trade</th><th>Product</th><th>GTIN · lot · serial · expiry</th>${Object.values(CHECKS).map((h) => `<th style="font-size:11px">${h}</th>`).join("")}</tr>${recs.map((x, i) => { const o = res[i], sd = SEEDED[x.trade_id] || []; return `<tr${Object.keys(o).length ? ' style="background:#fffafa"' : ""}><td><b>${esc(x.trade_id)}</b><div class="small note">${esc(x.trade_date)} · ${esc(x.seller)} to ${esc(x.buyer)} · qty ${esc(x.qty || "?")}</div></td><td class="small">${esc(x.product)}</td><td class="mono" style="font-size:12px">${esc(x.gtin)}<br>${esc(x.lot || "(blank)")} · ${esc(x.serial || "(blank)")} · ${esc(x.expiry || "(blank)")}</td>${Object.keys(CHECKS).map((k) => `<td class="small">${o[k] ? `<span class="pill ${!builtIn || sd.includes(k) ? "bad" : "warn"}">${!builtIn || sd.includes(k) ? "flag" : "false flag"}</span><div class="note" style="font-size:12px">${esc(o[k])}</div>` : builtIn && sd.includes(k) ? '<span class="pill warn">missed</span>' : '<span class="note">ok</span>'}</td>`).join("")}</tr>`; }).join("")}</table>`;
    $("rx-dl").onclick = () => { const q = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`; const rows = [COLS.concat(Object.keys(CHECKS)).join(",")].concat(recs.map((x, i) => COLS.map((c) => x[c]).concat(Object.keys(CHECKS).map((k) => res[i][k] || "")).map(q).join(","))); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" })); a.download = "instockrx-trade-record-report.csv"; a.click(); };
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("rx-ta").value = ORIGINAL;
    $("rx-days").oninput = render;
    $("rx-go").onclick = () => { try { recs = parseCSV($("rx-ta").value); $("rx-msg").textContent = `${recs.length} rows read.`; render(); } catch (e) { $("rx-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    $("rx-reset").onclick = () => { $("rx-ta").value = ORIGINAL; recs = RECS.map((x) => ({ ...x })); $("rx-msg").textContent = ""; render(); };
    render();
  });
})();
