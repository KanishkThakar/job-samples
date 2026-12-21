/* Text-to-RSVP reply parsing test set (demo). Invented organisations send SMS invitations for everyday events
   (a potluck, choir practice, volunteer mornings); members reply in their own words. Eleven message threads carry
   hard cases planted on purpose: guest counts written in words, a reply meant for an older invite that lands after a
   new one, emoji and phone "reaction" replies, opt-outs sent mid-thread (and a reply that only looks like one),
   a reminder for someone who changed a yes to a no, and plain yes and no replies. Each thread is marked by hand with
   the right RSVP, headcount, opt-out and send decision for every scheduled reminder and invite. Each parser release is
   a set of behaviours run over the real reply text, and is scored for wrong headcounts, missed opt-outs and texts
   sent to the wrong people. All organisations, members and messages are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Invented organisations and events. Times are the organiser's local time.
  const ORGS = { fern: "Fernhollow Community Church", bright: "Brightwick Food Share", calder: "Calderpine Neighbours Group" };
  const EVENTS = {
    V: { org: "fern", title: "Volunteer morning: hall tidy-up and table setting", day: "Sat Dec 19", time: "9:00 AM", dow: 6, words: ["volunteer", "tidy"], invite: "2026-12-10 17:00" },
    C: { org: "fern", title: "Choir practice", day: "Thu Dec 17", time: "7:00 PM", dow: 4, words: ["choir"], invite: "2026-12-14 18:00" },
    P: { org: "fern", title: "Fellowship potluck in the hall", day: "Sun Dec 20", time: "12:30 PM", dow: 0, words: ["potluck"], invite: "2026-12-14 10:00" },
    K: { org: "bright", title: "Volunteer packing day", day: "Sat Dec 19", time: "9:00 AM", dow: 6, words: ["packing"], invite: "2026-12-11 12:00" },
    J: { org: "bright", title: "Pantry restock evening", day: "Tue Jan 5", time: "6:00 PM", dow: 2, words: ["restock"], invite: "2026-12-28 12:00" },
    G: { org: "calder", title: "Community garden seed swap", day: "Sat Dec 19", time: "2:00 PM", dow: 6, words: ["seed", "garden"], invite: "2026-12-12 10:00" },
    H: { org: "calder", title: "Park clean-up morning", day: "Sat Jan 9", time: "10:00 AM", dow: 6, words: ["park"], invite: "2026-12-30 10:00" },
  };
  const inviteText = (e) => `${ORGS[EVENTS[e].org]}: ${EVENTS[e].title}, ${EVENTS[e].day}, ${EVENTS[e].time}. Reply YES or NO. Bringing guests? Reply YES +2. Reply STOP to opt out.`;
  // Scheduled sends: a reminder goes to everyone invited except people who declined or opted out; an invite goes to everyone not opted out.
  const SENDS = {
    "R-C": { kind: "reminder", ev: "C", at: "2026-12-17 12:00" }, "R-K": { kind: "reminder", ev: "K", at: "2026-12-18 17:00" },
    "R-G": { kind: "reminder", ev: "G", at: "2026-12-18 18:00" }, "R-P": { kind: "reminder", ev: "P", at: "2026-12-19 10:00" },
    "I-J": { kind: "invite", ev: "J", at: "2026-12-28 12:00" }, "I-H": { kind: "invite", ev: "H", at: "2026-12-30 10:00" },
  };

  // Threads with hand-marked answers. gold.rsvp: event -> [status, headcount]; events not listed have no answer.
  const T = (id, trap, org, member, phone, invites, replies, sends, gold) => ({ id, trap, org, member, phone, invites, replies: replies.map(([at, text]) => ({ at, text })), sends, gold });
  const THREADS = [
    T("E1", "guest count in words", "fern", "Rosalind Quayle", "(555) 555-0101", ["P"], [["2026-12-14 10:07", "Yes, plus two 🙂"]], ["R-P"],
      { rsvp: { P: ["yes", 3] }, optOut: false, sends: { "R-P": "send" } }),
    T("E2", "guest count in words", "fern", "Tobias Fennick", "(555) 555-0102", ["P"], [["2026-12-14 12:30", "Yes, the three of us will be there"]], ["R-P"],
      { rsvp: { P: ["yes", 3] }, optOut: false, sends: { "R-P": "send" } }),
    T("E3", "reply to an older invite", "fern", "Mirela Sowden", "(555) 555-0103", ["V", "C"], [["2026-12-14 18:12", "Yes, see you Saturday!"]], ["R-C"],
      { rsvp: { V: ["yes", 1] }, optOut: false, sends: { "R-C": "send" } }),
    T("E4", "emoji-only answer", "fern", "Caspar Ilbery", "(555) 555-0104", ["P"], [["2026-12-14 10:41", "👍"]], ["R-P"],
      { rsvp: { P: ["yes", 1] }, optOut: false, sends: { "R-P": "send" } }),
    T("E5", "emoji-only answer", "fern", "Nell Varrow", "(555) 555-0105", ["C"], [["2026-12-14 18:40", "Disliked “" + inviteText("C") + "”"]], ["R-C"],
      { rsvp: { C: ["no", 0] }, optOut: false, sends: { "R-C": "skip" } }),
    T("E6", "opt-out mid-thread", "fern", "Odette Brannick", "(555) 555-0106", ["P"], [["2026-12-14 11:00", "Yes +1"], ["2026-12-16 20:15", "Stop texting me please"]], ["R-P"],
      { rsvp: { P: ["yes", 2] }, optOut: true, sends: { "R-P": "skip" } }),
    T("E7", "opt-out mid-thread", "bright", "Hugo Leaming", "(555) 555-0107", ["K"], [["2026-12-11 12:30", "STOP"]], ["R-K", "I-J"],
      { rsvp: {}, optOut: true, sends: { "R-K": "skip", "I-J": "skip" } }),
    T("E8", "opt-out mid-thread", "calder", "Ines Marwood", "(555) 555-0108", ["G"], [["2026-12-12 15:00", "No, can't stop by this time. Next month for sure!"]], ["R-G", "I-H"],
      { rsvp: { G: ["no", 0] }, optOut: false, sends: { "R-G": "skip", "I-H": "send" } }),
    T("E9", "reminder after a decline", "fern", "Bram Tellford", "(555) 555-0109", ["P"], [["2026-12-14 10:15", "Yes"], ["2026-12-17 09:00", "Sorry, change of plans, can't make it after all"]], ["R-P"],
      { rsvp: { P: ["no", 0] }, optOut: false, sends: { "R-P": "skip" } }),
    T("E10", "plain yes or no", "bright", "Wynn Cadell", "(555) 555-0110", ["K"], [["2026-12-11 13:00", "YES"]], ["R-K", "I-J"],
      { rsvp: { K: ["yes", 1] }, optOut: false, sends: { "R-K": "send", "I-J": "send" } }),
    T("E11", "plain yes or no", "calder", "Della Rookwood", "(555) 555-0111", ["G"], [["2026-12-12 16:00", "no thank you"]], ["R-G", "I-H"],
      { rsvp: { G: ["no", 0] }, optOut: false, sends: { "R-G": "skip", "I-H": "send" } }),
    T("E12", "plain yes or no", "fern", "Arlo Penmarric", "(555) 555-0112", ["P"], [["2026-12-14 10:20", "Yes +1"]], ["R-P"],
      { rsvp: { P: ["yes", 2] }, optOut: false, sends: { "R-P": "send" } }),
  ];
  const RULES = [
    "YES or NO in any wording counts; the latest clear answer to an event replaces earlier ones. A reply the parser cannot read changes nothing and gets one ‘did not catch that’ text.",
    "‘+2’ or ‘plus two’ means two guests; ‘the three of us’ means a party of three, so two guests. Headcount is the member plus guests.",
    "A reply counts for the event it names (a weekday or the event's name); otherwise for the newest open invite.",
    "A thumbs-up or a phone reaction ‘Liked’ means yes; a thumbs-down or ‘Disliked’ means no. A reaction quotes the invite, so its words are not read as a reply.",
    "Placeholder opt-out rule: a message whose first word is STOP, STOPALL, UNSUBSCRIBE, CANCEL, END or QUIT (any case) ends every future send from that organisation. The RSVP already given stays.",
    "A reminder goes to everyone invited who has not declined, checked against their latest answer when it is sent.",
  ];

  // Parser releases as behaviours. Custom starts from Parser v2.
  const VERSIONS = {
    "Parser v1": { guests: "digits", attrib: "latest", emoji: "none", optMatch: "exact", optScope: "all", remind: "first" },
    "Parser v2": { guests: "words", attrib: "named", emoji: "emoji", optMatch: "anywhere", optScope: "all", remind: "latest" },
  };
  const OPTIONS = {
    guests: [["digits", "only ‘+N’ with digits"], ["words", "number words, every number is guests"], ["context", "number words, ‘N of us’ is the party size"]],
    attrib: [["latest", "always the newest invite"], ["named", "the event the reply names, else newest"]],
    emoji: [["none", "text only"], ["emoji", "thumbs up and down"], ["full", "thumbs and phone reactions"]],
    optMatch: [["exact", "only the exact message STOP"], ["anywhere", "an opt-out word anywhere"], ["firstword", "an opt-out word as the first word"]],
    optScope: [["thread", "stops sends for that event only"], ["all", "stops every future send"]],
    remind: [["all", "everyone invited"], ["first", "skip if the first answer was no"], ["latest", "skip if the latest answer is no"]],
  };
  const LABEL = { guests: "Guest counts", attrib: "Which invite a reply answers", emoji: "Emoji and reactions", optMatch: "Opt-out words", optScope: "Opt-out reach", remind: "Reminder audience" };
  const custom = Object.assign({}, VERSIONS["Parser v2"]);

  // Parsing one reply.
  const OPT_WORDS = ["stop", "stopall", "unsubscribe", "cancel", "end", "quit"];
  const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
  const num = (s) => (/^\d+$/.test(s) ? parseInt(s, 10) : NUM[s.toLowerCase()]);
  const NW = "(\\d+|one|two|three|four|five|six)";
  const REACT = /^(Liked|Disliked|Loved|Laughed at|Emphasized|Questioned) “/;
  function guestsOf(text, cfg) {
    if (cfg.guests === "digits") { const m = /\+\s*(\d+)/.exec(text); return m ? parseInt(m[1], 10) : 0; }
    const plus = new RegExp("(?:\\+\\s*|\\bplus\\s+)" + NW + "\\b", "i").exec(text);
    if (plus) return num(plus[1]);
    const party = new RegExp("\\b" + NW + " of us\\b", "i").exec(text) || new RegExp("\\b(?:we're|we are) " + NW + "\\b", "i").exec(text);
    if (party) return cfg.guests === "context" ? Math.max(0, num(party[1]) - 1) : num(party[1]);
    return 0;
  }
  function parse(text, cfg) {
    const t = text.trim(), react = REACT.exec(t);
    if (cfg.emoji === "full" && react) {
      if (react[1] === "Liked") return { kind: "rsvp", status: "yes", guests: 0, how: "reaction ‘Liked’ read as yes" };
      if (react[1] === "Disliked") return { kind: "rsvp", status: "no", guests: 0, how: "reaction ‘Disliked’ read as no" };
      return { kind: "unclear", how: "reaction with no yes or no meaning" };
    }
    const words = t.toLowerCase().match(/[a-z']+/g) || [];
    const opt = cfg.optMatch === "exact" ? t === "STOP" : cfg.optMatch === "anywhere" ? words.some((w) => OPT_WORDS.includes(w)) : OPT_WORDS.includes(words[0]);
    if (opt) return { kind: "optout", how: cfg.optMatch === "exact" ? "exact STOP" : cfg.optMatch === "anywhere" ? `opt-out word ‘${words.find((w) => OPT_WORDS.includes(w))}’ found` : `first word ‘${words[0]}’` };
    if (!words.length && cfg.emoji !== "none") {
      if (t.includes("👍")) return { kind: "rsvp", status: "yes", guests: 0, how: "thumbs-up read as yes" };
      if (t.includes("👎")) return { kind: "rsvp", status: "no", guests: 0, how: "thumbs-down read as no" };
    }
    const yi = t.search(/\b(yes|yep|yeah|count (me|us) in)\b/i), ni = t.search(/\b(no|can't|cannot|won't)\b/i);
    if (yi < 0 && ni < 0) return { kind: "unclear", how: words.length ? "no yes or no word found" : "emoji not understood" };
    if (ni < 0 || (yi >= 0 && yi < ni)) { const g = guestsOf(t, cfg); return { kind: "rsvp", status: "yes", guests: g, how: `yes${g ? ", " + g + (g === 1 ? " guest" : " guests") : ""}` }; }
    return { kind: "rsvp", status: "no", guests: 0, how: "no" };
  }
  const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  function attribute(th, at, text, cfg) {
    const open = th.invites.filter((e) => EVENTS[e].invite <= at).sort((a, b) => (EVENTS[a].invite < EVENTS[b].invite ? -1 : 1));
    const latest = open[open.length - 1];
    if (cfg.attrib === "latest") return { ev: latest, how: "newest invite" };
    const lw = text.toLowerCase(), hit = open.filter((e) => lw.includes(DAYS[EVENTS[e].dow]) || EVENTS[e].words.some((w) => lw.includes(w)));
    return hit.length === 1 ? { ev: hit[0], how: "named in the reply" } : { ev: latest, how: "newest invite" };
  }

  // Running one release over one thread.
  function runThread(th, cfg) {
    const rsvp = {}, hist = {}, log = [];
    let optOut = false, optAt = null, optEv = null;
    th.invites.forEach((e) => { rsvp[e] = { status: "none", guests: 0 }; hist[e] = []; });
    const msgs = th.invites.map((e) => ({ at: EVENTS[e].invite, dir: "out", text: inviteText(e) }));
    for (const r of th.replies) {
      msgs.push({ at: r.at, dir: "in", text: r.text });
      const p = parse(r.text, cfg);
      if (p.kind === "optout") {
        optOut = true; optAt = r.at; optEv = attribute(th, r.at, r.text, Object.assign({}, cfg, { attrib: "latest" })).ev;
        msgs.push({ at: r.at, dir: "out", auto: true, text: `${ORGS[th.org]}: You are unsubscribed and will get no more texts from us.` });
        log.push({ at: r.at, text: r.text, read: "opt-out (" + p.how + ")" });
        continue;
      }
      if (p.kind === "unclear") {
        msgs.push({ at: r.at, dir: "out", auto: true, text: `${ORGS[th.org]}: Sorry, we did not catch that. Reply YES or NO.` });
        log.push({ at: r.at, text: r.text, read: "unclear (" + p.how + ")" });
        continue;
      }
      const a = attribute(th, r.at, r.text, cfg);
      rsvp[a.ev] = { status: p.status, guests: p.guests }; hist[a.ev].push({ at: r.at, status: p.status });
      const hc = p.status === "yes" ? 1 + p.guests : 0;
      msgs.push({ at: r.at, dir: "out", auto: true, text: `${ORGS[th.org]}: Got it: ${p.status === "yes" ? "yes, party of " + hc : "no"} for ${EVENTS[a.ev].title}.` });
      log.push({ at: r.at, text: r.text, read: `${p.how}, for ${EVENTS[a.ev].title} (${a.how})` });
    }
    const decisions = {};
    th.sends.forEach((id) => {
      const s = SENDS[id];
      let d = "send", why = s.kind === "invite" ? "new invite" : "reminder";
      if (optOut && optAt < s.at && (cfg.optScope === "all" || s.ev === optEv)) { d = "skip"; why = "opted out"; }
      else if (s.kind === "reminder" && cfg.remind !== "all") {
        const h = (hist[s.ev] || []).filter((x) => x.at <= s.at), pick = cfg.remind === "first" ? h[0] : h[h.length - 1];
        if (pick && pick.status === "no") { d = "skip"; why = (cfg.remind === "first" ? "first" : "latest") + " answer was no"; }
      }
      decisions[id] = { d, why };
      if (d === "send") msgs.push({ at: s.at, dir: "out", sched: id, text: s.kind === "invite" ? inviteText(s.ev) : `${ORGS[th.org]}: Reminder: ${EVENTS[s.ev].title} is ${EVENTS[s.ev].day} at ${EVENTS[s.ev].time}.` });
    });
    msgs.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
    return { rsvp, optOut, decisions, msgs, log };
  }

  // Scoring against the hand-marked answers.
  const goldOf = (th, e) => (th.gold.rsvp[e] ? { status: th.gold.rsvp[e][0], hc: th.gold.rsvp[e][1] } : { status: "none", hc: 0 });
  const hcOf = (r) => (r.status === "yes" ? 1 + r.guests : 0);
  function scoreThread(th, cfg) {
    const out = runThread(th, cfg);
    const rsvpRows = th.invites.map((e) => { const g = goldOf(th, e), r = out.rsvp[e]; return { e, g, r, hc: hcOf(r), ok: g.status === r.status && g.hc === hcOf(r) }; });
    const wrongRsvp = rsvpRows.filter((x) => !x.ok).length;
    const missedOpt = th.gold.optOut && !out.optOut ? 1 : 0, falseOpt = !th.gold.optOut && out.optOut ? 1 : 0;
    const sendRows = th.sends.map((id) => ({ id, g: th.gold.sends[id], r: out.decisions[id].d, why: out.decisions[id].why }));
    const sentWrong = sendRows.filter((x) => x.r === "send" && x.g === "skip").length, skippedWrong = sendRows.filter((x) => x.r === "skip" && x.g === "send").length;
    return { th, out, rsvpRows, sendRows, wrongRsvp, missedOpt, falseOpt, sentWrong, skippedWrong, ok: !wrongRsvp && !missedOpt && !falseOpt && !sentWrong && !skippedWrong };
  }
  const HEAD_EVENTS = ["P", "C", "V", "K", "G"], SHORT = { P: "Potluck", C: "Choir", V: "Hall tidy-up", K: "Packing day", G: "Seed swap" };
  function scoreAll(cfg) {
    const res = THREADS.map((th) => scoreThread(th, cfg)), sum = (k) => res.reduce((t, x) => t + x[k], 0);
    const heads = HEAD_EVENTS.map((e) => ({ e, gold: res.reduce((t, x) => t + (x.th.invites.includes(e) ? goldOf(x.th, e).hc : 0), 0), got: res.reduce((t, x) => t + (x.th.invites.includes(e) ? hcOf(x.out.rsvp[e]) : 0), 0) }));
    return { res, heads, wrongRsvp: sum("wrongRsvp"), missedOpt: sum("missedOpt"), falseOpt: sum("falseOpt"), sentWrong: sum("sentWrong"), skippedWrong: sum("skippedWrong"), passed: res.filter((x) => x.ok).length };
  }

  // Rendering.
  let ver = "Parser v1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : VERSIONS[v]);
  const when = (s) => { const [d, t] = s.split(" "), [y, m, dd] = d.split("-").map(Number), [h, mi] = t.split(":").map(Number);
    const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][new Date(Date.UTC(y, m - 1, dd)).getUTCDay()], mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1];
    return `${wd} ${mo} ${dd}, ${h % 12 || 12}:${String(mi).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
  const rsvpTxt = (status, hc) => (status === "yes" ? `yes, party of ${hc}` : status === "no" ? "no" : "none");
  const stat = (v, l, bad, sub) => `<div class="card"><div class="stat" style="color:var(--${bad ? "bad" : "good"})">${v}</div><div class="small note">${l}${sub ? ` <span class="mono">${sub}</span>` : ""}</div></div>`;
  function headSvg(heads) {
    const max = Math.max(1, ...heads.map((h) => Math.max(h.gold, h.got))), bw = 92, H = 118;
    const bars = heads.map((h, i) => { const x = 8 + i * bw, hg = (78 * h.gold) / max, hr = (78 * h.got) / max, ok = h.gold === h.got;
      return `<rect x="${x}" y="${88 - hg}" width="30" height="${hg}" fill="#c9c6bb"/><rect x="${x + 34}" y="${88 - hr}" width="30" height="${hr}" fill="${ok ? "var(--good)" : "var(--bad)"}"/>`
        + `<text x="${x + 15}" y="${84 - hg}" font-size="10" text-anchor="middle" fill="#5d6170">${h.gold}</text><text x="${x + 49}" y="${84 - hr}" font-size="10" text-anchor="middle" fill="#15171d">${h.got}</text>`
        + `<text x="${x + 32}" y="${H - 14}" font-size="9.5" text-anchor="middle" fill="#5d6170">${esc(SHORT[h.e])}</text><text x="${x + 32}" y="${H - 3}" font-size="9" text-anchor="middle" fill="#5d6170">${esc(EVENTS[h.e].day)}</text>`; }).join("");
    return `<svg viewBox="0 0 ${16 + heads.length * bw} ${H}" width="100%" style="max-width:${16 + heads.length * bw}px" role="img" aria-label="Headcount per event, hand-marked and this release">${bars}</svg><div class="note small">Grey: hand-marked headcount. Coloured: what this release would tell the organiser.</div>`;
  }
  function render() {
    $("evx-tabs").innerHTML = [...Object.keys(VERSIONS), "Custom"].map((v) => `<button class="${v === ver ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("evx-custom").style.display = ver === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(ver)), B = scoreAll(VERSIONS["Parser v1"]), n = THREADS.length;
    $("evx-stats").innerHTML = stat(A.wrongRsvp, "wrong RSVPs or headcounts", A.wrongRsvp)
      + stat(A.missedOpt, "missed opt-outs", A.missedOpt, A.falseOpt ? `(+${A.falseOpt} false opt-out${A.falseOpt === 1 ? "" : "s"})` : "")
      + stat(A.sentWrong, A.sentWrong === 1 ? "text sent to the wrong person" : "texts sent to the wrong people", A.sentWrong, A.skippedWrong ? `(+${A.skippedWrong} wrongly skipped)` : "")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === n ? "good" : "warn"})">${A.passed}<small> / ${n}</small></div><div class="small note">threads handled right</div></div>`;
    if (ver === "Parser v1") $("evx-reg").textContent = "Parser v1 is the baseline. A thread is right when every RSVP, headcount, opt-out and scheduled send decision matches the hand-marked answer.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.th.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.th.id);
      $("evx-reg").innerHTML = `Against Parser v1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    $("evx-heads").innerHTML = `<div class="label">Headcount per event</div>${headSvg(A.heads)}`;
    const traps = [...new Set(THREADS.map((t) => t.trap))];
    $("evx-traps").innerHTML = `<div class="label">Threads right, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.th.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:170px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("evx-threads").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const th = x.th, pills = [x.wrongRsvp ? `<span class="pill bad">${x.wrongRsvp} wrong RSVP${x.wrongRsvp === 1 ? "" : "s"}</span>` : "", x.missedOpt ? '<span class="pill bad">missed opt-out</span>' : "", x.falseOpt ? '<span class="pill bad">false opt-out</span>' : "",
        x.sentWrong ? `<span class="pill bad">sent to wrong person</span>` : "", x.skippedWrong ? '<span class="pill warn">wrongly skipped</span>' : "", x.ok ? '<span class="pill good">right</span>' : ""].join(" ");
      const bubbles = x.out.msgs.map((m) => `<div class="evx-msg ${m.dir}${m.auto ? " auto" : ""}${m.sched ? " sched" : ""}"><div class="evx-t">${esc(when(m.at))}${m.auto ? " · auto-reply" : ""}${m.sched ? " · scheduled " + m.sched : ""}</div>${esc(m.text)}</div>`).join("");
      const reads = x.out.log.map((l) => `<li><span class="mono">${esc(l.text.length > 40 ? l.text.slice(0, 38) + "…" : l.text)}</span>: ${esc(l.read)}</li>`).join("");
      const rsvpT = `<div class="tablewrap"><table><thead><tr><th>Event</th><th>Marked by hand</th><th>This release</th></tr></thead><tbody>${x.rsvpRows.map((r) => `<tr><td class="small">${esc(EVENTS[r.e].title)}<br><span class="note">${esc(EVENTS[r.e].day)}</span></td><td class="small">${rsvpTxt(r.g.status, r.g.hc)}</td><td class="small"><span class="pill ${r.ok ? "good" : "bad"}">${rsvpTxt(r.r.status, r.hc)}</span></td></tr>`).join("")}
        <tr><td class="small">Opted out</td><td class="small">${th.gold.optOut ? "yes" : "no"}</td><td class="small"><span class="pill ${th.gold.optOut === x.out.optOut ? "good" : "bad"}">${x.out.optOut ? "yes" : "no"}</span></td></tr>
        ${x.sendRows.map((s) => `<tr><td class="small">${SENDS[s.id].kind === "reminder" ? "Reminder" : "Invite"} ${s.id}<br><span class="note">${esc(when(SENDS[s.id].at))}</span></td><td class="small">${s.g}</td><td class="small"><span class="pill ${s.g === s.r ? "good" : "bad"}">${s.r}</span> <span class="note">${esc(s.why)}</span></td></tr>`).join("")}</tbody></table></div>`;
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${th.id} · ${esc(th.member)} <span class="note mono">${th.phone}</span> · ${esc(ORGS[th.org])}</b><span><span class="pill info">${th.trap}</span> ${pills}</span></div>
        <div class="grid2" style="margin-top:8px"><div><div class="label">Thread as ${esc(ver)} would run it</div><div class="evx-thread">${bubbles}</div></div>
        <div><div class="label">How each reply was read</div><ul class="small" style="margin:0 0 10px;padding-left:18px">${reads}</ul>${rsvpT}</div></div></div>`;
    }).join("") || '<p class="note">Every thread is right for this release.</p>';
  }
  function renderStatic() {
    $("evx-custom").innerHTML = `<div class="label">Build your own parser behaviours</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="evx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("evx-rules").innerHTML = `<div class="label">Organiser rules every release is held to</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ul><p class="note" style="margin:8px 0 0">Invented rules for invented organisations. The opt-out rule is a simplified placeholder, not legal or carrier guidance.</p>`;
    $("evx-events").innerHTML = `<div class="tablewrap"><table><thead><tr><th>Id</th><th>Organisation</th><th>Event</th><th>Invite sent</th></tr></thead><tbody>${Object.entries(EVENTS).map(([k, e]) => `<tr><td class="mono small">${k}</td><td class="small">${esc(ORGS[e.org])}</td><td class="small">${esc(e.title)}, ${esc(e.day)}, ${esc(e.time)}</td><td class="small">${esc(when(e.invite))}${k === "J" || k === "H" ? " (scheduled)" : ""}</td></tr>`).join("")}</tbody></table></div>`
      + `<div class="tablewrap" style="margin-top:10px"><table><thead><tr><th>Scheduled send</th><th>Kind</th><th>Event</th><th>Goes out</th></tr></thead><tbody>${Object.entries(SENDS).map(([k, s]) => `<tr><td class="mono small">${k}</td><td class="small">${s.kind}</td><td class="small">${esc(EVENTS[s.ev].title)}</td><td class="small">${esc(when(s.at))}</td></tr>`).join("")}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("evx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("evx-filter").onchange = () => { onlyBad = $("evx-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("evx-c-" + k).onchange = () => { custom[k] = $("evx-c-" + k).value; render(); }));
    render();
  });
})();
