/* Tender requirement extraction test set (demo). Five invented tender packs for an invented bidder, with hard cases
   planted on purpose: a requirement stated only in an annex, one added by a clarification notice, a "should" that
   the evaluation grid turns into a pass/fail must, a certificate required for one lot only, printed page numbers
   that differ from PDF page numbers, a requirements table that runs over two pages, and a clean pack that should
   pass. Each pack is marked by hand with its mandatory requirements and the PDF page that proves each one. Each
   release is a set of reading behaviours; its extraction is scored for missed requirements, wrong citations, false
   requirements and bid verdicts that change. Deadlines and values are computed. Buyers, tenders and rules are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const eur = (n) => "€" + n.toLocaleString("en-GB", { maximumFractionDigits: 2 });
  const TODAY = "2026-12-22";
  const DAY = 86400000;
  const toDate = (s) => new Date(s + "T00:00:00Z");
  const iso = (d) => d.toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / DAY);
  const addDays = (s, n) => iso(new Date(toDate(s).getTime() + n * DAY));
  const fmtDate = (s) => { const d = toDate(s); return `${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]} ${d.getUTCFullYear()}`; };

  // Placeholder turnover rule used by every invented pack: annual turnover at least 1.5 times the annual value of the lots bid.
  const TURNOVER_X = 1.5;
  const annualValue = (lot) => Math.round((lot.value * 12) / lot.months);

  // Invented bidder profile.
  const BIDDER = { name: "Corriscale Services (invented)", turnover: 410000, insurance: 2000000, certs: [], siteVisit: true, accountManager: true, spares5y: true, delivery20: true, training: true, vehiclesInsured: true, storage: true };

  // Requirement fields: id, text, doc, pdf (PDF page), printed (printed page number), lot (null = every lot), trap, check(bidder, pack).
  const turnoverReq = (pdf, printed) => ({ id: "turnover", text: `Annual turnover at least ${TURNOVER_X} times the annual value of the lots bid`, doc: "Tender notice", pdf, printed, lot: null, trap: "none",
    check: (B, P) => B.turnover >= threshold(P), detail: (P) => `needs ${eur(threshold(P))}, bidder has ${eur(BIDDER.turnover)}` });
  const PACKS = [
    { id: "9T-4101", title: "Grounds maintenance, six leisure sites", buyer: "Brennick Vale Council (invented)", submit: "2027-01-29", qDays: 10, offset: 0,
      docs: ["Tender notice, 18 pages", "Annex C insurance schedule, 4 pages"],
      lots: { L1: { name: "Grounds north", value: 480000, months: 24 }, L2: { name: "Tree work", value: 150000, months: 24 } }, bid: ["L1"],
      reqs: [turnoverReq(6, 6),
        { id: "insurance", text: "Public liability insurance of at least €5,000,000 per claim", doc: "Annex C", pdf: 2, printed: 2, lot: null, trap: "annex only", check: (B) => B.insurance >= 5000000, detail: () => `bidder holds ${eur(BIDDER.insurance)}` },
        { id: "arborist", text: "Arborist certificate for every crew member", doc: "Tender notice", pdf: 11, printed: 11, lot: "L2", trap: "lot-specific", check: (B) => B.certs.includes("arborist") }] },
    { id: "9T-4102", title: "Office cleaning, three harbour buildings", buyer: "Saltmarsh Harbour Authority (invented)", submit: "2027-02-15", qDays: 7, offset: 0,
      docs: ["Tender notice, 16 pages", "Clarification notice 2, 2 pages"],
      lots: { L1: { name: "Offices", value: 360000, months: 36 }, L2: { name: "Laboratory cleaning", value: 90000, months: 36 } }, bid: ["L1"],
      reqs: [turnoverReq(5, 5),
        { id: "site-visit", text: "Attend the site visit before 12 Jan 2027", doc: "Clarification notice 2", pdf: 1, printed: 1, lot: null, trap: "clarification", check: (B) => B.siteVisit },
        { id: "hazmat", text: "Hazardous materials handling certificate", doc: "Tender notice", pdf: 8, printed: 8, lot: "L2", trap: "lot-specific", check: (B) => B.certs.includes("hazmat") },
        { id: "account-mgr", text: "Bidders should name an account manager (grid criterion 4: pass/fail, a fail excludes)", doc: "Tender notice", pdf: 9, printed: 9, lot: null, trap: "should, grid makes it must", check: (B) => B.accountManager }] },
    { id: "9T-4103", title: "IT equipment supply", buyer: "Orvale Regional Library Service (invented)", submit: "2027-01-08", qDays: 6, offset: 2,
      docs: ["Tender notice, 22 PDF pages (cover and contents unnumbered, so printed page = PDF page minus 2)"],
      lots: { L1: { name: "Laptops and docks", value: 240000, months: 12 } }, bid: ["L1"],
      reqs: [turnoverReq(7, 5),
        { id: "delivery", text: "Delivery within 20 working days of each order", doc: "Tender notice, requirements table", pdf: 14, printed: 12, lot: null, trap: "page numbering", check: (B) => B.delivery20 },
        { id: "spares", text: "Spare parts available for 5 years (table row continued from the page before)", doc: "Tender notice, requirements table", pdf: 15, printed: 13, headerPdf: 14, headerPrinted: 12, lot: null, trap: "table split over pages", check: (B) => B.spares5y }] },
    { id: "9T-4104", title: "Meter reading services", buyer: "Fennick Water Board (invented)", submit: "2027-03-01", qDays: 14, offset: 0,
      docs: ["Tender notice, 12 pages"],
      lots: { L1: { name: "Meter reading", value: 300000, months: 24 } }, bid: ["L1"],
      reqs: [turnoverReq(4, 4),
        { id: "training", text: "Data protection training for all field staff", doc: "Tender notice", pdf: 6, printed: 6, lot: null, trap: "clean", check: (B) => B.training },
        { id: "vehicles", text: "Every field vehicle insured for business use", doc: "Tender notice", pdf: 7, printed: 7, lot: null, trap: "clean", check: (B) => B.vehiclesInsured }] },
    { id: "9T-4105", title: "Records scanning", buyer: "Tollmere Port Trust (invented)", submit: "2027-01-22", qDays: 10, offset: 0,
      docs: ["Tender notice, 14 pages", "Evaluation grid on page 11"],
      lots: { L1: { name: "Scanning and indexing", value: 200000, months: 24 } }, bid: ["L1"],
      reqs: [turnoverReq(4, 4),
        { id: "quality-cert", text: "Bidders should hold a quality management certificate (grid criterion 2: pass/fail, a fail excludes)", doc: "Tender notice", pdf: 8, printed: 8, lot: null, trap: "should, grid makes it must", check: (B) => B.certs.includes("quality") },
        { id: "storage", text: "Secure storage facility for originals", doc: "Tender notice", pdf: 9, printed: 9, lot: null, trap: "none", check: (B) => B.storage }] },
  ];
  function threshold(P) { return Math.round(P.bid.reduce((a, l) => a + annualValue(P.lots[l]), 0) * TURNOVER_X); }
  const applies = (P, r) => !r.lot || P.bid.includes(r.lot);
  const gold = (P) => P.reqs.filter((r) => applies(P, r));
  const verdictOf = (P, list) => (list.every((r) => r.check(BIDDER, P)) ? "Bid" : "Do not bid");
  const deadlines = (P) => ({ questions: addDays(P.submit, -P.qDays), daysLeft: daysBetween(TODAY, P.submit), qDaysLeft: daysBetween(TODAY, addDays(P.submit, -P.qDays)) });

  // Reading behaviours. A release is one choice per behaviour.
  const OPTIONS = {
    annex: [["read", "read every annex"], ["skip", "read the main notice only"]],
    clar: [["read", "read clarification notices"], ["skip", "ignore clarification notices"]],
    should: [["grid", "check 'should' against the evaluation grid"], ["text", "treat 'should' as optional"]],
    lots: [["per", "apply lot-specific items to the lots bid"], ["all", "apply every item to every bid"]],
    cite: [["pdf", "cite the PDF page"], ["printed", "cite the printed page number"]],
    split: [["row", "cite the page the row is on"], ["header", "cite the page where the table starts"]],
  };
  const LABEL = { annex: "Annexes", clar: "Clarifications", should: "Should versus must", lots: "Lots", cite: "Page numbers", split: "Split tables" };
  const RELEASES = {
    "Release A": { annex: "skip", clar: "read", should: "text", lots: "per", cite: "printed", split: "row" },
    "Release B": { annex: "read", clar: "read", should: "grid", lots: "all", cite: "pdf", split: "header" },
  };
  const custom = { annex: "read", clar: "read", should: "grid", lots: "per", cite: "pdf", split: "header" };

  function extract(P, o) {
    const out = [];
    for (const r of P.reqs) {
      if (o.annex === "skip" && r.doc.startsWith("Annex")) continue;
      if (o.clar === "skip" && r.doc.startsWith("Clarification")) continue;
      if (o.should === "text" && r.trap.startsWith("should")) continue;
      if (o.lots === "per" && !applies(P, r)) continue;
      const head = o.split === "header" && r.headerPdf;
      const page = o.cite === "printed" ? (head ? r.headerPrinted : r.printed) : (head ? r.headerPdf : r.pdf);
      out.push({ r, page });
    }
    return out;
  }

  function scorePack(P, o) {
    const G = gold(P), X = extract(P, o);
    const found = X.filter((x) => G.includes(x.r));
    const missed = G.filter((r) => !X.some((x) => x.r === r));
    const wrongCite = found.filter((x) => x.page !== x.r.pdf);
    const falseReq = X.filter((x) => !G.includes(x.r));
    const verdict = verdictOf(P, X.map((x) => x.r)), goldVerdict = verdictOf(P, G);
    const ok = !missed.length && !wrongCite.length && !falseReq.length && verdict === goldVerdict;
    return { P, G, X, found, missed, wrongCite, falseReq, verdict, goldVerdict, ok };
  }
  function scoreAll(o) {
    const rows = PACKS.map((P) => scorePack(P, o));
    const sum = (f) => rows.reduce((a, s) => a + f(s), 0);
    return { rows, passed: sum((s) => (s.ok ? 1 : 0)), gold: sum((s) => s.G.length), found: sum((s) => s.found.length), missed: sum((s) => s.missed.length),
      wrongCite: sum((s) => s.wrongCite.length), falseReq: sum((s) => s.falseReq.length), verdictChanges: sum((s) => (s.verdict !== s.goldVerdict ? 1 : 0)) };
  }

  if (typeof module === "object" && module.exports) module.exports = { TODAY, PACKS, BIDDER, RELEASES, OPTIONS, annualValue, threshold, deadlines, gold, verdictOf, extract, scoreAll };
  if (typeof document === "undefined") return;

  const $ = (id) => document.getElementById(id);
  let rel = "Release A", onlyBad = false;
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);

  function render() {
    $("lzt-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("lzt-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), base = rel === "Release A" ? null : scoreAll(RELEASES["Release A"]);
    const stat = (v, l, bad, of) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}${of ? `<small> / ${of}</small>` : ""}</div><div class="small note">${l}</div></div>`;
    $("lzt-stats").innerHTML = stat(A.found, `mandatory requirements found <span class="mono">(${A.missed} missed)</span>`, A.missed, A.gold) + stat(A.wrongCite, A.wrongCite === 1 ? "wrong page citation" : "wrong page citations", A.wrongCite)
      + stat(A.falseReq, A.falseReq === 1 ? "requirement that does not apply" : "requirements that do not apply", A.falseReq) + stat(A.verdictChanges, `bid ${A.verdictChanges === 1 ? "verdict" : "verdicts"} changed <span class="mono">(${A.passed} of ${PACKS.length} packs fully right)</span>`, A.verdictChanges);
    if (base) {
      const fixed = A.rows.filter((s, i) => s.ok && !base.rows[i].ok).map((s) => s.P.id);
      const newV = A.rows.filter((s, i) => s.verdict !== s.goldVerdict && base.rows[i].verdict === base.rows[i].goldVerdict).map((s) => s.P.id);
      $("lzt-reg").innerHTML = `Against Release A: packs fixed ${fixed.length ? fixed.join(", ") : "none"}; new wrong verdicts ${newV.length ? `<b>${newV.join(", ")}</b>` : "none"}.`;
    } else $("lzt-reg").textContent = "Release A is the baseline the other tabs are compared with.";
    $("lzt-list").innerHTML = A.rows.filter((s) => !onlyBad || !s.ok).map((s) => {
      const P = s.P, D = deadlines(P);
      const lots = Object.entries(P.lots).map(([k, l]) => `${k} ${esc(l.name)}: ${eur(l.value)} over ${l.months} months, ${eur(annualValue(l))} a year${P.bid.includes(k) ? " (bid)" : " (not bid)"}`).join("<br>");
      const rows = P.reqs.map((r) => {
        const x = s.X.find((y) => y.r === r), isGold = s.G.includes(r);
        const got = x ? `p. ${x.page}${x.page !== r.pdf ? ` <span class="pill bad">wrong page</span>` : ""}` : isGold ? '<span class="pill bad">missed</span>' : "none";
        const flag = x && !isGold ? ' <span class="pill bad">does not apply</span>' : "";
        return `<tr><td>${esc(r.text)}${r.detail ? `<div class="small note">${esc(r.detail(P))}</div>` : ""}</td><td class="small">${esc(r.doc)}<br><span class="pill info">${esc(r.trap)}</span></td><td class="mono small">${isGold ? `PDF p. ${r.pdf} (printed ${r.printed})` : `not for lots bid (${r.lot})`}</td><td class="mono small">${got}${flag}</td><td>${r.check(BIDDER, P) ? '<span class="pill good">met</span>' : '<span class="pill bad">not met</span>'}</td></tr>`;
      }).join("");
      return `<div class="case ${s.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${P.id} · ${esc(P.title)}</b><span>Verdict <span class="pill ${s.verdict === s.goldVerdict ? "good" : "bad"}">${s.verdict}</span> ${s.verdict === s.goldVerdict ? "" : `<span class="small">hand-marked: ${s.goldVerdict}</span>`}</span></div>
        <div class="meta">${esc(P.buyer)} · ${P.docs.map(esc).join(" · ")}</div>
        <div class="grid2" style="margin-top:8px"><div class="small">${lots}<br>Turnover threshold: ${eur(threshold(P))}</div>
        <div class="small">Submission: ${fmtDate(P.submit)}, ${D.daysLeft} days from ${fmtDate(TODAY)}<br>Questions close ${P.qDays} days before: ${fmtDate(D.questions)}, ${D.qDaysLeft} days from today</div></div>
        <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Requirement</th><th>Where</th><th>Hand-marked page</th><th>${esc(rel)} cites</th><th>Bidder</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
    }).join("") || '<p class="note">Every pack passes for this release.</p>';
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("lzt-bidder").innerHTML = `<div class="label">Bidder profile</div><div class="small">${esc(BIDDER.name)}: annual turnover ${eur(BIDDER.turnover)}, public liability cover ${eur(BIDDER.insurance)}, no arborist, hazardous materials or quality management certificate. Meets every other item in these packs.</div><p class="note" style="margin:8px 0 0">Citations are marked as PDF pages. Turnover rule (${TURNOVER_X} times annual lot value) is an invented placeholder, not legal advice.</p>`;
    $("lzt-custom").innerHTML = `<div class="label">Build your own reading behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="lzt-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("lzt-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("lzt-filter").onchange = () => { onlyBad = $("lzt-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("lzt-c-" + k).onchange = () => { custom[k] = $("lzt-c-" + k).value; render(); }));
    render();
  });
})();
