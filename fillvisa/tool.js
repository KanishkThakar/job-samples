/* Immigration PDF field mapping test set (demo). Nine invented answer sets for three releases of two invented forms
   from an invented country (Quorvia), with hard cases planted on purpose: a name longer than its PDF field, dates for
   fields that expect different formats, checkbox pairs that share one field name, a conditional part that must stay
   blank when an earlier answer is No, a new form edition whose fields were renamed and moved, and plain answers that
   should fill simply. Every answer set is marked by hand with the value each PDF field should hold. Each filler release
   is a set of mapping behaviours; the tool fills every form release with it, applies each field's character limit the
   way a PDF viewer would, and reports cut-off text, wrong boxes, filled sections that should be blank, fields left
   empty and other wrong values. Forms, form codes, countries, applicants and rules are invented placeholders, not
   real government forms and not legal or immigration advice. Everything runs in this page.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented form releases. type: text (max = character limit of the PDF field), date (fmt printed on the form),
  // check (boxes that share one field name; each box has its own export value). gate: part answered only when gate holds.
  const T = (name, label, max, src, gate) => ({ name, label, type: "text", max, src, gate });
  const D = (name, label, fmt, src, gate) => ({ name, label, type: "date", max: 10, fmt, src, gate });
  const C = (name, label, boxes, src) => ({ name, label, type: "check", boxes, src });
  const VIS = { key: "visited", eq: "Y" }, EMP = { key: "employed", eq: "Y" };
  const EDS = {
    "QV-210 Edition A": { form: "QV-210", title: "Visitor Stay Extension Request", ref: "See Part 9", fields: [
      T("P1_Family", "Family name", 20, "family"), T("P1_Given", "Given names", 20, "given"), D("P1_DOB", "Date of birth", "DD/MM/YYYY", "dob"),
      C("P2_Marital_a", "Marital status (box pair 1)", [["S", "Single"], ["M", "Married"]], "marital"), C("P2_Marital_b", "Marital status (box pair 2)", [["D", "Divorced"], ["W", "Widowed"]], "marital"),
      C("P2_Visited", "Visited Quorvia before?", [["Y", "Yes"], ["N", "No"]], "visited"),
      D("P3_EntryDate", "Previous entry date", "DD/MM/YYYY", "prevEntry", VIS), T("P3_PermitNo", "Previous permit number", 12, "prevPermit", VIS),
      T("P4_Line1", "Daytime phone", 15, "phone"), T("P4_Line2", "Email", 40, "email"), { name: "P9_Additional", label: "Part 9. Additional information", type: "cont", max: 200 }] },
    "QV-210 Edition B": { form: "QV-210", title: "Visitor Stay Extension Request", ref: "See Part 9", fields: [
      T("Pt1_FamilyName", "Family name", 24, "family"), T("Pt1_GivenName", "Given names", 24, "given"), D("Pt1_BirthDate", "Date of birth", "YYYY-MM-DD", "dob"),
      C("Pt2_Marital_a", "Marital status (box pair 1)", [["M", "Married"], ["S", "Single"]], "marital"), C("Pt2_Marital_b", "Marital status (box pair 2)", [["W", "Widowed"], ["D", "Divorced"]], "marital"),
      C("Pt2_Visited", "Visited Quorvia before?", [["Y", "Yes"], ["N", "No"]], "visited"),
      D("Pt3_EntryDate", "Previous entry date", "YYYY-MM-DD", "prevEntry", VIS), T("Pt3_PermitNo", "Previous permit number", 12, "prevPermit", VIS),
      T("P4_Line1", "Address in Quorvia", 40, "address"), T("P5_Line1", "Daytime phone", 15, "phone"), T("P5_Line2", "Email", 40, "email"),
      { name: "Pt9_Additional", label: "Part 9. Additional information", type: "cont", max: 200 }] },
    "QV-305 Edition A": { form: "QV-305", title: "Household Sponsor Statement", ref: "See Section 9", fields: [
      T("S1_Family", "Sponsor family name", 16, "family"), T("S1_Given", "Sponsor given names", 16, "given"), D("S1_DOB", "Sponsor date of birth", "MM/DD/YYYY", "dob"),
      T("S2_Household", "Household size", 2, "household"), C("S2_Employed", "Currently employed?", [["Y", "Yes"], ["N", "No"]], "employed"),
      T("S3_Employer", "Employer name", 30, "employer", EMP), T("S3_Income", "Annual income", 10, "income", EMP),
      { name: "S9_Additional", label: "Section 9. Additional information", type: "cont", max: 200 }] },
  };
  const RULES = ["If an answer has more characters than its field holds, write ‘See Part 9’ (QV-305: ‘See Section 9’) in the field and put ‘label: full answer’ in the additional information part, several joined by ‘; ’.",
    "Write each date in the format printed on that field: QV-210 Edition A DD/MM/YYYY, Edition B YYYY-MM-DD, QV-305 MM/DD/YYYY.",
    "Part 3 of QV-210 is answered only when ‘Visited Quorvia before?’ is Yes; Section 3 of QV-305 only when the sponsor is employed. Otherwise those fields stay blank.",
    "Boxes that share one field name are told apart by their export value: tick the box whose value matches the answer and leave the other boxes in that field off.",
    "Edition B renamed most fields and moved contact details from Part 4 to Part 5; P4_Line1 now holds the address."];

  // Invented applicants and answer sets. stale: answers left over from an earlier draft of the intake.
  // gold: the value every PDF field should hold, marked by hand ("" = blank or no box ticked).
  const SETS = [
    { id: "F1", trap: "plain answers", ed: "QV-210 Edition A", who: "Asel Mira Dovrin",
      a: { family: "Dovrin", given: "Asel Mira", dob: "1992-08-23", marital: "S", visited: "Y", prevEntry: "2024-06-17", prevPermit: "QP9004417", phone: "555-0142", email: "asel.dovrin@example.com" },
      gold: { P1_Family: "Dovrin", P1_Given: "Asel Mira", P1_DOB: "23/08/1992", P2_Marital_a: "S", P2_Marital_b: "", P2_Visited: "Y", P3_EntryDate: "17/06/2024", P3_PermitNo: "QP9004417", P4_Line1: "555-0142", P4_Line2: "asel.dovrin@example.com", P9_Additional: "" } },
    { id: "F2", trap: "long name", ed: "QV-210 Edition A", who: "Remy Quillfeather-Ostrowanski",
      a: { family: "Quillfeather-Ostrowanski", given: "Remy", dob: "1987-02-09", marital: "S", visited: "Y", prevEntry: "2025-11-30", prevPermit: "QP9007321", phone: "555-0158", email: "remy.qo@example.com" },
      gold: { P1_Family: "See Part 9", P1_Given: "Remy", P1_DOB: "09/02/1987", P2_Marital_a: "S", P2_Marital_b: "", P2_Visited: "Y", P3_EntryDate: "30/11/2025", P3_PermitNo: "QP9007321", P4_Line1: "555-0158", P4_Line2: "remy.qo@example.com", P9_Additional: "Family name: Quillfeather-Ostrowanski" } },
    { id: "F3", trap: "date format", ed: "QV-210 Edition B", who: "Noor Elsabet Taskell",
      a: { family: "Taskell", given: "Noor Elsabet", dob: "1990-04-07", marital: "M", visited: "Y", prevEntry: "2023-09-14", prevPermit: "QP9001186", address: "3 Copperleaf Yard, Velmarra", phone: "555-0167", email: "noor.taskell@example.com" },
      gold: { Pt1_FamilyName: "Taskell", Pt1_GivenName: "Noor Elsabet", Pt1_BirthDate: "1990-04-07", Pt2_Marital_a: "M", Pt2_Marital_b: "", Pt2_Visited: "Y", Pt3_EntryDate: "2023-09-14", Pt3_PermitNo: "QP9001186", P4_Line1: "3 Copperleaf Yard, Velmarra", P5_Line1: "555-0167", P5_Line2: "noor.taskell@example.com", Pt9_Additional: "" } },
    { id: "F4", trap: "shared checkbox field", ed: "QV-210 Edition A", who: "Odile Vrennick",
      a: { family: "Vrennick", given: "Odile", dob: "1958-12-01", marital: "W", visited: "N", phone: "555-0131", email: "odile.v@example.com" },
      gold: { P1_Family: "Vrennick", P1_Given: "Odile", P1_DOB: "01/12/1958", P2_Marital_a: "", P2_Marital_b: "W", P2_Visited: "N", P3_EntryDate: "", P3_PermitNo: "", P4_Line1: "555-0131", P4_Line2: "odile.v@example.com", P9_Additional: "" } },
    { id: "F5", trap: "skipped conditional section", ed: "QV-210 Edition A", who: "Kestrin Avaloe", stale: ["prevEntry", "prevPermit"],
      a: { family: "Avaloe", given: "Kestrin", dob: "2001-01-19", marital: "S", visited: "N", prevEntry: "2021-03-15", prevPermit: "QP9005530", phone: "555-0176", email: "kestrin.avaloe@example.com" },
      gold: { P1_Family: "Avaloe", P1_Given: "Kestrin", P1_DOB: "19/01/2001", P2_Marital_a: "S", P2_Marital_b: "", P2_Visited: "N", P3_EntryDate: "", P3_PermitNo: "", P4_Line1: "555-0176", P4_Line2: "kestrin.avaloe@example.com", P9_Additional: "" } },
    { id: "F6", trap: "new form edition", ed: "QV-210 Edition B", who: "Tobiah Halvorsk",
      a: { family: "Halvorsk", given: "Tobiah", dob: "1985-10-28", marital: "M", visited: "N", address: "41 Saltmarsh Lane, Orrenby", phone: "555-0189", email: "tobiah.h@example.com" },
      gold: { Pt1_FamilyName: "Halvorsk", Pt1_GivenName: "Tobiah", Pt1_BirthDate: "1985-10-28", Pt2_Marital_a: "M", Pt2_Marital_b: "", Pt2_Visited: "N", Pt3_EntryDate: "", Pt3_PermitNo: "", P4_Line1: "41 Saltmarsh Lane, Orrenby", P5_Line1: "555-0189", P5_Line2: "tobiah.h@example.com", Pt9_Additional: "" } },
    { id: "F7", trap: "date format", ed: "QV-305 Edition A", who: "Imre Solenne Thraxley (sponsor)", stale: ["employer", "income"],
      a: { family: "Thraxley", given: "Imre Solenne", dob: "1988-11-03", household: "4", employed: "N", employer: "Marrowgate Tile Works", income: "39500" },
      gold: { S1_Family: "Thraxley", S1_Given: "Imre Solenne", S1_DOB: "11/03/1988", S2_Household: "4", S2_Employed: "N", S3_Employer: "", S3_Income: "", S9_Additional: "" } },
    { id: "F8", trap: "plain answers", ed: "QV-305 Edition A", who: "Pell Ashgrove-Telm (sponsor)",
      a: { family: "Ashgrove-Telm", given: "Pell", dob: "1975-05-05", household: "3", employed: "Y", employer: "Quenby Freight Co", income: "48200" },
      gold: { S1_Family: "Ashgrove-Telm", S1_Given: "Pell", S1_DOB: "05/05/1975", S2_Household: "3", S2_Employed: "Y", S3_Employer: "Quenby Freight Co", S3_Income: "48200", S9_Additional: "" } },
    { id: "F9", trap: "long name", ed: "QV-210 Edition B", who: "Marisolde Anwen Teodora Vantervelde-Quorrin-Ashby",
      a: { family: "Vantervelde-Quorrin-Ashby", given: "Marisolde Anwen Teodora", dob: "1979-06-30", marital: "D", visited: "Y", prevEntry: "2026-02-11", prevPermit: "QP9008842", address: "9 Wicker Steps, Velmarra", phone: "555-0193", email: "m.vantervelde@example.com" },
      gold: { Pt1_FamilyName: "See Part 9", Pt1_GivenName: "Marisolde Anwen Teodora", Pt1_BirthDate: "1979-06-30", Pt2_Marital_a: "", Pt2_Marital_b: "D", Pt2_Visited: "Y", Pt3_EntryDate: "2026-02-11", Pt3_PermitNo: "QP9008842", P4_Line1: "9 Wicker Steps, Velmarra", P5_Line1: "555-0193", P5_Line2: "m.vantervelde@example.com", Pt9_Additional: "Family name: Vantervelde-Quorrin-Ashby" } },
  ];
  const ANSWER_LABEL = { family: "Family name", given: "Given names", dob: "Date of birth", marital: "Marital status", visited: "Visited Quorvia before?", prevEntry: "Previous entry date", prevPermit: "Previous permit number", address: "Address in Quorvia", phone: "Daytime phone", email: "Email", household: "Household size", employed: "Currently employed?", employer: "Employer name", income: "Annual income" };
  const CODE = { S: "Single", M: "Married", D: "Divorced", W: "Widowed", Y: "Yes", N: "No" };

  // Filler releases: mapping behaviours. Custom lets you pick each one.
  const OPTIONS = {
    name: [["cut", "write the full answer; the field cuts it at its limit"], ["cont", "‘See Part 9’ and full answer in Part 9"]],
    date: [["dmy", "always DD/MM/YYYY"], ["iso", "as typed in intake (YYYY-MM-DD)"], ["form", "format printed on each field"]],
    check: [["first", "tick the first box of the field"], ["export", "tick the box whose export value matches"]],
    cond: [["any", "fill every stored answer"], ["respect", "leave gated parts blank when the gate is No"]],
    edition: [["old", "reuse the Edition A field map"], ["per", "one field map per edition"]],
  };
  const LABEL = { name: "Answer longer than its field", date: "Dates", check: "Boxes that share a field name", cond: "Conditional parts", edition: "QV-210 field map" };
  const VERSIONS = {
    "Filler v1": { name: "cut", date: "dmy", check: "first", cond: "respect", edition: "old" },
    "Filler v2": { name: "cont", date: "form", check: "export", cond: "any", edition: "per" },
  };
  const custom = Object.assign({}, VERSIONS["Filler v1"]);

  const fmtDate = (iso, fmt) => { const [y, m, d] = iso.split("-"); return fmt.replace("YYYY", y).replace("MM", m).replace("DD", d); };
  // Fill one answer set with one release. Returns what the filler meant to write and what the PDF ends up holding.
  function fill(S, cfg) {
    const ed = EDS[S.ed], mapEd = cfg.edition === "old" && ed.form === "QV-210" ? EDS["QV-210 Edition A"] : ed;
    const meant = {}, overflow = [];
    for (const f of mapEd.fields) {
      if (f.type === "cont") continue;
      const raw = S.a[f.src];
      let v = "";
      if (f.gate && cfg.cond === "respect" && S.a[f.gate.key] !== f.gate.eq) v = "";
      else if (raw === undefined || raw === "") v = "";
      else if (f.type === "date") v = fmtDate(raw, cfg.date === "form" ? f.fmt : cfg.date === "dmy" ? "DD/MM/YYYY" : "YYYY-MM-DD");
      else if (f.type === "check") v = f.boxes.some((b) => b[0] === raw) ? (cfg.check === "export" ? raw : f.boxes[0][0]) : "";
      else v = raw;
      if (f.type === "text" && cfg.name === "cont" && v.length > f.max) { overflow.push(f.label + ": " + v); v = mapEd.ref; }
      meant[f.name] = v;
    }
    const cf = mapEd.fields.find((f) => f.type === "cont");
    if (cf) meant[cf.name] = overflow.join("; ");
    const pdf = {}, cut = {}, lost = [];
    ed.fields.forEach((f) => (pdf[f.name] = ""));
    for (const [n, v] of Object.entries(meant)) {
      const f = ed.fields.find((x) => x.name === n);
      if (!f) { if (v !== "") lost.push(n); continue; }
      if (f.type === "check") pdf[n] = f.boxes.some((b) => b[0] === v) ? v : "";
      else if (v.length > f.max) { pdf[n] = v.slice(0, f.max); cut[n] = true; }
      else pdf[n] = v;
    }
    return { ed, pdf, cut, lost, meant };
  }
  const CATS = ["cut-off text", "wrong box", "filled, should be blank", "left empty", "wrong value"];
  function classify(f, got, exp, wasCut) {
    if (got === exp) return "ok";
    if (wasCut) return "cut-off text";
    if (exp !== "" && got === "") return "left empty";
    if (exp === "" && got !== "") return "filled, should be blank";
    if (f.type === "check") return "wrong box";
    return "wrong value";
  }
  function scoreAll(cfg) {
    const res = SETS.map((S) => {
      const r = fill(S, cfg);
      const rows = r.ed.fields.map((f) => { const got = r.pdf[f.name], exp = S.gold[f.name]; return { f, got, exp, out: classify(f, got, exp, !!r.cut[f.name]) }; });
      return { S, r, rows, bad: rows.filter((x) => x.out !== "ok").length };
    });
    const all = res.flatMap((x) => x.rows), counts = {};
    CATS.forEach((c) => (counts[c] = all.filter((x) => x.out === c).length));
    return { res, counts, fields: all.length, wrong: all.filter((x) => x.out !== "ok").length, setsOk: res.filter((x) => x.bad === 0).length };
  }

  // Rendering.
  let ver = "Filler v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const show = (v) => (v === "" ? '<span class="note">(blank)</span>' : `<span class="mono">${esc(v)}</span>`);
  const boxes = (f, v) => f.boxes.map((b) => `<span class="mono" style="margin-right:8px">${b[0] === v ? "☒" : "☐"} ${esc(b[1])} <span class="note">/${b[0]}</span></span>`).join("");
  const cell = (f, v) => (f.type === "check" ? boxes(f, v) : show(v));
  const PILL = { ok: "good", "cut-off text": "bad", "wrong box": "bad", "filled, should be blank": "warn", "left empty": "warn", "wrong value": "bad" };
  function render() {
    $("fvq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("fvq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), base = ver === "Filler v1" ? null : scoreAll(VERSIONS["Filler v1"]);
    const stat = (v, l, tone) => `<div class="card"><div class="stat" style="color:var(--${tone})">${v}</div><div class="small note">${l}</div></div>`;
    $("fvq-stats").innerHTML = stat(`${A.setsOk}<small> / ${SETS.length}</small>`, "answer sets where every field is right", A.setsOk === SETS.length ? "good" : "warn")
      + stat(`${A.wrong}<small> / ${A.fields}</small>`, "PDF fields that differ from the hand-marked value", A.wrong ? "bad" : "good")
      + CATS.map((c) => stat(A.counts[c], c, A.counts[c] ? "bad" : "good")).join("");
    if (!base) $("fvq-reg").textContent = "Filler v1 is the baseline. A field is right only when the PDF holds exactly the hand-marked value after the field's character limit is applied.";
    else {
      const fixed = A.res.filter((x, i) => x.bad === 0 && base.res[i].bad > 0).map((x) => x.S.id);
      const broke = A.res.flatMap((x, i) => x.rows.filter((r, j) => r.out !== "ok" && base.res[i].rows[j].out === "ok").map((r) => x.S.id + " " + r.f.name));
      $("fvq-reg").innerHTML = `Against Filler v1: answer sets now fully right <b>${fixed.join(", ") || "none"}</b>; fields that were right in Filler v1 and are now wrong <b>${broke.length ? broke.length + " (" + esc(broke.join(", ")) + ")" : "none"}</b>.`;
    }
    $("fvq-eds").innerHTML = `<div class="label">Fields right, by form release</div>` + Object.keys(EDS).map((e) => {
      const rows = A.res.filter((x) => x.S.ed === e).flatMap((x) => x.rows), p = rows.filter((x) => x.out === "ok").length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:150px">${e}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / rows.length}%;background:var(--${p === rows.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${rows.length}</span></div>`;
    }).join("") + `<div class="label" style="margin-top:12px">Answer sets right, by planted case</div>` + [...new Set(SETS.map((S) => S.trap))].map((t) => {
      const xs = A.res.filter((x) => x.S.trap === t), p = xs.filter((x) => x.bad === 0).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:150px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("fvq-sets").innerHTML = A.res.filter((x) => !onlyBad || x.bad).map((x) => {
      const S = x.S, E = EDS[S.ed];
      const ans = Object.entries(S.a).map(([k, v]) => `<tr><td class="small">${ANSWER_LABEL[k]}</td><td class="small mono">${esc(CODE[v] && (k === "marital" || k === "visited" || k === "employed") ? CODE[v] : v)}${S.stale && S.stale.includes(k) ? ' <span class="pill warn">left from an earlier draft</span>' : ""}</td></tr>`).join("");
      const rows = x.rows.map((y) => `<tr><td class="small mono">${esc(y.f.name)}<div class="note">${esc(y.f.label)}${y.f.type === "text" || y.f.type === "cont" ? ` · max ${y.f.max}` : y.f.type === "date" ? ` · ${y.f.fmt}` : ""}</div></td><td class="small">${cell(y.f, y.got)}</td><td class="small">${cell(y.f, y.exp)}</td><td><span class="pill ${PILL[y.out]}">${y.out}</span></td></tr>`).join("");
      const lost = x.r.lost.length ? `<p class="note small" style="margin:6px 0 0">Written to field names this release of the form does not have, so they never reach the PDF: <span class="mono">${x.r.lost.map(esc).join(", ")}</span></p>` : "";
      return `<div class="case ${x.bad ? "fail" : "pass"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${S.id} · ${esc(S.who)}</b><span><span class="pill info">${S.trap}</span> <span class="pill info">${S.ed}</span> <span class="pill ${x.bad ? "bad" : "good"}">${x.bad ? x.bad + (x.bad === 1 ? " field wrong" : " fields wrong") : "every field right"}</span></span></div>
        <div class="note small">${E.form} ${esc(E.title)} (invented form, invented country)</div>
        <div class="grid2" style="margin-top:8px;grid-template-columns:1fr 2fr"><div><div class="label">Intake answers</div><div class="tablewrap"><table><tbody>${ans}</tbody></table></div></div>
        <div><div class="label">PDF fields after filling</div><div class="tablewrap"><table><thead><tr><th>Field</th><th>PDF holds</th><th>Hand-marked</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table></div>${lost}</div></div></div>`;
    }).join("") || '<p class="note">Every answer set fills right with this release.</p>';
  }
  function renderStatic() {
    $("fvq-custom").innerHTML = `<div class="label">Build your own filler release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="fvq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("fvq-rules").innerHTML = `<div class="label">Form rules used for the hand marking</div><ol class="small" style="margin:4px 0 0;padding-left:18px">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ol><p class="note" style="margin:8px 0 0">Invented placeholder rules for invented forms, not legal or immigration advice.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("fvq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("fvq-filter").onchange = () => { onlyBad = $("fvq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("fvq-c-" + k).onchange = () => { custom[k] = $("fvq-c-" + k).value; render(); }));
    render();
  });
})();
