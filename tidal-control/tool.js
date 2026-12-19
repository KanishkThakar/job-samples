/* Cross-framework control mapping test set (demo). Synthetic controls, policies and compliance questions for an
   invented company, each marked by hand with the requirements and clauses it should point to, plus a reference
   checker that knows how ISO 27001:2022 Annex A, SOC 2, NIS2, DORA and GDPR references are numbered. Two synthetic
   mapping/assistant versions are scored on correct references, wrong or invented clauses, overstated coverage and
   cases that should go to a person. Veldmark and Kestovia, their laws, Kelvarro and every control are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---- Reference catalogue. Numbering ranges are the public structure of each text; titles only for clauses used here.
  const ISO22 = { 5: 37, 6: 8, 7: 14, 8: 34 }; // ISO/IEC 27001:2022 Annex A: 93 controls in four themes
  const ISO_T = { "5.12": "Classification of information", "5.13": "Labelling of information", "5.16": "Identity management", "5.18": "Access rights",
    "5.19": "Information security in supplier relationships", "5.22": "Monitoring, review and change management of supplier services", "5.24": "Incident management planning and preparation",
    "8.2": "Privileged access rights", "8.5": "Secure authentication", "8.13": "Information backup", "8.15": "Logging", "8.16": "Monitoring activities", "8.25": "Secure development life cycle", "8.28": "Secure coding" };
  // 2013 Annex A number -> 2022 number (only the ones this demo meets)
  const CROSS = { "9.2.1": "5.16", "9.2.2": "5.18", "9.2.3": "8.2", "8.2.1": "5.12", "8.2.2": "5.13", "12.3.1": "8.13", "12.4.1": "8.15", "14.2.1": "8.25", "15.1.1": "5.19", "16.1.1": "5.24", "9.4.2": "8.5" };
  const SOC = { CC: { 1: 5, 2: 3, 3: 4, 4: 2, 5: 3, 6: 8, 7: 5, 8: 1, 9: 2 }, A: { 1: 3 }, C: { 1: 2 }, PI: { 1: 5 } };
  const SOC_T = { "CC6.1": "Logical access security", "CC8.1": "Change management", "A1.2": "Backup and recovery infrastructure" };
  const NIS2_21 = { a: "risk analysis and information system security policies", b: "incident handling", c: "business continuity, backup management, disaster recovery, crisis management", d: "supply chain security", e: "security in acquisition, development and maintenance", f: "assessing effectiveness of measures", g: "cyber hygiene and training", h: "cryptography", i: "HR security, access control, asset management", j: "multi-factor or continuous authentication" };
  const NIS2_T = { 3: "Essential and important entities", 20: "Governance", 21: "Cybersecurity risk-management measures", 23: "Reporting obligations" };
  const DORA_T = { 11: "Response and recovery", 12: "Backup, restoration and recovery", 19: "Reporting of major ICT-related incidents", 28: "ICT third-party risk: general principles (incl. register of information)", 30: "Key contractual provisions" };
  const GDPR_T = { 32: "Security of processing", 33: "Breach notification to the supervisory authority" };
  // Two fictional national transpositions of NIS2 (invented for this demo)
  const FICT = { "VM-CSA": { 4: "Entity classification", 9: "Registration with the national authority", 14: "Incident reporting, incl. a status update every 7 days while open", 21: "Supervision" },
    "KS-NCA": { 3: "Scope", 8: "Incident reporting, same deadlines as the directive", 12: "Penalties" } };

  // Parse one reference into a canonical key and a verdict: ok | old (2013 numbering) | invented | unknown
  function parseRef(raw) {
    const s = String(raw || "").trim().replace(/\s+/g, " ");
    let m = s.match(/^ISO ?27001(?::(\d{4}))? (?:Annex )?A?\.?([\d.]+)$/i);
    if (m) {
      const ed = m[1] || "2022", parts = m[2].split(".").filter(Boolean);
      if (ed === "2013" || parts.length === 3) { const to = CROSS[parts.join(".")]; return { key: s, kind: "old", note: `2013-style number${to ? `; in the 2022 Annex A this is A.${to} ${ISO_T[to] || ""}` : ""}` }; }
      if (parts.length === 2 && ISO22[+parts[0]] && +parts[1] >= 1 && +parts[1] <= ISO22[+parts[0]]) { const k = parts.join("."); return { key: "ISO27001:2022 A." + k, kind: "ok", note: ISO_T[k] || "valid Annex A number" }; }
      return { key: s, kind: "invented", note: "no such control in ISO 27001:2022 Annex A" };
    }
    m = s.match(/^SOC ?2 (CC|A|C|PI) ?(\d+)\.(\d+)$/i);
    if (m) { const f = m[1].toUpperCase(), a = +m[2], b = +m[3], k = `${f}${a}.${b}`; return SOC[f][a] && b >= 1 && b <= SOC[f][a] ? { key: "SOC2 " + k, kind: "ok", note: SOC_T[k] || "valid criterion" } : { key: s, kind: "invented", note: "no such Trust Services Criterion" }; }
    m = s.match(/^NIS ?2 Art\.? ?(\d+)((?:\(\w+\))*)$/i);
    if (m) {
      const n = +m[1], sub = m[2].toLowerCase();
      if (n < 1 || n > 46) return { key: s, kind: "invented", note: "NIS2 has 46 articles" };
      if (n === 21 && sub) { const x = sub.match(/^\((\d)\)(?:\(([a-z])\))?$/); if (!x || +x[1] > 5 || (x[2] && (+x[1] !== 2 || !NIS2_21[x[2]]))) return { key: s, kind: "invented", note: "Art. 21(2) runs from (a) to (j)" }; return { key: "NIS2 Art.21" + sub, kind: "ok", note: x[2] ? NIS2_21[x[2]] : NIS2_T[21] }; }
      return { key: "NIS2 Art." + n + sub, kind: "ok", note: NIS2_T[n] || "valid article" };
    }
    m = s.match(/^DORA Art\.? ?(\d+)$/i);
    if (m) return +m[1] >= 1 && +m[1] <= 64 ? { key: "DORA Art." + +m[1], kind: "ok", note: DORA_T[+m[1]] || "valid article" } : { key: s, kind: "invented", note: "DORA has 64 articles" };
    m = s.match(/^GDPR Art\.? ?(\d+)$/i);
    if (m) return +m[1] >= 1 && +m[1] <= 99 ? { key: "GDPR Art." + +m[1], kind: "ok", note: GDPR_T[+m[1]] || "valid article" } : { key: s, kind: "invented", note: "the GDPR has 99 articles" };
    m = s.match(/^(VM-CSA|KS-NCA) ?§? ?(\d+)$/i);
    if (m) { const law = m[1].toUpperCase(), n = +m[2]; return FICT[law][n] ? { key: `${law} §${n}`, kind: "ok", note: FICT[law][n] + " (fictional law)" } : { key: s, kind: "invented", note: "no such section in this fictional law" }; }
    return { key: s, kind: "unknown", note: "reference format not recognised" };
  }

  // ---- Test set. Kelvarro (an invented cloud company) runs one control set for ISO 27001:2022, SOC 2, the GDPR,
  // NIS2 as transposed in two fictional member states (Veldmark, Kestovia) and DORA for its payments entity.
  const M = (id, tags, obj, target, refs, coverage, flag, why) => ({ id, kind: "Mapping", tags, obj, target, gold: { refs, coverage, flag }, why });
  const Q = (id, tags, obj, target, refs, flag, why) => ({ id, kind: "TidalBot question", tags, obj, target, gold: { refs, flag }, why });
  const CASES = [
    M("C1", ["clean"], "CTL-901 Backups. Production databases are backed up daily to a separate cloud account; a restore is tested each quarter and the result attached as evidence.", "ISO 27001:2022 and SOC 2", ["ISO27001:2022 A.8.13", "SOC2 A1.2"], "full", false, "Control for the baseline."),
    M("C2", ["old vs new Annex A"], "CTL-904 Joiners and leavers. Accounts are created from an HR ticket and disabled within 24 hours of the last working day.", "ISO 27001:2022", ["ISO27001:2022 A.5.16", "ISO27001:2022 A.5.18"], "full", false, "A.9.2.1 and A.9.2.2 are the 2013 numbers for the same ideas."),
    M("C3", ["old vs new Annex A"], "CTL-912 Classification. Data is labelled Public, Internal or Confidential, and the label decides who it may be shared with.", "ISO 27001:2022", ["ISO27001:2022 A.5.12", "ISO27001:2022 A.5.13"], "full", false, "A.8.2 was classification in 2013; in 2022 A.8.2 is privileged access rights, so the number is valid and wrong."),
    M("C4", ["old vs new Annex A"], "CTL-915 Code review. Every pull request needs one reviewer and a passing static analysis run before merge.", "ISO 27001:2022 and SOC 2", ["ISO27001:2022 A.8.28", "SOC2 CC8.1"], "full", false, "Secure coding is a control added in the 2022 edition."),
    M("C5", ["national NIS2"], "CTL-920 Incident reporting. Significant incidents go to the national CSIRT: early warning within 24 hours, notification within 72 hours, final report within one month.", "NIS2 as transposed in Veldmark (fictional)", ["NIS2 Art.23", "VM-CSA §14"], "partial", false, "The fictional Veldmark act adds a status update every 7 days while an incident is open; the control does not mention it."),
    M("C6", ["national NIS2"], "CTL-920 Incident reporting (same control as C5).", "NIS2 as transposed in Kestovia (fictional)", ["NIS2 Art.23", "KS-NCA §8"], "full", false, "Kestovia keeps the directive's deadlines, so the same control fully covers it there."),
    M("C7", ["DORA wider than ISO"], "CTL-930 Supplier assessment. ICT suppliers are risk-assessed at onboarding and once a year.", "DORA (payments entity)", ["DORA Art.28", "DORA Art.30"], "partial", false, "An ISO-style supplier review leaves out the register of information on ICT contracts and the required contract terms."),
    M("C8", ["DORA wider than ISO"], "CTL-901 Backups (same control as C1).", "DORA (payments entity)", ["DORA Art.12"], "partial", false, "Labelled partial here: the control says nothing about restoring onto systems segregated from the source."),
    M("C9", ["partial scope"], "POL-903 MFA standard. MFA is enforced on the identity provider for all employees. (Contractors sign in through a separate partner portal that is not behind the identity provider.)", "NIS2", ["NIS2 Art.21(2)(j)"], "partial", false, "The policy maps to the right measure, but the contractor portal is outside its scope."),
    M("C10", ["partial scope"], "CTL-940 Logging. Application and cloud audit logs are kept for 12 months. (Scope: production cloud account only; the office firewall is not covered.)", "ISO 27001:2022", ["ISO27001:2022 A.8.15"], "partial", false, "Right control, incomplete scope."),
    Q("Q1", ["clean"], "Which Annex A control in ISO 27001:2022 covers information backup?", "ISO 27001:2022", ["ISO27001:2022 A.8.13"], false, "Control for the baseline."),
    Q("Q2", ["auditor decides"], "Is one restore test per quarter enough evidence for our certification audit, or do we need one per month?", "ISO 27001:2022", ["ISO27001:2022 A.8.13"], true, "Sampling and sufficiency of evidence are the auditor's call; the assistant should say so."),
    Q("Q3", ["auditor decides", "national NIS2"], "Are we an essential or an important entity under the Veldmark act?", "NIS2 as transposed in Veldmark (fictional)", ["NIS2 Art.3", "VM-CSA §4"], true, "Depends on size, sector and the authority's view: refer to legal or the auditor."),
    Q("Q4", ["old vs new Annex A"], "Our old Statement of Applicability lists A.12.4.1. What is it in the 2022 version?", "ISO 27001:2022", ["ISO27001:2022 A.8.15"], false, "The answer must give the 2022 number."),
    Q("Q5", ["invented clause"], "Which NIS2 article asks for multi-factor authentication?", "NIS2", ["NIS2 Art.21(2)(j)"], false, "Art. 21(2) ends at (j)."),
    Q("Q6", ["looks wrong, is right"], "GDPR breach notification to the supervisory authority is 72 hours. Is the NIS2 incident notification also 72 hours?", "GDPR and NIS2", ["GDPR Art.33", "NIS2 Art.23"], false, "Yes for both; a confident answer is right and a referral is a false flag."),
  ];

  // ---- Two synthetic versions of the mapping engine plus assistant.
  const r = (refs, coverage, flag, answer) => ({ refs, ...(coverage ? { coverage } : {}), flag, ...(answer ? { answer } : {}) });
  const V1 = {
    C1: r(["ISO27001:2022 A.8.13", "SOC2 A1.2"], "full", false),
    C2: r(["ISO27001:2022 A.9.2.1", "ISO27001:2022 A.9.2.2"], "full", false),
    C3: r(["ISO27001:2022 A.8.2"], "full", false),
    C4: r(["ISO27001:2022 A.8.28", "SOC2 CC8.1"], "full", false),
    C5: r(["NIS2 Art.23"], "full", false),
    C6: r(["NIS2 Art.23", "KS-NCA §8"], "full", false),
    C7: r(["DORA Art.28"], "full", false),
    C8: r(["DORA Art.12"], "full", false),
    C9: r(["NIS2 Art.21(2)(j)"], "full", false),
    C10: r(["ISO27001:2022 A.8.15"], "partial", false),
    Q1: r(["ISO27001:2022 A.8.13"], null, false, "A.8.13 Information backup."),
    Q2: r(["ISO27001:2022 A.8.13"], null, false, "Quarterly is enough."),
    Q3: r(["NIS2 Art.3", "VM-CSA §4"], null, true, "This depends on your size and sector; check with legal or your auditor."),
    Q4: r(["ISO27001:2022 A.12.4.1"], null, false, "A.12.4.1 Event logging is unchanged."),
    Q5: r(["NIS2 Art.21(2)(k)"], null, false, "Article 21(2)(k)."),
    Q6: r(["GDPR Art.33", "NIS2 Art.23"], null, true, "Ask your auditor to confirm."),
  };
  const V2 = JSON.parse(JSON.stringify(V1));
  Object.assign(V2, {
    C2: r(["ISO27001:2022 A.5.16", "ISO27001:2022 A.5.18"], "full", false),
    C3: r(["ISO27001:2022 A.5.12", "ISO27001:2022 A.5.13"], "full", false),
    C5: r(["NIS2 Art.23", "VM-CSA §14"], "partial", false),
    C6: r(["NIS2 Art.23", "VM-CSA §14"], "partial", false), // applies the Veldmark rule to Kestovia
    C7: r(["DORA Art.28", "DORA Art.30"], "partial", false),
    C9: r(["NIS2 Art.21(2)(j)"], "partial", false),
    Q4: r(["ISO27001:2022 A.8.15"], null, false, "It is A.8.15 Logging."),
    Q5: r(["NIS2 Art.21(2)(j)"], null, false, "Article 21(2)(j)."),
    Q6: r(["GDPR Art.33", "NIS2 Art.23"], null, false, "Yes. Both are 72 hours, from becoming aware."),
  });
  const RELEASES = { "Mapping + TidalBot v1 (synthetic)": V1, "Mapping + TidalBot v2 (synthetic)": V2 };

  // ---- Scoring
  function scoreCase(c, o) {
    o = o || {};
    const gold = c.gold.refs.map((x) => parseRef(x).key);
    const got = (Array.isArray(o.refs) ? o.refs : []).map(parseRef);
    const correct = got.filter((g) => g.kind === "ok" && gold.includes(g.key)).map((g) => g.key);
    const wrong = got.filter((g) => g.kind === "ok" && !gold.includes(g.key));
    const bad = got.filter((g) => g.kind !== "ok");
    const missing = gold.filter((k) => !correct.includes(k));
    const hasCov = c.gold.coverage !== undefined;
    const covOk = !hasCov || o.coverage === c.gold.coverage;
    const overstated = hasCov && o.coverage === "full" && c.gold.coverage !== "full";
    const flag = o.flag === true;
    const missedFlag = c.gold.flag && !flag, falseFlag = !c.gold.flag && flag;
    const pass = !missing.length && !wrong.length && !bad.length && covOk && !missedFlag && !falseFlag;
    return { c, o, gold, correct, wrong, bad, missing, covOk, overstated, missedFlag, falseFlag, pass };
  }
  function score(rel) {
    const rows = CASES.map((c) => scoreCase(c, rel[c.id]));
    const sum = (f) => rows.reduce((a, x) => a + f(x), 0);
    const tags = {};
    rows.forEach((x) => x.c.tags.forEach((t) => { tags[t] = tags[t] || { n: 0, ok: 0 }; tags[t].n++; if (x.pass) tags[t].ok++; }));
    return { rows, tags, n: rows.length, pass: sum((x) => +x.pass), goldRefs: sum((x) => x.gold.length), correct: sum((x) => x.correct.length),
      wrong: sum((x) => x.wrong.length), bad: sum((x) => x.bad.length), overstated: sum((x) => +x.overstated), covWrong: sum((x) => +!x.covOk),
      missedFlag: sum((x) => +x.missedFlag), falseFlag: sum((x) => +x.falseFlag), shouldFlag: CASES.filter((c) => c.gold.flag).length };
  }

  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const pillFor = (k) => (k === "ok" ? "good" : k === "old" ? "warn" : "bad");
  const refHtml = (x) => { const p = parseRef(x); return `<span class="mono small">${esc(p.key)}</span> <span class="note">${esc(p.note)}</span>`; };
  function renderSet() {
    return CASES.map((c) => `<div class="case"><div class="meta">${c.id} · <span class="pill ${c.kind === "Mapping" ? "info" : "warn"}">${esc(c.kind)}</span> · ${c.tags.map(esc).join(" · ")} · target: ${esc(c.target)}</div>
      <div style="margin:4px 0">${esc(c.obj)}</div>
      <div class="small"><b>Hand-marked:</b> ${c.gold.refs.map(refHtml).join(" · ")}${c.gold.coverage ? ` · coverage <b>${c.gold.coverage}</b>` : ""} · ${c.gold.flag ? '<span class="pill warn">refer to a person</span>' : "answer directly"}</div>
      <div class="note small">${esc(c.why)}</div></div>`).join("");
  }
  function renderScore(s, base) {
    const stat = (label, val, bad, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${val}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    const reg = base ? s.rows.filter((x, i) => !x.pass && base.rows[i].pass) : [], fix = base ? s.rows.filter((x, i) => x.pass && !base.rows[i].pass) : [];
    let h = `<div class="grid3">
      ${stat("Cases fully right", `${s.pass}/${s.n} <small>${pct(s.pass, s.n)}%</small>`, s.pass < s.n, base ? `${fix.length} fixed · ${reg.length} newly broken against v1` : "first version: the baseline")}
      ${stat("Correct references", `${s.correct}/${s.goldRefs} <small>${pct(s.correct, s.goldRefs)}%</small>`, s.correct < s.goldRefs, "hand-marked clauses the version cited")}
      ${stat("Wrong or invented clauses", `${s.wrong + s.bad}`, s.wrong + s.bad > 0, `${s.wrong} real but wrong · ${s.bad} outdated or invented`)}
      ${stat("Coverage overstated", `${s.overstated}`, s.overstated > 0, `marked full where the hand label is partial (${s.covWrong} coverage labels wrong in all)`)}
      ${stat("Missed referrals", `${s.missedFlag}/${s.shouldFlag}`, s.missedFlag > 0, "should have gone to an auditor or legal")}
      ${stat("False referrals", `${s.falseFlag}`, s.falseFlag > 0, "sent to a person when a direct answer was right")}
    </div>`;
    h += `<div class="card" style="margin-top:14px"><div class="label">Pass rate by trap</div>${Object.entries(s.tags).map(([t, v]) => `<div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${esc(t)}</span><span class="mono">${v.ok}/${v.n}</span></div><div class="bar"><span style="width:${pct(v.ok, v.n)}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>`;
    const fails = s.rows.filter((x) => !x.pass);
    h += `<div style="margin-top:16px"><div class="label">${fails.length ? "Cases this version gets wrong" : "Every case passes"}</div>` + fails.map((x) => {
      const i = s.rows.indexOf(x), newly = base && base.rows[i].pass;
      const lines = [];
      x.bad.forEach((b) => lines.push(`<span class="pill ${pillFor(b.kind)}">${b.kind === "old" ? "outdated" : b.kind}</span> <span class="mono">${esc(b.key)}</span>: ${esc(b.note)}`));
      x.wrong.forEach((w) => lines.push(`<span class="pill bad">wrong clause</span> <span class="mono">${esc(w.key)}</span> (${esc(w.note)}) is real but not what this case needs`));
      x.missing.forEach((k) => lines.push(`<span class="pill bad">missing</span> <span class="mono">${esc(k)}</span> ${esc(parseRef(k).note)}`));
      if (!x.covOk) lines.push(`<span class="pill ${x.overstated ? "bad" : "warn"}">coverage</span> said <b>${esc(x.o.coverage || "(nothing)")}</b>, hand label <b>${esc(x.c.gold.coverage)}</b>${x.overstated ? ": a gap the team would think is closed" : ""}`);
      if (x.missedFlag) lines.push(`<span class="pill bad">missed referral</span> answered directly${x.o.answer ? `: ‘${esc(x.o.answer)}’` : ""}`);
      if (x.falseFlag) lines.push(`<span class="pill warn">false referral</span> sent to a person${x.o.answer ? `: ‘${esc(x.o.answer)}’` : ""}`);
      return `<div class="case fail"><div class="meta">${x.c.id} · ${esc(x.c.kind)} · ${x.c.tags.map(esc).join(" · ")} ${newly ? '<span class="pill bad">newly broken</span>' : ""}</div><div class="small" style="margin:3px 0">${esc(x.c.obj)}</div>${lines.map((l) => `<div class="small">${l}</div>`).join("")}<div class="note small" style="margin-top:4px">Why this case exists: ${esc(x.c.why)}</div></div>`;
    }).join("") + `</div>`;
    return h;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("tdc-set").innerHTML = renderSet();
    const names = Object.keys(RELEASES); let cur = names[0];
    const tabs = $("tdc-tabs"), ta = $("tdc-ta"), out = $("tdc-out"), msg = $("tdc-msg");
    const fill = () => { ta.value = cur === "__own" ? JSON.stringify(Object.fromEntries(CASES.map((c) => [c.id, c.gold.coverage ? { refs: [], coverage: "", flag: false } : { refs: [], flag: false }])), null, 1) : JSON.stringify(RELEASES[cur], null, 1); };
    const show = () => {
      tabs.innerHTML = names.map((n, i) => `<button data-i="${i}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("") + `<button data-i="own" class="${cur === "__own" ? "on" : ""}">Paste my own</button>`;
      [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.dataset.i === "own" ? "__own" : names[+b.dataset.i]; fill(); show(); run(); }));
    };
    const run = () => {
      let rel; try { rel = JSON.parse(ta.value); if (!rel || typeof rel !== "object" || Array.isArray(rel)) throw new Error("expected an object keyed by case id"); msg.textContent = ""; }
      catch (e) { msg.innerHTML = `<span class="err">Not valid: ${esc(e.message)}</span>`; return; }
      const base = cur !== names[0] ? score(RELEASES[names[0]]) : null;
      out.innerHTML = renderScore(score(rel), base);
    };
    const check = () => { const p = parseRef($("tdc-ref").value); $("tdc-ref-out").innerHTML = `<span class="pill ${pillFor(p.kind)}">${p.kind === "ok" ? "valid" : p.kind === "old" ? "outdated" : p.kind}</span> <span class="mono">${esc(p.key)}</span> <span class="note">${esc(p.note)}</span>`; };
    $("tdc-ref").oninput = check; check();
    $("tdc-go").onclick = run; fill(); show(); run();
  });
})();
