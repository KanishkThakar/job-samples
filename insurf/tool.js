/* Health plan cost check set (demo). Four invented plan summaries, four household scenarios, the annual cost of
   every plan for every household computed with one simplified, written-out formula, and a checker that recomputes
   the costs from the fields a release read and lists every field it read wrong and every cheapest-plan flip.
   Plans, prices and households are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const usd = (n) => "$" + Math.round(n).toLocaleString("en-US");

  // The plan documents, as the correct values. Drug tiers are "$N" (copay per fill) or "N%" (coinsurance on the drug's price).
  const PLANS = {
    A: { name: "Plan A · Bronze 7000 (invented)", premium_ind: 312, premium_fam: 905, ded_ind: 7000, ded_fam: 14000, oop_ind: 9200, oop_fam: 18400, coins: "40%", pcp: 50, spec: 100, er: 500, rx1: "$20", rx2: "50%", rx3: "50%" },
    B: { name: "Plan B · Silver 4500 (invented)", premium_ind: 455, premium_fam: 1330, ded_ind: 4500, ded_fam: 9000, oop_ind: 8500, oop_fam: 17000, coins: "30%", pcp: 30, spec: 70, er: 400, rx1: "$10", rx2: "$50", rx3: "40%" },
    C: { name: "Plan C · Gold 1500 (invented)", premium_ind: 585, premium_fam: 1710, ded_ind: 1500, ded_fam: 3000, oop_ind: 6000, oop_fam: 12000, coins: "20%", pcp: 20, spec: 45, er: 300, rx1: "$5", rx2: "$30", rx3: "$90" },
    D: { name: "Plan D · HMO 2500 (invented)", premium_ind: 498, premium_fam: 1455, ded_ind: 2500, ded_fam: 5000, oop_ind: 7000, oop_fam: 14000, coins: "25%", pcp: 25, spec: 60, er: 350, rx1: "$10", rx2: "$40", rx3: "30%" },
  };
  const FIELDS = [["premium_ind", "Monthly premium, individual"], ["premium_fam", "Monthly premium, family"], ["ded_ind", "Deductible, individual"], ["ded_fam", "Deductible, family"], ["oop_ind", "Out-of-pocket max, individual"], ["oop_fam", "Out-of-pocket max, family"], ["coins", "Coinsurance after deductible"], ["pcp", "Primary care copay"], ["spec", "Specialist copay"], ["er", "Emergency room copay"], ["rx1", "Drug tier 1"], ["rx2", "Drug tier 2"], ["rx3", "Drug tier 3"]];
  // A year of use per household. "services" is the allowed amount for care that goes through the deductible.
  const HOUSEHOLDS = [
    { id: "H1", who: "Single adult, healthy", cov: "ind", pcp: 2, spec: 0, er: 0, services: 300, rx: [{ tier: 1, fills: 2, price: 15 }] },
    { id: "H2", who: "Single adult, type 2 diabetes", cov: "ind", pcp: 4, spec: 4, er: 0, services: 1800, rx: [{ tier: 1, fills: 12, price: 15 }, { tier: 2, fills: 12, price: 480 }] },
    { id: "H3", who: "Family of four, a planned birth", cov: "fam", pcp: 8, spec: 3, er: 1, services: 14000, rx: [{ tier: 1, fills: 10, price: 15 }] },
    { id: "H4", who: "Couple, one on a specialty drug", cov: "fam", pcp: 4, spec: 6, er: 0, services: 3500, rx: [{ tier: 3, fills: 12, price: 2400 }] },
  ];

  const tier = (v) => { const s = String(v).trim(); return /%$/.test(s) ? { pct: parseFloat(s) / 100 } : { copay: parseFloat(s.replace(/[$,]/g, "")) }; };
  const num = (v) => (typeof v === "number" ? v : parseFloat(String(v).replace(/[$,%\s]/g, "")));
  const rate = (v) => (/%/.test(String(v)) ? parseFloat(v) / 100 : num(v) > 1 ? num(v) / 100 : num(v));
  // The formula. Simplified on purpose: in-network only, copays never go through the deductible, drug coinsurance
  // is charged from the first fill, one family deductible and one family maximum (no per-person amounts), no HSA or employer money.
  function cost(p, h) {
    const k = h.cov === "fam" ? "_fam" : "_ind";
    const premiums = 12 * num(p["premium" + k]);
    let copays = h.pcp * num(p.pcp) + h.spec * num(p.spec) + h.er * num(p.er), rxCoins = 0;
    for (const d of h.rx) { const t = tier(p["rx" + d.tier]); if (t.pct != null) rxCoins += d.fills * d.price * t.pct; else copays += d.fills * Math.min(t.copay, d.price); }
    const deductible = Math.min(num(p["ded" + k]), h.services), coinsurance = rate(p.coins) * (h.services - deductible);
    const raw = copays + deductible + coinsurance + rxCoins, oop = num(p["oop" + k]), member = Math.min(oop, raw);
    return { premiums, copays, deductible, coinsurance, rxCoins, raw, oop, capped: raw > oop, member, total: premiums + member };
  }
  const matrix = (plans) => HOUSEHOLDS.map((h) => { const row = Object.fromEntries(Object.keys(PLANS).map((id) => [id, plans[id] ? cost(plans[id], h) : null])); const ok = Object.entries(row).filter(([, c]) => c && isFinite(c.total)); const best = ok.sort((a, b) => a[1].total - b[1].total)[0]; return { h, row, best: best ? best[0] : null }; });
  const GOLD = matrix(PLANS);

  // Two synthetic extraction releases: the plan fields as each one read them.
  const read = (fixes) => { const r = JSON.parse(JSON.stringify(PLANS)); for (const [id, f] of Object.entries(r)) { delete f.name; Object.assign(f, fixes[id] || {}); } return r; };
  const RELEASES = {
    "Surely reader v1 (synthetic)": read({ D: { rx3: "$30" }, B: { ded_fam: 4500 }, A: { pcp: 50, spec: 10 } }),
    "Surely reader v2 (synthetic)": read({ C: { oop_fam: 6000 }, A: { premium_ind: 213 } }),
  };

  function check(rel) {
    const wrong = [];
    for (const id of Object.keys(PLANS)) for (const [k, label] of FIELDS) {
      const e = PLANS[id][k], g = rel[id] ? rel[id][k] : undefined;
      const same = g !== undefined && (typeof e === "number" ? Math.abs(num(g) - e) < 0.005 : (() => { const a = tier(e), b = tier(g); return a.pct != null ? b.pct != null && Math.abs(a.pct - b.pct) < 1e-9 : b.copay != null && Math.abs(a.copay - b.copay) < 0.005; })());
      if (!same) wrong.push({ id, k, label, e, g });
    }
    const M = matrix(rel);
    const cells = M.flatMap((m, i) => Object.keys(PLANS).map((id) => ({ h: m.h, id, gold: GOLD[i].row[id].total, got: m.row[id] ? m.row[id].total : NaN }))).filter((c) => !(Math.abs(c.got - c.gold) < 1));
    const flips = M.map((m, i) => ({ h: m.h, gold: GOLD[i].best, got: m.best })).filter((f) => f.gold !== f.got);
    return { wrong, M, cells, flips, total: Object.keys(PLANS).length * FIELDS.length };
  }

  const show = (v) => (typeof v === "number" ? (v >= 100 ? usd(v) : "$" + v) : v === undefined ? "(missing)" : esc(v));
  function drawDocs() {
    const both = (p, a, b) => `${usd(p[a])} individual · ${usd(p[b])} family`;
    const tierTxt = (v) => (/%/.test(v) ? `${v} of the drug price` : `${v} copay per fill`);
    document.getElementById("in-docs").innerHTML = Object.entries(PLANS).map(([id, p]) => `<div class="in-doc"><b>${esc(p.name)}</b><div class="note small">Summary of benefits, sample document</div><table>
      <tr><td>Monthly premium</td><td>${both(p, "premium_ind", "premium_fam")}</td></tr><tr><td>Deductible</td><td>${both(p, "ded_ind", "ded_fam")}</td></tr><tr><td>Out-of-pocket maximum</td><td>${both(p, "oop_ind", "oop_fam")}</td></tr>
      <tr><td>After deductible</td><td>You pay ${p.coins}</td></tr><tr><td>Primary care / specialist</td><td>$${p.pcp} / $${p.spec} copay</td></tr><tr><td>Emergency room</td><td>$${p.er} copay</td></tr>
      <tr><td>Drugs: tier 1 / 2 / 3</td><td>${tierTxt(p.rx1)}<br>${tierTxt(p.rx2)}<br>${tierTxt(p.rx3)}</td></tr></table></div>`).join("");
    document.getElementById("in-house").innerHTML = `<div class="tablewrap"><table><tr><th>Household</th><th>Coverage</th><th>Primary care</th><th>Specialist</th><th>ER</th><th>Care through deductible</th><th>Drugs</th></tr>${HOUSEHOLDS.map((h) => `<tr><td><b>${h.id}</b> ${esc(h.who)}</td><td>${h.cov === "fam" ? "family" : "individual"}</td><td>${h.pcp}</td><td>${h.spec}</td><td>${h.er}</td><td>${usd(h.services)}</td><td class="small">${h.rx.map((d) => `${d.fills} fills, tier ${d.tier}, ${usd(d.price)} each`).join("<br>")}</td></tr>`).join("")}</table></div>`;
  }
  function costTable(M, gold) {
    return `<div class="tablewrap"><table><tr><th>Household</th>${Object.keys(PLANS).map((id) => `<th>Plan ${id}</th>`).join("")}<th>Cheapest</th></tr>${M.map((m, i) => `<tr><td><b>${m.h.id}</b> <span class="small">${esc(m.h.who)}</span></td>${Object.keys(PLANS).map((id) => { const c = m.row[id], g = gold ? gold[i].row[id] : null; const off = g && c && Math.abs(c.total - g.total) >= 1; return `<td class="mono" style="${id === m.best ? "background:var(--good-soft);font-weight:700" : ""}">${c && isFinite(c.total) ? usd(c.total) : "n/a"}${off ? `<div class="small" style="color:var(--bad)">${c.total > g.total ? "+" : "−"}${usd(Math.abs(c.total - g.total))} vs correct</div>` : ""}${c && c.capped ? ' <span class="pill warn" title="Hit the out-of-pocket maximum">max</span>' : ""}</td>`; }).join("")}<td>${gold && gold[i].best !== m.best ? `<span class="pill bad">Plan ${m.best}, should be ${gold[i].best}</span>` : `<span class="pill good">Plan ${m.best}</span>`}</td></tr>`).join("")}</table></div>`;
  }
  function breakdown(hid) {
    const h = HOUSEHOLDS.find((x) => x.id === hid);
    return `<div class="tablewrap"><table><tr><th>${h.id}</th>${Object.keys(PLANS).map((id) => `<th>Plan ${id}</th>`).join("")}</tr>${[["12 × monthly premium", "premiums"], ["Copays (visits, ER, copay drugs)", "copays"], ["Deductible paid", "deductible"], ["Coinsurance on the rest", "coinsurance"], ["Drug coinsurance", "rxCoins"], ["Sum before the maximum", "raw"], ["Out-of-pocket maximum", "oop"], ["You pay for care (lower of the two)", "member"], ["Annual cost", "total"]].map(([l, k]) => `<tr><td${k === "total" ? ' style="font-weight:700"' : ""}>${l}</td>${Object.keys(PLANS).map((id) => `<td class="mono"${k === "total" ? ' style="font-weight:700"' : ""}>${usd(cost(PLANS[id], h)[k])}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    drawDocs();
    document.getElementById("in-gold").innerHTML = costTable(GOLD, null);
    const sel = document.getElementById("in-hh"); sel.innerHTML = HOUSEHOLDS.map((h) => `<option value="${h.id}">${h.id} · ${esc(h.who)}</option>`).join("");
    const bd = () => (document.getElementById("in-break").innerHTML = breakdown(sel.value)); sel.onchange = bd; bd();
    const names = Object.keys(RELEASES); let cur = names[0];
    const tabs = document.getElementById("in-tabs"), ta = document.getElementById("in-ta");
    const drawTabs = () => { tabs.innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(cur === "Paste my own" ? Object.fromEntries(Object.keys(PLANS).map((id) => [id, Object.fromEntries(FIELDS.map(([k]) => [k, ""]))])) : RELEASES[cur], null, 1); drawTabs(); run(); })); };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); } catch (e) { document.getElementById("in-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const r = check(rel);
      document.getElementById("in-out").innerHTML = `<div class="grid3" style="margin:14px 0">
        <div class="card"><div class="label">Fields read right</div><div class="stat">${r.total - r.wrong.length}/${r.total}</div></div>
        <div class="card"><div class="label">Annual costs off by $1 or more</div><div class="stat" style="color:${r.cells.length ? "var(--bad)" : "var(--good)"}">${r.cells.length}/${HOUSEHOLDS.length * 4}</div></div>
        <div class="card"><div class="label">Households shown the wrong cheapest plan</div><div class="stat" style="color:${r.flips.length ? "var(--bad)" : "var(--good)"}">${r.flips.length}/${HOUSEHOLDS.length}</div></div></div>
        <div class="label">Fields read wrong</div>${r.wrong.length ? `<div class="tablewrap"><table><tr><th>Plan</th><th>Field</th><th>Document says</th><th>Release read</th><th>Households whose cost moves</th></tr>${r.wrong.map((w) => { const moved = r.cells.filter((c) => c.id === w.id).map((c) => c.h.id); return `<tr><td>${w.id}</td><td>${esc(w.label)}</td><td><span class="diff-add">${show(w.e)}</span></td><td><span class="diff-del">${show(w.g)}</span></td><td class="small">${moved.length ? moved.join(", ") : "none in this set"}</td></tr>`; }).join("")}</table></div>` : '<p><span class="pill good">every field matches the documents</span></p>'}
        <div class="label" style="margin-top:14px">Annual cost from the fields this release read</div>${costTable(r.M, GOLD)}`;
    };
    document.getElementById("in-go").onclick = run;
    ta.value = JSON.stringify(RELEASES[cur], null, 1); drawTabs(); run();
  });
})();
