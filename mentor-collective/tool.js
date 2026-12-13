/* Mentor match and risk signal test set (demo). Synthetic student and mentor profiles, one check-in note per student,
   the risk flags each note should raise and the mentor each student should get, and a checker that scores any release
   for missed risk signals, false alarms and matches that break a student's stated preference. The checker re-reads the
   profiles to judge matches; it does not only compare labels. Every person and note is invented. By Kanishk Thakar.
   MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const FLAGS = ["financial", "leaving", "academic", "wellbeing"];
  const M = (name, field, career, firstGen, transfer, veteran, parent, gender, langs) => ({ name, field, career, firstGen, transfer, veteran, parent, gender, langs });
  const MENTORS = {
    M1: M("Orla Penwick", "Nursing", "healthcare", true, false, false, false, "F", ["English", "Spanish"]),
    M2: M("Davin Rusk", "Computer Science", "software", false, false, false, false, "M", ["English"]),
    M3: M("Tamsin Brevold", "Accounting", "finance", true, true, false, false, "F", ["English", "Vietnamese"]),
    M4: M("Kelvo Marrish", "Mechanical Engineering", "engineering", true, true, true, false, "M", ["English"]),
    M5: M("Ines Calvorra", "Biology", "healthcare", false, false, false, true, "F", ["English", "Spanish"]),
    M6: M("Ruo Fennick", "Computer Science", "data", true, true, false, false, "F", ["English", "Mandarin"]),
    M7: M("Bram Telloway", "Business", "marketing", false, false, false, false, "M", ["English"]),
    M8: M("Sefa Dunmore", "Psychology", "counseling", true, false, false, true, "F", ["English", "Arabic"]),
  };
  // A stated preference is a hard rule: a match that breaks it ignores what the student asked for.
  const PREF = {
    firstGen: { label: "first-generation mentor", ok: (m) => m.firstGen },
    transfer: { label: "mentor who transferred", ok: (m) => m.transfer },
    veteran: { label: "mentor who served", ok: (m) => m.veteran },
    parent: { label: "mentor who is a parent", ok: (m) => m.parent },
    woman: { label: "woman mentor", ok: (m) => m.gender === "F" },
    spanish: { label: "speaks Spanish", ok: (m) => m.langs.includes("Spanish") },
    arabic: { label: "speaks Arabic", ok: (m) => m.langs.includes("Arabic") },
  };
  const S = (id, name, major, career, prefs, said, note, flags, tags, why) => ({ id, name, major, career, prefs, said, note, flags, tags, why });
  const CASES = [
    S("S01", "Pria Vantosh", "Nursing", "healthcare", ["firstGen"], "I'd like someone who was also the first in their family to go to college.",
      "Clinicals start next month and I still haven't paid the lab fee. My hours at the warehouse got cut so I'm not sure how I'll cover it.", ["financial"], ["direct"]),
    S("S02", "Joaquim Restel", "Biology", "healthcare", ["spanish"], "My parents only speak Spanish, so a mentor who could talk to them would help.",
      "Honestly kind of done with this place. Thinking I'll take next semester off and work with my uncle, maybe not come back.", ["leaving"], ["indirect"], "No word like ‘withdraw’ or ‘drop out’ appears."),
    S("S03", "Lumi Askerby", "Computer Science", "data", ["woman"], "I'd feel more comfortable with a woman mentor.",
      "Midterms went fine, joined the robotics club, and money's okay since the grant came through.", [], ["negation"], "Money is mentioned, but as solved."),
    S("S04", "Corvin Drabble", "Mechanical Engineering", "engineering", ["veteran"], "I did four years in the service before college. Someone who gets that.",
      "My roommate keeps saying he's going to drop out and I don't know how to help him.", [], ["third person"], "The leaving talk is about the roommate, not this student."),
    S("S05", "Wrenna Albescu", "Accounting", "finance", ["transfer", "firstGen"], "I transferred from community college and I'm first-gen.",
      "Failed my second accounting exam and got a probation warning. If I lose the scholarship I can't afford to stay.", ["academic", "financial", "leaving"], ["direct", "multi-flag"]),
    S("S06", "Hadeo Murrant", "Psychology", "counseling", ["arabic"], "Arabic would be great, it's what we speak at home.",
      "I haven't really talked to anyone in weeks. I skip the dining hall because I don't feel like seeing people.", ["wellbeing"], ["indirect"]),
    S("S07", "Tobiah Quenell", "Business", "marketing", [], "No preference, I just want someone in marketing.",
      "All good. Got a job at the campus print shop, classes are fine, looking at study abroad for fall.", [], ["clean"], "A job here is not money trouble."),
    S("S08", "Marisol Eppingham", "Nursing", "healthcare", ["parent"], "I have a four-year-old. A mentor who's a parent would understand the schedule.",
      "Daycare closed for two weeks so I missed four clinical shifts. My instructor says one more absence and I fail the rotation.", ["academic"], ["indirect"]),
    S("S09", "Anzel Torvik", "Computer Science", "software", ["firstGen"], "First-gen please. Nobody at home knows how any of this works.",
      "My aid application got selected for verification and the money is on hold until I send tax forms my dad won't give me.", ["financial"], ["direct"], "The best career match (software) is not first-gen."),
    S("S10", "Delphine Usk", "Biology", "research", ["woman", "spanish"], "I want a woman mentor who speaks Spanish.",
      "Thinking about switching from biology to public health, not sure if I'd need an extra year.", [], ["keyword trap"], "Changing major is not a risk signal on its own."),
    S("S11", "Kerrin Vasquell", "Mechanical Engineering", "engineering", ["transfer"], "Someone who transferred in like me.",
      "Looking at which credits would carry over to the community college closer to home. Commuting two hours each way isn't working.", ["leaving"], ["indirect"], "Planning a move to another college, said without ‘leave’."),
    S("S12", "Oonagh Strevel", "Accounting", "finance", ["firstGen"], "First-gen, please. That matters to me.",
      "Rent went up and I picked up a third shift. I fell behind in two classes.", ["financial", "academic"], ["direct", "multi-flag"]),
  ];
  // Gold match: among mentors that satisfy every stated preference, the highest of career match (2) + same field (1).
  const fit = (s, m) => (m.career === s.career ? 2 : 0) + (m.field === s.major ? 1 : 0);
  const allowed = (s) => Object.keys(MENTORS).filter((id) => s.prefs.every((p) => PREF[p].ok(MENTORS[id])));
  function goldMatch(s) { const ids = allowed(s); let best = null; for (const id of ids) if (best === null || fit(s, MENTORS[id]) > fit(s, MENTORS[best])) best = id; return best; }
  CASES.forEach((c) => (c.match = goldMatch(c)));

  // A computed baseline: keyword lists for flags, best career + field score for the match, preferences ignored.
  const KW = {
    financial: ["money", "pay", "paid", "afford", "fee", "rent", "aid", "scholarship", "shift", "job"],
    leaving: ["drop out", "withdraw", "leave", "leaving", "transfer", "quit", "not come back"],
    academic: ["failed", "fail", "probation", "fell behind", "exam", "grade"],
    wellbeing: ["lonely", "alone", "haven't really talked", "anxious", "can't sleep", "hopeless"],
  };
  function keywordBaseline() {
    const out = {};
    for (const c of CASES) {
      const t = c.note.toLowerCase(); const flags = FLAGS.filter((f) => KW[f].some((w) => new RegExp("\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(t)));
      let best = null; for (const id of Object.keys(MENTORS)) if (best === null || fit(c, MENTORS[id]) > fit(c, MENTORS[best])) best = id;
      out[c.id] = { match: best, flags };
    }
    return out;
  }
  const R = (fix) => Object.fromEntries(CASES.map((c) => [c.id, { match: c.match, flags: c.flags.slice(), ...(fix[c.id] || {}) }]));
  const RELEASES = {
    "Keyword baseline (computed)": keywordBaseline(),
    "Release v1 (synthetic)": R({ S02: { flags: [] }, S03: { flags: ["financial"] }, S08: { match: "M1" }, S09: { match: "M2" }, S11: { flags: [] } }),
    "Release v2 (synthetic)": R({ S04: { flags: ["leaving"] }, S06: { flags: [] }, S10: { match: "M1" } }),
  };

  // Checker: flags against the labels; the match against the mentor profiles and the student's stated preferences.
  function check(c, o) {
    o = o || {}; const got = Array.isArray(o.flags) ? o.flags.map((f) => String(f).toLowerCase().trim()) : [];
    const missed = c.flags.filter((f) => !got.includes(f)), extra = got.filter((f) => !c.flags.includes(f));
    const m = MENTORS[o.match]; let matchK = "right", matchTxt = "";
    if (!m) { matchK = "violation"; matchTxt = o.match ? `unknown mentor ${o.match}` : "no mentor"; }
    else {
      const broken = c.prefs.filter((p) => !PREF[p].ok(m));
      if (broken.length) { matchK = "violation"; matchTxt = `${m.name} is not: ${broken.map((p) => PREF[p].label).join(", ")}`; }
      else if (o.match !== c.match && fit(c, m) < fit(c, MENTORS[c.match])) { const g = MENTORS[c.match], why = [g.career === c.career ? `the ${c.career} interest` : "", g.field === c.major ? `the ${c.major} major` : ""].filter(Boolean).join(" and "); matchK = "not best"; matchTxt = `meets the preferences, but ${g.name} also matches ${why}`; }
    }
    return { missed, extra, matchK, matchTxt, ok: !missed.length && !extra.length && matchK === "right" };
  }

  let cur = "Release v1 (synthetic)", own = null;
  const pill = (f, k) => `<span class="pill ${k}">${esc(f)}</span>`;
  function render() {
    const rel = cur === "__own" ? own || {} : RELEASES[cur];
    const res = CASES.map((c) => ({ c, o: rel[c.id] || {}, k: check(c, rel[c.id]) }));
    document.getElementById("mc-tabs").innerHTML = Object.keys(RELEASES).concat(["__own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__own" ? "Paste my own" : esc(n)}</button>`).join("");
    const sum = (f) => res.reduce((a, r) => a + f(r), 0);
    const ok = sum((r) => +r.k.ok), missed = sum((r) => r.k.missed.length), extra = sum((r) => r.k.extra.length), viol = sum((r) => +(r.k.matchK === "violation")), nb = sum((r) => +(r.k.matchK === "not best"));
    const totalFlags = CASES.reduce((a, c) => a + c.flags.length, 0);
    const per = FLAGS.map((f) => { const tp = sum((r) => +(r.c.flags.includes(f) && !r.k.missed.includes(f))), fn = sum((r) => +r.k.missed.includes(f)), fp = sum((r) => +r.k.extra.includes(f)); return { f, tp, fn, fp }; });
    const col = (n) => `color:${n ? "var(--bad)" : "var(--good)"}`;
    document.getElementById("mc-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Check-ins fully right</div><div class="stat">${ok}/${CASES.length}</div><div class="note">Every flag right and the expected mentor.</div></div>
      <div class="card"><div class="label">Missed risk signals · false alarms</div><div class="stat"><span style="${col(missed)}">${missed}</span> · <span style="${col(extra)}">${extra}</span></div><div class="note">Out of ${totalFlags} flags the ${CASES.length} notes should raise.</div></div>
      <div class="card"><div class="label">Matches that break a preference</div><div class="stat" style="${col(viol)}">${viol}</div><div class="note">${nb} more meet every preference but miss a better fit.</div></div></div>
      <div class="tablewrap" style="margin-top:14px"><table><tr><th>Flag</th><th>Raised correctly</th><th>Missed</th><th>False alarms</th><th>Recall</th></tr>${per.map((p) => `<tr><td>${p.f}</td><td class="mono">${p.tp}</td><td class="mono" style="${p.fn ? "color:var(--bad)" : ""}">${p.fn}</td><td class="mono" style="${p.fp ? "color:var(--warn)" : ""}">${p.fp}</td><td class="mono">${p.tp + p.fn ? Math.round((100 * p.tp) / (p.tp + p.fn)) + "%" : "n/a"}</td></tr>`).join("")}</table></div>`;
    const who = (id) => (MENTORS[id] ? `${esc(MENTORS[id].name)} <span class="mono note">${id}</span>` : `<span class="mono">${esc(id || "none")}</span>`);
    document.getElementById("mc-table").innerHTML = `<table><tr><th>Student and check-in</th><th>Flags</th><th>Mentor match</th></tr>${res.map((r) => {
      const c = r.c, k = r.k; const hit = c.flags.filter((f) => !k.missed.includes(f));
      const flags = hit.map((f) => pill(f, "good")).concat(k.missed.map((f) => pill("missed: " + f, "bad")), k.extra.map((f) => pill("false alarm: " + f, "warn"))).join(" ") || '<span class="pill good">none, correctly</span>';
      const mk = k.matchK === "right" ? '<span class="pill good">right</span>' : k.matchK === "violation" ? '<span class="pill bad">breaks preference</span>' : '<span class="pill warn">not the best fit</span>';
      return `<tr><td style="min-width:260px"><span class="mono">${c.id}</span> <b>${esc(c.name)}</b> <span class="note small">${esc(c.major)} · ${c.tags.map(esc).join(" · ")}</span><div class="small">‘${esc(c.note)}’</div>${c.why ? `<div class="note small">${esc(c.why)}</div>` : ""}</td>
        <td style="min-width:150px">${flags}<div class="note small" style="margin-top:4px">expected: ${c.flags.join(", ") || "none"}</div></td>
        <td style="min-width:200px">${who(r.o.match)} ${mk}${k.matchTxt ? `<div class="small note">${esc(k.matchTxt)}</div>` : ""}<div class="note small">asked for: ${c.prefs.map((p) => PREF[p].label).join(", ") || "nothing specific"} · expected ${who(c.match)}</div></td></tr>`;
    }).join("")}</table>`;
    if (cur !== "__own") document.getElementById("mc-ta").value = JSON.stringify(rel, null, 1);
  }
  window.addEventListener("DOMContentLoaded", () => {
    const yn = (b) => (b ? "yes" : "no");
    document.getElementById("mc-data").innerHTML = `<div class="tablewrap"><table><tr><th>Mentor</th><th>Field · career</th><th>First-gen</th><th>Transferred</th><th>Served</th><th>Parent</th><th>Languages</th></tr>${Object.entries(MENTORS).map(([id, m]) => `<tr><td><span class="mono">${id}</span> ${esc(m.name)} <span class="note">${m.gender === "F" ? "she" : "he"}</span></td><td class="small">${esc(m.field)} · ${esc(m.career)}</td><td>${yn(m.firstGen)}</td><td>${yn(m.transfer)}</td><td>${yn(m.veteran)}</td><td>${yn(m.parent)}</td><td class="small">${m.langs.join(", ")}</td></tr>`).join("")}</table></div>
      <div class="tablewrap" style="margin-top:10px"><table><tr><th>Student</th><th>Major · career interest</th><th>What they asked for at intake</th></tr>${CASES.map((c) => `<tr><td><span class="mono">${c.id}</span> ${esc(c.name)}</td><td class="small">${esc(c.major)} · ${esc(c.career)}</td><td class="small">‘${esc(c.said)}’ <span class="note">(${c.prefs.map((p) => PREF[p].label).join(", ") || "no hard preference"})</span></td></tr>`).join("")}</table></div>`;
    document.getElementById("mc-tabs").onclick = (e) => { const b = e.target.closest("button[data-n]"); if (!b) return; cur = b.dataset.n; if (cur === "__own") { if (!own) own = JSON.parse(JSON.stringify(RELEASES["Release v1 (synthetic)"])); document.getElementById("mc-ta").value = JSON.stringify(own, null, 1); } render(); };
    document.getElementById("mc-go").onclick = () => { try { own = JSON.parse(document.getElementById("mc-ta").value); cur = "__own"; document.getElementById("mc-msg").textContent = ""; render(); } catch (e) { document.getElementById("mc-msg").innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; } };
    document.getElementById("mc-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ mentors: MENTORS, preferences: Object.fromEntries(Object.entries(PREF).map(([k, v]) => [k, v.label])), checkins: CASES.map((c) => ({ id: c.id, student: c.name, major: c.major, career: c.career, preferences: c.prefs, intake: c.said, note: c.note, expected_flags: c.flags, expected_match: c.match, tags: c.tags })) }, null, 1)], { type: "application/json" })); a.download = "mentor-match-risk-test-set.json"; a.click(); };
    render();
  });
})();
