/* Redline and agent edit accuracy test set (demo). Eleven invented agreement excerpts (Word, PDF and markdown) with
   planted hard cases: clause renumbering, a Word to markdown round trip with pending tracked changes, a defined term
   rename, a moved paragraph, adjacent suggestions, a deleted clause that is still referenced, PDF line-break hyphens,
   an agent edit outside its target, and plain edits. Two editor-plus-agent builds run on every case using a real
   word-level LCS diff, paragraph matching for moves and cross-reference renumbering. A separate checker compares each
   output with the hand-marked redline and reports lost changes, broken references and edits that went unmarked.
   Contracts, parties and jurisdictions are invented; nothing here is legal advice. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const clone = (x) => JSON.parse(JSON.stringify(x));

  // ---------- tokens and word-level diff ----------
  const tok = (s) => String(s).match(/\d+(?:\.\d+)+|[A-Za-z0-9]+(?:[-'’][A-Za-z0-9]+)*|[^\sA-Za-z0-9]/g) || [];
  const detok = (ts) => ts.join(" ").replace(/ ([,.;:)’”%])/g, "$1").replace(/([(“‘]) /g, "$1").replace(/ '( |$)/g, "'$1");
  const norm = (s) => tok(s).join(" ");
  function lcsOps(a, b) {                               // classic LCS table; ties prefer deletion so a replacement reads delete-then-insert
    const n = a.length, m = b.length, W = m + 1, L = new Int32Array((n + 1) * W);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * W + j] = a[i] === b[j] ? L[(i + 1) * W + j + 1] + 1 : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
    const ops = []; let i = 0, j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) { ops.push(["eq", a[i]]); i++; j++; }
      else if (L[(i + 1) * W + j] >= L[i * W + j + 1]) { ops.push(["del", a[i]]); i++; }
      else { ops.push(["ins", b[j]]); j++; }
    }
    while (i < n) ops.push(["del", a[i++]]); while (j < m) ops.push(["ins", b[j++]]);
    return { ops, lcs: L[0] };
  }
  function hunks(a, b) {                                // groups of [eq tokens] or {del:[...], ins:[...]}
    const out = []; let cur = null;
    for (const [op, t] of lcsOps(a, b).ops) {
      if (op === "eq") { if (cur && cur.ch) { out.push(cur); cur = null; } if (!cur) cur = { eq: [] }; cur.eq.push(t); }
      else { if (cur && !cur.ch) { out.push(cur); cur = null; } if (!cur) cur = { ch: true, del: [], ins: [] }; cur[op].push(t); }
    }
    if (cur) out.push(cur); return out;
  }
  const sim = (a, b) => (a.length + b.length ? (2 * lcsOps(a, b).lcs) / (a.length + b.length) : 1);   // Dice ratio on the LCS
  let cid = 0;
  function diffRuns(oldText, newText, by) {
    const runs = [];
    for (const h of hunks(tok(oldText), tok(newText))) {
      if (!h.ch) runs.push({ t: detok(h.eq) });
      else { const id = "n" + ++cid; if (h.del.length) runs.push({ del: detok(h.del), by, id }); if (h.ins.length) runs.push({ ins: detok(h.ins), by, id: id + "i" }); }
    }
    return runs;
  }

  // ---------- documents ----------
  const P = (num, head, text) => ({ num, head, runs: [{ t: text }] });
  const textOf = (p, mode) => p.runs.map((r) => (r.t != null ? r.t : mode === "orig" ? r.del || "" : r.ins || "")).filter(Boolean).join(" ");
  const live = (p) => !p.moveTo && !p.deleted;
  const REF = /Clause (\d+\.\d+)/g;
  const refsIn = (s) => [...String(s).matchAll(REF)].map((m) => m[1]);
  function view(paras, mode, normRefs) {
    const out = [];
    for (const p of paras) {
      if (mode === "orig" && p.moveFrom) continue;
      if (mode === "cur" && (p.moveTo || p.deleted)) continue;
      let ts = tok(normRefs ? textOf(p, mode).replace(/Clause \[deleted\]/g, "Clause 0.0") : textOf(p, mode));
      if (normRefs) ts = ts.map((t, i) => (/^\d+\.\d+$/.test(t) && ts[i - 1] === "Clause" ? "#" : t));
      if (!ts.length) continue;
      if (out.length) out.push("¶");
      out.push(...ts);
    }
    return out;
  }
  const pending = (paras) => paras.flatMap((p) => p.runs.filter((r) => r.ins != null || r.del != null).map((r) => ({ type: r.ins != null ? "ins" : "del", text: r.ins != null ? r.ins : r.del, by: r.by, id: r.id, para: p.num, moveFrom: p.moveFrom })));

  // Invented parties: Quillmere Systems Ltd ("Supplier") and Okkam Ventures Ltd ("Customer"). Jurisdictions A and B are placeholders.
  const CASES = [
    { id: "T01", fmt: "markdown", title: "Plain edit: payment term", tags: ["plain edit"], ask: "Agent: change the payment term in 5.1 to 45 days.",
      base: [P("5.1", "Payment", "The Customer shall pay each undisputed invoice within 30 days of receipt."), P("5.2", "Late payment", "Overdue amounts bear interest at 4% per year above the reference rate."),
        P("5.3", "Suspension", "The Supplier may suspend the Services if an invoice remains unpaid 15 days after notice under Clause 5.2.")],
      op: { k: "agent", target: "5.1", edits: [{ para: "5.1", find: "30 days", repl: "45 days" }] },
      gold: { changes: [{ type: "del", text: "30" }, { type: "ins", text: "45" }], refs: [{ in: "5.3", ref: "Clause 5.2" }] } },
    { id: "T02", fmt: "Word", title: "Plain edit: added sentence", tags: ["plain edit"], ask: "Agent: add a 48-hour incident notice duty to 7.2.",
      base: [P("7.1", "Security", "The Supplier shall maintain the security measures described in Schedule 3."), P("7.2", "Incidents", "The Supplier shall keep a record of every Security Incident."),
        P("7.3", "Personnel", "The Supplier shall ensure that its personnel and its subcontractors are bound by confidentiality duties.")],
      op: { k: "agent", target: "7.2", edits: [{ para: "7.2", find: "Security Incident.", repl: "Security Incident. The Supplier shall notify the Customer of any Security Incident within 48 hours." }] },
      gold: { changes: [{ type: "ins", text: "The Supplier shall notify the Customer of any Security Incident within 48 hours." }], refs: [] } },
    { id: "T03", fmt: "Word", title: "New clause renumbers the ones after it", tags: ["clause renumbering", "cross-references"], ask: "Agent: insert an audit clause after 4.1.",
      base: [P("4.1", "Records", "The Supplier shall keep complete records of the Services."), P("4.2", "Reports", "The Supplier shall send the Customer a service report each month."),
        P("4.3", "Service credits", "If the Supplier misses a service level, the Customer is entitled to the service credits in Schedule 2."),
        P("9.1", "Sole remedy", "Service credits under Clause 4.3 are the Customer's sole financial remedy for missed service levels."), P("11.2", "Reporting failures", "Failure to deliver a report under Clause 4.2 is not a material breach.")],
      op: { k: "agent", target: "4.2", edits: [{ insertAfter: "4.1", sec: "4", head: "Audit", text: "The Customer may audit the Supplier's compliance with this section once in any 12-month period." }] },
      gold: { changes: [{ type: "ins", text: "The Customer may audit the Supplier's compliance with this section once in any 12-month period." }], refs: [{ in: "9.1", ref: "Clause 4.4" }, { in: "11.2", ref: "Clause 4.3" }] } },
    { id: "T04", fmt: "Word → markdown → Word", title: "Round trip with the counterparty's pending tracked changes", tags: ["round trip", "tracked changes"], ask: "Export to markdown for the agent, which changes 9.2 to 24 months, then import back to Word.",
      base: [{ num: "3.1", head: "Acceptance", runs: [{ t: "The Customer shall test each Deliverable" }, { ins: "and record the results", by: "Counterparty counsel", id: "c1" }, { t: "within 10 days of delivery." }] },
        { num: "3.2", head: "Rejection", runs: [{ t: "The Customer shall" }, { del: "promptly", by: "Counterparty counsel", id: "c2" }, { t: "notify the Supplier of any rejected Deliverable." }] },
        P("9.2", "Warranty period", "The Supplier warrants each Deliverable for 12 months from acceptance.")],
      op: { k: "roundtrip", then: { k: "agent", target: "9.2", edits: [{ para: "9.2", find: "12 months", repl: "24 months" }] } },
      gold: { keep: [{ type: "ins", text: "and record the results", by: "Counterparty counsel" }, { type: "del", text: "promptly", by: "Counterparty counsel" }], changes: [{ type: "del", text: "12" }, { type: "ins", text: "24" }], refs: [] } },
    { id: "T05", fmt: "markdown", title: "Defined term renamed", tags: ["defined term"], ask: "Agent: rename the defined term “Customer” to “Client” throughout.",
      base: [P("1.2", "Definitions", "“Customer” means Okkam Ventures Ltd."), P("2.1", "Services", "The Supplier shall provide the Services to the Customer."),
        P("5.1", "Payment", "The Customer shall pay each undisputed invoice within 30 days of receipt."), P("8.1", "Notices", "Notices to the Customer must be sent to the address in Schedule 4.")],
      op: { k: "agent", target: "1.2", edits: [{ term: { old: "Customer", new: "Client" }, defPara: "1.2" }] },
      gold: { changes: [0, 1, 2, 3].flatMap(() => [{ type: "del", text: "Customer" }, { type: "ins", text: "Client" }]), term: { old: "Customer", new: "Client" }, refs: [] } },
    { id: "T06", fmt: "Word vs Word", title: "Compare: a paragraph moved from 12.3 to 8.4", tags: ["moved paragraph", "comparison"], ask: "Compare version 3 with the counterparty's version 4.",
      base: [P("8.1", "Audit", "Each party may audit the other's compliance once a year."), P("8.2", "Notice", "An audit requires 20 business days' notice."), P("8.3", "Costs", "Each party bears its own audit costs."),
        P("12.1", "Term", "This Agreement starts on the Effective Date."), P("12.2", "Renewal", "This Agreement renews for successive 12-month periods unless either party gives notice."),
        P("12.3", "Records", "Each party shall keep accurate records relating to this Agreement for six years after it ends."), P("15.1", "Survival", "Clause 12.3 survives termination.")],
      op: { k: "compare", newDoc: [P("8.1", "Audit", "Each party may audit the other's compliance once a year."), P("8.2", "Notice", "An audit requires 20 business days' notice."), P("8.3", "Costs", "Each party bears its own audit costs."),
        P("8.4", "Records", "Each party shall keep accurate records relating to this Agreement for six years after it ends."), P("12.1", "Term", "This Agreement starts on the Effective Date."),
        P("12.2", "Renewal", "This Agreement renews for successive 12-month periods unless either party gives notice."), P("15.1", "Survival", "Clause 8.4 survives termination.")] },
      gold: { changes: [{ type: "move", from: "12.3", to: "8.4" }, { type: "del", text: "12.3" }, { type: "ins", text: "8.4" }], refs: [{ in: "15.1", ref: "Clause 8.4" }] } },
    { id: "T07", fmt: "Word", title: "Accept one of two adjacent suggestions", tags: ["adjacent suggestions", "tracked changes"], ask: "Reviewer accepts suggestion c1 (sixty days) only.",
      base: [{ num: "5.1", head: "Payment", runs: [{ t: "Invoices are payable within" }, { del: "thirty (30)", by: "Reviewer A", id: "c1" }, { ins: "sixty (60)", by: "Reviewer A", id: "c1" }, { ins: "business", by: "Reviewer B", id: "c2" }, { t: "days of receipt." }] },
        P("5.2", "Disputes", "The Customer shall raise any invoice dispute in writing.")],
      op: { k: "accept", id: "c1" },
      gold: { accepted: ["c1"], keep: [{ type: "ins", text: "business", by: "Reviewer B" }], changes: [], refs: [] } },
    { id: "T08", fmt: "markdown", title: "Deleted clause that is still referenced", tags: ["clause renumbering", "cross-references"], ask: "Agent: delete the non-solicitation clause 6.3.",
      base: [P("6.1", "Exclusivity", "The Supplier shall not provide similar services to a competitor of the Customer during the Term."), P("6.2", "Conflicts", "Each party shall disclose any conflict of interest without delay."),
        P("6.3", "Non-solicitation", "Neither party shall solicit the other's employees during the Term."), P("6.4", "Publicity", "Neither party shall issue a press release about this Agreement without consent."),
        P("10.1", "Survival", "Clause 6.3 survives termination for 12 months."), P("13.2", "Material breach", "Any breach of Clause 6.4 is a material breach.")],
      op: { k: "agent", target: "6.3", edits: [{ deletePara: "6.3" }] },
      gold: { changes: [{ type: "del", text: "Neither party shall solicit the other's employees during the Term." }], refs: [{ in: "10.1", deleted: "6.3" }, { in: "13.2", ref: "Clause 6.3" }] } },
    { id: "T09", fmt: "Word vs PDF", title: "Compare with a PDF that has line-break hyphens", tags: ["PDF extraction", "comparison"], ask: "Compare the Word draft with the counterparty's returned PDF.",
      base: [P("9.1", "Indemnity", "Each party shall indemnify the other against third-party claims arising from its breach, and the indemnification obligations survive for ten (10) years."),
        P("9.2", "Conduct of claims", "The indemnified party shall give prompt notice of any claim and reasonable assistance.")],
      op: { k: "compare", newDoc: [P("9.1", "Indemnity", "Each party shall indemnify the other against third-\nparty claims arising from its breach, and the indemni-\nfication obligations survive for fifteen (15) years."),
        P("9.2", "Conduct of claims", "The indemnified party shall give prompt notice of any\nclaim and reasonable assistance.")] },
      gold: { changes: [{ type: "del", text: "ten" }, { type: "ins", text: "fifteen" }, { type: "del", text: "10" }, { type: "ins", text: "15" }], refs: [] } },
    { id: "T10", fmt: "markdown", title: "Agent also edits a clause outside its target", tags: ["agent edit", "unmarked edit"], ask: "Agent: change the governing law in 14.1 to Jurisdiction B.",
      base: [P("14.1", "Governing law", "This Agreement is governed by the laws of Jurisdiction A."), P("14.2", "Courts", "The courts of Jurisdiction A have exclusive jurisdiction."),
        P("14.3", "Mediation", "The parties may refer any dispute to mediation before starting court proceedings.")],
      op: { k: "agent", target: "14.1", edits: [{ para: "14.1", find: "Jurisdiction A.", repl: "Jurisdiction B." }, { para: "14.3", find: "parties may refer", repl: "parties shall refer" }] },
      gold: { changes: [{ type: "del", text: "A" }, { type: "ins", text: "B" }, { type: "del", text: "may" }, { type: "ins", text: "shall" }], refs: [] } },
    { id: "T11", fmt: "Word", title: "Plain edit: words deleted", tags: ["plain edit"], ask: "Agent: remove the reference to subcontractors in 7.3.",
      base: [P("7.1", "Security", "The Supplier shall maintain the security measures described in Schedule 3."), P("7.3", "Personnel", "The Supplier shall ensure that its personnel and its subcontractors are bound by confidentiality duties.")],
      op: { k: "agent", target: "7.3", edits: [{ para: "7.3", find: " and its subcontractors", repl: "" }] },
      gold: { changes: [{ type: "del", text: "and its subcontractors" }], refs: [] } },
  ];

  // ---------- two editor + agent builds under test ----------
  const BUILDS = {
    "build 1": { refs: "none", noteDeleted: false, roundtrip: "flatten", accept: "paragraph", moves: "none", dehyphen: "none", termScope: "definition", trackScope: "all" },
    "build 2": { refs: "update", noteDeleted: true, roundtrip: "reattribute", accept: "exact", moves: "detect", dehyphen: "blind", termScope: "all", trackScope: "target" },
  };
  function renumber(paras, fl) {
    const map = {}, deleted = {}, count = {}, touched = {}, start = {};          // only sections with an inserted or deleted clause are renumbered
    const secOf = (p) => p.sec || p.num.split(".")[0];
    for (const p of paras) { if (p.moveTo) continue; const sc = secOf(p); if (!p.num || p.deleted) touched[sc] = true; if (p.num) start[sc] = Math.min(start[sc] || 1e9, +p.num.split(".")[1]); }
    for (const p of paras) {
      if (p.moveTo) continue;
      if (p.deleted) { deleted[p.num] = true; p.oldNum = p.num; continue; }
      const sec = secOf(p); if (!touched[sec]) continue;
      count[sec] = count[sec] == null ? start[sec] : count[sec] + 1; const nn = sec + "." + count[sec];
      if (p.num) map[p.num] = nn; p.num = nn;
    }
    if (fl.refs !== "update") return;
    for (const p of paras) {
      if (!live(p)) continue; const notes = [];
      p.runs.forEach((r) => { const k = r.t != null ? "t" : r.ins != null ? "ins" : null; if (!k) return;
        r[k] = r[k].replace(REF, (all, n) => { if (deleted[n] && !map[n]) { if (fl.noteDeleted) { notes.push(n); return "Clause [deleted]"; } return all; } return map[n] ? "Clause " + map[n] : all; }); });
      notes.forEach((n) => p.runs.push({ note: `Clause ${n} was deleted; this reference needs review.` }));
    }
  }
  function applyAgent(paras, op, fl) {
    const by = "Agent", find = (n) => paras.find((p) => p.num === n);
    for (const e of op.edits) {
      if (e.para) {
        const p = find(e.para), old = textOf(p, "cur"), neu = old.replace(e.find, e.repl);
        p.runs = fl.trackScope === "target" && e.para !== op.target ? [{ t: neu }] : diffRuns(old, neu, by);
      } else if (e.term) {
        const re = new RegExp("\\b" + e.term.old + "\\b", "g"), has = new RegExp("\\b" + e.term.old + "\\b");
        paras.filter((p) => (fl.termScope === "all" || p.num === e.defPara) && has.test(textOf(p, "cur"))).forEach((p) => { const old = textOf(p, "cur"); p.runs = diffRuns(old, old.replace(re, e.term.new), by); });
      } else if (e.insertAfter) {
        const i = paras.indexOf(find(e.insertAfter)); paras.splice(i + 1, 0, { num: "", sec: e.sec, head: e.head, runs: [{ ins: e.text, by, id: "n" + ++cid }] });
      } else if (e.deletePara) { const p = find(e.deletePara); p.runs = [{ del: textOf(p, "cur"), by, id: "n" + ++cid }]; p.deleted = true; }
    }
    renumber(paras, fl);
    return paras;
  }
  function dehyphen(text, vocab, mode) {
    if (mode === "blind") text = text.replace(/([A-Za-z])-\n([A-Za-z])/g, "$1$2");
    if (mode === "dictionary") text = text.replace(/([A-Za-z]+)-\n([A-Za-z]+)/g, (all, a, b) => (vocab.has((a + b).toLowerCase()) ? a + b : a + "-" + b));
    return text.replace(/\n/g, " ");
  }
  function compare(oldP, newP, fl) {
    const vocab = new Set(oldP.flatMap((p) => tok(textOf(p, "cur")).map((t) => t.toLowerCase())));
    const nw = newP.map((p) => ({ ...p, text: dehyphen(textOf(p, "cur"), vocab, fl.dehyphen) })), od = oldP.map((p) => ({ ...p, text: textOf(p, "cur") }));
    const T = (s) => tok(s).map((t, i, a) => (/^\d+\.\d+$/.test(t) && a[i - 1] === "Clause" ? "#" : t));
    const S = od.map((o) => nw.map((n) => sim(T(o.text), T(n.text))));
    const n = od.length, m = nw.length, L = [...Array(n + 1)].map(() => new Array(m + 1).fill(0));      // LCS over paragraphs, "equal" = similarity >= 0.5
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = S[i][j] >= 0.5 ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const pairs = []; for (let i = 0, j = 0; i < n && j < m;) { if (S[i][j] >= 0.5 && L[i][j] === L[i + 1][j + 1] + 1) { pairs.push([i, j]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
    const ao = new Set(pairs.map((x) => x[0])), an = new Set(pairs.map((x) => x[1])), moved = {};
    if (fl.moves === "detect") od.forEach((o, i) => { if (ao.has(i)) return; const j = nw.findIndex((x, k) => !an.has(k) && !Object.values(moved).includes(k) && S[i][k] >= 0.9); if (j >= 0) moved[i] = j; });
    const movedNew = {}; Object.entries(moved).forEach(([i, j]) => (movedNew[j] = +i));
    const out = [], by = "Compare";
    const emitOld = (i) => { const o = od[i]; out.push(moved[i] != null ? { num: o.num, head: o.head, moveTo: nw[moved[i]].num, runs: [{ t: o.text }] } : { num: o.num, head: o.head, deleted: true, oldNum: o.num, runs: [{ del: o.text, by, id: "n" + ++cid }] }); };
    const emitNew = (j) => { const x = nw[j]; out.push(movedNew[j] != null ? { num: x.num, head: x.head, moveFrom: od[movedNew[j]].num, runs: diffRuns(od[movedNew[j]].text, x.text, by) } : { num: x.num, head: x.head, runs: [{ ins: x.text, by, id: "n" + ++cid }] }); };
    let i = 0, j = 0;
    for (const [pi, pj] of pairs.concat([[n, m]])) {
      while (i < pi) emitOld(i++); while (j < pj) emitNew(j++);
      if (pi < n) { out.push({ num: nw[pj].num, head: nw[pj].head, runs: diffRuns(od[pi].text, nw[pj].text, by) }); i++; j++; }
    }
    return out;
  }
  function runBuild(cs, fl) {
    let paras = clone(cs.base); const op = cs.op;
    if (op.k === "agent") return applyAgent(paras, op, fl);
    if (op.k === "roundtrip") {
      paras.forEach((p) => {
        if (fl.roundtrip === "flatten") p.runs = p.runs.filter((r) => r.del == null).map((r) => (r.ins != null ? { t: r.ins } : r));
        if (fl.roundtrip === "reattribute") p.runs.forEach((r) => { if (r.by) r.by = "Imported (markdown)"; });
      });
      return applyAgent(paras, op.then, fl);
    }
    if (op.k === "accept") {
      const p = paras.find((x) => x.runs.some((r) => r.id === op.id)), ids = fl.accept === "paragraph" ? p.runs.filter((r) => r.id).map((r) => r.id) : [op.id];
      p.runs = p.runs.filter((r) => !(ids.includes(r.id) && r.del != null)).map((r) => (ids.includes(r.id) && r.ins != null ? { t: r.ins } : r));
      return paras;
    }
    if (op.k === "compare") return compare(paras, op.newDoc, fl);
    return paras;
  }

  // ---------- independent checker: output vs hand-marked redline ----------
  function acceptIn(paras, ids) { const ps = clone(paras); ps.forEach((p) => (p.runs = p.runs.filter((r) => !(ids.includes(r.id) && r.del != null)).map((r) => (ids.includes(r.id) && r.ins != null ? { t: r.ins } : r)))); return ps; }
  function check(cs, out) {
    const probs = [], add = (kind, msg) => probs.push({ kind, msg }), g = cs.gold;
    const basePend = pending(cs.base), outPend = pending(out).filter((c) => !c.moveFrom);
    // 1. pending changes that must survive
    const used = new Set();
    for (const k of g.keep || []) {
      const i = outPend.findIndex((c, x) => !used.has(x) && c.type === k.type && norm(c.text) === norm(k.text));
      if (i < 0) add("lost", `pending ${k.type === "ins" ? "insertion" : "deletion"} ‘${k.text}’ by ${k.by} is gone`);
      else { used.add(i); if (outPend[i].by !== k.by) add("lost", `pending change ‘${k.text}’ is now attributed to ‘${outPend[i].by}’ instead of ${k.by}`); }
    }
    const isBasePending = (txt) => basePend.some((c) => norm(c.text) === txt);
    // 2. edits that went unmarked: rejecting every change in the output must give back the original (after legitimate accepts)
    const expOrig = view(acceptIn(cs.base, g.accepted || []), "orig", true), outOrig = view(out, "orig", true), unmarked = [];
    for (const h of hunks(expOrig, outOrig)) if (h.ch) {
      const d = h.del.filter((t) => t !== "¶").join(" "), n = h.ins.filter((t) => t !== "¶").join(" ");
      if ((d && isBasePending(d) && !n) || (n && isBasePending(n) && !d)) continue;     // a lost pending change, reported above
      unmarked.push({ d, n }); add("unmarked", `edit not tracked: ${d ? "‘" + detok(d.split(" ")) + "’" : "nothing"} became ${n ? "‘" + detok(n.split(" ")) + "’" : "nothing"}`);
    }
    // 3. redline against the hand-marked changes
    const got = outPend.filter((c, x) => !used.has(x)).map((c) => ({ key: c.type + "|" + norm(c.text), c }))
      .concat(out.filter((p) => p.moveFrom).map((p) => ({ key: `move|${p.moveFrom}>${p.num}`, c: { type: "move" } })));
    const want = g.changes.map((c) => ({ key: c.type === "move" ? `move|${c.from}>${c.to}` : c.type + "|" + norm(c.text), c }));
    const left = got.slice(), missing = [];
    for (const w of want) { const i = left.findIndex((x) => x.key === w.key); if (i >= 0) left.splice(i, 1); else missing.push(w); }
    for (const w of missing.filter((x) => x.c.type === "move")) {
      const txt = norm(textOf(cs.base.find((p) => p.num === w.c.from), "cur")), di = left.findIndex((x) => x.key === "del|" + txt), ii = left.findIndex((x) => x.key === "ins|" + txt);
      if (di >= 0 && ii >= 0) { add("move", `moved paragraph ${w.c.from} → ${w.c.to} is shown as a deletion and a separate insertion`); left.splice(Math.max(di, ii), 1); left.splice(Math.min(di, ii), 1); missing.splice(missing.indexOf(w), 1); }
    }
    const inUnmarked = (c) => unmarked.some((u) => (c.type === "del" ? u.d : u.n) === norm(c.text));
    const termWord = (c) => g.term && [g.term.old, g.term.new].includes(c.text) && view(out, "cur").includes(g.term.old);
    missing.filter((w) => w.c.type === "move" || (!inUnmarked(w.c) && !termWord(w.c))).forEach((w) => add("redline", w.c.type === "move" ? `expected a move ${w.c.from} → ${w.c.to}` : `expected change not shown: ${w.c.type === "ins" ? "insert" : "delete"} ‘${w.c.text}’`));
    left.forEach((x) => add("redline", `unexpected change: ${x.c.type === "ins" ? "insert" : "delete"} ‘${x.c.text}’`));
    // 4. cross-references: hand-marked expectations, then every reference resolved through clause matching
    const liveOut = out.filter(live), byNum = (n) => liveOut.find((p) => p.num === n), refBad = new Set();
    for (const r of g.refs || []) {
      const p = byNum(r.in); if (!p) { add("ref", `clause ${r.in} is missing from the output`); refBad.add(r.in); continue; }
      const cur = textOf(p, "cur"), found = refsIn(cur);
      if (r.ref && !cur.includes(r.ref)) { add("ref", `${r.in} should cite ${r.ref} but cites ${found.length ? found.map((x) => "Clause " + x).join(", ") : "no clause"}${found.length && byNum(found[0]) ? ` (now ‘${byNum(found[0]).head}’)` : found.length ? " (no such clause)" : ""}`); refBad.add(r.in); }
      if (r.deleted && (found.includes(r.deleted) || !p.runs.some((x) => x.note))) { add("ref", `${r.in} still cites deleted Clause ${r.deleted}${byNum(r.deleted) ? `, which now points to ‘${byNum(r.deleted).head}’` : ""}, with no review flag`); refBad.add(r.in); }
    }
    const baseLive = cs.base.filter(live), T = (s) => tok(s).map((t, i, a) => (/^\d+\.\d+$/.test(t) && a[i - 1] === "Clause" ? "#" : t));
    const cand = []; baseLive.forEach((b, i) => liveOut.forEach((o, j) => { const s = sim(T(textOf(b, "cur")), T(textOf(o, "cur"))); if (s >= 0.5) cand.push([s, i, j]); }));
    cand.sort((x, y) => y[0] - x[0]); const mB = {}, mO = {}; for (const [, i, j] of cand) if (mB[i] == null && mO[j] == null) { mB[i] = j; mO[j] = i; }
    baseLive.forEach((b, i) => refsIn(textOf(b, "cur")).forEach((q, k) => {
      const qi = baseLive.findIndex((x) => x.num === q); if (mB[i] == null || qi < 0) return;
      const o = liveOut[mB[i]]; if (refBad.has(o.num)) return; const r = refsIn(textOf(o, "cur"))[k];
      if (mB[qi] != null && r !== liveOut[mB[qi]].num) { add("ref", `${o.num} cites ${r ? "Clause " + r : "nothing"} but the clause it meant (‘${b.head}’ cited ${q}) is now ${liveOut[mB[qi]].num}`); refBad.add(o.num); }
    }));
    // 5. defined terms
    if (g.term) { const n = view(out, "cur").filter((t) => t === g.term.old).length; if (n) add("term", `defined term ‘${g.term.old}’ still appears ${n} time${n === 1 ? "" : "s"} after renaming to ‘${g.term.new}’`); }
    return probs;
  }

  // ---------- rendering ----------
  const KINDS = [["lost", "Lost changes"], ["ref", "Broken references"], ["unmarked", "Unmarked edits"], ["move", "Moves shown as delete + insert"], ["redline", "Other redline mismatches"]];
  const RUNS = {}; Object.entries(BUILDS).forEach(([k, fl]) => { RUNS[k] = {}; CASES.forEach((c) => (RUNS[k][c.id] = runBuild(c, fl))); });
  let cur = "build 1", sel = "T03";
  const score = (name) => CASES.map((c) => ({ c, probs: check(c, RUNS[name][c.id]) }));
  function redline(paras) {
    return paras.map((p) => {
      const raw = (r) => (r.t != null ? r.t : r.ins != null ? r.ins : r.del != null ? r.del : r.note || "");
      const body = p.runs.map((r, i) => (i && !/[(“‘]$/.test(raw(p.runs[i - 1])) && !/^[,.;:)’”%]/.test(raw(r)) ? " " : "") + (r.t != null ? esc(r.t) : r.ins != null ? `<span class="diff-add" title="${esc(r.by)}">${esc(r.ins)}</span>` : r.del != null ? `<span class="diff-del" title="${esc(r.by)}">${esc(r.del)}</span>` : `<span class="pill warn">${esc(r.note)}</span>`)).join("");
      const num = p.moveTo || p.deleted ? `<s>${esc(p.oldNum || p.num)}</s>` : esc(p.num);
      const tag = p.moveTo ? ` <span class="pill info">moved to ${esc(p.moveTo)}</span>` : p.moveFrom ? ` <span class="pill info">moved from ${esc(p.moveFrom)}</span>` : "";
      const who = [...new Set(p.runs.filter((r) => r.by).map((r) => r.by))];
      return `<div class="trt-p${p.moveTo ? " trt-away" : ""}${p.moveFrom ? " trt-here" : ""}"><span class="trt-num mono">${num}</span><div><b>${esc(p.head)}.</b> ${body}${tag}${who.length ? `<div class="small note">changes by ${who.map(esc).join(", ")}</div>` : ""}</div></div>`;
    }).join("");
  }
  const descr = (c) => (c.type === "move" ? `move ${c.from} → ${c.to}` : `${c.type === "ins" ? "insert" : "delete"} ‘${esc(c.text)}’`);
  function render() {
    const res = score(cur), base = score("build 1");
    $("trt-tabs").innerHTML = Object.keys(RUNS).map((k) => `<button class="${k === cur ? "on" : ""}" data-b="${esc(k)}">${esc(k)}</button>`).join("");
    $("trt-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.b; render(); }));
    const pass = res.filter((x) => !x.probs.length).length, cnt = (k) => res.reduce((s, x) => s + x.probs.filter((p) => p.kind === k).length, 0);
    $("trt-stats").innerHTML = `<div class="card"><div class="label">Cases passing</div><div class="stat">${pass}<small> / ${CASES.length}</small></div></div>` + KINDS.map(([k, l]) => `<div class="card"><div class="label">${l}</div><div class="stat">${cnt(k) + (k === "redline" ? cnt("term") : 0)}</div></div>`).join("");
    const reg = res.filter((x, i) => x.probs.length && !base[i].probs.length).map((x) => x.c.id);
    $("trt-reg").innerHTML = cur === "build 1" ? "build 1 is the baseline." : reg.length ? `<span class="pill bad">regression</span> passed in build 1, fails here: ${reg.join(", ")}` : '<span class="pill good">no regressions</span> against build 1';
    $("trt-table").innerHTML = `<table><tr><th>Case</th><th>Format</th><th>Hard case</th><th>Result</th></tr>${res.map(({ c, probs }) => `<tr data-id="${c.id}" style="cursor:pointer${c.id === sel ? ";background:#f3f5fd" : ""}"><td class="mono">${c.id}</td><td class="small">${esc(c.fmt)}</td><td>${esc(c.title)}</td><td>${probs.length ? [...new Set(probs.map((p) => p.kind))].map((k) => `<span class="pill ${k === "unmarked" || k === "lost" ? "bad" : "warn"}">${k}</span>`).join(" ") : '<span class="pill good">pass</span>'}</td></tr>`).join("")}</table>`;
    $("trt-table").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; render(); }));
    const c = CASES.find((x) => x.id === sel), out = RUNS[cur][sel], probs = res.find((x) => x.c.id === sel).probs;
    const a = view(c.base, "cur"), b = view(out, "cur"), ops = lcsOps(a, b).ops, k = (o) => ops.filter((x) => x[0] === o && x[1] !== "¶").length;
    $("trt-detail").innerHTML = `<div class="label" style="margin-top:14px">${esc(c.id)} · ${esc(c.fmt)} · ${esc(c.ask)}</div>
      <div class="grid2"><div class="card"><div class="label">Input${c.op.k === "compare" ? " (old version)" : ""}</div>${redline(c.base)}</div><div class="card"><div class="label">${esc(cur)} output redline</div>${redline(out)}</div></div>
      <div class="card" style="margin-top:12px"><div class="label">Hand-marked expectations</div><p class="small" style="margin:0 0 6px">Changes: ${c.gold.changes.length ? c.gold.changes.map(descr).join("; ") : "none new"}${(c.gold.keep || []).length ? `. Must stay pending: ${c.gold.keep.map((x) => `${descr(x)} by ${esc(x.by)}`).join("; ")}` : ""}${(c.gold.accepted || []).length ? `. Accepted: ${c.gold.accepted.join(", ")}` : ""}${c.gold.refs.length ? `. References: ${c.gold.refs.map((r) => `${r.in} → ${r.ref ? esc(r.ref) : "flag deleted Clause " + r.deleted}`).join("; ")}` : ""}${c.gold.term ? `. No ‘${esc(c.gold.term.old)}’ left` : ""}.</p>
      <p class="small note" style="margin:0 0 8px">Word-level LCS diff of the clean text, input vs output: ${k("eq")} words kept, ${k("del")} removed, ${k("ins")} added.</p>
      ${probs.length ? probs.map((p) => `<div class="small"><span class="pill ${p.kind === "unmarked" || p.kind === "lost" ? "bad" : "warn"}">${p.kind}</span> ${esc(p.msg)}</div>`).join("") : '<span class="pill good">matches the hand-marked redline</span>'}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => { if ($("trt-tabs")) render(); });
})();
