/* Camera defect detection test set (demo). Eight invented cameras, each with one synthetic week of hourly frame
   metadata (brightness, sharpness score, contrast, view offset, frame difference, sensor noise, share of the frame
   obstructed, infrared on or off). No footage and no people: every number is generated in code from a seeded RNG.
   Faults are planted at known hours and strengths (a lens slowly going soft, a view nudged 10 degrees, a frozen
   frame in a still storeroom, a web that only shows under infrared), next to hard cases that are not faults (morning
   fog, a snow day, a dark car park at night, a plain busy lobby). Each release is a set of detector rules run over
   every sample; the tool reports missed faults, false alarms per camera per week and hours until each fault is caught.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const HOURS = 168, DAYS = ["Mon 14 Dec", "Tue 15 Dec", "Wed 16 Dec", "Thu 17 Dec", "Fri 18 Dec", "Sat 19 Dec", "Sun 20 Dec"];
  const stamp = (t) => DAYS[Math.floor(t / 24)] + " " + String(t % 24).padStart(2, "0") + ":00";
  const isIR = (t) => t % 24 < 6 || t % 24 >= 18;
  const TYPE = { blur: "Lens going soft", shift: "View moved", frozen: "Frozen frame", occl: "Obstruction" };

  // fault: { type, t0 } or null. mod(sample, t, r) changes the base sample in place.
  const CAMS = [
    { id: "CAM-1", name: "Lobby, Halvern Offices", tag: "healthy, busy", fault: null, mod: () => {} },
    { id: "CAM-2", name: "Loading bay, Dunmore Yard", tag: "gradual blur", fault: { type: "blur", t0: 48 },
      mod: (s, t) => { if (t >= 48) s.sharp -= 34 * (t - 48) / (HOURS - 1 - 48); } },
    { id: "CAM-3", name: "Gate, Pellow Depot", tag: "view moved 10 degrees", fault: { type: "shift", t0: 86 },
      mod: (s, t) => { if (t >= 86) s.shift += 10; } },
    { id: "CAM-4", name: "Storeroom, Fenwick Unit 3", tag: "frozen frame in a still room", fault: { type: "frozen", t0: 107 },
      mod: (s, t, r) => { const h = t % 24; s.diff = h === 9 || h === 10 ? 4 + r() : 0.1 + 0.2 * r(); if (t >= 107) { s.diff = 0; s.noise = 0; } } },
    { id: "CAM-5", name: "Side door, Orrin Works", tag: "web under infrared", fault: { type: "occl", t0: 42 },
      mod: (s, t, r) => { if (t >= 42 && s.ir) s.occl = 17 + 2 * r(); } },
    { id: "CAM-6", name: "Yard, Calder Farm", tag: "morning fog (not a fault)", fault: null,
      mod: (s, t) => { const d = Math.floor(t / 24), h = t % 24; if ((d === 2 || d === 5) && h >= 4 && h <= 11) { s.contrast = 0.3; s.sharp = 25; } } },
    { id: "CAM-7", name: "Car park, Brisk Hill", tag: "snow day (not a fault)", fault: null,
      mod: (s, t) => { if (Math.floor(t / 24) === 4) { s.bright += 40; s.contrast = 0.4; s.sharp = 40; s.occl = 6; } } },
    { id: "CAM-8", name: "Car park at night, Tamsin Row", tag: "dark night scene (not a fault)", fault: null,
      mod: (s) => { if (s.ir) s.bright = 30; s.diff = 1.5; } }
  ];
  function gen(ci) {
    const r = rng(9100 + ci), out = [];
    for (let t = 0; t < HOURS; t++) {
      const ir = isIR(t);
      const s = { t, ir, bright: (ir ? 60 : 120) + 10 * r() - 5, sharp: 70 + 6 * r() - 3, contrast: 0.8 + 0.06 * r() - 0.03, shift: 0.6 * r() - 0.3, diff: 2 + 2 * r(), noise: 1.8 + 0.4 * r(), occl: 0.5 + r() };
      CAMS[ci].mod(s, t, r);
      out.push(s);
    }
    return out;
  }
  const DATA = CAMS.map((c, i) => gen(i));
  const median = (a) => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

  const OPTIONS = {
    blur: [["baseline", "soft if 25% below the camera's own first day"], ["abs", "soft if sharpness under 30"]],
    shift: [["tight", "view moved if offset over 5 degrees"], ["wide", "view moved if offset over 15 degrees"]],
    frozen: [["noise", "frozen if sensor noise stops for 2 hours"], ["diff", "frozen if frames stop changing for 3 hours"]],
    occl: [["all", "check obstruction day and night"], ["day", "check obstruction in daylight only"]],
    weather: [["suppress", "skip blur and obstruction checks in low contrast"], ["alarm", "alarm on low contrast too"]]
  };
  const LABEL = { blur: "Blur", shift: "View", frozen: "Frozen", occl: "Obstruction", weather: "Fog and snow" };
  const RELEASES = {
    "Release A": { blur: "abs", shift: "wide", frozen: "diff", occl: "all", weather: "suppress" },
    "Release B": { blur: "baseline", shift: "tight", frozen: "noise", occl: "day", weather: "suppress" }
  };
  const custom = { blur: "baseline", shift: "tight", frozen: "noise", occl: "all", weather: "suppress" };
  const optsFor = (v) => (v === "Custom" ? custom : RELEASES[v]);
  const SUSTAIN = { blur: 6, shift: 2, frozen: 2, occl: 2 };

  function detect(ci, o) {
    const S = DATA[ci], base = median(S.slice(0, 24).map((s) => s.sharp)), run = { blur: 0, shift: 0, frozen: 0, occl: 0 }, need = Object.assign({}, SUSTAIN, { frozen: o.frozen === "diff" ? 3 : 2 });
    const events = [], on = {};
    S.forEach((s) => {
      const lowC = s.contrast < 0.5, skip = o.weather === "suppress" && lowC;
      const raw = {
        blur: !skip && (o.blur === "abs" ? s.sharp < 30 : s.sharp < 0.75 * base),
        shift: Math.abs(s.shift) > (o.shift === "tight" ? 5 : 15),
        frozen: o.frozen === "diff" ? s.diff < 0.5 : s.noise < 0.05,
        occl: !skip && (o.occl === "all" || !s.ir) && s.occl > 10
      };
      Object.keys(raw).forEach((k) => {
        if (o.occl === "day" && k === "occl" && s.ir) return; // night samples are not checked: the run is held, not reset
        run[k] = raw[k] ? run[k] + 1 : 0;
        const active = run[k] >= need[k];
        if (active && !on[k]) events.push({ type: k, t: s.t });
        on[k] = active;
      });
    });
    return { base, events };
  }
  function grade(ci, o) {
    const c = CAMS[ci], d = detect(ci, o), f = c.fault;
    const match = (e) => f && e.type === f.type && e.t >= f.t0;
    const hit = d.events.find(match);
    return { c, ci, d, caught: f ? !!hit : null, delay: hit ? hit.t - f.t0 : null, falses: d.events.filter((e) => !match(e)), repeats: d.events.filter(match).length };
  }
  const runAll = (o) => CAMS.map((c, i) => grade(i, o));
  function summary(R) {
    const faults = R.filter((r) => r.c.fault), caught = faults.filter((r) => r.caught);
    const fa = R.reduce((n, r) => n + r.falses.length, 0), delays = caught.map((r) => r.delay);
    return { faults: faults.length, caught: caught.length, missed: faults.length - caught.length, falseAlarms: fa, perCamWeek: fa / R.length, worstDelay: delays.length ? Math.max(...delays) : null, meanDelay: delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : null };
  }
  const API = { CAMS, DATA, RELEASES, custom, optsFor, detect, grade, runAll, summary, gen, HOURS };
  if (typeof module === "object" && module) module.exports = API;
  if (typeof document === "undefined") return;

  const METRIC = { blur: ["sharp", "Sharpness score"], shift: ["shift", "View offset (degrees)"], frozen: ["noise", "Sensor noise"], occl: ["occl", "Frame obstructed (%)"] };
  const HARD = { "CAM-6": "sharp", "CAM-7": "sharp", "CAM-8": "bright", "CAM-1": "diff" };
  const MNAME = { sharp: "Sharpness score", bright: "Brightness", diff: "Frame difference", noise: "Sensor noise", shift: "View offset (degrees)", occl: "Frame obstructed (%)" };
  let ver = "Release A", sel = "CAM-1";
  function chart(r) {
    const key = r.c.fault ? METRIC[r.c.fault.type][0] : HARD[r.c.id] || "sharp", S = DATA[r.ci], W = 600, H = 150, P = 26;
    const vals = S.map((s) => s[key]), lo = Math.min(0, ...vals), hi = Math.max(...vals) * 1.1 || 1;
    const x = (t) => P + (t * (W - 2 * P)) / (HOURS - 1), y = (v) => H - P - ((v - lo) * (H - 2 * P)) / (hi - lo);
    const night = S.filter((s) => s.ir).map((s) => `<rect x="${x(s.t).toFixed(1)}" y="${P}" width="${((W - 2 * P) / HOURS + 0.5).toFixed(1)}" height="${H - 2 * P}" fill="#e7e6f0"/>`).join("");
    const line = vals.map((v, t) => (t ? "L" : "M") + x(t).toFixed(1) + " " + y(v).toFixed(1)).join("");
    const days = DAYS.map((d, i) => `<text x="${x(i * 24 + 12).toFixed(1)}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#555">${d.slice(0, 3)}</text>`).join("");
    const f0 = r.c.fault ? `<line x1="${x(r.c.fault.t0)}" x2="${x(r.c.fault.t0)}" y1="${P}" y2="${H - P}" stroke="#9b2c2c" stroke-dasharray="4 3"/><text x="${x(r.c.fault.t0) + 3}" y="${P + 10}" font-size="10" fill="#9b2c2c">fault starts</text>` : "";
    const ev = r.d.events.map((e) => `<circle cx="${x(e.t)}" cy="${P + 4}" r="5" fill="${r.falses.includes(e) ? "#c47a00" : "#1d6b3a"}"><title>${esc(TYPE[e.type] + " alert, " + stamp(e.t))}</title></circle>`).join("");
    return `<div class="label">${esc(MNAME[key])}, hourly; shaded = infrared on; dots = alerts (green caught a planted fault, amber false alarm)</div><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:#fff">${night}<path d="${line}" fill="none" stroke="#15171d" stroke-width="1.3"/>${f0}${ev}${days}</svg>`;
  }
  function render() {
    $("vqx-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("vqx-custom").style.display = ver === "Custom" ? "" : "none";
    const R = runAll(optsFor(ver)), A = runAll(RELEASES["Release A"]), m = summary(R);
    const st = (label, val, cls, sub) => `<div class="card"><div class="label">${label}</div><div class="stat"><span class="pill ${cls}" style="font-size:inherit">${val}</span> <small>${sub}</small></div></div>`;
    $("vqx-stats").innerHTML = st("Faults caught", m.caught, m.missed ? "warn" : "good", "of " + m.faults + " planted") + st("Missed faults", m.missed, m.missed ? "bad" : "good", "cameras") +
      st("False alarms per camera per week", m.perCamWeek.toFixed(2), m.falseAlarms ? "bad" : "good", m.falseAlarms + " in all over " + R.length + " cameras") +
      st("Slowest catch", m.worstDelay == null ? "none" : m.worstDelay + " h", m.worstDelay != null && m.worstDelay > 24 ? "warn" : "good", m.meanDelay == null ? "" : "mean " + m.meanDelay.toFixed(1) + " h after the fault starts");
    const okA = A.map((r) => (r.c.fault ? r.caught : true) && !r.falses.length), okR = R.map((r) => (r.c.fault ? r.caught : true) && !r.falses.length);
    const fixed = R.filter((r, i) => okR[i] && !okA[i]).map((r) => r.c.id), worse = R.filter((r, i) => !okR[i] && okA[i]).map((r) => r.c.id);
    $("vqx-reg").textContent = ver === "Release A" ? "Release A is the baseline." : `Against Release A: fixed on ${fixed.length ? fixed.join(", ") : "none"}; worse on ${worse.length ? worse.join(", ") : "none"}.`;
    $("vqx-list").innerHTML = R.map((r, i) => {
      const pill = r.c.fault ? (r.caught ? `<span class="pill good">caught after ${r.delay} h</span>` : '<span class="pill bad">missed</span>') : '<span class="pill info">no fault</span>';
      return `<button class="case ${okR[i] ? "pass" : "fail"}" data-k="${r.c.id}" style="display:block;width:100%;text-align:left;cursor:pointer;font:inherit;color:#15171d${r.c.id === sel ? ";outline:2px solid #15171d" : ""}"><b>${r.c.id} ${esc(r.c.name)}</b><div class="meta">${esc(r.c.tag)}</div>${pill} ${r.falses.length ? `<span class="pill bad">${r.falses.length} false alarm${r.falses.length > 1 ? "s" : ""}</span>` : ""}</button>`;
    }).join("");
    const r = R.find((q) => q.c.id === sel);
    const rows = r.d.events.map((e) => `<tr><td>${esc(stamp(e.t))}</td><td>${esc(TYPE[e.type])}</td><td>${r.falses.includes(e) ? '<span class="pill bad">false alarm</span>' : '<span class="pill good">planted fault</span>'}</td></tr>`).join("");
    $("vqx-detail").innerHTML = `<div class="label">${r.c.id} ${esc(r.c.name)}: ${esc(r.c.tag)}</div>
      <p class="small">${r.c.fault ? `Planted: ${esc(TYPE[r.c.fault.type].toLowerCase())} from ${esc(stamp(r.c.fault.t0))}. ${r.caught ? `First alert ${r.delay} h later.` : "No matching alert all week."}` : "Nothing is wrong with this camera; every alert is a false alarm."} Sharpness baseline from the first day: ${r.d.base.toFixed(1)}.</p>
      ${chart(r)}
      <div style="min-width:0;overflow-x:auto"><table style="min-width:420px"><thead><tr><th>Alert raised</th><th>Type</th><th>Verdict</th></tr></thead><tbody>${rows || '<tr><td colspan="3">none</td></tr>'}</tbody></table></div>`;
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("vqx-custom").innerHTML = `<div class="label">Build your own detector rules</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="vqx-c-${k}">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
    $("vqx-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("vqx-list").onclick = (e) => { const b = e.target.closest && e.target.closest("[data-k]"); if (b) { sel = b.getAttribute("data-k"); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("vqx-c-" + k).onchange = () => { custom[k] = $("vqx-c-" + k).value; render(); }));
    render();
  });
})();
