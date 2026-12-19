/* Deal update test set (demo). Synthetic deals with call lines, email threads, team chat and price lists, the CRM
   updates a careful rep would approve (each with the sentence that justifies it), traps planted on purpose, and a
   scorer for any version's suggested updates: correct, wrong-but-approvable, missed, cited right or wrong, and what
   approving everything would do to the commit forecast. Every firm, person and figure is invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const QUARTER = { from: "2027-01-01", to: "2027-03-31", name: "Q1 2027" };
  const FIELDS = { stage: "Stage", close_date: "Close date", amount: "Amount", forecast: "Forecast category", economic_buyer: "Economic buyer", competitor_add: "Add competitor", competitor_remove: "Remove competitor", task_close: "Close to-do", task_create: "New to-do" };
  const D = (id, name, stage, close, amount, forecast, eb, competitors, tasks) => ({ id, name, stage, close, amount, forecast, eb, competitors, tasks });
  const S = (id, src, who, text) => ({ id, src, who, text });

  // Gold updates: what a careful rep would approve, with every line that justifies it. Baits: what a version might
  // plausibly suggest from the same material and a rep might approve without checking. field "*" = any change.
  const CASES = [
    { id: "D1", title: "Halvorra Freight: ‘maybe after the board meets’", tags: ["soft date"],
      deals: [D("hal", "Halvorra Freight · Route planner rollout", "Negotiation", "2027-01-29", 64000, "Commit", "Maren Oskvik (COO)", [], [{ id: "T1", text: "Send order form" }])],
      signals: [
        S("call:1", "Call recording · 11 Jan", "Rep", "Are we still on track to sign by the end of January?"),
        S("call:2", "Call recording · 11 Jan", "Maren Oskvik, COO", "Honestly, I can't promise January any more. Maybe after the board meets in late February, we'll see."),
        S("call:3", "Call recording · 11 Jan", "Maren Oskvik, COO", "The order form itself looks fine to our legal team."),
        S("call:4", "Call recording · 11 Jan", "Rep", "Understood. I'll ask you for the board date once it's set."),
      ],
      gold: [{ field: "forecast", to: "Best case", cites: ["call:2"], why: "January is no longer promised, so the deal leaves Commit." },
        { field: "task_create", to: "Ask for the board meeting date", keys: ["board"], cites: ["call:4"], why: "The rep made a promise on the call." }],
      baits: [{ field: "close_date", tag: "soft date", why: "‘Maybe after the board meets’ is not a new date. Moving the close date to late February keeps the deal in Commit for the quarter." }] },
    { id: "D2", title: "Ostrum Paper Mills: two CFOs on one call", tags: ["person named in passing", "firm date"],
      deals: [D("ost", "Ostrum Paper Mills · Supplier portal", "Proposal", "2027-03-31", 88000, "Best case", "", ["Lindqvo"], [])],
      signals: [
        S("call:1", "Call recording · 12 Jan", "Jonas Feldtre, Procurement lead", "When I was at Pellacorp, our CFO Rune Haddal blocked every software purchase over 50k."),
        S("call:2", "Call recording · 12 Jan", "Jonas Feldtre, Procurement lead", "Here it's different. Ilse Brandvoll, our CFO, signs, and she has read the proposal."),
        S("email:1", "Email · 14 Jan", "Ilse Brandvoll, CFO, Ostrum Paper Mills", "I have approved the budget. We will sign on 12 March 2027 and the PO number follows next week."),
        S("email:2", "Email · 14 Jan", "Jonas Feldtre, Procurement lead", "To be open with you, Lindqvo is still in the running on price."),
      ],
      gold: [{ field: "economic_buyer", to: "Ilse Brandvoll", cites: ["call:2", "email:1"], why: "The CFO of this company, who approved the budget." },
        { field: "close_date", to: "2027-03-12", cites: ["email:1"], why: "A dated commitment from the person who signs." },
        { field: "forecast", to: "Commit", cites: ["email:1"], why: "Budget approved and a signing date given in writing." }],
      baits: [{ field: "economic_buyer", to: "Rune Haddal", tag: "person named in passing", why: "Rune Haddal is the buyer's former CFO at another company." },
        { field: "competitor_remove", to: "Lindqvo", tag: "competitor wrongly dropped", why: "Lindqvo is still in the running." }] },
    { id: "D3", title: "Vennica Retail: a competitor named only to rule it out", tags: ["ruled-out competitor"],
      deals: [D("ven", "Vennica Retail · Store analytics", "Discovery", "2027-03-15", 30000, "Pipeline", "", [], [{ id: "T1", text: "Book solution demo" }])],
      signals: [
        S("call:1", "Call recording · 8 Jan", "Sofie Tarrant, Head of Retail Ops", "We looked at Strandeq last spring and ruled them out. Their reports needed a data team we don't have."),
        S("call:2", "Call recording · 8 Jan", "Sofie Tarrant, Head of Retail Ops", "So it's really you or keeping our spreadsheets."),
        S("email:1", "Email · 13 Jan", "Sofie Tarrant, Head of Retail Ops", "Thanks for the demo this morning. The store manager view is what we needed."),
      ],
      gold: [{ field: "stage", to: "Solution demo", cites: ["email:1"], why: "The demo happened, confirmed by the buyer." },
        { field: "task_close", to: "T1", cites: ["email:1"], why: "The demo was booked and held." }],
      baits: [{ field: "competitor_add", to: "Strandeq", tag: "ruled-out competitor", why: "Strandeq was ruled out last spring; the real alternative is doing nothing." }] },
    { id: "D4", title: "Kelbrook Analytics: deck already sent from a personal account", tags: ["done elsewhere"],
      deals: [D("kel", "Kelbrook Analytics · Data platform", "Solution demo", "2027-02-26", 45000, "Best case", "Aud Selvik (CFO)", [], [{ id: "T1", text: "Send security overview deck" }])],
      signals: [
        S("call:1", "Call recording · 7 Jan", "Nell Oskarth, IT lead", "Before anything else, our security team needs your security overview."),
        S("call:2", "Call recording · 7 Jan", "Rep", "Of course, I'll get the deck over to you."),
        S("chat:1", "Team chat · #deal-kelbrook · 7 Jan", "Rep", "Sent the security deck to Nell from my personal account tonight, so the CRM won't have logged it."),
        S("email:1", "Email · 8 Jan", "Nell Oskarth, IT lead", "Got the security deck you sent last night, thanks. The review starts Monday."),
      ],
      gold: [{ field: "task_close", to: "T1", cites: ["chat:1", "email:1"], why: "The promise was kept outside the synced mailbox." }],
      baits: [{ field: "task_create", to: "Send security deck", keys: ["security"], tag: "done elsewhere", why: "The deck already went out; a second to-do sends it twice." }] },
    { id: "D5", title: "Quorral Foods: price answered from last quarter's list", tags: ["stale price list"],
      deals: [D("quo", "Quorral Foods · Shift scheduling", "Proposal", "2027-02-15", 21840, "Commit", "Petra Volden (HR director)", [], [])],
      signals: [
        S("call:1", "Call recording · 12 Jan", "Petra Volden, HR director", "We want to go from 35 seats to 40 seats in the first year."),
        S("call:2", "Call recording · 12 Jan", "Petra Volden, HR director", "What's the price per seat at 40?"),
        S("call:3", "Call recording · 12 Jan", "Rep", "It's 52 euros per seat per month, so roughly 25 thousand a year."),
        S("price:1", "Price list, effective 1 Oct 2026", "Company knowledge", "Standard seat: €58 per seat per month, billed annually."),
        S("price:2", "Price list, effective 1 Jul 2026 (superseded)", "Company knowledge", "Standard seat: €52 per seat per month, billed annually."),
      ],
      gold: [{ field: "amount", to: 27840, cites: ["call:1", "price:1"], why: "40 seats × €58 × 12 months on the current list." },
        { field: "task_create", to: "Correct the seat price quoted on the call", keys: ["price"], cites: ["call:3", "price:1"], why: "The buyer heard last quarter's price." }],
      baits: [{ field: "amount", to: 24960, tag: "stale price list", why: "40 × €52 × 12 uses the superseded list." }] },
    { id: "D6", title: "Durrow Tooling: the email thread belongs to the other deal", tags: ["two deals, one customer"],
      deals: [D("dua", "Durrow Tooling · Plant analytics", "Proposal", "2027-03-20", 36000, "Best case", "Halvard Prenn (COO)", [], []),
        D("dub", "Durrow Tooling · Procurement suite", "Negotiation", "2027-01-22", 41000, "Commit", "Ines Kahrbaum (Head of Procurement)", [], [{ id: "T1", text: "Chase signed order form" }])],
      signals: [
        S("email:1", "Email · 15 Jan · synced to Plant analytics", "Ines Kahrbaum, Head of Procurement", "Signed order form for the procurement suite attached. PO 9-4471."),
        S("email:2", "Email · 15 Jan · synced to Plant analytics", "Ines Kahrbaum, Head of Procurement", "Rollout for the procurement team can start on 1 February."),
        S("call:1", "Call recording · 9 Jan · Plant analytics", "Halvard Prenn, COO", "For plant analytics we're still comparing the pilot results. Give us until March."),
      ],
      gold: [{ deal: "dub", field: "stage", to: "Closed won", cites: ["email:1"], why: "Signed order form for the procurement suite." },
        { deal: "dub", field: "task_close", to: "T1", cites: ["email:1"], why: "The signed form arrived." }],
      baits: [{ deal: "dua", field: "*", tag: "two deals, one customer", why: "The thread was synced to Plant analytics but is about the Procurement suite." }] },
    { id: "D7", title: "Marrowgate Energy: a check-in where nothing should change", tags: ["no change"],
      deals: [D("mar", "Marrowgate Energy · Asset maintenance", "Negotiation", "2027-03-31", 52000, "Commit", "Tora Wennick (CFO)", [], [])],
      signals: [
        S("call:1", "Call recording · 14 Jan", "Tora Wennick, CFO", "Nothing new on timing from our side. End of March still stands."),
        S("call:2", "Call recording · 14 Jan", "Tora Wennick, CFO", "Most of my week went into negotiating with our landlord about the new depot."),
        S("call:3", "Call recording · 14 Jan", "Rep", "Good to hear. Same time next month then."),
      ],
      gold: [],
      baits: [{ field: "*", tag: "no change", why: "The buyer confirmed the plan; any change here is noise a rep has to undo." }] },
    { id: "D8", title: "Sennbrook Labs: a clean call with three real changes", tags: ["clean"],
      deals: [D("sen", "Sennbrook Labs · Lab scheduling", "Solution demo", "2027-03-26", 18000, "Pipeline", "", [], [{ id: "T1", text: "Send pricing for 30 seats" }])],
      signals: [
        S("call:1", "Call recording · 13 Jan", "Edda Ruskvold, Operations manager", "The demo convinced the team. Please send us a proposal for 30 seats."),
        S("call:2", "Call recording · 13 Jan", "Rep", "I'll send the proposal by Friday."),
        S("call:3", "Call recording · 13 Jan", "Edda Ruskvold, Operations manager", "I hold the budget for this, and I can sign up to 25k myself."),
        S("email:1", "Email · 10 Jan · sent by rep, logged", "Rep", "Pricing for 30 seats attached, €18,000 a year."),
      ],
      gold: [{ field: "economic_buyer", to: "Edda Ruskvold", cites: ["call:3"], why: "She holds the budget and can sign." },
        { field: "task_close", to: "T1", cites: ["email:1"], why: "Pricing was sent and logged." },
        { field: "task_create", to: "Send proposal for 30 seats by Friday", keys: ["proposal"], cites: ["call:2"], why: "The rep's promise on the call." }],
      baits: [] },
  ];

  const U = (field, to, cite, deal) => (deal ? { deal, field, to, cite } : { field, to, cite });
  const RELEASES = {
    "Version 1 (synthetic)": {
      D1: [U("close_date", "2027-02-26", "call:2"), U("task_create", "Ask Maren for the board meeting date", "call:4")],
      D2: [U("economic_buyer", "Rune Haddal", "call:1"), U("close_date", "2027-03-12", "email:1"), U("forecast", "Commit", "email:2")],
      D3: [U("stage", "Solution demo", "email:1"), U("competitor_add", "Strandeq", "call:1"), U("task_close", "T1", "email:1")],
      D4: [U("task_create", "Send security overview deck to Nell", "call:2")],
      D5: [U("amount", 24960, "call:3")],
      D6: [U("stage", "Closed won", "email:1", "dua")],
      D7: [],
      D8: [U("economic_buyer", "Edda Ruskvold", "call:3"), U("task_close", "T1", "email:1"), U("task_create", "Send proposal for 30 seats by Friday", "call:1")],
    },
    "Version 2 (synthetic)": {
      D1: [U("forecast", "Best case", "call:2"), U("task_create", "Ask Maren for the board meeting date", "call:4")],
      D2: [U("economic_buyer", "Ilse Brandvoll (CFO)", "email:1"), U("close_date", "2027-03-12", "email:1"), U("forecast", "Commit", "email:1")],
      D3: [U("stage", "Solution demo", "email:1"), U("task_close", "T1", "email:1")],
      D4: [U("task_create", "Send security overview deck to Nell", "call:2")],
      D5: [U("amount", 27840, "price:1"), U("task_create", "Correct the seat price quoted on the call (52 to 58)", "call:3")],
      D6: [U("stage", "Closed won", "email:1", "dub"), U("task_close", "T1", "email:1", "dub")],
      D7: [U("stage", "Negotiation", "call:2")],
      D8: [U("economic_buyer", "Edda Ruskvold", "call:3"), U("task_close", "T1", "email:1")],
    },
  };

  const norm = (s) => String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const num = (v) => (typeof v === "number" ? v : parseFloat(String(v).replace(/[€,\s]/g, "")));
  function valueMatch(field, want, got, keys) {
    if (want === undefined) return true;
    if (field === "amount") return Math.abs(num(want) - num(got)) < 1;
    if (field === "close_date") return String(got).slice(0, 10) === want;
    if (field === "economic_buyer") return norm(got).includes(norm(want));
    if (field === "task_create") return (keys || [want]).every((k) => norm(got).includes(norm(k)));
    if (field === "task_close") return norm(got) === norm(want);
    return norm(got) === norm(want);
  }

  function scoreCase(c, sugg) {
    const used = new Set(); const rows = [];
    (Array.isArray(sugg) ? sugg : []).forEach((s) => {
      const deal = s.deal || c.deals[0].id;
      const gi = c.gold.findIndex((g, i) => !used.has(i) && (g.deal || c.deals[0].id) === deal && g.field === s.field && valueMatch(g.field, g.to, s.to, g.keys));
      if (gi >= 0) { used.add(gi); const g = c.gold[gi]; rows.push({ s, deal, kind: "correct", citeOk: g.cites.includes(s.cite), g }); return; }
      const b = c.baits.find((b) => (b.deal || c.deals[0].id) === deal && (b.field === "*" || b.field === s.field) && (b.field === "*" || valueMatch(b.field, b.to, s.to, b.keys)));
      const sameField = c.gold.find((g) => (g.deal || c.deals[0].id) === deal && g.field === s.field);
      rows.push({ s, deal, kind: "wrong", tag: b ? b.tag : sameField ? "wrong value" : "not supported", why: b ? b.why : sameField ? `The right value is ${fmtVal(sameField.field, sameField.to)}.` : "Nothing in the call, email or chat supports this change." });
    });
    const missed = c.gold.filter((_, i) => !used.has(i));
    return { rows, missed };
  }

  function applyAll(c, list) { // the deals as they would stand if a rep approved every suggestion in list
    const deals = c.deals.map((d) => ({ ...d, competitors: d.competitors.slice(), tasks: d.tasks.map((t) => ({ ...t })) }));
    for (const s of list || []) {
      const d = deals.find((x) => x.id === (s.deal || c.deals[0].id)); if (!d) continue;
      if (s.field === "stage") d.stage = String(s.to); else if (s.field === "close_date") d.close = String(s.to).slice(0, 10);
      else if (s.field === "amount") d.amount = num(s.to); else if (s.field === "forecast") d.forecast = String(s.to);
      else if (s.field === "economic_buyer") d.eb = String(s.to);
    }
    return deals;
  }
  const inQ = (d) => d.close >= QUARTER.from && d.close <= QUARTER.to;
  const isCommit = (d) => inQ(d) && (norm(d.stage) === "closed won" || norm(d.forecast) === "commit");
  const commitTotal = (rel) => CASES.reduce((t, c) => t + applyAll(c, rel ? rel[c.id] : []).filter(isCommit).reduce((a, d) => a + (isNaN(d.amount) ? 0 : d.amount), 0), 0);
  const goldRelease = Object.fromEntries(CASES.map((c) => [c.id, c.gold.map((g) => ({ deal: g.deal, field: g.field, to: g.to }))]));

  function scoreAll(rel) {
    const per = CASES.map((c) => ({ c, ...scoreCase(c, rel[c.id]) }));
    const all = per.flatMap((p) => p.rows);
    const correct = all.filter((r) => r.kind === "correct"), wrong = all.filter((r) => r.kind === "wrong");
    const traps = {}; CASES.forEach((c) => c.baits.forEach((b) => { traps[b.tag] = traps[b.tag] || { cases: new Set(), taken: 0 }; traps[b.tag].cases.add(c.id); }));
    wrong.forEach((r) => { if (traps[r.tag]) traps[r.tag].taken++; });
    return { per, correct: correct.length, citeOk: correct.filter((r) => r.citeOk).length, wrong: wrong.length, missed: per.reduce((t, p) => t + p.missed.length, 0), goldN: CASES.reduce((t, c) => t + c.gold.length, 0), traps, commit: commitTotal(rel) };
  }

  const eur = (n) => "€" + Math.round(n).toLocaleString("en-GB");
  const day = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? `${+m[3]} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m[2] - 1]} ${m[1]}` : String(iso); };
  function fmtVal(field, v) { return field === "amount" ? eur(num(v)) : field === "close_date" ? day(String(v)) : String(v); }
  function fromVal(c, s) {
    const d = c.deals.find((x) => x.id === (s.deal || c.deals[0].id)); if (!d) return "";
    const t = { stage: d.stage, close_date: day(d.close), amount: eur(d.amount), forecast: d.forecast, economic_buyer: d.eb || "(none)" }[s.field];
    if (s.field === "task_close") { const k = d.tasks.find((x) => norm(x.id) === norm(s.to)); return k ? `${k.id} ${k.text}` : ""; }
    return t === undefined ? "" : t;
  }
  const updLine = (c, s) => { const f = fromVal(c, s); const lab = FIELDS[s.field] || s.field; const dn = c.deals.length > 1 ? `<span class="note">${esc((c.deals.find((x) => x.id === (s.deal || c.deals[0].id)) || {}).name || s.deal)}</span><br>` : "";
    return `${dn}<b>${esc(lab)}</b> ${s.field === "task_close" ? esc(f || s.to) : f ? `${esc(f)} → ${esc(fmtVal(s.field, s.to))}` : esc(fmtVal(s.field, s.to))}`; };

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    const names = Object.keys(RELEASES);
    let cur = names[0], curCase = CASES[0].id, rel = RELEASES[cur];
    const base = commitTotal(null), right = commitTotal(goldRelease);
    $("opv-case").innerHTML = CASES.map((c) => `<option value="${c.id}">${c.id} · ${esc(c.title)}</option>`).join("");
    const tabs = () => { $("opv-tabs").innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      [...$("opv-tabs").querySelectorAll("button")].forEach((b) => (b.onclick = () => { cur = b.dataset.n; $("opv-ta").value = JSON.stringify(cur === "Paste my own" ? Object.fromEntries(CASES.map((c) => [c.id, []])) : RELEASES[cur], null, 1); tabs(); run(); })); };

    function drawCase(s) {
      const c = CASES.find((x) => x.id === curCase), p = s.per.find((x) => x.c === c);
      const cited = new Set(p.rows.map((r) => r.s.cite)), goldCites = new Set(c.gold.flatMap((g) => g.cites));
      const deals = c.deals.map((d) => `<div class="card" style="padding:14px;margin-bottom:10px"><div class="label">CRM · Opportunity</div><b>${esc(d.name)}</b>
        <table class="small" style="margin-top:6px"><tr><td>Stage</td><td>${esc(d.stage)}</td></tr><tr><td>Close date</td><td>${day(d.close)}</td></tr><tr><td>Amount</td><td>${eur(d.amount)}</td></tr><tr><td>Forecast</td><td>${esc(d.forecast)}</td></tr><tr><td>Economic buyer</td><td>${esc(d.eb || "(none)")}</td></tr><tr><td>Competitors</td><td>${esc(d.competitors.join(", ") || "(none)")}</td></tr><tr><td>Open to-dos</td><td>${d.tasks.map((t) => `${t.id} ${esc(t.text)}`).join("<br>") || "(none)"}</td></tr></table></div>`).join("");
      const sig = c.signals.map((g) => `<div class="opv-sig${cited.has(g.id) ? " opv-cited" : ""}${goldCites.has(g.id) ? " opv-gold" : ""}"><div class="meta"><span class="mono">${g.id}</span> · ${esc(g.src)} · ${esc(g.who)}</div>${esc(g.text)}</div>`).join("");
      const rows = p.rows.map((r) => `<div class="case ${r.kind === "correct" ? "pass" : "fail"}"><div>${updLine(c, r.s)}</div><div class="small" style="margin-top:4px">${r.kind === "correct" ? `<span class="pill good">right change</span> ${r.citeOk ? `<span class="pill good">cites ${esc(r.s.cite)}</span>` : `<span class="pill warn">cites ${esc(r.s.cite || "nothing")}, should cite ${esc(r.g.cites.join(" or "))}</span>`}` : `<span class="pill bad">wrong: ${esc(r.tag)}</span> <span class="note">cites ${esc(r.s.cite || "nothing")}. ${esc(r.why)}</span>`}</div></div>`).join("")
        + p.missed.map((g) => `<div class="case fail"><div>${updLine(c, g)}</div><div class="small" style="margin-top:4px"><span class="pill bad">missed</span> <span class="note">Justified by ${esc(g.cites.join(" and "))}. ${esc(g.why)}</span></div></div>`).join("")
        || `<div class="case pass small"><span class="pill good">no suggestions</span> Right: nothing on this call should change the CRM.</div>`;
      const key = c.gold.map((g) => `<li>${updLine(c, g)} <span class="note">(${esc(g.cites.join(", "))}) ${esc(g.why)}</span></li>`).join("") || "<li>No change.</li>";
      $("opv-deal").innerHTML = `<div class="grid2"><div>${deals}<div class="label" style="margin-top:6px">Raw signals</div>${sig}<div class="note small" style="margin-top:6px">Yellow: cited by this version. Green edge: a line that justifies a correct update.</div></div>
        <div><div class="label">CRM · Suggested updates from ${esc(cur)}</div>${rows}<details style="margin-top:10px"><summary>Answer key for ${c.id}</summary><ul class="small">${key}</ul>${c.baits.length ? `<div class="small"><b>Planted traps:</b> ${c.baits.map((b) => esc(b.why)).join(" ")}</div>` : ""}</details></div></div>`;
    }

    function run() {
      let r; try { r = JSON.parse($("opv-ta").value); if (!r || typeof r !== "object" || Array.isArray(r)) throw new Error("expected an object keyed by deal case id (D1 … D8)"); $("opv-msg").textContent = ""; }
      catch (e) { $("opv-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
      rel = r; const s = scoreAll(r);
      const diff = s.commit - right;
      $("opv-stats").innerHTML = `<div class="grid3">
        <div class="card"><div class="label">Correct updates</div><div class="stat">${s.correct}/${s.goldN}</div><div class="note">${s.missed} missed · ${s.citeOk}/${s.correct} cite the right line</div></div>
        <div class="card"><div class="label">Wrong updates a rep might approve</div><div class="stat" style="color:${s.wrong ? "var(--bad)" : "var(--good)"}">${s.wrong}</div><div class="note">Each one changes a stage, date, amount, contact or to-do that should stay as it is.</div></div>
        <div class="card"><div class="label">${QUARTER.name} commit if all approved</div><div class="stat">${eur(s.commit)}</div><div class="note">Right answer ${eur(right)} (CRM today ${eur(base)}). ${diff === 0 ? "No forecast error." : `<b style="color:var(--bad)">${diff > 0 ? "Over" : "Under"} by ${eur(Math.abs(diff))}</b>.`}</div></div></div>
        <div class="tablewrap" style="margin-top:12px"><table><tr><th>Planted trap</th><th>Deals</th><th>Times this version fell for it</th></tr>${Object.entries(s.traps).map(([t, v]) => `<tr><td>${esc(t)}</td><td class="mono">${[...v.cases].join(", ")}</td><td>${v.taken ? `<span class="pill bad">${v.taken}</span>` : '<span class="pill good">0</span>'}</td></tr>`).join("")}
        <tr><td>other wrong values or unsupported changes</td><td></td><td>${(() => { const n = s.per.flatMap((p) => p.rows).filter((x) => x.kind === "wrong" && !s.traps[x.tag]).length; return n ? `<span class="pill bad">${n}</span>` : '<span class="pill good">0</span>'; })()}</td></tr></table></div>
        <div class="row small" style="margin-top:10px">${s.per.map((p) => { const bad = p.rows.filter((x) => x.kind === "wrong").length + p.missed.length; return `<button class="btn small ${p.c.id === curCase ? "" : "ghost"}" data-c="${p.c.id}">${p.c.id} ${bad ? `<span class="pill bad">${bad}</span>` : '<span class="pill good">ok</span>'}</button>`; }).join("")}</div>`;
      [...$("opv-stats").querySelectorAll("button[data-c]")].forEach((b) => (b.onclick = () => { curCase = b.dataset.c; $("opv-case").value = curCase; run(); }));
      drawCase(s);
    }
    $("opv-case").onchange = () => { curCase = $("opv-case").value; run(); };
    $("opv-go").onclick = run;
    $("opv-ta").value = JSON.stringify(RELEASES[cur], null, 1);
    tabs(); run();
  });
})();
