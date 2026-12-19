/* Occupancy count and utilisation test set (demo). Two weeks of synthetic 30-minute sensor intervals for six rooms
   in an invented office, co-working space and school, with problems planted on purpose (reflections in a glass room,
   a jacket left on a chair, cleaning rounds, a doorway two sensors both count, a school holiday week, an exam where
   everyone sits still). Each interval carries the true headcount and whether it should drive the BMS. A configurable
   counting and reporting pipeline is scored on count error, missed occupied rooms, false occupancy and skewed
   utilisation figures. Every building, room and number is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---- Calendar: two working weeks, 30-minute intervals from 06:00 to 20:00
  const DAYS = Array.from({ length: 10 }, (_, i) => { const d = new Date(Date.UTC(2026, 9, 12 + (i < 5 ? i : i + 2))); return d.toISOString().slice(0, 10); });
  const DAYNAME = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const dayLabel = (i) => `${DAYNAME[i % 5]} ${+DAYS[i].slice(8)}.${+DAYS[i].slice(5, 7)}`;
  const SLOTS = 28; // 06:00 ... 19:30
  const hhmm = (k) => `${String(6 + Math.floor(k / 2)).padStart(2, "0")}:${k % 2 ? "30" : "00"}`;
  const WORK = (k) => k >= 4 && k < 22; // 08:00 to 17:00 counts for utilisation
  const SCHOOL_HOLIDAY = [0, 1, 2, 3, 4]; // week 1 is a school holiday week in the invented school calendar

  // ---- Rooms (all invented)
  const ROOMS = [
    { id: "R1", name: "Meeting room Ask (glass walls)", site: "Torvholt House, office floor 3", type: "office", cap: 8, glass: true },
    { id: "R2", name: "Focus room Birk", site: "Torvholt House, office floor 3", type: "office", cap: 2 },
    { id: "R3", name: "Hot desk zone", site: "Saltvig Works, co-working", type: "co-working", cap: 30, doorway: "R4" },
    { id: "R4", name: "Event space", site: "Saltvig Works, co-working", type: "co-working", cap: 40, ownsDoorway: true },
    { id: "R5", name: "Classroom 2.14", site: "Engbakke School", type: "classroom", cap: 32, school: true },
    { id: "R6", name: "Classroom 2.16", site: "Engbakke School", type: "classroom", cap: 28, school: true },
  ];
  const SUNNY = [0, 1, 3, 6, 7, 9];

  // ---- Generator: true headcount first, then what the sensor reports. Plants are tagged per interval.
  // Sensor fields: count (people dots), win (dots in the window strip), still (dots static for over an hour),
  // shared (dots in a doorway zone the neighbouring sensor also covers), entries (entries in the last hour).
  function generate() {
    const r = rng(20261012); const out = {};
    for (const room of ROOMS) {
      const rows = [];
      for (let d = 0; d < 10; d++) {
        let meeting = 0;
        for (let k = 0; k < SLOTS; k++) {
          let n = 0, tag = null, bms = true;
          const holiday = room.school && SCHOOL_HOLIDAY.includes(d);
          if (k === 0) { n = 1; tag = "cleaning round"; bms = false; }
          else if (room.id === "R1" && WORK(k)) { if (meeting > 0) { n = meeting; meeting = 0; } else if (r() < 0.5) { n = 2 + Math.floor(r() * 5); meeting = r() < 0.6 ? n : 0; } }
          else if (room.id === "R2" && WORK(k)) n = r() < 0.45 ? (r() < 0.8 ? 1 : 2) : 0;
          else if (room.id === "R3") n = WORK(k) ? Math.max(0, Math.round(8 + 10 * Math.sin(Math.PI * (k - 4) / 18) + (r() - 0.5) * 6)) : k < 4 ? 0 : (r() < 0.4 ? 1 + Math.floor(r() * 2) : 0);
          else if (room.school && !holiday && k >= 4 && k < 18) n = r() < 0.72 ? Math.round(room.cap * (0.6 + 0.3 * r())) : 0;
          else if (room.school && holiday && k >= 6 && k < 16) n = r() < 0.08 ? 1 + Math.floor(r() * 3) : 0;
          rows.push({ d, k, n, bms: bms && n > 0, tag, count: n, win: 0, still: 0, shared: 0, entries: null });
        }
      }
      out[room.id] = rows;
    }
    const at = (id, d, k) => out[id][d * SLOTS + k];
    // Reflections: sunny afternoons 13:00 to 16:00, every person in the glass room appears twice
    for (const d of SUNNY) for (let k = 14; k < 20; k++) { const x = at("R1", d, k); if (x.n > 0) { x.win = x.n; x.count = 2 * x.n; x.tag = "reflection"; } }
    // Jacket left on a chair in the focus room: Wed week 1, someone works 09:00 to 12:00, the jacket stays until 20:00
    // The jacket only counts as static once it has not moved for an hour (from 13:00).
    for (let k = 6; k < SLOTS; k++) { const x = at("R2", 2, k); if (k < 12) { x.n = 1; x.bms = true; x.count = 1; x.entries = k <= 7 ? 1 : 0; } else { x.n = 0; x.bms = false; x.count = 1; x.still = k >= 14 ? 1 : 0; x.entries = 0; x.tag = "left object"; } }
    // Events with a group standing in the doorway between the hot desk zone and the event space: Tue and Thu week 2
    for (const d of [6, 8]) for (let k = 21; k < 26; k++) {
      const ev = at("R4", d, k), hd = at("R3", d, k);
      ev.n = 22 + Math.floor(r() * 12); ev.bms = true; ev.count = ev.n; ev.shared = 6; ev.entries = ev.n; ev.tag = "doorway overlap";
      hd.count = hd.n + 6; hd.shared = 6; hd.tag = "doorway overlap";
    }
    // Exam in classroom 2.14, Wed week 2, 09:00 to 11:00: 28 students sitting still
    for (let k = 6; k < 10; k++) { const x = at("R5", 7, k); x.n = 28; x.bms = true; x.count = 28; x.still = k >= 8 ? 28 : 0; x.entries = k < 8 ? 28 : 0; x.tag = "still occupants"; }
    // Holiday week tag on school rooms (affects reporting, not counting)
    for (const id of ["R5", "R6"]) for (const d of SCHOOL_HOLIDAY) for (let k = 1; k < SLOTS; k++) { const x = at(id, d, k); if (!x.tag) x.tag = "holiday week"; }
    // Entries in the last hour, from the true headcount, wherever a plant did not set them
    for (const id in out) out[id].forEach((x, i) => { if (x.entries !== null) return; let e = 0; for (const j of [i - 1, i]) if (j >= 0 && out[id][j].d === x.d) e += Math.max(0, out[id][j].n - (j > 0 && out[id][j - 1].d === x.d ? out[id][j - 1].n : 0)); x.entries = e; });
    return out;
  }
  const DATA = generate();

  // ---- Configurable pipeline
  const OPTS = [
    { key: "glass", label: "Glass-room reflections", opts: [["none", "No correction"], ["halve", "Halve every count in glass rooms (round down)"], ["window", "Drop mirrored dots in the window strip"]] },
    { key: "still", label: "Static dots", opts: [["off", "Count them"], ["all", "Drop every dot static for over an hour"], ["lone", "Drop 1 to 2 static dots when nobody entered in the last hour"]] },
    { key: "shared", label: "Doorway seen by two sensors", opts: [["none", "Count in both rooms"], ["both", "Remove from both rooms"], ["owner", "Keep only in the room that owns the doorway"]] },
    { key: "cleaning", label: "Short visits before 07:00", opts: [["count", "Drive the BMS like any visit"], ["ignore", "Do not drive the BMS"]] },
    { key: "holiday", label: "Utilisation report", opts: [["include", "Average over every working day"], ["exclude", "Leave out holiday weeks in the calendar"]] },
  ];
  const PRESETS = {
    "Pipeline v1 (synthetic)": { glass: "none", still: "off", shared: "none", cleaning: "count", holiday: "include" },
    "Pipeline v2 (synthetic)": { glass: "halve", still: "all", shared: "both", cleaning: "ignore", holiday: "exclude" },
    "Every correction": { glass: "window", still: "lone", shared: "owner", cleaning: "ignore", holiday: "exclude" },
  };
  function runPipeline(cfg) {
    const out = {};
    for (const room of ROOMS) out[room.id] = DATA[room.id].map((x) => {
      let c = x.count;
      if (room.glass && cfg.glass === "halve") c = Math.floor(c / 2);
      if (room.glass && cfg.glass === "window") c -= x.win;
      if (cfg.still === "all") c -= x.still;
      if (cfg.still === "lone" && x.still > 0 && x.still <= 2 && x.entries === 0) c -= x.still;
      if (x.shared && cfg.shared === "both") c -= x.shared;
      if (x.shared && cfg.shared === "owner" && !room.ownsDoorway) c -= x.shared;
      c = Math.max(0, c);
      const bms = c > 0 && !(cfg.cleaning === "ignore" && x.k < 2 && c <= 2);
      return { c, bms };
    });
    return out;
  }

  // ---- Utilisation: time occupied = share of working-hour intervals with anyone present;
  // space utilisation = mean headcount / capacity over working hours. Holiday weeks left out when asked.
  const SKIP_LIMIT = 25; // invented rule: a room under 25% space utilisation is listed as a candidate for re-use
  function util(room, counts, excludeHoliday) {
    let n = 0, occ = 0, sum = 0;
    DATA[room.id].forEach((x, i) => { if (!WORK(x.k)) return; if (excludeHoliday && room.school && SCHOOL_HOLIDAY.includes(x.d)) return; n++; if (counts[i] > 0) occ++; sum += counts[i]; });
    return { time: (100 * occ) / n, space: (100 * sum) / n / room.cap };
  }
  const GOLD_UTIL = Object.fromEntries(ROOMS.map((room) => [room.id, util(room, DATA[room.id].map((x) => x.n), true)]));

  function score(cfg) {
    const out = runPipeline(cfg);
    let N = 0, abs = 0, missed = 0, falseOcc = 0, occN = 0, emptyN = 0;
    const tags = {}; const per = {};
    for (const room of ROOMS) {
      const P = { abs: 0, missed: 0, falseOcc: 0, n: 0 };
      DATA[room.id].forEach((x, i) => {
        const o = out[room.id][i]; const err = Math.abs(o.c - x.n);
        N++; abs += err; P.n++; P.abs += err;
        if (x.bms) occN++; else emptyN++;
        const m = x.bms && !o.bms, f = !x.bms && o.bms;
        if (m) { missed++; P.missed++; } if (f) { falseOcc++; P.falseOcc++; }
        const t = x.tag || "clean"; tags[t] = tags[t] || { n: 0, ok: 0, err: 0 };
        tags[t].n++; if (!err && !m && !f) tags[t].ok++; tags[t].err += err;
      });
      const u = util(room, out[room.id].map((o) => o.c), cfg.holiday === "exclude"), g = GOLD_UTIL[room.id];
      per[room.id] = { ...P, u, g, dTime: u.time - g.time, dSpace: u.space - g.space, flag: u.space < SKIP_LIMIT, goldFlag: g.space < SKIP_LIMIT };
    }
    const skew = ROOMS.reduce((a, r) => a + Math.abs(per[r.id].dSpace), 0) / ROOMS.length;
    const wrongFlags = ROOMS.filter((r) => per[r.id].flag !== per[r.id].goldFlag).length;
    return { out, N, mae: abs / N, abs, missed, falseOcc, occN, emptyN, tags, per, skew, wrongFlags };
  }

  // ---- Rendering
  const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const sgn = (v) => (v > 0.05 ? "+" : v < -0.05 ? "" : "±") + f1(v);
  function chart(room, d, out) {
    const rows = DATA[room.id].slice(d * SLOTS, d * SLOTS + SLOTS), o = out[room.id].slice(d * SLOTS, d * SLOTS + SLOTS);
    const W = 640, H = 210, L = 34, B = 26, T = 10, Rr = 8, max = Math.max(room.cap, ...rows.map((x) => x.count)) * 1.05;
    const X = (k) => L + (k + 0.5) * (W - L - Rr) / SLOTS, Y = (v) => H - B - (v / max) * (H - B - T);
    const bw = (W - L - Rr) / SLOTS;
    let s = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block" role="img" aria-label="True headcount and pipeline count for ${esc(room.name)}">`;
    rows.forEach((x, k) => { if (x.tag && x.tag !== "holiday week") s += `<rect x="${L + k * bw}" y="${T}" width="${bw}" height="${H - B - T}" fill="#fdf1d8"/>`; if (!x.bms) s += `<rect x="${L + k * bw}" y="${H - B}" width="${bw}" height="4" fill="#e3e1da"/>`; else s += `<rect x="${L + k * bw}" y="${H - B}" width="${bw}" height="4" fill="#1f7a4d"/>`; });
    [0, Math.round(room.cap / 2), room.cap].forEach((v) => { s += `<line x1="${L}" x2="${W - Rr}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e3e1da"/><text x="${L - 4}" y="${Y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v}</text>`; });
    for (let k = 0; k < SLOTS; k += 4) s += `<text x="${X(k)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">${hhmm(k)}</text>`;
    const line = (vals, col, dash, w) => `<polyline fill="none" stroke="${col}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ""} points="${vals.map((v, k) => `${X(k).toFixed(1)},${Y(v).toFixed(1)}`).join(" ")}"/>`;
    s += line(rows.map((x) => x.count), "#8b93a7", "3 3", 1.5) + line(rows.map((x) => x.n), "#1f7a4d", "", 2.5) + line(o.map((x) => x.c), "#2f5bea", "", 1.8);
    o.forEach((x, k) => { const g = rows[k]; if (g.bms && !x.bms) s += `<circle cx="${X(k)}" cy="${Y(0)}" r="4" fill="#b3261e"/>`; if (!g.bms && x.bms) s += `<rect x="${X(k) - 3.5}" y="${Y(0) - 3.5}" width="7" height="7" fill="#8a5a00"/>`; });
    return s + `</svg><div class="note small"><span style="color:#1f7a4d">━</span> true headcount · <span style="color:#2f5bea">━</span> pipeline count · <span style="color:#8b93a7">┅</span> raw sensor count · shaded: planted problem · bar under the axis: green where the interval should drive the BMS · <span style="color:#b3261e">●</span> missed occupied · <span style="color:#8a5a00">■</span> false occupancy</div>`;
  }
  function renderScore(s, base, baseName) {
    const stat = (label, val, bad, note) => `<div class="card"><div class="label">${label}</div><div class="stat" style="color:${bad ? "var(--bad)" : "var(--good)"}">${val}</div>${note ? `<div class="note">${note}</div>` : ""}</div>`;
    const cmp = (v) => (base ? ` · ${esc(baseName)}: ${v}` : "");
    let h = `<div class="grid3">
      ${stat("Count error", `${s.mae.toFixed(2)} <small>people per interval</small>`, s.abs > 0, `${s.abs} person-intervals off in ${s.N} intervals${cmp(base && base.mae.toFixed(2))}`)}
      ${stat("Missed occupied", `${s.missed}`, s.missed > 0, `intervals with people where the BMS would switch off (of ${s.occN})${cmp(base && base.missed)}`)}
      ${stat("False occupancy", `${s.falseOcc}`, s.falseOcc > 0, `intervals that would ventilate or heat for nobody (of ${s.emptyN})${cmp(base && base.falseOcc)}`)}
    </div>`;
    h += `<div class="card" style="margin-top:14px"><div class="label">Utilisation report against the true figures</div><div class="tablewrap" style="border:0"><table><tr><th>Room</th><th>Capacity</th><th>Time occupied</th><th>Space utilisation</th><th>Under ${SKIP_LIMIT}%: re-use candidate?</th></tr>${ROOMS.map((r) => { const p = s.per[r.id]; const bad = p.flag !== p.goldFlag;
      return `<tr><td>${esc(r.name)}<div class="note small">${esc(r.site)}</div></td><td class="mono">${r.cap}</td><td class="mono">${f1(p.u.time)}% <span class="note">(true ${f1(p.g.time)}%, ${sgn(p.dTime)} pp)</span></td><td class="mono">${f1(p.u.space)}% <span class="note">(true ${f1(p.g.space)}%, ${sgn(p.dSpace)} pp)</span></td><td>${p.flag ? '<span class="pill warn">listed</span>' : '<span class="pill info">kept</span>'}${bad ? ' <span class="pill bad">wrong call</span>' : ""}</td></tr>`; }).join("")}</table></div><div class="note small">Mean absolute skew in space utilisation: <b>${f1(s.skew)} pp</b> · wrong re-use calls: <b>${s.wrongFlags}</b>. True figures leave out the school holiday week.</div></div>`;
    h += `<div class="card" style="margin-top:14px"><div class="label">Intervals fully right (count and BMS signal), by planted problem</div>${Object.entries(s.tags).sort((a, b) => (a[0] === "clean") - (b[0] === "clean")).map(([t, v]) => `<div style="margin:6px 0"><div class="row" style="justify-content:space-between"><span class="small">${esc(t)}</span><span class="mono">${v.ok}/${v.n}${v.err ? ` · ${v.err} person-intervals off` : ""}</span></div><div class="bar"><span style="width:${(100 * v.ok) / v.n}%;background:${v.ok === v.n ? "var(--good)" : "var(--warn)"}"></span></div></div>`).join("")}</div>`;
    return h;
  }
  function renderSet() {
    return `<div class="tablewrap"><table><tr><th>Room</th><th>Type</th><th>Capacity</th><th>Planted on purpose</th></tr>${ROOMS.map((r) => {
      const t = {}; DATA[r.id].forEach((x) => { if (x.tag) t[x.tag] = (t[x.tag] || 0) + 1; });
      return `<tr><td>${esc(r.name)}<div class="note small">${esc(r.site)}</div></td><td>${esc(r.type)}</td><td class="mono">${r.cap}</td><td class="small">${Object.entries(t).map(([k, v]) => `${esc(k)} <span class="mono">${v}</span>`).join(" · ")}</td></tr>`; }).join("")}</table></div>
      <div class="note small" style="margin-top:6px">${ROOMS.length} rooms × ${DAYS.length} days × ${SLOTS} half-hour intervals = ${ROOMS.length * DAYS.length * SLOTS} labelled intervals. Cleaning rounds are at 06:00 every day in every room. Week 1 (${dayLabel(0)} to ${dayLabel(4)}) is a holiday week for the school only.</div>`;
  }

  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    $("ubq-set").innerHTML = renderSet();
    const names = Object.keys(PRESETS); let cur = names[0]; let cfg = { ...PRESETS[cur] };
    const baseName = names[0], base = score(PRESETS[baseName]);
    let room = "R1", day = 0;
    const draw = () => {
      $("ubq-pre").innerHTML = names.map((n, i) => `<button data-i="${i}" class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join("");
      [...$("ubq-pre").children].forEach((b) => (b.onclick = () => { cur = names[+b.dataset.i]; cfg = { ...PRESETS[cur] }; draw(); }));
      $("ubq-cfg").innerHTML = OPTS.map((o) => `<label class="small">${esc(o.label)}<select data-k="${o.key}">${o.opts.map(([v, l]) => `<option value="${v}"${cfg[o.key] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("");
      $("ubq-cfg").querySelectorAll("select").forEach((sel) => (sel.onchange = () => { cfg[sel.dataset.k] = sel.value; cur = names.find((n) => OPTS.every((o) => PRESETS[n][o.key] === cfg[o.key])) || "__custom"; draw(); }));
      const s = score(cfg);
      $("ubq-out").innerHTML = renderScore(s, cur === baseName ? null : base, baseName);
      $("ubq-room").innerHTML = ROOMS.map((r) => `<option value="${r.id}"${r.id === room ? " selected" : ""}>${esc(r.name)}</option>`).join("");
      $("ubq-day").innerHTML = DAYS.map((_, i) => `<option value="${i}"${i === day ? " selected" : ""}>${dayLabel(i)}${SCHOOL_HOLIDAY.includes(i) ? " (school holiday)" : ""}</option>`).join("");
      const R = ROOMS.find((r) => r.id === room);
      $("ubq-chart").innerHTML = chart(R, day, s.out);
      const rows = DATA[room].slice(day * SLOTS, day * SLOTS + SLOTS), o = s.out[room].slice(day * SLOTS, day * SLOTS + SLOTS);
      $("ubq-rows").innerHTML = `<table><tr><th>Interval</th><th>Sensor: count · window · static · doorway · entries</th><th>True headcount</th><th>Should drive BMS</th><th>Pipeline</th><th>Planted</th></tr>${rows.map((x, k) => { const bad = o[k].c !== x.n || o[k].bms !== x.bms;
        return `<tr style="${bad ? "background:var(--bad-soft)" : ""}"><td class="mono">${hhmm(k)}</td><td class="mono">${x.count} · ${x.win} · ${x.still} · ${x.shared} · ${x.entries}</td><td class="mono">${x.n}</td><td>${x.bms ? "yes" : "no"}</td><td class="mono">${o[k].c}${o[k].bms ? " · on" : " · off"}</td><td class="small">${esc(x.tag || "")}</td></tr>`; }).join("")}</table>`;
    };
    $("ubq-room").onchange = () => { room = $("ubq-room").value; draw(); };
    $("ubq-day").onchange = () => { day = +$("ubq-day").value; draw(); };
    draw();
  });
})();
