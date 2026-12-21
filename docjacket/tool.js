/* Contract date and task extraction test set (demo). Six invented deals, each a purchase contract plus any
   counteroffer or addendum, with hard cases planted on purpose: business versus calendar days in two clauses, a
   counteroffer that changes more than the closing date, a scanned addendum read at low confidence, two buyers with
   the same surname, a deadline that lands on a holiday, and a clean deal. Every deal is marked by hand with the
   parties, key dates and amendments a correct prep should produce. Each release is a set of extraction behaviours
   run in the browser; tasks come from a small playbook. Date rules are simplified placeholders, not legal advice.
   Properties, parties and contracts are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "none" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------- date maths (UTC, whole days) ---------- */
  const HOLIDAYS = ["2026-12-25", "2027-01-01", "2027-01-18", "2027-02-15"]; // placeholder office calendar
  const D = (iso) => new Date(iso + "T00:00:00Z");
  const iso = (d) => d.toISOString().slice(0, 10);
  const add = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const wkend = (s) => { const w = D(s).getUTCDay(); return w === 0 || w === 6; };
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const show = (s) => { if (!s) return "none"; const d = D(s); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  function closed(s, hol) { return wkend(s) || (hol === "roll" && HOLIDAYS.includes(s)); }
  function bizAfter(s, n, hol) { let d = s, k = 0; while (k < n) { d = add(d, 1); if (!closed(d, hol)) k++; } return d; }
  function bizBefore(s, hol) { let d = add(s, -1); while (closed(d, hol)) d = add(d, -1); return d; }
  function calAfter(s, n, hol) { let d = add(s, n); if (hol !== "none") while (closed(d, hol)) d = add(d, 1); return d; }

  /* ---------- invented deals ---------- */
  const B = (n) => ({ n, unit: "business" }), C = (n) => ({ n, unit: "calendar" });
  const DEALS = [
    { id: "DJ-9101", addr: "1187 Quillfern Ct, Marrowby", trap: "clean contract", eff: "2027-01-05",
      buyers: ["Odile Saverne"], sellers: ["Bram Tolliver"],
      docs: [{ name: "Purchase contract", clauses: [
        { f: "deposit", txt: "Escrow deposit due within 3 business days after Effective Date.", ...B(3) },
        { f: "inspection", txt: "Inspection period: 15 days after Effective Date.", ...C(15) },
        { f: "financing", txt: "Loan commitment within 30 days after Effective Date.", ...C(30) },
        { f: "closing", txt: "Closing on 19 Feb 2027.", date: "2027-02-19" }] }],
      gold: { deposit: "2027-01-08", inspection: "2027-01-20", financing: "2027-02-04", closing: "2027-02-19" }, amend: [] },
    { id: "DJ-9102", addr: "42 Larchmere Row, Pellingford", trap: "business vs calendar days", eff: "2027-01-11",
      buyers: ["Nadim Feroult"], sellers: ["Greta Ambleway", "Hollis Ambleway"],
      docs: [{ name: "Purchase contract", clauses: [
        { f: "deposit", txt: "Escrow deposit due within 3 business days after Effective Date.", ...B(3) },
        { f: "inspection", txt: "Clause 8: Buyer may inspect within 10 days after Effective Date.", ...C(10) },
        { f: "financing", txt: "Loan commitment within 21 days after Effective Date.", ...C(21) },
        { f: "closing", txt: "Closing on 26 Feb 2027.", date: "2027-02-26" },
        { f: "inspection", txt: "Clause 19 (special terms): Inspection period is 10 business days after Effective Date.", special: true, ...B(10) }] }],
      gold: { deposit: "2027-01-14", inspection: "2027-01-26", financing: "2027-02-01", closing: "2027-02-26" }, amend: [] },
    { id: "DJ-9103", addr: "9 Wrenhollow Ln, Castlebray", trap: "partial counteroffer", eff: "2026-12-28",
      buyers: ["Petra Ulmscott"], sellers: ["Joss Varnholt"],
      docs: [{ name: "Purchase contract", clauses: [
        { f: "deposit", txt: "Escrow deposit due within 3 business days after Effective Date.", ...B(3) },
        { f: "inspection", txt: "Inspection period: 10 days after Effective Date.", ...C(10) },
        { f: "financing", txt: "Loan commitment within 30 days after Effective Date.", ...C(30) },
        { f: "closing", txt: "Closing on 5 Feb 2027.", date: "2027-02-05" }] },
      { name: "Counteroffer 1", counter: true, clauses: [
        { f: "closing", txt: "Closing date changed to 12 Feb 2027.", date: "2027-02-12" },
        { f: "financing", txt: "Loan commitment period changed to 35 days after Effective Date.", ...C(35) }] }],
      gold: { deposit: "2026-12-31", inspection: "2027-01-07", financing: "2027-02-01", closing: "2027-02-12" }, amend: ["Counteroffer 1"] },
    { id: "DJ-9104", addr: "310 Saltbrook Dr, Fennick Bay", trap: "skewed scanned addendum", eff: "2027-01-04",
      buyers: ["Rufus Delacorre"], sellers: ["Anouk Pemberfield"],
      docs: [{ name: "Purchase contract", clauses: [
        { f: "deposit", txt: "Escrow deposit due within 3 business days after Effective Date.", ...B(3) },
        { f: "inspection", txt: "Inspection period: 10 days after Effective Date.", ...C(10) },
        { f: "financing", txt: "Loan commitment within 30 days after Effective Date.", ...C(30) },
        { f: "closing", txt: "Closing on 18 Feb 2027.", date: "2027-02-18" }] },
      { name: "Addendum A (handwritten, scanned)", scan: { conf: 0.62, skew: 4 }, clauses: [
        { f: "inspection", txt: "Inspection period extended to 15 days after Effective Date. Initialled by both parties.", ...C(15) }] }],
      gold: { deposit: "2027-01-07", inspection: "2027-01-19", financing: "2027-02-03", closing: "2027-02-18" }, amend: ["Addendum A (handwritten, scanned)"] },
    { id: "DJ-9105", addr: "77 Gorsemoor Way, Ashquill", trap: "same-surname buyers", eff: "2027-01-06",
      buyers: ["Ilsa Brannoway", "Corin Brannoway"], sellers: ["Tavish Okonquill"],
      docs: [{ name: "Purchase contract", clauses: [
        { f: "deposit", txt: "Escrow deposit due within 3 business days after Effective Date.", ...B(3) },
        { f: "inspection", txt: "Inspection period: 10 days after Effective Date.", ...C(10) },
        { f: "financing", txt: "Loan commitment within 25 days after Effective Date.", ...C(25) },
        { f: "closing", txt: "Closing on 12 Feb 2027.", date: "2027-02-12" }] }],
      gold: { deposit: "2027-01-11", inspection: "2027-01-19", financing: "2027-02-01", closing: "2027-02-12" }, amend: [] },
    { id: "DJ-9106", addr: "5 Thimbleford Pl, Orrin Heights", trap: "holiday deadline", eff: "2026-12-22",
      buyers: ["Mireille Coatsby"], sellers: ["Lorcan Hethersall"],
      docs: [{ name: "Purchase contract", clauses: [
        { f: "deposit", txt: "Escrow deposit due within 3 business days after Effective Date.", ...B(3) },
        { f: "inspection", txt: "Inspection period: 10 days after Effective Date.", ...C(10) },
        { f: "financing", txt: "Loan commitment within 30 days after Effective Date.", ...C(30) },
        { f: "closing", txt: "Closing on 1 Feb 2027.", date: "2027-02-01" }] }],
      gold: { deposit: "2026-12-28", inspection: "2027-01-04", financing: "2027-01-21", closing: "2027-02-01" }, amend: [] }
  ];
  DEALS.forEach((d) => d.docs.forEach((doc) => doc.clauses.forEach((c) => (c.doc = doc.name))));
  const FIELDS = [["deposit", "Escrow deposit due"], ["inspection", "Inspection deadline"], ["financing", "Loan commitment deadline"], ["closing", "Closing"]];
  const PLAYBOOK = [ // placeholder playbook: task, anchor, offset
    ["Confirm escrow deposit with title", "deposit", "on"], ["Order inspection", "eff", "2bd"], ["Send inspection response to listing agent", "inspection", "-1bd"],
    ["Nudge lender for loan commitment", "financing", "-1bd"], ["Confirm final walkthrough time", "closing", "-1bd"]];

  /* ---------- extraction behaviours ---------- */
  const OPTIONS = {
    unit: [["special", "special-terms clause controls"], ["first", "first clause found wins"]],
    counter: [["all", "apply every changed term"], ["closing", "apply only the closing date"]],
    scan: [["read", "read every page, flag low confidence"], ["skip", "skip pages under 0.70 confidence"]],
    parties: [["full", "match on full name"], ["surname", "merge parties by surname"]],
    hol: [["roll", "skip weekends and holidays"], ["weekend", "skip weekends only"]]
  };
  const LABEL = { unit: "Conflicting day counts", counter: "Counteroffers", scan: "Scanned pages", parties: "Party matching", hol: "Deadline calendar" };
  const RELEASES = {
    "Release A": { unit: "first", counter: "closing", scan: "read", parties: "surname", hol: "weekend" },
    "Release B": { unit: "special", counter: "all", scan: "skip", parties: "full", hol: "roll" }
  };
  const CORRECT = { unit: "special", counter: "all", scan: "read", parties: "full", hol: "roll" };

  function dateOf(c, eff, hol) { if (c.date) return c.date; return c.unit === "business" ? bizAfter(eff, c.n, hol) : calAfter(eff, c.n, hol); }
  function run(deal, o) {
    const pick = {}, used = new Set();
    deal.docs.forEach((doc, i) => {
      if (doc.scan && o.scan === "skip" && doc.scan.conf < 0.7) return;
      doc.clauses.forEach((c) => {
        if (i === 0) {
          if (!pick[c.f]) pick[c.f] = c;
          else if (o.unit === "special" && c.special) pick[c.f] = c;
        } else if (!doc.counter || o.counter === "all" || c.f === "closing") pick[c.f] = c;
      });
    });
    const dates = {};
    FIELDS.forEach(([f]) => { dates[f] = pick[f] ? dateOf(pick[f], deal.eff, o.hol) : null; if (pick[f]) used.add(pick[f]); });
    const applied = deal.docs.slice(1).filter((doc) => doc.clauses.every((c) => used.has(c))).map((d) => d.name);
    const merge = (list) => o.parties === "surname" ? list.filter((n, i) => list.findIndex((m) => m.split(" ").pop() === n.split(" ").pop()) === i) : list.slice();
    return { dates, applied, buyers: merge(deal.buyers), sellers: merge(deal.sellers), tasks: tasks(deal.eff, dates, o.hol) };
  }
  function tasks(eff, dates, hol) {
    return PLAYBOOK.map(([t, a, off]) => {
      const base = a === "eff" ? eff : dates[a];
      if (!base) return [t, null];
      return [t, off === "on" ? base : off === "2bd" ? bizAfter(base, 2, hol) : bizBefore(base, hol)];
    });
  }
  function score(deal, o) {
    const r = run(deal, o), gt = tasks(deal.eff, deal.gold, "roll");
    const wrongDates = FIELDS.filter(([f]) => r.dates[f] !== deal.gold[f]).map(([f]) => f);
    const wrongTasks = r.tasks.filter((t, i) => t[1] !== gt[i][1]).length;
    const missed = deal.amend.filter((a) => !r.applied.includes(a));
    const all = deal.buyers.concat(deal.sellers), got = r.buyers.concat(r.sellers);
    const mixed = all.filter((n) => !got.includes(n)).length + got.filter((n) => !all.includes(n)).length;
    return { r, gt, wrongDates, wrongTasks, missed, mixed, ok: !wrongDates.length && !wrongTasks && !missed.length && !mixed };
  }
  function scoreAll(o) {
    const per = DEALS.map((d) => score(d, o));
    return { per, pass: per.filter((x) => x.ok).length, dates: per.reduce((s, x) => s + x.wrongDates.length, 0),
      tasks: per.reduce((s, x) => s + x.wrongTasks, 0), missed: per.reduce((s, x) => s + x.missed.length, 0), mixed: per.reduce((s, x) => s + x.mixed, 0) };
  }

  /* ---------- rendering ---------- */
  let ver = "Release A", onlyBad = false;
  const custom = Object.assign({}, RELEASES["Release A"]);
  const opts = () => (ver === "Custom" ? custom : RELEASES[ver]);
  const pill = (ok, y, n) => `<span class="pill ${ok ? "good" : "bad"}">${ok ? y : n}</span>`;
  function docHtml(doc) {
    const scan = doc.scan ? ` djq-scan" style="transform:rotate(${doc.scan.skew}deg)` : "";
    return `<div class="djq-doc${scan}"><div class="label">${esc(doc.name)}${doc.scan ? ` · scan confidence ${doc.scan.conf.toFixed(2)}, ${doc.scan.skew}° skew` : ""}</div><ul class="small">${doc.clauses.map((c) => `<li>${esc(c.txt)}</li>`).join("")}</ul></div>`;
  }
  function render() {
    $("djq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("djq-custom").style.display = ver === "Custom" ? "" : "none";
    const S = scoreAll(opts()), base = scoreAll(RELEASES["Release A"]);
    $("djq-stats").innerHTML = [[`${S.pass}<small> of ${DEALS.length}</small>`, "deals fully correct"], [S.dates, "wrong key dates"], [S.tasks, "wrong task due dates"], [S.missed, "missed amendments"], [S.mixed, "mixed-up parties"]]
      .map(([v, l]) => `<div class="card"><div class="stat">${v}</div><div class="small">${l}</div></div>`).join("");
    const reg = ver === "Release A" ? [] : DEALS.filter((d, i) => base.per[i].ok && !S.per[i].ok).map((d) => d.id);
    const fixed = ver === "Release A" ? [] : DEALS.filter((d, i) => !base.per[i].ok && S.per[i].ok).map((d) => d.id);
    $("djq-reg").innerHTML = ver === "Release A" ? "Release A is the baseline for regressions." : `Against Release A: fixed ${fixed.length ? fixed.join(", ") : "none"}; newly broken ${reg.length ? reg.join(", ") : "none"}.`;
    $("djq-deals").innerHTML = DEALS.map((d, i) => {
      const x = S.per[i];
      if (onlyBad && x.ok) return "";
      const rows = FIELDS.map(([f, l]) => `<tr><td class="small">${l}</td><td class="small">${show(d.gold[f])}</td><td class="small">${show(x.r.dates[f])} ${pill(x.r.dates[f] === d.gold[f], "ok", "wrong")}</td></tr>`).join("");
      const trows = x.r.tasks.map((t, k) => `<tr><td class="small">${esc(t[0])}</td><td class="small">${show(x.gt[k][1])}</td><td class="small">${show(t[1])} ${pill(t[1] === x.gt[k][1], "ok", "wrong")}</td></tr>`).join("");
      const party = (lab, g, r) => `<div class="small"><b>${lab}:</b> correct ${esc(g.join(", "))}; extracted ${esc(r.join(", ") || "none")} ${pill(g.join() === r.join(), "ok", "mixed up")}</div>`;
      const am = d.amend.length ? `<div class="small"><b>Amendments:</b> ${d.amend.map((a) => `${esc(a)} ${pill(x.r.applied.includes(a), "applied", "missed")}`).join(" ")}</div>` : "";
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${d.id} · ${esc(d.addr)}</b><span><span class="pill info">${esc(d.trap)}</span> ${pill(x.ok, "pass", "fail")}</span></div>
        <div class="meta">Effective Date ${show(d.eff)}</div>
        <div class="djq-split"><div>${d.docs.map(docHtml).join("")}</div>
        <div>${party("Buyers", d.buyers, x.r.buyers)}${party("Sellers", d.sellers, x.r.sellers)}${am}
        <div class="tablewrap"><table><thead><tr><th>Key date</th><th>Marked by hand</th><th>${esc(ver)}</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>Playbook task</th><th>Correct due</th><th>${esc(ver)}</th></tr></thead><tbody>${trows}</tbody></table></div></div></div></div>`;
    }).join("") || '<p class="note">Every deal passes for this release.</p>';
  }
  function renderStatic() {
    $("djq-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]} <select id="djq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("djq-rules").innerHTML = `<div class="label">Placeholder date rules used to mark every deal</div><ul class="small"><li>Business days skip Saturdays, Sundays and the office holidays ${HOLIDAYS.map(show).join(", ")}; day 1 is the day after the Effective Date.</li><li>A calendar-day deadline that lands on a weekend or holiday moves to the next business day. A fixed closing date is not moved.</li><li>When a special-terms clause and a standard clause give different day counts, the special-terms clause controls.</li><li>Playbook: deposit check on the deposit date, inspection ordered 2 business days after the Effective Date, other tasks 1 business day before their deadline.</li></ul><p class="note">Simplified placeholders for a demo, not legal advice and not any state's real contract rules.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("djq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("djq-filter").onchange = () => { onlyBad = $("djq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("djq-c-" + k).onchange = () => { custom[k] = $("djq-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { DEALS, RELEASES, CORRECT, OPTIONS, scoreAll, run }; // Node test hook only
})();
