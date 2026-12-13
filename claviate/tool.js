/* Event extraction validation set (demo). Synthetic hand-marked events for camera clips from an offshore installation,
   a production hall and a quay (lifts, weather stops, idle time, vessel arrivals), two synthetic model versions, and a
   matcher that reports missed, extra, duplicated, mistyped and mistimed events by site, camera, lighting and weather.
   Sites, cameras and events are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const LEN = 180, IDLE_MIN = 15; // clip length and the idle rule, in minutes
  const SITES = [
    { id: "OW-9", name: "OW-9 offshore installation", cams: ["OW-9 crane cam", "OW-9 deck cam"], vessel: 0.6, conds: ["day clear", "day wind", "dusk fog", "night rain", "night wind", "dusk wind", "night fog", "day rain"] },
    { id: "PH-9", name: "PH-9 production hall", cams: ["PH-9 bay 1 cam", "PH-9 bay 2 cam"], vessel: 0, conds: ["day indoor", "day indoor", "dusk indoor", "night indoor", "day indoor", "dusk indoor", "night indoor", "day indoor"] },
    { id: "QV-9", name: "QV-9 quay", cams: ["QV-9 quay cam", "QV-9 berth cam"], vessel: 1, conds: ["day rain", "day clear", "dusk wind", "night fog", "night wind", "dusk rain", "day fog", "night rain"] },
  ];
  const TYPES = { lift: "Lift", weather: "Weather stop", idle: "Idle", vessel: "Vessel arrival" };
  const TCOL = { lift: "#2f5bea", weather: "#8a5a00", idle: "#8b93a7", vessel: "#1f7a4d" };
  const round = (x) => Math.round(x * 2) / 2;
  // Idle time is derived the same way for hand marks and model output: a gap of 15+ minutes with no lift and no weather stop.
  function deriveIdle(evs) {
    const busy = evs.filter((e) => e.type === "lift" || e.type === "weather").map((e) => [e.s, e.e]).sort((a, b) => a[0] - b[0]);
    const out = []; let t = 0;
    for (const [s, e] of busy) { if (s - t >= IDLE_MIN) out.push({ type: "idle", s: t, e: s }); t = Math.max(t, e); }
    if (LEN - t >= IDLE_MIN) out.push({ type: "idle", s: t, e: LEN });
    return out;
  }
  function makeClips() {
    const r = rng(9031), clips = [];
    SITES.forEach((S) => { for (let k = 0; k < 8; k++) {
      const cam = S.cams[k % 2], [light, wx] = S.conds[k].split(" ");
      const evs = []; let ws = null;
      if (wx === "wind" || (wx === "rain" && r() < 0.5)) { const s = round(20 + 100 * r()); ws = { type: "weather", s, e: round(s + 25 + 25 * r()) }; evs.push(ws); }
      let t = round(2 + 20 * r());
      while (t < LEN - 8) {
        const d = round(6 + 10 * r());
        if (ws && t + d > ws.s && t < ws.e) { t = round(ws.e + 2 + 6 * r()); continue; }
        if (t + d > LEN) break;
        evs.push({ type: "lift", s: t, e: t + d });
        t = round(t + d + (r() < 0.25 ? 16 + 14 * r() : 2 + 10 * r()));
      }
      if (r() < S.vessel) { const at = round(10 + 160 * r()); evs.push({ type: "vessel", s: at, e: at }); if (S.id === "QV-9" && r() < 0.5) { const a2 = round(at > 90 ? at - 40 - 40 * r() : at + 40 + 40 * r()); evs.push({ type: "vessel", s: a2, e: a2 }); } }
      evs.push(...deriveIdle(evs));
      evs.sort((a, b) => a.s - b.s);
      clips.push({ id: `C${901 + clips.length}`, site: S.name, cam, light, wx, gold: evs.map((e, i) => ({ id: `${i + 1}`, ...e })) });
    } });
    return clips;
  }
  const CLIPS = makeClips();

  // Synthetic model versions: each turns the hand marks into detections with its own error profile.
  const PROFILES = {
    "Model v1 (synthetic)": { seed: 71, liftP: { day: 0.97, dusk: 0.9, night: 0.72 }, fogP: 0.85, jit: { day: 0.6, dusk: 1.2, night: 2.2 }, fogJit: 3, split: 0.35, splitCams: ["PH-9 bay 1 cam", "PH-9 bay 2 cam"], wsNightMiss: 0.35, wsNightAsIdle: 0.4, vesP: { day: 0.95, dusk: 0.9, night: 0.8 }, vesFog: 0.6, vesJit: 2, rainFalse: 0.9, rainEndLag: 0 },
    "Model v2 (synthetic)": { seed: 72, liftP: { day: 0.98, dusk: 0.96, night: 0.93 }, fogP: 0.93, jit: { day: 0.5, dusk: 0.8, night: 1.2 }, fogJit: 1.5, split: 0.05, splitCams: ["PH-9 bay 1 cam", "PH-9 bay 2 cam"], wsNightMiss: 0.05, wsNightAsIdle: 0.05, vesP: { day: 0.97, dusk: 0.95, night: 0.9 }, vesFog: 0.85, vesJit: 1.5, rainFalse: 0.3, rainEndLag: 8 },
  };
  function release(P) {
    const r = rng(P.seed), out = {};
    for (const c of CLIPS) {
      const ev = [], fog = c.wx === "fog";
      for (const g of c.gold) {
        if (g.type === "lift") {
          if (r() > P.liftP[c.light] * (fog ? P.fogP : 1)) continue;
          const sd = fog ? P.fogJit : P.jit[c.light];
          let s = round(g.s + sd * gauss(r)), e = round(g.e + sd * gauss(r) + (c.wx === "rain" ? P.rainEndLag * (0.75 + 0.5 * r()) : 0));
          if (e <= s) e = s + 1;
          if (P.splitCams.includes(c.cam) && e - s > 12 && r() < P.split) { const m = round((s + e) / 2); ev.push({ type: "lift", s, e: m - 1 }, { type: "lift", s: m + 1, e }); }
          else ev.push({ type: "lift", s, e });
        } else if (g.type === "weather") {
          const night = c.light === "night", u = r();
          if (night && u < P.wsNightMiss) continue;
          ev.push({ type: night && u < P.wsNightMiss + P.wsNightAsIdle ? "idle" : "weather", s: round(g.s + 3 * gauss(r)), e: round(g.e + 3 * gauss(r)) });
        } else if (g.type === "vessel") {
          if (r() > P.vesP[c.light] * (fog ? P.vesFog : 1)) continue;
          const at = round(g.s + (fog ? 3 : 1) * P.vesJit * gauss(r)); ev.push({ type: "vessel", s: at, e: at });
        }
      }
      if (c.wx === "rain" && r() < P.rainFalse) { const s = round(20 + 140 * r()); ev.push({ type: "lift", s, e: s + round(3 + 4 * r()) }); }
      // the model derives idle time from its own lifts and stops, so a missed lift can create a false idle period
      const idles = deriveIdle(ev); ev.push(...idles.filter((i) => !ev.some((x) => x.type === "idle" && x.s < i.e && i.s < x.e)));
      out[c.id] = ev.sort((a, b) => a.s - b.s);
    }
    return out;
  }
  const RELEASES = Object.fromEntries(Object.entries(PROFILES).map(([n, p]) => [n, release(p)]));
  const VNAMES = Object.keys(RELEASES);

  const iou = (a, b) => { if (a.type === "vessel" || b.type === "vessel") return Math.abs(a.s - b.s) <= 10 ? 1 - Math.abs(a.s - b.s) / 20 : 0; const i = Math.min(a.e, b.e) - Math.max(a.s, b.s); return i > 0 ? i / (Math.max(a.e, b.e) - Math.min(a.s, b.s)) : 0; };
  // Matcher: one-to-one by best overlap within a type; leftovers become wrong-type, duplicate, missed or extra.
  function match(gold, pred, tol) {
    const res = [], usedG = new Set(), usedP = new Set(), pairs = [];
    gold.forEach((g, gi) => pred.forEach((p, pi) => { if (p.type === g.type) { const o = iou(g, p); if (o > 0) pairs.push([o, gi, pi]); } }));
    pairs.sort((a, b) => b[0] - a[0]);
    for (const [, gi, pi] of pairs) { if (usedG.has(gi) || usedP.has(pi)) continue; usedG.add(gi); usedP.add(pi); const g = gold[gi], p = pred[pi]; const ds = p.s - g.s, de = p.e - g.e; res.push({ kind: Math.abs(ds) > tol || Math.abs(de) > tol ? "mistimed" : "ok", g, p, ds, de }); }
    gold.forEach((g, gi) => { if (usedG.has(gi)) return; const pi = pred.findIndex((p, j) => !usedP.has(j) && p.type !== g.type && g.type !== "vessel" && p.type !== "vessel" && iou(g, p) > 0.3); if (pi >= 0) { usedG.add(gi); usedP.add(pi); res.push({ kind: "wrongtype", g, p: pred[pi] }); } });
    gold.forEach((g, gi) => { if (!usedG.has(gi)) res.push({ kind: "missed", g }); });
    pred.forEach((p, pi) => { if (usedP.has(pi)) return; const dup = gold.some((g) => g.type === p.type && iou(g, p) > 0); res.push({ kind: dup ? "duplicate" : "extra", p }); });
    return res;
  }
  const KINDS = [["ok", "On time", "good"], ["mistimed", "Mistimed", "warn"], ["missed", "Missed", "bad"], ["wrongtype", "Wrong type", "bad"], ["duplicate", "Counted twice", "bad"], ["extra", "Extra", "bad"]];
  function evaluate(vname, tol) { const rel = RELEASES[vname]; return CLIPS.flatMap((c) => match(c.gold, rel[c.id] || [], tol).map((m) => ({ ...m, c, type: (m.g || m.p).type }))); }
  const DIMS = { type: ["Event type", (m) => TYPES[m.type]], site: ["Site", (m) => m.c.site], cam: ["Camera", (m) => m.c.cam], light: ["Lighting", (m) => m.c.light], wx: ["Weather", (m) => m.c.wx] };
  function tally(ms) { const t = Object.fromEntries(KINDS.map((k) => [k[0], 0])); ms.forEach((m) => t[m.kind]++); t.gold = t.ok + t.mistimed + t.missed + t.wrongtype; t.rate = t.gold ? t.ok / t.gold : 0; return t; }
  function groups(ms, dim) { const f = DIMS[dim][1], g = {}; ms.forEach((m) => (g[f(m)] = g[f(m)] || []).push(m)); return Object.keys(g).sort().map((k) => ({ k, t: tally(g[k]) })); }
  const fm = (x) => { const h = Math.floor(x / 60), m = x - 60 * h; return `${String(h).padStart(2, "0")}:${String(Math.floor(m)).padStart(2, "0")}${m % 1 ? ":30" : ""}`; };
  const desc = (e) => (e.type === "vessel" ? `${TYPES[e.type]} ${fm(e.s)}` : `${TYPES[e.type]} ${fm(e.s)} to ${fm(e.e)}`);

  function timeline(c, ms) {
    const W = 660, L = 92, R = 8, x = (t) => L + (t / LEN) * (W - L - R), rowY = { gold: 18, pred: 58 };
    let s = `<svg viewBox="0 0 ${W} 104" width="100%" role="img" aria-label="Hand marks and model events on the clip timeline">`;
    for (let t = 0; t <= LEN; t += 30) s += `<line x1="${x(t)}" x2="${x(t)}" y1="8" y2="82" stroke="#ecebe5"/><text x="${x(t)}" y="98" font-size="10.5" text-anchor="middle" fill="#5d6170">${fm(t)}</text>`;
    s += `<text x="4" y="${rowY.gold + 13}" font-size="11.5" fill="#17181c">Hand marks</text><text x="4" y="${rowY.pred + 13}" font-size="11.5" fill="#17181c">Model</text>`;
    const bad = new Set(), badP = new Set(); ms.forEach((m) => { if (m.kind !== "ok") { if (m.g) bad.add(m.g); if (m.p) badP.add(m.p); } });
    const bar = (e, y, isBad) => { const tip = esc(desc(e)); if (e.type === "vessel") return `<path d="M${x(e.s)},${y} l6,9 l-6,9 l-6,-9z" fill="${TCOL.vessel}" stroke="${isBad ? "#b3261e" : "none"}" stroke-width="2.5"><title>${tip}</title></path>`; const h = e.type === "idle" ? 8 : 18, yy = y + (18 - h) / 2; return `<rect x="${x(e.s).toFixed(1)}" y="${yy}" width="${Math.max(1.5, x(e.e) - x(e.s)).toFixed(1)}" height="${h}" rx="3" fill="${TCOL[e.type]}" fill-opacity="${e.type === "idle" ? 0.45 : 0.85}" stroke="${isBad ? "#b3261e" : "none"}" stroke-width="2.5"><title>${tip}</title></rect>`; };
    c.gold.forEach((e) => (s += bar(e, rowY.gold, bad.has(e))));
    (RELEASES[current][c.id] || []).forEach((e) => (s += bar(e, rowY.pred, badP.has(e))));
    return s + "</svg>" + `<div class="row small" style="gap:14px">${Object.entries(TYPES).map(([k, v]) => `<span><span style="display:inline-block;width:12px;height:10px;background:${TCOL[k]};vertical-align:middle;border-radius:2px"></span> ${v}</span>`).join("")}<span><span style="display:inline-block;width:12px;height:10px;border:2.5px solid #b3261e;vertical-align:middle;border-radius:2px"></span> part of an error</span></div>`;
  }
  let current = VNAMES[VNAMES.length - 1];
  function run() {
    current = document.getElementById("cv-ver").value || current;
    const tol = +document.getElementById("cv-tol").value, dim = document.getElementById("cv-dim").value;
    document.getElementById("cv-tol-v").textContent = tol;
    const ms = evaluate(current, tol), base = evaluate(VNAMES[0], tol), T = tally(ms);
    const tiles = `<div class="grid3">
      <div class="card"><div class="label">Hand-marked events right and on time</div><div class="stat">${T.ok}/${T.gold} <small>${Math.round(100 * T.rate)}%</small></div><div class="note">Start and end within ${tol} min of the hand marks.</div></div>
      <div class="card"><div class="label">Missed or wrong type</div><div class="stat" style="color:var(--bad)">${T.missed + T.wrongtype}</div><div class="note">${T.missed} missed · ${T.wrongtype} logged as another event type · ${T.mistimed} mistimed</div></div>
      <div class="card"><div class="label">Events with no hand mark</div><div class="stat" style="color:var(--bad)">${T.extra + T.duplicate}</div><div class="note">${T.duplicate} counted twice · ${T.extra} extra</div></div></div>`;
    const G = groups(ms, dim), GB = groups(base, dim);
    const table = `<div class="tablewrap"><table><tr><th>${DIMS[dim][0]}</th><th>Hand marks</th>${KINDS.map((k) => `<th>${k[1]}</th>`).join("")}<th>On time</th>${current !== VNAMES[0] ? "<th>vs v1</th>" : ""}</tr>${G.map((x) => { const b = GB.find((y) => y.k === x.k); const d = b ? Math.round(100 * (x.t.rate - b.t.rate)) : 0; return `<tr><td>${esc(x.k)}</td><td class="mono">${x.t.gold}</td>${KINDS.map((k) => `<td class="mono"${k[0] !== "ok" && x.t[k[0]] ? ` style="background:var(--${k[2]}-soft)"` : ""}>${x.t[k[0]]}</td>`).join("")}<td class="mono">${Math.round(100 * x.t.rate)}%</td>${current !== VNAMES[0] ? `<td><span class="pill ${d > 2 ? "good" : d < -2 ? "bad" : "info"}">${d > 0 ? "+" : ""}${d} pts</span></td>` : ""}</tr>`; }).join("")}</table></div>`;
    // logged lift minutes per site: the number two partners would compare
    const liftMin = (evs) => evs.filter((e) => e.type === "lift").reduce((a, e) => a + e.e - e.s, 0);
    const sites = SITES.map((S) => { const cs = CLIPS.filter((c) => c.site === S.name); const g = cs.reduce((a, c) => a + liftMin(c.gold), 0), p = cs.reduce((a, c) => a + liftMin(RELEASES[current][c.id]), 0); return `<div class="small" style="margin:4px 0"><b>${esc(S.name)}</b>: hand marks ${g} min, model ${p} min <span class="pill ${Math.abs(p - g) / g > 0.05 ? "warn" : "good"}">${p - g >= 0 ? "+" : ""}${(100 * (p - g) / g).toFixed(1)}%</span></div>`; }).join("");
    const errs = ms.filter((m) => m.kind !== "ok").sort((a, b) => a.c.id.localeCompare(b.c.id) || (a.g || a.p).s - (b.g || b.p).s);
    const line = (m) => { const k = KINDS.find((x) => x[0] === m.kind); const why = m.kind === "mistimed" ? `hand mark ${desc(m.g)}, model ${desc(m.p)} (start ${m.ds >= 0 ? "+" : ""}${m.ds} min${m.g.type === "vessel" ? "" : `, end ${m.de >= 0 ? "+" : ""}${m.de} min`})` : m.kind === "wrongtype" ? `hand mark ${desc(m.g)}, model logged ${desc(m.p)}` : m.kind === "missed" ? `hand mark ${desc(m.g)}, nothing from the model` : m.kind === "duplicate" ? `model ${desc(m.p)} overlaps a lift it already logged` : `model ${desc(m.p)}, no hand mark`; return `<div class="small" style="margin:3px 0"><span class="pill ${k[2]}">${k[1]}</span> <span class="mono">${m.c.id}</span> <span class="note">${esc(m.c.cam)}, ${m.c.light}, ${m.c.wx}</span> · ${esc(why)}</div>`; };
    document.getElementById("cv-out").innerHTML = `${tiles}<div style="margin-top:14px">${table}</div>
      <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Logged lift minutes, all clips</div>${sites}</div>
      <div class="card"><div class="label">The rules</div><div class="small">One model event per hand mark, paired by best time overlap within the same type (vessel arrivals within 10 min). An unpaired model event overlapping a hand mark of another type by 30% is a wrong type; one overlapping an already paired lift is counted twice. Idle is any gap of ${IDLE_MIN}+ min with no lift or weather stop, worked out the same way for both.</div></div></div>
      <details style="margin-top:14px"><summary>All ${errs.length} errors in this version</summary><div style="margin-top:8px">${errs.map(line).join("")}</div></details>`;
    showClip();
  }
  function showClip() {
    const c = CLIPS.find((x) => x.id === document.getElementById("cv-clip").value) || CLIPS[0], tol = +document.getElementById("cv-tol").value;
    const ms = match(c.gold, RELEASES[current][c.id] || [], tol).map((m) => ({ ...m, c }));
    const t = tally(ms);
    document.getElementById("cv-clipview").innerHTML = `<div class="card"><div class="label">${c.id} · ${esc(c.cam)} · ${c.light} · ${c.wx} · ${t.ok}/${t.gold} on time</div>${timeline(c, ms)}</div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    document.getElementById("cv-ver").innerHTML = VNAMES.map((n) => `<option${n === current ? " selected" : ""}>${esc(n)}</option>`).join("");
    document.getElementById("cv-ver").value = current;
    document.getElementById("cv-clip").innerHTML = CLIPS.map((c) => `<option value="${c.id}">${c.id} · ${esc(c.cam)} · ${c.light} · ${c.wx}</option>`).join("");
    ["cv-ver", "cv-tol", "cv-dim"].forEach((id) => (document.getElementById(id).oninput = run));
    document.getElementById("cv-clip").oninput = showClip;
    run();
  });
})();
