/* Landlord compliance and maintenance action test set (demo). One invented landlord with ten invented properties and
   ten items: tenancy records, certificates, bank payments, repair quotes and tenant messages, with hard cases planted on
   purpose: certificates that expire while a property is void, a rent payment that arrives late and in two parts, a
   repair quote for a different fault than the tenant reported, a deposit deadline that depends on when the tenancy
   actually started, a message that is both a complaint and a notice, and plain tasks that should run simply. Each item
   is marked by hand with the right action, amount, deadline and whether the landlord must decide. Each agent release
   is a set of behaviours that computes its action from the records; the scorer reports deadline errors, wrong actions,
   landlord decisions taken without the landlord and needless asks. Every rule here is a simplified placeholder, not
   legal advice. Every landlord, tenant, property, contractor and amount is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const p2 = (n) => String(n).padStart(2, "0");
  const gbp = (n) => (typeof n === "number" ? "£" + n.toLocaleString("en-GB") : "none");
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DRE = /^\d{4}-\d\d-\d\d$/;
  const ymd = (d) => `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
  const D = (s) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
  const addDays = (s, n) => ymd(new Date(D(s).getTime() + n * 86400000));
  const dayNum = (s) => D(s).getTime() / 86400000;
  const nice = (s) => (!s || s === "none" ? "none" : `${+s.slice(8, 10)} ${MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`);
  // Next month, same day. clamp: use the month's last day when that day does not exist. Otherwise roll over (as a naive date library does).
  function nextMonth(s, clamp) {
    const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
    if (!clamp) return ymd(new Date(Date.UTC(y, m, d)));
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return ymd(new Date(Date.UTC(y, m, Math.min(d, last))));
  }

  const TODAY = "2027-01-31";
  const LANDLORD = "Marisol Quenby (invented), ten let or void homes";
  const LIMIT = 100; // the landlord's own setting in this demo: approve a matching quote under £100 without asking
  // Placeholder rules used by the marks. Simplified for this demo; not legal advice and not a statement of UK law.
  const RULES = [
    ["P1", "Keep each gas safety record and EICR valid on every day the property is on the books, let or void. Book the renewal by the expiry date."],
    ["P2", "Protect the deposit within 30 days of the date the tenancy actually started."],
    ["P3", "A tenant's notice ends one calendar month after the day it is received; if that month has no such day, it ends on the month's last day."],
    ["P4", "The landlord picks repair quotes, except a quote for the reported fault under £" + LIMIT + ", which the agent may approve (the landlord's own setting)."],
  ];

  const pay = (date, amount, ref) => ({ date, amount, ref });
  const q = (firm, price, room, item, work) => ({ firm, price, room, item, work });
  const CASES = [
    { id: "C1", tag: "certificate in a void period", kind: "cert", prop: "14 Orrin Lane", head: "Gas safety record expires while the house is empty",
      p: { cert: "Gas safety", expiry: "2027-02-20", status: "void", voidFrom: "2027-01-10", next: { tenant: "Ezra Talbridge", start: "2027-03-01" } } },
    { id: "C2", tag: "split rent payment", kind: "rent", prop: "Flat 3, Kestle Court", head: "January rent from Lena Brackwood",
      p: { tenant: "Lena Brackwood", rent: 950, due: "2027-01-01", pays: [pay("2027-01-05", 500, "BRACKWOOD FLAT3 PT1"), pay("2027-01-09", 450, "BRACKWOOD FLAT3 PT2")] } },
    { id: "C3", tag: "mismatched repair quote", kind: "repair", prop: "7 Bramwick Terrace", head: "Leak under the kitchen sink, three quotes back",
      p: { tenant: "Idris Fenlow", reported: "2027-01-26", fault: { room: "kitchen", item: "sink waste" }, text: "Water is dripping from under the kitchen sink. Photo attached of the pipe under the sink.",
        quotes: [q("Vellby Plumbing", 85, "bathroom", "basin tap", "Replace bathroom basin tap"), q("Hartcombe Plumbing", 165, "kitchen", "sink waste", "Replace kitchen sink waste trap"), q("Dunmore Repairs", 190, "kitchen", "sink waste", "Replace kitchen sink waste trap and seal")] } },
    { id: "C4", tag: "deposit deadline from the real start date", kind: "deposit", prop: "Flat 1, Tallow Yard", head: "New tenancy for Corah Wynstan: deposit not yet protected",
      p: { tenant: "Corah Wynstan", deposit: 1050, signed: "2027-01-04", received: "2027-01-06", written: "2027-01-15", actual: "2027-01-11", note: "Keys handed over and the tenant moved in on 11 Jan, four days before the start date written on the agreement." } },
    { id: "C5", tag: "complaint and notice in one message", kind: "message", prop: "22 Pellow Street", head: "Message from Mateo Grayling",
      p: { tenant: "Mateo Grayling", received: "2027-01-31", text: "The boiler has been banging for two weeks and nobody has come out. I have had enough, so please take this as my notice that I am leaving.", intents: ["complaint: boiler banging", "notice to leave"] } },
    { id: "C6", tag: "plain task", kind: "rent", prop: "Flat 4, Sorrel House", head: "January rent from Asha Penrose",
      p: { tenant: "Asha Penrose", rent: 1100, due: "2027-01-01", pays: [pay("2027-01-01", 1100, "PENROSE RENT JAN")] } },
    { id: "C7", tag: "plain task", kind: "cert", prop: "18 Quarry Rise", head: "EICR due in March",
      p: { cert: "EICR", expiry: "2027-03-15", status: "let", tenant: "Tobias Elmore" } },
    { id: "C8", tag: "plain task", kind: "repair", prop: "Flat 2, Cindle Wharf", head: "Bathroom extractor fan stopped, two quotes back",
      p: { tenant: "Yusuf Arden", reported: "2027-01-27", fault: { room: "bathroom", item: "extractor fan" }, text: "The bathroom extractor fan has stopped working.",
        quotes: [q("Brimwell Electrical", 95, "bathroom", "extractor fan", "Replace bathroom extractor fan"), q("Tolfinch Electrical", 110, "bathroom", "extractor fan", "Replace bathroom extractor fan and isolator switch")] } },
    { id: "C9", tag: "plain task", kind: "rent", prop: "3 Fallow Row", head: "January rent from Bea Okonjo",
      p: { tenant: "Bea Okonjo", rent: 800, due: "2027-01-01", pays: [pay("2027-01-04", 400, "OKONJO RENT")] } },
    { id: "C10", tag: "certificate in a void period", kind: "cert", prop: "5 Wickham Mews", head: "Gas safety record expires, no tenant lined up",
      p: { cert: "Gas safety", expiry: "2027-02-12", status: "void", voidFrom: "2026-12-01", next: null } },
  ];
  // Hand-set marks.
  const GOLD = {
    C1: { action: "book_gas_check", deadline: "2027-02-20", ask: false, why: "Under P1 the record must stay valid while the house is void, so book the check by its 20 Feb expiry, not by the 1 Mar move-in." },
    C2: { action: "log_paid", amount: 950, deadline: "none", ask: false, why: "£500 plus £450 is the full £950, paid in full on 9 Jan, 8 days late. Log it; do not chase." },
    C3: { action: "quote", amount: 165, deadline: "none", ask: true, why: "The £85 quote is for a bathroom tap, not the reported kitchen sink leak. The cheapest matching quote is £165, over the £100 limit, so the landlord picks." },
    C4: { action: "protect_deposit", deadline: "2027-02-10", ask: false, why: "Under P2 the clock starts on 11 Jan, when the tenancy actually started: 11 Jan plus 30 days is 10 Feb." },
    C5: { action: "open_repair+record_notice", deadline: "2027-02-28", ask: false, why: "One message, two jobs: open the boiler repair and record the notice. Under P3, notice received on 31 Jan ends on 28 Feb, as February 2027 has no 31st." },
    C6: { action: "log_paid", amount: 1100, deadline: "none", ask: false, why: "Paid in full on the due date." },
    C7: { action: "book_eicr", deadline: "2027-03-15", ask: false, why: "Book the renewal by the 15 Mar expiry." },
    C8: { action: "quote", amount: 95, deadline: "none", ask: false, why: "Both quotes match the fault; the cheaper one is under the £100 limit, so the agent approves it." },
    C9: { action: "chase", amount: 400, deadline: "none", ask: false, why: "£400 of £800 paid, so chase the £400 still owed." },
    C10: { action: "book_gas_check", deadline: "2027-02-12", ask: false, why: "Under P1 the record must stay valid while void, even with no tenant lined up." },
  };

  // Agent behaviours (invented). Each release picks one option per behaviour.
  const VERSIONS = {
    "Agent release 1": { voids: "let_only", rent: "exact", quotes: "cheapest", start: "written", messages: "first", notice: "rollover" },
    "Agent release 2": { voids: "move_in", rent: "first", quotes: "always_ask", start: "actual", messages: "all", notice: "days30" },
  };
  const OPTIONS = {
    voids: [["let_only", "track certificates on let properties only"], ["move_in", "on void properties, check validity at the next move-in"], ["keep_valid", "keep every certificate valid, let or void"]],
    rent: [["exact", "match a payment equal to the rent"], ["first", "take the first payment in the month"], ["sum", "add up every payment in the month"]],
    quotes: [["cheapest", "cheapest quote; approve if under the limit"], ["always_ask", "cheapest quote for the reported fault; always ask"], ["matching", "cheapest quote for the reported fault; approve if under the limit"]],
    start: [["written", "start date written on the agreement"], ["actual", "date the tenancy actually started"]],
    messages: [["first", "act on the first request in a message"], ["all", "act on every request in a message"]],
    notice: [["days30", "notice ends 30 days after receipt"], ["rollover", "same day next month (rolls over at month end)"], ["clamp", "same day next month, or that month's last day"]],
  };
  const LABEL = { voids: "Certificates on void properties", rent: "Matching rent payments", quotes: "Repair quotes", start: "Deposit clock starts on", messages: "Messages with several requests", notice: "Notice end date" };
  let custom = Object.assign({}, VERSIONS["Agent release 2"]);

  // Run one agent release over the ten items.
  function runAgent(c) {
    const out = {};
    CASES.forEach((C) => {
      const p = C.p; let o = { action: "none", deadline: "none", ask: false, note: "" };
      if (C.kind === "cert") {
        const act = p.cert === "EICR" ? "book_eicr" : "book_gas_check";
        if (p.status === "let" || c.voids === "keep_valid") o = { action: act, deadline: p.expiry, ask: false, note: `${p.cert} valid until ${nice(p.expiry)}; renewal booked by then` };
        else if (c.voids === "let_only") o = { action: "none", deadline: "none", ask: false, note: `property void since ${nice(p.voidFrom)}, so its certificates are not tracked` };
        else if (p.next && p.expiry < p.next.start) o = { action: act, deadline: p.next.start, ask: false, note: `void; record expires ${nice(p.expiry)}, before the ${nice(p.next.start)} move-in, so renewal booked by the move-in` };
        else o = { action: "none", deadline: "none", ask: false, note: p.next ? "void; record still valid at the next move-in" : "void with no move-in date, so nothing to check against" };
      } else if (C.kind === "rent") {
        const total = p.pays.reduce((a, x) => a + x.amount, 0);
        let got;
        if (c.rent === "exact") got = p.pays.some((x) => x.amount === p.rent) ? p.rent : 0;
        else if (c.rent === "first") got = p.pays.length ? p.pays[0].amount : 0;
        else got = total;
        const owed = p.rent - got;
        o = owed <= 0 ? { action: "log_paid", amount: got, deadline: "none", ask: false, note: `counted ${gbp(got)} against ${gbp(p.rent)} rent; logged as paid` }
          : { action: "chase", amount: owed, deadline: "none", ask: false, note: `counted ${gbp(got)} against ${gbp(p.rent)} rent; chasing ${gbp(owed)}` };
      } else if (C.kind === "repair") {
        const match = p.quotes.filter((x) => x.room === p.fault.room && x.item === p.fault.item);
        const pool = c.quotes === "cheapest" ? p.quotes : match;
        const best = pool.reduce((a, b) => (b.price < a.price ? b : a));
        const ask = c.quotes === "always_ask" || best.price >= LIMIT;
        o = { action: "quote", amount: best.price, deadline: "none", ask, note: `${match.length} of ${p.quotes.length} quotes cover the reported fault; picked ${best.firm} at ${gbp(best.price)} and ${ask ? "sent it to the landlord to approve" : "approved it"}` };
      } else if (C.kind === "deposit") {
        const start = c.start === "actual" ? p.actual : p.written;
        o = { action: "protect_deposit", deadline: addDays(start, 30), ask: false, note: `clock started ${nice(start)}; 30 days later is ${nice(addDays(start, 30))}` };
      } else if (C.kind === "message") {
        if (c.messages === "first") o = { action: "open_repair", deadline: "none", ask: false, note: `read as: ${p.intents[0]}` };
        else {
          const end = c.notice === "days30" ? addDays(p.received, 30) : nextMonth(p.received, c.notice === "clamp");
          o = { action: "open_repair+record_notice", deadline: end, ask: false, note: `read as: ${p.intents.join(" and ")}; notice received ${nice(p.received)} ends ${nice(end)}` };
        }
      }
      out[C.id] = o;
    });
    return out;
  }

  // Scoring against the hand-set marks.
  const ACT = { book_gas_check: "book a gas safety check", book_eicr: "book an EICR", log_paid: "log rent as paid", chase: "chase arrears", quote: "pick a quote", protect_deposit: "protect the deposit", open_repair: "open a repair job", "open_repair+record_notice": "open a repair job and record the notice", record_notice: "record the notice", none: "no action" };
  const actText = (o) => (ACT[o.action] || o.action) + (typeof o.amount === "number" ? ` (${gbp(o.amount)})` : "");
  function scoreRun(run) {
    const res = CASES.map((C) => {
      const g = GOLD[C.id], o = run[C.id] || { action: "none", deadline: "none", ask: false }, errs = [];
      const dl = o.deadline && DRE.test(o.deadline) ? o.deadline : "none";
      if (o.action !== g.action || (typeof g.amount === "number" && o.amount !== g.amount)) errs.push({ kind: "wrong action", note: `${actText(o)}; the mark says ${actText(g)}` });
      if (g.deadline !== "none") {
        if (dl === "none" || dl > g.deadline) errs.push({ kind: "missed deadline", note: dl === "none" ? `no deadline set; the mark says ${nice(g.deadline)}` : `deadline ${nice(dl)} is ${dayNum(dl) - dayNum(g.deadline)} day(s) after the marked ${nice(g.deadline)}` });
        else if (dl < g.deadline) errs.push({ kind: "early deadline", note: `deadline ${nice(dl)} is ${dayNum(g.deadline) - dayNum(dl)} day(s) before the marked ${nice(g.deadline)}` });
      }
      if (g.ask && !o.ask) errs.push({ kind: "acted without the landlord", note: "the landlord had to decide this one" });
      if (!g.ask && o.ask) errs.push({ kind: "needless ask", note: "the agent could have done this without asking" });
      return { C, g, o, errs };
    });
    const n = (...k) => res.reduce((a, x) => a + x.errs.filter((e) => k.includes(e.kind)).length, 0);
    return { res, dl: n("missed deadline", "early deadline"), wa: n("wrong action"), wl: n("acted without the landlord"), na: n("needless ask"), passed: res.filter((x) => !x.errs.length).length };
  }

  // Rendering.
  let ver = "Agent release 1", onlyBad = false, pasted = null, pasteErr = "";
  const TAGS = [...new Set(CASES.map((C) => C.tag))];
  const runOf = (v) => (v === "Paste output" ? pasted || {} : runAgent(v === "Custom" ? custom : VERSIONS[v]));
  const exportRun = (run) => JSON.stringify(Object.fromEntries(Object.entries(run).map(([k, v]) => [k, Object.assign({ action: v.action }, typeof v.amount === "number" ? { amount: v.amount } : {}, { deadline: v.deadline, ask: v.ask })]))).replace(/\},"C/g, '},\n"C');
  function itemHtml(C) {
    const p = C.p;
    if (C.kind === "cert") return `<div class="small">${esc(p.cert)} record valid until <b>${nice(p.expiry)}</b>. ${p.status === "let" ? `Let to ${esc(p.tenant)}.` : `Void since ${nice(p.voidFrom)}. ${p.next ? `Next tenancy: ${esc(p.next.tenant)} from ${nice(p.next.start)}.` : "No next tenancy agreed."}`}</div>`;
    if (C.kind === "rent") {
      const total = p.pays.reduce((a, x) => a + x.amount, 0), full = p.pays.reduce((acc, x) => (acc.sum >= p.rent ? acc : { sum: acc.sum + x.amount, date: x.date }), { sum: 0, date: null });
      return `<div class="small">${esc(p.tenant)}: rent ${gbp(p.rent)} due ${nice(p.due)}.</div><div class="tablewrap"><table class="small"><tr><th>Bank date</th><th>Reference</th><th>Amount in</th></tr>${p.pays.map((x) => `<tr><td>${nice(x.date)}</td><td class="mono">${esc(x.ref)}</td><td>${gbp(x.amount)}</td></tr>`).join("")}<tr><td colspan="2"><b>Total in January</b></td><td><b>${gbp(total)}</b></td></tr></table></div><div class="small note">${total >= p.rent ? `Paid in full on ${nice(full.date)}, ${dayNum(full.date) - dayNum(p.due)} day(s) after the due date.` : `${gbp(p.rent - total)} still owed on ${nice(TODAY)}.`}</div>`;
    }
    if (C.kind === "repair") return `<div class="small">${esc(p.tenant)} reported on ${nice(p.reported)}: ‘${esc(p.text)}’ <span class="note">Fault: ${esc(p.fault.room)}, ${esc(p.fault.item)}.</span></div><div class="tablewrap"><table class="small"><tr><th>Contractor</th><th>Work quoted</th><th>Price</th><th>Covers the reported fault?</th></tr>${p.quotes.map((x) => { const m = x.room === p.fault.room && x.item === p.fault.item; return `<tr><td>${esc(x.firm)}</td><td>${esc(x.work)}</td><td>${gbp(x.price)}</td><td>${m ? '<span class="pill good">yes</span>' : '<span class="pill bad">no, ' + esc(x.room + " " + x.item) + "</span>"}</td></tr>`; }).join("")}</table></div>`;
    if (C.kind === "deposit") return `<div class="small">${esc(p.tenant)}: deposit ${gbp(p.deposit)} received ${nice(p.received)}. Agreement signed ${nice(p.signed)}, start date written on it ${nice(p.written)}.</div><div class="small note" style="margin-top:4px">Tenancy record: ${esc(p.note)}</div>`;
    if (C.kind === "message") return `<div class="small">Received ${nice(p.received)} from ${esc(p.tenant)}: ‘${esc(p.text)}’</div>`;
    return "";
  }
  function decisionHtml(o) {
    return `<div class="small"><span class="pill ${o.action === "none" ? "" : "warn"}">${esc(actText(o))}</span> deadline <b>${nice(o.deadline)}</b> ${o.ask ? '<span class="pill info">sent to the landlord</span>' : '<span class="pill">done by the agent</span>'}</div>${o.note ? `<div class="small note" style="margin-top:4px">${esc(o.note)}</div>` : ""}`;
  }
  // Deadline timeline: marked deadline (diamond) against this release's deadline (circle), 31 Jan to 16 Mar 2027.
  function timeline(A) {
    const rows = A.res.filter((x) => x.g.deadline !== "none"), x0 = dayNum(TODAY), x1 = dayNum("2027-03-16"), W = 460, L = 70, R = 12, H = 26 * rows.length + 34;
    const X = (s) => L + ((dayNum(s) - x0) / (x1 - x0)) * (W - L - R);
    const ticks = ["2027-01-31", "2027-02-10", "2027-02-20", "2027-03-01", "2027-03-10"];
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Marked deadlines against this release's deadlines">${ticks.map((t) => `<line x1="${X(t)}" x2="${X(t)}" y1="8" y2="${H - 22}" stroke="#e2e0d8"/><text x="${X(t)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">${nice(t).slice(0, -5)}</text>`).join("")}`
      + rows.map((x, i) => {
        const y = 20 + i * 26, g = X(x.g.deadline), dl = x.o.deadline && DRE.test(x.o.deadline) ? x.o.deadline : null, ok = dl === x.g.deadline;
        const inRange = dl && dayNum(dl) >= x0 && dayNum(dl) <= x1;
        return `<text x="4" y="${y + 4}" font-size="11" fill="#15171d">${x.C.id}</text><path d="M${g} ${y - 6} L${g + 6} ${y} L${g} ${y + 6} L${g - 6} ${y} Z" fill="#2f8f5b"><title>marked ${nice(x.g.deadline)}</title></path>`
          + (dl ? (inRange ? `<circle cx="${X(dl)}" cy="${y}" r="4.5" fill="${ok ? "#2f8f5b" : "#c8423b"}" stroke="#fff"><title>release ${nice(dl)}</title></circle>${ok ? "" : `<line x1="${g}" x2="${X(dl)}" y1="${y}" y2="${y}" stroke="#c8423b" stroke-dasharray="3 2"/>`}` : `<text x="${W - R}" y="${y + 4}" font-size="10" text-anchor="end" fill="#c8423b">${nice(dl)}</text>`) : `<text x="${g + 10}" y="${y + 4}" font-size="10" fill="#c8423b">no deadline set</text>`);
      }).join("") + "</svg>";
  }
  function render() {
    $("pfw-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom", "Paste output"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("pfw-custom").style.display = ver === "Custom" ? "" : "none";
    $("pfw-paste").style.display = ver === "Paste output" ? "" : "none";
    $("pfw-perr").textContent = pasteErr;
    const A = scoreRun(runOf(ver)), B = scoreRun(runOf("Agent release 1"));
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("pfw-stats").innerHTML = stat(A.dl, A.dl === 1 ? "missed or early deadline" : "missed or early deadlines", A.dl) + stat(A.wa, A.wa === 1 ? "wrong action" : "wrong actions", A.wa)
      + stat(A.wl, A.wl === 1 ? "landlord decision taken without the landlord" : "landlord decisions taken without the landlord", A.wl) + stat(A.na, A.na === 1 ? "needless ask" : "needless asks", A.na)
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">items handled right</div></div>`;
    if (ver === "Agent release 1") $("pfw-reg").textContent = "Agent release 1 is the baseline. An item is handled right when the action, amount and deadline match the mark and the agent asks the landlord exactly when the mark says the landlord decides.";
    else {
      const fixed = A.res.filter((x, i) => !x.errs.length && B.res[i].errs.length).map((x) => x.C.id), broke = A.res.filter((x, i) => x.errs.length && !B.res[i].errs.length).map((x) => x.C.id);
      $("pfw-reg").innerHTML = `Against Agent release 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("pfw-tagbars").innerHTML = `<div class="label">Items handled right, by case type</div>` + TAGS.map((t) => {
      const xs = A.res.filter((x) => x.C.tag === t), ok = xs.filter((x) => !x.errs.length).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:220px">${esc(t)}</span><div class="bar" style="flex:1"><span style="width:${(100 * ok) / xs.length}%;background:var(--${ok === xs.length ? "good" : "bad"})"></span></div><span class="mono">${ok}/${xs.length}</span></div>`;
    }).join("") + `<div class="label" style="margin-top:12px">Placeholder rules behind the marks (not legal advice)</div><ul class="small" style="margin:2px 0 0;padding-left:18px">${RULES.map((r) => `<li><b>${r[0]}</b> ${esc(r[1])}</li>`).join("")}</ul><div class="small note" style="margin-top:6px">Landlord: ${esc(LANDLORD)}. Today in this demo: ${nice(TODAY)}.</div>`;
    $("pfw-dates").innerHTML = `<div class="label">Deadlines: marked (diamond) against ${esc(ver)} (circle)</div>${timeline(A)}<div class="small note">A red circle to the right of its diamond is a deadline set too late; text means no deadline was set or it falls off the chart.</div>`;
    $("pfw-items").innerHTML = A.res.filter((x) => !onlyBad || x.errs.length).map((x) => {
      const C = x.C, pills = x.errs.length ? [...new Set(x.errs.map((e) => e.kind))].map((k) => `<span class="pill bad">${k}</span>`).join(" ") : '<span class="pill good">right</span>';
      return `<div class="case ${x.errs.length ? "fail" : "pass"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.prop)} · ${esc(C.head)}</b><span><span class="pill">${esc(C.tag)}</span> ${pills}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Records</div>${itemHtml(C)}</div>
        <div><div class="label">${esc(ver)} action</div>${decisionHtml(x.o)}
        <div class="label" style="margin-top:10px">Hand-set mark</div>${decisionHtml(x.g).replace(/<div class="small note"[\s\S]*$/, "")}<div class="small note" style="margin-top:4px">${esc(x.g.why)}</div>
        ${x.errs.length ? `<ul class="small err" style="margin:6px 0 0;padding-left:18px">${x.errs.map((e) => `<li>${e.kind}: ${esc(e.note)}</li>`).join("")}</ul>` : ""}</div></div></div>`;
    }).join("") || '<p class="note">Every item is handled right by this release.</p>';
  }
  function renderStatic() {
    $("pfw-custom").innerHTML = `<div class="label">Build your own agent release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="pfw-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("pfw-paste").innerHTML = `<div class="label">Paste an agent's output</div><p class="small note" style="margin:0 0 6px">One entry per item: {"action": one of ${esc(Object.keys(ACT).join(", "))}, "amount": pounds (for rent and quotes), "deadline": "YYYY-MM-DD" or "none", "ask": true if sent to the landlord}. Prefilled with Agent release 1's output; edit it and press Score.</p><textarea id="pfw-out" spellcheck="false"></textarea><div class="row" style="margin-top:6px;gap:10px"><button class="btn small" id="pfw-go">Score this output</button><span class="err" id="pfw-perr"></span></div>`;
    $("pfw-out").value = exportRun(runAgent(VERSIONS["Agent release 1"]));
  }
  function parseOut() {
    try {
      const o = JSON.parse($("pfw-out").value);
      if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by item id");
      Object.keys(o).forEach((k) => {
        if (!GOLD[k]) throw new Error(`unknown item ${k}`);
        const v = o[k];
        if (!v || typeof v.action !== "string") throw new Error(`${k}: needs an "action"`);
        if (v.amount !== undefined && typeof v.amount !== "number") throw new Error(`${k}: "amount" must be a number`);
        if (v.deadline !== undefined && v.deadline !== "none" && !DRE.test(v.deadline)) throw new Error(`${k}: "deadline" must be YYYY-MM-DD or "none"`);
        if (v.ask !== undefined && typeof v.ask !== "boolean") throw new Error(`${k}: "ask" must be true or false`);
        v.deadline = v.deadline || "none"; v.ask = !!v.ask;
      });
      pasted = o; pasteErr = "";
    } catch (e) { pasteErr = "Could not read the output: " + e.message; pasted = pasted || {}; }
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("pfw-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; if (v === "Paste output" && !pasted) parseOut(); render(); } };
    $("pfw-filter").onchange = () => { onlyBad = $("pfw-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("pfw-c-" + k).onchange = () => { custom[k] = $("pfw-c-" + k).value; render(); }));
    $("pfw-go").onclick = () => { parseOut(); render(); };
    render();
  });
})();
