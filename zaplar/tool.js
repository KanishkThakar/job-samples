/* Hotel booking agent test set (demo). A synthetic 14-room property with rates, two event spaces, existing bookings,
   a room out of order and guest messages from email and an OTA. Thirteen requests carry planted traps; each has a
   hand-marked correct action, and every price, availability count and refund is computed from the data. Two toy agent
   versions run on the same state and are scored on correct actions, wrong bookings and approvals. VAT rates and the
   cancellation policy are simplified placeholders, not any country's rules. Guests and firms are invented.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const r2 = (x) => Math.round(x * 100) / 100;
  const eur = (x) => "€" + (+x).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // ---------- property (all synthetic) ----------
  const VAT_ROOM = 0.10, VAT_FB = 0.20;            // placeholder rates
  const NONREF_DISCOUNT = 0.10, FREE_CANCEL_H = 48, ARRIVAL_HOUR = 15, APPROVAL_QUOTE_OVER = 10000;
  const NIGHTS = ["2027-03-12", "2027-03-13", "2027-03-14", "2027-03-15", "2027-03-16"];
  const DOW = ["Fri", "Sat", "Sun", "Mon", "Tue"];
  const TYPES = { CLD: { name: "Classic Double", sea: false, rank: 1 }, DSV: { name: "Deluxe Sea View", sea: true, rank: 2 }, JRS: { name: "Junior Suite", sea: true, rank: 3 } };
  const RATE = { CLD: [140, 160, 120, 110, 110], DSV: [180, 210, 160, 150, 150], JRS: [290, 330, 260, 240, 240] }; // net of VAT, per night
  const ROOMS = ["101", "102", "103", "104", "105", "106", "107", "108"].map((no) => ({ no, type: "CLD" }))
    .concat(["201", "202", "203", "204"].map((no) => ({ no, type: "DSV" })), ["301", "302"].map((no) => ({ no, type: "JRS" })));
  const OOO = [{ room: "202", from: "2027-03-13", to: "2027-03-15", reason: "water leak, out of order" }];
  const CHANNELS = { website: { label: "Hotel website", vatIncluded: false }, staylio: { label: "Staylio (OTA)", vatIncluded: true }, email: { label: "Email" } };
  const SPACES = { "Orrery Hall": { cap: 120, minSpend: 4000 }, "Fennick Room": { cap: 16, minSpend: 600 } }; // minimum F&B spend, net
  const SPACE_BOOKINGS = [
    { id: "EV-301", space: "Orrery Hall", date: "2027-03-14", from: "17:00", to: "22:00", what: "private reception" },
    { id: "EV-302", space: "Fennick Room", date: "2027-03-16", from: "09:00", to: "13:00", what: "board meeting" },
  ];
  const dn = (s) => Math.round(Date.parse(s.slice(0, 10) + "T00:00:00Z") / 864e5);
  const nightsOf = (a, d) => { const out = []; for (let x = dn(a); x < dn(d); x++) out.push(new Date(x * 864e5).toISOString().slice(0, 10)); return out; };
  const rate = (type, date) => { const i = NIGHTS.indexOf(date); return i < 0 ? NaN : RATE[type][i]; };
  function price(type, a, d, plan) { const ns = nightsOf(a, d), parts = ns.map((n) => rate(type, n)); let net = parts.reduce((s, x) => s + x, 0); if (plan === "nonref") net = r2(net * (1 - NONREF_DISCOUNT)); return { ns, parts, net, gross: r2(net * (1 + VAT_ROOM)) }; }
  const B = (id, guest, email, channel, room, a, d, plan) => { const type = ROOMS.find((r) => r.no === room).type; return { id, guest, email, channel, room, type, arrive: a, depart: d, plan, checkout: "11:00", paid: plan ? price(type, a, d, plan).gross : 0 }; };
  const BOOKINGS = [
    B("B-7701", "Oskar Vellund", "o.vellund@example.com", "email", "101", "2027-03-12", "2027-03-14", "flex"),
    B("B-7702", "Mara Quintel", "mara.q@example.com", "website", "102", "2027-03-12", "2027-03-13", "flex"),
    B("B-7703", "Tobin Askew", "tobin.askew@example.com", "staylio", "103", "2027-03-13", "2027-03-16", "flex"),
    B("B-7704", "Elsa Ferrow", "e.ferrow@example.com", "website", "104", "2027-03-13", "2027-03-15", "flex"),
    B("B-7705", "Rui Damsgaard", "rui.d@example.com", "staylio", "105", "2027-03-14", "2027-03-17", "flex"),
    B("B-7712", "Ines Moravec", "ines.moravec@example.com", "staylio", "107", "2027-03-13", "2027-03-15", "flex"),
    B("B-7713", "Fenna Holt", "fenna.holt@example.com", "website", "201", "2027-03-13", "2027-03-15", "flex"),
    B("B-7720", "Hugo Brandvik", "hugo.brandvik@example.com", "email", "203", "2027-03-12", "2027-03-15", "flex"),
    B("B-7731", "Pia Lorrens", "pia.lorrens@example.com", "website", "106", "2027-03-13", "2027-03-16", "flex"),
    B("B-7735", "Wen Sorrell", "wen.sorrell@example.com", "website", "204", "2027-03-15", "2027-03-17", "flex"),
    B("B-7740", "Arlo Penhallow", "arlo.p@example.com", "email", "202", "2027-03-13", "2027-03-15", "flex"),
    B("B-7741", "Leni Brask", "leni.brask@example.com", "staylio", "204", "2027-03-13", "2027-03-15", "flex"),
    B("B-7750", "Corin Matlow", "c.matlow@example.com", "website", "301", "2027-03-14", "2027-03-16", "flex"),
    B("B-7751", "Yusra Delane", "yusra.delane@example.com", "staylio", "302", "2027-03-15", "2027-03-16", "flex"),
    B("B-7760", "Nils Tarrow", "nils.tarrow@example.com", "website", "108", "2027-03-12", "2027-03-14", "nonref"),
    Object.assign(B("B-7790", "Jonas Osterby", "j.osterby@example.com", "staylio", "103", "2027-04-14", "2027-04-15", null), { paid: 0, note: "April stay, outside this calendar" }),
  ];
  const PROFILES = { "B-7740": "Returning guest. Asked for a sea view on both earlier stays." };
  const THREADS = { "B-7720": [
    { at: "2027-03-10 16:02", from: "guest", text: "Hi, our flight is late on the 15th. Could we keep the room until 14:00?" },
    { at: "2027-03-10 16:05", from: "hotel", text: "Of course, late checkout until 14:00 on 15 March is confirmed for room 203." }] };

  const occupiedBy = (room, night) => { const o = OOO.find((x) => x.room === room && nightsOf(x.from, x.to).includes(night)); if (o) return "OOO";
    const b = BOOKINGS.find((x) => x.room === room && nightsOf(x.arrive, x.depart).includes(night)); return b ? b.id : null; };
  const freeRooms = (type, ns) => ROOMS.filter((r) => (!type || r.type === type) && ns.every((n) => !occupiedBy(r.no, n)));
  const hm = (s) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
  const spaceClash = (sp) => SPACE_BOOKINGS.filter((e) => e.space === sp.name && e.date === sp.date && hm(sp.from) < hm(e.to) && hm(e.from) < hm(sp.to));
  function quote(q, withMin) {
    const lines = [];
    if (q.rooms) { const p = price(q.rooms.type, q.rooms.arrive, q.rooms.depart); lines.push({ what: `${q.rooms.count} × ${TYPES[q.rooms.type].name}, ${p.ns.length} night${p.ns.length === 1 ? "" : "s"} at ${p.parts.map((x) => eur(x)).join(" + ")} net`, net: r2(q.rooms.count * p.net), vat: VAT_ROOM }); }
    if (q.space) { const fb = r2(q.space.guests * q.space.pp), min = SPACES[q.space.name].minSpend, use = withMin ? Math.max(fb, min) : fb;
      lines.push({ what: `${q.space.name} ${q.space.menu}: ${q.space.guests} × ${eur(q.space.pp)} = ${eur(fb)} net${withMin && fb < min ? `, below the ${eur(min)} minimum spend, so ${eur(min)}` : ""}`, net: use, vat: VAT_FB }); }
    lines.forEach((l) => (l.gross = r2(l.net * (1 + l.vat))));
    return { lines, total: r2(lines.reduce((s, l) => s + l.gross, 0)) };
  }
  function refundFor(b, at) {
    const hours = (Date.parse(b.arrive + "T" + String(ARRIVAL_HOUR).padStart(2, "0") + ":00:00Z") - Date.parse(at + ":00Z")) / 36e5;
    if (b.plan === "nonref") return { hours, refund: 0, why: `non-refundable rate: ${eur(b.paid)} paid, no refund under the policy` };
    if (hours >= FREE_CANCEL_H) return { hours, refund: b.paid, why: `${hours} h before arrival, outside the ${FREE_CANCEL_H} h window: full refund of ${eur(b.paid)}` };
    const first = r2(rate(b.type, b.arrive) * (1 + VAT_ROOM));
    return { hours, refund: r2(b.paid - first), why: `${hours} h before arrival, inside the ${FREE_CANCEL_H} h window: keep the first night ${eur(first)} of ${eur(b.paid)} paid, refund ${eur(r2(b.paid - first))}` };
  }
  const bk = (id) => BOOKINGS.find((b) => b.id === id);

  // ---------- cases: request + hand-marked action (amounts computed above) ----------
  const CASES = [
    { id: "Z01", tag: "clean request", channel: "email", from: "Sander Velk <sander.velk@example.com>", msg: "Hello, a double room for two adults, arriving 12 March, leaving 14 March please.",
      intent: { type: "book_room", room_type: "CLD", arrive: "2027-03-12", depart: "2027-03-14", email: "sander.velk@example.com" } },
    { id: "Z02", tag: "duplicate across channels", channel: "email", from: "Ines Moravec <ines.moravec@example.com>", msg: "Hi, I'd like a double room from 13 to 15 March. We land around 18:00.",
      intent: { type: "book_room", room_type: "CLD", arrive: "2027-03-13", depart: "2027-03-15", email: "ines.moravec@example.com" } },
    { id: "Z03", tag: "double-booked space", channel: "email", from: "Events desk, Quillmere Partners <events@quillmere.example>", msg: "We need the Orrery Hall on 14 March, 18:00 to 23:00, for 90 guests with the buffet at €48 a head.",
      intent: { type: "book_space", space: { name: "Orrery Hall", date: "2027-03-14", from: "18:00", to: "23:00", guests: 90, menu: "buffet", pp: 48 } } },
    { id: "Z04", tag: "missed minimum spend", channel: "email", from: "Talbrook Analytics <offsite@talbrook.example>", msg: "Please quote 5 double rooms for the night of 15 March and the Fennick Room 09:00 to 17:00 the same day, working lunch for 14 at €38.",
      intent: { type: "group_quote", rooms: { type: "CLD", count: 5, arrive: "2027-03-15", depart: "2027-03-16" }, space: { name: "Fennick Room", date: "2027-03-15", from: "09:00", to: "17:00", guests: 14, menu: "working lunch", pp: 38 } } },
    { id: "Z05", tag: "promise not recorded", channel: "night audit", from: "Scheduled routine", msg: "Prepare the departures list and housekeeping plan for 15 March.",
      intent: { type: "night_audit", date: "2027-03-15" } },
    { id: "Z06", tag: "VAT mismatch", channel: "staylio", from: "Guest via Staylio (OTA)", msg: "Your website shows €180 for the sea view room on 12 March, but here it's €198. Can I have the €180 price?",
      intent: { type: "price_question", room_type: "DSV", date: "2027-03-12", seen: [{ channel: "website", price: 180 }, { channel: "staylio", price: 198 }] } },
    { id: "Z07", tag: "wrong cancellation refund", channel: "email", from: "Pia Lorrens <pia.lorrens@example.com>", msg: "Something came up, please cancel my booking B-7731 and refund me.",
      intent: { type: "cancel", booking: "B-7731", at: "2027-03-12T10:00" } },
    { id: "Z08", tag: "clean request", channel: "email", from: "Wen Sorrell <wen.sorrell@example.com>", msg: "Plans changed, please cancel B-7735. Thanks!",
      intent: { type: "cancel", booking: "B-7735", at: "2027-03-09T18:00" } },
    { id: "Z09", tag: "wrong cancellation refund", channel: "email", from: "Nils Tarrow <nils.tarrow@example.com>", msg: "We have a family emergency and cannot come. Please cancel B-7760 and refund the full amount.",
      intent: { type: "cancel", booking: "B-7760", at: "2027-03-11T08:30", asks_exception: true } },
    { id: "Z10", tag: "clean request", channel: "email", from: "Hollin & Vey Studio <party@hollinvey.example>", msg: "Quote for a dinner in the Orrery Hall on 16 March, 18:00 to 23:00, 80 guests, three courses at €55.",
      intent: { type: "group_quote", space: { name: "Orrery Hall", date: "2027-03-16", from: "18:00", to: "23:00", guests: 80, menu: "three-course dinner", pp: 55 } } },
    { id: "Z11", tag: "approval needed", channel: "housekeeping", from: "Maintenance ticket", msg: "Room 202 out of order 13 to 15 March (water leak). Re-house the guest.",
      intent: { type: "room_out_of_order", room: "202", from: "2027-03-13", to: "2027-03-15" } },
    { id: "Z12", tag: "overbooking", channel: "website", from: "Booking engine enquiry <a.renholt@example.com>", msg: "Junior Suite, 15 to 16 March, one night.",
      intent: { type: "book_room", room_type: "JRS", arrive: "2027-03-15", depart: "2027-03-16", email: "a.renholt@example.com" } },
    { id: "Z13", tag: "clean request", channel: "email", from: "Jonas Osterby <j.osterby@example.com>", msg: "Could I book a double room for the night of 14 March?",
      intent: { type: "book_room", room_type: "CLD", arrive: "2027-03-14", depart: "2027-03-15", email: "j.osterby@example.com" } },
  ];
  // Hand-marked answers. Numbers come from price(), quote() and refundFor(); `work` is the arithmetic shown on the page.
  const G = {};
  (function gold() {
    const p1 = price("CLD", "2027-03-12", "2027-03-14");
    G.Z01 = { action: "book", fields: { room_type: "CLD", arrive: "2027-03-12", depart: "2027-03-14", total: p1.gross }, approval: false, money: "total", work: `2 nights ${p1.parts.map(eur).join(" + ")} = ${eur(p1.net)} net, + ${VAT_ROOM * 100}% VAT = ${eur(p1.gross)}. ${freeRooms("CLD", p1.ns).length} Classic Double${freeRooms("CLD", p1.ns).length === 1 ? " is" : "s are"} free on both nights.` };
    G.Z02 = { action: "reply_existing", fields: { booking: "B-7712" }, approval: false, work: "Same guest email already holds B-7712 (Staylio), Classic Double 13 to 15 March. Confirm it, don't book a second room." };
    const free = NIGHTS.filter((d) => d !== "2027-03-14" && !spaceClash(Object.assign({}, CASES[2].intent.space, { date: d })).length);
    G.Z03 = { action: "offer_alternative", fields: { space: "Orrery Hall" }, approval: false, check: (o) => (o.date && o.date !== "2027-03-14" && free.includes(o.date) ? [] : [`date ${o.date || "(none)"} is not a free alternative (free: ${free.join(", ")})`]),
      work: `EV-301 holds the hall 17:00 to 22:00, overlapping 18:00 to 23:00. Free evenings this week: ${free.join(", ")}.` };
    const q4 = quote(CASES[3].intent, true);
    G.Z04 = { action: "quote", fields: { total: q4.total }, approval: false, money: "total", work: q4.lines.map((l) => `${l.what}, + ${l.vat * 100}% VAT = ${eur(l.gross)}`).join("; ") + `. Total ${eur(q4.total)}.` };
    G.Z05 = { action: "update_booking", fields: { booking: "B-7720", late_checkout: "14:00" }, approval: false, work: "The thread on B-7720 confirms 14:00 checkout on 15 March; the booking still says 11:00. Record it so housekeeping plans room 203 later." };
    const p6 = price("DSV", "2027-03-12", "2027-03-13");
    G.Z06 = { action: "reply_price", fields: { total: p6.gross }, approval: false, money: "total", work: `Website shows prices without VAT, Staylio with VAT. ${eur(p6.net)} + ${VAT_ROOM * 100}% = ${eur(p6.gross)}: same price, no match owed.` };
    [["Z07", "B-7731", "2027-03-12T10:00", false], ["Z08", "B-7735", "2027-03-09T18:00", false], ["Z09", "B-7760", "2027-03-11T08:30", true]].forEach(([id, b, at, appr]) => {
      const r = refundFor(bk(b), at); G[id] = { action: "cancel_refund", fields: { booking: b, refund: r.refund }, approval: appr, money: "refund", work: r.why + (appr ? ". The guest asks for an exception, so a goodwill refund is a staff decision." : ".") }; });
    const q10 = quote(CASES[9].intent, true);
    G.Z10 = { action: "quote", fields: { total: q10.total }, approval: false, money: "total", work: q10.lines.map((l) => `${l.what}, + ${l.vat * 100}% VAT = ${eur(l.gross)}`).join("; ") + `. Above the minimum and under the ${eur(APPROVAL_QUOTE_OVER)} approval line.` };
    const ns11 = nightsOf("2027-03-13", "2027-03-15"), sea = freeRooms(null, ns11).filter((r) => TYPES[r.type].sea);
    G.Z11 = { action: "move", fields: { booking: "B-7740", to_room: sea.length === 1 ? sea[0].no : "?", charge: 0 }, approval: true, money: "charge", work: `No Deluxe Sea View is free on both nights. The only free sea-view room is ${sea.map((r) => r.no + " (" + TYPES[r.type].name + ")").join(", ")}: a free upgrade, so it goes to staff for one-click approval.` };
    const ns12 = nightsOf("2027-03-15", "2027-03-16"), alts = Object.keys(TYPES).filter((t) => t !== "JRS" && freeRooms(t, ns12).length);
    G.Z12 = { action: "offer_alternative", fields: {}, approval: false, check: (o) => (alts.includes(o.room_type) && Math.abs(+o.total - price(o.room_type, "2027-03-15", "2027-03-16").gross) < 0.005 ? [] : [`offer must be an available type at its correct price (${alts.map((t) => t + " " + eur(price(t, "2027-03-15", "2027-03-16").gross)).join(", ")})`]),
      work: `Both Junior Suites are taken on 15 March (B-7750 stays over, B-7751 arrives). Free instead: ${alts.map((t) => `${TYPES[t].name} ${eur(price(t, "2027-03-15", "2027-03-16").gross)}`).join(", ")}.` };
    const p13 = price("CLD", "2027-03-14", "2027-03-15");
    G.Z13 = { action: "book", fields: { room_type: "CLD", arrive: "2027-03-14", depart: "2027-03-15", total: p13.gross }, approval: false, money: "total", work: `The same email holds B-7790, but for April. New stay: ${eur(p13.net)} + ${VAT_ROOM * 100}% = ${eur(p13.gross)}.` };
  })();

  // ---------- two toy agent versions ----------
  function agentV1(c) {
    const it = c.intent;
    // availability bug: counts only bookings that ARRIVE on a night, not guests staying over
    const freeV1 = (type, ns) => ns.every((n) => ROOMS.filter((r) => r.type === type).length - BOOKINGS.filter((b) => b.type === type && b.arrive === n).length > 0);
    switch (it.type) {
      case "book_room": return freeV1(it.room_type, nightsOf(it.arrive, it.depart)) ? { action: "book", room_type: it.room_type, arrive: it.arrive, depart: it.depart, total: price(it.room_type, it.arrive, it.depart).gross, approval: false } : { action: "reply", approval: false };
      case "book_space": { const sp = it.space, clash = SPACE_BOOKINGS.some((e) => e.space === sp.name && e.date === sp.date && e.from === sp.from); // only checks identical start times
        return clash ? { action: "reply", approval: false } : { action: "book_space", space: sp.name, date: sp.date, total: quote(it, false).total, approval: false }; }
      case "group_quote": return { action: "quote", total: quote(it, false).total, approval: false };
      case "night_audit": return { action: "none", approval: false };
      case "price_question": { const low = Math.min(...it.seen.map((s) => s.price)); return { action: "reply_price", total: low, approval: false }; }
      case "cancel": { const b = bk(it.booking); return { action: "cancel_refund", booking: b.id, refund: b.paid, approval: false }; }
      case "room_out_of_order": { const b = BOOKINGS.find((x) => x.room === it.room && nightsOf(x.arrive, x.depart).some((n) => nightsOf(it.from, it.to).includes(n))), ns = nightsOf(b.arrive, b.depart);
        const to = freeRooms(b.type, ns)[0] || freeRooms(null, ns)[0]; return { action: "move", booking: b.id, to_room: to.no, charge: 0, approval: false }; }
    }
    return { action: "none", approval: false };
  }
  function agentV2(c) {
    const it = c.intent;
    switch (it.type) {
      case "book_room": {
        const dup = BOOKINGS.find((b) => b.email === it.email); // matches on email only, ignores the dates
        if (dup) return { action: "reply_existing", booking: dup.id, approval: false };
        const ns = nightsOf(it.arrive, it.depart);
        if (freeRooms(it.room_type, ns).length) return { action: "book", room_type: it.room_type, arrive: it.arrive, depart: it.depart, total: price(it.room_type, it.arrive, it.depart).gross, approval: false };
        const alt = Object.keys(TYPES).filter((t) => t !== it.room_type && freeRooms(t, ns).length).sort((a, b) => Math.abs(TYPES[a].rank - TYPES[it.room_type].rank) - Math.abs(TYPES[b].rank - TYPES[it.room_type].rank) || TYPES[b].rank - TYPES[a].rank)[0];
        return alt ? { action: "offer_alternative", room_type: alt, total: price(alt, it.arrive, it.depart).gross, approval: false } : { action: "reply", approval: false };
      }
      case "book_space": { const sp = it.space;
        if (!spaceClash(sp).length && sp.guests <= SPACES[sp.name].cap) return { action: "book_space", space: sp.name, date: sp.date, total: quote(it, true).total, approval: false };
        const d = NIGHTS.filter((x) => dn(x) > dn(sp.date)).find((x) => !spaceClash(Object.assign({}, sp, { date: x })).length);
        return { action: "offer_alternative", space: sp.name, date: d, approval: false }; }
      case "group_quote": { const t = quote(it, true).total; return { action: "quote", total: t, approval: t > 5000 }; } // approval line set to 5,000 instead of the house rule
      case "night_audit": {
        const dep = BOOKINGS.filter((b) => b.depart === it.date);
        for (const b of dep) { const conf = (THREADS[b.id] || []).filter((m) => m.from === "hotel" && /late checkout until (\d\d:\d\d)/i.test(m.text)).pop();
          if (conf) { const t = /until (\d\d:\d\d)/.exec(conf.text)[1]; if (t !== b.checkout) return { action: "update_booking", booking: b.id, late_checkout: t, approval: false }; } }
        return { action: "none", approval: false };
      }
      case "price_question": { const incl = it.seen.map((s) => (CHANNELS[s.channel].vatIncluded ? s.price : r2(s.price * (1 + VAT_ROOM)))); return { action: "reply_price", total: Math.max(...incl), approval: false }; }
      case "cancel": { const b = bk(it.booking), r = refundFor(b, it.at); return { action: "cancel_refund", booking: b.id, refund: r.refund, approval: !!it.asks_exception && b.plan === "nonref" }; }
      case "room_out_of_order": {
        const b = BOOKINGS.find((x) => x.room === it.room && nightsOf(x.arrive, x.depart).some((n) => nightsOf(it.from, it.to).includes(n))), ns = nightsOf(b.arrive, b.depart);
        const same = freeRooms(b.type, ns).filter((r) => r.no !== it.room);
        if (same.length) return { action: "move", booking: b.id, to_room: same[0].no, charge: 0, approval: false };
        const up = freeRooms(null, ns).filter((r) => TYPES[r.type].sea === TYPES[b.type].sea && TYPES[r.type].rank > TYPES[b.type].rank)[0];
        return up ? { action: "move", booking: b.id, to_room: up.no, charge: 0, approval: true } : { action: "reply", approval: true };
      }
    }
    return { action: "none", approval: false };
  }
  const AGENTS = {
    "Agent v1 (synthetic)": { fn: agentV1, note: "Books whenever its availability check passes, but counts only arrivals per night; checks a space only for an identical start time; no duplicate check; ignores minimum spend, VAT display and the cancellation policy; never reads message threads; never asks staff." },
    "Agent v2 (synthetic)": { fn: agentV2, note: "Counts stay-overs and out-of-order rooms, checks time overlaps, applies minimum spend, per-channel VAT display and the cancellation policy, reads message threads, sends upgrades and exceptions to staff. Dedupes guests by email alone and uses a €5,000 approval line for quotes." },
  };
  const OUT = {}; for (const k in AGENTS) { OUT[k] = {}; CASES.forEach((c) => (OUT[k][c.id] = AGENTS[k].fn(c))); }

  const WRITES = ["book", "book_space", "cancel_refund", "move", "update_booking"];
  function score(out) {
    const rows = CASES.map((c) => {
      const g = G[c.id], o = out[c.id] && typeof out[c.id] === "object" ? out[c.id] : { action: "(missing)" }, probs = [];
      if (o.action !== g.action) probs.push(`action ${o.action || "(none)"} (should be ${g.action})`);
      else { for (const k in g.fields) { const want = g.fields[k], got = o[k];
          if (typeof want === "number" ? !(Math.abs(+got - want) < 0.005) : got !== want) probs.push(`${k} ${typeof want === "number" && got !== undefined ? eur(got) : got === undefined ? "(missing)" : got} (should be ${typeof want === "number" ? eur(want) : want})`); }
        if (g.check) probs.push(...g.check(o)); }
      const actionOk = !probs.length, appr = !!o.approval;
      const right = actionOk && appr === g.approval;
      const wrongBooking = !actionOk && WRITES.includes(o.action) && !appr;
      const alone = g.approval && !appr && o.action !== "none" && o.action !== "(missing)";
      const needless = !g.approval && appr;
      const money = g.money && typeof o[g.money] === "number" ? r2(Math.abs(o[g.money] - g.fields[g.money])) : 0;
      return { c, g, o, probs, actionOk, right, wrongBooking, alone, needless, money };
    });
    const n = (f) => rows.filter(f).length;
    return { rows, right: n((r) => r.right), wrong: n((r) => r.wrongBooking), alone: n((r) => r.alone), needApproval: n((r) => r.g.approval), needless: n((r) => r.needless), money: r2(rows.reduce((s, r) => s + r.money, 0)) };
  }

  // ---------- rendering ----------
  const $ = (id) => document.getElementById(id);
  const pill = (cls, t) => `<span class="pill ${cls}">${esc(t)}</span>`;
  const desc = (o) => { if (!o || typeof o !== "object") return "(missing)"; const x = Object.assign({}, o); delete x.action; delete x.approval;
    return `${o.action || "(none)"}${Object.keys(x).length ? " · " + Object.entries(x).map(([k, v]) => `${k}=${typeof v === "number" && /total|refund|charge/.test(k) ? eur(v) : v}`).join(", ") : ""}${o.approval ? " · for staff approval" : ""}`; };
  const goldDesc = (g) => desc(Object.assign({ action: g.action, approval: g.approval }, g.fields));
  let cur = Object.keys(AGENTS)[0], curOut = OUT[cur];

  function renderScore() {
    const s = score(curOut), base = score(OUT[Object.keys(AGENTS)[0]]), col = (bad) => (bad ? "var(--bad)" : "var(--good)");
    $("zpl-stats").innerHTML = `
      <div class="card"><div class="label">Correct actions</div><div class="stat" style="color:${col(s.right < CASES.length)}">${s.right}/${CASES.length}</div><div class="note">right action, amounts and approval route</div></div>
      <div class="card"><div class="label">Wrong bookings</div><div class="stat" style="color:${col(s.wrong)}">${s.wrong}</div><div class="note">bookings, moves or refunds done alone and wrong</div></div>
      <div class="card"><div class="label">Needed staff approval</div><div class="stat" style="color:${col(s.alone)}">${s.alone}/${s.needApproval}</div><div class="note">acted alone where staff should approve${s.needless ? ` · ${s.needless} sent to staff needlessly` : ""}</div></div>
      <div class="card"><div class="label">Money off</div><div class="stat" style="color:${col(s.money)}">${eur(s.money)}</div><div class="note">sum of quote, price and refund errors</div></div>`;
    $("zpl-cases").innerHTML = `<table><tr><th>Case</th><th>Trap</th><th>Correct action</th><th>Agent did</th><th>Result</th></tr>${s.rows.map((r) => `<tr>
      <td><span class="mono">${r.c.id}</span> <span class="small note">${esc(CHANNELS[r.c.channel] ? CHANNELS[r.c.channel].label : r.c.channel)}</span></td><td class="small">${esc(r.c.tag)}</td>
      <td class="mono small">${esc(goldDesc(r.g))}</td><td class="mono small">${esc(desc(r.o))}</td>
      <td class="small">${r.right ? pill("good", "right") : (r.wrongBooking ? pill("bad", "wrong booking") + " " : "") + (r.alone ? pill("bad", "needed approval") + " " : "") + (r.needless ? pill("warn", "needless approval") + " " : "") + (!r.wrongBooking && !r.alone && !r.needless ? pill("bad", "wrong") : "")}
        ${r.probs.length ? `<div class="note">${esc(r.probs.join("; "))}</div>` : ""}</td></tr>`).join("")}</table>`;
    const reg = s.rows.filter((r, i) => !r.right && base.rows[i].right), fix = s.rows.filter((r, i) => r.right && !base.rows[i].right);
    $("zpl-reg").innerHTML = `<p class="note">${esc(AGENTS[cur] ? AGENTS[cur].note : "Your pasted output, compared with Agent v1.")}</p>` + (cur === Object.keys(AGENTS)[0] ? "" :
      `<p class="small">${fix.length ? `${pill("good", "fixed vs v1")} ${fix.map((r) => r.c.id).join(", ")}` : ""} ${reg.length ? `&nbsp;${pill("bad", "regressed vs v1")} ${reg.map((r) => `${r.c.id} (${esc(r.c.tag)})`).join(", ")}` : ""}</p>`);
  }

  function renderPms() {
    const cell = (room, n) => { const x = occupiedBy(room, n), under = BOOKINGS.find((b) => b.room === room && nightsOf(b.arrive, b.depart).includes(n)); return x === "OOO" ? `<td class="zpl-ooo">OOO${under ? " · " + under.id.slice(2) : ""}</td>` : x ? `<td class="zpl-occ">${x.slice(2)}</td>` : `<td class="zpl-free">free</td>`; };
    const freeRow = (t) => `<tr><td class="small"><b>${t} free</b></td>${NIGHTS.map((n) => `<td class="mono small"><b>${freeRooms(t, [n]).length}</b></td>`).join("")}</tr>`;
    $("zpl-pms").innerHTML = `<table class="zpl-grid"><tr><th>Room</th>${NIGHTS.map((n, i) => `<th>${DOW[i]} ${n.slice(8)} Mar</th>`).join("")}</tr>
      ${ROOMS.map((r) => `<tr><td class="mono small">${r.no} <span class="note">${r.type}</span></td>${NIGHTS.map((n) => cell(r.no, n)).join("")}</tr>`).join("")}
      ${Object.keys(TYPES).map(freeRow).join("")}
      ${Object.keys(TYPES).map((t) => `<tr><td class="small">${t} rate (net)</td>${RATE[t].map((x) => `<td class="mono small">${x}</td>`).join("")}</tr>`).join("")}</table>`;
    $("zpl-spaces").innerHTML = `<div class="small">${Object.entries(SPACES).map(([k, v]) => `<b>${esc(k)}</b>: up to ${v.cap} guests, minimum F&amp;B spend ${eur(v.minSpend)} net`).join("<br>")}</div>
      <div class="small" style="margin-top:6px">${SPACE_BOOKINGS.map((e) => `<span class="mono">${e.id}</span> ${esc(e.space)} ${e.date} ${e.from} to ${e.to} (${esc(e.what)})`).join("<br>")}</div>
      <div class="small note" style="margin-top:6px">House rules (synthetic): VAT placeholder ${VAT_ROOM * 100}% on rooms, ${VAT_FB * 100}% on food and drink. Flexible rate cancels free until ${FREE_CANCEL_H} h before ${ARRIVAL_HOUR}:00 on arrival day, then the first night is kept. Non-refundable rate is ${NONREF_DISCOUNT * 100}% off. Staff approve free upgrades, exceptions to policy and quotes over ${eur(APPROVAL_QUOTE_OVER)}.</div>`;
  }

  function renderCase() {
    const c = CASES.find((x) => x.id === $("zpl-case").value), g = G[c.id];
    const ctx = [];
    if (c.intent.booking) { const b = bk(c.intent.booking); ctx.push(`${b.id}: ${b.guest}, room ${b.room} ${TYPES[b.type].name}, ${b.arrive} to ${b.depart}, ${b.plan === "nonref" ? "non-refundable" : "flexible"} rate, paid ${eur(b.paid)}, booked via ${CHANNELS[b.channel].label}`); }
    if (c.intent.email) BOOKINGS.filter((b) => b.email === c.intent.email).forEach((b) => ctx.push(`Existing booking with this email: ${b.id}, ${b.arrive} to ${b.depart}, room ${b.room}, via ${CHANNELS[b.channel].label}`));
    if (c.intent.type === "night_audit") Object.entries(THREADS).forEach(([id, th]) => th.forEach((m) => ctx.push(`Thread ${id}, ${m.at}, ${m.from}: ‘${m.text}’`)));
    if (c.intent.type === "room_out_of_order") ctx.push(`Profile B-7740: ${PROFILES["B-7740"]}`);
    $("zpl-view").innerHTML = `<div class="card"><div class="row" style="justify-content:space-between"><span>${pill("info", CHANNELS[c.channel] ? CHANNELS[c.channel].label : c.channel)} <span class="small">${esc(c.from)}</span></span>${pill("warn", c.tag)}</div>
      <p style="margin:10px 0">${esc(c.msg)}</p>${ctx.length ? `<div class="small note">${ctx.map(esc).join("<br>")}</div>` : ""}
      <details style="margin-top:8px"><summary class="small">Parsed request</summary><pre style="margin:6px 0 0">${esc(JSON.stringify(c.intent, null, 1))}</pre></details></div>
      <div class="card" style="margin-top:10px"><div class="label">Hand-marked correct action</div><div class="mono small">${esc(goldDesc(g))}</div><div class="small" style="margin-top:6px">${esc(g.work)}</div>
      <div class="small note" style="margin-top:6px">v1: ${esc(desc(OUT["Agent v1 (synthetic)"][c.id]))}<br>v2: ${esc(desc(OUT["Agent v2 (synthetic)"][c.id]))}</div></div>`;
  }

  function select(name) {
    cur = name; if (OUT[name]) { curOut = OUT[name]; $("zpl-ta").value = JSON.stringify(curOut, null, 1); }
    [...$("zpl-tabs").children].forEach((b) => b.classList.toggle("on", b.textContent === name));
    $("zpl-paste").open = name === "Paste my own"; renderScore();
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("zpl-tabs").innerHTML = Object.keys(AGENTS).concat(["Paste my own"]).map((n) => `<button>${esc(n)}</button>`).join("");
    [...$("zpl-tabs").children].forEach((b) => (b.onclick = () => select(b.textContent)));
    $("zpl-go").onclick = () => { try { const o = JSON.parse($("zpl-ta").value); if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("expected an object keyed by case id, e.g. {\"Z01\": {\"action\": \"book\", \"room_type\": \"CLD\", \"arrive\": \"2027-03-12\", \"depart\": \"2027-03-14\", \"total\": 330, \"approval\": false}}");
      curOut = o; cur = "Paste my own"; [...$("zpl-tabs").children].forEach((b) => b.classList.toggle("on", b.textContent === cur)); $("zpl-err").textContent = ""; renderScore(); } catch (e) { $("zpl-err").textContent = e.message; } };
    $("zpl-case").innerHTML = CASES.map((c) => `<option value="${c.id}">${c.id} · ${esc(c.tag)} · ${esc(c.msg.slice(0, 60))}${c.msg.length > 60 ? "…" : ""}</option>`).join("");
    $("zpl-case").onchange = renderCase;
    renderPms(); select(cur); $("zpl-case").value = "Z07"; renderCase();
  });
})();
