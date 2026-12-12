/* Creator cut pack planner and hook test (demo). Pick a partner restaurant's raw creator footage and a cut length and
   get a timed 9:16 shot list for Reels and TikTok (timestamps that add up, on-screen captions, where the hook ends)
   plus 3 to 5 hook versions for the first 2 to 3 seconds. A results sheet scores each hook version on redemptions per
   view, per platform, with Wilson 95% intervals and names a winner only when its interval clears every other one.
   All restaurants, offers, footage descriptions and numbers are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const P = "up";
  const CONV = "Redemptions";
  // Planning rule of thumb used here (not a standard): an on-screen caption needs about 1 s per 3 words to be read.
  const WPS = 3;
  // Beats the body is built from. min/max in seconds, w = share of spare time, pri = 1 kept in every cut,
  // 2 from 30 s, 3 from 45 s, 4 only in 60 s cuts. Clip descriptions stand for one creator's raw vertical footage.
  const SCEN = [
    {
      name: "Brasa Verde (taqueria)", job: "Invented partner: Brasa Verde, a taqueria at 123 Example St. Raw footage: 38 vertical phone clips, about 9 minutes, from one creator visit. Offer: free churros with any taco plate; each hook version carries its own code (BRASA9A, BRASA9B and so on) so redemptions can be split by version.",
      beats: [
        { id: "arrive", pri: 1, min: 2.5, max: 5, w: 1.5, shot: "Creator walks in under the sign; one second of street first.", cap: "Tuesday night at Brasa Verde" },
        { id: "order", pri: 2, min: 2.5, max: 6, w: 1.5, shot: "Creator orders at the counter, menu board in frame.", cap: "Ordered the birria plate" },
        { id: "kitchen", pri: 1, min: 3, max: 10, w: 2, shot: "Kitchen close-up: tortillas on the plancha, consommé ladled.", cap: "Made to order, right there" },
        { id: "money", pri: 1, min: 3, max: 10, w: 2.5, shot: "Cheese pull and consommé dip, slowed to 50%.", cap: "That dip though" },
        { id: "bite", pri: 1, min: 3, max: 8, w: 2, shot: "First bite and reaction, no cut mid-chew.", cap: "Honest first bite" },
        { id: "room", pri: 3, min: 2.5, max: 6, w: 1.5, shot: "Wide of the full room, tables turning over.", cap: "Packed by 7:30" },
        { id: "extra", pri: 4, min: 3, max: 7, w: 1.5, shot: "Horchata pour and a friend's first sip.", cap: "Get the horchata too" },
        { id: "offer", pri: 1, min: 3, max: 6, w: 1.5, shot: "Offer card over the plate: free churros, code BRASA9{v}, valid dates.", cap: "Show code BRASA9{v}: free churros" },
        { id: "cta", pri: 1, min: 2, max: 4, w: 1, shot: "Address pin and hours; creator points down to the location tag.", cap: "123 Example St, open till 11" },
      ],
      hooks: [
        { v: "A", type: "Food first", dur: 2, shot: "Cheese pull on frame 1, no text for the first half second.", cap: "Birria cheese pull, no filter" },
        { v: "B", type: "Offer first", dur: 2.5, shot: "Offer card over a full plate, creator's hand sliding it in.", cap: "Free churros if you show this" },
        { v: "C", type: "Question", dur: 2.5, shot: "Creator to camera, mid-walk, sign behind.", cap: "Is this the best birria in town?" },
        { v: "D", type: "Crowd", dur: 2, shot: "Line out the door, handheld from the street.", cap: "Why is there a line?" },
        { v: "E", type: "Reaction first", dur: 3, shot: "First-bite reaction, then a rewind effect back to the door.", cap: "Her face after one bite. Rewind." },
      ],
      // synthetic true redemption rate per view for each hook, per platform, and weekly views per version per platform
      rates: [[0.0026, 0.0031, 0.0022, 0.0024, 0.0028], [0.0056, 0.0030, 0.0021, 0.0026, 0.0029]], views: [7000, 9000],
    },
    {
      name: "Noodle House 9 (noodle bar)", job: "Invented partner: Noodle House 9, a hand-pulled noodle bar at 45 Example Rd. Raw footage: 27 vertical phone clips, about 6 minutes, from one creator visit. Offer: free dumplings with two bowls; each hook version carries its own code (NOODLE9A, NOODLE9B and so on).",
      beats: [
        { id: "arrive", pri: 1, min: 2.5, max: 5, w: 1.5, shot: "Creator pushes through the door; steam on the window.", cap: "Lunch at Noodle House 9" },
        { id: "order", pri: 2, min: 2.5, max: 6, w: 1.5, shot: "Ordering at the bar, two bowls on the ticket.", cap: "Two bowls, one spicy" },
        { id: "kitchen", pri: 1, min: 3, max: 9, w: 2.5, shot: "Chef stretches and slaps the dough, noodles split by hand.", cap: "Pulled by hand to order" },
        { id: "money", pri: 1, min: 3, max: 10, w: 2, shot: "Noodles drop into the broth, steam rises, chili oil goes on.", cap: "Straight into the broth" },
        { id: "bite", pri: 1, min: 3, max: 8, w: 2, shot: "First slurp and reaction, no cut mid-bite.", cap: "Honest first slurp" },
        { id: "room", pri: 3, min: 2.5, max: 6, w: 1.5, shot: "Every stool at the counter taken.", cap: "Every stool taken at noon" },
        { id: "extra", pri: 4, min: 3, max: 7, w: 1.5, shot: "Close-up of the chili oil jar, spoon in.", cap: "Add the chili oil" },
        { id: "offer", pri: 1, min: 3, max: 6, w: 1.5, shot: "Offer card next to the bowls: free dumplings, code NOODLE9{v}, valid dates.", cap: "Code NOODLE9{v}: free dumplings" },
        { id: "cta", pri: 1, min: 2, max: 4, w: 1, shot: "Address pin and hours over the storefront.", cap: "45 Example Rd, open till 10" },
      ],
      hooks: [
        { v: "A", type: "Food first", dur: 2.5, shot: "Noodles stretched across the frame on frame 1.", cap: "Hand-pulled, right in front of you" },
        { v: "B", type: "Offer first", dur: 2, shot: "Offer card held up next to a steaming bowl.", cap: "Free dumplings. Show this video." },
        { v: "C", type: "Creator to camera", dur: 3, shot: "Creator to camera at the counter, bowl arriving.", cap: "I didn't expect this from a noodle bar" },
        { v: "D", type: "Sound first", dur: 2, shot: "Dough slapping the counter at full volume, caption after 1 s.", cap: "Listen." },
      ],
      rates: [[0.0024, 0.0047, 0.0026, 0.0023], [0.0027, 0.0051, 0.0029, 0.0031]], views: [6500, 8000],
    },
    {
      name: "Sunny Side Café (brunch)", job: "Invented partner: Sunny Side Café, a brunch café at 8 Example Ln. Raw footage: 31 vertical phone clips, about 7 minutes, from one creator visit. Offer: free coffee with any brunch plate before 11; each hook version carries its own code (SUNNY9A, SUNNY9B and so on).",
      beats: [
        { id: "arrive", pri: 1, min: 2.5, max: 5, w: 1.5, shot: "Creator walks up to the café, sun on the sign.", cap: "Saturday brunch at Sunny Side" },
        { id: "order", pri: 2, min: 2.5, max: 6, w: 1.5, shot: "Ordering at the table, menu in hand.", cap: "Pancakes and a flat white" },
        { id: "kitchen", pri: 1, min: 3, max: 10, w: 2, shot: "Pancakes flipped on the griddle, stack built.", cap: "Stacked to order" },
        { id: "money", pri: 1, min: 3, max: 10, w: 2.5, shot: "Syrup pour over the stack, slowed to 50%.", cap: "The syrup pour" },
        { id: "bite", pri: 1, min: 3, max: 8, w: 2, shot: "First forkful and reaction, no cut mid-bite.", cap: "Honest first bite" },
        { id: "room", pri: 3, min: 2.5, max: 6, w: 1.5, shot: "Wait list board by the door, every table full.", cap: "Worth the Saturday wait" },
        { id: "extra", pri: 4, min: 3, max: 7, w: 1.5, shot: "Latte art close-up, cup turned to camera.", cap: "And the flat white" },
        { id: "offer", pri: 1, min: 3, max: 6, w: 1.5, shot: "Offer card by the plate: free coffee before 11, code SUNNY9{v}, valid dates.", cap: "Code SUNNY9{v}: free coffee before 11" },
        { id: "cta", pri: 1, min: 2, max: 4, w: 1, shot: "Address pin and brunch hours over the front window.", cap: "8 Example Ln, brunch till 2" },
      ],
      hooks: [
        { v: "A", type: "Food first", dur: 2, shot: "Syrup pour on frame 1.", cap: "Watch this syrup pour" },
        { v: "B", type: "Offer first", dur: 2.5, shot: "Offer card over a coffee cup.", cap: "Free coffee with brunch, this week" },
        { v: "C", type: "Question", dur: 2, shot: "Creator to camera in the queue.", cap: "Worth the Saturday wait?" },
        { v: "D", type: "Crowd", dur: 2.5, shot: "Wait list board, full, handheld.", cap: "This wait list at 9 am" },
        { v: "E", type: "Ending first", dur: 3, shot: "Empty plate first, then a rewind effect to the full stack.", cap: "Gone in four minutes. Rewind." },
      ],
      rates: [[0.0030, 0.0034, 0.0029, 0.0027, 0.0033], [0.0031, 0.0035, 0.0028, 0.0030, 0.0036]], views: [6000, 7500],
    },
  ];
  const PLATS = ["Reels", "TikTok"];
  const ROUNDS = ["After week 1", "After week 3"];
  const MAXPRI = { 30: 2, 45: 3, 60: 4 };

  const $ = (id) => document.getElementById(P + "-" + id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const words = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);
  // time in half-seconds -> m:ss.s
  const fmt = (h) => { const s = h / 2, m = Math.floor(s / 60), r = s - 60 * m; return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1); };
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  // Spread the body time (in half-seconds) over the beats: every beat gets its minimum, spare time goes by weight up to
  // each beat's maximum, and leftover half-seconds go one at a time to the beat that is shortest for its weight.
  function allocate(beats, bodyH) {
    const lo = beats.map((b) => Math.round(b.min * 2)), hi = beats.map((b) => Math.round(b.max * 2));
    const d = lo.slice(); let rest = bodyH - sum(d);
    if (rest < 0) return null;
    while (rest > 0) {
      const open = beats.map((_, i) => i).filter((i) => d[i] < hi[i]);
      if (!open.length) return null;
      const W = sum(open.map((i) => beats[i].w)); let given = 0;
      for (const i of open) { const add = Math.min(hi[i] - d[i], Math.floor((rest * beats[i].w) / W)); d[i] += add; given += add; }
      if (!given) { const i = open.reduce((a, b) => (d[b] / beats[b].w < d[a] / beats[a].w ? b : a)); d[i] += 1; given = 1; }
      rest -= given;
    }
    return d;
  }
  function plan(sc, lenS, hook) {
    const hookH = Math.round(hook.dur * 2), bodyH = lenS * 2 - hookH;
    let beats = sc.beats.filter((b) => b.pri <= MAXPRI[lenS]);
    const dropped = sc.beats.filter((b) => b.pri > MAXPRI[lenS]).map((b) => b.cap);
    while (sum(beats.map((b) => Math.round(b.min * 2))) > bodyH) { // safety: drop the lowest-priority beat if minimums do not fit
      const worst = beats.reduce((a, b) => (b.pri >= a.pri ? b : a));
      if (worst.pri === 1) break;
      beats = beats.filter((b) => b !== worst); dropped.push(worst.cap);
    }
    const d = allocate(beats, bodyH);
    if (!d) return { error: "These beats cannot fill " + lenS + " s within their limits." };
    const rows = [{ n: 1, t0: 0, t1: hookH, shot: hook.shot, cap: hook.cap, note: "Hook " + hook.v + " (" + hook.type + "); hook ends at " + fmt(hookH), hook: true }];
    let t = hookH;
    beats.forEach((b, i) => { rows.push({ n: i + 2, t0: t, t1: t + d[i], shot: b.shot.replace("{v}", hook.v), cap: b.cap.replace("{v}", hook.v), note: b.id === "cta" ? "Call to action" : i === 0 ? "Body starts; same footage for every hook version" : "" }); t += d[i]; });
    rows.forEach((r) => { r.dur = r.t1 - r.t0; r.wps = words(r.cap) / (r.dur / 2); r.tight = r.wps > WPS; });
    const contiguous = rows.every((r, i) => i === 0 || r.t0 === rows[i - 1].t1);
    const durSum = sum(rows.map((r) => r.dur));
    return { rows, hookH, lenS, durSum, end: rows[rows.length - 1].t1, contiguous, ok: contiguous && durSum === lenS * 2 && rows[rows.length - 1].t1 === lenS * 2, dropped };
  }

  // ---------- results sheet ----------
  const Z = 1.96;
  function wilson(k, n) { if (!n) return [0, 1]; const p = k / n, d = 1 + (Z * Z) / n, c = (p + (Z * Z) / (2 * n)) / d, h = (Z * Math.sqrt((p * (1 - p)) / n + (Z * Z) / (4 * n * n))) / d; return [Math.max(0, c - h), Math.min(1, c + h)]; }
  function binom(r, n, p) { let k = 0; for (let i = 0; i < n; i++) if (r() < p) k++; return k; }
  function sample(si, pi) {
    const sc = SCEN[si], r = rng(5200 + 37 * si + 11 * pi), w1 = [], w3 = [];
    sc.hooks.forEach((h, i) => {
      const v1 = Math.round(sc.views[pi] * (0.85 + 0.3 * r())), c1 = binom(r, v1, sc.rates[pi][i]);
      const v2 = Math.round(2 * sc.views[pi] * (0.85 + 0.3 * r())), c2 = binom(r, v2, sc.rates[pi][i]);
      w1.push({ v: h.v, type: h.type, views: v1, conv: c1 });
      w3.push({ v: h.v, type: h.type, views: v1 + v2, conv: c1 + c2 });
    });
    return [w1, w3];
  }
  function separated(rows, m) { // with every count scaled by m, does the leader's interval clear all others?
    const s = rows.map((x) => ({ ...x, ci: wilson(x.conv * m, x.views * m) }));
    const L = s.reduce((a, b) => (b.conv / b.views > a.conv / a.views ? b : a));
    return s.every((x) => x === L || L.ci[0] > x.ci[1]);
  }
  function judge(rows) {
    const out = rows.map((x) => ({ ...x, rate: x.conv / x.views, ci: wilson(x.conv, x.views) }));
    const L = out.reduce((a, b) => (b.rate > a.rate ? b : a));
    const tie = out.some((x) => x !== L && x.rate === L.rate);
    const winner = !tie && out.every((x) => x === L || L.ci[0] > x.ci[1]);
    out.forEach((x) => { x.status = x === L ? (winner ? "winner" : "leader") : x.ci[1] < L.ci[0] ? "behind" : "overlaps"; });
    let mult = null;
    if (!winner && !tie) { for (let m = 1.05; m <= 100; m = +(m + 0.05).toFixed(2)) if (separated(rows, m)) { mult = m; break; } }
    const totalViews = sum(rows.map((x) => x.views));
    return { rows: out, leader: L, winner, tie, mult, extraViews: mult ? Math.round(totalViews * (mult - 1)) : null, overlapping: out.filter((x) => x.status === "overlaps").map((x) => x.v) };
  }
  function parse(text) {
    const rows = [], errs = [], seen = {};
    text.split(/\r?\n/).forEach((line, i) => {
      if (!line.trim()) return;
      const c = line.split(/[,\t;]/).map((x) => x.trim());
      if (c.length < 3) { errs.push("Line " + (i + 1) + ": need version, views, " + CONV.toLowerCase() + "."); return; }
      if (!/^\d+$/.test(c[1]) && rows.length === 0 && !errs.length && i === 0) return; // header line
      if (!/^\d+$/.test(c[1]) || !/^\d+$/.test(c[2])) { errs.push("Line " + (i + 1) + ": views and " + CONV.toLowerCase() + " must be whole numbers."); return; }
      const v = +c[1], k = +c[2];
      if (!c[0]) { errs.push("Line " + (i + 1) + ": missing version name."); return; }
      if (seen[c[0]]) { errs.push("Line " + (i + 1) + ": version " + c[0] + " appears twice."); return; }
      if (v === 0) { errs.push("Line " + (i + 1) + ": views must be above 0."); return; }
      if (k > v) { errs.push("Line " + (i + 1) + ": more " + CONV.toLowerCase() + " than views."); return; }
      seen[c[0]] = 1; rows.push({ v: c[0], type: c[3] || "", views: v, conv: k });
    });
    if (!errs.length && rows.length < 2) errs.push("Need at least 2 versions.");
    if (rows.length > 12) errs.push("At most 12 versions.");
    return { rows, errs };
  }
  const per1k = (x) => (x * 1000).toFixed(1);

  // ---------- rendering ----------
  const state = { si: 0, pi: 1, round: 1, custom: null, tab: "plan" };
  function timeline(p) {
    const W = 900, H = 64, x = (h) => 10 + ((W - 20) * h) / (p.lenS * 2);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Timeline of the cut">`;
    p.rows.forEach((r) => { s += `<rect x="${x(r.t0) + 0.5}" y="8" width="${Math.max(1, x(r.t1) - x(r.t0) - 1)}" height="26" rx="3" fill="${r.hook ? "#2f5bea" : r.tight ? "#f3d48b" : "#dfe5f3"}"/><text x="${(x(r.t0) + x(r.t1)) / 2}" y="26" font-size="12" text-anchor="middle" fill="${r.hook ? "#fff" : "#17181c"}">${r.n}</text>`; });
    for (let t = 0; t <= p.lenS; t += 5) s += `<line x1="${x(2 * t)}" x2="${x(2 * t)}" y1="36" y2="42" stroke="#8b93a7"/><text x="${x(2 * t)}" y="56" font-size="11" text-anchor="middle" fill="#5d6170">${t}s</text>`;
    s += `<line x1="${x(p.hookH)}" x2="${x(p.hookH)}" y1="2" y2="40" stroke="#b3261e" stroke-width="2"/>`;
    return s + `</svg><div class="small note">Blue: hook. Red line: hook ends at ${fmt(p.hookH)}. Yellow: caption has more than ${WPS} words per second of screen time.</div>`;
  }
  function renderPlan() {
    const sc = SCEN[state.si], lenS = +$("len").value, hook = sc.hooks[+$("hook").value];
    const p = plan(sc, lenS, hook);
    $("job").textContent = sc.job;
    if (p.error) { $("sum").innerHTML = `<div class="err">${esc(p.error)}</div>`; return; }
    const tight = p.rows.filter((r) => r.tight).length;
    $("sum").innerHTML = `<div class="card"><div class="label">Cut length</div><div class="stat">${(p.end / 2).toFixed(1)} <small>s, ${p.rows.length} shots</small></div><div class="small">${p.ok ? '<span class="pill good">adds up</span>' : '<span class="pill bad">does not add up</span>'} shot lengths sum to ${(p.durSum / 2).toFixed(1)} s, no gaps</div></div>
      <div class="card"><div class="label">Hook ends at</div><div class="stat">${fmt(p.hookH)}</div><div class="small">Version ${hook.v}: ${esc(hook.type)}. The body after it is the same footage for every version, retimed so the cut stays at ${lenS} s.</div></div>
      <div class="card"><div class="label">Caption check</div><div class="stat">${p.rows.length - tight}<small> of ${p.rows.length} readable</small></div><div class="small">${tight ? `<span class="pill warn">${tight} tight</span> shorten the caption or give the shot more time` : '<span class="pill good">all fit</span> at ' + WPS + " words per second or fewer"}${p.dropped.length ? `. Left out at ${lenS} s: ${p.dropped.map((c) => "\u201c" + esc(c) + "\u201d").join(", ")}` : ""}</div></div>`;
    $("tl").innerHTML = timeline(p);
    $("shots").innerHTML = `<tr><th>#</th><th>In</th><th>Out</th><th>Length</th><th>Creator clip (9:16)</th><th>On-screen caption</th><th>Note</th></tr>` +
      p.rows.map((r) => `<tr${r.hook ? ' style="background:#e8eefe"' : ""}><td>${r.n}</td><td class="mono">${fmt(r.t0)}</td><td class="mono">${fmt(r.t1)}</td><td class="mono">${(r.dur / 2).toFixed(1)} s</td><td class="small">${esc(r.shot)}</td><td><b>${esc(r.cap)}</b><div class="small note">${words(r.cap)} words, ${r.wps.toFixed(1)}/s ${r.tight ? '<span class="pill warn">tight</span>' : ""}</div></td><td class="small">${esc(r.note)}</td></tr>`).join("");
    $("hooks").innerHTML = `<tr><th>Version</th><th>Hook type</th><th>Length</th><th>First shot</th><th>Caption</th><th></th></tr>` +
      sc.hooks.map((h, i) => `<tr${i === +$("hook").value ? ' style="background:#e8eefe"' : ""}><td><b>${h.v}</b></td><td>${esc(h.type)}</td><td class="mono">${h.dur.toFixed(1)} s</td><td class="small">${esc(h.shot)}</td><td>${esc(h.cap)}</td><td><button class="btn small ghost" data-h="${i}">Use</button></td></tr>`).join("");
    const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
    $("csv").textContent = ["shot,in,out,length_s,footage,caption,note"].concat(p.rows.map((r) => [r.n, fmt(r.t0), fmt(r.t1), (r.dur / 2).toFixed(1), q(r.shot), q(r.cap), q(r.note)].join(","))).join("\n");
  }
  function plot(J) {
    const rows = J.rows, W = 760, rowH = 30, H = rows.length * rowH + 34, x0 = 150, x1 = W - 20;
    const top = Math.max(...rows.map((r) => r.ci[1])) * 1.1 || 0.01, x = (v) => x0 + ((x1 - x0) * v) / top;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${CONV} per 1,000 views with 95% Wilson intervals">`;
    const step = top * 1000 > 20 ? 5 : top * 1000 > 8 ? 2 : 1;
    for (let t = 0; t <= top * 1000; t += step) s += `<line x1="${x(t / 1000)}" x2="${x(t / 1000)}" y1="4" y2="${H - 24}" stroke="#ecebe5"/><text x="${x(t / 1000)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#5d6170">${t}</text>`;
    s += `<line x1="${x(J.leader.ci[0])}" x2="${x(J.leader.ci[0])}" y1="4" y2="${H - 24}" stroke="#2f5bea" stroke-dasharray="4 3"/>`;
    rows.forEach((r, i) => {
      const y = 18 + i * rowH, col = r.status === "winner" ? "#1f7a4d" : r.status === "leader" ? "#2f5bea" : r.status === "behind" ? "#8b93a7" : "#8a5a00";
      s += `<text x="${x0 - 10}" y="${y + 4}" font-size="12.5" text-anchor="end" fill="#17181c">${esc(r.v)}${r.type ? " · " + esc(r.type).slice(0, 16) : ""}</text><line x1="${x(r.ci[0])}" x2="${x(r.ci[1])}" y1="${y}" y2="${y}" stroke="${col}" stroke-width="3"/><circle cx="${x(r.rate)}" cy="${y}" r="5" fill="${col}"/>`;
    });
    return s + `</svg><div class="small note">${CONV} per 1,000 views. Dot: observed rate. Line: 95% Wilson interval. Dashed: the leader's lower bound; a version wins only when no other line reaches it.</div>`;
  }
  function renderRes() {
    const rows = state.custom || sample(state.si, state.pi)[state.round];
    $("round").innerHTML = ROUNDS.map((n, i) => `<button data-r="${i}" class="${!state.custom && state.round === i ? "on" : ""}">${n}</button>`).join("") + (state.custom ? '<button class="on" data-r="c">My numbers</button>' : "");
    const J = judge(rows), L = J.leader;
    let v;
    if (J.winner) v = `<div class="callout"><span class="pill good">Winner: ${esc(L.v)}</span> ${esc(L.type)} gets ${per1k(L.rate)} ${CONV.toLowerCase()} per 1,000 views (95% interval ${per1k(L.ci[0])} to ${per1k(L.ci[1])}). Its lower bound is above the upper bound of every other version, so ${esc(L.v)} is the version to keep running on ${state.custom ? "this placement" : PLATS[state.pi]} and the one new hooks should be tested against.</div>`;
    else if (J.tie) v = `<div class="callout warn"><span class="pill warn">No winner</span> Two versions have the same rate.</div>`;
    else v = `<div class="callout warn"><span class="pill warn">No winner yet</span> ${esc(L.v)} leads with ${per1k(L.rate)} per 1,000 views (95% interval ${per1k(L.ci[0])} to ${per1k(L.ci[1])}), but its interval still overlaps ${esc(J.overlapping.join(", "))}. ${J.mult ? `If these rates held, the intervals would separate at about ${J.mult.toFixed(2)}x the current views, roughly ${J.extraViews.toLocaleString("en-US")} more views across all versions.` : "At these rates the intervals would not separate within 100x the current views."} ${J.mult && J.mult <= 5 ? "Keep every version running on the same budget until then." : "That is a lot of extra spend for a small difference; it may be cheaper to treat these versions as tied and test a new hook against them."}</div>`;
    $("verdict").innerHTML = v;
    $("rtab").innerHTML = `<tr><th>Version</th><th>Hook type</th><th>Views</th><th>${CONV}</th><th>Per 1,000 views</th><th>95% Wilson interval</th><th>Status</th></tr>` +
      J.rows.map((r) => `<tr><td><b>${esc(r.v)}</b></td><td>${esc(r.type)}</td><td class="mono">${r.views.toLocaleString("en-US")}</td><td class="mono">${r.conv}</td><td class="mono">${per1k(r.rate)}</td><td class="mono">${per1k(r.ci[0])} to ${per1k(r.ci[1])}</td><td>${{ winner: '<span class="pill good">winner</span>', leader: '<span class="pill info">leader</span>', overlaps: '<span class="pill warn">overlaps leader</span>', behind: '<span class="pill bad">behind</span>' }[r.status]}${r.conv < 10 ? ' <span class="small note">under 10 ' + CONV.toLowerCase() + "</span>" : ""}</td></tr>`).join("");
    $("plot").innerHTML = plot(J);
    if (!state.custom) $("paste").value = "version,views," + CONV.toLowerCase().replace("-", "_") + ",hook_type\n" + rows.map((r) => [r.v, r.views, r.conv, r.type].join(",")).join("\n");
  }
  function render() { renderPlan(); renderRes(); }
  function init() {
    $("sc").innerHTML = SCEN.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join("");
    const fillHooks = () => { $("hook").innerHTML = SCEN[state.si].hooks.map((h, i) => `<option value="${i}">${h.v}: ${esc(h.type)} (${h.dur.toFixed(1)} s)</option>`).join(""); };
    fillHooks();
    $("sc").onchange = () => { state.si = +$("sc").value; state.custom = null; $("err").textContent = ""; fillHooks(); render(); };
    $("len").onchange = renderPlan; $("hook").onchange = renderPlan;
    $("hooks").onclick = (e) => { const b = e.target.closest("button[data-h]"); if (b) { $("hook").value = b.dataset.h; renderPlan(); } };
    $("tabs").onclick = (e) => {
      const b = e.target.closest("button[data-t]"); if (!b) return; state.tab = b.dataset.t;
      Array.from($("tabs").children).forEach((x) => x.classList.toggle("on", x === b));
      $("plan").style.display = state.tab === "plan" ? "" : "none"; $("res").style.display = state.tab === "res" ? "" : "none";
    };
    $("plat").innerHTML = PLATS.map((n, i) => `<option value="${i}">${n}</option>`).join(""); $("plat").value = String(state.pi);
    $("plat").onchange = () => { state.pi = +$("plat").value; state.custom = null; $("err").textContent = ""; renderRes(); };
    $("round").onclick = (e) => { const b = e.target.closest("button[data-r]"); if (!b || b.dataset.r === "c") return; state.round = +b.dataset.r; state.custom = null; $("err").textContent = ""; renderRes(); };
    $("run").onclick = () => { const r = parse($("paste").value); if (r.errs.length) { $("err").textContent = r.errs.join(" "); return; } $("err").textContent = ""; state.custom = r.rows; renderRes(); };
    $("help").innerHTML = `One line per hook version: <code>version,views,${CONV.toLowerCase().replace("-", "_")}</code>, and optionally the hook type. A header line is fine. Comma, tab or semicolon separated, so you can paste straight from a spreadsheet. The sheet computes ${CONV.toLowerCase()} per 1,000 views, a 95% Wilson interval for each version, and names a winner only when the leader's interval sits fully above all the others. Redemptions can only be split by version when each version carries its own code, as in the cut plan. Score each platform separately, and compare versions that ran in the same weeks to the same audience with the same offer.`;
    render();
  }
  window.addEventListener("DOMContentLoaded", init);
})();
