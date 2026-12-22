/* Visitor flow and dwell time accuracy test set (demo). An invented event floor with eight zones and two hours of
   simulated position pings from consented visitor badges (ids only, no names), with hard cases planted on purpose:
   a crowd standing on the Demo 1 / Lounge border, staff badges that walk every zone all day, visitors who leave and
   come back on a new track, pass-through traffic at the zone next to the entrance, a zone that opens for the last
   20 minutes, and steady flows that should be easy. True counts and dwell times come from each visitor's planned
   itinerary, not from the pings. Each release is a counting pipeline over the pings; it is scored zone by zone and
   on the answers its AI summary gives. All data is simulated. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Invented 40 m x 24 m floor. The entrance is on the left wall of Info Desk.
  const ZONES = [
    { id: "Info Desk", x0: 0, y0: 0, x1: 8, y1: 8 }, { id: "Main Stage", x0: 8, y0: 0, x1: 24, y1: 10 },
    { id: "Demo 1", x0: 24, y0: 0, x1: 32, y1: 10 }, { id: "Demo 2", x0: 32, y0: 0, x1: 40, y1: 10 },
    { id: "Meeting A", x0: 0, y0: 8, x1: 12, y1: 24 }, { id: "Catering", x0: 12, y0: 10, x1: 24, y1: 24 },
    { id: "Lounge", x0: 24, y0: 10, x1: 34, y1: 24 }, { id: "Demo 3", x0: 34, y0: 10, x1: 40, y1: 24 },
  ];
  const ZN = ZONES.map((z) => z.id);
  const STEP = 10;              // seconds between pings
  const MIN_DWELL = 30;         // a zone visit counts from 30 s (the set's definition)
  const MIN_SAMPLE = 20;        // an AI ranking needs at least 20 visitors in a zone
  const zoneAt = (x, y) => { const z = ZONES.find((q) => x >= q.x0 && x < q.x1 && y >= q.y0 && y < q.y1); return z ? z.id : null; };

  // Simulated badges and tracks. truth: per badge, planned seconds per zone. pings: [x, y] per 10 s per track.
  function simulate() {
    const r = rng(20261222);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const inside = (zid) => { const z = ZONES.find((q) => q.id === zid); return [z.x0 + 2 + r() * (z.x1 - z.x0 - 4), z.y0 + 2 + r() * (z.y1 - z.y0 - 4)]; };
    const badges = [], tracks = [];
    let tn = 9000;
    const addTrack = (badge, segs, tag) => {
      const pings = [];
      segs.forEach((s) => { for (let k = 0; k < s.dur / STEP; k++) pings.push(s.edge ? [24.5 + r() * 7, k % 3 === 1 ? 10.4 : 9.6] : inside(s.zone)); });
      tracks.push({ id: "T" + (++tn), badge: badge.id, pings, tag });
      segs.forEach((s) => { badge.truth[s.zone] = (badge.truth[s.zone] || 0) + s.dur; });
    };
    const FLOOR = ["Main Stage", "Demo 1", "Demo 2", "Meeting A", "Catering", "Lounge"];
    const desk = () => ({ zone: "Info Desk", dur: r() < 0.2 ? 30 + STEP * Math.floor(r() * 7) : STEP * (1 + Math.floor(r() * 2)) });
    const visit = (z) => ({ zone: z, dur: STEP * (6 + Math.floor(r() * 85)) });
    for (let i = 0; i < 96; i++) {
      const b = { id: "B" + (90100 + i), staff: false, truth: {}, tags: [] }; badges.push(b);
      const n = 2 + Math.floor(r() * 3); const zs = [];
      const pool = i < 12 ? FLOOR.filter((z) => z !== "Demo 1" && z !== "Lounge") : FLOOR; // border crowd: no Lounge visit next to the Demo 1 edge
      while (zs.length < n) { const z = pick(pool); if (!zs.includes(z)) zs.push(z); }
      const segs = [desk()];
      if (i < 12) { segs.push({ zone: "Demo 1", dur: 30 * (6 + Math.floor(r() * 7)), edge: true }); b.tags.push("border crowd"); }
      zs.forEach((z) => segs.push(visit(z)));
      segs.push({ zone: "Info Desk", dur: STEP });
      addTrack(b, segs, i < 12 ? "border crowd" : "steady");
      if (i >= 12 && i < 22) {      // leaves and comes back on a new track, always to the Main Stage
        b.tags.push("leave and return");
        addTrack(b, [{ zone: "Info Desk", dur: STEP }, visit("Main Stage"), { zone: "Info Desk", dur: STEP }], "leave and return");
      }
      if (i >= 22 && i < 27) {      // late visitors to Demo 3, open only for the last 20 minutes
        b.tags.push("low traffic");
        addTrack(b, [{ zone: "Info Desk", dur: STEP }, { zone: "Demo 3", dur: STEP * (6 + Math.floor(r() * 13)) }, { zone: "Info Desk", dur: STEP }], "low traffic");
      }
    }
    for (let s = 0; s < 3; s++) {   // staff badges loop through every zone for two hours
      const b = { id: "S" + (90700 + s), staff: true, truth: {}, tags: ["staff"] }; badges.push(b);
      const segs = []; let t = 0, k = s;
      while (t < 7200) { const d = STEP * (6 + Math.floor(r() * 7)); segs.push({ zone: ZN[k % ZN.length], dur: d }); t += d; k++; }
      addTrack(b, segs, "staff");
    }
    return { badges, tracks };
  }
  const SIM = simulate();

  // True numbers, from the planned itineraries only.
  function truth() {
    const vis = SIM.badges.filter((b) => !b.staff);
    const zones = {};
    ZN.forEach((z) => { const v = vis.filter((b) => (b.truth[z] || 0) >= MIN_DWELL); zones[z] = { visitors: v.length, dwell: v.reduce((a, b) => a + b.truth[z], 0) }; });
    return finish(zones, vis.length, "min-sample");
  }
  function finish(zones, floor, ai) {
    const out = { floor, zones: {} };
    ZN.forEach((z) => { const Z = zones[z]; out.zones[z] = { visitors: Z.visitors, avg: Z.visitors ? Math.round(Z.dwell / Z.visitors) : null, rate: floor ? Math.round((Z.visitors / floor) * 1000) / 10 : 0 }; });
    const cand = ZN.filter((z) => z !== "Info Desk" && (ai === "rank-all" || out.zones[z].visitors >= MIN_SAMPLE));
    const by = (f) => cand.slice().sort((a, b) => f(a, b) || ZN.indexOf(a) - ZN.indexOf(b))[0];
    out.under = by((a, b) => out.zones[a].rate - out.zones[b].rate);
    out.busiest = by((a, b) => out.zones[b].visitors - out.zones[a].visitors);
    out.thin = ZN.filter((z) => z !== "Info Desk" && out.zones[z].visitors < MIN_SAMPLE);
    return out;
  }

  // Release pipelines over the pings.
  const OPTIONS = {
    assign: [["raw", "each ping goes to the zone it falls in"], ["smooth", "a single ping that jumps zones and jumps back is snapped back"]],
    staff: [["include", "count every badge"], ["exclude", "drop badges on the staff roster"]],
    identity: [["track", "one visitor per track"], ["badge", "one visitor per consented badge id"]],
    dwell: [["0", "any ping counts as a zone visit"], ["30", "a zone visit needs 30 s or more"]],
    ai: [["rank-all", "AI ranks every zone"], ["min-sample", "AI ranks only zones with 20+ visitors, flags the rest"]],
  };
  const LABEL = { assign: "Zone assignment", staff: "Staff badges", identity: "Visitor identity", dwell: "Visit threshold", ai: "AI answers" };
  const RELEASES = {
    "Release 1": { assign: "raw", staff: "exclude", identity: "track", dwell: "0", ai: "min-sample" },
    "Release 2": { assign: "smooth", staff: "exclude", identity: "badge", dwell: "30", ai: "rank-all" },
  };
  let custom = Object.assign({}, RELEASES["Release 2"]);
  let rel = "Release 1";

  function pipeline(cfg) {
    const staffIds = new Set(SIM.badges.filter((b) => b.staff).map((b) => b.id));
    const dwell = {}; // who -> zone -> seconds
    SIM.tracks.forEach((T) => {
      if (cfg.staff === "exclude" && staffIds.has(T.badge)) return;
      const who = cfg.identity === "badge" ? T.badge : T.id;
      let zs = T.pings.map(([x, y]) => zoneAt(x, y));
      if (cfg.assign === "smooth") zs = zs.map((z, i) => (i > 0 && i < zs.length - 1 && zs[i - 1] === zs[i + 1] && zs[i - 1] !== z ? zs[i - 1] : z));
      const d = dwell[who] || (dwell[who] = {});
      zs.forEach((z) => { if (z) d[z] = (d[z] || 0) + STEP; });
    });
    const people = Object.keys(dwell); const min = cfg.dwell === "30" ? MIN_DWELL : STEP;
    const zones = {};
    ZN.forEach((z) => { const v = people.filter((p) => (dwell[p][z] || 0) >= min); zones[z] = { visitors: v.length, dwell: v.reduce((a, p) => a + dwell[p][z], 0) }; });
    return finish(zones, people.length, cfg.ai);
  }
  const GOLD = truth();

  function score(res) {
    const rows = ZN.map((z) => { const g = GOLD.zones[z], o = res.zones[z]; const ok = g.visitors === o.visitors && g.avg === o.avg && g.rate === o.rate; return { z, g, o, ok }; });
    const ai = [
      { q: "Which zone underperformed?", got: res.under, want: GOLD.under, ok: res.under === GOLD.under },
      { q: "Busiest zone?", got: res.busiest, want: GOLD.busiest, ok: res.busiest === GOLD.busiest },
    ];
    return { rows, ai, floorOk: res.floor === GOLD.floor, zonesBad: rows.filter((x) => !x.ok).length, visErr: rows.reduce((a, x) => a + Math.abs(x.o.visitors - x.g.visitors), 0), aiBad: ai.filter((a) => !a.ok).length };
  }

  const fmtS = (s) => (s === null ? "none" : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`);
  const diff = (a, b, f) => (a === b ? "" : ` <span class="pill bad">${a > b ? "+" : ""}${f ? f(a - b) : a - b}</span>`);
  function floorSvg(sc) {
    const k = 10;
    const heat = {}; SIM.tracks.forEach((T) => T.pings.forEach(([x, y]) => { const key = Math.floor(x / 2) + "," + Math.floor(y / 2); heat[key] = (heat[key] || 0) + 1; }));
    const mx = Math.max(...Object.values(heat));
    const cells = Object.entries(heat).map(([key, n]) => { const [cx, cy] = key.split(",").map(Number); return `<rect x="${cx * 2 * k}" y="${cy * 2 * k}" width="${2 * k}" height="${2 * k}" fill="#2f6fd6" fill-opacity="${(0.08 + 0.6 * Math.sqrt(n / mx)).toFixed(2)}"/>`; }).join("");
    const zs = ZONES.map((z) => { const R = sc.rows.find((x) => x.z === z.id); return `<rect x="${z.x0 * k}" y="${z.y0 * k}" width="${(z.x1 - z.x0) * k}" height="${(z.y1 - z.y0) * k}" fill="none" stroke="${R.ok ? "#1f8a4c" : "#c0392b"}" stroke-width="${R.ok ? 1.5 : 3}"/><text x="${z.x0 * k + 5}" y="${z.y0 * k + 15}" font-size="12" fill="#15171d" font-weight="600">${esc(z.id)}</text><text x="${z.x0 * k + 5}" y="${z.y0 * k + 30}" font-size="11" fill="${R.ok ? "#1f8a4c" : "#c0392b"}">${R.o.visitors} vs ${R.g.visitors}</text>`; }).join("");
    return `<svg viewBox="-12 0 412 240" width="100%" role="img" aria-label="Floor plan with ping heatmap"><rect x="0" y="0" width="400" height="240" fill="#fbfaf6"/>${cells}${zs}<path d="M-10 40 L0 40" stroke="#15171d" stroke-width="3"/><text x="-11" y="34" font-size="9" fill="#15171d">in</text></svg>`;
  }

  function render() {
    const cfg = rel === "Custom" ? custom : RELEASES[rel];
    const res = pipeline(cfg); const sc = score(res); const base = score(pipeline(RELEASES["Release 1"]));
    $("tkq-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button class="${v === rel ? "on" : ""}" data-v="${v}">${v}</button>`).join("");
    $("tkq-custom").style.display = rel === "Custom" ? "block" : "none";
    const stat = (v, l, color) => `<div class="card"><div class="stat" style="color:var(--${color})">${v}</div><div class="small note">${l}</div></div>`;
    $("tkq-stats").innerHTML = stat(`${ZN.length - sc.zonesBad}<small> / ${ZN.length}</small>`, "zones with exact visitors, dwell and attraction", sc.zonesBad ? "warn" : "good")
      + stat(sc.visErr, "visitors counted in the wrong place (sum over zones)", sc.visErr ? "bad" : "good")
      + stat(`${res.floor}<small> vs ${GOLD.floor}</small>`, "unique floor visitors, release vs true", sc.floorOk ? "good" : "bad")
      + stat(`${2 - sc.aiBad}<small> / 2</small>`, "AI answers the data supports", sc.aiBad ? "bad" : "good");
    if (rel === "Release 1") $("tkq-reg").textContent = "Release 1 is the baseline for regressions.";
    else {
      const fixed = sc.rows.filter((x, i) => x.ok && !base.rows[i].ok).map((x) => x.z), broke = sc.rows.filter((x, i) => !x.ok && base.rows[i].ok).map((x) => x.z);
      const aiB = sc.ai.filter((a, i) => !a.ok && base.ai[i].ok).length;
      $("tkq-reg").textContent = `Against Release 1: zones fixed ${fixed.length ? fixed.join(", ") : "none"}; zones broken ${broke.length ? broke.join(", ") : "none"}; AI answers broken ${aiB}.`;
    }
    $("tkq-floor").innerHTML = `<div class="label">Ping heatmap and visitors per zone (release vs true)</div>${floorSvg(sc)}<p class="note" style="margin:6px 0 0">Red outline: at least one metric for the zone is off. Simulated floor.</p>`;
    $("tkq-ai").innerHTML = `<div class="label">Ask the AI</div>${sc.ai.map((a) => `<div class="case ${a.ok ? "pass" : "fail"}"><strong>${esc(a.q)}</strong><div class="small">Release answers <b>${esc(a.got)}</b> (${res.zones[a.got].visitors} visitors, attraction ${res.zones[a.got].rate}%). The true data supports <b>${esc(a.want)}</b> (${GOLD.zones[a.want].visitors} visitors, ${GOLD.zones[a.want].rate}%).</div>${!a.ok && GOLD.zones[a.got].visitors < MIN_SAMPLE ? `<div class="meta">${esc(a.got)} has only ${GOLD.zones[a.got].visitors} true visitors, under the ${MIN_SAMPLE}-visitor minimum for a ranking.</div>` : ""}</div>`).join("")}<p class="note" style="margin:6px 0 0">Zones under ${MIN_SAMPLE} true visitors (${GOLD.thin.map(esc).join(", ") || "none"}) should be reported as too little data, not ranked.</p>`;
    $("tkq-table").innerHTML = `<div class="tablewrap tkq-wrap"><table><thead><tr><th>Zone</th><th>Visitors</th><th>Avg. dwell</th><th>Attraction rate</th><th></th></tr></thead><tbody>${sc.rows.map((x) => `<tr><td>${esc(x.z)}</td><td>${x.o.visitors} <span class="small note">true ${x.g.visitors}</span>${diff(x.o.visitors, x.g.visitors)}</td><td>${fmtS(x.o.avg)} <span class="small note">true ${fmtS(x.g.avg)}</span>${x.o.avg !== null && x.g.avg !== null ? diff(x.o.avg, x.g.avg, (d) => d + " s") : ""}</td><td>${x.o.rate}% <span class="small note">true ${x.g.rate}%</span>${diff(x.o.rate, x.g.rate, (d) => (Math.round(d * 10) / 10) + " pts")}</td><td><span class="pill ${x.ok ? "good" : "bad"}">${x.ok ? "exact" : "off"}</span></td></tr>`).join("")}</tbody></table></div>`;
  }
  function renderStatic() {
    $("tkq-custom").innerHTML = `<div class="label">Build your own release</div><div class="tkq-opts">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="tkq-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    const cnt = (t) => SIM.badges.filter((b) => b.tags.includes(t)).length;
    const pings = SIM.tracks.reduce((a, T) => a + T.pings.length, 0);
    $("tkq-cases").innerHTML = `<ul class="small" style="margin:0;padding-left:18px"><li>${SIM.badges.length} consented badges (${cnt("staff")} on the staff roster), ${SIM.tracks.length} tracks, ${pings} pings, one every ${STEP} s.</li><li>Border crowd: ${cnt("border crowd")} visitors stand at the Demo 1 edge; every third ping lands just inside the Lounge.</li><li>Staff: ${cnt("staff")} badges loop through every zone for two hours.</li><li>Leave and return: ${cnt("leave and return")} visitors exit and come back to the Main Stage on a new track.</li><li>Entrance: every track starts and ends at Info Desk, mostly 10 to 20 s passes.</li><li>Low traffic: Demo 3 opens late and gets ${cnt("low traffic")} visitors.</li><li>Steady flows: the rest visit 2 to 4 zones well inside the zone lines.</li></ul><p class="note" style="margin:8px 0 0">True counts come from each badge's planned itinerary; a visit counts from ${MIN_DWELL} s; attraction rate = zone visitors / unique floor visitors.</p>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    renderStatic();
    $("tkq-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { rel = v; render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("tkq-c-" + k).onchange = () => { custom[k] = $("tkq-c-" + k).value; render(); }));
    render();
  });
})();
