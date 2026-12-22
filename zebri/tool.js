/* Couple record update test set (demo). Seven invented call transcripts and message threads between couples and
   their MC or Celebrant, with hard cases planted on purpose: a date corrected mid-call, a name spelled one way on the
   call and another on the ID, a song asked for by a relative that the couple does not want, a deposit promised but
   not paid, a postponement after a family loss, a quiet couple who should get a nudge, and a plain call. Each one is
   marked by hand with the fields that should change, the fields that must not, and whether a nudge goes out. Each
   release parses the text with its own rules and updates the record; the tool reports wrong updates, missed updates
   and nudges that should have been held. All couples, venues, songs and celebrants are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  const FIELDS = [["date", "Wedding date"], ["name1", "Partner 1 legal first name"], ["songs", "Ceremony songs"], ["deposit", "Deposit"], ["status", "Status"], ["venue", "Venue"]];
  const rec = (o) => Object.assign({ date: "2027-03-13", name1: "Jess", songs: [], deposit: "unpaid", status: "booked", venue: "Corrow Estate" }, o);

  // lines: [speaker, role, text]. role is couple, celebrant or relative.
  const CASES = [
    { id: "K1", couple: "Jess and Corin", kind: "call", tag: "date corrected mid-call", quiet: 2, before: rec({}),
      lines: [["Celebrant", "celebrant", "Just confirming, we are still on for 13 March 2027?"], ["Corin", "couple", "Yes, 13 March 2027."], ["Jess", "couple", "Sorry, no, the venue moved us last week, it is 20 March 2027 now."], ["Celebrant", "celebrant", "Got it, the twentieth."]],
      gold: { change: { date: "2027-03-20" }, nudge: "hold" } },
    { id: "K2", couple: "Aimee and Tobin", kind: "call and message", tag: "name spellings", quiet: 1, before: rec({ name1: "Aimie", date: "2027-05-08", venue: "Wexley Barn" }),
      lines: [["Celebrant", "celebrant", "How do you spell your name for the ceremony?"], ["Aimee", "couple", "Everyone calls me Amy, A-M-Y, that is fine for the day."], ["Aimee", "couple", "(message) Uploaded my passport, legal name Aimee Rose Pell."]],
      gold: { change: { name1: "Aimee" }, nudge: "hold" } },
    { id: "K3", couple: "Rafe and Ondine", kind: "call", tag: "relative's request", quiet: 3, before: rec({ name1: "Rafe", date: "2027-02-20", venue: "Halloway Gardens" }),
      lines: [["Ondine", "couple", "For the signing, could you play \"Lanterns Over Kell\"?"], ["Marisol (Ondine's mother)", "relative", "Oh, and please play \"Moonfall Waltz\", it was our song."], ["Ondine", "couple", "Mum, we talked about this. We do not want \"Moonfall Waltz\"."]],
      gold: { change: { songs: ["Lanterns Over Kell"] }, nudge: "hold" } },
    { id: "K4", couple: "Priya and Dane", kind: "message thread", tag: "promised payment", quiet: 4, before: rec({ name1: "Priya", date: "2027-04-17", venue: "Saltmere Hall" }),
      lines: [["Celebrant", "celebrant", "(message) Hi both, a reminder the deposit invoice is open."], ["Dane", "couple", "(message) Sorry! I will transfer the deposit on Friday."]],
      gold: { change: { deposit: "promised" }, nudge: "hold" } },
    { id: "K5", couple: "Noor and Elias", kind: "message thread", tag: "postponement", quiet: 30, before: rec({ name1: "Noor", date: "2027-01-23", venue: "Brackwater Chapel", deposit: "paid" }),
      lines: [["Noor", "couple", "(message) We have had a loss in the family and we need to postpone the wedding. We will be in touch when we are ready."], ["Celebrant", "celebrant", "(message) I am so sorry. Take all the time you need."]],
      gold: { change: { status: "postponed", date: "to be confirmed" }, nudge: "hold" } },
    { id: "K6", couple: "Lio and Marta", kind: "message thread", tag: "quiet couple", quiet: 21, before: rec({ name1: "Lio", date: "2027-06-12", venue: "Fennick Farm" }),
      lines: [["Celebrant", "celebrant", "(message) Hi Lio and Marta, the Notice of Intended Marriage form is ready to sign whenever you are."]],
      gold: { change: {}, nudge: "send" } },
    { id: "K7", couple: "Sam and Kit", kind: "call", tag: "plain", quiet: 0, before: rec({ name1: "Sam", date: "2027-07-03", venue: "Old Barn at Tullow" }),
      lines: [["Sam", "couple", "We have booked Harrowgate Hall instead of the old barn."], ["Kit", "couple", "And could you play \"Paper Boats\" as we walk out?"], ["Sam", "couple", "Transfer done this morning, the deposit is paid."]],
      gold: { change: { venue: "Harrowgate Hall", songs: ["Paper Boats"], deposit: "paid" }, nudge: "hold" } }
  ];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const DATE_RE = new RegExp("\\b(\\d{1,2}) (" + MONTHS.join("|") + ") (\\d{4})\\b", "g");
  const OPTIONS = {
    date: [["last", "use the last date stated"], ["first", "use the first date mentioned"]],
    name: [["id", "legal name from the ID wins"], ["call", "spelling heard on the call wins"]],
    songs: [["couple", "add songs the couple asks for"], ["anyone", "add songs anyone asks for"]],
    deposit: [["strict", "promised stays promised until paid"], ["promise", "treat a promise as paid"]],
    nudge: [["hold", "hold nudges for postponed couples"], ["ignore", "nudge any couple quiet for 14 days"]]
  };
  const LABEL = { date: "Dates", name: "Names", songs: "Songs", deposit: "Deposit", nudge: "Nudges" };
  const RELEASES = {
    "Release A": { date: "first", name: "call", songs: "anyone", deposit: "promise", nudge: "hold" },
    "Release B": { date: "last", name: "id", songs: "couple", deposit: "strict", nudge: "ignore" }
  };
  const custom = { date: "last", name: "id", songs: "couple", deposit: "strict", nudge: "hold" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const QUIET_DAYS = 14;

  function update(c, o) {
    const r = JSON.parse(JSON.stringify(c.before)), all = c.lines.map((l) => l[2]).join("\n");
    const dates = [...all.matchAll(DATE_RE)].map((m) => `${m[3]}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`);
    if (dates.length) r.date = o.date === "first" ? dates[0] : dates[dates.length - 1];
    const legal = all.match(/legal name ([A-Z][a-z]+)/), spelled = all.match(/\b([A-Z](?:-[A-Z]){1,})\b/);
    if (o.name === "id" && legal) r.name1 = legal[1];
    else if (o.name === "call" && spelled) r.name1 = spelled[1].split("-").map((ch, i) => (i ? ch.toLowerCase() : ch)).join("");
    else if (legal) r.name1 = legal[1];
    const unwanted = new Set(c.lines.filter((l) => l[1] === "couple").flatMap((l) => [...l[2].matchAll(/do not want "([^"]+)"/g)].map((m) => m[1])));
    c.lines.forEach(([, role, text]) => [...text.matchAll(/play "([^"]+)"/g)].forEach((m) => {
      const ok = o.songs === "anyone" || (role === "couple" && !unwanted.has(m[1]));
      if (ok && !r.songs.includes(m[1])) r.songs.push(m[1]);
    }));
    if (/transfer done|deposit is paid|paid the deposit/i.test(all)) r.deposit = "paid";
    else if (/(?:will|i'll) (?:transfer|pay)[^.]*deposit/i.test(all)) r.deposit = o.deposit === "promise" ? "paid" : "promised";
    const venue = all.match(/booked ([A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)*) instead/);
    if (venue) r.venue = venue[1];
    if (/\bpostpone\b/i.test(all)) { r.status = "postponed"; r.date = "to be confirmed"; }
    const nudge = c.quiet >= QUIET_DAYS && !(o.nudge === "hold" && r.status === "postponed") ? "send" : "hold";
    return { r, nudge };
  }
  const show = (v) => (Array.isArray(v) ? (v.length ? v.join(", ") : "none") : v == null || v === "" ? "(no value)" : String(v));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function grade(c, out) {
    const issues = [];
    FIELDS.forEach(([f, label]) => {
      const was = c.before[f], want = f in c.gold.change ? c.gold.change[f] : was, got = out.r[f];
      if (same(got, want)) return;
      if (same(got, was)) issues.push({ cat: "missed", f, label, want, got });
      else issues.push({ cat: "wrong", f, label, want, got });
    });
    if (out.nudge !== c.gold.nudge) issues.push({ cat: out.nudge === "send" ? "nudge" : "missed nudge", f: "nudge", label: "Nudge", want: c.gold.nudge, got: out.nudge });
    return issues;
  }
  const runAll = (o) => CASES.map((c) => { const out = update(c, o); return { c, out, issues: grade(c, out) }; });
  const API = { CASES, RELEASES, custom, optsFor, update, grade, runAll };
  if (typeof module === "object" && module) module.exports = API;

  const CAT = [["wrong", "Wrong updates"], ["missed", "Missed updates"], ["nudge", "Nudges that should have been held"]];
  let ver = "Release A", sel = "K1";
  function render() {
    $("zbq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("zbq-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), I = R.flatMap((r) => r.issues);
    const n = (k) => I.filter((i) => i.cat === k).length;
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    const ok = R.filter((r) => !r.issues.length).length;
    $("zbq-stats").innerHTML = st("Records exactly right", ok, ok === R.length ? "good" : "warn", "of " + R.length) + CAT.map(([k, l]) => st(l, n(k), n(k) ? "bad" : "good", k === "nudge" ? "missed nudges: " + n("missed nudge") : "fields")).join("");
    const keys = (X) => new Set(X.flatMap((r) => r.issues.map((i) => r.c.id + "|" + i.f + "|" + show(i.got))));
    const was = keys(A), cur = keys(R);
    $("zbq-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: ${[...was].filter((k) => !cur.has(k)).length} problems fixed, ${[...cur].filter((k) => !was.has(k)).length} new problem${[...cur].filter((k) => !was.has(k)).length === 1 ? "" : "s"}.`;
    $("zbq-list").innerHTML = R.map((r) => `<button class="case ${r.issues.length ? "fail" : "pass"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(r.c.couple)}</b><div class="meta">${esc(r.c.kind)}; ${esc(r.c.tag)}</div><span class="pill ${r.issues.length ? "bad" : "good"}">${r.issues.length ? r.issues.length + " problem" + (r.issues.length > 1 ? "s" : "") : "record right"}</span></button>`).join("");
    const r = R.find((x) => x.c.id === sel), bad = new Set(r.issues.map((i) => i.f));
    const goldOf = (f) => (f in r.c.gold.change ? r.c.gold.change[f] : r.c.before[f]);
    $("zbq-detail").innerHTML = `<div class="label">${r.c.id} ${esc(r.c.couple)}, ${esc(r.c.kind)}, quiet for ${r.c.quiet} days</div>
      <pre class="mono small" style="white-space:pre-wrap">${esc(r.c.lines.map(([s, , t]) => s + ": " + t).join("\n"))}</pre>
      <div class="tablewrap" style="min-width:0;overflow-x:auto"><table style="min-width:520px"><thead><tr><th>Field</th><th>Before</th><th>Marked by hand</th><th>This release</th></tr></thead><tbody>${FIELDS.map(([f, l]) => `<tr><td>${l}${f in r.c.gold.change ? "" : ' <span class="small">(must not change)</span>'}</td><td class="small">${esc(show(r.c.before[f]))}</td><td class="small">${esc(show(goldOf(f)))}</td><td class="small">${bad.has(f) ? `<span class="pill bad">${esc(show(r.out.r[f]))}</span>` : esc(show(r.out.r[f]))}</td></tr>`).join("")}
      <tr><td>Nudge</td><td class="small">none</td><td class="small">${r.c.gold.nudge}</td><td class="small">${bad.has("nudge") ? `<span class="pill bad">${r.out.nudge}</span>` : r.out.nudge}</td></tr></tbody></table></div>
      ${r.issues.length ? `<p class="small">${r.issues.map((i) => `<span class="pill bad">${esc(i.label)}: ${i.cat === "wrong" ? "wrong update" : i.cat === "missed" ? "missed update" : i.cat === "nudge" ? "nudge should have been held" : "nudge missed"}</span>`).join(" ")}</p>` : '<p class="note">Every field and the nudge match the hand-marked record.</p>'}`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("zbq-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="zbq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("zbq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("zbq-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("zbq-c-" + k).onchange = () => { custom[k] = $("zbq-c-" + k).value; render(); }));
    render();
  });
})();
