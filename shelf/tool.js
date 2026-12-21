/* Equipment booking conflict test set (demo). Eight invented equipment rooms with assets, kits, QR labels, booking
   calendars and scans, with hard cases planted on purpose: a kit booked while one of its items is out on its own, a
   kit whose item comes back in time, a booking that crosses the end of summer time, a check-in scanned offline that
   syncs after the next person checked the item out, a weekly booking edited for one week only, a label reprinted
   while the old one is still on the shelf, and plain single bookings. Each case is marked by hand with the right
   booking decisions, availability and custody history. A release is a set of behaviours (kit checks, time zone
   conversion, recurring edits, offline sync, retired labels); the script replays every case and reports double
   bookings, lost custody records and wrong availability. Assets, people and labels are invented. By Kanishk Thakar.
   MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Workspace clock: UTC+2 in summer, UTC+1 after clocks go back at 03:00 local on Sunday 25 October 2026 (the EU rule).
  const SWITCH_LOCAL = "2026-10-25 03:00";
  const wall = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13), +s.slice(14, 16)) / 60000;
  const offsetAt = (s) => (s < SWITCH_LOCAL ? 120 : 60);
  const toUtc = (s, off) => wall(s) - (off === undefined ? offsetAt(s) : off);
  const fromUtc = (m) => { const summer = m < wall(SWITCH_LOCAL) - 120 + 0; const d = new Date((m + (summer ? 120 : 60)) * 60000); return d.toISOString().slice(0, 16).replace("T", " "); };
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const nice = (s) => { const d = new Date(wall(s) * 60000); return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${s.slice(11, 16)}`; };
  const utcLabel = (m) => new Date(m * 60000).toISOString().slice(11, 16) + " UTC";
  const addDays = (s, n) => new Date((wall(s) + n * 1440) * 60000).toISOString().slice(0, 16).replace("T", " ");

  const CASES = [
    { id: "S1", trap: "plain single booking", title: "One camera body for one shoot",
      why: "Nothing unusual. The camera is free, the booking is confirmed, and the check-out and check-in scans make one custody record.",
      assets: [{ id: "CB-9014", name: "Camera body", code: "QR-90141" }],
      bookings: [], requests: [{ id: "BK-9101", who: "Tomas", target: "CB-9014", start: "2026-11-09 10:00", end: "2026-11-09 17:00", made: "2026-11-06 15:00" }],
      scans: [{ kind: "out", code: "QR-90141", who: "Tomas", t: "2026-11-09 10:02" }, { kind: "in", code: "QR-90141", who: "Tomas", t: "2026-11-09 16:40" }],
      queries: [{ at: "2026-11-09 12:00", asset: "CB-9014", kind: "booking" }], view: ["2026-11-09 08:00", "2026-11-09 19:00"],
      expect: { req: { "BK-9101": "confirm" }, custody: { "CB-9014": [["Tomas", "2026-11-09 10:02", "2026-11-09 16:40"]] }, q: ["booked by Tomas"] } },
    { id: "S2", trap: "kit with an item out on its own", title: "An interview kit while its microphone is out",
      why: "Dara booked and checked out MIC-9023 on its own until Thursday 17:00. Ilse then asks for the whole Interview kit on Thursday afternoon. The kit is not complete then, so the booking must be refused and name the microphone.",
      assets: [{ id: "CB-9021", name: "Camera body", code: "QR-90211" }, { id: "LN-9022", name: "Zoom lens", code: "QR-90221" }, { id: "MIC-9023", name: "Shotgun mic", code: "QR-90231" }, { id: "TP-9024", name: "Tripod", code: "QR-90241" }],
      kits: [{ id: "KIT-9031", name: "Interview kit", items: ["CB-9021", "LN-9022", "MIC-9023", "TP-9024"] }],
      bookings: [{ id: "BK-9201", who: "Dara", target: "MIC-9023", start: "2026-11-10 09:00", end: "2026-11-12 17:00" }],
      requests: [{ id: "BK-9202", who: "Ilse", target: "KIT-9031", start: "2026-11-12 14:00", end: "2026-11-12 18:00", made: "2026-11-10 11:00" }],
      scans: [{ kind: "out", code: "QR-90231", who: "Dara", t: "2026-11-10 09:05" }],
      queries: [], view: ["2026-11-10 08:00", "2026-11-12 20:00"],
      expect: { req: { "BK-9202": "refuse" }, custody: { "MIC-9023": [["Dara", "2026-11-10 09:05", null]] }, q: [] } },
    { id: "S3", trap: "daylight saving boundary", title: "A recorder booked across the night the clocks go back",
      why: "Jona has the recorder from Saturday 16:00 to Sunday 12:00 local, across the 03:00 change. Kai asks for Sunday 11:15 to 13:00, which overlaps Jona's last 45 minutes. Lio asks for Sunday 12:00 to 15:00, which starts exactly when Jona's ends.",
      assets: [{ id: "FR-9032", name: "Field recorder", code: "QR-90321" }],
      bookings: [{ id: "BK-9301", who: "Jona", target: "FR-9032", start: "2026-10-24 16:00", end: "2026-10-25 12:00" }],
      requests: [{ id: "BK-9302", who: "Kai", target: "FR-9032", start: "2026-10-25 11:15", end: "2026-10-25 13:00", made: "2026-10-20 09:00" },
                 { id: "BK-9303", who: "Lio", target: "FR-9032", start: "2026-10-25 12:00", end: "2026-10-25 15:00", made: "2026-10-20 09:30" }],
      scans: [], queries: [], view: ["2026-10-24 14:00", "2026-10-25 17:00"],
      expect: { req: { "BK-9302": "refuse", "BK-9303": "confirm" }, custody: {}, q: [] } },
    { id: "S4", trap: "offline scan that syncs late", title: "A drone checked in offline, then checked out again",
      why: "Oren checked the drone in at 10:05 in the Companion app with no signal; the scan reached the server at 11:40. Pia checked it out at 10:30, online. Custody should read Oren until 10:05, on the shelf until 10:30, then Pia.",
      assets: [{ id: "DN-9041", name: "Survey drone", code: "QR-90411" }],
      bookings: [{ id: "BK-9401", who: "Oren", target: "DN-9041", start: "2026-11-16 08:30", end: "2026-11-16 10:00" }, { id: "BK-9402", who: "Pia", target: "DN-9041", start: "2026-11-16 10:30", end: "2026-11-16 15:00" }],
      requests: [],
      scans: [{ kind: "out", code: "QR-90411", who: "Oren", t: "2026-11-16 09:00" }, { kind: "in", code: "QR-90411", who: "Oren", t: "2026-11-16 10:05", r: "2026-11-16 11:40" }, { kind: "out", code: "QR-90411", who: "Pia", t: "2026-11-16 10:30" }],
      queries: [{ at: "2026-11-16 12:00", asset: "DN-9041", kind: "custody" }], view: ["2026-11-16 08:00", "2026-11-16 15:30"],
      expect: { req: {}, custody: { "DN-9041": [["Oren", "2026-11-16 09:00", "2026-11-16 10:05"], ["Pia", "2026-11-16 10:30", null]] }, q: ["with Pia"] } },
    { id: "S5", trap: "recurring booking edited once", title: "Weekly studio lights, moved to the afternoon for one week",
      why: "Sana books the LED panel every Tuesday 09:00 to 12:00 for four weeks, then moves only 17 November to 13:00 to 16:00. Teo asks for 17 November 09:00 to 11:00 and Ula for 24 November 13:00 to 15:00. Both slots are free.",
      assets: [{ id: "LP-9051", name: "LED panel", code: "QR-90511" }],
      bookings: [{ id: "BK-9501", who: "Sana", target: "LP-9051", start: "2026-11-03 09:00", end: "2026-11-03 12:00", weekly: 4, edit: { date: "2026-11-17", start: "13:00", end: "16:00" } }],
      requests: [{ id: "BK-9502", who: "Teo", target: "LP-9051", start: "2026-11-17 09:00", end: "2026-11-17 11:00", made: "2026-11-06 10:00" },
                 { id: "BK-9503", who: "Ula", target: "LP-9051", start: "2026-11-24 13:00", end: "2026-11-24 15:00", made: "2026-11-06 10:05" }],
      scans: [], queries: [{ at: "2026-11-24 10:00", asset: "LP-9051", kind: "booking" }, { at: "2026-11-17 14:00", asset: "LP-9051", kind: "booking" }], view: ["2026-11-17 08:00", "2026-11-17 17:00"], view2: ["2026-11-24 08:00", "2026-11-24 17:00"],
      expect: { req: { "BK-9502": "confirm", "BK-9503": "confirm" }, custody: {}, q: ["booked by Sana", "booked by Sana"] } },
    { id: "S6", trap: "reprinted label", title: "A laptop with a new label, and the old one still on the shelf",
      why: "The laptop's label was reprinted on 2 November as QR-90618; the old QR-90611 is still stuck to the shelf bin. Quinn checks the laptop out with the new label. Rafe later scans the old label at the bin. That scan must be refused, and Quinn keeps custody.",
      assets: [{ id: "LT-9061", name: "Laptop", code: "QR-90618", retired: [{ code: "QR-90611", since: "2026-11-02 09:00" }] }],
      bookings: [{ id: "BK-9601", who: "Quinn", target: "LT-9061", start: "2026-11-18 09:00", end: "2026-11-19 17:00" }], requests: [],
      scans: [{ kind: "out", code: "QR-90618", who: "Quinn", t: "2026-11-18 09:00" }, { kind: "out", code: "QR-90611", who: "Rafe", t: "2026-11-18 13:00" }],
      queries: [], view: ["2026-11-18 08:00", "2026-11-18 18:00"],
      expect: { req: {}, custody: { "LT-9061": [["Quinn", "2026-11-18 09:00", null]] }, q: [] } },
    { id: "S7", trap: "kit with an item out on its own", title: "A lighting kit whose LED light is back before Friday",
      why: "Eli has LD-9074 on its own until Wednesday 12:00. Fen asks on Tuesday for the whole Lighting kit on Friday. The light is out right now but back in time, so the kit booking should be confirmed.",
      assets: [{ id: "ST-9072", name: "Light stand", code: "QR-90721" }, { id: "SB-9073", name: "Softbox", code: "QR-90731" }, { id: "LD-9074", name: "LED light", code: "QR-90741" }],
      kits: [{ id: "KIT-9071", name: "Lighting kit", items: ["ST-9072", "SB-9073", "LD-9074"] }],
      bookings: [{ id: "BK-9701", who: "Eli", target: "LD-9074", start: "2026-11-16 09:00", end: "2026-11-18 12:00" }],
      requests: [{ id: "BK-9702", who: "Fen", target: "KIT-9071", start: "2026-11-20 09:00", end: "2026-11-20 17:00", made: "2026-11-17 10:00" }],
      scans: [{ kind: "out", code: "QR-90741", who: "Eli", t: "2026-11-16 09:10" }],
      queries: [], view: ["2026-11-16 08:00", "2026-11-20 18:00"],
      expect: { req: { "BK-9702": "confirm" }, custody: { "LD-9074": [["Eli", "2026-11-16 09:10", null]] }, q: [] } },
    { id: "S8", trap: "plain single booking", title: "A projector with one overlap and one back-to-back request",
      why: "Uma has the projector 13:00 to 17:00. Vik asks for 15:00 to 18:00, a real overlap. Wren asks for 17:00 to 19:00, starting the minute Uma's booking ends.",
      assets: [{ id: "PJ-9081", name: "Projector", code: "QR-90811" }],
      bookings: [{ id: "BK-9801", who: "Uma", target: "PJ-9081", start: "2026-11-11 13:00", end: "2026-11-11 17:00" }],
      requests: [{ id: "BK-9802", who: "Vik", target: "PJ-9081", start: "2026-11-11 15:00", end: "2026-11-11 18:00", made: "2026-11-09 09:00" },
                 { id: "BK-9803", who: "Wren", target: "PJ-9081", start: "2026-11-11 17:00", end: "2026-11-11 19:00", made: "2026-11-09 09:10" }],
      scans: [], queries: [{ at: "2026-11-11 17:30", asset: "PJ-9081", kind: "booking" }], view: ["2026-11-11 12:00", "2026-11-11 20:00"],
      expect: { req: { "BK-9802": "refuse", "BK-9803": "confirm" }, custody: {}, q: ["booked by Wren"] } },
  ];

  const RELEASES = {
    "Release 1": { kits: "kit", tz: "start", recurring: "series", sync: "arrival", labels: "alias" },
    "Release 2": { kits: "now", tz: "each", recurring: "both", sync: "stale_drop", labels: "retire" },
  };
  const OPTIONS = {
    kits: [["kit", "check the kit's own bookings only"], ["now", "check every item, is it out right now"], ["window", "check every item over the booking window"]],
    tz: [["start", "convert both ends with the start's UTC offset"], ["each", "convert each time with its own UTC offset"]],
    recurring: [["series", "apply an edit to every occurrence"], ["both", "add the edited slot, keep the original"], ["one", "change that occurrence only"]],
    sync: [["arrival", "apply scans when they reach the server"], ["stale_drop", "drop scans older than the last one applied"], ["device", "replay scans in device time order"]],
    labels: [["alias", "an old code still opens the asset"], ["retire", "refuse a retired code and show the new one"]],
  };
  const LABEL = { kits: "Kit bookings", tz: "Time zone", recurring: "Recurring edits", sync: "Offline scans", labels: "Reprinted labels" };
  let custom = Object.assign({}, RELEASES["Release 2"]);

  // Replay one case through a release.
  function run(C, cfg) {
    const kits = C.kits || [], kitOf = (id) => kits.find((k) => k.id === id), name = (id) => { const a = C.assets.find((x) => x.id === id); return a ? a.name : kitOf(id).name; };
    const span = (b) => [toUtc(b.start), cfg.tz === "start" ? toUtc(b.end, offsetAt(b.start)) : toUtc(b.end)];
    const covers = (target) => { const k = kitOf(target); return k ? (cfg.kits === "kit" ? [k.id] : [k.id].concat(k.items)) : [target]; };
    const cal = [];
    C.bookings.forEach((b) => {
      if (!b.weekly) { const [s, e] = span(b); cal.push({ id: b.id, who: b.who, assets: covers(b.target), s, e, start: b.start, end: b.end }); return; }
      for (let k = 0; k < b.weekly; k++) {
        const day = addDays(b.start, 7 * k).slice(0, 10), orig = { start: day + b.start.slice(10), end: day + b.end.slice(10) }, ed = { start: day + " " + b.edit.start, end: day + " " + b.edit.end };
        const slots = cfg.recurring === "series" ? [ed] : day === b.edit.date ? (cfg.recurring === "both" ? [orig, ed] : [ed]) : [orig];
        slots.forEach((x) => { const [s, e] = span(x); cal.push({ id: b.id + "/" + day.slice(5), who: b.who, assets: covers(b.target), s, e, start: x.start, end: x.end }); });
      }
    });
    // Custody from scans, under the chosen sync order.
    const codes = {}; C.assets.forEach((a) => { codes[a.code] = { asset: a.id }; (a.retired || []).forEach((r) => (codes[r.code] = { asset: a.id, retired: true, now: a.code })); });
    const notes = [];
    function custodyFrom(scans, mode, sink) {
      const hist = {}, holder = {}, lastT = {};
      let xs = scans.map((x, i) => ({ ...x, tm: wall(x.t), rm: wall(x.r || x.t), i }));
      xs.sort(mode === "device" ? (a, b) => a.tm - b.tm || a.i - b.i : (a, b) => a.rm - b.rm || a.i - b.i);
      xs.forEach((x) => {
        const c = codes[x.code];
        if (!c) { sink.push(`${x.code} is not a known label`); return; }
        if (c.retired && cfg.labels === "retire") { sink.push(`${x.who}'s scan of ${x.code} at ${x.t.slice(11)} refused: retired label, now ${c.now}`); return; }
        const a = c.asset;
        if (mode === "stale_drop" && lastT[a] !== undefined && x.tm < lastT[a]) { sink.push(`${x.who}'s ${x.kind === "in" ? "check-in" : "check-out"} from ${x.t.slice(11)} dropped as older than the last scan`); return; }
        const when = mode === "arrival" ? x.r || x.t : x.t;
        hist[a] = hist[a] || [];
        const close = () => { if (holder[a]) { hist[a][hist[a].length - 1][2] = when; holder[a] = null; } };
        if (x.kind === "out") { if (holder[a] === x.who) return; close(); hist[a].push([x.who, when, null]); holder[a] = x.who; }
        else close();
        lastT[a] = Math.max(lastT[a] === undefined ? -Infinity : lastT[a], x.tm);
      });
      return hist;
    }
    const custody = custodyFrom(C.scans, cfg.sync, notes);
    const outAt = (asset, at) => { const h = custodyFrom(C.scans.filter((x) => x.t <= at), "device", [])[asset] || []; const last = h[h.length - 1]; return last && last[2] === null ? last[0] : null; };
    // Booking requests, in the order they were made.
    const decisions = {};
    C.requests.forEach((q) => {
      const [s, e] = span(q), mine = covers(q.target), k = kitOf(q.target);
      let clash = cal.filter((b) => b.s < e && s < b.e && b.assets.some((a) => mine.includes(a)));
      let why = clash.length ? `overlaps ${clash.map((b) => b.id + " (" + b.who + ")").join(", ")}` : "";
      if (k && cfg.kits === "now") {
        clash = clash.filter((b) => b.assets.includes(k.id));
        const outNow = k.items.filter((i) => outAt(i, q.made));
        why = clash.length ? `overlaps ${clash.map((b) => b.id).join(", ")}` : outNow.length ? `${outNow.join(", ")} is checked out right now` : "";
        if (outNow.length) clash = clash.concat([{}]);
      } else if (k && clash.length) why = `${[...new Set(clash.flatMap((b) => b.assets.filter((a) => k.items.includes(a))))].join(", ") || k.id} already booked (${clash.map((b) => b.id).join(", ")})`;
      decisions[q.id] = { v: clash.length ? "refuse" : "confirm", why, s, e };
      if (!clash.length) cal.push({ id: q.id, who: q.who, assets: mine, s, e, start: q.start, end: q.end, req: true });
    });
    const answers = C.queries.map((Q) => {
      if (Q.kind === "custody") { const h = custody[Q.asset] || [], at = Q.at, x = h.find((r) => r[1] <= at && (r[2] === null || at < r[2])); return x ? "with " + x[0] : "on the shelf"; }
      const m = toUtc(Q.at), hit = cal.filter((b) => b.s <= m && m < b.e && (b.assets.includes(Q.asset) || b.assets.some((a) => kitOf(a) && kitOf(a).items.includes(Q.asset))));
      return hit.length ? "booked by " + hit[0].who : "free";
    });
    return { cal, decisions, custody, answers, notes, name };
  }
  function judge(C, out) {
    const req = Object.entries(C.expect.req).map(([id, want]) => ({ id, want, got: out.decisions[id].v, why: out.decisions[id].why }));
    const doubleB = req.filter((r) => r.want === "refuse" && r.got === "confirm").length, wrongReq = req.filter((r) => r.want === "confirm" && r.got === "refuse").length;
    const qs = C.queries.map((Q, i) => ({ Q, want: C.expect.q[i], got: out.answers[i] })), wrongQ = qs.filter((x) => x.want !== x.got).length;
    const cus = Object.entries(C.expect.custody).map(([a, want]) => {
      const got = out.custody[a] || [], key = (r) => r.join("|"), lost = want.filter((r) => !got.some((g) => key(g) === key(r))).length;
      return { a, want, got, lost, ok: lost === 0 && got.length === want.length };
    });
    const lost = cus.reduce((s, c) => s + c.lost + (c.lost === 0 && !c.ok ? 1 : 0), 0);
    return { req, qs, cus, doubleB, lost, wrongAvail: wrongReq + wrongQ, ok: doubleB + lost + wrongReq + wrongQ === 0 };
  }
  function scoreAll(cfg) {
    const res = CASES.map((C) => { const out = run(C, cfg), J = judge(C, out); return { C, out, J, ok: J.ok }; });
    const sum = (k) => res.reduce((s, x) => s + x.J[k], 0);
    return { res, doubleB: sum("doubleB"), lost: sum("lost"), wrongAvail: sum("wrongAvail"), passed: res.filter((x) => x.ok).length };
  }

  // Rendering.
  let rel = "Release 1", onlyBad = false;
  const $ = (id) => document.getElementById(id);
  const cfgOf = (v) => (v === "Custom" ? custom : RELEASES[v]);
  function gantt(C, out, view) {
    const lo = toUtc(view[0]), hi = toUtc(view[1]), W = 640, L = 92, X = (m) => L + ((Math.max(lo, Math.min(hi, m)) - lo) / (hi - lo)) * (W - L - 8);
    const rows = C.assets.map((a) => a.id), H = 18 + rows.length * 30;
    let g = "";
    const step = hi - lo > 2.5 * 1440 ? 1440 : hi - lo > 2 * 1440 ? 720 : hi - lo > 1440 ? 360 : 120;
    for (let m = Math.ceil(lo / step) * step; m <= hi; m += step) { const lab = fromUtc(m); g += `<line x1="${X(m)}" y1="12" x2="${X(m)}" y2="${H}" stroke="#ecebe5"/><text x="${X(m) + 2}" y="10" font-size="9" fill="#5d6170">${step >= 720 ? nice(lab).slice(0, -6) + " " : ""}${lab.slice(11)}</text>`; }
    if (lo < wall(SWITCH_LOCAL) - 120 && hi > wall(SWITCH_LOCAL) - 120) g += `<line x1="${X(wall(SWITCH_LOCAL) - 120)}" y1="12" x2="${X(wall(SWITCH_LOCAL) - 120)}" y2="${H}" stroke="#8a5a00" stroke-dasharray="3 2"/><text x="${X(wall(SWITCH_LOCAL) - 120) + 2}" y="${H - 2}" font-size="9" fill="#8a5a00">clocks back</text>`;
    rows.forEach((a, i) => {
      const y = 18 + i * 30;
      g += `<text x="0" y="${y + 12}" font-size="10" fill="#17181c">${a}</text>`;
      out.cal.filter((b) => b.assets.includes(a) || b.assets.some((k) => (C.kits || []).some((K) => K.id === k && K.items.includes(a)))).forEach((b, j) => {
        if (b.e <= lo || b.s >= hi) return;
        g += `<rect x="${X(b.s)}" y="${y + (j % 2) * 3}" width="${Math.max(2, X(b.e) - X(b.s))}" height="14" rx="3" fill="${b.req ? "#2f5bea" : "#8b93a7"}" opacity="0.8"/><text x="${X(b.s) + 3}" y="${y + 11 + (j % 2) * 3}" font-size="9" fill="#fff">${esc(b.who)}</text>`;
      });
      (out.custody[a] || []).forEach((r) => { const s = toUtc(r[1]), e = r[2] ? toUtc(r[2]) : hi; if (e <= lo || s >= hi) return; g += `<rect x="${X(s)}" y="${y + 19}" width="${Math.max(2, X(e) - X(s))}" height="5" fill="#1f7a4d"/>`; });
    });
    return `<svg viewBox="0 0 ${W} ${H + 4}" width="100%" style="background:#fbfaf7;border:1px solid var(--line);border-radius:8px">${g}</svg>`;
  }
  const decPill = (v) => `<span class="pill ${v === "confirm" ? "good" : "warn"}">${v === "confirm" ? "confirmed" : "refused"}</span>`;
  const spanTxt = (r) => `${esc(r[0])} ${nice(r[1])} to ${r[2] ? (r[2].slice(0, 10) === r[1].slice(0, 10) ? r[2].slice(11) : nice(r[2])) : "now"}`;
  function render() {
    $("shq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("shq-custom").style.display = rel === "Custom" ? "" : "none";
    const A = scoreAll(cfgOf(rel)), B = scoreAll(RELEASES["Release 1"]);
    const stat = (v, l) => `<div class="card"><div class="stat" style="color:var(--${v ? "bad" : "good"})">${v}</div><div class="small note">${l}</div></div>`;
    $("shq-stats").innerHTML = stat(A.doubleB, A.doubleB === 1 ? "double booking" : "double bookings") + stat(A.lost, A.lost === 1 ? "lost custody record" : "lost custody records")
      + stat(A.wrongAvail, A.wrongAvail === 1 ? "wrong availability" : "wrong availability answers")
      + `<div class="card"><div class="stat" style="color:var(--${A.passed === CASES.length ? "good" : "warn"})">${A.passed}<small> / ${CASES.length}</small></div><div class="small note">cases exactly as marked by hand</div></div>`;
    if (rel === "Release 1") $("shq-reg").textContent = "Release 1 is the baseline. A case passes when every booking request gets the hand-marked decision, every availability question the hand-marked answer, and every custody history matches span for span.";
    else {
      const fixed = A.res.filter((x, i) => x.ok && !B.res[i].ok).map((x) => x.C.id), broke = A.res.filter((x, i) => !x.ok && B.res[i].ok).map((x) => x.C.id);
      $("shq-reg").innerHTML = `Against Release 1: fixes <b>${fixed.join(", ") || "none"}</b>; regresses <b>${broke.join(", ") || "none"}</b>.`;
    }
    const traps = [...new Set(CASES.map((C) => C.trap))];
    $("shq-traps").innerHTML = `<div class="label">Cases passed, by planted case</div>` + traps.map((t) => {
      const xs = A.res.filter((x) => x.C.trap === t), p = xs.filter((x) => x.ok).length;
      return `<div class="row small" style="gap:10px;margin:4px 0"><span style="min-width:220px">${t}</span><div class="bar" style="flex:1"><span style="width:${(100 * p) / xs.length}%;background:var(--${p === xs.length ? "good" : "bad"})"></span></div><span class="mono">${p}/${xs.length}</span></div>`;
    }).join("");
    $("shq-cases").innerHTML = A.res.filter((x) => !onlyBad || !x.ok).map((x) => {
      const C = x.C, out = x.out, J = x.J, rows = [];
      J.req.forEach((r) => { const q = C.requests.find((y) => y.id === r.id), d = out.decisions[r.id];
        rows.push(`<tr><td class="small"><span class="mono">${r.id}</span> ${esc(q.who)} asks for ${esc(out.name(q.target))} <span class="mono">${q.target}</span>, ${nice(q.start)} to ${q.end.slice(0, 10) === q.start.slice(0, 10) ? q.end.slice(11) : nice(q.end)}${C.id === "S3" ? `<div class="note mono" style="font-size:11.5px">stored as ${utcLabel(d.s)} to ${utcLabel(d.e)}</div>` : ""}</td><td>${decPill(r.want)}</td><td>${decPill(r.got)}${r.got !== r.want ? ` <span class="pill bad">${r.got === "confirm" ? "double booking" : "wrong availability"}</span>` : ""}${r.why ? `<div class="note" style="font-size:12px">${esc(r.why)}</div>` : ""}</td></tr>`); });
      J.qs.forEach((r) => rows.push(`<tr><td class="small">Who has ${r.Q.asset} ${r.Q.kind === "custody" ? "in hand" : "booked"} at ${nice(r.Q.at)}?</td><td class="small">${esc(r.want)}</td><td class="small" style="color:var(--${r.got === r.want ? "ink" : "bad"})">${esc(r.got)}${r.got !== r.want ? ' <span class="pill bad">wrong availability</span>' : ""}</td></tr>`));
      J.cus.forEach((c) => rows.push(`<tr><td class="small">Custody history of <span class="mono">${c.a}</span></td><td class="small">${c.want.map(spanTxt).join("<br>")}</td><td class="small" style="color:var(--${c.ok ? "ink" : "bad"})">${c.got.map(spanTxt).join("<br>") || "none"}${c.ok ? "" : ` <span class="pill bad">${c.lost} lost record${c.lost === 1 ? "" : "s"}</span>`}</td></tr>`));
      const scans = C.scans.map((s) => `${s.kind === "out" ? "check-out" : "check-in"} <span class="mono">${s.code}</span> by ${esc(s.who)} at ${nice(s.t)}${s.r ? ` (synced ${s.r.slice(11)})` : ""}`).join("; ");
      const kits = (C.kits || []).map((k) => `${esc(k.name)} <span class="mono">${k.id}</span> = ${k.items.join(", ")}`).join("; ");
      const existing = C.bookings.map((b) => `<span class="mono">${b.id}</span> ${esc(b.who)}: ${b.target}, ${nice(b.start)} to ${nice(b.end)}${b.weekly ? `, weekly × ${b.weekly}, ${b.edit.date.slice(8)} Nov moved to ${b.edit.start} to ${b.edit.end} for that week only` : ""}`).join("; ");
      return `<div class="case ${x.ok ? "pass" : "fail"}"><div class="row" style="justify-content:space-between;gap:8px"><b>${C.id} · ${esc(C.title)}</b><span><span class="pill info">${C.trap}</span> <span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "as marked" : "differs"}</span></span></div>
        <div class="small note" style="margin:4px 0 8px">${esc(C.why)}${out.notes.length ? ` <b>${esc(out.notes.join("; "))}.</b>` : ""}</div>
        ${gantt(C, out, C.view)}${C.view2 ? gantt(C, out, C.view2) : ""}
        <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Check</th><th>Marked by hand</th><th>This release</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>
        <details style="margin-top:6px"><summary class="small">Assets, kits, existing bookings and scans</summary><p class="small" style="margin:6px 0">${C.assets.map((a) => `${esc(a.name)} <span class="mono">${a.id}</span> (label ${a.code}${a.retired ? ", retired " + a.retired.map((r) => r.code).join(", ") : ""})`).join("; ")}.${kits ? " Kits: " + kits + "." : ""} Existing: ${existing || "none"}. Scans: ${scans || "none"}.</p></details></div>`;
    }).join("") || '<p class="note">Every case matches the hand marks on this release.</p>';
  }
  function renderStatic() {
    $("shq-custom").innerHTML = `<div class="label">Build your own release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="shq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("shq-rules").innerHTML = `<div class="label">Rules the hand marks follow</div><div class="small">A booking is refused if any asset it needs is booked in an overlapping window; a booking that ends at 17:00 does not clash with one that starts at 17:00. A kit needs every item in it for the whole window, and an item that is out now but back in time does not block it. Local times are converted with the UTC offset in force at each time. Editing one occurrence of a weekly booking moves only that occurrence. Scans synced late are replayed at the time they were made. A reprinted label retires the old code, and a scan of the old code is refused.</div>
      <p class="note" style="margin:8px 0 0">Workspace clock: UTC+2 in summer, UTC+1 after clocks go back at 03:00 local on Sunday 25 October 2026. Grey bars are bookings already in the calendar, blue bars are requests this release confirmed, green strips are custody. Placeholder rules for this demo, not how Shelf books or tracks custody.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("shq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    $("shq-filter").onchange = () => { onlyBad = $("shq-filter").value === "bad"; render(); };
    Object.keys(OPTIONS).forEach((k) => ($("shq-c-" + k).onchange = () => { custom[k] = $("shq-c-" + k).value; render(); }));
    render();
  });
})();
