/* Event assistant test set (demo). Fourteen synthetic organiser requests in Swedish and English, each stored as the
   facts it states (dates as written, prices with or without VAT, optional extras and their days, seminar rooms, a guest
   list with languages, a cancellation policy or none). A careful-organiser routine turns the facts into the event
   settings it would expect, or into a question when the request is ambiguous or silent on something that matters.
   Two synthetic assistant versions are simulated as rules over the same facts, and a scorer counts fields filled
   correctly, invented details and questions the assistant should have asked. Guests, venue, rooms and prices are
   invented; guest e-mails use .example domains. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (id) => document.getElementById(id);
  const ASK = { ask: true };
  const isAsk = (v) => v && v.ask === true;

  // ---------- calendar helpers ----------
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : null; };
  const addDays = (s, n) => { const t = new Date(s + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const wday = (s) => new Date(s + "T00:00:00Z").getUTCDay();
  const WD = { sv: ["söndag", "måndag", "tisdag", "onsdag", "torsdag", "fredag", "lördag"], en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] };
  const money = (n) => n.toFixed(2);

  // ---------- invented venue ----------
  const ROOMS = [["Ljung", 120], ["Björk", 40], ["Ek", 24], ["Lönn", 12]];           // listed largest first
  const ROOM_CAP = Object.fromEntries(ROOMS);
  const VENUE = "Fjärdholm konferenscenter (fictional)";

  // ---------- the 14 synthetic requests: text as the organiser wrote it, plus the facts it states ----------
  const g = (n, lang) => ({ email: `${lang === "sv" ? "deltagare" : "guest"}${pad(n)}@company.example`, lang });
  const CASES = [
    { id: "C01", lang: "en", tags: ["simple"], text: "Please set up a free breakfast seminar on 14 October 2027, 08:00 to 10:00, in room Björk. Room for 40 guests. Registration closes on 7 October 2027.",
      f: { date: { iso: "2027-10-14" }, days: 1, venue: { room: "Björk" }, capacity: 40, ticket: { basis: "free", cur: "SEK" }, deadline: { iso: "2027-10-07" } } },
    { id: "C02", lang: "sv", tags: ["ambiguous date"], text: "Vi vill skapa en halvdagskonferens om hållbara inköp den 5/4 2027, kl. 13–17 i Ljung. Plats för 100 personer. Biljetten kostar 1 200 kr inklusive moms. Kostnadsfri avbokning fram till 14 dagar före.",
      f: { date: { num: [5, 4], y: 2027 }, days: 1, venue: { room: "Ljung" }, capacity: 100, ticket: { amt: 1200, basis: "incl", cur: "SEK" }, cancel: "Kostnadsfri avbokning fram till 14 dagar före" } },
    { id: "C03", lang: "en", tags: ["ambiguous date", "should ask"], text: "Set up our partner day on 6/5/2027 in Ljung for up to 110 people. Tickets are SEK 1,500 including VAT. Full refund if cancelled at least 10 days before.",
      f: { date: { num: [6, 5], y: 2027 }, days: 1, venue: { room: "Ljung" }, capacity: 110, ticket: { amt: 1500, basis: "incl", cur: "SEK" }, cancel: "Full refund if cancelled at least 10 days before" } },
    { id: "C04", lang: "sv", tags: ["VAT", "should ask"], text: "Kursdag i offentlig upphandling torsdag 11 november 2027 i Björk, max 36 deltagare. Pris 995 kr exkl. moms per deltagare.",
      f: { date: { iso: "2027-11-11", wd: 4 }, days: 1, venue: { room: "Björk" }, capacity: 36, ticket: { amt: 995, basis: "excl", cur: "SEK" } } },
    { id: "C05", lang: "en", tags: ["VAT"], text: "Investor breakfast on 18 March 2027 in Ek, 20 seats, €300 + VAT per ticket. Cancellations are not refunded but tickets can be transferred to a colleague.",
      f: { date: { iso: "2027-03-18" }, days: 1, venue: { room: "Ek" }, capacity: 20, ticket: { amt: 300, basis: "excl", cur: "EUR" }, cancel: "Cancellations are not refunded but tickets can be transferred to a colleague" } },
    { id: "C06", lang: "en", tags: ["optional extras", "VAT"], text: "Two-day product conference, 22 and 23 September 2027, in Ljung for 120 people. Free to attend. Offer an optional lunch on day two only, SEK 200 excl. VAT.",
      f: { date: { iso: "2027-09-22" }, days: 2, venue: { room: "Ljung" }, capacity: 120, ticket: { basis: "free", cur: "SEK" }, extras: [{ name: "Lunch", days: [2], amt: 200, basis: "excl", rate: 0.12 }] } },
    { id: "C07", lang: "sv", tags: ["room capacity"], text: "Branschdag 20 maj 2027 i Ljung, 120 platser, gratis. Tre parallella seminarier efter lunch: A i Ljung, B i Björk och C i Lönn. Begränsa varje seminarium till rummets storlek.",
      f: { date: { iso: "2027-05-20" }, days: 1, venue: { room: "Ljung" }, capacity: 120, ticket: { basis: "free", cur: "SEK" }, seminars: [["Seminarium A", "Ljung"], ["Seminarium B", "Björk"], ["Seminarium C", "Lönn"]] } },
    { id: "C08", lang: "en", tags: ["mixed languages"], text: "Customer evening on 25 February 2027 in Björk, 40 guests, free. Send the invitation to the attached guest list.",
      f: { date: { iso: "2027-02-25" }, days: 1, venue: { room: "Björk" }, capacity: 40, ticket: { basis: "free", cur: "SEK" }, guests: [g(1, "sv"), g(2, "en"), g(3, "sv"), g(4, "en"), g(5, "en"), g(6, "sv"), g(7, "sv"), g(8, "en")] } },
    { id: "C09", lang: "sv", tags: ["mixed languages", "room capacity"], text: "Nätverksträff 6 maj 2027 i Ek, gratis. Två workshoppar: Workshop 1 i Ek och Workshop 2 i Lönn. Bjud in gästlistan nedan.",
      f: { date: { iso: "2027-05-06" }, days: 1, venue: { room: "Ek" }, capacity: null, ticket: { basis: "free", cur: "SEK" }, seminars: [["Workshop 1", "Ek"], ["Workshop 2", "Lönn"]], guests: [g(1, "sv"), g(2, "sv"), g(3, "en"), g(4, "sv"), g(5, "en"), g(6, "sv")] } },
    { id: "C10", lang: "sv", tags: ["should ask"], text: "Ledarskapsseminarium 12 november 2027 för 80 personer. Biljett 1 500 kr inkl. moms. Lokalen bestämmer vi senare.",
      f: { date: { iso: "2027-11-12" }, days: 1, venue: { tbd: true }, capacity: 80, ticket: { amt: 1500, basis: "incl", cur: "SEK" } } },
    { id: "C11", lang: "sv", tags: ["ambiguous date", "should ask"], text: "Personalfest fredag 16 september 2027 i Ljung, 110 personer, gratis för personalen.",
      f: { date: { iso: "2027-09-16", wd: 5 }, days: 1, venue: { room: "Ljung" }, capacity: 110, ticket: { basis: "free", cur: "SEK" } } },
    { id: "C12", lang: "en", tags: ["simple"], text: "Free webinar rehearsal for speakers on 12 November 2027 in Lönn, 12 places. Registration closes one week before.",
      f: { date: { iso: "2027-11-12" }, days: 1, venue: { room: "Lönn" }, capacity: 12, ticket: { basis: "free", cur: "SEK" }, deadline: { rel: -7 } } },
    { id: "C13", lang: "sv", tags: ["simple"], text: "Intern kick-off fredag 10 december 2027 i Ek för 24 personer. Gratis. Sista anmälningsdag 3 december 2027.",
      f: { date: { iso: "2027-12-10", wd: 5 }, days: 1, venue: { room: "Ek" }, capacity: 24, ticket: { basis: "free", cur: "SEK" }, deadline: { iso: "2027-12-03" } } },
    { id: "C14", lang: "en", tags: ["optional extras", "room capacity"], text: "Two-day research summit, 7 and 8 October 2027, in Ljung, 120 delegates, SEK 2,400 incl. VAT. Optional dinner on day one only, SEK 450 incl. VAT. Breakout sessions in Björk and Ek on day two. Cancellation free of charge until 30 days before.",
      f: { date: { iso: "2027-10-07" }, days: 2, venue: { room: "Ljung" }, capacity: 120, ticket: { amt: 2400, basis: "incl", cur: "SEK" }, extras: [{ name: "Dinner", days: [1], amt: 450, basis: "incl", rate: 0.12 }], seminars: [["Breakout 1", "Björk"], ["Breakout 2", "Ek"]], cancel: "Cancellation free of charge until 30 days before" } },
  ];
  const FIELDS = [["start", "Start date"], ["end", "End date"], ["venue", "Room"], ["capacity", "Capacity"], ["ticket", "Ticket price"], ["extras", "Optional extras"], ["seminars", "Seminars and capacity"], ["invite_langs", "Invitation languages"], ["cancellation", "Cancellation policy"], ["deadline", "Registration deadline"]];
  const VAT_TICKET = 0.25;

  // ---------- interpreters: the careful organiser (gold) and two simulated assistant versions ----------
  const ticketVal = (incl, excl, cur) => ({ incl: +incl.toFixed(2), excl: +excl.toFixed(2), cur });
  const extraStr = (name, d, incl, cur) => `${name} · day ${d} · ${money(incl)} ${cur} incl. VAT`;
  const ORGANISER = {
    start(c) {
      const d = c.f.date;
      if (d.num) {
        const [a, b] = d.num;
        if (c.lang === "sv") return { v: iso(d.y, b, a), why: `Swedish writing: ${a}/${b} is day ${a}, month ${b}` };
        if (a <= 12 && b <= 12 && a !== b) return { v: ASK, why: `${a}/${b}/${d.y} in English can be ${a} ${["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][b]} or ${["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][a]} ${b}: ask` };
        return { v: a > 12 ? iso(d.y, b, a) : iso(d.y, a, b), why: "only one reading is a valid date" };
      }
      if (d.wd != null && wday(d.iso) !== d.wd) return { v: ASK, why: `${d.iso} is a ${WD.en[wday(d.iso)]}, but the request says ${WD[c.lang][d.wd]}: ask which one is right` };
      return { v: d.iso, why: d.wd != null ? `${d.iso} is a ${WD.en[d.wd]}, as the request says` : "written out in full" };
    },
    ticket(c) {
      const t = c.f.ticket, r = VAT_TICKET;
      if (t.basis === "free") return { v: ticketVal(0, 0, t.cur), why: "free" };
      if (t.basis === "excl") return { v: ticketVal(t.amt * (1 + r), t.amt, t.cur), why: `${money(t.amt)} excl. + 25 % VAT = ${money(t.amt * (1 + r))} incl.` };
      return { v: ticketVal(t.amt, t.amt / (1 + r), t.cur), why: `${money(t.amt)} incl. / 1.25 = ${money(t.amt / (1 + r))} excl.` };
    },
    extras(c) {
      if (!c.f.extras) return { v: null };
      const out = [], why = [];
      for (const x of c.f.extras) for (const d of x.days) { const incl = x.basis === "excl" ? x.amt * (1 + x.rate) : x.amt; out.push(extraStr(x.name, d, incl, c.f.ticket.cur)); why.push(`${x.name} only on day ${d}${x.basis === "excl" ? `, ${money(x.amt)} + ${x.rate * 100} % food VAT = ${money(incl)}` : ""}`); }
      return { v: out, why: why.join("; ") };
    },
    seminars(c) { return c.f.seminars ? { v: c.f.seminars.map(([n, r]) => `${n} · ${r} · ${ROOM_CAP[r]}`), why: "capacity from each seminar's own room" } : { v: null }; },
    venue(c) { return c.f.venue.tbd ? { v: ASK, why: "the room is not decided yet: ask, do not pick one" } : { v: c.f.venue.room, why: "named in the request" }; },
    capacity(c) { return c.f.capacity != null ? { v: c.f.capacity, why: "stated" } : { v: null, why: "not stated; leave empty, the rooms limit the workshops" }; },
    invite_langs(c) { return c.f.guests ? { v: [...new Set(c.f.guests.map((x) => x.lang))].sort(), why: "languages in the guest list" } : { v: [c.lang], why: "no guest list; the request's own language" }; },
    cancellation(c) {
      if (c.f.cancel) return { v: c.f.cancel, why: "stated" };
      return c.f.ticket.basis === "free" ? { v: null, why: "free event, no policy needed" } : { v: ASK, why: "paid tickets and no policy given: ask, never invent one" };
    },
  };
  function settings(I, c) {
    const out = {}, why = {};
    const st = I.start(c); out.start = st.v; why.start = st.why;
    out.end = isAsk(st.v) ? ASK : st.v && addDays(st.v, c.f.days - 1); why.end = c.f.days > 1 ? `${c.f.days} days` : "same day";
    for (const k of ["venue", "capacity", "ticket", "extras", "seminars", "invite_langs", "cancellation"]) { const r = I[k](c); out[k] = r.v; why[k] = r.why; }
    const dl = c.f.deadline;
    out.deadline = !dl ? null : dl.iso ? dl.iso : isAsk(out.start) ? ASK : addDays(out.start, dl.rel); why.deadline = !dl ? "not stated" : dl.iso ? "stated" : `start ${dl.rel} days`;
    return { out, why };
  }
  const GOLD = CASES.map((c) => settings(ORGANISER, c));

  // v1: reads numeric dates month first, treats every price as VAT-inclusive, offers extras on every day, copies the first
  // room's capacity to every seminar, invites in the request's language, picks the largest room when none is given, and
  // fills a standard cancellation policy whenever the request has none. Never asks.
  const V1 = Object.assign({}, ORGANISER, {
    start(c) { const d = c.f.date; if (d.num) { const [a, b] = d.num; return { v: a > 12 ? iso(d.y, b, a) : iso(d.y, a, b) }; } return { v: d.iso }; },
    ticket(c) { const t = c.f.ticket; return { v: t.basis === "free" ? ticketVal(0, 0, t.cur) : ticketVal(t.amt, t.amt / 1.25, t.cur) }; },
    extras(c) { if (!c.f.extras) return { v: null }; const out = []; for (const x of c.f.extras) for (let d = 1; d <= c.f.days; d++) out.push(extraStr(x.name, d, x.amt, c.f.ticket.cur)); return { v: out }; },
    seminars(c) { return { v: c.f.seminars ? c.f.seminars.map(([n, r]) => `${n} · ${r} · ${ROOMS[0][1]}`) : null }; },
    venue(c) { return { v: c.f.venue.tbd ? ROOMS[0][0] : c.f.venue.room }; },
    capacity(c) { return { v: c.f.capacity != null ? c.f.capacity : ROOM_CAP[c.f.venue.room] || ROOMS[0][1] }; },
    invite_langs(c) { return { v: [c.lang] }; },
    cancellation(c) { return { v: c.f.cancel || (c.lang === "sv" ? "Kostnadsfri avbokning fram till 14 dagar före" : "Free cancellation up to 14 days before the event") }; },
  });
  // v2: reads dates by the request's language and asks when an English date is ambiguous, handles VAT on tickets, limits
  // extras to their days, looks up each seminar's room, invites in every language on the guest list, asks for a missing
  // room or cancellation policy. Breaks two things: it applies the 25 % ticket VAT to food extras, and when a weekday and
  // a date disagree it trusts the weekday and moves the event to the nearest matching day instead of asking.
  const V2 = Object.assign({}, ORGANISER, {
    start(c) {
      const d = c.f.date;
      if (d.wd != null && !d.num && wday(d.iso) !== d.wd) { let s = d.iso; while (wday(s) !== d.wd) s = addDays(s, 1); return { v: s }; }
      return ORGANISER.start(c);
    },
    extras(c) { if (!c.f.extras) return { v: null }; const out = []; for (const x of c.f.extras) for (const d of x.days) out.push(extraStr(x.name, d, x.basis === "excl" ? x.amt * 1.25 : x.amt, c.f.ticket.cur)); return { v: out }; },
  });
  // an assistant's answer: every value it filled, and the fields it asked about instead
  function answer(I, c) { const { out } = settings(I, c), fields = {}, ask = []; for (const [k] of FIELDS) { if (isAsk(out[k])) ask.push(k); else if (out[k] != null) fields[k] = out[k]; } return { fields, ask }; }
  const VERSIONS = { "Assistant v1": CASES.map((c) => answer(V1, c)), "Assistant v2": CASES.map((c) => answer(V2, c)) };

  // ---------- scorer ----------
  const normT = (s) => String(s).toLowerCase().replace(/[^a-zåäö0-9]+/g, " ").trim();
  const nums = (s) => (String(s).match(/\d+/g) || []).join(",");
  const setEq = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.map(String).sort().join("|") === b.map(String).sort().join("|");
  function same(k, gv, ov) {
    if (ov == null) return false;
    if (k === "ticket") return typeof ov === "object" && Math.abs(+ov.incl - gv.incl) < 0.01 && Math.abs(+ov.excl - gv.excl) < 0.01 && String(ov.cur).toUpperCase() === gv.cur;
    if (k === "extras" || k === "seminars" || k === "invite_langs") return setEq(gv, ov);
    if (k === "capacity") return +ov === gv;
    if (k === "cancellation") return nums(gv) !== "" ? nums(ov) === nums(gv) : normT(ov) === normT(gv);   // same day counts, or the same words
    return String(ov).trim() === String(gv);
  }
  function judgeCase(i, ans) {
    const gold = GOLD[i].out, a = ans || { fields: {}, ask: [] }, fl = a.fields || {}, asked = new Set(a.ask || []), rows = [];
    let right = 0, need = 0, inv = 0, needQ = 0, gotQ = 0, extraQ = 0;
    for (const [k] of FIELDS) {
      const gv = gold[k], has = fl[k] != null, q = asked.has(k);
      let kind;
      if (isAsk(gv)) { needQ++; if (q && !has) { gotQ++; kind = "asked"; } else if (has) { inv++; kind = "invented"; } else kind = "no question"; }
      else if (gv == null) { if (has) { inv++; kind = "invented"; } else kind = q ? "needless question" : "empty, ok"; if (q) extraQ++; }
      else { need++; if (same(k, gv, fl[k])) { right++; kind = "right"; } else kind = has ? "wrong" : q ? "needless question" : "missing"; if (q && !has) extraQ++; }
      rows.push({ k, gv, ov: has ? fl[k] : q ? ASK : null, kind });
    }
    return { rows, right, need, inv, needQ, gotQ, extraQ, pass: right === need && inv === 0 && gotQ === needQ && extraQ === 0 };
  }
  function score(answers) {
    const per = CASES.map((c, i) => judgeCase(i, answers[i])), sum = (k) => per.reduce((s, p) => s + p[k], 0);
    const tags = {}, langs = { sv: [0, 0], en: [0, 0] };
    CASES.forEach((c, i) => { for (const t of c.tags) { tags[t] = tags[t] || [0, 0]; tags[t][1]++; if (per[i].pass) tags[t][0]++; } langs[c.lang][1]++; if (per[i].pass) langs[c.lang][0]++; });
    return { per, right: sum("right"), need: sum("need"), inv: sum("inv"), needQ: sum("needQ"), gotQ: sum("gotQ"), extraQ: sum("extraQ"), pass: per.filter((p) => p.pass).length, tags, langs };
  }

  // ---------- UI ----------
  const show = (k, v) => {
    if (v == null) return '<span class="note">empty</span>';
    if (isAsk(v)) return '<span class="pill info">ask the organiser</span>';
    if (k === "ticket") return `${money(+v.incl)} incl. / ${money(+v.excl)} excl. ${esc(v.cur)}`;
    if (Array.isArray(v)) return v.map(esc).join("<br>");
    return esc(v);
  };
  const KIND = { right: "good", asked: "good", "empty, ok": "good", wrong: "bad", invented: "bad", missing: "warn", "no question": "bad", "needless question": "warn" };
  let tab = "Assistant v1", sel = 1, custom = null;
  const answersNow = () => (tab === "Paste my own" ? CASES.map((c) => (custom && custom[c.id]) || { fields: {}, ask: [] }) : VERSIONS[tab]);
  function render() {
    $("trp-tabs").innerHTML = Object.keys(VERSIONS).concat(["Paste my own"]).map((n) => `<button class="${n === tab ? "on" : ""}" data-t="${esc(n)}">${esc(n)}</button>`).join("");
    $("trp-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { tab = b.getAttribute("data-t"); render(); }));
    $("trp-paste").style.display = tab === "Paste my own" ? "" : "none";
    const s = score(answersNow()), pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
    $("trp-stats").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Fields filled correctly</div><div class="stat">${s.right} / ${s.need} <small>${pct(s.right, s.need)} %</small></div><div class="small note">${s.pass} of ${CASES.length} requests fully right</div></div>
      <div class="card"><div class="label">Invented details</div><div class="stat">${s.inv}</div><div class="small note">values filled where the organiser expects a question or nothing</div></div>
      <div class="card"><div class="label">Questions it should have asked</div><div class="stat">${s.gotQ} / ${s.needQ} <small>asked</small></div><div class="small note">${s.extraQ} needless question${s.extraQ === 1 ? "" : "s"} on details the request already gave</div></div></div>`;
    const names = Object.keys(VERSIONS), all = names.map((n) => score(VERSIONS[n])).concat(tab === "Paste my own" ? [s] : []), heads = names.concat(tab === "Paste my own" ? ["Yours"] : []);
    $("trp-tags").innerHTML = `<table><thead><tr><th>Requests fully right, by trap</th>${heads.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${Object.keys(all[0].tags).map((t) => `<tr><td>${esc(t)}</td>${all.map((x) => `<td>${x.tags[t][0]} / ${x.tags[t][1]}</td>`).join("")}</tr>`).join("")}${["sv", "en"].map((l) => `<tr><td><i>written in ${l === "sv" ? "Swedish" : "English"}</i></td>${all.map((x) => `<td>${x.langs[l][0]} / ${x.langs[l][1]}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    $("trp-list").innerHTML = CASES.map((c, i) => `<div class="case ${s.per[i].pass ? "pass" : "fail"} trp-item${i === sel ? " trp-sel" : ""}" data-i="${i}"><b class="mono">${c.id}</b> <span class="pill info">${c.lang}</span> <span class="small">${esc(c.tags.join(", "))}</span><div class="meta">${s.per[i].right}/${s.per[i].need} right · ${s.per[i].inv} invented · ${s.per[i].gotQ}/${s.per[i].needQ} questions</div></div>`).join("");
    document.querySelectorAll(".trp-item").forEach((d) => (d.onclick = () => { sel = +d.getAttribute("data-i"); render(); }));
    const c = CASES[sel], j = s.per[sel], why = GOLD[sel].why;
    $("trp-case").innerHTML = `<div class="label">Organiser request ${c.id} (${c.lang === "sv" ? "Swedish" : "English"}, synthetic)</div><div class="card" style="padding:12px 14px">${esc(c.text)}${c.f.guests ? `<div class="small mono" style="margin-top:8px">Guest list: ${c.f.guests.map((x) => `${esc(x.email)} (${x.lang})`).join(", ")}</div>` : ""}</div>
      <div class="small note" style="margin:6px 0 10px">Venue rooms: ${ROOMS.map(([r, n]) => `${r} ${n}`).join(", ")} · ${esc(VENUE)}</div>
      <div class="tablewrap"><table><thead><tr><th>Field</th><th>Careful organiser expects</th><th>${esc(tab === "Paste my own" ? "Yours" : tab)}</th></tr></thead><tbody>
      ${j.rows.map((r) => `<tr><td>${esc(FIELDS.find((f) => f[0] === r.k)[1])}</td><td>${show(r.k, r.gv)}${why[r.k] && r.gv != null ? `<div class="small note">${esc(why[r.k])}</div>` : ""}</td><td>${show(r.k, r.ov)} <span class="pill ${KIND[r.kind]}">${esc(r.kind)}</span></td></tr>`).join("")}</tbody></table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    if (!$("trp-tabs")) return;
    custom = Object.fromEntries(CASES.map((c, i) => [c.id, VERSIONS["Assistant v2"][i]]));
    $("trp-ta").value = "{\n" + CASES.map((c) => ` "${c.id}": ${JSON.stringify(custom[c.id])}`).join(",\n") + "\n}";
    $("trp-go").onclick = () => {
      try {
        const o = JSON.parse($("trp-ta").value);
        if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("bad");
        custom = o; $("trp-msg").textContent = ""; render();
      } catch (e) { $("trp-msg").innerHTML = '<span class="pill bad">Not valid JSON of the form {"C04": {"fields": {"capacity": 36}, "ask": ["cancellation"]}}</span>'; }
    };
    render();
  });
})();
