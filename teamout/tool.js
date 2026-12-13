/* Venue match test set (demo). Synthetic retreat briefs (headcount, room policy, dates, budget, meeting space,
   airport transfer limit, region) and a generated set of venues. A checker computes which venues fit each brief,
   then scores any release of a recommender: broken constraints in its picks, precision in the first five and how
   many of the good matches it surfaced. Venues, teams, prices and dates are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const D0 = Date.UTC(2027, 0, 1), DAY = 86400000;
  const iso = (d) => new Date(D0 + d * DAY).toISOString().slice(0, 10);
  const dn = (s) => Math.round((Date.parse(s + "T00:00:00Z") - D0) / DAY);
  const REGIONS = ["Coast", "Mountains", "Lakes", "Countryside"];
  const SYL1 = ["Qor", "Vel", "Zan", "Brix", "Tul", "Mar", "Oskel", "Quen", "Druv", "Pell", "Yor", "Xan"], SYL2 = ["avio", "endor", "imar", "oquin", "ast", "uvel", "eth", "orra"];
  const KIND = ["Lodge", "Estate", "Retreat", "Hotel", "Farmhouse"];
  // 40 generated venues. Blocked dates are [first night, last night] ranges already booked.
  function makeVenues() {
    const r = rng(2027); const out = [];
    for (let i = 0; i < 40; i++) {
      const big = r() < 0.5;
      const beds = big ? 40 + Math.floor(r() * 80) : 10 + Math.floor(r() * 35);
      const meet = Math.max(16, Math.round((big ? 0.6 + r() * 1.4 : 0.5 + r() * 1.6) * beds / 5) * 5);
      const blocks = []; const nb = 1 + Math.floor(r() * 3);
      for (let b = 0; b < nb; b++) { const s = 60 + Math.floor(r() * 200); blocks.push([s, s + 2 + Math.floor(r() * 9)]); }
      out.push({ id: "V" + (901 + i), name: `${(r(), SYL1[i % 12])}${(r(), SYL2[(i + 3 * Math.floor(i / 12)) % 8])} ${KIND[Math.floor(r() * KIND.length)]}`, region: REGIONS[Math.floor(r() * 4)],
        beds, meet, rate: 110 + Math.round(r() * 30) * 10, fee: 400 + Math.round(r() * 26) * 100, transfer: 20 + Math.round(r() * 26) * 5, blocks });
    }
    return out;
  }
  const VENUES = makeVenues();
  // Two bookings that start on the last night of a brief: the edge a date check gets wrong by one day.
  const plant = (id, first, len) => VENUES.find((v) => v.id === id).blocks.push([dn(first), dn(first) + len - 1]);
  plant("V902", "2027-05-19", 4); plant("V932", "2027-07-21", 4);
  const B = (id, team, people, share, start, nights, budget, maxTransfer, region) => ({ id, team, people, share, start, nights, budget, maxTransfer, region });
  const BRIEFS = [
    B("B1", "Qelvar engineering offsite", 38, false, "2027-04-12", 3, 34000, 90, null),
    B("B2", "Morvane sales kickoff", 120, true, "2027-03-08", 2, 48000, 120, null),
    B("B3", "Zqentar leadership retreat", 14, false, "2027-05-17", 3, 17000, 60, null),
    B("B4", "Oskivo company-wide", 64, true, "2027-06-07", 3, 36000, 150, "Mountains"),
    B("B5", "Druvexa product summit", 45, false, "2027-09-13", 2, 32000, 75, null),
    B("B6", "Pelloxa design week", 22, false, "2027-08-02", 4, 30000, 120, "Coast"),
    B("B7", "Yorvex all-hands", 90, true, "2027-07-19", 3, 40000, 180, null),
    B("B8", "Tullimar board offsite", 10, false, "2027-10-04", 2, 9000, 45, null),
  ];
  const roomsNeeded = (b, twinShare) => (twinShare ? Math.ceil(b.people / 2) : b.people);
  const cost = (b, v, rooms) => rooms * b.nights * v.rate + b.nights * v.fee;
  const nightsOf = (b) => Array.from({ length: b.nights }, (_, i) => dn(b.start) + i);
  const blockedOn = (v, nights) => nights.filter((n) => v.blocks.some(([s, e]) => n >= s && n <= e));
  // The checker: every constraint, each with a reason a planner can read.
  function check(b, v) {
    const rooms = roomsNeeded(b, b.share), c = cost(b, v, rooms), bl = blockedOn(v, nightsOf(b)), broken = [];
    if (v.beds < rooms) broken.push(["bedrooms", `${v.beds} bedrooms for ${rooms} needed (${b.people} people, ${b.share ? "twin share" : "single rooms"})`]);
    if (v.meet < b.people) broken.push(["meeting room", `largest room seats ${v.meet}, group is ${b.people}`]);
    if (bl.length) broken.push(["dates", `booked on ${bl.map(iso).join(", ")}`]);
    if (c > b.budget) broken.push(["budget", `about $${c.toLocaleString("en-US")} against $${b.budget.toLocaleString("en-US")}`]);
    if (v.transfer > b.maxTransfer) broken.push(["airport transfer", `${v.transfer} min, limit ${b.maxTransfer} min`]);
    if (b.region && v.region !== b.region) broken.push(["region", `${v.region}, brief asks for ${b.region}`]);
    return { cost: c, broken };
  }
  // Good matches: every venue that breaks nothing, best first (cost per person-night, then transfer time).
  const gold = (b) => VENUES.map((v) => ({ v, ...check(b, v) })).filter((x) => !x.broken.length).sort((x, y) => x.cost - y.cost || x.v.transfer - y.v.transfer).map((x) => x.v.id);
  // Two synthetic recommender releases, written as code with realistic bugs.
  function recommender(bugs) {
    return (b) => VENUES.filter((v) => {
      const rooms = roomsNeeded(b, bugs.alwaysTwin ? true : b.share);
      if (v.beds < rooms) return false;
      if (!bugs.noMeeting && v.meet < b.people) return false;
      const nights = bugs.lastNight ? nightsOf(b).slice(0, -1) : nightsOf(b);   // v2 bug: forgets the last night
      if (blockedOn(v, nights).length) return false;
      if (cost(b, v, rooms) > b.budget) return false;
      if (!bugs.noTransfer && v.transfer > b.maxTransfer) return false;
      if (b.region && v.region !== b.region) return false;
      return true;
    }).sort((x, y) => cost(b, x, roomsNeeded(b, b.share)) - cost(b, y, roomsNeeded(b, b.share)) || x.transfer - y.transfer).slice(0, 5).map((v) => v.id);
  }
  const RELEASES = {
    "Recommender v1 (synthetic)": Object.fromEntries(BRIEFS.map((b) => [b.id, recommender({ alwaysTwin: true, noMeeting: true })(b)])),
    "Recommender v2 (synthetic)": Object.fromEntries(BRIEFS.map((b) => [b.id, recommender({ lastNight: true })(b)])),
  };
  const K = 5;
  function score(rel) {
    const rows = BRIEFS.map((b) => {
      const g = gold(b), picks = (Array.isArray(rel[b.id]) ? rel[b.id] : []).slice(0, K);
      const checked = picks.map((id) => { const v = VENUES.find((x) => x.id === id); return v ? { id, v, ...check(b, v) } : { id, v: null, broken: [["unknown", "no such venue"]] }; });
      const good = checked.filter((x) => !x.broken.length).length;
      return { b, g, checked, good, prec: picks.length ? good / picks.length : 0, recall: g.length ? good / Math.min(K, g.length) : 1, firstBroken: checked.length && checked[0].broken.length > 0 };
    });
    const all = rows.flatMap((r) => r.checked), byType = {};
    all.forEach((x) => x.broken.forEach(([t]) => (byType[t] = (byType[t] || 0) + 1)));
    const mean = (f) => rows.reduce((s, r) => s + f(r), 0) / rows.length;
    return { rows, picks: all.length, broken: all.filter((x) => x.broken.length).length, byType, prec: mean((r) => r.prec), recall: mean((r) => r.recall), firstBroken: rows.filter((r) => r.firstBroken).length };
  }
  const pct = (x) => Math.round(100 * x) + "%";
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id); const names = Object.keys(RELEASES); let cur = names[0], brief = "B1";
    $("to-briefs").innerHTML = `<div class="tablewrap"><table><tr><th>Brief</th><th>People</th><th>Rooms</th><th>Dates</th><th>Budget</th><th>Transfer</th><th>Region</th><th>Venues that fit</th></tr>${BRIEFS.map((b) => `<tr><td><b>${b.id}</b> ${esc(b.team)}</td><td>${b.people}</td><td class="small">${roomsNeeded(b, b.share)} ${b.share ? "twin share" : "single"}</td><td class="mono small">${b.start}, ${b.nights} nights</td><td class="mono">$${b.budget.toLocaleString("en-US")}</td><td>≤ ${b.maxTransfer} min</td><td>${b.region || "any"}</td><td>${gold(b).length}</td></tr>`).join("")}</table></div>`;
    $("to-venues").innerHTML = `<div class="tablewrap" style="max-height:340px"><table><tr><th>Venue</th><th>Region</th><th>Bedrooms</th><th>Largest room</th><th>Room-night</th><th>Meeting fee/day</th><th>Transfer</th><th>Already booked</th></tr>${VENUES.map((v) => `<tr><td><span class="mono">${v.id}</span> ${esc(v.name)}</td><td>${v.region}</td><td>${v.beds}</td><td>${v.meet}</td><td class="mono">$${v.rate}</td><td class="mono">$${v.fee}</td><td>${v.transfer} min</td><td class="mono small">${v.blocks.map(([s, e]) => `${iso(s).slice(5)} to ${iso(e).slice(5)}`).join(", ")}</td></tr>`).join("")}</table></div>`;
    const tabs = $("to-tabs"), btabs = $("to-btabs");
    const drawTabs = () => {
      tabs.innerHTML = names.concat(["Paste my own"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
      btabs.innerHTML = BRIEFS.map((b) => `<button class="${b.id === brief ? "on" : ""}" data-n="${b.id}">${b.id}</button>`).join("");
    };
    tabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (!b) return; cur = b.dataset.n; $("to-ta").value = JSON.stringify(cur === "Paste my own" ? Object.fromEntries(BRIEFS.map((x) => [x.id, []])) : RELEASES[cur]); drawTabs(); run(); };
    btabs.onclick = (e) => { const b = e.target.closest && e.target.closest("button"); if (!b) return; brief = b.dataset.n; drawTabs(); run(); };
    const run = () => {
      let rel; try { rel = JSON.parse($("to-ta").value); } catch (e) { $("to-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const s = score(rel), base = cur !== names[0] ? score(RELEASES[names[0]]) : null, r = s.rows.find((x) => x.b.id === brief), b = r.b;
      $("to-out").innerHTML = `<div class="grid3" style="margin-top:14px">
        <div class="card"><div class="label">Picks that break a constraint</div><div class="stat" style="color:${s.broken ? "var(--bad)" : "var(--good)"}">${s.broken}/${s.picks}</div><div class="note">${Object.entries(s.byType).map(([t, n]) => `${esc(t)} ${n}`).join(" · ") || "none"}</div></div>
        <div class="card"><div class="label">Good matches in the first ${K}</div><div class="stat">${pct(s.recall)} <small>recall@${K}</small></div><div class="note">Of the good matches that fit in ${K} slots, the share it showed. ${pct(s.prec)} of its picks fit every constraint (precision).</div></div>
        <div class="card"><div class="label">Briefs whose first pick is broken</div><div class="stat" style="color:${s.firstBroken ? "var(--bad)" : "var(--good)"}">${s.firstBroken}/${BRIEFS.length}</div>${base ? `<div class="note">${esc(names[0])}: ${base.broken}/${base.picks} broken picks, recall@${K} ${pct(base.recall)}, ${base.firstBroken}/${BRIEFS.length} first picks broken.</div>` : ""}</div></div>
        <div class="card" style="margin-top:14px"><div class="label">Good matches shown in the first ${K}, by brief</div>${s.rows.map((x) => `<div class="row" style="gap:10px;margin:5px 0"><span class="mono" style="width:30px">${x.b.id}</span><div class="bar" style="flex:1"><span style="width:${pct(x.recall)};background:${x.good === Math.min(K, x.g.length) ? "var(--good)" : "var(--accent)"}"></span></div><span class="mono small" style="width:150px">${x.good} of ${Math.min(K, x.g.length)} · ${x.checked.length - x.good} broken</span></div>`).join("")}</div>
        <div style="margin-top:14px"><div class="label">${b.id} · ${esc(b.team)}: ${b.people} people, ${roomsNeeded(b, b.share)} rooms, ${b.start} for ${b.nights} nights, $${b.budget.toLocaleString("en-US")}, transfer ≤ ${b.maxTransfer} min${b.region ? ", " + b.region : ""}</div>
        <div class="tablewrap"><table><tr><th>#</th><th>Venue</th><th>Est. cost</th><th>Check</th></tr>${r.checked.map((x, i) => `<tr><td>${i + 1}</td><td><span class="mono">${esc(x.id)}</span> ${x.v ? esc(x.v.name) : ""}</td><td class="mono">${x.cost ? "$" + x.cost.toLocaleString("en-US") : ""}</td><td class="small">${x.broken.length ? x.broken.map(([t, why]) => `<div><span class="pill bad">${esc(t)}</span> ${esc(why)}</div>`).join("") : '<span class="pill good">fits</span>'}</td></tr>`).join("") || '<tr><td colspan="4" class="note">No picks for this brief.</td></tr>'}</table></div>
        <div class="small" style="margin-top:8px">Good matches for ${b.id}, cheapest first: ${r.g.map((id) => `<span class="pill ${r.checked.some((x) => x.id === id) ? "good" : "info"}">${id}</span>`).join(" ") || "none"}${r.g.length > K ? ` <span class="note">(${r.g.length - K} beyond the first ${K} slots)</span>` : ""}</div></div>`;
    };
    $("to-go").onclick = run; drawTabs(); $("to-ta").value = JSON.stringify(RELEASES[cur]); run();
  });
})();
