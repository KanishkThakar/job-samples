/* Clearance measurement validation set (demo). Fourteen synthetic spans, each filmed by drone, dashcam and phone in
   different light, season, speed and air temperature. The true vegetation-to-conductor clearance of every clip is
   computed from span geometry (parabolic sag that grows with temperature, tree position and height, leaf-on canopy).
   Two synthetic measurement releases are scored on error per camera type, missed hazards and unneeded quotes.
   Spans, numbers, the sag model and the 3.0 m limit are invented. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const LIMIT = 3.0; // metres; demo rule: anything closer needs trimming
  const CAMS = ["drone", "dashcam", "phone"];
  const LIGHTS = ["day", "overcast", "dusk"];

  // ---- geometry ----
  // Conductor height at distance x along a span: straight line between attachment heights minus parabolic sag
  // 4·D·x·(L−x)/L². Sag D grows with conductor temperature (demo coefficient: +1.2% of reference sag per °C above 15 °C).
  const sagAt = (sp, tempC) => sp.sag15 * (1 + 0.012 * (tempC - 15));
  const wireZ = (sp, x, D) => sp.hA + ((sp.hB - sp.hA) * x) / sp.L - (4 * D * x * (sp.L - x)) / (sp.L * sp.L);
  const clearance = (sp, x, D, top) => Math.hypot(sp.off, wireZ(sp, x, D) - top);
  function build() {
    const r = rng(2718), spans = [], clips = [];
    for (let i = 0; i < 14; i++) {
      const L = Math.round(70 + 130 * r()), hA = +(10 + 3 * r()).toFixed(1), hB = +(10 + 3 * r()).toFixed(1);
      const sp = { id: `S${String(i + 1).padStart(2, "0")}`, L, hA, hB, sag15: +(0.012 * L + 0.4 * r()).toFixed(2), x: Math.round(L * (0.15 + 0.7 * r())), off: +(0.6 + 2.2 * r()).toFixed(1) };
      const zMid = wireZ(sp, sp.x, sp.sag15); sp.tree = +(zMid - (1.2 + 3.6 * r())).toFixed(1); // tree top height, leaf-off
      sp.leaf = +(0.3 + 0.5 * r()).toFixed(1);                                                   // extra canopy when in leaf
      spans.push(sp);
      CAMS.forEach((cam, k) => {
        const season = r() < 0.5 ? "leaf-on" : "leaf-off", light = LIGHTS[Math.floor(r() * 3)];
        const temp = Math.round(season === "leaf-on" ? 18 + 20 * r() : -2 + 16 * r());
        const speed = cam === "dashcam" ? Math.round(20 + 50 * r()) : cam === "drone" ? Math.round(2 + 8 * r()) : Math.round(1 + 4 * r());
        const top = sp.tree + (season === "leaf-on" ? sp.leaf : 0), D = sagAt(sp, temp);
        clips.push({ id: `${sp.id}-${cam}`, span: sp, cam, season, light, temp, speed, top, D, truth: +clearance(sp, sp.x, D, top).toFixed(2), seed: 1000 * i + k });
      });
    }
    return { spans, clips };
  }

  // ---- two synthetic measurement releases ----
  // v1 takes the sag at the 15 °C reference for every clip, so on hot days the wire sits lower than it assumes, and its
  // dashcam noise grows with speed and in dusk light. v2 corrects sag for the air temperature at recording time and
  // stabilises dashcam frames, but its phone path assumes landscape frames, so portrait phone clips (every phone clip
  // here) are read with a focal length that shrinks distances by 12%.
  const noiseSd = (c, rel) => ({ drone: 0.12, dashcam: 0.18 + 0.006 * c.speed, phone: 0.22 }[c.cam]) * (c.light === "dusk" ? 1.8 : c.light === "overcast" ? 1.2 : 1) * (rel === "v2" && c.cam === "dashcam" ? 0.7 : 1);
  function measure(c, rel) {
    const sp = c.span, r = rng(c.seed * 7 + (rel === "v2" ? 3 : 1));
    const D = rel === "v1" ? sp.sag15 : sagAt(sp, c.temp);
    let m = clearance(sp, sp.x, D, c.top);
    if (rel === "v2" && c.cam === "phone") m *= 0.88;
    m += gauss(r) * noiseSd(c, rel);
    return +Math.max(0, m).toFixed(2);
  }
  const release = (clips, rel) => Object.fromEntries(clips.map((c) => [c.id, measure(c, rel)]));

  // ---- scorer for any {clipId: measured metres} ----
  function score(clips, out) {
    const rows = clips.map((c) => { const m = Number(out[c.id]); const ok = isFinite(m) && out[c.id] !== null && out[c.id] !== ""; const err = ok ? m - c.truth : null;
      return { c, m: ok ? m : null, err, missed: c.truth < LIMIT && (!ok || m >= LIMIT), unneeded: c.truth >= LIMIT && ok && m < LIMIT }; });
    const group = (key) => { const g = {}; rows.forEach((r) => (g[key(r)] = g[key(r)] || []).push(r)); return g; };
    const stats = (rs) => { const e = rs.filter((r) => r.err !== null).map((r) => r.err), a = e.map(Math.abs).sort((x, y) => x - y);
      return { n: rs.length, measured: e.length, mae: a.length ? a.reduce((s, x) => s + x, 0) / a.length : null, bias: e.length ? e.reduce((s, x) => s + x, 0) / e.length : null,
        p95: a.length ? a[Math.min(a.length - 1, Math.ceil(0.95 * a.length) - 1)] : null, hazards: rs.filter((r) => r.c.truth < LIMIT).length, missed: rs.filter((r) => r.missed).length, unneeded: rs.filter((r) => r.unneeded).length }; };
    return { rows, all: stats(rows), byCam: Object.entries(group((r) => r.c.cam)).map(([k, v]) => [k, stats(v)]), byLight: Object.entries(group((r) => r.c.light)).map(([k, v]) => [k, stats(v)]), bySeason: Object.entries(group((r) => r.c.season)).map(([k, v]) => [k, stats(v)]) };
  }

  const COL = { drone: "#2f5bea", dashcam: "#c08a2c", phone: "#5a9b78" };
  function scatter(rows) {
    const W = 460, H = 360, L = 44, B = 36, T = 10, R = 10, hi = Math.ceil(Math.max(...rows.map((r) => Math.max(r.c.truth, r.m || 0))) + 0.5);
    const x = (v) => L + (v / hi) * (W - L - R), y = (v) => T + (1 - v / hi) * (H - T - B);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Measured against true clearance">`;
    s += `<rect x="${x(0)}" y="${y(hi)}" width="${x(LIMIT) - x(0)}" height="${y(LIMIT) - y(hi)}" fill="#fbe7e5"/><rect x="${x(LIMIT)}" y="${y(LIMIT)}" width="${x(hi) - x(LIMIT)}" height="${y(0) - y(LIMIT)}" fill="#fdf1d8"/>`;
    for (let v = 0; v <= hi; v++) s += `<text x="${x(v)}" y="${H - 20}" font-size="11" text-anchor="middle" fill="#5d6170">${v}</text><text x="${L - 6}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#5d6170">${v}</text>`;
    s += `<line x1="${x(0)}" y1="${y(0)}" x2="${x(hi)}" y2="${y(hi)}" stroke="#8b93a7" stroke-dasharray="4 3"/><line x1="${x(LIMIT)}" x2="${x(LIMIT)}" y1="${T}" y2="${y(0)}" stroke="#b3261e"/><line y1="${y(LIMIT)}" y2="${y(LIMIT)}" x1="${x(0)}" x2="${x(hi)}" stroke="#b3261e"/>`;
    s += `<text x="${(L + W) / 2}" y="${H - 4}" font-size="11" text-anchor="middle" fill="#5d6170">true clearance (m)</text><text x="12" y="${(T + H - B) / 2}" font-size="11" text-anchor="middle" fill="#5d6170" transform="rotate(-90 12 ${(T + H - B) / 2})">measured (m)</text>`;
    s += `<text x="${x(0.1)}" y="${y(hi) + 14}" font-size="10" fill="#b3261e">missed hazards</text><text x="${x(hi) - 4}" y="${y(0) - 6}" font-size="10" text-anchor="end" fill="#8a5a00">unneeded quotes</text>`;
    rows.filter((r) => r.m !== null).forEach((r) => { s += `<circle cx="${x(r.c.truth).toFixed(1)}" cy="${y(r.m).toFixed(1)}" r="${r.missed || r.unneeded ? 5 : 3.5}" fill="${COL[r.c.cam]}" stroke="${r.missed ? "#b3261e" : "#fff"}" stroke-width="${r.missed ? 2 : 1}"><title>${r.c.id}: true ${r.c.truth} m, measured ${r.m} m</title></circle>`; });
    return s + `</svg><div class="row small" style="gap:14px">${CAMS.map((c) => `<span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${COL[c]}"></span> ${c}</span>`).join("")}</div>`;
  }
  const f2 = (v, sign) => (v === null ? "n/a" : (sign && v > 0 ? "+" : "") + v.toFixed(2));
  const table = (title, groups) => `<div class="label" style="margin-top:14px">${title}</div><div class="tablewrap"><table><tr><th></th><th>Clips</th><th>Mean abs error (m)</th><th>Bias (m)</th><th>95th pct abs error (m)</th><th>Missed hazards</th><th>Unneeded quotes</th></tr>${groups.map(([k, s]) => `<tr><td>${esc(k)}</td><td class="mono">${s.n}</td><td class="mono">${f2(s.mae)}</td><td class="mono">${f2(s.bias, 1)}</td><td class="mono">${f2(s.p95)}</td><td class="mono">${s.missed ? `<span class="pill bad">${s.missed}/${s.hazards}</span>` : `0/${s.hazards}`}</td><td class="mono">${s.unneeded ? `<span class="pill warn">${s.unneeded}</span>` : 0}</td></tr>`).join("")}</table></div>`;

  let D = null;
  function render() {
    let out; const msg = document.getElementById("kp-msg");
    try { out = JSON.parse(document.getElementById("kp-ta").value); msg.textContent = ""; } catch (e) { msg.innerHTML = `<span class="err">Not valid JSON: ${esc(e.message)}</span>`; return; }
    const s = score(D.clips, out), a = s.all;
    const worst = s.rows.filter((r) => r.missed && r.m !== null).sort((p, q) => q.err - p.err);
    document.getElementById("kp-out").innerHTML = `<div class="grid3">
        <div class="card"><div class="label">Missed hazards</div><div class="stat" style="color:${a.missed ? "var(--bad)" : "var(--good)"}">${a.missed}/${a.hazards}</div><div class="note">True clearance under ${LIMIT} m, measured at or above it.</div></div>
        <div class="card"><div class="label">Unneeded quotes</div><div class="stat">${a.unneeded}</div><div class="note">Measured under ${LIMIT} m when the true clearance was not.</div></div>
        <div class="card"><div class="label">Error, all ${a.n} clips</div><div class="stat">${f2(a.mae)} <small>m mean abs</small></div><div class="note">Bias ${f2(a.bias, 1)} m (positive is too generous). 95th percentile ${f2(a.p95)} m.</div></div></div>
      <div class="grid2" style="margin-top:14px"><div class="card">${scatter(s.rows)}</div><div>${table("By camera", s.byCam)}${table("By light", s.byLight)}${table("By season", s.bySeason)}</div></div>
      ${worst.length ? `<div class="label" style="margin-top:14px">Missed hazards, most generous first</div>${worst.map((r) => `<div class="case fail small"><b>${r.c.id}</b> · ${r.c.light}, ${r.c.season}, ${r.c.temp} °C, ${r.c.speed} km/h · true <b>${r.c.truth.toFixed(2)} m</b>, measured <b>${r.m.toFixed(2)} m</b> (${f2(r.err, 1)} m) · tree ${r.c.span.x} m into a ${r.c.span.L} m span</div>`).join("")}` : ""}`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    D = build();
    document.getElementById("kp-clips").innerHTML = `<div class="tablewrap" style="max-height:340px;overflow:auto"><table><tr><th>Clip</th><th>Light</th><th>Season</th><th>Air temp</th><th>Speed</th><th>Span length</th><th>Tree at</th><th>Sag there</th><th>True clearance</th></tr>${D.clips.map((c) => `<tr><td class="mono">${c.id}</td><td>${c.light}</td><td>${c.season}</td><td class="mono">${c.temp} °C</td><td class="mono">${c.speed} km/h</td><td class="mono">${c.span.L} m</td><td class="mono">${c.span.x} m</td><td class="mono">${((4 * c.D * c.span.x * (c.span.L - c.span.x)) / (c.span.L * c.span.L)).toFixed(2)} m</td><td class="mono"${c.truth < LIMIT ? ' style="color:var(--bad);font-weight:650"' : ""}>${c.truth.toFixed(2)} m</td></tr>`).join("")}</table></div>`;
    const sel = document.getElementById("kp-rel");
    sel.innerHTML = '<option value="v1">Release v1 (synthetic)</option><option value="v2">Release v2 (synthetic)</option><option value="own">Paste my own measurements</option>'; sel.value = "v2";
    const load = () => { document.getElementById("kp-ta").value = JSON.stringify(sel.value === "own" ? Object.fromEntries(D.clips.map((c) => [c.id, null])) : release(D.clips, sel.value), null, 1); render(); };
    sel.onchange = load; document.getElementById("kp-go").onclick = render; load();
  });
})();
