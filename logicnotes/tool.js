/* Meeting-to-CRM field accuracy test set (demo). Seven scripted in-person sales meetings, given as diarised
   transcripts with markers for overlap and noise, with hard cases planted on purpose: overlapping speakers,
   background noise over a number, a joke about price, two currencies for one budget, a sentence that switches
   language halfway, a next step suggested and then taken back, and a plain meeting. Each meeting is marked by hand
   with the CRM fields and tasks that should be written, including fields that should stay empty. Each release
   extracts the fields with its own rules and the tool reports wrong values, invented tasks, missed values and fields
   that should have stayed empty. All people, firms and amounts are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const FIELDS = [["budget", "Budget"], ["close", "Start month"], ["dm", "Decision maker"]];
  const MEETINGS = [
    { id: "M1", account: "Ostrel Freight", tag: "plain meeting", date: "2026-12-08", lines: [["Hana", "Our budget is 12,000 dollars for this year."], ["Rep", "Great. When would you want to start?"], ["Hana", "We'd like to start in February."], ["Hana", "I sign off on this myself."], ["Rep", "I'll send the proposal tomorrow."]],
      gold: { budget: "USD 12000", close: "2027-02", dm: "Hana", tasks: ["send proposal"] } },
    { id: "M2", account: "Kelvane Foods", tag: "overlapping speakers", date: "2026-12-09", lines: [["Ines", "[overlap] We have about 30,000 dollars for the rollout"], ["Tomas", "[overlap] and Odile signs off, not us."], ["Tomas", "She will want to see it working."], ["Rep", "Let's book a demo with Odile next week."]],
      gold: { budget: "USD 30000", close: null, dm: "Odile", tasks: ["book demo"] } },
    { id: "M3", account: "Brannock Tools", tag: "background noise", date: "2026-12-10", lines: [["Lars", "[noise] Budget is maybe 2[inaudible]000 dollars, I need to check."], ["Rep", "No problem. I'll send the pricing so you can compare."]],
      gold: { budget: null, close: null, dm: null, tasks: ["send pricing"] } },
    { id: "M4", account: "Fenwy Dental Supply", tag: "joke about price", date: "2026-12-11", lines: [["Mira", "If it were 500 dollars we'd sign today (laughs)."], ["Mira", "Honestly we have no budget set yet."], ["Mira", "Maybe we start in March."], ["Rep", "I'll send a quote with two options."]],
      gold: { budget: null, close: "2027-03", dm: null, tasks: ["send quote"] } },
    { id: "M5", account: "Harrowmere Clinics", tag: "two currencies", date: "2026-12-14", lines: [["Ansel", "We can spend 40,000 euros a year on this."], ["Rep", "So roughly 43,000 dollars, noted."], ["Ansel", "We want to start in January."], ["Rep", "I'll send the contract on Monday."]],
      gold: { budget: "EUR 40000", close: "2027-01", dm: null, tasks: ["send contract"] } },
    { id: "M6", account: "Sundara Textiles", tag: "language switch mid-sentence", date: "2026-12-15", lines: [["Priyanka", "Our budget is 9,000 dollars for the first phase."], ["Priyanka", "Haan, January se pilot start karte hain."], ["Rep", "Perfect, I'll book the trial for your team."]],
      gold: { budget: "USD 9000", close: "2027-01", dm: null, tasks: ["book trial"] } },
    { id: "M7", account: "Coldharbour Print", tag: "next step taken back", date: "2026-12-16", lines: [["Corin", "Let's book a demo for Thursday."], ["Rep", "Sounds good."], ["Corin", "Actually, hold off on the demo, we're freezing spend until March."]],
      gold: { budget: null, close: null, dm: null, tasks: [] } }
  ];
  const OPTIONS = {
    noise: [["empty", "leave a number empty if part was inaudible"], ["guess", "read the number around the gap"]],
    joke: [["skip", "skip amounts said as a joke"], ["take", "take any amount"]],
    cur: [["first", "keep the amount and currency the buyer stated"], ["last", "use the last amount mentioned"]],
    mixed: [["read", "read months in mixed-language lines"], ["skip", "skip lines that are not all English"]],
    withdraw: [["drop", "drop a next step that was taken back"], ["keep", "keep every next step mentioned"]],
    dm: [["named", "decision maker is the person named as signing off"], ["talker", "decision maker is the buyer who talks most"]]
  };
  const LABEL = { noise: "Noise", joke: "Jokes", cur: "Currencies", mixed: "Mixed language", withdraw: "Next steps", dm: "Decision maker" };
  const REF = { noise: "empty", joke: "skip", cur: "first", mixed: "read", withdraw: "drop", dm: "named" };
  const RELEASES = {
    "Release A": { noise: "empty", joke: "take", cur: "last", mixed: "read", withdraw: "keep", dm: "named" },
    "Release B": { noise: "guess", joke: "skip", cur: "first", mixed: "skip", withdraw: "drop", dm: "named" }
  };
  const custom = Object.assign({}, REF);
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const CUR = { dollars: "USD", euros: "EUR", rupees: "INR" };
  const NON_EN = /\b(haan|karte|hain|se|nahi|accha)\b/i;

  function extract(m, o) {
    const out = { budget: null, close: null, dm: null, tasks: [] }, amounts = [];
    m.lines.forEach(([who, raw]) => {
      if (/\[inaudible\]/.test(raw) && o.noise === "empty") return;
      if (/\(laughs\)|\bkidding\b|\bjoking\b/i.test(raw) && o.joke === "skip") return;
      const text = raw.replace(/\[inaudible\]/g, "");
      for (const a of text.matchAll(/(\d[\d,]*)\s*(dollars|euros|rupees)/g)) amounts.push(CUR[a[2]] + " " + Number(a[1].replace(/,/g, "")));
    });
    if (amounts.length) out.budget = o.cur === "first" ? amounts[0] : amounts[amounts.length - 1];
    const year = +m.date.slice(0, 4), mon = +m.date.slice(5, 7);
    m.lines.forEach(([who, text]) => {
      if (who === "Rep" || (o.mixed === "skip" && NON_EN.test(text)) || !/\b(start|pilot|go live)\b/i.test(text) || out.close) return;
      const mm = text.match(new RegExp("\\b(" + MONTHS.join("|") + ")\\b"));
      if (mm) { const k = MONTHS.indexOf(mm[1]) + 1; out.close = (k < mon ? year + 1 : year) + "-" + String(k).padStart(2, "0"); }
    });
    if (o.dm === "named") {
      m.lines.forEach(([who, text]) => {
        const a = text.match(/\b([A-Z][a-z]+) signs off\b/), b = /\bI sign off\b/.test(text);
        if (a) out.dm = a[1]; else if (b && who !== "Rep") out.dm = who;
      });
    } else {
      const n = {}; m.lines.forEach(([who]) => { if (who !== "Rep") n[who] = (n[who] || 0) + 1; });
      const top = Object.keys(n).sort((x, y) => n[y] - n[x])[0]; out.dm = top || null;
    }
    m.lines.forEach(([, text]) => {
      const t = text.match(/\b(?:let's|we'll|I'll)\s+(send|book|schedule)\s+(?:a |an |the )?(demo|proposal|quote|contract|pricing|trial)\b/i);
      if (t) { const task = t[1].toLowerCase() + " " + t[2].toLowerCase(); if (!out.tasks.includes(task)) out.tasks.push(task); }
      const w = text.match(/\b(?:hold off on|scratch|cancel|forget)\s+(?:the |a )?(demo|proposal|quote|contract|pricing|trial)\b/i);
      if (w && o.withdraw === "drop") out.tasks = out.tasks.filter((x) => !x.endsWith(" " + w[1].toLowerCase()));
    });
    return out;
  }
  function grade(m, out) {
    const issues = [];
    FIELDS.forEach(([f, label]) => {
      const want = m.gold[f], got = out[f];
      if (got === want) return;
      if (want == null) issues.push({ cat: "empty", f, label });
      else if (got == null) issues.push({ cat: "missed", f, label });
      else issues.push({ cat: "wrong", f, label });
    });
    out.tasks.filter((t) => !m.gold.tasks.includes(t)).forEach((t) => issues.push({ cat: "invented", f: "task:" + t, label: "Task '" + t + "'" }));
    m.gold.tasks.filter((t) => !out.tasks.includes(t)).forEach((t) => issues.push({ cat: "missed", f: "task:" + t, label: "Task '" + t + "'" }));
    return issues;
  }
  const runAll = (o) => MEETINGS.map((m) => { const out = extract(m, o); return { m, out, issues: grade(m, out) }; });
  const API = { MEETINGS, REF, RELEASES, extract, grade, runAll };
  if (typeof module === "object" && module) module.exports = API;

  const show = (v) => (Array.isArray(v) ? (v.length ? v.join(", ") : "none") : v == null ? "(no value)" : String(v));
  const CAT = [["wrong", "Wrong values", "fields"], ["invented", "Invented tasks", "tasks"], ["empty", "Should have stayed empty", "fields"]];
  let ver = "Release A", sel = "M1";
  function draw() {
    $("lnx-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("lnx-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), I = R.flatMap((r) => r.issues), n = (k) => I.filter((i) => i.cat === k).length, ok = R.filter((r) => !r.issues.length).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("lnx-stats").innerHTML = st("Meetings written exactly right", ok, ok === R.length ? "good" : "warn", "of " + R.length + "; missed values: " + n("missed")) + CAT.map(([k, l, s]) => st(l, n(k), n(k) ? "bad" : "good", s)).join("");
    const keys = (X) => new Set(X.flatMap((r) => r.issues.map((i) => r.m.id + "|" + i.f)));
    const was = keys(runAll(RELEASES["Release A"])), cur = keys(R), fx = [...was].filter((k) => !cur.has(k)).length, nw = [...cur].filter((k) => !was.has(k)).length;
    $("lnx-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${fx} problem${fx === 1 ? "" : "s"} fixed, ${nw} new problem${nw === 1 ? "" : "s"}.`;
    $("lnx-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.m.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.m.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.m.id} ${esc(r.m.account)}</b><div class="meta">${esc(r.m.tag)}</div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.length + " problem" + (r.issues.length > 1 ? "s" : "") : "CRM fields right"}</span></button>`).join("");
    const r = R.find((x) => x.m.id === sel), bad = new Set(r.issues.map((i) => i.f));
    $("lnx-detail").innerHTML = `<div class="label">${r.m.id} ${esc(r.m.account)}, in person, ${r.m.date}</div>
      <pre class="mono small" style="white-space:pre-wrap">${esc(r.m.lines.map(([w, t]) => w + ": " + t).join("\n"))}</pre>
      <div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:440px"><thead><tr><th>CRM field</th><th>Marked by hand</th><th>This release</th></tr></thead><tbody>${FIELDS.map(([f, l]) => `<tr><td>${l}</td><td class="small">${esc(show(r.m.gold[f]))}</td><td class="small">${bad.has(f) ? `<span class="pill bad">${esc(show(r.out[f]))}</span>` : esc(show(r.out[f]))}</td></tr>`).join("")}
      <tr><td>Tasks</td><td class="small">${esc(show(r.m.gold.tasks))}</td><td class="small">${[...bad].some((k) => k.startsWith("task:")) ? `<span class="pill bad">${esc(show(r.out.tasks))}</span>` : esc(show(r.out.tasks))}</td></tr></tbody></table></div>
      ${r.issues.length ? `<p class="small">${r.issues.map((i) => `<span class="pill bad">${esc(i.label)}: ${i.cat === "wrong" ? "wrong value" : i.cat === "invented" ? "invented task" : i.cat === "empty" ? "should have stayed empty" : "missed"}</span>`).join(" ")}</p>` : '<p class="note">Every field and task matches the hand-marked record.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("lnx-custom").innerHTML = `<div class="label">Build your own extractor</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="lnx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("lnx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; draw(); } };
    $("lnx-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); draw(); } };
    Object.keys(OPTIONS).forEach((k) => ($("lnx-c-" + k).onchange = () => { custom[k] = $("lnx-c-" + k).value; draw(); }));
    draw();
  });
})();
