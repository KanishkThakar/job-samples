/* Member record merge and update test set (demo). Seven small invented member directories, each with a starting
   member list and an edit history (CSV imports, chapter lists and members' own profile edits) with hard cases planted
   on purpose: two classmates with the same name and class year, a surname and email changed in one edit, an old
   import applied after a newer self-edit, title and company swapped in an import row, one member listed by two
   chapters, and plain updates that should apply cleanly. Each case is marked with the records a correct directory
   should end with. Each release is a set of merge rules; the tool replays every history under those rules and reports
   wrong merges, missed duplicates, overwritten edits and wrong fields. Members are invented, emails are on
   example.com, and no sensitive trait is stored or inferred. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const FIELDS = ["name", "email", "title", "company", "phone", "chapters"];
  const show = (v) => (v == null || v === "" ? "(no value)" : Array.isArray(v) ? v.join(", ") || "none" : String(v));

  // start: records after the first upload (rid, fields, and the date each field was last written).
  // events: applied in this order. `ts` is when the data was true at its source (export date or edit time).
  const CASES = [
    { id: "C1", trap: "same-name classmates", start: [
        { rid: "m1", name: "Rowan Ellery", year: 2019, email: "r.ellery@example.com", title: "Engineer", company: "Copperlode", phone: "+1 555 0101", chapters: ["Northgate"], ts: "2026-03-01" },
        { rid: "m2", name: "Rowan Ellery", year: 2019, email: "rowan.e@example.com", title: "Designer", company: "Fernhallow Studio", phone: "+1 555 0102", chapters: ["Northgate"], ts: "2026-03-01" }],
      events: [{ kind: "import", src: "career-office.csv", ts: "2026-11-01", row: { name: "Rowan Ellery", year: 2019, email: "rowan.e@example.com", company: "Brindlecove Labs", title: "Design Lead" } }],
      gold: { m1: { company: "Copperlode", title: "Engineer" }, m2: { company: "Brindlecove Labs", title: "Design Lead" } } },
    { id: "C2", trap: "name and email changed together", start: [
        { rid: "m1", name: "Imogen Tarrow", year: 2016, email: "itarrow@example.com", title: "Associate", company: "Quarrystone Group", phone: "", chapters: ["Lakeside"], ts: "2026-02-10" }],
      events: [{ kind: "self", rid: "m1", ts: "2026-10-02", set: { name: "Imogen Castell", email: "imogen.castell@example.com" } },
        { kind: "import", src: "lakeside-roster.csv", ts: "2026-11-20", row: { name: "Imogen Tarrow", year: 2016, email: "itarrow@example.com", phone: "+1 555 0142" } }],
      gold: { m1: { name: "Imogen Castell", email: "imogen.castell@example.com", phone: "+1 555 0142" } } },
    { id: "C3", trap: "stale import over newer edit", start: [
        { rid: "m1", name: "Dorian Quell", year: 2012, email: "dquell@example.com", title: "Analyst", company: "Saltmarsh Advisory", phone: "+1 555 0133", chapters: ["Northgate"], ts: "2026-06-01" }],
      events: [{ kind: "self", rid: "m1", ts: "2026-11-10", set: { title: "Engagement Lead" } },
        { kind: "import", src: "export-september.csv", ts: "2026-09-01", row: { name: "Dorian Quell", year: 2012, email: "dquell@example.com", title: "Analyst", phone: "+1 555 0133" } }],
      gold: { m1: { title: "Engagement Lead" } } },
    { id: "C4", trap: "title and company swapped", start: [
        { rid: "m1", name: "Wren Talloway", year: 2020, email: "wren.t@example.com", title: "Student", company: "", phone: "", chapters: ["Lakeside"], ts: "2026-01-15" }],
      events: [{ kind: "import", src: "placement-team.csv", ts: "2026-10-05", row: { name: "Wren Talloway", year: 2020, email: "wren.t@example.com", title: "Halvecrest Partners", company: "Product Manager" } }],
      gold: { m1: { title: "Product Manager", company: "Halvecrest Partners" } } },
    { id: "C5", trap: "member in two chapters", start: [],
      events: [{ kind: "import", src: "lakeside-chapter.csv", ts: "2026-09-12", row: { name: "Esme Varga", year: 2014, email: "esme.varga@example.com", title: "Teacher", company: "Pinewold School", chapter: "Lakeside" } },
        { kind: "import", src: "northgate-chapter.csv", ts: "2026-09-14", row: { name: "Esme Varga", year: 2014, email: "esme.varga@example.com", title: "Teacher", company: "Pinewold School", chapter: "Northgate" } }],
      gold: { new1: { name: "Esme Varga", year: 2014, email: "esme.varga@example.com", title: "Teacher", company: "Pinewold School", phone: "", chapters: ["Lakeside", "Northgate"] } } },
    { id: "C6", trap: "plain update", start: [
        { rid: "m1", name: "Felix Ambrin", year: 2018, email: "felix.ambrin@example.com", title: "Consultant", company: "Ottermead", phone: "+1 555 0150", chapters: ["Northgate"], ts: "2026-04-20" }],
      events: [{ kind: "self", rid: "m1", ts: "2026-12-01", set: { phone: "+1 555 0151" } }],
      gold: { m1: { phone: "+1 555 0151" } } },
    { id: "C7", trap: "plain update", start: [
        { rid: "m1", name: "Hana Brecks", year: 2021, email: "hana.brecks@example.com", title: "Junior Developer", company: "Lanternfold", phone: "", chapters: ["Lakeside"], ts: "2026-05-05" }],
      events: [{ kind: "import", src: "career-office.csv", ts: "2026-11-01", row: { name: "Hana Brecks", year: 2021, email: "hana.brecks@example.com", title: "Developer", company: "Lanternfold" } }],
      gold: { m1: { title: "Developer" } } },
  ];
  const ROLE_WORDS = /\b(manager|lead|engineer|analyst|developer|designer|director|consultant|teacher|associate|student)\b/i;
  const ORG_WORDS = /\b(partners|labs|group|ltd|studio|school|advisory)\b/i;

  const CORRECT = { match: "email_history", conflict: "timestamp", fields: "validate", chapters: "person" };
  const OPTIONS = {
    match: [["email_history", "match on current or past email"], ["current_email", "match on current email only"], ["name_year", "match on name and class year"]],
    conflict: [["timestamp", "newer source date wins per field"], ["applied", "last applied write wins"]],
    fields: [["validate", "check title and company look right, swap if reversed"], ["none", "copy fields as given"]],
    chapters: [["person", "one record per person, chapters as a list"], ["row", "one record per chapter list row"]],
  };
  const LABEL = { match: "Matching", conflict: "Conflicts", fields: "Field checks", chapters: "Chapters" };
  const RELEASES = {
    "Release 1": { match: "name_year", conflict: "applied", fields: "none", chapters: "person" },
    "Release 2": { match: "email_history", conflict: "timestamp", fields: "validate", chapters: "row" },
  };

  function replay(C, cfg) {
    const recs = C.start.map((r) => ({ rid: r.rid, name: r.name, year: r.year, email: r.email, past: [], title: r.title, company: r.company, phone: r.phone, chapters: r.chapters.slice(), at: Object.fromEntries(FIELDS.map((f) => [f, r.ts])), src: {} }));
    let n = 0;
    const write = (rec, f, v, ts, src) => { if (cfg.conflict === "timestamp" && rec.at[f] && rec.at[f] > ts) return; if (f === "email" && rec.email !== v && rec.email) rec.past.push(rec.email); rec[f] = v; rec.at[f] = ts; rec.src[f] = src; };
    C.events.forEach((e) => {
      if (e.kind === "self") { const rec = recs.find((r) => r.rid === e.rid); Object.entries(e.set).forEach(([f, v]) => write(rec, f, v, e.ts, "self-edit")); return; }
      const row = Object.assign({}, e.row);
      if (cfg.fields === "validate" && row.title && row.company && ORG_WORDS.test(row.title) && ROLE_WORDS.test(row.company)) [row.title, row.company] = [row.company, row.title];
      let rec;
      if (cfg.match === "email_history") rec = recs.find((r) => r.email === row.email || r.past.includes(row.email));
      else if (cfg.match === "current_email") rec = recs.find((r) => r.email === row.email);
      else rec = recs.find((r) => r.name === row.name && r.year === row.year);
      if (rec && row.chapter && cfg.chapters === "row" && !rec.chapters.includes(row.chapter)) rec = null;
      if (!rec) {
        n += 1; rec = { rid: "new" + n, name: row.name, year: row.year, email: row.email, past: [], title: "", company: "", phone: "", chapters: [], at: {}, src: {} };
        recs.push(rec);
      }
      ["title", "company", "phone"].forEach((f) => { if (row[f] != null && row[f] !== "") write(rec, f, row[f], e.ts, e.src); });
      if (row.chapter && !rec.chapters.includes(row.chapter)) rec.chapters.push(row.chapter);
    });
    return recs;
  }

  // Gold records: the starting record with the hand-marked final values laid over it.
  function goldRecords(C) {
    const base = C.start.map((r) => Object.assign({}, r, { chapters: r.chapters.slice() }));
    return Object.entries(C.gold).map(([rid, g]) => Object.assign({}, base.find((r) => r.rid === rid) || {}, { rid }, g));
  }
  const same = (a, b) => (Array.isArray(a) || Array.isArray(b) ? show(a) === show(b) : show(a) === show(b));

  function grade(C, cfg) {
    const got = replay(C, cfg), gold = goldRecords(C), errs = [], used = new Set();
    gold.forEach((g) => {
      const r = got.find((x) => x.rid === g.rid) || (g.rid.startsWith("new") ? got.find((x) => x.email === g.email) : null);
      if (!r) { errs.push(["dup", `${g.name}: no record found`]); return; }
      used.add(r);
      FIELDS.forEach((f) => {
        if (g[f] === undefined || same(r[f], g[f])) return;
        const other = gold.find((o) => o !== g && same(o[f], r[f]));
        if (other) errs.push(["merge", `${g.name} (${g.email}): ${f} is ${show(r[f])}, which belongs to ${other.email}`]);
        else if (r.src[f] && r.src[f] !== "self-edit" && C.events.some((e) => e.kind === "self" && e.set[f] === g[f])) errs.push(["overwrite", `${g.name}: ${f} ${show(g[f])} from the member's own edit was overwritten by ${r.src[f]} with ${show(r[f])}`]);
        else errs.push(["field", `${g.name}: ${f} is ${show(r[f])}, should be ${show(g[f])}`]);
      });
    });
    got.filter((r) => !used.has(r)).forEach((r) => errs.push(["dup", `extra record for ${r.name} (${r.email}${r.chapters.length ? ", " + r.chapters.join(", ") : ""}), a duplicate of a member already listed`]));
    return { C, got, gold, errs, ok: !errs.length };
  }
  function scoreAll(cfg) {
    const res = CASES.map((C) => grade(C, cfg));
    const count = (k) => res.reduce((n, r) => n + r.errs.filter((e) => e[0] === k).length, 0);
    return { res, merge: count("merge"), dup: count("dup"), overwrite: count("overwrite"), field: count("field"), passed: res.filter((r) => r.ok).length };
  }

  let ver = "Release 1", onlyBad = false;
  const custom = Object.assign({}, RELEASES["Release 2"]);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const KIND = { merge: "wrong merge", dup: "missed duplicate", overwrite: "overwritten edit", field: "wrong field" };

  function recTable(recs, title) {
    return `<div class="label">${title}</div><div class="tablewrap"><table><thead><tr><th>Name</th><th>Email</th><th>Title</th><th>Company</th><th>Phone</th><th>Chapters</th></tr></thead><tbody>${recs.map((r) => `<tr><td>${esc(r.name)} <span class="note small">${r.year}</span></td><td class="mono small">${esc(show(r.email))}</td><td>${esc(show(r.title))}</td><td>${esc(show(r.company))}</td><td class="mono small">${esc(show(r.phone))}</td><td>${esc(show(r.chapters))}</td></tr>`).join("")}</tbody></table></div>`;
  }
  function history(C) {
    return `<ol class="small" style="margin:4px 0 0;padding-left:18px">${C.events.map((e) => e.kind === "self" ? `<li>Member's own edit, ${e.ts}: ${Object.entries(e.set).map(([f, v]) => `${f} → ${esc(v)}`).join("; ")}</li>` : `<li>Import <span class="mono">${esc(e.src)}</span>, data as of ${e.ts}: ${Object.entries(e.row).map(([f, v]) => `${f} ${esc(v)}`).join("; ")}</li>`).join("")}</ol>`;
  }

  function render() {
    $("dyx-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("dyx-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), base = scoreAll(RELEASES["Release 1"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("dyx-stats").innerHTML = stat(A.merge, "wrong merges") + stat(A.dup, "missed duplicates") + stat(A.overwrite, "overwritten edits")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">directories end right${A.field ? ` <span class="mono">(${A.field} wrong field${A.field > 1 ? "s" : ""})</span>` : ""}</div></div>`;
    if (ver === "Release 1") $("dyx-reg").textContent = "Release 1 is the baseline. A case passes when the directory ends with exactly the hand-marked records: no extra records and every marked field equal.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !base.res[i].ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.ok && base.res[i].ok).map((x) => x.C.id);
      $("dyx-reg").innerHTML = `Against Release 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("dyx-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const kinds = [...new Set(x.errs.map((e) => e[0]))];
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${x.C.id} · ${esc(x.C.trap)}</b><span>${x.ok ? '<span class="pill good">pass</span>' : kinds.map((k) => `<span class="pill bad">${KIND[k]}</span>`).join(" ")}</span></div>
        <div class="label" style="margin-top:6px">Edit history, in the order it arrives</div>${history(x.C)}
        ${x.errs.length ? `<ul class="small" style="margin:6px 0 0;padding-left:18px;color:var(--bad)">${x.errs.map((e) => `<li>${esc(e[1])}</li>`).join("")}</ul>` : ""}
        <div class="grid2" style="margin-top:8px"><div>${recTable(x.gold, "Marked correct records")}</div><div>${recTable(x.got, "Directory after " + esc(ver))}</div></div></div>`;
    }).join("") || '<p class="note">Every case passes for this release.</p>';
  }
  function renderStatic() {
    $("dyx-custom").innerHTML = `<div class="label">Build your own merge rules</div><div class="grid2">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="dyx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("dyx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("dyx-filter").onchange = () => { onlyBad = $("dyx-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("dyx-c-" + k).onchange = () => { custom[k] = $("dyx-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { CASES, replay, scoreAll, RELEASES, CORRECT };
})();
