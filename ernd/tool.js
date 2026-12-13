/* AI spend reconciliation tests (demo). Two months of synthetic provider usage exports, card transactions and a partner
   spend report for one invented company, with a promotional credit, a refund, a euro-billed partner, a renamed key and
   charges billed a month after the usage. A reference reconciler computes spend per project (by usage month) and rewards
   (by card posting month) under a sample rule; any statement is recomputed and every difference is flagged with its cause.
   Company, providers, partner, keys, amounts and exchange rates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r2 = (x) => Math.round(x * 100) / 100;
  const usd = (x) => (x < 0 ? "-$" : "$") + Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const REWARD_RATE = 0.015;
  const PROJECTS = ["Search", "Support bot", "Data tools", "Unassigned"];
  // The company's key registry, as written when each key was created.
  const REGISTRY = [
    { provider: "Vortiqa", key_id: "vk_9a01", label: "search-prod", project: "Search" },
    { provider: "Vortiqa", key_id: "vk_9a02", label: "support-bot", project: "Support bot" },
    { provider: "Vortiqa", key_id: "vk_9a03", label: "etl-tools", project: "Data tools" },
    { provider: "Nexumbra", key_id: null, label: "search-rerank", project: "Search" },
    { provider: "Nexumbra", key_id: null, label: "support-embed", project: "Support bot" },
  ];
  // Source 1: Vortiqa usage export, one row per day, key and model (USD). Key vk_9a02 is renamed on 18 Oct.
  const USAGE = (() => {
    const r = rng(2609), rows = [], base = { vk_9a01: 38, vk_9a02: 22, vk_9a03: 9 };
    for (const [m, days] of [["09", 30], ["10", 31]]) for (let d = 1; d <= days; d++) {
      const date = `2026-${m}-${String(d).padStart(2, "0")}`, wd = new Date(date + "T00:00:00Z").getUTCDay(), wk = wd === 0 || wd === 6 ? 0.45 : 1;
      for (const k of Object.keys(base)) {
        const label = k === "vk_9a02" && date >= "2026-10-18" ? "support-bot-v2" : REGISTRY.find((x) => x.key_id === k).label;
        const tot = base[k] * wk * (0.8 + 0.4 * r()) * (m === "10" ? 1.12 : 1), big = 0.55 + 0.25 * r();
        rows.push({ date, key_id: k, key_label: label, model: "vq-large", cost_usd: r2(tot * big) }, { date, key_id: k, key_label: label, model: "vq-mini", cost_usd: r2(tot * (1 - big)) });
      }
    }
    return rows;
  })();
  const vqMonth = (m) => r2(USAGE.filter((u) => u.date.slice(0, 7) === m).reduce((a, u) => a + u.cost_usd, 0));
  const INVOICES = [{ id: "VQ-9-2609", month: "2026-09", credit: 250.0 }, { id: "VQ-9-2610", month: "2026-10", credit: 0 }];
  // Source 2: partner (Qorventa marketplace) report for Nexumbra spend, in EUR. The October report carries a September line.
  const PARTNER = [
    { report: "QV-9-09", report_month: "2026-09", usage_month: "2026-09", key_label: "search-rerank", eur: 410.2 },
    { report: "QV-9-09", report_month: "2026-09", usage_month: "2026-09", key_label: "support-embed", eur: 265.8 },
    { report: "QV-9-10", report_month: "2026-10", usage_month: "2026-10", key_label: "search-rerank", eur: 455.6 },
    { report: "QV-9-10", report_month: "2026-10", usage_month: "2026-10", key_label: "support-embed", eur: 248.1 },
    { report: "QV-9-10", report_month: "2026-10", usage_month: "2026-09", key_label: "support-embed", eur: 52.4 },
  ];
  // Source 3: card transactions as posted. Qorventa bills in EUR; the card converts at its own rate on the posting day.
  const CARD = [
    { posted: "2026-10-02", merchant: "VORTIQA API", ref: "VQ-9-2609", usd: r2(vqMonth("2026-09") - 250) },
    { posted: "2026-10-03", merchant: "QORVENTA MKTPL", ref: "QV-9-09", eur: 711.0, fx: 1.0812 },
    { posted: "2026-10-09", merchant: "VORTIQA API REFUND", ref: "VQ-9-2609", usd: -180.0, note: "outage refund on vk_9a02 (support-bot)" },
    { posted: "2026-11-02", merchant: "VORTIQA API", ref: "VQ-9-2610", usd: r2(vqMonth("2026-10")) },
    { posted: "2026-11-03", merchant: "QORVENTA MKTPL", ref: "QV-9-10", eur: 756.1, fx: 1.0745 },
  ].map((c) => (c.eur ? { ...c, usd: r2(c.eur * c.fx) } : c));
  const MONTH_END_FX = { "2026-09": 1.0644, "2026-10": 1.0581 }; // a month-end reference rate table (no card markup), used only by the faulty option

  // Reference reconciler. Options other than REF reproduce common statement bugs.
  const REF = { join: "id", month: "usage", refunds: true, fx: "card", credits: true };
  function reconcile(o) {
    const spend = {}, rewards = {}, add = (T, m, p, v) => { T[m] = T[m] || {}; T[m][p] = (T[m][p] || 0) + v; };
    const projOf = (u) => { const reg = o.join === "id" ? REGISTRY.find((x) => x.key_id === u.key_id) : REGISTRY.find((x) => x.label === u.key_label); return reg ? reg.project : "Unassigned"; };
    for (const inv of INVOICES) {
      const rows = USAGE.filter((u) => u.date.slice(0, 7) === inv.month), tot = rows.reduce((a, u) => a + u.cost_usd, 0);
      const pay = CARD.find((c) => c.ref === inv.id && c.usd > 0), keep = o.credits ? (tot - inv.credit) / tot : 1, m = o.month === "usage" ? inv.month : pay.posted.slice(0, 7);
      const share = {}; rows.forEach((u) => (share[projOf(u)] = (share[projOf(u)] || 0) + u.cost_usd));
      for (const [p, v] of Object.entries(share)) { add(spend, m, p, v * keep); add(rewards, pay.posted.slice(0, 7), p, REWARD_RATE * pay.usd * (v / tot)); }
      if (o.refunds) for (const rf of CARD.filter((c) => c.ref === inv.id && c.usd < 0)) { add(spend, o.month === "usage" ? inv.month : rf.posted.slice(0, 7), "Support bot", rf.usd); add(rewards, rf.posted.slice(0, 7), "Support bot", REWARD_RATE * rf.usd); }
    }
    for (const pay of CARD.filter((c) => c.eur)) {
      const lines = PARTNER.filter((l) => l.report === pay.ref), rate = o.fx === "card" ? pay.fx : MONTH_END_FX[lines[0].report_month];
      const rep = lines.reduce((a, l) => a + l.eur, 0), base = o.fx === "card" ? pay.usd : pay.eur * rate;
      for (const l of lines) { const p = (REGISTRY.find((x) => x.label === l.key_label) || { project: "Unassigned" }).project;
        add(spend, o.month === "usage" ? l.usage_month : pay.posted.slice(0, 7), p, l.eur * rate); add(rewards, pay.posted.slice(0, 7), p, REWARD_RATE * base * (l.eur / pay.eur)); }
      if (Math.abs(pay.eur - rep) > 0.005) add(rewards, pay.posted.slice(0, 7), "Unassigned", REWARD_RATE * base * ((pay.eur - rep) / pay.eur));
    }
    const fin = (T) => Object.fromEntries(Object.keys(T).sort().map((m) => [m, Object.fromEntries(PROJECTS.filter((p) => T[m][p] !== undefined).map((p) => [p, r2(T[m][p])]))]));
    return { spend: fin(spend), rewards: fin(rewards) };
  }
  // Checks across the three sources, independent of any statement.
  function sourceChecks() {
    const out = [];
    for (const inv of INVOICES) { const u = vqMonth(inv.month), pay = CARD.find((c) => c.ref === inv.id && c.usd > 0), d = r2(u - inv.credit - pay.usd);
      out.push({ ok: Math.abs(d) < 0.01, text: `Vortiqa ${inv.month}: usage ${usd(u)}${inv.credit ? ` less credit ${usd(inv.credit)}` : ""} = card ${usd(pay.usd)} posted ${pay.posted}${Math.abs(d) < 0.01 ? "" : ` (off by ${usd(d)})`}. Billed in the month after the usage.` }); }
    for (const rf of CARD.filter((c) => c.usd < 0)) out.push({ ok: true, info: true, text: `Refund ${usd(rf.usd)} posted ${rf.posted} against ${rf.ref} (${rf.note}): reduces Support bot spend for ${INVOICES.find((i) => i.id === rf.ref).month} and rewards for ${rf.posted.slice(0, 7)}.` });
    for (const pay of CARD.filter((c) => c.eur)) { const rep = r2(PARTNER.filter((l) => l.report === pay.ref).reduce((a, l) => a + l.eur, 0)), d = r2(pay.eur - rep);
      out.push({ ok: Math.abs(d) < 0.01, text: `Qorventa report ${pay.ref}: lines total €${rep.toFixed(2)}, card charged €${pay.eur.toFixed(2)} at ${pay.fx} = ${usd(pay.usd)}${Math.abs(d) < 0.01 ? "" : `. €${d.toFixed(2)} has no report line: held as Unassigned and sent to a person`}.` }); }
    for (const l of PARTNER.filter((x) => x.usage_month !== x.report_month)) out.push({ ok: true, info: true, text: `${l.report} carries €${l.eur.toFixed(2)} of ${l.usage_month} usage on ${l.key_label}: counted in ${l.usage_month} spend, ${l.report_month.slice(0, 4)}-${String(+l.report_month.slice(5) + 1).padStart(2, "0")} rewards.` });
    const labels = {}; USAGE.forEach((u) => ((labels[u.key_id] = labels[u.key_id] || new Set()).add(u.key_label)));
    for (const [k, s] of Object.entries(labels)) if (s.size > 1) out.push({ ok: true, info: true, text: `Key ${k} appears under ${[...s].join(" and ")} (renamed on ${USAGE.find((u) => u.key_id === k && u.key_label !== REGISTRY.find((x) => x.key_id === k).label).date}): join on the key id, not the label.` });
    return out;
  }
  const OPT_REASON = { join: "renamed key matched by label", month: "counted in billing month, not usage month", refunds: "refund left out", fx: "month-end FX rate, not the card's rate", credits: "credit not applied" };
  const RELEASES = {
    "Statement v1 (synthetic)": { join: "label", month: "billing", refunds: false, fx: "card", credits: true },
    "Statement v2 (synthetic)": { join: "id", month: "usage", refunds: true, fx: "monthEnd", credits: true },
  };
  const EXPECTED = reconcile(REF);
  function compare(stmt, opts) {
    const cells = [], months = [...new Set([...Object.keys(EXPECTED.spend), ...Object.keys(EXPECTED.rewards), ...Object.keys(stmt.spend || {}), ...Object.keys(stmt.rewards || {})])].sort();
    // A cause is tagged when undoing that one setting in the release changes this line.
    const variants = opts ? Object.keys(REF).filter((k) => opts[k] !== REF[k]).map((k) => [k, reconcile({ ...opts, [k]: REF[k] })]) : [];
    for (const kind of ["spend", "rewards"]) for (const m of months) for (const p of PROJECTS) {
      const e = ((EXPECTED[kind] || {})[m] || {})[p] || 0, g = +(((stmt[kind] || {})[m] || {})[p] || 0);
      if (!e && !g) continue; const d = r2(g - e);
      const why = Math.abs(d) >= 0.005 ? variants.filter(([, V]) => Math.abs((((V[kind] || {})[m] || {})[p] || 0) - g) >= 0.005).map(([k]) => OPT_REASON[k]) : [];
      cells.push({ kind, m, p, e: r2(e), g: r2(g), d, why });
    }
    return cells;
  }
  let cur = Object.keys(RELEASES)[0], own = null;
  function render() {
    const stmt = cur === "__own" ? own : reconcile(RELEASES[cur]), cells = compare(stmt, cur === "__own" ? null : RELEASES[cur]);
    document.getElementById("en-tabs").innerHTML = Object.keys(RELEASES).concat(["__own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    document.querySelectorAll("#en-tabs button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur === "__own" && !own) own = reconcile(RELEASES[Object.keys(RELEASES)[0]]); document.getElementById("en-ta").value = JSON.stringify(cur === "__own" ? own : reconcile(RELEASES[cur]), null, 1); render(); }));
    const bad = cells.filter((c) => Math.abs(c.d) >= 0.005), sum = (k, f) => r2(cells.filter((c) => c.kind === k).reduce((a, c) => a + f(c), 0));
    const off = (k) => r2(bad.filter((c) => c.kind === k).reduce((a, c) => a + Math.abs(c.d), 0));
    document.getElementById("en-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Lines that differ</div><div class="stat" style="color:${bad.length ? "var(--bad)" : "var(--good)"}">${bad.length}<small> of ${cells.length}</small></div><div class="note">Project-month lines for spend and rewards, $0.01 tolerance.</div></div>
      <div class="card"><div class="label">Spend on wrong lines</div><div class="stat">${usd(off("spend"))}</div><div class="note">Sum of absolute differences, so money moved between months counts twice. Total ${usd(sum("spend", (c) => c.g))} vs expected ${usd(sum("spend", (c) => c.e))}.</div></div>
      <div class="card"><div class="label">Rewards on wrong lines</div><div class="stat">${usd(off("rewards"))}</div><div class="note">Total ${usd(sum("rewards", (c) => c.g))} vs expected ${usd(sum("rewards", (c) => c.e))}.</div></div></div>`;
    const row = (c) => `<tr${Math.abs(c.d) >= 0.005 ? ' style="background:var(--bad-soft)"' : ""}><td>${c.kind}</td><td class="mono">${c.m}</td><td>${esc(c.p)}</td><td class="mono">${usd(c.e)}</td><td class="mono">${usd(c.g)}</td><td class="mono">${Math.abs(c.d) >= 0.005 ? usd(c.d) : '<span class="pill good">matches</span>'}</td><td class="small">${c.why.map((w) => `<span class="pill bad">${esc(w)}</span>`).join(" ")}${Math.abs(c.d) >= 0.005 && !c.why.length ? '<span class="pill warn">unexplained</span>' : ""}</td></tr>`;
    document.getElementById("en-table").innerHTML = `<div class="tablewrap" style="margin-top:14px"><table><tr><th>Line</th><th>Month</th><th>Project</th><th>Expected</th><th>Statement</th><th>Difference</th><th>Cause found by recomputing</th></tr>${cells.map(row).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("en-checks").innerHTML = sourceChecks().map((c) => `<div class="small" style="margin:6px 0"><span class="pill ${c.info ? "info" : c.ok ? "good" : "bad"}">${c.info ? "handled" : c.ok ? "agrees" : "flag"}</span> ${esc(c.text)}</div>`).join("");
    document.getElementById("en-rule").innerHTML = `Sample rule used here: spend is usage cost less credits and refunds, in USD, in the month the usage happened; euro lines use the rate the card charged. Rewards are ${REWARD_RATE * 100}% of what the card paid, in the month it posted, split by each charge's project shares; refunds take rewards back.`;
    document.getElementById("en-data").innerHTML = `<div class="label" style="margin-top:6px">Card transactions</div><div class="tablewrap"><table><tr><th>Posted</th><th>Merchant</th><th>Ref</th><th>Amount</th></tr>${CARD.map((c) => `<tr><td class="mono">${c.posted}</td><td>${c.merchant}</td><td class="mono">${c.ref}</td><td class="mono">${c.eur ? `€${c.eur.toFixed(2)} × ${c.fx} = ` : ""}${usd(c.usd)}</td></tr>`).join("")}</table></div>
      <div class="label" style="margin-top:12px">Partner report lines (EUR)</div><div class="tablewrap"><table><tr><th>Report</th><th>Usage month</th><th>Key label</th><th>EUR</th></tr>${PARTNER.map((l) => `<tr><td class="mono">${l.report}</td><td class="mono">${l.usage_month}</td><td>${l.key_label}</td><td class="mono">€${l.eur.toFixed(2)}</td></tr>`).join("")}</table></div>
      <div class="label" style="margin-top:12px">Vortiqa usage export (${USAGE.length} rows, totals by key and month)</div><div class="tablewrap"><table><tr><th>Key id</th><th>Labels seen</th><th>Sep</th><th>Oct</th></tr>${["vk_9a01", "vk_9a02", "vk_9a03"].map((k) => `<tr><td class="mono">${k}</td><td>${[...new Set(USAGE.filter((u) => u.key_id === k).map((u) => u.key_label))].join(", ")}</td>${["2026-09", "2026-10"].map((m) => `<td class="mono">${usd(USAGE.filter((u) => u.key_id === k && u.date.startsWith(m)).reduce((a, u) => a + u.cost_usd, 0))}</td>`).join("")}</tr>`).join("")}</table></div>`;
    document.getElementById("en-ta").value = JSON.stringify(reconcile(RELEASES[cur]), null, 1);
    document.getElementById("en-go").onclick = () => { try { own = JSON.parse(document.getElementById("en-ta").value); cur = "__own"; document.getElementById("en-msg").textContent = ""; render(); } catch (e) { document.getElementById("en-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    document.getElementById("en-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ registry: REGISTRY, usage_export: USAGE, partner_report: PARTNER, card: CARD, expected: EXPECTED }, null, 1)], { type: "application/json" })); a.download = "ernd-reconciliation-test.json"; a.click(); };
    render();
  });
})();
