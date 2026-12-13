/* Count accuracy validation set (demo). Sixteen short clips from gyms, a co-working floor, a lobby and a car park,
   hand-counted per zone every 30 seconds, and a script that scores each model version against the hand counts and
   breaks the error down by camera angle, lighting, crowd level and site. Sites, clips, hand counts and model outputs
   are invented: the model counts are generated from seeded error profiles, not from a real detector.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  const N = 6; // counts per zone: every 30 s over a 3-minute clip
  const SITES = { gymA: "Brunvale Fitness (gym)", gymB: "Torrisk Gym", cw: "Quillery Desks (co-working)", lobby: "Tarnwick House lobby", park: "Ostrelby car park" };
  const C = (id, site, angle, light, crowd, when, zones) => ({ id, site, angle, light, crowd, when, zones, unit: site === "park" ? "vehicles" : "people" });
  const CLIPS = [
    C("C01", "gymA", "overhead", "indoor", "low", "Tue 10:00", ["cardio", "free weights"]),
    C("C02", "gymA", "overhead", "indoor", "high", "Tue 18:00", ["cardio", "free weights"]),
    C("C03", "gymB", "fisheye", "indoor", "medium", "Wed 12:30", ["studio", "gym floor"]),
    C("C04", "gymB", "fisheye", "indoor", "high", "Wed 18:15", ["studio", "gym floor"]),
    C("C05", "cw", "angled", "daylight", "low", "Mon 09:00", ["hot desks", "meeting pods", "kitchen"]),
    C("C06", "cw", "angled", "daylight", "medium", "Thu 11:00", ["hot desks", "meeting pods", "kitchen"]),
    C("C07", "cw", "fisheye", "indoor", "medium", "Thu 14:00", ["hot desks", "meeting pods", "kitchen"]),
    C("C08", "cw", "angled", "low light", "low", "Thu 20:30", ["hot desks", "meeting pods", "kitchen"]),
    C("C09", "lobby", "angled", "daylight", "medium", "Mon 08:45", ["reception queue", "entrance", "seating"]),
    C("C10", "lobby", "angled", "indoor", "high", "Mon 18:00", ["reception queue", "entrance", "seating"]),
    C("C11", "lobby", "fisheye", "indoor", "high", "Fri 18:05", ["reception queue", "entrance", "seating"]),
    C("C12", "lobby", "overhead", "daylight", "low", "Fri 15:00", ["reception queue", "entrance", "seating"]),
    C("C13", "park", "angled", "daylight", "medium", "Sat 11:00", ["rows A to F", "rows G to L"]),
    C("C14", "park", "angled", "low light", "low", "Sat 23:10", ["rows A to F", "rows G to L"]),
    C("C15", "park", "angled", "low light", "medium", "Fri 21:40", ["rows A to F", "rows G to L"]),
    C("C16", "park", "overhead", "daylight", "high", "Sat 14:00", ["rows A to F", "rows G to L"]),
  ];
  // Hand counts: a level set by the crowd band, drifting a little between 30-second marks.
  function handCounts(seed) {
    const r = rng(seed), H = {};
    for (const c of CLIPS) { H[c.id] = {}; for (const z of c.zones) {
      const [lo, hi] = { low: [1, 5], medium: [6, 12], high: [14, 26] }[c.crowd]; let v = lo + Math.floor(r() * (hi - lo + 1)); const xs = [];
      for (let i = 0; i < N; i++) { v = Math.max(0, v + Math.round(gauss(r) * (c.crowd === "high" ? 1.6 : 0.8))); xs.push(v); } H[c.id][z] = xs; } }
    return H;
  }
  // Seeded error profiles for two synthetic model versions (relative bias per condition, plus counting noise).
  const PROFILES = {
    "Model v1": { seed: 11, crowd: { low: 0, medium: -0.05, high: -0.17 }, angle: { overhead: 0, angled: 0.01, fisheye: 0.24 }, light: { daylight: 0, indoor: 0, "low light": -0.08 }, sd: 0.35 },
    "Model v2": { seed: 12, crowd: { low: 0, medium: -0.02, high: -0.05 }, angle: { overhead: 0, angled: 0.01, fisheye: 0.04 }, light: { daylight: 0, indoor: 0, "low light": -0.24 }, sd: 0.3 },
  };
  function modelCounts(H, P) {
    const r = rng(P.seed), M = {};
    for (const c of CLIPS) { M[c.id] = {}; const b = P.crowd[c.crowd] + P.angle[c.angle] + P.light[c.light];
      for (const z of c.zones) M[c.id][z] = H[c.id][z].map((h) => Math.max(0, Math.round(h * (1 + b) + gauss(r) * P.sd * Math.sqrt(h + 1)))); }
    return M;
  }
  // ---------- Scoring ----------
  function rows(H, M) {
    const out = [];
    for (const c of CLIPS) for (const z of c.zones) for (let i = 0; i < N; i++) {
      const h = H[c.id][z][i], g = M[c.id] && M[c.id][z] ? +M[c.id][z][i] : NaN;
      out.push({ clip: c, zone: z, i, h, m: g });
    }
    return out;
  }
  function metric(rs) {
    const ok = rs.filter((x) => !isNaN(x.m)), sh = ok.reduce((s, x) => s + x.h, 0);
    const abs = ok.reduce((s, x) => s + Math.abs(x.m - x.h), 0), sgn = ok.reduce((s, x) => s + (x.m - x.h), 0);
    const within = ok.filter((x) => Math.abs(x.m - x.h) <= Math.max(1, 0.1 * x.h)).length;
    return { n: rs.length, missing: rs.length - ok.length, wape: sh ? abs / sh : 0, bias: sh ? sgn / sh : 0, within: ok.length ? within / ok.length : 0, hand: sh, model: ok.reduce((s, x) => s + x.m, 0) };
  }
  const DIMS = { angle: "Camera angle", light: "Lighting", crowd: "Crowd level", site: "Site" };
  const ORDER = { angle: ["overhead", "angled", "fisheye"], light: ["daylight", "indoor", "low light"], crowd: ["low", "medium", "high"], site: Object.keys(SITES) };
  const label = (dim, v) => (dim === "site" ? SITES[v] : v);
  function breakdown(R, dim) { return ORDER[dim].map((v) => ({ v, m: metric(R.filter((x) => x.clip[dim] === v)) })); }
  const pct = (x, d = 1) => (100 * x).toFixed(d) + "%";
  const sgn = (x) => (x > 0 ? "+" : "") + pct(x);

  // ---------- Rendering ----------
  const COLORS = ["#8a93a8", "#2f5bea", "#1f7a4d"];
  function barChart(groups, versions) {
    const W = 640, rowH = 22 * versions.length + 14, Hh = groups.length * rowH + 30, x0 = 190, max = Math.max(0.05, ...groups.flatMap((g) => g.ms.map((m) => m.wape))) * 1.15;
    let s = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Error by condition">`;
    for (let t = 0; t <= 4; t++) { const v = (max * t) / 4, x = x0 + ((W - x0 - 60) * t) / 4; s += `<line x1="${x}" x2="${x}" y1="6" y2="${Hh - 22}" stroke="#e3e1da"/><text x="${x}" y="${Hh - 6}" font-size="11" text-anchor="middle" fill="#5d6170">${pct(v, 0)}</text>`; }
    groups.forEach((g, gi) => { const y = 8 + gi * rowH; s += `<text x="${x0 - 8}" y="${y + rowH / 2}" font-size="12.5" text-anchor="end" fill="#17181c">${esc(g.label)}</text>`;
      g.ms.forEach((m, vi) => { const w = ((W - x0 - 60) * m.wape) / max; s += `<rect x="${x0}" y="${y + vi * 22}" width="${Math.max(1, w)}" height="16" rx="3" fill="${COLORS[vi % 3]}"/><text x="${x0 + w + 5}" y="${y + vi * 22 + 12.5}" font-size="11.5" fill="#17181c">${pct(m.wape)}</text>`; }); });
    return s + "</svg>" + `<div class="row small" style="gap:14px">${versions.map((v, i) => `<span><span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:${COLORS[i % 3]};margin-right:5px"></span>${esc(v)}</span>`).join("")}<span class="note">bars show WAPE: absolute count error as a share of the hand count</span></div>`;
  }
  function lineChart(clip, H, Ms, names) {
    const W = 640, Hh = 190, pad = 34, zs = clip.zones, max = Math.max(4, ...zs.flatMap((z) => [H[clip.id][z], ...Ms.map((M) => (M[clip.id] && M[clip.id][z]) || [])].flat().map(Number).filter((x) => !isNaN(x)))) * 1.1;
    const X = (i) => pad + (i * (W - pad - 12)) / (N - 1), Y = (v) => Hh - 24 - (v * (Hh - 40)) / max;
    let s = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Hand counts against model counts">`;
    for (let i = 0; i < N; i++) s += `<text x="${X(i)}" y="${Hh - 6}" font-size="11" text-anchor="middle" fill="#5d6170">${(i + 1) * 30}s</text>`;
    s += `<text x="4" y="14" font-size="11" fill="#5d6170">${clip.unit}</text>`;
    const dash = ["6 4", "2 3", "10 3 2 3"];
    zs.forEach((z, zi) => {
      const col = ["#17181c", "#b3261e", "#8a5a00"][zi % 3];
      s += `<polyline fill="none" stroke="${col}" stroke-width="2.4" points="${H[clip.id][z].map((v, i) => `${X(i)},${Y(v)}`).join(" ")}"/>`;
      Ms.forEach((M, mi) => { const xs = (M[clip.id] && M[clip.id][z]) || []; if (xs.length === N) s += `<polyline fill="none" stroke="${col}" stroke-width="1.6" stroke-dasharray="${dash[mi % 3]}" opacity=".8" points="${xs.map((v, i) => `${X(i)},${Y(+v)}`).join(" ")}"/>`; });
      s += `<text x="${X(N - 1) - 2}" y="${Y(H[clip.id][z][N - 1]) - 6}" font-size="11" text-anchor="end" fill="${col}">${esc(z)}</text>`;
    });
    return s + `</svg><div class="note small">Solid: hand count. ${names.map((n, i) => `${["Dashed", "Dotted", "Dash-dot"][i % 3]}: ${esc(n)}`).join(". ")}.</div>`;
  }
  let H, MODELS = {};
  function render() {
    const $ = (id) => document.getElementById(id), dim = $("fy-dim").value, gate = +$("fy-gate").value; $("fy-gate-v").textContent = gate;
    const names = Object.keys(MODELS), R = Object.fromEntries(names.map((n) => [n, rows(H, MODELS[n])]));
    const all = names.map((n) => metric(R[n]));
    $("fy-top").innerHTML = `<div class="grid3">${names.slice(0, 3).map((n, i) => `<div class="card"><div class="label">${esc(n)}, all ${R[n].length} counts</div><div class="stat">${pct(all[i].wape)} <small>WAPE</small></div><div class="note">bias ${sgn(all[i].bias)} · ${pct(all[i].within, 0)} of counts within ±1 or ±10%${all[i].missing ? ` · <span class="err">${all[i].missing} missing</span>` : ""}</div></div>`).join("")}</div>`;
    const B = names.map((n) => breakdown(R[n], dim));
    $("fy-chart").innerHTML = barChart(ORDER[dim].map((v, i) => ({ label: label(dim, v), ms: B.map((b) => b[i].m) })), names);
    const base = names[0];
    $("fy-table").innerHTML = `<div class="tablewrap"><table><tr><th>${DIMS[dim]}</th><th>Counts</th>${names.map((n) => `<th>${esc(n)}<br><span class="note">WAPE · bias · within</span></th>`).join("")}<th>Release gate</th></tr>${ORDER[dim].map((v, i) => {
      const worse = names.slice(1).filter((n, k) => (B[k + 1][i].m.wape - B[0][i].m.wape) * 100 > gate);
      return `<tr><td><b>${esc(label(dim, v))}</b></td><td class="mono">${B[0][i].m.n}</td>${B.map((b) => `<td class="mono small">${pct(b[i].m.wape)} · ${sgn(b[i].m.bias)} · ${pct(b[i].m.within, 0)}</td>`).join("")}<td>${worse.length ? worse.map((n) => `<span class="pill bad">${esc(n)} worse</span>`).join(" ") : '<span class="pill good">pass</span>'}</td></tr>`; }).join("")}</table></div>
      <p class="note small">Release gate: a newer version fails a slice when its WAPE is more than ${gate} points above ${esc(base)} on that slice.</p>`;
    // customer view for one site
    const site = $("fy-site").value, siteClips = CLIPS.filter((c) => c.site === site);
    const lines = names.map((n) => { const m = metric(R[n].filter((x) => x.clip.site === site)); return `<li><b>${esc(n)}</b>: its ${m.n} counts over ${siteClips.length} clips add up to ${m.model} against ${m.hand} by hand (${siteClips[0].unit}, ${sgn(m.bias)}); ${pct(m.within, 0)} of them are within ±1 or ±10%, and the worst clip is ${(() => { const w = siteClips.map((c) => ({ c, m: metric(R[n].filter((x) => x.clip === c)) })).sort((a, b) => b.m.wape - a.m.wape)[0]; return `${w.c.id} (${w.c.when}, ${w.c.angle}, ${w.c.light}, ${w.c.crowd} crowd) at ${pct(w.m.wape)} WAPE`; })()}.</li>`; }).join("");
    $("fy-cust").innerHTML = `<ul class="small" style="margin:0 0 10px">${lines}</ul>`;
    if (!siteClips.some((c) => c.id === $("fy-clip").value)) $("fy-clip").innerHTML = siteClips.map((c) => `<option value="${c.id}">${c.id} · ${c.when} · ${c.angle}, ${c.light}, ${c.crowd} crowd</option>`).join("");
    const clip = CLIPS.find((c) => c.id === ($("fy-clip").value || siteClips[0].id)) || siteClips[0];
    $("fy-line").innerHTML = lineChart(clip, H, names.map((n) => MODELS[n]), names) + `<div class="tablewrap" style="margin-top:8px"><table><tr><th>Zone</th><th>Hand counts</th>${names.map((n) => `<th>${esc(n)}</th>`).join("")}</tr>${clip.zones.map((z) => `<tr><td>${esc(z)}</td><td class="mono small">${H[clip.id][z].join(" ")}</td>${names.map((n) => `<td class="mono small">${((MODELS[n][clip.id] || {})[z] || []).join(" ")}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }
  window.addEventListener("DOMContentLoaded", () => {
    const $ = (id) => document.getElementById(id);
    H = handCounts(2026); for (const [n, P] of Object.entries(PROFILES)) MODELS[n] = modelCounts(H, P);
    $("fy-dim").innerHTML = Object.entries(DIMS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
    $("fy-site").innerHTML = Object.entries(SITES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
    $("fy-ta").value = JSON.stringify(MODELS["Model v2"]);
    ["fy-dim", "fy-gate", "fy-site", "fy-clip"].forEach((id) => ($(id).oninput = render));
    $("fy-site").oninput = () => { $("fy-clip").value = ""; render(); };
    $("fy-score").onclick = () => { try { const j = JSON.parse($("fy-ta").value); MODELS["Your counts"] = j; $("fy-msg").textContent = "Scored as ‘Your counts’."; render(); } catch (e) { $("fy-msg").innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    $("fy-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ clips: CLIPS, interval_seconds: 30, hand_counts: H }, null, 1)], { type: "application/json" })); a.download = "fyma-count-validation-set.json"; a.click(); };
    render();
  });
})();
