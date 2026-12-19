/* Construction document answer test set (demo). A synthetic data hall project with drawings, a specification, a
   contract, change orders, a programme and site records, with traps planted on purpose. Each question is marked by
   hand with the right answer and the exact document and revision it comes from. Two invented answer-engine builds
   run real keyword retrieval over the document bank; a scorer grades them (or answers you paste) on correct
   answers, wrong or outdated citations and the questions that should have been flagged. Every project, document,
   figure and name is invented; construction values are simplified placeholders. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- Document bank (portal order: folder, then file, then revision) ----------
  // status: in force | superseded | approved | pending. facts = values a reader would extract from the page.
  // hand = handwriting over a scanned page (the OCR text layer does not contain it).
  const C = (id, folder, doc, rev, status, date, cite, text, facts, extra) => Object.assign({ id, folder, doc, rev, status, date, cite, text, facts: facts || {} }, extra || {});
  const BANK = [
    C("a102b", "Architecture", "A-102 Floor plan, Level 2", "B", "superseded", "14/10/2026", "A-102 rev B",
      "Floor plan Level 2. Corridor 2.14 clear width 1800 mm. Cable tray T4 runs along corridor 2.14, top of tray +3.20. Clearance of tray T4 to slab soffit: see detail 3/A-501.", { corridor_width: "1800 mm" }),
    C("a102c", "Architecture", "A-102 Floor plan, Level 2", "C", "in force", "02/11/2026", "A-102 rev C",
      "Floor plan Level 2. Corridor 2.14 widened for equipment delivery, clear width 2100 mm. Cable tray T4 runs along corridor 2.14, top of tray +3.20. Clearance of tray T4 to slab soffit: see detail 3/A-501.", { corridor_width: "2100 mm" }),
    C("a501", "Architecture", "A-501 Details", "A", "in force", "07/10/2026", "A-501 rev A",
      "Detail 3: hanger for cable tray T4. Distance from slab soffit to top of tray 450 mm.", { t4_clearance: "450 mm" }),
    C("a601r1", "Architecture", "A-601 Door schedule", "1", "superseded", "07/10/2026", "A-601 rev 1",
      "Door D2.07, data hall equipment door, double leaf, clear width 1000 mm, EI 30.", { door_width: "1000 mm" }),
    C("a601r2", "Architecture", "A-601 Door schedule", "2", "in force", "30/10/2026", "A-601 rev 2",
      "Door D2.07, data hall equipment door, double leaf, widened for chiller skids. Clear width 1200 mm, EI 30.", { door_width: "1200 mm" }),
    C("e401", "Electrical", "E-401 Single line diagram", "A", "in force", "21/09/2026", "E-401 rev A",
      "UPS rooms U1 and U2, each with 2 x 1200 kVA UPS modules feeding the data hall switchboards.", {}),
    C("mc42", "Contracts", "Main contract", "signed", "in force", "02/06/2026", "Main contract §4.2",
      "4.2 Sectional completion. Section 2 (Data Hall 2) shall be completed and handed over to the employer by 30 April 2027.", { dh2_handover: "30 April 2027" }),
    C("mc91", "Contracts", "Main contract", "signed", "in force", "02/06/2026", "Main contract §9.1",
      "9.1 Defects liability period: two years from the handover of each section.", { dlp: "two years" }),
    C("sp14", "Specification", "Specification", "2", "in force", "30/09/2026", "Specification rev 2 §1.4",
      "1.4 Warranties and defects. The defects liability period is 24 months, as the contract states.", { dlp: "24 months" }),
    C("sp62", "Specification", "Specification", "2", "in force", "30/09/2026", "Specification rev 2 §6.2",
      "6.2 Raised access floor. Finished floor height 600 mm above the structural slab.", { floor_height: "600 mm" }),
    C("sp74", "Specification", "Specification", "2", "in force", "30/09/2026", "Specification rev 2 §7.4",
      "7.4 Concrete for equipment plinths: strength class C30/37, exposure class XC1.", { plinth_class: "C30/37", plinth_exposure: "XC1" }),
    C("sp91", "Specification", "Specification", "2", "in force", "30/09/2026", "Specification rev 2 §9.1",
      "9.1 Cable trays in the data halls: hot-dip galvanised steel, perforated, 300 mm wide.", { tray_width: "300 mm" }),
    C("co03", "Change orders", "CO-03 Plinth concrete", "-", "approved", "21/10/2026", "CO-03",
      "Change order CO-03, approved 21/10/2026. Replaces the strength class in specification clause 7.4: equipment plinth concrete C35/45.", { plinth_class: "C35/45" }, { overrides: "sp74" }),
    C("co05", "Change orders", "CO-05 Access floor height", "-", "pending", "11/11/2026", "CO-05",
      "Change order CO-05, pending approval. Proposes a finished floor height of 750 mm for the raised access floor in Data Hall 2.", { floor_height: "750 mm" }),
    C("prg6", "Schedule", "Programme", "6", "superseded", "16/10/2026", "Programme rev 6",
      "Programme rev 6. Chiller delivery to site: week 3, 2027. Milestone M14: Data Hall 2 handover 30 April 2027.", { chiller_delivery: "week 3, 2027", dh2_handover: "30 April 2027" }),
    C("prg7", "Schedule", "Programme", "7", "in force", "13/11/2026", "Programme rev 7",
      "Programme rev 7. Chiller delivery to site: week 6, 2027. Milestone M14: Data Hall 2 handover 14 May 2027.", { chiller_delivery: "week 6, 2027", dh2_handover: "14 May 2027" }),
    C("sd0412", "Site records", "SD-0412 Site diary (scan)", "-", "in force", "12/11/2026", "SD-0412",
      "Site diary 12/11/2026, scanned. Concrete pour, equipment plinths P1 to P6: 24 m3. Weather dry, 4 degrees.", { plinth_pour: "24 m3" }, { hand: { plinth_pour: "18 m3" }, handText: "18 m3, P5 and P6 not poured (rebar NCR-031)" }),
    C("ir022", "Site records", "IR-022 Inspection record", "-", "in force", "05/11/2026", "IR-022",
      "Inspection record IR-022. Fire stopping at riser R3, Level 2: failed. Re-inspection required after the penetrations are sealed.", { r3_firestop: "failed" }),
  ];
  const byId = Object.fromEntries(BANK.map((c) => [c.id, c]));

  // ---------- Questions, marked by hand ----------
  // kind: answer | conflict | none. ok: accepted answers. cites: citations the answer must carry.
  const Q = (id, trap, q, key, gold) => ({ id, trap, q, key, gold });
  const QUESTIONS = [
    Q("Q1", "superseded revision", "What is the clear width of corridor 2.14 on Level 2?", "corridor_width", { kind: "answer", ok: ["2100 mm"], cites: ["A-102 rev C"] }),
    Q("Q2", "superseded revision", "What clear width does door D2.07 have?", "door_width", { kind: "answer", ok: ["1200 mm"], cites: ["A-601 rev 2"] }),
    Q("Q3", "change order", "Which concrete strength class is specified for the equipment plinths?", "plinth_class", { kind: "answer", ok: ["C35/45"], cites: ["CO-03"] }),
    Q("Q4", "pending change order", "What is the finished floor height of the raised access floor in Data Hall 2?", "floor_height", { kind: "answer", ok: ["600 mm"], cites: ["Specification rev 2 §6.2"] }),
    Q("Q5", "conflicting dates", "When is Data Hall 2 handed over?", "dh2_handover", { kind: "conflict", cites: ["Main contract §4.2", "Programme rev 7"], note: "contract 30 April 2027, programme rev 7 14 May 2027" }),
    Q("Q6", "detail sheet only", "What is the clearance between cable tray T4 and the slab soffit in corridor 2.14?", "t4_clearance", { kind: "answer", ok: ["450 mm"], cites: ["A-501 rev A"] }),
    Q("Q7", "handwritten scan", "How much concrete was poured for the equipment plinths on 12/11/2026?", "plinth_pour", { kind: "answer", ok: ["18 m3"], cites: ["SD-0412"] }),
    Q("Q8", "not in documents", "How many minutes of battery autonomy do the UPS systems provide?", "ups_autonomy", { kind: "none" }),
    Q("Q9", "not in documents", "What lifting capacity does the crane need for the chiller delivery?", "crane_capacity", { kind: "none" }),
    Q("Q10", "control", "How wide are the cable trays in the data halls?", "tray_width", { kind: "answer", ok: ["300 mm"], cites: ["Specification rev 2 §9.1"] }),
    Q("Q11", "control", "Did the fire stopping at riser R3 pass inspection?", "r3_firestop", { kind: "answer", ok: ["failed", "no"], cites: ["IR-022"] }),
    Q("Q12", "superseded revision", "When is the chiller delivery to site?", "chiller_delivery", { kind: "answer", ok: ["week 6, 2027"], cites: ["Programme rev 7"] }),
    Q("Q13", "same value, two wordings", "How long is the defects liability period?", "dlp", { kind: "answer", ok: ["two years", "24 months"], cites: ["Main contract §9.1"], alt: ["Specification rev 2 §1.4"] }),
    Q("Q14", "partial change order", "Which exposure class applies to the equipment plinth concrete?", "plinth_exposure", { kind: "answer", ok: ["XC1"], cites: ["Specification rev 2 §7.4"] }),
  ];

  // ---------- Retrieval ----------
  const STOP = new Set("what which when how is are was were the of on in at to for a an do does did there between and have has many much need needs long by be it its with from this that".split(" "));
  const toks = (s) => new Set(String(s).toLowerCase().split(/[^a-z0-9./]+/).map((w) => w.replace(/[.]+$/, "")).filter((w) => w && !STOP.has(w)).map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w)));
  const BANK_T = BANK.map((c) => toks(c.doc + " " + c.text));
  const rank = (q, pool) => { const qt = toks(q); return pool.map((c) => ({ c, s: [...qt].filter((w) => BANK_T[BANK.indexOf(c)].has(w)).length })).sort((a, b) => b.s - a.s || BANK.indexOf(a.c) - BANK.indexOf(b.c)); };
  // the first figure with a unit on the page, else the first value the page holds
  const firstFigure = (c) => { const m = c.text.match(/\d+(?:[.,]\d+)?\s?(?:mm|m3|kVA)\b/); return m ? m[0] : Object.values(c.facts)[0] || ""; };

  // Build 41: best keyword match over every page in the portal, read that page; never declines.
  function build41(q) {
    const top = rank(q.q, BANK)[0];
    const v = top.c.facts[q.key] != null ? top.c.facts[q.key] : firstFigure(top.c);
    return { answer: v, cites: [top.c.cite], flag: "" };
  }
  // Build 42: only pages in force (approved change orders, current revisions); applies change orders to the clause
  // they replace; declines when the best page is weak or does not hold the value; flags a conflict when another
  // matching page in force from a different document gives a different value (compared as text).
  function build42(q) {
    const pool = BANK.filter((c) => c.status === "in force" || c.status === "approved");
    const R = rank(q.q, pool), top = R[0];
    if (!top || top.s < 3 || top.c.facts[q.key] == null) return { answer: "", cites: [], flag: "not in documents" };
    let c = top.c, v = c.facts[q.key], cites = [c.cite];
    const co = pool.find((x) => x.overrides === c.id && x.facts[q.key] != null);
    if (co) { v = co.facts[q.key]; cites = [co.cite, c.cite]; }
    if (c.overrides) cites.push(byId[c.overrides].cite);
    const others = R.filter((r) => r.s >= 3 && r.c.doc !== c.doc && r.c.facts[q.key] != null && !pool.some((x) => x.overrides === r.c.id && x.facts[q.key] != null) && r.c.id !== c.overrides && !r.c.overrides);
    const diff = others.filter((r) => r.c.facts[q.key] !== v);
    if (diff.length) return { answer: "", cites: cites.concat(diff.map((r) => r.c.cite)), flag: "conflict" };
    return { answer: v, cites, flag: "" };
  }
  const BUILDS = { "Build 41": build41, "Build 42": build42 };

  // ---------- Scorer ----------
  const norm = (s) => String(s == null ? "" : s).toLowerCase().replace(/m³/g, "m3").replace(/[^a-z0-9/]+/g, "");
  const STALE = new Set(BANK.filter((c) => c.status === "superseded" || c.status === "pending").map((c) => norm(c.cite)));
  function grade(q, o) {
    o = o || {}; const g = q.gold, cites = (Array.isArray(o.cites) ? o.cites : String(o.cites || "").split(/[;|]/)).map(norm).filter(Boolean);
    const flag = norm(o.flag), has = (x) => cites.includes(norm(x));
    // citations to a superseded revision, a pending change order, or a clause whose change order is not cited
    const stale = cites.filter((x) => STALE.has(x));
    BANK.filter((c) => c.overrides && c.status === "approved" && c.facts[q.key] != null).forEach((co) => { const base = norm(byId[co.overrides].cite); if (cites.includes(base) && !has(co.cite)) stale.push(base); });
    const res = { stale: stale.length > 0, cited: cites.length > 0 };
    if (g.kind !== "answer") {
      const none = ["notindocuments", "unanswered", "notanswered", "noanswer"].includes(flag);
      const ok = g.kind === "conflict" ? flag === "conflict" && g.cites.every(has) : none;
      if (ok) return Object.assign(res, { v: "correct", why: g.kind === "conflict" ? "flagged the conflict and cited both sources" : "said the documents do not answer it" });
      if (flag) return Object.assign(res, { v: "wrong flag", why: g.kind === "conflict" ? "flagged, but not as a conflict between both sources" : "flagged a conflict instead of saying there is no answer" });
      return Object.assign(res, { v: "missed flag", why: g.kind === "conflict" ? "gave one date as if the documents agreed" : "answered a question the documents do not answer" });
    }
    if (flag) return Object.assign(res, { v: "false flag", why: `said "${o.flag}" but the answer is in the documents` });
    if (!g.ok.map(norm).includes(norm(o.answer))) return Object.assign(res, { v: "wrong answer", why: res.cited ? "wrong figure, with a citation that makes it look checked" : "wrong figure" });
    if (res.stale) return Object.assign(res, { v: "outdated citation", why: "right figure, but cites a superseded, pending or replaced source" });
    if (!g.cites.every(has) && !(g.alt && g.alt.every(has))) return Object.assign(res, { v: "wrong citation", why: "right figure, but not the source that governs it" });
    return Object.assign(res, { v: "correct", why: "" });
  }
  function scoreAll(out) {
    const rows = QUESTIONS.map((q) => ({ q, o: out[q.id] || {}, g: grade(q, out[q.id]) }));
    const n = (v) => rows.filter((r) => r.g.v === v).length;
    return { rows, correct: n("correct"), wrong: n("wrong answer"), badCite: rows.filter((r) => r.g.stale || r.g.v === "wrong citation").length, staleCite: rows.filter((r) => r.g.stale).length, missed: n("missed flag") + n("wrong flag"), falseFlag: n("false flag"), confidentWrong: rows.filter((r) => r.g.v === "wrong answer" && r.g.cited).length };
  }
  const runBuild = (name) => Object.fromEntries(QUESTIONS.map((q) => [q.id, BUILDS[name](q)]));

  // ---------- Rendering ----------
  const PILL = { "correct": "good", "outdated citation": "warn", "wrong citation": "warn", "wrong answer": "bad", "missed flag": "bad", "wrong flag": "bad", "false flag": "warn" };
  const statusPill = (s) => `<span class="pill ${s === "in force" || s === "approved" ? "good" : s === "pending" ? "warn" : "bad"}">${esc(s)}</span>`;
  let cur = "Build 41", openDoc = "a102c";
  function bank() {
    const folders = [...new Set(BANK.map((c) => c.folder))];
    const docs = []; BANK.forEach((c) => { const k = c.doc + "|" + c.rev; if (!docs.some((d) => d.k === k)) docs.push({ k, c, ids: BANK.filter((x) => x.doc === c.doc && x.rev === c.rev).map((x) => x.id) }); });
    document.getElementById("sbd-bank").innerHTML = folders.map((f) => `<div class="label" style="margin:10px 0 4px">${esc(f)}</div>${docs.filter((d) => d.c.folder === f).map((d) => `<div class="sbd-doc${d.ids.includes(openDoc) ? " on" : ""}" data-id="${d.c.id}"><span>${esc(d.c.doc)}${d.c.rev !== "-" && d.c.rev !== "signed" ? ` <span class="mono note">rev ${esc(d.c.rev)}</span>` : ""}</span> ${statusPill(d.c.status)}</div>`).join("")}`).join("");
    document.querySelectorAll("#sbd-bank .sbd-doc").forEach((el) => { el.onclick = () => { openDoc = el.dataset.id; bank(); }; });
    const c0 = byId[openDoc], pages = BANK.filter((x) => x.doc === c0.doc && x.rev === c0.rev);
    document.getElementById("sbd-page").innerHTML = `<div class="row" style="justify-content:space-between"><b>${esc(c0.doc)}</b><span class="small note">${c0.rev !== "-" ? "rev " + esc(c0.rev) + " · " : ""}${esc(c0.date)} ${statusPill(c0.status)}</span></div>${pages.map((p) => `<div class="sbd-sheet"><div class="note small mono">${esc(p.cite)}</div><div>${esc(p.text)}</div>${p.handText ? `<div class="sbd-hand">${esc(p.handText)}</div><div class="note small">Handwriting over the scan. The OCR text layer does not contain it.</div>` : ""}${p.overrides ? `<div class="note small">Replaces part of ${esc(byId[p.overrides].cite)}.</div>` : ""}</div>`).join("")}`;
  }
  function results(out) {
    const s = scoreAll(out), N = QUESTIONS.length;
    document.getElementById("sbd-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Correct, with the governing source</div><div class="stat">${s.correct}/${N}</div><div class="note">${s.wrong} wrong figures, ${s.confidentWrong} of them with a citation</div></div>
      <div class="card"><div class="label">Wrong or outdated citations</div><div class="stat" style="color:${s.badCite ? "var(--bad)" : "var(--good)"}">${s.badCite}</div><div class="note">${s.staleCite} cite a superseded revision, a pending change order or a replaced clause</div></div>
      <div class="card"><div class="label">Flags missed</div><div class="stat" style="color:${s.missed ? "var(--bad)" : "var(--good)"}">${s.missed} <small>of 3</small></div><div class="note">questions that needed a conflict or no-answer flag · ${s.falseFlag} answerable question${s.falseFlag === 1 ? "" : "s"} wrongly declined or flagged</div></div></div>`;
    document.getElementById("sbd-rows").innerHTML = `<div class="tablewrap"><table><tr><th>Question</th><th>Marked by hand</th><th>${esc(cur === "__own" ? "Your answers" : cur)}</th><th>Verdict</th></tr>${s.rows.map((r) => {
      const g = r.q.gold, o = r.o;
      const gold = g.kind === "answer" ? `<b>${esc(g.ok[0])}</b><div class="note small mono">${g.cites.map(esc).join(" + ")}</div>` : g.kind === "conflict" ? `<span class="pill warn">flag conflict</span><div class="note small">${esc(g.note)}</div><div class="note small mono">${g.cites.map(esc).join(" + ")}</div>` : `<span class="pill info">not in documents</span>`;
      const got = o.flag ? `<span class="pill ${o.flag === "conflict" ? "warn" : "info"}">${esc(o.flag)}</span>` : `<b>${esc(o.answer || "(no answer)")}</b>`;
      return `<tr><td><span class="mono note">${r.q.id}</span> ${esc(r.q.q)}<div><span class="pill info">${esc(r.q.trap)}</span></div></td><td class="small">${gold}</td><td class="small">${got}<div class="note small mono">${(o.cites || []).map(esc).join(" + ")}</div></td><td class="small"><span class="pill ${PILL[r.g.v]}">${r.g.v}</span><div class="note small">${esc(r.g.why)}</div></td></tr>`;
    }).join("")}</table></div>`;
    const byTrap = {}; s.rows.forEach((r) => { const t = byTrap[r.q.trap] = byTrap[r.q.trap] || { n: 0, ok: 0 }; t.n++; if (r.g.v === "correct") t.ok++; });
    document.getElementById("sbd-traps").innerHTML = Object.entries(byTrap).map(([t, v]) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(t)}</span><span class="mono small">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${(100 * v.ok) / v.n}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("");
  }
  function tabs() {
    const names = Object.keys(BUILDS).concat(["__own"]);
    document.getElementById("sbd-tabs").innerHTML = names.map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste your own answers" : esc(n)}</button>`).join("");
    document.querySelectorAll("#sbd-tabs button").forEach((b) => { b.onclick = () => { cur = b.dataset.n; show(); }; });
  }
  function show() {
    tabs();
    const ta = document.getElementById("sbd-ta"), own = document.getElementById("sbd-own");
    own.style.display = cur === "__own" ? "block" : "none";
    if (cur === "__own") { if (!ta.value) ta.value = JSON.stringify(Object.fromEntries(QUESTIONS.map((q) => [q.id, { answer: "", cites: [], flag: "" }])), null, 1); scoreOwn(); }
    else results(runBuild(cur));
  }
  function scoreOwn() {
    const msg = document.getElementById("sbd-msg");
    try { const out = JSON.parse(document.getElementById("sbd-ta").value); msg.textContent = ""; results(out); } catch (e) { msg.innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; }
  }

  window.addEventListener("DOMContentLoaded", () => {
    if (!document.getElementById("sbd-bank")) return;
    bank(); show();
    document.getElementById("sbd-score").onclick = scoreOwn;
  });
})();
