/* Container event checks (demo). One synthetic week of tracker reports for three customer fleets, with checks that
   flag door openings away from any port or depot, position jumps no ship could make, impacts outside normal port
   handling, and devices whose reporting pattern changed, then a weekly review report per fleet. The chart, ports,
   fleets and devices are invented; distances are in nautical miles on a flat synthetic chart. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const WEEK = 168, EVERY = 2; // hours in the week, normal hours between position reports
  const PLACES = [
    { id: "PA9", kind: "port", x: 100, y: 560 }, { id: "PB9", kind: "port", x: 720, y: 640 }, { id: "PC9", kind: "port", x: 430, y: 130 },
    { id: "PD9", kind: "port", x: 960, y: 260 }, { id: "PE9", kind: "port", x: 260, y: 300 },
    { id: "DA9", kind: "depot", x: 112, y: 574, port: "PA9" }, { id: "DB9", kind: "depot", x: 736, y: 626, port: "PB9" }, { id: "DD9", kind: "depot", x: 948, y: 244, port: "PD9" },
  ];
  const PORTS = PLACES.filter((p) => p.kind === "port");
  const FLEETS = ["Fleet 9-A", "Fleet 9-B", "Fleet 9-C"];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const near = (pt) => PLACES.reduce((b, p) => (dist(pt, p) < b.d ? { p, d: dist(pt, p) } : b), { p: null, d: 1e9 });
  const fmt = (t) => `${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][Math.min(6, Math.floor(t / 24))]} ${String(Math.floor(t % 24)).padStart(2, "0")}:${String(Math.floor((t % 1) * 60)).padStart(2, "0")}`;

  // Ground truth itinerary per device: port dwells, sea legs at 14-20 kn, truck legs to a depot where the doors are opened.
  function itinerary(r) {
    const segs = []; let at = PORTS[Math.floor(r() * PORTS.length)], t = -10 * r();
    const stay = (pl, h) => { segs.push({ kind: "dwell", at: pl, t0: t, t1: t + h }); t += h; };
    const move = (a, b, kn, kind) => { const h = dist(a, b) / kn; segs.push({ kind, a, b, t0: t, t1: t + h }); t += h; };
    while (t < WEEK + 5) {
      stay(at, 8 + 28 * r());
      const depot = PLACES.find((d) => d.port === at.id);
      if (depot && r() < 0.4) { const a = 2 * Math.PI * r(), off = r() < 0.35 ? 2.5 + 1.5 * r() : 0, site = { ...depot, x: depot.x + off * Math.cos(a), y: depot.y + off * Math.sin(a) }; move(at, site, 15 + 7 * r(), "road"); stay(site, 10 + 20 * r()); move(site, at, 15 + 7 * r(), "road"); stay(at, 4 + 10 * r()); }
      const next = PORTS.filter((p) => p !== at)[Math.floor(r() * (PORTS.length - 1))];
      move(at, next, 14 + 6 * r(), "sea"); at = next;
    }
    return segs;
  }
  const posAt = (segs, t) => { const s = segs.find((g) => t >= g.t0 && t < g.t1) || segs[segs.length - 1]; if (s.kind === "dwell") return { x: s.at.x, y: s.at.y }; const f = (t - s.t0) / (s.t1 - s.t0); return { x: s.a.x + f * (s.b.x - s.a.x), y: s.a.y + f * (s.b.y - s.a.y) }; };

  function makeData() {
    const r = rng(90417), devices = [];
    for (let i = 0; i < 24; i++) {
      const segs = itinerary(r), id = `NS-${9001 + i}`, fleet = FLEETS[i % 3], pos = [], ev = [];
      const jit = () => (r() - 0.5) * 0.1;
      for (let t = r() * EVERY; t < WEEK; t += EVERY + (r() - 0.5) / 6) { const p = posAt(segs, t); pos.push({ t, x: p.x + jit(), y: p.y + jit() }); }
      segs.forEach((s) => {
        if (s.kind === "sea") { // crane moves at loading and discharge produce routine impacts
          for (const [tt, n, dir] of [[s.t0 - 0.1 - 0.4 * r(), 1 + (r() < 0.5), -1], [s.t1 + 0.1 + 0.4 * r(), 1 + (r() < 0.5), 1]]) for (let j = 0; j < n; j++) { const t = tt + dir * 0.2 * j; if (t < 3 || t > WEEK - 3) continue; const p = posAt(segs, t); ev.push({ t, kind: "impact", g: +(1.5 + 2 * r()).toFixed(1), x: p.x, y: p.y }); }
        }
        if (s.kind === "dwell" && s.at.kind === "depot") { const t = s.t0 + 2 + (s.t1 - s.t0 - 4) * r(); ev.push({ t, kind: "door_open", ...posAt(segs, t) }, { t: t + 1 + r(), kind: "door_close", ...posAt(segs, t + 1) }); }
        if (s.kind === "dwell" && s.at.kind === "port" && r() < 0.15) { const t = s.t0 + (s.t1 - s.t0) * r(); ev.push({ t, kind: "door_open", ...posAt(segs, t) }, { t: t + 0.5, kind: "door_close", ...posAt(segs, t + 0.5) }); }
      });
      devices.push({ id, fleet, segs, pos, ev: ev.filter((e) => e.t >= 0 && e.t < WEEK) });
    }
    // Injected problems, recorded as the answer key.
    const gold = [], seaMid = (d, which = 0) => { const s = d.segs.filter((g) => g.kind === "sea" && g.t0 > 2 && g.t1 < WEEK - 2)[which]; return s ? (s.t0 + s.t1) / 2 : null; };
    const D = (n) => devices[n];
    { const d = D(13), t = seaMid(d); d.ev.push({ t, kind: "door_open", ...posAt(d.segs, t) }, { t: t + 0.4, kind: "door_close", ...posAt(d.segs, t + 0.4) }); gold.push({ dev: d.id, kind: "door", t, what: "door opening reported in the middle of a sea leg" }); }
    { const d = D(2), s = d.segs.find((g) => g.kind === "sea" && g.t1 > 5 && g.t1 < WEEK - 5), t = s.t1 - 12 / (dist(s.a, s.b) / (s.t1 - s.t0)); d.ev.push({ t, kind: "door_open", ...posAt(d.segs, t) }, { t: t + 0.3, kind: "door_close", ...posAt(d.segs, t + 0.3) }); gold.push({ dev: d.id, kind: "door", t, what: `door opening reported on the approach to ${s.b.id}, 12 nm out` }); }
    { const d = D(6), t = seaMid(d); d.ev.push({ t, kind: "impact", g: 6.2, ...posAt(d.segs, t) }); gold.push({ dev: d.id, kind: "impact", t, what: "6.2 g impact at sea" }); }
    { const d = D(17), s = d.segs.find((g) => g.kind === "dwell" && g.at.kind === "port" && g.t1 - g.t0 > 14 && g.t0 > 0 && g.t1 < WEEK); const t = (s.t0 + s.t1) / 2; d.ev.push({ t, kind: "impact", g: 3.1, ...posAt(d.segs, t) }); gold.push({ dev: d.id, kind: "impact", t, what: "3.1 g impact in port, hours from any loading or discharge" }); }
    { const d = D(9), s = d.segs.find((g) => g.kind === "sea" && g.t1 > 5 && g.t1 < WEEK - 5); const t = s.t1 + 0.25; d.ev.push({ t, kind: "impact", g: 6.8, ...posAt(d.segs, t) }); gold.push({ dev: d.id, kind: "impact", t, what: "6.8 g impact during discharge, above the handling limit" }); }
    for (const [n, k] of [[4, 20], [11, 31], [21, 45]]) { const d = D(n), p = d.pos[k], dx = 210 + 40 * (n % 3); p.x += p.x + dx > 990 ? -dx : dx; p.y += p.y - 160 < 10 ? 160 : -160; gold.push({ dev: d.id, kind: "spike", t: p.t, what: `one position fix ${Math.round(Math.hypot(dx, 160))} nm off the track` }); }
    { const d = D(19), t0 = 100, here = d.pos.find((p) => p.t >= t0), to = PORTS.reduce((b, p) => (dist(p, here) > dist(b, here) ? p : b)); d.pos.forEach((p) => { if (p.t >= t0) { p.x = to.x + (r() - 0.5) * 0.1; p.y = to.y + (r() - 0.5) * 0.1; } }); d.ev.forEach((e) => { if (e.t >= t0) { e.x = to.x; e.y = to.y; } }); gold.push({ dev: d.id, kind: "jump", t: t0, what: `reports from ${fmt(t0)} on place it at ${to.id}` }); }
    { const d = D(15); d.pos = d.pos.filter((p, i) => p.t < 110 || i % 4 === 0); gold.push({ dev: d.id, kind: "pattern", t: 110, what: "reports every 8 h instead of every 2 h from Fri 14:00" }); }
    { const d = D(22); d.pos = d.pos.filter((p) => p.t < 60 || p.t > 96); gold.push({ dev: d.id, kind: "pattern", t: 60, what: "no reports from Wed 12:00 to Fri 00:00, then resumes" }); }
    devices.forEach((d) => d.ev.sort((a, b) => a.t - b.t));
    return { devices, gold };
  }
  const DATA = makeData();

  // The checks: they read only the reports and events, never the itinerary or the answer key.
  function check(d, cfg) {
    const out = [], pos = d.pos;
    // 1. Position jumps: implied speed between consecutive fixes. A fix that jumps away and straight back is one bad fix.
    const bad = new Set(); let jump = null;
    for (let i = 1; i < pos.length; i++) {
      const kn = dist(pos[i], pos[i - 1]) / Math.max(0.05, pos[i].t - pos[i - 1].t);
      if (kn <= cfg.maxKn || bad.has(i - 1)) continue;
      const nx = pos[i + 1], back = nx && dist(nx, pos[i - 1]) / Math.max(0.05, nx.t - pos[i - 1].t) <= cfg.maxKn && dist(nx, pos[i]) / Math.max(0.05, nx.t - pos[i].t) > cfg.maxKn;
      if (back) { bad.add(i); out.push({ kind: "spike", sev: "data", t: pos[i].t, txt: `single bad fix at ${fmt(pos[i].t)}: ${Math.round(kn)} kn implied, next fix is back on track; drop it` }); }
      else { const f = { kind: "jump", sev: "review", t: pos[i].t, n: 0, txt: `moved ${Math.round(dist(pos[i], pos[i - 1]))} nm in ${(pos[i].t - pos[i - 1].t).toFixed(1)} h (${Math.round(kn)} kn) at ${fmt(pos[i].t)} and stayed there` }; out.push(f); if (!jump) jump = f; }
    }
    const clean = pos.filter((_, i) => !bad.has(i));
    // 4. Reporting pattern: median gap over Sat and Sun against Mon to Fri, and the longest silence.
    const gaps = clean.slice(1).map((p, i) => [p.t, p.t - clean[i].t]), med = (xs) => { const s = xs.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
    const before = med(gaps.filter((g) => g[0] < 120).map((g) => g[1])), after = med(gaps.filter((g) => g[0] >= 120).map((g) => g[1])), longest = gaps.reduce((m, g) => (g[1] > m[1] ? g : m), [0, 0]);
    let pattern = null;
    if (after > 2 * before) pattern = { kind: "pattern", sev: "data", t: 120, n: 0, txt: `median gap between reports ${after.toFixed(1)} h over Sat and Sun against ${before.toFixed(1)} h Mon to Fri` };
    else if (longest[1] > cfg.silence) pattern = { kind: "pattern", sev: "data", t: longest[0] - longest[1], n: 0, txt: `silent for ${Math.round(longest[1])} h from ${fmt(longest[0] - longest[1])}` };
    if (pattern) out.push(pattern);
    // Handling windows, read from the clean track: from the last stationary fix in a port to the first fix outside it (loading), or back (discharge), plus 1 h each side.
    const inPort = (p) => { const n = near(p); return n.p.kind === "port" && n.d <= cfg.radius; };
    const windows = [];
    for (let i = 0; i < clean.length - 1; i++) {
      const a = inPort(clean[i]), b = inPort(clean[i + 1]);
      if (a && !b) { let j = i; while (j > 0 && inPort(clean[j - 1]) && dist(clean[j], clean[j - 1]) > 0.5) j--; windows.push([clean[j].t - 1, clean[i + 1].t + 1, near(clean[i]).p.id, "loading"]); }
      if (!a && b) { let k = i + 1; while (k < clean.length - 1 && inPort(clean[k + 1]) && dist(clean[k + 1], clean[k]) > 0.5) k++; windows.push([clean[i].t - 1, clean[k].t + 1, near(clean[i + 1]).p.id, "discharge"]); }
    }
    const inGap = (t) => pattern && gaps.some((g) => g[1] > 6 && t < g[0] && t > g[0] - g[1]);
    for (const e of d.ev) {
      if (e.kind !== "door_open" && e.kind !== "impact") continue;
      if (jump && e.t >= jump.t) { jump.n++; continue; }   // position no longer trustworthy: folded into the jump item
      if (inGap(e.t)) { pattern.n++; continue; }           // no fixes around it: folded into the pattern item
      const n = near(e);
      if (e.kind === "door_open" && n.d > cfg.radius) out.push({ kind: "door", sev: "hold", t: e.t, txt: `door opening at ${fmt(e.t)}, ${Math.round(n.d)} nm from the nearest port or depot (${n.p.id}); check the sensor before alerting` });
      if (e.kind === "impact") {
        const w = windows.find((x) => e.t >= x[0] && e.t <= x[1]);
        if (w && e.g < cfg.g && n.d <= cfg.radius) out.push({ kind: "routine", sev: "suppress", t: e.t, txt: `${e.g} g at ${fmt(e.t)} during ${w[3]} at ${w[2]}` });
        else out.push({ kind: "impact", sev: "review", t: e.t, txt: `${e.g} g at ${fmt(e.t)}, ${n.d > cfg.radius ? `${Math.round(n.d)} nm from any port` : w ? `during ${w[3]} at ${w[2]} but at or above ${cfg.g} g` : `in ${n.p.id} with no loading or discharge within 1 h`}` });
      }
    }
    if (jump && jump.n) jump.txt += `; ${jump.n} later door or impact event${jump.n > 1 ? "s" : ""} on this device cannot be placed until the device is checked`;
    if (pattern && pattern.n) pattern.txt += `; ${pattern.n} door or impact event${pattern.n > 1 ? "s" : ""} fell in the gaps and could not be checked`;
    return out;
  }
  function runAll(cfg) {
    const flags = DATA.devices.flatMap((d) => check(d, cfg).map((f) => ({ ...f, dev: d.id, fleet: d.fleet })));
    const issues = flags.filter((f) => f.sev !== "suppress");
    const hit = DATA.gold.map((g) => ({ g, f: issues.find((f) => f.dev === g.dev && f.kind === g.kind && (g.kind === "pattern" || Math.abs(f.t - g.t) < 3)) }));
    const falseF = issues.filter((f) => !hit.some((h) => h.f === f));
    return { flags, issues, hit, falseF };
  }
  function map(d, flags, cfg) {
    const W = 640, H = 420, sx = (x) => 20 + x * (W - 40) / 1000, sy = (y) => H - 20 - y * (H - 40) / 700;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Synthetic chart with the device track" style="background:#f3f6fb;border-radius:10px">`;
    PLACES.forEach((p) => { s += `<circle cx="${sx(p.x)}" cy="${sy(p.y)}" r="${Math.max(3, cfg.radius * (W - 40) / 1000)}" fill="${p.kind === "port" ? "#e8eefe" : "#e3f4ea"}" stroke="${p.kind === "port" ? "#2f5bea" : "#1f7a4d"}"/>`; if (p.kind === "port") s += `<text x="${sx(p.x) + 8}" y="${sy(p.y) - 8}" font-size="11.5" fill="#17181c" font-weight="600">${p.id}</text>`; });
    s += `<polyline points="${d.pos.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ")}" fill="none" stroke="#8b93a7" stroke-width="1.3"/>`;
    d.pos.forEach((p) => (s += `<circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="2" fill="#5d6170"><title>${fmt(p.t)}</title></circle>`));
    flags.filter((f) => f.sev !== "suppress").forEach((f) => { const e = d.ev.find((x) => Math.abs(x.t - f.t) < 1e-9) || d.pos.find((x) => Math.abs(x.t - f.t) < 1e-9); if (e) s += `<circle cx="${sx(e.x).toFixed(1)}" cy="${sy(e.y).toFixed(1)}" r="7" fill="none" stroke="#b3261e" stroke-width="2.5"><title>${esc(f.txt)}</title></circle>`; });
    return s + `</svg><div class="note small">Grey: reported positions. Red rings: flagged items. Circles around ports (blue) and depots (green) show the ${cfg.radius} nm radius.</div>`;
  }
  const PILL = { review: ["bad", "review"], hold: ["warn", "hold"], data: ["info", "data issue"], suppress: ["good", "routine"] };
  function run() {
    const cfg = { maxKn: +document.getElementById("bd-kn").value, radius: +document.getElementById("bd-rad").value, g: +document.getElementById("bd-g").value, silence: 12 };
    document.getElementById("bd-kn-v").textContent = cfg.maxKn; document.getElementById("bd-rad-v").textContent = cfg.radius; document.getElementById("bd-g-v").textContent = cfg.g.toFixed(1);
    const R = runAll(cfg), found = R.hit.filter((h) => h.f).length;
    const raw = (fl) => DATA.devices.filter((d) => d.fleet === fl).reduce((a, d) => a + d.ev.filter((e) => e.kind === "door_open" || e.kind === "impact").length, 0);
    const rows = FLEETS.map((fl) => { const ds = DATA.devices.filter((d) => d.fleet === fl), f = R.flags.filter((x) => x.fleet === fl), c = (s) => f.filter((x) => x.sev === s).length; return `<tr><td><b>${fl}</b></td><td class="mono">${ds.length}</td><td class="mono">${ds.reduce((a, d) => a + d.pos.length, 0)}</td><td class="mono">${raw(fl)}</td><td class="mono">${c("suppress")}</td><td class="mono"${c("review") ? ' style="background:var(--bad-soft)"' : ""}>${c("review")}</td><td class="mono">${c("hold")}</td><td class="mono">${c("data")}</td></tr>`; }).join("");
    const list = FLEETS.map((fl) => { const f = R.issues.filter((x) => x.fleet === fl).sort((a, b) => a.t - b.t); return `<div class="card"><div class="label">${fl}: ${f.length} item${f.length === 1 ? "" : "s"} to look at</div>${f.length ? f.map((x) => `<div class="small" style="margin:4px 0"><span class="pill ${PILL[x.sev][0]}">${PILL[x.sev][1]}</span> <span class="mono">${x.dev}</span> ${esc(x.txt)}${R.falseF.includes(x) ? ' <span class="note">(not in the answer key)</span>' : ""}</div>`).join("") : '<div class="small note">Nothing this week.</div>'}</div>`; }).join("");
    document.getElementById("bd-out").innerHTML = `<div class="grid3">
      <div class="card"><div class="label">Planted problems found</div><div class="stat">${found}/${DATA.gold.length}</div><div class="note">${R.hit.filter((h) => !h.f).map((h) => `missed: ${h.g.dev}, ${esc(h.g.what)}`).join("<br>") || "Each one is flagged."}</div></div>
      <div class="card"><div class="label">Flags not in the answer key</div><div class="stat" style="color:${R.falseF.length ? "var(--bad)" : "var(--good)"}">${R.falseF.length}</div><div class="note">Ordinary reports the checks would still send to review.</div></div>
      <div class="card"><div class="label">Raw alerts vs after checks</div><div class="stat">${FLEETS.reduce((a, f) => a + raw(f), 0)} → ${R.issues.filter((x) => x.sev === "review" || x.sev === "hold").length}</div><div class="note">Every door opening and impact, against items held or sent for review. ${R.flags.filter((x) => x.sev === "suppress").length} impacts match routine handling.</div></div></div>
      <div class="label" style="margin-top:16px">Weekly report per customer fleet</div>
      <div class="tablewrap"><table><tr><th>Fleet</th><th>Devices</th><th>Position reports</th><th>Door + impact events</th><th>Routine handling</th><th>Review</th><th>Hold</th><th>Data issues</th></tr>${rows}</table></div>
      <div class="grid3" style="margin-top:14px">${list}</div>
      <details style="margin-top:14px"><summary>The answer key (${DATA.gold.length} planted problems)</summary><div style="margin-top:8px">${R.hit.map((h) => `<div class="small"><span class="pill ${h.f ? "good" : "bad"}">${h.f ? "found" : "missed"}</span> <span class="mono">${h.g.dev}</span> ${esc(h.g.what)}</div>`).join("")}</div></details>`;
    const d = DATA.devices.find((x) => x.id === document.getElementById("bd-dev").value) || DATA.devices[0];
    document.getElementById("bd-map").innerHTML = map(d, R.flags.filter((f) => f.dev === d.id), cfg);
  }
  window.addEventListener("DOMContentLoaded", () => {
    const flagged = new Set(DATA.gold.map((g) => g.dev));
    document.getElementById("bd-dev").innerHTML = DATA.devices.map((d) => `<option value="${d.id}">${d.id} · ${d.fleet}${flagged.has(d.id) ? " · has a planted problem" : ""}</option>`).join("");
    document.getElementById("bd-dev").value = DATA.gold[0].dev;
    ["bd-kn", "bd-rad", "bd-g", "bd-dev"].forEach((id) => (document.getElementById(id).oninput = run));
    run();
  });
})();
