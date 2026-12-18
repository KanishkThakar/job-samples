/* Moisture alert test set (demo). Synthetic hourly sensor histories from flat roofs and CLT slabs, with events
   planted on purpose (fast and slow leaks, normal dry-out, cold snaps, storms, rainy spells, failing sensors, data
   gaps), each labelled with the hour its leak started. Every alert version runs on the raw readings and is scored on
   leaks caught within 7 days, hours to first alert and false alarms, split by building type and season.
   Every reading, weather series and building is invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  const HRS = 720, WINDOW = 168, LATCH = 24;
  const TYPES = { roof: "Flat roof", clt: "CLT slab (construction phase)" };
  const EVENTS = {
    cold: ["Cold snap", "Six nights well below freezing. Condensation in the build-up and the cold itself lift the hourly readings of a healthy roof by a couple of points each night."],
    leakFast: ["Fast leak", "A failed seam lets water in from the first heavy rain. The reading climbs a few points in two days."],
    leakSlow: ["Slow leak", "A pinhole lets a little water in with each rain. The reading creeps up by a fraction of a point per wet day and may never cross a fixed 20 % line."],
    fail: ["Failing sensor", "From the marked hour the sensor drifts upward on its own and gets noisier. No water is involved."],
    gap: ["30 h data gap", "The gateway drops out for 30 hours. The first three readings after it comes back are wrong (about 20 points high) in this synthetic set."],
    storms: ["Summer storms", "Short, heavy showers on a healthy roof. Readings barely move."],
    spell: ["Rainy spell", "Rain every day for nine days. A leak starts on the second day."],
    open: ["Open to rain", "The slab is not covered yet. Heavy showers wet its surface and the reading jumps for about a day, then dries back. Nothing is wrong."],
    dry: ["Normal dry-out", "The slab arrives wet and dries towards about 13 % on its own curve. High readings early on are expected."],
  };
  const HIST = [
    { id: "R1", type: "roof", season: "winter", ev: ["cold"], seed: 201 },
    { id: "R2", type: "roof", season: "winter", ev: ["leakFast"], onset: 380, seed: 202 },
    { id: "R3", type: "roof", season: "winter", ev: ["leakSlow"], onset: 300, seed: 203 },
    { id: "R4", type: "roof", season: "winter", ev: ["fail"], failAt: 450, seed: 204 },
    { id: "R5", type: "roof", season: "winter", ev: ["spell", "leakFast"], onset: 470, spell: [446, 9], seed: 205 },
    { id: "R6", type: "roof", season: "summer", ev: ["storms"], seed: 206 },
    { id: "R7", type: "roof", season: "summer", ev: ["leakSlow"], onset: 320, seed: 207 },
    { id: "R8", type: "roof", season: "summer", ev: ["gap"], gapAt: 400, seed: 208 },
    { id: "R9", type: "roof", season: "summer", ev: ["leakFast"], onset: 420, seed: 209 },
    { id: "T1", type: "clt", season: "summer", ev: ["dry"], seed: 211 },
    { id: "T2", type: "clt", season: "winter", ev: ["dry"], seed: 212 },
    { id: "T3", type: "clt", season: "winter", ev: ["dry", "leakSlow"], onset: 420, seed: 213 },
    { id: "T4", type: "clt", season: "summer", ev: ["dry", "leakFast"], onset: 380, seed: 214 },
    { id: "T5", type: "clt", season: "summer", ev: ["dry", "fail"], failAt: 400, seed: 215 },
    { id: "T6", type: "clt", season: "winter", ev: ["dry", "gap"], gapAt: 300, seed: 216 },
    { id: "T7", type: "clt", season: "summer", ev: ["dry", "open"], seed: 217 },
  ];

  // ---------- generator ----------
  function gen(spec) {
    const r = rng(spec.seed), has = (k) => spec.ev.includes(k), win = spec.season === "winter";
    const rain = new Array(HRS).fill(0), temp = new Array(HRS), mc = new Array(HRS);
    const addRain = (h0, dur, mm) => { for (let h = h0; h < Math.min(HRS, h0 + dur); h++) rain[h] = +(rain[h] + mm * (0.6 + 0.8 * r())).toFixed(2); };
    for (let h = 0; h < HRS; h++) if (r() < (win ? 0.022 : 0.011) && !(rain[h] > 0)) addRain(h, Math.round(win ? 3 + 11 * r() : 1 + 4 * r()), win ? 0.2 + 1.2 * r() : 0.6 + 4 * r());
    if (spec.onset !== undefined) addRain(spec.onset, 8, win ? 1.2 : 2.5);
    if (has("spell")) for (let d = 0; d < spec.spell[1]; d++) addRain(spec.spell[0] + 24 * d, 6 + Math.round(4 * r()), 0.9);
    if (has("open")) { addRain(300, 3, 4); addRain(520, 3, 4); }
    if (has("gap")) for (let h = spec.gapAt - 60; h < spec.gapAt + 60; h++) if (h >= 0 && h < HRS) rain[h] = 0;
    const phase = r() * 200, base = 12 + 2 * r() + (win ? 0.8 : 0);
    const M0 = 22 + 3 * r(), tau = (win ? 520 : 300) + 200 * r();
    let water = 0, surf = 0, noiseSd = 0.08;
    for (let h = 0; h < HRS; h++) {
      const day = Math.floor(h / 24), hod = h % 24;
      let amb = (win ? -1 : 16) + 4 * Math.sin((2 * Math.PI * (h + phase)) / 216) + (win ? 3 : 6) * Math.sin((2 * Math.PI * (hod - 9)) / 24);
      if (has("cold") && day >= 10 && day < 16) amb -= 12 * Math.max(0, -Math.sin((2 * Math.PI * (hod - 9)) / 24));
      const ts = spec.type === "roof" ? 0.75 * amb + 2 : 0.5 * amb + 8; temp[h] = +ts.toFixed(1);
      let w = spec.type === "clt" ? 13 + (M0 - 13) * Math.exp(-h / tau) : base;
      if (spec.onset !== undefined && h >= spec.onset) { const fast = has("leakFast"); water += ((fast ? 0.5 : 0.15) * rain[h] + (fast ? 0.01 : 0)) * Math.max(0, 1 - water / 17); water -= water / 300; }
      if (has("open")) surf = surf * Math.exp(-1 / 14) + 0.45 * rain[h];
      w += water + surf;
      let read = w + 0.03 * (ts - 10) + (spec.type === "roof" && ts < 0 ? Math.min(3, 0.4 * -ts) : 0);
      if (has("fail") && h >= spec.failAt) { read += 0.02 * (h - spec.failAt); noiseSd = Math.min(0.6, 0.08 + 0.007 * (h - spec.failAt)); }
      read += gauss(r) * noiseSd;
      mc[h] = +read.toFixed(2);
    }
    if (has("gap")) { for (let h = spec.gapAt; h < spec.gapAt + 30; h++) mc[h] = null; for (let h = spec.gapAt + 30; h < spec.gapAt + 33; h++) mc[h] = +(mc[h] + 19 + 3 * r()).toFixed(2); }
    return { ...spec, rain, temp, mc };
  }

  // ---------- an alert version ----------
  function smooth(mc, how) {
    if (how === "raw") return mc.slice();
    return mc.map((_, h) => {
      const xs = []; for (let k = Math.max(0, h - 23); k <= h; k++) if (mc[k] !== null) xs.push(mc[k]);
      if (!xs.length || mc[h] === null) return null;
      if (how === "mean") return xs.reduce((a, b) => a + b, 0) / xs.length;
      xs.sort((a, b) => a - b); const m = xs.length >> 1; return xs.length % 2 ? xs[m] : (xs[m - 1] + xs[m]) / 2;
    });
  }
  const medAbsStep = (mc, a, b) => { const d = []; for (let h = Math.max(1, a); h < b; h++) if (mc[h] !== null && mc[h - 1] !== null) d.push(Math.abs(mc[h] - mc[h - 1])); d.sort((x, y) => x - y); return d.length ? d[d.length >> 1] : 0; };

  function detect(H, o) {
    const s = smooth(H.mc, o.smooth), level = new Array(HRS).fill(null), alerts = [];
    let run = 0, latched = false, quiet = 0;
    for (let h = 0; h < HRS; h++) {
      let lv;
      if (o.mode === "fixed") lv = o.fix;
      else { let lo = Infinity; for (let k = Math.max(0, h - WINDOW); k < h; k++) if (s[k] !== null && s[k] < lo) lo = s[k]; lv = h >= 24 && lo < Infinity ? lo + o.rise : null; }
      level[h] = lv;
      let held = false; for (let k = Math.max(0, h - o.hold); k <= h && o.hold > 0; k++) if (H.rain[k] > 0) { held = true; break; }
      const above = s[h] !== null && lv !== null && s[h] > lv;
      const cond = above && !held;
      if (s[h] === null) { run = 0; continue; }
      run = cond ? run + 1 : 0;
      if (latched) { quiet = above ? 0 : quiet + 1; if (quiet >= LATCH) latched = false; continue; }
      if (run >= o.persist) {
        let kind = "leak";
        if (o.health) { const before = medAbsStep(H.mc, 0, Math.max(48, h - WINDOW)), now = medAbsStep(H.mc, h - 48, h + 1); if (before > 0 && now > 3 * before) kind = "sensor"; }
        alerts.push({ h, kind }); latched = true; quiet = 0;
      }
    }
    return { s, level, alerts };
  }

  function scoreOne(H, d) {
    const leak = H.onset !== undefined, failing = H.ev.includes("fail");
    const leakAlerts = d.alerts.filter((a) => a.kind === "leak"), sensorAlerts = d.alerts.filter((a) => a.kind === "sensor");
    let caught = false, hrs = null, fa = 0, notes = [];
    if (leak) {
      const first = d.alerts.find((a) => a.h >= H.onset);
      if (first && first.kind === "leak" && first.h - H.onset <= WINDOW) { caught = true; hrs = first.h - H.onset; }
      fa = d.alerts.filter((a) => a.h < H.onset).length;
      if (!caught) notes.push(first ? (first.kind === "sensor" ? "called it a sensor fault" : `first alert ${first.h - H.onset} h after the leak started (over 7 days)`) : "no alert after the leak started");
    } else {
      fa = leakAlerts.length + (failing ? 0 : sensorAlerts.length);
    }
    if (fa) notes.push(`${fa} false alarm${fa > 1 ? "s" : ""}`);
    const sensorOk = failing ? sensorAlerts.length > 0 && leakAlerts.length === 0 : null;
    const ok = (leak ? caught : true) && fa === 0;
    return { H, d, leak, caught, hrs, fa, sensorOk, ok, notes };
  }

  const VERSIONS = {
    "Alerts v1 (fixed 20 % line)": { mode: "fixed", fix: 20, rise: 2, smooth: "raw", persist: 6, hold: 0, health: false },
    "Alerts v2 (rise over own baseline)": { mode: "rise", fix: 20, rise: 2, smooth: "mean", persist: 12, hold: 24, health: false },
  };
  const V1 = Object.keys(VERSIONS)[0];
  const median = (xs) => { if (!xs.length) return null; const a = xs.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  function summarise(rows) {
    const L = rows.filter((x) => x.leak);
    return { caught: L.filter((x) => x.caught).length, leaks: L.length, med: median(L.filter((x) => x.caught).map((x) => x.hrs)), fa: rows.reduce((a, x) => a + x.fa, 0), n: rows.length, ok: rows.filter((x) => x.ok).length };
  }

  // ---------- rendering ----------
  let HS = [], mode = null, sel = null;
  const $ = (id) => document.getElementById(id);
  const opts = () => ({ mode: $("tcm-mode").value, fix: +$("tcm-fix").value, rise: +$("tcm-rise").value, smooth: $("tcm-smooth").value, persist: +$("tcm-persist").value, hold: +$("tcm-hold").value, health: $("tcm-health").value === "on" });
  const setOpts = (o) => { $("tcm-mode").value = o.mode; $("tcm-fix").value = String(o.fix); $("tcm-rise").value = String(o.rise); $("tcm-smooth").value = o.smooth; $("tcm-persist").value = String(o.persist); $("tcm-hold").value = String(o.hold); $("tcm-health").value = o.health ? "on" : "off"; };
  const runAll = (o) => HS.map((H) => scoreOne(H, detect(H, o)));
  const when = (h) => `day ${Math.floor(h / 24) + 1}, ${String(h % 24).padStart(2, "0")}:00`;

  function chart(H, d) {
    const W = 900, Ht = 300, L = 44, R = 40, T = 10, B = 70, rainH = 40;
    const x = (h) => L + (h / (HRS - 1)) * (W - L - R);
    const vals = H.mc.filter((v) => v !== null).concat(d.level.filter((v) => v !== null));
    const lo = Math.floor(Math.min(...H.mc.filter((v) => v !== null)) - 1), hi = Math.min(36, Math.ceil(Math.max(...vals) + 1));
    const y = (v) => T + (1 - (Math.min(hi, v) - lo) / (hi - lo)) * (Ht - T - B);
    const path = (arr, c, w, dash) => { let p = "", pen = false; arr.forEach((v, h) => { if (v === null) { pen = false; return; } p += `${pen ? "L" : "M"}${x(h).toFixed(1)},${y(v).toFixed(1)}`; pen = true; }); return `<path d="${p}" fill="none" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`; };
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Moisture readings, alert level and rain for ${H.id}">`;
    for (let v = Math.ceil(lo); v <= hi; v += hi - lo > 12 ? 4 : 2) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}%</text>`;
    for (let dd = 0; dd < 30; dd += 5) s += `<text x="${x(dd * 24)}" y="${Ht - B + 16}" font-size="11" text-anchor="middle" fill="#5d6170">day ${dd + 1}</text>`;
    if (H.gapAt !== undefined) s += `<rect x="${x(H.gapAt)}" y="${T}" width="${x(H.gapAt + 30) - x(H.gapAt)}" height="${Ht - T - B}" fill="#f1efe8"/><text x="${x(H.gapAt + 15)}" y="${T + 12}" font-size="10.5" text-anchor="middle" fill="#5d6170">gap</text>`;
    if (H.onset !== undefined) s += `<rect x="${x(H.onset)}" y="${T}" width="${x(H.onset + WINDOW) - x(H.onset)}" height="${Ht - T - B}" fill="#fbe7e5" opacity=".55"/><line x1="${x(H.onset)}" x2="${x(H.onset)}" y1="${T}" y2="${Ht - B}" stroke="#b3261e" stroke-dasharray="4 3"/><text x="${x(H.onset) + 4}" y="${T + 12}" font-size="10.5" fill="#b3261e">leak starts (label)</text>`;
    if (H.failAt !== undefined) s += `<line x1="${x(H.failAt)}" x2="${x(H.failAt)}" y1="${T}" y2="${Ht - B}" stroke="#8a5a00" stroke-dasharray="4 3"/><text x="${x(H.failAt) + 4}" y="${T + 12}" font-size="10.5" fill="#8a5a00">sensor starts failing</text>`;
    s += path(H.mc, "#b8bccb", 1) + path(d.s, "#17181c", 1.8) + path(d.level, "#2f5bea", 1.5, "6 4");
    const rmax = Math.max(1, ...H.rain), rb = Ht - 14;
    H.rain.forEach((v, h) => { if (v > 0) s += `<rect x="${x(h).toFixed(1)}" y="${(rb - (v / rmax) * rainH).toFixed(1)}" width="1.3" height="${((v / rmax) * rainH).toFixed(1)}" fill="#7aa7d9"/>`; });
    s += `<text x="${L - 6}" y="${rb - rainH / 2}" font-size="11" text-anchor="end" fill="#5d6170">rain</text>`;
    const tmin = Math.min(...H.temp), tmax = Math.max(...H.temp), ty = (v) => rb - ((v - tmin) / Math.max(1, tmax - tmin)) * rainH;
    s += `<path d="${H.temp.map((v, h) => `${h ? "L" : "M"}${x(h).toFixed(1)},${ty(v).toFixed(1)}`).join("")}" fill="none" stroke="#c08a2c" stroke-width="0.8" opacity=".8"/><text x="${W - R + 4}" y="${ty(tmax) + 4}" font-size="10.5" fill="#c08a2c">${tmax.toFixed(0)}°C</text><text x="${W - R + 4}" y="${ty(tmin) + 4}" font-size="10.5" fill="#c08a2c">${tmin.toFixed(0)}°C</text>`;
    d.alerts.forEach((a) => { const c = a.kind === "sensor" ? "#8a5a00" : "#b3261e", xx = x(a.h); s += `<path d="M${xx - 6},${T + 20} L${xx + 6},${T + 20} L${xx},${T + 30} Z" fill="${c}"/><line x1="${xx}" x2="${xx}" y1="${T + 30}" y2="${Ht - B}" stroke="${c}" stroke-width="1"/>`; });
    s += "</svg>";
    const sw = (c, dash, lab) => `<span><span style="display:inline-block;width:16px;border-top:2px ${dash ? "dashed" : "solid"} ${c};vertical-align:middle"></span> ${lab}</span>`;
    return s + `<div class="row small" style="gap:14px">${sw("#b8bccb", 0, "hourly reading")}${sw("#17181c", 0, "series the version uses")}${sw("#2f5bea", 1, "alert level")}<span style="color:#b3261e">▼ leak alert</span><span style="color:#8a5a00">▼ sensor check</span><span style="color:#7aa7d9">▮ rain</span><span style="color:#c08a2c">sensor temperature</span></div>`;
  }

  function tabs() {
    $("tcm-tabs").innerHTML = Object.keys(VERSIONS).concat(["Custom settings"]).map((n) => `<button class="${n === mode ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("");
    $("tcm-tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { mode = b.dataset.n; if (VERSIONS[mode]) setOpts(VERSIONS[mode]); tabs(); render(); }));
  }

  function render() {
    const o = opts(); const rows = runAll(o), base = mode === V1 ? null : runAll(VERSIONS[V1]);
    $("tcm-fixw").style.display = o.mode === "fixed" ? "" : "none"; $("tcm-risew").style.display = o.mode === "rise" ? "" : "none";
    const S = summarise(rows), B0 = base && summarise(base);
    const worse = base ? rows.filter((x, i) => (base[i].leak && base[i].caught && !x.caught) || x.fa > base[i].fa || (x.caught && base[i].caught && x.hrs > base[i].hrs + 12)) : [];
    const delta = (a, b, lowGood) => (b === null || a === null || a === b ? "" : ` <span class="pill ${(a < b) === lowGood ? "good" : "bad"}">${a > b ? "+" : ""}${Math.round(a - b)} vs v1</span>`);
    $("tcm-sum").innerHTML = `
      <div class="card"><div class="label">Leaks caught within 7 days</div><div class="stat">${S.caught}/${S.leaks}</div>${B0 ? `<div class="note">v1: ${B0.caught}/${B0.leaks}</div>` : ""}</div>
      <div class="card"><div class="label">Median hours to first alert</div><div class="stat">${S.med === null ? "-" : Math.round(S.med) + " h"}</div><div class="note">Leaks caught only${B0 && B0.med !== null && S.med !== null ? delta(S.med, B0.med, true) : ""}</div></div>
      <div class="card"><div class="label">False alarms, ${S.n} sensors × 30 days</div><div class="stat" style="color:${S.fa ? "var(--bad)" : "var(--good)"}">${S.fa}</div><div class="note">${B0 ? `v1: ${B0.fa}` : "Alerts before a leak, or on a sensor with no leak"}${worse.length ? ` · worse than v1 (missed, extra false alarm or over 12 h slower) on ${worse.map((x) => x.H.id).join(", ")}` : ""}</div></div>`;
    const groups = [];
    for (const t of Object.keys(TYPES)) for (const se of ["winter", "summer"]) { const rs = rows.filter((x) => x.H.type === t && x.H.season === se); if (rs.length) groups.push([TYPES[t], se, summarise(rs)]); }
    $("tcm-split").innerHTML = `<tr><th>Building type</th><th>Season</th><th>Sensors</th><th>Leaks caught</th><th>Median h to alert</th><th>False alarms</th></tr>` + groups.map(([t, se, g]) => `<tr><td>${t}</td><td>${se}</td><td class="mono">${g.n}</td><td class="mono"><span class="pill ${g.caught === g.leaks ? "good" : "bad"}">${g.caught}/${g.leaks}</span></td><td class="mono">${g.med === null ? "-" : Math.round(g.med)}</td><td class="mono"><span class="pill ${g.fa ? "bad" : "good"}">${g.fa}</span></td></tr>`).join("");
    $("tcm-table").innerHTML = `<tr><th>Sensor</th><th>Building · season</th><th>Planted events</th><th>Leak starts (label)</th><th>First alert</th><th>Verdict</th></tr>` + rows.map((x) => {
      const H = x.H, first = x.leak ? x.d.alerts.find((a) => a.h >= H.onset) : x.d.alerts[0];
      return `<tr data-id="${H.id}" style="cursor:pointer${sel === H.id ? ";background:var(--accent-soft)" : ""}"><td class="mono">${H.id}</td><td>${TYPES[H.type]}<div class="note">${H.season}</div></td><td>${H.ev.map((k) => EVENTS[k][0]).join(" + ")}</td><td class="mono">${x.leak ? when(H.onset) : "no leak"}</td><td class="mono">${first ? when(first.h) + (first.kind === "sensor" ? " (sensor check)" : "") + (x.caught ? `<div class="note">${x.hrs} h after the leak started</div>` : "") : "-"}</td><td>${x.ok ? `<span class="pill good">${x.leak ? "caught" : failingOk(x) ? "flagged as sensor" : "quiet, correct"}</span>` : `<span class="pill bad">${esc(x.notes.join(", "))}</span>`}</td></tr>`;
    }).join("");
    $("tcm-table").querySelectorAll("tr[data-id]").forEach((tr) => (tr.onclick = () => { sel = tr.dataset.id; render(); }));
    if (!sel) sel = (rows.find((x) => !x.ok) || rows[0]).H.id;
    const x = rows.find((y) => y.H.id === sel), H = x.H;
    $("tcm-detail").innerHTML = `<div class="row" style="justify-content:space-between"><h3 style="margin:0">${H.id} · ${TYPES[H.type]} · ${H.season}</h3>${x.ok ? '<span class="pill good">right</span>' : `<span class="pill bad">${esc(x.notes.join(", "))}</span>`}</div><p class="small" style="margin:6px 0 10px">${H.ev.map((k) => esc(EVENTS[k][1])).join(" ")}${H.onset !== undefined ? ` The shaded band is the 7 days in which an alert counts as catching the leak.` : ""}</p>${chart(H, x.d)}`;
  }
  const failingOk = (x) => x.H.ev.includes("fail") && x.sensorOk;

  function download() {
    const data = { rules: { hours: HRS, caught_if_first_alert_within_h: WINDOW, false_alarm: "any alert before the labelled leak start, or any alert on a sensor with no leak (a sensor-check notice on a failing sensor is not a false alarm)" }, sensors: HS.map((H) => ({ id: H.id, building: TYPES[H.type], season: H.season, planted: H.ev, leak_start_hour: H.onset === undefined ? null : H.onset, moisture_pct: H.mc, sensor_temp_c: H.temp, rain_mm: H.rain })) };
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" })); a.download = "moisture-alert-test-set-synthetic.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  window.addEventListener("DOMContentLoaded", () => {
    HS = HIST.map(gen); mode = Object.keys(VERSIONS)[1]; setOpts(VERSIONS[mode]);
    ["tcm-mode", "tcm-fix", "tcm-rise", "tcm-smooth", "tcm-persist", "tcm-hold", "tcm-health"].forEach((id) => ($(id).onchange = () => { mode = "Custom settings"; tabs(); render(); }));
    $("tcm-dl").onclick = download; tabs(); render();
  });
})();
