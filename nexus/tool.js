/* Creator attribution checks (demo). For one payout cycle of two synthetic creator programs, the page generates
   purchase, refund and creator code records, a publisher payout report made by a pipeline with realistic bugs, and the
   earnings each creator sees. The checks read only those records: purchases credited to inactive or shared codes or to
   the wrong creator, refunds still counted, purchases never credited, and per-creator totals that differ between the
   publisher report and creator earnings, next to a recomputed payout. Games, creators, codes and orders are invented;
   the 10% rate is a sample term. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const RATE = 0.1, CYCLE = { from: "2026-11-01T00:00", to: "2026-11-30T23:59", label: "November 2026" };
  const money = (x) => "$" + x.toFixed(2);
  const norm = (code) => String(code || "").trim().toUpperCase();
  const PROGRAMS = {
    sb: { name: "Starbarrow Tactics", seed: 11, n: 150,
      creators: { c01: "glimmerhawk", c02: "toadvolt", c03: "brinemoss", c04: "quillfox", c05: "pebblegrim", c06: "starkwyn", c07: "dunemutt" },
      codes: [["GLIMMER", "c01"], ["VOLT5", "c02", "2026-11-12T00:00"], ["BRINE", "c03"], ["QUILL", "c04"], ["PEBBLE", "c05"], ["STARK", "c06"], ["DUNE", "c07"], ["HAWK", "c01"], ["HAWK", "c06"]],
      use: { GLIMMER: 5, VOLT5: 4, BRINE: 4, QUILL: 3, PEBBLE: 3, stark: 3, DUNE: 2, hawk: 2 },
      refundCutoff: "2026-11-15T00:00", miscredit: 2, dropped: 0 },
    mr: { name: "Mossfang Rally", seed: 23, n: 120,
      creators: { c11: "embertusk", c12: "novashard", c13: "pipwrangler", c14: "lumenkoi", c15: "nova_ten", c16: "gravelbard" },
      codes: [["EMBER", "c11"], ["Nova10", "c12"], ["RALLYPIP", "c13", "2026-11-20T00:00"], ["LUMEN", "c14"], ["NOVA10", "c15"], ["GRAVEL", "c16"]],
      use: { EMBER: 4, nova10: 4, RALLYPIP: 4, LUMEN: 3, GRAVEL: 3 },
      refundCutoff: "2026-11-15T00:00", miscredit: 0, dropped: 1 },
  };
  const PRICES = [4.99, 9.99, 19.99, 49.99];
  const pad = (n) => String(n).padStart(2, "0");

  // ---------- Synthetic records, plus a publisher pipeline with three realistic bugs ----------
  function build(p) {
    const r = rng(p.seed), codes = p.codes.map(([code, creator, until]) => ({ code, creator, from: "2026-01-01T00:00", to: until || null }));
    const bag = Object.entries(p.use).flatMap(([c, w]) => Array(w).fill(c));
    const purchases = [];
    for (let i = 0; i < p.n; i++) {
      const d = 1 + Math.floor(r() * 30), ts = `2026-11-${pad(d)}T${pad(8 + Math.floor(r() * 15))}:${pad(Math.floor(r() * 60))}`;
      purchases.push({ order: "9-" + (40000 + Math.floor(p.seed * 1000 + i * 7 + r() * 5)), ts, amount: PRICES[Math.floor(r() * r() * PRICES.length)], code: bag[Math.floor(r() * bag.length)] });
    }
    purchases.sort((a, b) => a.ts.localeCompare(b.ts));
    const refunds = [];
    purchases.forEach((x) => { if (r() < 0.06) { const d = Math.min(30, +x.ts.slice(8, 10) + 1 + Math.floor(r() * 6)); refunds.push({ order: x.order, ts: `2026-11-${pad(d)}T10:00`, amount: x.amount }); } });
    // Publisher pipeline: matches the code case-insensitively, takes the first owner it finds and ignores end dates (bugs 1 and 2),
    // removes refunds only up to a mid-cycle snapshot (bug 3), and sometimes credits or drops an order by hand.
    const owner1 = (code) => (codes.find((c) => norm(c.code) === norm(code)) || {}).creator;
    const refunded = new Set(refunds.filter((x) => x.ts < p.refundCutoff).map((x) => x.order));
    let lines = purchases.filter((x) => !refunded.has(x.order)).map((x) => ({ order: x.order, creator: owner1(x.code), amount: x.amount }));
    const keys = Object.keys(p.creators);
    for (let k = 0; k < p.miscredit; k++) { const l = lines.filter((x) => x.creator === keys[2])[k * 3 + 1]; l.creator = keys[3]; }
    for (let k = 0; k < p.dropped; k++) { const idx = lines.findIndex((x, i) => i > 40 && x.creator === keys[0]); lines.splice(idx, 1); }
    // What each creator sees: every purchase made with a code they own, minus every refund on those purchases.
    const statements = {};
    for (const id of keys) {
      const mine = new Set(codes.filter((c) => c.creator === id).map((c) => norm(c.code)));
      const ps = purchases.filter((x) => mine.has(norm(x.code))), rs = refunds.filter((x) => ps.some((y) => y.order === x.order));
      const gross = ps.reduce((a, x) => a + x.amount, 0), ref = rs.reduce((a, x) => a + x.amount, 0);
      statements[id] = { gross: +gross.toFixed(2), refunds: +ref.toFixed(2), payout: +(RATE * (gross - ref)).toFixed(2) };
    }
    return { codes, purchases, refunds, lines, statements };
  }

  // ---------- Checks: read the records only ----------
  function check(p, d) {
    const issues = [], byOrder = Object.fromEntries(d.purchases.map((x) => [x.order, x])), refundOf = Object.fromEntries(d.refunds.map((x) => [x.order, x]));
    const groups = {}; d.codes.forEach((c) => (groups[norm(c.code)] = groups[norm(c.code)] || []).push(c));
    const overlap = (a, b) => (a.from <= (b.to || "9999")) && (b.from <= (a.to || "9999"));
    const shared = new Set();
    for (const [k, cs] of Object.entries(groups)) for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) if (cs[i].creator !== cs[j].creator && overlap(cs[i], cs[j])) { shared.add(k); issues.push({ k: "shared code", who: [cs[i].creator, cs[j].creator], txt: `code ${cs[i].code}${cs[i].code !== cs[j].code ? " / " + cs[j].code : ""} is assigned to ${p.creators[cs[i].creator]} and ${p.creators[cs[j].creator]} at the same time${cs[i].code !== cs[j].code ? " (differs only by case)" : ""}` }); }
    const active = (code, ts) => (groups[norm(code)] || []).filter((c) => c.from <= ts && (!c.to || ts < c.to));
    const credited = new Set();
    for (const l of d.lines) {
      const x = byOrder[l.order]; credited.add(l.order);
      if (!x) { issues.push({ k: "unknown order", who: [l.creator], order: l.order, txt: `order ${l.order} is in the payout report but not in the purchase records` }); continue; }
      const act = active(x.code, x.ts), all = groups[norm(x.code)] || [];
      if (refundOf[l.order]) issues.push({ k: "refund still counted", who: [l.creator], order: l.order, amt: l.amount, txt: `order ${l.order} (${money(l.amount)}) was refunded on ${refundOf[l.order].ts.slice(0, 10)} but is still in ${p.creators[l.creator]}'s payout` });
      if (shared.has(norm(x.code)) && act.length > 1) issues.push({ k: "shared code", who: [l.creator], order: l.order, amt: l.amount, txt: `order ${l.order} used shared code ${x.code}; credited to ${p.creators[l.creator]}, owner cannot be decided` });
      else if (!act.length && all.length) issues.push({ k: "inactive code", who: [l.creator], order: l.order, amt: l.amount, txt: `order ${l.order} on ${x.ts.slice(0, 10)} used ${all[0].code}, inactive since ${all.map((c) => c.to).filter(Boolean).sort()[0].slice(0, 10)}; still credited to ${p.creators[l.creator]}` });
      else if (act.length === 1 && act[0].creator !== l.creator) issues.push({ k: "wrong creator", who: [l.creator, act[0].creator], order: l.order, amt: l.amount, txt: `order ${l.order} used ${x.code} (${p.creators[act[0].creator]}) but is credited to ${p.creators[l.creator]}` });
    }
    for (const x of d.purchases) if (!credited.has(x.order) && !refundOf[x.order]) { const act = active(x.code, x.ts); if (act.length === 1) issues.push({ k: "not credited", who: [act[0].creator], order: x.order, amt: x.amount, txt: `order ${x.order} (${money(x.amount)}, code ${x.code}) is missing from the payout report` }); }
    // Recomputed payout: code active at purchase time, owned by one creator, not refunded.
    const recomputed = Object.fromEntries(Object.keys(p.creators).map((id) => [id, 0])), held = { n: 0, amt: 0 };
    for (const x of d.purchases) { if (refundOf[x.order]) continue; const act = active(x.code, x.ts); if (act.length === 1) recomputed[act[0].creator] += x.amount; else if (act.length > 1) { held.n++; held.amt += x.amount; } }
    const publisher = Object.fromEntries(Object.keys(p.creators).map((id) => [id, 0])); d.lines.forEach((l) => (publisher[l.creator] += l.amount));
    const rows = Object.keys(p.creators).map((id) => { const pub = +(RATE * publisher[id]).toFixed(2), cre = d.statements[id].payout, rec = +(RATE * recomputed[id]).toFixed(2); return { id, pub, cre, rec, kinds: [...new Set(issues.filter((i) => i.who.includes(id)).map((i) => i.k))] }; });
    rows.filter((x) => Math.abs(x.pub - x.cre) > 0.005).forEach((x) => issues.push({ k: "totals differ", who: [x.id], txt: `${p.creators[x.id]}: publisher report pays ${money(x.pub)}, creator earnings show ${money(x.cre)}` }));
    return { issues, rows, held };
  }

  // ---------- UI ----------
  const DATA = Object.fromEntries(Object.entries(PROGRAMS).map(([k, p]) => [k, build(p)]));
  const KINDS = ["inactive code", "shared code", "wrong creator", "refund still counted", "not credited", "totals differ", "unknown order"];
  let cur = "sb";
  function render() {
    const p = PROGRAMS[cur], d = DATA[cur], res = check(p, d);
    document.getElementById("nx-tabs").innerHTML = Object.entries(PROGRAMS).map(([k, x]) => `<button class="${k === cur ? "on" : ""}" data-n="${k}">${esc(x.name)}</button>`).join("");
    const n = (k) => res.issues.filter((i) => i.k === k).length, nOrd = (k) => res.issues.filter((i) => i.k === k && i.order).length, amt = (k) => res.issues.filter((i) => i.k === k && i.amt).reduce((a, i) => a + i.amt, 0);
    const T = (f) => res.rows.reduce((a, x) => a + x[f], 0);
    const lineIssues = new Set(res.issues.filter((i) => i.order).map((i) => i.order)).size;
    document.getElementById("nx-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Records in the ${CYCLE.label} cycle</div><div class="stat">${d.purchases.length} <small>purchases</small></div><div class="note">${d.refunds.length} refunds · ${d.codes.length} code assignments · ${d.lines.length} payout lines</div></div>
      <div class="card"><div class="label">Orders with a problem</div><div class="stat" style="color:${lineIssues ? "var(--bad)" : "var(--good)"}">${lineIssues}</div><div class="note">${KINDS.filter((k) => nOrd(k)).map((k) => `${nOrd(k)} ${k}`).join(" · ") || "none"}</div></div>
      <div class="card"><div class="label">Total payout: publisher · creators · recomputed</div><div class="stat" style="font-size:24px">${money(T("pub"))} · ${money(T("cre"))} · ${money(T("rec"))}</div><div class="note">${res.held.n} purchase${res.held.n === 1 ? "" : "s"} (${money(res.held.amt)}) on a shared code held until the owner is decided.</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Creator</th><th>Codes</th><th>Publisher report</th><th>Creator earnings</th><th>Recomputed</th><th>Why they differ</th></tr>${res.rows.map((x) => { const diff = Math.abs(x.pub - x.cre) > 0.005; return `<tr><td><b>${esc(p.creators[x.id])}</b> <span class="mono note">${x.id}</span></td><td class="mono small">${d.codes.filter((c) => c.creator === x.id).map((c) => esc(c.code) + (c.to ? ` <span class="note">(until ${c.to.slice(5, 10)})</span>` : "")).join(", ")}</td><td class="mono"${diff ? ' style="background:var(--bad-soft)"' : ""}>${money(x.pub)}</td><td class="mono"${diff ? ' style="background:var(--bad-soft)"' : ""}>${money(x.cre)}</td><td class="mono"><b>${money(x.rec)}</b></td><td>${x.kinds.filter((k) => k !== "totals differ").map((k) => `<span class="pill ${k === "shared code" || k === "not credited" ? "warn" : "bad"}">${esc(k)}</span>`).join(" ") || '<span class="pill good">clean</span>'}</td></tr>`; }).join("")}
      <tr><td><b>Total</b></td><td></td><td class="mono"><b>${money(T("pub"))}</b></td><td class="mono"><b>${money(T("cre"))}</b></td><td class="mono"><b>${money(T("rec"))}</b></td><td class="note small">Payout is ${RATE * 100}% of net revenue (a sample term).</td></tr></table></div>`;
    document.getElementById("nx-issues").innerHTML = `<div class="label">Report for ${esc(p.name)}, ${CYCLE.label}: ${res.issues.length} findings</div>${KINDS.filter(n).map((k) => `<details${n(k) <= 8 ? " open" : ""} style="margin:8px 0"><summary>${esc(k)} <span class="note">(${n(k)}${amt(k) ? `, ${money(amt(k))} of revenue` : ""})</span></summary>${res.issues.filter((i) => i.k === k).map((i) => `<div class="small" style="margin:3px 0 3px 14px">${esc(i.txt)}</div>`).join("")}</details>`).join("")}`;
    document.getElementById("nx-raw").textContent = JSON.stringify({ codes: d.codes, purchases: d.purchases.slice(0, 5), refunds: d.refunds.slice(0, 3), payout_lines: d.lines.slice(0, 5), creator_earnings: d.statements }, null, 1).replace(/\n\s+(?=[\]}"\d-])/g, " ");
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("nx-tabs").onclick = (e) => { const b = e.target.closest("button[data-n]"); if (!b) return; cur = b.dataset.n; render(); };
    document.getElementById("nx-dl").onclick = () => { const p = PROGRAMS[cur], d = DATA[cur], res = check(p, d); const q = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`; const csv = [["program", "cycle", "finding", "order", "creators", "amount", "detail"].join(",")].concat(res.issues.map((i) => [p.name, CYCLE.label, i.k, i.order || "", i.who.map((w) => p.creators[w]).join(" "), i.amt || "", i.txt].map(q).join(","))).join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `attribution-report-${cur}-2026-11.csv`; a.click(); };
    render();
  });
})();
