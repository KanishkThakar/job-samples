/* Fault alert backtest (demo). Six weeks of hourly building system data are replayed in time order; the fault
   detection is fed one hour at a time and never sees later hours. Its alerts are scored against the maintenance log
   and work orders: faults caught, lead time, missed faults and false alerts per system type. The building, assets,
   readings, log and rule sets are all invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  const DAYS = 42, HRS = DAYS * 24, WARM = 15 * 24; // energy baseline needs 14 days of history plus the trailing day
  const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const at = (d, h) => d * 24 + h;
  const fmt = (t) => t == null ? "-" : `Day ${Math.floor(t / 24) + 1} ${WD[Math.floor(t / 24) % 7]} ${String(t % 24).padStart(2, "0")}:00`;
  const weekday = (t) => Math.floor(t / 24) % 7 < 5;
  const hod = (t) => t % 24;

  const SYSTEMS = ["Air handling", "Heating", "Cooling", "Lighting"];
  const ASSETS = [
    { id: "AHU-1", sys: "Air handling" }, { id: "AHU-2", sys: "Air handling" }, { id: "AHU-3", sys: "Air handling" }, { id: "AHU-4", sys: "Air handling" },
    { id: "HC-1", sys: "Heating" }, { id: "HC-2", sys: "Heating" }, { id: "CH-1", sys: "Cooling" },
    { id: "LZ-A", sys: "Lighting" }, { id: "LZ-B", sys: "Lighting" }, { id: "LZ-C", sys: "Lighting" },
  ];
  const SYS = Object.fromEntries(ASSETS.map((a) => [a.id, a.sys]));

  // Maintenance log: faults with the work order that was opened and closed for them. Onsets are hand-labelled.
  const FAULTS = [
    { id: "F1", asset: "LZ-B", what: "Lights on all night and weekend, presence sensor stuck", onset: at(4, 19), wo: at(7, 8), closed: at(8, 11) },
    { id: "F2", asset: "AHU-2", what: "Heating valve stuck, supply air 4 °C below setpoint", onset: at(10, 6), wo: at(14, 10), closed: at(15, 14) },
    { id: "F3", asset: "HC-1", what: "Supply water 8 °C above the heating curve", onset: at(16, 0), wo: at(18, 9), closed: at(21, 12) },
    { id: "F4", asset: "CH-1", what: "Chiller trip, chilled water at 13 °C for four hours", onset: at(22, 13), wo: at(22, 16), closed: at(22, 17) },
    { id: "F5", asset: "AHU-4", what: "Manual override left on, fan running around the clock", onset: at(24, 18), wo: at(28, 9), closed: at(29, 11) },
    { id: "F6", asset: "HC-2", what: "Passing valve, heat use 35% above expected", onset: at(30, 0), wo: at(35, 10), closed: at(36, 15) },
    { id: "F7", asset: "CH-1", what: "Low refrigerant, chilled water creeping up 0.5 °C a day", onset: at(33, 0), wo: at(39, 9), closed: at(40, 16) },
  ];
  // Log entries that are not faults but change what normal looks like.
  const NOTES = [
    { asset: "AHU-3", from: at(20, 0), what: "Schedule change in the BMS: night flush 22:00 to 04:00 every night" },
    { asset: "LZ-C", from: 0, what: "Standing entry: cleaners switch zone C lights on Saturdays 07:00 to 10:00" },
    { asset: "HC-1", from: 0, what: "Commissioning check: meters M-A and M-B are labelled the wrong way round in the meter list" },
  ];
  const inF = (id, t) => FAULTS.find((f) => f.id === id && t >= f.onset && t < f.closed);

  // ---- Synthetic building data, one row per hour ----
  const fixedOn = (t) => weekday(t) && hod(t) >= 6 && hod(t) < 18;                          // standard AHU schedule
  const flush = (t) => t >= at(20, 0) && (hod(t) >= 22 || hod(t) < 4);                     // AHU-3 night flush
  const bmsOn = (id, t) => fixedOn(t) || (id === "AHU-3" && flush(t));
  const lightOn = (t) => weekday(t) && hod(t) >= 7 && hod(t) < 19;
  function makeData(seed) {
    const r = rng(seed); const rows = []; let e = 0;
    for (let t = 0; t < HRS; t++) {
      e = 0.8 * e + gauss(r) * 0.8;
      const tout = 9 - 8 * t / HRS + 3 * Math.cos(2 * Math.PI * (hod(t) - 15) / 24) + e;
      const dd = Math.max(0, 17 - tout);
      const row = { t, tout: +tout.toFixed(2), dd };
      for (const id of ["AHU-1", "AHU-2", "AHU-3", "AHU-4"]) {
        const on = bmsOn(id, t) || (id === "AHU-4" && inF("F5", t));
        row[id + ".fan"] = on ? 1 : 0;
        row[id + ".sat"] = on ? +(19 + gauss(r) * 0.5 - (id === "AHU-2" && inF("F2", t) ? 4 : 0)).toFixed(2) : null;
      }
      const curve = Math.min(60, Math.max(25, 20 + 1.2 * dd));
      row.curve = +curve.toFixed(2);
      row["HC-1.supply"] = +(curve + gauss(r) + (inF("F3", t) ? 8 : 0)).toFixed(2);
      row["HC-2.supply"] = +(curve + gauss(r)).toFixed(2);
      const heat1 = 2.0 * dd * (1 + 0.06 * gauss(r)) * (inF("F3", t) ? 1.3 : 1);
      const heat2 = 1.4 * dd * (1 + 0.06 * gauss(r)) * (inF("F6", t) ? 1.35 : 1);
      row["M-A"] = +Math.max(0, heat1).toFixed(3); row["M-B"] = +Math.max(0, heat2).toFixed(3);     // M-A truly measures HC-1
      const drift = inF("F7", t) ? 0.5 * (t - FAULTS[6].onset) / 24 : 0;
      row["CH-1.chw"] = +(7 + gauss(r) * 0.4 + (inF("F4", t) ? 6 : 0) + drift).toFixed(2);
      for (const id of ["LZ-A", "LZ-B", "LZ-C"]) {
        const on = lightOn(t) || (id === "LZ-B" && inF("F1", t)) || (id === "LZ-C" && Math.floor(t / 24) % 7 === 5 && hod(t) >= 7 && hod(t) < 10);
        row[id + ".kw"] = +((on ? 4 : 0.3) + gauss(r) * 0.15).toFixed(2);
      }
      rows.push(row);
    }
    return rows;
  }
  const DATA = makeData(20261204);

  // ---- Fault detection, fed one hour at a time ----
  // cfg: persist (hours a deviation must last), scale (multiplies every threshold), sched ("fixed" | "bms"), meters ("delivered" | "verified")
  function makeDetector(cfg) {
    const meterOf = cfg.meters === "verified" ? { "HC-1": "M-A", "HC-2": "M-B" } : { "HC-1": "M-B", "HC-2": "M-A" };
    const seen = [];                                   // the only history the detector has: rows it was already given
    const state = Object.fromEntries(ASSETS.map((a) => [a.id, { run: 0, calm: 0, open: null, rule: "" }]));
    const episodes = [];
    function energyDev(id) {
      const n = seen.length; if (n < WARM) return null;
      let a = 0, b = 0; for (let i = n - WARM; i < n - 24; i++) { a += seen[i][meterOf[id]]; b += seen[i].dd; }
      const k = a / Math.max(b, 1e-9); let act = 0, exp = 0;
      for (let i = n - 24; i < n; i++) { act += seen[i][meterOf[id]]; exp += k * seen[i].dd; }
      return exp > 1 ? act / exp - 1 : null;
    }
    function check(id, row) {
      const s = cfg.scale, t = row.t;
      if (id.startsWith("AHU")) {
        const on = row[id + ".fan"] === 1, planned = cfg.sched === "bms" ? bmsOn(id, t) : fixedOn(t);
        if (on && !planned) return "fan running outside schedule";
        if (on && Math.abs(row[id + ".sat"] - 19) > 2.5 * s) return "supply air off setpoint";
        return "";
      }
      if (id.startsWith("HC")) {
        if (Math.abs(row[id + ".supply"] - row.curve) > 5 * s) return "supply water off heating curve";
        const d = energyDev(id); if (d != null && d > 0.2 * s) return `heat use ${Math.round(d * 100)}% over baseline (meter ${meterOf[id]})`;
        return "";
      }
      if (id === "CH-1") return Math.abs(row["CH-1.chw"] - 7) > 3 * s ? "chilled water off setpoint" : "";
      return row[id + ".kw"] > 2 && !lightOn(t) ? "lights on outside schedule" : "";
    }
    return {
      step(row) {
        seen.push(row);
        for (const a of ASSETS) {
          const st = state[a.id], why = check(a.id, row);
          if (why) { st.run++; st.calm = 0; if (!st.rule) st.rule = why; } else { st.run = 0; st.calm++; if (!st.open) st.rule = ""; }
          if (!st.open && st.run >= cfg.persist) { st.open = { asset: a.id, sys: a.sys, start: row.t, end: null, rule: st.rule }; episodes.push(st.open); }
          if (st.open && st.calm >= 3) { st.open.end = row.t - 3; st.open = null; st.rule = ""; }
        }
      },
      finish() { for (const a of ASSETS) if (state[a.id].open) state[a.id].open.end = HRS; return episodes; },
    };
  }
  function replay(cfg) {
    const det = makeDetector(cfg);
    for (const row of DATA) det.step(row);            // strictly in time order; no row is visible before its hour
    return det.finish();
  }

  // ---- Scoring against the maintenance log ----
  const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  function score(eps) {
    const faults = FAULTS.map((f) => {
      const hit = eps.filter((e) => e.asset === f.asset && e.start < f.closed && e.end >= f.onset).sort((a, b) => a.start - b.start);
      const first = hit.length ? Math.max(hit[0].start, f.onset) : null;
      return { ...f, sys: SYS[f.asset], caught: !!hit.length, first, lead: hit.length ? f.wo - first : null, rule: hit.length ? hit[0].rule : "" };
    });
    const falses = eps.filter((e) => !FAULTS.some((f) => f.asset === e.asset && e.start < f.closed && e.end >= f.onset));
    const bySys = SYSTEMS.map((sys) => {
      const fs = faults.filter((f) => f.sys === sys), fa = falses.filter((e) => e.sys === sys);
      return { sys, faults: fs.length, caught: fs.filter((f) => f.caught).length, missed: fs.filter((f) => !f.caught).length, lead: median(fs.filter((f) => f.caught).map((f) => f.lead)), falses: fa.length, perWeek: fa.length / (DAYS / 7) };
    });
    return { faults, falses, bySys, caught: faults.filter((f) => f.caught).length, lead: median(faults.filter((f) => f.caught).map((f) => f.lead)), episodes: eps.length };
  }

  const PRESETS = {
    "Rules v1": { persist: 2, scale: 1, sched: "fixed", meters: "delivered", note: "Fixed office schedule, 2-hour persistence, meter list as delivered." },
    "Rules v2": { persist: 6, scale: 1, sched: "bms", meters: "verified", note: "Reads schedules from the BMS, 6-hour persistence, meter list corrected after the commissioning check." },
  };
  const BASE = score(replay(PRESETS["Rules v1"]));

  // ---- Rendering ----
  const COL = { good: "#1f7a4d", bad: "#b3261e", fault: "#e9e4d6", wo: "#2f5bea" };
  function timeline(res) {
    const W = 760, L = 58, R = 8, T = 16, rowH = 20, Ht = T + ASSETS.length * rowH + 24;
    const x = (t) => L + (t / HRS) * (W - L - R);
    let s = `<svg viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="Alert timeline per asset">`;
    for (let d = 0; d <= DAYS; d += 7) s += `<line x1="${x(d * 24)}" x2="${x(d * 24)}" y1="${T - 4}" y2="${Ht - 20}" stroke="#ecebe5"/><text x="${x(d * 24)}" y="${Ht - 6}" font-size="10.5" text-anchor="middle" fill="#5d6170">${d < DAYS ? "Day " + (d + 1) : ""}</text>`;
    ASSETS.forEach((a, i) => {
      const y = T + i * rowH;
      s += `<text x="${L - 6}" y="${y + 13}" font-size="11" text-anchor="end" fill="#17181c">${a.id}</text><line x1="${L}" x2="${W - R}" y1="${y + rowH / 2}" y2="${y + rowH / 2}" stroke="#f1efe9"/>`;
      for (const f of FAULTS.filter((f) => f.asset === a.id)) s += `<rect x="${x(f.onset)}" y="${y + 2}" width="${Math.max(2, x(f.closed) - x(f.onset))}" height="${rowH - 4}" fill="${COL.fault}"><title>${f.id}: ${esc(f.what)}</title></rect><line x1="${x(f.wo)}" x2="${x(f.wo)}" y1="${y + 1}" y2="${y + rowH - 1}" stroke="${COL.wo}" stroke-width="2"><title>${f.id} work order opened ${fmt(f.wo)}</title></line>`;
      for (const e of res.eps.filter((e) => e.asset === a.id)) {
        const bad = res.s.falses.includes(e);
        s += `<rect x="${x(e.start)}" y="${y + 6}" width="${Math.max(2.5, x(e.end + 1) - x(e.start))}" height="${rowH - 12}" fill="${bad ? COL.bad : COL.good}" opacity=".85"><title>${bad ? "False alert" : "Alert"} ${fmt(e.start)}: ${esc(e.rule)}</title></rect>`;
      }
    });
    return s + "</svg>";
  }
  const leadTxt = (h) => h == null ? "-" : `${h >= 0 ? "" : "-"}${Math.abs(h) >= 24 ? (Math.abs(h) / 24).toFixed(1) + " d" : Math.abs(h) + " h"}`;
  function render(root, name, cfg) {
    const eps = replay(cfg), s = score(eps), isBase = name === "Rules v1";
    const statBox = (v, l) => `<div class="card"><div class="stat">${v}</div><div class="small note">${l}</div></div>`;
    const sysRows = s.bySys.map((b) => `<tr><td>${b.sys}</td><td>${b.faults}</td><td>${b.caught}</td><td>${b.missed ? `<span class="pill bad">${b.missed}</span>` : 0}</td><td>${leadTxt(b.lead)}</td><td>${b.falses ? `<span class="pill warn">${b.falses}</span>` : 0}</td><td>${b.perWeek.toFixed(1)}</td></tr>`).join("");
    const fRows = s.faults.map((f, i) => {
      const was = BASE.faults[i]; let diff = "";
      if (!isBase && was.caught && !f.caught) diff = '<span class="pill bad">regression: v1 caught it</span>';
      else if (!isBase && !was.caught && f.caught) diff = '<span class="pill good">newly caught</span>';
      else if (!isBase && f.caught && was.caught && f.lead !== was.lead) diff = `<span class="small note">lead ${f.lead > was.lead ? "+" : ""}${leadTxt(f.lead - was.lead)} vs v1</span>`;
      return `<tr><td class="mono">${f.id}</td><td>${f.asset}<div class="small note">${f.sys}</div></td><td>${esc(f.what)}</td><td class="small">${fmt(f.onset)}</td><td class="small">${fmt(f.wo)}</td><td class="small">${f.caught ? fmt(f.first) + `<div class="note">${esc(f.rule)}</div>` : '<span class="pill bad">missed</span>'}</td><td>${f.caught ? `<span class="pill ${f.lead > 0 ? "good" : "warn"}">${leadTxt(f.lead)}</span>` : "-"}</td><td>${diff}</td></tr>`;
    }).join("");
    const groups = {}; for (const e of s.falses) (groups[e.asset + "|" + e.rule.replace(/\d+%/, "N%")] = groups[e.asset + "|" + e.rule.replace(/\d+%/, "N%")] || []).push(e);
    const faRows = Object.values(groups).map((g) => { const n = NOTES.find((x) => x.asset === g[0].asset || (g[0].rule.includes("meter") && x.what.includes("meter"))); return `<tr><td>${g[0].asset}</td><td>${g.length}</td><td class="small">${fmt(g[0].start)}</td><td class="small">${esc(g[0].rule.replace(/heat use \d+%/, "heat use above"))}</td><td class="small note">${n ? esc(n.what) : "no log entry; noise"}</td></tr>`; }).join("");
    document.getElementById("cl-out").innerHTML = `
      <div class="note" style="margin-bottom:10px">${esc(cfg.note || "Your settings.")} The detector is given one hourly row at a time and keeps only rows it has already seen.</div>
      <div class="grid3" style="grid-template-columns:repeat(4,1fr)">${statBox(`${s.caught}<small>/${FAULTS.length}</small>`, "logged faults caught")}${statBox(leadTxt(s.lead), "median lead time before the work order")}${statBox(FAULTS.length - s.caught, "missed faults")}${statBox(`${s.falses.length}<small> · ${(s.falses.length / (DAYS / 7)).toFixed(1)}/wk</small>`, "false alerts (alert episodes with no logged fault)")}</div>
      <h3 style="margin:18px 0 6px">By system type</h3>
      <div class="tablewrap"><table><thead><tr><th>System</th><th>Logged faults</th><th>Caught</th><th>Missed</th><th>Median lead</th><th>False alerts</th><th>False / week</th></tr></thead><tbody>${sysRows}</tbody></table></div>
      <h3 style="margin:18px 0 6px">Replay timeline, ${DAYS} days</h3>
      <div class="small note">Beige band: fault window from the log. Blue line: work order opened. Green: alert that overlaps a logged fault. Red: false alert. Hover for details.</div>
      <div class="card" style="padding:8px">${timeline({ eps, s })}</div>
      <h3 style="margin:18px 0 6px">Fault by fault${isBase ? "" : " (compared with Rules v1)"}</h3>
      <div class="tablewrap"><table><thead><tr><th>Log</th><th>Asset</th><th>Fault</th><th>Onset</th><th>Work order</th><th>First alert</th><th>Lead</th><th></th></tr></thead><tbody>${fRows}</tbody></table></div>
      <h3 style="margin:18px 0 6px">False alerts, grouped</h3>
      ${faRows ? `<div class="tablewrap"><table><thead><tr><th>Asset</th><th>Episodes</th><th>First</th><th>Rule that fired</th><th>Matching log entry</th></tr></thead><tbody>${faRows}</tbody></table></div>` : '<div class="small"><span class="pill good">none</span></div>'}`;
  }
  function mount() {
    const root = document.getElementById("cl-root"); if (!root) return;
    let cur = "Rules v1"; const custom = { persist: 3, scale: 1, sched: "bms", meters: "verified" };
    root.innerHTML = `<div class="tabs" id="cl-tabs">${["Rules v1", "Rules v2", "Your settings"].map((n) => `<button data-r="${n}">${n}</button>`).join("")}</div>
      <div class="card row" id="cl-knobs" style="gap:16px;flex-wrap:wrap;margin-bottom:12px">
        <label class="small">Persistence <b id="cl-pv"></b> h<br><input id="cl-p" type="range" min="1" max="12" step="1"></label>
        <label class="small">Threshold scale <b id="cl-sv"></b>×<br><input id="cl-s" type="range" min="0.6" max="1.6" step="0.1"></label>
        <label class="small">Schedules<br><select id="cl-sc"><option value="fixed">fixed office hours</option><option value="bms">read from the BMS</option></select></label>
        <label class="small">Meter list<br><select id="cl-m"><option value="delivered">as delivered</option><option value="verified">verified at commissioning</option></select></label>
      </div><div id="cl-out"></div>
      <details style="margin-top:14px"><summary class="small">Maintenance log used as ground truth</summary><div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>Entry</th><th>Asset</th><th>What</th><th>From</th><th>Work order</th><th>Closed</th></tr></thead><tbody>${FAULTS.map((f) => `<tr><td class="mono">${f.id}</td><td>${f.asset}</td><td>${esc(f.what)}</td><td class="small">${fmt(f.onset)}</td><td class="small">${fmt(f.wo)}</td><td class="small">${fmt(f.closed)}</td></tr>`).join("")}${NOTES.map((n) => `<tr><td class="mono">note</td><td>${n.asset}</td><td>${esc(n.what)}</td><td class="small">${fmt(n.from)}</td><td>-</td><td>-</td></tr>`).join("")}</tbody></table></div></details>`;
    const $ = (id) => document.getElementById(id);
    function go() {
      const cfg = cur === "Your settings" ? { ...custom, note: "" } : PRESETS[cur];
      $("cl-p").value = cfg.persist; $("cl-s").value = cfg.scale; $("cl-sc").value = cfg.sched; $("cl-m").value = cfg.meters;
      $("cl-pv").textContent = cfg.persist; $("cl-sv").textContent = (+cfg.scale).toFixed(1);
      ["cl-p", "cl-s", "cl-sc", "cl-m"].forEach((id) => ($(id).disabled = cur !== "Your settings"));
      for (const b of root.querySelectorAll("#cl-tabs button")) b.className = b.getAttribute("data-r") === cur ? "on" : "";
      render(root, cur, cfg);
    }
    for (const b of root.querySelectorAll("#cl-tabs button")) b.onclick = () => { cur = b.getAttribute("data-r"); go(); };
    const upd = () => { custom.persist = +$("cl-p").value; custom.scale = +$("cl-s").value; custom.sched = $("cl-sc").value; custom.meters = $("cl-m").value; go(); };
    ["cl-p", "cl-s", "cl-sc", "cl-m"].forEach((id) => ($(id).oninput = upd));
    go();
  }
  window.addEventListener("DOMContentLoaded", mount);
})();
