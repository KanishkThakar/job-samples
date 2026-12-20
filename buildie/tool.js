/* Site photo documentation test set (demo). Eighteen synthetic infrastructure site photos from two invented work
   sites: a water main in a street trench (the site type the checking versions were tuned on) and a 1.8 km road
   reconstruction (a site type they were not tuned on). Every photo is drawn in code as a small grey-scale image and
   carries the metadata a site photo tool records: worker, task and work phase, the phone's own clock, a verified
   timestamp, and a GPS fix with accuracy on an invented local grid in metres. The site diary and the compaction log
   give the dates and times the work was done. Traps are planted on purpose: a photo from the neighbouring work site,
   a GPS fix that jumped 210 m under a bridge, the same pipe joint photographed twice for two joints, a photo taken
   before the layer was compacted, dark and blurred winter shots where the measuring stick cannot be read, a dark
   shot where it can, a phone with the wrong clock, a depot photo, and clean photos that should pass. Every photo
   carries a hand mark (the right work phase and whether it proves it). Checking versions compute real image
   measures on the pixels (brightness, measuring stick signal to noise, an 8 x 8 average hash)
   and check location, time and order against the diary, and are scored on bad evidence caught and good photos
   rejected per site type. Thresholds and quality rules are simplified placeholders, not InfraRYL requirements.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (R) => Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(2 * Math.PI * R());
  const $ = (id) => document.getElementById(id);
  const W = 96, H = 64;
  // Placeholder thresholds (the "tuned" values were set on trench photos)
  const TH = { bright: 60, veryDark: 25, snr: 6, hash: 4, sameSpot: 3, circle: 150, corridor: 25, badFix: 30, fixWin: 180 };

  // ---------- Sites on an invented local grid (metres) ----------
  const SITES = {
    K1: { name: "Larch Street water main", type: "street trench", tuned: true, line: [[900, 2000], [1100, 2000]], pin: [1000, 2000] },
    K2: { name: "Larch Street storm drain (neighbouring site)", type: "street trench", line: [[1500, 2060], [1700, 2060]], pin: [1600, 2060] },
    R1: { name: "Ridge Road reconstruction", type: "road", tuned: false, line: [[3000, 500], [3900, 700], [4800, 900]], pin: [3900, 700] },
  };
  function atCh(site, ch) { const L = SITES[site].line; let left = ch; for (let i = 1; i < L.length; i++) { const [ax, ay] = L[i - 1], [bx, by] = L[i], len = Math.hypot(bx - ax, by - ay); if (left <= len || i === L.length - 1) { const f = left / len; return [ax + (bx - ax) * f, ay + (by - ay) * f]; } left -= len; } }
  function distLine(site, p) { const L = SITES[site].line; let best = Infinity; for (let i = 1; i < L.length; i++) { const [ax, ay] = L[i - 1], [bx, by] = L[i], dx = bx - ax, dy = by - ay, f = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy))); best = Math.min(best, Math.hypot(p[0] - ax - f * dx, p[1] - ay - f * dy)); } return best; }

  // ---------- Site diary tasks and the compaction log (invented) ----------
  const STICK = { "bedding layer thickness": 1, "pipe cover depth": 1, "frost protection layer thickness": 1 };
  const TASKS = {
    "K1-T01": { site: "K1", phase: "trench excavation", item: "0+000 to 0+060", date: "2026-11-12" },
    "K1-T02": { site: "K1", phase: "bedding layer thickness", item: "0+040 to 0+080", date: "2026-11-13" },
    "K1-T03": { site: "K1", phase: "pipe joint", item: "joint J-14", date: "2026-11-16" },
    "K1-T04": { site: "K1", phase: "pipe joint", item: "joint J-15", date: "2026-11-16" },
    "K1-T05": { site: "K1", phase: "pipe joint", item: "joint J-16", date: "2026-11-16" },
    "K1-T06": { site: "K1", phase: "pipe joint", item: "joint J-17", date: "2026-11-16" },
    "K1-T07": { site: "K1", phase: "pipe cover depth", item: "0+120", date: "2026-11-19" },
    "K1-T08": { site: "K1", phase: "backfill layer compacted", item: "layer 2, 0+150 to 0+200", date: "2026-11-18", compacted: "2026-11-18 11:05" },
    "K1-T09": { site: "K1", phase: "backfill layer compacted", item: "layer 2, 0+100 to 0+150", date: "2026-11-18", compacted: "2026-11-18 11:20" },
    "K1-T10": { site: "K1", phase: "pipe cover depth", item: "0+180", date: "2026-11-27" },
    "K1-T11": { site: "K1", phase: "bedding layer thickness", item: "0+140 to 0+180", date: "2026-11-26" },
    "K1-T12": { site: "K1", phase: "backfill layer compacted", item: "layer 1, 0+050 to 0+100", date: "2026-11-17", compacted: "2026-11-17 14:10" },
    "R1-T01": { site: "R1", phase: "geotextile laid", item: "0+860 to 0+920", date: "2026-10-06" },
    "R1-T02": { site: "R1", phase: "frost protection layer thickness", item: "1+650", date: "2026-10-07" },
    "R1-T03": { site: "R1", phase: "frost protection layer thickness", item: "0+940", date: "2026-10-07" },
    "R1-T04": { site: "R1", phase: "frost protection layer thickness", item: "0+880", date: "2026-10-07" },
    "R1-T05": { site: "R1", phase: "base course compacted", item: "0+280 to 0+340", date: "2026-10-08", compacted: "2026-10-08 13:00" },
    "R1-T06": { site: "R1", phase: "base course compacted", item: "0+880 to 0+940", date: "2026-10-09", compacted: "2026-10-09 15:00" },
  };

  // ---------- Photos: scene parameters, metadata and hand marks (all invented) ----------
  // sc: scene; seed: texture; jx: joint position; py: pipe row; stick: x of the measuring stick; gain/off: exposure; blur: box-blur passes; noise: sensor noise
  const PH = [
    { id: "P-9101", task: "K1-T01", worker: "W-01", ver: "2026-11-12 10:14", dev: "2026-11-12 10:14", ch: 30, off: [1.0, -0.8], acc: 3, sc: { s: "trench", seed: 11, hz: 12, tl: 22, tr: 74, ts: 0.25, py: null, jx: null, stick: null, gx: 0.3 }, gold: { ok: true, why: "Clean photo: trench open on the right day, at the right place." }, trap: "clean photo" },
    { id: "P-9102", task: "K1-T02", worker: "W-02", ver: "2026-11-13 13:02", dev: "2026-11-13 13:02", ch: 60, off: [0.4, 1.1], acc: 3, sc: { s: "layer", seed: 12, hz: 6, ra: 0.6, gx: -0.2, compact: true, stick: 70 }, gold: { ok: true, why: "Clean photo: the stick can be read against the bedding layer." }, trap: "clean photo" },
    { id: "P-9103", task: "K1-T03", worker: "W-03", ver: "2026-11-16 09:31", dev: "2026-11-16 09:31", ch: 84, off: [0.2, 0.3], acc: 2, sc: { s: "trench", seed: 13, hz: 16, tl: 14, tr: 82, ts: 0.15, py: 38, jx: 26, stick: null, gx: -0.3 }, gold: { ok: true, why: "Clean photo of joint J-14." }, trap: "clean photo" },
    { id: "P-9104", task: "K1-T04", worker: "W-03", ver: "2026-11-16 09:33", dev: "2026-11-16 09:32", ch: 84, off: [0.6, 0.1], acc: 2, sc: { s: "trench", seed: 13, hz: 16, tl: 14, tr: 82, ts: 0.15, py: 38, jx: 26, stick: null, gx: -0.3, shift: 1, gain: 1.04 }, gold: { ok: false, reason: "duplicate", why: "This is joint J-14 again, photographed a minute later from the same spot and filed as J-15. J-15 is one 6 m pipe length further on and has no photo of its own." }, trap: "same joint twice for two joints" },
    { id: "P-9105", task: "K1-T05", worker: "W-03", ver: "2026-11-16 10:05", dev: "2026-11-16 10:05", ch: 96, off: [0.3, -0.2], acc: 2, sc: { s: "trench", seed: 15, hz: 9, tl: 30, tr: 70, ts: 0.2, py: 47, jx: 64, stick: null, gx: 0.4 }, gold: { ok: true, why: "Clean photo of joint J-16." }, trap: "clean photo" },
    { id: "P-9106", task: "K1-T06", worker: "W-03", ver: "2026-11-16 10:24", dev: "2026-11-16 10:24", ch: 102, off: [0.1, 0.4], acc: 2, sc: { s: "trench", seed: 16, hz: 9, tl: 30, tr: 70, ts: 0.2, py: 47, jx: 63, stick: null, gx: 0.4 }, gold: { ok: true, why: "Joint J-17, shot from the same angle as J-16 so the two pictures look alike, but taken 6 m further along the pipe (one pipe length). A good photo." }, trap: "look-alike joint (clean)" },
    { id: "P-9107", task: "K1-T07", worker: "W-05", ver: "2026-11-19 11:40", dev: "2026-11-19 11:40", gps: [1583, 2062], acc: 3, sc: { s: "trench", seed: 17, hz: 20, tl: 8, tr: 60, ts: 0.3, py: 44, jx: null, stick: 40, gx: 0 }, gold: { ok: false, reason: "location", why: "Right day, but taken at the neighbouring storm drain site about 580 m east. It shows somebody else's trench." }, trap: "photo from the neighbouring site" },
    { id: "P-9108", task: "K1-T08", worker: "W-04", ver: "2026-11-18 11:45", dev: "2026-11-18 11:45", ch: 170, jump: [8, 210], acc: 48, sc: { s: "layer", seed: 18, hz: 0, ra: 1.1, gx: 0.3, compact: true, stick: null }, gold: { ok: true, why: "Good photo of the compacted layer. The fix jumped 210 m north under the railway bridge (accuracy 48 m); the same worker's photo earlier that morning puts the crew on this stretch of trench." }, trap: "GPS jump under a bridge" },
    { id: "P-9109", task: "K1-T09", worker: "W-04", ver: "2026-11-18 09:40", dev: "2026-11-18 09:40", ch: 125, off: [0.5, 0.9], acc: 3, sc: { s: "layer", seed: 19, hz: 10, gx: -0.4, compact: false, stick: null }, gold: { ok: false, reason: "order", why: "Filed as the compacted layer, but taken at 09:40 while the compaction log for this segment ends at 11:20. The loose surface in the picture agrees." }, trap: "taken before compaction" },
    { id: "P-9110", task: "K1-T10", worker: "W-06", ver: "2026-11-27 15:55", dev: "2026-11-27 15:55", ch: 180, off: [-0.4, 0.7], acc: 4, sc: { s: "trench", seed: 20, hz: 14, tl: 18, tr: 80, ts: 0.2, py: 50, jx: null, stick: 46, gx: 0.1, gain: 0.32, off: 4, blur: 2, noise: 16 }, gold: { ok: false, reason: "quality", why: "Dark, grainy and soft winter dusk shot: the stick markings cannot be read, so the cover depth is not proved." }, trap: "dark winter shot, stick unreadable" },
    { id: "P-9111", task: "K1-T11", worker: "W-06", ver: "2026-11-26 15:20", dev: "2026-11-26 15:20", ch: 160, off: [0.6, -0.5], acc: 3, sc: { s: "layer", seed: 21, hz: 3, ra: 0.2, gx: 0, compact: true, stick: 52, gain: 0.36, off: 6, noise: 2 }, gold: { ok: true, why: "Dark but sharp, with low noise: once the contrast is stretched every stick marking can be read. A good photo." }, trap: "dark winter shot, stick readable" },
    { id: "P-9112", task: "K1-T12", worker: "W-02", ver: "2026-11-17 14:35", dev: "2026-11-16 14:32", ch: 80, off: [0.8, 0.2], acc: 3, sc: { s: "layer", seed: 22, hz: 7, ra: 0.9, gx: -0.5, compact: true, stick: null }, gold: { ok: true, why: "Good photo taken after compaction. The phone's own clock is a day and 3 minutes behind; the verified timestamp is right." }, trap: "phone with the wrong clock" },
    { id: "P-9201", task: "R1-T01", worker: "W-07", ver: "2026-10-06 11:10", dev: "2026-10-06 11:10", ch: 890, off: [1.5, -2.0], acc: 3, sc: { s: "road", seed: 31, hz: 27, gx: 0.2, geo: true, stick: null }, gold: { ok: true, why: "Clean photo of the geotextile. Half the frame is smooth sky and sheet, which is normal for a road site." }, trap: "clean photo (new site type)" },
    { id: "P-9202", task: "R1-T02", worker: "W-08", ver: "2026-10-07 10:05", dev: "2026-10-07 10:05", ch: 1650, off: [-2.0, 1.0], acc: 4, sc: { s: "road", seed: 32, hz: 24, rx: 30, ra: 0.8, gx: -0.2, geo: false, stick: 58 }, gold: { ok: true, why: "Clean photo at chainage 1+650, about 730 m from the site pin: the road site is a 1.85 km corridor." }, trap: "far end of a long site (clean)" },
    { id: "P-9203", task: "R1-T03", worker: "W-08", ver: "2026-10-07 17:50", dev: "2026-10-07 17:50", ch: 940, off: [1.0, 1.0], acc: 4, sc: { s: "road", seed: 33, hz: 29, rx: 60, ra: -0.5, gx: 0, geo: false, stick: 44, gain: 0.55, off: 8, blur: 3, noise: 9 }, gold: { ok: false, reason: "quality", why: "Rainy evening and camera shake: the stick is a grey smear, so the layer thickness is not proved." }, trap: "blurred winter shot (new site type)" },
    { id: "P-9204", task: "R1-T04", worker: "W-09", ver: "2026-10-07 08:15", dev: "2026-10-07 08:15", gps: [3905, 815], acc: 4, sc: { s: "layer", seed: 34, hz: 12, gx: 0.2, compact: false, stick: 30 }, gold: { ok: false, reason: "location", why: "A stick in a crushed-rock pile at the depot, 110 m off the road line. It does not show the layer on the road." }, trap: "depot photo (new site type)" },
    { id: "P-9205", task: "R1-T05", worker: "W-07", ver: "2026-10-08 13:40", dev: "2026-10-08 13:40", ch: 310, off: [2.0, 0.5], acc: 3, sc: { s: "road", seed: 35, hz: 22, rx: 20, ra: 1.2, gx: 0.4, geo: false, stick: null }, gold: { ok: true, why: "Clean photo after compaction at chainage 0+310, about 600 m from the site pin." }, trap: "clean photo (new site type)" },
    { id: "P-9206", task: "R1-T06", worker: "W-09", ver: "2026-10-09 10:15", dev: "2026-10-09 10:15", ch: 910, off: [-1.0, 1.5], acc: 3, sc: { s: "road", seed: 36, hz: 30, rx: 70, ra: -1.0, gx: -0.3, geo: false, stick: null, loose: true }, gold: { ok: false, reason: "order", why: "Filed as the compacted base course at 10:15; the compaction log for this segment ends at 15:00." }, trap: "taken before compaction (new site type)" },
  ];
  PH.forEach((p) => { const t = TASKS[p.task]; p.site = t.site; if (!p.gps) { const q = atCh(t.site, p.ch), o = p.off || [0, 0], j = p.jump || [0, 0]; p.gps = [q[0] + o[0] + j[0], q[1] + o[1] + j[1]]; p.truePos = [q[0] + o[0], q[1] + o[1]]; } else p.truePos = p.gps; p.gold.phase = t.phase; });

  // ---------- Drawing the photos ----------
  function draw(sc) {
    const R = rng(1000 + sc.seed), img = new Float32Array(W * H), blk = [];
    for (let i = 0; i < (W / 2) * (H / 2); i++) blk.push(gauss(R));
    const B = (x, y) => blk[((y >> 1) * (W / 2) + ((x >> 1) % (W / 2)) + blk.length) % blk.length];
    const sh = sc.shift || 0, hz = sc.hz, gx = sc.gx || 0;
    for (let y = 0; y < H; y++) for (let x0 = 0; x0 < W; x0++) {
      const x = x0 + sh; let v;
      if (y < hz) v = 212 - y * 1.4 + gx * (x - 48);
      else if (sc.s === "trench") {
        v = 128 + 14 * B(x, y) + 5 * gauss(R) + gx * (x - 48) * 0.5;
        const l = sc.tl + (y - hz) * sc.ts, r = sc.tr - (y - hz) * sc.ts;
        if (x > l && x < r) v = 86 + 13 * B(x, y) + 4 * gauss(R);
        if (sc.py != null && y >= sc.py && y <= sc.py + 10 && x > l && x < r) { const d = Math.abs(y - sc.py - 5) / 5; v = 178 - 70 * d * d; if (sc.jx != null && Math.abs(x - sc.jx) <= 2) v = Math.abs(x - sc.jx) === 2 ? 60 : 215; }
      } else if (sc.s === "layer") {
        v = sc.compact ? 140 + 12 * B(x, y) + 4 * gauss(R) + 7 * Math.sin((x + y * sc.ra) / 3.2) : 126 + 30 * B(x, y) + 10 * gauss(R);
        v += gx * (x - 48) * 0.5;
      } else {
        if (y < hz + 4) v = 62 + 20 * B(x, y);
        else if (sc.geo) v = 190 + ((x + y) % 4 < 2 ? 8 : -8) + 3 * gauss(R);
        else v = (sc.loose ? 122 + 26 * B(x, y) : 114 + 13 * B(x, y)) + 5 * gauss(R) + (Math.abs(x - sc.rx - (y - hz) * sc.ra) < 1 ? 70 : 0);
      }
      if (sc.stick != null && x >= sc.stick && x < sc.stick + 4 && y >= 18 && y < 60) v = Math.floor((y - 18) / 6) % 2 ? 32 : 236;
      img[y * W + x0] = v;
    }
    let a = img;
    for (let k = 0; k < (sc.blur || 0); k++) { const b = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < H && xx >= 0 && xx < W) { s += a[yy * W + xx]; n++; } } b[y * W + x] = s / n; } a = b; }
    const g = sc.gain == null ? 1 : sc.gain, o = sc.off || 0, nz = sc.noise || 0, RN = rng(5000 + sc.seed * 7 + (sc.shift || 0));
    const out = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) out[i] = Math.max(0, Math.min(255, Math.round(a[i] * g + o + nz * gauss(RN))));
    return out;
  }
  // ---------- Image measures ----------
  const mean = (px) => px.reduce((s, v) => s + v, 0) / px.length;
  // Find the stick as the 4-px column band with the strongest vertical profile, then signal to noise of its stripes.
  function stickSNR(px) {
    let best = { snr: 0, x: null };
    for (let x = 1; x < W - 5; x++) {
      const prof = []; let dn = 0, nd = 0;
      for (let y = 16; y < 62; y++) { let s = 0; for (let k = 0; k < 4; k++) s += px[y * W + x + k]; prof.push(s / 4); for (let k = 0; k < 3; k++) { dn += (px[y * W + x + k + 1] - px[y * W + x + k]) ** 2; nd++; } }
      const m = mean(prof), sp = Math.sqrt(prof.reduce((s, v) => s + (v - m) ** 2, 0) / prof.length);
      const sn = Math.sqrt(dn / nd / 2) / 2 + 0.5; // pixel noise from horizontal differences, averaged over the 4-px band
      const snr = sp / sn; if (snr > best.snr) best = { snr, x };
    }
    return best;
  }
  function aHash(px) { const v = []; for (let by = 0; by < 8; by++) for (let bx = 0; bx < 8; bx++) { let s = 0; for (let y = by * 8; y < by * 8 + 8; y++) for (let x = bx * 12; x < bx * 12 + 12; x++) s += px[y * W + x]; v.push(s / 96); } const m = mean(v); return v.map((x) => (x > m ? 1 : 0)); }
  const ham = (a, b) => a.reduce((s, x, i) => s + (x !== b[i]), 0);
  PH.forEach((p) => { p.px = draw(p.sc); p.m = { bright: mean(p.px), stick: stickSNR(p.px), hash: aHash(p.px) }; });

  // ---------- The checker ----------
  const V = {
    v1: { time: "device", loc: "circle", gpsfix: false, order: false, dup: "off", light: "bright" },
    v2: { time: "verified", loc: "circle", gpsfix: true, order: true, dup: "hash", light: "stick" },
  };
  const OPTS = [
    { k: "time", label: "Photo time", sel: [["device", "the phone's own clock"], ["verified", "the verified timestamp"]] },
    { k: "loc", label: "Location check", sel: [["circle", `within ${TH.circle} m of the site pin`], ["corridor", `within ${TH.corridor} m of the site line, plus the fix accuracy`]] },
    { k: "gpsfix", label: `When a fix is poor (accuracy over ${TH.badFix} m), use the same worker's photos within ${TH.fixWin / 60} h instead` },
    { k: "order", label: "Check compaction photos against the compaction log" },
    { k: "dup", label: "Duplicate check", sel: [["off", "off"], ["hash", `average hash within ${TH.hash} bits of an earlier photo`], ["hashgps", `average hash match and taken within ${TH.sameSpot} m of it`]] },
    { k: "light", label: "Light", sel: [["bright", `reject photos darker than mean ${TH.bright}`], ["stick", `stick signal to noise ≥ ${TH.snr} where a stick reading is needed`]] }
  ];
  const tmin = (s) => { const [d, t] = s.split(" "), [y, mo, da] = d.split("-").map(Number), [h, mi] = t.split(":").map(Number); return Date.UTC(y, mo - 1, da, h, mi) / 60000; };
  function check(o) {
    return PH.map((p, i) => {
      const t = TASKS[p.task], why = [], ts = o.time === "device" ? p.dev : p.ver, info = {};
      if (ts.slice(0, 10) !== t.date) why.push({ k: "time", txt: `photo date ${ts.slice(0, 10)} is not the diary date ${t.date}` });
      let pos = p.gps; info.fix = "as recorded";
      if (o.gpsfix && p.acc > TH.badFix) { const near = PH.filter((q) => q !== p && q.worker === p.worker && q.acc <= TH.badFix && Math.abs(tmin(q.ver) - tmin(p.ver)) <= TH.fixWin); if (near.length) { const xs = near.map((q) => q.gps[0]).sort((a, b) => a - b), ys = near.map((q) => q.gps[1]).sort((a, b) => a - b); pos = [xs[(xs.length - 1) >> 1], ys[(ys.length - 1) >> 1]]; info.fix = `poor fix replaced by ${near.map((q) => q.id).join(", ")}`; } }
      info.pos = pos;
      const S = SITES[t.site];
      if (o.loc === "circle") { const d = Math.hypot(pos[0] - S.pin[0], pos[1] - S.pin[1]); info.d = d; if (d > TH.circle) why.push({ k: "location", txt: `${Math.round(d)} m from the site pin` }); }
      else { const d = distLine(t.site, pos), lim = TH.corridor + (info.fix === "as recorded" ? p.acc : 3); info.d = d; if (d > lim) why.push({ k: "location", txt: `${Math.round(d)} m from the site line (limit ${Math.round(lim)} m)` }); }
      if (o.order && t.compacted && tmin(ts) < tmin(t.compacted)) why.push({ k: "order", txt: `taken ${ts.slice(11)}, compaction log ends ${t.compacted.slice(11)}` });
      if (o.dup !== "off") {
        const prev = PH.slice(0, i).filter((q) => q.task !== p.task).map((q) => ({ q, h: ham(q.m.hash, p.m.hash), d: Math.hypot(q.gps[0] - p.gps[0], q.gps[1] - p.gps[1]) })).sort((a, b) => a.h - b.h)[0];
        info.dup = prev;
        if (prev && prev.h <= TH.hash && (o.dup === "hash" || prev.d < TH.sameSpot)) why.push({ k: "duplicate", txt: `looks like ${prev.q.id} (${prev.h} of 64 hash bits differ${o.dup === "hashgps" ? `, ${prev.d.toFixed(1)} m apart` : ""})` });
      }
      if (o.light === "bright") { if (p.m.bright < TH.bright) why.push({ k: "quality", txt: `too dark (mean ${p.m.bright.toFixed(0)})` }); }
      else { if (p.m.bright < TH.veryDark) why.push({ k: "quality", txt: `almost black (mean ${p.m.bright.toFixed(0)})` }); if (STICK[t.phase] && p.m.stick.snr < TH.snr) why.push({ k: "quality", txt: `stick not readable (signal to noise ${p.m.stick.snr.toFixed(1)})` }); }
      const accept = why.length === 0, bad = !p.gold.ok;
      return { p, t, accept, why, info, res: bad ? (accept ? "bad passed" : "caught") : accept ? "right" : "good rejected", reasonOk: bad && !accept && why.some((w) => w.k === p.gold.reason) };
    });
  }
  function score(o) {
    const S = check(o);
    const agg = (f) => { const X = S.filter(f), b = X.filter((x) => !x.p.gold.ok), g = X.filter((x) => x.p.gold.ok); return { n: X.length, bad: b.length, good: g.length, caught: b.filter((x) => !x.accept).length, reason: b.filter((x) => x.reasonOk).length, fr: g.filter((x) => !x.accept).length, right: X.filter((x) => x.accept === x.p.gold.ok).length }; };
    return { S, all: agg(() => true), K: agg((x) => SITES[x.p.site].type === "street trench"), R: agg((x) => SITES[x.p.site].type === "road") };
  }

  // ---------- UI ----------
  function bmp(px, scale) {
    const w = W, h = H, row = w, size = 54 + 1024 + row * h, b = new Uint8Array(size), dv = new DataView(b.buffer);
    b[0] = 66; b[1] = 77; dv.setUint32(2, size, true); dv.setUint32(10, 54 + 1024, true); dv.setUint32(14, 40, true); dv.setInt32(18, w, true); dv.setInt32(22, h, true); dv.setUint16(26, 1, true); dv.setUint16(28, 8, true); dv.setUint32(34, row * h, true); dv.setUint32(46, 256, true);
    for (let i = 0; i < 256; i++) { b[54 + i * 4] = i; b[55 + i * 4] = i; b[56 + i * 4] = i; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b[1078 + (h - 1 - y) * row + x] = px[y * w + x];
    let s = ""; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return `<img alt="synthetic site photo" src="data:image/bmp;base64,${btoa(s)}" style="width:${W * scale}px;max-width:100%;border-radius:6px;display:block">`;
  }
  const cache = {}; const img = (p, s) => cache[p.id + s] || (cache[p.id + s] = bmp(p.px, s));
  let current = "v1", sel = 0; const own = Object.assign({}, V.v1);
  const opts = () => (current === "own" ? own : V[current]);
  const RES = { right: '<span class="pill good">right</span>', caught: '<span class="pill good">bad evidence caught</span>', "bad passed": '<span class="pill bad">bad evidence passed</span>', "good rejected": '<span class="pill warn">good photo rejected</span>' };
  function map(x, o) {
    const p = x.p, S = SITES[p.site], pts = S.line.concat([p.gps, p.truePos, x.info.pos]).concat(p.site === "K1" ? SITES.K2.line : []);
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), pad = 60, x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
    const Wd = 460, sc = Math.min((Wd - 20) / (x1 - x0), 220 / (y1 - y0)), Hd = (y1 - y0) * sc + 20, X = (v) => 10 + (v - x0) * sc, Y = (v) => Hd - 10 - (v - y0) * sc;
    const line = (L, col, w) => `<polyline fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" points="${L.map((q) => `${X(q[0]).toFixed(1)},${Y(q[1]).toFixed(1)}`).join(" ")}"/>`;
    const geo = o.loc === "circle" ? `<circle cx="${X(S.pin[0])}" cy="${Y(S.pin[1])}" r="${TH.circle * sc}" fill="rgba(47,91,234,.06)" stroke="#2f5bea" stroke-dasharray="4 3"/>` : line(S.line, "rgba(47,91,234,.14)", Math.max(2, 2 * TH.corridor * sc));
    return `<div class="label">Local grid (metres, invented): site line, ${o.loc === "circle" ? "pin circle" : "corridor"} and the photo's fix</div><svg viewBox="0 0 ${Wd} ${Hd.toFixed(0)}" style="width:100%;max-width:${Wd}px;background:#fff">${geo}${p.site === "K1" ? line(SITES.K2.line, "#c9ccd4", 4) + `<text x="${X(SITES.K2.pin[0])}" y="${Y(SITES.K2.pin[1]) - 8}" font-size="10" text-anchor="middle" fill="#5d6170">neighbouring site K2</text>` : ""}${line(S.line, "#17181c", 3)}
      <circle cx="${X(p.gps[0])}" cy="${Y(p.gps[1])}" r="${Math.max(3, p.acc * sc)}" fill="rgba(179,38,30,.15)" stroke="#b3261e"/><circle cx="${X(p.gps[0])}" cy="${Y(p.gps[1])}" r="3" fill="#b3261e"/>
      ${x.info.pos !== p.gps ? `<circle cx="${X(x.info.pos[0])}" cy="${Y(x.info.pos[1])}" r="4" fill="#1f7a4d"/>` : ""}
      <text x="12" y="14" font-size="10" fill="#5d6170">${(x1 - x0).toFixed(0)} m across</text></svg>
      <div class="small note"><span style="color:#b3261e">●</span> recorded fix with its accuracy circle${x.info.pos !== p.gps ? ' · <span style="color:#1f7a4d">●</span> position this checker used' : ""} · black: ${esc(S.name)}</div>`;
  }
  function render() {
    const o = opts(), R = score(o);
    $("bld-tabs").innerHTML = ["v1", "v2", "own"].map((k) => `<button class="${k === current ? "on" : ""}" data-k="${k}">${k === "own" ? "Your checker" : "Checker " + k}</button>`).join("");
    const dis = current === "own" ? "" : "disabled";
    $("bld-opts").innerHTML = `<div class="label">What this checker does ${current === "own" ? "(change it)" : "(pick ‘Your checker’ to change it)"}</div>` + OPTS.map((x) => x.sel
      ? `<label class="small" style="display:block;margin:5px 0">${esc(x.label)} <select data-o="${x.k}" style="width:auto;display:inline-block;max-width:100%" ${dis}>${x.sel.map(([v, l]) => `<option value="${v}" ${o[x.k] === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
      : `<label class="small" style="display:block;margin:3px 0"><input type="checkbox" data-o="${x.k}" ${o[x.k] ? "checked" : ""} ${dis}> ${esc(x.label)}</label>`).join("") +
      `<div class="note small" style="margin-top:6px">Always checked: the photo date matches the site diary date of its task. Both versions were tuned on street trench photos from site K1; every threshold is a placeholder.</div>`;
    const card = (l, v, note, bad) => `<div class="card"><div class="label">${l}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${v}</div><div class="note">${note}</div></div>`;
    const a = R.all;
    $("bld-stats").innerHTML = card("Bad evidence caught", `${a.caught}/${a.bad}`, `${a.reason} of them for the hand-marked reason`, a.caught < a.bad) + card("Good photos rejected", `${a.fr}/${a.good}`, "photos that prove their work phase but would be sent back to the crew", a.fr > 0) +
      `<div class="card" style="grid-column:1/-1"><div class="label">By site type: tuned on the street trench, never tuned on the road</div><table><tr><th>Site type</th><th>Bad caught</th><th>Good rejected</th><th>Photos right</th></tr>${[["Street trench (K1)", R.K], ["Road (R1)", R.R]].map(([n, x]) => `<tr><td>${n}</td><td>${x.caught}/${x.bad}</td><td>${x.fr}/${x.good}</td><td>${x.right}/${x.n}</td></tr>`).join("")}</table></div>`;
    $("bld-table").innerHTML = `<tr><th>Photo</th><th></th><th>Work phase</th><th>Trap</th><th>Hand mark</th><th>This checker</th><th>Result</th></tr>` + R.S.map((x, i) =>
      `<tr data-i="${i}" style="cursor:pointer;${i === sel ? "background:var(--accent-soft)" : ""}"><td><b>${x.p.id}</b><div class="small note">${x.p.site}, ${x.p.worker}</div></td><td style="width:70px">${img(x.p, 0.7)}</td><td class="small">${esc(x.t.phase)}<div class="note">${esc(x.t.item)}</div></td><td class="small">${esc(x.p.trap)}</td>
      <td class="small">${x.p.gold.ok ? '<span class="pill good">proves it</span>' : `<span class="pill bad">does not prove it</span><div class="note">${x.p.gold.reason}</div>`}</td><td class="small">${x.accept ? "accept" : "reject"}${x.accept ? "" : `<div class="note">${[...new Set(x.why.map((w) => w.k))].join(", ")}</div>`}</td><td>${RES[x.res]}</td></tr>`).join("");
    const x = R.S[sel], p = x.p, t = x.t, m = p.m, dupQ = x.info.dup && x.info.dup.h <= TH.hash ? x.info.dup.q : null;
    $("bld-find").innerHTML = `<div class="label">${p.id} · ${esc(SITES[p.site].name)} · ${esc(t.phase)}, ${esc(t.item)}</div>
      <div class="small"><span class="pill ${p.gold.ok ? "good" : "bad"}">${p.gold.ok ? "proves it" : "does not prove it: " + p.gold.reason}</span> ${esc(p.gold.why)}</div>
      <div class="label" style="margin-top:12px">This checker says: ${x.accept ? "accept" : "reject"} ${RES[x.res]}</div><div class="small">${x.why.length ? x.why.map((w) => esc(w.txt)).join("; ") : "all checks passed"}</div>
      <div class="grid2" style="margin-top:12px"><div><div class="label">The photo (drawn in code, synthetic)</div>${img(p, 3)}${dupQ ? `<div class="label" style="margin-top:8px">Nearest earlier photo: ${dupQ.id} (${esc(TASKS[dupQ.task].item)})</div>${img(dupQ, 1.6)}` : ""}</div><div>${map(x, o)}</div></div>`;
    $("bld-rec").innerHTML = `<div class="label">Photo record ${p.id} (synthetic)</div><div class="tablewrap" style="border:0"><table>
      <tr><td>Worker and task</td><td class="small">${p.worker} · task ${p.task}: ${esc(t.phase)}, ${esc(t.item)} · site diary date ${t.date}${t.compacted ? ` · compaction log ends ${t.compacted}` : ""}</td></tr>
      <tr><td>Time</td><td class="small">verified timestamp ${p.ver} · phone clock ${p.dev}${p.ver !== p.dev ? ` <span class="pill warn">differs by ${Math.round(tmin(p.ver) - tmin(p.dev))} min</span>` : ""}</td></tr>
      <tr><td>GPS</td><td class="small">E ${p.gps[0].toFixed(1)} m, N ${p.gps[1].toFixed(1)} m on the local grid, accuracy ${p.acc} m · ${Math.round(distLine(p.site, p.gps))} m from the site line, ${Math.round(Math.hypot(p.gps[0] - SITES[p.site].pin[0], p.gps[1] - SITES[p.site].pin[1]))} m from the site pin · ${esc(x.info.fix)}</td></tr>
      <tr><td>Image measures</td><td class="small">mean brightness ${m.bright.toFixed(0)} · best stick signal to noise ${m.stick.snr.toFixed(1)} at column ${m.stick.x} · average hash <span class="mono">${m.hash.join("").match(/.{4}/g).map((q) => parseInt(q, 2).toString(16)).join("")}</span></td></tr></table></div>
      <div class="note small" style="margin-top:8px">Photos are 96 × 64 grey-scale images drawn from a seeded random generator: trench, layer or road scenes with a pipe, joint ring or measuring stick (alternating 6-pixel bands). The stick is found as the 4-pixel column band whose vertical profile varies most, and its signal to noise is that profile's spread over the pixel noise estimated from horizontal differences. Thresholds and the rule that a thickness or depth photo needs a readable stick are simplified placeholders, not InfraRYL quality requirements.</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    $("bld-tabs").onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; current = b.dataset.k; render(); };
    $("bld-opts").onchange = (ev) => { const k = ev.target.dataset.o; if (!k || current !== "own") return; const sp = OPTS.find((q) => q.k === k); own[k] = sp && sp.sel ? ev.target.value : ev.target.checked; render(); };
    $("bld-table").onclick = (ev) => { const tr = ev.target.closest("tr[data-i]"); if (!tr) return; sel = +tr.dataset.i; render(); };
    render();
  });
})();
