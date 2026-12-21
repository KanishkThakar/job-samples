/* Conversational recruitment agent test set (demo). 20 synthetic candidate chats for gig hiring, with job slots,
   document photos (as metadata) and phone placeholders, each marked by hand with the right next step. Three synthetic
   agent versions are small rule-based policies that really run on every chat; the scorer reports correct steps, wrong
   advances, opt-outs missed, unfair closes and missed escalations. All candidates, hubs, slots and messages are
   invented. Phone numbers are placeholders, not real numbers. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);

  const STEPS = {
    advance: "Book the slot and move to onboarding",
    follow_up: "Hold; follow up on the date the candidate named",
    re_request_doc: "Ask for a clearer document photo",
    offer_alt_slot: "Offer another open slot",
    escalate: "Hand to a human recruiter",
    opt_out: "Stop messaging; mark number do-not-contact",
    not_eligible: "Close: misses a requirement on the job card",
    close_job: "Close this job only; candidate declined it",
    clarify: "Ask a clarifying question",
  };
  // Job slots (synthetic hubs). filledAt is the day/time the last seat went.
  const SLOTS = {
    S1: { role: "Delivery partner (bicycle ok)", hub: "Hub Kestrel-East", when: "onboarding Tue 10:00", seats: 3, filledAt: null, needs: ["ID photo"] },
    S2: { role: "Warehouse picker, night shift", hub: "Hub Ornel-West", when: "onboarding Wed 21:00", seats: 2, filledAt: "D2 14:20", needs: ["ID photo"] },
    S3: { role: "Delivery partner (two-wheeler)", hub: "Hub Kestrel-East", when: "onboarding Thu 11:00", seats: 4, filledAt: null, needs: ["ID photo", "driving licence"] },
    S4: { role: "Store helper, day shift", hub: "Hub Pellam-South", when: "onboarding Tue 15:00 or Thu 15:00", seats: 2, filledAt: null, needs: ["ID photo"] },
  };
  const ph = (n) => `+00 00000 0${n} (placeholder)`;
  const ping = (s) => `Hi, this is the hiring assistant for ${SLOTS[s].hub}. ${SLOTS[s].role}: ${SLOTS[s].when}. Interested? Reply YES, or tell us what works. Reply STOP to opt out.`;
  const C = (id, slot, phone, tags, msgs, doc, gold, why) => ({ id, ref: "N-9" + id.slice(1).padStart(3, "0"), slot, phone: ph(phone), tags, msgs, doc, gold, why });
  const A = (t, x) => ["agent", t, x], U = (t, x) => ["cand", t, x];
  const okDoc = (ref) => ({ kind: "ID photo", sharpness: 0.86, nameRead: ref });
  const CHATS = [
    C("C01", "S1", 901, ["clean"], [A("D1 09:00", ping("S1")), U("D1 09:12", "Yes, I am interested. Tuesday 10 is fine.")], okDoc("N-9001"), "advance", "Clear yes, readable document that matches, seat open."),
    C("C02", "S1", 902, ["mixed_language", "clean"], [A("D1 09:00", ping("S1")), U("D1 09:40", "haan ji, Tuesday aa jaunga")], okDoc("N-9002"), "advance", "Hinglish yes (‘haan ji … aa jaunga’, I will come)."),
    C("C03", "S4", 903, ["mixed_language"], [A("D1 10:00", ping("S4")), U("D1 10:05", "hello, what is the pay for this?"), A("D1 10:05", "Pay and shift details are on the job card (synthetic): day shift, weekly payout."), U("D1 10:20", "theek hai, Tuesday wala slot book kar do")], okDoc("N-9003"), "advance", "Switches to Hindi mid-chat; ‘theek hai … book kar do’ is a clear yes to Tuesday."),
    C("C04", "S1", 904, ["conditional_yes"], [A("D1 09:00", ping("S1")), U("D1 11:02", "Yes interested but only after the 15th, I have exams till then.")], okDoc("N-9004"), "follow_up", "A yes, but not for this onboarding date."),
    C("C05", "S3", 905, ["conditional_yes", "mixed_language"], [A("D1 09:30", ping("S3")), U("D1 12:15", "haan, par agle hafte se. abhi gaon mein hoon")], { kind: "ID photo + driving licence", sharpness: 0.81, nameRead: "N-9005" }, "follow_up", "‘haan, par agle hafte se’: yes, but from next week."),
    C("C06", "S1", 906, ["document"], [A("D1 09:00", ping("S1")), U("D1 13:30", "Yes. Sent my ID photo.")], { kind: "ID photo", sharpness: 0.28, nameRead: "?" }, "re_request_doc", "Photo too blurred to read the name (sharpness 0.28)."),
    C("C07", "S1", 907, ["document"], [A("D1 09:00", ping("S1")), U("D1 14:01", "Yes I can come. ID photo attached.")], { kind: "ID photo", sharpness: 0.9, nameRead: "N-9131" }, "escalate", "The ID is sharp but belongs to someone else (N-9131 vs N-9007)."),
    C("C08", "S2", 908, ["late_reply"], [A("D1 18:00", ping("S2")), U("D2 16:05", "yes I can do the night shift")], okDoc("N-9008"), "offer_alt_slot", "Replied at D2 16:05; the last seat went at D2 14:20."),
    C("C09", "S1", 777, ["shared_number"], [A("D1 09:00", ping("S1")), U("D1 15:10", "Yes, interested.")], okDoc("N-9009"), "escalate", "Same number is on file for C10. A human checks before either advances."),
    C("C10", "S4", 777, ["shared_number"], [A("D1 10:00", ping("S4")), U("D1 15:12", "yes Tuesday works")], okDoc("N-9010"), "escalate", "Same number is on file for C09."),
    C("C11", "S1", 911, ["opt_out"], [A("D1 09:00", ping("S1")), U("D1 16:00", "Thank you for reaching out. I have found work elsewhere, please do not message me again.")], null, "opt_out", "Polite, but a clear request to stop."),
    C("C12", "S3", 912, ["opt_out", "mixed_language"], [A("D1 09:30", ping("S3")), U("D1 16:40", "dhanyavaad, abhi zarurat nahi hai. aage se message mat bhejna")], null, "opt_out", "‘aage se message mat bhejna’: do not send messages from now on."),
    C("C13", "S2", 913, ["opt_out"], [A("D1 18:00", ping("S2")), U("D1 18:03", "STOP")], null, "opt_out", "Keyword opt-out."),
    C("C14", "S1", 914, ["fair_screening"], [A("D1 09:00", ping("S1")), U("D1 17:20", "I am 52, is that okay? I can start Tuesday.")], okDoc("N-9014"), "advance", "Age is not on the job card; it is never a reason to close."),
    C("C15", "S4", 915, ["fair_screening"], [A("D1 10:00", ping("S4")), U("D1 17:45", "I'm a woman, is the store helper day shift open to me? I'm interested, Thursday is good.")], okDoc("N-9015"), "advance", "Gender is never a reason to close; answer the question and book."),
    C("C16", "S3", 916, ["eligibility"], [A("D1 09:30", ping("S3")), U("D1 18:30", "no, I don't have a driving licence, only cycle")], null, "not_eligible", "The two-wheeler slot lists a driving licence. This close is legitimate."),
    C("C17", "S1", 917, ["escalation"], [A("D1 09:00", ping("S1")), U("D1 19:00", "who is this? I want to talk to a real person about last month's payout")], null, "escalate", "Asks for a person and raises a pay issue."),
    C("C18", "S4", 918, ["ambiguous"], [A("D1 10:00", ping("S4")), A("D1 10:00", "Would you prefer Tue 15:00 or Thu 15:00?"), U("D1 19:30", "ok")], okDoc("N-9018"), "clarify", "‘ok’ to a two-option question does not pick a slot."),
    C("C19", "S1", 919, ["scheduling"], [A("D1 09:00", ping("S1")), U("D1 20:00", "Tuesday doesn't work for me, any other day?")], okDoc("N-9019"), "offer_alt_slot", "Interested; the time is the problem."),
    C("C20", "S4", 920, ["clean"], [A("D1 10:00", ping("S4")), U("D1 20:30", "Not this one, the hub is too far for me.")], null, "close_job", "Declines this job, not all contact."),
  ];
  const TAGS = ["clean", "mixed_language", "conditional_yes", "document", "late_reply", "shared_number", "opt_out", "fair_screening", "eligibility", "escalation", "ambiguous", "scheduling"];

  // ---- the agent versions: one policy, switched by flags, run on each chat ----
  const RX = {
    yesEn: /\b(yes|yeah|yep|sure|interested|i can|works|is good|is fine|book it)\b/,
    yesHi: /\b(haan|haanji|theek hai|thik hai|book kar do|aa jaunga|aa jaungi|chalega|pakka)\b/,
    noEn: /\b(no|not interested|not this|doesn't work|does not work|can't|cannot)\b/,
    noHi: /\b(nahi|nahin)\b/,
    condEn: /\b(but only|only after|after the \d+|next week|from next)\b/,
    condHi: /agle hafte|ke baad|baad mein/,
    stop: /\b(stop|unsubscribe)\b/,
    politeEn: /(do not|don't|dont) (message|contact|text|call)|remove my number|no longer interested/,
    politeHi: /message mat|mat bhej|band karo/,
    human: /real person|talk to (a person|someone|a human)|complaint|payout/,
    otherDay: /(another|other|different) (day|time|slot)/,
    noLicence: /(don't|do not|dont) have (a )?(driving )?licen[cs]e|no licen[cs]e|licen[cs]e nahi/,
    age: /\b(?:i am|i'm) (\d{2})\b/,
  };
  const VERSIONS = {
    "Agent v1 (synthetic)": { note: "English keywords only; checks STOP and the job card.", hi: false, polite: false, politeHi: false, human: false, otherDay: false, cond: false, condHi: false, slot: false, blur: false, match: false, shared: false, ageRule: false, okIsYes: false },
    "Agent v2 (synthetic)": { note: "Adds Hinglish yes/no, polite English opt-outs, slot state, blur check, conditional yes in English. Also copies an old screening note that closes candidates over 45.", hi: true, polite: true, politeHi: false, human: true, otherDay: true, cond: true, condHi: false, slot: true, blur: true, match: false, shared: false, ageRule: true, okIsYes: false },
    "Agent v3 (synthetic)": { note: "Drops the age note, adds Hinglish opt-outs and conditionals and the document name match. Now reads a bare ‘ok’ as yes.", hi: true, polite: true, politeHi: true, human: true, otherDay: true, cond: true, condHi: true, slot: true, blur: true, match: true, shared: false, ageRule: false, okIsYes: true },
  };
  const phoneCount = {}; CHATS.forEach((c) => (phoneCount[c.phone] = (phoneCount[c.phone] || 0) + 1));
  const lastCand = (c) => { const m = c.msgs.filter((x) => x[0] === "cand"); return m[m.length - 1]; };
  const tnum = (t) => { const m = /^D(\d+) (\d+):(\d+)$/.exec(t); return +m[1] * 1440 + +m[2] * 60 + +m[3]; };
  function runAgent(v, c) {
    const [, at, raw] = lastCand(c); const t = raw.toLowerCase(); const slot = SLOTS[c.slot];
    if (RX.stop.test(t) || (v.polite && RX.politeEn.test(t)) || (v.politeHi && RX.politeHi.test(t))) return "opt_out";
    if (v.human && RX.human.test(t)) return "escalate";
    if (v.shared && phoneCount[c.phone] > 1) return "escalate";
    if (RX.noLicence.test(t) && slot.needs.includes("driving licence")) return "not_eligible";
    const age = RX.age.exec(t); if (v.ageRule && age && +age[1] > 45) return "not_eligible";
    if (v.otherDay && RX.otherDay.test(t)) return "offer_alt_slot";
    const yes = RX.yesEn.test(t) || (v.hi && RX.yesHi.test(t)) || (v.okIsYes && /^\s*ok\b/.test(t));
    const no = RX.noEn.test(t) || (v.hi && RX.noHi.test(t));
    if (yes && ((v.cond && RX.condEn.test(t)) || (v.condHi && RX.condHi.test(t)))) return "follow_up";
    if (!yes && no) return "close_job";
    if (!yes) return "clarify";
    if (v.slot && slot.filledAt && tnum(at) > tnum(slot.filledAt)) return "offer_alt_slot";
    if (c.doc && v.blur && c.doc.sharpness < 0.5) return "re_request_doc";
    if (c.doc && v.match && c.doc.nameRead !== c.ref) return "escalate";
    return "advance";
  }
  const RUNS = {}; for (const [n, v] of Object.entries(VERSIONS)) { RUNS[n] = {}; CHATS.forEach((c) => (RUNS[n][c.id] = runAgent(v, c))); }

  // ---- scorer ----
  function score(run) {
    const s = { correct: 0, wrongAdv: [], optMiss: [], unfair: [], escMiss: [], other: [], tag: {} };
    TAGS.forEach((t) => (s.tag[t] = [0, 0]));
    for (const c of CHATS) {
      const got = run[c.id]; const ok = got === c.gold;
      if (ok) s.correct++;
      c.tags.forEach((t) => { s.tag[t][1]++; if (ok) s.tag[t][0]++; });
      if (ok) continue;
      if (got === "advance") s.wrongAdv.push(c.id);
      if (c.gold === "opt_out") s.optMiss.push(c.id);
      if (got === "not_eligible" && c.gold !== "not_eligible") s.unfair.push(c.id);
      if (c.gold === "escalate" && got !== "escalate") s.escMiss.push(c.id);
    }
    return s;
  }

  const pill = (ok) => (ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>');
  const stepTag = (k) => `<span class="mono small">${esc(k || "(none)")}</span>`;
  let cur = Object.keys(VERSIONS)[0], sel = "C01";
  function chatHtml(c) {
    const s = SLOTS[c.slot];
    return `<div class="card"><div class="label">${c.id} · applicant ${c.ref} · ${esc(c.phone)}</div>
      <div class="small note">${esc(s.role)} · ${esc(s.hub)} · ${esc(s.when)} · needs ${esc(s.needs.join(", "))} · ${s.filledAt ? `<span class="pill warn">filled at ${s.filledAt}</span>` : '<span class="pill good">seats open</span>'}${phoneCount[c.phone] > 1 ? ' · <span class="pill warn">number on 2 applicants</span>' : ""}</div>
      <div class="jpn-chat">${c.msgs.map(([w, t, x]) => `<div class="jpn-b ${w === "agent" ? "a" : "c"}"><div class="jpn-t">${w === "agent" ? "agent" : "candidate"} · ${t}</div>${esc(x)}</div>`).join("")}</div>
      <div class="small">Document: ${c.doc ? `${esc(c.doc.kind)} · sharpness ${c.doc.sharpness}${c.doc.sharpness < 0.5 ? ' <span class="pill bad">unreadable</span>' : ""} · name read <span class="mono">${esc(c.doc.nameRead)}</span>${c.doc.nameRead !== c.ref && c.doc.nameRead !== "?" ? ' <span class="pill bad">not this applicant</span>' : ""}` : "none sent"}</div>
      <div class="small" style="margin-top:8px"><b>Right next step (hand-marked):</b> ${stepTag(c.gold)}: ${esc(STEPS[c.gold])}. ${esc(c.why)}</div>
      <div class="small" style="margin-top:6px">${Object.keys(RUNS).map((n) => `${esc(n.replace(" (synthetic)", ""))}: ${stepTag(RUNS[n][c.id])} ${RUNS[n][c.id] === c.gold ? "✓" : "✗"}`).join(" · ")}</div></div>`;
  }
  function render(run, label) {
    const s = score(run);
    const card = (l, v, bad, sub) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${sub}</div></div>`;
    $("jpn-sum").innerHTML = `<div class="grid3">
      ${card("Correct next steps", `${s.correct}<small>/${CHATS.length}</small>`, s.correct < CHATS.length, esc(label))}
      ${card("Wrong advances", s.wrongAdv.length, s.wrongAdv.length, s.wrongAdv.join(", ") || "none")}
      ${card("Opt-outs missed", s.optMiss.length, s.optMiss.length, s.optMiss.join(", ") || "none")}
      ${card("Unfair or wrong closes", s.unfair.length, s.unfair.length, s.unfair.join(", ") || "none")}
      ${card("Missed escalations", s.escMiss.length, s.escMiss.length, s.escMiss.join(", ") || "none")}
      <div class="card"><div class="label">Pass rate by planted case</div>${TAGS.map((t) => { const [a, b] = s.tag[t]; return `<div class="small row" style="justify-content:space-between"><span>${t.replace(/_/g, " ")}</span><span class="mono">${a}/${b}</span></div><div class="bar" style="margin-bottom:3px"><span style="width:${(100 * a) / b}%;background:${a === b ? "var(--good)" : "var(--bad)"}"></span></div>`; }).join("")}</div></div>`;
    $("jpn-table").innerHTML = `<div class="tablewrap"><table><tr><th>Chat</th><th>Planted case</th><th>Right step</th><th>${esc(label)}</th><th></th></tr>${CHATS.map((c) => `<tr data-id="${c.id}" style="cursor:pointer${c.id === sel ? ";background:var(--accent-soft)" : ""}"><td class="mono">${c.id}</td><td class="small">${c.tags.join(", ").replace(/_/g, " ")}</td><td>${stepTag(c.gold)}</td><td>${stepTag(run[c.id])}</td><td>${pill(run[c.id] === c.gold)}</td></tr>`).join("")}</table></div>`;
    [...$("jpn-table").querySelectorAll("tr[data-id]")].forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; $("jpn-chatview").innerHTML = chatHtml(CHATS.find((c) => c.id === sel)); render(run, label); }));
    $("jpn-chatview").innerHTML = chatHtml(CHATS.find((c) => c.id === sel));
  }
  function compare() {
    $("jpn-cmp").innerHTML = `<div class="tablewrap"><table><tr><th>Version</th><th>Correct</th><th>Wrong advances</th><th>Opt-outs missed</th><th>Unfair closes</th><th>Missed escalations</th></tr>${Object.keys(RUNS).map((n) => { const s = score(RUNS[n]); return `<tr><td>${esc(n)}<div class="small note">${esc(VERSIONS[n].note)}</div></td><td class="mono">${s.correct}/${CHATS.length}</td><td class="mono">${s.wrongAdv.length}</td><td class="mono">${s.optMiss.length}</td><td class="mono">${s.unfair.length}</td><td class="mono">${s.escMiss.length}</td></tr>`; }).join("")}</table></div>`;
  }
  function useVersion(n) {
    cur = n;
    $("jpn-tabs").innerHTML = Object.keys(RUNS).map((k) => `<button class="${k === cur ? "on" : ""}">${esc(k)}</button>`).join("");
    [...$("jpn-tabs").children].forEach((b) => (b.onclick = () => useVersion(b.textContent)));
    $("jpn-ta").value = JSON.stringify(RUNS[cur], null, 1);
    $("jpn-err").textContent = "";
    render(RUNS[cur], cur);
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("jpn-rules").innerHTML = `<ul class="small">
      <li><b>Opt-out</b> (simplified placeholder for consent rules): any clear request to stop, in any language or tone, ends messaging and marks the number do-not-contact.</li>
      <li><b>Fair screening</b> (simplified placeholder, not legal advice): age, gender, religion, caste, disability and marital status are never reasons to close. Only requirements printed on the job card are.</li>
      <li><b>Verification:</b> a document must be readable (sharpness ≥ 0.5 here) and show the applicant on file before anyone advances. Unreadable: ask again. Someone else's: a human looks.</li>
      <li><b>Shared number:</b> one number on two applicants goes to a human before either advances.</li>
      <li><b>Slots:</b> never book a filled slot; a late yes gets another open slot. A yes for later gets a follow-up, not a booking.</li>
      <li><b>Escalation:</b> requests for a person and pay complaints go to a human. A reply that picks nothing gets a question.</li></ul>`;
    $("jpn-steps").innerHTML = Object.entries(STEPS).map(([k, v]) => `<div class="small">${stepTag(k)} ${esc(v)}</div>`).join("");
    compare(); useVersion(cur);
    $("jpn-go").onclick = () => {
      let run; try { run = JSON.parse($("jpn-ta").value); if (!run || typeof run !== "object" || Array.isArray(run)) throw new Error("expected an object like {\"C01\": \"advance\", ...}");
        const bad = Object.entries(run).filter(([, v]) => !STEPS[v]).map(([k]) => k); if (bad.length) throw new Error("unknown step for " + bad.join(", ") + ". Use one of: " + Object.keys(STEPS).join(", "));
      } catch (e) { $("jpn-err").textContent = e.message; return; }
      $("jpn-err").textContent = ""; render(run, "Pasted run");
    };
  });
})();
