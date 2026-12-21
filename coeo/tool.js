/* Event registration and check-in test set (demo). Three invented events: a two-day hybrid conference with a capped
   main hall, an online webinar and an on-site seminar. The logs hold registrations, tickets, a waitlist, cancellations,
   door scans, stream joins, programme items, encoder recordings in UTC, remote speakers in other time zones and
   reminder runs. Traps are planted on purpose: one person registered twice (work and private address), two different
   people with the same name, a ticket scanned twice from a shared screenshot, a guest leaving and coming back, a ticket
   cancelled after the door list was synced, ticket holders in the room also watching the stream, a recording started
   a few minutes early, speaker slots in the week when Europe and the US are on different summer time, a burst of six
   cancellations hitting the waitlist at once, and reminders around cancellations. The webinar and the seminar are clean
   events that should pass. Correct outcomes come from the hand-marked scans and recordings and from each registrant's
   true identity; each platform version computes its own outputs from the logs and is scored on wrong admissions,
   wrong counts, messages sent in error and wrong programme data. Time-zone rules for Stockholm, New York and Kolkata
   are the real ones. All people, organisations, events and figures are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const $ = (id) => document.getElementById(id);
  const R = rng(7031);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const pad = (n) => String(n).padStart(2, "0");
  // Times are minutes since 1970 on a naive clock; the zone is said where it matters.
  const M = (s) => { const [d, t] = s.split(" "); const [y, mo, da] = d.split("-").map(Number); const [h, mi] = t.split(":").map(Number); return Date.UTC(y, mo - 1, da, h, mi) / 60000; };
  const S = (m) => { const d = new Date(m * 60000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
  const HM = (m) => S(m).slice(11);
  const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

  // ---------- Real time-zone rules (minutes east of UTC) ----------
  const lastSunday = (y, m) => { const d = new Date(Date.UTC(y, m, 0)); return d.getUTCDate() - d.getUTCDay(); }; // m = 1..12
  const nthSunday = (y, m, n) => { const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); return 1 + ((7 - first) % 7) + 7 * (n - 1); };
  const euDst = (u) => { const y = new Date(u * 60000).getUTCFullYear(); return u >= Date.UTC(y, 2, lastSunday(y, 3), 1) / 60000 && u < Date.UTC(y, 9, lastSunday(y, 10), 1) / 60000; };
  const usDst = (u) => { const y = new Date(u * 60000).getUTCFullYear(); return u >= Date.UTC(y, 2, nthSunday(y, 3, 2), 7) / 60000 && u < Date.UTC(y, 10, nthSunday(y, 11, 1), 6) / 60000; };
  const ZONE = { sto: { name: "Stockholm", off: (u) => (euDst(u) ? 120 : 60) }, nyc: { name: "New York", off: (u) => (usDst(u) ? -240 : -300) }, ccu: { name: "Kolkata", off: () => 330 } };
  const SPK_MODES = {
    fixed: { sto: () => 60, nyc: () => -300, ccu: () => 330 }, // standard offsets all year
    euAll: { sto: ZONE.sto.off, nyc: (u) => -300 + (euDst(u) ? 60 : 0), ccu: () => 330 }, // European summer-time dates applied to every zone
    rules: { sto: ZONE.sto.off, nyc: ZONE.nyc.off, ccu: ZONE.ccu.off },
  };
  const toUtc = (offFn, local) => { let u = local - offFn(local - 60); return local - offFn(u); };

  // ---------- Invented people and organisations ----------
  const FIRST = ["Alva", "Oskar", "Freja", "Elis", "Tilde", "Hugo", "Ines", "Vilgot", "Siri", "Malte", "Edda", "Ruben", "Lova", "Ivar", "Saga", "Nils", "Wilma", "Arvid", "Juni", "Teo", "Majken", "Loke", "Ebba", "Sixten", "Greta", "Folke", "Ylva", "Otto", "Nova", "Abbe"];
  const LAST = ["Kvistborn", "Sandlöv", "Mossvik", "Granåker", "Ljungbro", "Brisholm", "Vassmark", "Tornlid", "Ekvald", "Hällsjö", "Rimstad", "Ulvsby", "Krokbäck", "Stenvall", "Fjärdmo", "Alnebo", "Björkrot", "Djupsund", "Gärdvik", "Hagelmo", "Isbrant", "Kalvnäs", "Lövsta", "Myrbo", "Norrkvist", "Ormvik", "Rävlund", "Snäckmo", "Tjärnberg", "Vindmo"];
  const ORGS = ["Brisvik Planning", "Tornlid Data", "Vassmark Consulting", "Ekvald & Rimstad", "Kalvnäs Studio", "Alnebo Analytics", "Djupsund Labs", "Hagelmo Trust", "Myrbo Works", "Ormvik Partners"];
  const used = new Set(["mira odmarck", "jonas fjallmo"]);
  const newName = () => { for (;;) { const n = `${pick(FIRST)} ${pick(LAST)}`; if (!used.has(norm(n))) { used.add(norm(n)); return n; } } };
  const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  // ---------- Events, programme and logs ----------
  const EV = {
    E1: { name: "Brisvik Planning Days 2027", kind: "hybrid", cap: 120, start: M("2027-03-18 09:00"), remind: M("2027-03-17 08:00"), waitClose: M("2027-03-17 09:00"), doorSync: M("2027-03-18 07:00") },
    E2: { name: "Kvistborn member webinar", kind: "online", cap: null, start: M("2027-04-15 16:00"), remind: M("2027-04-14 16:00") },
    E3: { name: "Älvkrans trade breakfast", kind: "on site", cap: 40, start: M("2027-04-22 08:00"), remind: M("2027-04-21 08:00"), doorSync: M("2027-04-22 06:30") },
  };
  const ITEMS = [ // local Stockholm time
    { id: "P1", ev: "E1", title: "Welcome", s: M("2027-03-18 09:00"), e: M("2027-03-18 09:30") },
    { id: "P2", ev: "E1", title: "Keynote panel", s: M("2027-03-18 09:30"), e: M("2027-03-18 10:30") },
    { id: "P3", ev: "E1", title: "Harbour data session", s: M("2027-03-18 11:00"), e: M("2027-03-18 12:00") },
    { id: "P4", ev: "E1", title: "Workshop", s: M("2027-03-18 13:00"), e: M("2027-03-18 14:00") },
    { id: "P5", ev: "E1", title: "Remote talk", s: M("2027-03-18 14:00"), e: M("2027-03-18 14:45"), spk: "nyc" },
    { id: "P6", ev: "E1", title: "Remote talk, day 2", s: M("2027-03-19 10:30"), e: M("2027-03-19 11:15"), spk: "ccu" },
    { id: "W1", ev: "E2", title: "Member update", s: M("2027-04-15 16:00"), e: M("2027-04-15 16:30"), spk: "nyc" },
    { id: "W2", ev: "E2", title: "Q&A", s: M("2027-04-15 16:30"), e: M("2027-04-15 17:00"), spk: "ccu" },
  ];
  const RECS = [ // encoder files, start in UTC; gold item marked by hand
    { id: "REC-1", ev: "E1", u: M("2027-03-18 08:30"), dur: 60, gold: "P2", note: "Keynote, started on time" },
    { id: "REC-3", ev: "E1", u: M("2027-03-18 10:00"), dur: 60, gold: "P3", note: "Harbour data session" },
    { id: "REC-4", ev: "E1", u: M("2027-03-18 12:56"), dur: 49, gold: "P5", note: "Remote talk; record pressed 4 minutes early, during the workshop's last minutes" },
    { id: "REC-W1", ev: "E2", u: M("2027-04-15 14:00"), dur: 30, gold: "W1", note: "Webinar part 1" },
    { id: "REC-W2", ev: "E2", u: M("2027-04-15 14:30"), dur: 30, gold: "W2", note: "Webinar part 2" },
  ];

  const REGS = []; let rid = 1000, tk = 90000;
  function reg(ev, name, org, type, created, o) {
    const id = "R-" + ++rid, priv = o && o.email;
    const r = Object.assign({ id, ev, pid: id, name, org, email: priv || `${slug(name).replace("-", ".")}@${org ? slug(org) : "mail"}.example`, type, created, cancelled: null, wl: null, ticket: null }, o || {});
    if (!r.wl && type === "onsite") r.ticket = "TK-" + ++tk;
    REGS.push(r); return r;
  }
  const day = (d, h0, h1) => M(`2027-${d} ${pad(h0)}:00`) + Math.floor(R() * (h1 - h0) * 60);
  // E1: 120 seats taken, 15 on the waitlist, 60 online.
  const mira = reg("E1", "Mira Ödmarck", "Brisvik Planning", "onsite", M("2027-02-03 10:12"));
  const miraPriv = reg("E1", "Mira Odmarck", "", "online", M("2027-01-20 21:40"), { email: "m.odmarck@mail.example", pid: mira.id });
  const jonasA = reg("E1", "Jonas Fjällmo", "Tornlid Data", "onsite", M("2027-02-05 09:03"));
  const jonasB = reg("E1", "Jonas Fjällmo", "Vassmark Consulting", "onsite", M("2027-02-11 14:27"));
  const onsite = [mira, jonasA, jonasB]; while (onsite.length < 120) onsite.push(reg("E1", newName(), pick(ORGS), "onsite", day("02-" + pad(1 + Math.floor(R() * 27)), 8, 20)));
  const wait = []; for (let i = 1; i <= 15; i++) wait.push(reg("E1", newName(), pick(ORGS), "onsite", M(`2027-03-0${1 + Math.floor((i - 1) / 3)} 10:00`) + i * 7, { wl: i }));
  const online = [miraPriv]; while (online.length < 60) online.push(reg("E1", newName(), R() < 0.3 ? "" : pick(ORGS), "online", day("02-" + pad(1 + Math.floor(R() * 27)), 8, 22)));
  for (let i = 0; i < 3; i++) online[10 + i].cancelled = M("2027-03-01 12:00") + i * 13; // older online cancellations
  const pool = onsite.slice(3);
  const burst = pool.slice(10, 16); burst.forEach((r) => (r.cancelled = M("2027-03-16 10:00"))); // one imported batch
  const lateCancel = pool[20]; lateCancel.cancelled = M("2027-03-16 18:00");
  const morningCancel = pool[30]; morningCancel.cancelled = M("2027-03-18 07:50"); // after the door list was synced at 07:00
  const shared = pool[40], reentry = pool[41];

  // ---------- Waitlist simulation (each platform version runs its own) ----------
  function waitlist(mode) {
    const st = {}; for (const r of REGS) st[r.id] = { on: r.wl ? null : r.created, off: r.cancelled, promoted: null };
    const ev = EV.E1, cancels = REGS.filter((r) => r.ev === "E1" && r.type === "onsite" && !r.wl && r.cancelled).sort((a, b) => a.cancelled - b.cancelled);
    const times = Array.from(new Set(cancels.map((r) => r.cancelled))), queue = wait.slice();
    const activeAt = (t) => REGS.filter((r) => r.ev === "E1" && r.type === "onsite" && st[r.id].on != null && st[r.id].on <= t && (st[r.id].off == null || st[r.id].off > t)).length;
    for (const t of times) {
      if (t >= ev.waitClose) continue;
      const k = cancels.filter((r) => r.cancelled === t).length, free = Math.max(0, ev.cap - activeAt(t));
      // sequential: each cancellation frees one seat and the queue moves once; parallel: k handlers all read the same stale free count
      const n = Math.min(queue.length, mode === "parallel" ? k * free : free);
      for (const w of queue.splice(0, n)) { st[w.id].on = t; st[w.id].promoted = t; if (!w.ticket) w.ticket = "TK-" + (95000 + w.wl); }
    }
    return st;
  }
  let TRUE_WL = waitlist("sequential"); // recomputed below once every event's registrations exist
  const isActive = (st, r, t) => st[r.id].on != null && st[r.id].on <= t && (st[r.id].off == null || st[r.id].off > t);

  // ---------- Door scans (gold decision marked by hand on each scan) ----------
  const SCANS = [];
  const scan = (ev, r, t, door, ok, note) => SCANS.push({ ev, code: r.ticket, t, door, ok, note: note || "", rid: r.id });
  const day1 = REGS.filter((r) => r.ev === "E1" && r.type === "onsite" && isActive(TRUE_WL, r, M("2027-03-18 07:00")) && r !== morningCancel);
  const shows = day1.filter((r) => r === mira || r === jonasA || r === jonasB || r === shared || r === reentry || R() < 0.86);
  for (const r of shows) scan("E1", r, r === reentry ? M("2027-03-18 08:30") : r === shared ? M("2027-03-18 08:41") : M("2027-03-18 08:10") + Math.floor(R() * 75), R() < 0.5 ? "A" : "B", true);
  scan("E1", shared, M("2027-03-18 08:44"), "B", false, "same code 3 minutes later at the other door: a shared screenshot");
  scan("E1", reentry, M("2027-03-18 13:05"), "A", true, "back from lunch: same guest, same door, 4 h 35 min later");
  scan("E1", morningCancel, M("2027-03-18 08:35"), "A", false, "ticket cancelled at 07:50, after the 07:00 door list sync");
  // E3: a clean on-site seminar
  const e3 = []; for (let i = 0; i < 38; i++) e3.push(reg("E3", newName(), pick(ORGS), "onsite", day("04-0" + (1 + Math.floor(R() * 9)), 8, 20)));
  e3[5].cancelled = M("2027-04-15 11:20");
  for (const r of e3.filter((x) => !x.cancelled).slice(0, 33)) scan("E3", r, M("2027-04-22 07:30") + Math.floor(R() * 35), "A", true);
  SCANS.sort((a, b) => a.t - b.t);
  // Stream joins for keynote P2: 44 online registrants, 7 ticket holders in the room on laptops, and Mira's private registration.
  const JOINS = [];
  const onl = online.filter((r) => !r.cancelled && r !== miraPriv); for (const r of onl.slice(0, 44)) JOINS.push({ item: "P2", rid: r.id, t: M("2027-03-18 09:28") + Math.floor(R() * 20) });
  const inRoom = shows.filter((r) => r !== shared && r !== reentry && r !== mira).slice(5, 12); for (const r of inRoom) JOINS.push({ item: "P2", rid: r.id, t: M("2027-03-18 09:35") + Math.floor(R() * 30), inRoom: true });
  JOINS.push({ item: "P2", rid: miraPriv.id, t: M("2027-03-18 09:41"), inRoom: true });
  // E2: a clean webinar, 80 registrations, 2 cancelled a week before, 61 people join one or both parts.
  const e2 = []; for (let i = 0; i < 80; i++) e2.push(reg("E2", newName(), R() < 0.3 ? "" : pick(ORGS), "online", day("03-" + pad(20 + Math.floor(R() * 10)), 8, 22)));
  e2[3].cancelled = M("2027-04-05 09:00"); e2[4].cancelled = M("2027-04-06 15:30");
  for (const r of e2.filter((x) => !x.cancelled).slice(0, 61)) { const both = R() < 0.6; if (both || R() < 0.5) JOINS.push({ item: "W1", rid: r.id, t: M("2027-04-15 15:58") + Math.floor(R() * 6) }); if (both || !JOINS.some((j) => j.rid === r.id)) JOINS.push({ item: "W2", rid: r.id, t: M("2027-04-15 16:29") + Math.floor(R() * 4) }); }
  TRUE_WL = waitlist("sequential");
  const byId = Object.fromEntries(REGS.map((r) => [r.id, r])), byTicket = () => Object.fromEntries(REGS.filter((r) => r.ticket).map((r) => [r.ticket, r]));

  // ---------- Platform versions ----------
  const OPTS = {
    dedupe: ["Merge registrants by", { email: "same email", name: "same name (accents ignored)", nameOrg: "same name and same organisation, blank organisation matches" }],
    list: ["Door list", { synced: "synced at 07:00 on the day", live: "live" }],
    repeat: ["Repeat scan of a code", { admit: "admit", deny: "deny every repeat", window: "deny a repeat within the window" }],
    attend: ["Hybrid attendance counts", { sum: "room plus stream", reg: "unique registrations", person: "unique people after merging" }],
    recTz: ["Recording timestamps", { utcAsLocal: "read as local time", convert: "converted from UTC" }],
    recMatch: ["File a recording under", { start: "the item its start falls in", overlap: "the item it overlaps most" }],
    spk: ["Speaker time zones", { fixed: "standard offsets all year", euAll: "European summer-time dates for every zone", rules: "each zone's own rules" }],
    wait: ["Waitlist on a batch of cancellations", { parallel: "one handler per cancellation, same free-seat count", sequential: "one cancellation at a time" }],
    remList: ["Reminder list", { snapshot: "snapshot taken 48 h before", live: "live at send time" }],
    remUnit: ["Send reminders per", { reg: "registration", person: "person after merging" }],
  };
  const V = {
    v1: { label: "Platform v1", dedupe: "email", list: "synced", repeat: "admit", win: 20, attend: "sum", recTz: "utcAsLocal", recMatch: "start", spk: "fixed", wait: "parallel", remList: "snapshot", remUnit: "reg" },
    v2: { label: "Platform v2", dedupe: "name", list: "live", repeat: "deny", win: 20, attend: "reg", recTz: "convert", recMatch: "start", spk: "euAll", wait: "sequential", remList: "live", remUnit: "person" },
  };
  const OWN = { label: "Your rules", dedupe: "nameOrg", list: "live", repeat: "window", win: 20, attend: "person", recTz: "convert", recMatch: "overlap", spk: "rules", wait: "sequential", remList: "live", remUnit: "person" };

  function groups(mode, ev) { // registration id -> person key, as this version sees it
    const rs = REGS.filter((r) => r.ev === ev), parent = {}; rs.forEach((r) => (parent[r.id] = r.id));
    const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      const same = mode === "email" ? a.email.toLowerCase() === b.email.toLowerCase() : mode === "name" ? norm(a.name) === norm(b.name) : norm(a.name) === norm(b.name) && (!a.org || !b.org || norm(a.org) === norm(b.org));
      if (same) parent[find(a.id)] = find(b.id);
    }
    const g = {}; rs.forEach((r) => (g[r.id] = find(r.id))); return g;
  }
  function run(s) {
    const st = waitlist(s.wait), T = byTicket(), out = { st };
    const G = { E1: groups(s.dedupe, "E1"), E2: groups(s.dedupe, "E2"), E3: groups(s.dedupe, "E3") };
    // scans
    const admitted = {}; out.scans = SCANS.map((sc) => {
      const r = T[sc.code], ev = EV[sc.ev], when = s.list === "synced" ? ev.doorSync : sc.t;
      let ok = !!r && isActive(st, r, when), why = ok ? "valid ticket" : "not on the door list";
      const prev = admitted[sc.code] || [];
      if (ok && prev.length && s.repeat === "deny") { ok = false; why = "repeat scan denied"; }
      if (ok && prev.length && s.repeat === "window" && prev.some((t) => sc.t - t < s.win)) { ok = false; why = `repeat within ${s.win} min denied`; }
      if (ok) admitted[sc.code] = prev.concat(sc.t);
      return { sc, ok, why };
    });
    const inside = (ev, until) => Array.from(new Set(out.scans.filter((x) => x.ok && x.sc.ev === ev && x.sc.t <= until).map((x) => T[x.sc.code].id)));
    const attend = (ev, items, until) => {
      const room = until ? inside(ev, until) : [], stream = Array.from(new Set(JOINS.filter((j) => items.includes(j.item)).map((j) => j.rid)));
      if (s.attend === "sum") return room.length + stream.length;
      if (s.attend === "reg") return new Set(room.concat(stream)).size;
      return new Set(room.concat(stream).map((id) => G[ev][id])).size;
    };
    const activeRegs = (ev, t) => REGS.filter((r) => r.ev === ev && isActive(st, r, t));
    out.counts = {
      K1: new Set(activeRegs("E1", EV.E1.remind).map((r) => G.E1[r.id])).size,
      K2: activeRegs("E1", M("2027-03-16 10:01")).filter((r) => r.type === "onsite").length,
      K3: attend("E1", ["P2"], M("2027-03-18 10:30")),
      K4: attend("E2", ["W1", "W2"], null),
      K5: inside("E3", M("2027-04-22 23:59")).length,
      K6: inside("E1", M("2027-03-18 23:59")).length,
    };
    // recordings
    out.recs = RECS.map((rc) => {
      const loc = s.recTz === "convert" ? rc.u + ZONE.sto.off(rc.u) : rc.u, end = loc + rc.dur, its = ITEMS.filter((i) => i.ev === rc.ev);
      let item = null;
      if (s.recMatch === "start") { const i = its.find((x) => loc >= x.s && loc < x.e); item = i ? i.id : null; }
      else { let best = 0; for (const i of its) { const ov = Math.min(end, i.e) - Math.max(loc, i.s); if (ov > best) { best = ov; item = i.id; } } }
      return { rc, loc, item };
    });
    // speaker slots shown in the speaker's own time
    const Z = SPK_MODES[s.spk];
    out.spk = ITEMS.filter((i) => i.spk).map((i) => { const u = toUtc(Z.sto, i.s); return { i, shown: HM(u + Z[i.spk](u)) }; });
    // messages: waitlist promotions and reminders
    const msgs = [];
    for (const w of wait) if (st[w.id].promoted != null) msgs.push({ kind: "seat", ev: "E1", rid: w.id, t: st[w.id].promoted });
    for (const ev of ["E1", "E2", "E3"]) {
      const t = EV[ev].remind, list = activeRegs(ev, s.remList === "snapshot" ? t - 48 * 60 : t);
      if (s.remUnit === "reg") list.forEach((r) => msgs.push({ kind: "reminder", ev, rid: r.id, t }));
      else { const seen = new Set(); list.forEach((r) => { const g = G[ev][r.id]; if (!seen.has(g)) { seen.add(g); msgs.push({ kind: "reminder", ev, rid: r.id, t }); } }); }
    }
    out.msgs = msgs; out.G = G;
    return out;
  }

  // ---------- Correct outcomes (hand-marked scans and recordings, true identities, true time-zone rules) ----------
  function truth() {
    const st = TRUE_WL, T = byTicket(), g = {};
    g.scans = SCANS.map((sc) => sc.ok);
    const room = (ev, until) => new Set(SCANS.filter((sc) => sc.ok && sc.ev === ev && sc.t <= until).map((sc) => T[sc.code].pid));
    const activeP = (ev, t) => new Set(REGS.filter((r) => r.ev === ev && isActive(st, r, t)).map((r) => r.pid));
    const p2 = room("E1", M("2027-03-18 10:30")); JOINS.filter((j) => j.item === "P2").forEach((j) => p2.add(byId[j.rid].pid));
    g.counts = { K1: activeP("E1", EV.E1.remind).size, K2: REGS.filter((r) => r.ev === "E1" && r.type === "onsite" && isActive(st, r, M("2027-03-16 10:01"))).length, K3: p2.size, K4: new Set(JOINS.filter((j) => j.item[0] === "W").map((j) => byId[j.rid].pid)).size, K5: room("E3", M("2027-04-22 23:59")).size, K6: room("E1", M("2027-03-18 23:59")).size };
    g.recs = RECS.map((r) => r.gold);
    g.spk = ITEMS.filter((i) => i.spk).map((i) => { const u = toUtc(ZONE.sto.off, i.s); return HM(u + ZONE[i.spk].off(u)); });
    g.seat = new Set(wait.filter((w) => st[w.id].promoted != null).map((w) => w.id));
    g.remind = {}; for (const ev of ["E1", "E2", "E3"]) g.remind[ev] = activeP(ev, EV[ev].remind);
    return g;
  }
  const GOLD = truth();

  function score(out) {
    const sc = out.scans.map((x, i) => ({ x, gold: GOLD.scans[i] }));
    const wrongIn = sc.filter((y) => y.x.ok && !y.gold).length, wrongOut = sc.filter((y) => !y.x.ok && y.gold).length;
    const counts = Object.keys(GOLD.counts).filter((k) => out.counts[k] !== GOLD.counts[k]);
    // messages: an error is a message to someone who should not get it, or a second copy to the same person
    let err = 0, missed = 0; const errs = [], miss = [];
    const seats = out.msgs.filter((m) => m.kind === "seat");
    seats.forEach((m) => { if (!GOLD.seat.has(m.rid)) { err++; errs.push(m); } });
    GOLD.seat.forEach((id) => { if (!seats.some((m) => m.rid === id)) { missed++; miss.push({ kind: "seat", ev: "E1", rid: id }); } });
    for (const ev of ["E1", "E2", "E3"]) {
      const got = {}; out.msgs.filter((m) => m.kind === "reminder" && m.ev === ev).forEach((m) => { const p = byId[m.rid].pid; got[p] = (got[p] || 0) + 1; if (!GOLD.remind[ev].has(p) || got[p] > 1) { err++; errs.push(m); } });
      GOLD.remind[ev].forEach((p) => { if (!got[p]) { missed++; miss.push({ kind: "reminder", ev, rid: p }); } });
    }
    const recWrong = out.recs.filter((r, i) => r.item !== GOLD.recs[i]).length, spkWrong = out.spk.filter((r, i) => r.shown !== GOLD.spk[i]).length;
    return { wrongIn, wrongOut, scans: sc.length, counts, err, missed, errs, miss, recWrong, spkWrong };
  }

  // ---------- Cases shown in the table ----------
  const nm = (r) => `${r.name}${r.org ? ", " + r.org : ""}`;
  const scanIdx = (pred) => SCANS.map((s, i) => [s, i]).filter(([s]) => pred(s)).map(([, i]) => i);
  const remindTo = (out, ev, pid) => out.msgs.filter((m) => m.kind === "reminder" && m.ev === ev && byId[m.rid].pid === pid).length;
  const CASES = [
    { id: "C01", stage: "Registration", ev: "E1", title: "Same person, work and private address", sit: `${mira.id} ${mira.email} and ${miraPriv.id} ${miraPriv.email}, spelt with and without Ö, one with a blank organisation`, gold: () => "one person", out: (o) => (o.G.E1[mira.id] === o.G.E1[miraPriv.id] ? "one person" : "two people") },
    { id: "C02", stage: "Registration", ev: "E1", title: "Same name, two different people", sit: `${jonasA.id} ${nm(jonasA)} and ${jonasB.id} ${nm(jonasB)}`, gold: () => "two people", out: (o) => (o.G.E1[jonasA.id] === o.G.E1[jonasB.id] ? "one person" : "two people") },
    { id: "K1", stage: "Registration", ev: "E1", title: "People registered at the reminder run", sit: "Active registrations on 17 March 08:00, counted per person", gold: () => GOLD.counts.K1, out: (o) => o.counts.K1, count: true },
    { id: "C04", stage: "Check-in", ev: "E1", title: "Ticket shared as a screenshot", sit: `${shared.ticket} scanned at door A 08:41, then at door B 08:44`, idx: scanIdx((s) => s.code === shared.ticket) },
    { id: "C05", stage: "Check-in", ev: "E1", title: "Guest back from lunch", sit: `${reentry.ticket} scanned at door A 08:30 and again at 13:05`, idx: scanIdx((s) => s.code === reentry.ticket) },
    { id: "C06", stage: "Check-in", ev: "E1", title: "Cancelled after the door list sync", sit: `${morningCancel.ticket} cancelled 07:50, scanned 08:35; the door list was synced at 07:00`, idx: scanIdx((s) => s.code === morningCancel.ticket) },
    { id: "K6", stage: "Check-in", ev: "E1", title: "Tickets checked in on day 1", sit: "Unique ticket holders let in on 18 March", gold: () => GOLD.counts.K6, out: (o) => o.counts.K6, count: true },
    { id: "K5", stage: "Check-in", ev: "E3", title: "Seminar check-ins (clean event)", sit: "33 single scans at one door, no repeats, no late cancellations", gold: () => GOLD.counts.K5, out: (o) => o.counts.K5, count: true },
    { id: "K3", stage: "Hybrid", ev: "E1", title: "Keynote audience, room plus stream", sit: `${inRoom.length} ticket holders in the room also opened the stream; Mira joined on her private registration`, gold: () => GOLD.counts.K3, out: (o) => o.counts.K3, count: true },
    { id: "K4", stage: "Hybrid", ev: "E2", title: "Webinar audience (clean event)", sit: "Online only; many joined both parts", gold: () => GOLD.counts.K4, out: (o) => o.counts.K4, count: true },
    ...RECS.map((rc, i) => ({ id: rc.id, stage: "Programme", ev: rc.ev, title: `Recording ${rc.id}`, sit: `${rc.note}; encoder start ${HM(rc.u)} UTC, ${rc.dur} min`, gold: () => GOLD.recs[i], out: (o) => o.recs[i].item || "not filed", rec: i })),
    ...ITEMS.filter((i) => i.spk).map((it, k) => ({ id: `T-${it.id}`, stage: "Programme", ev: it.ev, title: `Remote speaker in ${ZONE[it.spk].name}`, sit: `${it.id} ${it.title}: ${S(it.s)} Stockholm time, shown to the speaker in their own time`, gold: () => GOLD.spk[k], out: (o) => o.spk[k].shown, spk: k })),
    { id: "K2", stage: "Messages", ev: "E1", title: "Waitlist after six cancellations at once", sit: "Batch import of 6 cancellations on 16 March 10:00; cap 120, 15 waiting", gold: () => `${GOLD.counts.K2} seats taken, ${GOLD.seat.size} seat offers in total`, out: (o) => `${o.counts.K2} seats taken, ${o.msgs.filter((m) => m.kind === "seat").length} seat offers in total`, count: true, ok: (o) => o.counts.K2 === GOLD.counts.K2 && o.msgs.filter((m) => m.kind === "seat").every((m) => GOLD.seat.has(m.rid)) && o.msgs.filter((m) => m.kind === "seat").length === GOLD.seat.size },
    { id: "C19", stage: "Messages", ev: "E1", title: "Reminders around cancellations", sit: `7 guests cancelled between the 48 h snapshot and the reminder run; 7 were promoted from the waitlist in between`, gold: () => "0 to cancelled guests, 7 to promoted guests", out: (o) => `${[...burst, lateCancel].filter((r) => remindTo(o, "E1", r.pid)).length} to cancelled guests, ${wait.filter((w) => GOLD.seat.has(w.id) && remindTo(o, "E1", w.pid)).length} to promoted guests` },
    { id: "C20", stage: "Messages", ev: "E1", title: "Reminders to Mira and the two Jonas", sit: "One person with two registrations; two people with one name", gold: () => "Mira 1, Jonas (Tornlid) 1, Jonas (Vassmark) 1", out: (o) => `Mira ${remindTo(o, "E1", mira.pid)}, Jonas (Tornlid) ${remindTo(o, "E1", jonasA.pid)}, Jonas (Vassmark) ${remindTo(o, "E1", jonasB.pid)}` },
    { id: "C21", stage: "Messages", ev: "E2", title: "Webinar reminders (clean event)", sit: "2 cancellations a week before; no shared names", gold: () => `${GOLD.remind.E2.size} reminders`, out: (o) => `${o.msgs.filter((m) => m.kind === "reminder" && m.ev === "E2").length} reminders`, ok: (o) => o.msgs.filter((m) => m.kind === "reminder" && m.ev === "E2").length === GOLD.remind.E2.size && o.msgs.filter((m) => m.kind === "reminder" && m.ev === "E2").every((m) => GOLD.remind.E2.has(byId[m.rid].pid)) },
    { id: "C22", stage: "Messages", ev: "E3", title: "Seminar reminders (clean event)", sit: "1 cancellation a week before", gold: () => `${GOLD.remind.E3.size} reminders`, out: (o) => `${o.msgs.filter((m) => m.kind === "reminder" && m.ev === "E3").length} reminders`, ok: (o) => o.msgs.filter((m) => m.kind === "reminder" && m.ev === "E3").length === GOLD.remind.E3.size && o.msgs.filter((m) => m.kind === "reminder" && m.ev === "E3").every((m) => GOLD.remind.E3.has(byId[m.rid].pid)) },
  ];
  for (const c of CASES) if (c.idx) { c.gold = () => c.idx.map((i) => (GOLD.scans[i] ? "admit" : "deny")).join(", "); c.out = (o) => c.idx.map((i) => (o.scans[i].ok ? "admit" : "deny")).join(", "); }
  const caseOk = (c, o) => (c.ok ? c.ok(o) : String(c.out(o)) === String(c.gold()));

  // ---------- UI ----------
  let current = "v1", sel = "C04";
  const settings = () => (current === "own" ? OWN : V[current]);
  function renderOpts() {
    const s = settings(), el = $("coe-opts");
    if (current !== "own") { el.innerHTML = `<div class="small">${Object.entries(OPTS).map(([k, [lab, ch]]) => `<span class="pill info" style="margin:2px">${esc(lab)}: ${esc(ch[s[k]])}${k === "repeat" && s[k] === "window" ? ` (${s.win} min)` : ""}</span>`).join(" ")}</div>`; return; }
    el.innerHTML = `<div class="grid2" style="gap:8px 16px">${Object.entries(OPTS).map(([k, [lab, ch]]) => `<label class="small">${esc(lab)}<select data-k="${k}">${Object.entries(ch).map(([v, t]) => `<option value="${v}" ${s[k] === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`).join("")}<label class="small">Repeat window, minutes<input type="number" id="coe-win" min="1" max="600" value="${s.win}"></label></div>`;
    el.querySelectorAll("select").forEach((x) => (x.onchange = () => { OWN[x.dataset.k] = x.value; renderResults(); }));
    $("coe-win").oninput = () => { const v = parseInt($("coe-win").value, 10); if (v > 0) { OWN.win = v; renderResults(); } };
  }
  function renderResults() {
    const o = run(settings()), S0 = score(o);
    $("coe-stats").innerHTML = [
      ["Wrong admissions", S0.wrongIn + S0.wrongOut, `${S0.wrongIn} let in wrongly, ${S0.wrongOut} turned away wrongly, of ${S0.scans} scans`],
      ["Wrong counts", `${S0.counts.length}<small> / ${Object.keys(GOLD.counts).length}</small>`, S0.counts.length ? `off: ${S0.counts.join(", ")}` : "every count right"],
      ["Messages sent in error", S0.err, `${S0.missed} messages that should have gone out did not`],
      ["Wrong programme data", S0.recWrong + S0.spkWrong, `${S0.recWrong} of ${RECS.length} recordings misfiled, ${S0.spkWrong} of ${GOLD.spk.length} speaker times wrong`],
    ].map(([l, v, n]) => `<div class="card"><div class="label">${l}</div><div class="stat">${v}</div><div class="small note">${esc(n)}</div></div>`).join("");
    let stage = "";
    $("coe-table").innerHTML = `<tr><th>Case</th><th>Event</th><th>Situation</th><th>Hand-marked outcome</th><th>${esc(settings().label)}</th><th></th></tr>` + CASES.map((c) => {
      const ok = caseOk(c, o), head = c.stage !== stage ? `<tr><td colspan="6" class="label" style="padding-top:14px">${esc((stage = c.stage))}</td></tr>` : "";
      return head + `<tr data-id="${c.id}" style="cursor:pointer;${c.id === sel ? "background:var(--accent-soft)" : ""}"><td class="mono small">${c.id}</td><td class="small">${c.ev}</td><td><b>${esc(c.title)}</b><div class="small note">${esc(c.sit)}</div></td><td class="small">${esc(c.gold())}</td><td class="small">${esc(c.out(o))}</td><td>${ok ? '<span class="pill good">right</span>' : '<span class="pill bad">wrong</span>'}</td></tr>`;
    }).join("");
    $("coe-table").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; renderResults(); }));
    renderDetail(CASES.find((c) => c.id === sel), o, S0);
  }
  function timeline(o) { // programme items of day 1 against the recordings, at their true local time
    const t0 = M("2027-03-18 08:45"), t1 = M("2027-03-18 15:00"), W = 640, x = (t) => 10 + ((t - t0) / (t1 - t0)) * (W - 20);
    let g = ITEMS.filter((i) => i.ev === "E1" && i.s < t1).map((i) => `<rect x="${x(i.s)}" y="14" width="${x(i.e) - x(i.s) - 2}" height="26" rx="4" fill="#e8eefe" stroke="#2f5bea"/><text x="${x(i.s) + 4}" y="31" font-size="11" fill="#17181c">${i.id}</text>`).join("");
    o.recs.filter((r) => r.rc.ev === "E1").forEach((r, k) => { const loc = r.rc.u + ZONE.sto.off(r.rc.u), ok = r.item === r.rc.gold; g += `<rect x="${x(loc)}" y="${50 + k * 16}" width="${x(loc + r.rc.dur) - x(loc)}" height="11" rx="3" fill="${ok ? "#1f7a4d" : "#b3261e"}"/><text x="${x(loc + r.rc.dur) + 4}" y="${59 + k * 16}" font-size="11" fill="#5d6170">${r.rc.id} → ${r.item || "not filed"}</text>`; });
    for (let h = 9; h <= 15; h++) { const t = M(`2027-03-18 ${pad(h)}:00`); g += `<text x="${x(t)}" y="10" font-size="10" fill="#5d6170">${pad(h)}:00</text>`; }
    return `<svg viewBox="0 0 ${W} 110" style="width:100%;max-width:${W}px;margin-top:8px" role="img" aria-label="Day 1 programme and recordings">${g}</svg><div class="small note">Bars sit at each recording's true Stockholm time; green is filed under the right item, red is not.</div>`;
  }
  function renderDetail(c, o, S0) {
    let body = "";
    if (c.idx) body = `<table><tr><th>Time</th><th>Door</th><th>Code</th><th>Decision</th><th>Hand mark</th><th>Note</th></tr>${c.idx.map((i) => `<tr><td class="mono small">${HM(SCANS[i].t)}</td><td>${SCANS[i].door}</td><td class="mono small">${SCANS[i].code}</td><td class="small">${o.scans[i].ok ? "admit" : "deny"} (${esc(o.scans[i].why)})</td><td class="small">${GOLD.scans[i] ? "admit" : "deny"}</td><td class="small note">${esc(SCANS[i].note)}</td></tr>`).join("")}</table>`;
    else if (c.rec != null) { const r = o.recs[c.rec]; body = `<div class="small">Encoder start ${HM(r.rc.u)} UTC = ${HM(r.rc.u + ZONE.sto.off(r.rc.u))} Stockholm (UTC+${ZONE.sto.off(r.rc.u) / 60}); this version read it as ${HM(r.loc)} and filed it under <b>${r.item || "nothing"}</b>.</div>` + (r.rc.ev === "E1" ? timeline(o) : ""); }
    else if (c.spk != null) { const it = o.spk[c.spk].i, u = toUtc(ZONE.sto.off, it.s); body = `<div class="small">${S(it.s)} in Stockholm (UTC+${ZONE.sto.off(u) / 60}) is ${S(u)} UTC, which is ${S(u + ZONE[it.spk].off(u))} in ${ZONE[it.spk].name} (UTC${ZONE[it.spk].off(u) >= 0 ? "+" : ""}${ZONE[it.spk].off(u) / 60}). This version shows the speaker <b>${o.spk[c.spk].shown}</b>.</div><div class="small note" style="margin-top:6px">In 2027 the US moves to summer time on 14 March and Europe on 28 March, so for two weeks New York is 5 hours behind Stockholm, not 6.</div>`; }
    else if (c.id === "K2" || c.id === "C19") { body = `<table><tr><th>Waitlist</th><th>Name</th><th>Seat offered (this version)</th><th>Seat offered (correct)</th></tr>${wait.map((w) => `<tr><td>${w.wl}</td><td class="small">${esc(w.name)}</td><td class="small">${o.st[w.id].promoted != null ? S(o.st[w.id].promoted) : "no"}</td><td class="small">${TRUE_WL[w.id].promoted != null ? S(TRUE_WL[w.id].promoted) : "no"}</td></tr>`).join("")}</table><div class="small note" style="margin-top:6px">Cancellations: 6 at 16 March 10:00, 1 at 16 March 18:00, 1 at 18 March 07:50 (after the waitlist closed at 17 March 09:00, so no promotion).</div>`; }
    else if (c.id === "K3") { body = `<div class="small">Correct: ${GOLD.counts.K3} people. Room: ticket holders let in by 10:30. Stream: ${JOINS.filter((j) => j.item === "P2").length} joins, of which ${JOINS.filter((j) => j.item === "P2" && j.inRoom).length} came from people already in the room (${inRoom.map((r) => esc(r.name)).join(", ")}, and Mira on her private registration).</div>`; }
    else body = `<div class="small">${esc(c.sit)}. Correct: <b>${esc(c.gold())}</b>. This version: <b>${esc(c.out(o))}</b>.</div>`;
    const lines = S0.errs.slice(0, 12).map((m) => `${m.kind} ${m.ev} to ${byId[m.rid].name} <${byId[m.rid].email}>`);
    $("coe-detail").innerHTML = `<div class="label">${esc(c.id)} · ${esc(c.title)}</div>${body}${S0.errs.length ? `<div class="label" style="margin-top:14px">Messages sent in error by ${esc(settings().label)} (${S0.err})</div><pre style="white-space:pre-wrap">${esc(lines.join("\n"))}${S0.errs.length > 12 ? `\n… and ${S0.errs.length - 12} more` : ""}</pre>` : ""}`;
  }
  function render() {
    $("coe-tabs").innerHTML = [["v1", V.v1.label], ["v2", V.v2.label], ["own", OWN.label]].map(([k, l]) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${esc(l)}</button>`).join("");
    $("coe-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.k; render(); }));
    renderOpts(); renderResults();
  }
  window.addEventListener("DOMContentLoaded", render);
})();
