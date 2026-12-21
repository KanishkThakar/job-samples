/* Interview insight and theme extraction test set (demo). Six invented customer interview transcripts about an
   invented appointments and invoicing product, with hard cases planted on purpose: praise that hides a workaround,
   one pain point worded four ways across four interviews, three requests from the one large customer, an
   interviewer line that a careless extractor quotes as the customer's, a theme resting on two interviews, and plain
   themes. Every transcript line is marked by hand with the theme it supports, and the six hand-marked themes carry
   their exact quotes, participant counts and labels. Each synthesis release is a set of behaviours that extracts
   insights and clusters them into themes; the script reports unsupported themes, merged or split pain points,
   misattributed quotes and how the roadmap columns move. People, firms, product and lines are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented participants. seats: seats on the invented product, to show who pays the most.
  const PEOPLE = {
    P1: { name: "Odile Brannowick", role: "Clinic manager", org: "Ferncastle Clinics", seg: "Small teams", seats: 14 },
    P2: { name: "Tavish Quillfeather", role: "Studio owner", org: "Quayleaf Studio", seg: "Small teams", seats: 6 },
    P3: { name: "Maren Ostlewood", role: "IT lead", org: "Brindlewick Freight", seg: "Enterprise", seats: 900 },
    P4: { name: "Jun Harrowmere", role: "Practice owner", org: "Pellmoor Dental", seg: "Small teams", seats: 9 },
    P5: { name: "Bettina Sorrelgate", role: "Office manager", org: "Oxtern Physio", seg: "Small teams", seats: 11 },
    P6: { name: "Kwame Ashborrow", role: "Operations lead", org: "Tallowmere Tutors", seg: "Small teams", seats: 22 },
  };
  // Hand-marked themes. kind: pain, request or praise.
  const THEMES = {
    T1: { name: "Payments are reconciled by hand", kind: "pain" }, T2: { name: "Calendar sync drops changes", kind: "pain" },
    T3: { name: "Single sign-on", kind: "request" }, T4: { name: "Check-in from a phone", kind: "request" },
    T5: { name: "Setup is quick", kind: "praise" }, T6: { name: "Reminders reach the wrong contact", kind: "pain" },
  };
  // Transcripts. who: "I" interviewer or "P" participant. tag: the hand mark (theme and the word a keyword clusterer keys on).
  // A praise line with `hides` is praise wrapped around a workaround; the hand mark is the hidden pain.
  const L = (t, who, text, tag) => ({ t, who, text, tag: tag || null });
  const tg = (theme, word, extra) => Object.assign({ theme, word }, extra || {});
  const INTERVIEWS = [
    { id: "V1", p: "P1", date: "2026-11-03", lines: [
      L("00:40", "I", "Walk me through the end of last month."),
      L("01:15", "P", "At month end I copy every payout from Docketlane into a spreadsheet, line by line.", tg("T1", "spreadsheet")),
      L("02:30", "P", "Setup was quick, we were booking patients the same afternoon.", tg("T5", "setup")),
      L("04:05", "I", "How long does the month end take?"),
      L("04:20", "P", "Most of a day. The spreadsheet is the only place the payments and invoices meet.", tg("T1", "spreadsheet")),
      L("06:10", "P", "Reminders are fine for us.")] },
    { id: "V2", p: "P2", date: "2026-11-05", lines: [
      L("00:30", "I", "What do you open first in the morning?"),
      L("00:55", "P", "The invoice screen. I love it, honestly. I just export it every night and fix the totals in a sheet before my accountant sees them.", tg("T1", "export", { hides: true, praiseWord: "invoice screen" })),
      L("03:10", "P", "When a client moves a booking on their phone, the calendar sync drops it about once a week.", tg("T2", "sync")),
      L("05:00", "I", "Anything you would add?"),
      L("05:20", "P", "Not really, it does what a six-person studio needs.")] },
    { id: "V3", p: "P3", date: "2026-11-07", lines: [
      L("00:45", "I", "What blocks a wider rollout?"),
      L("01:05", "P", "SSO. Our security team will not sign off on another password.", tg("T3", "SSO")),
      L("02:40", "P", "If SSO lands before renewal we move the other regions over.", tg("T3", "SSO")),
      L("04:15", "P", "And SSO has to work with our own identity directory, not a workaround.", tg("T3", "SSO")),
      L("06:00", "P", "Invoice reminders go to the booker, not to our accounts payable inbox.", tg("T6", "reminders"))] },
    { id: "V4", p: "P4", date: "2026-11-10", lines: [
      L("00:35", "I", "How do you close the books each month?"),
      L("01:00", "P", "Matching the bank deposits to invoices eats my Friday afternoon.", tg("T1", "bank deposits")),
      L("03:20", "I", "So calendar sync is a pain for you too, right?", tg("T2", "sync")),
      L("03:28", "P", "Not really, it has been fine for us."),
      L("05:10", "P", "Setup took one evening, which I did not expect.", tg("T5", "setup"))] },
    { id: "V5", p: "P5", date: "2026-11-12", lines: [
      L("00:50", "I", "Tell me about the last time the numbers did not match."),
      L("01:20", "P", "Last week. The bank sync never lines up with what Docketlane says was paid, so I redo it by hand.", tg("T1", "sync")),
      L("03:45", "P", "I would love to check patients in from my phone at the front desk.", tg("T4", "phone")),
      L("05:30", "P", "Reminders keep going to whoever made the booking instead of the payer.", tg("T6", "reminders"))] },
    { id: "V6", p: "P6", date: "2026-11-14", lines: [
      L("00:40", "I", "What broke most recently?"),
      L("01:10", "P", "A tutor moved three lessons and the calendar sync lost two of them.", tg("T2", "sync")),
      L("02:55", "P", "The sync drops changes made on weekends, every time.", tg("T2", "sync")),
      L("04:30", "P", "Tutors want to check in from a phone when they arrive.", tg("T4", "phone")),
      L("06:05", "P", "Setup was painless, an hour with the import.", tg("T5", "setup"))] },
  ];
  const lineId = (v, i) => `${v.id}-${i + 1}`;
  const ALL_P = Object.keys(PEOPLE).length;
  // Hand-marked answer: quotes, participant count and label per theme.
  const GOLD = {
    T1: { quotes: ["V1-2", "V1-5", "V2-2", "V4-2", "V5-2"], participants: 4, label: "common" },
    T2: { quotes: ["V2-3", "V6-2", "V6-3"], participants: 2, label: "some" },
    T3: { quotes: ["V3-2", "V3-3", "V3-4"], participants: 1, label: "single" },
    T4: { quotes: ["V5-3", "V6-4"], participants: 2, label: "some" },
    T5: { quotes: ["V1-3", "V4-5", "V6-5"], participants: 3, label: "common" },
    T6: { quotes: ["V3-5", "V5-4"], participants: 2, label: "some" },
  };
  const LABEL_RANK = { single: 0, some: 1, common: 2 }, COLUMN = { common: "Must", some: "Should", single: "Could" };

  // Synthesis releases as behaviours. Custom starts from Synthesis v2.
  const VERSIONS = {
    "Synthesis v1": { speaker: "any", praise: "sentiment", merge: "words", count: "participants", common: "two" },
    "Synthesis v2": { speaker: "participant", praise: "workaround", merge: "meaning", count: "quotes", common: "half" },
  };
  const OPTIONS = {
    speaker: [["any", "quote any line in the transcript"], ["participant", "quote only the participant"]],
    praise: [["sentiment", "file praise as praise"], ["workaround", "read the workaround inside praise"]],
    merge: [["words", "group by shared keyword"], ["meaning", "group by meaning"]],
    count: [["quotes", "count quotes"], ["participants", "count distinct participants"]],
    common: [["two", "common from two"], ["half", "common from half of interviews"]],
  };
  const LABEL = { speaker: "Quotes", praise: "Praise", merge: "Theme grouping", count: "Theme strength", common: "Common means" };
  let custom = Object.assign({}, VERSIONS["Synthesis v2"]);

  // Extraction and clustering.
  function extract(cfg) {
    const out = [];
    for (const v of INTERVIEWS) v.lines.forEach((l, i) => {
      if (!l.tag) return;
      if (l.who === "I" && cfg.speaker === "participant") return;
      const base = { id: lineId(v, i), v: v.id, p: v.p, t: l.t, text: l.text, fromInterviewer: l.who === "I" };
      if (l.tag.hides && cfg.praise === "sentiment") out.push(Object.assign(base, { kind: "praise", theme: "praise:" + l.tag.praiseWord, word: l.tag.praiseWord, name: `Likes the ${l.tag.praiseWord}` }));
      else out.push(Object.assign(base, { kind: THEMES[l.tag.theme].kind, theme: l.tag.theme, word: l.tag.word, name: THEMES[l.tag.theme].name }));
    });
    return out;
  }
  function cluster(cfg) {
    const ins = extract(cfg), map = new Map();
    for (const x of ins) {
      const key = cfg.merge === "meaning" ? x.kind + "|" + x.theme : x.kind + "|" + x.word;
      if (!map.has(key)) map.set(key, { key, kind: x.kind, name: cfg.merge === "meaning" ? x.name : `Mentions of ‘${x.word}’`, items: [] });
      map.get(key).items.push(x);
    }
    const thr = cfg.common === "half" ? Math.ceil(ALL_P / 2) : 2;
    return [...map.values()].map((c) => {
      const people = [...new Set(c.items.map((x) => x.p))].sort(), n = cfg.count === "quotes" ? c.items.length : people.length;
      const label = n >= thr ? "common" : n >= 2 ? "some" : "single";
      return Object.assign(c, { ids: c.items.map((x) => x.id).sort(), people, quotes: c.items.length, label, segs: [...new Set(people.map((p) => PEOPLE[p].seg))].sort() });
    }).sort((a, b) => LABEL_RANK[b.label] - LABEL_RANK[a.label] || b.people.length - a.people.length || b.quotes - a.quotes || (a.name < b.name ? -1 : 1));
  }

  // Scoring against the hand mark.
  const goldOf = Object.fromEntries(Object.entries(GOLD).flatMap(([t, g]) => g.quotes.map((q) => [q, t])));
  function scoreAll(cfg) {
    const cl = cluster(cfg);
    cl.forEach((c) => {
      const counts = {};
      c.ids.forEach((id) => { const t = goldOf[id]; if (t && THEMES[t].kind === c.kind) counts[t] = (counts[t] || 0) + 1; });
      const best = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || null;
      c.match = best;
      c.unsupported = !best ? "no hand-marked theme of this kind behind it" : LABEL_RANK[c.label] > LABEL_RANK[GOLD[best].label] ? `called ${c.label}; the evidence says ${GOLD[best].label}` : "";
      c.merged = [...new Set(c.ids.map((id) => goldOf[id]).filter(Boolean))].length > 1;
      c.misattributed = c.items.filter((x) => x.fromInterviewer).length;
    });
    const themes = Object.keys(GOLD).map((t) => {
      const g = GOLD[t], holders = cl.filter((c) => c.ids.some((id) => g.quotes.includes(id)));
      const exact = cl.find((c) => c.kind === THEMES[t].kind && c.ids.join() === g.quotes.slice().sort().join() && c.label === g.label && c.people.length === g.participants);
      return { t, g, split: holders.length > 1, right: !!exact, holders };
    });
    const board = () => ({ Must: [], Should: [], Could: [] });
    const goldBoard = board(); Object.keys(GOLD).filter((t) => THEMES[t].kind !== "praise").forEach((t) => goldBoard[COLUMN[GOLD[t].label]].push(THEMES[t].name));
    const relBoard = board(); cl.filter((c) => c.kind !== "praise").forEach((c) => relBoard[COLUMN[c.label]].push(c.name));
    return { cl, themes, goldBoard, relBoard, right: themes.filter((x) => x.right).length, unsupported: cl.filter((c) => c.unsupported).length,
      mergeSplit: cl.filter((c) => c.merged).length + themes.filter((x) => x.split).length, misattributed: cl.reduce((t, c) => t + c.misattributed, 0) };
  }

  // Rendering.
  let ver = "Synthesis v1";
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const KCLASS = { pain: "bad", request: "info", praise: "good" }, LCLASS = { common: "warn", some: "info", single: "good" };
  const who = (x) => (x.fromInterviewer ? `Interviewer, credited to ${esc(PEOPLE[x.p].name)}` : esc(PEOPLE[x.p].name));
  function barsSvg(A) {
    const rows = A.themes, W = 520, L = 210, unit = (W - L - 40) / ALL_P, h = rows.length * 34 + 22;
    const body = rows.map((x, i) => { const y = 12 + i * 34, best = x.holders.slice().sort((a, b) => b.ids.filter((id) => x.g.quotes.includes(id)).length - a.ids.filter((id) => x.g.quotes.includes(id)).length)[0];
      const got = best ? best.people.length : 0;
      return `<text x="4" y="${y + 9}" font-size="10.5" fill="#5d6170">${x.t} ${esc(THEMES[x.t].name.length > 30 ? THEMES[x.t].name.slice(0, 29) + "." : THEMES[x.t].name)}</text>`
        + `<rect x="${L}" y="${y}" width="${unit * x.g.participants}" height="9" fill="#c9c6bb"/><rect x="${L}" y="${y + 12}" width="${unit * got}" height="9" fill="${x.right ? "var(--good)" : "var(--bad)"}"/>`
        + `<text x="${L + unit * Math.max(got, x.g.participants) + 6}" y="${y + 19}" font-size="10" fill="#17181c">${got} vs ${x.g.participants}</text>`; }).join("");
    const ticks = Array.from({ length: ALL_P + 1 }, (_, k) => `<text x="${L + unit * k}" y="${h - 2}" font-size="9" text-anchor="middle" fill="#5d6170">${k}</text>`).join("");
    return `<svg viewBox="0 0 ${W} ${h}" width="100%" style="max-width:${W}px" role="img" aria-label="Participants behind each theme">${body}${ticks}</svg><div class="note small">Grey: participants in the hand mark. Coloured: participants in the release theme holding most of its quotes (green when the theme is reproduced exactly).</div>`;
  }
  function render() {
    $("ivq-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("ivq-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), base = scoreAll(VERSIONS["Synthesis v1"]), isBase = ver === "Synthesis v1", N = Object.keys(GOLD).length;
    const stat = (v, l, bad) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("ivq-stats").innerHTML = `<div class="card"><div class="stat" style="color:var(--${A.right === N ? "good" : "warn"})">${A.right}<small> / ${N}</small></div><div class="small note">themes reproduced exactly</div></div>`
      + stat(A.unsupported, A.unsupported === 1 ? "unsupported theme" : "unsupported themes", A.unsupported) + stat(A.mergeSplit, "merged or split themes", A.mergeSplit)
      + stat(A.misattributed, A.misattributed === 1 ? "misattributed quote" : "misattributed quotes", A.misattributed);
    if (isBase) $("ivq-reg").textContent = `Synthesis v1 is the baseline. A theme is reproduced exactly when one release theme holds the same quotes, the same participant count and the same label as the hand mark.`;
    else {
      const fixed = A.themes.filter((x, i) => x.right && !base.themes[i].right).map((x) => x.t), broke = A.themes.filter((x, i) => !x.right && base.themes[i].right).map((x) => x.t);
      $("ivq-reg").innerHTML = `Against Synthesis v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("ivq-chart").innerHTML = `<div class="label">Participants behind each hand-marked theme</div>` + barsSvg(A);
    const col = (B, c) => `<div><div class="label">${c}</div>${B[c].length ? B[c].map((n) => `<div class="small" style="margin:3px 0">${esc(n)}</div>`).join("") : '<div class="small note">none</div>'}</div>`;
    $("ivq-board").innerHTML = `<div class="label">Roadmap columns from theme labels</div><div class="small note">Common goes to Must, some to Should, single to Could. Praise stays off the roadmap.</div>`
      + `<div class="small" style="margin-top:8px"><b>${esc(ver)}</b></div><div class="grid3">${["Must", "Should", "Could"].map((c) => col(A.relBoard, c)).join("")}</div>`
      + `<div class="small" style="margin-top:8px"><b>Hand mark</b></div><div class="grid3">${["Must", "Should", "Could"].map((c) => col(A.goldBoard, c)).join("")}</div>`;
    $("ivq-themes").innerHTML = A.cl.map((c) => {
      const pills = [`<span class="pill ${KCLASS[c.kind]}">${c.kind}</span>`, `<span class="pill ${LCLASS[c.label]}">${c.label}</span>`, c.unsupported ? `<span class="pill bad">unsupported: ${esc(c.unsupported)}</span>` : "",
        c.merged ? '<span class="pill bad">merges two hand-marked themes</span>' : "", c.misattributed ? `<span class="pill bad">${c.misattributed} interviewer line${c.misattributed > 1 ? "s" : ""}</span>` : "",
        c.match && GOLD[c.match].quotes.length !== c.ids.filter((id) => GOLD[c.match].quotes.includes(id)).length ? `<span class="pill warn">holds ${c.ids.filter((id) => GOLD[c.match].quotes.includes(id)).length} of ${GOLD[c.match].quotes.length} quotes of ${c.match}</span>` : ""].join(" ");
      const ok = !c.unsupported && !c.merged && !c.misattributed && c.match && A.themes.find((x) => x.t === c.match).right;
      return `<div class="case ${ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${esc(c.name)}</b><span>${pills}</span></div>
        <div class="small note">${c.quotes} quote${c.quotes > 1 ? "s" : ""} from ${c.people.length} of ${ALL_P} participants (${c.people.join(", ")}) · segments: ${c.segs.join(", ")}${c.match ? ` · closest hand-marked theme ${c.match}: ${GOLD[c.match].quotes.length} quotes, ${GOLD[c.match].participants} participants, ${GOLD[c.match].label}` : ""}</div>
        <ul class="small" style="margin:6px 0 0;padding-left:18px">${c.items.map((x) => `<li><span class="mono">${x.id} · ${x.t}</span> ${who(x)}: ‘${esc(x.text)}’</li>`).join("")}</ul></div>`;
    }).join("");
  }
  function renderStatic() {
    $("ivq-custom").innerHTML = `<div class="label">Build your own synthesis release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="ivq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("ivq-library").innerHTML = INTERVIEWS.map((v) => { const P = PEOPLE[v.p];
      return `<div style="margin-top:10px"><div class="label">${v.id} · ${esc(P.name)}, ${esc(P.role)}, ${esc(P.org)} (${P.seg}, ${P.seats} seats) · <span class="mono">${v.date}</span></div><div class="tablewrap"><table><tbody>${v.lines.map((l, i) =>
        `<tr><td class="small mono">${lineId(v, i)}</td><td class="small mono">${l.t}</td><td class="small">${l.who === "I" ? "Interviewer" : esc(P.name)}</td><td class="small">${esc(l.text)}</td><td class="small">${l.tag ? (l.who === "I" ? '<span class="pill warn">interviewer, not a quote</span>' : `<span class="pill info">${l.tag.theme}</span>${l.tag.hides ? ' <span class="pill warn">praise hiding a workaround</span>' : ""}`) : ""}</td></tr>`).join("")}</tbody></table></div></div>`; }).join("");
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("ivq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("ivq-c-" + k).onchange = () => { custom[k] = $("ivq-c-" + k).value; render(); }));
    render();
  });
})();
