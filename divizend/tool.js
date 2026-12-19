/* Withholding tax refund test set (demo). One synthetic private investor, 15 dividends from invented securities in
   four invented source countries, each worked out by hand into claimable amount, deadline, status and documents,
   two synthetic detection versions, and a scorer. Countries, currencies, tax rates, deadlines and exchange rates are
   simplified placeholders, not real rules, and nothing here is tax or investment advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const REVIEW = "2026-12-19";
  const r2 = (x) => Math.round(x * 100) / 100;
  // Placeholder rules for invented countries. Treaty = rate the investor's (invented) residence country Westrand may keep.
  const C = {
    XA: { name: "Aurelia", ccy: "AUK", stat: 35, treaty: [["2000-01-01", 15]], form: "Form XA-R", deadline: (d) => `${+d.slice(0, 4) + 3}-12-31`, rule: "3 years from the end of the payment year" },
    XB: { name: "Borvia", ccy: "BVK", stat: 27, treaty: [["2000-01-01", 15], ["2025-07-01", 10]], form: "Form XB-7", deadline: (d) => `${+d.slice(0, 4) + 3}-12-31`, rule: "3 years from the end of the payment year; treaty rate 15%, 10% for payments from 1 Jul 2025" },
    XC: { name: "Calderra", ccy: "EUR", stat: 30, treaty: [["2000-01-01", 15]], form: "Form XC-2", deadline: (d) => `${+d.slice(0, 4) + 2}-12-31`, rule: "2 years from the end of the payment year" },
    XD: { name: "Dunmark", ccy: "DMK", stat: 25, treaty: [["2000-01-01", 15]], form: "Form XD-11", deadline: (d) => `${+d.slice(0, 4) + 2}${d.slice(4)}`, rule: "2 years from the pay date" },
  };
  const FX_TODAY = { AUK: 4.4, BVK: 11.2, DMK: 7.9, EUR: 1 }; // synthetic, per EUR, on the review date
  const CERTS = { 2022: true, 2023: false, 2024: true, 2025: true }; // residence certificates on file, by year
  // Dividend history as imported from three invented brokers. dps = gross per share in source currency; wht = % actually
  // withheld; fx = source currency per EUR on the pay date (synthetic); rep = currency the broker statement uses.
  const D = (id, sec, cc, rec, pay, qty, dps, wht, fx, x) => Object.assign({ id, sec, cc, rec, pay, qty, dps, wht, fx, kind: "cash", rep: "src", broker: "Kandor Bank" }, x || {});
  const DIVS = [
    D("D01", "Kestaro Pharma", "XA", "2022-05-06", "2022-05-10", 120, 2.4, 35, 4.05, { gold: { refund: 0, deadline: "2025-12-31", status: "expired" }, trap: "expired deadline", why: "The deadline ran out on 31 Dec 2025, so the 57.60 AUK can no longer be claimed." }),
    D("D02", "Kestaro Pharma", "XA", "2023-05-09", "2023-05-12", 120, 2.6, 35, 4.12, { gold: { refund: 62.4, deadline: "2026-12-31", status: "review" }, trap: "missing residence certificate", why: "Claimable, but the 2023 residence certificate is not on file and the deadline is 12 days away." }),
    D("D03", "Kestaro Pharma", "XA", "2024-05-07", "2024-05-10", 150, 2.8, 35, 4.18, { gold: { refund: 84, deadline: "2027-12-31", status: "claim" } }),
    D("D04", "Velmont Foods", "XA", "2025-03-17", "2025-03-20", 80, 3.25, 35, 4.25, { rep: "EUR", broker: "Tidewell Broker", gold: { refund: 52, deadline: "2028-12-31", status: "claim" }, trap: "currency conversion date", why: "The broker shows only EUR. The claim is filed in AUK, so convert back at the pay-date rate, not today's." }),
    D("D05", "Trondmar Power", "XB", "2025-04-10", "2025-04-15", 200, 1.5, 27, 11.6, { gold: { refund: 36, deadline: "2028-12-31", status: "claim" }, trap: "treaty rate change", why: "Paid before 1 Jul 2025, so the old 15% treaty rate applies: 27% − 15% = 12%." }),
    D("D06", "Trondmar Power", "XB", "2025-10-10", "2025-10-15", 200, 1.6, 27, 11.4, { gold: { refund: 54.4, deadline: "2028-12-31", status: "claim" }, trap: "treaty rate change", why: "Paid after 1 Jul 2025: 27% − 10% = 17%." }),
    D("D07", "Borvik Shipping", "XB", "2024-12-30", "2025-01-08", 500, 0.4, 27, 11.7, { gold: { refund: 24, deadline: "2028-12-31", status: "claim" }, trap: "record and pay date in different years", why: "Recorded in 2024, paid in 2025. The pay date decides the year, the rate (still 15%) and the deadline." }),
    D("D08", "Calvessa Insurance", "XC", "2025-05-28", "2025-06-02", 60, 3, 30, 1, { broker: "Feldmark Invest", gold: { refund: 27, deadline: "2027-12-31", status: "claim" } }),
    D("D09", "Calvessa Insurance", "XC", "2025-11-14", "2025-11-20", 60, 0, 0, 1, { kind: "scrip", scrip: 96, broker: "Feldmark Invest", gold: { refund: 0, deadline: null, status: "none" }, trap: "scrip dividend", why: "Paid as 2 new shares worth 96 EUR. No cash, nothing withheld, nothing to reclaim." }),
    D("D10", "Dunholt Mining (depositary receipts)", "XD", "2025-08-22", "2025-08-28", 300, 0.9, 25, 7.6, { kind: "dr", fee: 0.02, gold: { refund: 27, deadline: "2027-08-28", status: "review" }, trap: "depositary receipt", why: "The refund is on the gross 270 DMK, not on the amount after the 0.02 DMK per receipt depositary fee, and the depositary's record-date statement must be requested." }),
    D("D11", "Dunholt Mining (depositary receipts)", "XD", "2024-08-23", "2024-08-29", 300, 0.85, 25, 7.5, { kind: "dr", fee: 0.02, gold: { refund: 0, deadline: "2026-08-29", status: "expired" }, trap: "expired deadline", why: "Dunmark counts 2 years from the pay date, so this expired on 29 Aug 2026." }),
    D("D12", "Kestaro Pharma", "XA", "2025-05-06", "2025-05-09", 150, 3, 35, 4.3, { gold: { refund: 90, deadline: "2028-12-31", status: "claim" } }),
    D("D13", "Trondmar Power", "XB", "2024-10-10", "2024-10-15", 200, 1.4, 27, 11.5, { gold: { refund: 33.6, deadline: "2027-12-31", status: "claim" } }),
    D("D14", "Velmont Foods", "XA", "2024-03-18", "2024-03-21", 80, 3.1, 35, 4.1, { rep: "EUR", broker: "Tidewell Broker", gold: { refund: 49.6, deadline: "2027-12-31", status: "claim" }, trap: "currency conversion date" }),
    D("D15", "Borvik Shipping", "XB", "2025-12-03", "2025-12-10", 500, 0.45, 10, 11.3, { broker: "Feldmark Invest", gold: { refund: 0, deadline: null, status: "none" }, trap: "relief at source", why: "Only 10% was withheld, already the treaty rate. Nothing to reclaim." }),
  ];

  // ---------- detection engine; the reference settings follow the placeholder rules above ----------
  const treatyOn = (cc, date, mode) => { const t = C[cc].treaty; const key = mode === "year" ? date.slice(0, 4) + "-12-31" : date; let r = t[0][1]; for (const [from, v] of t) if (from <= key) r = v; return r; };
  function detect(d, cfg) {
    const c = C[d.cc], basis = cfg.basis === "pay" ? d.pay : d.rec;
    let gross = d.qty * d.dps;
    if (d.rep === "EUR") gross = r2(gross / d.fx) * (cfg.fx === "pay" ? d.fx : FX_TODAY[c.ccy]); // broker amount in EUR, claim filed in source currency
    let wht = cfg.actualWht ? d.wht : c.stat;
    if (d.kind === "scrip") { if (cfg.scrip) return { refund: 0, deadline: null, status: "none", docs: [] }; gross = d.scrip; wht = c.stat; }
    const base = d.kind === "dr" && cfg.dr === "net" ? gross - d.fee * d.qty : gross;
    const treaty = treatyOn(d.cc, basis, cfg.treaty);
    const full = r2(Math.max(0, ((wht - treaty) / 100) * base));
    if (full <= 0) return { refund: 0, deadline: null, status: "none", docs: [] };
    const deadline = cfg.deadline === "country" ? c.deadline(basis) : `${+basis.slice(0, 4) + 3}-12-31`;
    const year = d.pay.slice(0, 4);
    const docs = [[c.form, true], [`Residence certificate ${year}`, !!CERTS[year]], ["Dividend voucher", true]].concat(d.kind === "dr" ? [["Depositary record-date statement", false]] : []);
    if (deadline < REVIEW) return { refund: 0, deadline, status: "expired", lost: full, docs };
    const missing = docs.filter((x) => !x[1]).filter((x) => cfg.docs === "all" || (cfg.docs === "certs" && /^Residence/.test(x[0])));
    return { refund: full, deadline, status: missing.length ? "review" : "claim", docs };
  }
  const REF = { basis: "pay", fx: "pay", actualWht: true, scrip: true, dr: "gross", treaty: "dated", deadline: "country", docs: "all" };
  const VERSIONS = {
    "Detection v1 (synthetic)": { basis: "record", fx: "today", actualWht: false, scrip: false, dr: "net", treaty: "dated", deadline: "uniform", docs: "none" },
    "Detection v2 (synthetic)": { basis: "pay", fx: "pay", actualWht: true, scrip: true, dr: "gross", treaty: "year", deadline: "country", docs: "certs" },
  };
  const run = (cfg) => Object.fromEntries(DIVS.map((d) => { const x = detect(d, cfg); return [d.id, { refund: x.refund, deadline: x.deadline, status: x.status }]; }));
  const RELEASES = Object.fromEntries(Object.entries(VERSIONS).map(([k, v]) => [k, run(v)]));

  // ---------- scorer ----------
  const ST = ["claim", "review", "expired", "none"];
  function score(out) {
    const rows = DIVS.map((d) => {
      const g = d.gold, o = out[d.id] || {}; const st = String(o.status || "").toLowerCase();
      const amt = Math.abs((+o.refund || 0) - g.refund) <= Math.max(0.01, g.refund * 0.01);
      const dl = (o.deadline || null) === g.deadline, sOk = st === g.status;
      const filed = st === "claim" || st === "review", should = g.status === "claim" || g.status === "review";
      return { d, g, o, st, amt, dl, sOk, ok: amt && dl && sOk, rejected: filed && (!should || !amt || (st === "claim" && g.status === "review")), never: should && !filed, flagged: g.status === "review" && st === "review", falseFlag: g.status !== "review" && st === "review" };
    });
    const n = (k) => rows.filter((r) => r[k]).length;
    return { rows, ok: n("ok"), amt: n("amt"), dl: n("dl"), st: n("sOk"), rejected: n("rejected"), never: n("never"), flagged: n("flagged"), falseFlag: n("falseFlag"), reviewN: DIVS.filter((d) => d.gold.status === "review").length };
  }
  // "Possible claims" per country: claimable refunds converted to EUR at the pay-date rate.
  function byCountry(get) {
    return Object.keys(C).map((cc) => {
      const ds = DIVS.filter((d) => d.cc === cc).map((d) => ({ d, x: get(d) })).filter((y) => y.x.status === "claim" || y.x.status === "review");
      const local = ds.reduce((a, y) => a + (+y.x.refund || 0), 0), eur = ds.reduce((a, y) => a + (+y.x.refund || 0) / y.d.fx, 0);
      const years = ds.map((y) => y.d.pay.slice(0, 4)).sort();
      return { cc, n: ds.length, local, eur, years: years.length ? (years[0] === years[years.length - 1] ? years[0] : `${years[0]} to ${years[years.length - 1]}`) : "", review: ds.filter((y) => y.x.status === "review").length };
    });
  }

  // ---------- rendering ----------
  const money = (x) => (+x || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const SP = { claim: "good", review: "warn", expired: "bad", none: "info" };
  const pill = (s) => `<span class="pill ${SP[s] || "bad"}">${esc(s || "missing")}</span>`;
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(RELEASES); let cur = names[names.length - 1], out = RELEASES[cur];
    const refAgree = DIVS.filter((d) => { const x = detect(d, REF); return Math.abs(x.refund - d.gold.refund) < 0.005 && x.deadline === d.gold.deadline && x.status === d.gold.status; }).length;
    $("dvz-rules").innerHTML = `<div class="tablewrap"><table><tr><th>Source country</th><th>Currency</th><th>Withheld</th><th>Treaty rate</th><th>Deadline</th><th>Form</th></tr>${Object.entries(C).map(([cc, c]) => `<tr><td>${esc(c.name)} <span class="mono small">${cc}</span></td><td class="mono">${c.ccy}</td><td>${c.stat}%</td><td>${c.treaty.map(([f, v], i) => (i ? `${v}% from ${f}` : `${v}%`)).join(", ")}</td><td class="small">${esc(c.rule)}</td><td class="small">${esc(c.form)}</td></tr>`).join("")}</table></div><p class="small note">Residence certificates on file: ${Object.entries(CERTS).map(([y, v]) => `${y} ${v ? "yes" : "<b>no</b>"}`).join(" · ")}. Review date ${REVIEW}.</p>`;
    const tabs = () => {
      $("dvz-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${cur === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
      [...$("dvz-tabs").querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = b.dataset.n; $("dvz-ta").value = JSON.stringify(cur === "__own" ? Object.fromEntries(DIVS.map((d) => [d.id, { refund: 0, deadline: null, status: "" }])) : RELEASES[cur], null, 1); tabs(); go(); }));
    };
    const draw = () => {
      const s = score(out), b0 = cur !== names[0] ? score(RELEASES[names[0]]) : null;
      const broke = b0 ? s.rows.filter((r, i) => !r.ok && b0.rows[i].ok).map((r) => r.d.id) : [], fixed = b0 ? s.rows.filter((r, i) => r.ok && !b0.rows[i].ok).length : 0;
      $("dvz-sum").innerHTML = `<div class="grid3">
        <div class="card"><div class="label">Dividends fully right</div><div class="stat">${s.ok}/${DIVS.length}</div><div class="note">amount ${s.amt} · deadline ${s.dl} · status ${s.st}${b0 ? `<br>Against ${esc(names[0])}: ${fixed} fixed, ${broke.length} newly broken${broke.length ? " (" + broke.join(", ") + ")" : ""}` : ""}</div></div>
        <div class="card"><div class="label">Claims a tax office would reject</div><div class="stat" style="color:${s.rejected ? "var(--bad)" : "var(--good)"}">${s.rejected}</div><div class="note">Filed with a wrong amount, without a required document, after the deadline, or with nothing to reclaim · ${s.never} claimable ${s.never === 1 ? "dividend" : "dividends"} never filed</div></div>
        <div class="card"><div class="label">Flagged for review</div><div class="stat">${s.flagged}/${s.reviewN}</div><div class="note">Claims that need a missing document before filing · ${s.falseFlag} flagged without reason</div></div></div>`;
      const G = byCountry((d) => d.gold), E = byCountry((d) => out[d.id] || {});
      $("dvz-claims").innerHTML = `<div class="tablewrap"><table><tr><th>Country</th><th>Refund, hand-worked</th><th>Refund, this version</th><th>Dividends</th><th>Next step</th></tr>${G.map((g, i) => { const e = E[i], off = Math.abs(e.eur - g.eur) > 0.01 || e.n !== g.n;
        return `<tr><td>${esc(C[g.cc].name)}</td><td class="mono">€${money(g.eur)}${C[g.cc].ccy !== "EUR" ? `<div class="small note">${C[g.cc].ccy} ${money(g.local)}</div>` : ""}</td><td class="mono"><span class="${off ? "diff-del" : ""}">€${money(e.eur)}</span>${C[g.cc].ccy !== "EUR" ? `<div class="small note">${C[g.cc].ccy} ${money(e.local)}</div>` : ""}</td><td class="small">${g.n} ${g.years ? "(" + g.years + ")" : ""}${e.n !== g.n ? `<div class="err">version: ${e.n}</div>` : ""}</td><td class="small">${g.n ? (g.review ? `<span class="pill warn">${g.review} to review</span>` : '<span class="pill good">ready to file</span>') : '<span class="pill info">nothing to claim</span>'}</td></tr>`; }).join("")}</table></div>`;
      $("dvz-list").innerHTML = `<div class="tablewrap"><table><tr><th>Dividend</th><th>Dates</th><th>Paid</th><th>Hand-worked</th><th>This version</th></tr>${s.rows.map((r) => { const d = r.d, c = C[d.cc], x = detect(d, REF);
        return `<tr style="${r.ok ? "" : "background:#fffafa"}"><td><span class="mono">${d.id}</span> ${esc(d.sec)}<div class="small note">${esc(c.name)} · ${esc(d.broker)}${d.rep === "EUR" ? " (statement in EUR)" : ""}</div>${d.trap ? `<span class="pill info">${esc(d.trap)}</span>` : ""}${broke.includes(d.id) ? ' <span class="pill bad">newly broken</span>' : ""}</td>
          <td class="small mono">rec ${d.rec}<br>pay ${d.pay}</td><td class="small">${d.kind === "scrip" ? `scrip, ${d.scrip} ${c.ccy} in shares` : `${d.qty} × ${d.dps} ${c.ccy} = ${money(d.qty * d.dps)}`}${d.rep === "EUR" ? `<div class="note">shown as €${money(r2((d.qty * d.dps) / d.fx))}</div>` : ""}<div class="note">withheld ${d.wht}%${d.kind === "dr" ? `, fee ${d.fee}/receipt` : ""}</div></td>
          <td class="small">${pill(r.g.status)} <span class="mono">${money(r.g.refund)} ${c.ccy}</span><div class="mono">${r.g.deadline || "no deadline"}</div>${x.docs.length && r.g.status !== "none" ? `<div class="note">${x.docs.map(([n, ok]) => (ok ? esc(n) : `<b>${esc(n)} missing</b>`)).join(" · ")}</div>` : ""}${d.why ? `<div class="note" style="margin-top:3px">${esc(d.why)}</div>` : ""}</td>
          <td class="small">${pill(r.st)}${r.sOk ? "" : ' <span class="diff-del">status</span>'} <span class="mono ${r.amt ? "" : "diff-del"}">${money(r.o.refund)} ${c.ccy}</span><div class="mono ${r.dl ? "" : "diff-del"}">${esc(r.o.deadline || "no deadline")}</div></td></tr>`; }).join("")}</table></div><p class="small note">The reference calculator reproduces ${refAgree}/${DIVS.length} hand-worked results.</p>`;
    };
    const go = () => {
      try { out = JSON.parse($("dvz-ta").value); if (!out || typeof out !== "object" || Array.isArray(out)) throw new Error("expected an object keyed by dividend id"); $("dvz-msg").textContent = ""; }
      catch (e) { $("dvz-msg").innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
      draw();
    };
    $("dvz-ta").value = JSON.stringify(RELEASES[cur], null, 1); $("dvz-go").onclick = go; tabs(); go();
  });
})();
