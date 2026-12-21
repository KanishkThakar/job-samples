/* Dispatch and route assignment test set (demo). Eight invented dispatch scenarios with drivers, orders, GPS pings
   and driver app events, with hard cases planted on purpose: a driver who goes offline halfway through a multi-stop
   route, two orders that share a pickup but cannot share a vehicle, two that can, a proof of delivery uploaded before
   the vehicle's last GPS ping, an address that geocodes to the wrong side of the city, a cancelled order, and clean
   single-stop deliveries. Each order is marked by hand with the right driver, status history and invoice. A release
   is a set of behaviours (offline handling, shared pickups, event ordering, geocode choice, invoicing); the script
   replays every scenario through it and reports wrong assignments, broken status timelines and billing mismatches.
   Drivers, places, orders and amounts are invented; QLM is an invented currency. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const hm = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  const fmt = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const money = (c) => (c === null || c === undefined ? "none" : (c / 100).toFixed(2) + " QLM");
  const MIN_PER_KM = 2, OFFLINE_MIN = 10, BASE = 600, PER_KM = 120; // 30 km/h on a road grid; service rate in QLM cents
  const ZONE_OF_CODE = { EQ: "East", WB: "West" };
  const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
  const BOTH = ["East", "West"];
  const R1 = (label, x, y, zone) => [{ label, x, y, zone }];

  const CASES = [
    { id: "F1", trap: "clean single-stop delivery", title: "One parcel, one nearby van", at: "08:02", now: "18:00", run: true,
      why: "Nothing unusual. The nearest driver takes it, the events arrive in order, the invoice goes out on completion.",
      drivers: [{ id: "DRV-9201", name: "Ayla Brenn", veh: "van", zones: BOTH, pos: [1, 4], last: "08:01" },
                { id: "DRV-9202", name: "Tobin Mares", veh: "cargo bike", zones: BOTH, pos: [-2, -1], last: "07:58" }],
      orders: [{ id: "ORD-9101", pick: { name: "Depot North", x: 0, y: 4 }, drop: { addr: "22 Lark Lane", code: "EQ4", results: R1("22 Lark Lane, Eastfield", 5, 7, "East") }, win: ["08:30", "09:30"], ready: "08:00" }],
      events: [["ORD-9101", "created", "08:00"], ["ORD-9101", "enroute", "08:06"], ["ORD-9101", "arrived", "08:22"], ["ORD-9101", "completed", "08:24"]],
      expect: { "ORD-9101": { driver: "DRV-9201", tl: ["created", "dispatched", "enroute", "arrived", "completed"], inv: 1560 } } },
    { id: "F2", trap: "clean single-stop delivery", title: "One parcel to the west side", at: "11:15", now: "18:00", run: true,
      why: "Nothing unusual. The closer of two drivers takes it.",
      drivers: [{ id: "DRV-9211", name: "Imre Solt", veh: "van", zones: BOTH, pos: [8, 1], last: "11:14" },
                { id: "DRV-9212", name: "Nadia Pell", veh: "van", zones: BOTH, pos: [3, -4], last: "11:13" }],
      orders: [{ id: "ORD-9111", pick: { name: "Kiln Yard", x: 4, y: -2 }, drop: { addr: "5 Fennel Court", code: "WB2", results: R1("5 Fennel Court, Westbank", -2, -6, "West") }, win: ["11:30", "12:30"], ready: "11:15" }],
      events: [["ORD-9111", "created", "11:10"], ["ORD-9111", "enroute", "11:24"], ["ORD-9111", "arrived", "11:44"], ["ORD-9111", "completed", "11:47"]],
      expect: { "ORD-9111": { driver: "DRV-9212", tl: ["created", "dispatched", "enroute", "arrived", "completed"], inv: 1800 } } },
    { id: "F3", trap: "driver offline mid-route", title: "A four-order route, and the driver goes quiet after stop two", at: "10:40", now: "10:40", run: false,
      why: "DRV-9221 finished two of four orders and has sent no GPS ping for 20 minutes. The two orders not yet started should go to the nearest online driver, and their history should show the handover.",
      drivers: [{ id: "DRV-9221", name: "Mira Holt", veh: "van", zones: BOTH, last: "10:20",
                  track: [{ t: "09:20", x: 3, y: 7 }, { t: "10:00", x: 8, y: 4 }, { t: "10:20", x: 7, y: 4 }] },
                { id: "DRV-9222", name: "Oskar Venn", veh: "van", zones: BOTH, pos: [5, 2], last: "10:38" },
                { id: "DRV-9223", name: "Lumi Tarr", veh: "van", zones: BOTH, pos: [-4, 6], last: "10:39" }],
      pre: { at: "09:00", driver: "DRV-9221" },
      orders: [{ id: "ORD-9131", pick: { name: "Hopwell Florist", x: 2, y: 5 }, drop: { addr: "9 Ash Row", code: "EQ1", results: R1("9 Ash Row, Eastfield", 3, 7, "East") }, win: ["09:00", "12:00"], ready: "08:50" },
               { id: "ORD-9132", pick: { name: "Grainhouse Deli", x: 6, y: 5 }, drop: { addr: "31 Pike Street", code: "EQ2", results: R1("31 Pike Street, Eastfield", 8, 4, "East") }, win: ["09:00", "12:00"], ready: "08:50" },
               { id: "ORD-9133", pick: { name: "Tallow & Wick", x: 6, y: 3 }, drop: { addr: "2 Mill Close", code: "EQ2", results: R1("2 Mill Close, Eastfield", 9, 6, "East") }, win: ["10:00", "13:00"], ready: "09:00" },
               { id: "ORD-9134", pick: { name: "Pebblework Print", x: 7, y: 1 }, drop: { addr: "77 Coil Road", code: "EQ3", results: R1("77 Coil Road, East Quay", 11, 2, "East") }, win: ["10:00", "13:00"], ready: "09:00" }],
      events: [["ORD-9131", "created", "08:50"], ["ORD-9132", "created", "08:50"], ["ORD-9133", "created", "08:50"], ["ORD-9134", "created", "08:52"],
               ["ORD-9131", "enroute", "09:05"], ["ORD-9131", "arrived", "09:18"], ["ORD-9131", "completed", "09:20"],
               ["ORD-9132", "enroute", "09:30"], ["ORD-9132", "arrived", "09:58"], ["ORD-9132", "completed", "10:00"]],
      expect: { "ORD-9131": { driver: "DRV-9221", tl: ["created", "dispatched", "enroute", "arrived", "completed"] },
                "ORD-9132": { driver: "DRV-9221", tl: ["created", "dispatched", "enroute", "arrived", "completed"] },
                "ORD-9133": { driver: "DRV-9222", tl: ["created", "dispatched", "reassigned", "dispatched"] },
                "ORD-9134": { driver: "DRV-9222", tl: ["created", "dispatched", "reassigned", "dispatched"] } } },
    { id: "F4", trap: "shared pickup, windows clash", title: "Two orders from one kitchen, opposite ends of town, same window", at: "09:40", now: "09:40", run: false,
      why: "Both orders leave Kiln Street Kitchen and must arrive between 10:00 and 10:30, one far east and one far south. One vehicle cannot make both windows, so the second order needs a second driver.",
      drivers: [{ id: "DRV-9231", name: "Rhea Dunmore", veh: "van", zones: BOTH, pos: [3, 1], last: "09:39" },
                { id: "DRV-9232", name: "Caspar Lind", veh: "van", zones: BOTH, pos: [5, 3], last: "09:38" }],
      orders: [{ id: "ORD-9141", pick: { name: "Kiln Street Kitchen", x: 2, y: 0 }, drop: { addr: "40 Quarry Row", code: "EQ9", results: R1("40 Quarry Row, East Quay", 14, 0, "East") }, win: ["10:00", "10:30"], ready: "09:45" },
               { id: "ORD-9142", pick: { name: "Kiln Street Kitchen", x: 2, y: 0 }, drop: { addr: "3 Saltmarsh Walk", code: "EQ7", results: R1("3 Saltmarsh Walk, Southmoor", 2, -11, "East") }, win: ["10:00", "10:30"], ready: "09:45" }],
      events: [["ORD-9141", "created", "09:30"], ["ORD-9142", "created", "09:31"]],
      expect: { "ORD-9141": { driver: "DRV-9231", tl: ["created", "dispatched"] }, "ORD-9142": { driver: "DRV-9232", tl: ["created", "dispatched"] } } },
    { id: "F5", trap: "proof of delivery before the last GPS ping", title: "The driver app was offline in a loading bay", at: "09:02", now: "18:00", run: true,
      why: "The app buffered its events. The proof of delivery (signed 09:23) reached the server at 09:44, before the 09:47 GPS ping, and the arrival (09:21) only at 09:52. The history should follow device time, and the order is complete.",
      drivers: [{ id: "DRV-9241", name: "Pim Achter", veh: "van", zones: BOTH, pos: [0, 1], last: "09:01",
                  track: [{ t: "09:10", r: "09:10", x: 3, y: 2 }, { t: "09:21", r: "09:22", x: 6, y: 4 }, { t: "09:30", r: "09:31", x: 6, y: 4 }, { t: "09:40", r: "09:41", x: 4, y: 6 }, { t: "09:47", r: "09:48", x: 2, y: 7 }] },
                { id: "DRV-9242", name: "Juno Krell", veh: "van", zones: BOTH, pos: [8, 8], last: "09:00" }],
      orders: [{ id: "ORD-9151", pick: { name: "Copperline Bakery", x: 1, y: 1 }, drop: { addr: "61 Weir Street", code: "EQ3", results: R1("61 Weir Street, Eastfield", 6, 4, "East") }, win: ["09:15", "10:00"], ready: "09:00" }],
      events: [["ORD-9151", "created", "08:58"], ["ORD-9151", "enroute", "09:05"], ["ORD-9151", "arrived", "09:21", "09:52"], ["ORD-9151", "completed", "09:23", "09:44"]],
      expect: { "ORD-9151": { driver: "DRV-9241", tl: ["created", "dispatched", "enroute", "arrived", "completed"], inv: 1560 } } },
    { id: "F6", trap: "address geocodes to the wrong side", title: "Two streets called Harbour Road", at: "13:05", now: "18:00", run: true,
      why: "The geocoder's first result for 14 Harbour Road is in East Quay, but the postcode WB7 is Westbank. Zones decide which drivers may take it, and distance sets the service rate.",
      drivers: [{ id: "DRV-9251", name: "Edda Rusk", veh: "van", zones: ["East"], pos: [1, 0], last: "13:04" },
                { id: "DRV-9252", name: "Fabian Oduya", veh: "van", zones: ["West"], pos: [-3, 1], last: "13:03" }],
      orders: [{ id: "ORD-9161", pick: { name: "Central Hub", x: -2, y: 0 },
                 drop: { addr: "14 Harbour Road", code: "WB7", results: [{ label: "14 Harbour Road, East Quay", x: 12, y: 2, zone: "East" }, { label: "14 Harbour Road, Westbank", x: -9, y: 3, zone: "West" }] }, win: ["13:30", "14:30"], ready: "13:00" }],
      events: [["ORD-9161", "created", "13:00"], ["ORD-9161", "enroute", "13:08"], ["ORD-9161", "arrived", "13:31"], ["ORD-9161", "completed", "13:33"]],
      expect: { "ORD-9161": { driver: "DRV-9252", tl: ["created", "dispatched", "enroute", "arrived", "completed"], inv: 1800 } } },
    { id: "F7", trap: "cancelled order, invoice drafted", title: "The customer cancels before pickup", at: "14:02", now: "18:00", run: true,
      why: "The order was dispatched at 14:02 and cancelled at 14:10, before pickup. The draft invoice made at dispatch must not go out.",
      drivers: [{ id: "DRV-9261", name: "Sela Moor", veh: "cargo bike", zones: BOTH, pos: [2, 3], last: "14:01" },
                { id: "DRV-9262", name: "Bram Ostler", veh: "van", zones: BOTH, pos: [9, 0], last: "14:00" }],
      orders: [{ id: "ORD-9171", pick: { name: "Elmrow Pharmacy", x: 3, y: 3 }, drop: { addr: "8 Tansy Close", code: "EQ5", results: R1("8 Tansy Close, Eastfield", 7, 5, "East") }, win: ["14:30", "15:30"], ready: "14:00" }],
      events: [["ORD-9171", "created", "14:00"], ["ORD-9171", "cancelled", "14:10"]],
      expect: { "ORD-9171": { driver: "DRV-9261", tl: ["created", "dispatched", "cancelled"], inv: null } } },
    { id: "F8", trap: "shared pickup, windows fit", title: "Two orders from one kitchen to the same neighbourhood", at: "10:30", now: "10:30", run: false,
      why: "Both orders leave Bayleaf Kitchen for nearby streets with the same window. One vehicle makes both with time to spare, so they should ride together.",
      drivers: [{ id: "DRV-9271", name: "Tove Hask", veh: "van", zones: BOTH, pos: [6, 7], last: "10:29" },
                { id: "DRV-9272", name: "Arlo Penn", veh: "van", zones: BOTH, pos: [9, 9], last: "10:28" }],
      orders: [{ id: "ORD-9181", pick: { name: "Bayleaf Kitchen", x: 6, y: 6 }, drop: { addr: "12 Orchard Rise", code: "EQ6", results: R1("12 Orchard Rise, Northgate", 8, 10, "East") }, win: ["11:00", "12:00"], ready: "10:40" },
               { id: "ORD-9182", pick: { name: "Bayleaf Kitchen", x: 6, y: 6 }, drop: { addr: "4 Orchard Mews", code: "EQ6", results: R1("4 Orchard Mews, Northgate", 10, 11, "East") }, win: ["11:00", "12:00"], ready: "10:40" }],
      events: [["ORD-9181", "created", "10:20"], ["ORD-9182", "created", "10:21"]],
      expect: { "ORD-9181": { driver: "DRV-9271", tl: ["created", "dispatched"] }, "ORD-9182": { driver: "DRV-9271", tl: ["created", "dispatched"] } } },
  ];

  const RELEASES = {
    "Release 1": { offline: "keep", batching: "pickup", events: "received", geocode: "first", invoice: "draft" },
    "Release 2": { offline: "reassign", batching: "never", events: "drop_stale", geocode: "postcode", invoice: "completion" },
  };
  const OPTIONS = {
    offline: [["keep", "keep stops on the driver"], ["reassign", "reassign unstarted orders after 10 min without a ping"]],
    batching: [["pickup", "one vehicle per shared pickup"], ["never", "never batch a shared pickup"], ["window", "batch only if every window still holds"]],
    events: [["received", "apply events as they reach the server"], ["drop_stale", "drop events older than the last GPS ping"], ["device", "order events by device time"]],
    geocode: [["first", "take the first geocoder result"], ["postcode", "take the result inside the postcode's zone"]],
    invoice: [["draft", "send every invoice drafted at dispatch"], ["completion", "invoice on completion, void cancelled drafts"]],
  };
  const LABEL = { offline: "Driver offline", batching: "Shared pickups", events: "Event order", geocode: "Geocoding", invoice: "Invoicing" };
  let custom = Object.assign({}, RELEASES["Release 2"]);

  // Replay one scenario through a release.
  function lastPing(d, now) {
    const seen = (d.track || []).filter((p) => hm(p.r || p.t) <= now).sort((a, b) => hm(a.t) - hm(b.t)), p = seen[seen.length - 1];
    return p ? { t: hm(p.t), pos: [p.x, p.y] } : { t: hm(d.last), pos: d.pos };
  }
  function dropPoint(o, cfg) {
    const R = o.drop.results, want = ZONE_OF_CODE[o.drop.code.slice(0, 2)];
    return cfg.geocode === "postcode" ? R.find((r) => r.zone === want) || R[0] : R[0];
  }
  // Drive a route: orders sharing a pickup are collected together, drops visited by window start; arrival may wait for the window.
  function simulate(start, t0, orders, cfg) {
    let t = t0, pos = start; const stops = [];
    const groups = [];
    orders.forEach((o) => { const g = groups.find((x) => x.pick.x === o.pick.x && x.pick.y === o.pick.y); g ? g.list.push(o) : groups.push({ pick: o.pick, list: [o] }); });
    groups.forEach((g) => {
      t += dist(pos, [g.pick.x, g.pick.y]) * MIN_PER_KM; pos = [g.pick.x, g.pick.y];
      t = Math.max(t, ...g.list.map((o) => hm(o.ready)));
      g.list.slice().sort((a, b) => hm(a.win[0]) - hm(b.win[0]) || (a.id < b.id ? -1 : 1)).forEach((o) => {
        const d = dropPoint(o, cfg); t += dist(pos, [d.x, d.y]) * MIN_PER_KM; pos = [d.x, d.y];
        t = Math.max(t, hm(o.win[0])); stops.push({ o: o.id, arr: t, ok: t <= hm(o.win[1]) });
      });
    });
    return { stops, ok: stops.every((s) => s.ok) };
  }
  function run(C, cfg) {
    const now = hm(C.now), at = hm(C.at), drv = {}, notes = [];
    // Driver positions and online state as the dispatcher sees them at dispatch time.
    C.drivers.forEach((d) => { const lp = lastPing(d, at); drv[d.id] = Object.assign({}, d, { lp: lp.t, at: lp.pos, offline: at - lp.t > OFFLINE_MIN }); });
    const assign = {}, items = {}, batch = {};
    C.orders.forEach((o) => (items[o.id] = []));
    C.events.forEach((e, i) => items[e[0]].push({ s: e[1], t: hm(e[2]), r: hm(e[3] || e[2]), app: e[1] !== "created", seq: i }));
    let seq = 1000;
    const push = (oid, s, t, extra) => items[oid].push(Object.assign({ s, t, r: t, app: false, seq: seq++ }, extra || {}));
    const started = (oid) => items[oid].some((x) => x.app);
    function place(list, t0) {
      list.slice().sort((a, b) => hm(a.win[0]) - hm(b.win[0]) || (a.id < b.id ? -1 : 1)).forEach((o) => {
        const zone = dropPoint(o, cfg).zone;
        let cand = Object.values(drv).filter((d) => d.zones.includes(zone) && (cfg.offline === "keep" || !d.offline));
        cand.sort((a, b) => dist(a.at, [o.pick.x, o.pick.y]) - dist(b.at, [o.pick.x, o.pick.y]) || (a.id < b.id ? -1 : 1));
        const holds = (d) => (batch[d.id] || []).some((x) => x.pick.x === o.pick.x && x.pick.y === o.pick.y);
        let pick = null;
        if (cfg.batching === "pickup") pick = cand.find(holds) || cand[0];
        else if (cfg.batching === "never") pick = cand.find((d) => !holds(d));
        else pick = cand.find((d) => simulate(d.at, t0, (batch[d.id] || []).concat([o]), cfg).ok);
        assign[o.id] = pick ? pick.id : null;
        if (pick) { (batch[pick.id] = batch[pick.id] || []).push(o); push(o.id, "dispatched", t0, { driver: pick.id }); }
      });
    }
    if (C.pre) {
      C.orders.forEach((o) => { assign[o.id] = C.pre.driver; push(o.id, "dispatched", hm(C.pre.at), { driver: C.pre.driver }); });
      if (cfg.offline === "reassign") {
        const moved = C.orders.filter((o) => drv[assign[o.id]].offline && !started(o.id));
        moved.forEach((o) => { push(o.id, "reassigned", now); notes.push(`${o.id}: ${assign[o.id]} silent since ${fmt(drv[assign[o.id]].lp)}`); });
        place(moved, now);
      }
    } else place(C.orders, at);
    // Status timelines under the chosen event order.
    const tl = {}, dropped = [];
    C.orders.forEach((o) => {
      const key = cfg.events === "device" ? "t" : "r";
      let xs = items[o.id].slice().sort((a, b) => a[key] - b[key] || a.seq - b.seq);
      if (cfg.events === "drop_stale") {
        const d = drv[assign[o.id]];
        xs = xs.filter((x) => {
          if (!x.app || !d || !d.track) return true;
          const before = d.track.filter((p) => hm(p.r || p.t) <= x.r).map((p) => hm(p.t)), latest = before.length ? Math.max(...before) : -1;
          if (x.t < latest) { dropped.push(`${o.id} ${x.s} (device ${fmt(x.t)}, ping ${fmt(latest)} already in)`); return false; }
          return true;
        });
      }
      tl[o.id] = xs;
    });
    // Invoices, only when the scenario reaches the day's invoice run.
    const inv = {}, kms = {};
    C.orders.forEach((o) => {
      if (!C.run) { inv[o.id] = undefined; return; }
      const d = dropPoint(o, cfg), km = dist([o.pick.x, o.pick.y], [d.x, d.y]), amt = BASE + PER_KM * km;
      const last = tl[o.id].length ? tl[o.id][tl[o.id].length - 1].s : "none", wasDispatched = items[o.id].some((x) => x.s === "dispatched");
      inv[o.id] = cfg.invoice === "draft" ? (wasDispatched ? amt : null) : last === "completed" ? amt : null;
      kms[o.id] = km;
    });
    // Projected arrivals for the routes this release built.
    const plan = {};
    Object.entries(batch).forEach(([id, list]) => { simulate(drv[id].at, C.pre ? now : at, list, cfg).stops.forEach((s) => (plan[s.o] = s)); });
    return { assign, tl, inv, kms, drv, notes, dropped, plan };
  }
  function judge(C, out) {
    return C.orders.map((o) => {
      const E = C.expect[o.id], got = out.tl[o.id].map((x) => x.s);
      const a = out.assign[o.id] === E.driver, t = got.join(">") === E.tl.join(">"), b = !C.run || out.inv[o.id] === E.inv;
      return { o, E, got, a, t, b, ok: a && t && b };
    });
  }
  function scoreAll(cfg) {
    const res = CASES.map((C) => { const out = run(C, cfg), J = judge(C, out); return { C, out, J, ok: J.every((j) => j.ok) }; });
    const n = (k) => res.reduce((s, x) => s + x.J.filter((j) => !j[k]).length, 0);
    return { res, wrongAssign: n("a"), brokenTl: n("t"), billing: n("b"), passed: res.filter((x) => x.ok).length };
  }

  // Rendering.
  let rel = "Release 1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  function map(C, out, cfg) {
    const pts = [];
    C.orders.forEach((o) => { pts.push([o.pick.x, o.pick.y]); o.drop.results.forEach((r) => pts.push([r.x, r.y])); });
    C.drivers.forEach((d) => pts.push(out.drv[d.id].at));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, y0 = Math.min(...ys) - 1, y1 = Math.max(...ys) + 1;
    const W = 230, H = 150, s = Math.min(W / (x1 - x0), H / (y1 - y0)), X = (x) => 6 + (x - x0) * s, Y = (y) => 6 + (y1 - y) * s;
    let g = "";
    C.orders.forEach((o) => {
      const d = dropPoint(o, cfg), dr = out.assign[o.id] ? out.drv[out.assign[o.id]] : null;
      if (dr) g += `<path d="M${X(dr.at[0])},${Y(dr.at[1])} L${X(o.pick.x)},${Y(o.pick.y)} L${X(d.x)},${Y(d.y)}" fill="none" stroke="#2f5bea" stroke-width="1.4" stroke-dasharray="${dr.id === C.expect[o.id].driver ? "0" : "4 3"}"/>`;
      o.drop.results.forEach((r) => (g += `<circle cx="${X(r.x)}" cy="${Y(r.y)}" r="4" fill="${r === d ? "#1f7a4d" : "#fff"}" stroke="#1f7a4d"/>`));
      g += `<rect x="${X(o.pick.x) - 4}" y="${Y(o.pick.y) - 4}" width="8" height="8" fill="#8a5a00"/>`;
    });
    C.drivers.forEach((d) => { const D = out.drv[d.id]; g += `<polygon points="${X(D.at[0])},${Y(D.at[1]) - 6} ${X(D.at[0]) - 5},${Y(D.at[1]) + 4} ${X(D.at[0]) + 5},${Y(D.at[1]) + 4}" fill="${D.offline ? "#b3261e" : "#17181c"}"/><text x="${X(D.at[0]) + 7}" y="${Y(D.at[1]) + 4}" font-size="9" fill="#5d6170">${d.id.slice(4)}</text>`; });
    return `<svg viewBox="0 0 ${W + 12} ${(y1 - y0) * s + 12}" width="100%" style="max-width:260px;background:#fbfaf7;border:1px solid var(--line);border-radius:8px">${g}</svg>
      <div class="note" style="font-size:11.5px">square pickup · circle drop (filled = geocode used) · triangle driver (red = offline) · dashed = not the hand-marked driver</div>`;
  }
  const chip = (s, bad) => `<span class="pill ${bad ? "bad" : "info"}" style="margin:1px">${s}</span>`;
  function render() {
    $("fbq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("fbq-custom").style.display = rel === "Custom" ? "" : "none";
    const cfg = cfgOf(rel), A = scoreAll(cfg), B = scoreAll(RELEASES["Release 1"]);
    const nOrders = CASES.reduce((s, C) => s + C.orders.length, 0);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("fbq-stats").innerHTML = stat(A.wrongAssign, (A.wrongAssign === 1 ? "wrong assignment" : "wrong assignments") + ` <span class="mono">(of ${nOrders} orders)</span>`)
      + stat(A.brokenTl, A.brokenTl === 1 ? "broken status timeline" : "broken status timelines") + stat(A.billing, A.billing === 1 ? "billing mismatch" : "billing mismatches")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">scenarios exactly as marked by hand</div></div>`;
    if (rel === "Release 1") $("fbq-reg").textContent = "Release 1 is the baseline. A scenario passes when every order has the hand-marked driver, the hand-marked status history and, where the invoice run has happened, the hand-marked invoice.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.C.id);
      $("fbq-reg").innerHTML = `Against Release 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(CASES.map((C) => C.trap))];
    $("fbq-traps").innerHTML = `<div class="label">Scenarios passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.C.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:230px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("fbq-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const C = x.C, out = x.out;
      const rows = x.J.map((j) => {
        const o = j.o, d = dropPoint(o, cfg), p = out.plan[o.id];
        const gotTl = j.got.map((s, i) => chip(s, !j.t && j.E.tl[i] !== s)).join("") + (!j.t && j.E.tl.length > j.got.length ? ` <span class="pill bad">missing ${j.E.tl.slice(j.got.length).join(", ")}</span>` : "");
        const inv = C.run ? `<div>${money(j.E.inv)}</div>` : '<div class="note">no invoice run yet</div>';
        const ginv = C.run ? `<div style="color:var(--${j.b ? "ink" : "bad"})">${money(out.inv[o.id])}${out.inv[o.id] ? ` <span class="note">(${out.kms[o.id]} km)</span>` : ""}</div>` : '<div class="note">no invoice run yet</div>';
        return `<tr><td class="mono small">${o.id}<div class="note" style="font-size:12px">${esc(o.pick.name)} to ${esc(o.drop.addr)}, ${o.drop.code} · window ${o.win.join("-")}</div></td>
          <td class="small"><b>${j.E.driver}</b><div>${j.E.tl.map((s) => chip(s)).join("")}</div>${inv}</td>
          <td class="small"><b style="color:var(--${j.a ? "ink" : "bad"})">${out.assign[o.id] || "unassigned"}</b>${p ? ` <span class="note">ETA ${fmt(p.arr)}${p.ok ? "" : `, window closes ${o.win[1]}`}</span>` : ""}<div>${gotTl}</div>${ginv}<div class="note" style="font-size:12px">drop geocoded to ${esc(d.label)}</div></td></tr>`;
      }).join("");
      const evs = C.events.map((e) => `<tr><td class="mono">${e[0]}</td><td>${e[1]}</td><td class="mono">${e[2]}</td><td class="mono">${e[3] || e[2]}</td></tr>`).join("");
      const tracks = C.drivers.filter((d) => d.track).map((d) => `<div class="note" style="font-size:12px">${d.id} GPS: ${d.track.map((p) => `${p.t}${p.r && p.r !== p.t ? ` (in ${p.r})` : ""} at ${p.x},${p.y}`).join(" · ")}</div>`).join("");
      const extra = out.notes.concat(out.dropped.map((s) => "dropped " + s));
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.title)}</b><span><span class="pill info">${C.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "as marked" : "differs"}</span></span></div>
        <div class="small note" style="margin:4px 0 8px">${esc(C.why)}${extra.length ? ` <b style="color:var(--${x.ok ? "ink" : "bad"})">${esc(extra.join("; "))}.</b>` : ""}</div>
        <div class="grid2" style="grid-template-columns:1fr 260px;align-items:start"><div class="tablewrap"><table><thead><tr><th>Order</th><th>Marked by hand</th><th>This release</th></tr></thead><tbody>${rows}</tbody></table></div><div>${map(C, out, cfg)}</div></div>
        <details style="margin-top:6px"><summary class="small">Drivers, GPS pings and driver app events</summary><div class="small" style="margin-top:6px">${C.drivers.map((d) => `${d.id} ${esc(d.name)} (${d.veh}, zones ${d.zones.join("/")}, last ping ${fmt(out.drv[d.id].lp)}${out.drv[d.id].offline ? ", offline" : ""})`).join(" · ")}</div>${tracks}
        <div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>Order</th><th>Event</th><th>Device time</th><th>Reached server</th></tr></thead><tbody>${evs}</tbody></table></div><p class="note" style="margin:4px 0 0">Dispatch at ${C.pre ? C.pre.at + " (route planned earlier), check at " + C.now : C.at}.</p></div></details></div>`;
    }).join("") || '<p class="note">Every scenario matches the hand marks on this release.</p>';
  }
  function renderStatic() {
    $("fbq-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="fbq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("fbq-rules").innerHTML = `<div class="label">Rules the hand marks follow</div><div class="small">An order goes to the nearest online driver whose zone covers the drop. A driver with no GPS ping for over ${OFFLINE_MIN} minutes is offline; orders not yet started move to the nearest online driver and the history shows the handover. Orders sharing a pickup ride together only if every delivery window still holds. Status history follows the time on the device, not the time the event reached the server. The postcode decides between geocoder results. An invoice goes out when an order completes; a cancelled order's draft is voided.</div>
      <p class="note" style="margin:8px 0 0">Distances are road-grid kilometres at ${60 / MIN_PER_KM} km/h. Service rate: ${money(BASE)} plus ${money(PER_KM)} per km, in whole cents, so no rounding is needed. QLM is an invented currency and these are placeholder rules for this demo, not how Fleetbase dispatches or bills.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("fbq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("fbq-filter").onchange = () => { onlyBad = $("fbq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("fbq-c-" + k).onchange = () => { custom[k] = $("fbq-c-" + k).value; render(); }));
    render();
  });
})();
