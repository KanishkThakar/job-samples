/* Outcome calculation check set (demo). Eight reference dispute trees, from one claim to several claims with a
   counterclaim, with legal costs, pre-judgment interest and three cost-allocation rules. The reference outcomes are
   computed two independent ways (path enumeration and distribution convolution) and must agree; then the output of
   each engine release is checked against them for any change in expected value, outcome distribution, chance of a net
   loss or expected costs. Claims, amounts, rates and both engine releases are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const eur = (x) => (x < 0 ? "-" : "") + "€" + Math.round(Math.abs(x)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const k = (x) => (x < 0 ? "-" : "") + "€" + (Math.abs(x) >= 1e6 ? (Math.abs(x) / 1e6).toFixed(2).replace(/\.?0+$/, "") + "M" : Math.round(Math.abs(x) / 1000) + "k");
  const C = (...b) => ({ chance: b.map(([p, label, node]) => ({ p, label, node })) });
  const L = (amount) => ({ amount });
  const RULES = { own: "Each side pays its own costs", loser: "Loser pays (share of costs recoverable)", prop: "Costs split by share of the dispute won" };
  // rule: own | loser (recoverable share r) | prop. interest: rate per year, years from filing to judgment, simple or compound.
  const CASES = [
    { id: "E1", title: "One claim, win or lose", rule: "own", interest: { rate: 0, years: 0, basis: "simple" }, costs: { claimant: 90000, respondent: 110000 },
      claims: [{ name: "Unpaid invoices", claimed: 400000, tree: C([0.65, "Liability established", L(400000)], [0.35, "Claim dismissed", L(0)]) }], counter: [] },
    { id: "E2", title: "One claim with a damages range, loser pays", rule: "loser", r: 0.7, interest: { rate: 0.08, years: 3, basis: "simple" }, costs: { claimant: 180000, respondent: 220000 },
      claims: [{ name: "Breach of supply contract", claimed: 1200000, tree: C([0.6, "Breach found", C([0.25, "Full damages", L(1200000)], [0.5, "Reduced damages", L(700000)], [0.25, "Nominal plus repair cost", L(300000)])], [0.4, "No breach", L(0)]) }], counter: [] },
    { id: "E3", title: "Three levels: liability, causation, quantum", rule: "loser", r: 0.6, interest: { rate: 0.06, years: 2.5, basis: "simple" }, costs: { claimant: 250000, respondent: 200000 },
      claims: [{ name: "Defective software delivery", claimed: 2000000, tree: C([0.7, "Defect is a breach", C([0.6, "Breach caused the loss", C([0.3, "Full loss", L(2000000)], [0.7, "Mitigated loss", L(900000)])], [0.4, "Loss had other causes", L(0)])], [0.3, "Within warranty terms", L(0)]) }], counter: [] },
    { id: "E4", title: "Claim and counterclaim, loser pays", rule: "loser", r: 0.7, interest: { rate: 0.05, years: 2, basis: "simple" }, costs: { claimant: 120000, respondent: 140000 },
      claims: [{ name: "Unpaid licence fees", claimed: 600000, tree: C([0.75, "Fees owed", L(600000)], [0.25, "Licence validly ended", L(0)]) }],
      counter: [{ name: "Damages for late delivery", claimed: 450000, tree: C([0.4, "Delay was a breach", C([0.5, "Full damages", L(450000)], [0.5, "Capped damages", L(200000)])], [0.6, "Delay excused", L(0)]) }] },
    { id: "E5", title: "Two claims and a counterclaim, costs split by success", rule: "prop", interest: { rate: 0.04, years: 1.5, basis: "simple" }, costs: { claimant: 300000, respondent: 260000 },
      claims: [{ name: "Unpaid milestone payments", claimed: 800000, tree: C([0.8, "Milestones met", L(800000)], [0.2, "Milestones not met", L(0)]) },
        { name: "Lost profits", claimed: 1500000, tree: C([0.35, "Lost profits recoverable", C([0.4, "Full claim", L(1500000)], [0.6, "Partial", L(600000)])], [0.65, "Excluded by contract", L(0)]) }],
      counter: [{ name: "Termination damages", claimed: 500000, tree: C([0.3, "Wrongful termination", L(500000)], [0.7, "Termination valid", L(0)]) }] },
    { id: "E6", title: "Set-off that can land exactly at zero", rule: "loser", r: 1, interest: { rate: 0.05, years: 1, basis: "simple" }, costs: { claimant: 60000, respondent: 60000 },
      claims: [{ name: "Price adjustment", claimed: 300000, tree: C([0.5, "Adjustment owed", L(300000)], [0.5, "No adjustment", L(0)]) }],
      counter: [{ name: "Overpayment refund", claimed: 300000, tree: C([0.5, "Refund owed", L(300000)], [0.5, "No refund", L(0)]) }] },
    { id: "E7", title: "Two independent claims, compound interest", rule: "own", interest: { rate: 0.07, years: 3.5, basis: "compound" }, costs: { claimant: 140000, respondent: 100000 },
      claims: [{ name: "Warranty breach", claimed: 500000, tree: C([0.55, "Breach", C([0.5, "Full", L(500000)], [0.5, "Half", L(250000)])], [0.45, "No breach", L(0)]) },
        { name: "Unpaid retention", claimed: 150000, tree: C([0.9, "Retention due", L(150000)], [0.1, "Retention forfeited", L(0)]) }], counter: [] },
    { id: "E8", title: "Three-level earn-out claim, costs split by success", rule: "prop", interest: { rate: 0.03, years: 2, basis: "simple" }, costs: { claimant: 110000, respondent: 90000 },
      claims: [{ name: "Unpaid earn-out", claimed: 900000, tree: C([0.6, "Earn-out clause applies", C([0.5, "Targets met", C([0.5, "Full earn-out", L(900000)], [0.5, "Half earn-out", L(450000)])], [0.5, "Targets missed, floor payment", L(150000)])], [0.4, "Clause does not apply", L(0)]) }], counter: [] },
  ];

  // ---------- Reference method 1: enumerate every joint path through every tree ----------
  function leavesA(node, p, path, out) {
    if (node.chance) node.chance.forEach((b) => leavesA(b.node, p * b.p, path.concat(b.label), out));
    else out.push({ amount: node.amount, p, path });
    return out;
  }
  const factorA = (i) => (i.basis === "compound" ? Math.pow(1 + i.rate, i.years) - 1 : i.rate * i.years);
  function burdenA(cs, A, K) {
    const Cc = cs.costs.claimant, Cr = cs.costs.respondent;
    if (cs.rule === "own") return Cc;
    if (cs.rule === "loser") { if (A > K) return Cc * (1 - cs.r); if (A < K || A === 0) return Cc + cs.r * Cr; return Cc; } // nothing awarded either way: respondent wins; exact non-zero set-off: no winner
    const claimed = cs.claims.reduce((s, c) => s + c.claimed, 0), countered = cs.counter.reduce((s, c) => s + c.claimed, 0);
    return ((claimed - A + K) / (claimed + countered)) * (Cc + Cr);
  }
  function summarise(scen) {
    const m = new Map(); let ev = 0, pLoss = 0, costs = 0, psum = 0;
    for (const s of scen) { ev += s.p * s.net; costs += s.p * s.costs; psum += s.p; if (s.net < 0) pLoss += s.p; const key = Math.round(s.net); m.set(key, (m.get(key) || 0) + s.p); }
    return { ev: +ev.toFixed(2), p_loss: +pLoss.toFixed(6), exp_costs: +costs.toFixed(2), outcomes: [...m.entries()].sort((a, b) => a[0] - b[0]).map(([v, p]) => [v, +p.toFixed(6)]), _psum: psum };
  }
  function referenceA(cs) {
    const parts = cs.claims.map((c) => ({ side: 1, leaves: leavesA(c.tree, 1, [c.name], []) })).concat(cs.counter.map((c) => ({ side: -1, leaves: leavesA(c.tree, 1, [c.name], []) })));
    let scen = [{ p: 1, A: 0, K: 0 }];
    for (const part of parts) { const next = []; for (const s of scen) for (const l of part.leaves) next.push({ p: s.p * l.p, A: s.A + (part.side > 0 ? l.amount : 0), K: s.K + (part.side < 0 ? l.amount : 0) }); scen = next; }
    const f = factorA(cs.interest);
    scen.forEach((s) => { s.costs = burdenA(cs, s.A, s.K); s.net = (s.A - s.K) * (1 + f) - s.costs; });
    const out = summarise(scen); out._paths = scen.length; return out;
  }

  // ---------- Reference method 2: flatten each tree to a distribution, convolve, then apply the rule on the grid ----------
  function distB(node) {
    if (!node.chance) return new Map([[node.amount, 1]]);
    const m = new Map(); for (const b of node.chance) distB(b.node).forEach((q, a) => m.set(a, (m.get(a) || 0) + b.p * q)); return m;
  }
  function conv(x, y) { const m = new Map(); x.forEach((p, a) => y.forEach((q, b) => m.set(a + b, (m.get(a + b) || 0) + p * q))); return m; }
  function referenceB(cs) {
    const A = cs.claims.map((c) => distB(c.tree)).reduce(conv, new Map([[0, 1]]));
    const K = cs.counter.map((c) => distB(c.tree)).reduce(conv, new Map([[0, 1]]));
    const g = cs.interest.basis === "compound" ? Math.pow(1 + cs.interest.rate, cs.interest.years) : 1 + cs.interest.rate * cs.interest.years;
    const Cc = cs.costs.claimant, Cr = cs.costs.respondent, V = cs.claims.concat(cs.counter).reduce((s, c) => s + c.claimed, 0), claimed = cs.claims.reduce((s, c) => s + c.claimed, 0);
    const scen = [];
    A.forEach((pa, a) => K.forEach((pk, kk) => {
      const winner = a > kk ? "claimant" : a === kk && a > 0 ? "none" : "respondent";
      const burden = cs.rule === "own" ? Cc : cs.rule === "loser" ? { claimant: Cc * (1 - cs.r), none: Cc, respondent: Cc + cs.r * Cr }[winner] : (Cc + Cr) * (1 - (a + (V - claimed - kk)) / V);
      scen.push({ p: pa * pk, costs: burden, net: g * a - g * kk - burden });
    }));
    return summarise(scen);
  }

  // ---------- Two synthetic engine releases (the thing under test), each with its own handling quirks ----------
  function engine(cs, bug) {
    function leaves(node, p, depth, out) {
      if (!node.chance) { out.push({ amount: node.amount, p }); return out; }
      for (const b of node.chance) leaves(b.node, p * (bug.nest && depth === 1 && b.node.chance ? 1 : b.p), depth + 1, out); // drops a middle-level probability
      return out;
    }
    const norm = (ls) => { const s = ls.reduce((a, l) => a + l.p, 0); return ls.map((l) => ({ amount: l.amount, p: l.p / s })); }; // ...and renormalises, which hides it
    const parts = cs.claims.map((c) => ({ side: 1, ls: norm(leaves(c.tree, 1, 0, [])) })).concat(cs.counter.map((c) => ({ side: -1, ls: norm(leaves(c.tree, 1, 0, [])) })));
    let scen = [{ p: 1, A: 0, K: 0 }];
    for (const part of parts) { const next = []; for (const s of scen) for (const l of part.ls) next.push({ p: s.p * l.p, A: s.A + (part.side > 0 ? l.amount : 0), K: s.K + (part.side < 0 ? l.amount : 0) }); scen = next; }
    const years = bug.floorYears ? Math.floor(cs.interest.years) : cs.interest.years;
    const f = cs.interest.basis === "compound" ? Math.pow(1 + cs.interest.rate, years) - 1 : cs.interest.rate * years;
    const Cc = cs.costs.claimant, Cr = cs.costs.respondent, claimed = cs.claims.reduce((s, c) => s + c.claimed, 0), countered = cs.counter.reduce((s, c) => s + c.claimed, 0);
    scen.forEach((s) => {
      if (cs.rule === "own") s.costs = Cc;
      else if (cs.rule === "loser") s.costs = s.A > s.K ? Cc * (1 - cs.r) : s.A < s.K || s.A === 0 ? Cc + cs.r * Cr : Cc;
      else s.costs = bug.propClaimOnly ? ((claimed - s.A) / claimed) * (Cc + Cr) : ((claimed - s.A + s.K) / (claimed + countered)) * (Cc + Cr);
      s.net = s.A * (1 + f) - s.K * (bug.noCounterInterest ? 1 : 1 + f) - s.costs;
    });
    const o = summarise(scen); delete o._psum; return o;
  }
  const RELEASES = {
    "Engine 4.1 (synthetic)": Object.fromEntries(CASES.map((c) => [c.id, engine(c, { nest: true, noCounterInterest: true, propClaimOnly: true })])),
    "Engine 4.2 (synthetic)": Object.fromEntries(CASES.map((c) => [c.id, engine(c, { propClaimOnly: true, floorYears: true })])),
  };
  const REL_NAMES = Object.keys(RELEASES);

  const REF = Object.fromEntries(CASES.map((c) => [c.id, referenceA(c)]));
  const CHECK2 = CASES.map((c) => { const a = REF[c.id], b = referenceB(c); return { id: c.id, dEv: Math.abs(a.ev - b.ev), dCdf: cdfGap(a.outcomes, b.outcomes), dCost: Math.abs(a.exp_costs - b.exp_costs), psum: a._psum }; });

  // ---------- The check script ----------
  function cdfGap(x, y) {
    const pts = [...new Set(x.map((o) => o[0]).concat(y.map((o) => o[0])))].sort((a, b) => a - b);
    let cx = 0, cy = 0, gap = 0, i = 0, j = 0; const xs = x.slice().sort((a, b) => a[0] - b[0]), ys = y.slice().sort((a, b) => a[0] - b[0]);
    for (const v of pts) { while (i < xs.length && xs[i][0] <= v) cx += xs[i++][1]; while (j < ys.length && ys[j][0] <= v) cy += ys[j++][1]; gap = Math.max(gap, Math.abs(cx - cy)); }
    return gap;
  }
  const TOL = { ev: 1, costs: 1, p: 0.0005, cdf: 0.001 };
  function check(ref, got) {
    if (!got || typeof got !== "object") return { ok: false, flags: ["missing from the release output"] };
    const flags = [], outs = Array.isArray(got.outcomes) ? got.outcomes : [];
    const psum = outs.reduce((s, o) => s + (+o[1] || 0), 0);
    const dEv = (+got.ev) - ref.ev, dCost = (+got.exp_costs) - ref.exp_costs, dP = (+got.p_loss) - ref.p_loss, gap = cdfGap(ref.outcomes, outs);
    if (!(Math.abs(dEv) <= TOL.ev)) flags.push(`expected value ${isNaN(dEv) ? "missing" : (dEv > 0 ? "+" : "") + eur(dEv)}`);
    if (!(gap <= TOL.cdf)) flags.push(`outcome distribution moved (largest gap in cumulative probability ${gap.toFixed(3)})`);
    if (Math.abs(psum - 1) > 1e-4) flags.push(`probabilities add up to ${psum.toFixed(4)}`);
    if (!(Math.abs(dP) <= TOL.p)) flags.push(`chance of a net loss ${isNaN(dP) ? "missing" : (dP > 0 ? "+" : "") + (100 * dP).toFixed(1) + " points"}`);
    if (!(Math.abs(dCost) <= TOL.costs)) flags.push(`expected costs ${isNaN(dCost) ? "missing" : (dCost > 0 ? "+" : "") + eur(dCost)}`);
    return { ok: !flags.length, flags, dEv, dCost, dP, gap };
  }
  const same = (a, b) => !!a && !!b && Math.abs(a.ev - b.ev) <= TOL.ev && Math.abs(a.exp_costs - b.exp_costs) <= TOL.costs && Math.abs(a.p_loss - b.p_loss) <= TOL.p && cdfGap(a.outcomes || [], b.outcomes || []) <= TOL.cdf;

  // ---------- Rendering ----------
  function treeHtml(node) {
    if (!node.chance) return ` <b>${eur(node.amount)}</b>`;
    return `<ul style="margin:2px 0 2px 2px;padding-left:16px">${node.chance.map((b) => `<li class="small"><span class="mono">${(100 * b.p).toFixed(0)}%</span> ${esc(b.label)}${b.node.chance ? treeHtml(b.node) : treeHtml(b.node)}</li>`).join("")}</ul>`;
  }
  function chart(ref, got) {
    const W = 460, H = 220, Lm = 40, Rm = 10, T = 10, B = 34;
    const outs = (got && Array.isArray(got.outcomes) ? got.outcomes : []).filter((o) => isFinite(o[0]) && isFinite(o[1]));
    const vals = ref.outcomes.map((o) => o[0]).concat(outs.map((o) => o[0]));
    let lo = Math.min(...vals), hi = Math.max(...vals); if (hi === lo) { lo -= 1; hi += 1; } const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    const x = (v) => Lm + ((v - lo) / (hi - lo)) * (W - Lm - Rm), y = (p) => T + (1 - p) * (H - T - B);
    const step = (os) => { let c = 0, d = `M${x(lo).toFixed(1)},${y(0).toFixed(1)}`; os.slice().sort((a, b) => a[0] - b[0]).forEach(([v, p]) => { d += `H${x(v).toFixed(1)}V${y(Math.min(1.05, c + p)).toFixed(1)}`; c += p; }); return d + `H${x(hi).toFixed(1)}`; };
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Cumulative probability of each net outcome, reference against release">`;
    for (let i = 0; i <= 4; i++) s += `<line x1="${Lm}" x2="${W - Rm}" y1="${y(i / 4)}" y2="${y(i / 4)}" stroke="#ecebe5"/><text x="${Lm - 5}" y="${y(i / 4) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${i * 25}%</text>`;
    for (let i = 0; i <= 4; i++) { const v = lo + ((hi - lo) * i) / 4; s += `<text x="${x(v)}" y="${H - 18}" font-size="10" text-anchor="middle" fill="#5d6170">${k(v)}</text>`; }
    if (lo < 0 && hi > 0) s += `<line x1="${x(0)}" x2="${x(0)}" y1="${T}" y2="${H - B}" stroke="#b3261e" stroke-dasharray="3 3"/>`;
    s += `<text x="${(Lm + W - Rm) / 2}" y="${H - 3}" font-size="10" text-anchor="middle" fill="#5d6170">claimant's net outcome after interest and costs</text>`;
    s += `<path d="${step(ref.outcomes)}" fill="none" stroke="#1f7a4d" stroke-width="3"/>`;
    if (outs.length) s += `<path d="${step(outs)}" fill="none" stroke="#2f5bea" stroke-width="1.8" stroke-dasharray="5 3"/>`;
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:14px;height:3px;background:#1f7a4d;vertical-align:middle"></span> reference</span><span><span style="display:inline-block;width:14px;height:0;border-top:2px dashed #2f5bea;vertical-align:middle"></span> release</span><span class="note">dashed red line: break-even</span></div>`;
  }

  let current = null; // parsed release output
  function render() {
    const relSel = document.getElementById("ep-rel").value, cs = CASES[+document.getElementById("ep-case").value] || CASES[0];
    const name = relSel === "__edit" ? "Edited output" : relSel, prevName = REL_NAMES[0];
    const res = CASES.map((c) => ({ c, r: check(REF[c.id], current[c.id]) }));
    const prev = name !== prevName ? CASES.map((c) => check(REF[c.id], RELEASES[prevName][c.id])) : null;
    const changed = name !== prevName ? CASES.filter((c) => !same(current[c.id], RELEASES[prevName][c.id])).length : 0;
    const nOk = res.filter((x) => x.r.ok).length, cnt = (re) => res.filter((x) => x.r.flags.some((f) => re.test(f))).length;
    const newly = prev ? res.filter((x, i) => !x.r.ok && prev[i].ok) : [], fixed = prev ? res.filter((x, i) => x.r.ok && !prev[i].ok) : [];
    const maxAgree = CHECK2.reduce((m, x) => Math.max(m, x.dEv, x.dCost), 0), maxGap = CHECK2.reduce((m, x) => Math.max(m, x.dCdf), 0);
    document.getElementById("ep-sum").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Trees matching the reference</div><div class="stat">${nOk}/${CASES.length}</div><div class="note">Within €1 on expected value and costs, 0.05 points on chance of loss, 0.001 on the distribution.</div></div>
      <div class="card"><div class="label">Flags in this release</div><div class="small">Expected value: <b>${cnt(/^expected value/)}</b> · Distribution: <b>${cnt(/distribution|add up/)}</b><br>Chance of a net loss: <b>${cnt(/net loss/)}</b> · Expected costs: <b>${cnt(/expected costs/)}</b></div></div>
      <div class="card"><div class="label">${prev ? "Against " + esc(prevName) : "Baseline release"}</div>${prev ? `<div class="stat">${newly.length ? `<span style="color:var(--bad)">${newly.length} newly broken</span>` : "0 newly broken"}</div><div class="note">${fixed.length} fixed · ${changed} of ${CASES.length} trees give a different answer than ${esc(prevName)}</div>` : `<div class="note">Pick a later release to see what changed between releases.</div>`}</div></div>
      <p class="small" style="margin:10px 0 0"><span class="pill ${maxAgree < 0.01 && maxGap < 1e-9 ? "good" : "bad"}">reference self-check</span> Both reference methods agree on all ${CASES.length} trees (largest difference ${eur(maxAgree)} on expected value or costs, ${maxGap < 1e-9 ? "no difference" : maxGap.toExponential(1)} in cumulative probability; leaf probabilities in every tree add up to 1).</p>`;
    document.getElementById("ep-table").innerHTML = `<table><tr><th>Tree</th><th>Cost rule · interest</th><th>Reference EV</th><th>${esc(name)} EV</th><th>Result</th>${prev ? "<th>vs " + esc(prevName) + "</th>" : ""}</tr>${res.map(({ c, r }, i) => `<tr${c === cs ? ' style="background:var(--accent-soft)"' : ""}><td><b>${c.id}</b> ${esc(c.title)}<div class="note small">${c.claims.length} claim${c.claims.length > 1 ? "s" : ""}${c.counter.length ? " + counterclaim" : ""} · ${REF[c.id]._paths} paths</div></td><td class="small">${esc(RULES[c.rule])}${c.rule === "loser" ? ` (${Math.round(c.r * 100)}%)` : ""}<br>${c.interest.rate ? `${(c.interest.rate * 100).toFixed(0)}% ${c.interest.basis}, ${c.interest.years} yrs` : "no interest"}</td><td class="mono">${eur(REF[c.id].ev)}</td><td class="mono">${current[c.id] && isFinite(current[c.id].ev) ? eur(current[c.id].ev) : "?"}</td><td class="small">${r.ok ? '<span class="pill good">matches</span>' : r.flags.map((f) => `<div><span class="pill bad">flag</span> ${esc(f)}</div>`).join("")}</td>${prev ? `<td class="small">${!r.ok && prev[i].ok ? '<span class="pill bad">newly broken</span>' : r.ok && !prev[i].ok ? '<span class="pill good">fixed</span>' : same(current[c.id], RELEASES[prevName][c.id]) ? '<span class="note">same answer</span>' : '<span class="pill warn">different answer</span>'}</td>` : ""}</tr>`).join("")}</table>`;
    const ref = REF[cs.id], got = current[cs.id], r = res.find((x) => x.c === cs).r;
    document.getElementById("ep-tree").innerHTML = `<div class="small"><b>${cs.id}</b> ${esc(cs.title)}</div>${cs.claims.map((c) => `<div class="small" style="margin-top:6px"><span class="pill info">claim</span> ${esc(c.name)} (claimed ${eur(c.claimed)})</div>${treeHtml(c.tree)}`).join("")}${cs.counter.map((c) => `<div class="small" style="margin-top:6px"><span class="pill warn">counterclaim</span> ${esc(c.name)} (claimed ${eur(c.claimed)})</div>${treeHtml(c.tree)}`).join("")}<div class="note small" style="margin-top:6px">Own legal costs: claimant ${eur(cs.costs.claimant)}, respondent ${eur(cs.costs.respondent)}. ${esc(RULES[cs.rule])}${cs.rule === "loser" ? `, ${Math.round(cs.r * 100)}% recoverable; the claimant wins with a positive net award, the respondent wins with a negative one or when nothing is awarded either way, and an exact set-off of non-zero awards has no winner` : ""}.</div>`;
    const row = (lab, a, b, f) => `<tr><td>${lab}</td><td class="mono">${f(a)}</td><td class="mono">${b === undefined || b === null || (typeof b === "number" && isNaN(b)) ? "?" : f(b)}</td></tr>`;
    document.getElementById("ep-chart").innerHTML = chart(ref, got) + `<table style="margin-top:8px"><tr><th></th><th>Reference</th><th>${esc(name)}</th></tr>${row("Expected value", ref.ev, got && +got.ev, eur)}${row("Chance of a net loss", ref.p_loss, got && +got.p_loss, (v) => (100 * v).toFixed(1) + "%")}${row("Expected own costs after shifting", ref.exp_costs, got && +got.exp_costs, eur)}${row("Distinct outcomes", ref.outcomes.length, got && got.outcomes ? got.outcomes.length : null, String)}</table><div class="small" style="margin-top:6px">${r.ok ? '<span class="pill good">no change</span>' : r.flags.map((f) => `<div><span class="pill bad">flag</span> ${esc(f)}</div>`).join("")}</div>`;
  }
  function load(fromTa) {
    const sel = document.getElementById("ep-rel").value, msg = document.getElementById("ep-msg"), ta = document.getElementById("ep-ta");
    if (fromTa) { try { current = JSON.parse(ta.value); msg.textContent = ""; document.getElementById("ep-rel").value = "__edit"; } catch (e) { msg.innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; return; } }
    else if (sel !== "__edit") { current = RELEASES[sel]; ta.value = JSON.stringify(current, null, 1); }
    render();
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ep-rel").innerHTML = REL_NAMES.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("") + `<option value="__edit">Edited or pasted output</option>`;
    document.getElementById("ep-rel").value = REL_NAMES[REL_NAMES.length - 1];
    document.getElementById("ep-case").innerHTML = CASES.map((c, i) => `<option value="${i}">${c.id} · ${esc(c.title)}</option>`).join("");
    document.getElementById("ep-rel").onchange = () => load(false);
    document.getElementById("ep-case").onchange = render;
    document.getElementById("ep-run").onclick = () => load(true);
    document.getElementById("ep-ref").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ cases: CASES, reference: Object.fromEntries(CASES.map((c) => { const { _psum, _paths, ...o } = REF[c.id]; return [c.id, o]; })) }, null, 1)], { type: "application/json" })); a.download = "eperoto-reference-trees.json"; a.click(); };
    load(false);
  });
})();
