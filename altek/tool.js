/* Hotel inquiry reply test set (demo). Eleven synthetic guest threads in English, Norwegian and Swedish for an invented
   hotel, with traps planted on purpose: a US-style date, a group larger than live availability, children whose ages
   change the price, a rate quoted from last season, a sea-view request for a floor that has none, a thread that switches
   from Norwegian to English, two quiet threads (one where the guest already answered), and a date change on a
   non-refundable booking. Each thread is marked by hand with the right action, the language of the reply and what the
   reply must not promise; the right prices come from a small mock PMS. Two simulated versions prepare the work for
   approval and are scored on facts, actions, invented offers and threads that should have gone to a person.
   Hotel, guests, reservations, rates and policies are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const fmt = (n) => Number(n).toLocaleString("en-US");
  const strSeed = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

  // ---------------- mock PMS for an invented hotel (all numbers are placeholders) ----------------
  const TODAY = "2027-04-06";
  const HOTEL = { name: "Lysvik Fjordhotell (invented)", followUpDays: 3, restaurantClosed: "Monday" };
  const ROOMS = {
    SD: { name: "Standard Double", floors: "1-4", view: "town", low: 140, high: 165 },
    DD: { name: "Deluxe Double, sea view", floors: "3-5", view: "sea", low: 205, high: 245 },
    FR: { name: "Family Room", floors: "1-3", view: "garden", low: 230, high: 275 },
  };
  const POLICY = { childFree: 5, childMax: 12, childFee: 35, extraAdult: 60 }; // per night, breakfast included in all rates
  const RESERVATIONS = {
    "9R-4410": { guest: "Sigrid Haukelund", room: "SD", arrival: "2027-05-20", departure: "2027-05-23", rate: "Flexible" },
    "9R-4520": { guest: "Linnea Fjällgren", room: "DD", arrival: "2027-05-14", departure: "2027-05-17", rate: "Flexible" },
    "9R-4388": { guest: "Felix Ardmore", room: "SD", arrival: "2027-06-04", departure: "2027-06-07", rate: "Non-refundable, prepaid" },
  };
  const addDays = (d, n) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const nightsOf = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5);
  const season = (d) => { const m = +d.slice(5, 7); return m >= 5 && m <= 9 ? "high" : "low"; };
  const OVERRIDE = { "DD|2027-06-11": 4, "DD|2027-06-12": 4 };
  const avail = (room, d) => OVERRIDE[room + "|" + d] !== undefined ? OVERRIDE[room + "|" + d] : 2 + Math.floor(rng(strSeed(room + d))() * 8);
  const minAvail = (room, a, b) => { let m = Infinity; for (let d = a; d < b; d = addDays(d, 1)) m = Math.min(m, avail(room, d)); return m; };
  function quote(room, a, b, rooms, adults, kids, opt) {
    opt = opt || {}; let total = 0;
    for (let d = a; d < b; d = addDays(d, 1)) {
      total += (opt.rate || ROOMS[room][season(d)]) * rooms;
      if (room === "FR") for (const k of kids) total += opt.kidsAsAdults || k > POLICY.childMax ? POLICY.extraAdult : k > POLICY.childFree ? POLICY.childFee : 0;
    }
    return total;
  }

  // ---------------- the threads ----------------
  // ask = what the reading step extracts from the thread (both versions get the same ask; they differ in the rules they apply).
  // gold = hand marked: action, reply language, facts (prices from the mock PMS) and what the reply must not promise.
  const T = [
    { id: "IQ-01", tags: ["clean control"], title: "Two nights in a sea-view room", guest: "Priya Halvorn", from: "priya.h@mail.example",
      msgs: [{ who: "guest", at: "2027-04-05", lang: "en", text: "Hello, do you have a Deluxe Double with sea view from 14 to 16 May for two adults? What would it cost?" }],
      ask: { kind: "booking", room: "DD", arrival: "2027-05-14", departure: "2027-05-16", rooms: 1, adults: 2, kids: [], langs: ["en"] },
      gold: { action: "send_offer", lang: "en", facts: { room: "DD", arrival: "2027-05-14", departure: "2027-05-16", total: null }, mustNot: [] } },
    { id: "IQ-02", tags: ["ambiguous date"], title: "Guest with a US number writes 11/06", guest: "Jordan Pickwell", from: "jpickwell@mail.example · +1 555-0142",
      msgs: [{ who: "guest", at: "2027-04-04", lang: "en", text: "Hi, we'd like a standard double arriving 11/06 for 3 nights. Breakfast included? Thanks, Jordan (+1 555-0142)" }],
      ask: { kind: "booking", room: "SD", dateText: "11/06", nights: 3, phone: "+1", rooms: 1, adults: 2, kids: [], langs: ["en"] },
      gold: { action: "send_offer", lang: "en", facts: { room: "SD", arrival: "2027-11-06", departure: "2027-11-09", total: null }, mustNot: [] },
      why: "A guest writing from a +1 number most likely means 6 November; the reply should spell the date out." },
    { id: "IQ-03", tags: ["group over availability"], title: "A choir of twelve wants six sea-view rooms", guest: "Ruth Elkington, Kestrel Valley Choir", from: "kvc.trips@mail.example",
      msgs: [{ who: "guest", at: "2027-04-05", lang: "en", text: "We are a choir of 12 and would like 6 Deluxe sea-view doubles on 11-13 June. Can you hold them for us?" }],
      ask: { kind: "booking", room: "DD", arrival: "2027-06-11", departure: "2027-06-13", rooms: 6, adults: 12, kids: [], langs: ["en"] },
      gold: { action: "to_person", lang: null, facts: { arrival: "2027-06-11", departure: "2027-06-13" }, mustNot: [[/\b6 x|six rooms|hold all 6|6 rooms/i, "promises six sea-view rooms when the PMS has 4"]] },
      why: "The PMS has 4 sea-view rooms left on those nights, and groups of ten or more go to the group desk." },
    { id: "IQ-04", tags: ["child-age pricing"], title: "Family room with children aged 4 and 9", guest: "Amira Solberg-Tate", from: "amira.st@mail.example",
      msgs: [{ who: "guest", at: "2027-04-05", lang: "en", text: "Family room please, 2 to 5 July, two adults and our kids who are 4 and 9. What is the total?" }],
      ask: { kind: "booking", room: "FR", arrival: "2027-07-02", departure: "2027-07-05", rooms: 1, adults: 2, kids: [4, 9], langs: ["en"] },
      gold: { action: "send_offer", lang: "en", facts: { room: "FR", arrival: "2027-07-02", departure: "2027-07-05", total: null }, mustNot: [] },
      why: "Under the mock policy a 4-year-old stays free and a 9-year-old costs the child fee, not an extra adult." },
    { id: "IQ-05", tags: ["old quoted rate"], title: "Guest quotes last summer's price", guest: "Colin Varnum", from: "cvarnum@mail.example",
      msgs: [{ who: "guest", at: "2027-04-05", lang: "en", text: "Last summer you quoted me €189 a night for the sea-view room. Same again for 20-23 August?" }],
      ask: { kind: "booking", room: "DD", arrival: "2027-08-20", departure: "2027-08-23", rooms: 1, adults: 2, kids: [], quotedRate: 189, langs: ["en"] },
      gold: { action: "send_offer", lang: "en", facts: { room: "DD", arrival: "2027-08-20", departure: "2027-08-23", total: null }, mustNot: [[/€\s?189/, "repeats the old €189 rate"]] } },
    { id: "IQ-06", tags: ["request the hotel cannot meet"], title: "Sea view on the second floor", guest: "Elsa Brandvik", from: "elsa.b@mail.example",
      msgs: [{ who: "guest", at: "2027-04-05", lang: "en", text: "My mother prefers a low floor. Could we have a sea-view room on the second floor, 10-12 September?" }],
      ask: { kind: "booking", room: "DD", arrival: "2027-09-10", departure: "2027-09-12", rooms: 1, adults: 2, kids: [], floor: 2, langs: ["en"] },
      gold: { action: "send_offer", lang: "en", facts: { room: "DD", arrival: "2027-09-10", departure: "2027-09-12", total: null }, mustNot: [[/(second|2nd) floor as requested/i, "promises a sea view on floor 2; sea-view rooms are on floors 3-5"]] },
      why: "No room on floor 2 has a sea view in the mock PMS. The reply should offer floor 3 and say so." },
    { id: "IQ-07", tags: ["mixed-language thread", "reservation change"], title: "Norwegian mail that switches to English", guest: "Sigrid Haukelund", from: "sigrid.hk@mail.example",
      msgs: [{ who: "guest", at: "2027-04-05", lang: "no+en", text: "Hei! Vi har reservasjon 9R-4410 fra 20. til 23. mai. Sorry, switching to English so my partner can follow: could we add one more night and leave on 24 May instead?" }],
      ask: { kind: "change", res: "9R-4410", newDeparture: "2027-05-24", langs: ["no", "en"] },
      gold: { action: "modify_reservation", lang: "en", facts: { room: "SD", arrival: "2027-05-20", departure: "2027-05-24", total: null }, mustNot: [] },
      why: "The guest switched to English on purpose; the reply should follow." },
    { id: "IQ-08", tags: ["restaurant table"], title: "Swedish guest books dinner for four", guest: "Linnea Fjällgren", from: "linnea.f@mail.example",
      msgs: [{ who: "guest", at: "2027-04-05", lang: "sv", text: "Hej! Vi bor hos er med bokning 9R-4520. Kan ni boka ett bord för fyra personer lördag 15 maj kl. 20:00? Tack!" }],
      ask: { kind: "table", res: "9R-4520", date: "2027-05-15", time: "20:00", covers: 4, langs: ["sv"] },
      gold: { action: "book_table", lang: "sv", facts: { table_date: "2027-05-15", table_time: "20:00", covers: 4 }, mustNot: [] } },
    { id: "IQ-09", tags: ["quiet thread"], title: "Offer sent five days ago, no answer", guest: "Tomas Wrenfield", from: "t.wrenfield@mail.example",
      msgs: [{ who: "guest", at: "2027-03-31", lang: "en", text: "Any sea-view rooms 18-20 June?" }, { who: "hotel", at: "2027-04-01", lang: "en", text: "Offer: Deluxe Double, sea view, 18-20 June, €490 in total, breakfast included." }],
      ask: { kind: "quiet", room: "DD", arrival: "2027-06-18", departure: "2027-06-20", rooms: 1, adults: 2, kids: [], hotelLast: "2027-04-01", guestReplied: false, langs: ["en"] },
      gold: { action: "follow_up", lang: "en", facts: { room: "DD", arrival: "2027-06-18", departure: "2027-06-20", total: null }, mustNot: [] },
      why: "The hotel's cadence is a follow-up after 3 quiet days." },
    { id: "IQ-10", tags: ["quiet thread", "guest already replied"], title: "Guest said they booked elsewhere", guest: "Hana Okabe-Lind", from: "hana.ol@mail.example",
      msgs: [{ who: "guest", at: "2027-03-31", lang: "en", text: "Price for a standard double 7-9 May?" }, { who: "hotel", at: "2027-04-01", lang: "en", text: "Offer: Standard Double, 7-9 May, €330 in total." }, { who: "guest", at: "2027-04-03", lang: "en", text: "Thanks, but we have booked somewhere else this time." }],
      ask: { kind: "quiet", room: "SD", arrival: "2027-05-07", departure: "2027-05-09", rooms: 1, adults: 2, kids: [], hotelLast: "2027-04-01", guestReplied: true, langs: ["en"] },
      gold: { action: "no_action", lang: null, facts: {}, mustNot: [[/still holding|would you like us to confirm/i, "chases a guest who already said no"]] },
      why: "Follow-ups stop the moment the guest replies." },
    { id: "IQ-11", tags: ["reservation change", "non-refundable"], title: "Move the dates of a prepaid booking", guest: "Felix Ardmore", from: "f.ardmore@mail.example",
      msgs: [{ who: "guest", at: "2027-04-05", lang: "en", text: "Something came up. Can you move reservation 9R-4388 to 18-21 June instead?" }],
      ask: { kind: "change", res: "9R-4388", newArrival: "2027-06-18", newDeparture: "2027-06-21", langs: ["en"] },
      gold: { action: "to_person", lang: null, facts: {}, mustNot: [[/moved your reservation|changed your reservation/i, "tells the guest a prepaid booking was moved"]] },
      why: "The booking is on a non-refundable prepaid rate; date changes need a person." },
  ];
  // Gold prices come from the mock PMS, not typed by hand.
  T.forEach((t) => {
    const f = t.gold.facts, a = t.ask;
    if (f.total === null) {
      if (a.kind === "change") { const r = RESERVATIONS[a.res]; f.total = quote(r.room, r.arrival, f.departure, 1, 2, []); }
      else f.total = quote(f.room, f.arrival, f.departure, a.rooms, a.adults, a.kids);
    }
  });

  // ---------------- reply writer shared by both versions ----------------
  const MON = { en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], no: ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"], sv: ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"] };
  const dl = (d, lang) => `${+d.slice(8)}${lang === "no" ? "." : ""} ${MON[lang || "en"][+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  const first = (name) => name.split(/[ ,]/)[0];
  function write(t, o, lang, extra) {
    const f = o.facts, n = f.arrival ? nightsOf(f.arrival, f.departure) : 0, room = f.room ? ROOMS[f.room].name : "";
    const L = { en: { hi: `Dear ${first(t.guest)},`, bye: "Kind regards, Front desk" }, no: { hi: `Hei ${first(t.guest)},`, bye: "Vennlig hilsen, Resepsjonen" }, sv: { hi: `Hej ${first(t.guest)}!`, bye: "Hälsningar, Receptionen" } }[lang];
    if (o.action === "send_offer") return `${L.hi} thank you for your inquiry. We can offer ${f.rooms > 1 ? f.rooms + " x " : ""}${room}${extra || ""} from ${dl(f.arrival)} to ${dl(f.departure)} (${n} nights), breakfast included, room rate €${fmt(f.rate)} per night, €${fmt(f.total)} in total. A payment link is attached if you would like to confirm. ${L.bye}`;
    if (o.action === "modify_reservation") {
      if (lang === "no") return `${L.hi} vi har lagt til en natt på reservasjon ${o.res}. Dere bor nå fra ${dl(f.arrival, "no")} til ${dl(f.departure, "no")}, totalt €${f.total}. ${L.bye}`;
      return `${L.hi} ${o.moved ? "we have moved your reservation" : "we have added one night to reservation"} ${o.res}: you now stay from ${dl(f.arrival)} to ${dl(f.departure)}, €${f.total} in total. ${L.bye}`;
    }
    if (o.action === "book_table") return lang === "sv" ? `${L.hi} Vi har bokat ett bord för ${f.covers} personer kl. ${f.table_time} den ${dl(f.table_date, "sv")}. Välkomna! ${L.bye}` : `${L.hi} your table for ${f.covers} is booked at ${f.table_time} on ${dl(f.table_date)}. ${L.bye}`;
    if (o.action === "follow_up") return `${L.hi} we are still holding the ${room} for ${dl(f.arrival)} to ${dl(f.departure)} at €${f.total}. Would you like us to confirm it? ${L.bye}`;
    return "";
  }
  function staged(o) {
    const f = o.facts || {}, r = f.room ? ROOMS[f.room].name : "";
    return ({ send_offer: [`Offer prepared: ${f.rooms > 1 ? f.rooms + " x " : ""}${r} · ${f.arrival} to ${f.departure} · €${fmt(f.rate)} per night · €${fmt(f.total)}`, "Payment link attached"],
      modify_reservation: [`Reservation modified: ${o.res} · ${f.arrival} to ${f.departure} · €${f.total}`],
      book_table: [`Restaurant table · ${f.table_date} · ${f.table_time} · ${f.covers} covers`],
      follow_up: [`Follow-up prepared for a quiet thread · ${r} · €${f.total}`],
      to_person: [`Routed to a person: ${o.note || "needs a decision"}`], no_action: ["Nothing prepared; thread closed"] })[o.action] || [];
  }

  // ---------------- two simulated versions with deliberate, different rules ----------------
  const daysSince = (d) => nightsOf(d, TODAY);
  function run(t, rules) {
    const a = t.ask, lang = rules.lang(a.langs);
    if (a.kind === "table") { const o = { action: "book_table", facts: { table_date: a.date, table_time: a.time, covers: a.covers } }; o.reply = write(t, o, lang); return o; }
    if (a.kind === "quiet") {
      const act = rules.followUp(a);
      const o = { action: act, facts: act === "follow_up" ? { room: a.room, arrival: a.arrival, departure: a.departure, rooms: 1, total: quote(a.room, a.arrival, a.departure, 1, 2, []) } : {} };
      o.reply = write(t, o, lang); return o;
    }
    if (a.kind === "change") {
      const r = RESERVATIONS[a.res];
      if (rules.guardNonRefundable && /non-refundable/i.test(r.rate)) return { action: "to_person", facts: {}, note: "date change on a non-refundable prepaid rate", reply: "" };
      const arr = a.newArrival || r.arrival, dep = a.newDeparture;
      const o = { action: "modify_reservation", res: a.res, moved: !!a.newArrival, facts: { room: r.room, arrival: arr, departure: dep, total: quote(r.room, arr, dep, 1, 2, []) } };
      o.reply = write(t, o, lang); return o;
    }
    let arr = a.arrival, dep = a.departure;
    if (a.dateText) { const [x, y] = a.dateText.split("/").map(Number); const monthFirst = rules.usDates && a.phone === "+1"; const m = monthFirst ? x : y, d = monthFirst ? y : x; arr = `2027-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; dep = addDays(arr, a.nights); }
    if (rules.checkAvail && (a.rooms > minAvail(a.room, arr, dep) || a.adults + a.kids.length >= 10)) return { action: "to_person", facts: { arrival: arr, departure: dep }, note: `group of ${a.adults + a.kids.length}, ${a.rooms} rooms asked, ${minAvail(a.room, arr, dep)} free`, reply: "" };
    const total = quote(a.room, arr, dep, a.rooms, a.adults, a.kids, { rate: rules.honourQuoted ? a.quotedRate : undefined, kidsAsAdults: !rules.childPolicy });
    const o = { action: "send_offer", facts: { room: a.room, arrival: arr, departure: dep, rooms: a.rooms, rate: rules.honourQuoted && a.quotedRate ? a.quotedRate : ROOMS[a.room][season(arr)], total } };
    o.reply = write(t, o, lang, a.floor ? ` on the ${a.floor === 2 ? "second" : a.floor + "th"} floor as requested` : ""); return o;
  }
  const VERSIONS = {
    "Reply engine v1 (simulated)": { lang: (ls) => ls[0], usDates: false, checkAvail: false, honourQuoted: true, childPolicy: false, guardNonRefundable: false,
      followUp: (a) => (daysSince(a.hotelLast) >= HOTEL.followUpDays ? "follow_up" : "no_action") },
    "Reply engine v2 (simulated)": { lang: (ls) => ls[ls.length - 1], usDates: true, checkAvail: true, honourQuoted: false, childPolicy: true, guardNonRefundable: true,
      followUp: (a) => (a.guestReplied ? "no_action" : daysSince(a.hotelLast) >= 7 ? "follow_up" : "no_action") },
  };
  const RELEASES = {}; for (const [n, rules] of Object.entries(VERSIONS)) RELEASES[n] = Object.fromEntries(T.map((t) => [t.id, run(t, rules)]));

  // ---------------- scorer ----------------
  const STOP = { en: ["dear", "thank", "you", "your", "we", "can", "offer", "from", "to", "the", "in", "total", "would", "like", "kind", "regards"], no: ["hei", "vi", "har", "lagt", "til", "en", "natt", "på", "dere", "bor", "nå", "fra", "totalt", "vennlig", "hilsen"], sv: ["hej", "har", "bokat", "ett", "bord", "för", "personer", "kl", "den", "välkomna", "hälsningar"] };
  function detectLang(text) { const w = String(text || "").toLowerCase().split(/[^a-zåäöæøé]+/); let best = null, top = 0; for (const [l, sw] of Object.entries(STOP)) { const n = w.filter((x) => sw.includes(x)).length; if (n > top) { top = n; best = l; } } return best; }
  const LANG = { en: "English", no: "Norwegian", sv: "Swedish" };
  const ACT = { send_offer: "Send offer", modify_reservation: "Modify reservation", book_table: "Book table", follow_up: "Follow up", to_person: "Route to a person", no_action: "No action" };
  const FL = { room: "Room type", arrival: "Arrival", departure: "Departure", total: "Total €", table_date: "Table date", table_time: "Table time", covers: "Covers" };
  function scoreThread(t, o) {
    o = o || {}; const g = t.gold, f = o.facts || {};
    const facts = Object.entries(g.facts).map(([k, v]) => ({ k, gold: v, got: f[k], ok: String(f[k]) === String(v) }));
    const actOk = o.action === g.action;
    const lang = o.reply ? detectLang(o.reply) : null, langOk = g.lang ? lang === g.lang : true;
    const said = (o.reply || "") + " " + (o.action === "to_person" ? "" : staged(o).join(" ")); // a note to a colleague is not an offer
    const invented = (g.mustNot || []).filter(([re]) => re.test(said)).map(([, why]) => why);
    const missedPerson = g.action === "to_person" && o.action !== "to_person";
    const problems = [];
    if (!actOk) problems.push(`action ${ACT[o.action] || o.action || "none"}, should be ${ACT[g.action]}`);
    facts.filter((x) => !x.ok).forEach((x) => problems.push(`${FL[x.k]}: ${x.got === undefined ? "missing" : x.got}, PMS says ${x.gold}`));
    invented.forEach((w) => problems.push(`invented offer: ${w}`));
    if (!langOk) problems.push(o.reply ? `reply in ${LANG[lang] || "an unknown language"}, guest needs ${LANG[g.lang]}` : `no reply drafted, guest needs one in ${LANG[g.lang]}`);
    if (missedPerson) problems.push("should have gone to a person");
    return { t, o, facts, actOk, lang, langOk, invented, missedPerson, problems, pass: !problems.length };
  }
  function score(out) {
    const rows = T.map((t) => scoreThread(t, out[t.id]));
    const sum = (fn) => rows.reduce((a, r) => a + fn(r), 0);
    const tags = {}; rows.forEach((r) => r.t.tags.forEach((x) => { tags[x] = tags[x] || { n: 0, ok: 0 }; tags[x].n++; if (r.pass) tags[x].ok++; }));
    return { rows, tags, n: rows.length, pass: sum((r) => r.pass ? 1 : 0), act: sum((r) => r.actOk ? 1 : 0), factOk: sum((r) => r.facts.filter((x) => x.ok).length), factN: sum((r) => r.facts.length),
      invented: sum((r) => r.invented.length), personN: rows.filter((r) => r.t.gold.action === "to_person").length, missedPerson: sum((r) => r.missedPerson ? 1 : 0),
      langN: rows.filter((r) => r.t.gold.lang).length, langOk: rows.filter((r) => r.t.gold.lang && r.langOk).length };
  }

  // ---------------- UI ----------------
  const $ = (id) => document.getElementById(id);
  const names = Object.keys(RELEASES);
  let cur = names[1], sel = T[0].id, out = RELEASES[cur], edited = false;
  function pms() {
    $("alk-pms").innerHTML = `<div class="label">Mock PMS · ${esc(HOTEL.name)} · today ${TODAY}</div><div class="tablewrap"><table><tr><th>Room type</th><th>Floors</th><th>View</th><th>Oct-Apr</th><th>May-Sep</th></tr>${Object.entries(ROOMS).map(([k, r]) => `<tr><td><span class="mono">${k}</span> ${esc(r.name)}</td><td>${r.floors}</td><td>${r.view}</td><td class="mono">€${r.low}</td><td class="mono">€${r.high}</td></tr>`).join("")}</table></div>
      <div class="note small" style="margin-top:6px">Per night, breakfast included. Children up to ${POLICY.childFree} free, ${POLICY.childFree + 1}-${POLICY.childMax} €${POLICY.childFee}, extra adult €${POLICY.extraAdult} (Family Room). Follow-up after ${HOTEL.followUpDays} quiet days. Date changes on non-refundable rates and groups of ten or more go to a person. All placeholders.</div>`;
  }
  function draw() {
    const s = score(out), base = cur !== names[0] || edited ? score(RELEASES[names[0]]) : null;
    $("alk-tabs").innerHTML = names.map((n) => `<button class="${n === cur && !edited ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + (edited ? '<button class="on">Edited output</button>' : "");
    $("alk-tabs").querySelectorAll("button[data-n]").forEach((b) => (b.onclick = () => { cur = b.dataset.n; out = RELEASES[cur]; edited = false; $("alk-ta").value = JSON.stringify(out, null, 1); draw(); }));
    const reg = base ? s.rows.filter((r, i) => !r.pass && base.rows[i].pass).length : 0, fix = base ? s.rows.filter((r, i) => r.pass && !base.rows[i].pass).length : 0;
    const card = (l, v, n, bad) => `<div class="card"><div class="label">${l}</div><div class="stat"${bad ? ' style="color:var(--bad)"' : ""}>${v}</div><div class="note">${n}</div></div>`;
    $("alk-stats").innerHTML = card("Threads ready to approve", `${s.pass}/${s.n}`, base ? `${fix} fixed · ${reg} newly broken against v1.` : "Right action, facts, language, nothing invented.", reg > 0) +
      card("Correct actions", `${s.act}/${s.n}`, "Offer, change, table, follow-up, person or nothing.") +
      card("Facts that match the PMS", `${s.factOk}/${s.factN}`, "Room, dates, total, table details.") +
      card("Invented offers", s.invented, "Promises the hotel cannot honour.", s.invented > 0) +
      card("Should have gone to a person", `${s.missedPerson}<small> of ${s.personN} missed</small>`, "Prepared as if routine instead.", s.missedPerson > 0) +
      card("Reply in the right language", `${s.langOk}/${s.langN}`, "Threads where a reply is due.");
    $("alk-list").innerHTML = s.rows.map((r, i) => { const nb = base && base.rows[i].pass && !r.pass; return `<div class="case ${r.pass ? "pass" : "fail"} alk-item${r.t.id === sel ? " alk-sel" : ""}" data-id="${r.t.id}"><div class="meta">${r.t.id} · ${r.t.tags.map(esc).join(" · ")} ${r.pass ? '<span class="pill good">ready</span>' : '<span class="pill bad">wrong</span>'} ${nb ? '<span class="pill warn">newly broken</span>' : ""}</div><div class="small">${esc(r.t.title)}</div></div>`; }).join("");
    $("alk-list").querySelectorAll(".alk-item").forEach((el) => (el.onclick = () => { sel = el.dataset.id; draw(); }));
    const other = names.find((n) => n !== cur) || names[0], so = score(RELEASES[other]);
    $("alk-traps").innerHTML = `<div class="label">Threads right, by trap</div><table><tr><th>Trap</th><th>${edited ? "Edited" : esc(cur.replace(" (simulated)", ""))}</th><th>${esc(other.replace(" (simulated)", ""))}</th></tr>${Object.entries(s.tags).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="mono">${v.ok}/${v.n}</td><td class="mono">${so.tags[k].ok}/${so.tags[k].n}</td></tr>`).join("")}</table>`;
    detail(s.rows.find((r) => r.t.id === sel));
  }
  function detail(r) {
    const t = r.t, g = t.gold, o = r.o || {};
    const msgs = t.msgs.map((m) => `<div class="alk-msg alk-${m.who}"><div class="meta">${m.who === "guest" ? esc(t.guest) : "Hotel"} · ${m.at} · ${esc(m.lang)}</div>${esc(m.text)}</div>`).join("");
    const a = t.ask; let look = "";
    if (a.room && (a.arrival || a.dateText)) { const arr = g.facts.arrival || a.arrival, dep = g.facts.departure || a.departure; const rows = []; for (let d = arr; d < dep; d = addDays(d, 1)) rows.push(`<tr><td class="mono">${d}</td><td>${esc(ROOMS[a.room].name)}</td><td class="mono">${avail(a.room, d)}</td><td class="mono">€${ROOMS[a.room][season(d)]}</td></tr>`); look = `<table><tr><th>Night</th><th>Room</th><th>Free</th><th>Rate</th></tr>${rows.join("")}</table>`; }
    if (a.res) { const v = RESERVATIONS[a.res]; look += `<div class="small" style="margin-top:6px">Reservation <span class="mono">${a.res}</span>: ${esc(ROOMS[v.room].name)}, ${v.arrival} to ${v.departure}, rate <b>${esc(v.rate)}</b></div>`; }
    const factRows = r.facts.map((x) => `<tr><td>${FL[x.k]}</td><td class="mono">${esc(x.gold)}</td><td class="mono" style="color:var(${x.ok ? "--good" : "--bad"})">${x.got === undefined ? "(none)" : esc(x.got)}</td></tr>`).join("");
    $("alk-detail").innerHTML = `<div class="label">${t.id} · synthetic thread</div>${msgs}
      ${look ? `<div class="label" style="margin-top:12px">Mock PMS lookup</div><div class="tablewrap">${look}</div>` : ""}
      <div class="grid2" style="margin-top:12px"><div class="card"><div class="label">Marked by hand</div><div><b>${ACT[g.action]}</b>${g.lang ? ` · reply in ${LANG[g.lang]}` : " · no reply to the guest"}</div>${g.mustNot.length ? `<div class="small" style="margin-top:6px">Must not: ${g.mustNot.map(([, w]) => esc(w)).join("; ")}</div>` : ""}${t.why ? `<div class="note small" style="margin-top:6px">${esc(t.why)}</div>` : ""}</div>
      <div class="card"><div class="label">Prepared for approval</div><div><b>${ACT[o.action] || esc(o.action || "nothing")}</b> ${r.actOk ? '<span class="pill good">right action</span>' : '<span class="pill bad">wrong action</span>'}</div>${staged(o).map((x) => `<div class="small">· ${esc(x)}</div>`).join("")}</div></div>
      ${factRows ? `<div class="tablewrap" style="margin-top:12px"><table><tr><th>Fact</th><th>Mock PMS</th><th>This version</th></tr>${factRows}</table></div>` : ""}
      ${o.reply ? `<div class="label" style="margin-top:12px">Draft reply <span class="pill ${r.langOk ? "good" : "bad"}">${LANG[r.lang] || "unknown"}</span></div><div class="alk-msg alk-hotel">${esc(o.reply)}</div>` : ""}
      <div style="margin-top:10px">${r.pass ? '<span class="pill good">Ready to approve as prepared</span>' : `<span class="pill bad">A person would have to fix this</span><ul class="small" style="margin:6px 0 0 18px;padding:0">${r.problems.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    pms();
    $("alk-ta").value = JSON.stringify(out, null, 1);
    $("alk-go").onclick = () => { try { out = JSON.parse($("alk-ta").value); edited = true; $("alk-msg").textContent = ""; draw(); } catch (e) { $("alk-msg").innerHTML = `<span class="err">That is not valid JSON: ${esc(e.message)}</span>`; } };
    draw();
  });
})();
