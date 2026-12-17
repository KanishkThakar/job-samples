/* Misparking detection test set (demo). A synthetic week of hand-checked parking events in three invented cities, each
   with the vehicle's true position, its reported GPS position and its true status (parked correctly, misparked, no-go
   zone, festival zone, pile-up), plus whether GPS error changes the status. Detection rule versions run on the reported
   positions and are scored on missed and false misparks per operator, zone type and urban density. Everything is
   generated in the browser. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const DAYN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const CITIES = [
    { id: "A", name: "City A", density: "dense centre", sd: 3.5, outl: 0.10 },
    { id: "B", name: "City B", density: "mixed", sd: 2.2, outl: 0.03 },
    { id: "C", name: "City C", density: "suburban", sd: 1.4, outl: 0 },
  ];
  const OPS = [{ id: "Alfa", f: 1 }, { id: "Bravo", f: 1 }, { id: "Cirro", f: 1.5 }]; // Cirro: older trackers, wider GPS error
  const inR = (p, r, m) => p.x >= r.x - m && p.x <= r.x + r.w + m && p.y >= r.y - m && p.y <= r.y + r.h + m;
  const festActive = (e) => (e.day === 4 && e.hour >= 16) || e.day === 5 || e.day === 6; // scheduled zone: Friday 16:00 to Sunday night

  // City layout (600 x 400 m): the west half is a mandatory-parking zone with dedicated parking areas; the east half is free-floating
  // with a park (no-go), a narrow pedestrian street (no-go) and a scheduled festival zone.
  function layout(r) {
    const areas = []; for (let i = 0; i < 8; i++) areas.push({ x: 25 + (i % 4) * 68 + 10 * r(), y: 50 + Math.floor(i / 4) * 170 + 60 * r(), w: 12, h: 4 });
    return { mand: { x: 0, y: 0, w: 300, h: 400 }, areas, nogo: [{ name: "park", x: 330 + 20 * r(), y: 40, w: 90, h: 70 }, { name: "pedestrian street", x: 320, y: 230 + 20 * r(), w: 150, h: 10 }], fest: { x: 460, y: 120 + 30 * r(), w: 100, h: 80 } };
  }
  function trueStatus(L, p, e) {
    if (L.nogo.some((z) => inR(p, z, 0))) return "no-go";
    if (inR(p, L.fest, 0) && festActive(e)) return "festival";
    if (inR(p, L.mand, 0)) return L.areas.some((a) => inR(p, a, 0)) ? "parked ok" : "misparked";
    return "parked ok";
  }
  function makeSet() {
    const r = rng(4417); const events = []; let n = 0; const maps = {};
    for (const C of CITIES) {
      const L = layout(r); maps[C.id] = L;
      const add = (p, zone, day, hour) => {
        const op = OPS[Math.floor(r() * 3)]; let ex = gauss(r) * C.sd * op.f, ey = gauss(r) * C.sd * op.f;
        if (r() < C.outl) { const a = 2 * Math.PI * r(), d = 10 + 15 * r(); ex = d * Math.cos(a); ey = d * Math.sin(a); } // urban canyon reflection
        events.push({ id: `E9${String(++n).padStart(4, "0")}`, city: C.id, density: C.density, op: op.id, day, hour, zone, t: p, g: { x: +(p.x + ex).toFixed(1), y: +(p.y + ey).toFixed(1) } });
      };
      const when = () => [Math.floor(7 * r()), 6 + Math.floor(18 * r())];
      const pick = (rect, m) => ({ x: +(rect.x - m + r() * (rect.w + 2 * m)).toFixed(1), y: +(rect.y - m + r() * (rect.h + 2 * m)).toFixed(1) });
      const outside = (rect, d0, d1) => { const d = d0 + r() * (d1 - d0), s = Math.floor(4 * r()); const u = r(); return s === 0 ? { x: rect.x - d, y: rect.y + u * rect.h } : s === 1 ? { x: rect.x + rect.w + d, y: rect.y + u * rect.h } : s === 2 ? { x: rect.x + u * rect.w, y: rect.y - d } : { x: rect.x + u * rect.w, y: rect.y + rect.h + d }; };
      const freeOk = (p) => p.x > 305 && p.x < 595 && p.y > 5 && p.y < 395 && !L.nogo.some((z) => inR(p, z, 1)) && !inR(p, L.fest, 1);
      for (let i = 0; i < 260; i++) {
        const u = r(); const [day, hour] = when(); let p, zone;
        if (u < 0.40) { p = pick(L.areas[Math.floor(8 * r())], -0.3); zone = "parking area"; }
        else if (u < 0.50) { p = outside(L.areas[Math.floor(8 * r())], 0.5, 3); zone = "next to parking area"; }
        else if (u < 0.58) { do p = pick({ x: 5, y: 5, w: 290, h: 390 }, 0); while (L.areas.some((a) => inR(p, a, 5))); zone = "mandatory zone"; }
        else if (u < 0.70) { do p = pick({ x: 305, y: 5, w: 290, h: 390 }, 0); while (!freeOk(p)); zone = "free-floating"; }
        else if (u < 0.80) { do p = outside(L.nogo[Math.floor(2 * r())], 1, 8); while (!freeOk(p)); zone = "next to no-go"; }
        else if (u < 0.90) { const z = L.nogo[Math.floor(2 * r())]; p = r() < 0.5 ? pick(z, -1) : (() => { let q; do q = pick(z, 0); while (inR(q, z, -5)); return q; })(); zone = "no-go"; }
        else { p = pick(L.fest, -1); zone = "festival zone"; }
        add({ x: +(+p.x).toFixed(1), y: +(+p.y).toFixed(1) }, zone, day, hour);
      }
      for (let k = 0; k < 8; k++) { // clusters in the free-floating half: 5+ is a pile-up, 3-4 is not
        let c; do c = pick({ x: 310, y: 10, w: 280, h: 380 }, 0); while (!freeOk(c)); const [day, hour] = when(); const m = k < 5 ? 5 + Math.floor(3 * r()) : 3 + Math.floor(2 * r());
        for (let j = 0; j < m; j++) add({ x: +(c.x + gauss(r) * 1.5).toFixed(1), y: +(c.y + gauss(r) * 1.5).toFixed(1) }, "cluster", day, hour);
      }
    }
    // Gold status from the true (hand-checked) position; a free-floating vehicle with 4+ others within 8 m in the same hour is a pile-up.
    for (const e of events) {
      const L = maps[e.city]; e.truth = trueStatus(L, e.t, e);
      if (e.truth === "parked ok" && !inR(e.t, L.mand, 0)) { const k = events.filter((o) => o.city === e.city && o.day === e.day && o.hour === e.hour && Math.hypot(o.t.x - e.t.x, o.t.y - e.t.y) <= 8).length; if (k >= 5) e.truth = "pile-up"; }
      e.gpsErr = trueStatus(L, e.g, e) !== (e.truth === "pile-up" ? "parked ok" : e.truth);
    }
    return { events, maps };
  }
  const SET = makeSet();

  // A detection rule version, run on reported positions only.
  function detect(v) {
    const ev = SET.events;
    return ev.map((e) => {
      const L = SET.maps[e.city], p = e.g;
      if (L.nogo.some((z) => inR(p, z, -v.neg))) return "no-go";
      if (inR(p, L.fest, -v.neg) && (!v.sched || festActive(e))) return "festival";
      if (inR(p, L.mand, 0)) return L.areas.some((a) => inR(p, a, v.buf)) ? "parked ok" : "misparked";
      if (v.pileN > 0) { const k = ev.filter((o) => o.city === e.city && o.day === e.day && o.hour === e.hour && !inR(o.g, L.mand, 0) && Math.hypot(o.g.x - p.x, o.g.y - p.y) <= v.pileR).length; if (k >= v.pileN) return "pile-up"; }
      return "parked ok";
    });
  }
  const VERSIONS = {
    "Rules v1 (synthetic)": { buf: 0, neg: 0, sched: false, pileN: 0, pileR: 8 },
    "Rules v2 (synthetic)": { buf: 3, neg: 2, sched: true, pileN: 5, pileR: 10 },
  };
  const STAT = ["parked ok", "misparked", "no-go", "festival", "pile-up"];
  function score(det) {
    const rows = SET.events.map((e, i) => { const should = e.truth !== "parked ok", flag = det[i] !== "parked ok"; return { e, det: det[i], should, flag, kind: should && flag ? "tp" : should ? "fn" : flag ? "fp" : "tn" }; });
    const agg = (rs) => { const c = { tp: 0, fn: 0, fp: 0, tn: 0 }; rs.forEach((r) => c[r.kind]++); return { ...c, n: rs.length, tasks: c.tp + c.fp, recall: c.tp + c.fn ? c.tp / (c.tp + c.fn) : null, prec: c.tp + c.fp ? c.tp / (c.tp + c.fp) : null }; };
    return { rows, all: agg(rows), agg };
  }
  const DIMS = { op: ["Operator", (e) => "Operator " + e.op], zone: ["Zone type (true position)", (e) => e.zone === "cluster" ? (e.truth === "pile-up" ? "pile-up cluster" : "small cluster (3-4)") : e.zone], density: ["Urban density", (e) => e.density], gps: ["GPS error changes status", (e) => (e.gpsErr ? "yes" : "no")] };
  let cur = "Rules v2 (synthetic)", dim = "zone", city = "A";
  const pc = (x) => (x == null ? "n/a" : (100 * x).toFixed(0) + "%");
  function params() { const g = (id) => document.getElementById(id); return cur === "__custom" ? { buf: +g("nv-buf").value, neg: +g("nv-neg").value, sched: g("nv-sched").checked, pileN: +g("nv-pile").value, pileR: 10 } : VERSIONS[cur]; }
  function map(s) {
    const L = SET.maps[city], W = 600, H = 400; const rect = (r, fill, stroke, dash) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${fill}" stroke="${stroke}" ${dash ? 'stroke-dasharray="4 3"' : ""}/>`;
    let svg = `<svg viewBox="-5 -5 ${W + 10} ${H + 10}" width="100%" role="img" aria-label="Map of ${city}">` + rect(L.mand, "rgba(47,91,234,.04)", "#c9d4fb", true) + `<text x="6" y="14" font-size="11" fill="#2f5bea">mandatory parking zone</text><text x="308" y="14" font-size="11" fill="#5d6170">free-floating</text>`;
    L.areas.forEach((a) => (svg += rect(a, "rgba(31,122,77,.25)", "#1f7a4d")));
    L.nogo.forEach((z) => (svg += rect(z, "rgba(179,38,30,.10)", "#b3261e") + `<text x="${z.x + 3}" y="${z.y + z.h + 11}" font-size="10" fill="#b3261e">no-go: ${z.name}</text>`));
    svg += rect(L.fest, "rgba(138,90,0,.08)", "#8a5a00", true) + `<text x="${L.fest.x + 3}" y="${L.fest.y - 4}" font-size="10" fill="#8a5a00">festival zone (Fri 16:00 to Sun)</text>`;
    const col = { tp: "#b3261e", fp: "#e08a00", fn: "#7b3fa0", tn: "#9aa0ad" };
    s.rows.filter((r) => r.e.city === city).forEach((r) => {
      const { t, g } = r.e;
      if (r.kind !== "tn" && r.e.gpsErr) svg += `<line x1="${t.x}" y1="${t.y}" x2="${g.x}" y2="${g.y}" stroke="${col[r.kind]}" stroke-width=".8" opacity=".7"/>`;
      svg += r.kind === "fn" ? `<circle cx="${g.x}" cy="${g.y}" r="3.2" fill="none" stroke="${col.fn}" stroke-width="1.5"><title>${r.e.id}: ${r.e.truth}, not flagged</title></circle>` : `<circle cx="${g.x}" cy="${g.y}" r="${r.kind === "tn" ? 1.6 : 2.8}" fill="${col[r.kind]}"><title>${r.e.id}: true ${r.e.truth}, flagged ${r.det}</title></circle>`;
    });
    return svg + `</svg><div class="row small" style="gap:14px"><span style="color:${col.tp}">● flagged, correct</span><span style="color:${col.fp}">● false mispark</span><span style="color:${col.fn}">○ missed mispark</span><span style="color:${col.tn}">● correctly not flagged</span><span>lines: true to reported position where GPS error matters</span></div>`;
  }
  function render() {
    const g = (id) => document.getElementById(id); const v = params();
    ["buf", "neg", "pile"].forEach((k) => (g(`nv-${k}-v`).textContent = g(`nv-${k}`).value));
    g("nv-custom").style.display = cur === "__custom" ? "" : "none";
    const s = score(detect(v)), base = cur === "Rules v1 (synthetic)" ? null : score(detect(VERSIONS["Rules v1 (synthetic)"])); const a = s.all;
    const newly = base ? s.rows.filter((r, i) => (r.kind === "fn" || r.kind === "fp") && (base.rows[i].kind === "tp" || base.rows[i].kind === "tn")).length : 0;
    const gpsN = SET.events.filter((e) => e.gpsErr).length;
    g("nv-sum").innerHTML = `<div class="card"><div class="label">Missed misparks</div><div class="stat" style="color:${a.fn ? "var(--bad)" : "var(--good)"}">${a.fn} <small>of ${a.tp + a.fn} that need a task</small></div><div class="note">Recall ${pc(a.recall)}</div></div>
      <div class="card"><div class="label">False misparks</div><div class="stat" style="color:${a.fp ? "var(--bad)" : "var(--good)"}">${a.fp} <small>of ${a.tasks} operator tasks</small></div><div class="note">Precision ${pc(a.prec)} · ${a.fp + a.tn} events were parked correctly</div></div>
      <div class="card"><div class="label">${base ? "Against Rules v1" : "Test set"}</div>${base ? `<div class="stat">${a.fn - base.all.fn >= 0 ? "+" : ""}${a.fn - base.all.fn} <small>missed</small> ${a.fp - base.all.fp >= 0 ? "+" : ""}${a.fp - base.all.fp} <small>false</small></div><div class="note">${newly} event${newly === 1 ? "" : "s"} that v1 got right are now wrong.</div>` : `<div class="stat">${SET.events.length} <small>events</small></div><div class="note">${gpsN} where GPS error alone changes the status.</div>`}</div>`;
    const keys = [...new Set(SET.events.map(DIMS[dim][1]))];
    g("nv-dims").innerHTML = Object.entries(DIMS).map(([k, [l]]) => `<button class="${k === dim ? "on" : ""}" data-d="${k}">${l}</button>`).join("");
    g("nv-dims").querySelectorAll("button").forEach((b) => (b.onclick = () => { dim = b.dataset.d; render(); }));
    g("nv-slices").innerHTML = `<table><tr><th>${DIMS[dim][0]}</th><th>Events</th><th>Need a task</th><th>Missed</th><th>False</th><th>Recall</th><th>Precision</th>${base ? "<th>Change vs v1 (missed / false)</th>" : ""}</tr>${keys.map((k) => {
      const f = (x) => DIMS[dim][1](x.e) === k; const b = s.agg(s.rows.filter(f)), o = base ? base.agg(base.rows.filter(f)) : null;
      const d = (x) => (x > 0 ? `<span class="pill bad">+${x}</span>` : x < 0 ? `<span class="pill good">${x}</span>` : "0");
      return `<tr><td>${esc(k)}</td><td class="mono">${b.n}</td><td class="mono">${b.tp + b.fn}</td><td class="mono">${b.fn}</td><td class="mono">${b.fp}</td><td class="mono">${pc(b.recall)}</td><td class="mono">${pc(b.prec)}</td>${o ? `<td>${d(b.fn - o.fn)} / ${d(b.fp - o.fp)}</td>` : ""}</tr>`;
    }).join("")}</table>`;
    const M = STAT.map(() => STAT.map(() => 0)); s.rows.forEach((r) => M[STAT.indexOf(r.e.truth)][STAT.indexOf(r.det)]++);
    g("nv-conf").innerHTML = `<div class="label">True status (rows) against detected status (columns)</div><div class="tablewrap" style="border:0"><table><tr><th></th>${STAT.map((x) => `<th>${x}</th>`).join("")}</tr>${STAT.map((x, i) => `<tr><th>${x}</th>${M[i].map((c, j) => `<td class="mono" style="${i === j ? "background:var(--good-soft)" : c ? "background:var(--bad-soft)" : ""}">${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
    g("nv-cities").innerHTML = CITIES.map((c) => `<button class="${c.id === city ? "on" : ""}" data-c="${c.id}">${c.name} · ${c.density}</button>`).join("");
    g("nv-cities").querySelectorAll("button").forEach((b) => (b.onclick = () => { city = b.dataset.c; render(); }));
    g("nv-map").innerHTML = map(s);
    const bad = s.rows.filter((r) => (r.kind === "fn" || r.kind === "fp") && r.e.city === city).slice(0, 14);
    g("nv-list").innerHTML = `<div class="label">Wrong calls in ${CITIES.find((c) => c.id === city).name} (first ${bad.length})</div>` + bad.map((r) => `<div class="case fail"><div class="meta">${r.e.id} · Operator ${r.e.op} · ${DAYN[r.e.day]} ${String(r.e.hour).padStart(2, "0")}:00 · ${esc(r.e.zone)} ${r.e.gpsErr ? '<span class="pill warn">GPS error</span>' : ""}</div><div class="small">True: <b>${r.e.truth}</b> · detected: <b>${r.det}</b> · reported position ${Math.hypot(r.e.g.x - r.e.t.x, r.e.g.y - r.e.t.y).toFixed(1)} m from the checked position <span class="pill ${r.kind === "fn" ? "bad" : "warn"}">${r.kind === "fn" ? "missed" : "false mispark"}</span></div></div>`).join("");
  }
  function tabs() {
    const g = document.getElementById("nv-ver");
    g.innerHTML = Object.keys(VERSIONS).concat(["__custom"]).map((n) => `<button class="${n === cur ? "on" : ""}" data-n="${esc(n)}">${n === "__custom" ? "Tune my own rule" : esc(n)}</button>`).join("");
    g.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.dataset.n; tabs(); render(); }));
  }
  window.addEventListener("DOMContentLoaded", () => {
    tabs(); ["nv-buf", "nv-neg", "nv-pile", "nv-sched"].forEach((id) => (document.getElementById(id).oninput = render));
    document.getElementById("nv-dl").onclick = () => {
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ cities: CITIES, layouts: SET.maps, events: SET.events }, null, 1)], { type: "application/json" }));
      a.download = "nivel-misparking-test-set.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    render();
  });
})();
