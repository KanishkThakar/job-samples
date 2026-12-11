/* Localization regression check (demo). Three invented sites with surveyed reference points, 12 recorded AR
   sessions in different light, weather and phones, the position each server release returned at every point, and a
   report of position error per session, per condition and per release. All points and estimates are generated
   from a seeded model; no real site or survey is used. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

  // Sites: surveyed points in local east/north/up metres; sessions start at the origin.
  const SITES = {
    "9A": { name: "Site 9A · depot yard (open, 80 × 60 m)", w: 80, h: 60, seed: 11 },
    "9B": { name: "Site 9B · street works between buildings (20 × 120 m)", w: 20, h: 120, seed: 12 },
    "9C": { name: "Site 9C · pipeline corridor (300 m long)", w: 300, h: 16, seed: 13 },
  };
  for (const [id, s] of Object.entries(SITES)) { const r = rng(s.seed); s.points = Array.from({ length: 6 }, (_, i) => ({ id: `${id}-P${i + 1}`, e: +(r() * s.w).toFixed(3), n: +(r() * s.h).toFixed(3), u: +(r() * 1.5).toFixed(3) })); }
  const S = (id, site, light, weather, phone) => ({ id, site, light, weather, phone });
  const SESSIONS = [
    S("R901", "9A", "day", "clear", "Phone A"), S("R902", "9A", "dusk", "overcast", "Phone B"), S("R903", "9A", "night (floodlights)", "clear", "Phone C"), S("R904", "9A", "day", "rain", "Phone B"),
    S("R905", "9B", "day", "overcast", "Phone A"), S("R906", "9B", "night (floodlights)", "rain", "Phone B"), S("R907", "9B", "dusk", "clear", "Phone C"), S("R908", "9B", "day", "clear", "Phone B"),
    S("R909", "9C", "day", "clear", "Phone B"), S("R910", "9C", "dusk", "overcast", "Phone A"), S("R911", "9C", "night (floodlights)", "clear", "Phone A"), S("R912", "9C", "day", "rain", "Phone C"),
  ];
  // Synthetic server releases: noise by condition, a small offset, and a heading error that grows with distance from the start.
  const RELEASES = {
    "Server r41 (synthetic)": { night: { sd: 1.6, deg: 0.12 }, phoneB: 0 },
    "Server r42 (synthetic)": { night: { sd: 1.05, deg: 0.01 }, phoneB: 0.06 },
  };
  function estimates(params) {
    const out = {};
    SESSIONS.forEach((s, k) => {
      const r = rng(900 + k), night = s.light.startsWith("night");
      let sd = { day: 0.025, dusk: 0.04 }[s.light] || 0.05; if (s.weather === "rain") sd += 0.02; if (s.phone === "Phone C") sd += 0.015; if (night) sd *= params.night.sd;
      const sign = r() < 0.5 ? -1 : 1, deg = sign * ((night ? params.night.deg : 0.008) + (s.phone === "Phone B" ? params.phoneB : 0)), th = deg * Math.PI / 180;
      const off = [gauss(r) * 0.012, gauss(r) * 0.012];
      out[s.id] = Object.fromEntries(SITES[s.site].points.map((p) => { const ge = gauss(r), gn = gauss(r), gu = gauss(r);
        const e = p.e * Math.cos(th) - p.n * Math.sin(th) + off[0] + ge * sd, n = p.e * Math.sin(th) + p.n * Math.cos(th) + off[1] + gn * sd, u = p.u + gu * sd * 1.5;
        return [p.id, [+e.toFixed(3), +n.toFixed(3), +u.toFixed(3)]]; }));
    });
    return out;
  }
  const EST = Object.fromEntries(Object.entries(RELEASES).map(([n, p]) => [n, estimates(p)]));

  function report(est, tol) {
    return SESSIONS.map((s) => {
      const pts = SITES[s.site].points.map((p) => { const g = (est[s.id] || {})[p.id]; if (!Array.isArray(g) || g.length < 2) return { p, missing: true, h: Infinity, v: Infinity };
        const de = g[0] - p.e, dn = g[1] - p.n; return { p, g, de, dn, h: Math.hypot(de, dn), v: g.length > 2 ? Math.abs(g[2] - p.u) : NaN }; });
      const hs = pts.map((x) => x.h), fin = hs.filter(isFinite);
      const mean = fin.length ? fin.reduce((a, b) => a + b, 0) / fin.length : Infinity, max = Math.max(...hs), rms = Math.sqrt(fin.reduce((a, b) => a + b * b, 0) / Math.max(1, fin.length));
      const worst = pts.reduce((a, b) => (b.h > a.h ? b : a));
      return { s, pts, mean, max, rms, vmax: Math.max(...pts.map((x) => x.v).filter((x) => !isNaN(x))), worst, pass: max <= tol, missing: pts.filter((x) => x.missing).length };
    });
  }
  const f2 = (x) => (isFinite(x) ? x.toFixed(3) : "missing");

  function plot(r) {
    const site = SITES[r.s.site], W = 640, H = 300, P = 30, k = Math.min((W - 2 * P) / site.w, (H - 2 * P) / site.h);
    const X = (e) => P + e * k, Y = (n) => H - P - n * k, mag = Math.max(1, Math.round(Math.min(site.w, site.h) * 0.15 / Math.max(0.02, r.max)));
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Surveyed points and estimated positions"><rect x="${X(0)}" y="${Y(site.h)}" width="${site.w * k}" height="${site.h * k}" fill="#f6f5f0" stroke="#e3e1da"/>`;
    s += `<circle cx="${X(0)}" cy="${Y(0)}" r="4" fill="#5d6170"/><text x="${X(0) + 6}" y="${Y(0) - 6}" font-size="11" fill="#5d6170">session start</text>`;
    r.pts.forEach((x) => { const cx = X(x.p.e), cy = Y(x.p.n); s += `<circle cx="${cx}" cy="${cy}" r="5" fill="none" stroke="#1f7a4d" stroke-width="2"/>`;
      if (!x.missing) { const ex = X(x.p.e + x.de * mag), ey = Y(x.p.n + x.dn * mag); s += `<line x1="${cx}" y1="${cy}" x2="${ex}" y2="${ey}" stroke="${x.h > tolNow ? "#b3261e" : "#2f5bea"}" stroke-width="2"/><circle cx="${ex}" cy="${ey}" r="2.5" fill="${x.h > tolNow ? "#b3261e" : "#2f5bea"}"/>`; }
      s += `<text x="${cx + 7}" y="${cy + 14}" font-size="10.5" fill="#17181c">${x.p.id.slice(3)} ${x.missing ? "missing" : (x.h * 100).toFixed(1) + " cm"}</text>`; });
    return s + `</svg><div class="note small">Green rings: surveyed points. Lines: error from surveyed to estimated position, drawn ${mag}× longer than true scale so they are visible. Red: over the tolerance.</div>`;
  }

  let tolNow = 0.15;
  window.addEventListener("DOMContentLoaded", () => {
    const names = Object.keys(RELEASES); let cur = names[names.length - 1], pick = "R909";
    const tabs = document.getElementById("sv-tabs"), ta = document.getElementById("sv-ta"), tol = document.getElementById("sv-tol");
    document.getElementById("sv-sites").innerHTML = Object.entries(SITES).map(([, s]) => `<div class="small"><b>${esc(s.name)}</b>: ${s.points.length} surveyed points, farthest ${Math.max(...s.points.map((p) => Math.hypot(p.e, p.n))).toFixed(0)} m from the session start</div>`).join("");
    const drawTabs = () => { tabs.innerHTML = names.concat("Paste my own").map((n) => `<button class="${n === cur ? "on" : ""}">${esc(n)}</button>`).join(""); tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { cur = b.textContent; ta.value = JSON.stringify(cur === "Paste my own" ? { R901: { "9A-P1": [0, 0, 0] } } : EST[cur]); drawTabs(); run(); })); };
    const run = () => {
      tolNow = +tol.value / 100; document.getElementById("sv-tolv").textContent = tol.value + " cm";
      let est; try { est = JSON.parse(ta.value); } catch (e) { document.getElementById("sv-out").innerHTML = `<p class="err">That is not valid JSON: ${esc(e.message)}</p>`; return; }
      const rep = report(est, tolNow), base = cur !== names[0] ? report(EST[names[0]], tolNow) : null;
      const pass = rep.filter((r) => r.pass).length, worst = rep.reduce((a, b) => (b.max > a.max ? b : a));
      const dims = [["Light", (s) => s.light], ["Weather", (s) => s.weather], ["Phone", (s) => s.phone]];
      const cond = dims.map(([d, get]) => { const vals = [...new Set(SESSIONS.map(get))]; return `<tr><td colspan="4" class="label" style="padding-top:12px">${d}</td></tr>` + vals.map((v) => { const rs = rep.filter((r) => get(r.s) === v); const m = rs.reduce((a, r) => a + r.max, 0) / rs.length; return `<tr><td>${esc(v)}</td><td class="mono">${rs.length}</td><td class="mono">${f2(m)}</td><td><span class="pill ${rs.every((r) => r.pass) ? "good" : "bad"}">${rs.filter((r) => r.pass).length}/${rs.length} pass</span></td></tr>`; }).join(""); }).join("");
      document.getElementById("sv-out").innerHTML = `<div class="grid3" style="margin:14px 0">
        <div class="card"><div class="label">Sessions within ${tol.value} cm at every point</div><div class="stat">${pass}/${rep.length}</div></div>
        <div class="card"><div class="label">Worst session</div><div class="stat">${isFinite(worst.max) ? (worst.max * 100).toFixed(1) : "n/a"} <small>${isFinite(worst.max) ? "cm" : "points missing"}, ${worst.s.id} at ${esc(worst.worst.p.id)}</small></div><div class="note">${esc(worst.s.light)}, ${esc(worst.s.weather)}, ${esc(worst.s.phone)}</div></div>
        <div class="card"><div class="label">${base ? "Against " + esc(names[0]) : "Baseline"}</div>${base ? (() => { const reg = rep.filter((r, i) => !r.pass && base[i].pass), fix = rep.filter((r, i) => r.pass && !base[i].pass); return `<div class="stat" style="color:${reg.length ? "var(--bad)" : "var(--good)"}">${reg.length} worse</div><div class="note">${fix.length} sessions fixed · ${reg.length} newly over tolerance${reg.length ? ": " + reg.map((r) => r.s.id).join(", ") : ""}</div>`; })() : '<div class="note">Pick another release to compare.</div>'}</div></div>
        <div class="tablewrap"><table><tr><th>Session</th><th>Site</th><th>Light</th><th>Weather</th><th>Phone</th><th>Mean (m)</th><th>Max (m)</th><th>Vertical max (m)</th><th>Result</th></tr>${rep.map((r, i) => `<tr data-s="${r.s.id}" style="cursor:pointer${r.s.id === pick ? ";background:var(--accent-soft)" : ""}"><td><b>${r.s.id}</b></td><td>${r.s.site}</td><td>${esc(r.s.light)}</td><td>${esc(r.s.weather)}</td><td>${esc(r.s.phone)}</td><td class="mono">${f2(r.mean)}</td><td class="mono">${f2(r.max)}</td><td class="mono">${f2(r.vmax)}</td><td><span class="pill ${r.pass ? "good" : "bad"}">${r.pass ? "pass" : "over"}</span>${base && !r.pass && base[i].pass ? ' <span class="pill bad">newly over</span>' : ""}</td></tr>`).join("")}</table></div>
        <div class="grid2" style="margin-top:14px"><div class="card"><div class="label">Session ${pick} on ${esc(SITES[SESSIONS.find((s) => s.id === pick).site].name)}</div>${plot(rep.find((r) => r.s.id === pick))}<div class="note small">Click a row above to plot another session.</div></div>
        <div class="card"><div class="label">By condition: mean of each session's max error (m)</div><div class="tablewrap" style="border:0"><table><tr><th>Value</th><th>Sessions</th><th>Mean max</th><th>Pass</th></tr>${cond}</table></div></div></div>`;
      document.querySelectorAll("#sv-out tr[data-s]").forEach((tr) => (tr.onclick = () => { pick = tr.dataset.s; run(); }));
    };
    tol.oninput = run; document.getElementById("sv-go").onclick = run;
    ta.value = JSON.stringify(EST[cur]); drawTabs(); run();
  });
})();
