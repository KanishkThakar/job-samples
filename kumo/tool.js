/* Terminal data checks (demo). Nineteen synthetic carbon project records on three pathways. The script converts every
   amount to USD, recomputes all-in cost per tonne, IRR and payback from the inputs, and flags currency and unit
   mismatches, reported figures that do not match the inputs, outliers against peers on the same pathway and figures
   with no source or an old source date. It then shows how far each pathway median moves when flagged records are
   held back. Projects, developers, amounts and exchange rates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const AS_OF = "2026-12-01";
  const FX = { USD: 1, EUR: 0.92, INR: 84, BRL: 5.4, KES: 129 }; // fixed demo rates, units per USD, not market rates
  const PATH = { // first delivery year, life in years, typical all-in cost per tonne (USD) range
    ARR: { start: 5, life: 30, lo: 12, hi: 24, color: "#5a9b78" },
    Biochar: { start: 1, life: 10, lo: 115, hi: 175, color: "#8a5a00" },
    Cookstoves: { start: 1, life: 7, lo: 6, hi: 11, color: "#2f5bea" },
  };
  const NAMES = ["Zorbel", "Quillafen", "Vantrox", "Plimora", "Drenwick", "Oxbellow", "Tarmune", "Fizzlegrove", "Kwembar", "Yondrel", "Glimtar", "Brulix", "Snorvale", "Jaxomir", "Wubbleton", "Crindle", "Mopsaro", "Velquist", "Ruffanel"];
  const PLAN = ["ARR", "ARR", "ARR", "Cookstoves", "ARR", "Biochar", "ARR", "Biochar", "Biochar", "Cookstoves", "Biochar", "ARR", "Biochar", "Cookstoves", "Cookstoves", "Biochar", "Cookstoves", "ARR", "Cookstoves"];
  const CUR = ["USD", "BRL", "USD", "USD", "EUR", "USD", "USD", "EUR", "USD", "INR", "USD", "BRL", "USD", "USD", "USD", "EUR", "KES", "USD", "USD"];
  // Finance from inputs (all in USD).
  function finance(p) {
    const k = FX[p.currency] || 1, P = PATH[p.pathway], capex = p.capex / k, opex = p.opex_yr / k, price = p.price / k;
    const delivered = p.tonnes_yr * (P.life - P.start + 1), cost = (capex + opex * P.life) / delivered;
    const cf = [-capex]; for (let y = 1; y <= P.life; y++) cf.push((y >= P.start ? p.tonnes_yr * price : 0) - opex);
    const npv = (r) => cf.reduce((a, c, t) => a + c / Math.pow(1 + r, t), 0);
    let irr = null; if (npv(-0.99) > 0 && npv(5) < 0) { let lo = -0.99, hi = 5; for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (npv(m) > 0) lo = m; else hi = m; } irr = 100 * (lo + hi) / 2; }
    let cum = cf[0], pay = null; for (let y = 1; y < cf.length; y++) { const nx = cum + cf[y]; if (cum < 0 && nx >= 0) { pay = y - 1 + (-cum / cf[y]); break; } cum = nx; }
    return { capex, opex, price, cost, irr, pay, perHa: p.area_ha ? (capex + opex * P.life) / p.area_ha : null };
  }
  const r1 = (x, d = 1) => (x == null ? null : +x.toFixed(d));
  // Build the records, then plant faults a data team sees in practice.
  const RECS = PLAN.map((pw, i) => {
    const r = rng(500 + i), P = PATH[pw], cur = CUR[i], k = FX[cur];
    const cost = (i === 6 ? 3.6 : 1) * (P.lo + (P.hi - P.lo) * r()); // PRJ-9107 is a genuinely expensive site
    const tonnes = Math.round(pw === "ARR" ? 4000 + 9000 * r() : pw === "Biochar" ? 1500 + 3000 * r() : 20000 + 40000 * r());
    const total = cost * tonnes * (P.life - P.start + 1), capShare = pw === "Cookstoves" ? 0.55 : pw === "Biochar" ? 0.45 : 0.35;
    const capex = Math.round(total * capShare * k / 100) * 100, opex_yr = Math.round(total * (1 - capShare) / P.life * k / 10) * 10;
    const price = r1(cost * (1.45 + 0.5 * r()) * k, 2), area_ha = pw === "ARR" ? Math.round(tonnes / (6 + 6 * r())) : null;
    const d = (m) => { const t = new Date(Date.UTC(2026, 10, 1)); t.setUTCMonth(t.getUTCMonth() - m); return t.toISOString().slice(0, 10); };
    const p = { id: `PRJ-${9101 + i}`, name: NAMES[i], pathway: pw, currency: cur, capex, opex_yr, price, tonnes_yr: tonnes, area_ha,
      src: { capex: { doc: `FM-${9301 + i}.xlsx`, date: d(1 + Math.floor(10 * r())) }, tonnes: { doc: `PDD-${9401 + i}.pdf`, date: d(2 + Math.floor(12 * r())) } } };
    const f = finance(p); p.reported = { cost_usd_t: r1(f.cost, 2), irr_pct: r1(f.irr), payback_yr: r1(f.pay) };
    return p;
  });
  const byId = Object.fromEntries(RECS.map((p) => [p.id, p]));
  { const p = byId["PRJ-9104"]; p.capex *= FX.INR; p.opex_yr *= FX.INR; p.price = r1(p.price * FX.INR, 2); p.reported.cost_usd_t = r1(p.reported.cost_usd_t * FX.INR, 2); } // INR amounts labelled USD
  { const p = byId["PRJ-9102"]; p.reported.cost_usd_t = r1(finance(p).perHa, 2); }                     // cost per hectare entered as cost per tonne
  { const p = byId["PRJ-9109"]; p.reported.irr_pct = r1(finance({ ...p, price: p.price * 1.25 }).irr); } // IRR from an older, higher price
  { const p = byId["PRJ-9111"]; p.src.tonnes.date = "2022-05-16"; }                                     // delivery figure from an old estimate
  { const p = byId["PRJ-9115"]; p.src.capex = { doc: "", date: "" }; }                                   // capex with no source
  const PLANTED = { "PRJ-9104": ["currency"], "PRJ-9102": ["unit"], "PRJ-9109": ["recompute"], "PRJ-9111": ["source"], "PRJ-9115": ["source"], "PRJ-9107": ["outlier"] };
  const median = (xs) => { const s = xs.slice().sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
  const months = (d) => { const a = new Date(d + "T00:00:00Z"), b = new Date(AS_OF + "T00:00:00Z"); return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth(); };
  function check(recs, L) {
    const F = Object.fromEntries(recs.map((p) => [p.id, finance(p)])), out = {};
    for (const p of recs) {
      const f = F[p.id], flags = [], rep = p.reported || {};
      const peers = recs.filter((q) => q.pathway === p.pathway && q.id !== p.id).map((q) => F[q.id].cost), med = median(peers);
      const ratio = f.cost / med; let explained = false;
      { // currency: is the gap to peers close to an exchange rate? Only rates of 20 or more are told apart from real spread.
        const kp = FX[p.currency] || 1, cands = Object.entries(FX).filter(([c, k]) => c !== p.currency && (k / kp >= 20 || kp / k >= 20)).map(([c, k]) => ({ c, k, d: Math.abs(Math.log(ratio) - Math.log(k / kp)) })).sort((a, b) => a.d - b.d);
        const b = cands[0];
        if (b && b.d < Math.log(1.5)) { flags.push({ type: "currency", sev: "block", cost: true, text: `cost per tonne is ${ratio > 1 ? ratio.toFixed(1) + "×" : "1/" + (1 / ratio).toFixed(0) + " of"} the pathway median, close to the ${b.c} to ${p.currency} rate (${+(b.k / kp).toPrecision(3)}): probably ${b.c} amounts labelled ${p.currency}` }); explained = true; }
      }
      if (f.perHa && rep.cost_usd_t && Math.abs(rep.cost_usd_t / f.perHa - 1) < 0.02) { flags.push({ type: "unit", sev: "block", cost: true, text: `reported cost per tonne (${rep.cost_usd_t}) equals the cost per hectare; per tonne it is ${f.cost.toFixed(2)}` }); explained = true; }
      const dc = rep.cost_usd_t != null ? rep.cost_usd_t / f.cost - 1 : null;
      if (dc != null && Math.abs(dc) > L.tol / 100 && !explained) flags.push({ type: "recompute", sev: "block", cost: true, text: `reported all-in cost ${rep.cost_usd_t} vs ${f.cost.toFixed(2)} from inputs (${dc > 0 ? "+" : ""}${(100 * dc).toFixed(1)}%)` });
      if (rep.irr_pct != null && f.irr != null && Math.abs(rep.irr_pct - f.irr) > 1) flags.push({ type: "recompute", sev: "block", text: `reported IRR ${rep.irr_pct}% vs ${f.irr.toFixed(1)}% from inputs` });
      if (rep.payback_yr != null && f.pay != null && Math.abs(rep.payback_yr - f.pay) > 0.5) flags.push({ type: "recompute", sev: "block", text: `reported payback ${rep.payback_yr} y vs ${f.pay.toFixed(1)} y from inputs` });
      const lp = recs.filter((q) => q.pathway === p.pathway && q.id !== p.id).map((q) => Math.log(F[q.id].cost)), lm = median(lp), mad = Math.max(0.2, median(lp.map((x) => Math.abs(x - lm))) * 1.4826); // spread floor: few peers make MAD unstable
      const z = (Math.log(f.cost) - lm) / (mad || 1e-9);
      if (Math.abs(z) > L.z) flags.push({ type: "outlier", sev: explained ? "info" : "review", text: `cost per tonne is ${ratio >= 1 ? ratio.toFixed(1) + "× " : (1 / ratio).toFixed(1) + "× below "}the median of ${peers.length} ${p.pathway} peers (robust z ${z.toFixed(1)})${explained ? ", explained by the flag above" : ""}` });
      for (const [k, lab] of [["capex", "capex"], ["tonnes", "delivery estimate"]]) {
        const s = (p.src || {})[k] || {};
        if (!s.doc || !s.date) flags.push({ type: "source", sev: "block", text: `${lab} has no source document` });
        else if (months(s.date) > L.stale) flags.push({ type: "source", sev: "review", text: `${lab} source ${s.doc} is dated ${s.date}, ${months(s.date)} months before ${AS_OF}` });
      }
      out[p.id] = { p, f, flags, z, med };
    }
    return out;
  }
  let LAST = null;
  const SEV = { block: "bad", review: "warn", info: "info" };
  function strip(res, L) { // SVG: recomputed cost per tonne by pathway, log scale, with the median before and after checks
    const W = 680, Hh = 210, Lm = 92, R = 16, rows = Object.keys(PATH), all = Object.values(res).map((x) => x.f.cost).concat(Object.values(res).map((x) => x.p.reported.cost_usd_t).filter((v) => v > 0));
    const lo = Math.log10(Math.min(...all) / 1.5), hi = Math.log10(Math.max(...all) * 1.5), x = (v) => Lm + (Math.log10(v) - lo) / (hi - lo) * (W - Lm - R);
    let s = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Cost per tonne by pathway">`;
    for (let e = Math.ceil(lo); e <= hi; e++) s += `<line x1="${x(10 ** e)}" x2="${x(10 ** e)}" y1="8" y2="${Hh - 24}" stroke="#ecebe5"/><text x="${x(10 ** e)}" y="${Hh - 8}" font-size="11" text-anchor="middle" fill="#5d6170">$${10 ** e}</text>`;
    rows.forEach((pw, i) => { const y = 30 + i * 56, ps = Object.values(res).filter((v) => v.p.pathway === pw), m = L.med[pw];
      s += `<text x="${Lm - 10}" y="${y + 4}" font-size="12" text-anchor="end" fill="#17181c">${pw}</text>`;
      s += `<line x1="${x(m.before)}" x2="${x(m.before)}" y1="${y - 16}" y2="${y + 16}" stroke="#b3261e" stroke-dasharray="3 2"/><line x1="${x(m.after)}" x2="${x(m.after)}" y1="${y - 16}" y2="${y + 16}" stroke="#1f7a4d" stroke-width="2"/>`;
      ps.forEach((v, j) => { const bad = v.flags.some((f) => f.sev === "block"), warn = v.flags.length > 0; s += `<circle cx="${x(v.p.reported.cost_usd_t > 0 ? v.p.reported.cost_usd_t : v.f.cost)}" cy="${y + ((j % 3) - 1) * 6}" r="5" fill="${bad ? "#b3261e" : warn ? "#c08a2c" : PATH[pw].color}" fill-opacity=".8"><title>${v.p.id} ${v.p.name}: reported ${v.p.reported.cost_usd_t}, from inputs ${v.f.cost.toFixed(2)}</title></circle>`; }); });
    return s + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:14px;border-top:2px dashed #b3261e;vertical-align:middle"></span> median as reported (all records)</span><span><span style="display:inline-block;width:14px;border-top:2px solid #1f7a4d;vertical-align:middle"></span> median without records whose cost failed a check</span><span>dots: reported cost per tonne, red = blocked, amber = review</span></div>`;
  }
  function run() {
    const $ = (id) => document.getElementById(id);
    let recs; try { recs = JSON.parse($("km-ta").value); if (!Array.isArray(recs)) throw new Error("expected a JSON array of project records"); } catch (e) { $("km-out").innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    recs.forEach((p) => { p.reported = p.reported || {}; p.src = Object.assign({ capex: {}, tonnes: {} }, p.src || {}); });
    const L = { stale: +$("km-stale").value, tol: +$("km-tol").value, z: +$("km-z").value, med: {} };
    const res = check(recs, L), vals = Object.values(res);
    for (const pw of Object.keys(PATH)) { const ps = vals.filter((v) => v.p.pathway === pw); L.med[pw] = { before: median(ps.map((v) => v.p.reported.cost_usd_t)), after: median(ps.filter((v) => !v.flags.some((f) => f.cost)).map((v) => v.p.reported.cost_usd_t)), n: ps.length, held: ps.filter((v) => v.flags.some((f) => f.cost)).length }; }
    const blocked = vals.filter((v) => v.flags.some((f) => f.sev === "block")).length, review = vals.filter((v) => v.flags.length && !v.flags.some((f) => f.sev === "block")).length;
    const caught = Object.entries(PLANTED).filter(([id, ts]) => res[id] && ts.every((t) => res[id].flags.some((f) => f.type === t))).length, falseF = vals.filter((v) => !PLANTED[v.p.id] && v.flags.length).length;
    $("km-out").innerHTML = `<div class="grid3"><div class="card"><div class="label">Held back before the Terminal</div><div class="stat" style="color:var(--bad)">${blocked} <small>of ${vals.length} records</small></div><div class="note">${review} more need a look but can go through.</div></div>
      <div class="card"><div class="label">Planted faults caught</div><div class="stat">${caught}/${Object.keys(PLANTED).length}</div><div class="note">${falseF} flag${falseF === 1 ? "" : "s"} on the ${vals.length - Object.keys(PLANTED).length} clean records (synthetic data only).</div></div>
      <div class="card"><div class="label">Biggest median move</div>${(() => { const E = Object.entries(L.med).map(([pw, m]) => ({ pw, m, d: m.before / m.after - 1 })), top = E.slice().sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0]; return `<div class="stat">${top.d > 0 ? "+" : ""}${(100 * top.d).toFixed(0)}% <small>${top.pw}</small></div><div class="note">Median cost per tonne as reported vs without records whose cost failed a check: ${E.map((e) => `${e.pw} $${e.m.before.toFixed(2)} vs $${e.m.after.toFixed(2)}`).join(" · ")}.</div>`; })()}</div></div>
      <div class="card" style="margin-top:14px"><div class="label">Reported cost per tonne by pathway (USD, log scale)</div>${strip(res, L)}</div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Project</th><th>Pathway</th><th>Cost/t reported · inputs</th><th>IRR reported · inputs</th><th>Payback reported · inputs</th><th>Flags</th></tr>${vals.map((v) => `<tr><td><b class="mono">${esc(v.p.id)}</b> ${esc(v.p.name)} <span class="note">${esc(v.p.currency)}</span></td><td>${esc(v.p.pathway)}</td><td class="mono">${v.p.reported.cost_usd_t} · ${v.f.cost.toFixed(2)}</td><td class="mono">${v.p.reported.irr_pct ?? "n/a"} · ${v.f.irr == null ? "n/a" : v.f.irr.toFixed(1)}</td><td class="mono">${v.p.reported.payback_yr ?? "n/a"} · ${v.f.pay == null ? "n/a" : v.f.pay.toFixed(1)}</td><td>${v.flags.length ? v.flags.map((f) => `<span class="pill ${SEV[f.sev]}">${f.type}</span>`).join(" ") : '<span class="pill good">clean</span>'}</td></tr>`).join("")}</table></div>`;
    LAST = res; report();
  }
  function report() {
    const $ = (id) => document.getElementById(id), res = LAST; if (!res) return;
    const ids = Object.keys(res); if (!$("km-proj").options || $("km-proj").options.length !== ids.length) { const keep = $("km-proj").value; $("km-proj").innerHTML = ids.map((id) => `<option value="${esc(id)}">${esc(id)} ${esc(res[id].p.name)}${res[id].flags.length ? ` (${res[id].flags.length} flag${res[id].flags.length > 1 ? "s" : ""})` : ""}</option>`).join(""); $("km-proj").value = res[keep] ? keep : "PRJ-9104"; }
    const v = res[$("km-proj").value] || res[ids[0]], p = v.p, f = v.f, k = FX[p.currency] || 1;
    const lines = [`Project ${p.id} ${p.name} · ${p.pathway} · amounts in ${p.currency} (demo rate ${k} per USD) · checked against data as of ${AS_OF}`,
      `Inputs: capex ${p.capex.toLocaleString("en-US")} ${p.currency}, opex ${p.opex_yr.toLocaleString("en-US")} ${p.currency}/yr, price ${p.price} ${p.currency}/t, ${p.tonnes_yr.toLocaleString("en-US")} t/yr from year ${PATH[p.pathway].start} to ${PATH[p.pathway].life}${p.area_ha ? `, ${p.area_ha.toLocaleString("en-US")} ha` : ""}`,
      `Recomputed in USD: all-in cost ${f.cost.toFixed(2)}/t, IRR ${f.irr == null ? "n/a" : f.irr.toFixed(1) + "%"}, payback ${f.pay == null ? "n/a" : f.pay.toFixed(1) + " years"}${f.perHa ? `, cost per hectare ${f.perHa.toFixed(0)}` : ""}`,
      `Reported: all-in cost ${p.reported.cost_usd_t}/t, IRR ${p.reported.irr_pct}%, payback ${p.reported.payback_yr} years`,
      `Sources: capex ${p.src.capex.doc || "(none)"} ${p.src.capex.date || ""} · delivery ${p.src.tonnes.doc || "(none)"} ${p.src.tonnes.date || ""}`,
      v.flags.length ? "Flags:" : "No flags. Ready for the Terminal."].concat(v.flags.map((x) => `  [${x.sev === "block" ? "HOLD" : x.sev === "review" ? "REVIEW" : "NOTE"}] ${x.type}: ${x.text}`));
    $("km-report").textContent = lines.join("\n");
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("km-ta").value = JSON.stringify(RECS, null, 1);
    ["km-stale", "km-tol", "km-z"].forEach((id) => ($(id).oninput = run));
    $("km-go").onclick = run; $("km-proj").onchange = report;
    $("km-dl").onclick = () => { const res = LAST; if (!res) return; const q = (s) => `"${String(s).replace(/"/g, '""')}"`; const rows = [["project", "pathway", "severity", "check", "detail"].join(",")]; Object.values(res).forEach((v) => v.flags.forEach((f) => rows.push([v.p.id, v.p.pathway, f.sev, f.type, f.text].map(q).join(",")))); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" })); a.download = "terminal-data-checks.csv"; a.click(); };
    run();
  });
})();
