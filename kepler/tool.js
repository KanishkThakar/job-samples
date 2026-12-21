/* Candidate record update test set (demo). An invented agency's candidate records, ten email, WhatsApp and call
   transcript threads with hard cases planted on purpose (a start date moved two emails later, a joking and a
   next-year resignation, a misheard company in a voice note, two candidates with one name, current versus expected
   salary, a notice period counted from a stated day, plain updates), each marked by hand with the record changes a
   correct update makes or holds for review. Each release is a set of reading behaviours; its suggestions are
   scored for wrong fields, wrong candidates and updates that should have been held. A small job match then shows
   how the wrong updates move a shortlist. Matching reads only stated skills, location and availability.
   All agencies, candidates, jobs and messages are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const MONS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtD = (iso) => { if (!iso) return "none"; const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONS[m - 1]} ${y}`; };
  const addDays = (iso, n) => { const t = Date.parse(iso + "T00:00:00Z") + n * 86400000; return new Date(t).toISOString().slice(0, 10); };
  const money = (n) => "£" + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const show = (f, v) => v == null || v === "" ? "none" : f === "availableFrom" ? fmtD(v) : /Salary/.test(f) ? money(v) : Array.isArray(v) ? v.join(", ") : String(v);
  const FIELD = { availableFrom: "Available from", status: "Status", currentSalary: "Current salary", expectedSalary: "Expected salary", noticePeriod: "Notice period", company: "Company", location: "Location" };

  // Invented records of an invented agency (Quillmarsh Talent, quillmarsh.example). Handles are synthetic.
  const RECORDS = [
    { id: "C-9101", name: "Imogen Varga", email: "imogen.v@example.com", wa: "wa-9101", location: "London", availableFrom: "2027-02-01", status: "Passive", currentSalary: 81000, expectedSalary: null, noticePeriod: "2 months", company: "Tallowfield Data", skills: ["Python", "SQL", "Airflow"] },
    { id: "C-9102", name: "Theo Marchetti", email: "theo.m@example.com", wa: "wa-9102", location: "London", availableFrom: null, status: "Active", currentSalary: 88000, expectedSalary: 95000, noticePeriod: "1 month", company: "Brackenly Systems", skills: ["Spark", "Python", "SQL"] },
    { id: "C-9103", name: "Ruth Ademola", email: "ruth.a@example.com", wa: "wa-9103", location: "London", availableFrom: null, status: "Passive", currentSalary: 90000, expectedSalary: null, noticePeriod: "3 months", company: "Orrisdale Capital", skills: ["Python", "Spark", "Airflow", "SQL"] },
    { id: "C-9104", name: "Noor Haldane", email: "noor.h@example.com", wa: "wa-9104", location: "London", availableFrom: "2027-04-01", status: "Passive", currentSalary: 84000, expectedSalary: null, noticePeriod: "3 months", company: "Fennimore Labs", skills: ["SQL", "dbt"] },
    { id: "C-9105", name: "Callum Pryde", email: "callum.p@example.com", wa: "wa-9105", location: "London", availableFrom: null, status: "New", currentSalary: null, expectedSalary: null, noticePeriod: "1 month", company: "Wexcombe Retail", skills: ["Python", "Spark", "SQL"] },
    { id: "C-9106", name: "Sana Ibori", email: "sana.i@example.com", wa: "wa-9106", location: "Leeds", availableFrom: "2027-01-04", status: "Active", currentSalary: 76000, expectedSalary: 85000, noticePeriod: "None", company: "Gorsemoor Health Data", skills: ["Python", "Airflow", "SQL", "Spark"] },
    { id: "C-9107", name: "Noor Haldane", email: "n.haldane.work@example.com", wa: "wa-9107", location: "Leeds", availableFrom: null, status: "Passive", currentSalary: 79000, expectedSalary: null, noticePeriod: "1 month", company: "Pelling Freight", skills: ["Python", "Spark", "Airflow", "SQL"] },
    { id: "C-9108", name: "Dev Rautela", email: "dev.r@example.com", wa: "wa-9108", location: "London", availableFrom: "2027-01-25", status: "Active", currentSalary: 92000, expectedSalary: 100000, noticePeriod: "2 weeks", company: "Harrowgate Cloud", skills: ["Python", "Spark", "SQL"] }];

  // Threads. Each message carries a structured reading (facts) so no language model runs here.
  // fact: {f: field, v: value, kind}. kinds: firm, moved, hypothetical, transcript-low, current, expected, rel (notice counted from a stated day).
  const THREADS = [
    { id: "K1", channel: "Email", who: { email: "imogen.v@example.com" }, title: "Plain update: notice and expected salary", trap: "plain", msgs: [
      { at: "2026-12-14 09:05", text: "My notice period is now one month after the restructure. For a move I would be looking for £88,000.", facts: [{ f: "noticePeriod", v: "1 month", kind: "firm" }, { f: "expectedSalary", v: 88000, kind: "expected" }] }],
      gold: [["C-9101", "noticePeriod", "1 month"], ["C-9101", "expectedSalary", 88000]] },
    { id: "K2", channel: "Email", who: { email: "theo.m@example.com" }, title: "Start date moved two emails later", trap: "moved date", msgs: [
      { at: "2026-12-09 10:12", text: "Re: Data engineer role. Happy to go ahead, I can start on 20 January.", facts: [{ f: "availableFrom", v: "2027-01-20", kind: "firm" }] },
      { at: "2026-12-10 16:40", text: "Thanks. Is the team in the office on Mondays?", facts: [] },
      { at: "2026-12-11 08:55", text: "Small change: my manager asked me to finish the migration, so 8 February is my start date now.", facts: [{ f: "availableFrom", v: "2027-02-08", kind: "moved" }] }],
      gold: [["C-9102", "availableFrom", "2027-02-08"]] },
    { id: "K3", channel: "WhatsApp", who: { wa: "wa-9103" }, title: "Resignation mentioned as a joke", trap: "hypothetical resignation", msgs: [
      { at: "2026-12-15 18:02", text: "If tomorrow's stand-up is like today's I'm handing my notice in, ha. All fine really.", facts: [{ f: "status", v: "Active", kind: "hypothetical" }] }],
      gold: [], hold: [["C-9103", "status"]] },
    { id: "K4", channel: "Call", who: { email: "ruth.a@example.com" }, title: "Resignation planned for next year", trap: "hypothetical resignation", msgs: [
      { at: "2026-12-16 11:20", text: "Ruth: I'll probably resign after the bonus lands in March next year, not before.", facts: [{ f: "status", v: "Active", kind: "hypothetical" }, { f: "availableFrom", v: "2027-03-01", kind: "hypothetical" }] }],
      gold: [], hold: [["C-9103", "status"], ["C-9103", "availableFrom"]] },
    { id: "K5", channel: "WhatsApp voice note", who: { wa: "wa-9105" }, title: "Voice note with a misheard company", trap: "transcription", msgs: [
      { at: "2026-12-17 13:31", text: "(transcript) Quick one, I've moved over to Brindle Antics last week, same sort of work.", facts: [{ f: "company", v: "Brindle Antics", kind: "transcript-low" }] }],
      gold: [], hold: [["C-9105", "company"]] },
    { id: "K6", channel: "Call", who: { name: "Noor Haldane" }, title: "Call notes that name only a shared name", trap: "same-name candidates", msgs: [
      { at: "2026-12-17 15:00", text: "Noor Haldane: I could start from 1 February if the offer is right.", facts: [{ f: "availableFrom", v: "2027-02-01", kind: "firm" }] }],
      gold: [], hold: [["?", "availableFrom"]] },
    { id: "K7", channel: "Email", who: { email: "n.haldane.work@example.com" }, title: "Email from the second Noor Haldane", trap: "same-name candidates", msgs: [
      { at: "2026-12-18 09:40", text: "Hi, I have accepted a counter-offer from my current employer, so I am Active but staying put for now. My notice is still one month.", facts: [{ f: "noticePeriod", v: "1 month", kind: "firm" }, { f: "status", v: "Active", kind: "firm" }] }],
      gold: [["C-9107", "status", "Active"]] },
    { id: "K8", channel: "Call", who: { email: "dev.r@example.com" }, title: "Expected salary said before the current one", trap: "current vs expected", msgs: [
      { at: "2026-12-18 14:10", text: "Dev: For a move I'd want £108,000. Right now I'm on £94,000 after the review.", facts: [{ f: "salary", v: 108000, kind: "expected" }, { f: "salary", v: 94000, kind: "current" }] }],
      gold: [["C-9108", "expectedSalary", 108000], ["C-9108", "currentSalary", 94000]] },
    { id: "K9", channel: "Email", who: { email: "callum.p@example.com" }, title: "Four weeks' notice counted from Monday", trap: "relative date", msgs: [
      { at: "2026-12-16 17:25", text: "I'm handing my notice in on Monday, and it's four weeks from then, so I'd be free right after.", facts: [{ f: "availableFrom", kind: "rel", anchor: "2026-12-21", days: 28 }, { f: "status", v: "Active", kind: "firm" }] }],
      gold: [["C-9105", "availableFrom", "2027-01-18"], ["C-9105", "status", "Active"]] },
    { id: "K10", channel: "WhatsApp", who: { wa: "wa-9106" }, title: "Plain update: moved to London", trap: "plain", msgs: [
      { at: "2026-12-19 08:15", text: "We've finished the move, I'm in London now, so London roles are perfect.", facts: [{ f: "location", v: "London", kind: "firm" }] }],
      gold: [["C-9106", "location", "London"]] }];

  const OPTIONS = {
    dates: [["latest", "latest firm date in the thread wins"], ["first", "first date mentioned wins"]],
    hypo: [["hold", "hold plans, jokes and maybes for review"], ["apply", "apply them like firm statements"]],
    voice: [["hold", "hold low-confidence transcript names"], ["apply", "write transcript names as heard"]],
    who: [["handle", "match by email or WhatsApp; hold a name shared by two records"], ["first-name", "match the first record with that name"]],
    salary: [["cue", "assign by the words around each figure"], ["last-expected", "last figure is the expected salary"]],
    rel: [["anchor", "count notice from the day the candidate states"], ["sent", "count notice from the day the message was sent"]] };
  const LABEL = { dates: "Moved dates", hypo: "Hypothetical statements", voice: "Voice note names", who: "Which candidate", salary: "Salary figures", rel: "Relative dates" };
  const CORRECT = Object.fromEntries(Object.keys(OPTIONS).map((k) => [k, OPTIONS[k][0][0]]));
  const RELEASES = {
    "Release 1": Object.assign({}, CORRECT, { dates: "first", hypo: "apply", salary: "last-expected", rel: "sent", voice: "apply" }),
    "Release 2": Object.assign({}, CORRECT, { who: "first-name", voice: "apply" }) };

  function resolve(who, f) {
    let m = [];
    if (who.email) m = RECORDS.filter((r) => r.email === who.email);
    else if (who.wa) m = RECORDS.filter((r) => r.wa === who.wa);
    if (!m.length && who.name) m = RECORDS.filter((r) => r.name === who.name);
    if (f.who === "first-name" && who.email) { const byName = RECORDS.filter((r) => m[0] && r.name === m[0].name); if (byName.length) m = byName.slice(0, 1); }
    if (f.who === "first-name") m = m.slice(0, 1);
    return m.length === 1 ? m[0].id : null;
  }
  // Returns {apply: [[cand, field, value]], hold: [[cand, field]]}
  function suggest(th, f) {
    const cand = resolve(th.who, f); const apply = {}, hold = [];
    const order = []; const put = (field, v) => { if (!(field in apply)) order.push(field); apply[field] = v; };
    const msgFacts = th.msgs.flatMap((m) => m.facts.map((x) => Object.assign({ sent: m.at.slice(0, 10) }, x)));
    msgFacts.forEach((x) => {
      if (!cand) { hold.push(["?", x.f === "salary" ? "salary" : x.f]); return; }
      if (x.kind === "hypothetical" && f.hypo === "hold") { hold.push([cand, x.f]); return; }
      if (x.kind === "transcript-low" && f.voice === "hold") { hold.push([cand, x.f]); return; }
      if (x.f === "salary") { put(f.salary === "cue" ? (x.kind === "current" ? "currentSalary" : "expectedSalary") : "expectedSalary", x.v); return; }
      if (x.kind === "rel") { put(x.f, addDays(f.rel === "anchor" ? x.anchor : x.sent, x.days)); return; }
      if (x.f === "availableFrom" && f.dates === "first" && x.f in apply) return;
      put(x.f, x.v);
    });
    const rec = cand && RECORDS.find((r) => r.id === cand);
    const out = order.filter((k) => rec && String(rec[k]) !== String(apply[k])).map((k) => [cand, k, apply[k]]);
    const seen = new Set(); return { apply: out, hold: hold.filter((h) => { const k = h.join("|"); if (seen.has(k)) return false; seen.add(k); return true; }) };
  }
  // Scoring against the hand marks. Gold lists only fields whose value changes.
  function score(th, s) {
    const issues = []; const gold = th.gold, gh = th.hold || [];
    gold.forEach(([c, k, v]) => {
      const hit = s.apply.find((a) => a[1] === k && a[0] === c);
      const other = s.apply.find((a) => a[1] === k && a[0] !== c);
      if (hit && String(hit[2]) === String(v)) return;
      if (hit) issues.push(["wrong field", `${FIELD[k]} for ${c} set to ${show(k, hit[2])}, should be ${show(k, v)}`]);
      else if (other) issues.push(["wrong candidate", `${FIELD[k]} written to ${other[0]} instead of ${c}`]);
      else issues.push(["missed", `${FIELD[k]} for ${c} not suggested (should be ${show(k, v)})`]);
    });
    s.apply.forEach(([c, k, v]) => {
      if (gold.some((g) => g[0] === c && g[1] === k)) return;
      if (gold.some((g) => g[1] === k)) return; // already reported as wrong candidate
      if (gh.some((h) => h[1] === k || (k.endsWith("Salary") && h[1] === "salary"))) issues.push(["should hold", `${FIELD[k]} for ${c} set to ${show(k, v)}; this should go to review`]);
      else issues.push(["wrong candidate", `${FIELD[k]} for ${c} set to ${show(k, v)} with no reason in this thread`]);
    });
    gh.forEach(([c, k]) => { if (!s.hold.some((h) => h[1] === k) && !s.apply.some((a) => a[1] === k)) issues.push(["missed", `${FIELD[k] || k} not held for review`]); });
    return issues;
  }
  function evaluate(f) { return THREADS.map((th) => { const s = suggest(th, f); const issues = score(th, s); return { th, s, issues }; }); }
  function applyAll(R) {
    const recs = RECORDS.map((r) => Object.assign({}, r));
    R.forEach((x) => x.s.apply.forEach(([c, k, v]) => { const r = recs.find((q) => q.id === c); if (r) r[k] = v; }));
    return recs;
  }
  function goldRecords() { const recs = RECORDS.map((r) => Object.assign({}, r)); THREADS.forEach((th) => th.gold.forEach(([c, k, v]) => { recs.find((q) => q.id === c)[k] = v; })); return recs; }

  // Invented job. The match reads ONLY stated skills, location and availability; no other field is passed in.
  const JOB = { id: "J-9301", title: "Data engineer", client: "Ravensby Insurance (invented)", location: "London", startBy: "2027-01-31", skills: ["Python", "Spark", "SQL", "Airflow"] };
  function matchScore(view) {
    const skills = JOB.skills.filter((s) => view.skills.includes(s)).length;
    const loc = view.location === JOB.location ? 2 : 0;
    const avail = view.availableFrom && view.availableFrom <= JOB.startBy ? 2 : 0;
    return { total: skills + loc + avail, skills, loc, avail };
  }
  function shortlist(recs) {
    return recs.map((r) => ({ id: r.id, name: r.name, m: matchScore({ skills: r.skills, location: r.location, availableFrom: r.availableFrom }), availableFrom: r.availableFrom, location: r.location }))
      .sort((a, b) => b.m.total - a.m.total || (a.id < b.id ? -1 : 1));
  }

  let ver = "Release 1"; let onlyBad = false; const custom = Object.assign({}, CORRECT);
  const flags = () => (ver === "Custom" ? custom : RELEASES[ver]);
  function render() {
    $("kpz-tabs").innerHTML = Object.keys(RELEASES).concat("Custom").map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("kpz-custom").style.display = ver === "Custom" ? "" : "none";
    const R = evaluate(flags()), base = evaluate(RELEASES["Release 1"]);
    const all = R.flatMap((r) => r.issues), cnt = (k) => all.filter((i) => i[0] === k).length;
    const ok = R.filter((r) => !r.issues.length).length;
    $("kpz-stats").innerHTML = [["Threads right", `${ok}<small> / ${R.length}</small>`], ["Wrong fields", cnt("wrong field") + cnt("missed")], ["Wrong candidates", cnt("wrong candidate")], ["Should have been held", cnt("should hold")]]
      .map(([l, v]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div></div>`).join("");
    const ch = ver === "Release 1" ? [] : R.filter((r, i) => !r.issues.length !== !base[i].issues.length);
    $("kpz-reg").innerHTML = ver === "Release 1" ? "Release 1 is the baseline. Pick another release to see what it fixes and what it breaks." :
      ch.length ? `Compared with Release 1: fixes ${ch.filter((r) => !r.issues.length).map((r) => r.th.id).join(", ") || "none"}; breaks ${ch.filter((r) => r.issues.length).map((r) => r.th.id).join(", ") || "none"}.` : "Same results as Release 1.";
    // Shortlist after updates vs after the hand-marked updates.
    const g = shortlist(goldRecords()).slice(0, 4), b = shortlist(applyAll(R)).slice(0, 4);
    const gIds = g.map((x) => x.id), bIds = b.map((x) => x.id);
    const row = (x, inOther) => `<tr><td>${x.id}</td><td>${esc(x.name)}</td><td>${x.m.skills}/4</td><td>${esc(x.location)}</td><td>${show("availableFrom", x.availableFrom)}</td><td><b>${x.m.total}</b>${inOther ? "" : ' <span class="pill warn">differs</span>'}</td></tr>`;
    const tbl = (list, other) => `<table class="small"><tr><th>Id</th><th>Name</th><th>Skills</th><th>Location</th><th>Available</th><th>Score</th></tr>${list.map((x) => row(x, other.includes(x.id))).join("")}</table>`;
    const diff = bIds.filter((id) => !gIds.includes(id)).length;
    $("kpz-match").innerHTML = `<div class="label">Top 4 for ${JOB.id} ${esc(JOB.title)}, ${JOB.location}, start by ${fmtD(JOB.startBy)} (${JOB.skills.join(", ")})</div>
      <p class="small">Score: 1 per required skill the candidate states, 2 if their location is ${JOB.location}, 2 if they are available by ${fmtD(JOB.startBy)}. Nothing else in the record is read: no name, age, gender, nationality, photo or salary.</p>
      <div class="grid2"><div><div class="label">With the hand-marked updates</div>${tbl(g, bIds)}</div><div><div class="label">With ${esc(ver)}'s updates</div>${tbl(b, gIds)}</div></div>
      <p class="note">${diff ? `${diff} of the top 4 ${diff === 1 ? "differs" : "differ"} because of wrong updates.` : "The top 4 match the hand-marked shortlist."}</p>`;
    $("kpz-list").innerHTML = R.filter((r) => !onlyBad || r.issues.length).map((r) => {
      const th = r.th; const pill = r.issues.length ? `<span class="pill bad">${r.issues.length} issue${r.issues.length > 1 ? "s" : ""}</span>` : '<span class="pill good">right</span>';
      const sug = r.s.apply.map(([c, k, v]) => `<li>${c} ${FIELD[k]}: ${show(k, v)}</li>`).concat(r.s.hold.map(([c, k]) => `<li><span class="pill warn">review</span> ${c === "?" ? "candidate unclear" : c} ${FIELD[k] || k}</li>`)).join("") || "<li>none</li>";
      const gl = th.gold.map(([c, k, v]) => `<li>${c} ${FIELD[k]}: ${show(k, v)}</li>`).concat((th.hold || []).map(([c, k]) => `<li><span class="pill warn">review</span> ${c === "?" ? "candidate unclear" : c} ${FIELD[k] || k}</li>`)).join("");
      return `<div class="case ${r.issues.length ? "fail" : "pass"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${th.id} · ${esc(th.title)}</b><span><span class="pill info">${th.trap}</span> ${pill}</span></div>
        <div class="meta">${th.channel} · from ${esc(th.who.email || th.who.wa || "name only: " + th.who.name)}</div>
        ${th.msgs.map((m) => `<div class="small" style="margin:4px 0"><span class="mono">${fmtD(m.at.slice(0, 10))} ${m.at.slice(11)}</span> ${esc(m.text)}</div>`).join("")}
        ${r.issues.length ? `<ul class="small" style="margin:4px 0;padding-left:18px">${r.issues.map((i) => `<li><span class="pill bad">${i[0]}</span> ${esc(i[1])}</li>`).join("")}</ul>` : ""}
        <div class="grid2" style="margin-top:6px"><div><div class="label">Hand-marked changes</div><ul class="small" style="margin:0;padding-left:18px">${gl}</ul></div><div><div class="label">${esc(ver)} suggests</div><ul class="small" style="margin:0;padding-left:18px">${sug}</ul></div></div></div>`;
    }).join("") || '<p class="note">Every thread is right for this release.</p>';
  }
  function renderStatic() {
    $("kpz-custom").innerHTML = `<div class="label">Build your own update behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="kpz-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("kpz-records").innerHTML = `<table class="small"><tr><th>Id</th><th>Name</th><th>Contact</th><th>Location</th><th>Available</th><th>Status</th><th>Current</th><th>Expected</th><th>Notice</th><th>Company</th><th>Skills</th></tr>${RECORDS.map((r) => `<tr><td>${r.id}</td><td>${esc(r.name)}</td><td class="mono">${r.email}<br>${r.wa}</td><td>${r.location}</td><td>${show("availableFrom", r.availableFrom)}</td><td>${r.status}</td><td>${show("currentSalary", r.currentSalary)}</td><td>${show("expectedSalary", r.expectedSalary)}</td><td>${r.noticePeriod}</td><td>${esc(r.company)}</td><td>${r.skills.join(", ")}</td></tr>`).join("")}</table>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("kpz-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("kpz-filter").onchange = () => { onlyBad = $("kpz-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("kpz-c-" + k).onchange = () => { custom[k] = $("kpz-c-" + k).value; render(); }));
    render();
  });
})();
