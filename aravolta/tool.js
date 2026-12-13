/* Telemetry fault test set (demo). Six hours of replayed power and cooling feeds from an invented data hall, with
   planted faults (stuck value, unit mix-ups, clock drift, gaps) and real overloads, the alert each should raise,
   and a scorer that lists missed and false alerts for any alerting release. All feeds are generated in the browser
   from a fixed seed. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const N = 360; // one sample a minute, 00:00 to 05:59
  const hm = (t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  const unhm = (s) => { const m = String(s).match(/^(\d{1,2}):(\d{2})$/); return m ? +m[1] * 60 + +m[2] : NaN; };
  const median = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  const CH = [
    { id: "BC-11", what: "Branch circuit, 20 A breaker", unit: "A", hi: 16 },
    { id: "BC-12", what: "Branch circuit, 20 A breaker", unit: "A", hi: 16 },
    { id: "BC-13", what: "Branch circuit, 20 A breaker", unit: "A", hi: 16 },
    { id: "BC-14", what: "Branch circuit, 20 A breaker", unit: "A", hi: 16 },
    { id: "BC-15", what: "Spare branch circuit, nothing plugged in", unit: "A", hi: 16 },
    { id: "PDU-2", what: "PDU feeding BC-11 to BC-15", unit: "kW", hi: 14 },
    { id: "CRAH-3", what: "Cooling unit supply air", unit: "°C", hi: 24 },
    { id: "RACK-12", what: "Rack inlet air", unit: "°C", hi: 27 },
    { id: "CHW-1", what: "Chilled water supply", unit: "°C", hi: 12 },
  ];
  const TYPES = ["stuck", "unit", "drift", "gap", "overload", "overtemp"];

  // Replayed feeds. `v` is what the device sent (null = no sample), `truth` is the real value, `skew` is device clock minus receive time (s).
  function build() {
    const r = rng(9031), F = {};
    CH.forEach((c) => (F[c.id] = { v: Array(N).fill(null), truth: Array(N).fill(null), skew: Array(N).fill(0) }));
    const base = { "BC-11": 10.4, "BC-12": 11.8, "BC-13": 9.6, "BC-14": 12.0 }, ar = { "BC-11": 0, "BC-12": 0, "BC-13": 0, "BC-14": 0 };
    let crah = 0, rack = 0, chw = 0;
    for (let t = 0; t < N; t++) {
      let sumA = 0;
      Object.keys(base).forEach((id, k) => {
        ar[id] = 0.7 * ar[id] + 0.22 * gauss(r);
        let m = base[id] + 0.4 * Math.sin(2 * Math.PI * (t + 40 * k) / 180);
        if (id === "BC-12") m += t >= 120 && t < 190 ? 4.8 * (t - 120) / 70 : t >= 190 && t < 230 ? 4.8 : 0; // real load climbs
        if (id === "BC-14" && t >= 300 && t < 330) m += 4.6;                                               // real overload
        const tv = m + ar[id]; F[id].truth[t] = tv; F[id].v[t] = +tv.toFixed(1); sumA += tv;
      });
      F["BC-15"].truth[t] = 0; F["BC-15"].v[t] = 0;
      const kw = sumA * 0.208 * 0.95; F["PDU-2"].truth[t] = kw; F["PDU-2"].v[t] = +(kw + 0.03 * gauss(r)).toFixed(2);
      crah = 0.8 * crah + 0.08 * gauss(r); const ct = 18 + crah; F["CRAH-3"].truth[t] = ct; F["CRAH-3"].v[t] = +ct.toFixed(1);
      rack = 0.8 * rack + 0.12 * gauss(r); const rt = 22.8 + 0.12 * (sumA - 44) + rack; F["RACK-12"].truth[t] = rt; F["RACK-12"].v[t] = +rt.toFixed(1);
      chw = 0.85 * chw + 0.045 * gauss(r); const wt = 7 + chw; F["CHW-1"].truth[t] = wt; F["CHW-1"].v[t] = +wt.toFixed(1);
      CH.forEach((c) => (F[c.id].skew[t] = +(1.5 * gauss(r)).toFixed(1)));
      if (t >= 60) F["RACK-12"].skew[t] = +(1.5 * (t - 60) + 1.5 * gauss(r)).toFixed(1); // sensor clock gains 1.5 s a minute
    }
    // Planted faults
    for (let t = 120; t < 200; t++) F["BC-12"].v[t] = F["BC-12"].v[119];                       // stuck at last value
    for (let t = 150; t < 240; t++) F["CRAH-3"].v[t] = +(F["CRAH-3"].truth[t] * 1.8 + 32).toFixed(1); // starts sending °F
    for (let t = 260; t < 300; t++) F["PDU-2"].v[t] = Math.round(F["PDU-2"].truth[t] * 1000);   // sends W, labelled kW
    for (let t = 210; t < 232; t++) F["CHW-1"].v[t] = null;                                      // 22-minute gap
    for (let t = 90; t < 93; t++) F["BC-13"].v[t] = null;                                        // 3-minute gap: not worth an alert
    return F;
  }
  const FEEDS = build();
  const crossT = FEEDS["BC-12"].truth.findIndex((x, t) => t >= 120 && x > 16);
  const driftDue = FEEDS["RACK-12"].skew.findIndex((x) => Math.abs(x) > 120);
  const FAULTS = [
    { id: "F1", ch: "BC-12", type: "stuck", onset: 120, due: 120, end: 200, what: "" },
    { id: "F2", ch: "BC-12", type: "overload", onset: crossT, due: crossT, end: 230, what: `Real current passes 16 A at ${hm(crossT)}, while the reading is still frozen.` },
    { id: "F3", ch: "CRAH-3", type: "unit", onset: 150, due: 150, end: 240, what: "Controller starts sending °F under a °C label." },
    { id: "F4", ch: "PDU-2", type: "unit", onset: 260, due: 260, end: 300, what: "PDU sends watts under a kW label." },
    { id: "F5", ch: "RACK-12", type: "drift", onset: 60, due: driftDue, end: N, what: `Sensor clock gains 1.5 s a minute from 01:00 and is more than 120 s out by ${hm(driftDue)}.` },
    { id: "F6", ch: "CHW-1", type: "gap", onset: 210, due: 210, end: 232, what: "No chilled water samples for 22 minutes." },
    { id: "F7", ch: "BC-14", type: "overload", onset: 300, due: 300, end: 330, what: "Real overload: about 16.8 A for 30 minutes." },
  ];
  FAULTS[0].what = `Reading frozen at ${FEEDS["BC-12"].v[119]} A from 02:00 for 80 minutes while the real load climbs.`;
  const TRAPS = [
    { ch: "BC-15", what: "Spare circuit reads 0.0 A all night. That is correct, not stuck." },
    { ch: "BC-13", what: "Three samples missing at 01:30. Short enough to ignore." },
    { ch: "CHW-1", what: "Steady water temperature, rounded to 0.1 °C, repeats the same value for many minutes in a row." },
  ];

  // A reference alerting rule set. Each release is a set of options.
  function detect(F, p) {
    const out = [];
    for (const c of CH) {
      const v = F[c.id].v, skew = F[c.id].skew, push = (type, t) => out.push({ ch: c.id, type, time: hm(t) });
      // gaps
      let g = 0; for (let t = 0; t < N; t++) { g = v[t] === null ? g + 1 : 0; if (g === p.gapMin) push("gap", t); }
      // unit mix-ups: compare each sample with the median of recent trusted samples
      const bad = Array(N).fill(false);
      if (p.unitCheck) { const hist = []; for (let t = 0; t < N; t++) { const x = v[t]; if (x === null) continue; if (hist.length >= 5) { const m = median(hist.slice(-15)); if ((c.unit === "kW" && x > 200 * m) || (c.unit === "°C" && Math.abs(x - (m * 1.8 + 32)) < 3)) { bad[t] = true; continue; } } hist.push(x); } }
      for (let t = 0; t < N; t++) if (bad[t] && !bad[t - 1]) push("unit", t);
      // thresholds, 3 samples in a row, ignoring samples already flagged as the wrong unit
      let h = 0; for (let t = 0; t < N; t++) { h = v[t] !== null && !bad[t] && v[t] > c.hi ? h + 1 : 0; if (h === 3) push(c.unit === "°C" ? "overtemp" : "overload", t); }
      // stuck values
      let thr = p.stuckN, idle = false;
      if (p.adaptive) { let run = 1, maxRun = 1, changed = false; for (let t = 1; t < 60; t++) { if (v[t] !== null && v[t] === v[t - 1]) run++; else { run = 1; if (v[t] !== null) changed = true; } maxRun = Math.max(maxRun, run); } idle = !changed; thr = Math.max(p.stuckN, 3 * maxRun); }
      if (!idle) { let run = 0; for (let t = 0; t < N; t++) { if (v[t] === null || (p.skipIdle && v[t] === 0)) { run = 0; continue; } run = t > 0 && v[t] === v[t - 1] ? run + 1 : 1; if (run === thr) push("stuck", t); } }
      // clock drift
      if (p.driftCheck) { let d = 0; for (let t = 0; t < N; t++) { d = v[t] !== null && Math.abs(skew[t]) > p.driftLimit ? d + 1 : 0; if (d === 3) push("drift", t); } }
    }
    return out.sort((a, b) => unhm(a.time) - unhm(b.time) || a.ch.localeCompare(b.ch));
  }

  // The scorer: match each alert to a planted fault (same channel, same type, inside the fault window).
  function score(alerts) {
    const hit = {}, falses = [], dups = [], invalid = [];
    for (const a of alerts) {
      const t = unhm(a.time);
      if (!CH.some((c) => c.id === a.ch) || !TYPES.includes(a.type) || isNaN(t)) { invalid.push(a); continue; }
      const f = FAULTS.find((f) => f.ch === a.ch && f.type === a.type && t >= f.onset && t <= f.end);
      if (!f) falses.push(a); else if (hit[f.id]) dups.push(a); else hit[f.id] = { t, lat: Math.max(0, t - f.due) };
    }
    const lats = Object.values(hit).map((h) => h.lat);
    return { hit, falses, dups, invalid, caught: lats.length, medLat: lats.length ? median(lats) : null };
  }
  const RELEASES = {
    "Alerting v1 (synthetic)": { stuckN: 90, skipIdle: true, adaptive: false, gapMin: 5, unitCheck: false, driftCheck: false, driftLimit: 120 },
    "Alerting v2 (synthetic)": { stuckN: 10, skipIdle: false, adaptive: false, gapMin: 2, unitCheck: true, driftCheck: true, driftLimit: 120 },
  };
  const falseWhy = (a) => {
    const t = unhm(a.time);
    if (a.ch === "BC-15" && a.type === "stuck") return "Spare circuit, 0.0 A is the real value.";
    if (a.ch === "BC-13" && a.type === "gap") return "Three missing samples, below any sensible gap limit.";
    if (a.ch === "CHW-1" && a.type === "stuck") return "A steady value rounded to 0.1 °C repeats on its own.";
    if (a.ch === "CRAH-3" && t >= 150 && t < 240) return "This is the °F reading treated as °C: the real fault is a unit mix-up.";
    if (a.ch === "PDU-2" && t >= 260 && t < 300) return "This is a watts reading treated as kW: the real fault is a unit mix-up.";
    return "No planted fault on this channel at this time.";
  };

  function chart(chId, alerts, s) {
    const c = CH.find((x) => x.id === chId), F = FEEDS[chId], W = 680, H = 230, L = 44, R = 12, T = 10, B = 26;
    const pool = F.v.slice(0, 60).filter((x) => x !== null).concat(F.truth, [c.hi]);
    let lo = Math.min(...pool), hi = Math.max(...pool); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
    const x = (t) => L + (t / (N - 1)) * (W - L - R), y = (v) => T + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (H - T - B);
    let g = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Readings for ${chId}">`;
    FAULTS.filter((f) => f.ch === chId).forEach((f) => (g += `<rect x="${x(f.onset)}" y="${T}" width="${Math.max(2, x(Math.min(N - 1, f.end)) - x(f.onset))}" height="${H - T - B}" fill="${f.type === "overload" ? "#fdf1d8" : "#fbe7e5"}"/>`));
    for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ecebe5"/><text x="${L - 5}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="#5d6170">${v.toFixed(c.unit === "kW" ? 1 : 1)}</text>`; }
    for (let t = 0; t <= N; t += 60) g += `<text x="${x(Math.min(t, N - 1))}" y="${H - 8}" font-size="10" text-anchor="middle" fill="#5d6170">${hm(t)}</text>`;
    g += `<line x1="${L}" x2="${W - R}" y1="${y(c.hi)}" y2="${y(c.hi)}" stroke="#b3261e" stroke-dasharray="4 3"/>`;
    if (chId !== "BC-15") { let d = ""; F.truth.forEach((v, t) => (d += `${t ? "L" : "M"}${x(t).toFixed(1)},${y(v).toFixed(1)}`)); g += `<path d="${d}" fill="none" stroke="#8b93a7" stroke-width="1" stroke-dasharray="3 3"/>`; }
    let d = "", pen = false; F.v.forEach((v, t) => { if (v === null) { pen = false; return; } d += `${pen ? "L" : "M"}${x(t).toFixed(1)},${y(v).toFixed(1)}`; pen = true; });
    g += `<path d="${d}" fill="none" stroke="#2f5bea" stroke-width="1.6"/>`;
    alerts.filter((a) => a.ch === chId).forEach((a) => { const t = unhm(a.time); if (isNaN(t)) return; const ok = !s.falses.includes(a) && !s.invalid.includes(a); g += `<line x1="${x(t)}" x2="${x(t)}" y1="${T}" y2="${H - B}" stroke="${ok ? "#1f7a4d" : "#b3261e"}" stroke-width="2"/><text x="${x(t) + 3}" y="${T + 11}" font-size="10" fill="${ok ? "#1f7a4d" : "#b3261e"}">${esc(a.type)}</text>`; });
    return g + `</svg><div class="row small" style="gap:14px"><span><span style="display:inline-block;width:12px;height:3px;background:#2f5bea;vertical-align:middle"></span> what the device sent</span><span><span style="display:inline-block;width:12px;height:0;border-top:2px dashed #8b93a7;vertical-align:middle"></span> real value</span><span><span style="display:inline-block;width:12px;height:0;border-top:2px dashed #b3261e;vertical-align:middle"></span> alert limit ${c.hi} ${c.unit}</span><span style="color:#1f7a4d">| alert that matches a fault</span><span style="color:#b3261e">| false alert</span>${chId === "RACK-12" ? `<span>clock offset ${FEEDS[chId].skew[N - 1]} s by ${hm(N - 1)}</span>` : ""}</div>`;
  }

  const OPTS = ["stuckN", "skipIdle", "adaptive", "gapMin", "unitCheck", "driftCheck", "driftLimit"];
  let cur = Object.keys(RELEASES)[0];
  const $ = (id) => document.getElementById("av-" + id);
  function readOpts() { const p = {}; OPTS.forEach((k) => { const el = $(k); p[k] = el.type === "checkbox" ? el.checked : +el.value; }); return p; }
  function writeOpts(p) { OPTS.forEach((k) => { const el = $(k); if (el.type === "checkbox") el.checked = p[k]; else el.value = p[k]; }); }
  function render(alerts) {
    const s = score(alerts);
    $("stats").innerHTML = `<div class="grid3"><div class="card"><div class="label">Planted faults caught</div><div class="stat">${s.caught}/${FAULTS.length}</div><div class="note">Right channel, right alert type, before the fault ends.</div></div>
      <div class="card"><div class="label">False alerts</div><div class="stat" style="color:${s.falses.length ? "var(--bad)" : "var(--good)"}">${s.falses.length}</div><div class="note">${s.dups.length} repeat alert${s.dups.length === 1 ? "" : "s"} for a fault already caught${s.invalid.length ? ` · ${s.invalid.length} unreadable` : ""}.</div></div>
      <div class="card"><div class="label">Median delay to alert</div><div class="stat">${s.medLat === null ? "n/a" : s.medLat + " <small>min</small>"}</div><div class="note">From the moment the fault was detectable.</div></div></div>`;
    $("faults").innerHTML = `<div class="tablewrap"><table><tr><th>Fault</th><th>Channel</th><th>Expected alert</th><th>Window</th><th>This release</th></tr>${FAULTS.map((f) => { const h = s.hit[f.id]; return `<tr><td class="small"><b>${f.id}</b> ${esc(f.what)}</td><td class="mono small">${f.ch}</td><td><span class="pill info">${f.type}</span></td><td class="mono small">${hm(f.onset)} to ${hm(Math.min(N - 1, f.end))}</td><td class="small">${h ? `<span class="pill good">caught ${hm(h.t)}</span> ${h.lat} min` : '<span class="pill bad">missed</span>'}</td></tr>`; }).join("")}</table></div>
      ${s.falses.length ? `<div class="label" style="margin-top:14px">False alerts</div>${s.falses.map((a) => `<div class="case fail small"><b class="mono">${esc(a.time)} ${esc(a.ch)}</b> <span class="pill bad">${esc(a.type)}</span> ${esc(falseWhy(a))}</div>`).join("")}` : ""}`;
    $("chart").innerHTML = chart($("ch").value, alerts, s);
    return s;
  }
  function runRelease() { const p = cur === "Custom" ? readOpts() : RELEASES[cur]; const alerts = detect(FEEDS, p); $("ta").value = JSON.stringify(alerts, null, 1); render(alerts); }
  function tabs() { $("tabs").innerHTML = Object.keys(RELEASES).concat(["Custom"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join(""); $("tabs").querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; if (cur !== "Custom") writeOpts(RELEASES[cur]); tabs(); runRelease(); })); }

  window.addEventListener("DOMContentLoaded", () => {
    $("ch").innerHTML = CH.map((c) => `<option value="${c.id}">${c.id} · ${esc(c.what)} (${c.unit})</option>`).join(""); $("ch").value = "BC-12";
    $("traps").innerHTML = `<ul class="small">${TRAPS.map((t) => `<li><b class="mono">${t.ch}</b> ${esc(t.what)}</li>`).join("")}</ul>`;
    writeOpts(RELEASES[cur]); tabs();
    OPTS.forEach((k) => { const f = () => { cur = "Custom"; tabs(); runRelease(); }; $(k).oninput = f; $(k).onchange = f; });
    $("ch").onchange = () => { try { render(JSON.parse($("ta").value)); } catch (e) { runRelease(); } };
    $("score").onclick = () => { try { const a = JSON.parse($("ta").value); if (!Array.isArray(a)) throw new Error("expected a JSON array of alerts"); $("msg").textContent = ""; render(a); } catch (e) { $("msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    runRelease();
  });
})();
