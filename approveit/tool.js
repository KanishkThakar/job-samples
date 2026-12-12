/* Approval routing test set (demo). A small synthetic company with approval policies (thresholds, conditions,
   approvers on leave with or without a delegate, no self-approval), twelve requests that each hit an edge case,
   a reference router that works out the approver chain and the record each request must keep, and two synthetic
   releases (a rules engine and an AI-drafted workflow) produced by the same router with different mistakes,
   scored with the shared scorer. People, amounts and dates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const money = (n) => "€" + n.toLocaleString("en-US");
  // ---- people: name, role, manager ----
  const P = {
    asha: ["Asha R.", "Marketing specialist", "rhea"], rhea: ["Rhea T.", "Marketing lead, budget owner MKT", "omar"],
    ben: ["Ben K.", "Engineer", "jun"], jun: ["Jun H.", "Engineering manager, budget owner ENG", "omar"],
    kai: ["Kai L.", "IT security lead", "jun"], carla: ["Carla V.", "Operations coordinator", "ines"],
    ines: ["Ines P.", "Operations and procurement lead, budget owner OPS", "omar"], dana: ["Dana M.", "Finance controller", "omar"],
    felix: ["Felix W.", "Deputy controller", "dana"], noor: ["Noor A.", "Legal counsel", "omar"], omar: ["Omar S.", "CFO", "lars"], lars: ["Lars E.", "CEO", null],
  };
  const nm = (id) => P[id][0];
  const BUDGET = { MKT: "rhea", ENG: "jun", OPS: "ines" };
  const LEAVE = [
    { who: "dana", from: "2026-11-09", to: "2026-11-13", delegate: "felix" },
    { who: "jun", from: "2026-11-09", to: "2026-11-11", delegate: "ines" },
    { who: "rhea", from: "2026-11-16", to: "2026-11-20", delegate: null },
  ];
  const T = { controller: 10000, cfo: 50000, contractCfo: 25000, invoiceVar: 5 };
  const POLICY = [
    ["Purchase order", "1 requester's line manager · 2 procurement if the vendor is new · 3 budget owner of the cost centre · 4 IT security if the category is software · 5 finance controller if the amount is more than " + money(T.controller) + " · 6 CFO if more than " + money(T.cfo)],
    ["Invoice", "1 budget owner of the PO's cost centre · 2 finance controller if the invoice differs from its PO by more than " + T.invoiceVar + "% · 3 CFO if more than " + money(T.cfo) + " · an edit after any approval sends it back for re-approval"],
    ["Contract", "1 requester's line manager · 2 legal counsel · 3 CFO if the value is more than " + money(T.contractCfo)],
    ["Every workflow", "An approver on leave is replaced by their delegate, or by their own manager if there is no delegate · nobody approves their own request (the step goes to that person's manager) · a person already in the chain is not asked twice · the record keeps every submission, comment, attachment and change with its time"],
  ];
  // ---- requests: each hits an edge case ----
  const ev = (kind, at, note) => ({ kind, at, note });
  const R = (id, title, tags, req, why) => ({ id, title, tags, req, why });
  const CASES = [
    R("R1", "Small services PO", ["clean"], { type: "Purchase order", by: "asha", cc: "MKT", amount: 4800, cat: "services", newVendor: false, date: "2026-11-03", first: "10:20", events: [ev("submitted", "09:02")] }),
    R("R2", "PO at exactly the controller threshold", ["threshold boundary"], { type: "Purchase order", by: "asha", cc: "MKT", amount: 10000, cat: "services", newVendor: false, date: "2026-11-04", first: "11:00", events: [ev("submitted", "08:45"), ev("attachment", "08:45", "quote.pdf")] }, "The policy says more than €10,000, so €10,000 itself stays with the budget owner."),
    R("R3", "PO while the controller is on leave", ["approver on leave"], { type: "Purchase order", by: "asha", cc: "MKT", amount: 12500, cat: "services", newVendor: false, date: "2026-11-11", first: "13:30", events: [ev("submitted", "09:10"), ev("edit", "09:25", "amount 12,000 to 12,500"), ev("comment", "09:26", "added setup fee")] }, "Dana M. is on leave; Felix W. is her delegate. The edit came before any approval, so no re-approval."),
    R("R4", "PO while the budget owner is on leave with no delegate", ["approver on leave"], { type: "Purchase order", by: "asha", cc: "MKT", amount: 3200, cat: "services", newVendor: false, date: "2026-11-17", first: "15:00", events: [ev("submitted", "10:00")] }, "Rhea T. is both line manager and budget owner, is on leave and has no delegate, so both steps go to her manager."),
    R("R5", "Software from a new vendor", ["new vendor", "software"], { type: "Purchase order", by: "ben", cc: "ENG", amount: 8000, cat: "software", newVendor: true, date: "2026-11-05", first: "12:10", events: [ev("submitted", "09:30"), ev("attachment", "09:30", "vendor-form.pdf")] }, "A new vendor needs procurement; software needs IT security."),
    R("R6", "Budget owner buys from her own budget", ["self-approval"], { type: "Purchase order", by: "rhea", cc: "MKT", amount: 6000, cat: "services", newVendor: false, date: "2026-11-06", first: "14:00", events: [ev("submitted", "11:15")] }, "Rhea T. cannot approve her own request as budget owner."),
    R("R7", "Large PO over both thresholds", ["thresholds"], { type: "Purchase order", by: "carla", cc: "OPS", amount: 64000, cat: "equipment", newVendor: false, date: "2026-11-24", first: "10:05", events: [ev("submitted", "08:50"), ev("attachment", "08:50", "three-quotes.zip"), ev("comment", "11:40", "controller: confirm delivery date")] }),
    R("R8", "Invoice 7.1% above its PO", ["invoice variance"], { type: "Invoice", by: "carla", cc: "OPS", amount: 9000, po: 8400, date: "2026-11-25", first: "09:40", events: [ev("submitted", "09:00")] }, "€9,000 against a €8,400 PO is 7.1% over, above the 5% tolerance."),
    R("R9", "Invoice edited after it was approved", ["edited after approval", "invoice variance"], { type: "Invoice", by: "ben", cc: "ENG", amount: 15200, po: 15000, date: "2026-11-19", first: "11:00", events: [ev("submitted", "10:15"), ev("edit", "14:10", "amount 15,000 to 15,200")] }, "The amount changed after Jun H. approved it, so it must go back for approval and the record must show the change."),
    R("R10", "Contract with a document added later", ["contract", "late attachment"], { type: "Contract", by: "asha", cc: "MKT", amount: 30000, date: "2026-11-12", first: "15:20", events: [ev("submitted", "13:00"), ev("attachment", "13:00", "msa-draft.docx"), ev("attachment", "16:45", "msa-redline.docx"), ev("comment", "16:46", "legal: see redline")] }, "The redline added after approval started must still be in the record."),
    R("R11", "Large invoice while the budget owner is on leave", ["approver on leave", "thresholds"], { type: "Invoice", by: "asha", cc: "MKT", amount: 52000, po: 52000, date: "2026-11-18", first: "12:00", events: [ev("submitted", "09:05")] }, "Rhea T. is away with no delegate, so Omar S. takes her step and is not asked again as CFO."),
    R("R12", "Software PO with two approvers on leave", ["approver on leave", "software"], { type: "Purchase order", by: "ben", cc: "ENG", amount: 11000, cat: "software", newVendor: false, date: "2026-11-10", first: "16:00", events: [ev("submitted", "08:30")] }, "Jun H. (delegate Ines P.) and Dana M. (delegate Felix W.) are both away."),
  ];
  // ---- the router: opts switch individual rules on and off to produce the synthetic releases ----
  const RIGHT = { gte: false, leave: true, selfBlock: true, newVendorRule: true, logEditsAfterApproval: true, logLateAttachments: true };
  function onLeave(who, date) { return LEAVE.find((l) => l.who === who && date >= l.from && date <= l.to); }
  function resolve(who, r, o) {
    let cur = who, guard = 0;
    while (cur && guard++ < 6) {
      const l = o.leave && onLeave(cur, r.date);
      if (l) { cur = l.delegate && !onLeave(l.delegate, r.date) ? l.delegate : P[cur][2]; continue; }
      if (o.selfBlock && cur === r.by) { cur = P[cur][2]; continue; }
      return cur;
    }
    return cur;
  }
  const over = (a, t, o) => (o.gte ? a >= t : a > t);
  function route(r, o) {
    const steps = [];
    if (r.type === "Purchase order") {
      steps.push(P[r.by][2]);
      if (r.newVendor && o.newVendorRule) steps.push("ines");
      steps.push(BUDGET[r.cc]);
      if (r.cat === "software") steps.push("kai");
      if (over(r.amount, T.controller, o)) steps.push("dana");
      if (over(r.amount, T.cfo, o)) steps.push("omar");
    } else if (r.type === "Invoice") {
      steps.push(BUDGET[r.cc]);
      if (Math.abs(r.amount - r.po) / r.po * 100 > T.invoiceVar) steps.push("dana");
      if (over(r.amount, T.cfo, o)) steps.push("omar");
    } else {
      steps.push(P[r.by][2], "noor");
      if (over(r.amount, T.contractCfo, o)) steps.push("omar");
    }
    const chain = [];
    for (const s of steps) { const w = resolve(s, r, o); if (!chain.includes(w)) chain.push(w); }
    return chain;
  }
  function record(r, o) {
    return r.events.filter((e) => {
      if (e.kind === "edit" && e.at > r.first && !o.logEditsAfterApproval) return false;
      if (e.kind === "attachment" && e.at > r.events[0].at && !o.logLateAttachments) return false;
      return true;
    }).map((e) => `${e.kind}@${e.at}`);
  }
  const reapproval = (r, o) => r.type === "Invoice" && r.events.some((e) => e.kind === "edit" && e.at > r.first) && o.logEditsAfterApproval;
  const output = (r, o) => ({ chain: route(r, o).map(nm).join(" > "), record: record(r, o), reapproval: reapproval(r, o) });
  CASES.forEach((c) => (c.expected = output(c.req, RIGHT)));
  const release = (o) => Object.fromEntries(CASES.map((c) => [c.id, output(c.req, { ...RIGHT, ...o })]));
  const RELEASES = {
    // treats the threshold as "at least", ignores the leave calendar, and drops edits made after an approval
    "Rules engine v1 (synthetic)": release({ gte: true, leave: false, logEditsAfterApproval: false }),
    // fixes those, but the drafted workflow left out the new-vendor condition and the self-approval block, and drops late attachments
    "AI-drafted workflow (synthetic)": release({ newVendorRule: false, selfBlock: false, logLateAttachments: false }),
  };
  const FIELDS = [
    { key: "chain", label: "Approver chain, in order", type: "text", critical: true },
    { key: "record", label: "Record entries (kind@time)", type: "superset" },
    { key: "reapproval", label: "Sent back for re-approval", type: "bool", critical: true },
  ];
  const renderInput = (c) => { const r = c.req; const lv = LEAVE.filter((l) => r.date >= l.from && r.date <= l.to);
    return `<b>${esc(c.title)}</b><div class="small">${esc(r.type)} · ${esc(nm(r.by))} (${esc(P[r.by][1])}) · cost centre ${r.cc} · ${money(r.amount)}${r.po ? ` against PO ${money(r.po)}` : ""}${r.cat ? ` · ${r.cat}` : ""}${r.newVendor ? " · new vendor" : ""} · ${r.date}</div>
      <div class="small mono">${r.events.map((e) => `${e.at} ${e.kind}${e.note ? " (" + esc(e.note) + ")" : ""}`).join(" · ")} · first approval ${r.first}</div>${lv.length ? `<div class="small note">On leave that day: ${lv.map((l) => `${esc(nm(l.who))}${l.delegate ? ", delegate " + esc(nm(l.delegate)) : ", no delegate"}`).join("; ")}</div>` : ""}`; };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ap-policy").innerHTML = `<div class="tablewrap"><table><tr><th>Workflow</th><th>Routing rule</th></tr>${POLICY.map(([w, r]) => `<tr><td><b>${esc(w)}</b></td><td class="small">${esc(r)}</td></tr>`).join("")}</table></div>
      <div class="grid2" style="margin-top:12px"><div class="card"><div class="label">People and managers</div>${Object.keys(P).map((k) => `<div class="small"><b>${esc(nm(k))}</b> ${esc(P[k][1])}${P[k][2] ? ` · reports to ${esc(nm(P[k][2]))}` : ""}</div>`).join("")}</div>
      <div class="card"><div class="label">Leave calendar</div>${LEAVE.map((l) => `<div class="small"><b>${esc(nm(l.who))}</b> ${l.from} to ${l.to} · ${l.delegate ? "delegate " + esc(nm(l.delegate)) : "no delegate"}</div>`).join("")}<div class="note" style="margin-top:8px">The expected chain for each request is computed from these rules by the reference router in tool.js, not typed by hand.</div></div></div>`;
    ReleaseScorer.mount({
      mount: "ap-scorer", slug: "approveit-routing", cases: CASES, fields: FIELDS, releases: RELEASES, renderInput,
      criticalLabel: "Wrong chain or missed re-approval", criticalNote: "A request that reaches the wrong people, or an edited invoice that is not sent back, is an audit finding.",
    });
  });
})();
