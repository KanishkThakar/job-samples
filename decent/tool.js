/* Plan comparison data check (demo). Four invented carrier and PEO plan documents with the traps that cause misreads
   (tier columns in a different order, in-network and out-of-network deductibles side by side, a per-employee rider
   in a footnote, a printed total that does not add up), the correct fields for each, a 20-person team census with a
   synthetic claims year, and a checker that scores every extraction field by field, runs consistency checks that
   need no answer key, and reprices the team to see whether the cheapest plan flips. Carriers, plans, prices, people
   and claims are invented, and the cost-sharing rule is simplified. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const TIERS = ["ee", "es", "ec", "fam"], TN = { ee: "Employee only", es: "Employee + spouse", ec: "Employee + children", fam: "Family" }, SIZE = { ee: 1, es: 2, ec: 3, fam: 4 };
  const usd = (n) => "$" + Math.round(n).toLocaleString("en-US");
  // ---- the correct reading of each document ----
  const PLANS = [
    { id: "PW-S", name: "Pivrenna Health Silver 3000", src: "carrier", prem: { ee: 512, es: 1085, ec: 958, fam: 1540 }, ded: { ind: 3000, fam: 6000 }, oop: { ind: 7000, fam: 14000 }, coins: 20, riders: [] },
    { id: "PW-G", name: "Pivrenna Health Gold 1500", src: "carrier", prem: { ee: 598, es: 1262, ec: 1112, fam: 1795 }, ded: { ind: 1500, fam: 3000 }, oop: { ind: 4500, fam: 9000 }, coins: 20, riders: [] },
    { id: "LM-H", name: "Larvexa Mutual HSA 4000", src: "carrier", prem: { ee: 476, es: 1005, ec: 884, fam: 1433 }, ded: { ind: 4000, fam: 8000 }, oop: { ind: 7000, fam: 14000 }, coins: 10, riders: [] },
    { id: "QM-P", name: "Quillmont PEO Choice 2000", src: "PEO", prem: { ee: 470, es: 1001, ec: 879, fam: 1418 }, ded: { ind: 2000, fam: 4000 }, oop: { ind: 6000, fam: 12000 }, coins: 20, riders: [{ name: "PEO admin fee", pepm: 48 }, { name: "Dental rider", pepm: 31 }] },
  ];
  // ---- the documents as printed, with their traps ----
  const DOCS = {
    "PW-S": { head: "Pivrenna Health (fictional carrier) · Small group rate sheet · Plan Silver 3000", cols: ["ee", "es", "ec", "fam"], dedTable: [["Deductible", "$3,000 / $6,000", "$5,000 / $10,000"], ["Out-of-pocket max", "$7,000 / $14,000", "$12,000 / $24,000"], ["Coinsurance", "20%", "40%"]], oon: { ded: { ind: 5000, fam: 10000 }, oop: { ind: 12000, fam: 24000 } }, foot: "Deductible and out-of-pocket shown as individual / family." },
    "PW-G": { head: "Pivrenna Health (fictional carrier) · Small group rate sheet · Plan Gold 1500", cols: ["ee", "es", "ec", "fam"], dedTable: [["Deductible", "$1,500 / $3,000", "$2,500 / $5,000"], ["Out-of-pocket max", "$4,500 / $9,000", "$8,000 / $16,000"], ["Coinsurance", "20%", "40%"]], oon: { ded: { ind: 2500, fam: 5000 }, oop: { ind: 8000, fam: 16000 } }, foot: "Deductible and out-of-pocket shown as individual / family.", trap: "In-network and out-of-network columns sit side by side." },
    "LM-H": { head: "Larvexa Mutual (fictional carrier) · HSA-qualified plan 4000", cols: ["ee", "es", "fam", "ec"], dedTable: [["Deductible", "$4,000 / $8,000", "$6,000 / $12,000"], ["Out-of-pocket max", "$7,000 / $14,000", "$12,000 / $24,000"], ["Coinsurance after deductible", "10%", "30%"]], oon: { ded: { ind: 6000, fam: 12000 }, oop: { ind: 12000, fam: 24000 } }, foot: "Individual / family. Rates are monthly.", trap: "Family comes before Employee + children in this carrier's table." },
    "QM-P": { head: "Quillmont PEO (fictional PEO) · Benefits quote · Choice 2000", cols: ["ee", "es", "ec", "fam"], dedTable: [["Deductible", "$2,000 / $4,000", "$3,500 / $7,000"], ["Out-of-pocket max", "$6,000 / $12,000", "$10,000 / $20,000"], ["Coinsurance", "20%", "40%"]], oon: { ded: { ind: 3500, fam: 7000 }, oop: { ind: 10000, fam: 20000 } }, foot: "* Every enrolled employee also carries the PEO admin fee of $48 per employee per month and the bundled dental rider at $31 per employee per month. Estimated monthly total for your census: " + "$" + "PRINTED.", trap: "Two per-employee charges are in the footnote, and the printed estimate leaves out the dental rider." },
  };
  // ---- a 20-person team and one synthetic claims year ----
  const CENSUS = (() => {
    const r = rng(20261204), mix = [...Array(11).fill("ee"), ...Array(3).fill("es"), ...Array(2).fill("ec"), ...Array(4).fill("fam")];
    return mix.map((tier, i) => ({ id: `E${String(i + 1).padStart(2, "0")}`, tier, claims: Array.from({ length: SIZE[tier] }, () => {
      const u = r(); return Math.round(u < 0.25 ? 0 : u < 0.85 ? 150 + 2600 * r() : u < 0.97 ? 3000 + 9000 * r() : 20000 + 40000 * r()); }) }));
  })();
  // Simplified cost share: each member pays up to the individual deductible until the family deductible is used up,
  // then coinsurance; each member is capped at the individual out-of-pocket max, the unit at the family max.
  function unitOOP(claims, p, tier) {
    let famDed = tier === "ee" ? Infinity : p.ded.fam, sum = 0;
    for (const c of claims) { const d = Math.min(c, p.ded.ind, famDed); famDed -= d; sum += Math.min(d + (p.coins / 100) * (c - d), p.oop.ind); }
    return Math.min(sum, tier === "ee" ? p.oop.ind : p.oop.fam);
  }
  const ridersPepm = (p) => (p.riders || []).reduce((a, x) => a + (+x.pepm || 0), 0);
  function annual(p) {
    const prem = 12 * CENSUS.reduce((a, e) => a + (+p.prem[e.tier] || 0), 0), riders = 12 * CENSUS.length * ridersPepm(p), oop = CENSUS.reduce((a, e) => a + unitOOP(e.claims, p, e.tier), 0);
    return { prem, riders, oop, total: prem + riders + oop, monthly: (prem + riders) / 12 };
  }
  const QM = PLANS.find((p) => p.id === "QM-P"), PRINTED = CENSUS.reduce((a, e) => a + QM.prem[e.tier], 0) + CENSUS.length * QM.riders[0].pepm; // the quote's own total leaves out the dental rider
  DOCS["QM-P"].foot = DOCS["QM-P"].foot.replace("$PRINTED", usd(PRINTED));
  const GOLD = Object.fromEntries(PLANS.map((p) => [p.id, { ...annual(p), team_monthly: annual(p).monthly }]));
  // ---- two synthetic extractor + comparison releases ----
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const rel = (fix) => { const o = {}; PLANS.forEach((p) => { const x = clone(p); delete x.name; delete x.src; delete x.id; fix(p.id, x); x.team_monthly = Math.round(annual(x).monthly * 100) / 100; o[p.id] = x; }); return o; };
  const RELEASES = {
    // reads Larvexa's tiers in the usual order, takes Gold's out-of-network deductible, misses the PEO footnote riders
    "Extractor v1 (synthetic)": rel((id, x) => {
      if (id === "LM-H") { const t = x.prem.ec; x.prem.ec = x.prem.fam; x.prem.fam = t; }
      if (id === "PW-G") x.ded = { ind: 2500, fam: 5000 };
      if (id === "QM-P") x.riders = [];
    }),
    // fixes those, but reads Larvexa's family deductible as the individual one, and copies the PEO's printed total
    "Extractor v2 (synthetic)": (() => { const o = rel((id, x) => { if (id === "LM-H") x.ded.ind = 8000; }); o["QM-P"].team_monthly = PRINTED; return o; })(),
  };
  // ---- the checks ----
  const FIELDS = [...TIERS.map((t) => ["prem." + t, "Premium, " + TN[t].toLowerCase()]), ["ded.ind", "Deductible, individual"], ["ded.fam", "Deductible, family"], ["oop.ind", "Out-of-pocket max, individual"], ["oop.fam", "Out-of-pocket max, family"], ["coins", "Coinsurance %"], ["riders", "Riders"]];
  const get = (o, path) => path.split(".").reduce((a, k) => (a == null ? undefined : a[k]), o);
  const riderKey = (rs) => (Array.isArray(rs) ? rs : []).map((r) => `${String(r.name).toLowerCase()} ${+r.pepm}`).sort().join("|");
  function check(out) {
    const per = PLANS.map((g) => {
      const x = out[g.id] || {}, errs = [], incons = [];
      FIELDS.forEach(([k, label]) => {
        if (k === "riders") { if (riderKey(x.riders) !== riderKey(g.riders)) { const have = new Set((x.riders || []).map((r) => String(r.name).toLowerCase())); const miss = g.riders.filter((r) => !have.has(r.name.toLowerCase())).map((r) => r.name); errs.push({ k, label, exp: g.riders.map((r) => `${r.name} $${r.pepm}`).join(", ") || "none", got: (x.riders || []).map((r) => `${r.name} $${r.pepm}`).join(", ") || "none", why: miss.length ? "missed " + miss.join(", ") : "rider amounts differ" }); } return; }
        const e = get(g, k), v = get(x, k); if (+v !== e) errs.push({ k, label, exp: e, got: v === undefined ? "(nothing)" : v, why: whyTier(g, k, v) });
      });
      // consistency checks that need no answer key
      const num = (path) => +get(x, path);
      if (num("ded.fam") < num("ded.ind")) incons.push("family deductible is below the individual one");
      if (num("ded.fam") === num("ded.ind")) incons.push("family deductible equals the individual one");
      if (num("oop.ind") < num("ded.ind") || num("oop.fam") < num("ded.fam")) incons.push("out-of-pocket max is below the deductible");
      if (num("oop.ind") === num("ded.ind")) incons.push("individual out-of-pocket max equals the deductible");
      if (!(num("prem.ee") < num("prem.ec") && num("prem.ec") < num("prem.fam") && num("prem.es") < num("prem.fam"))) incons.push("tier premiums are out of order (employee only < employee + children < family expected)");
      const re = annual({ ...x, prem: x.prem || {}, riders: x.riders || [], ded: x.ded || {}, oop: x.oop || {} }).monthly;
      if (Math.abs(re - (+x.team_monthly || 0)) > 0.5) incons.push(`team monthly total ${usd(+x.team_monthly || 0)} does not equal premiums plus riders for this census (${usd(re)})`);
      const priced = annual({ ...g, ...x, prem: { ...x.prem }, riders: x.riders || [], ded: { ...x.ded }, oop: { ...x.oop } });
      return { g, errs, incons, priced };
    });
    const goldRank = PLANS.slice().sort((a, b) => GOLD[a.id].total - GOLD[b.id].total).map((p) => p.id);
    const relRank = per.slice().sort((a, b) => a.priced.total - b.priced.total).map((r) => r.g.id);
    return { per, goldRank, relRank, flips: goldRank[0] !== relRank[0] };
  }
  function whyTier(g, k, v) {
    if (k.startsWith("prem.")) { const hit = TIERS.find((t) => g.prem[t] === +v); if (hit) return `that is the ${TN[hit].toLowerCase()} rate`; }
    if (k.startsWith("ded.") || k.startsWith("oop.")) { const [a, b] = k.split("."), other = b === "ind" ? "fam" : "ind"; const oon = DOCS[g.id].oon[a][b]; if (+v === oon) return "that is the out-of-network amount"; if (g[a][other] === +v) return `that is the ${other === "fam" ? "family" : "individual"} amount`; }
    return "";
  }
  // ---- rendering ----
  const tbl = (head, rows, st) => `<div class="tablewrap"${st ? ` style="${st}"` : ""}><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.join("")}</table></div>`;
  const docHtml = (p) => { const d = DOCS[p.id]; return `<div class="case"><div class="meta">${esc(d.head)}</div>${tbl(["Monthly rate", ...d.cols.map((c) => TN[c])], [`<tr><td>Premium</td>${d.cols.map((c) => `<td class="mono">${usd(p.prem[c])}</td>`).join("")}</tr>`], "margin:6px 0")}${tbl(["", "In-network", "Out-of-network"], d.dedTable.map((r) => `<tr>${r.map((c) => `<td class="small">${c}</td>`).join("")}</tr>`), "margin:6px 0")}<div class="small">${esc(d.foot)}</div>${d.trap ? `<div class="note small" style="margin-top:4px">Trap: ${esc(d.trap)}</div>` : ""}</div>`; };
  function bars(res) {
    const W = 640, rowH = 46, L = 190, R = 70, H = PLANS.length * rowH + 30;
    const max = Math.max(...PLANS.flatMap((p) => [GOLD[p.id].total, res ? res.per.find((r) => r.g.id === p.id).priced.total : 0])) * 1.05, X = (v) => L + (v / max) * (W - L - R);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Annual team cost per plan">`;
    PLANS.forEach((p, i) => { const y = 10 + i * rowH, g = GOLD[p.id], r = res && res.per.find((q) => q.g.id === p.id).priced;
      s += `<text x="${L - 8}" y="${y + 15}" font-size="12" text-anchor="end" fill="#17181c">${esc(p.name)}</text>`;
      let x0 = L; [["prem", "#2f5bea"], ["riders", "#a15fb0"], ["oop", "#c08a2c"]].forEach(([k, c]) => { const w = X(g[k]) - L; s += `<rect x="${x0}" y="${y}" width="${Math.max(0, w)}" height="16" fill="${c}"/>`; x0 += w; });
      s += `<text x="${x0 + 6}" y="${y + 13}" font-size="11" fill="#17181c">${usd(g.total)}</text>`;
      if (r) { const off = Math.abs(r.total - g.total) > 1; s += `<rect x="${L}" y="${y + 20}" width="${X(r.total) - L}" height="10" fill="${off ? "#b3261e" : "#8b93a7"}" opacity=".75"/><text x="${X(r.total) + 6}" y="${y + 29}" font-size="11" fill="${off ? "#b3261e" : "#5d6170"}">${usd(r.total)}</text>`; } });
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:10px;background:#2f5bea"></span> premiums</span><span><span style="display:inline-block;width:12px;height:10px;background:#a15fb0"></span> riders and fees</span><span><span style="display:inline-block;width:12px;height:10px;background:#c08a2c"></span> team out-of-pocket in the claims year</span>${res ? '<span><span style="display:inline-block;width:12px;height:6px;background:#b3261e"></span> same plan priced from this release (red when it differs)</span>' : ""}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("dc-docs").innerHTML = PLANS.map(docHtml).join("");
    const cnt = TIERS.map((t) => `${CENSUS.filter((e) => e.tier === t).length} ${TN[t].toLowerCase()}`).join(", ");
    document.getElementById("dc-census").innerHTML = `<p class="small">${CENSUS.length} employees: ${cnt}. Claims year (synthetic, dollars of allowed claims per covered person): ${CENSUS.map((e) => `<span class="mono">${e.id}</span> ${e.claims.map((c) => c.toLocaleString("en-US")).join("+")}`).join(" · ")}.</p>`
      + tbl(["Plan", "Premiums / yr", "Riders and fees / yr", "Out-of-pocket / yr", "Team total / yr", "Rank"], PLANS.slice().sort((a, b) => GOLD[a.id].total - GOLD[b.id].total).map((p, i) => { const g = GOLD[p.id]; return `<tr><td>${esc(p.name)}</td><td class="mono">${usd(g.prem)}</td><td class="mono">${usd(g.riders)}</td><td class="mono">${usd(g.oop)}</td><td class="mono"><b>${usd(g.total)}</b></td><td>${i ? i + 1 : '<span class="pill good">cheapest</span>'}</td></tr>`; }));
    const tabs = document.getElementById("dc-tabs"), ta = document.getElementById("dc-ta"), out = document.getElementById("dc-out");
    const names = Object.keys(RELEASES); let cur = names[0];
    const draw = () => { tabs.innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-k="${esc(n)}">${esc(n)}</button>`).join(""); };
    tabs.onclick = (e) => { const b = e.target.closest("[data-k]"); if (!b) return; cur = b.dataset.k; ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run(); };
    const run = () => {
      let o; try { o = JSON.parse(ta.value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected a JSON object keyed by plan id"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const s = check(o), nErr = s.per.reduce((a, r) => a + r.errs.length, 0), nInc = s.per.reduce((a, r) => a + r.incons.length, 0), nF = PLANS.length * FIELDS.length;
      const name = (id) => esc(PLANS.find((p) => p.id === id).name);
      out.innerHTML = `<div class="grid3" style="margin-top:14px"><div class="card"><div class="label">Fields read right</div><div class="stat">${nF - nErr}/${nF}</div><div class="note">Against the answer key.</div></div>
        <div class="card"><div class="label">Consistency flags</div><div class="stat" style="color:${nInc ? "var(--warn)" : "var(--good)"}">${nInc}</div><div class="note">Raised without the answer key, so they also work on new documents.</div></div>
        <div class="card"><div class="label">Cheapest plan for this team</div><div class="stat" style="font-size:22px;color:${s.flips ? "var(--bad)" : "var(--good)"}">${s.flips ? "flipped" : "unchanged"}</div><div class="note">Release picks ${name(s.relRank[0])}; correct is ${name(s.goldRank[0])}.</div></div></div>
        <div class="card" style="margin-top:14px"><div class="label">Annual cost for the team: correct (stacked) and as this release would price it</div>${bars(s)}</div>
        <div style="margin-top:14px">${s.per.map((r) => `<div class="case ${r.errs.length || r.incons.length ? "fail" : "pass"}"><div class="meta">${esc(r.g.id)} · ${esc(r.g.name)} · priced ${usd(r.priced.total)} vs ${usd(GOLD[r.g.id].total)}</div>${r.errs.map((e) => `<div class="small"><b>${esc(e.label)}</b>: expected <span class="diff-add">${esc(e.exp)}</span> got <span class="diff-del">${esc(e.got)}</span> <span class="note">${esc(e.why)}</span></div>`).join("")}${r.incons.map((i) => `<div class="small"><span class="pill warn">does not add up</span> ${esc(i)}</div>`).join("")}${r.errs.length || r.incons.length ? "" : '<span class="pill good">every field and total checks out</span>'}</div>`).join("")}</div>`;
    };
    document.getElementById("dc-go").onclick = run;
    ta.value = JSON.stringify(RELEASES[cur], null, 1); draw(); run();
  });
})();
