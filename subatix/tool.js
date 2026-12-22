/* Plant loss reconciliation test set (demo). Eight invented days at an invented copper concentrator, with four data
   sources: historian tags sampled every 10 minutes, a maintenance log, lab assays and shift notes. Hard cases are
   planted on purpose: a mill trip logged in two systems with clock drift, a feed tag that froze and kept its last
   value, a planned liner change, a lab export that switched tails assays to ppm, a shift note that names the wrong
   pump, and clean days that should be easy. Every day is marked with its true losses and causes, computed from the
   same data with the correct rules. Each reconciler release is a set of rules; the tool runs it, builds a loss Pareto
   in tonnes of copper, and scores double counts, missed losses, false losses and ranking errors.
   Plant, tags, assays and price are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const $ = (id) => document.getElementById(id);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const f2 = (n) => n.toFixed(2), f3 = (n) => n.toFixed(3);
  const usd = (n) => "US$ " + Math.round(n).toLocaleString("en-US");

  // Invented plant constants.
  const RATE = 500;        // nameplate dry ore feed, t/h
  const RT = 0.88;         // target copper recovery (fraction)
  const PRICE = 9000;      // invented placeholder value, US$ per t of copper in concentrate
  const EQUIP = { "ML-01": "SAG mill ML-01", "CV-03": "Mill feed conveyor CV-03", "CP-1": "Cyclone feed pump CP-1", "CP-2": "Cyclone feed pump CP-2", "FL-B": "Flotation bank B" };
  const DRIVES = ["CV-03", "CP-1", "CP-2", "ML-01"];
  const NORMAL_KW = { "ML-01": 5800, "CV-03": 210, "CP-1": 410, "CP-2": 405 };
  const hm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  const t2m = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };

  // Day definitions. stops: [equipment, start, end] seen in the historian; frozen: feed tag holds its last value.
  const DAYS = [
    { d: 1, label: "clean", stops: [["ML-01", "09:00", "10:00"]], assay: [0.62, 26.0, "0.075 %"] },
    { d: 2, label: "same trip, two clocks", stops: [["ML-01", "06:10", "08:40"]], assay: [0.58, 25.5, "0.068 %"] },
    { d: 3, label: "frozen feed tag", stops: [["CV-03", "14:00", "18:00"]], frozen: true, assay: [0.61, 26.2, "0.070 %"] },
    { d: 4, label: "planned liner change", stops: [["ML-01", "00:00", "12:00"]], assay: [0.63, 26.0, "0.074 %"] },
    { d: 5, label: "lab units changed", stops: [], assay: [0.60, 25.0, "1450 ppm"] },
    { d: 6, label: "note names wrong pump", stops: [["CP-2", "13:00", "16:00"]], assay: [0.59, 25.8, "0.066 %"] },
    { d: 7, label: "clean", stops: [["CP-1", "20:00", "21:30"]], assay: [0.62, 26.1, "0.072 %"] },
    { d: 8, label: "clean", stops: [], assay: [0.64, 26.0, "0.110 %"] },
  ];
  const CMMS = [
    { d: 1, eq: "ML-01", s: "09:00", e: "10:00", wo: "WO-90411", planned: false, text: "Mill trip, low lube pressure" },
    { d: 2, eq: "ML-01", s: "06:25", e: "08:55", wo: "WO-90427", planned: false, text: "Mill trip on high bearing temperature" },
    { d: 4, eq: "ML-01", s: "00:00", e: "12:00", wo: "WO-90433", planned: true, text: "Planned shell liner change" },
    { d: 7, eq: "CP-1", s: "20:00", e: "21:30", wo: "WO-90452", planned: false, text: "CP-1 gland seal leak" },
  ];
  const NOTES = [
    { d: 2, at: "09:05", eq: "ML-01", text: "Night shift: SAG tripped on bearing temp, back on around 08:40." },
    { d: 3, at: "18:20", eq: null, text: "Day shift: quiet, feed steady all afternoon per screen." },
    { d: 6, at: "16:30", eq: "CP-1", text: "Day shift: CP-1 tripped on high amps, about 3 h, swapped and restarted." },
    { d: 7, at: "22:00", eq: "CP-1", text: "Night shift: CP-1 seal leak, 90 min stop." },
  ];

  // Historian: 144 samples of 10 minutes per day for the feed tag and each drive's power.
  const HIST = DAYS.map((D) => {
    const r = rng(9100 + D.d), feed = [], kw = {}; DRIVES.forEach((k) => (kw[k] = []));
    const down = (m) => D.stops.some(([, s, e]) => m >= t2m(s) && m < t2m(e));
    const who = (m) => (D.stops.find(([, s, e]) => m >= t2m(s) && m < t2m(e)) || [])[0];
    let last = 0;
    for (let i = 0; i < 144; i++) {
      const m = i * 10, isDown = down(m), eq = who(m);
      let v = isDown ? 0 : Math.round((RATE + (r() - 0.5) * 36) * 10) / 10;
      if (D.frozen && isDown) v = last; else last = v;
      feed.push(v);
      DRIVES.forEach((k) => kw[k].push(isDown && k === eq ? 0 : isDown && k === "ML-01" ? 320 : Math.round(NORMAL_KW[k] * (0.95 + r() * 0.1))));
    }
    return { feed, kw };
  });

  const OPTIONS = {
    dedupe: [["exact", "Merge only identical start and end times"], ["window", "Merge same equipment within 30 min"]],
    frozen: [["trust", "Trust the feed tag"], ["check", "Flag a flat feed tag (60 min or more) when a drive is stopped"]],
    planned: [["count", "Count planned work as loss"], ["exclude", "Exclude work orders marked planned"]],
    units: [["frac", "ppm ÷ 1,000,000, used as %"], ["pct", "ppm ÷ 10,000 to %"]],
    notes: [["trust", "Take equipment from the shift note"], ["hist", "Take equipment from the drive power tags"]],
  };
  const LABEL = { dedupe: "Same event in two systems", frozen: "Frozen sensor", planned: "Planned shutdowns", units: "Lab tails in ppm", notes: "Note and tags disagree on equipment" };
  const RELEASES = {
    "Release 1": { dedupe: "exact", frozen: "trust", planned: "exclude", units: "frac", notes: "trust" },
    "Release 2": { dedupe: "window", frozen: "check", planned: "count", units: "pct", notes: "hist" },
  };
  const CORRECT = { dedupe: "window", frozen: "check", planned: "exclude", units: "pct", notes: "hist" };
  const custom = Object.assign({}, CORRECT);

  // Tails assay to % Cu under a unit rule.
  function tailsPct(str, p) { const [v, u] = str.split(" "); const n = Number(v); return u === "%" ? n : p.units === "pct" ? n / 10000 : n / 1000000; }

  // Downtime events from the historian under a release's rules.
  function histEvents(i, p) {
    const H = HIST[i], ev = []; let cur = null;
    for (let k = 0; k <= 144; k++) {
      let down = false;
      if (k < 144) {
        down = H.feed[k] < 50;
        if (!down && p.frozen === "check") {
          let a = k, b = k; while (a > 0 && H.feed[a - 1] === H.feed[k]) a--; while (b < 143 && H.feed[b + 1] === H.feed[k]) b++;
          down = b - a + 1 >= 6 && DRIVES.some((dr) => H.kw[dr][k] < 0.1 * NORMAL_KW[dr]);
        }
      }
      if (down && !cur) cur = { s: k * 10 };
      if (!down && cur) { cur.e = k * 10; const eq = DRIVES.find((dr) => H.kw[dr][cur.s / 10] === 0); ev.push({ eq, s: cur.s, e: cur.e, src: "historian" }); cur = null; }
    }
    return ev;
  }
  function runDay(i, p) {
    const D = DAYS[i], log = [];
    let ev = histEvents(i, p);
    CMMS.filter((c) => c.d === D.d).forEach((c) => {
      const s = t2m(c.s), e = t2m(c.e);
      const m = ev.find((x) => x.eq === c.eq && (p.dedupe === "exact" ? x.s === s && x.e === e : Math.abs(x.s - s) <= 30 && Math.abs(x.e - e) <= 30));
      if (m) { m.wo = c.wo; m.planned = c.planned; log.push(`${c.wo} merged with historian stop ${hm(m.s)} to ${hm(m.e)}`); }
      else { ev.push({ eq: c.eq, s, e, src: "maintenance log", wo: c.wo, planned: c.planned }); log.push(`${c.wo} (${c.s} to ${c.e}) kept as a separate stop`); }
    });
    if (p.planned === "exclude") ev = ev.filter((x) => { if (x.planned) log.push(`${x.wo} is planned work, not counted`); return !x.planned; });
    if (p.notes === "trust") NOTES.filter((n) => n.d === D.d && n.eq).forEach((n) => ev.forEach((x) => { const at = t2m(n.at); if (at >= x.s && at - x.e <= 60 && x.eq !== n.eq) { log.push(`note at ${n.at} renames ${x.eq} to ${n.eq}`); x.eq = n.eq; } }));
    const [f, c] = D.assay, t = tailsPct(D.assay[2], p);
    const downH = ev.reduce((a, x) => a + (x.e - x.s) / 60, 0);
    const ore = RATE * Math.max(0, 24 - Math.min(24, downH));
    const R = (c * (f - t)) / (f * (c - t));
    const losses = ev.map((x) => ({ eq: x.eq, cause: "downtime " + hm(x.s) + " to " + hm(x.e) + " (" + x.src + ")", h: (x.e - x.s) / 60, cu: ((x.e - x.s) / 60) * RATE * (f / 100) * RT }));
    if (R < RT) losses.push({ eq: "FL-B", cause: `recovery ${f2(R * 100)} % against ${f2(RT * 100)} % target`, h: 0, cu: ore * (f / 100) * (RT - R) });
    const conc = (ore * (f - t)) / (c - t);
    const bal = { ore, f, c, t, R, conc, cuFeed: (ore * f) / 100, cuConc: (conc * c) / 100, cuTails: ((ore - conc) * t) / 100 };
    return { losses, bal, log };
  }
  function byEq(losses) { const m = {}; losses.forEach((l) => (m[l.eq] = (m[l.eq] || 0) + l.cu)); return m; }
  function pareto(runs) { const m = {}; runs.forEach((r) => Object.entries(byEq(r.losses)).forEach(([k, v]) => (m[k] = (m[k] || 0) + v))); return Object.entries(m).sort((a, b) => b[1] - a[1]); }

  function evaluate(p) {
    const truth = DAYS.map((_, i) => runDay(i, CORRECT)), got = DAYS.map((_, i) => runDay(i, p));
    const EPS = 0.0005; let dbl = 0, missed = 0, falseL = 0, wrongEq = 0;
    const days = DAYS.map((D, i) => {
      const T = byEq(truth[i].losses), G = byEq(got[i].losses), issues = [];
      const keys = [...new Set([...Object.keys(T), ...Object.keys(G)])];
      const miss = keys.filter((k) => (T[k] || 0) > EPS && !(G[k] > EPS)), fals = keys.filter((k) => !((T[k] || 0) > EPS) && G[k] > EPS);
      const swapped = miss.length === 1 && fals.length === 1 && Math.abs(T[miss[0]] - G[fals[0]]) < EPS;
      keys.forEach((k) => {
        const tv = T[k] || 0, gv = G[k] || 0;
        if (swapped && (k === miss[0] || k === fals[0])) return;
        if (tv > EPS && gv <= EPS) { missed += tv; issues.push(["bad", `missed loss on ${k}: ${f3(tv)} t Cu`]); }
        else if (tv <= EPS && gv > EPS) { falseL += gv; issues.push(["bad", `false loss on ${k}: ${f3(gv)} t Cu`]); }
        else if (gv > tv + EPS) { dbl += gv - tv; issues.push(["bad", `double count on ${k}: ${f3(gv)} t Cu, true ${f3(tv)}`]); }
        else if (gv < tv - EPS) { missed += tv - gv; issues.push(["bad", `under count on ${k}: ${f3(gv)} t Cu, true ${f3(tv)}`]); }
      });
      if (swapped) { wrongEq++; issues.push(["bad", `wrong equipment: ${f3(G[fals[0]])} t Cu put on ${fals[0]}, true ${miss[0]}`]); }
      return { D, T: truth[i], G: got[i], issues };
    });
    const PT = pareto(truth), PG = pareto(got);
    let rankErr = 0; for (let k = 0; k < Math.max(PT.length, PG.length); k++) if (!PT[k] || !PG[k] || PT[k][0] !== PG[k][0]) rankErr++;
    return { days, PT, PG, dbl, missed, falseL, wrongEq, rankErr, pass: days.filter((x) => !x.issues.length).length, topOk: PG.length > 0 && PG[0][0] === PT[0][0] };
  }

  let ver = "Release 1", dayIx = 0;
  const policy = () => (ver === "Custom" ? custom : RELEASES[ver]);
  function bars(P, max, title) {
    return `<div class="label">${title}</div>` + (P.length ? P.map(([k, v]) => `<div class="zlb-bar"><span class="small mono">${k}</span><span class="zlb-track"><span style="width:${((v / max) * 100).toFixed(1)}%"></span></span><span class="small">${f2(v)} t · ${usd(v * PRICE)}</span></div>`).join("") : '<p class="small">none</p>');
  }
  function render() {
    $("zlb-tabs").innerHTML = [...Object.keys(RELEASES), "Custom"].map((v) => `<button data-v="${v}" class="${v === ver ? "on" : ""}">${v}</button>`).join("");
    $("zlb-custom").style.display = ver === "Custom" ? "" : "none";
    const E = evaluate(policy());
    $("zlb-rules").innerHTML = `<div class="label">Rules in ${esc(ver)}</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${Object.keys(OPTIONS).map((k) => `<li>${LABEL[k]}: ${esc(OPTIONS[k].find((o) => o[0] === policy()[k])[1])}</li>`).join("")}</ul>`;
    const stat = (n, l, cls) => `<div class="card"><div class="stat">${n}</div><div class="small"><span class="pill ${cls}">${l}</span></div></div>`;
    $("zlb-stats").innerHTML = stat(`${E.pass}<small> / ${DAYS.length}</small>`, "days reconciled", E.pass === DAYS.length ? "good" : "warn") +
      stat(`${f2(E.dbl)}<small> t Cu</small>`, "double counted", E.dbl > 0.0005 ? "bad" : "good") + stat(`${f2(E.missed)}<small> t Cu</small>`, "missed", E.missed > 0.0005 ? "bad" : "good") +
      stat(`${f2(E.falseL)}<small> t Cu</small>`, "false loss", E.falseL > 0.0005 ? "bad" : "good") + stat(E.wrongEq, "wrong equipment", E.wrongEq ? "bad" : "good") +
      stat(`${E.rankErr}<small> / ${E.PT.length}</small>`, E.topOk ? "Pareto positions wrong" : "Pareto positions wrong, top item wrong", E.rankErr ? "bad" : "good");
    const max = Math.max(...E.PT.map((x) => x[1]), ...E.PG.map((x) => x[1]), 1e-9);
    $("zlb-pareto").innerHTML = `<div class="card">${bars(E.PT, max, "True loss Pareto, t Cu over 8 days")}</div><div class="card">${bars(E.PG, max, esc(ver) + " Pareto, t Cu over 8 days")}</div>`;
    $("zlb-days").innerHTML = DAYS.map((D, i) => { const x = E.days[i]; return `<button data-d="${i}" class="${i === dayIx ? "on" : ""}">Day ${D.d} ${x.issues.length ? "✗" : "✓"}</button>`; }).join("");
    const x = E.days[dayIx], D = x.D;
    const issues = x.issues.length ? x.issues.map(([c, t]) => `<span class="pill ${c}">${esc(t)}</span>`).join(" ") : '<span class="pill good">matches the hand-marked losses</span>';
    const lossTable = (L) => L.length ? `<div class="tablewrap zlb-tw"><table><thead><tr><th>Equipment</th><th>Cause</th><th>Hours</th><th>t Cu</th></tr></thead><tbody>${L.map((l) => `<tr><td class="mono">${l.eq}</td><td>${esc(l.cause)}</td><td>${l.h ? f2(l.h) : "none"}</td><td>${f3(l.cu)}</td></tr>`).join("")}</tbody></table></div>` : '<p class="small">No loss.</p>';
    const b = x.G.bal, bt = x.T.bal;
    const balRow = (n, B) => `<tr><td>${n}</td><td>${Math.round(B.ore).toLocaleString("en-US")}</td><td>${f3(B.f)}</td><td>${f2(B.c)}</td><td>${B.t < 0.001 ? B.t.toExponential(2) : f3(B.t)}</td><td>${f2(B.R * 100)}</td><td>${f2(B.conc)}</td><td>${f3(B.cuFeed)}</td><td>${f3(B.cuConc)}</td><td>${f3(B.cuTails)}</td><td>${f3(B.cuFeed - B.cuConc - B.cuTails)}</td></tr>`;
    const H = HIST[dayIx], spark = (arr, top) => `<svg viewBox="0 0 288 40" class="zlb-spark" preserveAspectRatio="none"><polyline fill="none" stroke="currentColor" stroke-width="1.5" points="${arr.map((v, k) => `${k * 2},${(38 - (v / top) * 34).toFixed(1)}`).join(" ")}"/></svg>`;
    $("zlb-day").innerHTML = `<p style="margin:0 0 8px"><b>Day ${D.d}: ${esc(D.label)}</b> ${issues}</p>
      <div class="zlb-two"><div class="card"><div class="label">True losses (hand-marked)</div>${lossTable(x.T.losses)}</div><div class="card"><div class="label">${esc(ver)} found</div>${lossTable(x.G.losses)}${x.G.log.length ? `<ul class="small" style="margin:6px 0 0;padding-left:18px">${x.G.log.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}</div></div>
      <div class="label" style="margin-top:12px">Copper balance, two-product formula (ore in dry t, grades in % Cu, copper in t)</div>
      <div class="tablewrap zlb-tw"><table><thead><tr><th>Read by</th><th>Ore t</th><th>Feed %</th><th>Conc %</th><th>Tails %</th><th>Recovery %</th><th>Conc t</th><th>Cu in feed t</th><th>Cu in conc t</th><th>Cu in tails t</th><th>Closure t</th></tr></thead><tbody>${balRow("True", bt)}${balRow(esc(ver), b)}</tbody></table></div>
      <p class="note">Recovery = c(f − t) / (f(c − t)); concentrate t = ore × (f − t) / (c − t). Lab tails as exported: ${esc(D.assay[2])}.</p>
      <div class="zlb-two"><div class="card"><div class="label">Historian: feed tag, t/h (10 min samples)</div>${spark(H.feed, 560)}</div><div class="card"><div class="label">Sources for this day</div><ul class="small" style="margin:4px 0 0;padding-left:18px">${CMMS.filter((c) => c.d === D.d).map((c) => `<li>Maintenance log ${c.wo}: ${c.eq} ${c.s} to ${c.e}, ${c.planned ? "planned" : "unplanned"}, ${esc(c.text)}</li>`).join("") || "<li>Maintenance log: none</li>"}${NOTES.filter((n) => n.d === D.d).map((n) => `<li>Shift note ${n.at}: ‘${esc(n.text)}’</li>`).join("") || "<li>Shift notes: none</li>"}</ul></div></div>`;
  }
  function renderCustom() {
    $("zlb-custom").innerHTML = `<div class="label">Build your own reconciler release</div><div class="grid3">${Object.keys(OPTIONS).map((k) => `<label class="small">${LABEL[k]}<select id="zlb-c-${k}" style="width:100%">${OPTIONS[k].map(([v, l]) => `<option value="${v}"${custom[k] === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`).join("")}</div>`;
  }
  if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("DOMContentLoaded", () => {
    if (!$("zlb-tabs")) return;
    renderCustom();
    $("zlb-tabs").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-v"); if (v) { ver = v; render(); } };
    $("zlb-days").onclick = (e) => { const v = e.target.getAttribute && e.target.getAttribute("data-d"); if (v !== null && v !== undefined) { dayIx = Number(v); render(); } };
    Object.keys(OPTIONS).forEach((k) => ($("zlb-c-" + k).onchange = () => { custom[k] = $("zlb-c-" + k).value; render(); }));
    render();
  });
  if (typeof module !== "undefined") module.exports = { DAYS, HIST, OPTIONS, RELEASES, CORRECT, evaluate, runDay, histEvents };
})();
