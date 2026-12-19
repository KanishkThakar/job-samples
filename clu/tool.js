/* Role-to-task mapping test set (demo). A synthetic HR export and job specs from an invented regulated lender, with
   traps planted on purpose (same title with different work, different titles with the same work, a spec written
   before a reorganisation, an acronym that means different things in two teams, one position record carrying two
   roles after a merger, a second-line reviewer that only looks like the first-line analyst). Every role record is
   mapped by hand to its tasks, each task tied to the source line that evidences it. The scorer grades any mapping
   version on correct tasks, invented tasks, missed tasks, duplication it misses or invents, and findings it cannot
   trace back to a source line. Duplication and combined-role findings are computed from the mapping itself.
   The organisation, roles, specs, headcounts and pay bands are invented. No people are modelled, only role records.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const gbp = (n) => "£" + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const $ = (id) => document.getElementById(id);

  // ---------- task library (synthetic) ----------
  const FAMILIES = { CMP: "Complaints", PAY: "Payments", LEND: "Credit decisions", OVS: "Credit oversight", FCR: "Financial crime", MOD: "Model monitoring", REG: "Regulatory reporting" };
  const TASKS = {
    T01: { fam: "LEND", name: "Assess a credit application against the lending policy" },
    T02: { fam: "LEND", name: "Draft the credit decision paper for committee" },
    T03: { fam: "OVS", name: "Independently re-check a sample of credit decisions" },
    T04: { fam: "OVS", name: "Report review exceptions to the risk committee" },
    T05: { fam: "CMP", name: "Log a complaint and send the acknowledgement" },
    T06: { fam: "CMP", name: "Investigate a complaint and write the final response" },
    T07: { fam: "CMP", name: "Calculate redress for an upheld complaint" },
    T08: { fam: "PAY", name: "Reconcile daily payment files to the ledger" },
    T09: { fam: "PAY", name: "Investigate and clear payment exceptions" },
    T10: { fam: "PAY", name: "Approve payment releases above the team limit" },
    T11: { fam: "FCR", name: "Carry out customer due diligence before account opening" },
    T12: { fam: "FCR", name: "Escalate a suspicious-activity alert" },
    T13: { fam: "MOD", name: "Extract and check credit model performance data" },
    T14: { fam: "MOD", name: "Prepare the monthly model monitoring report" },
    T15: { fam: "REG", name: "Compile the regulatory returns data pack" },
    T16: { fam: "REG", name: "Run validation checks on each regulatory return" },
  };
  const TASK_IDS = Object.keys(TASKS);

  // ---------- structural inputs: job specs, team glossaries, a reorganisation memo (synthetic) ----------
  // Each line lists the tasks it evidences (t). A superseded line (sup) evidences nothing.
  const DOCS = {
    "JD-101": { kind: "Job spec", title: "Complaints Handler · Retail Banking", updated: "2025-06", lines: [
      { x: "Purpose: resolve customer complaints about current accounts and cards within the regulatory time limits.", t: [] },
      { x: "Logs each complaint on receipt and sends the acknowledgement letter.", t: ["T05"] },
      { x: "Investigates the complaint, gathers account records and drafts the final response letter.", t: ["T06"] },
      { x: "Works out redress for upheld complaints using the redress calculator.", t: ["T07"] },
      { x: "Reports to: Complaints Team Manager.", t: [] } ] },
    "JD-214": { kind: "Job spec", title: "Customer Resolution Officer · Commercial Banking", updated: "2025-02", lines: [
      { x: "Purpose: own expressions of dissatisfaction raised by business customers.", t: [] },
      { x: "Records each expression of dissatisfaction in the case system and confirms receipt to the customer.", t: ["T05"] },
      { x: "Reviews the file, speaks to the relationship team and writes the outcome letter.", t: ["T06"] },
      { x: "Calculates any compensation or refund owed where the case is upheld.", t: ["T07"] } ] },
    "JD-305": { kind: "Job spec", title: "Case Review Associate · Mortgages", updated: "2024-11", lines: [
      { x: "Purpose: handle mortgage customers' cases of dissatisfaction from first contact to closure.", t: [] },
      { x: "Opens a case for each dissatisfaction raised and issues the receipt letter.", t: ["T05"] },
      { x: "Reviews the case, requests documents from servicing and prepares the final letter.", t: ["T06"] },
      { x: "Computes redress, including interest, for cases found in the customer's favour.", t: ["T07"] } ] },
    "JD-120": { kind: "Job spec", title: "Operations Analyst · Payments Operations", updated: "2025-04", lines: [
      { x: "Purpose: keep the daily payment cycle clean.", t: [] },
      { x: "Reconciles the daily outbound and inbound payment files to the general ledger.", t: ["T08"] },
      { x: "Investigates and clears payment exceptions before the 15:00 cut-off.", t: ["T09"] },
      { x: "Uses the team's exceptions queue and reconciliation tool.", t: [] } ] },
    "JD-410": { kind: "Job spec", title: "Operations Analyst · Credit Risk", updated: "2025-05", lines: [
      { x: "Purpose: support the credit risk team's model operations.", t: [] },
      { x: "Extracts monthly data on credit model performance and checks it for drift.", t: ["T13"] },
      { x: "Prepares the monthly model monitoring report for the model owner.", t: ["T14"] },
      { x: "Note: 'operations' in this team means model operations, not payment operations.", t: [] } ] },
    "JD-220": { kind: "Job spec", title: "Credit Analyst · Commercial Lending", updated: "2025-03", lines: [
      { x: "Assesses each facility request against the commercial lending policy.", t: ["T01"] },
      { x: "Prepares the CDD for each facility and presents it to credit committee.", t: ["T02"] },
      { x: "Reports to: Head of Commercial Credit.", t: [] } ] },
    "GL-COM": { kind: "Team glossary", title: "Commercial Lending acronyms", updated: "2025-03", lines: [
      { x: "CDD: credit decision draft, the paper that goes to credit committee.", t: [] } ] },
    "JD-415": { kind: "Job spec", title: "Credit Quality Reviewer · Risk (second line)", updated: "2025-01", lines: [
      { x: "Purpose: provide independent second-line assurance over credit decisions.", t: [] },
      { x: "Re-performs a monthly sample of credit applications against the lending policy and checks each credit decision.", t: ["T03"] },
      { x: "Reports exceptions and themes to the risk committee each quarter.", t: ["T04"] },
      { x: "Must not take part in first-line credit decisions on the cases sampled.", t: [] } ] },
    "JD-330": { kind: "Job spec", title: "Onboarding Officer · Financial Crime", updated: "2025-05", lines: [
      { x: "Completes CDD on every new customer before the account opens.", t: ["T11"] },
      { x: "Escalates suspicious-activity alerts to the nominated officer.", t: ["T12"] },
      { x: "Reports to: Onboarding Team Leader.", t: [] } ] },
    "GL-FCR": { kind: "Team glossary", title: "Financial Crime acronyms", updated: "2025-05", lines: [
      { x: "CDD: customer due diligence, the identity and risk checks before an account opens.", t: [] } ] },
    "JD-T12": { kind: "Legacy job spec", title: "Payments Team Leader · legacy Tessmoor Savings", updated: "2024-08", lines: [
      { x: "Leads the daily reconciliation of payment files to the ledger.", t: ["T08"] },
      { x: "Clears payment exceptions escalated by the team.", t: ["T09"] },
      { x: "Approves payment releases above the team limit.", t: ["T10"] } ] },
    "JD-T19": { kind: "Legacy job spec", title: "Savings Complaints Lead · legacy Tessmoor Savings", updated: "2024-08", lines: [
      { x: "Logs and acknowledges complaints from savings customers.", t: ["T05"] },
      { x: "Investigates savings complaints and signs off the final response.", t: ["T06"] } ] },
    "JD-150": { kind: "Job spec", title: "Regulatory Reporting Analyst · Finance", updated: "2023-03", lines: [
      { x: "Purpose: support Finance operations.", t: [] },
      { x: "Reconciles daily payment files to the ledger.", t: [], sup: "RM-25:2" },
      { x: "Clears payment exceptions for Finance-owned accounts.", t: [], sup: "RM-25:2" },
      { x: "Runs validation checks on each regulatory return before submission.", t: ["T16"] } ] },
    "RM-25": { kind: "Reorganisation memo", title: "Finance and Payments Operations", updated: "2025-03", lines: [
      { x: "Scope: Finance and Payments Operations.", t: [] },
      { x: "From 1 April 2025, payment reconciliation and exceptions move from Finance to Payments Operations.", t: [] },
      { x: "Regulatory Reporting Analysts take over compiling the regulatory returns data pack.", t: ["T15"] } ] },
    "JD-128": { kind: "Job spec", title: "Payments Exceptions Officer · Commercial Banking", updated: "2025-06", lines: [
      { x: "Matches the day's payment files to ledger postings for business accounts.", t: ["T08"] },
      { x: "Works the exceptions queue until every break is cleared or escalated.", t: ["T09"] },
      { x: "Reports to: Commercial Operations Manager.", t: [] } ] },
  };

  // ---------- HR export: position records, not people (synthetic) ----------
  const PAY = { G4: 31000, G5: 38500, G6: 47000, G7: 58000 }; // invented pay band midpoints (reward data)
  const ROLES = [
    { id: "R01", title: "Complaints Handler", unit: "Retail Banking", grade: "G4", hc: 14, to: "Complaints Team Manager", src: ["JD-101"], trap: "Different titles, same work" },
    { id: "R02", title: "Customer Resolution Officer", unit: "Commercial Banking", grade: "G4", hc: 6, to: "Commercial Service Manager", src: ["JD-214"], trap: "Different titles, same work" },
    { id: "R03", title: "Case Review Associate", unit: "Mortgages", grade: "G4", hc: 5, to: "Mortgage Servicing Manager", src: ["JD-305"], trap: "Different titles, same work ('Review' in the title)" },
    { id: "R04", title: "Operations Analyst", unit: "Payments Operations", grade: "G5", hc: 8, to: "Payments Operations Manager", src: ["JD-120"], trap: "Same title, different work" },
    { id: "R05", title: "Operations Analyst", unit: "Credit Risk", grade: "G5", hc: 3, to: "Head of Model Risk", src: ["JD-410"], trap: "Same title, different work" },
    { id: "R06", title: "Credit Analyst", unit: "Commercial Lending", grade: "G6", hc: 7, to: "Head of Commercial Credit", src: ["JD-220", "GL-COM"], trap: "Acronym CDD means credit decision draft here" },
    { id: "R07", title: "Credit Quality Reviewer", unit: "Risk (second line)", grade: "G6", hc: 3, to: "Chief Risk Officer's office", src: ["JD-415"], trap: "Looks like a duplicate of R06, is not" },
    { id: "R08", title: "Onboarding Officer", unit: "Financial Crime", grade: "G4", hc: 9, to: "Onboarding Team Leader", src: ["JD-330", "GL-FCR"], trap: "Acronym CDD means customer due diligence here" },
    { id: "R09", title: "Payments & Savings Operations Lead", unit: "Operations, ex Tessmoor", grade: "G7", hc: 1, to: "Head of Operations", src: ["JD-T12", "JD-T19"], trap: "One position record carrying two roles after the merger" },
    { id: "R10", title: "Regulatory Reporting Analyst", unit: "Finance", grade: "G5", hc: 4, to: "Financial Controller", src: ["JD-150", "RM-25"], trap: "Spec last updated before the reorganisation" },
    { id: "R11", title: "Payments Exceptions Officer", unit: "Commercial Banking", grade: "G4", hc: 3, to: "Commercial Operations Manager", src: ["JD-128"], trap: "Different title, same work as R04" },
  ];
  const ROLE = Object.fromEntries(ROLES.map((r) => [r.id, r]));

  // ---------- gold: computed from the line tags, so every hand-mapped task has its evidence line ----------
  const GOLD = {};
  for (const r of ROLES) {
    GOLD[r.id] = {};
    for (const d of r.src) DOCS[d].lines.forEach((ln, i) => { if (!ln.sup) for (const t of ln.t) (GOLD[r.id][t] = GOLD[r.id][t] || []).push(`${d}:${i + 1}`); });
  }
  const GOLD_LINKS = ROLES.reduce((s, r) => s + Object.keys(GOLD[r.id]).length, 0);

  // ---------- two synthetic mapping versions with different, realistic mistakes ----------
  const VERSIONS = {
    "Mapping v1: title and keyword match": {
      note: "Synthetic output. Reads titles and spec keywords, one global acronym list, and every spec as current.",
      map: {
        R01: { T05: "JD-101:2", T06: "JD-101:3", T07: null },
        R02: { T05: "JD-214:2", T06: "JD-214:3", T07: "JD-214:4" },
        R03: { T03: "JD-305:3" },
        R04: { T08: "JD-120:2", T09: "JD-120:3" },
        R05: { T08: "JD-120:2", T09: "JD-120:3" },
        R06: { T01: "JD-220:1", T11: "JD-220:2" },
        R07: { T03: "JD-415:2", T04: "JD-415:3" },
        R08: { T11: "JD-330:1", T12: "JD-330:2" },
        R09: { T08: "JD-T12:1", T09: "JD-T12:2", T10: "JD-T12:3" },
        R10: { T08: "JD-150:2", T09: "JD-150:3", T16: "JD-150:4" },
        R11: { T09: "JD-128:2" },
      },
    },
    "Mapping v2: team glossaries and reorg memo": {
      note: "Synthetic output. Adds team glossaries, the reorganisation memo and both legacy specs, plus a broader 'credit' synonym list.",
      map: {
        R01: { T05: "JD-101:2", T06: "JD-101:3", T07: "JD-101:4" },
        R02: { T05: "JD-214:2", T06: "JD-214:3", T07: "JD-214:4" },
        R03: { T05: "JD-305:2", T06: "JD-305:3", T07: "JD-305:4" },
        R04: { T08: "JD-120:2", T09: "JD-120:3" },
        R05: { T13: "JD-410:2", T14: "JD-410:3" },
        R06: { T01: "JD-220:1", T02: "JD-220:2" },
        R07: { T01: "JD-415:2", T02: "JD-415:2", T04: "JD-415:3" },
        R08: { T11: "JD-330:1", T12: "JD-330:2" },
        R09: { T08: "JD-T12:1", T09: "JD-T12:2", T10: "JD-T12:3", T05: "JD-101:2", T06: "JD-101:3" },
        R10: { T15: "RM-25:3", T16: "JD-150:4" },
        R11: { T08: "JD-128:1", T09: "JD-128:2" },
      },
    },
  };

  // ---------- evidence check for one task link ----------
  function checkRef(roleId, task, ref) {
    if (ref == null || ref === "") return { ok: false, why: "no source line" };
    const m = String(ref).trim().match(/^([A-Z]{2}-[A-Z0-9]+):(\d+)$/);
    if (!m) return { ok: false, why: "unreadable reference" };
    const doc = DOCS[m[1]], n = +m[2];
    if (!doc) return { ok: false, why: `no document ${m[1]}` };
    if (!ROLE[roleId].src.includes(m[1])) return { ok: false, why: `${m[1]} belongs to another record` };
    const ln = doc.lines[n - 1];
    if (!ln) return { ok: false, why: `${m[1]} has no line ${n}` };
    if (ln.sup) return { ok: false, why: `line superseded by ${ln.sup}` };
    if (!TASKS[task] || !ln.t.includes(task)) return { ok: false, why: "line does not describe this task" };
    return { ok: true, why: "" };
  }

  // ---------- findings computed from any mapping: duplicated work and records doing more than one job ----------
  const jacc = (A, B) => { const a = new Set(A), b = new Set(B); const inter = [...a].filter((x) => b.has(x)).length; const uni = new Set([...a, ...b]).size; return uni ? inter / uni : 0; };
  function findings(map, th) {
    const out = [];
    const ids = ROLES.map((r) => r.id);
    const tasksOf = (id) => Object.keys(map[id] || {}).filter((t) => TASKS[t]);
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const A = tasksOf(ids[i]), B = tasksOf(ids[j]); const J = jacc(A, B);
      if (J >= th - 1e-9) out.push({ key: `dup:${ids[i]}:${ids[j]}`, type: "dup", a: ids[i], b: ids[j], j: J, shared: A.filter((t) => B.includes(t)) });
    }
    for (const id of ids) {
      const byFam = {}; for (const t of tasksOf(id)) (byFam[TASKS[t].fam] = byFam[TASKS[t].fam] || []).push(t);
      const fams = Object.keys(byFam).filter((f) => byFam[f].length >= 2);
      if (fams.length >= 2) out.push({ key: `multi:${id}`, type: "multi", a: id, fams, tasks: fams.flatMap((f) => byFam[f]) });
    }
    return out;
  }
  // A finding is traceable only if every task link it rests on cites a valid line.
  function traceable(f, map) {
    const links = f.type === "dup" ? f.shared.flatMap((t) => [[f.a, t], [f.b, t]]) : f.tasks.map((t) => [f.a, t]);
    const bad = links.filter(([r, t]) => !checkRef(r, t, map[r][t]).ok);
    return { ok: !bad.length, bad };
  }
  const GOLD_MAP = Object.fromEntries(ROLES.map((r) => [r.id, Object.fromEntries(Object.entries(GOLD[r.id]).map(([t, refs]) => [t, refs[0]]))]));

  function score(map, th) {
    const links = []; let correct = 0, invented = 0, missed = 0, untraced = 0;
    const perRole = {};
    for (const r of ROLES) {
      const v = map[r.id] || {}, g = GOLD[r.id];
      const rows = [];
      for (const [t, ref] of Object.entries(v)) {
        const chk = checkRef(r.id, t, ref); const inGold = !!g[t];
        if (inGold) correct++; else invented++;
        if (!chk.ok) untraced++;
        rows.push({ t, ref, inGold, chk });
      }
      for (const t of Object.keys(g)) if (!(t in v)) { missed++; rows.push({ t, ref: undefined, inGold: true, missed: true }); }
      const fully = rows.every((x) => x.inGold && !x.missed && x.chk && x.chk.ok);
      perRole[r.id] = { rows, fully };
      links.push(...rows);
    }
    const gF = findings(GOLD_MAP, th), vF = findings(map, th);
    const gKeys = new Set(gF.map((f) => f.key)), vKeys = new Set(vF.map((f) => f.key));
    vF.forEach((f) => { f.trace = traceable(f, map); f.real = gKeys.has(f.key); });
    const gDup = gF.filter((f) => f.type === "dup"), vDup = vF.filter((f) => f.type === "dup");
    const unknown = Object.keys(map).filter((k) => !ROLE[k]);
    const extraTasks = Object.values(map).flatMap((v) => Object.keys(v || {})).filter((t) => !TASKS[t]);
    return {
      correct, invented, missed, untraced, perRole, gF, vF,
      dupMissed: gDup.filter((f) => !vKeys.has(f.key)).length, dupGold: gDup.length,
      dupFalse: vDup.filter((f) => !gKeys.has(f.key)).length,
      multiMissed: gF.filter((f) => f.type === "multi" && !vKeys.has(f.key)).length,
      untracedFindings: vF.filter((f) => !f.trace.ok).length,
      unknown, extraTasks,
    };
  }
  // Pay cost sitting in roles that a mapping flags as duplicated (synthetic reward data).
  function dupCost(fs) {
    const ids = new Set(fs.filter((f) => f.type === "dup").flatMap((f) => [f.a, f.b]));
    return { ids, cost: [...ids].reduce((s, id) => s + ROLE[id].hc * PAY[ROLE[id].grade], 0), hc: [...ids].reduce((s, id) => s + ROLE[id].hc, 0) };
  }

  // ---------- rendering ----------
  let current = Object.keys(VERSIONS)[0], openRole = "R01", lastMap = VERSIONS[current].map;
  const th = () => +$("clux-th").value;
  const fmtJSON = (m) => "{\n" + Object.entries(m).map(([r, v]) => ` "${r}": ${JSON.stringify(v)}`).join(",\n") + "\n}";
  const roleName = (id) => `<span class="mono">${id}</span> ${esc(ROLE[id].title)} <span class="note">(${esc(ROLE[id].unit)})</span>`;
  const card = (label, val, note, colour) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${colour}">${val}</div><div class="note">${note}</div></div>`;
  const C = (bad) => (bad ? "var(--bad)" : "var(--good)");

  function drawTabs() {
    const names = Object.keys(VERSIONS);
    $("clux-tabs").innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
    $("clux-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => {
      current = b.dataset.n;
      $("clux-ta").value = current === "__own" ? fmtJSON(Object.fromEntries(ROLES.map((r) => [r.id, {}]))) : fmtJSON(VERSIONS[current].map);
      if (current === "__own") $("clux-raw").open = true;
      drawTabs(); run();
    }));
    $("clux-note").textContent = current === "__own" ? "Your mapping: for each role record, task code to source reference (document id and line number), or null if there is no line." : VERSIONS[current].note;
  }

  function run() {
    let map;
    try { map = JSON.parse($("clux-ta").value); if (!map || typeof map !== "object" || Array.isArray(map)) throw new Error("expected a JSON object keyed by role record id"); $("clux-msg").textContent = ""; }
    catch (e) { $("clux-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; return; }
    for (const k of Object.keys(map)) if (!map[k] || typeof map[k] !== "object") map[k] = {};
    lastMap = map;
    const t = th(); $("clux-th-v").textContent = t.toFixed(2);
    const s = score(map, t);
    const first = current !== Object.keys(VERSIONS)[0] ? score(VERSIONS[Object.keys(VERSIONS)[0]].map, t) : null;
    const fullyN = ROLES.filter((r) => s.perRole[r.id].fully).length;
    const broke = first ? ROLES.filter((r) => first.perRole[r.id].fully && !s.perRole[r.id].fully).map((r) => r.id) : [];
    const fixed = first ? ROLES.filter((r) => !first.perRole[r.id].fully && s.perRole[r.id].fully).map((r) => r.id) : [];
    const prec = s.correct + s.invented ? Math.round((100 * s.correct) / (s.correct + s.invented)) : 0;
    $("clux-stats").innerHTML =
      card("Task links right", `${s.correct}<small> / ${GOLD_LINKS}</small>`, `${prec}% of the links this version made are real tasks`, C(s.correct < GOLD_LINKS)) +
      card("Invented tasks", s.invented, "linked to a record that does not do the task", C(s.invented)) +
      card("Missed tasks", s.missed, "real tasks this version left off", C(s.missed)) +
      card("Duplication missed", `${s.dupMissed}<small> / ${s.dupGold} pairs</small>`, "same work, not flagged", C(s.dupMissed)) +
      card("Duplication not there", s.dupFalse, "pairs flagged that do different work", C(s.dupFalse)) +
      card("Findings with no source line", `${s.untracedFindings}<small> / ${s.vF.length}</small>`, "would go to targeted human QA before a board sees them", C(s.untracedFindings));
    $("clux-sum").innerHTML = `Records fully right (every task, no extras, every citation valid): <b>${fullyN}/${ROLES.length}</b>` +
      (first ? ` · fixed since v1: ${fixed.length ? fixed.map((x) => `<span class="pill good">${x}</span>`).join(" ") : "none"} · broken since v1: ${broke.length ? broke.map((x) => `<span class="pill bad">${x}</span>`).join(" ") : "none"}` : "") +
      (s.multiMissed ? ` · <span class="pill bad">combined role missed</span>` : "") +
      (s.unknown.length ? ` · <span class="pill warn">unknown record ids ignored: ${esc(s.unknown.join(", "))}</span>` : "") +
      (s.extraTasks.length ? ` · <span class="pill warn">unknown task codes counted as invented: ${esc([...new Set(s.extraTasks)].join(", "))}</span>` : "");

    // findings table: union of hand-mapped and version findings
    const all = new Map(); s.gF.forEach((f) => all.set(f.key, { g: f })); s.vF.forEach((f) => all.set(f.key, Object.assign(all.get(f.key) || {}, { v: f })));
    const desc = (f) => f.type === "dup" ? `${roleName(f.a)} and ${roleName(f.b)} do the same work <span class="note">(task overlap ${f.j.toFixed(2)})</span>`
      : `${roleName(f.a)} carries more than one job: ${f.fams.map((x) => FAMILIES[x]).join(" + ")}`;
    $("clux-finds").innerHTML = `<table><tr><th>Finding</th><th>Hand map</th><th>This version</th></tr>${[...all.values()].map(({ g, v }) => `<tr><td class="small">${desc(v || g)}</td>
      <td>${g ? '<span class="pill good">real</span>' : '<span class="pill bad">not there</span>'}</td>
      <td class="small">${!v ? '<span class="pill bad">missed</span>' : `${g ? '<span class="pill good">found</span>' : '<span class="pill bad">invented</span>'} ${v.trace.ok ? '<span class="pill info">traceable</span>' : `<span class="pill warn">no source</span><div class="note">${v.trace.bad.map(([r, tk]) => `${r} ${tk}`).join(", ")}</div>`}`}</td></tr>`).join("")}</table>`;

    // cost of roles flagged as duplicated
    const gc = dupCost(s.gF), vc = dupCost(s.vF);
    const both = [...vc.ids].filter((x) => gc.ids.has(x)), wrong = [...vc.ids].filter((x) => !gc.ids.has(x)), miss = [...gc.ids].filter((x) => !vc.ids.has(x));
    const sum = (a) => a.reduce((x, id) => x + ROLE[id].hc * PAY[ROLE[id].grade], 0);
    const mx = Math.max(gc.cost, vc.cost, 1);
    const bar = (parts) => `<div style="display:flex;height:14px;border-radius:7px;overflow:hidden;background:#ecebe5">${parts.map(([v, c]) => `<span style="width:${(100 * v) / mx}%;background:${c}"></span>`).join("")}</div>`;
    $("clux-cost").innerHTML = `<div class="small" style="margin-bottom:4px">Hand map: <b>${gbp(gc.cost)}</b> across ${gc.hc} posts in ${gc.ids.size} records</div>${bar([[gc.cost, "var(--good)"]])}
      <div class="small" style="margin:12px 0 4px">This version: <b>${gbp(vc.cost)}</b> across ${vc.hc} posts in ${vc.ids.size} records</div>${bar([[sum(both), "var(--good)"], [sum(wrong), "var(--bad)"]])}
      <div class="small" style="margin-top:10px"><span class="pill good">right roles</span> ${gbp(sum(both))} · <span class="pill bad">roles not really duplicated</span> ${gbp(sum(wrong))}${wrong.length ? ` (${wrong.join(", ")})` : ""} · <span class="pill warn">duplicated roles missed</span> ${gbp(sum(miss))}${miss.length ? ` (${miss.join(", ")})` : ""}</div>
      <p class="note small" style="margin-top:8px">Headcount times an invented pay band midpoint per grade. A restructure case priced on this version would start from the wrong set of roles even when the total looks close.</p>`;

    // fingerprint matrix
    const fams = Object.keys(FAMILIES);
    const cols = fams.flatMap((f) => TASK_IDS.filter((t) => TASKS[t].fam === f));
    const cell = (r, t) => {
      const v = map[r] || {}, inV = t in v, inG = !!GOLD[r][t];
      if (!inV && !inG) return `<td class="clux-c"></td>`;
      if (!inV) return `<td class="clux-c clux-miss" title="missed">○</td>`;
      const ok = checkRef(r, t, v[t]).ok;
      if (!inG) return `<td class="clux-c clux-inv" title="invented">×</td>`;
      return ok ? `<td class="clux-c clux-ok" title="right, cited">✓</td>` : `<td class="clux-c clux-nos" title="right task, no valid source line">!</td>`;
    };
    $("clux-matrix").innerHTML = `<div class="tablewrap"><table class="clux-mx"><tr><th></th>${fams.map((f) => `<th colspan="${TASK_IDS.filter((t) => TASKS[t].fam === f).length}" class="clux-fam">${FAMILIES[f]}</th>`).join("")}</tr>
      <tr><th>Record</th>${cols.map((t) => `<th class="mono clux-c" title="${esc(TASKS[t].name)}">${t.slice(1)}</th>`).join("")}</tr>
      ${ROLES.map((r) => `<tr data-r="${r.id}" class="${r.id === openRole ? "clux-on" : ""}"><td class="small" style="white-space:nowrap"><span class="mono">${r.id}</span> ${esc(r.title)}</td>${cols.map((t) => cell(r.id, t)).join("")}</tr>`).join("")}</table></div>
      <p class="note small" style="margin-top:8px"><span class="clux-ok clux-key">✓</span> right task, valid line · <span class="clux-nos clux-key">!</span> right task, no valid source line · <span class="clux-inv clux-key">×</span> invented · <span class="clux-miss clux-key">○</span> missed. Hover a column number for the task.</p>`;
    $("clux-matrix").querySelectorAll("tr[data-r]").forEach((tr) => (tr.onclick = () => { openRole = tr.dataset.r; $("clux-role").value = openRole; run(); }));

    // HR export
    $("clux-hr").innerHTML = `<table><tr><th>Record</th><th>Title</th><th>Business unit</th><th>Grade</th><th>Headcount</th><th>Reports to (role)</th><th>Spec refs</th><th>This version</th></tr>${ROLES.map((r) => `<tr data-r="${r.id}" style="cursor:pointer" class="${r.id === openRole ? "clux-on" : ""}"><td class="mono">${r.id}</td><td>${esc(r.title)}</td><td>${esc(r.unit)}</td><td class="mono">${r.grade}</td><td class="mono">${r.hc}</td><td class="small">${esc(r.to)}</td><td class="mono small">${r.src.join("; ")}</td><td>${s.perRole[r.id].fully ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'}</td></tr>`).join("")}</table>`;
    $("clux-hr").querySelectorAll("tr[data-r]").forEach((tr) => (tr.onclick = () => { openRole = tr.dataset.r; $("clux-role").value = openRole; run(); }));
    drawRole(s);
  }

  function drawRole(s) {
    const r = ROLE[openRole], v = lastMap[r.id] || {};
    const cited = new Set(Object.values(v).filter(Boolean).map(String));
    $("clux-src").innerHTML = `<div class="small note" style="margin-bottom:6px">Planted trap: ${esc(r.trap)}</div>` + r.src.map((d) => `<div class="clux-doc"><div class="clux-h">${d} · ${esc(DOCS[d].kind)} · ${esc(DOCS[d].title)} · last updated ${DOCS[d].updated}</div>${DOCS[d].lines.map((ln, i) => {
      const ref = `${d}:${i + 1}`;
      return `<div class="clux-ln${ln.sup ? " clux-sup" : ln.t.length ? " clux-hit" : ""}"><span class="clux-n">${i + 1}</span><span>${esc(ln.x)}${ln.t.length ? ` <span class="pill info">${ln.t.join(", ")}</span>` : ""}${ln.sup ? ` <span class="pill warn">superseded by ${ln.sup}</span>` : ""}${cited.has(ref) ? ` <span class="pill ${ln.sup || !ln.t.length ? "bad" : "good"}">cited</span>` : ""}</span></div>`;
    }).join("")}</div>`).join("");
    const rows = s.perRole[r.id].rows;
    $("clux-gold").innerHTML = `<table><tr><th>Task</th><th>Hand map evidence</th><th>This version</th></tr>${rows.map((x) => `<tr><td class="small"><span class="mono">${esc(x.t)}</span> ${TASKS[x.t] ? esc(TASKS[x.t].name) : "(unknown task code)"}</td>
      <td class="mono small">${x.inGold ? GOLD[r.id][x.t].join(", ") : "none"}</td>
      <td class="small">${x.missed ? '<span class="pill bad">missed</span>' : `${x.inGold ? '<span class="pill good">real task</span>' : '<span class="pill bad">invented</span>'} <span class="mono">${esc(x.ref == null ? "null" : x.ref)}</span>${x.chk.ok ? "" : `<div class="note">${esc(x.chk.why)}</div>`}`}</td></tr>`).join("")}</table>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("clux-role").innerHTML = ROLES.map((r) => `<option value="${r.id}">${r.id} · ${esc(r.title)} · ${esc(r.unit)}</option>`).join("");
    $("clux-role").onchange = () => { openRole = $("clux-role").value; run(); };
    $("clux-th").oninput = run;
    $("clux-fmt").innerHTML = `Format: <code>{"R01": {"T05": "JD-101:2", "T07": null}, ...}</code>, one object per role record, task code to the source line that evidences it (document id, colon, line number). Duplication and combined-role findings are computed from the mapping, so a finding is traceable only when every task link under it cites a valid line.`;
    $("clux-ta").value = fmtJSON(VERSIONS[current].map);
    $("clux-go").onclick = run;
    drawTabs(); run();
  });

  // exposed for the Node test harness only
  if (typeof window !== "undefined") window.__clux = { ROLES, DOCS, TASKS, GOLD, GOLD_LINKS, GOLD_MAP, VERSIONS, score, findings, dupCost, checkRef };
})();
