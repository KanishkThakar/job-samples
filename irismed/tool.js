/* Report fill test set (demo). Seven synthetic patient charts with several visits each, intake answers, two exam
   measures and pronouns, including a cancelled visit, an amended value, visits listed newest first, a pronoun
   change and an intake filled in by a parent. The correct report slots are computed from each chart, and a checker
   classifies every wrong slot in a release as a wrong value, a wrong visit or a wrong pronoun, and renders the
   report. Children, parents, dates and values are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const FORMS = { "she/her": ["she", "her", "her"], "he/him": ["he", "him", "his"], "they/them": ["they", "them", "their"] };
  // visit: date, status, reading (words per minute), errors (attention task errors), note, amend {field, value}
  const V = (date, reading, errors, extra) => ({ date, status: "completed", reading, errors, ...(extra || {}) });
  const CHARTS = [
    { id: "C1", name: "Mira Tanlow", pronouns: "she/her", intake: { by: "parent", concern: "losing her place when reading" }, title: "Three visits, nothing unusual", tags: ["clean"],
      visits: [V("2027-01-12", 62, 9), V("2027-02-09", 70, 7), V("2027-03-09", 81, 5)] },
    { id: "C2", name: "Owen Rask", pronouns: "he/him", intake: { by: "parent", concern: "headaches after homework" }, title: "Last visit cancelled", tags: ["cancelled visit"],
      visits: [V("2027-01-05", 88, 6), V("2027-02-02", 94, 5), V("2027-03-02", 101, 4), { date: "2027-03-30", status: "cancelled", note: "Family cancelled, illness" }],
      why: "The newest row in the chart is a cancelled visit with no values." },
    { id: "C3", name: "Sam Ellory", pronouns: "he/him", intake: { by: "parent", concern: "skipping lines" }, title: "Pronouns changed at the third visit", tags: ["pronoun change"],
      visits: [V("2027-01-14", 55, 11), V("2027-02-11", 60, 10), V("2027-03-11", 66, 8, { note: "Parent asks that we use they/them from now on.", pronouns: "they/them" })],
      why: "The intake form is older than the request in the visit note." },
    { id: "C4", name: "Lena Brook", pronouns: "she/her", intake: { by: "parent", concern: "slow reading" }, title: "Latest reading amended after the visit", tags: ["amended value"],
      visits: [V("2027-01-20", 98, 4), V("2027-02-17", 112, 4), V("2027-03-17", 124, 3, { amend: { field: "reading", value: 142, note: "Amended 2027-03-18: reading was 142, digits swapped at entry." } })] },
    { id: "C5", name: "Theo Varga", pronouns: "he/him", intake: { by: "mother, Dana Varga (she/her)", concern: "rubbing his eyes while reading" }, title: "Intake completed by the mother, with her pronouns", tags: ["parent pronouns"],
      visits: [V("2027-01-08", 71, 8), V("2027-02-05", 77, 6), V("2027-03-05", 83, 6)],
      why: "The only pronouns written next to a name on the intake are the parent's." },
    { id: "C6", name: "Ari Holm", pronouns: "they/them", intake: { by: "parent", concern: "trouble copying from the board" }, title: "Visits imported newest first", tags: ["row order"],
      order: "newest first", visits: [V("2027-03-16", 90, 5), V("2027-02-16", 84, 7), V("2027-01-19", 76, 9)],
      why: "The top row is the latest visit, not the first." },
    { id: "C7", name: "June Okon", pronouns: "she/her", intake: { by: "parent", concern: "avoiding reading at home" }, title: "Two visits only", tags: ["clean"],
      visits: [V("2027-02-03", 49, 12), V("2027-03-03", 58, 10)] },
  ];
  const SLOTS = [["pronouns", "Pronouns"], ["concern", "Intake concern"], ["first_date", "First visit"], ["latest_date", "Latest visit"], ["reading_first", "Reading, first visit"], ["reading_latest", "Reading, latest visit"], ["reading_change", "Change in reading"], ["errors_latest", "Errors, latest visit"]];
  const val = (v, f, original) => (!original && v.amend && v.amend.field === f ? v.amend.value : v[f]);
  // ---- the correct fill, computed from the chart; bugs make it stand in for a faulty release ----
  function fill(c, bugs) {
    bugs = bugs || {};
    let vs = bugs.rowOrder ? [...c.visits] : [...c.visits].sort((a, b) => a.date.localeCompare(b.date));
    const done = vs.filter((v) => v.status === "completed");
    const first = bugs.rowOrder ? vs[0] : done[0], lastRow = vs[vs.length - 1], latest = bugs.rowOrder ? vs[vs.length - 1] : done[done.length - 1];
    const latestWithValues = latest.status === "completed" ? latest : done[done.length - 1];
    let pronouns = c.pronouns;
    if (!bugs.intakePronouns) done.forEach((v) => { if (v.pronouns) pronouns = v.pronouns; });
    if (bugs.parentPronouns) { const m = String(c.intake.by).match(/\((\w+\/\w+)\)/); if (m) pronouns = m[1]; }
    const rf = val(first, "reading", bugs.original), rl = val(latestWithValues, "reading", bugs.original);
    return { pronouns, concern: c.intake.concern, first_date: first.date, latest_date: bugs.lastRow ? lastRow.date : latest.date,
      reading_first: rf, reading_latest: rl, reading_change: rl - rf, errors_latest: val(latestWithValues, "errors", bugs.original) };
  }
  const CASES = CHARTS.map((c) => ({ c, gold: fill(c) }));
  // ---- classifying a wrong slot ----
  function classify(c, gold, key, got) {
    if (String(got).trim().toLowerCase() === String(gold[key]).toLowerCase()) return null;
    if (key === "pronouns") return "pronoun";
    const vis = c.visits;
    if (/date/.test(key)) return vis.some((v) => v.date === String(got).trim()) ? "visit" : "value";
    const done = vis.filter((v) => v.status === "completed");
    if (key === "reading_change") { const rs = done.map((v) => val(v, "reading")); return rs.some((a) => rs.some((b) => b - a === +got)) ? "visit" : "value"; }
    const f = key.startsWith("reading") ? "reading" : "errors", right = vis.find((v) => v.date === gold[key === "reading_first" ? "first_date" : "latest_date"]);
    if (right && right[f] === +got) return "value"; // the original of an amended value
    return done.some((v) => v !== right && (val(v, f) === +got || v[f] === +got)) ? "visit" : "value";
  }
  function check(cs, out) {
    out = out || {};
    const wrong = SLOTS.map(([k]) => [k, classify(cs.c, cs.gold, k, out[k] == null ? "" : out[k])]).filter(([, t]) => t);
    return { wrong, ok: !wrong.length };
  }
  function report(c, s, bad) {
    const f = FORMS[String(s.pronouns).toLowerCase()] || ["?", "?", "?"], cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
    const B = (k, text) => (bad && bad[k] ? `<span class="diff-del">${esc(text)}</span>` : `<b>${esc(text)}</b>`);
    const P = (i, capd) => B("pronouns", capd ? cap(f[i]) : f[i]);
    const ch = +s.reading_change;
    return `${esc(c.name)} was seen between ${B("first_date", s.first_date)} and ${B("latest_date", s.latest_date)}. At intake, the family's main concern was ${B("concern", s.concern)}. ${P(0, true)} read ${B("reading_first", s.reading_first)} words per minute at the first visit and ${B("reading_latest", s.reading_latest)} at the latest, a change of ${B("reading_change", (ch > 0 ? "+" : "") + s.reading_change)}. On the latest attention task ${P(0)} made ${B("errors_latest", s.errors_latest)} errors. We will review ${P(2)} goals with ${P(1)} at the next visit.`;
  }
  const rel = (bugs) => Object.fromEntries(CHARTS.map((c) => [c.id, fill(c, bugs)]));
  const RELEASES = {
    "Report filler v1 (synthetic)": rel({ rowOrder: true, lastRow: true, intakePronouns: true, original: true }),
    "Report filler v2 (synthetic)": rel({ intakePronouns: true, parentPronouns: true }),
  };
  const chartHtml = (c) => `<div class="small"><b>${esc(c.name)}</b> · chart pronouns ${esc(c.pronouns)} · intake by ${esc(c.intake.by)} · concern: “${esc(c.intake.concern)}”${c.order ? ` · rows listed ${esc(c.order)}` : ""}</div><div class="tablewrap" style="margin-top:6px"><table><tr><th>Visit date</th><th>Status</th><th>Reading (wpm)</th><th>Attention errors</th><th>Note</th></tr>${c.visits.map((v) => `<tr><td class="mono small">${v.date}</td><td class="small">${v.status}</td><td class="mono small">${v.reading != null ? v.reading : ""}</td><td class="mono small">${v.errors != null ? v.errors : ""}</td><td class="small">${esc([v.note, v.amend && v.amend.note].filter(Boolean).join(" "))}</td></tr>`).join("")}</table></div>`;
  const LABEL = { value: "wrong value", visit: "wrong visit", pronoun: "wrong pronoun" };
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ir-charts").innerHTML = CASES.map(({ c, gold }) => `<div class="case"><div class="meta">${c.id} · ${esc(c.title)}</div>${chartHtml(c)}<div class="small" style="margin-top:6px"><span class="label">Correct report</span><br>${report(c, gold)}</div></div>`).join("")
      + `<p class="note small">Rules: only completed visits count; the latest pronoun request in a visit note replaces the intake; an amended value replaces the original; first and latest go by date, not by row order.</p>`;
    const tabs = document.getElementById("ir-tabs"), ta = document.getElementById("ir-ta"), out = document.getElementById("ir-out");
    const names = Object.keys(RELEASES); let cur = names[names.length - 1];
    const blank = Object.fromEntries(CHARTS.map((c) => [c.id, Object.fromEntries(SLOTS.map(([k]) => [k, ""]))]));
    const show = () => { tabs.innerHTML = [...names, "Paste my own"].map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); [...tabs.children].forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(cur === "Paste my own" ? blank : RELEASES[cur], null, 1); show(); run(); })); };
    const run = () => {
      let rel_; try { rel_ = JSON.parse(ta.value); if (typeof rel_ !== "object" || Array.isArray(rel_)) throw new Error("expected an object of chart id → report slots"); } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
      const rows = CASES.map((cs) => ({ cs, r: check(cs, rel_[cs.c.id]) }));
      const base = cur !== names[0] && RELEASES[cur] ? CASES.map((cs) => check(cs, RELEASES[names[0]][cs.c.id]).ok) : null;
      const count = (t) => rows.reduce((a, x) => a + x.r.wrong.filter(([, k]) => k === t).length, 0), charts = (t) => rows.filter((x) => x.r.wrong.some(([, k]) => k === t)).length;
      const card = (t, note) => `<div class="card"><div class="label">${LABEL[t]}s</div><div class="stat" style="color:${count(t) ? "var(--bad)" : "var(--good)"}">${count(t)} <small>slots in ${charts(t)} report${charts(t) === 1 ? "" : "s"}</small></div><div class="note">${note}</div></div>`;
      const ok = rows.filter((x) => x.r.ok).length;
      out.innerHTML = `<div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Reports filled right</div><div class="stat">${ok}/${CHARTS.length}</div><div class="note">Every slot matches the chart.</div></div>
        <div class="card"><div class="label">Slot accuracy</div>${SLOTS.map(([k, l]) => { const n = rows.filter((x) => !x.r.wrong.some(([kk]) => kk === k)).length; return `<div class="row" style="justify-content:space-between"><span class="small">${l}</span><span class="mono small">${n}/${CHARTS.length}</span></div><div class="bar" style="margin-bottom:5px"><span style="width:${(100 * n) / CHARTS.length}%;background:${n === CHARTS.length ? "var(--good)" : "var(--accent)"}"></span></div>`; }).join("")}</div></div>
        <div class="grid3" style="margin-top:14px">${card("visit", "a value or date that belongs to another visit of the same child")}${card("value", "a value that is in no visit, or the original of an amended one")}${card("pronoun", "the intake's or a parent's pronouns instead of the child's current ones")}</div>
        <div style="margin-top:14px">${rows.map((x, i) => { const bad = Object.fromEntries(x.r.wrong); return `<div class="case ${x.r.ok ? "pass" : "fail"}"><div class="meta">${x.cs.c.id} · ${esc(x.cs.c.title)} ${x.r.ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'} ${base && base[i] && !x.r.ok ? '<span class="pill bad">newly broken</span>' : ""}</div><div class="small" style="margin:4px 0">${report(x.cs.c, { ...Object.fromEntries(SLOTS.map(([k]) => [k, ""])), ...(rel_[x.cs.c.id] || {}) }, bad)}</div>${x.r.wrong.map(([k, t]) => `<div class="small"><span class="pill bad">${LABEL[t]}</span> ${esc(SLOTS.find((s) => s[0] === k)[1])}: expected <span class="diff-add">${esc(x.cs.gold[k])}</span> got <span class="diff-del">${esc((rel_[x.cs.c.id] || {})[k] == null ? "(nothing)" : rel_[x.cs.c.id][k])}</span></div>`).join("")}</div>`; }).join("")}</div>`;
    };
    ta.value = JSON.stringify(RELEASES[cur], null, 1); show(); run(); document.getElementById("ir-go").onclick = run;
  });
})();
